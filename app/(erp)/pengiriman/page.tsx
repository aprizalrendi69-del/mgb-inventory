"use client";

import { useEffect, useMemo, useState } from "react";
import {
  PackageCheck,
  RefreshCw,
  Truck,
  Users,
  Boxes,
  Pencil,
  Trash2,
  Send,
  Search,
  ChevronRight,
  CalendarDays,
  FileText,
  ArrowUpRight,
  Activity,
  CheckCircle2,
  Clock3,
  Filter,
  Sparkles,
  X,
  ShieldCheck,
  ArrowRight,
  Loader2,
  AlertTriangle,
  Package,
  Database,
  Layers3,
} from "lucide-react";

type Customer = {
  id: number;
  code: string;
  name: string;
  address?: string | null;
  city?: string | null;
  phone?: string | null;
  email?: string | null;
  contactPerson?: string | null;
};

type DeliveryOrder = {
  id: number;
  number?: string | null;
  deliveryDate?: string | null;
  status?: string | null;

  customerId?: number | null;

  customer?: Customer | null;

  outlet?: {
    id?: number;
    code?: string | null;
    name?: string | null;
  } | null;

  deliveryRequest?: {
    id?: number;
    number?: string | null;
    customerId?: number | null;
    customer?: Customer | null;
  } | null;

  totalQty?: number | null;

  [key: string]: any;
};

export default function PengirimanPage() {
  const now = new Date();

  // =========================================================
  // CURRENT MONTH / YEAR
  // =========================================================

  const CURRENT_YEAR = now.getFullYear();
  const CURRENT_MONTH = now.getMonth() + 1;

  const CURRENT_MONTH_KEY =
    `${CURRENT_YEAR}-${String(CURRENT_MONTH).padStart(2, "0")}`;

  // =========================================================
  // DATA
  // =========================================================

  const [delivery, setDelivery] =
    useState<DeliveryOrder[]>([]);

  const [customers, setCustomers] =
    useState<Customer[]>([]);

  const [loading, setLoading] =
    useState(false);

  // =========================================================
  // BASIC FILTER
  // =========================================================

  const [search, setSearch] =
    useState("");

  const [statusFilter, setStatusFilter] =
    useState("");

  // =========================================================
  // PERIOD FILTER
  //
  // Default:
  // Oktober 2026 / bulan berjalan
  //
  // monthFilter:
  // ""      = Custom
  // YYYY-MM = bulan tertentu
  // =========================================================

  const [monthFilter, setMonthFilter] =
    useState(CURRENT_MONTH_KEY);

  const [customStartDate, setCustomStartDate] =
    useState("");

  const [customEndDate, setCustomEndDate] =
    useState("");

  // =========================================================
  // PROCESSING
  // =========================================================

  const [processingId, setProcessingId] =
    useState<number | null>(null);

  const [deletingId, setDeletingId] =
    useState<number | null>(null);

  // =========================================================
  // RELEASE MODAL
  // =========================================================

  const [releaseTarget, setReleaseTarget] =
    useState<DeliveryOrder | null>(null);

  // =========================================================
  // MONTH OPTIONS
  // =========================================================

  const monthOptions = useMemo(() => {
    return Array.from(
      { length: 12 },
      (_, index) => {
        const month = index + 1;

        const value =
          `${CURRENT_YEAR}-${String(month).padStart(2, "0")}`;

        const label = new Date(
          CURRENT_YEAR,
          index,
          1
        ).toLocaleDateString("id-ID", {
          month: "long",
          year: "numeric",
        });

        return {
          value,
          label,
        };
      }
    );
  }, [CURRENT_YEAR]);

  // =========================================================
  // MONTH RANGE
  // =========================================================

  const getMonthRange = (monthKey: string) => {
    if (!monthKey) {
      return {
        start: "",
        end: "",
      };
    }

    const parts = monthKey.split("-");

    if (parts.length !== 2) {
      return {
        start: "",
        end: "",
      };
    }

    const year = Number(parts[0]);
    const month = Number(parts[1]);

    if (
      !Number.isFinite(year) ||
      !Number.isFinite(month) ||
      month < 1 ||
      month > 12
    ) {
      return {
        start: "",
        end: "",
      };
    }

    const start =
      `${year}-${String(month).padStart(2, "0")}-01`;

    const lastDay =
      new Date(year, month, 0).getDate();

    const end =
      `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

    return {
      start,
      end,
    };
  };

  // =========================================================
  // ACTIVE DATE RANGE
  // =========================================================

  const activeDateRange = useMemo(() => {
    if (monthFilter) {
      return getMonthRange(monthFilter);
    }

    return {
      start: customStartDate,
      end: customEndDate,
    };
  }, [
    monthFilter,
    customStartDate,
    customEndDate,
  ]);

  // =========================================================
  // LOAD
  // =========================================================

  useEffect(() => {
    loadData();
  }, []);

  // =========================================================
  // LOAD DATA
  // =========================================================

  async function loadData() {
    try {
      setLoading(true);

      const [
        deliveryRes,
        customerRes,
      ] = await Promise.all([
        fetch("/api/delivery-order", {
          cache: "no-store",
        }),

        fetch("/api/master/customer", {
          cache: "no-store",
        }),
      ]);

      // =======================================================
      // DELIVERY
      // =======================================================

      const deliveryText =
        await deliveryRes.text();

      let deliveryJson: any = {};

      try {
        deliveryJson = deliveryText
          ? JSON.parse(deliveryText)
          : {};
      } catch {
        console.error(
          "LOAD DELIVERY ORDER INVALID JSON:",
          deliveryText
        );
      }

      const deliveryData =
        Array.isArray(deliveryJson?.data)
          ? deliveryJson.data
          : [];

      setDelivery(deliveryData);

      // =======================================================
      // CUSTOMER
      // =======================================================

      const customerText =
        await customerRes.text();

      let customerJson: any = {};

      try {
        customerJson = customerText
          ? JSON.parse(customerText)
          : {};
      } catch {
        console.error(
          "LOAD CUSTOMER INVALID JSON:",
          customerText
        );
      }

      const customerData =
        Array.isArray(customerJson?.data)
          ? customerJson.data
          : [];

      setCustomers(customerData);

      // =======================================================
      // DEBUG
      // =======================================================

      console.log(
        "DELIVERY ORDER DATA:",
        deliveryData
      );

      console.log(
        "CUSTOMER MASTER DATA:",
        customerData
      );
    } catch (error) {
      console.error(
        "LOAD DELIVERY ORDER ERROR:",
        error
      );

      setDelivery([]);
      setCustomers([]);
    } finally {
      setLoading(false);
    }
  }

  // =========================================================
  // CUSTOMER RESOLVER
  // =========================================================

  function getCustomer(
    item: DeliveryOrder | null | undefined
  ): Customer | null {
    if (!item) return null;

    if (
      item.customer &&
      (
        item.customer.id ||
        item.customer.name ||
        item.customer.code
      )
    ) {
      return item.customer;
    }

    if (
      item.deliveryRequest?.customer &&
      (
        item.deliveryRequest.customer.id ||
        item.deliveryRequest.customer.name ||
        item.deliveryRequest.customer.code
      )
    ) {
      return item.deliveryRequest.customer;
    }

    const customerId =
      item.customerId ??
      item.deliveryRequest?.customerId ??
      null;

    if (!customerId) {
      return null;
    }

    const found = customers.find(
      (customer) =>
        Number(customer.id) ===
        Number(customerId)
    );

    return found || null;
  }

  // =========================================================
  // CUSTOMER NAME
  // =========================================================

  function getCustomerName(
    item: DeliveryOrder | null | undefined
  ) {
    const customer = getCustomer(item);

    return customer?.name || "-";
  }

  // =========================================================
  // CUSTOMER CODE
  // =========================================================

  function getCustomerCode(
    item: DeliveryOrder | null | undefined
  ) {
    const customer = getCustomer(item);

    return customer?.code || "";
  }

  // =========================================================
  // CUSTOMER ID
  // =========================================================

  function getCustomerId(
    item: DeliveryOrder | null | undefined
  ) {
    if (!item) return null;

    return (
      item.customerId ??
      item.deliveryRequest?.customerId ??
      getCustomer(item)?.id ??
      null
    );
  }

  // =========================================================
  // DATE KEY
  //
  // Normalisasi deliveryDate menjadi YYYY-MM-DD
  // agar filter periode tidak terpengaruh timezone.
  // =========================================================

  function getDateKey(value: any): string {
    if (!value) return "";

    const raw = String(value);

    // Jika API sudah mengirim YYYY-MM-DD atau ISO
    // yang diawali tanggal tersebut, gunakan langsung.
    const directMatch =
      raw.match(/^(\d{4}-\d{2}-\d{2})/);

    if (directMatch?.[1]) {
      return directMatch[1];
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "";
    }

    const year =
      date.getFullYear();

    const month =
      String(
        date.getMonth() + 1
      ).padStart(2, "0");

    const day =
      String(
        date.getDate()
      ).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  // =========================================================
  // RESET FILTER
  //
  // Kembali ke bulan berjalan.
  // =========================================================

  function resetFilters() {
    setSearch("");
    setStatusFilter("");

    setMonthFilter(
      CURRENT_MONTH_KEY
    );

    setCustomStartDate("");
    setCustomEndDate("");
  }

  // =========================================================
  // MONTH CHANGE
  // =========================================================

  function handleMonthChange(
    value: string
  ) {
    if (value === "") {
      // Periode Custom
      setMonthFilter("");

      return;
    }

    setMonthFilter(value);

    // Saat pindah ke bulan tertentu,
    // custom range tidak lagi digunakan.
    setCustomStartDate("");
    setCustomEndDate("");
  }

  // =========================================================
  // CUSTOM START
  // =========================================================

  function handleCustomStartChange(
    value: string
  ) {
    setMonthFilter("");
    setCustomStartDate(value);
  }

  // =========================================================
  // CUSTOM END
  // =========================================================

  function handleCustomEndChange(
    value: string
  ) {
    setMonthFilter("");
    setCustomEndDate(value);
  }

  // =========================================================
  // OPEN RELEASE MODAL
  // =========================================================

  function openReleaseModal(id: number) {
    const target = delivery.find(
      (item) => item.id === id
    );

    if (!target) return;

    if (target.status !== "DRAFT") {
      alert(
        "Delivery Order ini sudah RELEASED."
      );

      return;
    }

    setReleaseTarget(target);
  }

  // =========================================================
  // RELEASE DELIVERY
  // =========================================================

  async function approve(id: number) {
    const target = delivery.find(
      (item) => item.id === id
    );

    if (!target) return;

    if (target.status !== "DRAFT") {
      alert(
        "Delivery Order ini sudah RELEASED."
      );

      return;
    }

    try {
      setProcessingId(id);
      setLoading(true);

      const res = await fetch(
        `/api/delivery-order/${id}/approve`,
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json",
          },
        }
      );

      const text = await res.text();

      let json: any = {};

      try {
        json = text
          ? JSON.parse(text)
          : {};
      } catch {
        console.error(
          "RELEASE DELIVERY INVALID JSON:",
          text
        );
      }

      if (!res.ok) {
        alert(
          json.message ||
            `Gagal release Delivery Order (${res.status})`
        );

        return;
      }

      if (json.success) {
        setReleaseTarget(null);

        alert(
          json.message ||
            "Delivery Order berhasil di-release."
        );

        await loadData();
      } else {
        alert(
          json.message ||
            "Gagal release Delivery Order."
        );
      }
    } catch (error) {
      console.error(
        "APPROVE DELIVERY ERROR:",
        error
      );

      alert(
        "Terjadi kesalahan saat release Delivery Order."
      );
    } finally {
      setProcessingId(null);
      setLoading(false);
    }
  }

  // =========================================================
  // EDIT
  // =========================================================

  function editDelivery(id: number) {
    window.location.href =
      `/barang-keluar/${id}`;
  }

  // =========================================================
  // DELETE
  // =========================================================

  async function deleteDelivery(id: number) {
    const target = delivery.find(
      (item) => item.id === id
    );

    if (!target) return;

    if (target.status !== "DRAFT") {
      alert(
        "Delivery Order yang sudah RELEASED tidak dapat dihapus."
      );

      return;
    }

    const confirmed = confirm(
      `Hapus Delivery Order ${target.number}?\n\n` +
        `Data draft dan detail barang akan dihapus.\n` +
        `Stock tidak berubah karena dokumen masih DRAFT.`
    );

    if (!confirmed) return;

    try {
      setDeletingId(id);
      setLoading(true);

      const res = await fetch(
        `/api/barang-keluar/${id}`,
        {
          method: "DELETE",
        }
      );

      const text = await res.text();

      let json: any = {};

      try {
        json = text
          ? JSON.parse(text)
          : {};
      } catch {
        console.error(
          "DELETE DELIVERY INVALID JSON:",
          text
        );
      }

      if (!res.ok) {
        alert(
          json.message ||
            `Gagal menghapus Delivery Order (${res.status})`
        );

        return;
      }

      if (json.success) {
        alert(
          json.message ||
            "Delivery Order berhasil dihapus."
        );

        await loadData();
      } else {
        alert(
          json.message ||
            "Gagal menghapus Delivery Order."
        );
      }
    } catch (error) {
      console.error(
        "DELETE DELIVERY ERROR:",
        error
      );

      alert(
        "Terjadi kesalahan saat menghapus Delivery Order."
      );
    } finally {
      setDeletingId(null);
      setLoading(false);
    }
  }

  // =========================================================
  // FORMAT DATE
  // =========================================================

  function formatDate(value: any) {
    if (!value) return "-";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "-";
    }

    return date.toLocaleDateString(
      "id-ID",
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }
    );
  }

  // =========================================================
  // FORMAT NUMBER
  // =========================================================

  function formatNumber(value: any) {
    return Number(
      value || 0
    ).toLocaleString("id-ID");
  }

  // =========================================================
  // STATUS
  // =========================================================

  function StatusBadge({
    status,
  }: {
    status: string;
  }) {
    const normalized =
      String(status || "")
        .toUpperCase();

    const isReleased =
      normalized === "RELEASED";

    const isDraft =
      normalized === "DRAFT";

    const isCompleted =
      [
        "DELIVERED",
        "RECEIVED",
        "SELESAI",
      ].includes(normalized);

    return (
      <span
        className={`
          inline-flex
          items-center
          gap-2
          rounded-full
          border
          px-3
          py-1.5
          text-[9px]
          font-extrabold
          uppercase
          tracking-[0.12em]
          ${
            isReleased
              ? "border-[var(--erp-tone-d4ced9)] bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-arb-704469)]"
              : isDraft
              ? "border-[#EEDBAA] bg-[#FFF8E8] text-[#A46A00]"
              : isCompleted
              ? "border-blue-100 bg-blue-50 text-blue-700"
              : "border-slate-200 bg-slate-50 text-slate-600"
          }
        `}
      >
        <span
          className={`
            h-1.5
            w-1.5
            rounded-full
            ${
              isReleased
                ? "bg-[var(--erp-tone-7a4e73)]"
                : isDraft
                ? "bg-amber-500"
                : isCompleted
                ? "bg-blue-500"
                : "bg-slate-400"
            }
          `}
        />

        {status || "UNKNOWN"}
      </span>
    );
  }

  // =========================================================
  // FILTER
  //
  // Search + Status + deliveryDate
  // =========================================================

  const filteredDelivery = useMemo(() => {
    const startDate =
      activeDateRange.start;

    const endDate =
      activeDateRange.end;

    return delivery.filter((item) => {
      const keyword =
        search.trim().toLowerCase();

      const customerName =
        getCustomerName(item)
          .toLowerCase();

      const customerCode =
        getCustomerCode(item)
          .toLowerCase();

      const matchesSearch =
        !keyword ||
        String(item.number || "")
          .toLowerCase()
          .includes(keyword) ||
        customerName.includes(keyword) ||
        customerCode.includes(keyword);

      const matchesStatus =
        !statusFilter ||
        item.status === statusFilter;

      // -------------------------------------------------------
      // DATE FILTER
      // -------------------------------------------------------

      const deliveryDate =
        getDateKey(
          item.deliveryDate
        );

      let matchesDate = true;

      if (startDate) {
        matchesDate =
          matchesDate &&
          deliveryDate >= startDate;
      }

      if (endDate) {
        matchesDate =
          matchesDate &&
          deliveryDate <= endDate;
      }

      return (
        matchesSearch &&
        matchesStatus &&
        matchesDate
      );
    });
  }, [
    delivery,
    search,
    statusFilter,
    customers,
    activeDateRange.start,
    activeDateRange.end,
  ]);

  // =========================================================
  // SUMMARY
  //
  // Summary mengikuti filter aktif.
  // =========================================================

  const totalDelivery =
    filteredDelivery.length;

  const totalDraft =
    filteredDelivery.filter(
      (item) =>
        item.status === "DRAFT"
    ).length;

  const totalReleased =
    filteredDelivery.filter(
      (item) =>
        item.status === "RELEASED"
    ).length;

  const totalQty =
    filteredDelivery.reduce(
      (total, item) =>
        total +
        Number(
          item.totalQty || 0
        ),
      0
    );

  const releaseRate =
    totalDelivery > 0
      ? Math.round(
          (totalReleased /
            totalDelivery) *
            100
        )
      : 0;

  // =========================================================
  // PERIOD LABEL
  // =========================================================

  const periodLabel = useMemo(() => {
    if (monthFilter) {
      const found =
        monthOptions.find(
          (item) =>
            item.value === monthFilter
        );

      return found?.label ||
        "Bulan Berjalan";
    }

    if (
      customStartDate &&
      customEndDate
    ) {
      return "Periode Custom";
    }

    if (customStartDate) {
      return "Custom • Mulai";
    }

    if (customEndDate) {
      return "Custom • Sampai";
    }

    return "Periode Custom";
  }, [
    monthFilter,
    monthOptions,
    customStartDate,
    customEndDate,
  ]);

  // =========================================================
  // RENDER
  // =========================================================

  return (
    <div className="min-h-screen bg-[var(--erp-panel-tone-f7f6f7)] text-[var(--erp-arb-281d30)]">
      {/* =====================================================
          BACKGROUND DECORATION
      ===================================================== */}

      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[420px] w-[420px] rounded-full bg-[var(--erp-panel-tone-e5e2e8)]/50 blur-3xl" />

        <div className="absolute -right-40 top-[25%] h-[360px] w-[360px] rounded-full bg-[var(--erp-panel-tone-efedf0)]/70 blur-3xl" />

        <div className="absolute bottom-[-180px] left-[35%] h-[400px] w-[400px] rounded-full bg-white/80 blur-3xl" />
      </div>

      <div className="mx-auto max-w-[1600px] px-4 py-5 md:px-7 md:py-7 xl:px-9">
        {/* ===================================================
            HERO HEADER
        =================================================== */}

        <div className="relative mb-7 overflow-hidden rounded-[26px] border border-[var(--erp-tone-e0dce4)] bg-card shadow-[0_18px_55px_rgba(34,74,61,0.08)]">
          <div className="absolute inset-0 bg-gradient-to-br from-[var(--erp-tone-faf9fb)] via-white to-[var(--erp-tone-f2f0f4)]" />

          <div className="absolute -right-20 -top-28 h-72 w-72 rounded-full bg-[var(--erp-panel-tone-e4e1e7)]/50 blur-2xl" />

          <div className="absolute -bottom-28 left-[35%] h-60 w-60 rounded-full bg-[var(--erp-panel-tone-f4f3f5)] blur-2xl" />

          <div className="relative px-5 py-6 md:px-7 md:py-7">
            <div className="flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
              <div>
                <div className="mb-4 flex items-center gap-2 text-[9px] font-extrabold uppercase tracking-[0.22em] text-[#81948D]">
                  <span>Logistics</span>

                  <ChevronRight size={11} />

                  <span className="text-[var(--erp-legacy-7a4e73)]">
                    Outbound
                  </span>

                  <ChevronRight size={11} />

                  <span className="text-[var(--erp-arb-3a2d45)]">
                    Delivery
                  </span>
                </div>

                <div className="flex items-center gap-4">
                  <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--erp-tone-7a4e73)] to-[var(--erp-tone-493956)] text-white shadow-[0_10px_24px_rgba(73,127,112,0.24)]">
                    <Truck
                      size={25}
                      strokeWidth={1.8}
                    />

                    <div className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-[var(--erp-tone-281d30)]">
                      <ArrowUpRight
                        size={10}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-[27px] font-black tracking-[-0.035em] text-[var(--erp-arb-281d30)] md:text-[32px]">
                        Delivery Order
                      </h1>

                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--erp-tone-dfdbe2)] bg-card px-2.5 py-1 text-[8px] font-extrabold uppercase tracking-[0.14em] text-[var(--erp-arb-7d677a)] shadow-sm">
                        <Sparkles
                          size={10}
                        />

                        Logistics
                      </span>
                    </div>

                    <p className="mt-1.5 max-w-2xl text-[12px] leading-5 text-[#7B8B85] md:text-sm">
                      Kelola dokumen pengiriman,
                      release stock, dan monitoring
                      proses outbound secara terpusat.
                    </p>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--erp-tone-e3e0e6)] bg-white/90 px-3 py-2 shadow-sm">
                    <Activity
                      size={13}
                      className="text-[var(--erp-legacy-7a4e73)]"
                    />

                    <span className="text-[9px] font-bold uppercase tracking-wide text-[#73857E]">
                      Release Rate
                    </span>

                    <span className="text-[10px] font-black text-[var(--erp-arb-493956)]">
                      {releaseRate}%
                    </span>
                  </div>

                  <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--erp-tone-e3e0e6)] bg-white/90 px-3 py-2 shadow-sm">
                    <ShieldCheck
                      size={13}
                      className="text-[var(--erp-legacy-7a4e73)]"
                    />

                    <span className="text-[9px] font-bold uppercase tracking-wide text-[#73857E]">
                      Stock Control
                    </span>

                    <span className="text-[10px] font-black text-[var(--erp-arb-493956)]">
                      Active
                    </span>
                  </div>

                  <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--erp-tone-e3e0e6)] bg-white/90 px-3 py-2 shadow-sm">
                    <CalendarDays
                      size={13}
                      className="text-[var(--erp-legacy-7a4e73)]"
                    />

                    <span className="text-[9px] font-bold uppercase tracking-wide text-[#73857E]">
                      Periode
                    </span>

                    <span className="text-[10px] font-black text-[var(--erp-arb-493956)]">
                      {periodLabel}
                    </span>
                  </div>
                </div>
              </div>

              {/* HEADER ACTION */}

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={loadData}
                  disabled={loading}
                  className="
                    group
                    inline-flex
                    h-11
                    items-center
                    justify-center
                    gap-2
                    rounded-xl
                    border
                    border-[var(--erp-tone-dedae1)]
                    bg-card
                    px-4
                    text-[11px]
                    font-extrabold
                    text-[var(--erp-arb-473b50)]
                    shadow-[0_5px_18px_rgba(30,68,56,0.06)]
                    transition-all
                    hover:-translate-y-0.5
                    hover:border-[#AFCBC0]
                    hover:bg-[var(--erp-panel-tone-faf9fa)]
                    disabled:cursor-not-allowed
                    disabled:opacity-50
                  "
                >
                  <RefreshCw
                    size={15}
                    className={
                      loading
                        ? "animate-spin"
                        : "transition-transform group-hover:rotate-45"
                    }
                  />

                  Refresh Data
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ===================================================
            SUMMARY CARDS
        =================================================== */}

        <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {/* TOTAL */}

          <div className="group relative overflow-hidden rounded-[22px] border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-[0_7px_25px_rgba(35,72,61,0.055)] transition-all hover:-translate-y-1 hover:shadow-[0_16px_35px_rgba(35,72,61,0.10)]">
            <div className="absolute -right-12 -top-12 h-32 w-32 rounded-full bg-[var(--erp-panel-tone-efedf0)]" />

            <div className="relative">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[9px] font-extrabold uppercase tracking-[0.17em] text-[#8A9A94]">
                    Total Delivery
                  </p>

                  <p className="mt-2 text-[30px] font-black tracking-[-0.04em] text-[var(--erp-arb-281d30)]">
                    {totalDelivery.toLocaleString(
                      "id-ID"
                    )}
                  </p>
                </div>

                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                  <Truck size={20} />
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--erp-panel-tone-f1eff2)]">
                  <div
                    className="h-full rounded-full bg-[var(--erp-tone-7a4e73)]"
                    style={{
                      width:
                        totalDelivery > 0
                          ? "100%"
                          : "0%",
                    }}
                  />
                </div>

                <span className="text-[9px] font-bold text-[#8B9B95]">
                  Filtered
                </span>
              </div>
            </div>
          </div>

          {/* DRAFT */}

          <div className="group relative overflow-hidden rounded-[22px] border border-[#EDE4CD] bg-card p-5 shadow-[0_7px_25px_rgba(35,72,61,0.055)] transition-all hover:-translate-y-1 hover:shadow-[0_16px_35px_rgba(35,72,61,0.10)]">
            <div className="absolute -right-12 -top-12 h-32 w-32 rounded-full bg-[#FFF7E5]" />

            <div className="relative">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[9px] font-extrabold uppercase tracking-[0.17em] text-[#8A9A94]">
                    Draft
                  </p>

                  <p className="mt-2 text-[30px] font-black tracking-[-0.04em] text-amber-600">
                    {totalDraft.toLocaleString(
                      "id-ID"
                    )}
                  </p>
                </div>

                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FFF7E5] text-amber-600">
                  <Clock3 size={20} />
                </div>
              </div>

              <p className="mt-4 text-[10px] font-medium text-[#9AA7A3]">
                Menunggu proses release
              </p>
            </div>
          </div>

          {/* RELEASED */}

          <div className="group relative overflow-hidden rounded-[22px] border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-[0_7px_25px_rgba(35,72,61,0.055)] transition-all hover:-translate-y-1 hover:shadow-[0_16px_35px_rgba(35,72,61,0.10)]">
            <div className="absolute -right-12 -top-12 h-32 w-32 rounded-full bg-[var(--erp-panel-tone-efedf0)]" />

            <div className="relative">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[9px] font-extrabold uppercase tracking-[0.17em] text-[#8A9A94]">
                    Released
                  </p>

                  <p className="mt-2 text-[30px] font-black tracking-[-0.04em] text-[var(--erp-legacy-7a4e73)]">
                    {totalReleased.toLocaleString(
                      "id-ID"
                    )}
                  </p>
                </div>

                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                  <CheckCircle2
                    size={20}
                  />
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--erp-panel-tone-f1eff2)]">
                  <div
                    className="h-full rounded-full bg-[var(--erp-tone-7a4e73)] transition-all"
                    style={{
                      width: `${releaseRate}%`,
                    }}
                  />
                </div>

                <span className="text-[9px] font-black text-[var(--erp-legacy-7a4e73)]">
                  {releaseRate}%
                </span>
              </div>
            </div>
          </div>

          {/* QTY */}

          <div className="group relative overflow-hidden rounded-[22px] border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-[0_7px_25px_rgba(35,72,61,0.055)] transition-all hover:-translate-y-1 hover:shadow-[0_16px_35px_rgba(35,72,61,0.10)]">
            <div className="absolute -right-12 -top-12 h-32 w-32 rounded-full bg-[var(--erp-panel-tone-f3f2f3)]" />

            <div className="relative">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[9px] font-extrabold uppercase tracking-[0.17em] text-[#8A9A94]">
                    Total Quantity
                  </p>

                  <p className="mt-2 text-[30px] font-black tracking-[-0.04em] text-[var(--erp-arb-281d30)]">
                    {totalQty.toLocaleString(
                      "id-ID"
                    )}
                  </p>
                </div>

                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f3f2f3)] text-[#786875]">
                  <Boxes size={20} />
                </div>
              </div>

              <p className="mt-4 text-[10px] font-medium text-[#9AA7A3]">
                Total item dalam pengiriman
              </p>
            </div>
          </div>
        </div>

        {/* ===================================================
            MAIN CARD
        =================================================== */}

        <div className="overflow-hidden rounded-[24px] border border-[var(--erp-tone-e3e0e6)] bg-card shadow-[0_12px_40px_rgba(35,72,61,0.065)]">
          {/* CARD HEADER */}

          <div className="border-b border-[var(--erp-tone-ebe9ed)] bg-gradient-to-r from-white to-[#FBFBFB] px-5 py-5 md:px-7">
            <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)] shadow-sm">
                  <PackageCheck size={19} />
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-black text-[var(--erp-arb-281d30)]">
                      Daftar Delivery Order
                    </h2>

                    <span className="rounded-full border border-[var(--erp-tone-e3e0e6)] bg-card px-2.5 py-1 text-[9px] font-black text-[#72626F] shadow-sm">
                      {filteredDelivery.length}
                    </span>
                  </div>

                  <p className="mt-1 text-[10px] text-[#8B9A95]">
                    Monitoring dokumen outbound dan status
                    release stock.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EEDBAA] bg-[#FFF8E8] px-3 py-1.5 text-[9px] font-extrabold text-[#A46A00]">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />

                  {totalDraft} Draft
                </span>

                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--erp-tone-d4ced9)] bg-[var(--erp-panel-tone-efedf0)] px-3 py-1.5 text-[9px] font-extrabold text-[var(--erp-legacy-7a4e73)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--erp-tone-7a4e73)]" />

                  {totalReleased} Released
                </span>
              </div>
            </div>
          </div>

          {/* =================================================
              FILTER
          ================================================= */}

          <div className="border-b border-[var(--erp-tone-ebe9ed)] bg-[#FCFCFC] px-5 py-4 md:px-7">
            <div className="flex flex-col gap-3">
              {/* TOP FILTER ROW */}

              <div className="flex flex-col gap-3 lg:flex-row">
                {/* SEARCH */}

                <div className="relative flex-1">
                  <Search
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9BA9A4]"
                  />

                  <input
                    type="text"
                    value={search}
                    onChange={(e) =>
                      setSearch(
                        e.target.value
                      )
                    }
                    placeholder="Cari nomor DO, customer, atau kode customer..."
                    className="
                      h-11
                      w-full
                      rounded-xl
                      border
                      border-[var(--erp-tone-e2dee5)]
                      bg-card
                      pl-10
                      pr-10
                      text-[11px]
                      font-medium
                      text-[var(--erp-arb-473b50)]
                      outline-none
                      transition
                      placeholder:text-[#A5B0AC]
                      focus:border-[var(--erp-tone-7a4e73)]
                      focus:ring-4
                      focus:ring-[var(--erp-legacy-7a4e73)]/10
                    "
                  />

                  {search && (
                    <button
                      type="button"
                      onClick={() =>
                        setSearch("")
                      }
                      className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-[#9AA7A3] transition hover:bg-[var(--erp-panel-tone-f1eff3)] hover:text-[var(--erp-legacy-7a4e73)]"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                {/* STATUS */}

                <div className="relative">
                  <Filter
                    size={14}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#82948C]"
                  />

                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(
                        e.target.value
                      )
                    }
                    className="
                      h-11
                      min-w-[185px]
                      appearance-none
                      rounded-xl
                      border
                      border-[var(--erp-tone-e2dee5)]
                      bg-card
                      pl-9
                      pr-9
                      text-[11px]
                      font-bold
                      text-[var(--erp-arb-61525f)]
                      outline-none
                      transition
                      focus:border-[var(--erp-tone-7a4e73)]
                      focus:ring-4
                      focus:ring-[var(--erp-legacy-7a4e73)]/10
                    "
                  >
                    <option value="">
                      Semua Status
                    </option>

                    <option value="DRAFT">
                      Draft
                    </option>

                    <option value="RELEASED">
                      Released
                    </option>
                  </select>

                  <ChevronRight
                    size={13}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rotate-90 text-[#879891]"
                  />
                </div>
              </div>

              {/* PERIOD FILTER */}

              <div className="rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-3 shadow-sm">
                <div className="flex flex-col gap-3 xl:flex-row xl:items-end">
                  {/* MONTH */}

                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex items-center gap-2">
                      <CalendarDays
                        size={12}
                        className="text-[var(--erp-legacy-7a4e73)]"
                      />

                      <label className="text-[8px] font-black uppercase tracking-[0.16em] text-[#74877F]">
                        Bulan Tahun Berjalan
                      </label>
                    </div>

                    <div className="relative">
                      <select
                        value={
                          monthFilter
                        }
                        onChange={(e) =>
                          handleMonthChange(
                            e.target.value
                          )
                        }
                        className="
                          h-10
                          w-full
                          appearance-none
                          rounded-xl
                          border
                          border-[var(--erp-tone-e2dee5)]
                          bg-[#FCFCFC]
                          px-3
                          pr-9
                          text-[10px]
                          font-bold
                          text-[var(--erp-arb-473b50)]
                          outline-none
                          transition
                          focus:border-[var(--erp-tone-7a4e73)]
                          focus:bg-white
                          focus:ring-4
                          focus:ring-[var(--erp-legacy-7a4e73)]/10
                        "
                      >
                        {monthOptions.map(
                          (month) => (
                            <option
                              key={
                                month.value
                              }
                              value={
                                month.value
                              }
                            >
                              {month.label}
                            </option>
                          )
                        )}

                        <option value="">
                          Periode Custom
                        </option>
                      </select>

                      <ChevronRight
                        size={13}
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rotate-90 text-[#879891]"
                      />
                    </div>
                  </div>

                  {/* START */}

                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex items-center gap-2">
                      <CalendarDays
                        size={12}
                        className="text-[var(--erp-legacy-7a4e73)]"
                      />

                      <label className="text-[8px] font-black uppercase tracking-[0.16em] text-[#74877F]">
                        Tanggal Mulai
                      </label>
                    </div>

                    <input
                      type="date"
                      value={
                        monthFilter
                          ? activeDateRange.start
                          : customStartDate
                      }
                      disabled={
                        Boolean(
                          monthFilter
                        )
                      }
                      onChange={(e) =>
                        handleCustomStartChange(
                          e.target.value
                        )
                      }
                      className="
                        h-10
                        w-full
                        rounded-xl
                        border
                        border-[var(--erp-tone-e2dee5)]
                        bg-[#FCFCFC]
                        px-3
                        text-[10px]
                        font-bold
                        text-[var(--erp-arb-473b50)]
                        outline-none
                        transition
                        focus:border-[var(--erp-tone-7a4e73)]
                        focus:bg-white
                        focus:ring-4
                        focus:ring-[var(--erp-legacy-7a4e73)]/10
                        disabled:cursor-not-allowed
                        disabled:bg-[var(--erp-panel-tone-f4f3f4)]
                        disabled:text-[#8C9B95]
                      "
                    />
                  </div>

                  {/* END */}

                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex items-center gap-2">
                      <CalendarDays
                        size={12}
                        className="text-[var(--erp-legacy-7a4e73)]"
                      />

                      <label className="text-[8px] font-black uppercase tracking-[0.16em] text-[#74877F]">
                        Tanggal Akhir
                      </label>
                    </div>

                    <input
                      type="date"
                      value={
                        monthFilter
                          ? activeDateRange.end
                          : customEndDate
                      }
                      disabled={
                        Boolean(
                          monthFilter
                        )
                      }
                      min={
                        !monthFilter &&
                        customStartDate
                          ? customStartDate
                          : undefined
                      }
                      onChange={(e) =>
                        handleCustomEndChange(
                          e.target.value
                        )
                      }
                      className="
                        h-10
                        w-full
                        rounded-xl
                        border
                        border-[var(--erp-tone-e2dee5)]
                        bg-[#FCFCFC]
                        px-3
                        text-[10px]
                        font-bold
                        text-[var(--erp-arb-473b50)]
                        outline-none
                        transition
                        focus:border-[var(--erp-tone-7a4e73)]
                        focus:bg-white
                        focus:ring-4
                        focus:ring-[var(--erp-legacy-7a4e73)]/10
                        disabled:cursor-not-allowed
                        disabled:bg-[var(--erp-panel-tone-f4f3f4)]
                        disabled:text-[#8C9B95]
                      "
                    />
                  </div>

                  {/* ACTIVE RANGE */}

                  <div className="flex min-h-10 items-center justify-between gap-3 rounded-xl border border-[var(--erp-tone-e3e0e6)] bg-[var(--erp-panel-tone-f7f6f8)] px-3 xl:min-w-[230px]">
                    <div>
                      <p className="text-[7px] font-black uppercase tracking-[0.14em] text-[#8A9B94]">
                        Periode Aktif
                      </p>

                      <p className="mt-0.5 text-[9px] font-black text-[var(--erp-arb-52445d)]">
                        {activeDateRange.start ||
                          "—"}{" "}
                        <span className="text-[#9AA7A3]">
                          s/d
                        </span>{" "}
                        {activeDateRange.end ||
                          "—"}
                      </p>
                    </div>

                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                      <CalendarDays
                        size={12}
                      />
                    </div>
                  </div>

                  {/* RESET */}

                  <button
                    type="button"
                    onClick={
                      resetFilters
                    }
                    className="
                      inline-flex
                      h-10
                      items-center
                      justify-center
                      gap-2
                      rounded-xl
                      border
                      border-[var(--erp-tone-e2dee5)]
                      bg-card
                      px-4
                      text-[9px]
                      font-black
                      uppercase
                      tracking-[0.08em]
                      text-[#74586F]
                      shadow-sm
                      transition-all
                      hover:-translate-y-0.5
                      hover:border-[#AFCBC0]
                      hover:bg-[var(--erp-panel-tone-f4f3f5)]
                      hover:text-[var(--erp-arb-6c4466)]
                    "
                  >
                    <RefreshCw
                      size={12}
                    />

                    Reset
                  </button>
                </div>

                {/* FILTER INFO */}

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 px-1">
                  <span className="inline-flex items-center gap-1.5 text-[8px] font-bold text-[#8A9A94]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--erp-tone-7a4e73)]" />

                    Filter berdasarkan{" "}
                    <span className="font-black text-[#71556C]">
                      deliveryDate
                    </span>
                  </span>

                  <span className="inline-flex items-center gap-1.5 text-[8px] font-bold text-[#8A9A94]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#AFCBC0]" />

                    {periodLabel}
                  </span>

                  {!monthFilter &&
                    customStartDate &&
                    customEndDate &&
                    customStartDate >
                      customEndDate && (
                      <span className="inline-flex items-center gap-1.5 text-[8px] font-black text-red-500">
                        <AlertTriangle
                          size={10}
                        />

                        Tanggal mulai tidak boleh
                        melebihi tanggal akhir.
                      </span>
                    )}
                </div>
              </div>
            </div>
          </div>

          {/* TABLE */}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1180px]">
              <thead>
                <tr className="border-b border-[var(--erp-tone-e8e5ea)] bg-[var(--erp-panel-tone-f8f7f8)]">
                  <th className="px-7 py-4 text-left text-[8px] font-black uppercase tracking-[0.17em] text-[#7B8D86]">
                    Delivery Order
                  </th>

                  <th className="px-5 py-4 text-left text-[8px] font-black uppercase tracking-[0.17em] text-[#7B8D86]">
                    Tanggal
                  </th>

                  <th className="px-5 py-4 text-left text-[8px] font-black uppercase tracking-[0.17em] text-[#7B8D86]">
                    Customer
                  </th>

                  <th className="px-5 py-4 text-right text-[8px] font-black uppercase tracking-[0.17em] text-[#7B8D86]">
                    Quantity
                  </th>

                  <th className="px-5 py-4 text-center text-[8px] font-black uppercase tracking-[0.17em] text-[#7B8D86]">
                    Status
                  </th>

                  <th className="px-7 py-4 text-center text-[8px] font-black uppercase tracking-[0.17em] text-[#7B8D86]">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody>
                {/* LOADING */}

                {loading &&
                  delivery.length ===
                    0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-5 py-20 text-center"
                      >
                        <div className="mx-auto flex max-w-xs flex-col items-center">
                          <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--erp-tone-e0dce4)] bg-[var(--erp-panel-tone-f3f2f4)] text-[var(--erp-legacy-7a4e73)]">
                            <RefreshCw
                              size={22}
                              className="animate-spin"
                            />

                            <div className="absolute inset-0 rounded-2xl ring-4 ring-[var(--erp-tone-7a4e73)]/5" />
                          </div>

                          <p className="mt-5 text-xs font-black text-[var(--erp-arb-61525f)]">
                            Memuat Delivery Order
                          </p>

                          <p className="mt-1 text-[10px] text-[#9AA7A3]">
                            Mengambil data terbaru...
                          </p>
                        </div>
                      </td>
                    </tr>
                  )}

                {/* EMPTY */}

                {!loading &&
                  filteredDelivery.length ===
                    0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-5 py-20 text-center"
                      >
                        <div className="mx-auto flex max-w-md flex-col items-center">
                          <div className="flex h-16 w-16 items-center justify-center rounded-[20px] border border-[var(--erp-tone-e3e0e6)] bg-gradient-to-br from-[var(--erp-tone-f6f5f7)] to-[var(--erp-tone-efedf0)] text-[#719187]">
                            <Truck
                              size={27}
                              strokeWidth={
                                1.6
                              }
                            />
                          </div>

                          <h3 className="mt-5 text-sm font-black text-[var(--erp-arb-473b50)]">
                            Tidak ada Delivery Order
                          </h3>

                          <p className="mt-1 max-w-sm text-[10px] leading-5 text-[#9AA7A3]">
                            Tidak ditemukan data yang
                            sesuai dengan pencarian,
                            status, atau periode
                            deliveryDate yang dipilih.
                          </p>

                          {(search ||
                            statusFilter ||
                            monthFilter !==
                              CURRENT_MONTH_KEY ||
                            customStartDate ||
                            customEndDate) && (
                            <button
                              type="button"
                              onClick={
                                resetFilters
                              }
                              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[var(--erp-tone-e2dee5)] bg-card px-3 py-2 text-[10px] font-bold text-[var(--erp-legacy-7a4e73)] shadow-sm transition hover:bg-[var(--erp-panel-tone-f6f4f7)]"
                            >
                              <RefreshCw
                                size={11}
                              />

                              Reset Filter
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}

                {/* DATA */}

                {!loading &&
                  filteredDelivery.map(
                    (d: DeliveryOrder) => {
                      const isProcessing =
                        processingId ===
                        d.id;

                      const isDeleting =
                        deletingId ===
                        d.id;

                      const customer =
                        getCustomer(d);

                      const customerName =
                        customer?.name ||
                        "-";

                      const customerCode =
                        customer?.code ||
                        "";

                      return (
                        <tr
                          key={d.id}
                          className="
                            group
                            border-b
                            border-[var(--erp-tone-f1eff2)]
                            transition-all
                            hover:bg-[#FCFCFC]
                          "
                        >
                          {/* DO */}

                          <td className="px-7 py-4.5">
                            <div className="flex items-center gap-3.5">
                              <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--erp-tone-e3e0e6)] bg-gradient-to-br from-[var(--erp-tone-f9f8f9)] to-[var(--erp-tone-f2f0f3)] text-[var(--erp-legacy-7a4e73)] shadow-sm transition-all group-hover:border-[#C6DBD3] group-hover:shadow-md">
                                <FileText
                                  size={17}
                                />

                                {d.status ===
                                  "RELEASED" && (
                                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-[var(--erp-tone-7a4e73)] text-white">
                                    <CheckCircle2
                                      size={
                                        8
                                      }
                                    />
                                  </span>
                                )}
                              </div>

                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate text-[11px] font-black text-[var(--erp-arb-3a2d45)]">
                                    {d.number ||
                                      "-"}
                                  </span>

                                  <ArrowUpRight
                                    size={
                                      11
                                    }
                                    className="shrink-0 text-[#A6B4AF] opacity-0 transition group-hover:opacity-100"
                                  />
                                </div>

                                <div className="mt-1 flex items-center gap-1.5">
                                  <span className="text-[8px] font-bold uppercase tracking-[0.12em] text-[#A0ACA7]">
                                    Outbound
                                  </span>

                                  <span className="h-1 w-1 rounded-full bg-[#C7D2CE]" />

                                  <span className="text-[8px] font-medium text-[#A0ACA7]">
                                    ID #
                                    {d.id}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* DATE */}

                          <td className="px-5 py-4.5">
                            <div className="flex items-center gap-2.5">
                              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-f7f6f7)] text-[#758A82]">
                                <CalendarDays
                                  size={
                                    14
                                  }
                                />
                              </div>

                              <div>
                                <div className="text-[10px] font-bold text-[var(--erp-arb-625460)]">
                                  {formatDate(
                                    d.deliveryDate
                                  )}
                                </div>

                                <div className="mt-0.5 text-[8px] font-bold uppercase tracking-wide text-[#A1ADA9]">
                                  Delivery Date
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* CUSTOMER */}

                          <td className="px-5 py-4.5">
                            <div className="flex items-center gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                                <Users
                                  size={
                                    16
                                  }
                                />
                              </div>

                              <div className="min-w-0">
                                <div className="max-w-[250px] truncate text-[10px] font-black text-[var(--erp-arb-49424e)]">
                                  {customerName}
                                </div>

                                {customerCode ? (
                                  <div className="mt-1 inline-flex rounded-md border border-[var(--erp-tone-eceaed)] bg-[var(--erp-panel-tone-f8f7f8)] px-2 py-0.5 text-[8px] font-black tracking-wide text-[#8A9893]">
                                    {
                                      customerCode
                                    }
                                  </div>
                                ) : (
                                  <div className="mt-1 text-[8px] text-[#A6B1AD]">
                                    Customer ID:{" "}
                                    {getCustomerId(
                                      d
                                    ) ??
                                      "-"}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* QUANTITY */}

                          <td className="px-5 py-4.5 text-right">
                            <div className="inline-flex flex-col items-end">
                              <span className="text-[13px] font-black text-[var(--erp-arb-473b50)]">
                                {Number(
                                  d.totalQty ||
                                    0
                                ).toLocaleString(
                                  "id-ID"
                                )}
                              </span>

                              <span className="mt-0.5 text-[8px] font-bold uppercase tracking-[0.12em] text-[#A0ACA7]">
                                Items
                              </span>
                            </div>
                          </td>

                          {/* STATUS */}

                          <td className="px-5 py-4.5 text-center">
                            <StatusBadge
                              status={
                                d.status ||
                                "UNKNOWN"
                              }
                            />
                          </td>

                          {/* ACTION */}

                          <td className="px-7 py-4.5">
                            {d.status ===
                            "DRAFT" ? (
                              <div className="flex items-center justify-center gap-1.5">
                                {/* EDIT */}

                                <button
                                  type="button"
                                  disabled={
                                    loading
                                  }
                                  onClick={() =>
                                    editDelivery(
                                      d.id
                                    )
                                  }
                                  title="Edit Draft"
                                  className="
                                    inline-flex
                                    h-9
                                    w-9
                                    items-center
                                    justify-center
                                    rounded-lg
                                    border
                                    border-[var(--erp-tone-e2dee5)]
                                    bg-card
                                    text-[#74586F]
                                    shadow-sm
                                    transition-all
                                    hover:-translate-y-0.5
                                    hover:border-[#AFCBC0]
                                    hover:bg-[var(--erp-panel-tone-f4f3f5)]
                                    hover:text-[var(--erp-arb-6c4466)]
                                    disabled:cursor-not-allowed
                                    disabled:opacity-50
                                  "
                                >
                                  <Pencil
                                    size={
                                      14
                                    }
                                  />
                                </button>

                                {/* DELETE */}

                                <button
                                  type="button"
                                  disabled={
                                    loading
                                  }
                                  onClick={() =>
                                    deleteDelivery(
                                      d.id
                                    )
                                  }
                                  title="Hapus Draft"
                                  className="
                                    inline-flex
                                    h-9
                                    w-9
                                    items-center
                                    justify-center
                                    rounded-lg
                                    border
                                    border-red-100
                                    bg-red-50
                                    text-red-500
                                    shadow-sm
                                    transition-all
                                    hover:-translate-y-0.5
                                    hover:bg-red-100
                                    hover:text-red-600
                                    disabled:cursor-not-allowed
                                    disabled:opacity-50
                                  "
                                >
                                  {isDeleting ? (
                                    <Loader2
                                      size={
                                        14
                                      }
                                      className="animate-spin"
                                    />
                                  ) : (
                                    <Trash2
                                      size={
                                        14
                                      }
                                    />
                                  )}
                                </button>

                                {/* RELEASE */}

                                <button
                                  type="button"
                                  disabled={
                                    loading
                                  }
                                  onClick={() =>
                                    openReleaseModal(
                                      d.id
                                    )
                                  }
                                  title="Release Delivery Order"
                                  className="
                                    group/release
                                    relative
                                    ml-1
                                    inline-flex
                                    h-10
                                    min-w-[108px]
                                    items-center
                                    justify-center
                                    gap-2
                                    overflow-hidden
                                    rounded-xl
                                    bg-gradient-to-r
                                    from-[var(--erp-tone-7a4e73)]
                                    via-[var(--erp-tone-6c4466)]
                                    to-[var(--erp-tone-493956)]
                                    px-3.5
                                    text-[9px]
                                    font-black
                                    uppercase
                                    tracking-[0.09em]
                                    text-white
                                    shadow-[0_7px_20px_rgba(73,127,112,0.25)]
                                    transition-all
                                    hover:-translate-y-0.5
                                    hover:shadow-[0_10px_26px_rgba(73,127,112,0.34)]
                                    active:translate-y-0
                                    disabled:cursor-not-allowed
                                    disabled:opacity-60
                                  "
                                >
                                  <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/15 to-transparent opacity-0 transition-all duration-700 group-hover/release:translate-x-full group-hover/release:opacity-100" />

                                  {isProcessing ? (
                                    <>
                                      <Loader2
                                        size={
                                          13
                                        }
                                        className="animate-spin"
                                      />

                                      Processing
                                    </>
                                  ) : (
                                    <>
                                      <Send
                                        size={
                                          12
                                        }
                                        className="transition-transform group-hover/release:translate-x-0.5"
                                      />

                                      Release
                                    </>
                                  )}
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-center">
                                <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--erp-tone-dedae2)] bg-[var(--erp-panel-tone-f7f5f8)] px-3.5 py-2">
                                  <div className="flex h-5 w-5 items-center justify-center rounded-md bg-[var(--erp-panel-tone-e8e5ea)] text-[var(--erp-legacy-7a4e73)]">
                                    <PackageCheck
                                      size={
                                        12
                                      }
                                    />
                                  </div>

                                  <div className="text-left">
                                    <div className="text-[9px] font-black text-[var(--erp-legacy-7a4e73)]">
                                      Released
                                    </div>

                                    <div className="text-[7px] font-bold uppercase tracking-wide text-[#91A29B]">
                                      Stock Processed
                                    </div>
                                  </div>
                                </div>
                              </div>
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

          <div className="flex flex-col justify-between gap-4 border-t border-[var(--erp-tone-e9e7ea)] bg-gradient-to-r from-[var(--erp-tone-f9f8fa)] to-[#FBFCFB] px-5 py-4 md:flex-row md:items-center md:px-7">
            <div className="text-[9px] text-[#7E8E88]">
              Menampilkan{" "}
              <span className="font-black text-[var(--erp-arb-473b50)]">
                {filteredDelivery.length}
              </span>{" "}
              dari{" "}
              <span className="font-black text-[var(--erp-arb-473b50)]">
                {delivery.length}
              </span>{" "}
              Delivery Order
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden h-5 w-px bg-[var(--erp-panel-tone-e1dee4)] md:block" />

              <div className="inline-flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                  <Truck size={12} />
                </div>

                <div>
                  <div className="text-[8px] font-black uppercase tracking-[0.12em] text-[var(--erp-arb-584e5f)]">
                    Modul Pengiriman
                  </div>

                  <div className="text-[7px] text-[#9AA7A3]">
                    Outbound Logistics
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ===================================================
            OPERATIONAL FLOW
        =================================================== */}

        <div className="mt-5 rounded-[22px] border border-[var(--erp-tone-e3e0e6)] bg-white/80 p-5 shadow-[0_6px_25px_rgba(35,72,61,0.04)] backdrop-blur md:p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                  <Activity size={14} />
                </div>

                <h3 className="text-[11px] font-black text-[var(--erp-arb-3a2d45)]">
                  Operational Flow
                </h3>
              </div>

              <p className="mt-1 pl-10 text-[9px] text-[#91A09A]">
                Alur dokumen outbound dari draft sampai
                pengiriman.
              </p>
            </div>

            <div className="flex flex-1 flex-wrap items-center justify-center gap-2 lg:max-w-[800px]">
              <div className="flex items-center gap-2 rounded-xl border border-[var(--erp-tone-e9e7ea)] bg-card px-3 py-2">
                <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#FFF7E5] text-amber-600">
                  <FileText size={11} />
                </div>

                <span className="text-[8px] font-black text-[var(--erp-arb-71626f)]">
                  DRAFT
                </span>
              </div>

              <ArrowRight
                size={13}
                className="text-[#A3B1AC]"
              />

              <div className="flex items-center gap-2 rounded-xl border border-[var(--erp-tone-dfdbe2)] bg-[var(--erp-panel-tone-f7f5f8)] px-3 py-2">
                <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-e8e5ea)] text-[var(--erp-legacy-7a4e73)]">
                  <Send size={11} />
                </div>

                <span className="text-[8px] font-black text-[var(--erp-legacy-7a4e73)]">
                  RELEASE
                </span>
              </div>

              <ArrowRight
                size={13}
                className="text-[#A3B1AC]"
              />

              <div className="flex items-center gap-2 rounded-xl border border-[var(--erp-tone-dfdbe2)] bg-card px-3 py-2">
                <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                  <Boxes size={11} />
                </div>

                <span className="text-[8px] font-black text-[var(--erp-arb-71626f)]">
                  STOCK
                </span>
              </div>

              <ArrowRight
                size={13}
                className="text-[#A3B1AC]"
              />

              <div className="flex items-center gap-2 rounded-xl border border-[var(--erp-tone-dfdbe2)] bg-card px-3 py-2">
                <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                  <Truck size={11} />
                </div>

                <span className="text-[8px] font-black text-[var(--erp-arb-71626f)]">
                  OUTBOUND
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================
          PREMIUM RELEASE MODAL
      ===================================================== */}

      {releaseTarget && (
        <div className="fixed inset-0 z-[999] flex items-center justify-center bg-[var(--erp-tone-1e1625)]/55 px-4 py-6 backdrop-blur-md">
          <div
            className="
              relative
              w-full
              max-w-[540px]
              overflow-hidden
              rounded-[28px]
              border
              border-white/70
              bg-card
              shadow-[0_30px_100px_rgba(15,45,36,0.28)]
            "
          >
            {/* TOP DECORATION */}

            <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-br from-[var(--erp-tone-f0eef1)] via-[var(--erp-tone-f8f7f8)] to-white" />

            <div className="absolute -right-16 -top-16 h-44 w-44 rounded-full bg-[var(--erp-panel-tone-e1dde4)]/60 blur-2xl" />

            <div className="absolute -left-16 top-20 h-32 w-32 rounded-full bg-[var(--erp-panel-tone-f3f1f4)] blur-2xl" />

            <div className="relative">
              {/* HEADER */}

              <div className="flex items-start justify-between px-6 pb-4 pt-6 md:px-7">
                <div className="flex items-center gap-3.5">
                  <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--erp-tone-7a4e73)] to-[var(--erp-tone-493956)] text-white shadow-[0_10px_24px_rgba(73,127,112,0.25)]">
                    <Send
                      size={20}
                      strokeWidth={1.8}
                    />

                    <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-[var(--erp-tone-281d30)]">
                      <ShieldCheck
                        size={8}
                      />
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full border border-[var(--erp-tone-d9d4dd)] bg-[var(--erp-panel-tone-f4f3f5)] px-2 py-1 text-[8px] font-black uppercase tracking-[0.14em] text-[var(--erp-legacy-7a4e73)]">
                        Release Control
                      </span>
                    </div>

                    <h2 className="mt-1.5 text-[20px] font-black tracking-[-0.03em] text-[var(--erp-arb-281d30)]">
                      Release Delivery Order
                    </h2>

                    <p className="mt-1 text-[10px] text-[#899993]">
                      Konfirmasi sebelum stock diproses.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    processingId === null &&
                    setReleaseTarget(null)
                  }
                  disabled={
                    processingId !== null
                  }
                  className="
                    flex
                    h-8
                    w-8
                    items-center
                    justify-center
                    rounded-lg
                    border
                    border-[var(--erp-tone-e6e3e8)]
                    bg-card
                    text-[#879790]
                    transition
                    hover:border-[var(--erp-tone-d5cfd9)]
                    hover:bg-[var(--erp-panel-tone-f7f6f8)]
                    hover:text-[var(--erp-legacy-7a4e73)]
                    disabled:cursor-not-allowed
                    disabled:opacity-40
                  "
                >
                  <X size={15} />
                </button>
              </div>

              {/* DOCUMENT CARD */}

              <div className="px-6 md:px-7">
                <div className="overflow-hidden rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-gradient-to-br from-[var(--erp-tone-faf9fa)] to-white">
                  <div className="border-b border-[var(--erp-tone-e9e7ea)] px-4 py-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[8px] font-extrabold uppercase tracking-[0.16em] text-[#8B9A95]">
                          Delivery Order
                        </p>

                        <p className="mt-1 text-[16px] font-black text-[var(--erp-arb-281d30)]">
                          {releaseTarget.number ||
                            "-"}
                        </p>
                      </div>

                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EEDBAA] bg-[#FFF8E8] px-2.5 py-1.5 text-[8px] font-black uppercase tracking-wide text-[#A46A00]">
                        <Clock3
                          size={10}
                        />

                        DRAFT
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-px bg-[var(--erp-panel-tone-e9e7ea)] sm:grid-cols-4">
                    {/* CUSTOMER */}

                    <div className="bg-card px-4 py-3">
                      <div className="mb-1.5 flex items-center gap-1.5 text-[#91A09A]">
                        <Users size={11} />

                        <span className="text-[7px] font-extrabold uppercase tracking-wide">
                          Customer
                        </span>
                      </div>

                      <p className="truncate text-[10px] font-black text-[var(--erp-arb-473b50)]">
                        {getCustomerName(
                          releaseTarget
                        )}
                      </p>

                      {getCustomerCode(
                        releaseTarget
                      ) && (
                        <p className="mt-0.5 text-[7px] font-bold text-[#9AA7A3]">
                          {
                            getCustomerCode(
                              releaseTarget
                            )
                          }
                        </p>
                      )}

                      {getCustomerName(
                        releaseTarget
                      ) === "-" && (
                        <p className="mt-0.5 text-[7px] text-red-400">
                          Customer ID:{" "}
                          {getCustomerId(
                            releaseTarget
                          ) ?? "-"}
                        </p>
                      )}
                    </div>

                    {/* DATE */}

                    <div className="bg-card px-4 py-3">
                      <div className="mb-1.5 flex items-center gap-1.5 text-[#91A09A]">
                        <CalendarDays
                          size={11}
                        />

                        <span className="text-[7px] font-extrabold uppercase tracking-wide">
                          Tanggal
                        </span>
                      </div>

                      <p className="text-[10px] font-black text-[var(--erp-arb-473b50)]">
                        {formatDate(
                          releaseTarget.deliveryDate
                        )}
                      </p>
                    </div>

                    {/* QUANTITY */}

                    <div className="bg-card px-4 py-3">
                      <div className="mb-1.5 flex items-center gap-1.5 text-[#91A09A]">
                        <Boxes size={11} />

                        <span className="text-[7px] font-extrabold uppercase tracking-wide">
                          Quantity
                        </span>
                      </div>

                      <p className="text-[10px] font-black text-[var(--erp-arb-473b50)]">
                        {formatNumber(
                          releaseTarget.totalQty
                        )}
                      </p>

                      <p className="mt-0.5 text-[7px] font-bold text-[#9AA7A3]">
                        Total item
                      </p>
                    </div>

                    {/* OUTLET */}

                    <div className="bg-card px-4 py-3">
                      <div className="mb-1.5 flex items-center gap-1.5 text-[#91A09A]">
                        <Truck size={11} />

                        <span className="text-[7px] font-extrabold uppercase tracking-wide">
                          Tujuan
                        </span>
                      </div>

                      <p className="truncate text-[10px] font-black text-[var(--erp-arb-473b50)]">
                        {releaseTarget
                          .outlet
                          ?.name ||
                          releaseTarget
                            .outlet
                            ?.code ||
                          "-"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* WARNING */}

              <div className="px-6 pt-4 md:px-7">
                <div className="rounded-2xl border border-[#EEDBAA] bg-gradient-to-r from-[#FFF9EA] to-[#FFFDF7] p-4">
                  <div className="flex gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF0C8] text-[#B77A0B]">
                      <AlertTriangle
                        size={17}
                      />
                    </div>

                    <div>
                      <p className="text-[10px] font-black text-[#805C19]">
                        Perhatian sebelum release
                      </p>

                      <p className="mt-1 text-[9px] leading-5 text-[#9A7B43]">
                        Setelah Delivery Order di-release,
                        dokumen tidak dapat diedit atau
                        dihapus. Sistem akan memproses
                        pengurangan stock sesuai item
                        pengiriman.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* PROCESS PREVIEW */}

              <div className="px-6 pt-4 md:px-7">
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl border border-[var(--erp-tone-e5e2e8)] bg-[var(--erp-panel-tone-faf9fa)] p-3">
                    <div className="mb-2 flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                      <Package
                        size={13}
                      />
                    </div>

                    <p className="text-[8px] font-black text-[var(--erp-arb-473b50)]">
                      Stock
                    </p>

                    <p className="mt-0.5 text-[7px] text-[#93A19C]">
                      Update quantity
                    </p>
                  </div>

                  <div className="rounded-xl border border-[var(--erp-tone-e5e2e8)] bg-[var(--erp-panel-tone-faf9fa)] p-3">
                    <div className="mb-2 flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                      <Layers3
                        size={13}
                      />
                    </div>

                    <p className="text-[8px] font-black text-[var(--erp-arb-473b50)]">
                      Batch
                    </p>

                    <p className="mt-0.5 text-[7px] text-[#93A19C]">
                      FEFO processing
                    </p>
                  </div>

                  <div className="rounded-xl border border-[var(--erp-tone-e5e2e8)] bg-[var(--erp-panel-tone-faf9fa)] p-3">
                    <div className="mb-2 flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                      <Database
                        size={13}
                      />
                    </div>

                    <p className="text-[8px] font-black text-[var(--erp-arb-473b50)]">
                      Ledger
                    </p>

                    <p className="mt-0.5 text-[7px] text-[#93A19C]">
                      Stock Card & Mutation
                    </p>
                  </div>
                </div>
              </div>

              {/* ACTIONS */}

              <div className="flex flex-col-reverse gap-2 px-6 pb-6 pt-5 sm:flex-row sm:justify-end md:px-7">
                <button
                  type="button"
                  disabled={
                    processingId !== null
                  }
                  onClick={() =>
                    setReleaseTarget(null)
                  }
                  className="
                    inline-flex
                    h-11
                    items-center
                    justify-center
                    rounded-xl
                    border
                    border-[var(--erp-tone-e2dee5)]
                    bg-card
                    px-5
                    text-[10px]
                    font-black
                    uppercase
                    tracking-[0.08em]
                    text-[var(--erp-arb-71626f)]
                    shadow-sm
                    transition
                    hover:border-[#BFD3CB]
                    hover:bg-[var(--erp-panel-tone-f8f7f8)]
                    disabled:cursor-not-allowed
                    disabled:opacity-50
                  "
                >
                  Batal
                </button>

                <button
                  type="button"
                  disabled={
                    processingId !== null
                  }
                  onClick={() =>
                    approve(
                      releaseTarget.id
                    )
                  }
                  className="
                    relative
                    inline-flex
                    h-11
                    flex-1
                    items-center
                    justify-center
                    gap-2
                    overflow-hidden
                    rounded-xl
                    bg-gradient-to-r
                    from-[var(--erp-tone-7a4e73)]
                    via-[var(--erp-tone-584766)]
                    to-[var(--erp-tone-493956)]
                    px-6
                    text-[10px]
                    font-black
                    uppercase
                    tracking-[0.09em]
                    text-white
                    shadow-[0_8px_24px_rgba(73,127,112,0.27)]
                    transition-all
                    hover:-translate-y-0.5
                    hover:shadow-[0_12px_30px_rgba(73,127,112,0.34)]
                    active:translate-y-0
                    disabled:cursor-not-allowed
                    disabled:opacity-60
                    sm:flex-none
                  "
                >
                  <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/15 to-transparent opacity-0 transition-all duration-700 hover:translate-x-full" />

                  {processingId !== null ? (
                    <>
                      <Loader2
                        size={14}
                        className="animate-spin"
                      />

                      Memproses Release...
                    </>
                  ) : (
                    <>
                      <Send size={13} />

                      Konfirmasi Release

                      <ArrowRight
                        size={13}
                      />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}