
"use client";

import {
  useCallback,
  useEffect,
  useState,
} from "react";

import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  Clock3,
  RefreshCw,
  Search,
  UserRound,
  BriefcaseBusiness,
  Building2,
  Fingerprint,
  CheckCircle2,
  CircleAlert,
  CalendarCheck,
  Camera,
  Image as ImageIcon,
  X,
  ChevronRight,
  ShieldCheck,
} from "lucide-react";

const months = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

type Attendance = {
  id: number;
  date: string;
  checkIn?: string | null;
  checkOut?: string | null;
  photoIn?: string | null;
  photoOut?: string | null;
};

type Employee = {
  id: number;
  nik: string;
  name: string;
  position?: string | null;
  department?: string | null;
  attendances: Attendance[];
};

export default function AttendanceDetailPage({
  params,
}: {
  params: Promise<{
    id: string;
  }>;
}) {
  const [id, setId] = useState("");

  const [employee, setEmployee] =
    useState<Employee | null>(null);

  const [month, setMonth] = useState(
    new Date().getMonth() + 1
  );

  const [year, setYear] = useState(
    new Date().getFullYear()
  );

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedPhoto, setSelectedPhoto] =
    useState<{
      src: string;
      title: string;
      employee: string;
    } | null>(null);

  // =========================================================
  // PARAMS
  // =========================================================

  useEffect(() => {
    let active = true;

    async function getParams() {
      try {
        const p = await params;

        if (active) {
          setId(p.id);
        }
      } catch {
        if (active) {
          setError("ID karyawan tidak valid.");
          setLoading(false);
        }
      }
    }

    getParams();

    return () => {
      active = false;
    };
  }, [params]);

  // =========================================================
  // LOAD DATA
  // =========================================================

  const loadData = useCallback(async () => {
    if (!id) return;

    try {
      setLoading(true);
      setError("");

      const url =
        `/api/laporan/attendance/${id}` +
        `?month=${month}&year=${year}`;

      const res = await fetch(url, {
        cache: "no-store",
      });

      const json = await res.json();

      if (!res.ok || !json.success) {
        setEmployee(null);

        setError(
          json.message ||
            "Gagal mengambil data attendance."
        );

        return;
      }

      setEmployee({
        ...json.data,
        attendances: Array.isArray(
          json.data?.attendances
        )
          ? json.data.attendances
          : [],
      });
    } catch (err) {
      console.error(
        "LOAD DETAIL ATTENDANCE ERROR:",
        err
      );

      setEmployee(null);

      setError(
        "Terjadi kesalahan saat mengambil data."
      );
    } finally {
      setLoading(false);
    }
  }, [id, month, year]);

  useEffect(() => {
    if (id) {
      loadData();
    }
  }, [id, loadData]);

  // =========================================================
  // FORMAT
  // =========================================================

  function formatDate(value: string) {
    if (!value) return "-";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "-";
    }

    return date.toLocaleDateString("id-ID", {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
  }

  function formatTime(value?: string | null) {
    if (!value) return "-";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "-";
    }

    return date.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }

  // =========================================================
  // SUMMARY
  // =========================================================

  const attendances = employee?.attendances ?? [];

  const totalHadir = attendances.length;

  const totalSelesai = attendances.filter(
    (item) => item.checkOut
  ).length;

  const totalBelumPulang =
    totalHadir - totalSelesai;

  // =========================================================
  // SHARED STYLES
  // =========================================================

  const cardClass = `
    rounded-2xl
    border
    border-slate-200
    bg-white
    shadow-sm
    dark:border-slate-800
    dark:bg-slate-900
  `;

  const labelClass = `
    text-xs
    font-semibold
    uppercase
    tracking-wider
    text-slate-400
    dark:text-slate-500
  `;

  const mutedClass = `
    text-slate-500
    dark:text-slate-400
  `;

  const inputClass = `
    h-12
    w-full
    rounded-xl
    border
    border-slate-200
    bg-white
    px-4
    text-sm
    font-medium
    text-slate-700
    outline-none
    transition
    hover:border-emerald-300
    focus:border-emerald-500
    focus:ring-4
    focus:ring-emerald-500/10
    dark:border-slate-700
    dark:bg-slate-950
    dark:text-slate-100
    dark:hover:border-emerald-700
    dark:focus:border-emerald-500
    dark:focus:ring-emerald-500/10
  `;

  // =========================================================
  // LOADING
  // =========================================================

  if (loading && !employee) {
    return (
      <div className="
        flex min-h-[65vh]
        items-center justify-center
        px-6
      ">
        <div className={`
          ${cardClass}
          w-full max-w-sm
          p-10 text-center
        `}>
          <div className="
            mx-auto mb-5 flex h-16 w-16
            items-center justify-center
            rounded-2xl
            bg-emerald-50
            text-emerald-600
            dark:bg-emerald-500/10
            dark:text-emerald-400
          ">
            <RefreshCw
              size={28}
              className="animate-spin"
            />
          </div>

          <h2 className="
            text-lg font-bold
            text-slate-800
            dark:text-white
          ">
            Memuat Attendance
          </h2>

          <p className={`mt-2 text-sm ${mutedClass}`}>
            Sedang mengambil data riwayat absensi karyawan.
          </p>
        </div>
      </div>
    );
  }

  // =========================================================
  // ERROR
  // =========================================================

  if (error && !employee) {
    return (
      <div className="p-5 md:p-8">
        <Link
          href="/laporan/attendance"
          className="
            inline-flex items-center gap-2
            text-sm font-semibold
            text-emerald-600
            transition hover:text-emerald-700
            dark:text-emerald-400
            dark:hover:text-emerald-300
          "
        >
          <ArrowLeft size={17} />
          Kembali ke Laporan Attendance
        </Link>

        <div className={`
          ${cardClass}
          mt-6 border-red-200
          bg-red-50 p-6
          dark:border-red-900/50
          dark:bg-red-950/20
        `}>
          <div className="
            flex items-start gap-4
          ">
            <div className="
              rounded-xl bg-red-100 p-3
              text-red-600
              dark:bg-red-500/10
              dark:text-red-400
            ">
              <CircleAlert size={24} />
            </div>

            <div>
              <h2 className="
                font-bold text-red-700
                dark:text-red-400
              ">
                Gagal Memuat Data
              </h2>

              <p className="
                mt-1 text-sm text-red-600
                dark:text-red-300
              ">
                {error}
              </p>

              <button
                onClick={loadData}
                className="
                  mt-4 inline-flex
                  items-center gap-2
                  rounded-lg bg-red-600
                  px-4 py-2 text-sm
                  font-semibold text-white
                  transition hover:bg-red-700
                "
              >
                <RefreshCw size={15} />
                Coba Lagi
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="p-8">
        <Link
          href="/laporan/attendance"
          className="
            inline-flex items-center gap-2
            font-semibold text-emerald-600
            dark:text-emerald-400
          "
        >
          <ArrowLeft size={17} />
          Kembali
        </Link>

        <p className={`mt-6 ${mutedClass}`}>
          Data karyawan tidak ditemukan.
        </p>
      </div>
    );
  }

  // =========================================================
  // PAGE
  // =========================================================

  return (
    <div className="
      min-h-screen
      space-y-6
      bg-slate-50/70
      p-4
      md:p-6
      xl:p-8
      dark:bg-slate-950
    ">

      {/* ================================================= */}
      {/* NAVIGATION */}
      {/* ================================================= */}

      <div className="
        flex flex-wrap items-center
        justify-between gap-3
      ">
        <div className="
          flex flex-wrap items-center gap-2
          text-sm
        ">
          <Link
            href="/laporan/attendance"
            className="
              inline-flex items-center gap-2
              font-semibold text-slate-500
              transition hover:text-emerald-600
              dark:text-slate-400
              dark:hover:text-emerald-400
            "
          >
            <ArrowLeft size={17} />
            Laporan Attendance
          </Link>

          <ChevronRight
            size={15}
            className="text-slate-300 dark:text-slate-600"
          />

          <span className="
            font-semibold text-emerald-700
            dark:text-emerald-400
          ">
            Detail Karyawan
          </span>
        </div>

        <div className="
          inline-flex items-center gap-2
          rounded-full border
          border-emerald-200
          bg-emerald-50
          px-3 py-1.5
          text-xs font-semibold
          text-emerald-700
          dark:border-emerald-900/60
          dark:bg-emerald-500/10
          dark:text-emerald-400
        ">
          <ShieldCheck size={14} />
          Attendance Detail
        </div>
      </div>

      {/* ================================================= */}
      {/* EMPLOYEE HERO */}
      {/* ================================================= */}

      <section className={`
        ${cardClass}
        relative overflow-hidden
      `}>
        <div className="
          absolute inset-y-0 right-0
          hidden w-1/3
          bg-gradient-to-l
          from-emerald-50/80
          to-transparent
          dark:from-emerald-500/[0.06]
          dark:to-transparent
          lg:block
        " />

        <div className="
          relative flex flex-col
          gap-6 p-5
          md:p-7
          lg:flex-row
          lg:items-center
          lg:justify-between
        ">
          <div className="
            flex flex-col gap-5
            sm:flex-row sm:items-center
          ">
            <div className="
              flex h-20 w-20 shrink-0
              items-center justify-center
              rounded-3xl
              border border-emerald-200
              bg-gradient-to-br
              from-emerald-100
              to-teal-50
              text-emerald-700
              shadow-sm
              dark:border-emerald-800/60
              dark:from-emerald-500/20
              dark:to-teal-500/10
              dark:text-emerald-300
            ">
              <UserRound size={37} />
            </div>

            <div className="min-w-0">
              <p className={labelClass}>
                Detail Absensi Karyawan
              </p>

              <h1 className="
                mt-2 break-words
                text-2xl font-extrabold
                tracking-tight
                text-slate-800
                md:text-3xl
                dark:text-white
              ">
                {employee.name}
              </h1>

              <div className="
                mt-4 flex flex-wrap
                items-center gap-2
              ">
                <span className="
                  inline-flex items-center
                  gap-1.5 rounded-lg
                  border border-emerald-200
                  bg-emerald-50
                  px-3 py-1.5
                  text-xs font-bold
                  text-emerald-700
                  dark:border-emerald-900/60
                  dark:bg-emerald-500/10
                  dark:text-emerald-400
                ">
                  <Fingerprint size={14} />
                  {employee.nik || "-"}
                </span>

                <span className="
                  inline-flex items-center
                  gap-1.5 rounded-lg
                  border border-slate-200
                  bg-slate-50
                  px-3 py-1.5
                  text-xs font-semibold
                  text-slate-600
                  dark:border-slate-700
                  dark:bg-slate-800
                  dark:text-slate-300
                ">
                  <BriefcaseBusiness size={14} />
                  {employee.position || "-"}
                </span>

                <span className="
                  inline-flex items-center
                  gap-1.5 rounded-lg
                  border border-slate-200
                  bg-slate-50
                  px-3 py-1.5
                  text-xs font-semibold
                  text-slate-600
                  dark:border-slate-700
                  dark:bg-slate-800
                  dark:text-slate-300
                ">
                  <Building2 size={14} />
                  {employee.department || "-"}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="
              inline-flex shrink-0
              items-center justify-center
              gap-2 rounded-xl
              bg-emerald-600
              px-5 py-3
              text-sm font-bold text-white
              shadow-lg shadow-emerald-600/15
              transition
              hover:-translate-y-0.5
              hover:bg-emerald-700
              disabled:cursor-not-allowed
              disabled:opacity-60
              dark:bg-emerald-600
              dark:hover:bg-emerald-500
            "
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />
            {loading ? "Memuat..." : "Refresh Data"}
          </button>
        </div>
      </section>

      {/* ================================================= */}
      {/* FILTER */}
      {/* ================================================= */}

      <section className={`
        ${cardClass}
        p-5 md:p-6
      `}>
        <div className="
          mb-5 flex flex-wrap
          items-center justify-between gap-3
        ">
          <div>
            <div className="
              flex items-center gap-2
              text-slate-800
              dark:text-white
            ">
              <div className="
                rounded-xl bg-emerald-50
                p-2 text-emerald-600
                dark:bg-emerald-500/10
                dark:text-emerald-400
              ">
                <CalendarDays size={19} />
              </div>

              <h2 className="font-bold">
                Filter Periode
              </h2>
            </div>

            <p className={`
              mt-2 text-sm ${mutedClass}
            `}>
              Tentukan periode untuk melihat riwayat absensi.
            </p>
          </div>

          <span className="
            rounded-full
            bg-slate-100
            px-3 py-1.5
            text-xs font-semibold
            text-slate-500
            dark:bg-slate-800
            dark:text-slate-400
          ">
            Periode laporan
          </span>
        </div>

        <div className="
          grid grid-cols-1 gap-4
          md:grid-cols-[1fr_180px_auto]
          md:items-end
        ">
          <div>
            <label className={`
              mb-2 block ${labelClass}
            `}>
              Bulan
            </label>

            <select
              value={month}
              onChange={(e) =>
                setMonth(Number(e.target.value))
              }
              className={inputClass}
            >
              {months.map((name, index) => (
                <option
                  key={index}
                  value={index + 1}
                >
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={`
              mb-2 block ${labelClass}
            `}>
              Tahun
            </label>

            <input
              type="number"
              min={2000}
              max={2100}
              value={year}
              onChange={(e) => {
                const value = e.target.value;

                if (value === "") {
                  setYear(0);
                } else {
                  setYear(Number(value));
                }
              }}
              onBlur={() => {
                if (!year || year < 2000 || year > 2100) {
                  setYear(new Date().getFullYear());
                }
              }}
              className={inputClass}
            />
          </div>

          <button
            type="button"
            onClick={loadData}
            disabled={loading || !year}
            className="
              flex h-12 items-center
              justify-center gap-2
              rounded-xl
              bg-emerald-600
              px-6
              text-sm font-bold text-white
              shadow-md shadow-emerald-600/15
              transition
              hover:bg-emerald-700
              disabled:cursor-not-allowed
              disabled:opacity-60
              dark:bg-emerald-600
              dark:hover:bg-emerald-500
            "
          >
            <Search size={17} />
            Tampilkan
          </button>
        </div>
      </section>

      {/* ================================================= */}
      {/* KPI SUMMARY */}
      {/* ================================================= */}

      <section>
        <div className="
          mb-4 flex items-center
          justify-between gap-3
        ">
          <div>
            <h2 className="
              font-bold text-slate-800
              dark:text-white
            ">
              Ringkasan Absensi
            </h2>

            <p className={`
              mt-1 text-sm ${mutedClass}
            `}>
              Statistik kehadiran pada periode terpilih.
            </p>
          </div>

          <span className="
            rounded-lg
            bg-slate-100
            px-3 py-1.5
            text-xs font-semibold
            text-slate-500
            dark:bg-slate-800
            dark:text-slate-400
          ">
            {months[month - 1]} {year}
          </span>
        </div>

        <div className="
          grid grid-cols-1 gap-4
          sm:grid-cols-2
          xl:grid-cols-3
        ">
          {/* HADIR */}

          <div className={`
            ${cardClass}
            group relative overflow-hidden
            p-5 transition
            hover:-translate-y-1
            hover:shadow-md
          `}>
            <div className="
              absolute -right-5 -top-5
              h-28 w-28 rounded-full
              bg-emerald-500/[0.06]
              transition group-hover:scale-125
            " />

            <div className="
              relative flex items-start
              justify-between
            ">
              <div>
                <p className={labelClass}>
                  Total Hadir
                </p>

                <p className="
                  mt-3 text-4xl
                  font-extrabold
                  tracking-tight
                  text-slate-800
                  dark:text-white
                ">
                  {totalHadir.toLocaleString("id-ID")}
                </p>

                <p className={`
                  mt-2 text-xs ${mutedClass}
                `}>
                  Hari hadir pada periode ini
                </p>
              </div>

              <div className="
                rounded-2xl
                bg-emerald-50 p-3
                text-emerald-600
                dark:bg-emerald-500/10
                dark:text-emerald-400
              ">
                <CalendarCheck size={25} />
              </div>
            </div>

            <div className="
              mt-5 h-1.5 overflow-hidden
              rounded-full bg-slate-100
              dark:bg-slate-800
            ">
              <div className="
                h-full w-full rounded-full
                bg-emerald-500
              " />
            </div>
          </div>

          {/* SELESAI */}

          <div className={`
            ${cardClass}
            group relative overflow-hidden
            p-5 transition
            hover:-translate-y-1
            hover:shadow-md
          `}>
            <div className="
              absolute -right-5 -top-5
              h-28 w-28 rounded-full
              bg-blue-500/[0.06]
              transition group-hover:scale-125
            " />

            <div className="
              relative flex items-start
              justify-between
            ">
              <div>
                <p className={labelClass}>
                  Selesai
                </p>

                <p className="
                  mt-3 text-4xl
                  font-extrabold
                  tracking-tight
                  text-blue-600
                  dark:text-blue-400
                ">
                  {totalSelesai.toLocaleString("id-ID")}
                </p>

                <p className={`
                  mt-2 text-xs ${mutedClass}
                `}>
                  Sudah melakukan check out
                </p>
              </div>

              <div className="
                rounded-2xl
                bg-blue-50 p-3
                text-blue-600
                dark:bg-blue-500/10
                dark:text-blue-400
              ">
                <CheckCircle2 size={25} />
              </div>
            </div>

            <div className="
              mt-5 h-1.5 overflow-hidden
              rounded-full bg-slate-100
              dark:bg-slate-800
            ">
              <div
                className="
                  h-full rounded-full
                  bg-blue-500
                  transition-all
                "
                style={{
                  width: totalHadir
                    ? `${(totalSelesai / totalHadir) * 100}%`
                    : "0%",
                }}
              />
            </div>
          </div>

          {/* BELUM PULANG */}

          <div className={`
            ${cardClass}
            group relative overflow-hidden
            p-5 transition
            hover:-translate-y-1
            hover:shadow-md
          `}>
            <div className="
              absolute -right-5 -top-5
              h-28 w-28 rounded-full
              bg-amber-500/[0.06]
              transition group-hover:scale-125
            " />

            <div className="
              relative flex items-start
              justify-between
            ">
              <div>
                <p className={labelClass}>
                  Belum Pulang
                </p>

                <p className="
                  mt-3 text-4xl
                  font-extrabold
                  tracking-tight
                  text-amber-600
                  dark:text-amber-400
                ">
                  {totalBelumPulang.toLocaleString("id-ID")}
                </p>

                <p className={`
                  mt-2 text-xs ${mutedClass}
                `}>
                  Belum melakukan check out
                </p>
              </div>

              <div className="
                rounded-2xl
                bg-amber-50 p-3
                text-amber-600
                dark:bg-amber-500/10
                dark:text-amber-400
              ">
                <Clock3 size={25} />
              </div>
            </div>

            <div className="
              mt-5 h-1.5 overflow-hidden
              rounded-full bg-slate-100
              dark:bg-slate-800
            ">
              <div
                className="
                  h-full rounded-full
                  bg-amber-500
                  transition-all
                "
                style={{
                  width: totalHadir
                    ? `${(totalBelumPulang / totalHadir) * 100}%`
                    : "0%",
                }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* ================================================= */}
      {/* ATTENDANCE TABLE */}
      {/* ================================================= */}

      <section className={`
        ${cardClass}
        overflow-hidden
      `}>
        {/* HEADER */}

        <div className="
          flex flex-col gap-4
          border-b border-slate-200
          p-5 md:flex-row
          md:items-center
          md:justify-between
          dark:border-slate-800
        ">
          <div className="flex items-center gap-3">
            <div className="
              rounded-xl
              bg-emerald-50
              p-3 text-emerald-600
              dark:bg-emerald-500/10
              dark:text-emerald-400
            ">
              <CalendarDays size={21} />
            </div>

            <div>
              <h2 className="
                font-bold text-slate-800
                dark:text-white
              ">
                Riwayat Absensi
              </h2>

              <p className={`
                mt-1 text-sm ${mutedClass}
              `}>
                {months[month - 1]} {year}
              </p>
            </div>
          </div>

          <div className="
            inline-flex items-center
            gap-2 self-start
            rounded-xl
            border border-slate-200
            bg-slate-50
            px-3 py-2
            text-xs font-semibold
            text-slate-600
            dark:border-slate-700
            dark:bg-slate-800
            dark:text-slate-300
          ">
            <CalendarCheck
              size={15}
              className="text-emerald-500"
            />
            {totalHadir} Data Absensi
          </div>
        </div>

        {/* TABLE */}

        <div className="overflow-x-auto">
          <table className="
            w-full min-w-[1050px]
            border-collapse
          ">
            <thead>
              <tr className="
                bg-slate-50
                dark:bg-slate-950/70
              ">
                <th className="
                  px-5 py-4 text-left
                  text-[11px] font-bold
                  uppercase tracking-wider
                  text-slate-500
                  dark:text-slate-400
                ">
                  Tanggal
                </th>

                <th className="
                  px-5 py-4 text-center
                  text-[11px] font-bold
                  uppercase tracking-wider
                  text-slate-500
                  dark:text-slate-400
                ">
                  Check In
                </th>

                <th className="
                  px-5 py-4 text-center
                  text-[11px] font-bold
                  uppercase tracking-wider
                  text-slate-500
                  dark:text-slate-400
                ">
                  Foto Masuk
                </th>

                <th className="
                  px-5 py-4 text-center
                  text-[11px] font-bold
                  uppercase tracking-wider
                  text-slate-500
                  dark:text-slate-400
                ">
                  Check Out
                </th>

                <th className="
                  px-5 py-4 text-center
                  text-[11px] font-bold
                  uppercase tracking-wider
                  text-slate-500
                  dark:text-slate-400
                ">
                  Foto Keluar
                </th>

                <th className="
                  px-5 py-4 text-center
                  text-[11px] font-bold
                  uppercase tracking-wider
                  text-slate-500
                  dark:text-slate-400
                ">
                  Status
                </th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="
                      px-5 py-16 text-center
                      text-sm text-slate-500
                      dark:text-slate-400
                    "
                  >
                    <RefreshCw
                      size={22}
                      className="
                        mx-auto mb-3
                        animate-spin
                        text-emerald-500
                      "
                    />
                    Memuat data attendance...
                  </td>
                </tr>
              ) : attendances.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-16"
                  >
                    <div className="text-center">
                      <div className="
                        mx-auto mb-4
                        flex h-16 w-16
                        items-center justify-center
                        rounded-2xl
                        bg-slate-100
                        text-slate-400
                        dark:bg-slate-800
                        dark:text-slate-500
                      ">
                        <CalendarDays size={29} />
                      </div>

                      <p className="
                        font-bold text-slate-700
                        dark:text-slate-200
                      ">
                        Belum Ada Data Absensi
                      </p>

                      <p className="
                        mt-2 text-sm
                        text-slate-500
                        dark:text-slate-400
                      ">
                        Tidak ditemukan riwayat absensi
                        untuk {months[month - 1]} {year}.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                attendances.map((attendance) => {
                  const selesai = Boolean(
                    attendance.checkOut
                  );

                  return (
                    <tr
                      key={attendance.id}
                      className="
                        border-t border-slate-100
                        transition
                        hover:bg-emerald-50/40
                        dark:border-slate-800
                        dark:hover:bg-emerald-500/[0.04]
                      "
                    >
                      {/* TANGGAL */}

                      <td className="px-5 py-4">
                        <div className="
                          font-semibold
                          text-slate-700
                          dark:text-slate-200
                        ">
                          {formatDate(attendance.date)}
                        </div>

                        <div className="
                          mt-1 text-xs
                          text-slate-400
                          dark:text-slate-500
                        ">
                          ID #{attendance.id}
                        </div>
                      </td>

                      {/* CHECK IN */}

                      <td className="px-5 py-4 text-center">
                        <div className="
                          inline-flex items-center
                          gap-2 rounded-lg
                          bg-emerald-50
                          px-3 py-2
                          font-mono text-sm
                          font-bold text-emerald-700
                          dark:bg-emerald-500/10
                          dark:text-emerald-400
                        ">
                          <Clock3 size={14} />
                          {formatTime(attendance.checkIn)}
                        </div>
                      </td>

                      {/* FOTO MASUK */}

                      <td className="px-5 py-4">
                        <div className="flex justify-center">
                          {attendance.photoIn ? (
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedPhoto({
                                  src: attendance.photoIn!,
                                  title: "Foto Check In",
                                  employee: employee.name,
                                })
                              }
                              className="
                                group relative
                                h-16 w-16
                                overflow-hidden
                                rounded-xl
                                border-2
                                border-slate-200
                                bg-slate-100
                                transition
                                hover:scale-105
                                hover:border-emerald-500
                                dark:border-slate-700
                                dark:bg-slate-800
                              "
                              title="Lihat foto masuk"
                            >
                              <img
                                src={attendance.photoIn}
                                alt="Foto masuk"
                                loading="lazy"
                                className="
                                  h-full w-full
                                  object-cover
                                "
                              />

                              <div className="
                                absolute inset-0
                                flex items-center
                                justify-center
                                bg-black/0
                                text-white
                                opacity-0
                                transition
                                group-hover:bg-black/40
                                group-hover:opacity-100
                              ">
                                <Search size={19} />
                              </div>
                            </button>
                          ) : (
                            <span className="
                              inline-flex items-center
                              gap-1.5 rounded-lg
                              bg-slate-100
                              px-3 py-2
                              text-xs font-medium
                              text-slate-400
                              dark:bg-slate-800
                              dark:text-slate-500
                            ">
                              <ImageIcon size={14} />
                              Tidak ada foto
                            </span>
                          )}
                        </div>
                      </td>

                      {/* CHECK OUT */}

                      <td className="px-5 py-4 text-center">
                        <div className={`
                          inline-flex items-center
                          gap-2 rounded-lg
                          px-3 py-2
                          font-mono text-sm
                          font-bold
                          ${
                            selesai
                              ? `
                                bg-blue-50
                                text-blue-700
                                dark:bg-blue-500/10
                                dark:text-blue-400
                              `
                              : `
                                bg-slate-100
                                text-slate-400
                                dark:bg-slate-800
                                dark:text-slate-500
                              `
                          }
                        `}>
                          <Clock3 size={14} />
                          {formatTime(attendance.checkOut)}
                        </div>
                      </td>

                      {/* FOTO KELUAR */}

                      <td className="px-5 py-4">
                        <div className="flex justify-center">
                          {attendance.photoOut ? (
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedPhoto({
                                  src: attendance.photoOut!,
                                  title: "Foto Check Out",
                                  employee: employee.name,
                                })
                              }
                              className="
                                group relative
                                h-16 w-16
                                overflow-hidden
                                rounded-xl
                                border-2
                                border-slate-200
                                bg-slate-100
                                transition
                                hover:scale-105
                                hover:border-blue-500
                                dark:border-slate-700
                                dark:bg-slate-800
                              "
                              title="Lihat foto keluar"
                            >
                              <img
                                src={attendance.photoOut}
                                alt="Foto keluar"
                                loading="lazy"
                                className="
                                  h-full w-full
                                  object-cover
                                "
                              />

                              <div className="
                                absolute inset-0
                                flex items-center
                                justify-center
                                bg-black/0
                                text-white
                                opacity-0
                                transition
                                group-hover:bg-black/40
                                group-hover:opacity-100
                              ">
                                <Search size={19} />
                              </div>
                            </button>
                          ) : (
                            <span className="
                              inline-flex items-center
                              gap-1.5 rounded-lg
                              bg-slate-100
                              px-3 py-2
                              text-xs font-medium
                              text-slate-400
                              dark:bg-slate-800
                              dark:text-slate-500
                            ">
                              <ImageIcon size={14} />
                              Tidak ada foto
                            </span>
                          )}
                        </div>
                      </td>

                      {/* STATUS */}

                      <td className="px-5 py-4 text-center">
                        {selesai ? (
                          <span className="
                            inline-flex items-center
                            gap-1.5 rounded-full
                            border border-emerald-200
                            bg-emerald-50
                            px-3 py-2
                            text-xs font-bold
                            text-emerald-700
                            dark:border-emerald-900/60
                            dark:bg-emerald-500/10
                            dark:text-emerald-400
                          ">
                            <CheckCircle2 size={14} />
                            Selesai
                          </span>
                        ) : (
                          <span className="
                            inline-flex items-center
                            gap-1.5 rounded-full
                            border border-amber-200
                            bg-amber-50
                            px-3 py-2
                            text-xs font-bold
                            text-amber-700
                            dark:border-amber-900/60
                            dark:bg-amber-500/10
                            dark:text-amber-400
                          ">
                            <CircleAlert size={14} />
                            Belum Pulang
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* FOOTER */}

        <div className="
          flex flex-col gap-2
          border-t border-slate-200
          bg-slate-50/80
          px-5 py-4
          sm:flex-row
          sm:items-center
          sm:justify-between
          dark:border-slate-800
          dark:bg-slate-950/50
        ">
          <p className="
            text-sm text-slate-500
            dark:text-slate-400
          ">
            Menampilkan{" "}
            <span className="
              font-bold text-slate-800
              dark:text-white
            ">
              {attendances.length}
            </span>{" "}
            data absensi pada{" "}
            <span className="
              font-bold text-slate-700
              dark:text-slate-200
            ">
              {months[month - 1]} {year}
            </span>
          </p>

          <div className="
            inline-flex items-center
            gap-2 text-xs
            font-semibold text-emerald-600
            dark:text-emerald-400
          ">
            <ShieldCheck size={15} />
            Data Attendance
          </div>
        </div>
      </section>

      {/* ================================================= */}
      {/* PHOTO PREVIEW MODAL */}
      {/* ================================================= */}

      {selectedPhoto && (
        <div
          className="
            fixed inset-0 z-[100]
            flex items-center
            justify-center
            bg-slate-950/80
            p-4 backdrop-blur-sm
          "
          onClick={() => setSelectedPhoto(null)}
        >
          <div
            className="
              relative w-full max-w-3xl
              overflow-hidden
              rounded-2xl
              border border-white/10
              bg-white
              shadow-2xl
              dark:bg-slate-900
            "
            onClick={(e) => e.stopPropagation()}
          >
            <div className="
              flex items-center
              justify-between gap-4
              border-b border-slate-200
              px-5 py-4
              dark:border-slate-800
            ">
              <div className="flex items-center gap-3">
                <div className="
                  rounded-xl
                  bg-emerald-50
                  p-2.5
                  text-emerald-600
                  dark:bg-emerald-500/10
                  dark:text-emerald-400
                ">
                  <Camera size={20} />
                </div>

                <div>
                  <h3 className="
                    font-bold text-slate-800
                    dark:text-white
                  ">
                    {selectedPhoto.title}
                  </h3>

                  <p className="
                    mt-0.5 text-xs
                    text-slate-500
                    dark:text-slate-400
                  ">
                    {selectedPhoto.employee}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedPhoto(null)}
                className="
                  rounded-xl p-2.5
                  text-slate-500
                  transition hover:bg-slate-100
                  hover:text-red-500
                  dark:text-slate-400
                  dark:hover:bg-slate-800
                "
                aria-label="Tutup foto"
              >
                <X size={21} />
              </button>
            </div>

            <div className="
              flex max-h-[75vh]
              items-center justify-center
              overflow-auto bg-slate-100
              p-3 md:p-6
              dark:bg-slate-950
            ">
              <img
                src={selectedPhoto.src}
                alt={selectedPhoto.title}
                className="
                  max-h-[65vh]
                  max-w-full
                  rounded-xl
                  object-contain
                  shadow-lg
                "
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
