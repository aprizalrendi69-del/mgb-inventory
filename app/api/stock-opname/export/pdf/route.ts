import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COMPANY_NAME = "PT. MITRA GARAM BOGATAMA";
const COMPANY_ADDRESS = "Jl. Danau Sunter Selatan Blok 04 No.24, Jakarta Utara 14350";
const GREEN: [number, number, number] = [32, 77, 64];
const GREEN_LIGHT: [number, number, number] = [234, 243, 239];
const TEXT: [number, number, number] = [35, 49, 44];
const MUTED: [number, number, number] = [107, 120, 113];
const BORDER: [number, number, number] = [222, 232, 226];
const RED: [number, number, number] = [190, 55, 55];
const BLUE: [number, number, number] = [38, 105, 155];

function fmt(value: unknown) {
  const n = Number(value);
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 3 }).format(Number.isFinite(n) ? n : 0);
}

function fmtDate(value: Date | string | null | undefined) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

function statusText(status: string) {
  if (status === "APPROVED" || status === "CLOSED") return "DISAHKAN";
  if (status === "COUNTING" || status === "OPEN") return "DALAM PEMERIKSAAN";
  return status || "DRAFT";
}

export async function GET(req: NextRequest) {
  try {
    const rawId = new URL(req.url).searchParams.get("id");
    const id = Number(rawId);
    if (!rawId || !Number.isInteger(id) || id <= 0) {
      return new Response("Parameter ID opname tidak valid.", { status: 400 });
    }

    const opname = await prisma.stockOpname.findUnique({
      where: { id },
      include: { items: { include: { barang: true } } },
    });

    if (!opname) return new Response("Data tidak ditemukan", { status: 404 });

    const items = opname.items ?? [];
    const itemCount = items.length;
    const matchedCount = items.filter((item) => Number(item.difference) === 0).length;
    const differentCount = itemCount - matchedCount;
    const positiveTotal = items.reduce((sum, item) => sum + Math.max(Number(item.difference) || 0, 0), 0);
    const negativeTotal = items.reduce((sum, item) => sum + Math.abs(Math.min(Number(item.difference) || 0, 0)), 0);
    const netDifference = items.reduce((sum, item) => sum + (Number(item.difference) || 0), 0);
    const accuracy = itemCount ? (matchedCount / itemCount) * 100 : 0;

    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;

    // Header band
    doc.setFillColor(...GREEN);
    doc.rect(0, 0, pageWidth, 43, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text(COMPANY_NAME, margin, 14);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(225, 240, 232);
    doc.text(COMPANY_ADDRESS, margin, 20);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.setTextColor(255, 255, 255);
    doc.text("LAPORAN STOCK OPNAME", margin, 32);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text("GUDANG PUSAT  /  MAIN", margin, 38);

    // Session information panel
    const infoY = 50;
    const infoH = 22;
    doc.setDrawColor(...BORDER);
    doc.setFillColor(250, 252, 250);
    doc.roundedRect(margin, infoY, pageWidth - margin * 2, infoH, 2.5, 2.5, "FD");
    const col1 = margin + 5;
    const col2 = pageWidth * 0.36;
    const col3 = pageWidth * 0.62;
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.setFont("helvetica", "normal");
    doc.text("NOMOR OPNAME", col1, infoY + 7);
    doc.text("TANGGAL OPNAME", col2, infoY + 7);
    doc.text("STATUS", col3, infoY + 7);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...TEXT);
    doc.text(String(opname.number ?? opname.id), col1, infoY + 15);
    doc.text(fmtDate(opname.date), col2, infoY + 15);
    doc.setTextColor(...GREEN);
    doc.text(statusText(opname.status), col3, infoY + 15);

    // Summary cards
    const cardsY = 78;
    const gap = 4;
    const cardW = (pageWidth - margin * 2 - gap * 3) / 4;
    const cards = [
      { label: "TOTAL BARANG", value: fmt(itemCount), accent: GREEN },
      { label: "SESUAI SISTEM", value: fmt(matchedCount), accent: GREEN },
      { label: "ITEM SELISIH", value: fmt(differentCount), accent: differentCount ? BLUE : GREEN },
      { label: "AKURASI", value: `${accuracy.toFixed(1)}%`, accent: GREEN },
    ];
    cards.forEach((card, index) => {
      const x = margin + index * (cardW + gap);
      doc.setDrawColor(...BORDER);
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(x, cardsY, cardW, 20, 2, 2, "FD");
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.2);
      doc.setTextColor(...MUTED);
      doc.text(card.label, x + 4, cardsY + 6);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(...card.accent);
      doc.text(card.value, x + 4, cardsY + 15);
    });

    // Difference summary
    const summaryY = 103;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...TEXT);
    doc.text("RINGKASAN SELISIH", margin, summaryY);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(`Lebih: +${fmt(positiveTotal)}    |    Kurang: -${fmt(negativeTotal)}    |    Selisih bersih: ${netDifference > 0 ? "+" : ""}${fmt(netDifference)}`, margin, summaryY + 5);

    autoTable(doc, {
      startY: 112,
      margin: { left: margin, right: margin, top: 12, bottom: 22 },
      head: [["NO", "KODE / BARCODE", "NAMA BARANG", "STOK SISTEM", "STOK FISIK", "SELISIH", "SATUAN", "CATATAN"]],
      body: items.map((item, index) => {
        const barang = item.barang as { name?: string; code?: string | null; barcode?: string | null; unit?: string | null } | null;
        return [
          String(index + 1),
          barang?.code || barang?.barcode || `ID ${item.barangId}`,
          barang?.name || "Barang tidak tersedia",
          fmt(item.systemQty),
          fmt(item.physicalQty),
          `${Number(item.difference) > 0 ? "+" : ""}${fmt(item.difference)}`,
          barang?.unit || "-",
          (item.note || "-").toString(),
        ];
      }),
      theme: "grid",
      styles: {
        font: "helvetica",
        fontSize: 7.5,
        textColor: TEXT,
        lineColor: BORDER,
        lineWidth: 0.15,
        cellPadding: 2.4,
        valign: "middle",
        overflow: "linebreak",
      },
      headStyles: {
        fillColor: GREEN,
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 7,
        cellPadding: 3,
      },
      alternateRowStyles: { fillColor: [248, 251, 249] },
      columnStyles: {
        0: { cellWidth: 9, halign: "center" },
        1: { cellWidth: 31 },
        2: { cellWidth: 67 },
        3: { cellWidth: 25, halign: "right" },
        4: { cellWidth: 25, halign: "right" },
        5: { cellWidth: 23, halign: "right", fontStyle: "bold" },
        6: { cellWidth: 17, halign: "center" },
        7: { cellWidth: "auto" },
      },
      didParseCell(data) {
        if (data.section === "body" && data.column.index === 5) {
          const raw = Number(items[data.row.index]?.difference ?? 0);
          if (raw > 0) data.cell.styles.textColor = BLUE;
          else if (raw < 0) data.cell.styles.textColor = RED;
          else data.cell.styles.textColor = GREEN;
        }
      },
      didDrawPage(data) {
        const currentPage = doc.getNumberOfPages();
        doc.setDrawColor(...BORDER);
        doc.line(margin, pageHeight - 14, pageWidth - margin, pageHeight - 14);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
        doc.setTextColor(...MUTED);
        doc.text("PT. Mitra Garam Bogatama · Dokumen Stock Opname", margin, pageHeight - 8);
        doc.text(`Halaman ${currentPage}`, pageWidth - margin, pageHeight - 8, { align: "right" });
      },
    });

    // Sign-off section on final page; add a page if table leaves insufficient room.
    let finalY = (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 120;
    if (finalY > pageHeight - 48) {
      doc.addPage();
      finalY = 20;
    }
    const signY = finalY + 12;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...TEXT);
    doc.text("Diperiksa oleh,", pageWidth - margin - 70, signY);
    doc.text("Disahkan oleh,", pageWidth - margin - 25, signY, { align: "right" });
    doc.setDrawColor(...BORDER);
    doc.line(pageWidth - margin - 75, signY + 22, pageWidth - margin - 42, signY + 22);
    doc.line(pageWidth - margin - 35, signY + 22, pageWidth - margin, signY + 22);
    doc.setFontSize(7);
    doc.setTextColor(...MUTED);
    doc.text("Nama / Tanggal", pageWidth - margin - 58.5, signY + 27, { align: "center" });
    doc.text("Nama / Tanggal", pageWidth - margin - 17.5, signY + 27, { align: "center" });

    const pdf = doc.output("arraybuffer");
    const filename = `stock-opname-${String(opname.number ?? id).replace(/[^a-zA-Z0-9-_]/g, "-")}.pdf`;
    return new Response(pdf, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("STOCK OPNAME PDF EXPORT ERROR:", error);
    return new Response("Gagal membuat PDF Stock Opname.", { status: 500 });
  }
}
