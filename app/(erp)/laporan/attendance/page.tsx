"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  Clock3,
  FileDown,
  FileSpreadsheet,
  Link2,
  Printer,
  RefreshCw,
  Search,
  UserCheck,
  Users,
  UserX,
  X,
} from "lucide-react";

import { exportAttendanceExcel } from "@/lib/exportAttendanceExcel";
import { exportAttendancePdf } from "@/lib/exportAttendancePdf";

const months = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

type AttendanceReport = {
  id: number;
  nik?: string;
  name?: string;
  position?: string;
  department?: string;
  totalHadir?: number;
  totalSelesai?: number;
  totalBelumPulang?: number;
};

function formatNumber(value: number) {
  return Number(value ?? 0).toLocaleString("id-ID");
}

function initials(name?: string) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "K";
  return parts.slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

export default function LaporanAttendance() {
  const [data, setData] = useState<AttendanceReport[]>([]);
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [year, setYear] = useState(new Date().getFullYear());
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const res = await fetch(
        `/api/laporan/attendance?month=${month}&year=${year}`,
        { cache: "no-store" },
      );

      const json = await res.json();

      if (!res.ok || !json.success) {
        throw new Error(json.message || "Laporan attendance gagal dimuat.");
      }

      setData(Array.isArray(json.data) ? json.data : []);
    } catch (err) {
      console.error("Gagal mengambil laporan attendance:", err);
      setError(err instanceof Error ? err.message : "Terjadi kesalahan saat memuat laporan.");
      setData([]);
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    void load();
  }, [load]);

  const totalHadir = useMemo(
    () => data.reduce((sum, item) => sum + Number(item.totalHadir ?? 0), 0),
    [data],
  );

  const totalSelesai = useMemo(
    () => data.reduce((sum, item) => sum + Number(item.totalSelesai ?? 0), 0),
    [data],
  );

  const totalBelumPulang = useMemo(
    () => data.reduce((sum, item) => sum + Number(item.totalBelumPulang ?? 0), 0),
    [data],
  );

  const filteredData = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase("id-ID");
    if (!keyword) return data;

    return data.filter((item) =>
      [item.name, item.nik, item.position, item.department]
        .some((value) => String(value ?? "").toLocaleLowerCase("id-ID").includes(keyword)),
    );
  }, [data, search]);

  function handleExportExcel() {
    if (!data.length || loading) return;
    exportAttendanceExcel(data, month, year);
  }

  function handleExportPdf() {
    if (!data.length || loading) return;
    exportAttendancePdf(data, month, year);
  }

  function handlePrint() {
    if (!data.length || loading) return;

    const columns = [
      "NIK",
      "Nama Karyawan",
      "Jabatan",
      "Department",
      "Hadir",
      "Selesai",
      "Belum Pulang",
    ];

    const rows = data.map((item) => [
      item.nik ?? "-",
      item.name ?? "-",
      item.position ?? "-",
      item.department ?? "-",
      Number(item.totalHadir ?? 0),
      Number(item.totalSelesai ?? 0),
      Number(item.totalBelumPulang ?? 0),
    ]);

    import("@/lib/print").then(({ printTable }) => printTable(columns, rows));
  }

  const exportDisabled = data.length === 0 || loading;

  return (
    <div className="min-h-full space-y-6 pb-10 text-slate-800 dark:text-slate-100">
      {/* PAGE HEADER */}
      <section className="relative overflow-hidden rounded-[26px] border border-[var(--erp-tone-e3dfe6)] bg-gradient-to-br from-white via-[#FCFCFC] to-[var(--erp-tone-f2f0f4)] p-5 shadow-[0_8px_30px_rgba(24,53,45,0.045)] sm:p-7 dark:border-[var(--erp-tone-362f3c)] dark:from-[var(--erp-tone-17131a)] dark:via-[var(--erp-tone-1b161f)] dark:to-[var(--erp-tone-211b25)]">
        <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full bg-[var(--erp-panel-tone-e6e2e9)]/70 blur-3xl dark:bg-[var(--erp-tone-3b2f45)]/35" />
        <div className="pointer-events-none absolute bottom-0 right-1/3 h-24 w-24 rounded-full bg-white/80 blur-2xl dark:bg-[#A8D6B8]/10" />

        <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--erp-tone-3a2b45)] to-[var(--erp-tone-7a4e73)] text-white shadow-lg shadow-[var(--erp-legacy-3a2b45)]/15">
              <CalendarDays size={25} strokeWidth={1.9} />
            </div>
            <div>
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-[var(--erp-tone-dfdbe3)] bg-white/80 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--erp-legacy-7a4e73)] dark:bg-[var(--erp-tone-1f1923)]/80 dark:border-[var(--erp-tone-3e3545)] dark:text-[#8BC5A2]">
                  Human Resources
                </span>
                <span className="text-xs font-medium text-slate-400 dark:text-slate-500">Laporan & Analitik</span>
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight text-[var(--erp-arb-281d30)] sm:text-[30px] dark:text-[var(--erp-arb-e8e5eb)]">
                Laporan Attendance
              </h1>
              <p className="mt-1.5 max-w-xl text-sm leading-6 text-slate-500 dark:text-slate-400">
                Pantau rekap kehadiran, status check-out, dan aktivitas absensi karyawan berdasarkan periode.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex h-11 items-center justify-center gap-2 self-start rounded-xl border border-[var(--erp-tone-dedae2)] bg-card px-4 text-sm font-bold text-[var(--erp-arb-4b3c57)] shadow-sm transition hover:border-[#AFCDBB] hover:bg-[#F6FAF7] disabled:cursor-not-allowed disabled:opacity-60 md:self-center dark:border-[var(--erp-tone-3d3444)] dark:bg-[var(--erp-tone-17131a)] dark:text-[#A8D6B8] dark:hover:border-[var(--erp-tone-765671)] dark:hover:bg-[var(--erp-tone-241e28)]"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            {loading ? "Memuat..." : "Refresh Data"}
          </button>
        </div>
      </section>

      {/* SUMMARY CARDS */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="Total Karyawan"
          value={formatNumber(data.length)}
          note="Karyawan dalam rekap periode"
          icon={<Users size={20} />}
          tone="green"
        />
        <SummaryCard
          label="Total Hadir"
          value={formatNumber(totalHadir)}
          note="Akumulasi kehadiran"
          icon={<UserCheck size={20} />}
          tone="blue"
        />
        <SummaryCard
          label="Sudah Selesai"
          value={formatNumber(totalSelesai)}
          note="Sudah melakukan check-out"
          icon={<Clock3 size={20} />}
          tone="teal"
        />
        <SummaryCard
          label="Belum Pulang"
          value={formatNumber(totalBelumPulang)}
          note="Masih belum check-out"
          icon={<UserX size={20} />}
          tone={totalBelumPulang > 0 ? "amber" : "green"}
        />
      </section>

      {/* PERIOD & EXPORT */}
      <section className="overflow-hidden rounded-[22px] border border-[var(--erp-tone-e3e0e6)] bg-card shadow-[0_5px_22px_rgba(24,53,45,0.04)] dark:bg-[var(--erp-tone-17131a)] dark:border-[var(--erp-tone-362f3c)]">
        <div className="grid gap-6 p-5 lg:grid-cols-[1fr_auto] lg:items-end lg:p-6">
          <div>
            <div className="mb-4">
              <h2 className="text-sm font-extrabold text-[var(--erp-arb-281d30)] dark:text-[var(--erp-arb-e8e5eb)]">Periode Laporan</h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Tentukan bulan dan tahun attendance yang ingin ditampilkan.</p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">Bulan</span>
                <select
                  value={month}
                  onChange={(e) => setMonth(Number(e.target.value))}
                  className="h-11 min-w-[180px] rounded-xl border border-[var(--erp-tone-dfdbe2)] bg-[#FAFCFA] px-3.5 text-sm font-semibold text-slate-700 outline-none transition focus:border-[var(--erp-tone-7a4e73)] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10 dark:border-[var(--erp-tone-3d3444)] dark:bg-[var(--erp-tone-1d1921)] dark:text-slate-200 dark:focus:bg-[var(--erp-tone-241e28)]"
                >
                  {months.map((monthName, index) => (
                    <option className="bg-card text-slate-800 dark:bg-[var(--erp-tone-1d1921)] dark:text-slate-100" key={monthName} value={index + 1}>{monthName}</option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">Tahun</span>
                <input
                  type="number"
                  value={year}
                  min={2000}
                  max={2100}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="h-11 w-full min-w-[130px] rounded-xl border border-[var(--erp-tone-dfdbe2)] bg-[#FAFCFA] px-3.5 text-sm font-semibold text-slate-700 outline-none transition focus:border-[var(--erp-tone-7a4e73)] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10 dark:border-[var(--erp-tone-3d3444)] dark:bg-[var(--erp-tone-1d1921)] dark:text-slate-200 dark:focus:bg-[var(--erp-tone-241e28)]"
                />
              </label>
            </div>
          </div>

          <div>
            <div className="mb-4">
              <h2 className="text-sm font-extrabold text-[var(--erp-arb-281d30)] dark:text-[var(--erp-arb-e8e5eb)]">Export & Cetak</h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Unduh atau cetak rekap periode terpilih.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportPdf}
                disabled={exportDisabled}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-[var(--erp-tone-433251)] to-[var(--erp-tone-7a4e73)] px-4 text-sm font-bold text-white shadow-md shadow-[var(--erp-arb-433251)]/15 transition hover:-translate-y-0.5 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0"
              >
                <FileDown size={16} /> PDF
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                disabled={exportDisabled}
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-[var(--erp-tone-dedae2)] bg-card px-4 text-sm font-bold text-[var(--erp-arb-4b3c57)] transition hover:border-[#AFCDBB] hover:bg-[#F5F9F6] disabled:cursor-not-allowed disabled:opacity-45 dark:border-[var(--erp-tone-3d3444)] dark:bg-[var(--erp-tone-17131a)] dark:text-[#A8D6B8] dark:hover:border-[var(--erp-tone-765671)] dark:hover:bg-[var(--erp-tone-241e28)]"
              >
                <FileSpreadsheet size={16} /> Excel
              </button>
              <button
                type="button"
                onClick={handlePrint}
                disabled={exportDisabled}
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-[var(--erp-tone-dedae2)] bg-card px-4 text-sm font-bold text-[var(--erp-arb-4b3c57)] transition hover:border-[#AFCDBB] hover:bg-[#F5F9F6] disabled:cursor-not-allowed disabled:opacity-45 dark:border-[var(--erp-tone-3d3444)] dark:bg-[var(--erp-tone-17131a)] dark:text-[#A8D6B8] dark:hover:border-[var(--erp-tone-765671)] dark:hover:bg-[var(--erp-tone-241e28)]"
              >
                <Printer size={16} /> Print
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-[var(--erp-tone-f0eef1)] bg-[#FAFCFA] px-5 py-3.5 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:bg-[var(--erp-tone-1d1921)] dark:border-[var(--erp-tone-332c38)]">
          <p className="text-slate-500 dark:text-slate-400">
            Periode aktif: <span className="font-bold text-[var(--erp-arb-4b3c57)] dark:text-[#A8D6B8]">{months[month - 1]} {year}</span>
          </p>
          <p className="text-slate-500 dark:text-slate-400">
            <span className="font-bold text-[var(--erp-arb-4b3c57)] dark:text-[#A8D6B8]">{formatNumber(data.length)}</span> karyawan ditemukan
          </p>
        </div>
      </section>

      {/* ATTENDANCE TABLE */}
      <section className="overflow-hidden rounded-[22px] border border-[var(--erp-tone-e3e0e6)] bg-card shadow-[0_5px_22px_rgba(24,53,45,0.04)] dark:bg-[var(--erp-tone-17131a)] dark:border-[var(--erp-tone-362f3c)]">
        <div className="flex flex-col gap-4 border-b border-[var(--erp-tone-eceaed)] px-5 py-5 md:flex-row md:items-center md:justify-between md:px-6 dark:border-[var(--erp-tone-332c38)]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-extrabold tracking-tight text-[var(--erp-arb-281d30)] dark:text-[var(--erp-arb-e8e5eb)]">Rekap Attendance</h2>
              <span className="rounded-full bg-[var(--erp-panel-tone-efedf0)] px-2.5 py-1 text-[10px] font-extrabold text-[var(--erp-legacy-7a4e73)] dark:text-[#8BC5A2] dark:bg-[var(--erp-tone-2d2435)]">
                {formatNumber(filteredData.length)} DATA
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Klik nama karyawan untuk membuka detail attendance.</p>
          </div>

          <div className="relative w-full md:max-w-[320px]">
            <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, NIK, jabatan..."
              className="h-10 w-full rounded-xl border border-[var(--erp-tone-e2dee5)] bg-[#FAFCFA] pl-10 pr-10 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[var(--erp-tone-7a4e73)] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10 dark:border-[var(--erp-tone-3d3444)] dark:bg-[var(--erp-tone-1d1921)] dark:text-slate-200 dark:focus:bg-[var(--erp-tone-241e28)]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Hapus pencarian"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="mx-5 mt-5 flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between md:mx-6 dark:bg-rose-950/30 dark:border-rose-900">
            <p className="text-sm font-medium text-rose-700 dark:text-rose-300">{error}</p>
            <button type="button" onClick={() => void load()} className="shrink-0 text-sm font-bold text-rose-700 underline underline-offset-4 dark:text-rose-300">
              Coba lagi
            </button>
          </div>
        )}

        <div className="relative overflow-x-auto">
          {loading && data.length > 0 && (
            <div className="absolute inset-x-0 top-0 z-10 h-1 overflow-hidden bg-[var(--erp-panel-tone-efedf0)] dark:bg-[var(--erp-tone-2d2435)]">
              <div className="h-full w-1/3 animate-[loadingbar_1.2s_ease-in-out_infinite] rounded-full bg-[var(--erp-tone-7a4e73)]" />
            </div>
          )}

          <table className="w-full min-w-[1040px] text-sm">
            <thead>
              <tr className="bg-[var(--erp-panel-tone-f7f6f7)] text-[11px] uppercase tracking-[0.08em] text-[var(--erp-arb-6d596a)] dark:text-[#A6C5B1] dark:bg-[var(--erp-tone-231e27)]">
                <th className="w-16 px-5 py-4 text-center font-extrabold">No</th>
                <th className="px-5 py-4 text-left font-extrabold">NIK</th>
                <th className="min-w-[245px] px-5 py-4 text-left font-extrabold">Nama Karyawan</th>
                <th className="px-5 py-4 text-left font-extrabold">Jabatan</th>
                <th className="px-5 py-4 text-left font-extrabold">Department</th>
                <th className="px-5 py-4 text-center font-extrabold">Hadir</th>
                <th className="px-5 py-4 text-center font-extrabold">Selesai</th>
                <th className="px-5 py-4 text-center font-extrabold">Belum Pulang</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-[var(--erp-arb-f0eef1)] dark:divide-[var(--erp-arb-332c38)]">
              {loading && data.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-16 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)] dark:text-[#8BC5A2] dark:bg-[var(--erp-tone-2d2435)]">
                        <RefreshCw size={21} className="animate-spin" />
                      </div>
                      <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">Memuat data attendance...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredData.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-16 text-center">
                    <div className="mx-auto flex max-w-sm flex-col items-center">
                      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)] dark:text-[#8BC5A2] dark:bg-[var(--erp-tone-2d2435)]">
                        {search ? <Search size={24} /> : <Users size={24} />}
                      </div>
                      <p className="font-bold text-slate-700 dark:text-slate-200">
                        {search ? "Karyawan tidak ditemukan" : "Belum ada data attendance"}
                      </p>
                      <p className="mt-1 text-sm leading-6 text-slate-400 dark:text-slate-500">
                        {search
                          ? "Coba gunakan kata kunci nama, NIK, jabatan, atau department lain."
                          : `Tidak ada data attendance untuk periode ${months[month - 1]} ${year}.`}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredData.map((employee, index) => {
                  const hadir = Number(employee.totalHadir ?? 0);
                  const selesai = Number(employee.totalSelesai ?? 0);
                  const belumPulang = Number(employee.totalBelumPulang ?? 0);

                  return (
                    <tr
                      key={employee.id}
                      className="group transition-colors hover:bg-[var(--erp-panel-tone-faf9fa)] dark:hover:bg-[var(--erp-tone-231d27)]"
                    >
                      <td className="px-5 py-4 text-center text-xs font-semibold tabular-nums text-slate-400 dark:text-slate-500">
                        {index + 1}
                      </td>

                      <td className="px-5 py-4">
                        <span className="rounded-lg bg-slate-100 px-2.5 py-1.5 font-mono text-xs font-bold text-slate-600 dark:text-slate-300 dark:bg-slate-800">
                          {employee.nik ?? "-"}
                        </span>
                      </td>

                      <td className="px-5 py-3.5">
                        <Link
                          href={`/laporan/attendance/${employee.id}`}
                          title={`Buka detail attendance ${employee.name ?? "karyawan"}`}
                          aria-label={`Buka detail attendance ${employee.name ?? "karyawan"}`}
                          className="group/link inline-flex max-w-full items-center gap-3 rounded-xl py-1 pr-2 outline-none transition hover:bg-[var(--erp-panel-tone-efedf1)] focus-visible:ring-2 focus-visible:ring-[var(--erp-tone-7a4e73)] focus-visible:ring-offset-2 dark:hover:bg-[var(--erp-tone-2d2435)]"
                        >
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--erp-tone-dfdbe2)] bg-gradient-to-br from-[#F0F8F2] to-[var(--erp-tone-e6e3e9)] text-xs font-extrabold tracking-wide text-[var(--erp-arb-4e3b5d)] shadow-sm transition group-hover/link:border-[#A8CEB5] group-hover/link:from-[#E4F3E8] group-hover/link:to-[var(--erp-tone-dcd7e0)] dark:border-[var(--erp-tone-493d52)] dark:from-[var(--erp-tone-2d2434)] dark:to-[var(--erp-tone-3a2f43)] dark:text-[#B4DFC0] dark:group-hover/link:border-[var(--erp-tone-8a6784)] dark:group-hover/link:from-[var(--erp-tone-3a2f43)] dark:group-hover/link:to-[var(--erp-tone-44374e)]">
                            {initials(employee.name)}
                          </span>
                          <span className="min-w-0">
                            <span className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate font-extrabold text-[var(--erp-arb-4e3a5e)] decoration-2 underline-offset-4 group-hover/link:text-[var(--erp-arb-34273f)] group-hover/link:underline dark:text-[#A6D8B6] dark:group-hover/link:text-[#D0F0D8]">
                                {employee.name ?? "-"}
                              </span>
                              <Link2 size={13} className="shrink-0 text-[#5C9A78] opacity-80 transition group-hover/link:translate-x-0.5 group-hover/link:opacity-100 dark:text-[#8BC5A2]" />
                            </span>
                            <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.09em] text-[#78A18A] dark:text-[#8EB99B]">
                              Lihat detail attendance
                            </span>
                          </span>
                          <ChevronRight size={15} className="ml-auto shrink-0 text-[#8BB49A] opacity-0 transition group-hover/link:translate-x-0.5 group-hover/link:opacity-100 dark:text-[#8EB99B]" />
                        </Link>
                      </td>

                      <td className="px-5 py-4 text-slate-600 dark:text-slate-300">{employee.position ?? "-"}</td>
                      <td className="px-5 py-4 text-slate-600 dark:text-slate-300">{employee.department ?? "-"}</td>

                      <td className="px-5 py-4 text-center">
                        <MetricPill value={hadir} tone="green" />
                      </td>
                      <td className="px-5 py-4 text-center">
                        <MetricPill value={selesai} tone="blue" />
                      </td>
                      <td className="px-5 py-4 text-center">
                        <MetricPill value={belumPulang} tone={belumPulang > 0 ? "amber" : "green"} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <footer className="flex flex-col gap-2 border-t border-[var(--erp-tone-eceaed)] bg-[#FAFCFA] px-5 py-4 text-xs sm:flex-row sm:items-center sm:justify-between md:px-6 dark:bg-[var(--erp-tone-1d1921)] dark:border-[var(--erp-tone-332c38)]">
          <p className="text-slate-500 dark:text-slate-400">
            Menampilkan <span className="font-extrabold text-[var(--erp-arb-4b3c57)] dark:text-[#A8D6B8]">{formatNumber(filteredData.length)}</span>
            {search ? ` dari ${formatNumber(data.length)}` : ""} karyawan
          </p>
          <p className="font-semibold text-slate-500 dark:text-slate-400">
            Periode: <span className="text-[var(--erp-legacy-7a4e73)] dark:text-[#8BC5A2]">{months[month - 1]} {year}</span>
          </p>
        </footer>
      </section>

      <style jsx>{`
        @keyframes loadingbar {
          0% { transform: translateX(-110%); }
          100% { transform: translateX(330%); }
        }
      `}</style>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  note,
  icon,
  tone,
}: {
  label: string;
  value: string;
  note: string;
  icon: React.ReactNode;
  tone: "green" | "blue" | "teal" | "amber";
}) {
  const tones = {
    green: {
      icon: "bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)] dark:bg-[var(--erp-tone-2d2435)] dark:text-[#8BC5A2]",
      accent: "bg-[var(--erp-tone-7a4e73)]",
      value: "text-[var(--erp-arb-281d30)] dark:text-[var(--erp-arb-e8e5eb)]",
    },
    blue: {
      icon: "bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-300",
      accent: "bg-blue-500",
      value: "text-slate-900 dark:text-slate-100",
    },
    teal: {
      icon: "bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300",
      accent: "bg-teal-600",
      value: "text-slate-900 dark:text-slate-100",
    },
    amber: {
      icon: "bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300",
      accent: "bg-amber-500",
      value: "text-amber-700 dark:text-amber-300",
    },
  }[tone];

  return (
    <div className="group relative overflow-hidden rounded-[20px] border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-[0_5px_20px_rgba(24,53,45,0.035)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_28px_rgba(24,53,45,0.08)] dark:border-[var(--erp-tone-362f3c)] dark:bg-[var(--erp-tone-17131a)]">
      <div className={`absolute inset-x-0 top-0 h-[3px] ${tones.accent}`} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{label}</p>
          <p className={`mt-2 text-[27px] font-extrabold tracking-tight ${tones.value}`}>{value}</p>
          <p className="mt-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">{note}</p>
        </div>
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${tones.icon}`}>
          {icon}
        </div>
      </div>
    </div>
  );
}

function MetricPill({
  value,
  tone,
}: {
  value: number;
  tone: "green" | "blue" | "amber";
}) {
  const styles = {
    green: "border-[#D8EBDD] bg-[#EDF7EF] text-[var(--erp-arb-563f68)] dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300",
    blue: "border-blue-100 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300",
    amber: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300",
  }[tone];

  return (
    <span className={`inline-flex min-w-[46px] items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-extrabold tabular-nums ${styles}`}>
      {formatNumber(value)}
    </span>
  );
}
