
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock3,
  RefreshCw,
  Search,
  Trash2,
  XCircle,
  CalendarDays,
  Package,
  Wallet,
  X,
  AlertCircle,
  Check,
} from "lucide-react";

type Waste = {
  id: number;
  number: string;
  trxDate: string;
  outletId: number;
  outlet?: {
    id: number;
    code: string;
    name: string;
  } | null;
  barangId: number;
  barang?: {
    id: number;
    code: string;
    name: string;
    category: string | null;
    unit: string | null;
  } | null;
  type: string;
  status: string;
  qtyProcessed: number;
  wasteQty: number;
  netQty: number;
  unitCost: number;
  totalCost: number;
  note: string | null;
  user?: {
    id: number;
    username: string;
    fullname: string | null;
  } | null;
};

type CurrentUser = {
  id?: number;
  username?: string;
  fullname?: string | null;
  role?: string | null;
  roles?: string[];
};

function formatNumber(value: number) {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

function formatDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "-";

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

function getCurrentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function getMonthKey(value: string) {
  if (!value) return "";

  const match = String(value).match(/^(\d{4})-(\d{2})/);
  if (match) return `${match[1]}-${match[2]}`;

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";

  return `${parsed.getFullYear()}-${String(
    parsed.getMonth() + 1
  ).padStart(2, "0")}`;
}

function formatMonth(value: string) {
  if (value === "all") return "Semua Bulan";

  const [year, month] = value.split("-").map(Number);
  if (!year || !month) return value;

  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
  }).format(new Date(year, month - 1, 1));
}

function normalizeRole(value: unknown) {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
}

function extractCurrentUser(result: any): CurrentUser | null {
  if (!result) return null;

  const candidates = [
    result,
    result.user,
    result.currentUser,
    result.data?.user,
    result.data?.currentUser,
    result.data,
  ];

  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== "object") continue;

    if (
      candidate.role ||
      candidate.roles ||
      candidate.username ||
      candidate.fullname
    ) {
      return {
        id:
          typeof candidate.id === "number"
            ? candidate.id
            : undefined,
        username:
          typeof candidate.username === "string"
            ? candidate.username
            : undefined,
        fullname:
          typeof candidate.fullname === "string"
            ? candidate.fullname
            : candidate.fullname === null
              ? null
              : undefined,
        role:
          typeof candidate.role === "string"
            ? candidate.role
            : null,
        roles: Array.isArray(candidate.roles)
          ? candidate.roles
              .filter((role: unknown) => typeof role === "string")
              .map((role: string) => normalizeRole(role))
          : undefined,
      };
    }
  }

  return null;
}

function extractRoleFromWasteResponse(result: any): CurrentUser | null {
  if (!result || typeof result !== "object") return null;

  const directRole = normalizeRole(result.role);
  if (directRole) return { role: directRole };

  const nestedRole = normalizeRole(result.data?.role);
  if (nestedRole) return { role: nestedRole };

  if (result.isOutletAdmin === true) {
    return { role: "OUTLET_ADMIN" };
  }

  return null;
}

function canDeleteWaste(user: CurrentUser | null) {
  if (!user) return false;

  const primaryRole = normalizeRole(user.role);

  if (
    primaryRole === "ADMIN" ||
    primaryRole === "OUTLET_ADMIN"
  ) {
    return true;
  }

  if (Array.isArray(user.roles)) {
    return user.roles.some((role) => {
      const normalized = normalizeRole(role);
      return (
        normalized === "ADMIN" ||
        normalized === "OUTLET_ADMIN"
      );
    });
  }

  return false;
}

function PackageMinusIcon() {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M16.5 9.4 7.55 4.48" />
      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
      <path d="m3.3 7 8.7 5 8.7-5" />
      <path d="M12 22V12" />
      <path d="M16 16h4" />
    </svg>
  );
}

export default function WasteApprovalPage() {
  const [data, setData] = useState<Waste[]>([]);
  const [loading, setLoading] = useState(true);

  const [approvingId, setApprovingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [currentUser, setCurrentUser] =
    useState<CurrentUser | null>(null);

  const [selectedMonth, setSelectedMonth] =
    useState(getCurrentMonth());

  const loadCurrentUser = useCallback(async () => {
    try {
      const response = await fetch("/api/me", {
        method: "GET",
        cache: "no-store",
        credentials: "include",
      });

      if (response.ok) {
        const result = await response.json();
        const user = extractCurrentUser(result);
        if (user) setCurrentUser(user);
      }
    } catch {
      // Role tetap dicoba dari response API Waste.
    }
  }, []);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      // Jangan batasi data API berdasarkan bulan.
      // Seluruh transaksi PENDING tetap dimuat.
      const response = await fetch(
        "/api/outlet/waste?month=all&status=PENDING",
        {
          method: "GET",
          cache: "no-store",
          credentials: "include",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Gagal mengambil data Waste."
        );
      }

      const userFromWaste = extractRoleFromWasteResponse(result);

      if (userFromWaste) {
        setCurrentUser((current) => current || userFromWaste);
      }

      const pending = Array.isArray(result.data)
        ? result.data.filter(
            (item: Waste) =>
              String(item.status).toUpperCase() === "PENDING"
          )
        : [];

      setData(pending);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal mengambil data Waste."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCurrentUser();
  }, [loadCurrentUser]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const canDelete = useMemo(
    () => canDeleteWaste(currentUser),
    [currentUser]
  );

  const monthOptions = useMemo(() => {
    const options: string[] = [];
    const now = new Date();

    for (let offset = 0; offset < 24; offset++) {
      const date = new Date(
        now.getFullYear(),
        now.getMonth() - offset,
        1
      );

      options.push(
        `${date.getFullYear()}-${String(
          date.getMonth() + 1
        ).padStart(2, "0")}`
      );
    }

    return options;
  }, []);

  const hasCurrentMonthData = useMemo(() => {
    const currentMonth = getCurrentMonth();

    return data.some(
      (item) => getMonthKey(item.trxDate) === currentMonth
    );
  }, [data]);

  const filteredData = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    // Bila bulan berjalan tidak memiliki data PENDING,
    // tampilkan semua bulan agar halaman tidak kosong.
    const showAllMonths =
      selectedMonth === "all" ||
      (selectedMonth === getCurrentMonth() && !hasCurrentMonthData);

    return data.filter((item) => {
      if (
        !showAllMonths &&
        getMonthKey(item.trxDate) !== selectedMonth
      ) {
        return false;
      }

      if (!keyword) return true;

      return [
        item.number,
        item.outlet?.code,
        item.outlet?.name,
        item.barang?.code,
        item.barang?.name,
        item.type,
        item.user?.fullname,
        item.user?.username,
        item.note,
      ]
        .filter(Boolean)
        .some((value) =>
          String(value).toLowerCase().includes(keyword)
        );
    });
  }, [data, search, selectedMonth, hasCurrentMonthData]);

  const totalWasteQty = useMemo(
    () =>
      filteredData.reduce(
        (sum, item) => sum + Number(item.wasteQty || 0),
        0
      ),
    [filteredData]
  );

  const totalWasteValue = useMemo(
    () =>
      filteredData.reduce(
        (sum, item) => sum + Number(item.totalCost || 0),
        0
      ),
    [filteredData]
  );

  const showingAllFallback =
    selectedMonth === getCurrentMonth() &&
    !hasCurrentMonthData &&
    data.length > 0;

  async function handleApprove(id: number) {
    const item = data.find((row) => row.id === id);
    if (!item) return;

    if (String(item.status).toUpperCase() !== "PENDING") {
      setError(
        `Waste ${item.number} sudah tidak berstatus PENDING.`
      );
      return;
    }

    // Tidak menggunakan window.confirm.
    // Proses approval langsung dijalankan ketika tombol ditekan.
    try {
      setApprovingId(id);
      setError("");
      setSuccess("");

      const response = await fetch(
        `/api/outlet/waste/${id}/approve`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Gagal approve Waste."
        );
      }

      setData((current) =>
        current.filter((row) => row.id !== id)
      );

      setSuccess(`Waste ${item.number} berhasil di-approve.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal approve Waste."
      );
    } finally {
      setApprovingId(null);
    }
  }

  async function handleDelete(id: number) {
    if (!canDelete) {
      setError(
        "Anda tidak memiliki hak untuk menghapus Waste."
      );
      return;
    }

    const item = data.find((row) => row.id === id);
    if (!item) return;

    if (String(item.status).toUpperCase() !== "PENDING") {
      setError(
        `Waste ${item.number} tidak dapat dihapus karena statusnya sudah bukan PENDING.`
      );
      return;
    }

    // Konfirmasi Hapus tetap dipertahankan.
    const confirmed = window.confirm(
      `Hapus Waste ${item.number}?\n\n` +
        `Barang: ${item.barang?.name || "-"}\n` +
        `Waste: ${formatNumber(item.wasteQty)} ${
          item.barang?.unit || ""
        }\n` +
        `Nilai: ${formatCurrency(item.totalCost)}\n\n` +
        `Data Waste PENDING ini akan dihapus. Lanjutkan?`
    );

    if (!confirmed) return;

    try {
      setDeletingId(id);
      setError("");
      setSuccess("");

      const response = await fetch(
        `/api/outlet/waste/${id}`,
        {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Gagal menghapus Waste."
        );
      }

      setData((current) =>
        current.filter((row) => row.id !== id)
      );

      setSuccess(`Waste ${item.number} berhasil dihapus.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal menghapus Waste."
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="min-h-full bg-[#F3F7F4] p-4 md:p-6 lg:p-8">
      <div className="mx-auto max-w-[1700px] space-y-6">

        {/* HEADER */}
        <section className="relative overflow-hidden rounded-[26px] border border-white bg-card p-6 shadow-[0_12px_40px_rgba(24,53,45,0.06)] md:p-8">
          <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-[var(--erp-tone-7a4e73)]/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 right-52 h-48 w-48 rounded-full bg-amber-100/50 blur-3xl" />

          <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
            <div>
              <div className="mb-3 flex items-center gap-2 text-[10px] font-black tracking-[.22em] text-amber-600">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                MGB ERP • CONTROL & APPROVAL
              </div>

              <h1 className="flex items-center gap-3 text-2xl font-black tracking-tight text-[var(--erp-arb-281d30)] md:text-3xl">
                <span className="rounded-2xl bg-gradient-to-br from-[var(--erp-tone-2d2136)] to-[var(--erp-tone-7a4e73)] p-3 text-white shadow-lg shadow-emerald-900/15">
                  <CheckCircle2 size={25} />
                </span>
                Approval Waste Outlet
              </h1>

              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-500">
                Review dan approve transaksi Waste Outlet yang masih
                berstatus PENDING.
              </p>
            </div>

            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[var(--erp-tone-e2dee5)] bg-card px-5 text-xs font-bold text-[var(--erp-arb-493955)] shadow-sm transition hover:border-[var(--erp-tone-7a4e73)] hover:bg-[var(--erp-panel-tone-f6f4f7)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                size={15}
                className={loading ? "animate-spin" : ""}
              />
              Refresh Data
            </button>
          </div>
        </section>

        {/* ALERT */}
        {error && (
          <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <div className="flex-1">
              <p className="text-xs font-bold">Terjadi kesalahan</p>
              <p className="mt-1 text-xs">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => setError("")}
              aria-label="Tutup pesan"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {success && (
          <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-800">
            <CheckCircle2 size={18} />
            <p className="flex-1 text-xs font-semibold">{success}</p>
            <button
              type="button"
              onClick={() => setSuccess("")}
              aria-label="Tutup pesan"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* SUMMARY */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-[var(--erp-tone-e2dee5)] bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[.13em] text-slate-400">
                  Pending
                </p>
                <p className="mt-2 text-3xl font-black text-[var(--erp-arb-281d30)]">
                  {loading ? "—" : formatNumber(filteredData.length)}
                </p>
                <p className="mt-1 text-[10px] text-slate-400">
                  Transaksi menunggu approval
                </p>
              </div>
              <div className="rounded-2xl bg-amber-50 p-3 text-amber-600">
                <Clock3 size={22} />
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--erp-tone-e2dee5)] bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[.13em] text-slate-400">
                  Total Waste
                </p>
                <p className="mt-2 text-3xl font-black text-[var(--erp-arb-281d30)]">
                  {loading ? "—" : formatNumber(totalWasteQty)}
                </p>
                <p className="mt-1 text-[10px] text-slate-400">
                  Qty waste pending
                </p>
              </div>
              <div className="rounded-2xl bg-rose-50 p-3 text-rose-600">
                <PackageMinusIcon />
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--erp-tone-e2dee5)] bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[.13em] text-slate-400">
                  Nilai Waste
                </p>
                <p className="mt-2 text-xl font-black text-[var(--erp-arb-281d30)]">
                  {loading ? "—" : formatCurrency(totalWasteValue)}
                </p>
                <p className="mt-1 text-[10px] text-slate-400">
                  Nilai cost pending
                </p>
              </div>
              <div className="rounded-2xl bg-emerald-50 p-3 text-[var(--erp-legacy-7a4e73)]">
                <Wallet size={22} />
              </div>
            </div>
          </div>
        </section>

        {/* TABLE */}
        <section className="overflow-hidden rounded-[24px] border border-[var(--erp-tone-e2dee5)] bg-card shadow-[0_10px_35px_rgba(24,53,45,0.05)]">
          <div className="flex flex-col gap-4 border-b border-slate-100 p-5 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-black text-[var(--erp-arb-281d30)]">
                  Waste Menunggu Approval
                </h2>

                {canDelete && (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[9px] font-black tracking-wide text-[var(--erp-legacy-7a4e73)]">
                    HAPUS AKTIF
                  </span>
                )}
              </div>

              <p className="mt-1 text-[10px] text-slate-400">
                {filteredData.length} transaksi pending ditampilkan
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              {/* FILTER BULAN */}
              <div className="relative">
                <CalendarDays
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--erp-legacy-7a4e73)]"
                />

                <select
                  value={selectedMonth}
                  onChange={(event) =>
                    setSelectedMonth(event.target.value)
                  }
                  className="h-10 w-full appearance-none rounded-xl border border-[var(--erp-tone-e2dee5)] bg-[#F8FAF8] py-2 pl-9 pr-9 text-xs font-bold text-[var(--erp-arb-493955)] outline-none transition focus:border-[var(--erp-tone-7a4e73)] focus:ring-2 focus:ring-[var(--erp-tone-7a4e73)]/10 sm:w-[220px]"
                >
                  <option value="all">Semua Bulan</option>

                  {monthOptions.map((month) => (
                    <option key={month} value={month}>
                      {formatMonth(month)}
                      {month === getCurrentMonth()
                        ? " • Bulan berjalan"
                        : ""}
                    </option>
                  ))}
                </select>
              </div>

              {/* SEARCH */}
              <div className="relative w-full sm:w-[290px]">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <input
                  type="text"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Cari nomor, outlet, barang..."
                  className="h-10 w-full rounded-xl border border-[var(--erp-tone-e2dee5)] bg-[#F8FAF8] pl-9 pr-3 text-xs text-[var(--erp-arb-312a37)] outline-none transition placeholder:text-slate-400 focus:border-[var(--erp-tone-7a4e73)] focus:ring-2 focus:ring-[var(--erp-tone-7a4e73)]/10"
                />
              </div>
            </div>
          </div>

          {showingAllFallback && (
            <div className="mx-4 mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] text-amber-800">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <p>
                Belum ada transaksi PENDING pada bulan berjalan.
                Untuk mencegah data terlihat kosong, saat ini seluruh
                bulan ditampilkan. Kamu tetap bisa memilih bulan tertentu
                melalui dropdown.
              </p>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1230px] border-collapse">
              <thead>
                <tr className="border-b border-[var(--erp-tone-e2dfe5)] bg-[var(--erp-panel-tone-f8f7f8)]">
                  {[
                    "No",
                    "Transaksi",
                    "Outlet",
                    "Barang",
                    "Qty Proses",
                    "Waste",
                    "Net Qty",
                    "Nilai Waste",
                    "Dibuat Oleh",
                    "Status",
                    "Aksi",
                  ].map((label) => (
                    <th
                      key={label}
                      className="px-4 py-4 text-left text-[9px] font-black uppercase tracking-[.1em] text-[#74867F]"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-16 text-center">
                      <RefreshCw
                        size={22}
                        className="mx-auto animate-spin text-[var(--erp-legacy-7a4e73)]"
                      />
                      <p className="mt-3 text-xs font-semibold text-slate-500">
                        Memuat data Waste...
                      </p>
                    </td>
                  </tr>
                ) : filteredData.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-16 text-center">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--erp-panel-tone-eeecf0)] text-[var(--erp-legacy-7a4e73)]">
                        <CheckCircle2 size={23} />
                      </div>

                      <p className="mt-3 text-xs font-bold text-[var(--erp-arb-403846)]">
                        Tidak ada Waste Pending
                      </p>

                      <p className="mt-1 text-[10px] text-slate-400">
                        Tidak ada transaksi yang sesuai dengan filter.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredData.map((item, index) => {
                    const approving = approvingId === item.id;
                    const deleting = deletingId === item.id;
                    const pending =
                      String(item.status).toUpperCase() === "PENDING";

                    return (
                      <tr
                        key={item.id}
                        className="border-b border-[var(--erp-tone-eceaed)] transition hover:bg-[var(--erp-panel-tone-faf9fa)]"
                      >
                        <td className="px-4 py-3 text-[11px] font-semibold text-slate-400">
                          {index + 1}
                        </td>

                        <td className="px-4 py-3">
                          <p className="text-[11px] font-black text-[var(--erp-arb-403846)]">
                            {item.number}
                          </p>
                          <p className="mt-1 text-[9px] text-slate-400">
                            {formatDate(item.trxDate)}
                          </p>
                        </td>

                        <td className="px-4 py-3">
                          <p className="text-[11px] font-bold text-[var(--erp-arb-403846)]">
                            {item.outlet?.name || "-"}
                          </p>
                          <p className="mt-1 text-[9px] text-slate-400">
                            {item.outlet?.code || "-"}
                          </p>
                        </td>

                        <td className="px-4 py-3">
                          <p className="text-[11px] font-bold text-[var(--erp-arb-403846)]">
                            {item.barang?.name || "-"}
                          </p>
                          <p className="mt-1 text-[9px] text-slate-400">
                            {item.barang?.code || "-"}
                            {item.barang?.category
                              ? ` • ${item.barang.category}`
                              : ""}
                          </p>
                        </td>

                        <td className="px-4 py-3 text-right">
                          <span className="text-[11px] font-bold text-[var(--erp-arb-403846)]">
                            {formatNumber(item.qtyProcessed)}
                          </span>
                          <span className="ml-1 text-[9px] text-slate-400">
                            {item.barang?.unit || ""}
                          </span>
                        </td>

                        <td className="px-4 py-3 text-right">
                          <span className="inline-flex rounded-md bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700">
                            {formatNumber(item.wasteQty)}
                          </span>
                          <span className="ml-1 text-[9px] text-slate-400">
                            {item.barang?.unit || ""}
                          </span>
                        </td>

                        <td className="px-4 py-3 text-right">
                          <span className="text-[11px] font-bold text-[var(--erp-arb-403846)]">
                            {formatNumber(item.netQty)}
                          </span>
                          <span className="ml-1 text-[9px] text-slate-400">
                            {item.barang?.unit || ""}
                          </span>
                        </td>

                        <td className="px-4 py-3 text-right">
                          <p className="text-[11px] font-bold text-[var(--erp-arb-403846)]">
                            {formatCurrency(item.totalCost)}
                          </p>
                          <p className="mt-1 text-[9px] text-slate-400">
                            @ {formatCurrency(item.unitCost)}
                          </p>
                        </td>

                        <td className="px-4 py-3">
                          <p className="max-w-[130px] truncate text-[11px] font-semibold text-[var(--erp-arb-403846)]">
                            {item.user?.fullname ||
                              item.user?.username ||
                              "-"}
                          </p>
                          {item.note && (
                            <p
                              title={item.note}
                              className="mt-1 max-w-[130px] truncate text-[9px] text-slate-400"
                            >
                              {item.note}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3 text-center">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[9px] font-black uppercase tracking-wide text-amber-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                            {item.status}
                          </span>
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleApprove(item.id)}
                              disabled={
                                approving || deleting || !pending
                              }
                              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[var(--erp-tone-2d2136)] to-[var(--erp-tone-7a4e73)] px-3 text-[10px] font-bold text-white shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {approving ? (
                                <RefreshCw
                                  size={13}
                                  className="animate-spin"
                                />
                              ) : (
                                <Check size={13} />
                              )}
                              {approving ? "Proses..." : "Approve"}
                            </button>

                            {canDelete && pending && (
                              <button
                                type="button"
                                onClick={() => handleDelete(item.id)}
                                disabled={approving || deleting}
                                title="Hapus Waste Pending"
                                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-[10px] font-bold text-rose-700 shadow-sm transition hover:border-rose-300 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {deleting ? (
                                  <RefreshCw
                                    size={13}
                                    className="animate-spin"
                                  />
                                ) : (
                                  <Trash2 size={13} />
                                )}
                                {deleting ? "Hapus..." : "Hapus"}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {!loading && filteredData.length > 0 && (
            <div className="flex flex-col gap-2 border-t border-[var(--erp-tone-e5e3e7)] bg-[#FBFBFB] px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[10px] text-slate-500">
                Menampilkan{" "}
                <span className="font-black text-[var(--erp-legacy-7a4e73)]">
                  {filteredData.length}
                </span>{" "}
                transaksi pending
              </p>

              <p className="text-[10px] text-slate-500">
                Total Waste:{" "}
                <span className="font-black text-rose-700">
                  {formatNumber(totalWasteQty)}
                </span>
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
