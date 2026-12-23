"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  ReceiptText,
  X,
  Pencil,
  Save,
} from "lucide-react";

type EntryType =
  | "NET_SALES"
  | "SERVICE_CHARGE"
  | "PB1"
  | "REVENUE"
  | "EXPENSE";

type ManualEntry = {
  id: number;
  date: string;
  outletId: number | null;
  category: string;
  accountCode?: string | null;
  description?: string | null;
  amount: number;
  entryType: EntryType;
  outlet?: { name?: string } | null;
};

type Row = {
  outletId: number | null;
  outletName: string;
  outletCode: string;
  netSales: number;
  serviceCharge: number;
  pb1: number;
  purchases: number;
  waste: number;
  stockAdjustment: number;
  manualRevenue: number;
  manualExpense: number;
  revenue: number;
  cogs: number;
  grossProfit: number;
  cogsPercent: number;
  grossMarginPercent: number;
  expenses: number;
  netProfit: number;
  manualEntries?: ManualEntry[];
};

const money = (v: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(v || 0));

const number = (v: number) =>
  new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(
    Number(v || 0)
  );

const today = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });
const monthStart = () => `${today().slice(0, 7)}-01`;

const entryLabels: Record<EntryType, string> = {
  NET_SALES: "Net Sales",
  SERVICE_CHARGE: "Service Charge",
  PB1: "PB1",
  REVENUE: "Revenue",
  EXPENSE: "Expense",
};

const isRevenueType = (type: EntryType) =>
  ["NET_SALES", "SERVICE_CHARGE", "REVENUE"].includes(type);

const emptyForm = () => ({
  date: today(),
  outletId: "",
  entryType: "EXPENSE" as EntryType,
  category: "Operational Expense",
  accountCode: "",
  description: "",
  amount: "",
});

export default function FinancialReportPage() {
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());
  const [outletId, setOutletId] = useState("");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [manualOpen, setManualOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm());

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const q = new URLSearchParams({ from, to });
      if (outletId) q.set("outletId", outletId);

      const response = await fetch(`/api/financial-report?${q}`, {
        cache: "no-store",
      });
      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(json.message || "Gagal memuat laporan");
      }

      setData(json);
    } catch (e: any) {
      setError(e.message || "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }, [from, to, outletId]);

  useEffect(() => {
    void load();
  }, [load]);

  const outletOptions = (data?.outlets || []).filter(
    (o: any) => o.id !== null && o.id !== undefined
  );

  const rawRows: Row[] = (data?.rows || []).filter(
    (r: Row) => r.outletId !== null && r.outletId !== undefined
  );

  const manualEntries: ManualEntry[] = (data?.manualEntries || []).filter(
    (entry: ManualEntry) =>
      entry.outletId !== null &&
      entry.outletId !== undefined &&
      (!outletId || String(entry.outletId) === outletId)
  );

  const rows: Row[] = useMemo(() => {
    return rawRows.map((row) => {
      const entries = manualEntries.filter(
        (entry) => String(entry.outletId) === String(row.outletId)
      );

      const manualNetSales = entries
        .filter((entry) => entry.entryType === "NET_SALES")
        .reduce((sum, entry) => sum + Number(entry.amount || 0), 0);

      const manualServiceCharge = entries
        .filter((entry) => entry.entryType === "SERVICE_CHARGE")
        .reduce((sum, entry) => sum + Number(entry.amount || 0), 0);

      const manualPb1 = entries
        .filter((entry) => entry.entryType === "PB1")
        .reduce((sum, entry) => sum + Number(entry.amount || 0), 0);

      const netSales = Number(row.netSales || 0) + manualNetSales;
      const serviceCharge =
        Number(row.serviceCharge || 0) + manualServiceCharge;
      const pb1 = Number(row.pb1 || 0) + manualPb1;
      const manualRevenue = Number(row.manualRevenue || 0);
      const revenue = netSales + serviceCharge + manualRevenue;
      const cogs = Number(row.cogs || 0);
      const grossProfit = revenue - cogs;
      const expenses = Number(row.expenses || 0);
      const netProfit = grossProfit - expenses;

      return {
        ...row,
        netSales,
        serviceCharge,
        pb1,
        revenue,
        cogs,
        grossProfit,
        expenses,
        netProfit,
        cogsPercent: revenue ? (cogs / revenue) * 100 : 0,
        grossMarginPercent: revenue ? (grossProfit / revenue) * 100 : 0,
        manualEntries: entries,
      };
    });
  }, [rawRows, manualEntries]);

  const visibleRows = outletId
    ? rows.filter((row) => String(row.outletId) === outletId)
    : rows;

  const sumField = (key: keyof Row) =>
    visibleRows.reduce((sum, row) => sum + Number(row[key] || 0), 0);

  const total: any = {};
  [
    "netSales",
    "serviceCharge",
    "pb1",
    "purchases",
    "waste",
    "stockAdjustment",
    "manualRevenue",
    "manualExpense",
    "revenue",
    "cogs",
    "grossProfit",
    "expenses",
    "netProfit",
  ].forEach((key) => {
    total[key] = sumField(key as keyof Row);
  });

  total.cogsPercent = total.revenue ? (total.cogs / total.revenue) * 100 : 0;
  total.grossMarginPercent = total.revenue
    ? (total.grossProfit / total.revenue) * 100
    : 0;

  const openCreate = () => {
    setEditingId(null);
    setForm({
      ...emptyForm(),
      outletId: outletId || String(outletOptions[0]?.id || ""),
    });
    setManualOpen(true);
  };

  const openEdit = (entry: ManualEntry) => {
    setEditingId(entry.id);
    setForm({
      date: String(entry.date).slice(0, 10),
      outletId: String(entry.outletId ?? ""),
      entryType: entry.entryType,
      category: entry.category || "",
      accountCode: entry.accountCode || "",
      description: entry.description || "",
      amount: String(entry.amount ?? ""),
    });
    setManualOpen(true);
  };

  const saveManual = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!form.outletId) {
      alert("Pilih outlet terlebih dahulu.");
      return;
    }

    if (!Number.isFinite(Number(form.amount)) || Number(form.amount) <= 0) {
      alert("Nominal harus lebih besar dari 0.");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        ...form,
        outletId: Number(form.outletId),
        amount: Number(form.amount),
      };

      const response = await fetch(
        editingId
          ? `/api/financial-report?id=${editingId}`
          : "/api/financial-report",
        {
          method: editingId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const json = await response.json();
      if (!response.ok || !json.success) {
        throw new Error(json.message || "Gagal menyimpan entry");
      }

      setManualOpen(false);
      setEditingId(null);
      setForm(emptyForm());
      await load();
    } catch (e: any) {
      alert(e.message || "Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  };

  const deleteManual = async (id: number) => {
    if (!confirm("Hapus entry manual ini?")) return;

    try {
      const response = await fetch(`/api/financial-report?id=${id}`, {
        method: "DELETE",
      });
      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(json.message || "Gagal menghapus");
      }

      await load();
    } catch (e: any) {
      alert(e.message || "Gagal menghapus");
    }
  };

  const exportCsv = () => {
    const columns = [
      "Outlet",
      "Net Sales",
      "Service Charge",
      "PB1",
      "Manual Revenue",
      "Total Revenue",
      "Purchases / COGS",
      "Food Waste",
      "Stock Opname Adjustment",
      "Manual Expense",
      "Total Expense",
      "Gross Profit",
      "Net Profit",
    ];

    const body = visibleRows.map((row) => [
      row.outletName,
      row.netSales,
      row.serviceCharge,
      row.pb1,
      row.manualRevenue,
      row.revenue,
      row.cogs,
      row.waste,
      row.stockAdjustment,
      row.manualExpense,
      row.expenses,
      row.grossProfit,
      row.netProfit,
    ]);

    const csv = [columns, ...body]
      .map((line) =>
        line
          .map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`)
          .join(",")
      )
      .join("\n");

    const blob = new Blob(["\ufeff" + csv], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `Financial-Report-${from}-${to}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = async () => {
    if (!data || !visibleRows.length) {
      alert("Tidak ada data laporan untuk diekspor.");
      return;
    }

    try {
      const { default: jsPDF } = await import("jspdf");
      const { default: autoTable } = await import("jspdf-autotable");

      const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
      });

      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const left = 9;
      const right = 9;

      const colors = {
        green: [32, 78, 61] as [number, number, number],
        greenDark: [22, 54, 43] as [number, number, number],
        greenLight: [226, 237, 231] as [number, number, number],
        greenPale: [242, 247, 244] as [number, number, number],
        text: [42, 52, 47] as [number, number, number],
        muted: [112, 122, 116] as [number, number, number],
        border: [218, 226, 221] as [number, number, number],
        red: [180, 55, 55] as [number, number, number],
        white: [255, 255, 255] as [number, number, number],
      };

      const fmt = (value: number) =>
        new Intl.NumberFormat("id-ID", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(Number(value || 0));

      const columns = [
        "Code",
        "Description",
        ...visibleRows.map((row) => row.outletName),
        "Total - All Branch",
      ];

      const tableRows: any[] = [];

      const section = (label: string) => {
        tableRows.push([
          {
            content: label.toUpperCase(),
            colSpan: columns.length,
            styles: {
              fillColor: colors.greenLight,
              textColor: colors.greenDark,
              fontStyle: "bold",
              fontSize: 7,
              cellPadding: { top: 2.4, bottom: 2.4, left: 3, right: 2 },
            },
          },
        ]);
      };

      const line = (
        code: string,
        label: string,
        values: number[],
        options: { bold?: boolean; italic?: boolean; indent?: number } = {}
      ) => {
        const sum = values.reduce((a, b) => a + b, 0);
        const styles = {
          fontStyle: options.bold ? "bold" : "normal",
          textColor: sum < 0 ? colors.red : colors.text,
        };

        tableRows.push([
          { content: code, styles: { ...styles, textColor: colors.muted } },
          {
            content: `${options.indent ? "   " : ""}${label || "Unspecified"}`,
            styles,
          },
          ...values.map((value) => ({
            content: fmt(value),
            styles: {
              ...styles,
              halign: "right",
              textColor: value < 0 ? colors.red : colors.text,
            },
          })),
          {
            content: fmt(sum),
            styles: {
              ...styles,
              halign: "right",
              fontStyle: "bold",
              textColor: sum < 0 ? colors.red : colors.greenDark,
            },
          },
        ]);
      };

      const totalLine = (label: string, values: number[]) =>
        line("", label, values, { bold: true });

      const percentageLine = (label: string, values: number[]) => {
        const sum = values.reduce((a, b) => a + b, 0);
        const percentages = values.map((value, index) => {
          const revenue = visibleRows[index]?.revenue || 0;
          return revenue ? (value / revenue) * 100 : 0;
        });

        tableRows.push([
          { content: "", styles: { textColor: colors.muted } },
          { content: label, styles: { fontStyle: "italic", textColor: colors.muted } },
          ...percentages.map((value) => ({
            content: `${fmt(value)}%`,
            styles: { halign: "right", textColor: colors.muted, fontStyle: "italic" },
          })),
          {
            content: `${fmt(total.revenue ? (sum / total.revenue) * 100 : 0)}%`,
            styles: { halign: "right", textColor: colors.muted, fontStyle: "italic" },
          },
        ]);
      };

      const revenue = visibleRows.map((row) => row.revenue);
      const cogs = visibleRows.map((row) => row.cogs);
      const gross = visibleRows.map((row) => row.grossProfit);
      const expenses = visibleRows.map((row) => row.expenses);
      const profit = visibleRows.map((row) => row.netProfit);

      const groupEntries = (
        entries: ManualEntry[],
        defaultCode: string
      ): Map<string, ManualEntry[]> => {
        const grouped = new Map<string, ManualEntry[]>();

        entries.forEach((entry) => {
          const code = String(entry.accountCode || defaultCode).trim();
          const description = String(
            entry.description || entry.category || "Unspecified"
          ).trim();
          const key = `${code}|||${description}`;
          grouped.set(key, [...(grouped.get(key) || []), entry]);
        });

        return grouped;
      };

      const appendGroupedEntries = (
        entries: ManualEntry[],
        defaultCode: string
      ) => {
        groupEntries(entries, defaultCode).forEach((groupedEntries, key) => {
          // Key format is exactly "accountCode|||description".
          // Split into two parts so the description is not undefined.
          const [code, ...descriptionParts] = key.split("|||");
          const label = descriptionParts.join("|||") || "Unspecified";

          const values = visibleRows.map((row) =>
            groupedEntries
              .filter(
                (entry) => String(entry.outletId) === String(row.outletId)
              )
              .reduce((sum, entry) => sum + Number(entry.amount || 0), 0)
          );

          line(code || defaultCode, label, values, { indent: true });
        });
      };

      section("Revenue");
      line("4-40000", "Net Sales", visibleRows.map((row) => row.netSales));
      line("4-50000", "Service Charge 5%", visibleRows.map((row) => row.serviceCharge));
      line("4-60000", "PB1 10%", visibleRows.map((row) => row.pb1));

      const manualRevenueEntries = manualEntries.filter(
        (entry) => entry.entryType === "REVENUE"
      );

      if (manualRevenueEntries.length) {
        appendGroupedEntries(manualRevenueEntries, "4-90000");
      } else {
        line("4-90000", "Other Revenue", visibleRows.map((row) => row.manualRevenue));
      }

      totalLine("Total Revenue", revenue);

      section("Cost of Sales");
      line("5-50000", "COGS Food & Beverage (Purchase Basis)", cogs);
      line("5-50001", "Food Waste (Approved)", visibleRows.map((row) => row.waste));
      line("5-50300", "Shipping & Transportation", visibleRows.map(() => 0));
      totalLine("Total Cost of Sales", cogs);
      totalLine("Gross Profit", gross);
      percentageLine("% COGS", cogs);
      percentageLine("% Gross Profit", gross);

      section("Operational Expense");
      const expenseEntries = manualEntries.filter(
        (entry) => entry.entryType === "EXPENSE"
      );

      if (expenseEntries.length) {
        appendGroupedEntries(expenseEntries, "6-60000");
      } else {
        line("6-60000", "Operational Expense", visibleRows.map((row) => row.manualExpense));
      }

      line("6-60222", "PB1 Expense", visibleRows.map(() => 0));
      totalLine("Total Operational Expense", expenses);

      section("Other Expense");
      totalLine("Other Expense", visibleRows.map(() => 0));

      totalLine("Total Expense", expenses);
      totalLine("Profit (Loss)", profit);

      const drawHeader = () => {
        doc.setFillColor(...colors.greenDark);
        doc.rect(0, 0, pageW, 2.2, "F");

        doc.setFillColor(...colors.greenPale);
        doc.rect(0, 2.2, pageW, 25.5, "F");

        doc.setFillColor(...colors.green);
        doc.rect(left, 7, 1.3, 15, "F");

        doc.setTextColor(...colors.greenDark);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(12);
        doc.text("PT Mitra Garam Bogatama", left + 4, 10);

        doc.setFontSize(9);
        doc.setTextColor(...colors.text);
        doc.text("PROFIT & LOSS STATEMENT", left + 4, 15.5);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
        doc.setTextColor(...colors.muted);
        doc.text(
          `${from.slice(0, 7)}  •  ${from} s/d ${to}  •  (in IDR)`,
          left + 4,
          20.5
        );

        const outletLabel = outletId
          ? visibleRows[0]?.outletName || "Selected Outlet"
          : "All Outlet";

        doc.setFont("helvetica", "bold");
        doc.setFontSize(7);
        doc.setTextColor(...colors.green);
        doc.text(`OUTLET: ${outletLabel.toUpperCase()}`, pageW - right, 11, {
          align: "right",
        });

        doc.setDrawColor(...colors.border);
        doc.setLineWidth(0.3);
        doc.line(left, 27.5, pageW - right, 27.5);
      };

      autoTable(doc, {
        startY: 30,
        head: [columns],
        body: tableRows,
        theme: "grid",
        margin: { left, right, top: 30, bottom: 13 },
        styles: {
          font: "helvetica",
          fontSize: visibleRows.length > 5 ? 5.5 : 7,
          cellPadding: { top: 1.8, bottom: 1.8, left: 2, right: 2 },
          overflow: "linebreak",
          valign: "middle",
          textColor: colors.text,
          lineColor: colors.border,
          lineWidth: 0.15,
        },
        headStyles: {
          fillColor: colors.green,
          textColor: colors.white,
          fontStyle: "bold",
          halign: "center",
          fontSize: 6.5,
          cellPadding: { top: 2.5, bottom: 2.5, left: 1.5, right: 1.5 },
        },
        columnStyles: {
          0: { cellWidth: 19 },
          1: { cellWidth: 57 },
        },
        didParseCell: (hookData: any) => {
          if (hookData.section === "body" && hookData.column.index === 0) {
            hookData.cell.styles.textColor = colors.muted;
          }
        },
        didDrawPage: () => {
          drawHeader();

          doc.setDrawColor(...colors.border);
          doc.setLineWidth(0.2);
          doc.line(left, pageH - 9, pageW - right, pageH - 9);

          doc.setFont("helvetica", "normal");
          doc.setFontSize(6.5);
          doc.setTextColor(...colors.muted);
          doc.text("MGB INVENTORY • INTERNAL FINANCIAL REPORT", left, pageH - 5);

          doc.setFont("helvetica", "bold");
          doc.text(
            `PAGE ${doc.getNumberOfPages()}`,
            pageW - right,
            pageH - 5,
            { align: "right" }
          );
        },
      });

      doc.save(`Profit-Loss-${from}-${to}.pdf`);
    } catch (e) {
      console.error(e);
      alert("PDF gagal dibuat. Pastikan jspdf dan jspdf-autotable terpasang.");
    }
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 pb-12">
      <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[var(--erp-tone-2b2033)] via-[var(--erp-tone-3f2f4c)] to-[var(--erp-tone-723f6a)] p-6 text-white shadow-xl sm:p-8">
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold">
              <FileText size={14} /> FINANCE & ACCOUNTING
            </div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Financial Report</h1>
            <p className="mt-2 max-w-2xl text-sm text-emerald-50/80">
              Profit & Loss • Outlet performance • Cost control
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={openCreate} className="inline-flex items-center gap-2 rounded-xl bg-card px-4 py-2.5 text-sm font-semibold text-[#33263E]">
              <Plus size={16} /> Input Manual
            </button>
            <button onClick={exportCsv} className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold">
              <FileSpreadsheet size={16} /> Export CSV
            </button>
            <button onClick={exportPdf} className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold">
              <Download size={16} /> Download PDF
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-card p-4 shadow-sm md:flex-row md:items-end">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <CalendarDays size={18} className="text-emerald-700" /> Periode laporan
        </div>
        <label className="grid gap-1 text-xs font-medium text-slate-500">
          Dari tanggal
          <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800" />
        </label>
        <label className="grid gap-1 text-xs font-medium text-slate-500">
          Sampai tanggal
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800" />
        </label>
        <label className="grid gap-1 text-xs font-medium text-slate-500">
          Outlet
          <select value={outletId} onChange={(e) => setOutletId(e.target.value)} className="min-w-48 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800">
            <option value="">Semua outlet</option>
            {outletOptions.map((outlet: any) => (
              <option key={outlet.id} value={outlet.id}>{outlet.code} — {outlet.name}</option>
            ))}
          </select>
        </label>
        <button onClick={load} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white">
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Net Sales", value: total.netSales, icon: ReceiptText, sub: "POS + input manual" },
          { label: "Total Revenue", value: total.revenue, icon: TrendingUp, sub: "Net sales + service charge + manual revenue" },
          { label: "Gross Profit", value: total.grossProfit, icon: Wallet, sub: `Gross margin ${number(total.grossMarginPercent)}%` },
          { label: "Net Profit / (Loss)", value: total.netProfit, icon: total.netProfit >= 0 ? TrendingUp : TrendingDown, sub: "Setelah biaya dan penyesuaian" },
        ].map((item, index) => (
          <div key={item.label} className="rounded-2xl border border-slate-200 bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">{item.label}</span>
              <span className="rounded-xl bg-emerald-50 p-2 text-emerald-700"><item.icon size={18} /></span>
            </div>
            <div className={`mt-3 text-2xl font-bold tracking-tight ${index === 3 && item.value < 0 ? "text-rose-600" : "text-slate-900"}`}>{money(item.value || 0)}</div>
            <div className="mt-1 text-xs text-slate-400">{item.sub}</div>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Profit & Loss</h2>
            <p className="text-xs text-slate-500">IDR • {from} sampai {to}</p>
          </div>
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">{visibleRows.length} outlet</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3 text-left">Outlet / Akun</th>
                <th className="px-4 py-3 text-right">Net Sales</th>
                <th className="px-4 py-3 text-right">Revenue</th>
                <th className="px-4 py-3 text-right">Purchases / COGS*</th>
                <th className="px-4 py-3 text-right">Gross Profit</th>
                <th className="px-4 py-3 text-right">% COGS</th>
                <th className="px-4 py-3 text-right">Total Expense</th>
                <th className="px-5 py-3 text-right">Profit / (Loss)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleRows.map((row, index) => (
                <tr key={`${row.outletId}-${index}`} className="hover:bg-slate-50/70">
                  <td className="px-5 py-4">
                    <div className="font-semibold text-slate-800">{row.outletName}</div>
                    <div className="text-xs text-slate-400">{row.outletCode || "CENTRAL"}</div>
                  </td>
                  <td className="px-4 py-4 text-right tabular-nums">{money(row.netSales)}</td>
                  <td className="px-4 py-4 text-right tabular-nums">{money(row.revenue)}</td>
                  <td className="px-4 py-4 text-right tabular-nums">{money(row.cogs)}</td>
                  <td className="px-4 py-4 text-right font-semibold tabular-nums">{money(row.grossProfit)}</td>
                  <td className="px-4 py-4 text-right tabular-nums">{number(row.cogsPercent)}%</td>
                  <td className="px-4 py-4 text-right tabular-nums">{money(row.expenses)}</td>
                  <td className={`px-5 py-4 text-right font-bold tabular-nums ${row.netProfit < 0 ? "text-rose-600" : "text-emerald-700"}`}>{money(row.netProfit)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold">
              <tr>
                <td className="px-5 py-4">TOTAL</td>
                <td className="px-4 py-4 text-right">{money(total.netSales)}</td>
                <td className="px-4 py-4 text-right">{money(total.revenue)}</td>
                <td className="px-4 py-4 text-right">{money(total.cogs)}</td>
                <td className="px-4 py-4 text-right">{money(total.grossProfit)}</td>
                <td className="px-4 py-4 text-right">{number(total.cogsPercent)}%</td>
                <td className="px-4 py-4 text-right">{money(total.expenses)}</td>
                <td className={`px-5 py-4 text-right ${total.netProfit < 0 ? "text-rose-600" : "text-emerald-700"}`}>{money(total.netProfit)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="border-t border-slate-100 p-4 text-xs text-slate-500">
          *Purchases/COGS menggunakan total Purchase Pusat dan Purchase Outlet sebagai basis sementara, bukan HPP konsumsi aktual. PB1 ditampilkan terpisah dan tidak dimasukkan ke revenue.
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-card shadow-sm">
          <div className="border-b border-slate-100 p-5">
            <h3 className="font-bold text-slate-900">Rincian Komponen</h3>
            <p className="text-xs text-slate-500">Sumber otomatis + input manual</p>
          </div>
          <div className="divide-y divide-slate-100">
            {[
              { label: "Net Sales", value: total.netSales },
              { label: "Service Charge", value: total.serviceCharge },
              { label: "PB1", value: total.pb1 },
              { label: "Purchase Outlet", value: total.purchases },
              { label: "Food Waste Approved", value: total.waste },
              { label: "Stock Opname Adjustment", value: total.stockAdjustment },
              { label: "Manual Revenue", value: total.manualRevenue },
              { label: "Manual Expense", value: total.manualExpense },
            ].map((item) => (
              <div key={item.label} className="flex justify-between gap-4 px-5 py-3 text-sm">
                <span className="text-slate-600">{item.label}</span>
                <span className="font-semibold tabular-nums text-slate-900">{money(item.value || 0)}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-card shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 p-5">
            <div>
              <h3 className="font-bold text-slate-900">Input Manual</h3>
              <p className="text-xs text-slate-500">Tambah, edit, atau hapus entry manual</p>
            </div>
            <button onClick={openCreate} className="rounded-lg bg-emerald-700 p-2 text-white hover:bg-emerald-800"><Plus size={16} /></button>
          </div>
          {manualEntries.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">Belum ada input manual untuk periode ini.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {manualEntries.map((entry) => (
                <div key={entry.id} className="flex items-start justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-800">{entry.description || entry.category || "Unspecified"}</div>
                    <div className="text-xs text-slate-500">
                      {String(entry.date).slice(0, 10)} · {entryLabels[entry.entryType] || entry.entryType} · {entry.category} · {entry.outlet?.name || "Outlet"}
                    </div>
                    <div className={`mt-1 text-sm font-bold ${isRevenueType(entry.entryType) ? "text-emerald-700" : "text-slate-800"}`}>{money(entry.amount)}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button onClick={() => openEdit(entry)} title="Edit entry" className="rounded-lg p-2 text-slate-400 hover:bg-emerald-50 hover:text-emerald-700"><Pencil size={15} /></button>
                    <button onClick={() => deleteManual(entry.id)} title="Hapus entry" className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {manualOpen && (
        <div className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <form onSubmit={saveManual} className="w-full max-w-xl rounded-3xl bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{editingId ? "Edit Financial Entry" : "Tambah Financial Entry"}</h3>
                <p className="text-xs text-slate-500">Input manual untuk komponen yang belum tersedia otomatis</p>
              </div>
              <button type="button" onClick={() => setManualOpen(false)} className="rounded-xl p-2 hover:bg-slate-100"><X size={18} /></button>
            </div>

            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-semibold text-slate-500">
                Tanggal
                <input required type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900" />
              </label>

              <label className="grid gap-1 text-xs font-semibold text-slate-500">
                Jenis Entry
                <select value={form.entryType} onChange={(e) => setForm({ ...form, entryType: e.target.value as EntryType })} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900">
                  <option value="NET_SALES">Net Sales</option>
                  <option value="SERVICE_CHARGE">Service Charge</option>
                  <option value="PB1">PB1</option>
                  <option value="REVENUE">Revenue lainnya</option>
                  <option value="EXPENSE">Expense</option>
                </select>
              </label>

              <label className="grid gap-1 text-xs font-semibold text-slate-500">
                Outlet
                <select required value={form.outletId} onChange={(e) => setForm({ ...form, outletId: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900">
                  <option value="">Pilih outlet</option>
                  {outletOptions.map((outlet: any) => (
                    <option key={outlet.id} value={outlet.id}>{outlet.name}</option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1 text-xs font-semibold text-slate-500">
                Kategori
                <input required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900" />
              </label>

              <label className="grid gap-1 text-xs font-semibold text-slate-500">
                Kode Akun (opsional)
                <input value={form.accountCode} onChange={(e) => setForm({ ...form, accountCode: e.target.value })} placeholder="Contoh: 4-40000" className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900" />
              </label>

              <label className="grid gap-1 text-xs font-semibold text-slate-500">
                Nominal (IDR)
                <input required min="1" type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900" />
              </label>

              <label className="grid gap-1 text-xs font-semibold text-slate-500 sm:col-span-2">
                Deskripsi
                <input required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Contoh: Net sales outlet untuk tanggal tertentu" className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900" />
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 p-5">
              <button type="button" onClick={() => setManualOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">Batal</button>
              <button disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">
                {saving ? <RefreshCw size={15} className="animate-spin" /> : <Save size={15} />}
                {saving ? "Menyimpan…" : editingId ? "Simpan Perubahan" : "Simpan Entry"}
              </button>
            </div>
          </form>
        </div>
      )}

      <style jsx global>{`
        @media print {
          body * { visibility: hidden !important; }
          .max-w-\\[1600px\\], .max-w-\\[1600px\\] * { visibility: visible !important; }
          .max-w-\\[1600px\\] {
            position: absolute; left: 0; top: 0; width: 100%; max-width: none !important; padding: 0 !important;
          }
          button, input, select { display: none !important; }
          .shadow-sm, .shadow-xl { box-shadow: none !important; }
        }
      `}</style>
    </div>
  );
}