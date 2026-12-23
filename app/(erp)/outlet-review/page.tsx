
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  Boxes,
  CalendarDays,
  Factory,
  RefreshCw,
  TrendingDown,
  Wallet,
  ClipboardCheck,
  FileText,
  Copy,
  Download,
  Check,
} from "lucide-react";

const money = (v: any) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(v ?? 0));

const qty = (v: any) =>
  new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(Number(v ?? 0));

const dateLabel = (v: any) =>
  v
    ? new Date(v).toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      })
    : "—";

const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });

function Metric({ label, value, note, icon: Icon }: any) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-card p-4 shadow-sm transition-colors dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {label}
        </span>
        <span className="rounded-xl bg-emerald-50 p-2 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
          <Icon size={17} />
        </span>
      </div>
      <div className="mt-3 text-xl font-extrabold text-slate-900 dark:text-white">
        {value}
      </div>
      {note && (
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {note}
        </p>
      )}
    </div>
  );
}

function Section({ title, icon: Icon, children }: any) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-card p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
      <h3 className="mb-4 flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-slate-800 dark:text-slate-100">
        <Icon size={17} className="text-emerald-700 dark:text-emerald-400" />
        {title}
      </h3>
      {children}
    </section>
  );
}

function categoryStatus(value: any) {
  const status = String(value ?? "-").toUpperCase().trim();

  if (["CRITICAL", "OVER", "DANGER", "TIDAK AMAN"].includes(status))
    return "CRITICAL";

  if (["WARNING", "WARN", "PERHATIAN"].includes(status))
    return "WARNING";

  if (["AMAN", "NORMAL", "SAFE"].includes(status))
    return "AMAN";

  return "-";
}

function getCategoryRows(costControlData: any, outletId: number | string) {
  const outlet = costControlData?.outlets?.find(
    (item: any) => Number(item?.outlet?.id) === Number(outletId),
  );

  return Array.isArray(outlet?.monthly?.rows) ? outlet.monthly.rows : [];
}


function getCostControlMonthly(costControlData: any, outletId: number | string) {
  const outlet = costControlData?.outlets?.find(
    (item: any) => Number(item?.outlet?.id) === Number(outletId),
  );
  const monthly = outlet?.monthly ?? {};
  const opening = Number(monthly.opening ?? 0);
  const received = Number(monthly.received ?? monthly.purchase ?? 0);
  const ending = Number(monthly.ending ?? 0);
  const waste = Number(monthly.waste ?? 0);
  const costOfSales = Number(monthly.cost ?? 0);
  const stockMovement = opening + received - ending;
  const wastePlusCostOfSales = waste + costOfSales;
  const stockOpnameBasedCostOfSales = stockMovement - waste;
  const costOfSalesDifference = stockOpnameBasedCostOfSales - costOfSales;

  return {
    opening,
    received,
    ending,
    waste,
    costOfSales,
    stockMovement,
    wastePlusCostOfSales,
    stockOpnameBasedCostOfSales,
    costOfSalesDifference,
    reconciliation: stockMovement - wastePlusCostOfSales,
  };
}


function getCostControlMessageFindings(
  costControlData: any,
  outletId: number | string,
) {
  if (!costControlData) {
    return [
      "• Data API Cost Control tidak berhasil dimuat; angka dan status Cost Control belum dapat diverifikasi.",
    ];
  }

  const outlet = costControlData?.outlets?.find(
    (item: any) => Number(item?.outlet?.id) === Number(outletId),
  );

  if (!outlet) {
    return [
      "• Data Cost Control untuk outlet ini tidak ditemukan pada response API.",
    ];
  }

  const monthly = outlet?.monthly;
  if (!monthly || typeof monthly !== "object") {
    return [
      "• Ringkasan bulanan Cost Control tidak tersedia untuk outlet/periode ini.",
    ];
  }

  const findings: string[] = [];
  const receivedValue = monthly.received ?? monthly.purchase;
  const reconciliationInputs = [
    monthly.opening,
    receivedValue,
    monthly.ending,
    monthly.waste,
    monthly.cost,
  ];
  const hasCompleteReconciliation = reconciliationInputs.every(
    (value: any) =>
      value !== undefined &&
      value !== null &&
      value !== "" &&
      Number.isFinite(Number(value)),
  );

  if (hasCompleteReconciliation) {
    const cc = getCostControlMonthly(costControlData, outletId);

    findings.push(
      `• Rekonsiliasi: ${money(cc.reconciliation)} (Opening ${money(cc.opening)} + Barang Masuk ${money(cc.received)} − Ending ${money(cc.ending)} − Waste ${money(cc.waste)} − Cost of Sales ${money(cc.costOfSales)}).`,
    );

    if (Math.abs(cc.reconciliation) > 1) {
      findings.push(
        cc.reconciliation > 0
          ? `• BERMASALAH: nilai pergerakan stok lebih besar ${money(cc.reconciliation)} dibanding Waste + Cost of Sales. Periksa penerimaan, stok awal/akhir, waste, dan pemakaian.`
          : `• BERMASALAH: nilai Waste + Cost of Sales lebih besar ${money(Math.abs(cc.reconciliation))} dibanding pergerakan stok. Periksa transaksi pemakaian, waste, harga, dan stok awal/akhir.`,
      );
    } else {
      findings.push("• Rekonsiliasi Cost Control berada pada toleransi Rp1.");
    }
  } else {
    findings.push(
      "• BERMASALAH: komponen Opening, Barang Masuk, Ending, Waste, atau Cost of Sales belum lengkap; rekonsiliasi belum dapat dinilai.",
    );
  }

  const categoryRows = getCategoryRows(costControlData, outletId);
  const unsafeRows = getUnsafeCategoryRows(costControlData, outletId);

  if (categoryRows.length === 0) {
    findings.push(
      "• Data kategori Cost Control kosong; status Food Cost dan % Net Sales per kategori belum dapat dinilai (bukan berarti aman).",
    );
  } else if (unsafeRows.length > 0) {
    findings.push(
      `• BERMASALAH: ditemukan ${unsafeRows.length} kategori berstatus WARNING/CRITICAL:`,
    );

    unsafeRows.slice(0, 8).forEach((row: any) => {
      const statuses = [
        row.foodRisk !== "-" ? `Food Cost ${row.foodRisk}` : null,
        row.salesRisk !== "-" ? `% Net Sales ${row.salesRisk}` : null,
      ].filter(Boolean);

      findings.push(
        `  - ${row.category ?? "Tanpa kategori"}: Cost ${money(row.cost)}, Food Cost ${Number(row.ratioFoodCost ?? 0).toFixed(2)}% (${row.foodRisk}), % Net Sales ${Number(row.ratioToSales ?? 0).toFixed(2)}% (${row.salesRisk})${statuses.length ? "" : " (status belum tersedia)"}.`,
      );
    });

    if (unsafeRows.length > 8) {
      findings.push(`  - ${unsafeRows.length - 8} kategori bermasalah lainnya tidak ditampilkan.`);
    }
  } else {
    findings.push(
      "• Tidak ditemukan status WARNING/CRITICAL pada kategori yang memiliki benchmark. Kategori tanpa benchmark tidak dianggap aman.",
    );
  }

  return findings;
}

function getUnsafeCategoryRows(costControlData: any, outletId: number | string) {
  return getCategoryRows(costControlData, outletId)
    .map((row: any) => ({
      ...row,
      foodRisk: categoryStatus(row?.foodStatus),
      salesRisk: categoryStatus(row?.salesStatus),
    }))
    .filter(
      (row: any) =>
        row.foodRisk === "CRITICAL" ||
        row.foodRisk === "WARNING" ||
        row.salesRisk === "CRITICAL" ||
        row.salesRisk === "WARNING",
    );
}

function getOutletReviewStatus(review: any, costControlData: any) {
  const unsafe = getUnsafeCategoryRows(costControlData, review?.outlet?.id);

  const critical = unsafe.some(
    (row: any) =>
      row.foodRisk === "CRITICAL" || row.salesRisk === "CRITICAL",
  );

  const warning = unsafe.length > 0;

  if (review?.status === "PERLU TINDAKAN" || critical)
    return "PERLU TINDAKAN";

  if (review?.status === "PERLU PERHATIAN" || warning)
    return "PERLU PERHATIAN";

  return review?.status ?? "BELUM DINILAI";
}

function getStockOpnameTreatment(review: any) {
  const value = Number(review?.stockOpname?.varianceValue ?? 0);
  const qtyValue = Number(review?.stockOpname?.varianceQty ?? 0);

  return {
    label: "Selisih Stock Opname",
    shortLabel: "Selisih Stock Opname",
    value,
    originalValue: value,
    qty: qtyValue,
    originalQty: qtyValue,
    note: "Selisih fisik terhadap sistem tetap menjadi koreksi stok tersendiri. Pemakaian bulanan untuk dibandingkan dengan Cost of Sales dihitung dari Opening + Barang Masuk − Ending Fisik − Waste.",
  };
}

/**
 * Pemakaian transaksi ERP dan Cost of Sales berbasis pergerakan Stock Opname
 * adalah dua indikator berbeda. Cost of Sales direkonsiliasi dari Opening +
 * Barang Masuk - Ending Fisik - Waste; selisih fisik vs sistem tetap terpisah.
 */
function getOutletUsageSummary(review: any) {
  const transactionCost = Number(review?.usage?.cost ?? 0);
  const transactionQty = Number(review?.usage?.qty ?? 0);
  const transactionCount = Number(review?.usage?.count ?? 0);

  return {
    transactionCost,
    transactionQty,
    transactionCount,
    totalCost: transactionCost,
    totalQty: transactionQty,
  };
}

function buildReviewMessage(
  review: any,
  month: string,
  costControlData: any,
) {
  const outlet = review?.outlet ?? {};
  const financial = review?.financial ?? {};
  const expense = review?.expense ?? {};

  const opname = getStockOpnameTreatment(review);
  const usage = getOutletUsageSummary(review);
  const status = getOutletReviewStatus(review, costControlData);

  const groups = (expense.byType ?? [])
    .filter(
      (item: any) =>
        Number(item.cost ?? 0) !== 0 || Number(item.count ?? 0) > 0,
    )
    .sort(
      (a: any, b: any) =>
        Number(b.cost ?? 0) - Number(a.cost ?? 0),
    )
    .slice(0, 3);

  const findings = (review?.findings ?? []).filter(
    (item: any) => item.level === "HIGH" || item.level === "MEDIUM",
  );

  const lines = [
    `*REVIEW KINERJA OUTLET*`,
    `*${outlet.name ?? "Outlet"}*`,
    `Periode: ${monthLabel(month)}`,
    `Status: ${status}`,
    "",
    `*RINGKASAN*`,
    `Net Sales: ${financial.netSales == null ? "Belum diinput" : money(financial.netSales)}`,
    `Total barang keluar: ${money(expense.cost)}`,
    `Waste disetujui: ${money(review?.waste?.cost)}`,
    "",
    `*PEMAKAIAN OUTLET*`,
    `Pemakaian transaksi ERP: ${money(usage.transactionCost)}`,
    `Koreksi fisik vs sistem: ${money(opname.originalValue)}`,
    `Pemakaian dari Stock Opname: ${money(getCostControlMonthly(costControlData, outlet.id).stockOpnameBasedCostOfSales)}`,
    `Cost of Sales Cost Control: ${money(getCostControlMonthly(costControlData, outlet.id).costOfSales)}`,
    `Selisih rekonsiliasi Stock Opname vs CoS: ${money(getCostControlMonthly(costControlData, outlet.id).reconciliation)}`,
    `Pemakaian transaksi ERP: ${money(usage.totalCost)}`,
    "",
    `*TEMUAN COST CONTROL*`,
    ...getCostControlMessageFindings(costControlData, outlet.id),
  ];

  lines.push(
    "",
    `*PRODUKSI*`,
    `Manufacture: ${qty(review?.production?.manufactureQty)} (${review?.production?.manufactureCount ?? 0} transaksi)`,
    `Cutting: ${qty(review?.production?.cuttingOutputQty)} (${review?.production?.cuttingCount ?? 0} transaksi)`,
  );

  if (groups.length) {
    lines.push(
      "",
      "*RINCIAN BARANG KELUAR*",
      ...groups.map(
        (item: any) =>
          `• ${String(item.type ?? "Lainnya").replaceAll("_", " ")}: ${money(item.cost)}`,
      ),
    );
  }

  if (findings.length) {
    lines.push(
      "",
      "*PERLU DITINDAKLANJUTI*",
      ...findings.slice(0, 2).map(
        (item: any) => `• ${item.title}`,
      ),
    );
  } else {
    lines.push("", "Tidak ada temuan utama yang perlu ditindaklanjuti.");
  }

  lines.push(
    "",
    "_Review berdasarkan transaksi ERP dan data yang tersedia pada periode terpilih._",
  );

  return lines.join("\n");
}

function RiskBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    CRITICAL: "bg-red-100 text-red-800",
    WARNING: "bg-amber-100 text-amber-800",
    AMAN: "bg-emerald-100 text-emerald-800",
    "-": "bg-slate-100 text-slate-500",
  };

  const labels: Record<string, string> = {
    CRITICAL: "TIDAK AMAN • CRITICAL",
    WARNING: "PERLU PERHATIAN",
    AMAN: "AMAN",
    "-": "BELUM ADA BENCHMARK",
  };

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-extrabold ${
        styles[status] ?? styles["-"]
      }`}
    >
      {labels[status] ?? status}
    </span>
  );
}

function CategoryRiskSection({ costControlData, outletId }: any) {
  const allRows = getCategoryRows(costControlData, outletId);
  const unsafeRows = getUnsafeCategoryRows(costControlData, outletId);

  return (
    <Section title="Kategori Cost Control Tidak Aman" icon={AlertTriangle}>
      {!costControlData ? (
        <p className="text-sm text-slate-500">
          Data benchmark kategori Cost Control tidak berhasil dimuat. Status
          kategori belum dapat dinilai.
        </p>
      ) : allRows.length === 0 ? (
        <p className="text-sm text-slate-500">
          Tidak ada baris kategori Cost Control untuk outlet dan periode ini.
          Ini bukan berarti seluruh kategori aman.
        </p>
      ) : unsafeRows.length === 0 ? (
        <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/40">
          <p className="text-sm font-bold text-emerald-900 dark:text-emerald-100">
            Tidak ditemukan kategori berstatus WARNING atau CRITICAL.
          </p>
          <p className="mt-1 text-xs leading-5 text-emerald-800 dark:text-emerald-200">
            Seluruh kategori yang memiliki benchmark berada di bawah batas
            warning pada data Cost Control periode ini. Kategori tanpa
            benchmark tidak dihitung sebagai aman.
          </p>
        </div>
      ) : (
        <>
          <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
            Ditemukan <b>{unsafeRows.length} kategori</b> dengan indikator di
            atas batas aman. Kategori ini otomatis memengaruhi status review
            outlet dan perlu ditindaklanjuti.
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="p-3">Kategori</th>
                  <th className="p-3 text-right">Cost</th>
                  <th className="p-3 text-right">Food Cost</th>
                  <th className="p-3">Status Food Cost</th>
                  <th className="p-3 text-right">% Net Sales</th>
                  <th className="p-3">Status Net Sales</th>
                </tr>
              </thead>
              <tbody>
                {unsafeRows.map((row: any, index: number) => (
                  <tr
                    key={`${row.category ?? "category"}-${index}`}
                    className="border-t border-slate-100 dark:border-slate-700"
                  >
                    <td className="p-3 font-bold text-slate-800 dark:text-slate-100">
                      {row.category ?? "Tanpa kategori"}
                    </td>
                    <td className="p-3 text-right font-semibold">
                      {money(row.cost)}
                    </td>
                    <td className="p-3 text-right">
                      {Number(row.ratioFoodCost ?? 0).toFixed(2)}%
                    </td>
                    <td className="p-3">
                      <RiskBadge status={row.foodRisk} />
                    </td>
                    <td className="p-3 text-right">
                      {Number(row.ratioToSales ?? 0).toFixed(2)}%
                    </td>
                    <td className="p-3">
                      <RiskBadge status={row.salesRisk} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-3 space-y-2">
            {unsafeRows.map((row: any, index: number) => (
              <div
                key={`action-${row.category ?? index}`}
                className="rounded-xl border border-slate-100 p-3 text-xs leading-5 text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                <b className="text-slate-800 dark:text-slate-100">
                  Tindak lanjut {row.category}:
                </b>{" "}
                {row.foodRisk === "CRITICAL" ||
                row.salesRisk === "CRITICAL"
                  ? "Prioritaskan audit pemakaian, porsi, waste, pencatatan penerimaan, dan kesesuaian stok fisik. Periksa transaksi sumber sebelum melakukan koreksi."
                  : "Pantau tren pemakaian dan waste, validasi penerimaan serta porsi, dan lakukan pemeriksaan stok untuk mencegah kategori masuk kondisi kritis."}
              </div>
            ))}
          </div>
        </>
      )}

      <p className="mt-3 text-[11px] leading-5 text-slate-400">
        Sumber: monthly.rows dari API Cost Control untuk outlet dan bulan yang
        dipilih. Status mengikuti benchmark Food Cost dan % terhadap Net Sales
        yang dihitung Cost Control; review tidak membuat benchmark baru.
      </p>
    </Section>
  );
}

export default function OutletReviewPage() {
  const [month, setMonth] = useState(
    new Date()
      .toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" })
      .slice(0, 7),
  );

  const [outlets, setOutlets] = useState<any[]>([]);
  const [outletId, setOutletId] = useState("");
  const [role, setRole] = useState("");
  const [data, setData] = useState<any>(null);
  const [costControlData, setCostControlData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [prefersDark, setPrefersDark] = useState(false);
  const [copiedOutlet, setCopiedOutlet] = useState<string>("");

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const syncTheme = () => setPrefersDark(media.matches);

    syncTheme();
    media.addEventListener?.("change", syncTheme);

    return () => media.removeEventListener?.("change", syncTheme);
  }, []);

  async function copyReview(review: any) {
    const message = buildReviewMessage(review, month, costControlData);

    try {
      await navigator.clipboard.writeText(message);
      setCopiedOutlet(String(review.outlet.id));
      window.setTimeout(() => setCopiedOutlet(""), 1800);
    } catch {
      setError(
        "Browser tidak mengizinkan salin otomatis. Pilih dan salin teks review secara manual.",
      );
    }
  }

  async function downloadReviewPdf(review: any) {
    try {
      const [{ default: JsPDF }, autoTableModule] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
      ]);

      const autoTable =
        (autoTableModule as any).default ?? (autoTableModule as any);

      const doc = new JsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });

      const outlet = review.outlet ?? {};
      const opname = getStockOpnameTreatment(review);
      const usage = getOutletUsageSummary(review);
      const categoryRows = getCategoryRows(costControlData, outlet.id);
      const unsafeRows = getUnsafeCategoryRows(costControlData, outlet.id);
      const findings = Array.isArray(review.findings)
        ? review.findings
        : [];

      const periodLabel = monthLabel(month);
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 14;
      const contentWidth = pageWidth - margin * 2;

      const status = getOutletReviewStatus(review, costControlData);

      const darkGreen: [number, number, number] = [24, 53, 45];
      const green: [number, number, number] = [36, 84, 71];
      const lightGreen: [number, number, number] = [232, 242, 237];
      const muted: [number, number, number] = [105, 119, 113];
      const textColor: [number, number, number] = [45, 55, 52];

      let y = 0;

      const setText = () => {
        doc.setTextColor(...textColor);
        doc.setFont("helvetica", "normal");
      };

      const drawPageHeader = () => {
        doc.setFillColor(...darkGreen);
        doc.rect(0, 0, pageWidth, 36, "F");

        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(13);
        doc.text("MGB", margin, 12);

        doc.setFontSize(10);
        doc.text("OUTLET PERFORMANCE REVIEW", margin, 20);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.text(
          `${String(outlet.name ?? "Outlet")}  |  ${periodLabel}`,
          margin,
          28,
        );

        doc.setFontSize(7);
        doc.text("DOKUMEN EVALUASI INTERNAL", pageWidth - margin, 12, {
          align: "right",
        });
      };

      const drawFooter = () => {
        const pageCount = doc.internal.getNumberOfPages();

        for (let page = 1; page <= pageCount; page++) {
          doc.setPage(page);

          doc.setDrawColor(220, 228, 224);
          doc.setLineWidth(0.2);
          doc.line(
            margin,
            pageHeight - 13,
            pageWidth - margin,
            pageHeight - 13,
          );

          doc.setFont("helvetica", "normal");
          doc.setFontSize(7);
          doc.setTextColor(...muted);

          doc.text(
            "PT. Mitra Garam Bogatama • Dokumen evaluasi internal",
            margin,
            pageHeight - 8,
          );

          doc.text(
            `Halaman ${page} dari ${pageCount}`,
            pageWidth - margin,
            pageHeight - 8,
            { align: "right" },
          );
        }
      };

      const ensureSpace = (height: number) => {
        if (y + height > pageHeight - 19) {
          doc.addPage();
          drawPageHeader();
          y = 44;
        }
      };

      const sectionTitle = (title: string, subtitle?: string) => {
        ensureSpace(subtitle ? 16 : 11);

        doc.setFillColor(...lightGreen);
        doc.roundedRect(margin, y - 4, contentWidth, 8, 1.5, 1.5, "F");

        doc.setTextColor(...darkGreen);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.text(title.toUpperCase(), margin + 3, y + 1);

        y += 9;

        if (subtitle) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(7);
          doc.setTextColor(...muted);
          doc.text(subtitle, margin, y);
          y += 5;
        }
      };

      const table = (
        head: string[][],
        body: any[][],
        options: any = {},
      ) => {
        ensureSpace(options.minimumHeight ?? 18);

        autoTable(doc, {
          startY: y,
          head,
          body,
          theme: "grid",
          margin: {
            left: margin,
            right: margin,
            top: 43,
            bottom: 18,
          },
          pageBreak: "auto",
          rowPageBreak: "avoid",
          styles: {
            font: "helvetica",
            fontSize: options.fontSize ?? 7.5,
            cellPadding: options.cellPadding ?? 2.5,
            textColor,
            lineColor: [220, 228, 224],
            lineWidth: 0.15,
            overflow: "linebreak",
            valign: "middle",
          },
          headStyles: {
            fillColor: darkGreen,
            textColor: [255, 255, 255],
            fontStyle: "bold",
            fontSize: 7,
            cellPadding: 2.8,
          },
          alternateRowStyles: {
            fillColor: [246, 249, 247],
          },
          columnStyles: options.columnStyles ?? {},
          ...(options.didParseCell
            ? { didParseCell: options.didParseCell }
            : {}),
          didDrawPage: () => {
            drawPageHeader();
          },
        });

        y = (doc as any).lastAutoTable.finalY + (options.afterGap ?? 6);
      };

      const noData = (message: string) => {
        ensureSpace(12);
        doc.setFont("helvetica", "italic");
        doc.setFontSize(8);
        doc.setTextColor(...muted);

        const lines = doc.splitTextToSize(message, contentWidth);
        doc.text(lines, margin, y);
        y += lines.length * 4 + 5;

        setText();
      };

      // -----------------------------------------------------
      // HALAMAN PERTAMA & IDENTITAS REVIEW
      // -----------------------------------------------------

      drawPageHeader();
      y = 44;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(15);
      doc.setTextColor(...darkGreen);
      doc.text("Laporan Evaluasi Kinerja Outlet", margin, y);

      y += 6;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(...muted);
      doc.text(
        "Ringkasan operasional, persediaan, pemakaian, produksi, dan pengendalian biaya.",
        margin,
        y,
      );

      y += 9;

      // Kotak status review
      doc.setFillColor(...lightGreen);
      doc.roundedRect(margin, y, contentWidth, 18, 2, 2, "F");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...darkGreen);
      doc.text("OUTLET", margin + 4, y + 6);

      doc.setFontSize(11);
      doc.text(String(outlet.name ?? "Outlet"), margin + 4, y + 12);

      doc.setFontSize(7);
      doc.setTextColor(...muted);
      doc.text("PERIODE", pageWidth - 65, y + 6);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(...darkGreen);
      doc.text(periodLabel, pageWidth - 65, y + 12);

      y += 24;

      // Ringkasan eksekutif
      sectionTitle("Ringkasan eksekutif");

      const summaryCards = [
        {
          label: "NET SALES",
          value:
            review.financial?.netSales == null
              ? "Belum diinput"
              : money(review.financial.netSales),
        },
        {
          label: "TOTAL PEMAKAIAN",
          value: money(usage.totalCost),
        },
        {
          label: "WASTE DISETUJUI",
          value: money(review.waste?.cost),
        },
        {
          label: "TOTAL BARANG KELUAR",
          value: money(review.expense?.cost),
        },
      ];

      const cardGap = 3;
      const cardWidth = (contentWidth - cardGap * 3) / 4;

      summaryCards.forEach((card, index) => {
        const x = margin + index * (cardWidth + cardGap);

        doc.setFillColor(246, 249, 247);
        doc.roundedRect(x, y, cardWidth, 19, 1.5, 1.5, "F");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(5.8);
        doc.setTextColor(...muted);
        doc.text(card.label, x + 2, y + 5);

        doc.setFontSize(7.5);
        doc.setTextColor(...darkGreen);

        const valueLines = doc.splitTextToSize(
          card.value,
          cardWidth - 4,
        );

        doc.text(valueLines.slice(0, 2), x + 2, y + 12);
      });

      y += 24;

      table(
        [["INDIKATOR", "HASIL", "KETERANGAN"]],
        [
          [
            "Status review",
            status,
            "Hasil evaluasi periode terpilih",
          ],
          [
            "Total pemakaian",
            money(usage.totalCost),
            "Hanya transaksi ERP; selisih Stock Opname tidak digabungkan",
          ],
          [
            "Total produksi",
            qty(
              Number(review.production?.manufactureQty ?? 0) +
                Number(review.production?.cuttingOutputQty ?? 0),
            ),
            `${review.production?.manufactureCount ?? 0} manufacture • ${review.production?.cuttingCount ?? 0} cutting`,
          ],
          [
            "Cost Control",
            (() => {
              const cc = costControlData?.outlets?.find(
                (x: any) =>
                  Number(x.outlet?.id) === Number(outlet.id),
              );

              return cc?.monthly?.cost === undefined
                ? "Tidak tersedia"
                : money(cc.monthly.cost);
            })(),
            "Mengikuti perhitungan API Cost Control",
          ],
          [
            "Pemakaian dari Stock Opname",
            money(getCostControlMonthly(costControlData, outlet.id).stockOpnameBasedCostOfSales),
            "Opening + Barang Masuk - Ending Fisik - Waste",
          ],
          [
            "Selisih rekonsiliasi Stock Opname vs CoS",
            money(getCostControlMonthly(costControlData, outlet.id).reconciliation),
            "Target Rp0; pergerakan stok dibanding Waste + Cost of Sales",
          ],
        ],
      );

      // -----------------------------------------------------
      // STOCK OPNAME
      // -----------------------------------------------------

      sectionTitle(
        "Stock Opname Bulanan",
        "Hasil pemeriksaan stok dan klasifikasi selisih sesuai jenis outlet.",
      );

      table(
        [["INFORMASI", "HASIL"]],
        [
          ["Opname akhir", review.stockOpname?.closingCode ?? "Belum ada"],
          ["Tanggal opname", dateLabel(review.stockOpname?.closingDate)],
          ["Opname sebelumnya", review.stockOpname?.openingCode ?? "Tidak tersedia"],
          ["Tanggal sebelumnya", dateLabel(review.stockOpname?.openingDate)],
          ["Item diperiksa", qty(review.stockOpname?.closingItemCount)],
          ["Item berbeda", qty(review.stockOpname?.varianceItemCount)],
          [
            opname.label,
            `${qty(opname.originalQty)} qty • ${money(opname.originalValue)}`,
          ],
        ],
      );

      // Penjelasan klasifikasi dibuat jelas di PDF
      ensureSpace(19);

      doc.setFillColor(
        ...(opname.nonCentral
          ? ([232, 243, 250] as [number, number, number])
          : ([250, 244, 230] as [number, number, number])),
      );

      doc.roundedRect(margin, y, contentWidth, 15, 1.5, 1.5, "F");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(...darkGreen);
      doc.text(
        opname.nonCentral
          ? "KLASIFIKASI: PEMAKAIAN OUTLET"
          : "KLASIFIKASI: SELISIH STOCK OPNAME CENTRAL KITCHEN",
        margin + 3,
        y + 5,
      );

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);

      const noteLines = doc.splitTextToSize(
        opname.note,
        contentWidth - 6,
      );

      doc.text(noteLines.slice(0, 2), margin + 3, y + 10);

      y += 20;

      if (review.stockOpname?.varianceItems?.length) {
        sectionTitle("Rincian item selisih Stock Opname");

        table(
          [["BARANG", "STOK SISTEM", "STOK FISIK", "SELISIH", "UNIT"]],
          review.stockOpname.varianceItems.map((item: any) => [
            item.name ?? "-",
            qty(item.systemQty),
            qty(item.physicalQty),
            qty(item.difference),
            item.unit ?? "-",
          ]),
          {
            fontSize: 7,
            columnStyles: {
              0: { cellWidth: 65 },
              1: { halign: "right" },
              2: { halign: "right" },
              3: { halign: "right" },
            },
          },
        );
      }

      // -----------------------------------------------------
      // WASTE DAN PEMAKAIAN
      // -----------------------------------------------------

      sectionTitle(
        "Waste & Pemakaian Outlet",
        "Pemakaian transaksi ERP dan selisih Stock Opname ditampilkan terpisah; keduanya tidak dijumlahkan.",
      );

      const usageRows: any[][] = [
        [
          "Pemakaian dari transaksi ERP",
          String(review.usage?.count ?? 0),
          qty(review.usage?.qty),
          money(usage.transactionCost),
        ],
      ];

      usageRows.push([
        "TOTAL PEMAKAIAN TRANSAKSI ERP",
        "-",
        qty(usage.totalQty),
        money(usage.totalCost),
      ]);

      usageRows.push([
        "SELISIH STOCK OPNAME (TERPISAH)",
        "-",
        qty(opname.originalQty),
        money(opname.originalValue),
      ]);

      usageRows.push([
        "Waste disetujui",
        String(review.waste?.count ?? 0),
        qty(review.waste?.qty),
        money(review.waste?.cost),
      ]);

      table(
        [["JENIS", "JUMLAH TRX", "KUANTITAS", "NILAI"]],
        usageRows,
        {
          fontSize: 7.5,
          columnStyles: {
            0: { cellWidth: 85 },
            1: { halign: "right" },
            2: { halign: "right" },
            3: { halign: "right" },
          },
        },
      );

      if (review.waste?.items?.length) {
        sectionTitle("Rincian waste disetujui");

        table(
          [["TANGGAL", "NOMOR", "BARANG", "QTY", "NILAI"]],
          review.waste.items.map((item: any) => [
            dateLabel(item.date),
            item.number ?? "-",
            item.name ?? "-",
            qty(item.qty),
            money(item.cost),
          ]),
          { fontSize: 6.8 },
        );
      }

      // -----------------------------------------------------
      // RINCIAN BARANG KELUAR
      // -----------------------------------------------------

      sectionTitle(
        "Rincian Seluruh Barang Keluar",
        "Daftar transaksi barang keluar yang dikirim oleh API review.",
      );

      const expenseItems = review.expense?.items ?? [];

      table(
        [["TANGGAL", "NOMOR", "JENIS", "BARANG", "QTY", "NILAI"]],
        expenseItems.length
          ? expenseItems.map((item: any) => [
              dateLabel(item.date),
              item.number ?? "-",
              String(item.type ?? "-").replaceAll("_", " "),
              item.name ?? "-",
              qty(item.qty),
              money(item.cost),
            ])
          : [["-", "-", "-", "Tidak ada transaksi barang keluar", "-", "-"]],
        {
          fontSize: 6.5,
          columnStyles: {
            0: { cellWidth: 22 },
            1: { cellWidth: 27 },
            2: { cellWidth: 27 },
            3: { cellWidth: 55 },
            4: { halign: "right" },
            5: { halign: "right" },
          },
        },
      );

      // -----------------------------------------------------
      // PRODUKSI
      // -----------------------------------------------------

      sectionTitle(
        "Produksi & Manufacture",
        "Ringkasan proses Manufacture dan Cutting yang tercatat pada periode terpilih.",
      );

      table(
        [["PROSES", "DOKUMEN", "TANGGAL", "INPUT / RENCANA", "OUTPUT"]],
        [
          ...(review.production?.manufactureOrders ?? []).map(
            (item: any) => [
              "Manufacture",
              item.number ?? "-",
              dateLabel(item.date),
              qty(item.plannedQty),
              qty(item.producedQty),
            ],
          ),
          ...(review.production?.cuttingProcesses ?? []).map(
            (item: any) => [
              "Cutting",
              item.number ?? "-",
              dateLabel(item.date),
              `${item.input ?? "-"}: ${qty(item.inputQty)}`,
              qty(item.saleableQty),
            ],
          ),
        ].length
          ? [
              ...(review.production?.manufactureOrders ?? []).map(
                (item: any) => [
                  "Manufacture",
                  item.number ?? "-",
                  dateLabel(item.date),
                  qty(item.plannedQty),
                  qty(item.producedQty),
                ],
              ),
              ...(review.production?.cuttingProcesses ?? []).map(
                (item: any) => [
                  "Cutting",
                  item.number ?? "-",
                  dateLabel(item.date),
                  `${item.input ?? "-"}: ${qty(item.inputQty)}`,
                  qty(item.saleableQty),
                ],
              ),
            ]
          : [["-", "Tidak ada produksi", "-", "-", "-"]],
        { fontSize: 6.8 },
      );

      // -----------------------------------------------------
      // COST CONTROL
      // -----------------------------------------------------

      sectionTitle(
        "Net Sales & Cost Control",
        "Nilai Cost Control menggunakan data dari endpoint Cost Control utama.",
      );

      const ccOutlet = costControlData?.outlets?.find(
        (item: any) =>
          Number(item.outlet?.id) === Number(outlet.id),
      );

      table(
        [["INDIKATOR", "NILAI", "KETERANGAN"]],
        [
          [
            "Net Sales",
            review.financial?.netSales == null
              ? "Belum diinput"
              : money(review.financial.netSales),
            "Nilai tersimpan pada periode review",
          ],
          [
            "Total Cost Control",
            ccOutlet?.monthly?.cost === undefined
              ? "Tidak tersedia"
              : money(ccOutlet.monthly.cost),
            "Data API Cost Control",
          ],
          [
            "Food Cost",
            ccOutlet?.monthly?.foodCost === undefined
              ? "Tidak tersedia"
              : `${Number(ccOutlet.monthly.foodCost).toFixed(2)}%`,
            "Persentase Cost Control",
          ],
          [
            "Pemakaian transaksi ERP",
            money(usage.totalCost),
            "Hanya transaksi ERP; selisih Stock Opname dihitung dan ditampilkan terpisah",
          ],
          [
            "Waste + Cost of Sales",
            money(getCostControlMonthly(costControlData, outlet.id).wastePlusCostOfSales),
            "Waste Cost Control + Cost of Sales Cost Control",
          ],
        ],
      );

      // -----------------------------------------------------
      // KATEGORI COST CONTROL
      // -----------------------------------------------------

      sectionTitle(
        "Kategori Cost Control",
        "Kategori WARNING dan CRITICAL ditampilkan lebih dahulu jika tersedia.",
      );

      const displayedCategoryRows = unsafeRows.length
        ? unsafeRows
        : categoryRows;

      table(
        [
          [
            "KATEGORI",
            "COST",
            "FOOD COST",
            "STATUS FOOD",
            "% NET SALES",
            "STATUS SALES",
          ],
        ],
        displayedCategoryRows.length
          ? displayedCategoryRows.map((item: any) => [
              item.category ?? "Tanpa kategori",
              money(item.cost),
              `${Number(item.ratioFoodCost ?? 0).toFixed(2)}%`,
              categoryStatus(item.foodStatus),
              `${Number(item.ratioToSales ?? 0).toFixed(2)}%`,
              categoryStatus(item.salesStatus),
            ])
          : [["Data kategori belum tersedia", "-", "-", "-", "-", "-"]],
        { fontSize: 6.5 },
      );

      // -----------------------------------------------------
      // KESIMPULAN DAN REKOMENDASI
      // -----------------------------------------------------

      sectionTitle(
        "Kesimpulan & Rekomendasi",
        "Temuan dan tindak lanjut berdasarkan data review.",
      );

      table(
        [["TEMUAN", "DETAIL"]],
        findings.length
          ? findings.map((item: any) => [
              item.title ?? "Temuan",
              item.detail ?? "-",
            ])
          : [
              [
                "Belum ada temuan tambahan",
                "Data temuan tidak tersedia pada response review.",
              ],
            ],
        { fontSize: 7 },
      );

      const unsafeActions = unsafeRows.map((item: any) => ({
        title: item.category ?? "Kategori",
        detail:
          item.foodRisk === "CRITICAL" ||
          item.salesRisk === "CRITICAL"
            ? "Prioritaskan pemeriksaan pemakaian, porsi, waste, penerimaan, dan kesesuaian stok fisik."
            : "Pantau tren pemakaian, waste, penerimaan, dan kesesuaian porsi.",
      }));

      if (unsafeActions.length) {
        sectionTitle("Prioritas tindak lanjut");

        table(
          [["KATEGORI", "TINDAKAN YANG DISARANKAN"]],
          unsafeActions.map((item: any) => [
            item.title,
            item.detail,
          ]),
          { fontSize: 7 },
        );
      }

      // Catatan metodologi di bagian akhir
      ensureSpace(20);

      doc.setFillColor(246, 249, 247);
      doc.roundedRect(margin, y, contentWidth, 16, 1.5, 1.5, "F");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.setTextColor(...darkGreen);
      doc.text("CATATAN METODOLOGI", margin + 3, y + 5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.5);
      doc.setTextColor(...muted);

      const methodology =
        "Cost of Sales dibandingkan dengan pemakaian berbasis pergerakan Stock Opname: Opening + Barang Masuk - Ending Fisik - Waste. Selisih fisik terhadap stok sistem tetap dicatat sebagai koreksi stok tersendiri. Untuk outlet dengan Manufacture/Central Kitchen, pergerakan produksi perlu diperiksa agar tidak terjadi penghitungan ganda.";

      const methodologyLines = doc.splitTextToSize(
        methodology,
        contentWidth - 6,
      );

      doc.text(methodologyLines.slice(0, 2), margin + 3, y + 10);

      drawFooter();

      const safeName = String(outlet.name ?? "outlet")
        .replace(/[^a-z0-9-_]+/gi, "-")
        .replace(/^-+|-+$/g, "");

      doc.save(`Review-Outlet-${safeName}-${month}.pdf`);
    } catch (e) {
      console.error("Gagal membuat PDF review outlet:", e);

      setError(
        "PDF gagal dibuat. Pastikan dependency jspdf dan jspdf-autotable sudah terpasang.",
      );
    }
  }

  useEffect(() => {
    let alive = true;

    fetch("/api/me", { cache: "no-store" })
      .then((response) => response.json())
      .then(async (json) => {
        if (!alive) return;

        const user = json?.user ?? json?.data?.user ?? null;
        const currentRole = String(user?.role ?? "").toUpperCase();

        setRole(currentRole);

        if (user?.outletId) setOutletId(String(user.outletId));

        if (
          !["OUTLET_ADMIN", "ADMIN_OUTLET", "STAFF_OUTLET"].includes(
            currentRole,
          )
        ) {
          const response = await fetch("/api/outlet", {
            cache: "no-store",
          });

          const outletJson = await response.json();

          if (alive) {
            setOutlets(
              Array.isArray(outletJson?.data)
                ? outletJson.data
                : [],
            );
          }
        } else if (user?.outletId) {
          setOutlets([
            {
              id: user.outletId,
              name: user?.outlet?.name ?? "Outlet Saya",
            },
          ]);
        }
      })
      .catch(() => setError("Gagal memuat identitas pengguna."));

    return () => {
      alive = false;
    };
  }, []);

  async function load() {
    setLoading(true);
    setError("");

    try {
      const query = new URLSearchParams({ month });

      if (outletId) query.set("outletId", outletId);

      const [reviewResponse, costResponse] = await Promise.all([
        fetch(`/api/outlet-review?${query}`, {
          cache: "no-store",
        }),
        fetch(`/api/cost-control?${query}`, {
          cache: "no-store",
        }),
      ]);

      const [reviewJson, costJson] = await Promise.all([
        reviewResponse.json(),
        costResponse.json(),
      ]);

      if (!reviewResponse.ok || !reviewJson?.success) {
        throw new Error(
          reviewJson?.message || "Review gagal dimuat.",
        );
      }

      setData(reviewJson.data);

      setCostControlData(
        costResponse.ok && costJson?.success
          ? costJson.data
          : null,
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Gagal memuat review.",
      );

      setData(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (month && role) load();

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, outletId, role]);

  const reviews = data?.outlets ?? [];

  const selected = outletId
    ? reviews.filter(
        (item: any) => String(item.outlet.id) === outletId,
      )
    : reviews;

  const aggregate = useMemo(
    () =>
      selected.reduce(
        (acc: any, item: any) => {
          const opname = getStockOpnameTreatment(item);
          const usage = getOutletUsageSummary(item);

          return {
            sales:
              acc.sales +
              Number(item.financial?.netSales ?? 0),

            waste:
              acc.waste +
              Number(item.waste?.cost ?? 0),

            usage:
              acc.usage +
              Number(usage.totalCost ?? 0),

            expense:
              acc.expense +
              Number(item.expense?.cost ?? 0),

            variance:
              acc.variance + Number(opname.originalValue ?? 0),

            expenseQty:
              acc.expenseQty +
              Number(item.expense?.qty ?? 0),

            produced:
              acc.produced +
              Number(item.production?.manufactureQty ?? 0) +
              Number(item.production?.cuttingOutputQty ?? 0),

            costControl:
              acc.costControl +
              getCostControlMonthly(costControlData, item.outlet.id).costOfSales,

            wastePlusCostOfSales:
              acc.wastePlusCostOfSales +
              getCostControlMonthly(costControlData, item.outlet.id).wastePlusCostOfSales,

            costControlStockMovement:
              acc.costControlStockMovement +
              getCostControlMonthly(costControlData, item.outlet.id).stockMovement,

            costControlReconciliation:
              acc.costControlReconciliation +
              getCostControlMonthly(costControlData, item.outlet.id).reconciliation,
          };
        },
        {
          sales: 0,
          waste: 0,
          usage: 0,
          expense: 0,
          variance: 0,
          expenseQty: 0,
          produced: 0,
          costControl: 0,
          wastePlusCostOfSales: 0,
          costControlStockMovement: 0,
          costControlReconciliation: 0,
        },
      ),
    [selected, costControlData],
  );

  return (
    <main
      className={`${
        prefersDark
          ? "dark bg-slate-950 text-slate-100"
          : "bg-slate-50 text-slate-900"
      } min-h-screen p-4 transition-colors md:p-7`}
    >
      <div className="mx-auto max-w-[1500px] space-y-6">
        <header className="overflow-hidden rounded-3xl bg-gradient-to-br from-[var(--erp-tone-281d30)] via-[var(--erp-tone-3e2e4a)] to-[var(--erp-tone-7a4e73)] p-6 text-white shadow-lg md:p-8">
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-bold tracking-wider">
                <Activity size={14} />
                MGB • OUTLET PERFORMANCE REVIEW
              </div>

              <h1 className="text-2xl font-black md:text-3xl">
                Review Menyeluruh Outlet
              </h1>

              <p className="mt-2 max-w-2xl text-sm leading-6 text-emerald-50">
                Evaluasi operasional bulanan berbasis catatan ERP:
                persediaan, Stock Opname, waste, pemakaian, produksi,
                dan Net Sales.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <label className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-2">
                <CalendarDays size={16} />
                <input
                  type="month"
                  value={month}
                  onChange={(event) => setMonth(event.target.value)}
                  className="bg-transparent text-sm font-bold text-white outline-none [color-scheme:dark]"
                />
              </label>

              {![
                "OUTLET_ADMIN",
                "ADMIN_OUTLET",
                "STAFF_OUTLET",
              ].includes(role) && (
                <select
                  value={outletId}
                  onChange={(event) => setOutletId(event.target.value)}
                  className="min-w-48 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm font-bold text-white outline-none"
                >
                  <option value="" className="text-slate-900">
                    Semua Outlet
                  </option>

                  {outlets.map((outlet) => (
                    <option
                      key={outlet.id}
                      value={outlet.id}
                      className="text-slate-900"
                    >
                      {outlet.name}
                    </option>
                  ))}
                </select>
              )}

              <button
                onClick={load}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-card px-4 py-2 text-sm font-extrabold text-[#281D30] disabled:opacity-60"
              >
                <RefreshCw
                  size={16}
                  className={loading ? "animate-spin" : ""}
                />
                {loading ? "Memuat..." : "Refresh Review"}
              </button>
            </div>
          </div>
        </header>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">
            {error}
          </div>
        )}

        {loading && !data && (
          <div className="rounded-2xl border bg-card p-10 text-center text-sm text-slate-500">
            Mengumpulkan data operasional outlet...
          </div>
        )}

        {data && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
              <Metric
                label="Net Sales Tersimpan"
                value={money(aggregate.sales)}
                note="Periode yang dipilih"
                icon={Wallet}
              />

              <Metric
                label="Total Pemakaian Outlet"
                value={money(aggregate.usage)}
                note="Hanya pemakaian dari transaksi ERP"
                icon={TrendingDown}
              />

              <Metric
                label="Koreksi Fisik vs Sistem"
                value={money(aggregate.variance)}
                note="Selisih hasil hitung fisik terhadap stok sistem"
                icon={ClipboardCheck}
              />

              <Metric
                label="Waste + Cost of Sales"
                value={money(aggregate.wastePlusCostOfSales)}
                note="Waste dan Cost of Sales dari Cost Control"
                icon={Boxes}
              />

              <Metric
                label="Selisih Stock Opname vs CoS"
                value={money(aggregate.costControlReconciliation)}
                note="Opening + Barang Masuk − Ending Fisik dibanding Waste + Cost of Sales; target Rp0"
                icon={ClipboardCheck}
              />

              <Metric
                label="Output Produksi"
                value={qty(aggregate.produced)}
                note="Manufacture + Cutting (kuantitas)"
                icon={Factory}
              />
            </div>

            {selected.length === 0 && (
              <div className="rounded-2xl border bg-card p-8 text-center text-slate-500">
                Tidak ada outlet aktif atau data outlet tidak ditemukan.
              </div>
            )}

            <div className="space-y-6">
              {selected.map((r: any) => {
                const opname = getStockOpnameTreatment(r);
                const usage = getOutletUsageSummary(r);
                const reviewStatus = getOutletReviewStatus(
                  r,
                  costControlData,
                );

                return (
                  <article
                    key={r.outlet.id}
                    className="space-y-4 rounded-3xl border border-slate-200 bg-slate-100/70 p-3 dark:border-slate-700 dark:bg-slate-900/70 md:p-5"
                  >
                    <div className="flex flex-col justify-between gap-3 rounded-2xl bg-card p-5 shadow-sm dark:bg-slate-900 md:flex-row md:items-center">
                      <div>
                        <div className="text-xs font-bold uppercase tracking-widest text-slate-400">
                          Outlet {r.outlet.code}
                        </div>

                        <h2 className="mt-1 text-xl font-black text-slate-900 dark:text-white">
                          {r.outlet.name}
                        </h2>

                        <p className="mt-1 text-xs text-slate-500">
                          Review periode {monthLabel(month)}
                        </p>
                      </div>

                      <span
                        className={`inline-flex w-fit items-center gap-2 rounded-full px-4 py-2 text-xs font-extrabold ${
                          reviewStatus === "TERKENDALI"
                            ? "bg-emerald-100 text-emerald-800"
                            : reviewStatus === "PERLU TINDAKAN"
                              ? "bg-red-100 text-red-800"
                              : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {reviewStatus === "TERKENDALI" ? (
                          <BadgeCheck size={15} />
                        ) : (
                          <AlertTriangle size={15} />
                        )}
                        {reviewStatus}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => copyReview(r)}
                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-card px-4 py-2 text-xs font-extrabold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                      >
                        {copiedOutlet === String(r.outlet.id) ? (
                          <Check size={15} />
                        ) : (
                          <Copy size={15} />
                        )}

                        {copiedOutlet === String(r.outlet.id)
                          ? "Pesan tersalin"
                          : "Salin pesan review"}
                      </button>

                      <button
                        onClick={() => downloadReviewPdf(r)}
                        className="inline-flex items-center gap-2 rounded-xl bg-[var(--erp-tone-281d30)] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-[var(--erp-tone-3e2e4a)]"
                      >
                        <Download size={15} />
                        Download PDF Review
                      </button>
                    </div>

                    <div className="grid gap-4 xl:grid-cols-2">
                      <Section
                        title="Stock Opname Bulanan"
                        icon={ClipboardCheck}
                      >
                        <div className="grid grid-cols-2 gap-3 text-sm">
                          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                            <p className="text-xs text-slate-500">
                              Opname akhir
                            </p>
                            <p className="mt-1 font-bold">
                              {r.stockOpname.closingCode ?? "Belum ada"}
                            </p>
                            <p className="text-xs text-slate-500">
                              {dateLabel(r.stockOpname.closingDate)}
                            </p>
                          </div>

                          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                            <p className="text-xs text-slate-500">
                              Opname sebelumnya
                            </p>
                            <p className="mt-1 font-bold">
                              {r.stockOpname.openingCode ?? "Tidak tersedia"}
                            </p>
                            <p className="text-xs text-slate-500">
                              {dateLabel(r.stockOpname.openingDate)}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-slate-500">
                              Item diperiksa
                            </p>
                            <p className="text-lg font-extrabold">
                              {qty(r.stockOpname.closingItemCount)}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-slate-500">
                              Item selisih
                            </p>
                            <p className="text-lg font-extrabold">
                              {qty(r.stockOpname.varianceItemCount)}
                            </p>
                          </div>
                        </div>

                        <div
                          className={`mt-3 rounded-xl border p-3 ${
                            opname.nonCentral
                              ? "border-sky-200 bg-sky-50 text-sky-950 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-100"
                              : "border-amber-100 bg-amber-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100"
                          }`}
                        >
                          <div className="flex justify-between gap-3 text-sm">
                            <span>{opname.shortLabel} • kuantitas</span>
                            <b>
                              {qty(opname.originalQty)}
                            </b>
                          </div>

                          <div className="mt-1 flex justify-between gap-3 text-sm">
                            <span>{opname.shortLabel} • nilai</span>
                            <b>
                              {money(opname.originalValue)}
                            </b>
                          </div>

                          <p className="mt-2 text-xs leading-5">
                            {opname.note}
                          </p>
                        </div>

                        {r.stockOpname.varianceItems?.length > 0 && (
                          <div className="mt-3 overflow-x-auto">
                            <table className="w-full text-left text-xs">
                              <thead className="text-slate-500">
                                <tr>
                                  <th className="py-2">Barang</th>
                                  <th className="py-2 text-right">
                                    Sistem
                                  </th>
                                  <th className="py-2 text-right">
                                    Fisik
                                  </th>
                                  <th className="py-2 text-right">
                                    Selisih
                                  </th>
                                </tr>
                              </thead>

                              <tbody>
                                {r.stockOpname.varianceItems.map(
                                  (item: any, index: number) => (
                                    <tr
                                      key={index}
                                      className="border-t border-slate-100 dark:border-slate-700"
                                    >
                                      <td className="py-2 font-semibold">
                                        {item.name}
                                      </td>
                                      <td className="py-2 text-right">
                                        {qty(item.systemQty)}
                                      </td>
                                      <td className="py-2 text-right">
                                        {qty(item.physicalQty)}
                                      </td>
                                      <td className="py-2 text-right font-bold">
                                        {qty(item.difference)} {item.unit}
                                      </td>
                                    </tr>
                                  ),
                                )}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </Section>

                      <Section title="Waste & Pemakaian" icon={TrendingDown}>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="rounded-xl bg-rose-50 p-3 dark:bg-rose-950/40">
                            <p className="text-xs text-rose-700 dark:text-rose-300">
                              Waste disetujui
                            </p>
                            <p className="mt-1 text-lg font-black text-rose-900 dark:text-rose-100">
                              {money(r.waste.cost)}
                            </p>
                            <p className="text-xs text-rose-700 dark:text-rose-300">
                              {r.waste.count} transaksi • {qty(r.waste.qty)} qty
                            </p>
                          </div>

                          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                            <p className="text-xs text-slate-500">
                              Pemakaian transaksi
                            </p>
                            <p className="mt-1 text-lg font-black text-slate-900 dark:text-white">
                              {money(usage.transactionCost)}
                            </p>
                            <p className="text-xs text-slate-500">
                              {usage.transactionCount} transaksi •{" "}
                              {qty(usage.transactionQty)} qty
                            </p>
                          </div>

                          <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 dark:border-sky-900 dark:bg-sky-950/40">
                            <p className="text-xs font-semibold text-sky-800 dark:text-sky-300">
                              Selisih Stock Opname (terpisah)
                            </p>
                            <p className="mt-1 text-lg font-black text-sky-950 dark:text-sky-100">
                              {money(opname.originalValue)}
                            </p>
                            <p className="text-xs text-sky-800 dark:text-sky-300">
                              {qty(opname.originalQty)} qty
                            </p>
                          </div>

                          <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/40">
                            <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                              Total pemakaian transaksi ERP
                            </p>
                            <p className="mt-1 text-lg font-black text-emerald-950 dark:text-emerald-100">
                              {money(usage.totalCost)}
                            </p>
                            <p className="text-xs text-emerald-800 dark:text-emerald-300">
                              {qty(usage.totalQty)} qty
                            </p>
                          </div>
                        </div>

                        {(() => {
                          const cc = getCostControlMonthly(costControlData, r.outlet.id);
                          const hasCostControl = Boolean(r.costControl?.available) ||
                            costControlData?.outlets?.some(
                              (x: any) => Number(x?.outlet?.id) === Number(r.outlet.id),
                            );
                          const difference = cc.reconciliation;
                          return (
                            <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900 dark:bg-emerald-950/40">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-extrabold text-emerald-900 dark:text-emerald-100">
                                  Perbandingan Stock Opname dengan Cost of Sales
                                </p>
                                <span className={`rounded-full px-2 py-1 text-[10px] font-extrabold ${
                                  !hasCostControl
                                    ? "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                    : Math.abs(difference) <= 1
                                      ? "bg-emerald-200 text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100"
                                      : "bg-amber-200 text-amber-900 dark:bg-amber-900 dark:text-amber-100"
                                }`}>
                                  {!hasCostControl ? "DATA BELUM TERSEDIA" : Math.abs(difference) <= 1 ? "SESUAI" : "PERLU DICEK"}
                                </span>
                              </div>
                              {hasCostControl ? (
                                <>
                                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                                    <div className="rounded-lg bg-white/80 p-2 dark:bg-slate-900/70">
                                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Pemakaian dari Stock Opname</p>
                                      <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{money(cc.stockOpnameBasedCostOfSales)}</p>
                                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Opening + Barang Masuk − Ending Fisik − Waste</p>
                                    </div>
                                    <div className="rounded-lg bg-white/80 p-2 dark:bg-slate-900/70">
                                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Cost of Sales Cost Control</p>
                                      <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">{money(cc.costOfSales)}</p>
                                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Nilai CoS yang tercatat di Cost Control</p>
                                    </div>
                                  </div>
                                  <div className="mt-2 flex flex-wrap justify-between gap-2 border-t border-emerald-200 pt-2 text-xs dark:border-emerald-900">
                                    <span className="text-emerald-900 dark:text-emerald-100">Selisih rekonsiliasi</span>
                                    <b className="text-emerald-950 dark:text-white">{money(difference)}</b>
                                  </div>
                                </>
                              ) : (
                                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                                  Ringkasan Cost Control untuk outlet dan periode ini belum tersedia.
                                </p>
                              )}
                            </div>
                          );
                        })()}

                        <div className="mt-3 space-y-2">
                          {(r.usage.byType ?? []).map((item: any) => (
                            <div
                              key={item.type}
                              className="flex justify-between border-b border-slate-100 py-2 text-xs dark:border-slate-700"
                            >
                              <span className="font-semibold text-slate-600 dark:text-slate-300">
                                {item.type}{" "}
                                <span className="font-normal text-slate-400">
                                  ({item.count ?? 0} trx • {qty(item.qty)} qty)
                                </span>
                              </span>
                              <b>{money(item.cost)}</b>
                            </div>
                          ))}
                        </div>

                        {(r.usage.items?.length ?? 0) > 0 && (
                          <div className="mt-3 overflow-x-auto">
                            <p className="mb-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                              Rincian pemakaian / seluruh barang keluar
                            </p>

                            <table className="w-full text-left text-xs">
                              <thead className="text-slate-500">
                                <tr>
                                  <th className="py-2">Tanggal / Barang</th>
                                  <th className="py-2">Jenis</th>
                                  <th className="py-2 text-right">Qty</th>
                                  <th className="py-2 text-right">Nilai</th>
                                </tr>
                              </thead>

                              <tbody>
                                {r.usage.items
                                  .slice(0, 30)
                                  .map((item: any, index: number) => (
                                    <tr
                                      key={`${item.number}-${index}`}
                                      className="border-t border-slate-100 dark:border-slate-700"
                                    >
                                      <td className="py-2">
                                        <b>{item.name}</b>
                                        <div className="text-slate-400">
                                          {dateLabel(item.date)} •{" "}
                                          {item.number ?? "-"}
                                        </div>
                                      </td>
                                      <td className="py-2">{item.type}</td>
                                      <td className="py-2 text-right">
                                        {qty(item.qty)} {item.unit}
                                      </td>
                                      <td className="py-2 text-right font-bold">
                                        {money(item.cost)}
                                      </td>
                                    </tr>
                                  ))}
                              </tbody>
                            </table>

                            {r.usage.items.length > 30 && (
                              <p className="mt-1 text-[11px] text-slate-400">
                                Menampilkan 30 dari {r.usage.items.length}{" "}
                                transaksi. Seluruh transaksi tetap masuk
                                total dan PDF.
                              </p>
                            )}
                          </div>
                        )}

                        {r.waste.items.length > 0 && (
                          <div className="mt-3 overflow-x-auto">
                            <table className="w-full text-left text-xs">
                              <thead className="text-slate-500">
                                <tr>
                                  <th className="py-2">Tanggal / Barang</th>
                                  <th className="py-2 text-right">
                                    Qty Waste
                                  </th>
                                  <th className="py-2 text-right">Nilai</th>
                                </tr>
                              </thead>

                              <tbody>
                                {r.waste.items
                                  .slice(0, 10)
                                  .map((item: any, index: number) => (
                                    <tr
                                      key={index}
                                      className="border-t border-slate-100 dark:border-slate-700"
                                    >
                                      <td className="py-2">
                                        <b>{item.name}</b>
                                        <div className="text-slate-400">
                                          {dateLabel(item.date)} • {item.number}
                                        </div>
                                      </td>
                                      <td className="py-2 text-right">
                                        {qty(item.qty)}
                                      </td>
                                      <td className="py-2 text-right font-bold">
                                        {money(item.cost)}
                                      </td>
                                    </tr>
                                  ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </Section>

                      <Section title="Manufacture & Produksi" icon={Factory}>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                            <p className="text-xs text-slate-500">
                              Manufacture selesai
                            </p>
                            <p className="mt-1 text-xl font-black">
                              {r.production.manufactureCount}
                            </p>
                            <p className="text-xs text-slate-500">
                              Output {qty(r.production.manufactureQty)}
                            </p>
                          </div>

                          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                            <p className="text-xs text-slate-500">
                              Cutting
                            </p>
                            <p className="mt-1 text-xl font-black">
                              {r.production.cuttingCount}
                            </p>
                            <p className="text-xs text-slate-500">
                              Input {qty(r.production.cuttingInputQty)} •
                              Output {qty(r.production.cuttingOutputQty)}
                            </p>
                          </div>
                        </div>

                        {r.production.manufactureOrders.length > 0 && (
                          <div className="mt-3 space-y-2">
                            {r.production.manufactureOrders.map(
                              (item: any) => (
                                <div
                                  key={item.number}
                                  className="rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-700"
                                >
                                  <div className="flex justify-between gap-2">
                                    <b>{item.recipe ?? item.number}</b>
                                    <span className="text-slate-400">
                                      {dateLabel(item.date)}
                                    </span>
                                  </div>

                                  <p className="mt-1 text-slate-600 dark:text-slate-300">
                                    {item.number} • Rencana{" "}
                                    {qty(item.plannedQty)} • Hasil{" "}
                                    {qty(item.producedQty)}
                                  </p>

                                  <p className="mt-1 text-slate-500">
                                    {item.items
                                      .map(
                                        (entry: any) =>
                                          `${entry.name}: ${qty(entry.actualQty)}`,
                                      )
                                      .join(" · ")}
                                  </p>
                                </div>
                              ),
                            )}
                          </div>
                        )}

                        {r.production.cuttingProcesses.length > 0 && (
                          <div className="mt-3 space-y-2">
                            {r.production.cuttingProcesses.map(
                              (item: any) => (
                                <div
                                  key={item.number}
                                  className="rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-700"
                                >
                                  <div className="flex justify-between gap-2">
                                    <b>{item.number}</b>
                                    <span className="text-slate-400">
                                      {dateLabel(item.date)}
                                    </span>
                                  </div>

                                  <p className="mt-1 text-slate-600 dark:text-slate-300">
                                    {item.input}: {qty(item.inputQty)} → hasil
                                    utama {qty(item.saleableQty)}
                                  </p>

                                  <p className="mt-1 text-slate-500">
                                    Susut {qty(item.shrinkageQty)} • Trimming{" "}
                                    {qty(item.trimmingQty)} • By-product{" "}
                                    {qty(item.byproductQty)}
                                  </p>
                                </div>
                              ),
                            )}
                          </div>
                        )}

                        {r.production.manufactureCount === 0 &&
                          r.production.cuttingCount === 0 && (
                            <p className="text-sm text-slate-500">
                              Tidak ada transaksi produksi tercatat pada
                              periode ini.
                            </p>
                          )}
                      </Section>

                      <Section title="Net Sales & Cost Control" icon={Wallet}>
                        {(() => {
                          const actual = costControlData?.outlets?.find(
                            (item: any) =>
                              Number(item.outlet?.id) ===
                              Number(r.outlet.id),
                          );

                          const actualCost = actual?.monthly?.cost;
                          const actualFoodCost = actual?.monthly?.foodCost;

                          return (
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <p className="text-xs text-slate-500">
                                  Net Sales tersimpan
                                </p>
                                <p className="mt-1 text-xl font-black">
                                  {r.financial.netSales === null
                                    ? "Belum diinput"
                                    : money(r.financial.netSales)}
                                </p>
                              </div>

                              <div>
                                <p className="text-xs text-slate-500">
                                  Food Cost Cost Control
                                </p>
                                <p className="mt-1 text-xl font-black">
                                  {actualFoodCost === undefined
                                    ? "Tidak tersedia"
                                    : `${Number(actualFoodCost).toFixed(2)}%`}
                                </p>
                              </div>

                              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                                <p className="text-xs text-slate-500">
                                  Total Cost Control
                                </p>
                                <p className="mt-1 font-extrabold">
                                  {actualCost === undefined
                                    ? "Tidak tersedia"
                                    : money(actualCost)}
                                </p>
                              </div>

                              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                                <p className="text-xs text-slate-500">
                                  Total pemakaian transaksi ERP
                                </p>
                                <p className="mt-1 font-extrabold">
                                  {money(usage.totalCost)}
                                </p>
                              </div>

                              <div className="col-span-2 text-xs text-slate-500">
                                {actual
                                  ? "Angka Cost Control dan Food Cost diambil langsung dari perhitungan API Cost Control utama untuk periode ini."
                                  : "Data Cost Control utama tidak tersedia untuk role ini atau periode ini. Pemakaian hanya berasal dari transaksi ERP; selisih Stock Opname ditampilkan terpisah."}
                              </div>
                            </div>
                          );
                        })()}
                      </Section>
                    </div>

                    <CategoryRiskSection
                      costControlData={costControlData}
                      outletId={r.outlet.id}
                    />

                    <Section
                      title="Kesimpulan & Rekomendasi Review"
                      icon={FileText}
                    >
                      <div className="space-y-3">
                        {r.findings.map((finding: any, index: number) => (
                          <div
                            key={index}
                            className="flex gap-3 rounded-xl border border-slate-100 p-3 dark:border-slate-700"
                          >
                            <span
                              className={`mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                                finding.level === "HIGH"
                                  ? "bg-red-500"
                                  : finding.level === "MEDIUM"
                                    ? "bg-amber-500"
                                    : finding.level === "GOOD"
                                      ? "bg-emerald-500"
                                      : "bg-slate-400"
                              }`}
                            />

                            <div>
                              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                                {finding.title}
                              </p>
                              <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
                                {finding.detail}
                              </p>
                            </div>
                          </div>
                        ))}

                        {r.findings.length === 0 && (
                          <p className="text-sm text-slate-500">
                            Belum ada temuan tambahan pada periode ini.
                          </p>
                        )}
                      </div>

                      <div className="mt-4 rounded-xl bg-[var(--erp-tone-281d30)] p-4 text-sm leading-6 text-white">
                        <b>Catatan manajemen:</b> Review ini disusun dari
                        transaksi yang tersimpan dan berstatus disetujui pada
                        periode terpilih. Pemakaian transaksi ERP dan selisih
                        Stock Opname merupakan dua indikator berbeda.
                        Selisih Stock Opname tidak dijumlahkan ke pemakaian
                        transaksi untuk outlet mana pun. Tindak lanjut
                        disarankan berdasarkan bukti transaksi dan
                        pemeriksaan fisik.
                      </div>
                    </Section>
                  </article>
                );
              })}
            </div>

            <p className="text-xs leading-5 text-slate-500">
              Catatan metodologi: pemakaian outlet hanya berasal dari
              transaksi ERP. Nilai selisih Stock Opname menggunakan nilai
              yang disediakan API review dan selalu ditampilkan terpisah,
              tidak dijumlahkan ke pemakaian transaksi, untuk seluruh outlet.
              Food Cost pada ringkasan ini bersifat indikatif; gunakan angka
              Cost Control kategori untuk laporan resmi.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
