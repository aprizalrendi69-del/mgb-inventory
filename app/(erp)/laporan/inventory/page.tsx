"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Boxes,
  Search,
  FileDown,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  Package,
  AlertTriangle,
  Wallet,
  X,
} from "lucide-react";

import { exportReportPdf } from "@/lib/exportReportPdf";
import { exportReportExcel } from "@/lib/exportReportExcel";
import { printTable } from "@/lib/print";

type StockStatus = "AMAN" | "MENIPIS" | "HABIS";

export default function LaporanInventoryPage() {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");

  // =========================================================
  // MULTI STATUS FILTER
  // =========================================================
  //
  // [] = semua status
  // ["AMAN"] = hanya Aman
  // ["AMAN", "MENIPIS"] = Aman + Menipis
  // ["AMAN", "MENIPIS", "HABIS"] = semua status
  //
  const [statusFilters, setStatusFilters] = useState<
    StockStatus[]
  >([]);

  // =========================================================
  // LOAD DATA
  // =========================================================

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    try {
      setLoading(true);

      const res = await fetch("/api/inventory", {
        cache: "no-store",
      });

      const result = await res.json();

      if (result.success) {
        setData(
          Array.isArray(result.data)
            ? result.data
            : []
        );
      } else {
        setData([]);
      }
    } catch (error) {
      console.error(
        "Gagal mengambil laporan inventory:",
        error
      );

      setData([]);
    } finally {
      setLoading(false);
    }
  }

  // =========================================================
  // HELPER
  // =========================================================

  function getCategory(item: any) {
    if (
      typeof item.category === "object" &&
      item.category !== null
    ) {
      return item.category?.name ?? "-";
    }

    return item.category ?? "-";
  }

  function getMinimumStock(item: any) {
    return Number(
      item.minimumStock ??
        item.minStock ??
        item.stockMinimum ??
        0
    );
  }

  function getStockStatus(item: any): StockStatus {
    const stock = Number(item.endingStock ?? 0);
    const minimum = getMinimumStock(item);

    if (stock <= 0) {
      return "HABIS";
    }

    if (
      minimum > 0 &&
      stock <= minimum
    ) {
      return "MENIPIS";
    }

    return "AMAN";
  }

  // =========================================================
  // TOGGLE STATUS FILTER
  // =========================================================

  function toggleStatusFilter(
    status: StockStatus
  ) {
    setStatusFilters((current) => {
      if (current.includes(status)) {
        return current.filter(
          (item) => item !== status
        );
      }

      return [
        ...current,
        status,
      ];
    });
  }

  function isStatusSelected(
    status: StockStatus
  ) {
    return statusFilters.includes(status);
  }

  // =========================================================
  // FILTER
  // =========================================================

  const filteredData = useMemo(() => {
    const keyword =
      search.trim().toLowerCase();

    return data.filter((item: any) => {
      const code =
        String(item.code ?? "")
          .toLowerCase();

      const name =
        String(item.name ?? "")
          .toLowerCase();

      const category =
        String(getCategory(item))
          .toLowerCase();

      const status =
        getStockStatus(item);

      const cocokSearch =
        !keyword ||
        code.includes(keyword) ||
        name.includes(keyword) ||
        category.includes(keyword);

      const cocokStatus =
        statusFilters.length === 0 ||
        statusFilters.includes(status);

      return (
        cocokSearch &&
        cocokStatus
      );
    });
  }, [
    data,
    search,
    statusFilters,
  ]);

  // =========================================================
  // SUMMARY
  // =========================================================

  const totalStock = useMemo(() => {
    return filteredData.reduce(
      (total, item) =>
        total +
        Number(item.endingStock ?? 0),
      0
    );
  }, [filteredData]);

  const totalAsset = useMemo(() => {
    return filteredData.reduce(
      (total, item) => {
        const stock =
          Number(item.endingStock ?? 0);

        const price =
          Number(
            item.averageCost ?? 0
          );

        const assetValue = Number(item.endingValue ?? stock * price);
        return total + assetValue;
      },
      0
    );
  }, [filteredData]);

  const lowStockCount = useMemo(() => {
    return filteredData.filter(
      (item: any) =>
        getStockStatus(item) ===
        "MENIPIS"
    ).length;
  }, [filteredData]);

  const emptyStockCount = useMemo(() => {
    return filteredData.filter(
      (item: any) =>
        getStockStatus(item) ===
        "HABIS"
    ).length;
  }, [filteredData]);

  // =========================================================
  // FORMAT
  // =========================================================

  function formatNumber(value: any) {
    return Number(
      value ?? 0
    ).toLocaleString("id-ID");
  }

  function formatRupiah(value: any) {
    return (
      "Rp " +
      Number(
        value ?? 0
      ).toLocaleString("id-ID")
    );
  }

  // =========================================================
  // EXPORT DATA
  // =========================================================

  const columns = [
    "No",
    "Kode",
    "Nama Barang",
    "Kategori",
    "Stock",
    "Harga",
    "Nilai Asset",
    "Status",
  ];

  const rows = filteredData.map(
    (item: any, index: number) => {
      const stock =
        Number(item.endingStock ?? 0);

      const price =
        Number(
          item.averageCost ?? 0
        );

      const asset =
        Number(item.endingValue ?? stock * price);

      return [
        index + 1,
        item.code ?? "-",
        item.name ?? "-",
        getCategory(item),
        stock,
        formatRupiah(price),
        formatRupiah(asset),
        getStockStatus(item),
      ];
    }
  );

  // =========================================================
  // RESET FILTER
  // =========================================================

  function resetFilter() {
    setSearch("");
    setStatusFilters([]);
  }

  const hasFilter =
    search !== "" ||
    statusFilters.length > 0;

  // =========================================================
  // STATUS BUTTON
  // =========================================================

  function StatusFilterButton({
    status,
    label,
    description,
    count,
  }: {
    status: StockStatus;
    label: string;
    description: string;
    count: number;
  }) {
    const selected =
      isStatusSelected(status);

    const styles = {
      AMAN: {
        active:
          "border-emerald-300 bg-emerald-50 text-emerald-700 ring-2 ring-emerald-100",
        icon:
          "bg-emerald-100 text-emerald-600",
        dot:
          "bg-emerald-500",
      },
      MENIPIS: {
        active:
          "border-amber-300 bg-amber-50 text-amber-700 ring-2 ring-amber-100",
        icon:
          "bg-amber-100 text-amber-600",
        dot:
          "bg-amber-500",
      },
      HABIS: {
        active:
          "border-red-300 bg-red-50 text-red-700 ring-2 ring-red-100",
        icon:
          "bg-red-100 text-red-600",
        dot:
          "bg-red-500",
      },
    };

    const style =
      styles[status];

    return (
      <button
        type="button"
        onClick={() =>
          toggleStatusFilter(status)
        }
        aria-pressed={selected}
        className={`
          group
          relative
          flex
          min-w-[145px]
          flex-1
          items-center
          gap-3
          rounded-xl
          border
          px-4
          py-3
          text-left
          transition
          duration-200
          ${
            selected
              ? style.active
              : "border-[var(--erp-tone-ddd9e1)] bg-card text-[var(--erp-arb-473b50)] hover:border-[#BBD5C9] hover:bg-[#FBFBFB]"
          }
        `}
      >
        <span
          className={`
            flex
            h-9
            w-9
            shrink-0
            items-center
            justify-center
            rounded-lg
            ${
              selected
                ? style.icon
                : "bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]"
            }
          `}
        >
          <span
            className={`
              h-2.5
              w-2.5
              rounded-full
              ${
                selected
                  ? style.dot
                  : "bg-[#8EAAA0]"
              }
            `}
          />
        </span>

        <span className="min-w-0">
          <span
            className={`
              block
              text-sm
              font-semibold
              ${
                selected
                  ? ""
                  : "text-[var(--erp-arb-473b50)]"
              }
            `}
          >
            {label}
          </span>

          <span
            className={`
              mt-0.5
              block
              text-xs
              ${
                selected
                  ? "opacity-80"
                  : "text-gray-400"
              }
            `}
          >
            {description}
          </span>
        </span>

        <span
          className={`
            ml-auto
            shrink-0
            rounded-full
            px-2
            py-1
            text-xs
            font-bold
            ${
              selected
                ? "bg-white/70"
                : "bg-[var(--erp-panel-tone-f7f6f7)] text-[var(--erp-legacy-7a4e73)]"
            }
          `}
        >
          {formatNumber(count)}
        </span>

        {selected && (
          <span
            className="
              absolute
              right-2
              top-2
              flex
              h-4
              w-4
              items-center
              justify-center
              rounded-full
              bg-card
              text-[10px]
              font-bold
              shadow-sm
            "
          >
            ✓
          </span>
        )}
      </button>
    );
  }

  // =========================================================
  // STATUS BADGE
  // =========================================================

  function StatusBadge({
    status,
  }: {
    status: string;
  }) {
    if (status === "HABIS") {
      return (
        <span
          className="
            inline-flex
            items-center
            gap-1.5
            rounded-full
            bg-red-50
            px-3
            py-1
            text-xs
            font-semibold
            text-red-600
          "
        >
          <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
          Habis
        </span>
      );
    }

    if (status === "MENIPIS") {
      return (
        <span
          className="
            inline-flex
            items-center
            gap-1.5
            rounded-full
            bg-amber-50
            px-3
            py-1
            text-xs
            font-semibold
            text-amber-600
          "
        >
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          Menipis
        </span>
      );
    }

    return (
      <span
        className="
          inline-flex
          items-center
          gap-1.5
          rounded-full
          bg-emerald-50
          px-3
          py-1
          text-xs
          font-semibold
          text-emerald-600
        "
      >
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Aman
      </span>
    );
  }

  // =========================================================
  // LOADING
  // =========================================================

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div
            className="
              flex
              h-12
              w-12
              items-center
              justify-center
              rounded-xl
              bg-[var(--erp-panel-tone-efedf0)]
              text-[var(--erp-legacy-7a4e73)]
            "
          >
            <RefreshCw
              size={22}
              className="animate-spin"
            />
          </div>

          <p className="text-sm font-medium text-gray-500">
            Memuat laporan inventory...
          </p>
        </div>
      </div>
    );
  }

  // =========================================================
  // STATUS COUNTS
  // =========================================================

  const amanCount = data.filter(
    (item) =>
      getStockStatus(item) ===
      "AMAN"
  ).length;

  const menipisCount = data.filter(
    (item) =>
      getStockStatus(item) ===
      "MENIPIS"
  ).length;

  const habisCount = data.filter(
    (item) =>
      getStockStatus(item) ===
      "HABIS"
  ).length;

  // =========================================================
  // PAGE
  // =========================================================

  return (
    <div className="space-y-6 pb-8">
      {/* ================================================= */}
      {/* HEADER */}
      {/* ================================================= */}

      <div
        className="
          flex
          flex-col
          gap-4
          md:flex-row
          md:items-center
          md:justify-between
        "
      >
        <div className="flex items-center gap-3">
          <div
            className="
              flex
              h-12
              w-12
              items-center
              justify-center
              rounded-xl
              bg-[var(--erp-tone-7a4e73)]
              text-white
              shadow-sm
            "
          >
            <Boxes size={23} />
          </div>

          <div>
            <h1
              className="
                text-2xl
                font-bold
                tracking-tight
                text-[var(--erp-arb-281d30)]
                md:text-3xl
              "
            >
              Laporan Inventory
            </h1>

            <p className="mt-1 text-sm text-gray-500">
              Ringkasan persediaan dan nilai
              asset barang
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadData}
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
            transition
            hover:bg-[var(--erp-panel-tone-f7f6f7)]
            disabled:cursor-not-allowed
            disabled:opacity-50
          "
        >
          <RefreshCw
            size={17}
            className={
              loading
                ? "animate-spin"
                : ""
            }
          />

          Refresh
        </button>
      </div>

      {/* ================================================= */}
      {/* SUMMARY */}
      {/* ================================================= */}

      <div
        className="
          grid
          grid-cols-1
          gap-4
          sm:grid-cols-2
          xl:grid-cols-5
        "
      >
        {/* TOTAL BARANG */}

        <div
          className="
            rounded-2xl
            border
            border-[var(--erp-tone-e3e0e6)]
            bg-card
            p-5
            shadow-sm
          "
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm text-gray-500">
                Total Barang
              </p>

              <p className="mt-2 text-2xl font-bold text-[var(--erp-arb-281d30)]">
                {formatNumber(
                  filteredData.length
                )}
              </p>

              <p className="mt-1 text-xs text-gray-400">
                Jenis barang
              </p>
            </div>

            <div
              className="
                flex
                h-11
                w-11
                items-center
                justify-center
                rounded-xl
                bg-[var(--erp-panel-tone-efedf0)]
                text-[var(--erp-legacy-7a4e73)]
              "
            >
              <Package size={20} />
            </div>
          </div>
        </div>

        {/* TOTAL STOCK */}

        <div
          className="
            rounded-2xl
            border
            border-[var(--erp-tone-e3e0e6)]
            bg-card
            p-5
            shadow-sm
          "
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm text-gray-500">
                Total Stock
              </p>

              <p className="mt-2 text-2xl font-bold text-[var(--erp-arb-281d30)]">
                {formatNumber(totalStock)}
              </p>

              <p className="mt-1 text-xs text-gray-400">
                Jumlah seluruh stock
              </p>
            </div>

            <div
              className="
                flex
                h-11
                w-11
                items-center
                justify-center
                rounded-xl
                bg-[var(--erp-panel-tone-efedf0)]
                text-[var(--erp-legacy-7a4e73)]
              "
            >
              <Boxes size={20} />
            </div>
          </div>
        </div>

        {/* MENIPIS */}

        <div
          className="
            rounded-2xl
            border
            border-[var(--erp-tone-e3e0e6)]
            bg-card
            p-5
            shadow-sm
          "
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm text-gray-500">
                Stok Menipis
              </p>

              <p className="mt-2 text-2xl font-bold text-amber-600">
                {formatNumber(
                  lowStockCount
                )}
              </p>

              <p className="mt-1 text-xs text-gray-400">
                Perlu perhatian
              </p>
            </div>

            <div
              className="
                flex
                h-11
                w-11
                items-center
                justify-center
                rounded-xl
                bg-amber-50
                text-amber-600
              "
            >
              <AlertTriangle size={20} />
            </div>
          </div>
        </div>

        {/* HABIS */}

        <div
          className="
            rounded-2xl
            border
            border-[var(--erp-tone-e3e0e6)]
            bg-card
            p-5
            shadow-sm
          "
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm text-gray-500">
                Stok Habis
              </p>

              <p className="mt-2 text-2xl font-bold text-red-600">
                {formatNumber(
                  emptyStockCount
                )}
              </p>

              <p className="mt-1 text-xs text-gray-400">
                Tidak tersedia
              </p>
            </div>

            <div
              className="
                flex
                h-11
                w-11
                items-center
                justify-center
                rounded-xl
                bg-red-50
                text-red-600
              "
            >
              <Package size={20} />
            </div>
          </div>
        </div>

        {/* ASSET */}

        <div
          className="
            rounded-2xl
            border
            border-[var(--erp-tone-e3e0e6)]
            bg-card
            p-5
            shadow-sm
          "
        >
          <div className="flex items-start justify-between">
            <div className="min-w-0">
              <p className="text-sm text-gray-500">
                Nilai Asset
              </p>

              <p className="mt-2 truncate text-xl font-bold text-[var(--erp-legacy-7a4e73)] md:text-2xl">
                {formatRupiah(totalAsset)}
              </p>

              <p className="mt-1 text-xs text-gray-400">
                Nilai persediaan
              </p>
            </div>

            <div
              className="
                flex
                h-11
                w-11
                shrink-0
                items-center
                justify-center
                rounded-xl
                bg-[var(--erp-panel-tone-efedf0)]
                text-[var(--erp-legacy-7a4e73)]
              "
            >
              <Wallet size={20} />
            </div>
          </div>
        </div>
      </div>

      {/* ================================================= */}
      {/* FILTER / TOOLBAR */}
      {/* ================================================= */}

      <div
        className="
          rounded-2xl
          border
          border-[var(--erp-tone-e3e0e6)]
          bg-card
          p-5
          shadow-sm
          md:p-6
        "
      >
        <div
          className="
            flex
            flex-col
            gap-5
          "
        >
          {/* FILTER AREA */}

          <div
            className="
              grid
              w-full
              grid-cols-1
              gap-4
              xl:grid-cols-[minmax(0,1fr)_minmax(520px,1.35fr)]
            "
          >
            {/* SEARCH */}

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[var(--erp-arb-473b50)]">
                Pencarian
              </label>

              <div className="relative">
                <Search
                  size={18}
                  className="
                    absolute
                    left-3.5
                    top-1/2
                    -translate-y-1/2
                    text-gray-400
                  "
                />

                <input
                  type="text"
                  value={search}
                  onChange={(e) =>
                    setSearch(
                      e.target.value
                    )
                  }
                  placeholder="Cari kode, nama barang, atau kategori..."
                  className="
                    w-full
                    rounded-xl
                    border
                    border-[var(--erp-tone-ddd9e1)]
                    bg-[#FBFBFB]
                    py-3
                    pl-10
                    pr-10
                    text-sm
                    text-gray-700
                    outline-none
                    transition
                    placeholder:text-gray-400
                    focus:border-[var(--erp-tone-7a4e73)]
                    focus:bg-white
                    focus:ring-2
                    focus:ring-[var(--erp-legacy-7a4e73)]/10
                  "
                />

                {search && (
                  <button
                    type="button"
                    onClick={() =>
                      setSearch("")
                    }
                    className="
                      absolute
                      right-3
                      top-1/2
                      -translate-y-1/2
                      rounded-lg
                      p-1
                      text-gray-400
                      transition
                      hover:bg-[var(--erp-panel-tone-efedf0)]
                      hover:text-[var(--erp-legacy-7a4e73)]
                    "
                    title="Hapus pencarian"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
            </div>

            {/* STATUS MULTI SELECT */}

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-sm font-medium text-[var(--erp-arb-473b50)]">
                  Status Stock
                </label>

                {statusFilters.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setStatusFilters([])
                    }
                    className="
                      text-xs
                      font-semibold
                      text-[var(--erp-legacy-7a4e73)]
                      transition
                      hover:text-[var(--erp-arb-574565)]
                    "
                  >
                    Semua Status
                  </button>
                )}
              </div>

              <div
                className="
                  flex
                  flex-col
                  gap-2
                  sm:flex-row
                "
              >
                <StatusFilterButton
                  status="AMAN"
                  label="Aman"
                  description="Stock normal"
                  count={amanCount}
                />

                <StatusFilterButton
                  status="MENIPIS"
                  label="Menipis"
                  description="Di bawah minimum"
                  count={menipisCount}
                />

                <StatusFilterButton
                  status="HABIS"
                  label="Habis"
                  description="Stock 0"
                  count={habisCount}
                />
              </div>

              <p className="mt-2 text-xs text-gray-400">
                Bisa memilih lebih dari satu status sekaligus.
              </p>
            </div>
          </div>

          {/* EXPORT */}

          <div
            className="
              flex
              flex-wrap
              items-center
              gap-2
              border-t
              border-[var(--erp-tone-f0eef1)]
              pt-4
            "
          >
            <button
              type="button"
              disabled={
                filteredData.length === 0
              }
              onClick={() =>
                exportReportPdf(
                  "Laporan Inventory",
                  columns,
                  rows
                )
              }
              className="
                inline-flex
                items-center
                justify-center
                gap-2
                rounded-xl
                bg-[var(--erp-tone-7a4e73)]
                px-4
                py-3
                text-sm
                font-semibold
                text-white
                shadow-sm
                transition
                hover:bg-[var(--erp-tone-574565)]
                disabled:cursor-not-allowed
                disabled:opacity-50
              "
            >
              <FileDown size={17} />
              PDF
            </button>

            <button
              type="button"
              disabled={
                filteredData.length === 0
              }
              onClick={() =>
                exportReportExcel(
                  "Laporan Inventory",
                  columns,
                  rows
                )
              }
              className="
                inline-flex
                items-center
                justify-center
                gap-2
                rounded-xl
                border
                border-[var(--erp-tone-ddd9e1)]
                bg-card
                px-4
                py-3
                text-sm
                font-semibold
                text-[var(--erp-arb-473b50)]
                shadow-sm
                transition
                hover:bg-[var(--erp-panel-tone-f7f6f7)]
                disabled:cursor-not-allowed
                disabled:opacity-50
              "
            >
              <FileSpreadsheet size={17} />
              Excel
            </button>

            <button
              type="button"
              disabled={
                filteredData.length === 0
              }
              onClick={() =>
                printTable(
                  columns,
                  rows
                )
              }
              className="
                inline-flex
                items-center
                justify-center
                gap-2
                rounded-xl
                border
                border-[var(--erp-tone-ddd9e1)]
                bg-card
                px-4
                py-3
                text-sm
                font-semibold
                text-[var(--erp-arb-473b50)]
                shadow-sm
                transition
                hover:bg-[var(--erp-panel-tone-f7f6f7)]
                disabled:cursor-not-allowed
                disabled:opacity-50
              "
            >
              <Printer size={17} />
              Print
            </button>

            {hasFilter && (
              <button
                type="button"
                onClick={resetFilter}
                className="
                  ml-auto
                  inline-flex
                  items-center
                  gap-1.5
                  rounded-xl
                  px-3
                  py-2.5
                  text-sm
                  font-semibold
                  text-[var(--erp-legacy-7a4e73)]
                  transition
                  hover:bg-[var(--erp-panel-tone-efedf0)]
                "
              >
                <X size={15} />
                Reset Filter
              </button>
            )}
          </div>
        </div>

        {/* INFO FILTER */}

        <div
          className="
            mt-4
            flex
            flex-col
            gap-2
            border-t
            border-[var(--erp-tone-f0eef1)]
            pt-4
            text-xs
            sm:flex-row
            sm:items-center
            sm:justify-between
          "
        >
          <p className="text-gray-500">
            Menampilkan{" "}
            <span className="font-semibold text-[var(--erp-arb-473b50)]">
              {formatNumber(
                filteredData.length
              )}
            </span>{" "}
            dari{" "}
            <span className="font-semibold text-[var(--erp-arb-473b50)]">
              {formatNumber(
                data.length
              )}
            </span>{" "}
            barang
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {statusFilters.length > 0 ? (
              <>
                <span className="text-gray-400">
                  Filter:
                </span>

                {statusFilters.map(
                  (status) => (
                    <span
                      key={status}
                      className="
                        rounded-full
                        bg-[var(--erp-panel-tone-efedf0)]
                        px-2.5
                        py-1
                        font-semibold
                        text-[var(--erp-legacy-7a4e73)]
                      "
                    >
                      {status === "AMAN"
                        ? "Aman"
                        : status ===
                          "MENIPIS"
                        ? "Menipis"
                        : "Habis"}
                    </span>
                  )
                )}
              </>
            ) : (
              <span className="text-gray-400">
                Semua status
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ================================================= */}
      {/* TABLE */}
      {/* ================================================= */}

      <div
        className="
          overflow-hidden
          rounded-2xl
          border
          border-[var(--erp-tone-e3e0e6)]
          bg-card
          shadow-sm
        "
      >
        {/* TABLE HEADER */}

        <div
          className="
            flex
            flex-col
            gap-2
            border-b
            border-[var(--erp-tone-e9e7ea)]
            px-5
            py-4
            md:flex-row
            md:items-center
            md:justify-between
            md:px-6
          "
        >
          <div>
            <h2 className="font-semibold text-[var(--erp-arb-281d30)]">
              Daftar Inventory
            </h2>

            <p className="mt-1 text-xs text-gray-500">
              Detail stok dan nilai persediaan
              barang
            </p>
          </div>

          <div
            className="
              w-fit
              rounded-full
              bg-[var(--erp-panel-tone-efedf0)]
              px-3
              py-1
              text-xs
              font-semibold
              text-[var(--erp-legacy-7a4e73)]
            "
          >
            {formatNumber(
              filteredData.length
            )}{" "}
            Item
          </div>
        </div>

        {/* TABLE */}

        <div className="overflow-x-auto">
          <table className="min-w-[1050px] w-full text-sm">
            <thead className="bg-[var(--erp-panel-tone-f7f6f7)]">
              <tr className="border-b border-[var(--erp-tone-e9e7ea)]">
                <th className="w-16 px-5 py-4 text-center font-semibold text-[var(--erp-arb-473b50)]">
                  No
                </th>

                <th className="px-5 py-4 text-left font-semibold text-[var(--erp-arb-473b50)]">
                  Kode
                </th>

                <th className="px-5 py-4 text-left font-semibold text-[var(--erp-arb-473b50)]">
                  Nama Barang
                </th>

                <th className="px-5 py-4 text-left font-semibold text-[var(--erp-arb-473b50)]">
                  Kategori
                </th>

                <th className="px-5 py-4 text-right font-semibold text-[var(--erp-arb-473b50)]">
                  Stock
                </th>

                <th className="px-5 py-4 text-right font-semibold text-[var(--erp-arb-473b50)]">
                  Harga
                </th>

                <th className="px-5 py-4 text-right font-semibold text-[var(--erp-arb-473b50)]">
                  Nilai Asset
                </th>

                <th className="px-5 py-4 text-center font-semibold text-[var(--erp-arb-473b50)]">
                  Status
                </th>
              </tr>
            </thead>

            <tbody>
              {filteredData.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-5 py-14 text-center"
                  >
                    <div className="flex flex-col items-center">
                      <div
                        className="
                          mb-3
                          flex
                          h-14
                          w-14
                          items-center
                          justify-center
                          rounded-full
                          bg-[var(--erp-panel-tone-efedf0)]
                          text-[var(--erp-legacy-7a4e73)]
                        "
                      >
                        <Package size={25} />
                      </div>

                      <p className="font-semibold text-gray-700">
                        Tidak ada data inventory
                      </p>

                      <p className="mt-1 text-sm text-gray-400">
                        Coba ubah pencarian atau
                        filter status
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredData.map(
                  (
                    item: any,
                    index: number
                  ) => {
                    const stock =
                      Number(
                        item.endingStock ?? 0
                      );

                    const price =
                      Number(
                        item.purchasePrice ??
                          0
                      );

                    const asset =
                      Number(item.endingValue ?? stock * price);

                    const status =
                      getStockStatus(
                        item
                      );

                    const isLowStock =
                      status ===
                      "MENIPIS";

                    return (
                      <tr
                        key={item.id}
                        className="
                          border-b
                          border-[var(--erp-tone-f0eef1)]
                          transition
                          hover:bg-[#FBFBFB]
                        "
                      >
                        {/* NO */}

                        <td className="px-5 py-4 text-center text-gray-500">
                          {index + 1}
                        </td>

                        {/* KODE */}

                        <td className="px-5 py-4">
                          <span className="font-semibold text-[var(--erp-arb-281d30)]">
                            {item.code ??
                              "-"}
                          </span>
                        </td>

                        {/* NAMA */}

                        <td className="px-5 py-4">
                          <div className="font-semibold text-[var(--erp-arb-281d30)]">
                            {item.name ??
                              "-"}
                          </div>
                        </td>

                        {/* KATEGORI */}

                        <td className="px-5 py-4">
                          <span
                            className="
                              inline-flex
                              rounded-full
                              bg-[var(--erp-panel-tone-efedf0)]
                              px-3
                              py-1
                              text-xs
                              font-semibold
                              text-[var(--erp-legacy-7a4e73)]
                            "
                          >
                            {getCategory(
                              item
                            )}
                          </span>
                        </td>

                        {/* STOCK */}

                        <td className="px-5 py-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {isLowStock && (
                              <AlertTriangle
                                size={15}
                                className="text-amber-500"
                              />
                            )}

                            {status ===
                              "HABIS" && (
                              <AlertTriangle
                                size={15}
                                className="text-red-500"
                              />
                            )}

                            <span
                              className={`
                                font-semibold
                                ${
                                  status ===
                                  "HABIS"
                                    ? "text-red-600"
                                    : status ===
                                      "MENIPIS"
                                    ? "text-amber-600"
                                    : "text-[var(--erp-arb-281d30)]"
                                }
                              `}
                            >
                              {formatNumber(
                                stock
                              )}
                            </span>
                          </div>
                        </td>

                        {/* HARGA */}

                        <td className="whitespace-nowrap px-5 py-4 text-right text-gray-600">
                          {formatRupiah(
                            price
                          )}
                        </td>

                        {/* ASSET */}

                        <td className="whitespace-nowrap px-5 py-4 text-right">
                          <span className="font-semibold text-[var(--erp-legacy-7a4e73)]">
                            {formatRupiah(
                              asset
                            )}
                          </span>
                        </td>

                        {/* STATUS */}

                        <td className="px-5 py-4 text-center">
                          <StatusBadge
                            status={status}
                          />
                        </td>
                      </tr>
                    );
                  }
                )
              )}
            </tbody>
          </table>
        </div>

        {/* ================================================= */}
        {/* FOOTER */}
        {/* ================================================= */}

        <div
          className="
            border-t
            border-[var(--erp-tone-e9e7ea)]
            bg-[var(--erp-panel-tone-f7f6f7)]
            px-5
            py-4
            md:px-6
          "
        >
          <div
            className="
              flex
              flex-col
              gap-2
              text-sm
              md:flex-row
              md:items-center
              md:justify-between
            "
          >
            <div className="text-gray-500">
              Menampilkan{" "}
              <span className="font-semibold text-[var(--erp-arb-473b50)]">
                {formatNumber(
                  filteredData.length
                )}
              </span>{" "}
              barang
            </div>

            <div className="font-semibold text-[var(--erp-arb-473b50)]">
              Total Asset:{" "}
              <span className="text-[var(--erp-legacy-7a4e73)]">
                {formatRupiah(
                  totalAsset
                )}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}