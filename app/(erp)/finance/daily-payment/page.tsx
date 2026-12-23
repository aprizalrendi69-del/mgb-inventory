"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  Check, CheckCircle2, CircleDollarSign, FilePlus2, Plus, RefreshCw,
  Search, ShieldCheck, Trash2, X, AlertCircle, ReceiptText, BadgeCheck,
  Download, ClipboardCheck, ArrowLeft, BarChart3, Pencil, CalendarDays,
} from "lucide-react";

type Payable = {
  id: number;
  supplierName: string;
  invoiceNumber: string;
  transactionNumber: string;
  dueDate: string | null;
  invoiceDate?: string | null;
  amount: number;
  paidAmount: number;
  outstanding: number;
  outletName: string;
  outletId?: number | null;
  source: string;
};

type DraftItem = {
  key?: string;
  sourceType: "PAYABLE" | "MANUAL";
  payableId?: number;
  supplierName: string;
  description: string;
  referenceNumber?: string;
  dueDate?: string;
  invoiceDate?: string;
  outletName?: string;
  plannedAmount: number;
};

type PlanItem = DraftItem & {
  id: number;
  status: string;
  paidAmount: number;
  paymentDate?: string | null;
  paymentMethod?: string | null;
  paymentReference?: string | null;
  paymentNote?: string | null;
};

type Plan = {
  id: number;
  planDate: string;
  title: string;
  note?: string | null;
  status: string;
  items: PlanItem[];
};

const money = (v: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(v || 0));

const dateValue = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const dateLabel = (v: string) =>
  v
    ? new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
        .format(new Date(v))
        .replace(/ /g, "-")
    : "-";

const inputClass =
  "mt-1.5 w-full rounded-xl border border-slate-200 bg-card px-3 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500";

const labelClass =
  "block text-xs font-semibold text-slate-600 dark:text-slate-300";

const secondaryText =
  "text-slate-500 dark:text-slate-400";

export default function DailyPaymentBudgetPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [payables, setPayables] = useState<Payable[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [planDate, setPlanDate] = useState(dateValue());
  const [title, setTitle] = useState("Rencana Pembayaran Harian");
  const [note, setNote] = useState("");

  const [sourceType, setSourceType] = useState<"PAYABLE" | "MANUAL">("PAYABLE");
  const [payableId, setPayableId] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [description, setDescription] = useState("");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const [manualOutlet, setManualOutlet] = useState("");
  const [payableSearch, setPayableSearch] = useState("");
  const [payablePickerOpen, setPayablePickerOpen] = useState(false);
  const [plannedAmount, setPlannedAmount] = useState("");
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);

  const [search, setSearch] = useState("");
  const [filterDate, setFilterDate] = useState(dateValue());
  const [payingItem, setPayingItem] = useState<PlanItem | null>(null);
  const [paidAmountInput, setPaidAmountInput] = useState("");
  const [paymentMethodInput, setPaymentMethodInput] = useState("TRANSFER");
  const [paymentReferenceInput, setPaymentReferenceInput] = useState("");
  const [paymentDateInput, setPaymentDateInput] = useState(dateValue());
  const [payingSaving, setPayingSaving] = useState(false);

  const [needFilter, setNeedFilter] = useState<"TODAY" | "ALL" | "DATE">("TODAY");
  const [checklist, setChecklist] = useState<Record<number, boolean>>({});
  const [showComposer, setShowComposer] = useState(false);
  const [ketEditor, setKetEditor] = useState<{ id: number; value: string } | null>(null);
  const [ketSaving, setKetSaving] = useState(false);
  const [deletingPlanId, setDeletingPlanId] = useState<number | null>(null);
  const [deleteConfirmPlanId, setDeleteConfirmPlanId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/finance/daily-payment", { cache: "no-store" });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal memuat data.");
      }

      setPlans(data.plans || []);
      setPayables(data.payables || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedPayable = payables.find((p) => String(p.id) === payableId);

  useEffect(() => {
    if (sourceType === "PAYABLE" && selectedPayable) {
      setSupplierName(selectedPayable.supplierName);
      setDescription(`Pembayaran tagihan ${selectedPayable.invoiceNumber}`);
      setReferenceNumber(selectedPayable.transactionNumber || selectedPayable.invoiceNumber);
      setDueDate(
        selectedPayable.dueDate
          ? dateValue(new Date(selectedPayable.dueDate))
          : ""
      );
      setInvoiceDate(
        selectedPayable.invoiceDate
          ? dateValue(new Date(selectedPayable.invoiceDate))
          : ""
      );

      if (!plannedAmount) {
        setPlannedAmount(String(selectedPayable.outstanding));
      }
    }
  }, [selectedPayable, sourceType]);

  const filteredPayables = useMemo(() => {
    const q = payableSearch.trim().toLocaleLowerCase("id-ID");

    return payables.filter(
      (p) =>
        Number(p.outstanding || 0) > 0 &&
        (!q ||
          [
            p.supplierName,
            p.invoiceNumber,
            p.transactionNumber,
            p.outletName,
            p.source,
          ].some((v) =>
            String(v || "").toLocaleLowerCase("id-ID").includes(q)
          ))
    );
  }, [payables, payableSearch]);

  const draftTotal = draftItems.reduce(
    (sum, item) => sum + item.plannedAmount,
    0
  );

  const filteredPlans = useMemo(
    () =>
      plans.filter((plan) => {
        const matchesDate =
          !filterDate || dateValue(new Date(plan.planDate)) === filterDate;

        const q = search.toLowerCase();

        const matchesSearch =
          !q ||
          [
            plan.title,
            ...plan.items.flatMap((i) => [
              i.supplierName,
              i.description,
              i.referenceNumber,
            ]),
          ].some((v) => String(v || "").toLowerCase().includes(q));

        return matchesDate && matchesSearch;
      }),
    [plans, filterDate, search]
  );

  function addDraftItem() {
    const amount = Number(plannedAmount);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Masukkan nominal pembayaran yang valid.");
      return;
    }

    if (sourceType === "PAYABLE") {
      if (!selectedPayable) {
        setError("Pilih tagihan dari data utang.");
        return;
      }

      if (amount > selectedPayable.outstanding) {
        setError("Nominal melebihi sisa utang.");
        return;
      }

      if (draftItems.some((item) => item.payableId === selectedPayable.id)) {
        setError("Tagihan tersebut sudah ada di daftar rencana.");
        return;
      }

      setDraftItems((prev) => [
        ...prev,
        {
          key: `${Date.now()}-${Math.random()}`,
          sourceType,
          payableId: selectedPayable.id,
          supplierName: selectedPayable.supplierName,
          description: `Pembayaran tagihan ${selectedPayable.invoiceNumber}`,
          referenceNumber:
            selectedPayable.transactionNumber || selectedPayable.invoiceNumber,
          dueDate: dueDate || undefined,
          invoiceDate: invoiceDate || undefined,
          outletName: selectedPayable.outletName || "",
          plannedAmount: amount,
        },
      ]);
    } else {
      if (!supplierName.trim() || !description.trim() || !manualOutlet.trim()) {
        setError("Nama supplier, outlet, dan keterangan wajib diisi.");
        return;
      }

      setDraftItems((prev) => [
        ...prev,
        {
          key: `${Date.now()}-${Math.random()}`,
          sourceType,
          supplierName: supplierName.trim(),
          description: description.trim(),
          referenceNumber: referenceNumber.trim(),
          dueDate: dueDate || undefined,
          invoiceDate: invoiceDate || undefined,
          outletName: manualOutlet.trim(),
          plannedAmount: amount,
        },
      ]);
    }

    setError("");
    setPlannedAmount("");

    if (sourceType === "PAYABLE") {
      setPayableId("");
      setPayableSearch("");
      setInvoiceDate("");
    } else {
      setSupplierName("");
      setDescription("");
      setReferenceNumber("");
      setDueDate("");
      setInvoiceDate("");
      setManualOutlet("");
    }
  }

  async function savePlan() {
    if (!draftItems.length) {
      setError("Tambahkan minimal satu item pembayaran.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const res = await fetch("/api/finance/daily-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planDate,
          title,
          note,
          items: draftItems.map(({ key, ...item }) => item),
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal menyimpan rencana.");
      }

      setDraftItems([]);
      setNote("");
      setNotice("Rencana pembayaran berhasil disimpan.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan rencana.");
    } finally {
      setSaving(false);
    }
  }

  async function updatePlan(action: string, planId: number) {
    setError("");
    setNotice("");

    try {
      const res = await fetch("/api/finance/daily-payment", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, planId }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal memperbarui rencana.");
      }

      setNotice(
        action === "approve-plan"
          ? "Rencana berhasil disetujui."
          : "Rencana dibatalkan."
      );

      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memperbarui rencana.");
    }
  }

  async function saveKet() {
    if (!ketEditor) return;

    setKetSaving(true);
    setError("");
    setNotice("");

    try {
      const res = await fetch("/api/finance/daily-payment", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update-ket",
          itemId: ketEditor.id,
          ket: ketEditor.value,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal menyimpan KET.");
      }

      setKetEditor(null);
      setNotice("Keterangan KET berhasil diperbarui.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan KET.");
    } finally {
      setKetSaving(false);
    }
  }

  async function deletePlan(planId: number) {
    setDeletingPlanId(planId);
    setError("");
    setNotice("");

    try {
      const res = await fetch("/api/finance/daily-payment", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal menghapus riwayat.");
      }

      setDeleteConfirmPlanId(null);
      setNotice("Riwayat pengajuan berhasil dihapus.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menghapus riwayat.");
    } finally {
      setDeletingPlanId(null);
    }
  }

  function openPaymentModal(item: PlanItem) {
    const remaining = Math.max(
      0,
      Number(item.plannedAmount) - Number(item.paidAmount || 0)
    );

    setPayingItem(item);
    setPaidAmountInput(String(remaining));
    setPaymentMethodInput("TRANSFER");
    setPaymentReferenceInput("");
    setPaymentDateInput(dateValue());
  }

  async function submitManualPaid() {
    if (!payingItem) return;

    const amount = Number(paidAmountInput);
    const remaining = Math.max(
      0,
      Number(payingItem.plannedAmount) - Number(payingItem.paidAmount || 0)
    );

    if (!Number.isFinite(amount) || amount <= 0 || amount > remaining) {
      setError("Nominal realisasi tidak valid atau melebihi sisa anggaran.");
      return;
    }

    setPayingSaving(true);
    setError("");

    try {
      const res = await fetch("/api/finance/daily-payment", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "mark-manual-paid",
          itemId: payingItem.id,
          paidAmount: amount,
          paymentDate: paymentDateInput,
          paymentMethod: paymentMethodInput,
          paymentReference: paymentReferenceInput,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal menyimpan realisasi.");
      }

      setPayingItem(null);
      setNotice("Realisasi pembayaran berhasil dicatat.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan realisasi.");
    } finally {
      setPayingSaving(false);
    }
  }

  const todayPlans = plans.filter(
    (p) => dateValue(new Date(p.planDate)) === dateValue()
  );

  const todayBudget = todayPlans
    .flatMap((p) => p.items)
    .reduce((s, i) => s + Number(i.plannedAmount || 0), 0);

  const todayPaid = todayPlans
    .flatMap((p) => p.items)
    .reduce((s, i) => s + Number(i.paidAmount || 0), 0);

  const overdue = payables.filter(
    (p) =>
      p.dueDate &&
      new Date(p.dueDate).getTime() <
        new Date(`${dateValue()}T00:00:00`).getTime()
  );

  const paymentRows = useMemo(() => {
    const rows = filteredPlans.flatMap((plan) =>
      plan.items.map((item) => {
        const payable = payables.find((p) => p.id === item.payableId);

        return {
          id: item.id,
          planId: plan.id,
          requestDate: plan.planDate,
          supplier: item.supplierName || "-",
          outlet: item.outletName || payable?.outletName || "-",
          invoiceDate: item.invoiceDate ?? payable?.invoiceDate ?? null,
          description: item.description || "-",
          reference: item.referenceNumber?.trim() || "-",
          note: plan.note?.trim() || "-",
          amount: Number(item.plannedAmount || 0),
          dueDate: item.dueDate || null,
          method: item.paymentMethod || "",
          status: item.status,
          sourceType: item.sourceType,
          ket:
            item.paymentNote ||
            (item.dueDate ? "DUE DATE" : item.paymentMethod || "-"),
        };
      })
    );

    const visible = rows.filter((row) => {
      if (needFilter === "TODAY") {
        return dateValue(new Date(row.requestDate)) === dateValue();
      }

      if (needFilter === "DATE") {
        return (
          !filterDate ||
          dateValue(new Date(row.requestDate)) === filterDate
        );
      }

      return true;
    });

    const groupTotals = new Map<string, number>();

    visible.forEach((row) => {
      const key = `${row.planId}|${row.supplier}|${row.outlet}`;
      groupTotals.set(key, (groupTotals.get(key) || 0) + row.amount);
    });

    const seen = new Set<string>();

    return visible.map((row) => {
      const key = `${row.planId}|${row.supplier}|${row.outlet}`;
      const firstInGroup = !seen.has(key);
      seen.add(key);

      return {
        ...row,
        groupTotal: groupTotals.get(key) || row.amount,
        showGroupTotal: firstInGroup,
      };
    });
  }, [filteredPlans, payables, needFilter, filterDate]);

  const grandTotal = paymentRows.reduce((sum, row) => sum + row.amount, 0);

  const uniqueRequestDates = Array.from(
    new Set(paymentRows.map((row) => dateValue(new Date(row.requestDate))))
  );

  const pdfDate =
    uniqueRequestDates.length === 1
      ? uniqueRequestDates[0] === dateValue()
        ? "HARI INI"
        : dateLabel(uniqueRequestDates[0])
      : uniqueRequestDates.length > 1
        ? "BERBAGAI TANGGAL"
        : filterDate === dateValue()
          ? "HARI INI"
          : dateLabel(filterDate);

  const submissionNeed =
    planDate === dateValue() ? "HARI INI" : dateLabel(planDate);

  function exportPaymentPdf() {
    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });

    const pageWidth = doc.internal.pageSize.getWidth();

    doc.setFont("helvetica", "bold");
    doc.setFontSize(19);
    doc.setTextColor(18, 25, 35);
    doc.text("ANGGARAN PEMBAYARAN SUPPLIER", 10, 16);

    doc.setFont("helvetica", "italic");
    doc.setFontSize(10);
    doc.text("Pengajuan dari Team Purchasing", 10, 23);

    doc.setDrawColor(20, 35, 48);
    doc.setLineWidth(0.45);
    doc.line(10, 25, 170, 25);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text("Keperluan :", pageWidth - 88, 14);

    doc.setFillColor(255, 222, 222);
    doc.roundedRect(pageWidth - 69, 9, 48, 7, 1.5, 1.5, "F");

    doc.setTextColor(160, 45, 55);
    doc.text(pdfDate, pageWidth - 65, 14);

    doc.setFillColor(255, 245, 210);
    doc.setDrawColor(20, 20, 20);
    doc.setLineWidth(0.7);
    doc.rect(pageWidth - 82, 20, 72, 9, "FD");

    doc.setTextColor(20, 20, 20);
    doc.setFontSize(10);
    doc.setFont("helvetica", "bolditalic");
    doc.text("Grand Total", pageWidth - 79, 26);

    doc.setFont("helvetica", "bold");
    doc.text(
      money(grandTotal).replace("Rp", "Rp "),
      pageWidth - 13,
      26,
      { align: "right" }
    );

    const body = paymentRows.map((row, index) => [
      String(index + 1),
      dateLabel(dateValue(new Date(row.requestDate))),
      row.supplier,
      row.outlet,
      row.invoiceDate
        ? dateLabel(dateValue(new Date(row.invoiceDate)))
        : "-",
      row.description,
      row.reference || "-",
      money(row.amount).replace("Rp", "").trim(),
      row.showGroupTotal
        ? money(row.groupTotal).replace("Rp", "").trim()
        : "",
      "",
      row.ket || "-",
      row.note || "-",
    ]);

    autoTable(doc, {
      startY: 34,
      head: [[
        "No.",
        "Tanggal",
        "Supplier",
        "Outlet",
        "Tanggal Invoice",
        "Produk",
        "Nomor Referensi",
        "Tagihan",
        "Total Tagihan",
        "Checklist",
        "KET",
        "Catatan",
      ]],
      body,
      theme: "grid",
      margin: { left: 6, right: 6, bottom: 12 },
      styles: {
        font: "helvetica",
        fontSize: 6.5,
        cellPadding: 1.7,
        textColor: [25, 35, 45],
        lineColor: [205, 220, 215],
        lineWidth: 0.15,
        valign: "middle",
        overflow: "linebreak",
      },
      headStyles: {
        fillColor: [25, 58, 82],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        halign: "center",
        fontSize: 6.5,
      },
      alternateRowStyles: { fillColor: [232, 250, 250] },
      columnStyles: {
        0: { halign: "center", cellWidth: 8 },
        1: { cellWidth: 19 },
        2: { cellWidth: 34 },
        3: { cellWidth: 29 },
        4: { cellWidth: 23 },
        5: { cellWidth: 43 },
        6: { cellWidth: 28 },
        7: { halign: "right", cellWidth: 22 },
        8: { halign: "right", cellWidth: 25, fontStyle: "bold" },
        9: { halign: "center", cellWidth: 15, fillColor: [235, 158, 160] },
        10: { halign: "center", cellWidth: 22, fontStyle: "bold" },
        11: { cellWidth: "auto" },
      },
      didParseCell(data) {
        if (data.section === "body" && data.column.index === 8) {
          data.cell.styles.fontStyle = "bold";
        }

        if (data.section === "body" && data.column.index === 9) {
          data.cell.styles.fillColor = [235, 158, 160];
          data.cell.text = [];
        }
      },
      didDrawCell(data) {
        if (data.section === "body" && data.column.index === 9) {
          const size = 4.2;
          const x = data.cell.x + (data.cell.width - size) / 2;
          const y = data.cell.y + (data.cell.height - size) / 2;

          doc.setDrawColor(20, 20, 20);
          doc.setLineWidth(0.45);
          doc.rect(x, y, size, size);

          if (checklist[paymentRows[data.row.index]?.id]) {
            doc.setLineWidth(0.7);
            doc.line(x + 0.8, y + 2.2, x + 1.8, y + 3.2);
            doc.line(x + 1.8, y + 3.2, x + 3.6, y + 0.9);
          }
        }
      },
      didDrawPage() {
        doc.setDrawColor(43, 112, 80);
        doc.setLineWidth(0.35);
        doc.rect(
          5,
          5,
          pageWidth - 10,
          doc.internal.pageSize.getHeight() - 10
        );
      },
    });

    doc.save(`Anggaran-Pembayaran-Supplier-${dateValue()}.pdf`);
  }

  return (
    <div className="min-h-screen bg-[var(--erp-panel-tone-f6f5f6)] px-3 py-5 text-slate-900 transition-colors dark:bg-[var(--erp-tone-0f0b12)] dark:text-slate-100 sm:px-5 lg:px-7">
      <div className="mx-auto max-w-[1800px] space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="mb-3 flex flex-wrap gap-2">
              <button
                onClick={() => {
                  window.location.href = "/finance/dashboard";
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-card px-3 py-2 text-xs font-bold text-slate-700 shadow-sm transition hover:border-emerald-500 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ArrowLeft size={15} /> Kembali ke Dashboard
              </button>

              <button
                onClick={() => {
                  window.location.href = "/finance/reports";
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-700 bg-emerald-700 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-600"
              >
                <BarChart3 size={15} /> Laporan Finance
              </button>
            </div>

            <div className="mb-1 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.22em] text-emerald-700 dark:text-emerald-400">
              <CircleDollarSign size={15} /> Finance & Accounting
            </div>

            <h1 className="text-3xl font-black tracking-tight sm:text-[38px]">
              ANGGARAN PEMBAYARAN SUPPLIER
            </h1>

            <p className="mt-1 max-w-[760px] border-b-2 border-slate-800 pb-1 text-base italic text-slate-700 dark:border-slate-300 dark:text-slate-300">
              Pengajuan dari Team Purchasing
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <label className="block text-right text-xs font-bold">
                Keperluan · mengikuti tanggal pengajuan
              </label>
              <div className="rounded-full border border-rose-200 bg-rose-100 px-4 py-1.5 text-center text-xs font-black tracking-wide text-rose-800 shadow-sm dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                {submissionNeed}
              </div>
            </div>

            <div className="min-w-[220px] border-2 border-black bg-[#fff2cf] px-3 py-1.5 text-slate-900 shadow-[2px_2px_0_#d4c6a0] dark:border-amber-300 dark:bg-[#3a301d] dark:text-amber-50 dark:shadow-[2px_2px_0_#17130c]">
              <div className="flex items-center justify-between gap-5">
                <span className="text-base font-black italic">Grand Total</span>
                <span className="text-lg font-black tabular-nums">
                  {money(grandTotal)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertCircle size={17} />
            {error}
            <button className="ml-auto" onClick={() => setError("")}>
              <X size={16} />
            </button>
          </div>
        )}

        {notice && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200">
            <CheckCircle2 size={17} />
            {notice}
            <button className="ml-auto" onClick={() => setNotice("")}>
              <X size={16} />
            </button>
          </div>
        )}

        <section className="overflow-hidden border border-[var(--erp-tone-553f66)] bg-card shadow-[0_8px_28px_rgba(17,64,44,.09)] dark:border-emerald-900 dark:bg-[var(--erp-tone-1a1320)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 bg-[var(--erp-panel-tone-faf9fb)] px-4 py-3 dark:border-emerald-900/70 dark:bg-[var(--erp-tone-201827)]">
            <div>
              <h2 className="font-black tracking-wide">
                DAFTAR ANGGARAN PEMBAYARAN
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {paymentRows.length} baris pengajuan · {pdfDate}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {needFilter === "DATE" && (
                <input
                  type="date"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-card px-3 py-2 text-xs text-slate-800 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              )}

              <div className="relative">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari supplier / outlet..."
                  className="w-48 rounded-lg border border-slate-300 bg-card py-2 pl-8 pr-3 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 sm:w-60"
                />
              </div>

              <button
                onClick={exportPaymentPdf}
                disabled={!paymentRows.length}
                className="inline-flex items-center gap-2 rounded-lg bg-[#183b53] px-3.5 py-2 text-xs font-bold text-white shadow hover:bg-[#244f6d] disabled:opacity-40"
              >
                <Download size={15} /> Download PDF
              </button>

              <button
                onClick={() => setShowComposer((v) => !v)}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-600"
              >
                <Plus size={15} /> Buat Pengajuan
              </button>

              <button
                onClick={() => void load()}
                className="rounded-lg border border-slate-300 bg-card p-2 text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RefreshCw size={15} />
              </button>
            </div>
          </div>

          {loading ? (
            <div className="p-14 text-center text-sm text-slate-500 dark:text-slate-400">
              Memuat data anggaran pembayaran...
            </div>
          ) : paymentRows.length === 0 ? (
            <div className="p-14 text-center text-sm text-slate-500 dark:text-slate-400">
              <ClipboardCheck size={30} className="mx-auto mb-2 text-emerald-600" />
              Belum ada pengajuan untuk filter ini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1500px] border-collapse text-left text-[12px]">
                <thead>
                  <tr className="bg-[#193b55] text-white">
                    {[
                      "No.",
                      "Tanggal",
                      "Supplier",
                      "Outlet",
                      "Tanggal Invoice",
                      "Produk",
                      "Nomor Referensi",
                      "Tagihan",
                      "Total Tagihan",
                      "Checklist",
                      "KET",
                      "Catatan",
                    ].map((h) => (
                      <th
                        key={h}
                        className="whitespace-nowrap border-r border-white/10 px-2.5 py-3 text-center text-[11px] font-bold"
                      >
                        {h}
                        <span className="ml-2 text-[9px] text-slate-300/80">▾</span>
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {paymentRows.map((row, index) => (
                    <tr
                      key={row.id}
                      className={`${
                        index % 2 === 0
                          ? "bg-[#e8fafa] dark:bg-[var(--erp-tone-271d2f)]"
                          : "bg-card dark:bg-[var(--erp-tone-1e1625)]"
                      } border-b border-[#d6eeee] text-slate-800 transition-colors hover:bg-[var(--erp-panel-tone-e6e3e9)] dark:border-emerald-900/50 dark:text-slate-100 dark:hover:bg-[var(--erp-tone-2f2338)]`}
                    >
                      <td className="px-2.5 py-2 text-center tabular-nums">
                        {index + 1}
                      </td>

                      <td className="whitespace-nowrap px-2.5 py-2">
                        {dateLabel(dateValue(new Date(row.requestDate)))}
                      </td>

                      <td className="px-2.5 py-2 font-medium">{row.supplier}</td>
                      <td className="px-2.5 py-2">{row.outlet}</td>

                      <td className="whitespace-nowrap px-2.5 py-2 text-center">
                        {row.invoiceDate
                          ? dateLabel(dateValue(new Date(row.invoiceDate)))
                          : "-"}
                      </td>

                      <td className="max-w-[260px] px-2.5 py-2">
                        {row.description}
                      </td>

                      <td className="max-w-[180px] break-words px-2.5 py-2 text-center font-medium">
                        {row.reference || "-"}
                      </td>

                      <td className="whitespace-nowrap px-2.5 py-2 text-right tabular-nums">
                        {money(row.amount).replace("Rp", "").trim()}
                      </td>

                      <td className="whitespace-nowrap px-2.5 py-2 text-right font-extrabold tabular-nums">
                        {row.showGroupTotal
                          ? money(row.groupTotal).replace("Rp", "").trim()
                          : ""}
                      </td>

                      <td className="bg-[#e99a9d] px-2.5 py-1 text-center dark:bg-[#743b43]">
                        <input
                          aria-label={`Checklist ${row.supplier}`}
                          type="checkbox"
                          checked={!!checklist[row.id]}
                          onChange={(e) =>
                            setChecklist((old) => ({
                              ...old,
                              [row.id]: e.target.checked,
                            }))
                          }
                          className="h-[18px] w-[18px] cursor-pointer accent-slate-950"
                        />
                      </td>

                      <td className="px-2.5 py-2 text-center">
                        <button
                          onClick={() =>
                            setKetEditor({
                              id: row.id,
                              value: row.ket === "-" ? "" : row.ket,
                            })
                          }
                          title="Edit keterangan"
                          className="inline-flex max-w-[150px] items-center gap-1 rounded-lg px-2 py-1 font-bold transition hover:bg-amber-100 hover:text-amber-800 dark:hover:bg-amber-950/50 dark:hover:text-amber-200"
                        >
                          <span className="truncate">{row.ket || "-"}</span>
                          <Pencil size={11} />
                        </button>
                      </td>

                      <td className="max-w-[240px] whitespace-pre-wrap break-words px-2.5 py-2">
                        {row.note || "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-emerald-100 bg-[var(--erp-panel-tone-faf9fb)] px-4 py-2.5 text-[11px] text-slate-500 dark:border-emerald-900/70 dark:bg-[var(--erp-tone-201827)] dark:text-slate-400">
            <span>Checklist bersifat penanda visual untuk daftar pembayaran.</span>
            <span className="font-bold text-slate-700 dark:text-slate-200">
              {paymentRows.length} transaksi · {money(grandTotal)}
            </span>
          </div>
        </section>

        {showComposer && (
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(380px,.85fr)]">
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-card shadow-[0_18px_50px_rgba(15,45,35,.08)] dark:border-slate-700 dark:bg-[#111c25]">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                <div>
                  <div className="flex items-center gap-2 font-bold">
                    <FilePlus2 className="text-emerald-600" size={19} />
                    Susun Pengajuan Pembayaran
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Tambahkan beberapa tagihan untuk disimpan sebagai satu rencana.
                  </p>
                </div>
                <button
                  onClick={() => setShowComposer(false)}
                  className="rounded-lg p-2 transition hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X size={17} />
                </button>
              </div>

              <div className="space-y-4 p-5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={labelClass}>
                    Tanggal pengajuan
                    <input
                      type="date"
                      value={planDate}
                      onChange={(e) => setPlanDate(e.target.value)}
                      className={inputClass}
                    />
                  </label>

                  <label className={labelClass}>
                    Nama pengajuan
                    <input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className={inputClass}
                    />
                  </label>
                </div>

                <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
                  <button
                    onClick={() => {
                      setSourceType("PAYABLE");
                      setPayableId("");
                      setPlannedAmount("");
                    }}
                    className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                      sourceType === "PAYABLE"
                        ? "bg-card text-emerald-700 shadow-sm dark:bg-[var(--erp-tone-281f2f)] dark:text-emerald-300"
                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                    }`}
                  >
                    Ambil dari data utang
                  </button>

                  <button
                    onClick={() => {
                      setSourceType("MANUAL");
                      setPayableId("");
                      setPlannedAmount("");
                    }}
                    className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                      sourceType === "MANUAL"
                        ? "bg-card text-emerald-700 shadow-sm dark:bg-[var(--erp-tone-281f2f)] dark:text-emerald-300"
                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                    }`}
                  >
                    Input manual
                  </button>
                </div>

                {sourceType === "PAYABLE" ? (
                  <div className="space-y-3">
                    <label className={labelClass}>
                      Cari & pilih tagihan supplier
                    </label>

                    <div className="relative">
                      <Search
                        size={17}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                      />

                      <input
                        value={
                          payablePickerOpen
                            ? payableSearch
                            : selectedPayable
                              ? `${selectedPayable.supplierName} · ${selectedPayable.invoiceNumber}`
                              : payableSearch
                        }
                        onFocus={() => {
                          setPayablePickerOpen(true);
                          setPayableSearch("");
                        }}
                        onChange={(e) => {
                          setPayableSearch(e.target.value);
                          setPayablePickerOpen(true);
                          setPayableId("");
                        }}
                        placeholder="Ketik nama supplier, nomor invoice, PO, atau outlet..."
                        className="w-full rounded-xl border border-slate-200 bg-card py-3 pl-10 pr-4 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                      />

                      {payablePickerOpen && (
                        <div className="absolute z-30 mt-2 max-h-72 w-full overflow-y-auto rounded-2xl border border-slate-200 bg-card p-2 shadow-2xl dark:border-slate-700 dark:bg-[var(--erp-tone-1f1923)]">
                          <div className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            {filteredPayables.length} tagihan ditemukan
                          </div>

                          {filteredPayables.length ? (
                            filteredPayables.map((p) => (
                              <button
                                type="button"
                                key={p.id}
                                onClick={() => {
                                  setPayableId(String(p.id));
                                  setPayableSearch("");
                                  setPayablePickerOpen(false);
                                  setPlannedAmount(String(p.outstanding));
                                  setInvoiceDate(
                                    p.invoiceDate
                                      ? dateValue(new Date(p.invoiceDate))
                                      : ""
                                  );
                                }}
                                className={`mb-1 flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-3 text-left transition ${
                                  String(p.id) === payableId
                                    ? "border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40"
                                    : "border-transparent hover:border-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                                }`}
                              >
                                <span className="min-w-0">
                                  <span className="block truncate text-sm font-bold text-slate-800 dark:text-slate-100">
                                    {p.supplierName}
                                  </span>
                                  <span className="mt-1 block truncate text-[11px] text-slate-500 dark:text-slate-400">
                                    Invoice {p.invoiceNumber} · PO{" "}
                                    {p.transactionNumber || "-"} · {p.outletName}
                                  </span>
                                </span>

                                <span className="shrink-0 text-right">
                                  <span className="block text-xs font-black text-emerald-700 dark:text-emerald-400">
                                    {money(p.outstanding)}
                                  </span>
                                  <span className="text-[10px] text-slate-400">
                                    Sisa tagihan
                                  </span>
                                </span>
                              </button>
                            ))
                          ) : (
                            <div className="p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                              Tidak ada tagihan yang cocok.
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {selectedPayable && (
                      <>
                        <div className="grid gap-2 rounded-2xl border border-emerald-100 bg-emerald-50/80 p-4 text-xs dark:border-emerald-900 dark:bg-emerald-950/25 sm:grid-cols-3">
                          <div>
                            <span className={secondaryText}>
                              Nomor PO / referensi
                            </span>
                            <div className="mt-1 font-bold text-slate-800 dark:text-slate-100">
                              {selectedPayable.transactionNumber ||
                                selectedPayable.invoiceNumber}
                            </div>
                          </div>

                          <div>
                            <span className={secondaryText}>Outlet</span>
                            <div className="mt-1 font-bold text-slate-800 dark:text-slate-100">
                              {selectedPayable.outletName || "Pusat"}
                            </div>
                          </div>

                          <div>
                            <span className={secondaryText}>Sisa utang</span>
                            <div className="mt-1 font-black text-emerald-700 dark:text-emerald-400">
                              {money(selectedPayable.outstanding)}
                            </div>
                          </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className={labelClass}>
                            Tanggal invoice{" "}
                            <span className="font-normal text-emerald-600 dark:text-emerald-400">
                              · otomatis, bisa diedit
                            </span>
                            <input
                              type="date"
                              value={invoiceDate}
                              onChange={(e) => setInvoiceDate(e.target.value)}
                              className={inputClass}
                            />
                          </label>

                          <label className={labelClass}>
                            Tanggal jatuh tempo
                            <input
                              type="date"
                              value={dueDate}
                              onChange={(e) => setDueDate(e.target.value)}
                              className={inputClass}
                            />
                          </label>
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className={labelClass}>
                      Nama supplier / penerima
                      <input
                        value={supplierName}
                        onChange={(e) => setSupplierName(e.target.value)}
                        placeholder="Nama supplier atau penerima"
                        className={inputClass}
                      />
                    </label>

                    <label className={labelClass}>
                      Outlet / lokasi tagihan
                      <input
                        value={manualOutlet}
                        onChange={(e) => setManualOutlet(e.target.value)}
                        placeholder="Contoh: Gudang Sunter / Gangnam Ciputra"
                        className={inputClass}
                      />
                    </label>

                    <label className={labelClass}>
                      Nomor referensi
                      <input
                        value={referenceNumber}
                        onChange={(e) => setReferenceNumber(e.target.value)}
                        placeholder="Nomor PO / invoice"
                        className={inputClass}
                      />
                    </label>

                    <label className={labelClass}>
                      Tanggal invoice
                      <input
                        type="date"
                        value={invoiceDate}
                        onChange={(e) => setInvoiceDate(e.target.value)}
                        className={inputClass}
                      />
                    </label>

                    <label className={`${labelClass} sm:col-span-2`}>
                      Produk / keterangan
                      <input
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Nama produk atau keterangan pembayaran"
                        className={inputClass}
                      />
                    </label>

                    <label className={labelClass}>
                      Tanggal jatuh tempo
                      <input
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        className={inputClass}
                      />
                    </label>
                  </div>
                )}

                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <label className={`${labelClass} flex-1`}>
                    Nominal tagihan (Rp)
                    <input
                      type="number"
                      min="1"
                      value={plannedAmount}
                      onChange={(e) => setPlannedAmount(e.target.value)}
                      placeholder="Masukkan nominal"
                      className={inputClass}
                    />
                  </label>

                  <button
                    onClick={addDraftItem}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white transition hover:bg-slate-800 dark:bg-emerald-700 dark:hover:bg-emerald-600"
                  >
                    <Plus size={17} /> Tambah ke pengajuan
                  </button>
                </div>

                {draftItems.length > 0 && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
                    <div className="mb-2 flex items-center justify-between text-sm font-bold text-emerald-800 dark:text-emerald-300">
                      <span>Daftar pengajuan ({draftItems.length})</span>
                      <span>{money(draftTotal)}</span>
                    </div>

                    {draftItems.map((item) => (
                      <div
                        key={item.key}
                        className="flex items-center gap-3 border-b border-emerald-100 py-2 text-xs text-slate-800 last:border-0 dark:border-emerald-900/60 dark:text-slate-100"
                      >
                        <div className="min-w-0 flex-1">
                          <b>{item.supplierName}</b>
                          <div className="truncate text-slate-500 dark:text-slate-400">
                            {item.description} · {item.outletName || "Pusat"} ·
                            Ref {item.referenceNumber?.trim() || "-"} · Invoice{" "}
                            {dateLabel(item.invoiceDate || "")}
                          </div>
                        </div>

                        <b className="shrink-0">{money(item.plannedAmount)}</b>

                        <button
                          onClick={() =>
                            setDraftItems((old) =>
                              old.filter((x) => x.key !== item.key)
                            )
                          }
                          className="rounded-lg p-1 text-rose-600 transition hover:bg-rose-100 dark:hover:bg-rose-950/50"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <label className={labelClass}>
                  Catatan
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={2}
                    placeholder="Catatan untuk seluruh pengajuan ini..."
                    className={inputClass}
                  />
                </label>

                <button
                  disabled={saving || !draftItems.length}
                  onClick={savePlan}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-700 to-teal-700 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-900/10 transition hover:from-emerald-600 hover:to-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? (
                    <RefreshCw className="animate-spin" size={17} />
                  ) : (
                    <ShieldCheck size={17} />
                  )}
                  Simpan Anggaran Pembayaran
                </button>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-card p-5 shadow-[0_18px_50px_rgba(15,45,35,.08)] dark:border-slate-700 dark:bg-[#111c25]">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="font-bold">Tagihan Belum Lunas</h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Sumber data Purchase Payable
                  </p>
                </div>
                <ReceiptText className="text-amber-600" />
              </div>

              <div className="mb-3 flex justify-between text-xs text-slate-700 dark:text-slate-300">
                <span>{payables.length} tagihan tersedia</span>
                <b>{money(payables.reduce((s, p) => s + p.outstanding, 0))}</b>
              </div>

              <div className="max-h-[520px] space-y-2 overflow-y-auto pr-1">
                {payables.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      setSourceType("PAYABLE");
                      setPayableId(String(p.id));
                      setPlannedAmount(String(p.outstanding));
                      setInvoiceDate(
                        p.invoiceDate
                          ? dateValue(new Date(p.invoiceDate))
                          : ""
                      );
                    }}
                    className="w-full rounded-xl border border-slate-100 bg-card p-3 text-left transition hover:border-emerald-300 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/30"
                  >
                    <div className="flex justify-between gap-2">
                      <b className="truncate text-sm text-slate-800 dark:text-slate-100">
                        {p.supplierName}
                      </b>
                      <b className="shrink-0 text-xs text-emerald-700 dark:text-emerald-400">
                        {money(p.outstanding)}
                      </b>
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {p.invoiceNumber} · {p.outletName}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-card shadow-[0_18px_50px_rgba(15,45,35,.08)] dark:border-slate-700 dark:bg-[#111c25]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 dark:border-slate-800">
            <div>
              <h2 className="font-bold">Riwayat & Realisasi Pembayaran</h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Otomatis menampilkan pengajuan hari berjalan. Gunakan filter
                untuk melihat tanggal lain.
              </p>
            </div>

            <label className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <CalendarDays size={15} /> Filter tanggal
              <input
                type="date"
                value={filterDate}
                onChange={(e) => {
                  setFilterDate(e.target.value);
                  setNeedFilter("DATE");
                }}
                className="rounded-xl border border-slate-200 bg-card px-3 py-2 text-xs text-slate-800 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <button
                onClick={() => {
                  setFilterDate(dateValue());
                  setNeedFilter("TODAY");
                }}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Hari ini
              </button>
            </label>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Memuat riwayat...
            </div>
          ) : filteredPlans.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Belum ada riwayat pengajuan.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredPlans.map((plan) => {
                const total = plan.items.reduce(
                  (s, i) => s + Number(i.plannedAmount || 0),
                  0
                );

                const paid = plan.items.reduce(
                  (s, i) => s + Number(i.paidAmount || 0),
                  0
                );

                return (
                  <div key={plan.id} className="p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <b>{plan.title}</b>
                          <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            {plan.status}
                          </span>
                        </div>

                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {dateLabel(plan.planDate)} · {plan.items.length} item
                        </p>

                        {plan.note?.trim() && (
                          <p className="mt-1 max-w-2xl whitespace-pre-wrap text-xs text-slate-500 dark:text-slate-400">
                            Catatan: {plan.note}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <b className="mr-2 text-sm">
                          {money(total)}{" "}
                          <span className="font-normal text-slate-400">
                            / {money(paid)}
                          </span>
                        </b>

                        {plan.status === "DRAFT" && (
                          <button
                            onClick={() => void updatePlan("approve-plan", plan.id)}
                            className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-500"
                          >
                            <BadgeCheck size={14} className="mr-1 inline" />
                            Setujui
                          </button>
                        )}

                        {plan.status !== "CANCELLED" && paid === 0 && (
                          <button
                            onClick={() => void updatePlan("cancel-plan", plan.id)}
                            className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
                          >
                            Batalkan
                          </button>
                        )}

                        <button
                          disabled={deletingPlanId === plan.id || paid > 0}
                          onClick={() => setDeleteConfirmPlanId(plan.id)}
                          title={
                            paid > 0
                              ? "Riwayat dengan realisasi tidak dapat dihapus"
                              : "Hapus riwayat"
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
                        >
                          {deletingPlanId === plan.id ? (
                            <RefreshCw size={13} className="animate-spin" />
                          ) : (
                            <Trash2 size={13} />
                          )}
                          Hapus
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full min-w-[760px] text-left text-xs">
                        <thead className="text-[10px] uppercase text-slate-400">
                          <tr>
                            {[
                              "Supplier",
                              "Keterangan",
                              "Jatuh tempo",
                              "Anggaran",
                              "Realisasi",
                              "Status",
                              "Aksi",
                            ].map((x) => (
                              <th key={x} className="pb-2">
                                {x}
                              </th>
                            ))}
                          </tr>
                        </thead>

                        <tbody>
                          {plan.items.map((item) => (
                            <tr
                              key={item.id}
                              className="border-t border-slate-100 text-slate-800 dark:border-slate-800 dark:text-slate-200"
                            >
                              <td className="py-3 font-semibold">
                                {item.supplierName}
                              </td>

                              <td className="py-3 text-slate-500 dark:text-slate-400">
                                {item.description}
                                <div className="text-[10px]">
                                  Ref: {item.referenceNumber?.trim() || "-"}
                                </div>
                              </td>

                              <td className="py-3">
                                {dateLabel(item.dueDate || "")}
                              </td>

                              <td className="py-3 font-semibold">
                                {money(item.plannedAmount)}
                              </td>

                              <td className="py-3 font-semibold">
                                {money(item.paidAmount)}
                              </td>

                              <td className="py-3">{item.status}</td>

                              <td className="py-3">
                                {item.sourceType === "MANUAL" &&
                                item.status !== "PAID" &&
                                plan.status !== "CANCELLED" ? (
                                  <button
                                    onClick={() => openPaymentModal(item)}
                                    className="rounded-lg bg-slate-900 px-2.5 py-1.5 font-semibold text-white transition hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                                  >
                                    Catat bayar
                                  </button>
                                ) : item.sourceType === "PAYABLE" ? (
                                  <span className="text-[10px] text-slate-400">
                                    Ikuti pembayaran supplier
                                  </span>
                                ) : (
                                  <Check size={15} className="text-emerald-600" />
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {deleteConfirmPlanId !== null && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-rose-200 bg-card p-6 text-slate-900 shadow-2xl dark:border-rose-900 dark:bg-[#111c30] dark:text-slate-100">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
              <Trash2 size={22} />
            </div>

            <h3 className="mt-4 text-center text-lg font-black">
              Hapus riwayat pengajuan?
            </h3>

            <p className="mt-2 text-center text-sm text-slate-500 dark:text-slate-400">
              Riwayat dan seluruh item di dalamnya akan dihapus permanen.
              Pengajuan yang sudah memiliki realisasi pembayaran tidak dapat
              dihapus.
            </p>

            <div className="mt-6 flex justify-center gap-2">
              <button
                onClick={() => setDeleteConfirmPlanId(null)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold transition hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Batal
              </button>

              <button
                disabled={deletingPlanId !== null}
                onClick={() => void deletePlan(deleteConfirmPlanId)}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-rose-500 disabled:opacity-50"
              >
                {deletingPlanId !== null ? (
                  <RefreshCw size={15} className="animate-spin" />
                ) : (
                  <Trash2 size={15} />
                )}
                Hapus permanen
              </button>
            </div>
          </div>
        </div>
      )}

      {ketEditor && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-card p-5 text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-[#111c30] dark:text-slate-100">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-xs font-bold uppercase tracking-widest text-amber-600 dark:text-amber-400">
                  Edit keterangan
                </div>
                <h3 className="mt-1 text-xl font-black">KET Pembayaran</h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Isi bebas, misalnya DUE DATE, COD, CBD, atau catatan lain.
                </p>
              </div>

              <button
                onClick={() => setKetEditor(null)}
                className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <input
              autoFocus
              value={ketEditor.value}
              onChange={(e) =>
                setKetEditor((old) =>
                  old ? { ...old, value: e.target.value } : old
                )
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") void saveKet();
              }}
              placeholder="Masukkan KET..."
              className="mt-5 w-full rounded-xl border border-slate-200 bg-card px-4 py-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
            />

            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setKetEditor(null)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold transition hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Batal
              </button>

              <button
                disabled={ketSaving}
                onClick={() => void saveKet()}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-500 disabled:opacity-50"
              >
                {ketSaving ? (
                  <RefreshCw size={15} className="animate-spin" />
                ) : (
                  <CheckCircle2 size={15} />
                )}
                Simpan KET
              </button>
            </div>
          </div>
        </div>
      )}

      {payingItem && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-card text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-[#111c30] dark:text-slate-100">
            <div className="flex items-start justify-between border-b border-slate-100 p-5 dark:border-slate-800">
              <div>
                <div className="text-xs font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                  Konfirmasi realisasi
                </div>
                <h3 className="mt-1 text-xl font-black">Catat Pembayaran</h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {payingItem.supplierName} · {payingItem.description}
                </p>
              </div>

              <button
                onClick={() => setPayingItem(null)}
                className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-3 dark:bg-slate-900">
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Anggaran
                  </div>
                  <b>{money(payingItem.plannedAmount)}</b>
                </div>

                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Sudah dibayar
                  </div>
                  <b className="text-emerald-600 dark:text-emerald-400">
                    {money(payingItem.paidAmount)}
                  </b>
                </div>
              </div>

              <label className={labelClass}>
                Nominal pembayaran sekarang (Rp)
                <input
                  type="number"
                  min="1"
                  value={paidAmountInput}
                  onChange={(e) => setPaidAmountInput(e.target.value)}
                  className={inputClass}
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className={labelClass}>
                  Tanggal pembayaran
                  <input
                    type="date"
                    value={paymentDateInput}
                    onChange={(e) => setPaymentDateInput(e.target.value)}
                    className={inputClass}
                  />
                </label>

                <label className={labelClass}>
                  Metode pembayaran
                  <select
                    value={paymentMethodInput}
                    onChange={(e) => setPaymentMethodInput(e.target.value)}
                    className={inputClass}
                  >
                    <option value="TRANSFER">Transfer</option>
                    <option value="CASH">Tunai</option>
                    <option value="COD">COD</option>
                    <option value="CBD">CBD</option>
                  </select>
                </label>
              </div>

              <label className={labelClass}>
                Nomor referensi / bukti transfer
                <input
                  value={paymentReferenceInput}
                  onChange={(e) => setPaymentReferenceInput(e.target.value)}
                  className={inputClass}
                />
              </label>

              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setPayingItem(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold transition hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  Batal
                </button>

                <button
                  disabled={payingSaving}
                  onClick={() => void submitManualPaid()}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                >
                  {payingSaving ? (
                    <RefreshCw className="animate-spin" size={16} />
                  ) : (
                    <CheckCircle2 size={16} />
                  )}
                  Simpan Realisasi
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}