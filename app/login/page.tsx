"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight, Eye, EyeOff, Fingerprint, LockKeyhole, ShieldCheck,
  UserRound, CheckCircle2, Sparkles, Factory, Globe2, Boxes, Activity,
} from "lucide-react";

type CompanyInfo = {
  name?: string;
  companyName?: string;
  logo?: string | null;
  logoUrl?: string | null;
  data?: CompanyInfo;
  company?: CompanyInfo;
};

const DEFAULT_COMPANY_NAME = "PT. MITRA GARAM BOGATAMA";

function readCompanyInfo(payload: unknown): { name: string; logo: string } {
  const fallback = {
    name: DEFAULT_COMPANY_NAME,
    logo: "",
  };

  if (!payload || typeof payload !== "object") return fallback;

  const response = payload as {
    success?: boolean;
    data?: {
      name?: string;
      logo?: string | null;
    };
  };

  if (!response.success || !response.data) return fallback;

  return {
    name:
      typeof response.data.name === "string" && response.data.name.trim()
        ? response.data.name.trim()
        : DEFAULT_COMPANY_NAME,
    logo:
      typeof response.data.logo === "string"
        ? response.data.logo.trim()
        : "",
  };
}

function CompanyMark({
  logo, companyName, mobile = false,
}: {
  logo: string; companyName: string; mobile?: boolean;
}) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => setImageFailed(false), [logo]);

  return (
    <div
      aria-label={`Logo ${companyName}`}
      className={`relative flex shrink-0 items-center justify-center overflow-hidden border border-[var(--erp-legacy-714b67)]/[0.12] bg-card shadow-[0_12px_32px_rgba(113,75,103,0.12)] dark:border-white/[0.10] dark:bg-white/[0.06] dark:shadow-[0_12px_35px_rgba(0,0,0,0.24)] ${
        mobile ? "h-[66px] w-[66px] rounded-[22px]" : "h-[58px] w-[58px] rounded-[19px]"
      }`}
    >
      <div className="pointer-events-none absolute inset-[5px] rounded-[14px] border border-[var(--erp-legacy-714b67)]/[0.08] dark:border-white/[0.06]" />
      {logo && !imageFailed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logo}
          alt={`Logo ${companyName}`}
          className="relative z-[1] h-full w-full object-contain p-2.5"
          onError={() => setImageFailed(true)}
        />
      ) : (
        <span className="relative z-[1] text-[19px] font-black tracking-[-0.09em] text-[var(--erp-legacy-714b67)] dark:text-[var(--erp-legacy-c5a8d0)]">
          MGB
        </span>
      )}
    </div>
  );
}

function FeatureCard({
  icon: Icon, title, description, gold = false,
}: {
  icon: typeof Factory; title: string; description: string; gold?: boolean;
}) {
  return (
    <div className="group rounded-[20px] border border-white/90 bg-white/75 p-4 shadow-[0_10px_30px_rgba(74,49,70,0.045)] backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:border-[var(--erp-legacy-c5a8d0)] hover:shadow-[0_18px_38px_rgba(74,49,70,0.09)] dark:border-white/[0.07] dark:bg-white/[0.035] dark:shadow-none dark:hover:border-[#B69BC4]/20 dark:hover:bg-white/[0.055]">
      <div className={`mb-4 flex h-10 w-10 items-center justify-center rounded-[13px] border ${
        gold
          ? "border-[#83C9A4]/40 bg-[#F0EEF1] text-[#4E3D5B] dark:border-[#83C9A4]/10 dark:bg-[#83C9A4]/[0.07] dark:text-[#A5DEC0]"
          : "border-[var(--erp-legacy-714b67)]/20 bg-[#F3EBF2] text-[var(--erp-legacy-714b67)] dark:border-[#B69BC4]/10 dark:bg-[#B69BC4]/[0.08] dark:text-[var(--erp-legacy-c5a8d0)]"
      }`}>
        <Icon className="h-[18px] w-[18px]" />
      </div>
      <p className="text-[12px] font-bold text-[var(--erp-legacy-302939)] dark:text-white">{title}</p>
      <p className="mt-1.5 text-[11px] leading-[1.7] text-[#625969] dark:text-[#B8AFBF]">{description}</p>
    </div>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [companyName, setCompanyName] = useState(DEFAULT_COMPANY_NAME);
  const [companyLogo, setCompanyLogo] = useState("");

  useEffect(() => {
    let active = true;

    async function loadCompany() {
      try {
        const response = await fetch("/api/company", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: { Accept: "application/json" },
        });
        if (!response.ok) return;

        const company = readCompanyInfo(await response.json());
        if (active) {
          setCompanyName(company.name);
          setCompanyLogo(company.logo);
        }
      } catch (err) {
        // Login tetap dapat digunakan jika profil perusahaan belum tersedia.
        console.warn("Tidak dapat memuat identitas perusahaan:", err);
      }
    }

    void loadCompany();
    return () => { active = false; };
  }, []);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setError("");
    if (!username.trim()) {
      setError("Username wajib diisi.");
      return;
    }
    if (!password) {
      setError("Password wajib diisi.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      const json = await response.json().catch(() => null);
      if (!response.ok || !json?.success) {
        setError(
          json?.message ||
          (response.status >= 500
            ? "Terjadi gangguan pada server. Silakan coba kembali."
            : "Username atau password tidak sesuai.")
        );
        return;
      }

      const destination = "/home";

      router.replace(destination);
      router.refresh();
    } catch (err) {
      console.error("LOGIN ERROR:", err);
      setError("Tidak dapat terhubung ke server. Periksa koneksi Anda.");
    } finally {
      setLoading(false);
    }
  }

  const companyShortName = companyName.replace(/^PT\.?\s*/i, "").toUpperCase();

  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-[#F5F3F6] font-sans text-[var(--erp-legacy-302939)] selection:bg-[#D9C4DC] selection:text-[#482F43] transition-colors duration-300 dark:bg-[var(--erp-tone-18151e)] dark:text-white dark:selection:bg-[var(--erp-legacy-80618e)]/40">
      {/* Geometri dan proporsi dinding sama dengan halaman Home. */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
        style={{ backgroundColor: "var(--erp-wall-base)" }}>
        <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
          <defs>
            <linearGradient id="odooLoginWall" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={"var(--erp-wall-one)"} />
              <stop offset="100%" stopColor={"var(--erp-wall-two)"} />
            </linearGradient>
          </defs>
          <path d="M0 0h1600v1000H0Z" fill="url(#odooLoginWall)" />
          <path d="M0 0h1150L150 1000H0Z" fill={"var(--erp-wall-one)"} opacity=".55" />
          <path d="M1150 0h450v200L800 1000H150Z" fill={"var(--erp-wall-base)"} opacity=".55" />
          <path d="M1600 200v800H800Z" fill={"var(--erp-wall-three)"} opacity=".55" />
        </svg>
      </div>

      <div className="relative mx-auto flex min-h-screen w-full max-w-[1680px] items-center justify-center px-4 py-7 sm:px-7 sm:py-10 lg:px-12 xl:px-16">
        <div className="grid w-full max-w-[1280px] items-center gap-9 lg:grid-cols-[1.08fr_0.92fr] lg:gap-14 xl:gap-20">
          {/* Brand story */}
          <section className="hidden min-h-[700px] flex-col justify-between py-5 lg:flex">
            <div>
              <div className="flex items-center gap-4">
                <CompanyMark logo={companyLogo} companyName={companyName} />
                <div className="min-w-0">
                  <p className="max-w-[420px] truncate text-[13px] font-extrabold tracking-[0.10em] text-[var(--erp-legacy-302939)] dark:text-white">
                    {companyShortName}
                  </p>
                  <p className="mt-1.5 text-[9px] font-bold uppercase tracking-[0.27em] text-[var(--erp-legacy-714b67)] dark:text-[var(--erp-legacy-c5a8d0)]/80">
                    Enterprise Resource Platform
                  </p>
                </div>
              </div>

              <div className="mt-[104px] max-w-[590px]">
                <div className="mb-7 inline-flex items-center gap-2.5 rounded-full border border-[var(--erp-legacy-714b67)]/[0.12] bg-white/75 px-4 py-2.5 shadow-[0_5px_18px_rgba(113,75,103,0.04)] backdrop-blur-xl dark:border-[#B69BC4]/[0.15] dark:bg-[#B69BC4]/[0.055] dark:shadow-none">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#F0E4EF] dark:bg-[#B69BC4]/10">
                    <Sparkles className="h-3 w-3 text-[var(--erp-legacy-714b67)] dark:text-[var(--erp-legacy-c5a8d0)]" />
                  </span>
                  <span className="text-[9px] font-extrabold uppercase tracking-[0.19em] text-[#563A50] dark:text-[#E1CBE7]">
                    Integrated Business Platform
                  </span>
                </div>

                <h1 className="text-[48px] font-semibold leading-[1.12] tracking-[-0.065em] text-[var(--erp-legacy-302939)] xl:text-[62px] dark:text-white">
                  One system.
                  <br />
                  <span className="bg-gradient-to-r from-[var(--erp-legacy-714b67)] via-[#91659A] to-[#AC80B6] bg-clip-text text-transparent dark:from-[var(--erp-legacy-c5a8d0)] dark:via-[var(--erp-legacy-b995c7)] dark:to-[#E1CBE7]">
                    Every operation.
                  </span>
                  <br />
                  <span className="text-[#625969] dark:text-white/85">Better control.</span>
                </h1>

                <p className="mt-7 max-w-[460px] text-[13px] leading-[2] text-[#625969] dark:text-[#B8AFBF]">
                  Satu platform terintegrasi untuk mengelola operasional perusahaan,
                  memantau aktivitas, dan menjaga setiap proses bisnis tetap
                  terstruktur dalam satu ekosistem.
                </p>
              </div>

              <div className="mt-12 grid max-w-[555px] grid-cols-2 gap-3.5">
                <FeatureCard
                  icon={Factory}
                  title="Operational Control"
                  description="Kelola aktivitas gudang, outlet, dan produksi dalam satu alur kerja."
                />
                <FeatureCard
                  icon={ShieldCheck}
                  title="Secure Access"
                  description="Akses sistem terkontrol berdasarkan akun dan peran pengguna."
                  gold
                />
              </div>

              <div className="mt-4 flex max-w-[555px] items-center gap-3 rounded-[18px] border border-[var(--erp-legacy-714b67)]/[0.09] bg-white/65 px-4 py-3.5 backdrop-blur-xl dark:border-white/[0.07] dark:bg-white/[0.025]">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-[#F0E4EF] text-[var(--erp-legacy-714b67)] dark:bg-[#B69BC4]/10 dark:text-[var(--erp-legacy-c5a8d0)]">
                  <Activity className="h-[17px] w-[17px]" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[var(--erp-legacy-302939)] dark:text-[var(--erp-legacy-e4dce8)]">
                    Satu ekosistem operasional
                  </p>
                  <p className="mt-1 truncate text-[10px] text-[#625969] dark:text-[#A99EAF]">
                    Gudang · Outlet · Pengadaan · Produksi · Keuangan
                  </p>
                </div>
                <div className="ml-auto flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--erp-legacy-714b67)]/10 bg-[#F3EBF2] px-2.5 py-1.5 dark:border-[#B69BC4]/10 dark:bg-[#B69BC4]/[0.06]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--erp-legacy-714b67)] dark:bg-[var(--erp-legacy-b995c7)]" />
                  <span className="text-[8px] font-extrabold uppercase tracking-[0.14em] text-[var(--erp-legacy-714b67)] dark:text-[var(--erp-legacy-c5a8d0)]">
                    Internal
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[var(--erp-legacy-714b67)]/[0.14] pt-6 dark:border-white/[0.07]">
              <div className="flex items-center gap-2.5 text-[10px] text-[#625969] dark:text-[#A99EAF]">
                <Globe2 className="h-3.5 w-3.5 text-[var(--erp-legacy-714b67)] dark:text-[var(--erp-legacy-b995c7)]/70" />
                <span>Internal Business Ecosystem</span>
              </div>
              <span className="text-[9px] font-extrabold tracking-[0.22em] text-[#827489] dark:text-[#817487]">
                MGB INVENTORY
              </span>
            </div>
          </section>

          {/* Login form */}
          <section className="mx-auto w-full max-w-[470px]">
            <div className="mb-7 flex flex-col items-center text-center lg:hidden">
              <div className="mb-4">
                <CompanyMark logo={companyLogo} companyName={companyName} mobile />
              </div>
              <h1 className="max-w-full text-[15px] font-extrabold tracking-[0.06em] text-[var(--erp-legacy-302939)] dark:text-white">
                {companyName}
              </h1>
              <p className="mt-2 text-[9px] font-bold uppercase tracking-[0.23em] text-[var(--erp-legacy-714b67)] dark:text-[var(--erp-legacy-c5a8d0)]/80">
                Enterprise Management System
              </p>
            </div>

            <div className="relative">
              <div className="absolute -inset-[1px] rounded-[32px] bg-gradient-to-br from-[var(--erp-legacy-c5a8d0)]/70 via-white/80 to-[#D9C4DC]/70 blur-[1px] dark:from-[var(--erp-legacy-80618e)]/35 dark:via-white/[0.06] dark:to-[var(--erp-legacy-714b67)]/20" />
              <div className="relative overflow-hidden rounded-[31px] border border-white/90 bg-white/[0.96] shadow-[0_30px_100px_rgba(74,49,70,0.14)] backdrop-blur-2xl dark:border-white/[0.09] dark:bg-[var(--erp-legacy-292332)]/[0.97] dark:shadow-[0_35px_110px_rgba(0,0,0,0.48)]">
                <div className="h-[3px] w-full bg-gradient-to-r from-[var(--erp-legacy-c5a8d0)] via-[var(--erp-legacy-714b67)] to-[#AC80B6] dark:from-transparent dark:via-[var(--erp-legacy-b995c7)]/80 dark:to-transparent" />

                <div className="px-6 py-8 sm:px-10 sm:py-10">
                  <div className="mb-8">
                    <div className="mb-5 flex h-[50px] w-[50px] items-center justify-center rounded-[17px] border border-[var(--erp-legacy-714b67)]/10 bg-gradient-to-br from-[#F6EFF6] to-[#E6D5E9] shadow-sm dark:border-[var(--erp-legacy-b995c7)]/15 dark:from-[var(--erp-legacy-b995c7)]/[0.12] dark:to-[var(--erp-legacy-80618e)]/[0.035]">
                      <Fingerprint className="h-[24px] w-[24px] text-[var(--erp-legacy-714b67)] dark:text-[var(--erp-legacy-c5a8d0)]" />
                    </div>

                    <div className="mb-2.5 inline-flex items-center gap-2 text-[9px] font-extrabold uppercase tracking-[0.22em] text-[var(--erp-legacy-714b67)] dark:text-[var(--erp-legacy-c5a8d0)]/85">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--erp-legacy-714b67)] dark:bg-[var(--erp-legacy-b995c7)]" />
                      Secure Authentication
                    </div>

                    <h2 className="text-[30px] font-bold tracking-[-0.055em] text-[var(--erp-legacy-302939)] sm:text-[34px] dark:text-white">
                      Selamat datang<span className="text-[var(--erp-legacy-714b67)] dark:text-[var(--erp-legacy-b995c7)]">.</span>
                    </h2>
                    <p className="mt-2.5 text-[12px] leading-[1.8] text-[#625969] dark:text-[#B8AFBF]">
                      Masuk menggunakan akun perusahaan Anda untuk melanjutkan ke
                      sistem operasional.
                    </p>
                  </div>

                  <form onSubmit={login} noValidate>
                    <div className="mb-5">
                      <label
                        htmlFor="username"
                        className="mb-2.5 block text-[10px] font-extrabold uppercase tracking-[0.15em] text-[#514658] dark:text-[#D5CBDC]"
                      >
                        Username
                      </label>
                      <div className="group relative">
                        <UserRound className="pointer-events-none absolute left-4 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-[#97899C] transition-colors group-focus-within:text-[var(--erp-legacy-714b67)] dark:text-[#887A91] dark:group-focus-within:text-[var(--erp-legacy-c5a8d0)]" />
                        <input
                          id="username"
                          name="username"
                          type="text"
                          placeholder="Masukkan username"
                          autoComplete="username"
                          autoCapitalize="none"
                          spellCheck={false}
                          value={username}
                          onChange={(event) => {
                            setUsername(event.target.value);
                            if (error) setError("");
                          }}
                          disabled={loading}
                          className="h-[55px] w-full rounded-[15px] border border-[#DDD6E1] bg-[#F8F6F9] pl-[47px] pr-4 text-[12px] font-medium text-[var(--erp-legacy-302939)] outline-none transition-all duration-200 placeholder:font-normal placeholder:text-[#97899C] hover:border-[#B9A9BE] focus:border-[var(--erp-legacy-714b67)] focus:bg-white focus:ring-4 focus:ring-[var(--erp-legacy-714b67)]/[0.09] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.09] dark:bg-[#201B27]/80 dark:text-white dark:placeholder:text-[#887A91] dark:hover:border-white/[0.16] dark:focus:border-[var(--erp-legacy-b995c7)]/50 dark:focus:bg-[#211B29] dark:focus:ring-[var(--erp-legacy-b995c7)]/[0.07]"
                        />
                      </div>
                    </div>

                    <div className="mb-5">
                      <div className="mb-2.5 flex items-center justify-between gap-3">
                        <label
                          htmlFor="password"
                          className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-[#514658] dark:text-[#D5CBDC]"
                        >
                          Password
                        </label>
                        <span className="flex items-center gap-1.5 text-[9px] font-semibold text-[#827489] dark:text-[#A99EAF]">
                          <LockKeyhole className="h-3 w-3" />
                          Protected
                        </span>
                      </div>

                      <div className="group relative">
                        <LockKeyhole className="pointer-events-none absolute left-4 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-[#97899C] transition-colors group-focus-within:text-[var(--erp-legacy-714b67)] dark:text-[#887A91] dark:group-focus-within:text-[var(--erp-legacy-c5a8d0)]" />
                        <input
                          id="password"
                          name="password"
                          type={showPassword ? "text" : "password"}
                          placeholder="Masukkan password"
                          autoComplete="current-password"
                          value={password}
                          onChange={(event) => {
                            setPassword(event.target.value);
                            if (error) setError("");
                          }}
                          disabled={loading}
                          className="h-[55px] w-full rounded-[15px] border border-[#DDD6E1] bg-[#F8F6F9] pl-[47px] pr-[52px] text-[12px] font-medium text-[var(--erp-legacy-302939)] outline-none transition-all duration-200 placeholder:font-normal placeholder:text-[#97899C] hover:border-[#B9A9BE] focus:border-[var(--erp-legacy-714b67)] focus:bg-white focus:ring-4 focus:ring-[var(--erp-legacy-714b67)]/[0.09] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.09] dark:bg-[#201B27]/80 dark:text-white dark:placeholder:text-[#887A91] dark:hover:border-white/[0.16] dark:focus:border-[var(--erp-legacy-b995c7)]/50 dark:focus:bg-[#211B29] dark:focus:ring-[var(--erp-legacy-b995c7)]/[0.07]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((visible) => !visible)}
                          disabled={loading}
                          aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                          aria-pressed={showPassword}
                          className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-[#827489] transition-colors hover:bg-[#F0E4EF] hover:text-[var(--erp-legacy-714b67)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--erp-legacy-714b67)]/50 disabled:opacity-40 dark:hover:bg-white/[0.04] dark:hover:text-[var(--erp-legacy-c5a8d0)] dark:focus-visible:ring-[var(--erp-legacy-b995c7)]/50"
                        >
                          {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                        </button>
                      </div>
                    </div>

                    {error && (
                      <div
                        role="alert"
                        aria-live="polite"
                        className="mb-5 flex items-start gap-2.5 rounded-[14px] border border-red-200 bg-red-50 px-3.5 py-3 text-[11px] leading-5 text-red-800 dark:border-red-400/20 dark:bg-red-400/[0.07] dark:text-red-200"
                      >
                        <span className="mt-[1px] flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-red-400 text-[10px] font-bold">!</span>
                        <p>{error}</p>
                      </div>
                    )}

                    <div className="mb-7 flex items-center gap-2.5">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--erp-legacy-714b67)] dark:text-[var(--erp-legacy-b995c7)]/80" />
                      <p className="text-[10px] leading-5 text-[#625969] dark:text-[#A99EAF]">
                        Gunakan akun resmi yang telah terdaftar pada sistem.
                      </p>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="group relative flex h-[56px] w-full items-center justify-center overflow-hidden rounded-[15px] bg-gradient-to-r from-[var(--erp-legacy-714b67)] via-[#79536F] to-[#895D80] px-5 text-[12px] font-extrabold tracking-[0.035em] text-white shadow-[0_12px_30px_rgba(113,75,103,0.20)] transition-all duration-300 hover:-translate-y-[1px] hover:shadow-[0_17px_38px_rgba(113,75,103,0.28)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--erp-legacy-714b67)] focus-visible:ring-offset-2 focus-visible:ring-offset-white active:translate-y-0 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 dark:from-[var(--erp-legacy-80618e)] dark:via-[#896B99] dark:to-[#9979A8] dark:text-white dark:shadow-[0_8px_30px_rgba(128,97,142,0.20)] dark:hover:shadow-[0_12px_35px_rgba(128,97,142,0.30)] dark:focus-visible:ring-[var(--erp-legacy-c5a8d0)] dark:focus-visible:ring-offset-[var(--erp-legacy-292332)]"
                    >
                      <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
                      {loading ? (
                        <span className="relative flex items-center gap-3">
                          <span className="h-[17px] w-[17px] animate-spin rounded-full border-2 border-white/30 border-t-white" />
                          Memverifikasi akun...
                        </span>
                      ) : (
                        <span className="relative flex items-center gap-2.5">
                          Masuk ke Sistem
                          <ArrowRight className="h-[17px] w-[17px] transition-transform duration-200 group-hover:translate-x-1" />
                        </span>
                      )}
                    </button>
                  </form>

                  <div className="mt-7 flex items-center justify-center gap-2.5 border-t border-[#DDD6E1] pt-5 dark:border-white/[0.07]">
                    <ShieldCheck className="h-[15px] w-[15px] text-[var(--erp-legacy-714b67)] dark:text-[var(--erp-legacy-b995c7)]/75" />
                    <p className="text-[9px] font-semibold tracking-[0.07em] text-[#827489] dark:text-[#A99EAF]">
                      SECURE ENTERPRISE ACCESS
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <footer className="mt-7 text-center">
              <p className="text-[10px] font-medium tracking-wide text-[#827489] dark:text-[#A99EAF]">
                © {new Date().getFullYear()} {companyName}
              </p>
              <p className="mt-2 text-[8px] font-extrabold uppercase tracking-[0.25em] text-[#97899C] dark:text-[#817487]">
                MGB ERP · Internal System
              </p>
            </footer>

            <div className="mt-5 flex items-center justify-center gap-2 text-[9px] text-[#827489] lg:hidden dark:text-[#A99EAF]">
              <Boxes className="h-3.5 w-3.5 text-[var(--erp-legacy-714b67)] dark:text-[var(--erp-legacy-b995c7)]/70" />
              <span>Gudang · Outlet · Pengadaan · Produksi</span>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}