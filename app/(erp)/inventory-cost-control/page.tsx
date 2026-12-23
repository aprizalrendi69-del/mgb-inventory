
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine,
  Boxes, CalendarDays, CheckCircle2, Download, FileDown, Package,
  RefreshCw, Search, ShieldAlert, Store, TrendingDown, TrendingUp,
  Warehouse, FileSpreadsheet, ChartNoAxesCombined,
} from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

type Tab = "summary" | "items" | "movements";
type Location = { id: string; name: string; outletId: number | null };
type Item = {
  barangId: number; code: string; name: string; category: string; unit: string;
  locationId: string; locationName: string; opening: number; openingCost: number;
  openingValue: number; incoming: number; incomingValue: number; outgoing: number;
  outgoingCost: number; operationalOut: number; operationalCost: number;
  wasteQty: number; wasteCost: number; transferIn: number; transferOut: number;
  adjustmentIn: number; adjustmentOut: number; endingSystem: number; endingCost: number;
  endingValue: number; physical: number | null; variance: number | null;
  varianceValue: number | null; opnameCode: string | null; baseline: "PHYSICAL" | "LEDGER" | "NONE";
  movementCount: number;
};
type Movement = {
  id: number; date: string; number: string; type: string; category: string;
  direction: "IN" | "OUT"; qty: number; unitPrice: number; totalValue: number;
  note: string; barangId: number; barangName: string; unit: string;
  locationId: string; locationName: string; isTransfer: boolean;
};
type Payload = {
  month: string; locations: Location[]; summary: Record<string, number | null>;
  items: Item[]; movements: Movement[];
  currentFinalized: { locationId: string; locationName: string; finalized: boolean; code: string | null; date: string | null }[];
  priorBaselines: { locationId: string; locationName: string; code: string | null; date: string | null }[];
  methodology: { quantitySource: string; openingSource: string; costMethod: string; limitations: string[] };
};

const fmtNumber = (v: number | null | undefined) =>
  new Intl.NumberFormat("id-ID", { maximumFractionDigits: 3 }).format(Number(v ?? 0));

const fmtMoney = (v: number | null | undefined) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(v ?? 0));

const fmtDate = (v: string | null | undefined) =>
  v ? new Date(v).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" }) : "-";

const localMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

const pdfNumber = (v: number | null | undefined) => {
  if (v == null || !Number.isFinite(Number(v)) || Number(v) === 0) return "—";
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 3 }).format(Number(v));
};

const pdfMoney = (v: number | null | undefined) => {
  if (v == null || !Number.isFinite(Number(v)) || Number(v) === 0) return "—";
  return `Rp ${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Number(v))}`;
};

const safePdfText = (v: unknown) =>
  String(v ?? "-").replace(/[^\x20-\x7E\u00A0-\u00FF\u2014]/g, " ");

function Metric({
  label, value, detail, icon: Icon, tone = "slate",
}: {
  label: string; value: string; detail?: string; icon: any; tone?: string;
}) {
  const tones: Record<string, string> = {
    slate: "bg-slate-100 text-slate-700 dark:bg-[var(--erp-tone-281d30)] dark:text-slate-200",
    green: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
    blue: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300",
    orange: "bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300",
    red: "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300",
  };

  return (
    <div className="group rounded-2xl border border-slate-200/80 bg-card p-4 shadow-[0_2px_12px_rgba(15,23,42,0.035)] transition hover:-translate-y-0.5 hover:shadow-md dark:border-emerald-950 dark:bg-[var(--erp-tone-1b1421)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">{label}</p>
          <p className="mt-2 break-words text-xl font-extrabold tracking-tight text-slate-950 dark:text-white">{value}</p>
          {detail && <p className="mt-1 text-[11px] leading-4 text-slate-500 dark:text-slate-400">{detail}</p>}
        </div>
        <span className={`rounded-xl p-2.5 ${tones[tone] || tones.slate}`}>
          <Icon size={18} />
        </span>
      </div>
    </div>
  );
}

export default function InventoryCostControlPage() {
  const [month, setMonth] = useState(localMonth);
  const [outletId, setOutletId] = useState("");
  const [locations, setLocations] = useState<Location[]>([]);
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("summary");
  const [search, setSearch] = useState("");
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [locationError, setLocationError] = useState("");
  const [exportingPdf, setExportingPdf] = useState(false);

  // Mencegah respons laporan lama menimpa laporan dari pilihan terbaru.
  const requestSequence = useRef(0);

  // Hanya mengambil daftar lokasi. Tidak meminta data laporan stok.
  const loadLocations = useCallback(async () => {
    setLocationsLoading(true);
    setLocationError("");

    try {
      const response = await fetch("/api/inventory-cost-control?mode=locations", {
        cache: "no-store",
      });

      const json = await response.json();

      if (!response.ok || !json?.success) {
        throw new Error(json?.message || "Gagal memuat daftar lokasi.");
      }

      const result = json?.data?.locations ?? json?.data ?? [];

      if (!Array.isArray(result)) {
        throw new Error("Format daftar lokasi dari server tidak valid.");
      }

      setLocations(result);

      // Jika lokasi yang tersimpan tidak lagi tersedia, kosongkan pilihan.
      setOutletId((current) =>
        current && result.some((location: Location) => location.id === current)
          ? current
          : ""
      );
    } catch (e) {
      setLocations([]);
      setLocationError(
        e instanceof Error ? e.message : "Terjadi kesalahan saat memuat lokasi."
      );
    } finally {
      setLocationsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLocations();
  }, [loadLocations]);

  // Laporan hanya diminta jika lokasi sudah dipilih.
  const load = useCallback(async () => {
    if (!outletId) {
      setData(null);
      setLoading(false);
      setError("");
      return;
    }

    const sequence = ++requestSequence.current;

    setLoading(true);
    setError("");
    setData(null);

    try {
      const query = new URLSearchParams({
        mode: "report",
        month,
        outletId,
      });

      const response = await fetch(
        `/api/inventory-cost-control?${query.toString()}`,
        { cache: "no-store" }
      );

      const json = await response.json();

      if (!response.ok || !json?.success) {
        throw new Error(json?.message || "Gagal memuat laporan.");
      }

      if (sequence !== requestSequence.current) return;

      setData(json.data);
    } catch (e) {
      if (sequence !== requestSequence.current) return;

      setData(null);
      setError(
        e instanceof Error
          ? e.message
          : "Terjadi kesalahan saat memuat laporan."
      );
    } finally {
      if (sequence === requestSequence.current) {
        setLoading(false);
      }
    }
  }, [month, outletId]);

  // Perubahan periode/lokasi otomatis memuat laporan baru.
  // Ketika outletId kosong, load() tidak mengirim request laporan.
  useEffect(() => {
    void load();

    return () => {
      // Membatalkan hak respons sebelumnya untuk mengubah state.
      requestSequence.current += 1;
    };
  }, [load]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();

    return (data?.items || []).filter((item) =>
      !q || [item.code, item.name, item.category, item.locationName]
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [data, search]);

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase();

    return (data?.movements || []).filter((item) =>
      !q || [item.number, item.type, item.category, item.barangName, item.locationName, item.note]
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [data, search]);

  function exportCsv() {
    if (!data) return;

    const rows = tab === "movements"
      ? filteredMovements.map((m) => ({
          tanggal: fmtDate(m.date),
          lokasi: m.locationName,
          dokumen: m.number,
          barang: m.barangName,
          tipe: m.type,
          kategori: m.category,
          arah: m.direction,
          qty: m.qty,
          satuan: m.unit,
          unitCost: m.unitPrice,
          nilai: m.totalValue,
        }))
      : filteredItems.map((i) => ({
          lokasi: i.locationName,
          kode: i.code,
          barang: i.name,
          kategori: i.category,
          satuan: i.unit,
          stockAwal: i.opening,
          barangMasuk: i.incoming,
          barangKeluar: i.outgoing,
          endingSistem: i.endingSystem,
          stockFisik: i.physical ?? "",
          selisih: i.variance ?? "",
          movingAverageCost: i.endingCost,
          nilaiEnding: i.endingValue,
          costKeluar: i.outgoingCost,
          wasteCost: i.wasteCost,
        }));

    if (!rows.length) return;

    const headers = Object.keys(rows[0]);
    const csv = [
      headers.join(";"),
      ...rows.map((row: any) =>
        headers.map((h) => `"${String(row[h] ?? "").replace(/"/g, '""')}"`).join(";")
      ),
    ].join("\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `inventory-cost-control-${month}-${outletId}-${tab}.csv`;
    link.click();

    URL.revokeObjectURL(url);
  }

  function exportPdf() {
    if (!data || exportingPdf) return;

    setExportingPdf(true);

    try {
      const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
        compress: true,
      });

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 12;
      const contentWidth = pageWidth - margin * 2;
      const s = data.summary;

      const selectedLocation =
        locations.find((l) => l.id === outletId)?.name ||
        data.locations.find((l) => l.id === outletId)?.name ||
        "Lokasi Terpilih";

      const periodLabel = month;

      const C = {
        forest: [11, 54, 39] as [number, number, number],
        forest2: [17, 77, 55] as [number, number, number],
        emerald: [5, 150, 105] as [number, number, number],
        mint: [220, 252, 231] as [number, number, number],
        ink: [22, 45, 36] as [number, number, number],
        muted: [105, 124, 115] as [number, number, number],
        line: [222, 232, 225] as [number, number, number],
        paper: [247, 250, 247] as [number, number, number],
        green: [5, 130, 85] as [number, number, number],
        red: [190, 45, 65] as [number, number, number],
        amber: [180, 112, 20] as [number, number, number],
        white: [255, 255, 255] as [number, number, number],
      };

      const addHeader = (title: string, subtitle: string) => {
        doc.setFillColor(...C.forest);
        doc.roundedRect(margin, 8, contentWidth, 27, 2.5, 2.5, "F");

        doc.setFillColor(...C.emerald);
        doc.roundedRect(margin + 5, 13, 10, 10, 1.8, 1.8, "F");

        doc.setTextColor(...C.white);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.text("MGB", margin + 10, 19.5, { align: "center" });

        doc.setFontSize(8);
        doc.text("INVENTORY INTELLIGENCE", margin + 19, 15.5);

        doc.setFontSize(14);
        doc.text(safePdfText(title), margin + 19, 23);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.2);
        doc.setTextColor(211, 231, 219);
        doc.text(safePdfText(subtitle), margin + 19, 29);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(7);
        doc.setTextColor(...C.white);
        doc.text(`PERIODE  ${periodLabel}`, pageWidth - margin - 6, 16, {
          align: "right",
        });

        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(211, 231, 219);
        doc.text(safePdfText(selectedLocation), pageWidth - margin - 6, 22, {
          align: "right",
        });
        doc.text(`Dicetak ${new Date().toLocaleString("id-ID")}`, pageWidth - margin - 6, 28, {
          align: "right",
        });
      };

      const addFooter = () => {
        const pages = doc.getNumberOfPages();

        for (let p = 1; p <= pages; p++) {
          doc.setPage(p);
          doc.setDrawColor(...C.line);
          doc.setLineWidth(0.25);
          doc.line(margin, pageHeight - 10, pageWidth - margin, pageHeight - 10);

          doc.setFont("helvetica", "normal");
          doc.setFontSize(7);
          doc.setTextColor(...C.muted);
          doc.text("DOKUMEN INTERNAL  •  MGB INVENTORY & COST CONTROL", margin, pageHeight - 5.5);
          doc.text(`HALAMAN ${p} / ${pages}`, pageWidth - margin, pageHeight - 5.5, {
            align: "right",
          });
        }
      };

      const tableTheme = {
        theme: "grid" as const,
        headStyles: {
          fillColor: C.forest2,
          textColor: C.white,
          fontStyle: "bold" as const,
          fontSize: 7,
          cellPadding: 2.7,
          lineColor: C.forest2,
        },
        bodyStyles: {
          fontSize: 7,
          textColor: C.ink,
          cellPadding: 2.4,
          lineColor: C.line,
        },
        alternateRowStyles: { fillColor: C.paper },
        styles: {
          lineColor: C.line,
          lineWidth: 0.12,
          overflow: "linebreak" as const,
          valign: "middle" as const,
        },
        margin: { left: margin, right: margin, bottom: 14 },
      };

      if (tab === "summary") {
        addHeader(
          "Laporan Ringkasan Stok & Cost",
          "EXECUTIVE INVENTORY REPORT  /  RINGKASAN KINERJA PERSEDIAAN"
        );

        const cards: {
          label: string;
          value: string;
          accent: [number, number, number];
          hint: string;
        }[] = [
          { label: "STOCK AWAL", value: pdfNumber(s?.opening), accent: C.forest2, hint: "Saldo pembuka" },
          { label: "BARANG MASUK", value: pdfNumber(s?.incoming), accent: C.green, hint: "Penerimaan" },
          { label: "BARANG KELUAR", value: pdfNumber(s?.outgoing), accent: C.red, hint: "Pengeluaran" },
          { label: "ENDING SISTEM", value: pdfNumber(s?.endingSystem), accent: C.forest, hint: "Saldo akhir" },
          { label: "STOCK FISIK", value: s?.physical == null ? "Belum final" : pdfNumber(s.physical), accent: C.forest2, hint: "Hasil opname" },
          { label: "SELISIH OPNAME", value: s?.variance == null ? "—" : pdfNumber(s.variance), accent: Number(s?.variance ?? 0) < 0 ? C.red : C.green, hint: "Fisik vs sistem" },
          { label: "COST OPERASIONAL", value: pdfMoney(s?.operationalCost), accent: C.amber, hint: "Tanpa transfer" },
          { label: "COST WASTE", value: pdfMoney(s?.wasteCost), accent: C.amber, hint: "Penyusutan / waste" },
        ];

        const gap = 3.5;
        const cardW = (contentWidth - gap * 3) / 4;

        cards.forEach((card, i) => {
          const x = margin + (i % 4) * (cardW + gap);
          const y = 41 + Math.floor(i / 4) * 23;

          doc.setFillColor(...C.white);
          doc.setDrawColor(...C.line);
          doc.roundedRect(x, y, cardW, 19.5, 1.8, 1.8, "FD");

          doc.setFillColor(...card.accent);
          doc.roundedRect(x, y, 1.8, 19.5, 0.8, 0.8, "F");

          doc.setFont("helvetica", "bold");
          doc.setFontSize(6.2);
          doc.setTextColor(...C.muted);
          doc.text(card.label, x + 5, y + 5.5);

          doc.setFont("helvetica", "bold");
          doc.setFontSize(card.value.length > 18 ? 8 : 10);
          doc.setTextColor(...card.accent);
          doc.text(safePdfText(card.value), x + 5, y + 12.5);

          doc.setFont("helvetica", "normal");
          doc.setFontSize(6);
          doc.setTextColor(...C.muted);
          doc.text(card.hint, x + 5, y + 17);
        });

        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(...C.forest);
        doc.text("REKONSILIASI PERSEDIAAN", margin, 93);

        autoTable(doc, {
          ...tableTheme,
          startY: 96,
          head: [["KOMPONEN", "KUANTITAS", "NILAI / COST"]],
          body: [
            ["Stock awal", pdfNumber(s?.opening), "—"],
            ["Barang masuk", pdfNumber(s?.incoming), pdfMoney(s?.incomingValue)],
            ["Barang keluar", pdfNumber(s?.outgoing), pdfMoney(s?.outgoingCost)],
            ["Ending sistem", pdfNumber(s?.endingSystem), pdfMoney(s?.endingValue)],
            ["Stock fisik", s?.physical == null ? "Belum tersedia" : pdfNumber(s.physical), "—"],
            ["Selisih opname", s?.variance == null ? "Belum tersedia" : pdfNumber(s.variance), pdfMoney(s?.varianceValue)],
            ["Cost operasional", pdfNumber(s?.operationalOut), pdfMoney(s?.operationalCost)],
            ["Cost waste", pdfNumber(s?.wasteQty), pdfMoney(s?.wasteCost)],
          ],
          columnStyles: {
            0: { cellWidth: 95, fontStyle: "bold" },
            1: { halign: "right" },
            2: { halign: "right" },
          },
          didParseCell: (hook) => {
            if (hook.section !== "body") return;

            const rowIndex = hook.row.index;

            if (hook.column.index === 0 && rowIndex === 1) hook.cell.styles.textColor = C.green;
            if (hook.column.index === 0 && rowIndex === 2) hook.cell.styles.textColor = C.red;
            if (hook.column.index === 0 && rowIndex === 5) hook.cell.styles.textColor = C.amber;
            if (hook.column.index === 2 && (rowIndex === 1 || rowIndex === 3)) hook.cell.styles.textColor = C.green;
            if (hook.column.index === 2 && rowIndex === 2) hook.cell.styles.textColor = C.red;
            if (hook.column.index === 2 && rowIndex === 5) hook.cell.styles.textColor = C.amber;
            if (rowIndex === 3) hook.cell.styles.fontStyle = "bold";
          },
        });

        const finalY = (doc as any).lastAutoTable?.finalY || 145;
        const notesY = Math.min(finalY + 9, pageHeight - 39);

        doc.setFillColor(239, 248, 241);
        doc.setDrawColor(211, 231, 219);
        doc.roundedRect(margin, notesY, contentWidth, 25, 1.8, 1.8, "FD");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(7);
        doc.setTextColor(...C.forest);
        doc.text("METODOLOGI & CATATAN", margin + 4, notesY + 5.5);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(6.3);
        doc.setTextColor(...C.muted);

        const notes = [
          `Sumber kuantitas: ${data.methodology.quantitySource}`,
          `Stock awal: ${data.methodology.openingSource}`,
          `Metode cost: ${data.methodology.costMethod}`,
          ...data.methodology.limitations,
        ];

        notes.slice(0, 4).forEach((note, i) => {
          doc.text(`• ${safePdfText(note)}`, margin + 4, notesY + 10 + i * 3.2, {
            maxWidth: contentWidth - 8,
          });
        });
      } else if (tab === "movements") {
        addHeader(
          "Detail Mutasi Persediaan",
          "STOCK MOVEMENT LEDGER  /  RIWAYAT BARANG MASUK DAN KELUAR"
        );

        autoTable(doc, {
          ...tableTheme,
          startY: 41,
          head: [["TANGGAL", "LOKASI", "NO. DOKUMEN", "BARANG", "KATEGORI", "ARAH", "QTY", "UNIT COST", "NILAI"]],
          body: filteredMovements.map((m) => [
            fmtDate(m.date),
            safePdfText(m.locationName),
            safePdfText(m.number),
            safePdfText(m.barangName),
            safePdfText(m.category.replaceAll("_", " ")),
            m.direction,
            `${pdfNumber(m.qty)} ${safePdfText(m.unit)}`,
            pdfMoney(m.unitPrice),
            pdfMoney(m.totalValue),
          ]),
          columnStyles: {
            2: { cellWidth: 29 },
            3: { cellWidth: 42 },
            5: { halign: "center" },
            6: { halign: "right" },
            7: { halign: "right" },
            8: { halign: "right" },
          },
          didParseCell: (hook) => {
            if (hook.section !== "body") return;

            if (hook.column.index === 5) {
              hook.cell.styles.textColor = hook.cell.raw === "IN" ? C.green : C.red;
              hook.cell.styles.fontStyle = "bold";
            }

            if (hook.column.index === 8) {
              hook.cell.styles.textColor = hook.row.raw?.[5] === "IN" ? C.green : C.red;
              hook.cell.styles.fontStyle = "bold";
            }
          },
        });
      } else {
        addHeader(
          "Detail Barang & Valuasi Persediaan",
          "INVENTORY VALUATION  /  RINCIAN KUANTITAS DAN NILAI STOK"
        );

        autoTable(doc, {
          ...tableTheme,
          startY: 41,
          head: [["LOKASI", "KODE", "NAMA BARANG", "UNIT", "STOCK AWAL", "MASUK", "KELUAR", "ENDING SISTEM", "FISIK", "SELISIH", "WAC", "NILAI ENDING", "BASELINE"]],
          body: filteredItems.map((i) => [
            safePdfText(i.locationName),
            safePdfText(i.code),
            safePdfText(i.name),
            safePdfText(i.unit),
            pdfNumber(i.opening),
            pdfNumber(i.incoming),
            pdfNumber(i.outgoing),
            pdfNumber(i.endingSystem),
            i.physical == null ? "—" : pdfNumber(i.physical),
            i.variance == null ? "—" : pdfNumber(i.variance),
            pdfMoney(i.endingCost),
            pdfMoney(i.endingValue),
            i.baseline === "PHYSICAL" ? "OPNAME" : i.baseline,
          ]),
          styles: { ...tableTheme.styles, fontSize: 6.3, cellPadding: 1.9 },
          headStyles: { ...tableTheme.headStyles, fontSize: 6.2, cellPadding: 2.2 },
          columnStyles: {
            2: { cellWidth: 38 },
            5: { textColor: C.green, halign: "right" },
            6: { textColor: C.red, halign: "right" },
            9: { halign: "right" },
            10: { halign: "right" },
            11: { halign: "right" },
          },
          didParseCell: (hook) => {
            if (hook.section !== "body") return;

            if (hook.column.index === 9) {
              const value = Number(filteredItems[hook.row.index]?.variance ?? 0);
              hook.cell.styles.textColor = value < 0 ? C.red : value > 0 ? C.green : C.muted;
              hook.cell.styles.fontStyle = "bold";
            }
          },
        });
      }

      addFooter();
      doc.save(`MGB-Inventory-Cost-Control-${month}-${outletId}-${tab}.pdf`);
    } catch (e) {
      console.error("Gagal membuat PDF Inventory Cost Control:", e);
      window.alert("PDF gagal dibuat. Periksa console browser untuk detail.");
    } finally {
      setExportingPdf(false);
    }
  }

  const s = data?.summary;

  const tabs: { id: Tab; label: string; icon: any }[] = [
    { id: "summary", label: "Ringkasan", icon: ChartNoAxesCombined },
    { id: "items", label: "Detail Barang", icon: Package },
    { id: "movements", label: "Mutasi Stok", icon: ArrowLeftRight },
  ];

  return (
    <main className="min-h-screen bg-[#f2f7f3] px-3 py-5 text-slate-900 dark:bg-[var(--erp-tone-110d14)] dark:text-slate-100 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1600px] space-y-5">
        <section className="relative overflow-hidden rounded-[26px] bg-[var(--erp-tone-281d30)] px-5 py-6 text-white shadow-[0_14px_40px_rgba(11,54,39,0.20)] sm:px-7 sm:py-7">
          <div className="pointer-events-none absolute -right-12 -top-24 h-72 w-72 rounded-full border-[36px] border-white/[0.035]" />
          <div className="pointer-events-none absolute -bottom-32 right-1/4 h-64 w-64 rounded-full bg-emerald-400/[0.08] blur-3xl" />

          <div className="relative flex flex-col justify-between gap-6 xl:flex-row xl:items-end">
            <div className="max-w-2xl">
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-300/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.19em] text-emerald-200">
                <ChartNoAxesCombined size={14} /> MGB · Inventory Intelligence
              </div>

              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                Inventory &amp; Cost Control
              </h1>

              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
                Monitoring persediaan, rekonsiliasi pergerakan, valuasi biaya, dan hasil stock opname Gudang Pusat maupun outlet dalam satu laporan terintegrasi.
              </p>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 xl:min-w-[590px]">
              <label className="flex h-11 items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.08] px-3 text-sm text-white backdrop-blur">
                <CalendarDays size={16} className="shrink-0 text-emerald-200" />
                <span className="shrink-0 text-xs text-slate-300">Periode</span>
                <input
                  aria-label="Periode"
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="ml-auto min-w-0 bg-transparent text-right text-sm font-semibold outline-none [color-scheme:dark]"
                />
              </label>

              <label className="flex h-11 items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.08] px-3 text-sm text-white backdrop-blur">
                <Store size={16} className="shrink-0 text-emerald-200" />
                <span className="shrink-0 text-xs text-slate-300">Lokasi</span>

                <select
                  value={outletId}
                  onChange={(e) => {
                    setOutletId(e.target.value);
                    setSearch("");
                  }}
                  disabled={locationsLoading}
                  className="ml-auto min-w-0 flex-1 bg-transparent text-right text-sm font-semibold outline-none disabled:opacity-60"
                >
                  <option className="text-slate-900" value="">
                    {locationsLoading ? "Memuat lokasi..." : "Pilih lokasi"}
                  </option>

                  {locations.map((location) => (
                    <option
                      className="text-slate-900"
                      key={location.id}
                      value={location.id}
                    >
                      {location.id === "MAIN" ? "Gudang Pusat (MAIN)" : location.name}
                    </option>
                  ))}
                </select>
              </label>

              <button
                onClick={() => void load()}
                disabled={!outletId || loading}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white shadow-lg shadow-emerald-950/20 transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
                Perbarui Data
              </button>

              <button
                onClick={exportPdf}
                disabled={!data || exportingPdf}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.09] px-4 text-sm font-bold text-white transition hover:bg-white/[0.16] disabled:opacity-50"
              >
                <FileDown size={16} />
                {exportingPdf ? "Menyiapkan PDF..." : "Download PDF"}
              </button>
            </div>
          </div>

          <div className="relative mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/10 pt-4 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Laporan berbasis data ERP
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Warehouse size={13} /> Pusat &amp; outlet
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldAlert size={13} /> Moving weighted average
            </span>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-400">
              Management dashboard
            </p>
            <h2 className="mt-1 text-lg font-extrabold tracking-tight text-[#281D30] dark:text-emerald-100">
              Ikhtisar Persediaan
            </h2>
          </div>

          <button
            onClick={exportCsv}
            disabled={!data}
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-card px-3.5 text-xs font-bold text-slate-600 shadow-sm transition hover:border-emerald-300 hover:text-emerald-800 disabled:opacity-50 dark:border-emerald-900 dark:bg-[var(--erp-tone-1b1421)] dark:text-slate-300"
          >
            <FileSpreadsheet size={14} /> Export CSV
          </button>
        </div>

        {locationError && (
          <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertTriangle size={18} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Daftar lokasi tidak dapat dimuat</p>
              <p className="mt-1">{locationError}</p>
              <button
                onClick={() => void loadLocations()}
                className="mt-2 font-bold underline"
              >
                Coba lagi
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertTriangle size={18} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Laporan tidak dapat dimuat</p>
              <p className="mt-1">{error}</p>
              <button onClick={() => void load()} className="mt-2 font-bold underline">
                Coba muat ulang
              </button>
            </div>
          </div>
        )}

        {locationsLoading ? (
          <div className="rounded-2xl border border-slate-200 bg-card p-8 text-center dark:border-emerald-950 dark:bg-[var(--erp-tone-1b1421)]">
            <RefreshCw size={22} className="mx-auto animate-spin text-emerald-600" />
            <p className="mt-3 text-sm font-semibold text-slate-600 dark:text-slate-300">
              Memuat daftar lokasi...
            </p>
          </div>
        ) : !outletId ? (
          <div className="rounded-2xl border border-dashed border-emerald-300 bg-card px-5 py-14 text-center shadow-sm dark:border-emerald-900 dark:bg-[var(--erp-tone-1b1421)]">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <Warehouse size={25} />
            </div>
            <h3 className="mt-4 text-base font-extrabold text-slate-900 dark:text-white">
              Pilih lokasi terlebih dahulu
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">
              Laporan Inventory &amp; Cost Control belum dimuat. Pilih Gudang Pusat atau salah satu outlet untuk menampilkan data periode yang dipilih.
            </p>
            {locations.length === 0 && !locationError && (
              <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">
                Tidak ada lokasi yang tersedia untuk akun ini.
              </p>
            )}
          </div>
        ) : loading && !data ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-2xl bg-slate-200 dark:bg-[var(--erp-tone-281d30)]"
              />
            ))}
          </div>
        ) : data ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Metric
                label="Stock Awal"
                value={fmtNumber(s?.opening as number)}
                detail="Basis saldo opname sebelumnya"
                icon={Warehouse}
                tone="green"
              />
              <Metric
                label="Total Barang Masuk"
                value={fmtNumber(s?.incoming as number)}
                detail={`Nilai masuk ${fmtMoney(s?.incomingValue as number)}`}
                icon={ArrowDownToLine}
                tone="green"
              />
              <Metric
                label="Total Barang Keluar"
                value={fmtNumber(s?.outgoing as number)}
                detail={`Cost keluar ${fmtMoney(s?.outgoingCost as number)}`}
                icon={ArrowUpFromLine}
                tone="orange"
              />
              <Metric
                label="Ending Sistem"
                value={fmtNumber(s?.endingSystem as number)}
                detail={`Nilai persediaan ${fmtMoney(s?.endingValue as number)}`}
                icon={Boxes}
                tone="green"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Metric
                label="Stock Fisik"
                value={s?.physical == null ? "Belum final" : fmtNumber(s.physical as number)}
                detail="Hasil opname periode terpilih"
                icon={Package}
                tone="slate"
              />
              <Metric
                label="Selisih Opname"
                value={s?.variance == null ? "-" : fmtNumber(s.variance as number)}
                detail={s?.variance == null ? "Menunggu opname final" : `Nilai selisih ${fmtMoney(s?.varianceValue as number)}`}
                icon={s?.variance != null && Number(s.variance) < 0 ? TrendingDown : TrendingUp}
                tone={s?.variance != null && Number(s.variance) < 0 ? "red" : "green"}
              />
              <Metric
                label="Cost Operasional"
                value={fmtMoney(s?.operationalCost as number)}
                detail={`${fmtNumber(s?.operationalOut as number)} unit non-transfer`}
                icon={TrendingDown}
                tone="orange"
              />
              <Metric
                label="Cost Waste"
                value={fmtMoney(s?.wasteCost as number)}
                detail={`${fmtNumber(s?.wasteQty as number)} unit waste`}
                icon={ShieldAlert}
                tone="red"
              />
            </div>

            <section className="overflow-hidden rounded-2xl border border-emerald-100 bg-card shadow-[0_8px_28px_rgba(11,54,39,0.055)] dark:border-emerald-950 dark:bg-[var(--erp-tone-1b1421)]">
              <div className="border-b border-slate-100 px-4 py-4 dark:border-emerald-950 sm:px-5">
                <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
                  <div>
                    <h2 className="font-extrabold tracking-tight text-slate-900 dark:text-white">
                      Rekonsiliasi Periode {month}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Stock awal + barang masuk − barang keluar = ending sistem.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-[var(--erp-tone-120d16)]">
                    {tabs.map((t) => {
                      const Icon = t.icon;

                      return (
                        <button
                          key={t.id}
                          onClick={() => {
                            setTab(t.id);
                            setSearch("");
                          }}
                          className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition ${
                            tab === t.id
                              ? "bg-card text-slate-900 shadow-sm dark:bg-[var(--erp-tone-281d30)] dark:text-white"
                              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                          }`}
                        >
                          <Icon size={14} />
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative w-full sm:max-w-sm">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={tab === "movements" ? "Cari barang, dokumen, tipe..." : "Cari kode, nama barang, lokasi..."}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/10 dark:border-emerald-900 dark:bg-[var(--erp-tone-120d16)]"
                    />
                  </div>

                  <div className="flex items-center gap-3">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {tab === "movements"
                        ? `${filteredMovements.length} mutasi`
                        : `${filteredItems.length} baris barang`}
                    </p>
                    <button
                      onClick={exportPdf}
                      disabled={!data || exportingPdf}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--erp-tone-281d30)] px-3 text-xs font-bold text-white transition hover:bg-[var(--erp-tone-392a44)] disabled:opacity-50 dark:bg-emerald-700 dark:hover:bg-emerald-600"
                    >
                      <Download size={13} />
                      PDF {tab === "movements" ? "Mutasi" : tab === "items" ? "Barang" : "Ringkasan"}
                    </button>
                  </div>
                </div>
              </div>

              {tab === "summary" && (
                <div className="grid gap-4 p-4 xl:grid-cols-2 sm:p-5">
                  <div className="rounded-xl border border-slate-200 p-4 dark:border-emerald-950">
                    <h3 className="mb-3 text-sm font-extrabold">Ringkasan pergerakan</h3>

                    {[
                      ["Stock awal", s?.opening, "text-slate-700 dark:text-slate-200"],
                      ["Barang masuk", s?.incoming, "text-emerald-700 dark:text-emerald-400"],
                      ["Barang keluar", s?.outgoing, "text-rose-700 dark:text-rose-400"],
                      ["Ending sistem", s?.endingSystem, "font-extrabold text-slate-900 dark:text-white"],
                      ["Stock fisik", s?.physical, "text-emerald-800 dark:text-emerald-300"],
                      ["Selisih", s?.variance, Number(s?.variance ?? 0) < 0 ? "text-rose-700 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400"],
                    ].map(([label, value, cls]: any) => (
                      <div
                        key={label}
                        className="flex items-center justify-between border-b border-slate-100 py-2.5 last:border-0 dark:border-emerald-950"
                      >
                        <span className="text-sm text-slate-500 dark:text-slate-400">{label}</span>
                        <span className={`text-sm tabular-nums ${cls}`}>
                          {value == null ? "Belum tersedia" : fmtNumber(Number(value))}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-xl border border-slate-200 p-4 dark:border-emerald-950">
                    <h3 className="mb-3 text-sm font-extrabold">Analisis cost</h3>

                    {[
                      ["Nilai barang masuk", s?.incomingValue],
                      ["Cost seluruh barang keluar", s?.outgoingCost],
                      ["Cost operasional (tanpa transfer)", s?.operationalCost],
                      ["Cost waste", s?.wasteCost],
                      ["Nilai ending sistem", s?.endingValue],
                      ["Nilai selisih opname", s?.varianceValue],
                    ].map(([label, value]: any) => (
                      <div
                        key={label}
                        className="flex items-center justify-between border-b border-slate-100 py-2.5 last:border-0 dark:border-emerald-950"
                      >
                        <span className="text-sm text-slate-500 dark:text-slate-400">{label}</span>
                        <span className="text-sm font-bold tabular-nums">
                          {value == null ? "-" : fmtMoney(Number(value))}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === "items" && (
                <div className="overflow-x-auto">
                  <table className="min-w-[1250px] w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[10px] uppercase tracking-[0.12em] text-slate-500 dark:bg-[var(--erp-tone-120d16)] dark:text-slate-400">
                      <tr>
                        {["Lokasi / Barang", "Stock Awal", "Masuk", "Keluar", "Ending Sistem", "Stock Fisik", "Selisih", "WAC", "Nilai Ending", "Baseline"].map((h) => (
                          <th key={h} className="whitespace-nowrap px-3 py-3.5 font-extrabold">{h}</th>
                        ))}
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredItems.map((item) => (
                        <tr
                          key={`${item.locationId}-${item.barangId}`}
                          className="transition hover:bg-slate-50/80 dark:hover:bg-emerald-950/60"
                        >
                          <td className="px-3 py-3.5">
                            <p className="font-bold text-slate-900 dark:text-white">{item.name}</p>
                            <p className="mt-1 text-[10px] text-slate-500">
                              {item.code} · {item.locationName} · {item.category}
                            </p>
                          </td>
                          <td className="px-3 py-3 tabular-nums">{fmtNumber(item.opening)} {item.unit}</td>
                          <td className="px-3 py-3 font-bold text-emerald-700 dark:text-emerald-400">{fmtNumber(item.incoming)}</td>
                          <td className="px-3 py-3 font-bold text-rose-700 dark:text-rose-400">{fmtNumber(item.outgoing)}</td>
                          <td className="px-3 py-3 font-extrabold">{fmtNumber(item.endingSystem)} {item.unit}</td>
                          <td className="px-3 py-3">{item.physical == null ? "-" : fmtNumber(item.physical)}</td>
                          <td className={`px-3 py-3 font-extrabold ${Number(item.variance) < 0 ? "text-rose-600" : Number(item.variance) > 0 ? "text-emerald-600" : ""}`}>
                            {item.variance == null ? "-" : fmtNumber(item.variance)}
                          </td>
                          <td className="px-3 py-3">{fmtMoney(item.endingCost)}</td>
                          <td className="px-3 py-3 font-bold">{fmtMoney(item.endingValue)}</td>
                          <td className="px-3 py-3">
                            {item.baseline === "PHYSICAL" ? (
                              <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                                Opname fisik
                              </span>
                            ) : item.baseline === "LEDGER" ? (
                              <span className="rounded-full bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                                Ledger
                              </span>
                            ) : (
                              <span className="rounded-full bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                                Belum ada
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}

                      {filteredItems.length === 0 && (
                        <tr>
                          <td colSpan={10} className="px-4 py-14 text-center text-slate-500">
                            Tidak ada data barang untuk filter ini.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {tab === "movements" && (
                <div className="overflow-x-auto">
                  <table className="min-w-[1100px] w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[10px] uppercase tracking-[0.12em] text-slate-500 dark:bg-[var(--erp-tone-120d16)] dark:text-slate-400">
                      <tr>
                        {["Tanggal", "Lokasi", "Dokumen", "Barang", "Kategori", "Arah", "Qty", "Unit Cost", "Nilai"].map((h) => (
                          <th key={h} className="whitespace-nowrap px-3 py-3.5 font-extrabold">{h}</th>
                        ))}
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredMovements.map((m) => (
                        <tr key={m.id} className="transition hover:bg-slate-50/80 dark:hover:bg-emerald-950/60">
                          <td className="whitespace-nowrap px-3 py-3.5">{fmtDate(m.date)}</td>
                          <td className="px-3 py-3.5 font-medium">{m.locationName}</td>
                          <td className="px-3 py-3.5 font-bold">
                            {m.number || "-"}
                            <p className="mt-1 font-normal text-[10px] text-slate-400">{m.type}</p>
                          </td>
                          <td className="px-3 py-3.5 font-semibold">{m.barangName}</td>
                          <td className="px-3 py-3.5">{m.category.replaceAll("_", " ")}</td>
                          <td className="px-3 py-3.5">
                            <span className={`rounded-md px-2 py-1 text-[10px] font-extrabold ${
                              m.direction === "IN"
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                                : "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                            }`}>
                              {m.direction}
                            </span>
                          </td>
                          <td className="px-3 py-3.5 tabular-nums">{fmtNumber(m.qty)} {m.unit}</td>
                          <td className="px-3 py-3.5">{fmtMoney(m.unitPrice)}</td>
                          <td className="px-3 py-3.5 font-bold">{fmtMoney(m.totalValue)}</td>
                        </tr>
                      ))}

                      {filteredMovements.length === 0 && (
                        <tr>
                          <td colSpan={9} className="px-4 py-14 text-center text-slate-500">
                            Belum ada mutasi yang tercatat pada periode ini.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="grid gap-4 xl:grid-cols-2">
              <div className="rounded-2xl border border-emerald-100 bg-card p-4 shadow-sm dark:border-emerald-950 dark:bg-[var(--erp-tone-1b1421)] sm:p-5">
                <h3 className="flex items-center gap-2 text-sm font-extrabold">
                  <CheckCircle2 size={17} className="text-emerald-600" />
                  Status Stock Opname
                </h3>

                <div className="mt-3 space-y-2">
                  {data.currentFinalized.map((loc) => (
                    <div
                      key={loc.locationId}
                      className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-3 dark:bg-[var(--erp-tone-120d16)]"
                    >
                      <div>
                        <p className="text-sm font-bold">{loc.locationName}</p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          {loc.code || "Belum ada opname final"}
                          {loc.date ? ` · ${fmtDate(loc.date)}` : ""}
                        </p>
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                        loc.finalized
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                          : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                      }`}>
                        {loc.finalized ? "Final" : "Menunggu"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-100 bg-card p-4 shadow-sm dark:border-emerald-950 dark:bg-[var(--erp-tone-1b1421)] sm:p-5">
                <h3 className="flex items-center gap-2 text-sm font-extrabold">
                  <ArrowLeftRight size={17} className="text-emerald-700" />
                  Basis Stock Awal
                </h3>

                <div className="mt-3 space-y-2">
                  {data.priorBaselines.map((loc) => (
                    <div
                      key={loc.locationId}
                      className="rounded-xl bg-slate-50 px-3 py-3 dark:bg-[var(--erp-tone-120d16)]"
                    >
                      <p className="text-sm font-bold">{loc.locationName}</p>
                      <p className="mt-1 text-[11px] leading-5 text-slate-500">
                        {loc.code
                          ? `${loc.code} · ${fmtDate(loc.date)}`
                          : "Belum ada stock opname final sebelum periode ini; sistem menggunakan saldo ledger terakhir jika tersedia."}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4 dark:border-amber-900/70 dark:bg-amber-950/20 sm:p-5">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-amber-900 dark:text-amber-200">
                <AlertTriangle size={17} /> Catatan perhitungan &amp; validasi
              </h3>

              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5 text-amber-900/80 dark:text-amber-100/80">
                {data.methodology.limitations.map((note, i) => (
                  <li key={i}>{note}</li>
                ))}
              </ul>

              <p className="mt-3 text-xs text-amber-900/80 dark:text-amber-100/80">
                <strong>Sumber kuantitas:</strong> {data.methodology.quantitySource}
              </p>
              <p className="mt-1 text-xs text-amber-900/80 dark:text-amber-100/80">
                <strong>Stock awal:</strong> {data.methodology.openingSource}
              </p>
              <p className="mt-1 text-xs text-amber-900/80 dark:text-amber-100/80">
                <strong>Cost:</strong> {data.methodology.costMethod}
              </p>
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}
