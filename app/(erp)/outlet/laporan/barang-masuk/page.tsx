"use client";

import {
  Fragment,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  AlertCircle,
  ArrowDownToLine,
  Building2,
  CalendarDays,
  CircleDollarSign,
  FileDown,
  FileSpreadsheet,
  FileText,
  Loader2,
  Package,
  RefreshCw,
  Search,
  Truck,
  Users,
  X,
  Boxes,
} from "lucide-react";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import { COMPANY } from "@/lib/company";

/*
============================================================
TYPE
============================================================
*/

type SourceType =
  | "PURCHASE_SUPPLIER"
  | "WAREHOUSE_TO_OUTLET"
  | "OUTLET_TO_OUTLET";

type SourceFilter = "ALL" | SourceType;

type StatusFilter =
  | "ALL"
  | "RECEIVED"
  | "PARTIAL"
  | "SENT"
  | "DELIVERED"
  | "DRAFT"
  | "VOID";

type Outlet = {
  id: number;
  code: string;
  name: string;
};

type Supplier = {
  id: number;
  code: string;
  name: string;
};

type BarangItem = {
  barangId: number;
  code: string;
  barcode: string | null;
  name: string;
  category: string | null;
  brand: string | null;
  unit: string;
  baseUnit: string | null;
  conversionRate: number;
  qty: number;
  receivedQty: number;
  price: number;
  subtotal: number;
};

type ReportRow = {
  id: string;
  source: SourceType;
  documentNumber: string;
  date: string;

  outletId: number | null;
  outlet: Outlet | null;

  sourceOutletId: number | null;
  sourceOutlet: Outlet | null;

  supplier: Supplier | null;

  invoiceNumber: string | null;
  suratJalanNumber: string | null;

  status: string;
  remarks: string | null;
  receivedAt: string | null;

  items: BarangItem[];

  totalItem: number;
  totalQty: number;
  totalReceivedQty: number;
  totalValue: number;
};

type ReportResponse = {
  success: boolean;
  message?: string;

  filters?: {
    dateFrom: string | null;
    dateTo: string | null;
    outletId: number | null;
    source: string;
    status: string;
  };

  summary?: {
    totalTransaction: number;
    totalItem: number;
    totalQty: number;
    totalReceivedQty: number;
    totalValue: number;

    purchaseSupplier: number;
    warehouseToOutlet: number;
    outletToOutlet: number;

    received: number;
    partial: number;
    waiting: number;
    void: number;
  };

  data?: ReportRow[];

  meta?: {
    total: number;
    generatedAt: string;
    role: string;
    outletId: number | null;
  };
};

/*
============================================================
HELPERS
============================================================
*/

function getCurrentMonthValue() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function getMonthDateRange(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  if (!year || !monthNumber) return { from: "", to: "" };

  const lastDay = new Date(year, monthNumber, 0).getDate();
  return {
    from: `${year}-${String(monthNumber).padStart(2, "0")}-01`,
    to: `${year}-${String(monthNumber).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`,
  };
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function formatDate(
  value: string | null | undefined,
) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function formatDateTime(
  value: string | null | undefined,
) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function getSourceLabel(source: SourceType) {
  switch (source) {
    case "PURCHASE_SUPPLIER":
      return "Purchase Supplier";

    case "WAREHOUSE_TO_OUTLET":
      return "Gudang / Pusat";

    case "OUTLET_TO_OUTLET":
      return "Transfer Antar Outlet";

    default:
      return source;
  }
}

function getSourceShortLabel(source: SourceType) {
  switch (source) {
    case "PURCHASE_SUPPLIER":
      return "Purchase";

    case "WAREHOUSE_TO_OUTLET":
      return "Gudang/Pusat";

    case "OUTLET_TO_OUTLET":
      return "Transfer";

    default:
      return "-";
  }
}

function getStatusLabel(status: string) {
  switch (String(status).toUpperCase()) {
    case "RECEIVED":
      return "Diterima";

    case "DELIVERED":
      return "Terkirim";

    case "PARTIAL":
      return "Sebagian";

    case "SENT":
      return "Dikirim";

    case "APPROVED":
      return "Disetujui";

    case "DRAFT":
      return "Draft";

    case "VOID":
      return "Void";

    default:
      return status || "-";
  }
}

function getStatusClass(status: string) {
  switch (String(status).toUpperCase()) {
    case "RECEIVED":
    case "DELIVERED":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";

    case "PARTIAL":
      return "border-amber-200 bg-amber-50 text-amber-700";

    case "SENT":
      return "border-blue-200 bg-blue-50 text-blue-700";

    case "APPROVED":
      return "border-indigo-200 bg-indigo-50 text-indigo-700";

    case "VOID":
      return "border-red-200 bg-red-50 text-red-700";

    case "DRAFT":
    default:
      return "border-slate-200 bg-slate-50 text-slate-600";
  }
}

function getSourceName(row: ReportRow) {
  if (row.source === "PURCHASE_SUPPLIER") {
    return row.supplier
      ? `${row.supplier.code} - ${row.supplier.name}`
      : "-";
  }

  if (row.source === "WAREHOUSE_TO_OUTLET") {
    return "Gudang / Pusat";
  }

  return row.sourceOutlet
    ? `${row.sourceOutlet.code} - ${row.sourceOutlet.name}`
    : "-";
}

function getOutletName(row: ReportRow) {
  return row.outlet
    ? `${row.outlet.code} - ${row.outlet.name}`
    : "-";
}

/*
============================================================
PAGE
============================================================
*/

export default function LaporanBarangMasukOutletPage() {
  const [role, setRole] = useState("");
  const [userOutletId, setUserOutletId] =
    useState<number | null>(null);

  const [data, setData] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthValue);
  const { from: dateFrom, to: dateTo } = getMonthDateRange(selectedMonth);

  const [selectedOutlet, setSelectedOutlet] =
    useState("ALL");

  const [selectedSupplier, setSelectedSupplier] =
    useState("ALL");

  const [selectedSource, setSelectedSource] =
    useState<SourceFilter>("ALL");

  const [selectedStatus, setSelectedStatus] =
    useState<StatusFilter>("ALL");

  const [search, setSearch] = useState("");

  const [exporting, setExporting] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  /*
  ==========================================================
  LOAD REPORT
  ==========================================================
  */

  async function loadReport() {
    try {
      setLoading(true);
      setError("");

      const meResponse = await fetch("/api/me", {
        cache: "no-store",
      });

      if (!meResponse.ok) {
        throw new Error(
          "Gagal mengambil informasi user.",
        );
      }

      const meJson = await meResponse.json();

      const currentUser =
        meJson?.user ??
        meJson?.data ??
        meJson;

      const currentRole =
        currentUser?.role ?? "";

      const currentOutletId =
        currentUser?.outletId != null
          ? Number(currentUser.outletId)
          : null;

      setRole(currentRole);
      setUserOutletId(currentOutletId);

      const params = new URLSearchParams();

      params.set("dateFrom", dateFrom);
      params.set("dateTo", dateTo);

      const isOutletAdmin =
        currentRole === "OUTLET_ADMIN" ||
        currentRole === "ADMIN_OUTLET";

      if (isOutletAdmin) {
        if (currentOutletId != null) {
          params.set(
            "outletId",
            String(currentOutletId),
          );
        }
      } else if (selectedOutlet !== "ALL") {
        params.set(
          "outletId",
          selectedOutlet,
        );
      }

      if (selectedSource !== "ALL") {
        params.set(
          "source",
          selectedSource,
        );
      }

      if (selectedStatus !== "ALL") {
        params.set(
          "status",
          selectedStatus,
        );
      }

      const response = await fetch(
        `/api/outlet/laporan/barang-masuk${
          params.toString()
            ? `?${params.toString()}`
            : ""
        }`,
        {
          cache: "no-store",
        },
      );

      const json: ReportResponse =
        await response.json();

      if (!response.ok || !json.success) {
        throw new Error(
          json.message ||
            "Gagal mengambil laporan barang masuk.",
        );
      }

      setData(json.data ?? []);
    } catch (err) {
      console.error(
        "LOAD LAPORAN BARANG MASUK ERROR:",
        err,
      );

      setError(
        err instanceof Error
          ? err.message
          : "Gagal mengambil laporan.",
      );

      setData([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReport();

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleApplyFilter() {
    await loadReport();
  }

  function resetFilter() {
    setSelectedMonth(getCurrentMonthValue());
    setSelectedOutlet("ALL");
    setSelectedSupplier("ALL");
    setSelectedSource("ALL");
    setSelectedStatus("ALL");
    setSearch("");
    window.location.reload();
  }

  /*
  ==========================================================
  OUTLET OPTIONS
  ==========================================================
  */

  const outletOptions = useMemo(() => {
    const map = new Map<number, Outlet>();

    for (const row of data) {
      if (row.outlet) {
        map.set(row.outlet.id, row.outlet);
      }
    }

    return Array.from(map.values()).sort(
      (a, b) =>
        a.name.localeCompare(b.name),
    );
  }, [data]);

  /*
  ==========================================================
  SUPPLIER OPTIONS
  ==========================================================
  */

  const supplierOptions = useMemo(() => {
    const map = new Map<number, Supplier>();

    for (const row of data) {
      if (
        row.source === "PURCHASE_SUPPLIER" &&
        row.supplier
      ) {
        map.set(
          row.supplier.id,
          row.supplier,
        );
      }
    }

    return Array.from(map.values()).sort(
      (a, b) =>
        a.name.localeCompare(b.name),
    );
  }, [data]);

  /*
  ==========================================================
  SEARCH + SUPPLIER FILTER
  ==========================================================
  */

  const filteredData = useMemo(() => {
    const keyword = search
      .trim()
      .toLowerCase();

    return data.filter((row) => {
      if (
        selectedSupplier !== "ALL" &&
        String(row.supplier?.id ?? "") !==
          selectedSupplier
      ) {
        return false;
      }

      if (!keyword) {
        return true;
      }

      const searchable = [
        row.documentNumber,
        row.invoiceNumber,
        row.suratJalanNumber,
        row.status,
        getSourceLabel(row.source),
        row.supplier?.code,
        row.supplier?.name,
        row.sourceOutlet?.code,
        row.sourceOutlet?.name,
        row.outlet?.code,
        row.outlet?.name,
        row.remarks,

        ...row.items.flatMap((item) => [
          item.code,
          item.barcode,
          item.name,
          item.category,
          item.brand,
        ]),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return searchable.includes(keyword);
    });
  }, [
    data,
    search,
    selectedSupplier,
  ]);

  /*
  ==========================================================
  SUMMARY
  ==========================================================
  */

  const summary = useMemo(() => {
    return {
      totalTransaction:
        filteredData.length,

      totalItem:
        filteredData.reduce(
          (sum, row) =>
            sum +
            Number(row.totalItem || 0),
          0,
        ),

      totalQty:
        filteredData.reduce(
          (sum, row) =>
            sum +
            Number(row.totalQty || 0),
          0,
        ),

      totalReceivedQty:
        filteredData.reduce(
          (sum, row) =>
            sum +
            Number(
              row.totalReceivedQty || 0,
            ),
          0,
        ),

      totalValue:
        filteredData.reduce(
          (sum, row) =>
            sum +
            Number(row.totalValue || 0),
          0,
        ),

      purchaseSupplier:
        filteredData.filter(
          (row) =>
            row.source ===
            "PURCHASE_SUPPLIER",
        ).length,

      warehouseToOutlet:
        filteredData.filter(
          (row) =>
            row.source ===
            "WAREHOUSE_TO_OUTLET",
        ).length,

      outletToOutlet:
        filteredData.filter(
          (row) =>
            row.source ===
            "OUTLET_TO_OUTLET",
        ).length,

      received:
        filteredData.filter(
          (row) =>
            row.status === "RECEIVED" ||
            row.status === "DELIVERED",
        ).length,

      partial:
        filteredData.filter(
          (row) =>
            row.status === "PARTIAL",
        ).length,

      waiting:
        filteredData.filter(
          (row) =>
            row.status === "SENT" ||
            row.status === "DRAFT",
        ).length,

      void:
        filteredData.filter(
          (row) =>
            row.status === "VOID",
        ).length,
    };
  }, [filteredData]);

  /*
  ==========================================================
  SOURCE ICON
  ==========================================================
  */

  function SourceIcon({
    source,
  }: {
    source: SourceType;
  }) {
    if (
      source ===
      "PURCHASE_SUPPLIER"
    ) {
      return <Users size={15} />;
    }

    if (
      source ===
      "WAREHOUSE_TO_OUTLET"
    ) {
      return <Truck size={15} />;
    }

    return (
      <ArrowDownToLine size={15} />
    );
  }

  /*
  ==========================================================
  EXPORT PDF
  ==========================================================
  */

  async function exportPDF() {
    try {
      if (filteredData.length === 0) {
        alert(
          "Tidak ada data yang dapat diexport.",
        );
        return;
      }

      setExporting(true);

      const doc = new jsPDF(
        "l",
        "mm",
        "a4",
      );

      const pageWidth =
        doc.internal.pageSize.getWidth();

      const pageHeight =
        doc.internal.pageSize.getHeight();

      const marginLeft = 8;
      const marginRight = 8;

      const usableWidth =
        pageWidth -
        marginLeft -
        marginRight;

      const generatedAt = new Date();

      const companyName = String(
        (COMPANY as any)?.name ?? "",
      );

      const companyAddress = String(
        (COMPANY as any)?.address ?? "",
      );

      const companyPhone = String(
        (COMPANY as any)?.phone ?? "",
      );

      let filterText =
        "Sumber: Semua";

      if (selectedSource !== "ALL") {
        filterText =
          `Sumber: ${getSourceLabel(
            selectedSource,
          )}`;
      }

      if (dateFrom || dateTo) {
        filterText +=
          `  |  Periode: ${
            dateFrom || "Awal"
          } s/d ${
            dateTo || "Akhir"
          }`;
      }

      if (selectedOutlet !== "ALL") {
        const outlet =
          outletOptions.find(
            (item) =>
              String(item.id) ===
              selectedOutlet,
          );

        if (outlet) {
          filterText +=
            `  |  Outlet: ${outlet.code} - ${outlet.name}`;
        }
      }

      if (selectedSupplier !== "ALL") {
        const supplier =
          supplierOptions.find(
            (item) =>
              String(item.id) ===
              selectedSupplier,
          );

        if (supplier) {
          filterText +=
            `  |  Supplier: ${supplier.code} - ${supplier.name}`;
        }
      }

      if (selectedStatus !== "ALL") {
        filterText +=
          `  |  Status: ${getStatusLabel(
            selectedStatus,
          )}`;
      }

      if (search.trim()) {
        filterText +=
          `  |  Pencarian: "${search.trim()}"`;
      }

      const drawPdfHeader = () => {
        doc.setFillColor(
          239,
          246,
          242,
        );

        doc.rect(
          0,
          0,
          pageWidth,
          31,
          "F",
        );

        doc.setFillColor(
          24,
          53,
          45,
        );

        doc.rect(
          0,
          0,
          pageWidth,
          2,
          "F",
        );

        doc.setFont(
          "helvetica",
          "bold",
        );

        doc.setFontSize(17);
        doc.setTextColor(
          24,
          53,
          45,
        );

        doc.text(
          "MGB",
          marginLeft,
          11,
        );

        doc.setFontSize(7);

        if (companyName) {
          doc.text(
            companyName,
            marginLeft,
            16,
          );
        }

        doc.setFont(
          "helvetica",
          "normal",
        );

        doc.setFontSize(6.2);

        doc.setTextColor(
          100,
          116,
          139,
        );

        let companyY = 19;

        if (companyAddress) {
          doc.text(
            companyAddress,
            marginLeft,
            companyY,
          );

          companyY += 3;
        }

        if (companyPhone) {
          doc.text(
            `Telp: ${companyPhone}`,
            marginLeft,
            companyY,
          );
        }

        doc.setFont(
          "helvetica",
          "bold",
        );

        doc.setFontSize(13);

        doc.setTextColor(
          15,
          23,
          42,
        );

        doc.text(
          "LAPORAN BARANG MASUK · PO, TRANSFER & GUDANG",
          pageWidth / 2,
          11,
          {
            align: "center",
          },
        );

        doc.setFont(
          "helvetica",
          "normal",
        );

        doc.setFontSize(6.5);

        doc.setTextColor(
          100,
          116,
          139,
        );

        doc.text(
          `Dicetak ${formatDateTime(
            generatedAt.toISOString(),
          )}`,
          pageWidth -
            marginRight,
          10.5,
          {
            align: "right",
          },
        );

        doc.text(
          filterText,
          marginLeft,
          28,
        );
      };

      drawPdfHeader();

      const summaryY = 34;
      const summaryGap = 3;

      const summaryBoxWidth =
        (usableWidth -
          summaryGap * 4) /
        5;

      const summaryBoxHeight = 12;

      const summaryBoxes = [
        {
          label: "TRANSAKSI",
          value: formatNumber(
            summary.totalTransaction,
          ),
        },
        {
          label: "ITEM",
          value: formatNumber(
            summary.totalItem,
          ),
        },
        {
          label: "QTY",
          value: formatNumber(
            summary.totalQty,
          ),
        },
        {
          label: "DITERIMA",
          value: formatNumber(
            summary.totalReceivedQty,
          ),
        },
        {
          label: "TOTAL NILAI",
          value: formatCurrency(
            summary.totalValue,
          ),
        },
      ];

      summaryBoxes.forEach(
        (box, index) => {
          const x =
            marginLeft +
            index *
              (summaryBoxWidth +
                summaryGap);

          doc.setFillColor(
            255,
            255,
            255,
          );

          doc.setDrawColor(
            226,
            232,
            240,
          );

          doc.roundedRect(
            x,
            summaryY,
            summaryBoxWidth,
            summaryBoxHeight,
            2,
            2,
            "FD",
          );

          doc.setFont(
            "helvetica",
            "bold",
          );

          doc.setFontSize(5.5);

          doc.setTextColor(
            100,
            116,
            139,
          );

          doc.text(
            box.label,
            x + 3,
            summaryY + 4,
          );

          doc.setFontSize(7.2);

          doc.setTextColor(
            15,
            23,
            42,
          );

          doc.text(
            box.value,
            x + 3,
            summaryY + 9,
          );
        },
      );

      const tableBody: any[] = [];

      let nomor = 1;

      for (const row of filteredData) {
        const asal = getSourceName(row);
        const tujuan =
          getOutletName(row);

        const invoiceSupplier =
          row.source ===
          "PURCHASE_SUPPLIER"
            ? row.invoiceNumber ||
              "-"
            : "-";

        if (
          !row.items ||
          row.items.length === 0
        ) {
          tableBody.push([
            nomor,
            formatDate(row.date),
            row.documentNumber,
            invoiceSupplier,
            getSourceShortLabel(
              row.source,
            ),
            asal,
            tujuan,
            "-",
            "Tidak ada detail barang",
            "-",
            "-",
            "-",
            "-",
            getStatusLabel(
              row.status,
            ),
          ]);

          nomor++;
          continue;
        }

        for (const item of row.items) {
          tableBody.push([
            nomor,
            formatDate(row.date),
            row.documentNumber,
            invoiceSupplier,
            getSourceShortLabel(
              row.source,
            ),
            asal,
            tujuan,
            item.code || "-",
            item.name || "-",
            formatNumber(item.qty),
            formatNumber(
              item.receivedQty,
            ),
            formatCurrency(
              item.price,
            ),
            formatCurrency(
              item.subtotal,
            ),
            getStatusLabel(
              row.status,
            ),
          ]);

          nomor++;
        }
      }

      const columnWidths = {
        no: 7,
        date: 18,
        document: 24,
        invoice: 27,
        source: 19,
        asal: 30,
        tujuan: 30,
        kode: 17,
        barang: 40,
        qty: 12,
        received: 14,
        price: 24,
        subtotal: 25,
        status: 18,
      };

      const totalColumnWidth =
        Object.values(
          columnWidths,
        ).reduce(
          (sum, value) =>
            sum + value,
          0,
        );

      const widthScale =
        totalColumnWidth >
        usableWidth
          ? usableWidth /
            totalColumnWidth
          : 1;

      const scaled = (
        value: number,
      ) =>
        Number(
          (
            value *
            widthScale
          ).toFixed(3),
        );

      autoTable(doc, {
        startY: 50,

        margin: {
          left: marginLeft,
          right: marginRight,
          top: 48,
          bottom: 13,
        },

        tableWidth: usableWidth,

        head: [
          [
            "#",
            "Tanggal",
            "Dokumen",
            "Invoice Supplier",
            "Sumber",
            "Asal",
            "Outlet Tujuan",
            "Kode",
            "Barang",
            "Qty",
            "Diterima",
            "Harga",
            "Subtotal",
            "Status",
          ],
        ],

        body: tableBody,

        theme: "grid",

        styles: {
          font: "helvetica",
          fontSize: 5.8,
          cellPadding: {
            top: 1.5,
            right: 1.25,
            bottom: 1.5,
            left: 1.25,
          },
          overflow: "linebreak",
          valign: "middle",
          lineColor: [
            226,
            232,
            240,
          ],
          lineWidth: 0.15,
          textColor: [
            51,
            65,
            85,
          ],
        },

        headStyles: {
          fillColor: [
            24,
            53,
            45,
          ],
          textColor: [
            255,
            255,
            255,
          ],
          fontStyle: "bold",
          fontSize: 5.8,
          halign: "center",
          valign: "middle",
          cellPadding: {
            top: 2.2,
            right: 1.4,
            bottom: 2.2,
            left: 1.4,
          },
        },

        alternateRowStyles: {
          fillColor: [
            242,
            248,
            244,
          ],
        },

        columnStyles: {
          0: {
            cellWidth: scaled(
              columnWidths.no,
            ),
            halign: "center",
          },
          1: {
            cellWidth: scaled(
              columnWidths.date,
            ),
            halign: "center",
          },
          2: {
            cellWidth: scaled(
              columnWidths.document,
            ),
          },
          3: {
            cellWidth: scaled(
              columnWidths.invoice,
            ),
            fontStyle: "bold",
          },
          4: {
            cellWidth: scaled(
              columnWidths.source,
            ),
            halign: "center",
          },
          5: {
            cellWidth: scaled(
              columnWidths.asal,
            ),
          },
          6: {
            cellWidth: scaled(
              columnWidths.tujuan,
            ),
          },
          7: {
            cellWidth: scaled(
              columnWidths.kode,
            ),
          },
          8: {
            cellWidth: scaled(
              columnWidths.barang,
            ),
          },
          9: {
            cellWidth: scaled(
              columnWidths.qty,
            ),
            halign: "right",
          },
          10: {
            cellWidth: scaled(
              columnWidths.received,
            ),
            halign: "right",
          },
          11: {
            cellWidth: scaled(
              columnWidths.price,
            ),
            halign: "right",
          },
          12: {
            cellWidth: scaled(
              columnWidths.subtotal,
            ),
            halign: "right",
          },
          13: {
            cellWidth: scaled(
              columnWidths.status,
            ),
            halign: "center",
          },
        },

        didDrawPage: () => {
          drawPdfHeader();

          const currentPage =
            doc.getNumberOfPages();

          doc.setDrawColor(
            226,
            232,
            240,
          );

          doc.setLineWidth(0.2);

          doc.line(
            marginLeft,
            pageHeight - 10,
            pageWidth -
              marginRight,
            pageHeight - 10,
          );

          doc.setFont(
            "helvetica",
            "normal",
          );

          doc.setFontSize(6);

          doc.setTextColor(
            100,
            116,
            139,
          );

          doc.text(
            "Laporan Barang Masuk Outlet",
            marginLeft,
            pageHeight - 6,
          );

          doc.text(
            `Halaman ${currentPage}`,
            pageWidth -
              marginRight,
            pageHeight - 6,
            {
              align: "right",
            },
          );
        },
      });

      const now = new Date();

      const yyyy =
        now.getFullYear();

      const mm = String(
        now.getMonth() + 1,
      ).padStart(2, "0");

      const dd = String(
        now.getDate(),
      ).padStart(2, "0");

      doc.save(
        `Laporan-Barang-Masuk-Outlet-${yyyy}${mm}${dd}.pdf`,
      );
    } catch (err) {
      console.error(
        "EXPORT PDF ERROR:",
        err,
      );

      alert(
        "Gagal membuat PDF.",
      );
    } finally {
      setExporting(false);
    }
  }


  /*
  ============================================================
  EXPORT EXCEL — FORMAT SPREADSHEET
  File Excel-compatible (.xls) dengan header bertingkat,
  warna status, filter, dan ringkasan. Tidak memerlukan package
  tambahan dan seluruh data berasal dari filteredData.
  ============================================================
  */
  async function exportExcel() {
    try {
      if (filteredData.length === 0) {
        alert("Tidak ada data yang dapat diexport.");
        return;
      }

      setExportingExcel(true);

      const escapeHtml = (value: unknown) =>
        String(value ?? "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#39;");

      const excelNumber = (value: number) =>
        Number.isFinite(Number(value)) ? Number(value) : 0;

      const statusColor = (status: string) => {
        switch (String(status).toUpperCase()) {
          case "RECEIVED":
          case "DELIVERED":
            return { bg: "#D9EAD3", color: "#274E13", label: "DITERIMA" };
          case "PARTIAL":
            return { bg: "#FCE5CD", color: "#783F04", label: "SEBAGIAN" };
          case "SENT":
            return { bg: "#CFE2F3", color: "#0B5394", label: "DIKIRIM" };
          case "VOID":
            return { bg: "#F4CCCC", color: "#990000", label: "VOID" };
          case "DRAFT":
            return { bg: "#E7E6E6", color: "#434343", label: "DRAFT" };
          default:
            return { bg: "#D9EAD3", color: "#274E13", label: getStatusLabel(status).toUpperCase() };
        }
      };

      const outletLabel = selectedOutlet === "ALL"
        ? "SEMUA OUTLET"
        : outletOptions.find((o) => String(o.id) === selectedOutlet)?.name ?? "OUTLET TERPILIH";
      const supplierLabel = selectedSupplier === "ALL"
        ? "SEMUA SUPPLIER"
        : supplierOptions.find((o) => String(o.id) === selectedSupplier)?.name ?? "SUPPLIER TERPILIH";

      const detailRows: string[] = [];
      let number = 1;

      for (const row of filteredData) {
        const items = row.items?.length ? row.items : [null];
        for (const item of items) {
          const status = statusColor(row.status);
          const cells = [
            `<td class="center">${number++}</td>`,
            `<td class="center">${escapeHtml(formatDate(row.date))}</td>`,
            `<td class="bold">${escapeHtml(row.documentNumber)}</td>`,
            `<td>${escapeHtml(row.invoiceNumber || "-")}</td>`,
            `<td>${escapeHtml(getSourceShortLabel(row.source))}</td>`,
            `<td>${escapeHtml(getSourceName(row))}</td>`,
            `<td>${escapeHtml(getOutletName(row))}</td>`,
            `<td class="code">${escapeHtml(item?.code || "-")}</td>`,
            `<td>${escapeHtml(item?.name || (row.items?.length ? "-" : "Tidak ada detail barang"))}</td>`,
            `<td class="number">${item ? excelNumber(item.qty) : 0}</td>`,
            `<td class="number received">${item ? excelNumber(item.receivedQty) : 0}</td>`,
            `<td class="number">${item ? excelNumber(item.price) : 0}</td>`,
            `<td class="number total">${item ? excelNumber(item.subtotal) : 0}</td>`,
            `<td class="status" style="background:${status.bg};color:${status.color}">${status.label}</td>`,
            `<td>${escapeHtml(row.suratJalanNumber || "-")}</td>`,
            `<td>${escapeHtml(row.remarks || "-")}</td>`,
          ];
          detailRows.push(`<tr>${cells.join("")}</tr>`);
        }
      }

      const totalRows = filteredData.reduce((sum, row) => sum + (row.items?.length || 0), 0);
      const receivedPercent = summary.totalQty > 0
        ? Math.min(100, (summary.totalReceivedQty / summary.totalQty) * 100)
        : 0;
      const generated = formatDateTime(new Date().toISOString());
      const title = "PURCHASES & BARANG MASUK REPORT";
      const period = `${dateFrom} s/d ${dateTo}`;

      const htmlDocument = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:x="urn:schemas-microsoft-com:office:excel"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="UTF-8">
<!--[if gte mso 9]><xml>
 <x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet>
  <x:Name>Purchases Report</x:Name>
  <x:WorksheetOptions>
   <x:FreezePanes/><x:FrozenNoSplit/><x:SplitHorizontal>9</x:SplitHorizontal><x:TopRowBottomPane>9</x:TopRowBottomPane><x:ActivePane>2</x:ActivePane>
   <x:AutoFilter x:Range="R9C1:R${9 + detailRows.length}C16"/>
   <x:PageSetup><x:Layout x:Orientation="Landscape"/></x:PageSetup>
  </x:WorksheetOptions>
 </x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook>
</xml><![endif]-->
<style>
  body{font-family:Arial,sans-serif;color:var(--erp-legacy-281d30)}
  table{border-collapse:collapse;font-size:10pt}
  td,th{border:1px solid #9fb8aa;padding:5px 7px;vertical-align:middle}
  .brand{background:var(--erp-legacy-281d30);color:#fff;font-size:15pt;font-weight:bold;padding:12px}
  .subtitle{background:var(--erp-legacy-e3dfe6);color:var(--erp-legacy-281d30);font-weight:bold;padding:8px}
  .meta{background:#f1f6f2;color:var(--erp-legacy-654c61);font-size:9pt}
  .section{background:var(--erp-legacy-4a3957);color:#fff;font-weight:bold}
  .metric-label{background:var(--erp-legacy-e3dfe6);color:var(--erp-legacy-4a3957);font-weight:bold;text-align:center}
  .metric{background:#F9F8F9;color:var(--erp-legacy-281d30);font-weight:bold;font-size:12pt;text-align:center}
  .progress{background:#d9ead3;color:#274e13;font-weight:bold;text-align:center}
  .column-head{background:var(--erp-legacy-3c2c49);color:#fff;font-weight:bold;text-align:center;white-space:nowrap}
  tr.data:nth-child(even){background:#f1f6f2}
  .center{text-align:center}.number{text-align:right;mso-number-format:"#,##0.00"}
  .received{color:#38761d;font-weight:bold}.total{font-weight:bold;color:var(--erp-legacy-281d30)}
  .bold{font-weight:bold}.code{mso-number-format:"\\@"}
  .status{text-align:center;font-weight:bold;white-space:nowrap}
  .grand-label{background:var(--erp-legacy-281d30);color:#fff;font-weight:bold;text-align:right}
  .grand-value{background:#d9ead3;color:var(--erp-legacy-281d30);font-weight:bold;text-align:right}
  .note{color:#777;font-size:9pt;font-style:italic}
</style>
</head>
<body>
<table>
  <colgroup>
    <col width="42"><col width="82"><col width="145"><col width="120">
    <col width="110"><col width="175"><col width="175"><col width="90">
    <col width="220"><col width="75"><col width="85"><col width="115">
    <col width="125"><col width="95"><col width="130"><col width="220">
  </colgroup>
  <tr><td colspan="16" class="brand">${escapeHtml(title)}</td></tr>
  <tr><td colspan="16" class="subtitle">PT. ${escapeHtml(String((COMPANY as any)?.name ?? "MITRA GARAM BOGATAMA"))} · LAPORAN PERGERAKAN BARANG MASUK</td></tr>
  <tr><td colspan="16" class="meta">PERIODE: ${escapeHtml(period)} &nbsp; | &nbsp; OUTLET: ${escapeHtml(outletLabel)} &nbsp; | &nbsp; SUPPLIER: ${escapeHtml(supplierLabel)} &nbsp; | &nbsp; DICETAK: ${escapeHtml(generated)}</td></tr>
  <tr><td colspan="16" class="section">TRACK PROGRESS & RINGKASAN</td></tr>
  <tr>
    <td colspan="2" class="metric-label">TOTAL TRANSAKSI</td>
    <td colspan="2" class="metric-label">TOTAL ITEM</td>
    <td colspan="2" class="metric-label">TOTAL QTY</td>
    <td colspan="2" class="metric-label">QTY DITERIMA</td>
    <td colspan="2" class="metric-label">PENERIMAAN</td>
    <td colspan="3" class="metric-label">GRAND TOTAL</td>
    <td colspan="3" class="metric-label">STATUS</td>
  </tr>
  <tr>
    <td colspan="2" class="metric">${summary.totalTransaction}</td>
    <td colspan="2" class="metric">${summary.totalItem}</td>
    <td colspan="2" class="metric">${excelNumber(summary.totalQty)}</td>
    <td colspan="2" class="metric">${excelNumber(summary.totalReceivedQty)}</td>
    <td colspan="2" class="progress">${receivedPercent.toFixed(1)}%</td>
    <td colspan="3" class="metric">${excelNumber(summary.totalValue)}</td>
    <td colspan="3" class="metric">${summary.received} DITERIMA · ${summary.partial} PARTIAL · ${summary.waiting} MENUNGGU · ${summary.void} VOID</td>
  </tr>
  <tr><td colspan="16" class="note">Persentase penerimaan dihitung dari total qty diterima dibanding total qty transaksi. Nilai barang mengikuti subtotal pada data laporan.</td></tr>
  <tr><td colspan="16" class="section">DETAIL TRANSAKSI — ${totalRows} BARIS ITEM</td></tr>
  <tr class="column-head">
    <th>No</th><th>Tanggal</th><th>No. Dokumen</th><th>No. Invoice</th>
    <th>Sumber</th><th>Asal / Supplier</th><th>Outlet Tujuan</th>
    <th>Kode Barang</th><th>Nama Barang</th><th>Qty</th><th>Diterima</th>
    <th>Harga Satuan (Rp)</th><th>Subtotal (Rp)</th><th>Status</th>
    <th>Surat Jalan</th><th>Keterangan</th>
  </tr>
  ${detailRows.map((row) => row.replace("<tr>", '<tr class="data">')).join("\n")}
  <tr>
    <td colspan="9" class="grand-label">GRAND TOTAL</td>
    <td class="grand-value">${excelNumber(summary.totalQty)}</td>
    <td class="grand-value">${excelNumber(summary.totalReceivedQty)}</td>
    <td class="grand-label">TOTAL NILAI</td>
    <td class="grand-value">${excelNumber(summary.totalValue)}</td>
    <td colspan="3" class="grand-label">END OF REPORT</td>
  </tr>
</table>
</body></html>`;

      const blob = new Blob(["\ufeff", htmlDocument], {
        type: "application/vnd.ms-excel;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
      link.href = url;
      link.download = `Purchases-Report-${stamp}.xls`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("EXPORT EXCEL ERROR:", err);
      alert("Gagal membuat file Excel.");
    } finally {
      setExportingExcel(false);
    }
  }

  const hasActiveFilter =
    selectedMonth !== getCurrentMonthValue() ||
    selectedOutlet !== "ALL" ||
    selectedSupplier !== "ALL" ||
    selectedSource !== "ALL" ||
    selectedStatus !== "ALL" ||
    !!search;

  const isOutletAdmin =
    role === "OUTLET_ADMIN" ||
    role === "ADMIN_OUTLET";

  /*
  ==========================================================
  RENDER
  ==========================================================
  */

  return (
    <div className="min-h-screen bg-[#f6f8fb] p-4 md:p-6">
      <div className="mx-auto max-w-[1700px] space-y-5">

        {/* HEADER */}

        <section className="relative overflow-hidden rounded-[28px] border border-slate-200 bg-card shadow-[0_12px_40px_rgba(15,23,42,0.06)]">

          <div className="absolute inset-0 bg-gradient-to-br from-white via-white to-slate-50" />

          <div className="absolute -right-24 -top-32 h-80 w-80 rounded-full bg-blue-100/50 blur-3xl" />

          <div className="absolute -bottom-32 -left-24 h-72 w-72 rounded-full bg-indigo-100/40 blur-3xl" />

          <div className="relative p-6 md:p-7">

            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">

              <div className="flex items-start gap-4">

                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-slate-950 text-white shadow-xl shadow-slate-900/15">
                  <Package size={25} />
                </div>

                <div>

                  <div className="mb-1 flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-blue-600">
                      Inventory Intelligence
                    </span>

                    <span className="h-1 w-1 rounded-full bg-slate-300" />

                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Outlet
                    </span>
                  </div>

                  <h1 className="text-2xl font-bold tracking-tight text-slate-950 md:text-3xl">
                    Laporan Barang Masuk Outlet
                  </h1>

                  <p className="mt-1.5 max-w-3xl text-sm leading-6 text-slate-500">
                    Pantau seluruh pergerakan barang
                    yang masuk ke outlet dari supplier,
                    gudang pusat, dan transfer antar outlet.
                  </p>

                </div>

              </div>

              <div className="flex flex-wrap gap-2">

                <button
                  type="button"
                  onClick={() =>
                    loadReport()
                  }
                  disabled={loading}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-card px-4 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RefreshCw
                    size={16}
                    className={
                      loading
                        ? "animate-spin"
                        : ""
                    }
                  />
                  Refresh
                </button>

                <button
                  type="button"
                  onClick={exportPDF}
                  disabled={
                    exporting ||
                    loading ||
                    filteredData.length ===
                      0
                  }
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {exporting ? (
                    <Loader2
                      size={16}
                      className="animate-spin"
                    />
                  ) : (
                    <FileDown size={16} />
                  )}

                  {exporting
                    ? "Membuat PDF..."
                    : "Export PDF"}
                </button>

                <button
                  type="button"
                  onClick={exportExcel}
                  disabled={exportingExcel || loading || filteredData.length === 0}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-5 text-sm font-semibold text-emerald-800 shadow-sm transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {exportingExcel ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <FileSpreadsheet size={16} />
                  )}
                  {exportingExcel ? "Membuat Excel..." : "Export Excel"}
                </button>

              </div>

            </div>

          </div>
        </section>

        {/* ERROR */}

        {error && (
          <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 shadow-sm">

            <AlertCircle
              size={18}
              className="mt-0.5 shrink-0"
            />

            <div className="flex-1">
              <div className="font-semibold">
                Gagal memuat laporan
              </div>

              <div className="mt-1">
                {error}
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                setError("")
              }
              className="rounded-lg p-1 hover:bg-red-100"
            >
              <X size={16} />
            </button>

          </div>
        )}

        {/* KPI */}

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">

          <KpiCard
            icon={<FileText size={19} />}
            label="Total Transaksi"
            value={formatNumber(
              summary.totalTransaction,
            )}
            description="Dokumen barang masuk"
          />

          <KpiCard
            icon={<Boxes size={19} />}
            label="Total Item"
            value={formatNumber(
              summary.totalItem,
            )}
            description="Baris barang"
          />

          <KpiCard
            icon={
              <ArrowDownToLine size={19} />
            }
            label="Total Qty"
            value={formatNumber(
              summary.totalQty,
            )}
            description="Qty dalam transaksi"
          />

          <KpiCard
            icon={<Package size={19} />}
            label="Qty Diterima"
            value={formatNumber(
              summary.totalReceivedQty,
            )}
            description="Qty yang sudah diterima"
          />

          <KpiCard
            icon={
              <CircleDollarSign size={19} />
            }
            label="Total Nilai"
            value={formatCurrency(
              summary.totalValue,
            )}
            description="Estimasi nilai barang"
          />

        </section>

        {/* SOURCE SUMMARY */}

        <section className="grid grid-cols-1 gap-3 md:grid-cols-3">

          <SourceSummaryCard
            source="PURCHASE_SUPPLIER"
            count={summary.purchaseSupplier}
          />

          <SourceSummaryCard
            source="WAREHOUSE_TO_OUTLET"
            count={
              summary.warehouseToOutlet
            }
          />

          <SourceSummaryCard
            source="OUTLET_TO_OUTLET"
            count={
              summary.outletToOutlet
            }
          />

        </section>

        {/* FILTER */}

        <section className="rounded-[26px] border border-slate-200 bg-card p-5 shadow-[0_8px_30px_rgba(15,23,42,0.04)]">

          <div className="mb-5 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">

            <div>

              <div className="flex items-center gap-2">

                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                  <Search size={15} />
                </div>

                <h2 className="font-bold text-slate-900">
                  Filter Laporan
                </h2>

              </div>

              <p className="mt-1 pl-10 text-xs text-slate-500">
                Pilih bulan transaksi, outlet, supplier, sumber,
                dan status untuk melihat data yang lebih spesifik.
              </p>

            </div>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilter}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
              >
                <X size={14} />
                Reset Filter
              </button>
            )}

          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">

            <FilterField
              label="Bulan Laporan"
              icon={<CalendarDays size={15} />}
            >
              <select
                value={selectedMonth}
                onChange={(event) => setSelectedMonth(event.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-card px-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
              >
                {Array.from({ length: 24 }, (_, index) => {
                  const now = new Date();
                  const monthDate = new Date(now.getFullYear(), now.getMonth() - index, 1);
                  const value = `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, "0")}`;
                  const label = new Intl.DateTimeFormat("id-ID", {
                    month: "long",
                    year: "numeric",
                  }).format(monthDate);
                  return <option key={value} value={value}>{label}</option>;
                })}
              </select>
            </FilterField>

            {!isOutletAdmin ? (
              <FilterField
                label="Outlet Tujuan"
                icon={
                  <Building2 size={15} />
                }
              >
                <select
                  value={selectedOutlet}
                  onChange={(event) =>
                    setSelectedOutlet(
                      event.target.value,
                    )
                  }
                  className="h-11 w-full rounded-xl border border-slate-200 bg-card px-3 text-sm text-slate-700 outline-none transition focus:border-slate-400 focus:ring-4 focus:ring-slate-100"
                >
                  <option value="ALL">
                    Semua Outlet
                  </option>

                  {outletOptions.map(
                    (outlet) => (
                      <option
                        key={outlet.id}
                        value={outlet.id}
                      >
                        {outlet.code} -{" "}
                        {outlet.name}
                      </option>
                    ),
                  )}
                </select>
              </FilterField>
            ) : (
              <FilterField
                label="Outlet Tujuan"
                icon={
                  <Building2 size={15} />
                }
              >
                <div className="flex h-11 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-600">
                  {outletOptions.find(
                    (item) =>
                      item.id ===
                      userOutletId,
                  )?.name ??
                    "Outlet Saya"}
                </div>
              </FilterField>
            )}

            <FilterField
              label="Supplier"
              icon={
                <Users size={15} />
              }
            >
              <select
                value={selectedSupplier}
                onChange={(event) =>
                  setSelectedSupplier(
                    event.target.value,
                  )
                }
                className="h-11 w-full rounded-xl border border-slate-200 bg-card px-3 text-sm text-slate-700 outline-none transition focus:border-slate-400 focus:ring-4 focus:ring-slate-100"
              >
                <option value="ALL">
                  Semua Supplier
                </option>

                {supplierOptions.map(
                  (supplier) => (
                    <option
                      key={supplier.id}
                      value={supplier.id}
                    >
                      {supplier.code} -{" "}
                      {supplier.name}
                    </option>
                  ),
                )}
              </select>
            </FilterField>

            <FilterField
              label="Sumber Barang"
              icon={
                <ArrowDownToLine size={15} />
              }
            >
              <select
                value={selectedSource}
                onChange={(event) =>
                  setSelectedSource(
                    event.target
                      .value as SourceFilter,
                  )
                }
                className="h-11 w-full rounded-xl border border-slate-200 bg-card px-3 text-sm text-slate-700 outline-none transition focus:border-slate-400 focus:ring-4 focus:ring-slate-100"
              >
                <option value="ALL">
                  Semua Sumber
                </option>

                <option value="PURCHASE_SUPPLIER">
                  Purchase Supplier
                </option>

                <option value="WAREHOUSE_TO_OUTLET">
                  Gudang / Pusat
                </option>

                <option value="OUTLET_TO_OUTLET">
                  Transfer Antar Outlet
                </option>
              </select>
            </FilterField>

            <FilterField
              label="Status"
              icon={<Package size={15} />}
            >
              <select
                value={selectedStatus}
                onChange={(event) =>
                  setSelectedStatus(
                    event.target
                      .value as StatusFilter,
                  )
                }
                className="h-11 w-full rounded-xl border border-slate-200 bg-card px-3 text-sm text-slate-700 outline-none transition focus:border-slate-400 focus:ring-4 focus:ring-slate-100"
              >
                <option value="ALL">
                  Semua Status
                </option>

                <option value="RECEIVED">
                  Diterima
                </option>

                <option value="DELIVERED">
                  Terkirim
                </option>

                <option value="PARTIAL">
                  Sebagian
                </option>

                <option value="SENT">
                  Dikirim
                </option>

                <option value="DRAFT">
                  Draft
                </option>

                <option value="VOID">
                  Void
                </option>
              </select>
            </FilterField>

            <div className="flex items-end lg:col-span-2 xl:col-span-1">

              <button
                type="button"
                onClick={
                  handleApplyFilter
                }
                disabled={loading}
                className="h-11 w-full rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2
                      size={15}
                      className="animate-spin"
                    />
                    Memuat...
                  </span>
                ) : (
                  "Tampilkan Laporan"
                )}
              </button>

            </div>

          </div>
        </section>

        {/* ==================================================
            MAIN TABLE
        ================================================== */}

        <section className="overflow-hidden rounded-[26px] border border-slate-200 bg-card shadow-[0_10px_35px_rgba(15,23,42,0.05)]">

          <div className="flex flex-col gap-4 border-b border-slate-100 p-5 md:flex-row md:items-center md:justify-between">

            <div>

              <div className="flex items-center gap-2">

                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-950 text-white">
                  <FileText size={15} />
                </div>

                <h2 className="font-bold text-slate-900">
                  Detail Barang Masuk
                </h2>

              </div>

              <p className="mt-1 pl-10 text-xs text-slate-500">
                {formatNumber(
                  filteredData.length,
                )}{" "}
                transaksi ditemukan
              </p>

            </div>

            <div className="relative w-full md:w-[380px]">

              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                type="text"
                value={search}
                onChange={(event) =>
                  setSearch(
                    event.target.value,
                  )
                }
                placeholder="Cari dokumen, barang, supplier..."
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-10 text-sm text-slate-700 outline-none transition focus:border-slate-400 focus:bg-white focus:ring-4 focus:ring-slate-100"
              />

              {search && (
                <button
                  type="button"
                  onClick={() =>
                    setSearch("")
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X size={15} />
                </button>
              )}

            </div>

          </div>

          <div className="overflow-x-auto">

            <table className="min-w-[1180px] w-full border-collapse">

              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-left text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">

                  <th className="w-12 px-4 py-3 text-center">
                    #
                  </th>

                  <th className="px-4 py-3">
                    Dokumen
                  </th>

                  <th className="px-4 py-3">
                    Tanggal Transaksi
                  </th>

                  <th className="px-4 py-3">
                    Sumber
                  </th>

                  <th className="px-4 py-3">
                    Asal
                  </th>

                  <th className="px-4 py-3">
                    Outlet Tujuan
                  </th>

                  <th className="px-4 py-3 text-right">
                    Item
                  </th>

                  <th className="px-4 py-3 text-right">
                    Qty
                  </th>

                  <th className="px-4 py-3 text-right">
                    Diterima
                  </th>

                  <th className="px-4 py-3 text-right">
                    Nilai
                  </th>

                  <th className="px-4 py-3">
                    Status
                  </th>

                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">

                {loading ? (
                  <tr>
                    <td
                      colSpan={11}
                      className="py-24 text-center"
                    >
                      <div className="flex flex-col items-center gap-3 text-slate-500">
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100">
                          <Loader2
                            size={24}
                            className="animate-spin"
                          />
                        </div>

                        <span className="text-sm font-medium">
                          Memuat laporan...
                        </span>
                      </div>
                    </td>
                  </tr>
                ) : filteredData.length ===
                  0 ? (
                  <tr>
                    <td
                      colSpan={11}
                      className="py-24 text-center"
                    >
                      <div className="flex flex-col items-center">

                        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                          <Package size={24} />
                        </div>

                        <div className="font-semibold text-slate-700">
                          Tidak ada data
                        </div>

                        <div className="mt-1 max-w-md text-xs leading-5 text-slate-400">
                          Tidak ditemukan transaksi
                          barang masuk sesuai
                          filter yang dipilih.
                        </div>

                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredData.map((row, index) => (
                    <Fragment key={row.id}>
                      <tr className="group transition hover:bg-emerald-50/30">
                        <td className="px-4 py-4 text-center text-xs font-semibold text-slate-400">
                          {index + 1}
                        </td>

                        <td className="min-w-[250px] px-4 py-4">
                          <div className="flex items-start gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                              <FileText size={17} />
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900">{row.documentNumber}</div>
                              {row.invoiceNumber && (
                                <div className="mt-1 text-[10px] text-slate-500">
                                  Invoice: <span className="font-semibold text-slate-600">{row.invoiceNumber}</span>
                                </div>
                              )}
                              {row.suratJalanNumber && (
                                <div className="mt-1 text-[10px] text-slate-400">
                                  Surat jalan: {row.suratJalanNumber}
                                </div>
                              )}
                              {row.supplier && (
                                <div className="mt-1 text-[10px] font-medium text-emerald-700">
                                  {row.supplier.code} · {row.supplier.name}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-4 py-4 text-xs font-medium text-slate-600">
                          {formatDate(row.date)}
                        </td>

                        <td className="px-4 py-4">
                          <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-card px-2.5 py-1.5 text-[11px] font-bold text-slate-700">
                            <SourceIcon source={row.source} />
                            {getSourceLabel(row.source)}
                          </div>
                        </td>

                        <td className="max-w-[230px] px-4 py-4">
                          <div className="truncate text-xs font-medium text-slate-700">{getSourceName(row)}</div>
                        </td>

                        <td className="px-4 py-4">
                          {row.outlet ? (
                            <>
                              <div className="text-xs font-bold text-slate-700">{row.outlet.code}</div>
                              <div className="mt-0.5 text-[10px] text-slate-400">{row.outlet.name}</div>
                            </>
                          ) : "-"}
                        </td>

                        <td className="px-4 py-4 text-right text-xs font-bold text-slate-700">{formatNumber(row.totalItem)}</td>
                        <td className="px-4 py-4 text-right text-xs font-bold text-slate-700">{formatNumber(row.totalQty)}</td>
                        <td className="px-4 py-4 text-right text-xs font-bold text-emerald-700">{formatNumber(row.totalReceivedQty)}</td>
                        <td className="px-4 py-4 text-right text-xs font-bold text-slate-800">{formatCurrency(row.totalValue)}</td>
                        <td className="px-4 py-4">
                          <span className={`inline-flex rounded-lg border px-2.5 py-1 text-[10px] font-bold ${getStatusClass(row.status)}`}>
                            {getStatusLabel(row.status)}
                          </span>
                        </td>
                      </tr>

                      <tr className="border-b border-slate-200 bg-slate-50/70">
                        <td colSpan={11} className="px-4 pb-5 pt-0">
                          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-card shadow-sm">
                            <div className="flex flex-col gap-2 border-b border-slate-100 bg-gradient-to-r from-emerald-50/70 via-white to-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                              <div className="flex items-center gap-2">
                                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                                  <Boxes size={15} />
                                </div>
                                <div>
                                  <div className="text-[10px] font-bold uppercase tracking-[0.15em] text-emerald-700">Rincian barang</div>
                                  <div className="mt-0.5 text-xs font-bold text-slate-800">{formatNumber(row.items.length)} jenis barang dalam dokumen</div>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-slate-500">
                                <span>Dokumen: <b className="text-slate-700">{row.documentNumber}</b></span>
                                {row.supplier && <span>Supplier: <b className="text-slate-700">{row.supplier.name}</b></span>}
                                {row.remarks && <span className="max-w-[360px] truncate">Catatan: <b className="text-slate-700">{row.remarks}</b></span>}
                              </div>
                            </div>

                            {row.items.length === 0 ? (
                              <div className="px-4 py-8 text-center text-xs text-slate-400">Tidak ada detail barang pada dokumen ini.</div>
                            ) : (
                              <div className="overflow-x-auto">
                                <table className="min-w-[850px] w-full">
                                  <thead>
                                    <tr className="bg-slate-50 text-left text-[9px] font-bold uppercase tracking-[0.12em] text-slate-400">
                                      <th className="px-4 py-3">Barang</th>
                                      <th className="px-4 py-3 text-right">Qty Dokumen</th>
                                      <th className="px-4 py-3 text-right">Qty Diterima</th>
                                      <th className="px-4 py-3">Satuan</th>
                                      <th className="px-4 py-3 text-right">Harga</th>
                                      <th className="px-4 py-3 text-right">Subtotal</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {row.items.map((item, itemIndex) => (
                                      <tr key={`${row.id}-${item.barangId}-${itemIndex}`} className="transition hover:bg-emerald-50/30">
                                        <td className="px-4 py-3">
                                          <div className="flex items-center gap-3">
                                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500"><Package size={14} /></div>
                                            <div className="min-w-0">
                                              <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">{item.code || "-"}</div>
                                              <div className="mt-0.5 text-xs font-semibold text-slate-800">{item.name}</div>
                                              {(item.brand || item.category) && <div className="mt-0.5 text-[10px] text-slate-400">{[item.brand, item.category].filter(Boolean).join(" · ")}</div>}
                                            </div>
                                          </div>
                                        </td>
                                        <td className="px-4 py-3 text-right text-xs font-semibold tabular-nums text-slate-700">{formatNumber(item.qty)}</td>
                                        <td className="px-4 py-3 text-right text-xs font-bold tabular-nums text-emerald-700">{formatNumber(item.receivedQty)}</td>
                                        <td className="px-4 py-3 text-xs text-slate-600">{item.unit || "-"}</td>
                                        <td className="px-4 py-3 text-right text-xs text-slate-600">{formatCurrency(item.price)}</td>
                                        <td className="px-4 py-3 text-right text-xs font-bold text-slate-900">{formatCurrency(item.subtotal)}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    </Fragment>
                  ))
                )}

              </tbody>

            </table>

          </div>

          {!loading &&
            filteredData.length > 0 && (
              <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-4 text-xs text-slate-500 md:flex-row md:items-center md:justify-between">

                <div>
                  Menampilkan{" "}
                  <span className="font-bold text-slate-700">
                    {formatNumber(
                      filteredData.length,
                    )}
                  </span>{" "}
                  transaksi
                </div>

                <div className="flex flex-wrap gap-5">

                  <span>
                    Diterima:{" "}
                    <b className="text-emerald-700">
                      {formatNumber(
                        summary.received,
                      )}
                    </b>
                  </span>

                  <span>
                    Partial:{" "}
                    <b className="text-amber-700">
                      {formatNumber(
                        summary.partial,
                      )}
                    </b>
                  </span>

                  <span>
                    Menunggu:{" "}
                    <b className="text-blue-700">
                      {formatNumber(
                        summary.waiting,
                      )}
                    </b>
                  </span>

                  <span>
                    Void:{" "}
                    <b className="text-red-700">
                      {formatNumber(
                        summary.void,
                      )}
                    </b>
                  </span>

                </div>
              </div>
            )}

        </section>

        {/* SECURITY INFO */}

        {isOutletAdmin && (
          <div className="flex items-center gap-3 rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-700">

            <Building2 size={16} />

            <span>
              Laporan dibatasi otomatis ke outlet
              yang terhubung dengan akun Anda.
            </span>

          </div>
        )}

      </div>

    </div>
  );
}

/*
============================================================
KPI CARD
============================================================
*/

function KpiCard({
  icon,
  label,
  value,
  description,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  description: string;
}) {
  return (
    <div className="group rounded-2xl border border-slate-200 bg-card p-4 shadow-[0_5px_20px_rgba(15,23,42,0.035)] transition hover:-translate-y-0.5 hover:shadow-lg">

      <div className="flex items-start justify-between gap-3">

        <div>

          <div className="text-[11px] font-semibold text-slate-500">
            {label}
          </div>

          <div className="mt-2 text-xl font-bold tracking-tight text-slate-950">
            {value}
          </div>

          <div className="mt-1 text-[10px] text-slate-400">
            {description}
          </div>

        </div>

        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition group-hover:bg-slate-950 group-hover:text-white">
          {icon}
        </div>

      </div>

    </div>
  );
}

/*
============================================================
SOURCE SUMMARY
============================================================
*/

function SourceSummaryCard({
  source,
  count,
}: {
  source: SourceType;
  count: number;
}) {
  return (
    <div className="group flex items-center justify-between rounded-2xl border border-slate-200 bg-card px-4 py-3 shadow-[0_5px_20px_rgba(15,23,42,0.035)] transition hover:-translate-y-0.5 hover:shadow-lg">

      <div className="flex items-center gap-3">

        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition group-hover:bg-slate-950 group-hover:text-white">

          {source ===
          "PURCHASE_SUPPLIER" ? (
            <Users size={17} />
          ) : source ===
            "WAREHOUSE_TO_OUTLET" ? (
            <Truck size={17} />
          ) : (
            <ArrowDownToLine size={17} />
          )}

        </div>

        <div>

          <div className="text-xs font-bold text-slate-700">
            {getSourceLabel(source)}
          </div>

          <div className="mt-0.5 text-[10px] text-slate-400">
            Jumlah transaksi
          </div>

        </div>

      </div>

      <div className="text-lg font-bold text-slate-950">
        {formatNumber(count)}
      </div>

    </div>
  );
}

/*
============================================================
FILTER FIELD
============================================================
*/

function FilterField({
  label,
  icon,
  children,
}: {
  label: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>

      <label className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
        {icon}
        {label}
      </label>

      {children}

    </div>
  );
}