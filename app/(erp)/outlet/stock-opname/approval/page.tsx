"use client";

import { useEffect, useMemo, useState } from "react";

import {
  Search,
  RefreshCw,
  ClipboardCheck,
  Package,
  CheckCircle2,
  AlertTriangle,
  Eye,
  X,
  UserCheck,
  Trash2,
  CalendarDays,
  Pencil,
  Save,
  FileDown,
  SlidersHorizontal,
  Copy,
  Check,
} from "lucide-react";

type Outlet = {
  id: number;
  code: string;
  name: string;
};

type Barang = {
  id: number;
  code: string;
  name: string;
  unit: string;
  category?: string | null;
  purchasePrice: number;
  sellingPrice: number;
  stock?: number | null;
};

type StockOpnameItem = {
  id: number | null;
  opnameId: number;
  barangId: number;
  systemQty: number;
  physicalQty: number;
  difference: number;
  note?: string | null;
  barang: Barang;
};

type StockOpname = {
  id: number;
  code: string;
  date: string;
  type: string;
  status: string;
  createdBy?: number | null;
  approvedBy?: number | null;
  createdAt: string;
  updatedAt: string;
  outlet: Outlet;
  items: StockOpnameItem[];
};

type LoginUser = {
  id: number;
  fullname: string;
  role: string;
  outletId?: number | null;
};

export default function OutletStockOpnameApprovalPage() {
  const [data, setData] = useState<StockOpname[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [outlet, setOutlet] = useState<Outlet | null>(null);
  const [user, setUser] = useState<LoginUser | null>(null);

  const [search, setSearch] = useState("");
  const [outletFilter, setOutletFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [typeFilter, setTypeFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [approving, setApproving] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);

  const [selected, setSelected] = useState<StockOpname | null>(null);
  const [editing, setEditing] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const [editItems, setEditItems] = useState<
    Record<number, { physicalQty: string; note: string }>
  >({});

  const [detailSearch, setDetailSearch] = useState("");
  const [detailCategory, setDetailCategory] = useState("");
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const [copiedOpnameId, setCopiedOpnameId] = useState<number | null>(null);

  // =====================================================
  // ROLE
  // =====================================================

  const currentRole = String(user?.role || "").toUpperCase();

  const isAdminPusat = currentRole === "ADMIN";
  const isManager = currentRole === "MANAGER";
  const isOutletAdmin = currentRole === "OUTLET_ADMIN" || currentRole === "ADMIN_OUTLET";

  // =====================================================
  // SAFE UNIQUE KEYS
  // =====================================================

  /*
   * React tidak boleh menerima key null / undefined.
   *
   * Beberapa data detail Stock Opname lama dapat mempunyai
   * id null. Karena itu key detail tidak hanya bergantung
   * kepada item.id.
   *
   * Urutan prioritas:
   * 1. ID detail database
   * 2. barangId
   * 3. index
   *
   * Ditambah opnameId agar tetap unik antar Stock Opname.
   */
  function getDetailRowKey(
    opnameId: number,
    item: StockOpnameItem,
    index: number
  ) {
    const itemId =
      item.id !== null &&
      item.id !== undefined &&
      Number.isFinite(Number(item.id))
        ? `item-${Number(item.id)}`
        : null;

    const barangId =
      Number.isFinite(Number(item.barangId)) &&
      Number(item.barangId) > 0
        ? `barang-${Number(item.barangId)}`
        : null;

    if (itemId) {
      return `opname-${opnameId}-${itemId}`;
    }

    if (barangId) {
      return `opname-${opnameId}-${barangId}-row-${index}`;
    }

    return `opname-${opnameId}-detail-${index}`;
  }

  function getOutletKey(item: Outlet, index: number) {
    const id = Number(item?.id);

    if (Number.isFinite(id) && id > 0) {
      return `outlet-${id}`;
    }

    return `outlet-fallback-${index}-${String(
      item?.code || item?.name || "unknown"
    )}`;
  }

  function getCategoryKey(category: string, index: number) {
    return `category-${index}-${category}`;
  }

  // =====================================================
  // HELPER TYPE
  // =====================================================

  function typeLabel(type: string) {
    switch (String(type || "").toUpperCase()) {
      case "MONTHLY":
        return "Bulanan";

      case "WEEKLY":
        return "Mingguan";

      default:
        return type || "-";
    }
  }

  function typeClass(type: string) {
    switch (String(type || "").toUpperCase()) {
      case "MONTHLY":
        return "bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]";

      case "WEEKLY":
        return "bg-gray-100 text-gray-600";

      default:
        return "bg-gray-100 text-gray-500";
    }
  }

  // =====================================================
  // LOAD DATA
  // =====================================================

  async function loadData(
    customFilters?: {
      outletId?: string;
      dateFrom?: string;
      dateTo?: string;
      type?: string;
    }
  ) {
    try {
      setLoading(true);

      const params = new URLSearchParams();

      if (isAdminPusat || isManager) {
        const selectedOutlet =
          customFilters?.outletId ?? outletFilter;

        const selectedDateFrom =
          customFilters?.dateFrom ?? dateFrom;

        const selectedDateTo =
          customFilters?.dateTo ?? dateTo;

        const selectedType =
          customFilters?.type ?? typeFilter;

        if (selectedOutlet) {
          params.set("outletId", selectedOutlet);
        }

        if (selectedDateFrom) {
          params.set("dateFrom", selectedDateFrom);
        }

        if (selectedDateTo) {
          params.set("dateTo", selectedDateTo);
        }

        if (
          selectedType === "WEEKLY" ||
          selectedType === "MONTHLY"
        ) {
          params.set("type", selectedType);
        }
      }

      const query = params.toString();

      const res = await fetch(
        query
          ? `/api/outlet/stock-opname/approval?${query}`
          : "/api/outlet/stock-opname/approval",
        {
          cache: "no-store",
        }
      );

      const json = await res.json();

      if (!res.ok || !json.success) {
        throw new Error(
          json.message ||
            "Gagal mengambil data stock opname"
        );
      }

      setUser(json.user || null);
      setOutlet(json.outlet || null);

      setOutlets(
        Array.isArray(json.outlets)
          ? json.outlets
          : []
      );

      setData(
        Array.isArray(json.data)
          ? json.data
          : []
      );
    } catch (error: any) {
      console.error(
        "LOAD APPROVAL STOCK OPNAME ERROR:",
        error
      );

      alert(
        error?.message ||
          "Gagal mengambil data stock opname"
      );

      setData([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  // =====================================================
  // APPLY FILTER
  // =====================================================

  function handleApplyFilter() {
    if (!isAdminPusat && !isManager) {
      return;
    }

    loadData({
      outletId: outletFilter,
      dateFrom,
      dateTo,
      type: typeFilter,
    });
  }

  // =====================================================
  // RESET FILTER
  // =====================================================

  function handleResetFilter() {
    if (!isAdminPusat && !isManager) {
      return;
    }

    setOutletFilter("");
    setDateFrom("");
    setDateTo("");
    setTypeFilter("");

    loadData({
      outletId: "",
      dateFrom: "",
      dateTo: "",
      type: "",
    });
  }

  // =====================================================
  // SEARCH
  // =====================================================

  const filteredData = useMemo(() => {
    const keyword = search.toLowerCase().trim();

    if (!keyword) {
      return data;
    }

    return data.filter((item) => {
      const text = [
        item.code,
        item.type,
        typeLabel(item.type),
        item.outlet?.code,
        item.outlet?.name,

        ...item.items.map(
          (detail) =>
            `${detail.barang?.code} ${detail.barang?.name}`
        ),
      ]
        .join(" ")
        .toLowerCase();

      return text.includes(keyword);
    });
  }, [data, search]);

  // =====================================================
  // FORMAT
  // =====================================================

  function formatNumber(value: number) {
    return Number(value || 0).toLocaleString("id-ID");
  }

  function formatDate(value: string) {
    if (!value) {
      return "-";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "-";
    }

    return date.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  }

  // =====================================================
  // STATUS
  // =====================================================

  function statusLabel(status: string) {
    switch (String(status).toUpperCase()) {
      case "COUNTING":
        return "Menunggu Approval";

      case "COMPLETED":
        return "Selesai";

      case "APPROVED":
        return "Approved";

      default:
        return status || "-";
    }
  }

  function statusClass(status: string) {
    switch (String(status).toUpperCase()) {
      case "APPROVED":
        return "bg-[var(--erp-panel-tone-eeecf0)] text-[var(--erp-arb-574069)]";

      case "COUNTING":
        return "bg-[#FFF4DD] text-[#9A6A18]";

      case "COMPLETED":
        return "bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]";

      default:
        return "bg-gray-100 text-gray-600";
    }
  }

  // =====================================================
  // SUMMARY
  // =====================================================

  const totalOpname = filteredData.length;

  const totalWaiting = filteredData.filter(
    (item) =>
      String(item.status).toUpperCase() === "COUNTING"
  ).length;

  const totalApproved = filteredData.filter(
    (item) =>
      String(item.status).toUpperCase() === "APPROVED"
  ).length;

  // =====================================================
  // WHATSAPP REVIEW MESSAGE
  // =====================================================

  function buildWhatsAppReviewMessage(opname: StockOpname) {
    const items = Array.isArray(opname.items) ? opname.items : [];
    const totalSystem = getTotalSystem(opname);
    const totalPhysical = getTotalPhysical(opname);
    const totalDifference = getTotalDifference(opname);
    const shortages = items.filter((item) => Number(item.difference || 0) < 0);
    const excesses = items.filter((item) => Number(item.difference || 0) > 0);
    const matched = items.filter((item) => Number(item.difference || 0) === 0);
    const discrepancies = items.filter((item) => Number(item.difference || 0) !== 0);
    const status = String(opname.status || "").toUpperCase();

    const statusText =
      status === "APPROVED"
        ? "Dokumen telah disetujui Admin Pusat. Hasil fisik menjadi acuan penyesuaian stok outlet sesuai proses sistem."
        : status === "COMPLETED"
        ? "Dokumen telah selesai diproses."
        : status === "COUNTING"
        ? "Dokumen masih menunggu verifikasi dan persetujuan Admin Pusat. Hasil ini belum berstatus final."
        : `Status dokumen saat ini: ${statusLabel(opname.status)}.`;

    const signed = (value: number) =>
      `${value > 0 ? "+" : ""}${formatNumber(value)}`;

    const detailLines = discrepancies.length
      ? discrepancies.slice(0, 15).map((item, index) => {
          const diff = Number(item.difference || 0);
          const unit = item.barang?.unit || "";
          const direction = diff < 0 ? "KURANG" : "LEBIH";
          return [
            `${index + 1}. *${item.barang?.name || item.barang?.code || "Barang"}*`,
            `   Kode: ${item.barang?.code || "-"}`,
            `   Sistem: ${formatNumber(item.systemQty)} ${unit} | Fisik: ${formatNumber(item.physicalQty)} ${unit}`,
            `   Selisih: *${signed(diff)} ${unit} (${direction})*`,
            item.note ? `   Catatan: ${item.note}` : "",
          ].filter(Boolean).join("\n");
        }).join("\n\n")
      : "Seluruh item menunjukkan kesesuaian antara stok sistem dan hasil hitung fisik.";

    const remaining = discrepancies.length > 15
      ? `\n\n...dan ${formatNumber(discrepancies.length - 15)} item selisih lainnya. Mohon lihat PDF/lampiran detail Stock Opname untuk rincian lengkap.`
      : "";

    return [
      "*PT. MITRA GARAM BOGATAMA*",
      "*LAPORAN HASIL STOCK OPNAME OUTLET*",
      "━━━━━━━━━━━━━━━━━━━━",
      `*Outlet* : ${opname.outlet?.code || "-"} — ${opname.outlet?.name || "-"}`,
      `*No. Dokumen* : ${opname.code || "-"}`,
      `*Tanggal* : ${formatDate(opname.date)}`,
      `*Periode* : ${typeLabel(opname.type)}`,
      `*Status* : ${statusLabel(opname.status)}`,
      "",
      "📊 *RINGKASAN PEMERIKSAAN*",
      `• Total item diperiksa : ${formatNumber(items.length)} barang`,
      `• Total stok sistem : ${formatNumber(totalSystem)}`,
      `• Total stok fisik : ${formatNumber(totalPhysical)}`,
      `• Selisih bersih : *${signed(totalDifference)}*`,
      `• Item sesuai : ${formatNumber(matched.length)}`,
      `• Item selisih kurang : ${formatNumber(shortages.length)}`,
      `• Item selisih lebih : ${formatNumber(excesses.length)}`,
      "",
      "🔎 *RINCIAN ITEM SELISIH*",
      detailLines + remaining,
      "",
      "📝 *STATUS & TINDAK LANJUT*",
      statusText,
      "",
      "Mohon Manager dan tim outlet melakukan pengecekan atas setiap selisih, termasuk menelusuri transaksi masuk/keluar, pemakaian operasional, transfer, serta pencatatan barang yang terkait.",
      "Apabila terdapat selisih, mohon berikan klarifikasi dan catatan pendukung agar proses verifikasi dapat dilakukan secara akurat. Pastikan seluruh informasi sesuai dengan kondisi fisik dan dokumen transaksi.",
      "",
      "Terima kasih atas perhatian, ketelitian, dan kerja sama seluruh tim.",
      "*MGB Inventory Control*",
    ].join("\n");
  }

  async function copyWhatsAppReview(opname: StockOpname) {
    const message = buildWhatsAppReviewMessage(opname);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(message);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = message;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand("copy");
        document.body.removeChild(textarea);
        if (!copied) throw new Error("Browser tidak mengizinkan penyalinan otomatis.");
      }
      setCopiedOpnameId(opname.id);
      window.setTimeout(() => setCopiedOpnameId((current) => current === opname.id ? null : current), 2200);
    } catch (error) {
      console.error("COPY WHATSAPP STOCK OPNAME ERROR:", error);
      alert("Pesan WhatsApp belum dapat disalin. Silakan coba kembali.");
    }
  }

  // =====================================================
  // DETAIL SUMMARY
  // =====================================================

  function getTotalSystem(opname: StockOpname) {
    return opname.items.reduce(
      (sum, item) =>
        sum + Number(item.systemQty || 0),
      0
    );
  }

  function getTotalPhysical(opname: StockOpname) {
    return opname.items.reduce(
      (sum, item) =>
        sum + Number(item.physicalQty || 0),
      0
    );
  }

  function getTotalDifference(opname: StockOpname) {
    return opname.items.reduce(
      (sum, item) =>
        sum + Number(item.difference || 0),
      0
    );
  }

  function getDifferenceCount(opname: StockOpname) {
    return opname.items.filter(
      (item) =>
        Number(item.difference || 0) !== 0
    ).length;
  }

  // =====================================================
  // DETAIL STOCK OPNAME
  // =====================================================
  // Detail selalu menggunakan snapshot item yang tersimpan
  // pada dokumen. Master Barang terkini tidak boleh menambah
  // item ke dokumen lama ketika detail dibuka.

  async function openDetail(opname: StockOpname) {
    setDetailSearch("");
    setDetailCategory("");
    setEditing(false);
    setEditItems({});
    setSelected(opname);
  }

  const detailCategories = useMemo(() => {
    if (!selected) {
      return [];
    }

    return Array.from(
      new Set(
        selected.items
          .map((item) =>
            String(
              item.barang?.category || ""
            ).trim()
          )
          .filter(Boolean)
      )
    ).sort((a, b) =>
      a.localeCompare(b, "id")
    );
  }, [selected]);

  const filteredDetailItems = useMemo(() => {
    if (!selected) {
      return [];
    }

    const keyword =
      detailSearch.toLowerCase().trim();

    return selected.items.filter((item) => {
      const category = String(
        item.barang?.category || ""
      ).trim();

      const text = [
        item.barang?.code,
        item.barang?.name,
        item.barang?.unit,
        category,
        item.note,
      ]
        .join(" ")
        .toLowerCase();

      const matchesSearch =
        !keyword ||
        text.includes(keyword);

      const matchesCategory =
        !detailCategory ||
        category === detailCategory;

      return (
        matchesSearch &&
        matchesCategory
      );
    });
  }, [
    selected,
    detailSearch,
    detailCategory,
  ]);

  // =====================================================
  // EDIT STOCK OPNAME
  // =====================================================

  function isWaitingApproval(
    opname: StockOpname | null
  ) {
    return (
      !!opname &&
      String(opname.status || "").toUpperCase() ===
        "COUNTING"
    );
  }

  function canEditOpname(opname: StockOpname | null) {
    if (!opname) return false;
    const status = String(opname.status || "").toUpperCase();
    return status === "COUNTING" ||
      (isAdminPusat && status === "APPROVED");
  }

  function startEdit(opname: StockOpname) {
    if (!canEditOpname(opname)) {
      return;
    }

    const next: Record<
      number,
      {
        physicalQty: string;
        note: string;
      }
    > = {};

    opname.items.forEach(
      (item, index) => {
        /*
         * Item dengan id null perlu key edit yang aman.
         * Karena state editItems menggunakan number sebagai key,
         * gunakan barangId jika id detail belum tersedia.
         */
        const editKey =
          item.id !== null &&
          item.id !== undefined
            ? Number(item.id)
            : -Math.abs(
                Number(item.barangId) || index + 1
              );

        next[editKey] = {
          physicalQty: String(
            item.physicalQty ?? 0
          ),
          note: item.note || "",
        };
      }
    );

    /*
     * Untuk item lama dengan id null, updateEditItem akan
     * menggunakan helper ID yang sama.
     */
    setEditItems(next);
    setEditing(true);
  }

  function getEditItemKey(
    item: StockOpnameItem,
    index: number
  ) {
    if (
      item.id !== null &&
      item.id !== undefined
    ) {
      return Number(item.id);
    }

    return -Math.abs(
      Number(item.barangId) || index + 1
    );
  }

  function cancelEdit() {
    setEditing(false);
    setEditItems({});
  }

  function updateEditItem(
    itemId: number,
    field:
      | "physicalQty"
      | "note",
    value: string
  ) {
    setEditItems((current) => ({
      ...current,
      [itemId]: {
        physicalQty:
          current[itemId]
            ?.physicalQty ?? "0",
        note:
          current[itemId]?.note ?? "",
        [field]: value,
      },
    }));
  }

  async function handleSaveEdit() {
    if (
      !selected ||
      !canEditOpname(selected) ||
      savingEdit
    ) {
      return;
    }

    const items = selected.items.map(
      (item, index) => {
        const editKey =
          getEditItemKey(
            item,
            index
          );

        const draft =
          editItems[editKey];

        const physicalQty = Number(
          draft?.physicalQty ??
            item.physicalQty ??
            0
        );

        if (
          !Number.isFinite(
            physicalQty
          ) ||
          physicalQty < 0
        ) {
          throw new Error(
            `Qty fisik ${
              item.barang?.name ||
              "barang"
            } harus berupa angka >= 0.`
          );
        }

        return {
          id:
            item.id !== null &&
            item.id !== undefined &&
            Number(item.id) > 0
              ? Number(item.id)
              : undefined,
          barangId: item.barangId,
          physicalQty,
          note:
            draft?.note ??
            item.note ??
            "",
        };
      }
    );

    const confirmed =
      window.confirm(
        `Simpan perubahan Stock Opname ${selected.code}?\n\n` +
          `Perubahan qty fisik akan menggantikan hasil hitungan sebelumnya.\n` +
          (String(selected.status).toUpperCase() === "APPROVED"
            ? `Karena dokumen sudah APPROVED, stok outlet berjalan juga akan dikoreksi sebesar selisih perubahan dan riwayat stok dicatat.`
            : `Status tetap Menunggu Approval sampai Admin melakukan approval.`)
      );

    if (!confirmed) {
      return;
    }

    try {
      setSavingEdit(true);

      const res = await fetch(
        "/api/outlet/stock-opname/approval",
        {
          method: "PUT",
          headers: {
            "Content-Type":
              "application/json",
          },
          body: JSON.stringify({
            opnameId: selected.id,
            items,
          }),
        }
      );

      const json = await res.json();

      if (
        !res.ok ||
        !json.success
      ) {
        throw new Error(
          json.message ||
            "Gagal menyimpan perubahan stock opname"
        );
      }

      const updated: StockOpname =
        json.data || {
          ...selected,
          updatedAt:
            new Date().toISOString(),
          items:
            selected.items.map(
              (item, index) => {
                const editKey =
                  getEditItemKey(
                    item,
                    index
                  );

                const draft =
                  editItems[
                    editKey
                  ];

                const physicalQty =
                  Number(
                    draft?.physicalQty ??
                      item.physicalQty ??
                      0
                  );

                return {
                  ...item,
                  physicalQty,
                  difference:
                    physicalQty -
                    Number(
                      item.systemQty || 0
                    ),
                  note:
                    draft?.note ??
                    item.note ??
                    "",
                };
              }
            ),
        };

      setData((current) =>
        current.map((item) =>
          item.id === updated.id
            ? updated
            : item
        )
      );

      setSelected(updated);
      setEditing(false);
      setEditItems({});

      alert(
        json.message ||
          (String(updated.status).toUpperCase() === "APPROVED"
            ? "Qty Stock Opname APPROVED berhasil diperbarui dan stok outlet telah disesuaikan."
            : "Perubahan Stock Opname berhasil disimpan. Status tetap Menunggu Approval.")
      );

      await loadData();
    } catch (error: any) {
      console.error(
        "SAVE STOCK OPNAME EDIT ERROR:",
        error
      );

      alert(
        error?.message ||
          "Gagal menyimpan perubahan stock opname"
      );
    } finally {
      setSavingEdit(false);
    }
  }

  // =====================================================
  // PREMIUM PDF DETAIL — jsPDF + AutoTable
  // =====================================================

  async function printDetailPdf(opname: StockOpname) {
    if (!opname || pdfGenerating) return;

    try {
      setPdfGenerating(true);

      // Dynamic import keeps the PDF libraries out of the initial page bundle.
      const [{ default: jsPDF }, autoTableModule] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
      ]);

      const autoTable =
        (autoTableModule as any).default ||
        (autoTableModule as any).autoTable;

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

      const colors = {
        forest: [24, 53, 45] as [number, number, number],
        green: [73, 127, 112] as [number, number, number],
        mint: [235, 244, 239] as [number, number, number],
        pale: [248, 250, 248] as [number, number, number],
        ink: [38, 59, 51] as [number, number, number],
        muted: [111, 128, 120] as [number, number, number],
        line: [220, 231, 224] as [number, number, number],
        red: [183, 69, 69] as [number, number, number],
        amber: [166, 119, 44] as [number, number, number],
      };

      const safeFilePart = (value: string) =>
        String(value || "stock-opname")
          .normalize("NFKD")
          .replace(/[^\w.-]+/g, "-")
          .replace(/-+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 70);

      const rows = filteredDetailItems.map((item, index) => {
        const diff = Number(item.difference || 0);
        return [
          String(index + 1),
          `${item.barang?.code || "-"}\n${item.barang?.name || "-"}`,
          item.barang?.category || "-",
          item.barang?.unit || "-",
          formatNumber(Number(item.systemQty || 0)),
          formatNumber(Number(item.physicalQty || 0)),
          `${diff > 0 ? "+" : ""}${formatNumber(diff)}`,
          item.note || "-",
        ];
      });

      const totalSystem = filteredDetailItems.reduce(
        (sum, item) => sum + Number(item.systemQty || 0), 0
      );
      const totalPhysical = filteredDetailItems.reduce(
        (sum, item) => sum + Number(item.physicalQty || 0), 0
      );
      const totalDifference = filteredDetailItems.reduce(
        (sum, item) => sum + Number(item.difference || 0), 0
      );
      const matchedCount = filteredDetailItems.filter(
        (item) => Number(item.difference || 0) === 0
      ).length;
      const shortageCount = filteredDetailItems.filter(
        (item) => Number(item.difference || 0) < 0
      ).length;
      const excessCount = filteredDetailItems.filter(
        (item) => Number(item.difference || 0) > 0
      ).length;

      const drawCard = (
        x: number,
        y: number,
        w: number,
        label: string,
        value: string,
        accent: [number, number, number] = colors.forest
      ) => {
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(...colors.line);
        doc.roundedRect(x, y, w, 17, 2, 2, "FD");
        doc.setFillColor(...accent);
        doc.roundedRect(x, y, 1.4, 17, 0.5, 0.5, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(6.5);
        doc.setTextColor(...colors.muted);
        doc.text(label.toUpperCase(), x + 4, y + 5.5);
        doc.setFontSize(11);
        doc.setTextColor(...accent);
        doc.text(value, x + 4, y + 12.5);
      };

      const drawHeader = () => {
        // Brand strip and identity
        doc.setFillColor(...colors.forest);
        doc.rect(0, 0, pageWidth, 3, "F");

        doc.setFillColor(...colors.mint);
        doc.roundedRect(margin, 8, 17, 17, 2.5, 2.5, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.setTextColor(...colors.green);
        doc.text("MGB", margin + 8.5, 18.5, { align: "center" });

        doc.setFont("helvetica", "bold");
        doc.setFontSize(7);
        doc.setTextColor(...colors.green);
        doc.text("PT. MITRA GARAM BOGATAMA", margin + 22, 11.5);

        doc.setFontSize(16);
        doc.setTextColor(...colors.forest);
        doc.text("LAPORAN STOCK OPNAME", margin + 22, 18.5);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(...colors.muted);
        doc.text(
          `${opname.outlet?.code || "-"} — ${opname.outlet?.name || "-"}  |  Kontrol Persediaan Outlet`,
          margin + 22,
          23
        );

        const boxX = pageWidth - margin - 66;
        doc.setFillColor(...colors.pale);
        doc.setDrawColor(...colors.line);
        doc.roundedRect(boxX, 8, 66, 17, 2, 2, "FD");
        doc.setFont("helvetica", "normal");
        doc.setFontSize(6);
        doc.setTextColor(...colors.muted);
        doc.text("NOMOR DOKUMEN", boxX + 4, 13);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.setTextColor(...colors.forest);
        doc.text(String(opname.code || "-"), boxX + 4, 18);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(6);
        doc.setTextColor(...colors.muted);
        doc.text(
          `${formatDate(opname.date)}  •  ${typeLabel(opname.type)}  •  ${statusLabel(opname.status)}`,
          boxX + 4,
          22
        );

        doc.setDrawColor(...colors.line);
        doc.line(margin, 29, pageWidth - margin, 29);
      };

      const drawFooter = (pageNumber: number, pageCount: number) => {
        doc.setDrawColor(...colors.line);
        doc.line(margin, pageHeight - 10, pageWidth - margin, pageHeight - 10);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(6.5);
        doc.setTextColor(...colors.muted);
        doc.text("MGB INVENTORY CONTROL  •  DOKUMEN INTERNAL", margin, pageHeight - 6);
        doc.text(
          `Dicetak ${new Date().toLocaleString("id-ID")}  |  Halaman ${pageNumber}/${pageCount}`,
          pageWidth - margin,
          pageHeight - 6,
          { align: "right" }
        );
      };

      drawHeader();

      const cardGap = 3;
      const cardWidth = (contentWidth - cardGap * 4) / 5;
      const cardY = 33;
      drawCard(margin, cardY, cardWidth, "Total Item", formatNumber(filteredDetailItems.length));
      drawCard(margin + (cardWidth + cardGap), cardY, cardWidth, "Stok Sistem", formatNumber(totalSystem));
      drawCard(margin + (cardWidth + cardGap) * 2, cardY, cardWidth, "Stok Fisik", formatNumber(totalPhysical));
      drawCard(
        margin + (cardWidth + cardGap) * 3,
        cardY,
        cardWidth,
        "Selisih Bersih",
        `${totalDifference > 0 ? "+" : ""}${formatNumber(totalDifference)}`,
        totalDifference < 0 ? colors.red : totalDifference > 0 ? colors.green : colors.forest
      );
      drawCard(margin + (cardWidth + cardGap) * 4, cardY, cardWidth, "Item Selisih", formatNumber(shortageCount + excessCount), colors.amber);

      // Small breakdown band
      doc.setFillColor(...colors.pale);
      doc.roundedRect(margin, 53, contentWidth, 8, 1.5, 1.5, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.setTextColor(...colors.green);
      doc.text(`SESUAI  ${formatNumber(matchedCount)}`, margin + 4, 58.2);
      doc.setTextColor(...colors.red);
      doc.text(`KURANG  ${formatNumber(shortageCount)}`, margin + 48, 58.2);
      doc.setTextColor(...colors.green);
      doc.text(`LEBIH  ${formatNumber(excessCount)}`, margin + 100, 58.2);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...colors.muted);
      const filterText = [
        detailCategory ? `Kategori: ${detailCategory}` : "Semua kategori",
        detailSearch ? `Pencarian: ${detailSearch}` : "",
      ].filter(Boolean).join("  |  ");
      doc.text(filterText, pageWidth - margin - 4, 58.2, { align: "right" });

      autoTable(doc, {
        startY: 65,
        head: [[
          "NO",
          "KODE / NAMA BARANG",
          "KATEGORI",
          "SATUAN",
          "STOK SISTEM",
          "STOK FISIK",
          "SELISIH",
          "CATATAN",
        ]],
        body: rows.length ? rows : [["-", "Tidak ada data untuk filter ini", "-", "-", "-", "-", "-", "-"]],
        theme: "grid",
        margin: { left: margin, right: margin, top: 34, bottom: 17 },
        styles: {
          font: "helvetica",
          fontSize: 7,
          cellPadding: 2.4,
          textColor: colors.ink,
          lineColor: colors.line,
          lineWidth: 0.15,
          overflow: "linebreak",
          valign: "middle",
        },
        headStyles: {
          fillColor: colors.forest,
          textColor: [255, 255, 255],
          fontStyle: "bold",
          fontSize: 6.5,
          cellPadding: 3,
          lineColor: colors.forest,
        },
        alternateRowStyles: { fillColor: colors.pale },
        columnStyles: {
          0: { cellWidth: 9, halign: "center" },
          1: { cellWidth: 55, fontStyle: "bold" },
          2: { cellWidth: 29 },
          3: { cellWidth: 17, halign: "center" },
          4: { cellWidth: 23, halign: "right" },
          5: { cellWidth: 23, halign: "right" },
          6: { cellWidth: 21, halign: "right", fontStyle: "bold" },
          7: { cellWidth: "auto" },
        },
        didParseCell: (hookData: any) => {
          if (hookData.section === "body" && hookData.column.index === 6) {
            const raw = String(hookData.cell.raw || "");
            if (raw.startsWith("-")) hookData.cell.styles.textColor = colors.red;
            else if (raw.startsWith("+")) hookData.cell.styles.textColor = colors.green;
          }
          if (hookData.section === "body" && hookData.column.index === 1) {
            hookData.cell.styles.fontStyle = "bold";
          }
        },
        didDrawPage: () => {
          // Keep the corporate report identity on every continuation page.
          if (doc.internal.getNumberOfPages() > 1) drawHeader();
        },
      });

      const finalY = (doc as any).lastAutoTable?.finalY || 70;
      let signatureY = finalY + 12;

      if (signatureY + 26 > pageHeight - 14) {
        doc.addPage();
        drawHeader();
        signatureY = 39;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.setTextColor(...colors.forest);
      doc.text("PERNYATAAN PEMERIKSAAN", margin, signatureY);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.5);
      doc.setTextColor(...colors.muted);
      doc.text(
        "Dokumen ini merupakan ringkasan hasil pencocokan stok sistem dengan perhitungan fisik pada outlet.",
        margin,
        signatureY + 4.5
      );

      const signGap = 9;
      const signWidth = (contentWidth - signGap * 2) / 3;
      const signTop = signatureY + 9;
      [
        "Dihitung / Dicek",
        "Manager Outlet",
        "Verifikasi Admin Pusat",
      ].forEach((label, index) => {
        const x = margin + index * (signWidth + signGap);
        doc.setDrawColor(...colors.line);
        doc.roundedRect(x, signTop, signWidth, 16, 1.5, 1.5, "S");
        doc.setFont("helvetica", "normal");
        doc.setFontSize(6.5);
        doc.setTextColor(...colors.muted);
        doc.text(label, x + signWidth / 2, signTop + 21, { align: "center" });
      });

      const pageCount = doc.internal.getNumberOfPages();
      for (let page = 1; page <= pageCount; page++) {
        doc.setPage(page);
        drawFooter(page, pageCount);
      }

      const fileName = [
        "MGB",
        "Stock-Opname",
        safeFilePart(opname.outlet?.code || "Outlet"),
        safeFilePart(opname.code || String(opname.id)),
        new Date().toISOString().slice(0, 10),
      ].join("_") + ".pdf";

      doc.save(fileName);
    } catch (error: any) {
      console.error("GENERATE STOCK OPNAME PDF ERROR:", error);
      alert(
        error?.message ||
          "Gagal membuat PDF. Pastikan paket jspdf dan jspdf-autotable sudah terpasang."
      );
    } finally {
      setPdfGenerating(false);
    }
  }

  // =====================================================
  // APPROVE
  // ADMIN + MONTHLY + COUNTING
  // =====================================================

  async function handleApprove(
    opname: StockOpname
  ) {
    if (!isAdminPusat) {
      return;
    }

    if (
      String(opname.status).toUpperCase() !==
      "COUNTING"
    ) {
      return;
    }

    const difference =
      getTotalDifference(opname);

    const message =
      difference === 0
        ? `Approve ${opname.code}?\n\nJenis: Stock Opname\nTidak ada selisih stock.`
        : `Approve ${opname.code}?\n\nJenis: Stock Opname\nTotal selisih: ${
            difference > 0
              ? "+"
              : ""
          }${formatNumber(
            difference
          )}\n\nSetelah approve, stock outlet akan disesuaikan dengan stock fisik.`;

    const confirmed =
      window.confirm(message);

    if (!confirmed) {
      return;
    }

    try {
      setApproving(opname.id);

      const res = await fetch(
        "/api/outlet/stock-opname/approval",
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json",
          },
          body: JSON.stringify({
            opnameId: opname.id,
          }),
        }
      );

      const json = await res.json();

      if (
        !res.ok ||
        !json.success
      ) {
        throw new Error(
          json.message ||
            "Gagal approve stock opname"
        );
      }

      alert(
        "Stock Opname berhasil diapprove.\nStock outlet sudah diperbarui."
      );

      setSelected(null);

      await loadData();
    } catch (error: any) {
      console.error(
        "APPROVE STOCK OPNAME ERROR:",
        error
      );

      alert(
        error?.message ||
          "Gagal approve stock opname"
      );
    } finally {
      setApproving(null);
    }
  }

  // =====================================================
  // DELETE
  // ADMIN PUSAT
  // =====================================================

  async function handleDelete(
    opname: StockOpname
  ) {
    if (!isAdminPusat) {
      return;
    }

    const status =
      String(
        opname.status || ""
      ).toUpperCase();

    let warning = "";

    if (status === "APPROVED") {
      warning =
        "\n\nPERINGATAN: Stock Opname ini sudah APPROVED.";
    } else if (status === "COMPLETED") {
      warning =
        "\n\nStock Opname ini sudah selesai diproses.";
    } else if (status === "COUNTING") {
      warning =
        "\n\nStock Opname ini masih menunggu approval.";
    }

    const confirmed =
      window.confirm(
        `Hapus Stock Opname ${opname.code}?\n\n` +
          `Jenis: ${typeLabel(
            opname.type
          )}\n` +
          `Status: ${statusLabel(
            opname.status
          )}` +
          warning +
          `\n\nData stock opname dan seluruh detail barang akan dihapus.\n\nStock outlet tidak akan berubah.\n\nTindakan ini tidak dapat dibatalkan.`
      );

    if (!confirmed) {
      return;
    }

    try {
      setDeleting(opname.id);

      const res = await fetch(
        `/api/outlet/stock-opname/approval?opnameId=${opname.id}`,
        {
          method: "DELETE",
        }
      );

      const json = await res.json();

      if (
        !res.ok ||
        !json.success
      ) {
        throw new Error(
          json.message ||
            "Gagal menghapus stock opname"
        );
      }

      alert(
        json.message ||
          "Stock Opname berhasil dihapus."
      );

      if (
        selected?.id ===
        opname.id
      ) {
        setSelected(null);
      }

      await loadData();
    } catch (error: any) {
      console.error(
        "DELETE STOCK OPNAME ERROR:",
        error
      );

      alert(
        error?.message ||
          "Gagal menghapus stock opname"
      );
    } finally {
      setDeleting(null);
    }
  }

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <div className="min-h-full bg-[var(--erp-panel-tone-f7f6f8)] p-6 md:p-8">

      {/* HEADER */}

      <div className="mb-7 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">

        <div className="flex items-center gap-3">

          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--erp-tone-7a4e73)] text-white shadow-sm">
            <ClipboardCheck size={23} />
          </div>

          <div>

            <h1 className="text-2xl font-bold tracking-tight text-[var(--erp-arb-281d30)] md:text-3xl">
              Approval Stock Opname
            </h1>

            <p className="mt-1 text-sm text-gray-500">
              Persetujuan hasil stock opname outlet
            </p>

            {isOutletAdmin &&
              outlet && (
                <p className="mt-1 text-xs font-semibold text-[var(--erp-legacy-7a4e73)]">
                  Outlet:{" "}
                  {outlet.code} -{" "}
                  {outlet.name}
                </p>
              )}

            {isAdminPusat && (
              <p className="mt-1 text-xs font-semibold text-[var(--erp-legacy-7a4e73)]">
                Admin Pusat
              </p>
            )}

            {isManager && (
              <p className="mt-1 text-xs font-semibold text-[var(--erp-legacy-7a4e73)]">
                Manager — Read Only
              </p>
            )}

          </div>

        </div>

        <button
          type="button"
          onClick={() =>
            loadData()
          }
          disabled={loading}
          className="
            inline-flex
            items-center
            justify-center
            gap-2
            rounded-xl
            border
            border-[var(--erp-tone-e3e0e6)]
            bg-card
            px-4
            py-2.5
            text-sm
            font-semibold
            text-[var(--erp-arb-473b50)]
            shadow-sm
            hover:bg-[var(--erp-panel-tone-f7f6f7)]
            disabled:opacity-50
          "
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

      </div>

      {/* SUMMARY */}

      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">

        <div className="rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
            Total Opname
          </p>

          <p className="mt-2 text-2xl font-bold text-[var(--erp-arb-281d30)]">
            {formatNumber(
              totalOpname
            )}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-sm">

          <div className="flex items-center justify-between">

            <div>

              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                Menunggu Approval
              </p>

              <p className="mt-2 text-2xl font-bold text-[#9A6A18]">
                {formatNumber(
                  totalWaiting
                )}
              </p>

            </div>

            <AlertTriangle
              size={21}
              className="text-[#9A6A18]"
            />

          </div>

        </div>

        <div className="rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-sm">

          <div className="flex items-center justify-between">

            <div>

              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                Sudah Approved
              </p>

              <p className="mt-2 text-2xl font-bold text-[var(--erp-arb-574069)]">
                {formatNumber(
                  totalApproved
                )}
              </p>

            </div>

            <CheckCircle2
              size={21}
              className="text-[var(--erp-arb-574069)]"
            />

          </div>

        </div>

      </div>

      {/* TABLE */}

      <div className="overflow-hidden rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card shadow-sm">

        {/* TOOLBAR */}

        <div className="border-b border-[var(--erp-tone-e9e7ea)] px-5 py-4 md:px-6">

          <div className="flex flex-col gap-4">

            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">

              <div>

                <h2 className="font-semibold text-[var(--erp-arb-281d30)]">
                  Daftar Stock Opname
                </h2>

                <p className="mt-1 text-xs text-gray-500">
                  {isAdminPusat
                    ? "Admin Pusat dapat filter, approve stock opname bulanan, dan menghapus semua stock opname."
                    : isManager
                    ? "Manager hanya dapat melihat data stock opname."
                    : "Anda hanya dapat melihat stock opname outlet Anda."}
                </p>

              </div>

              <div className="relative w-full md:w-80">

                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <input
                  value={search}
                  onChange={(e) =>
                    setSearch(
                      e.target.value
                    )
                  }
                  placeholder="Cari nomor opname atau barang..."
                  className="
                    w-full
                    rounded-xl
                    border
                    border-[var(--erp-tone-ddd9e1)]
                    bg-[#FBFBFB]
                    py-2.5
                    pl-9
                    pr-4
                    text-sm
                    outline-none
                    focus:border-[var(--erp-tone-7a4e73)]
                  "
                />

              </div>

            </div>

            {/* FILTER ADMIN / MANAGER */}

            {(isAdminPusat ||
              isManager) && (
              <div className="rounded-xl border border-[var(--erp-tone-e3e0e6)] bg-[var(--erp-panel-tone-faf9fa)] p-4">

                <div className="mb-3 flex items-center gap-2">

                  <CalendarDays
                    size={16}
                    className="text-[var(--erp-legacy-7a4e73)]"
                  />

                  <span className="text-sm font-semibold text-[var(--erp-arb-473b50)]">
                    Filter Stock Opname
                  </span>

                  <span className="rounded-full bg-[var(--erp-panel-tone-efedf0)] px-2 py-0.5 text-[10px] font-bold text-[var(--erp-legacy-7a4e73)]">
                    {isAdminPusat
                      ? "ADMIN PUSAT"
                      : "MANAGER"}
                  </span>

                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-5">

                  {/* OUTLET */}

                  <div>

                    <label className="mb-1.5 block text-xs font-semibold text-gray-500">
                      Outlet
                    </label>

                    <select
                      value={
                        outletFilter
                      }
                      onChange={(e) =>
                        setOutletFilter(
                          e.target.value
                        )
                      }
                      className="
                        w-full
                        rounded-xl
                        border
                        border-[var(--erp-tone-ddd9e1)]
                        bg-card
                        px-3
                        py-2.5
                        text-sm
                        text-[var(--erp-arb-473b50)]
                        outline-none
                        focus:border-[var(--erp-tone-7a4e73)]
                      "
                    >

                      <option value="">
                        Semua Outlet
                      </option>

                      {outlets.map(
                        (item, index) => (
                          <option
                            key={getOutletKey(
                              item,
                              index
                            )}
                            value={
                              item.id
                            }
                          >
                            {item.code} -{" "}
                            {item.name}
                          </option>
                        )
                      )}

                    </select>

                  </div>

                  {/* DATE FROM */}

                  <div>

                    <label className="mb-1.5 block text-xs font-semibold text-gray-500">
                      Tanggal Dari
                    </label>

                    <input
                      type="date"
                      value={dateFrom}
                      onChange={(e) =>
                        setDateFrom(
                          e.target.value
                        )
                      }
                      className="
                        w-full
                        rounded-xl
                        border
                        border-[var(--erp-tone-ddd9e1)]
                        bg-card
                        px-3
                        py-2.5
                        text-sm
                        text-[var(--erp-arb-473b50)]
                        outline-none
                        focus:border-[var(--erp-tone-7a4e73)]
                      "
                    />

                  </div>

                  {/* DATE TO */}

                  <div>

                    <label className="mb-1.5 block text-xs font-semibold text-gray-500">
                      Tanggal Sampai
                    </label>

                    <input
                      type="date"
                      value={dateTo}
                      onChange={(e) =>
                        setDateTo(
                          e.target.value
                        )
                      }
                      className="
                        w-full
                        rounded-xl
                        border
                        border-[var(--erp-tone-ddd9e1)]
                        bg-card
                        px-3
                        py-2.5
                        text-sm
                        text-[var(--erp-arb-473b50)]
                        outline-none
                        focus:border-[var(--erp-tone-7a4e73)]
                      "
                    />

                  </div>

                  {/* TYPE */}

                  <div>

                    <label className="mb-1.5 block text-xs font-semibold text-gray-500">
                      Jenis Stock Opname
                    </label>

                    <select
                      value={
                        typeFilter
                      }
                      onChange={(e) =>
                        setTypeFilter(
                          e.target.value
                        )
                      }
                      className="
                        w-full
                        rounded-xl
                        border
                        border-[var(--erp-tone-ddd9e1)]
                        bg-card
                        px-3
                        py-2.5
                        text-sm
                        text-[var(--erp-arb-473b50)]
                        outline-none
                        focus:border-[var(--erp-tone-7a4e73)]
                      "
                    >

                      <option value="">
                        Semua Jenis
                      </option>

                      <option value="WEEKLY">
                        Mingguan
                      </option>

                      <option value="MONTHLY">
                        Bulanan
                      </option>

                    </select>

                  </div>

                  {/* BUTTON */}

                  <div className="flex items-end gap-2">

                    <button
                      type="button"
                      onClick={
                        handleApplyFilter
                      }
                      disabled={loading}
                      className="
                        flex-1
                        rounded-xl
                        bg-[var(--erp-tone-7a4e73)]
                        px-4
                        py-2.5
                        text-sm
                        font-semibold
                        text-white
                        hover:bg-[var(--erp-tone-6b4465)]
                        disabled:opacity-50
                      "
                    >
                      Terapkan
                    </button>

                    <button
                      type="button"
                      onClick={
                        handleResetFilter
                      }
                      disabled={loading}
                      className="
                        rounded-xl
                        border
                        border-[var(--erp-tone-ddd9e1)]
                        bg-card
                        px-4
                        py-2.5
                        text-sm
                        font-semibold
                        text-[var(--erp-arb-473b50)]
                        hover:bg-[var(--erp-panel-tone-f7f6f7)]
                        disabled:opacity-50
                      "
                    >
                      Reset
                    </button>

                  </div>

                </div>

              </div>
            )}

          </div>

        </div>

        {/* MAIN TABLE */}

        <div className="overflow-x-auto">

          <table className="min-w-[1200px] w-full text-sm">

            <thead className="bg-[var(--erp-panel-tone-f7f6f7)]">

              <tr className="border-b border-[var(--erp-tone-e9e7ea)]">

                <th className="px-5 py-4 text-left font-semibold text-[var(--erp-arb-473b50)]">
                  Tanggal
                </th>

                <th className="px-5 py-4 text-left font-semibold text-[var(--erp-arb-473b50)]">
                  Nomor Opname
                </th>

                <th className="px-5 py-4 text-center font-semibold text-[var(--erp-arb-473b50)]">
                  Jenis
                </th>

                <th className="px-5 py-4 text-left font-semibold text-[var(--erp-arb-473b50)]">
                  Outlet
                </th>

                <th className="px-5 py-4 text-center font-semibold text-[var(--erp-arb-473b50)]">
                  Barang
                </th>

                <th className="px-5 py-4 text-right font-semibold text-[var(--erp-arb-473b50)]">
                  Sistem
                </th>

                <th className="px-5 py-4 text-right font-semibold text-[var(--erp-arb-473b50)]">
                  Fisik
                </th>

                <th className="px-5 py-4 text-right font-semibold text-[var(--erp-arb-473b50)]">
                  Selisih
                </th>

                <th className="px-5 py-4 text-center font-semibold text-[var(--erp-arb-473b50)]">
                  Status
                </th>

                <th className="px-5 py-4 text-center font-semibold text-[var(--erp-arb-473b50)]">
                  Aksi
                </th>

              </tr>

            </thead>

            <tbody>

              {loading ? (

                <tr>

                  <td
                    colSpan={10}
                    className="px-5 py-12 text-center"
                  >

                    <RefreshCw
                      size={20}
                      className="mx-auto mb-2 animate-spin text-[var(--erp-legacy-7a4e73)]"
                    />

                    <p className="text-sm text-gray-500">
                      Memuat stock opname...
                    </p>

                  </td>

                </tr>

              ) : filteredData.length ===
                0 ? (

                <tr>

                  <td
                    colSpan={10}
                    className="px-5 py-12 text-center text-sm text-gray-400"
                  >
                    Belum ada stock opname
                  </td>

                </tr>

              ) : (

                filteredData.map(
                  (opname, opnameIndex) => {

                    const system =
                      getTotalSystem(
                        opname
                      );

                    const physical =
                      getTotalPhysical(
                        opname
                      );

                    const difference =
                      getTotalDifference(
                        opname
                      );

                    const differenceCount =
                      getDifferenceCount(
                        opname
                      );

                    const waiting =
                      String(opname.status).toUpperCase() === "COUNTING";

                    /*
                     * Pengaman tambahan jika data legacy
                     * memiliki id kosong/null.
                     */
                    const opnameRowKey =
                      Number.isFinite(
                        Number(
                          opname.id
                        )
                      ) &&
                      Number(opname.id) > 0
                        ? `opname-${Number(
                            opname.id
                          )}`
                        : `opname-fallback-${opnameIndex}-${String(
                            opname.code ||
                              opname.date ||
                              "unknown"
                          )}`;

                    return (
                      <tr
                        key={
                          opnameRowKey
                        }
                        className="
                          border-b
                          border-[var(--erp-tone-f0eef1)]
                          hover:bg-[#FBFBFB]
                        "
                      >

                        {/* TANGGAL */}

                        <td className="px-5 py-4 align-top">
                          <span className="text-[var(--erp-arb-473b50)]">
                            {formatDate(
                              opname.date
                            )}
                          </span>
                        </td>

                        {/* NOMOR */}

                        <td className="px-5 py-4 align-top">

                          <div className="font-semibold text-[var(--erp-arb-281d30)]">
                            {opname.code}
                          </div>

                        </td>

                        {/* TYPE */}

                        <td className="px-5 py-4 text-center align-top">

                          <span
                            className={`
                              inline-flex
                              items-center
                              gap-1.5
                              rounded-full
                              px-3
                              py-1
                              text-xs
                              font-semibold
                              ${typeClass(
                                opname.type
                              )}
                            `}
                          >

                            <CalendarDays
                              size={13}
                            />

                            {typeLabel(
                              opname.type
                            )}

                          </span>

                        </td>

                        {/* OUTLET */}

                        <td className="px-5 py-4 align-top">

                          <div className="font-semibold text-[var(--erp-arb-281d30)]">
                            {
                              opname
                                .outlet
                                ?.code
                            }
                          </div>

                          <div className="mt-1 text-xs text-gray-400">
                            {
                              opname
                                .outlet
                                ?.name
                            }
                          </div>

                        </td>

                        {/* BARANG */}

                        <td className="px-5 py-4 text-center align-top">

                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--erp-panel-tone-efedf0)] px-3 py-1 text-xs font-semibold text-[var(--erp-legacy-7a4e73)]">

                            <Package
                              size={13}
                            />

                            {formatNumber(
                              opname
                                .items
                                .length
                            )}

                          </span>

                        </td>

                        {/* SISTEM */}

                        <td className="px-5 py-4 text-right align-top">

                          <span className="font-semibold text-gray-600">
                            {formatNumber(
                              system
                            )}
                          </span>

                        </td>

                        {/* FISIK */}

                        <td className="px-5 py-4 text-right align-top">

                          <span className="font-semibold text-[var(--erp-arb-281d30)]">
                            {formatNumber(
                              physical
                            )}
                          </span>

                        </td>

                        {/* SELISIH */}

                        <td className="px-5 py-4 text-right align-top">

                          <div
                            className={`font-bold ${
                              difference > 0
                                ? "text-[var(--erp-arb-574069)]"
                                : difference <
                                  0
                                ? "text-[#C84B4B]"
                                : "text-gray-400"
                            }`}
                          >

                            {difference >
                            0
                              ? "+"
                              : ""}

                            {formatNumber(
                              difference
                            )}

                          </div>

                          {differenceCount >
                            0 && (
                            <div className="mt-1 text-[11px] text-gray-400">
                              {
                                differenceCount
                              }{" "}
                              barang selisih
                            </div>
                          )}

                        </td>

                        {/* STATUS */}

                        <td className="px-5 py-4 text-center align-top">

                          <span
                            className={`
                              inline-flex
                              items-center
                              gap-1.5
                              rounded-full
                              px-3
                              py-1
                              text-xs
                              font-semibold
                              ${statusClass(
                                opname.status
                              )}
                            `}
                          >

                            {String(
                              opname.status
                            ).toUpperCase() ===
                            "APPROVED" ? (
                              <CheckCircle2
                                size={13}
                              />
                            ) : (
                              <AlertTriangle
                                size={13}
                              />
                            )}

                            {statusLabel(
                              opname.status
                            )}

                          </span>

                        </td>

                        {/* AKSI */}

                        <td className="px-5 py-4 text-center align-top">

                          <div className="flex items-center justify-center gap-2">

                            <button
                              type="button"
                              onClick={() => copyWhatsAppReview(opname)}
                              title="Salin pesan review untuk WhatsApp"
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#BFD6CC] bg-[var(--erp-panel-tone-f6f4f7)] px-3 py-2 text-xs font-semibold text-[var(--erp-arb-523e62)] hover:bg-[var(--erp-panel-tone-eceaee)]"
                            >
                              {copiedOpnameId === opname.id ? <Check size={14} /> : <Copy size={14} />}
                              {copiedOpnameId === opname.id ? "Tersalin" : "Pesan WA"}
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                openDetail(
                                  opname
                                )
                              }
                              className="
                                inline-flex
                                items-center
                                gap-1.5
                                rounded-lg
                                border
                                border-[var(--erp-tone-ddd9e1)]
                                bg-card
                                px-3
                                py-2
                                text-xs
                                font-semibold
                                text-[var(--erp-arb-473b50)]
                                hover:bg-[var(--erp-panel-tone-f7f6f7)]
                              "
                            >

                              <Eye
                                size={14}
                              />

                              Detail

                            </button>

                            {isAdminPusat &&
                              waiting && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleApprove(
                                      opname
                                    )
                                  }
                                  disabled={
                                    approving ===
                                      opname.id ||
                                    deleting ===
                                      opname.id
                                  }
                                  className="
                                    inline-flex
                                    items-center
                                    gap-1.5
                                    rounded-lg
                                    bg-[var(--erp-tone-7a4e73)]
                                    px-3
                                    py-2
                                    text-xs
                                    font-semibold
                                    text-white
                                    hover:bg-[var(--erp-tone-6b4465)]
                                    disabled:opacity-50
                                  "
                                >

                                  {approving ===
                                  opname.id ? (
                                    <RefreshCw
                                      size={14}
                                      className="animate-spin"
                                    />
                                  ) : (
                                    <CheckCircle2
                                      size={14}
                                    />
                                  )}

                                  Approve

                                </button>
                              )}

                            {isAdminPusat && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleDelete(
                                    opname
                                  )
                                }
                                disabled={
                                  deleting ===
                                    opname.id ||
                                  approving ===
                                    opname.id
                                }
                                title={`Hapus Stock Opname - ${statusLabel(
                                  opname.status
                                )}`}
                                className="
                                  inline-flex
                                  items-center
                                  justify-center
                                  rounded-lg
                                  border
                                  border-[#F0CACA]
                                  bg-[#FFF7F7]
                                  p-2
                                  text-[#C84B4B]
                                  hover:bg-[#FDECEC]
                                  disabled:opacity-50
                                "
                              >

                                {deleting ===
                                opname.id ? (
                                  <RefreshCw
                                    size={14}
                                    className="animate-spin"
                                  />
                                ) : (
                                  <Trash2
                                    size={14}
                                  />
                                )}

                              </button>
                            )}

                          </div>

                        </td>

                      </tr>
                    );
                  }
                )

              )}

            </tbody>

          </table>

        </div>

      </div>

      {/* MODAL DETAIL */}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">

          <div className="max-h-[90vh] w-full max-w-6xl overflow-hidden rounded-2xl bg-card shadow-2xl">

            {/* HEADER */}

            <div className="flex items-center justify-between border-b border-[var(--erp-tone-e9e7ea)] px-6 py-5">

              <div className="flex items-center gap-3">

                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                  <ClipboardCheck
                    size={19}
                  />
                </div>

                <div>

                  <div className="flex items-center gap-2">

                    <h2 className="font-bold text-[var(--erp-arb-281d30)]">
                      {selected.code}
                    </h2>

                    <span
                      className={`
                        inline-flex
                        items-center
                        gap-1
                        rounded-full
                        px-2.5
                        py-1
                        text-[10px]
                        font-bold
                        ${typeClass(
                          selected.type
                        )}
                      `}
                    >

                      <CalendarDays
                        size={11}
                      />

                      {typeLabel(
                        selected.type
                      )}

                    </span>

                  </div>

                  <p className="text-xs text-gray-500">
                    {formatDate(
                      selected.date
                    )}
                  </p>

                </div>

              </div>

              <button
                type="button"
                onClick={() =>
                  setSelected(null)
                }
                className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X size={20} />
              </button>

            </div>

            {/* INFO */}

            <div className="border-b border-[var(--erp-tone-e9e7ea)] bg-[#FBFBFB] px-6 py-4">

              <div className="grid grid-cols-2 gap-4 md:grid-cols-6">

                <div>

                  <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                    Jenis
                  </p>

                  <div className="mt-1">

                    <span
                      className={`
                        inline-flex
                        items-center
                        gap-1.5
                        rounded-full
                        px-2.5
                        py-1
                        text-xs
                        font-semibold
                        ${typeClass(
                          selected.type
                        )}
                      `}
                    >

                      <CalendarDays
                        size={12}
                      />

                      {typeLabel(
                        selected.type
                      )}

                    </span>

                  </div>

                </div>

                <div>

                  <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                    Outlet
                  </p>

                  <p className="mt-1 text-sm font-semibold text-[var(--erp-arb-281d30)]">
                    {
                      selected
                        .outlet
                        ?.code
                    }
                  </p>

                  <p className="text-xs text-gray-400">
                    {
                      selected
                        .outlet
                        ?.name
                    }
                  </p>

                </div>

                <div>

                  <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                    Barang
                  </p>

                  <p className="mt-1 text-sm font-semibold text-[var(--erp-arb-281d30)]">
                    {formatNumber(
                      selected
                        .items
                        .length
                    )}
                  </p>

                </div>

                <div>

                  <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                    Sistem
                  </p>

                  <p className="mt-1 text-sm font-semibold text-[var(--erp-arb-281d30)]">
                    {formatNumber(
                      getTotalSystem(
                        selected
                      )
                    )}
                  </p>

                </div>

                <div>

                  <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                    Fisik
                  </p>

                  <p className="mt-1 text-sm font-semibold text-[var(--erp-arb-281d30)]">
                    {formatNumber(
                      getTotalPhysical(
                        selected
                      )
                    )}
                  </p>

                </div>

                <div>

                  <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                    Selisih
                  </p>

                  <p
                    className={`mt-1 text-sm font-bold ${
                      getTotalDifference(
                        selected
                      ) === 0
                        ? "text-[var(--erp-arb-574069)]"
                        : getTotalDifference(
                            selected
                          ) > 0
                        ? "text-[var(--erp-arb-574069)]"
                        : "text-[#C84B4B]"
                    }`}
                  >

                    {getTotalDifference(
                      selected
                    ) > 0
                      ? "+"
                      : ""}

                    {formatNumber(
                      getTotalDifference(
                        selected
                      )
                    )}

                  </p>

                </div>

              </div>

            </div>

            {/* DETAIL FILTER */}

            <div className="border-b border-[var(--erp-tone-e9e7ea)] bg-card px-6 py-4">

              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">

                <div>

                  <p className="text-sm font-bold text-[var(--erp-arb-281d30)]">
                    Detail Barang
                  </p>

                  <p className="mt-1 text-xs text-gray-400">
                    {`${filteredDetailItems.length} dari ${selected.items.length} barang ditampilkan`}
                  </p>

                </div>

                <div className="flex flex-col gap-2 md:flex-row">

                  <div className="relative min-w-[280px]">

                    <Search
                      size={16}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />

                    <input
                      value={
                        detailSearch
                      }
                      onChange={(e) =>
                        setDetailSearch(
                          e.target.value
                        )
                      }
                      placeholder="Cari kode, nama, kategori..."
                      className="w-full rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-[#FBFBFB] py-2.5 pl-9 pr-4 text-sm text-[var(--erp-arb-473b50)] outline-none focus:border-[var(--erp-tone-7a4e73)]"
                    />

                  </div>

                  <div className="relative min-w-[190px]">

                    <SlidersHorizontal
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--erp-legacy-7a4e73)]"
                    />

                    <select
                      value={
                        detailCategory
                      }
                      onChange={(e) =>
                        setDetailCategory(
                          e.target.value
                        )
                      }
                      className="w-full appearance-none rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-[#FBFBFB] py-2.5 pl-9 pr-8 text-sm text-[var(--erp-arb-473b50)] outline-none focus:border-[var(--erp-tone-7a4e73)]"
                    >

                      <option value="">
                        Semua Kategori
                      </option>

                      {detailCategories.map(
                        (
                          category,
                          index
                        ) => (
                          <option
                            key={getCategoryKey(
                              category,
                              index
                            )}
                            value={
                              category
                            }
                          >
                            {category}
                          </option>
                        )
                      )}

                    </select>

                  </div>

                </div>

              </div>

            </div>

            {/* DETAIL TABLE */}

            <div className="max-h-[50vh] overflow-auto">

              <table className="min-w-[1050px] w-full text-sm">

                <thead className="sticky top-0 bg-[var(--erp-panel-tone-f7f6f7)]">

                  <tr className="border-b border-[var(--erp-tone-e9e7ea)]">

                    <th className="px-5 py-3 text-left font-semibold text-[var(--erp-arb-473b50)]">
                      Kode
                    </th>

                    <th className="px-5 py-3 text-left font-semibold text-[var(--erp-arb-473b50)]">
                      Barang
                    </th>

                    <th className="px-5 py-3 text-left font-semibold text-[var(--erp-arb-473b50)]">
                      Kategori
                    </th>

                    <th className="px-5 py-3 text-center font-semibold text-[var(--erp-arb-473b50)]">
                      Satuan
                    </th>

                    <th className="px-5 py-3 text-right font-semibold text-[var(--erp-arb-473b50)]">
                      Sistem
                    </th>

                    <th className="px-5 py-3 text-right font-semibold text-[var(--erp-arb-473b50)]">
                      Fisik
                    </th>

                    <th className="px-5 py-3 text-right font-semibold text-[var(--erp-arb-473b50)]">
                      Selisih
                    </th>

                    <th className="px-5 py-3 text-left font-semibold text-[var(--erp-arb-473b50)]">
                      Catatan
                    </th>

                  </tr>

                </thead>

                <tbody>

                  {filteredDetailItems.map(
                    (
                      item,
                      index
                    ) => {

                      const difference =
                        Number(
                          item.difference ||
                            0
                        );

                      const detailKey =
                        getDetailRowKey(
                          selected.id,
                          item,
                          index
                        );

                      const editKey =
                        getEditItemKey(
                          item,
                          index
                        );

                      return (
                        <tr
                          key={
                            detailKey
                          }
                          className="border-b border-[var(--erp-tone-f0eef1)]"
                        >

                          <td className="px-5 py-3">

                            <span className="font-semibold text-[var(--erp-arb-473b50)]">
                              {
                                item
                                  .barang
                                  ?.code
                              }
                            </span>

                          </td>

                          <td className="px-5 py-3">

                            <span className="font-semibold text-[var(--erp-arb-281d30)]">
                              {
                                item
                                  .barang
                                  ?.name
                              }
                            </span>

                            {item.id !==
                              null &&
                              item.id <
                                0 &&
                              isWaitingApproval(
                                selected
                              ) && (
                                <span className="ml-2 inline-flex rounded-full bg-[var(--erp-panel-tone-efedf0)] px-2 py-0.5 text-[9px] font-bold text-[var(--erp-legacy-7a4e73)]">
                                  MASTER BARU
                                </span>
                              )}

                          </td>

                          <td className="px-5 py-3 text-left text-gray-500">
                            {item.barang
                              ?.category ||
                              "-"}
                          </td>

                          <td className="px-5 py-3 text-center text-gray-500">
                            {
                              item
                                .barang
                                ?.unit
                            }
                          </td>

                          <td className="px-5 py-3 text-right">
                            {formatNumber(
                              item.systemQty
                            )}
                          </td>

                          <td className="px-5 py-3 text-right font-semibold">

                            {editing &&
                            canEditOpname(
                              selected
                            ) ? (
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={
                                  editItems[
                                    editKey
                                  ]
                                    ?.physicalQty ??
                                  String(
                                    item.physicalQty ??
                                      0
                                  )
                                }
                                onChange={(
                                  e
                                ) =>
                                  updateEditItem(
                                    editKey,
                                    "physicalQty",
                                    e.target
                                      .value
                                  )
                                }
                                className="w-28 rounded-lg border border-[#BFD6CC] bg-card px-3 py-2 text-right text-sm font-semibold text-[var(--erp-arb-281d30)] outline-none focus:border-[var(--erp-tone-7a4e73)] focus:ring-2 focus:ring-[var(--erp-tone-7a4e73)]/10"
                              />
                            ) : (
                              formatNumber(
                                item.physicalQty
                              )
                            )}

                          </td>

                          <td className="px-5 py-3 text-right">

                            <span
                              className={`font-bold ${
                                difference >
                                0
                                  ? "text-[var(--erp-arb-574069)]"
                                  : difference <
                                    0
                                  ? "text-[#C84B4B]"
                                  : "text-gray-400"
                              }`}
                            >

                              {difference >
                              0
                                ? "+"
                                : ""}

                              {formatNumber(
                                difference
                              )}

                            </span>

                          </td>

                          <td className="px-5 py-3 text-gray-500">

                            {editing &&
                            canEditOpname(
                              selected
                            ) ? (
                              <input
                                type="text"
                                value={
                                  editItems[
                                    editKey
                                  ]?.note ??
                                  item.note ??
                                  ""
                                }
                                onChange={(
                                  e
                                ) =>
                                  updateEditItem(
                                    editKey,
                                    "note",
                                    e.target
                                      .value
                                  )
                                }
                                placeholder="Catatan"
                                className="min-w-[180px] rounded-lg border border-[#BFD6CC] bg-card px-3 py-2 text-sm text-[var(--erp-arb-473b50)] outline-none focus:border-[var(--erp-tone-7a4e73)] focus:ring-2 focus:ring-[var(--erp-tone-7a4e73)]/10"
                              />
                            ) : (
                              item.note ||
                              "-"
                            )}

                          </td>

                        </tr>
                      );
                    }
                  )}

                </tbody>

              </table>

            </div>

            {/* FOOTER */}

            <div className="flex flex-col gap-3 border-t border-[var(--erp-tone-e9e7ea)] bg-[#FBFBFB] px-6 py-4 md:flex-row md:items-center md:justify-between">

              <div className="flex items-center gap-2 text-xs text-gray-500">

                <UserCheck
                  size={15}
                  className="text-[var(--erp-legacy-7a4e73)]"
                />

                Status:

                <span
                  className={`
                    rounded-full
                    px-2.5
                    py-1
                    font-semibold
                    ${statusClass(
                      selected.status
                    )}
                  `}
                >
                  {statusLabel(
                    selected.status
                  )}
                </span>

              </div>

              <div className="flex items-center gap-2 flex-wrap">

                <button
                  type="button"
                  onClick={() => copyWhatsAppReview(selected)}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#BFD6CC] bg-[var(--erp-panel-tone-f6f4f7)] px-4 py-2.5 text-sm font-semibold text-[var(--erp-arb-523e62)] hover:bg-[var(--erp-panel-tone-eceaee)]"
                >
                  {copiedOpnameId === selected.id ? <Check size={16} /> : <Copy size={16} />}
                  {copiedOpnameId === selected.id ? "Pesan Tersalin" : "Salin Pesan WhatsApp"}
                </button>

                {/* PDF */}

                <button
                  type="button"
                  onClick={() =>
                    printDetailPdf(
                      selected
                    )
                  }
                  disabled={
                    pdfGenerating
                  }
                  className="
                    inline-flex items-center gap-2 rounded-xl
                    border border-[#BFD6CC] bg-card px-4 py-2.5
                    text-sm font-semibold text-[var(--erp-arb-473b50)]
                    hover:bg-[var(--erp-panel-tone-f7f6f7)] disabled:opacity-50
                  "
                >

                  {pdfGenerating ? (
                    <RefreshCw
                      size={16}
                      className="animate-spin"
                    />
                  ) : (
                    <FileDown
                      size={16}
                    />
                  )}

                  {pdfGenerating
                    ? "Menyiapkan..."
                    : "PDF Detail"}

                </button>

                {/* TUTUP */}

                <button
                  type="button"
                  onClick={() =>
                    setSelected(
                      null
                    )
                  }
                  className="
                    rounded-xl
                    border
                    border-[var(--erp-tone-ddd9e1)]
                    bg-card
                    px-4
                    py-2.5
                    text-sm
                    font-semibold
                    text-[var(--erp-arb-473b50)]
                    hover:bg-[var(--erp-panel-tone-f7f6f7)]
                  "
                >
                  Tutup
                </button>

                {/* EDIT */}

                {canEditOpname(
                  selected
                ) &&
                  !editing && (
                    <button
                      type="button"
                      onClick={() =>
                        startEdit(
                          selected
                        )
                      }
                      disabled={
                        savingEdit ||
                        approving ===
                          selected.id ||
                        deleting ===
                          selected.id
                      }
                      className="
                        inline-flex items-center gap-2 rounded-xl border
                        border-[#BFD6CC] bg-[var(--erp-panel-tone-efedf0)] px-4 py-2.5
                        text-sm font-semibold text-[var(--erp-legacy-7a4e73)]
                        hover:bg-[var(--erp-panel-tone-e5e2e8)] disabled:opacity-50
                      "
                    >
                      <Pencil
                        size={16}
                      />

                      Edit Stock Opname
                    </button>
                  )}

                {/* SAVE / CANCEL */}

                {canEditOpname(
                  selected
                ) &&
                  editing && (
                    <>
                      <button
                        type="button"
                        onClick={
                          cancelEdit
                        }
                        disabled={
                          savingEdit
                        }
                        className="
                          rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card px-4 py-2.5
                          text-sm font-semibold text-[var(--erp-arb-473b50)]
                          hover:bg-[var(--erp-panel-tone-f7f6f7)] disabled:opacity-50
                        "
                      >
                        Batal
                      </button>

                      <button
                        type="button"
                        onClick={
                          handleSaveEdit
                        }
                        disabled={
                          savingEdit
                        }
                        className="
                          inline-flex items-center gap-2 rounded-xl bg-[var(--erp-tone-7a4e73)]
                          px-5 py-2.5 text-sm font-semibold text-white
                          hover:bg-[var(--erp-tone-6b4465)] disabled:opacity-50
                        "
                      >

                        {savingEdit ? (
                          <RefreshCw
                            size={16}
                            className="animate-spin"
                          />
                        ) : (
                          <Save
                            size={16}
                          />
                        )}

                        {savingEdit
                          ? "Menyimpan..."
                          : "Simpan Perubahan"}

                      </button>
                    </>
                  )}

                {/* APPROVE */}

                {!editing &&
                  isAdminPusat &&
                  String(
                    selected.status
                  ).toUpperCase() ===
                    "COUNTING" && (
                    <button
                      type="button"
                      onClick={() =>
                        handleApprove(
                          selected
                        )
                      }
                      disabled={
                        approving ===
                          selected.id ||
                        deleting ===
                          selected.id
                      }
                      className="
                        inline-flex
                        items-center
                        gap-2
                        rounded-xl
                        bg-[var(--erp-tone-7a4e73)]
                        px-5
                        py-2.5
                        text-sm
                        font-semibold
                        text-white
                        hover:bg-[var(--erp-tone-6b4465)]
                        disabled:opacity-50
                      "
                    >

                      {approving ===
                      selected.id ? (
                        <RefreshCw
                          size={16}
                          className="animate-spin"
                        />
                      ) : (
                        <CheckCircle2
                          size={16}
                        />
                      )}

                      Approve

                    </button>
                  )}

                {/* DELETE */}

                {!editing &&
                  isAdminPusat && (
                    <button
                      type="button"
                      onClick={() =>
                        handleDelete(
                          selected
                        )
                      }
                      disabled={
                        deleting ===
                          selected.id ||
                        approving ===
                          selected.id
                      }
                      className="
                        inline-flex
                        items-center
                        gap-2
                        rounded-xl
                        border
                        border-[#F0CACA]
                        bg-[#FFF7F7]
                        px-4
                        py-2.5
                        text-sm
                        font-semibold
                        text-[#C84B4B]
                        hover:bg-[#FDECEC]
                        disabled:opacity-50
                      "
                    >

                      {deleting ===
                      selected.id ? (
                        <RefreshCw
                          size={16}
                          className="animate-spin"
                        />
                      ) : (
                        <Trash2
                          size={16}
                        />
                      )}

                      Hapus

                    </button>
                  )}

              </div>

            </div>

          </div>

        </div>
      )}

    </div>
  );
}