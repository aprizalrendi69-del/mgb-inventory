"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowDownToLine,
  ArrowUpFromLine,
  Clock3,
  RefreshCw,
  Search,
  X,
  History as HistoryIcon,
  UserRound,
  Database,
  CalendarDays,
  ChevronRight,
} from "lucide-react";

export default function HistoryPage() {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // ==========================================
  // LOAD DATA
  // ==========================================

  async function load() {
    try {
      setLoading(true);

      const res = await fetch("/api/history", {
        cache: "no-store",
      });

      const result = await res.json();

      console.log("HISTORY:", result);

      if (result.success) {
        setData(Array.isArray(result.data) ? result.data : []);
      } else {
        setData([]);
      }
    } catch (error) {
      console.error("LOAD HISTORY ERROR:", error);
      setData([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  // ==========================================
  // USER NAME
  // ==========================================

  function getUserName(item: any) {
    const user = item?.user;
    const createdBy = item?.createdBy;

    const candidates = [
      user?.fullname,
      user?.fullName,
      user?.name,
      user?.username,

      createdBy?.fullname,
      createdBy?.fullName,
      createdBy?.name,
      createdBy?.username,

      item?.fullname,
      item?.fullName,
      item?.userName,
      item?.username,
      item?.createdByName,
      item?.actorName,
    ];

    const found = candidates.find((value) => {
      return (
        value !== null &&
        value !== undefined &&
        String(value).trim() !== ""
      );
    });

    if (found) {
      return String(found).trim();
    }

    if (
      item?.userId !== null &&
      item?.userId !== undefined &&
      String(item.userId).trim() !== ""
    ) {
      return `User #${item.userId}`;
    }

    if (
      item?.createdById !== null &&
      item?.createdById !== undefined &&
      String(item.createdById).trim() !== ""
    ) {
      return `User #${item.createdById}`;
    }

    return "System";
  }

  // ==========================================
  // USER INITIAL
  // ==========================================

  function getUserInitial(item: any) {
    const name = getUserName(item);

    if (!name || name === "System") {
      return "S";
    }

    const words = name
      .trim()
      .split(/\s+/)
      .filter(Boolean);

    if (words.length >= 2) {
      return (
        words[0].charAt(0) +
        words[words.length - 1].charAt(0)
      ).toUpperCase();
    }

    return name.slice(0, 2).toUpperCase();
  }

  // ==========================================
  // USER META
  // ==========================================

  function getUserMeta(item: any) {
    const user = item?.user;
    const createdBy = item?.createdBy;

    return (
      user?.role ||
      user?.position ||
      user?.outlet?.name ||
      user?.outletName ||
      createdBy?.role ||
      createdBy?.position ||
      createdBy?.outlet?.name ||
      item?.outletName ||
      ""
    );
  }

  // ==========================================
  // TRANSACTION TYPE
  // ==========================================

  function getTransactionType(item: any) {
    return String(item?.transactionType ?? "").toUpperCase();
  }

  function isIncoming(item: any) {
    const type = getTransactionType(item);

    return (
      type.includes("IN") ||
      type.includes("MASUK") ||
      type.includes("RECEIVE") ||
      type.includes("RECEIPT")
    );
  }

  function isOutgoing(item: any) {
    const type = getTransactionType(item);

    return (
      type.includes("OUT") ||
      type.includes("KELUAR") ||
      type.includes("DELIVERY")
    );
  }

  function getTransactionLabel(item: any) {
    const type = getTransactionType(item);

    if (
      type.includes("RECEIVE") ||
      type.includes("RECEIPT") ||
      type.includes("MASUK")
    ) {
      return "Barang Masuk";
    }

    if (
      type.includes("DELIVERY") ||
      type.includes("OUT") ||
      type.includes("KELUAR")
    ) {
      return "Barang Keluar";
    }

    return item?.transactionType || "Transaksi";
  }

  // ==========================================
  // DATE FORMAT
  // ==========================================

  function formatDate(value: any) {
    if (!value) return "-";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "-";
    }

    return date.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  function formatTime(value: any) {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "";
    }

    return date.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  // ==========================================
  // FILTER
  // ==========================================

  const filteredData = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) {
      return data;
    }

    return data.filter((item: any) => {
      const type = String(
        item?.transactionType ?? ""
      ).toLowerCase();

      const reference = String(
        item?.reference ?? ""
      ).toLowerCase();

      const description = String(
        item?.description ?? ""
      ).toLowerCase();

      const user = getUserName(item).toLowerCase();

      return (
        type.includes(keyword) ||
        reference.includes(keyword) ||
        description.includes(keyword) ||
        user.includes(keyword)
      );
    });
  }, [data, search]);

  // ==========================================
  // SUMMARY
  // ==========================================

  const totalHistory = data.length;

  const barangMasuk = data.filter((item: any) => {
    return isIncoming(item);
  }).length;

  const barangKeluar = data.filter((item: any) => {
    return isOutgoing(item);
  }).length;

  const aktivitasLain = Math.max(
    totalHistory - barangMasuk - barangKeluar,
    0
  );

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <div className="min-h-full bg-[var(--erp-panel-tone-f6f5f6)] text-[var(--erp-arb-281d30)]">
      {/* ======================================
          PREMIUM TOP HEADER
      ====================================== */}

      <div className="relative overflow-hidden border-b border-[var(--erp-tone-e2dfe5)] bg-card">
        <div className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[var(--erp-panel-tone-efedf0)] blur-3xl" />

        <div className="absolute -bottom-28 left-1/3 h-52 w-52 rounded-full bg-[var(--erp-panel-tone-f3f2f4)] blur-3xl" />

        <div className="relative mx-auto max-w-[1600px] px-5 py-6 md:px-8 md:py-7">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            {/* TITLE */}

            <div className="flex items-center gap-4">
              <div className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[var(--erp-tone-281d30)] text-white shadow-[0_10px_25px_rgba(24,53,45,0.16)]">
                <div className="absolute inset-0 bg-gradient-to-br from-[#5E9887] via-[var(--erp-tone-7a4e73)] to-[var(--erp-tone-281d30)]" />

                <HistoryIcon
                  size={25}
                  strokeWidth={1.8}
                  className="relative"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#6D8B80]">
                  <Database size={12} />
                  Inventory Control
                </div>

                <h1 className="text-2xl font-bold tracking-tight text-[var(--erp-arb-281d30)] md:text-[30px]">
                  History Transaksi
                </h1>

                <p className="mt-1 text-sm text-[var(--erp-arb-80737e)]">
                  Pantau seluruh aktivitas dan pergerakan inventory
                </p>
              </div>
            </div>

            {/* REFRESH */}

            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="group inline-flex h-11 items-center justify-center gap-2 self-start rounded-xl border border-[var(--erp-tone-dcd8e0)] bg-card px-4 text-sm font-semibold text-[var(--erp-arb-473b50)] shadow-[0_4px_14px_rgba(31,72,60,0.05)] transition-all duration-200 hover:border-[#AFCBBE] hover:bg-[var(--erp-panel-tone-f9f8f9)] hover:shadow-[0_8px_20px_rgba(31,72,60,0.08)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                strokeWidth={2}
                className={
                  loading
                    ? "animate-spin text-[var(--erp-legacy-7a4e73)]"
                    : "text-[var(--erp-legacy-7a4e73)] transition-transform duration-300 group-hover:rotate-90"
                }
              />

              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* ======================================
          CONTENT
      ====================================== */}

      <div className="mx-auto max-w-[1600px] px-5 py-6 md:px-8 md:py-7">
        {/* ====================================
            SUMMARY CARDS
        ==================================== */}

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {/* TOTAL */}

          <div className="group relative overflow-hidden rounded-2xl border border-[var(--erp-tone-e2dfe5)] bg-card p-5 shadow-[0_5px_20px_rgba(31,72,60,0.045)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(31,72,60,0.08)]">
            <div className="absolute -right-10 -top-10 h-24 w-24 rounded-full bg-[var(--erp-panel-tone-f3f2f4)] transition-transform duration-300 group-hover:scale-125" />

            <div className="relative flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#83938E]">
                  Total History
                </p>

                <p className="mt-2 text-[30px] font-bold tracking-tight text-[var(--erp-arb-281d30)]">
                  {totalHistory}
                </p>
              </div>

              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                <Activity size={20} />
              </div>
            </div>

            <div className="relative mt-4 flex items-center gap-2 border-t border-[var(--erp-tone-f1eff2)] pt-3 text-xs text-[#8A9994]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--erp-tone-7a4e73)]" />

              Seluruh aktivitas transaksi
            </div>
          </div>

          {/* BARANG MASUK */}

          <div className="group relative overflow-hidden rounded-2xl border border-[var(--erp-tone-e2dfe5)] bg-card p-5 shadow-[0_5px_20px_rgba(31,72,60,0.045)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(31,72,60,0.08)]">
            <div className="absolute -right-10 -top-10 h-24 w-24 rounded-full bg-[var(--erp-panel-tone-f3f2f4)] transition-transform duration-300 group-hover:scale-125" />

            <div className="relative flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#83938E]">
                  Barang Masuk
                </p>

                <p className="mt-2 text-[30px] font-bold tracking-tight text-[var(--erp-arb-513c61)]">
                  {barangMasuk}
                </p>
              </div>

              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f3f2f4)] text-[#783A6E]">
                <ArrowDownToLine size={20} />
              </div>
            </div>

            <div className="relative mt-4 flex items-center gap-2 border-t border-[var(--erp-tone-f1eff2)] pt-3 text-xs text-[#8A9994]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--erp-tone-935389)]" />

              Transaksi penerimaan barang
            </div>
          </div>

          {/* BARANG KELUAR */}

          <div className="group relative overflow-hidden rounded-2xl border border-[var(--erp-tone-e2dfe5)] bg-card p-5 shadow-[0_5px_20px_rgba(31,72,60,0.045)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(31,72,60,0.08)]">
            <div className="absolute -right-10 -top-10 h-24 w-24 rounded-full bg-[#FBF2F0] transition-transform duration-300 group-hover:scale-125" />

            <div className="relative flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#83938E]">
                  Barang Keluar
                </p>

                <p className="mt-2 text-[30px] font-bold tracking-tight text-[#B6534B]">
                  {barangKeluar}
                </p>
              </div>

              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FBF2F0] text-[#B6534B]">
                <ArrowUpFromLine size={20} />
              </div>
            </div>

            <div className="relative mt-4 flex items-center gap-2 border-t border-[var(--erp-tone-f1eff2)] pt-3 text-xs text-[#8A9994]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#C56A61]" />

              Transaksi pengeluaran barang
            </div>
          </div>

          {/* AKTIVITAS LAIN */}

          <div className="group relative overflow-hidden rounded-2xl border border-[var(--erp-tone-e2dfe5)] bg-card p-5 shadow-[0_5px_20px_rgba(31,72,60,0.045)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(31,72,60,0.08)]">
            <div className="absolute -right-10 -top-10 h-24 w-24 rounded-full bg-[var(--erp-panel-tone-f3f2f4)] transition-transform duration-300 group-hover:scale-125" />

            <div className="relative flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#83938E]">
                  Aktivitas Lain
                </p>

                <p className="mt-2 text-[30px] font-bold tracking-tight text-[var(--erp-legacy-7a4e73)]">
                  {aktivitasLain}
                </p>
              </div>

              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                <Clock3 size={20} />
              </div>
            </div>

            <div className="relative mt-4 flex items-center gap-2 border-t border-[var(--erp-tone-f1eff2)] pt-3 text-xs text-[#8A9994]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#71988C]" />

              Aktivitas inventory lainnya
            </div>
          </div>
        </div>

        {/* ====================================
            HISTORY PANEL
        ==================================== */}

        <div className="overflow-hidden rounded-2xl border border-[var(--erp-tone-e2dfe5)] bg-card shadow-[0_6px_25px_rgba(31,72,60,0.055)]">
          {/* PANEL HEADER */}

          <div className="border-b border-[var(--erp-tone-ebe9ec)] bg-card px-5 py-5 md:px-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                    <HistoryIcon size={16} />
                  </div>

                  <h2 className="text-base font-bold text-[var(--erp-arb-281d30)]">
                    Riwayat Aktivitas
                  </h2>
                </div>

                <p className="mt-1 pl-10 text-xs text-[#8A9994]">
                  Semua transaksi inventory yang tercatat dalam sistem
                </p>
              </div>

              {/* SEARCH */}

              <div className="relative w-full lg:max-w-[460px]">
                <Search
                  size={17}
                  strokeWidth={2}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8A9994]"
                />

                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari transaksi, referensi, keterangan, atau user..."
                  className="h-11 w-full rounded-xl border border-[var(--erp-tone-dedae1)] bg-[var(--erp-panel-tone-f9f8fa)] pl-10 pr-10 text-sm font-medium text-[var(--erp-arb-473b50)] outline-none transition-all placeholder:text-[#9BA9A4] focus:border-[#6A998A] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/[0.07]"
                />

                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center justify-center rounded-lg p-1 text-[#9BA9A4] transition hover:bg-[var(--erp-panel-tone-efedf0)] hover:text-[var(--erp-legacy-7a4e73)]"
                    title="Hapus pencarian"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            </div>

            {/* RESULT META */}

            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[var(--erp-tone-f1eff2)] pt-4 text-xs text-[#8A9994]">
              <div className="flex items-center gap-2">
                <Database size={14} />

                Menampilkan

                <span className="font-bold text-[var(--erp-arb-473b50)]">
                  {filteredData.length}
                </span>

                dari

                <span className="font-bold text-[var(--erp-arb-473b50)]">
                  {data.length}
                </span>

                transaksi
              </div>

              {search && (
                <div className="flex items-center gap-1.5 rounded-full bg-[var(--erp-panel-tone-efedf0)] px-3 py-1 font-semibold text-[var(--erp-legacy-7a4e73)]">
                  <Search size={12} />
                  Filter aktif
                </div>
              )}
            </div>
          </div>

          {/* ====================================
              TABLE
          ==================================== */}

          <div className="overflow-x-auto">
            <table className="min-w-[1180px] w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--erp-tone-e8e6ea)] bg-[var(--erp-panel-tone-f8f7f9)]">
                  <th className="w-[70px] px-5 py-4 text-center text-[11px] font-bold uppercase tracking-[0.1em] text-[#789087]">
                    No
                  </th>

                  <th className="px-5 py-4 text-left text-[11px] font-bold uppercase tracking-[0.1em] text-[#789087]">
                    Waktu
                  </th>

                  <th className="px-5 py-4 text-left text-[11px] font-bold uppercase tracking-[0.1em] text-[#789087]">
                    Jenis Transaksi
                  </th>

                  <th className="px-5 py-4 text-left text-[11px] font-bold uppercase tracking-[0.1em] text-[#789087]">
                    Referensi
                  </th>

                  <th className="px-5 py-4 text-left text-[11px] font-bold uppercase tracking-[0.1em] text-[#789087]">
                    Keterangan
                  </th>

                  <th className="px-5 py-4 text-left text-[11px] font-bold uppercase tracking-[0.1em] text-[#789087]">
                    User
                  </th>
                </tr>
              </thead>

              <tbody>
                {/* LOADING */}

                {loading && (
                  <tr>
                    <td colSpan={6} className="px-5 py-20">
                      <div className="flex flex-col items-center justify-center">
                        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                          <RefreshCw
                            size={21}
                            className="animate-spin"
                          />
                        </div>

                        <p className="text-sm font-semibold text-[var(--erp-arb-624e5f)]">
                          Memuat history transaksi...
                        </p>

                        <p className="mt-1 text-xs text-[#9AA7A2]">
                          Mengambil data terbaru dari sistem
                        </p>
                      </div>
                    </td>
                  </tr>
                )}

                {/* EMPTY */}

                {!loading && filteredData.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-20">
                      <div className="flex flex-col items-center justify-center">
                        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--erp-tone-e2dfe5)] bg-[var(--erp-panel-tone-f5f3f6)] text-[#719389]">
                          {search ? (
                            <Search size={26} />
                          ) : (
                            <HistoryIcon size={27} />
                          )}
                        </div>

                        <p className="text-sm font-bold text-[var(--erp-arb-473b50)]">
                          {search
                            ? "Data tidak ditemukan"
                            : "Belum ada history transaksi"}
                        </p>

                        <p className="mt-1 max-w-md text-center text-xs leading-5 text-[#9AA7A2]">
                          {search
                            ? "Coba gunakan kata pencarian yang berbeda."
                            : "Riwayat aktivitas transaksi akan muncul di sini setelah ada aktivitas inventory."}
                        </p>
                      </div>
                    </td>
                  </tr>
                )}

                {/* DATA */}

                {!loading &&
                  filteredData.map(
                    (item: any, index: number) => {
                      const incoming = isIncoming(item);
                      const outgoing = isOutgoing(item);
                      const userName = getUserName(item);
                      const userMeta = getUserMeta(item);

                      return (
                        <tr
                          key={
                            item?.id ??
                            `${item?.reference ?? "history"}-${item?.createdAt ?? "date"}-${index}`
                          }
                          className="group border-b border-[var(--erp-tone-f0eef1)] transition-colors duration-150 hover:bg-[#FBFBFB]"
                        >
                          {/* NO */}

                          <td className="px-5 py-4 text-center">
                            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-f5f4f5)] text-xs font-semibold text-[#82928C] transition-colors group-hover:bg-[var(--erp-panel-tone-efedf0)] group-hover:text-[var(--erp-legacy-7a4e73)]">
                              {index + 1}
                            </span>
                          </td>

                          {/* WAKTU */}

                          <td className="whitespace-nowrap px-5 py-4">
                            <div className="flex items-start gap-2.5">
                              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-f4f3f5)] text-[#6E8A80]">
                                <CalendarDays size={15} />
                              </div>

                              <div>
                                <div className="font-semibold text-[var(--erp-arb-473b50)]">
                                  {formatDate(item?.createdAt)}
                                </div>

                                {formatTime(item?.createdAt) && (
                                  <div className="mt-0.5 text-[11px] text-[#98A6A1]">
                                    {formatTime(item?.createdAt)}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* JENIS */}

                          <td className="px-5 py-4">
                            {incoming ? (
                              <span className="inline-flex items-center gap-2 rounded-lg border border-[var(--erp-tone-e1dde4)] bg-[var(--erp-panel-tone-f4f3f5)] px-3 py-1.5 text-xs font-bold text-[var(--erp-arb-563f68)]">
                                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[var(--erp-panel-tone-e6e2e9)]">
                                  <ArrowDownToLine size={12} />
                                </span>

                                {getTransactionLabel(item)}
                              </span>
                            ) : outgoing ? (
                              <span className="inline-flex items-center gap-2 rounded-lg border border-[#F0DCD9] bg-[#FCF3F1] px-3 py-1.5 text-xs font-bold text-[#A94F47]">
                                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#F5E2DF]">
                                  <ArrowUpFromLine size={12} />
                                </span>

                                {getTransactionLabel(item)}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-2 rounded-lg border border-[var(--erp-tone-e2dfe5)] bg-[var(--erp-panel-tone-f4f2f5)] px-3 py-1.5 text-xs font-bold text-[#755670]">
                                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[var(--erp-panel-tone-e8e5eb)]">
                                  <Activity size={12} />
                                </span>

                                {getTransactionLabel(item)}
                              </span>
                            )}
                          </td>

                          {/* REFERENSI */}

                          <td className="max-w-[220px] px-5 py-4">
                            <div className="flex items-center gap-2">
                              <span className="max-w-[190px] truncate font-bold text-[var(--erp-arb-3b2f45)]">
                                {item?.reference || "-"}
                              </span>

                              {item?.reference && (
                                <ChevronRight
                                  size={14}
                                  className="shrink-0 text-[#B0BCB7] transition-transform group-hover:translate-x-0.5"
                                />
                              )}
                            </div>
                          </td>

                          {/* KETERANGAN */}

                          <td className="max-w-[390px] px-5 py-4">
                            <div
                              className="truncate text-sm text-[var(--erp-arb-756873)]"
                              title={item?.description || "-"}
                            >
                              {item?.description || "-"}
                            </div>
                          </td>

                          {/* USER */}

                          <td className="min-w-[230px] px-5 py-4">
                            <div className="flex items-center gap-3">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#5E9887] to-[var(--erp-tone-4a3957)] text-[11px] font-bold text-white shadow-sm">
                                {getUserInitial(item)}
                              </div>

                              <div className="min-w-0">
                                <div className="truncate text-sm font-bold text-[var(--erp-arb-473b50)]">
                                  {userName}
                                </div>

                                <div className="mt-0.5 flex items-center gap-1 text-[10px] font-medium uppercase tracking-[0.06em] text-[#9AA7A2]">
                                  <UserRound size={10} />

                                  {userMeta || "Pengguna Sistem"}
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    }
                  )}
              </tbody>
            </table>
          </div>

          {/* ====================================
              FOOTER
          ==================================== */}

          {!loading && filteredData.length > 0 && (
            <div className="flex flex-col gap-2 border-t border-[var(--erp-tone-ebe9ec)] bg-[#FBFBFB] px-5 py-3.5 text-xs text-[#8A9994] sm:flex-row sm:items-center sm:justify-between md:px-6">
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--erp-tone-8c6085)]" />

                Data history tersinkron dengan sistem inventory
              </div>

              <div className="font-medium text-[#82928C]">
                {filteredData.length} transaksi ditampilkan
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}