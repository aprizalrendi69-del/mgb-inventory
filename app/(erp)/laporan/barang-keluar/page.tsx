
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  ClipboardList,
  RefreshCw,
  Search,
  CalendarDays,
  RotateCcw,
  FileText,
  FileSpreadsheet,
  Printer,
  PackageCheck,
  Boxes,
  Wallet,
  Truck,
  ChevronRight,
  Building2,
  ChevronDown,
  AlertCircle,
} from "lucide-react";


// =====================================================
// TYPES
// =====================================================

type Customer = {
  id: number;
  code?: string;
  name?: string;
};

type DeliveryItem = {
  id: number;
  barangId?: number;
  code?: string;
  name?: string;
  unit?: string;
  qty?: number;
  price?: number;
  subtotal?: number;
};

type Delivery = {
  id: number;
  number?: string;
  deliveryDate: string;
  customer?: {
    id?: number | null;
    name?: string;
  };
  items?: DeliveryItem[];
};

type ReportRow = {
  key: string;
  no: number;
  noDelivery: string;
  tanggal: string;
  customer: string;
  customerId?: number | null;
  kodeBarang: string;
  barang: string;
  unit: string;
  qty: number;
  harga: number;
  subtotal: number;
};

// =====================================================
// HELPERS
// =====================================================

// Hindari pergeseran tanggal akibat timezone UTC.
function getDateKey(value: string) {
  if (!value) return "";

  const match = String(value).match(
    /^(\d{4}-\d{2}-\d{2})/
  );

  if (match) return match[1];

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function formatTanggal(value: string, long = false) {
  const key = getDateKey(value);

  if (!key) return "-";

  const [year, month, day] = key.split("-").map(Number);

  const date = new Date(year, month - 1, day, 12);

  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: long ? "long" : "short",
    year: "numeric",
  });
}

function formatRupiah(value: number) {
  return (
    "Rp " +
    Number(value || 0).toLocaleString("id-ID")
  );
}

function safeNumber(value: unknown) {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

const PAGE_SIZE = 50;

// =====================================================
// PAGE
// =====================================================

export default function LaporanBarangKeluar() {
  const [data, setData] = useState<Delivery[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadingCustomer, setLoadingCustomer] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);

  // Request management.
  const requestRef = useRef<AbortController | null>(null);
  const requestSequence = useRef(0);
  const mountedRef = useRef(true);

  // =====================================================
  // MOUNT
  // =====================================================

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      requestRef.current?.abort();
    };
  }, []);

  // =====================================================
  // LOAD CUSTOMER
  // =====================================================

  useEffect(() => {
    const controller = new AbortController();

    async function fetchCustomers() {
      try {
        setLoadingCustomer(true);

        const response = await fetch("/api/customer", {
          cache: "no-store",
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const result = await response.json();

        if (!controller.signal.aborted) {
          setCustomers(
            result.success && Array.isArray(result.data)
              ? result.data
              : []
          );
        }
      } catch (err) {
        if (
          err instanceof Error &&
          err.name === "AbortError"
        ) {
          return;
        }

        console.error("Gagal mengambil customer:", err);

        if (!controller.signal.aborted) {
          setCustomers([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingCustomer(false);
        }
      }
    }

    fetchCustomers();

    return () => controller.abort();
  }, []);

  // =====================================================
  // LOAD REPORT
  // =====================================================

  const loadData = useCallback(async (
    signal?: AbortSignal
  ) => {
    requestRef.current?.abort();

    const controller = new AbortController();
    requestRef.current = controller;

    const currentSequence = ++requestSequence.current;

    const abortRequest = () => controller.abort();

    signal?.addEventListener("abort", abortRequest);

    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams();

      if (customerId) {
        params.set("customerId", customerId);
      }

      if (startDate) {
        params.set("start", startDate);
      }

      if (endDate) {
        params.set("end", endDate);
      }

      const query = params.toString();

      const url = query
        ? `/api/laporan/barang-keluar?${query}`
        : "/api/laporan/barang-keluar";

      const response = await fetch(url, {
        cache: "no-store",
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(
          `Gagal mengambil laporan (HTTP ${response.status})`
        );
      }

      const result = await response.json();

      if (
        controller.signal.aborted ||
        currentSequence !== requestSequence.current
      ) {
        return;
      }

      if (!result.success) {
        throw new Error(
          result.message || "Gagal memuat laporan barang keluar."
        );
      }

      setData(
        Array.isArray(result.data)
          ? result.data
          : []
      );
    } catch (err) {
      if (
        err instanceof Error &&
        err.name === "AbortError"
      ) {
        return;
      }

      console.error(
        "Gagal mengambil laporan barang keluar:",
        err
      );

      if (currentSequence === requestSequence.current) {
        setError(
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat mengambil laporan."
        );
      }
    } finally {
      signal?.removeEventListener("abort", abortRequest);

      if (
        !controller.signal.aborted &&
        currentSequence === requestSequence.current
      ) {
        setLoading(false);
      }
    }
  }, [customerId, startDate, endDate]);

  // =====================================================
  // DEBOUNCE FILTER
  // =====================================================

  useEffect(() => {
    const controller = new AbortController();

    const timer = window.setTimeout(() => {
      loadData(controller.signal);
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadData]);

  // =====================================================
  // FLATTEN DATA
  // =====================================================

  const rowsData = useMemo<ReportRow[]>(() => {
    const result: ReportRow[] = [];

    for (const delivery of data) {
      const deliveryCustomerId =
        delivery.customer?.id ?? null;

      const deliveryCustomerName =
        delivery.customer?.name?.trim() || "-";

      for (const item of delivery.items ?? []) {
        const qty = safeNumber(item.qty);
        const harga = safeNumber(item.price);

        const subtotal =
          item.subtotal != null
            ? safeNumber(item.subtotal)
            : qty * harga;

        result.push({
          key: `${delivery.id}-${item.id}`,
          no: result.length + 1,
          noDelivery: delivery.number || "-",
          tanggal: delivery.deliveryDate || "",
          customer: deliveryCustomerName,
          customerId: deliveryCustomerId,
          kodeBarang: item.code?.trim() || "-",
          barang: item.name?.trim() || "-",
          unit: item.unit?.trim() || "",
          qty,
          harga,
          subtotal,
        });
      }
    }

    return result;
  }, [data]);

  // =====================================================
  // SELECTED CUSTOMER
  // =====================================================

  const selectedCustomer = useMemo(() => {
    if (!customerId) return null;

    return customers.find(
      (customer) => String(customer.id) === customerId
    ) ?? null;
  }, [customers, customerId]);

  const selectedCustomerName = selectedCustomer
    ? `${selectedCustomer.code ? `${selectedCustomer.code} — ` : ""}${selectedCustomer.name ?? ""}`
    : "Semua Customer";

  // =====================================================
  // SEARCH FILTER
  // =====================================================

  const filteredRows = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) return rowsData;

    return rowsData.filter((row) => {
      return (
        row.noDelivery.toLowerCase().includes(keyword) ||
        row.customer.toLowerCase().includes(keyword) ||
        row.kodeBarang.toLowerCase().includes(keyword) ||
        row.barang.toLowerCase().includes(keyword)
      );
    });
  }, [rowsData, search]);

  // Kembali ke halaman pertama setiap pencarian/filter berubah.
  useEffect(() => {
    setPage(1);
  }, [search, startDate, endDate, customerId, data]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, safePage]);

  // =====================================================
  // SUMMARY
  // =====================================================

  const summary = useMemo(() => {
    const deliveries = new Set<string>();
    const customersSet = new Set<string>();
    const products = new Set<string>();

    let qty = 0;
    let nilai = 0;

    for (const row of filteredRows) {
      if (row.noDelivery !== "-") {
        deliveries.add(row.noDelivery);
      }

      if (row.customer !== "-") {
        customersSet.add(
          String(row.customerId ?? row.customer)
        );
      }

      if (row.kodeBarang !== "-") {
        products.add(row.kodeBarang);
      }

      qty += row.qty;
      nilai += row.subtotal;
    }

    return {
      delivery: deliveries.size,
      customer: customersSet.size,
      products: products.size,
      qty,
      nilai,
    };
  }, [filteredRows]);

  // =====================================================
  // PERIOD
  // =====================================================

  const periodText =
    startDate || endDate
      ? `${startDate ? formatTanggal(startDate) : "..."} — ${
          endDate ? formatTanggal(endDate) : "..."
        }`
      : "Semua tanggal";

  const exportTitle =
    `Laporan Barang Keluar - ${selectedCustomerName} - ${periodText}`;

  // =====================================================
  // EXPORT DATA
  // =====================================================

  const exportColumns = useMemo(() => [
    "No",
    "No Delivery",
    "Tanggal",
    "Customer",
    "Kode Barang",
    "Barang",
    "Satuan",
    "Qty",
    "Harga",
    "Subtotal",
  ], []);

  // Data export dibentuk hanya saat tombol export ditekan agar tidak
  // membuat array/string tambahan pada setiap render halaman.
  const buildExportRows = useCallback(() => filteredRows.map((row, index) => [
    index + 1,
    row.noDelivery,
    formatTanggal(row.tanggal),
    row.customer,
    row.kodeBarang,
    row.barang,
    row.unit || "-",
    row.qty,
    formatRupiah(row.harga),
    formatRupiah(row.subtotal),
  ]), [filteredRows]);

  // =====================================================
  // EXPORT ACTIONS
  // =====================================================

  async function handleExportPDF() {
    if (!filteredRows.length || loading || exporting) return;
    setExporting(true);
    try {
      const [{ exportReportPdf }] = await Promise.all([
        import("@/lib/exportReportPdf"),
      ]);
      exportReportPdf(exportTitle, exportColumns, buildExportRows());
    } catch (err) {
      console.error("Gagal export PDF laporan barang keluar:", err);
      setError("Gagal membuat PDF. Silakan coba kembali.");
    } finally {
      setExporting(false);
    }
  }

  async function handleExportExcel() {
    if (!filteredRows.length || loading || exporting) return;
    setExporting(true);
    try {
      const { exportReportExcel } = await import("@/lib/exportReportExcel");
      exportReportExcel(exportTitle, exportColumns, buildExportRows());
    } catch (err) {
      console.error("Gagal export Excel laporan barang keluar:", err);
      setError("Gagal membuat Excel. Silakan coba kembali.");
    } finally {
      setExporting(false);
    }
  }

  async function handlePrint() {
    if (!filteredRows.length || loading || exporting) return;
    setExporting(true);
    try {
      const { printTable } = await import("@/lib/print");
      printTable(exportColumns, buildExportRows());
    } catch (err) {
      console.error("Gagal mencetak laporan barang keluar:", err);
      setError("Gagal menyiapkan data cetak. Silakan coba kembali.");
    } finally {
      setExporting(false);
    }
  }

  // =====================================================
  // RESET
  // =====================================================

  function resetFilter() {
    setSearch("");
    setStartDate("");
    setEndDate("");
    setCustomerId("");
  }

  const hasFilter =
    !!search.trim() ||
    !!startDate ||
    !!endDate ||
    !!customerId;

  // =====================================================
  // UI
  // =====================================================

  return (
    <div className="min-h-full bg-[var(--erp-panel-tone-f8f7f8)] p-4 md:p-6 lg:p-8">

      {/* HERO */}

      <div className="mb-7 overflow-hidden rounded-3xl border border-[var(--erp-tone-e2dfe5)] bg-card shadow-sm">

        <div className="relative overflow-hidden bg-gradient-to-br from-[var(--erp-tone-2a1f32)] via-[var(--erp-tone-382944)] to-[var(--erp-tone-4a3957)] px-6 py-7 md:px-8">

          <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/5" />

          <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">

            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/10 text-white">
                <span className="text-sm font-black tracking-widest">
                  MGB
                </span>
              </div>

              <div>
                <div className="mb-1 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-emerald-100/70">
                  Inventory
                  <ChevronRight size={13} />
                  Shipping
                </div>

                <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">
                  Laporan Barang Keluar
                </h1>

                <p className="mt-1 text-sm text-emerald-50/70">
                  Monitoring pengeluaran barang melalui Delivery Order
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => loadData()}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15 disabled:opacity-50"
            >
              <RefreshCw
                size={17}
                className={loading ? "animate-spin" : ""}
              />
              Refresh Data
            </button>

          </div>
        </div>

        <div className="grid grid-cols-1 divide-y divide-[var(--erp-arb-ebe9ec)] md:grid-cols-4 md:divide-x md:divide-y-0">

          <MetaCard
            icon={<Truck size={17} />}
            label="Delivery"
            value={`${summary.delivery.toLocaleString("id-ID")} Delivery`}
          />

          <MetaCard
            icon={<Building2 size={17} />}
            label="Customer"
            value={selectedCustomerName}
          />

          <MetaCard
            icon={<ClipboardList size={17} />}
            label="Customer Terdata"
            value={`${summary.customer.toLocaleString("id-ID")} Customer`}
          />

          <MetaCard
            icon={<CalendarDays size={17} />}
            label="Periode"
            value={periodText}
          />

        </div>
      </div>

      {/* SUMMARY */}

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

        <SummaryCard
          label="Total Delivery"
          value={summary.delivery.toLocaleString("id-ID")}
          description="Nomor pengiriman"
          icon={<Truck size={21} />}
          iconClass="bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]"
        />

        <SummaryCard
          label="Total Qty Keluar"
          value={summary.qty.toLocaleString("id-ID")}
          description="Seluruh barang keluar"
          icon={<Boxes size={21} />}
          iconClass="bg-blue-50 text-blue-600"
        />

        <SummaryCard
          label="Jenis Barang"
          value={summary.products.toLocaleString("id-ID")}
          description="Barang yang dikirim"
          icon={<ClipboardList size={21} />}
          iconClass="bg-amber-50 text-amber-600"
        />

        <SummaryCard
          label="Total Nilai"
          value={formatRupiah(summary.nilai)}
          description="Berdasarkan harga barang"
          icon={<Wallet size={21} />}
          iconClass="bg-emerald-50 text-emerald-600"
          valueClass="text-lg"
        />

      </div>

      {/* FILTER */}

      <div className="mb-6 overflow-hidden rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card shadow-sm">

        <div className="border-b border-[var(--erp-tone-e9e7ea)] bg-[var(--erp-panel-tone-faf9fa)] px-5 py-4 md:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
              <Search size={19} />
            </div>

            <div>
              <h2 className="font-semibold text-[var(--erp-arb-281d30)]">
                Filter Laporan
              </h2>
              <p className="mt-0.5 text-xs text-gray-500">
                Filter customer, periode, atau barang
              </p>
            </div>
          </div>
        </div>

        <div className="p-5 md:p-6">

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">

            <div>
              <label
                htmlFor="barang-keluar-customer"
                className="mb-1.5 block text-sm font-medium text-[var(--erp-arb-473b50)]"
              >
                Customer
              </label>

              <div className="relative">
                <Building2
                  size={17}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <select
                  id="barang-keluar-customer"
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  disabled={loadingCustomer}
                  className="w-full appearance-none rounded-xl border border-[var(--erp-tone-e3e0e6)] bg-[#FBFBFB] py-3 pl-10 pr-10 text-sm text-gray-700 outline-none focus:border-[var(--erp-tone-7a4e73)] focus:ring-2 focus:ring-[var(--erp-tone-efedf0)] disabled:opacity-60"
                >
                  <option value="">Semua Customer</option>

                  {customers.map((customer) => (
                    <option
                      key={customer.id}
                      value={customer.id}
                    >
                      {customer.code
                        ? `${customer.code} — ${customer.name ?? ""}`
                        : customer.name ?? "-"}
                    </option>
                  ))}
                </select>

                <ChevronDown
                  size={17}
                  className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                />
              </div>
            </div>

            <div className="lg:col-span-2">
              <label
                htmlFor="barang-keluar-search"
                className="mb-1.5 block text-sm font-medium text-[var(--erp-arb-473b50)]"
              >
                Pencarian
              </label>

              <div className="relative">
                <Search
                  size={18}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <input
                  id="barang-keluar-search"
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="No Delivery, customer, kode atau nama barang..."
                  className="w-full rounded-xl border border-[var(--erp-tone-e3e0e6)] bg-[#FBFBFB] py-3 pl-10 pr-4 text-sm text-gray-700 outline-none focus:border-[var(--erp-tone-7a4e73)] focus:ring-2 focus:ring-[var(--erp-tone-efedf0)]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="barang-keluar-start"
                className="mb-1.5 block text-sm font-medium text-[var(--erp-arb-473b50)]"
              >
                Dari Tanggal
              </label>

              <div className="relative">
                <CalendarDays
                  size={17}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <input
                  id="barang-keluar-start"
                  type="date"
                  value={startDate}
                  max={endDate || undefined}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-[var(--erp-tone-e3e0e6)] bg-[#FBFBFB] px-4 py-3 pl-10 text-sm text-gray-700 outline-none focus:border-[var(--erp-tone-7a4e73)] focus:ring-2 focus:ring-[var(--erp-tone-efedf0)]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="barang-keluar-end"
                className="mb-1.5 block text-sm font-medium text-[var(--erp-arb-473b50)]"
              >
                Sampai Tanggal
              </label>

              <div className="relative">
                <CalendarDays
                  size={17}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <input
                  id="barang-keluar-end"
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-xl border border-[var(--erp-tone-e3e0e6)] bg-[#FBFBFB] px-4 py-3 pl-10 text-sm text-gray-700 outline-none focus:border-[var(--erp-tone-7a4e73)] focus:ring-2 focus:ring-[var(--erp-tone-efedf0)]"
                />
              </div>
            </div>

          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">

            <div className="flex flex-wrap gap-2">

              {customerId && (
                <FilterBadge>
                  Customer: {selectedCustomerName}
                </FilterBadge>
              )}

              {search && (
                <FilterBadge>
                  Search: {search}
                </FilterBadge>
              )}

              {startDate && (
                <FilterBadge>
                  Dari: {formatTanggal(startDate, true)}
                </FilterBadge>
              )}

              {endDate && (
                <FilterBadge>
                  Sampai: {formatTanggal(endDate, true)}
                </FilterBadge>
              )}

            </div>

            {hasFilter && (
              <button
                type="button"
                onClick={resetFilter}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--erp-tone-e3e0e6)] bg-card px-4 py-2.5 text-sm font-medium text-[var(--erp-legacy-7a4e73)] transition hover:bg-[var(--erp-panel-tone-f7f6f7)]"
              >
                <RotateCcw size={16} />
                Reset Filter
              </button>
            )}

          </div>
        </div>
      </div>

      {/* ERROR */}

      {error && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={19} className="mt-0.5 shrink-0" />

          <div className="flex-1">
            <p className="font-semibold">
              Gagal memuat laporan
            </p>
            <p className="mt-1">{error}</p>
          </div>

          <button
            type="button"
            onClick={() => loadData()}
            className="font-semibold underline"
          >
            Coba lagi
          </button>
        </div>
      )}

      {/* ACTION BAR */}

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">

        <div>
          <p className="text-sm text-gray-500">
            Menampilkan{" "}
            <span className="font-semibold text-[var(--erp-arb-281d30)]">
              {filteredRows.length.toLocaleString("id-ID")}
            </span>{" "}
            baris data
          </p>

          <p className="mt-0.5 text-xs text-gray-400">
            {selectedCustomerName} • {summary.delivery.toLocaleString("id-ID")} delivery terkait
          </p>
        </div>

        <div className="flex flex-wrap gap-2">

          <button
            type="button"
            onClick={handleExportPDF}
            disabled={!filteredRows.length || loading || exporting}
            className="inline-flex items-center gap-2 rounded-xl bg-[#B42318] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#981B12] disabled:opacity-50"
          >
            <FileText size={17} />
            {exporting ? "Menyiapkan..." : "Export PDF"}
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={!filteredRows.length || loading || exporting}
            className="inline-flex items-center gap-2 rounded-xl bg-[#18794E] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#12603D] disabled:opacity-50"
          >
            <FileSpreadsheet size={17} />
            {exporting ? "Menyiapkan..." : "Export Excel"}
          </button>

          <button
            type="button"
            onClick={handlePrint}
            disabled={!filteredRows.length || loading || exporting}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--erp-tone-e3e0e6)] bg-card px-4 py-2.5 text-sm font-semibold text-[var(--erp-arb-473b50)] shadow-sm transition hover:bg-[var(--erp-panel-tone-f7f6f7)] disabled:opacity-50"
          >
            <Printer size={17} />
            {exporting ? "Menyiapkan..." : "Print"}
          </button>

        </div>
      </div>

      {/* TABLE */}

      <div className="overflow-hidden rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card shadow-sm">

        <div className="flex flex-col gap-3 border-b border-[var(--erp-tone-e9e7ea)] bg-[var(--erp-panel-tone-faf9fa)] px-5 py-4 md:flex-row md:items-center md:justify-between md:px-6">

          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
              <PackageCheck size={19} />
            </div>

            <div>
              <h2 className="font-semibold text-[var(--erp-arb-281d30)]">
                Data Barang Keluar
              </h2>

              <p className="mt-0.5 text-xs text-gray-500">
                Detail pengeluaran berdasarkan Delivery Order
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">

            <CountBadge icon={<PackageCheck size={13} />}>
              {filteredRows.length.toLocaleString("id-ID")} Data
            </CountBadge>

            <CountBadge icon={<Truck size={13} />}>
              {summary.delivery.toLocaleString("id-ID")} Delivery
            </CountBadge>

            <CountBadge icon={<Building2 size={13} />}>
              {selectedCustomerName}
            </CountBadge>

          </div>
        </div>

        <div className="overflow-x-auto">

          <table className="w-full min-w-[1300px] text-sm">

            <thead>
              <tr className="border-b border-[var(--erp-tone-e5e3e7)] bg-[var(--erp-panel-tone-f6f5f6)]">

                {[
                  ["No", "text-center"],
                  ["Tanggal", "text-left"],
                  ["No Delivery", "text-left"],
                  ["Customer", "text-left"],
                  ["Kode Barang", "text-left"],
                  ["Barang", "text-left"],
                  ["Satuan", "text-center"],
                  ["Qty", "text-right"],
                  ["Harga", "text-right"],
                  ["Total", "text-right"],
                ].map(([label, align]) => (
                  <th
                    key={label}
                    className={`whitespace-nowrap px-5 py-3.5 text-[11px] font-bold uppercase tracking-wider text-[var(--erp-arb-746171)] ${align}`}
                  >
                    {label}
                  </th>
                ))}

              </tr>
            </thead>

            <tbody>

              {loading && (
                <tr>
                  <td colSpan={10} className="px-5 py-16 text-center">
                    <div className="flex flex-col items-center">
                      <RefreshCw
                        size={26}
                        className="animate-spin text-[var(--erp-legacy-7a4e73)]"
                      />

                      <p className="mt-3 text-sm font-medium text-gray-500">
                        Memuat laporan barang keluar...
                      </p>

                      <p className="mt-1 text-xs text-gray-400">
                        Sedang mengambil dokumen transaksi
                      </p>
                    </div>
                  </td>
                </tr>
              )}

              {!loading && !error && filteredRows.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-5 py-16 text-center">
                    <div className="mx-auto flex max-w-md flex-col items-center">
                      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-efedf0)] text-[#8AA89E]">
                        <ClipboardList size={29} />
                      </div>

                      <h3 className="mt-4 font-semibold text-[var(--erp-arb-473b50)]">
                        Tidak ada data barang keluar
                      </h3>

                      <p className="mt-1 text-sm text-gray-400">
                        Tidak ditemukan data sesuai filter.
                      </p>

                      {hasFilter && (
                        <button
                          type="button"
                          onClick={resetFilter}
                          className="mt-4 inline-flex items-center gap-2 rounded-xl border border-[var(--erp-tone-e3e0e6)] px-4 py-2 text-sm font-medium text-[var(--erp-legacy-7a4e73)] hover:bg-[var(--erp-panel-tone-f7f6f7)]"
                        >
                          <RotateCcw size={15} />
                          Reset Filter
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )}

              {!loading &&
                visibleRows.map((row, index) => (
                  <tr
                    key={row.key}
                    className="border-b border-[var(--erp-tone-f0eff1)] transition hover:bg-[#FBFBFB]"
                  >
                    <td className="px-5 py-4 text-center font-medium text-gray-400">
                      {(safePage - 1) * PAGE_SIZE + index + 1}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-gray-600">
                      <div className="flex items-center gap-2">
                        <CalendarDays size={15} className="text-gray-400" />
                        {formatTanggal(row.tanggal)}
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                          <Truck size={14} />
                        </div>
                        <span className="font-semibold text-[var(--erp-arb-281d30)]">
                          {row.noDelivery}
                        </span>
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-500">
                          <Building2 size={14} />
                        </div>
                        <span className="max-w-[180px] truncate font-medium text-gray-700">
                          {row.customer}
                        </span>
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <span className="inline-flex rounded-lg bg-gray-100 px-2.5 py-1.5 font-mono text-xs font-semibold text-gray-600">
                        {row.kodeBarang}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-f3f2f4)] text-[#71857E]">
                          <Boxes size={14} />
                        </div>
                        <span className="block max-w-[230px] truncate font-medium text-[var(--erp-arb-281d30)]">
                          {row.barang}
                        </span>
                      </div>
                    </td>

                    <td className="px-5 py-4 text-center text-gray-600">
                      {row.unit || "-"}
                    </td>

                    <td className="px-5 py-4 text-right font-semibold tabular-nums text-gray-700">
                      {row.qty.toLocaleString("id-ID")}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-right text-gray-600">
                      {formatRupiah(row.harga)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-right">
                      <span className="font-bold text-[var(--erp-arb-281d30)]">
                        {formatRupiah(row.subtotal)}
                      </span>
                    </td>
                  </tr>
                ))}

            </tbody>

          </table>
        </div>

        {!loading && !error && filteredRows.length > 0 && (
          <div className="flex flex-col justify-between gap-3 border-t border-[var(--erp-tone-e9e7ea)] bg-[var(--erp-panel-tone-f7f6f7)] px-5 py-4 md:flex-row md:items-center md:px-6">

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-gray-500">
              <span>
                <strong className="text-[var(--erp-arb-281d30)]">
                  {filteredRows.length.toLocaleString("id-ID")}
                </strong>{" "}
                baris
              </span>

              <span>
                <strong className="text-[var(--erp-arb-281d30)]">
                  {summary.delivery.toLocaleString("id-ID")}
                </strong>{" "}
                delivery
              </span>

              <span>
                <strong className="text-[var(--erp-arb-281d30)]">
                  {summary.qty.toLocaleString("id-ID")}
                </strong>{" "}
                qty
              </span>
            </div>

            <div className="flex items-center gap-2 font-medium text-[var(--erp-arb-473b50)]">
              <PackageCheck size={15} className="text-[var(--erp-legacy-7a4e73)]" />
              {selectedCustomerName}
            </div>

          </div>
        )}

        {!loading && !error && filteredRows.length > PAGE_SIZE && (
          <div className="flex flex-col gap-3 border-t border-[var(--erp-tone-e9e7ea)] bg-card px-5 py-4 sm:flex-row sm:items-center sm:justify-between md:px-6">
            <p className="text-xs text-gray-500">
              Menampilkan <strong className="text-[var(--erp-arb-281d30)]">{((safePage - 1) * PAGE_SIZE + 1).toLocaleString("id-ID")}–{Math.min(safePage * PAGE_SIZE, filteredRows.length).toLocaleString("id-ID")}</strong> dari <strong className="text-[var(--erp-arb-281d30)]">{filteredRows.length.toLocaleString("id-ID")}</strong> baris
            </p>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setPage(1)} disabled={safePage === 1} className="rounded-lg border border-[var(--erp-tone-e3e0e6)] px-3 py-2 text-xs font-semibold text-[var(--erp-arb-473b50)] disabled:cursor-not-allowed disabled:opacity-40">Awal</button>
              <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={safePage === 1} className="rounded-lg border border-[var(--erp-tone-e3e0e6)] px-3 py-2 text-xs font-semibold text-[var(--erp-arb-473b50)] disabled:cursor-not-allowed disabled:opacity-40">Sebelumnya</button>
              <span className="min-w-[90px] text-center text-xs font-semibold text-[var(--erp-arb-473b50)]">Halaman {safePage.toLocaleString("id-ID")} / {totalPages.toLocaleString("id-ID")}</span>
              <button type="button" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={safePage === totalPages} className="rounded-lg border border-[var(--erp-tone-e3e0e6)] px-3 py-2 text-xs font-semibold text-[var(--erp-arb-473b50)] disabled:cursor-not-allowed disabled:opacity-40">Berikutnya</button>
              <button type="button" onClick={() => setPage(totalPages)} disabled={safePage === totalPages} className="rounded-lg border border-[var(--erp-tone-e3e0e6)] px-3 py-2 text-xs font-semibold text-[var(--erp-arb-473b50)] disabled:cursor-not-allowed disabled:opacity-40">Akhir</button>
            </div>
          </div>
        )}

      </div>

      {/* FOOTER */}

      <div className="mt-5 flex flex-col gap-2 px-1 text-[11px] text-gray-400 sm:flex-row sm:items-center sm:justify-between">

        <div className="flex items-center gap-2">
          <span className="font-bold tracking-wider text-[var(--erp-arb-473b50)]">
            MGB INVENTORY
          </span>
          <span className="text-gray-300">•</span>
          <span>Laporan Barang Keluar</span>
        </div>

        <div className="flex items-center gap-2">
          <span>{selectedCustomerName}</span>
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          <span>Data tersinkronisasi dengan sistem</span>
        </div>

      </div>

    </div>
  );
}

// =====================================================
// META CARD
// =====================================================

function MetaCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 px-6 py-4">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-f2f0f3)] text-[var(--erp-legacy-7a4e73)]">
        {icon}
      </div>

      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
          {label}
        </p>
        <p className="truncate text-sm font-semibold text-[var(--erp-arb-281d30)]">
          {value}
        </p>
      </div>
    </div>
  );
}

// =====================================================
// SUMMARY CARD
// =====================================================

function SummaryCard({
  label,
  value,
  description,
  icon,
  iconClass,
  valueClass = "text-2xl",
}: {
  label: string;
  value: string;
  description: string;
  icon: React.ReactNode;
  iconClass: string;
  valueClass?: string;
}) {
  return (
    <div className="group rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-500">
            {label}
          </p>

          <p className={`mt-1 truncate font-bold tracking-tight text-[var(--erp-arb-281d30)] ${valueClass}`}>
            {value}
          </p>

          <p className="mt-1 text-xs text-gray-400">
            {description}
          </p>
        </div>

        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconClass}`}>
          {icon}
        </div>
      </div>
    </div>
  );
}

// =====================================================
// FILTER BADGE
// =====================================================

function FilterBadge({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex max-w-full items-center rounded-lg bg-[var(--erp-panel-tone-f2f0f3)] px-2.5 py-1.5 text-xs font-medium text-[var(--erp-legacy-7a4e73)]">
      <span className="truncate">{children}</span>
    </span>
  );
}

// =====================================================
// COUNT BADGE
// =====================================================

function CountBadge({
  children,
  icon,
}: {
  children: React.ReactNode;
  icon: React.ReactNode;
}) {
  return (
    <div className="inline-flex max-w-[260px] items-center gap-1.5 truncate rounded-full bg-[var(--erp-panel-tone-efedf0)] px-3 py-1 text-xs font-semibold text-[var(--erp-legacy-7a4e73)]">
      {icon}
      <span className="truncate">{children}</span>
    </div>
  );
}
