"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Plus,
  Trash2,
  Search,
  RefreshCw,
  X,
  Printer,
  Eye,
  CheckCircle2,
  Clock3,
  XCircle,
  Package,
} from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

type Barang = {
  id: number;
  code: string;
  name: string;
  unit: string;
  stock: number;
  averageCost?: number;
};

type Item = {
  id: number;
  barangId: number;
  wasteQty: number;
  unitCost: number;
  totalCost: number;
  barang: Barang | null;
};

type Waste = {
  id: number;
  number: string;
  trxDate: string;
  status: string;
  note: string | null;
  totalWasteQty: number;
  totalCost: number;
  itemCount: number;
  items: Item[];
  user?: { fullname: string | null; username: string } | null;
};

type Draft = {
  barangId: string;
  wasteQty: string;
  unitCost: string;
};

const fmt = (n: number) =>
  new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(
    Number(n || 0),
  );

const money = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(n || 0));

const date = (v: string) =>
  new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(v));

const monthNow = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

function Status({ value }: { value: string }) {
  const s = value.toUpperCase();
  const c =
    s === "APPROVED"
      ? "bg-emerald-50 text-emerald-700"
      : s === "REJECTED"
        ? "bg-rose-50 text-rose-700"
        : "bg-amber-50 text-amber-700";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-extrabold tracking-wide ${c}`}
    >
      {s === "APPROVED" ? (
        <CheckCircle2 size={12} />
      ) : s === "REJECTED" ? (
        <XCircle size={12} />
      ) : (
        <Clock3 size={12} />
      )}
      {s}
    </span>
  );
}

/**
 * Struk thermal dibuat sebagai PDF ukuran kertas 80 mm menggunakan jsPDF
 * dan jspdf-autotable. Tinggi halaman dihitung dari jumlah item dan catatan
 * agar seluruh rincian tetap berada dalam satu halaman panjang.
 */
async function printReceipt(doc: Waste) {
  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    alert("Izinkan pop-up browser untuk mencetak struk.");
    return;
  }

  printWindow.document.write(`
    <!doctype html>
    <html>
      <head>
        <title>Menyiapkan Struk ${String(doc.number).replace(/[<>&"]/g, "")}</title>
        <style>
          body{margin:0;background:#eef2ef;color:var(--erp-legacy-281d30);font:13px Arial,sans-serif}
          .wrap{max-width:360px;margin:36px auto;padding:22px;background:white;border-radius:14px;text-align:center;box-shadow:0 8px 32px #18352d18}
          .spin{width:24px;height:24px;margin:0 auto 14px;border:3px solid var(--erp-legacy-e2dfe5);border-top-color:var(--erp-legacy-7a4e73);border-radius:50%;animation:s .8s linear infinite}
          @keyframes s{to{transform:rotate(360deg)}}
          p{color:#736671;font-size:12px}
        </style>
      </head>
      <body><div class="wrap"><div class="spin"></div><b>Menyiapkan struk Waste Pusat</b><p>PDF thermal 80 mm sedang dibuat...</p></div></body>
    </html>
  `);
  printWindow.document.close();

  try {
    const itemCount = Math.max(doc.items?.length || 0, 1);
    const noteLines = doc.note
      ? Math.max(1, Math.ceil(doc.note.length / 42))
      : 0;

    // Tinggi dinamis untuk mencegah tabel atau catatan terpotong.
    const pageHeight = Math.max(
      155,
      133 + itemCount * 13 + noteLines * 4,
    );

    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: [80, pageHeight],
      compress: true,
    });

    const pageWidth = 80;
    const left = 5;
    const right = 75;
    const center = 40;
    const green: [number, number, number] = [24, 63, 50];
    const muted: [number, number, number] = [100, 116, 107];

    // Header brand
    pdf.setFillColor(24, 63, 50);
    pdf.roundedRect(4, 4, 72, 29, 2, 2, "F");

    pdf.setTextColor(190, 226, 205);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7);
    pdf.text("PT. MITRA GARAM BOGATAMA", center, 11, { align: "center" });

    pdf.setTextColor(255, 255, 255);
    pdf.setFontSize(13);
    pdf.text("BUKTI WASTE PUSAT", center, 18, { align: "center" });

    pdf.setTextColor(220, 239, 227);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.text("CENTRAL WAREHOUSE • WASTE DOCUMENT", center, 23, {
      align: "center",
    });

    const status = String(doc.status || "PENDING").toUpperCase();
    const statusColor: [number, number, number] =
      status === "APPROVED"
        ? [209, 250, 229]
        : status === "REJECTED"
          ? [255, 228, 230]
          : [254, 243, 199];
    const statusText: [number, number, number] =
      status === "APPROVED"
        ? [6, 95, 70]
        : status === "REJECTED"
          ? [159, 18, 57]
          : [146, 64, 14];

    pdf.setFillColor(...statusColor);
    pdf.roundedRect(29, 26, 22, 5, 1.5, 1.5, "F");
    pdf.setTextColor(...statusText);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(6.5);
    pdf.text(status, center, 29.4, { align: "center" });

    // Informasi dokumen
    let y = 40;
    pdf.setTextColor(...muted);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.text("NOMOR DOKUMEN", left, y);
    pdf.text("TANGGAL TRANSAKSI", left, y + 9);
    pdf.text("DIBUAT OLEH", left, y + 18);
    pdf.text("JUMLAH ITEM", left, y + 27);

    pdf.setTextColor(...green);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.text(String(doc.number || "-"), right, y, { align: "right" });

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.text(date(doc.trxDate), right, y + 9, { align: "right" });

    const creator =
      doc.user?.fullname || doc.user?.username || "Pengguna ERP";
    pdf.text(String(creator).slice(0, 34), right, y + 18, {
      align: "right",
    });
    pdf.text(`${doc.items.length} barang`, right, y + 27, {
      align: "right",
    });

    y += 33;
    pdf.setDrawColor(190, 203, 195);
    pdf.setLineDashPattern([1, 1], 0);
    pdf.line(left, y, right, y);
    pdf.setLineDashPattern([], 0);

    // Tabel item memakai AutoTable agar kolom dan baris terukur rapi.
    autoTable(pdf, {
      startY: y + 4,
      margin: { left, right: 5 },
      tableWidth: 70,
      theme: "plain",
      head: [["BARANG", "QTY", "HARGA", "TOTAL"]],
      body: (doc.items || []).map((item) => [
        `${item.barang?.name || "Barang"}\n${item.barang?.code || "-"}`,
        `${fmt(item.wasteQty)} ${item.barang?.unit || ""}`,
        money(item.unitCost),
        money(item.totalCost),
      ]),
      styles: {
        font: "helvetica",
        fontSize: 6.3,
        cellPadding: { top: 2.2, right: 1, bottom: 2.2, left: 1 },
        textColor: [35, 52, 43],
        overflow: "linebreak",
        valign: "middle",
        lineColor: [224, 232, 226],
        lineWidth: 0.15,
      },
      headStyles: {
        fillColor: [232, 241, 235],
        textColor: [24, 63, 50],
        fontStyle: "bold",
        fontSize: 5.8,
        cellPadding: 2,
      },
      columnStyles: {
        0: { cellWidth: 27, fontStyle: "bold" },
        1: { cellWidth: 13, halign: "right" },
        2: { cellWidth: 14, halign: "right" },
        3: { cellWidth: 16, halign: "right", fontStyle: "bold" },
      },
      didParseCell(data) {
        if (data.section === "body" && data.column.index === 0) {
          data.cell.styles.textColor = [24, 63, 50];
        }
        if (data.section === "body" && data.column.index === 3) {
          data.cell.styles.textColor = [159, 18, 57];
        }
      },
    });

    const tableEndY =
      (pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? y + 10;

    let totalY = tableEndY + 7;
    pdf.setDrawColor(...green);
    pdf.setLineWidth(0.45);
    pdf.line(left, totalY, right, totalY);
    totalY += 6;

    pdf.setTextColor(...muted);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.text("TOTAL QTY WASTE", left, totalY);
    pdf.setTextColor(...green);
    pdf.setFont("helvetica", "bold");
    pdf.text(fmt(doc.totalWasteQty), right, totalY, { align: "right" });

    totalY += 9;
    pdf.setFillColor(232, 241, 235);
    pdf.roundedRect(left, totalY - 5, 70, 13, 1.5, 1.5, "F");
    pdf.setTextColor(...green);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.text("TOTAL NILAI WASTE", left + 2, totalY + 1);
    pdf.setFontSize(9);
    pdf.text(money(doc.totalCost), right - 2, totalY + 1, {
      align: "right",
    });

    totalY += 16;

    if (doc.note?.trim()) {
      pdf.setDrawColor(190, 203, 195);
      pdf.setLineDashPattern([1, 1], 0);
      pdf.line(left, totalY - 2, right, totalY - 2);
      pdf.setLineDashPattern([], 0);

      pdf.setTextColor(...green);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      pdf.text("CATATAN / ALASAN WASTE", left, totalY + 3);

      pdf.setTextColor(...muted);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7);
      const note = pdf.splitTextToSize(String(doc.note), 68);
      pdf.text(note, left, totalY + 8);
      totalY += 8 + note.length * 3.4;
    }

    totalY += 5;
    pdf.setDrawColor(190, 203, 195);
    pdf.setLineDashPattern([1, 1], 0);
    pdf.line(left, totalY, right, totalY);
    pdf.setLineDashPattern([], 0);

    totalY += 7;
    pdf.setTextColor(...green);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7);
    pdf.text("MGB ERP • WAREHOUSE", center, totalY, { align: "center" });

    totalY += 4;
    pdf.setTextColor(...muted);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(6);
    pdf.text("Dokumen dicetak secara elektronik.", center, totalY, {
      align: "center",
    });
    pdf.text("Harap simpan sebagai bukti transaksi.", center, totalY + 3.5, {
      align: "center",
    });

    const blob = pdf.output("blob");
    const url = URL.createObjectURL(blob);
    printWindow.location.href = url;

    // URL dipertahankan cukup lama agar dialog print selesai dimuat.
    window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
  } catch (error) {
    printWindow.close();
    console.error("Gagal membuat struk Waste:", error);
    alert("Gagal membuat PDF struk. Periksa instalasi jspdf dan jspdf-autotable.");
  }
}

export default function WastePusatPage() {
  const [month, setMonth] = useState(monthNow());
  const [status, setStatus] = useState("ALL");
  const [rows, setRows] = useState<Waste[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [barangs, setBarangs] = useState<Barang[]>([]);
  const [role, setRole] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState("");
  const [draft, setDraft] = useState<Draft>({
    barangId: "",
    wasteQty: "",
    unitCost: "",
  });
  const [itemSearch, setItemSearch] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [detail, setDetail] = useState<Waste | null>(null);

  const load = useCallback(
    async (refresh = false) => {
      try {
        refresh ? setRefreshing(true) : setLoading(true);
        const [wr, br] = await Promise.all([
          fetch(`/api/waste?month=${month}&status=${status}`, {
            cache: "no-store",
          }),
          fetch("/api/stock", { cache: "no-store" }),
        ]);
        const w = await wr.json();
        const b = await br.json();

        if (!wr.ok || !w.success) {
          throw new Error(w.message || "Gagal memuat Waste.");
        }

        setRole(String(w.role || "").toUpperCase());
        setRows(Array.isArray(w.data) ? w.data : []);
        setSummary(w.summary);

        if (b.success) {
          setBarangs(
            (b.data || []).map((x: any) => ({
              id: x.barang?.id ?? x.id,
              code: x.barang?.code ?? x.code,
              name: x.barang?.name ?? x.name,
              unit: x.barang?.unit ?? x.unit,
              stock: Number(x.stock ?? 0),
              averageCost: Number(x.averageCost ?? 0),
            })),
          );
        }
      } catch (e) {
        alert(e instanceof Error ? e.message : "Gagal memuat data.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [month, status],
  );

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (d) =>
        !q ||
        [
          d.number,
          d.note,
          d.user?.fullname,
          ...d.items.flatMap((i) => [i.barang?.code, i.barang?.name]),
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [rows, search]);

  const chosen = barangs.find((b) => String(b.id) === draft.barangId);
  const choices = barangs
    .filter(
      (b) =>
        !drafts.some((x) => x.barangId === String(b.id)) &&
        (!itemSearch ||
          `${b.code} ${b.name}`.toLowerCase().includes(itemSearch.toLowerCase())),
    )
    .slice(0, 60);

  const draftTotal = drafts.reduce(
    (s, x) => s + Number(x.wasteQty || 0) * Number(x.unitCost || 0),
    0,
  );

  function addDraft() {
    if (!draft.barangId) return alert("Pilih barang terlebih dahulu.");
    const q = Number(draft.wasteQty);
    const c = Number(draft.unitCost);

    if (!(q > 0) || !(c >= 0) || !Number.isFinite(q) || !Number.isFinite(c)) {
      return alert("Qty dan Unit Cost harus valid.");
    }
    if (q > Number(chosen?.stock || 0)) {
      return alert("Qty Waste melebihi stock pusat.");
    }

    setDrafts((a) => [...a, draft]);
    setDraft({ barangId: "", wasteQty: "", unitCost: "" });
    setItemSearch("");
  }

  async function create() {
    if (!drafts.length) return alert("Tambahkan minimal satu barang.");

    try {
      setSaving(true);
      const r = await fetch("/api/waste", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: drafts.map((x) => ({
            barangId: Number(x.barangId),
            wasteQty: Number(x.wasteQty),
            unitCost: Number(x.unitCost),
          })),
          note,
        }),
      });

      const j = await r.json();
      if (!r.ok || !j.success) {
        throw new Error(j.message || "Gagal membuat dokumen.");
      }

      setShowCreate(false);
      setDrafts([]);
      setNote("");
      await load(true);

      const created: Waste = {
        ...j.data,
        user: { fullname: "", username: "" },
        itemCount: j.data.items?.length || 0,
      };
      await printReceipt(created);
    } catch (e) {
      alert(e instanceof Error ? e.message : "Gagal menyimpan.");
    } finally {
      setSaving(false);
    }
  }

  async function action(doc: Waste, kind: "approve" | "reject") {
    if (
      kind === "approve" &&
      !confirm(
        `Approve ${doc.number}?\nStock pusat akan berkurang untuk ${doc.items.length} barang.`,
      )
    ) {
      return;
    }

    let reason = "";
    if (kind === "reject") {
      const x = prompt(`Alasan reject ${doc.number}:`);
      if (x === null) return;
      if (x.trim().length < 3) return alert("Alasan minimal 3 karakter.");
      reason = x.trim();
    }

    try {
      const r = await fetch(`/api/waste/${doc.id}/${kind}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: kind === "reject" ? JSON.stringify({ reason }) : undefined,
      });
      const j = await r.json();
      if (!r.ok || !j.success) {
        throw new Error(j.message || "Gagal memproses.");
      }
      await load(true);
      setDetail((current) =>
        current?.id === doc.id
          ? (rows.find((x) => x.id === doc.id) ?? current)
          : current,
      );
    } catch (e) {
      alert(e instanceof Error ? e.message : "Gagal memproses.");
    }
  }

  const reset = () => {
    setDrafts([]);
    setDraft({ barangId: "", wasteQty: "", unitCost: "" });
    setNote("");
    setItemSearch("");
  };

  return (
    <main className="min-h-screen bg-[#F3F7F4] p-4 md:p-7">
      <div className="mx-auto max-w-[1600px] space-y-6">
        <section className="relative overflow-hidden rounded-[28px] border border-white bg-card p-6 shadow-sm md:p-8">
          <div className="absolute -right-10 -top-24 h-72 w-72 rounded-full bg-emerald-100/70 blur-3xl" />
          <div className="relative flex flex-col justify-between gap-5 md:flex-row md:items-center">
            <div>
              <div className="mb-3 text-[10px] font-black tracking-[.24em] text-[var(--erp-legacy-7a4e73)]">
                PT. MITRA GARAM BOGATAMA • CENTRAL WAREHOUSE
              </div>
              <h1 className="flex items-center gap-3 text-3xl font-black tracking-tight text-[var(--erp-arb-281d30)]">
                <span className="rounded-2xl bg-[var(--erp-panel-tone-ebe8ed)] p-3 text-[var(--erp-legacy-7a4e73)]">
                  <Trash2 size={25} />
                </span>
                Waste Pusat
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-500">
                Pencatatan waste multi-barang dalam satu dokumen, dengan kontrol
                approval dan jejak pengurangan stok.
              </p>
            </div>
            {["ADMIN", "GUDANG"].includes(role) && (
              <button
                onClick={() => {
                  reset();
                  setShowCreate(true);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-2d2136)] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-950/10 hover:bg-[var(--erp-tone-433151)]"
              >
                <Plus size={17} /> Buat Dokumen Waste
              </button>
            )}
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              l: "Total Dokumen",
              v: summary?.totalTransactions ?? 0,
              c: "text-slate-700",
              bg: "bg-slate-100",
            },
            {
              l: "Menunggu Approval",
              v: summary?.pendingCount ?? 0,
              c: "text-amber-700",
              bg: "bg-amber-50",
            },
            {
              l: "Total Qty Waste",
              v: fmt(summary?.totalWasteQty ?? 0),
              c: "text-rose-700",
              bg: "bg-rose-50",
            },
            {
              l: "Nilai Waste",
              v: money(summary?.totalWasteValue ?? 0),
              c: "text-emerald-800",
              bg: "bg-emerald-50",
            },
          ].map((x) => (
            <div
              key={x.l}
              className="rounded-2xl border border-white bg-card p-5 shadow-sm"
            >
              <span
                className={`rounded-lg px-3 py-2 text-[10px] font-extrabold uppercase tracking-wider ${x.bg} ${x.c}`}
              >
                {x.l}
              </span>
              <div className="mt-4 text-2xl font-black tracking-tight text-[var(--erp-arb-2a2230)]">
                {x.v}
              </div>
            </div>
          ))}
        </section>

        <section className="overflow-hidden rounded-2xl border border-[var(--erp-tone-e2dee5)] bg-card shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-1">
              {[
                ["ALL", "Semua"],
                ["PENDING", "Pending"],
                ["APPROVED", "Approved"],
                ["REJECTED", "Rejected"],
              ].map(([v, l]) => (
                <button
                  key={v}
                  onClick={() => setStatus(v)}
                  className={`rounded-lg px-3 py-2 text-xs font-bold ${
                    status === v
                      ? "bg-[var(--erp-panel-tone-edeaef)] text-[var(--erp-arb-2d2136)]"
                      : "text-slate-500 hover:bg-slate-50"
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <div className="relative">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nomor / barang..."
                  className="w-60 rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs outline-none focus:border-[var(--erp-tone-7a4e73)]"
                />
              </div>
              <button
                onClick={() => load(true)}
                disabled={refreshing}
                className="rounded-xl border border-slate-200 p-2.5 text-slate-500"
              >
                <RefreshCw
                  size={16}
                  className={refreshing ? "animate-spin" : ""}
                />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-sm">
              <thead className="bg-[var(--erp-panel-tone-f9f8f9)]">
                <tr>
                  {[
                    "No. Dokumen",
                    "Tanggal",
                    "Barang dalam Dokumen",
                    "Total Qty",
                    "Total Nilai",
                    "Status",
                    "Dibuat Oleh",
                    "Aksi",
                  ].map((h) => (
                    <th
                      key={h}
                      className="px-5 py-4 text-left text-[10px] font-black uppercase tracking-wider text-slate-500"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-20 text-center text-slate-400"
                    >
                      <RefreshCw className="mx-auto mb-2 animate-spin" />
                      Memuat data...
                    </td>
                  </tr>
                ) : filtered.length ? (
                  filtered.map((d) => (
                    <tr
                      key={d.number}
                      className="border-t border-slate-100 hover:bg-[#FBFBFB]"
                    >
                      <td className="px-5 py-4">
                        <div className="font-extrabold text-[var(--erp-legacy-7a4e73)]">
                          {d.number}
                        </div>
                        <div className="mt-1 text-[10px] text-slate-400">
                          {d.itemCount} item barang
                        </div>
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-500">
                        {date(d.trxDate)}
                      </td>
                      <td className="px-5 py-4">
                        <div className="max-w-[330px] truncate font-semibold text-slate-700">
                          {d.items
                            .map((i) => i.barang?.name || "Barang")
                            .join(", ")}
                        </div>
                        <div className="mt-1 text-[10px] text-slate-400">
                          {d.items
                            .slice(0, 3)
                            .map((i) => i.barang?.code)
                            .join(" • ")}
                          {d.items.length > 3 ? " • ..." : ""}
                        </div>
                      </td>
                      <td className="px-5 py-4 font-bold text-slate-700">
                        {fmt(d.totalWasteQty)}
                      </td>
                      <td className="px-5 py-4 font-bold text-rose-700">
                        {money(d.totalCost)}
                      </td>
                      <td className="px-5 py-4">
                        <Status value={d.status} />
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-500">
                        {d.user?.fullname || d.user?.username || "-"}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-1.5">
                          <button
                            title="Detail"
                            onClick={() => setDetail(d)}
                            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                          >
                            <Eye size={15} />
                          </button>
                          <button
                            title="Cetak struk 80mm"
                            onClick={() => void printReceipt(d)}
                            className="rounded-lg border border-slate-200 p-2 text-[var(--erp-legacy-7a4e73)] hover:bg-emerald-50"
                          >
                            <Printer size={15} />
                          </button>
                          {d.status === "PENDING" &&
                            ["ADMIN", "MANAGER"].includes(role) && (
                              <>
                                <button
                                  onClick={() => action(d, "approve")}
                                  className="rounded-lg bg-[var(--erp-tone-2d2136)] px-3 py-2 text-[11px] font-bold text-white"
                                >
                                  Approve
                                </button>
                                <button
                                  onClick={() => action(d, "reject")}
                                  className="rounded-lg bg-rose-50 px-3 py-2 text-[11px] font-bold text-rose-700"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="py-20 text-center">
                      <Package
                        className="mx-auto mb-3 text-slate-300"
                        size={34}
                      />
                      <p className="font-bold text-slate-600">
                        Belum ada dokumen Waste
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        Dokumen yang dibuat akan tampil di sini.
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-sm">
          <div className="max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-[26px] bg-card shadow-2xl">
            <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-card px-6 py-5">
              <div>
                <div className="text-[10px] font-black tracking-[.2em] text-[var(--erp-legacy-7a4e73)]">
                  NEW WASTE DOCUMENT
                </div>
                <h2 className="mt-1 text-xl font-black text-[var(--erp-arb-281d30)]">
                  Buat Dokumen Waste Pusat
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Semua item tersimpan dalam satu nomor WSP dan berstatus
                  PENDING.
                </p>
              </div>
              <button
                onClick={() => !saving && setShowCreate(false)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100"
              >
                <X />
              </button>
            </header>

            <div className="grid gap-6 p-6 lg:grid-cols-[1fr_300px]">
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 p-4">
                  <div className="mb-3 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    Tambah Barang
                  </div>
                  <input
                    value={itemSearch}
                    onChange={(e) => setItemSearch(e.target.value)}
                    placeholder="Cari kode atau nama barang..."
                    className="mb-3 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-[var(--erp-tone-7a4e73)]"
                  />
                  <select
                    value={draft.barangId}
                    onChange={(e) => {
                      const b = barangs.find(
                        (x) => String(x.id) === e.target.value,
                      );
                      setDraft({
                        barangId: e.target.value,
                        wasteQty: "",
                        unitCost: String(b?.averageCost || 0),
                      });
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
                  >
                    <option value="">Pilih barang pusat</option>
                    {choices.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} — {b.name} (Stok {fmt(b.stock)} {b.unit})
                      </option>
                    ))}
                  </select>

                  {chosen && (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <label className="text-xs font-bold text-slate-600">
                        Qty Waste ({chosen.unit})
                        <input
                          type="number"
                          min="0.0001"
                          step="any"
                          value={draft.wasteQty}
                          onChange={(e) =>
                            setDraft((x) => ({
                              ...x,
                              wasteQty: e.target.value,
                            }))
                          }
                          className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                        />
                      </label>
                      <label className="text-xs font-bold text-slate-600">
                        Unit Cost (Rp)
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={draft.unitCost}
                          onChange={(e) =>
                            setDraft((x) => ({
                              ...x,
                              unitCost: e.target.value,
                            }))
                          }
                          className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                        />
                      </label>
                      <div className="text-[11px] text-slate-400 sm:col-span-2">
                        Stok tersedia:{" "}
                        <b className="text-slate-700">
                          {fmt(chosen.stock)} {chosen.unit}
                        </b>{" "}
                        • Nilai baris:{" "}
                        <b className="text-rose-700">
                          {money(
                            Number(draft.wasteQty || 0) *
                              Number(draft.unitCost || 0),
                          )}
                        </b>
                      </div>
                    </div>
                  )}

                  <button
                    onClick={addDraft}
                    disabled={!chosen}
                    className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[var(--erp-panel-tone-edeaef)] px-4 py-2.5 text-xs font-extrabold text-[var(--erp-arb-2d2136)] disabled:opacity-40"
                  >
                    <Plus size={15} /> Tambahkan ke Dokumen
                  </button>
                </div>

                <div className="overflow-hidden rounded-2xl border border-slate-200">
                  <div className="flex justify-between bg-[var(--erp-panel-tone-f9f8f9)] px-4 py-3">
                    <span className="text-xs font-extrabold text-slate-700">
                      Daftar Item
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">
                      {drafts.length} ITEM
                    </span>
                  </div>
                  {drafts.length ? (
                    drafts.map((x, i) => {
                      const b = barangs.find(
                        (y) => String(y.id) === x.barangId,
                      );
                      return (
                        <div
                          key={x.barangId}
                          className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-slate-700">
                              {b?.name}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {b?.code} • {fmt(Number(x.wasteQty))} {b?.unit} ×{" "}
                              {money(Number(x.unitCost))}
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <b className="whitespace-nowrap text-xs text-rose-700">
                              {money(
                                Number(x.wasteQty) * Number(x.unitCost),
                              )}
                            </b>
                            <button
                              onClick={() =>
                                setDrafts((a) =>
                                  a.filter((_, n) => n !== i),
                                )
                              }
                              className="rounded-lg p-2 text-rose-500 hover:bg-rose-50"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-8 text-center text-xs text-slate-400">
                      Belum ada barang ditambahkan.
                    </div>
                  )}
                </div>

                <label className="block text-xs font-bold text-slate-600">
                  Catatan / Alasan Waste
                  <textarea
                    rows={3}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Contoh: rusak saat penyimpanan, expired, pecah..."
                    className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm font-normal"
                  />
                </label>
              </div>

              <aside className="space-y-4">
                <div className="rounded-2xl bg-[var(--erp-tone-2d2136)] p-5 text-white">
                  <div className="text-[10px] font-bold tracking-[.2em] text-emerald-200">
                    DOCUMENT SUMMARY
                  </div>
                  <div className="mt-5 text-xs text-emerald-100">
                    Total Barang
                  </div>
                  <div className="text-3xl font-black">{drafts.length}</div>
                  <div className="mt-4 border-t border-white/15 pt-4 text-xs text-emerald-100">
                    Total Qty Waste
                  </div>
                  <div className="text-xl font-bold">
                    {fmt(
                      drafts.reduce(
                        (s, x) => s + Number(x.wasteQty || 0),
                        0,
                      ),
                    )}
                  </div>
                  <div className="mt-4 border-t border-white/15 pt-4 text-xs text-emerald-100">
                    Total Nilai Waste
                  </div>
                  <div className="mt-1 text-xl font-black">
                    {money(draftTotal)}
                  </div>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-800">
                  <b>Perhatian:</b> Dokumen akan berstatus PENDING. Stok pusat
                  tidak berubah sampai seluruh dokumen disetujui.
                </div>

                <button
                  onClick={create}
                  disabled={saving || !drafts.length}
                  className="w-full rounded-xl bg-[var(--erp-tone-281d30)] px-4 py-3 text-sm font-extrabold text-white disabled:opacity-40"
                >
                  {saving ? "Menyimpan..." : "Simpan & Cetak Struk"}
                </button>
                <button
                  onClick={() => setShowCreate(false)}
                  disabled={saving}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-600"
                >
                  Batal
                </button>
              </aside>
            </div>
          </div>
        </div>
      )}

      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-[24px] bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <div className="text-[10px] font-black tracking-widest text-[var(--erp-legacy-7a4e73)]">
                  WASTE DOCUMENT DETAIL
                </div>
                <h2 className="mt-1 text-xl font-black text-[var(--erp-arb-281d30)]">
                  {detail.number}
                </h2>
              </div>
              <button
                onClick={() => setDetail(null)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100"
              >
                <X />
              </button>
            </div>

            <div className="space-y-5 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-500">
                  {date(detail.trxDate)} •{" "}
                  {detail.user?.fullname || detail.user?.username || "-"}
                </div>
                <Status value={detail.status} />
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      {["Barang", "Qty Waste", "Unit Cost", "Total"].map(
                        (x) => (
                          <th
                            key={x}
                            className="px-4 py-3 text-left text-[10px] font-black uppercase text-slate-500"
                          >
                            {x}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {detail.items.map((i) => (
                      <tr
                        key={i.id}
                        className="border-t border-slate-100"
                      >
                        <td className="px-4 py-3">
                          <b>{i.barang?.name}</b>
                          <div className="text-[10px] text-slate-400">
                            {i.barang?.code}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {fmt(i.wasteQty)} {i.barang?.unit}
                        </td>
                        <td className="px-4 py-3">{money(i.unitCost)}</td>
                        <td className="px-4 py-3 font-bold text-rose-700">
                          {money(i.totalCost)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {detail.note && (
                <div className="rounded-xl bg-slate-50 p-4 text-xs leading-5 text-slate-600">
                  <b>Catatan:</b>
                  <br />
                  {detail.note}
                </div>
              )}

              <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                <div>
                  <div className="text-xs text-slate-400">
                    Total nilai dokumen
                  </div>
                  <div className="text-xl font-black text-[var(--erp-arb-2d2136)]">
                    {money(detail.totalCost)}
                  </div>
                </div>
                <button
                  onClick={() => void printReceipt(detail)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--erp-tone-2d2136)] px-4 py-3 text-xs font-bold text-white"
                >
                  <Printer size={15} /> Cetak Struk 80 mm
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
