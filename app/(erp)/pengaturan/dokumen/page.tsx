"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  FileText,
  Hash,
  Save,
  RotateCcw,
  CheckCircle2,
  Info,
  Receipt,
  Truck,
  ClipboardList,
  PackageCheck,
  Search,
} from "lucide-react";

type DocumentConfig = {
  id: string;
  name: string;
  description: string;
  prefix: string;
  example: string;
  icon: React.ReactNode;
  color: string;
};

const INITIAL_DOCUMENTS: DocumentConfig[] = [
  {
    id: "purchase",
    name: "Purchase Order",
    description: "Nomor dokumen pembelian / PO.",
    prefix: "PO",
    example: "PO-202609-00001",
    icon: <ClipboardList size={19} />,
    color: "bg-blue-50 text-blue-600",
  },
  {
    id: "goods-receipt",
    name: "Goods Receipt",
    description: "Nomor penerimaan barang dari supplier.",
    prefix: "GR",
    example: "GR-202609-00001",
    icon: <PackageCheck size={19} />,
    color: "bg-emerald-50 text-emerald-600",
  },
  {
    id: "delivery-order",
    name: "Delivery Order",
    description: "Nomor dokumen pengiriman barang.",
    prefix: "DO",
    example: "DO-202609-00001",
    icon: <Truck size={19} />,
    color: "bg-amber-50 text-amber-600",
  },
  {
    id: "surat-jalan",
    name: "Surat Jalan",
    description: "Nomor dokumen surat jalan pengiriman.",
    prefix: "SJ",
    example: "SJ-202609-00001",
    icon: <Receipt size={19} />,
    color: "bg-purple-50 text-purple-600",
  },
];

function getCurrentPeriod() {
  const now = new Date();

  const year = now.getFullYear();
  const month = String(
    now.getMonth() + 1
  ).padStart(2, "0");

  return `${year}${month}`;
}

function createExample(
  prefix: string
) {
  const period = getCurrentPeriod();

  return `${prefix || "DOC"}-${period}-00001`;
}

export default function DokumenPage() {
  const [documents, setDocuments] =
    useState<DocumentConfig[]>(
      INITIAL_DOCUMENTS
    );

  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [period, setPeriod] = useState("");


  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true); setError("");
        const response = await fetch("/api/settings/document-number", { credentials: "include", cache: "no-store" });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || "Gagal memuat konfigurasi.");
        if (cancelled) return;
        setPeriod(result.period || "");
        setDocuments((current) => current.map((item) => {
          const savedConfig = (result.data || []).find((row: { type: string; prefix: string }) => row.type === item.id);
          const prefix = savedConfig?.prefix || item.prefix;
          return { ...item, prefix, example: createExample(prefix) };
        }));
      } catch (err) { if (!cancelled) setError(err instanceof Error ? err.message : "Gagal memuat konfigurasi nomor dokumen."); }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, []);

  const filteredDocuments = useMemo(() => {
    const keyword = search
      .trim()
      .toLowerCase();

    if (!keyword) {
      return documents;
    }

    return documents.filter(
      (document) =>
        document.name
          .toLowerCase()
          .includes(keyword) ||
        document.prefix
          .toLowerCase()
          .includes(keyword)
    );
  }, [documents, search]);

  function updatePrefix(
    id: string,
    value: string
  ) {
    const prefix = value
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 10);

    setDocuments((current) =>
      current.map((document) =>
        document.id === id
          ? {
              ...document,
              prefix,
              example:
                createExample(prefix),
            }
          : document
      )
    );

    setSaved(false);
  }

  function resetDefaults() {
    setDocuments(
      INITIAL_DOCUMENTS.map(
        (document) => ({
          ...document,
          example: createExample(
            document.prefix
          ),
        })
      )
    );

    setSearch("");
    setSaved(false);
    setError("Nilai default baru berlaku setelah Anda menekan Simpan.");
  }

  async function handleSave() {
    try {
      setSaving(true); setSaved(false); setError("");
      const response = await fetch("/api/settings/document-number", {
        method: "PUT", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documents: documents.map(({ id, prefix }) => ({ id, prefix })) }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Gagal menyimpan konfigurasi.");
      setPeriod(result.period || period); setSaved(true);
      window.setTimeout(() => setSaved(false), 3000);
    } catch (err) { setError(err instanceof Error ? err.message : "Gagal menyimpan nomor dokumen."); }
    finally { setSaving(false); }
  }

  return (
    <main className="min-h-screen bg-[var(--erp-panel-tone-f7f6f8)] px-4 py-5 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1400px]">
        {error && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</div>}
        <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          {loading ? "Memuat konfigurasi..." : `Konfigurasi tersimpan untuk periode ${period || getCurrentPeriod()}`}
          <span className="rounded-full bg-amber-50 px-2.5 py-1 font-bold text-amber-700">Perlu integrasi ke generator transaksi</span>
        </div>
        {/* ================================================= */}
        {/* HEADER */}
        {/* ================================================= */}

        <div className="mb-7 flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <Link
              href="/pengaturan"
              className="mb-4 inline-flex items-center gap-2 text-xs font-bold text-slate-400 transition hover:text-[var(--erp-legacy-7a4e73)]"
            >
              <ArrowLeft size={14} />
              Pengaturan
            </Link>

            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[20px] bg-[var(--erp-tone-281d30)] text-[#b9d7cd] shadow-lg shadow-[var(--erp-arb-281d30)]/15">
                <FileText size={27} />
              </div>

              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[var(--erp-legacy-7a4e73)]">
                  System Configuration
                </p>

                <h1 className="mt-1 text-3xl font-black tracking-tight text-[var(--erp-arb-281d30)] sm:text-4xl">
                  Pengaturan Nomor Dokumen
                </h1>

                <p className="mt-1 max-w-2xl text-sm text-slate-500">
                  Atur prefix dan format penomoran
                  dokumen operasional MGB ERP.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={resetDefaults}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl border border-[var(--erp-tone-e2dee5)] bg-card px-4 text-sm font-bold text-[var(--erp-arb-281d30)] shadow-sm transition hover:border-[#a9c6bd] hover:bg-[var(--erp-panel-tone-f9f8fa)]"
            >
              <RotateCcw size={16} />
              Reset
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving || loading}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-[var(--erp-tone-281d30)] px-5 text-sm font-bold text-white shadow-lg shadow-[var(--erp-arb-281d30)]/15 transition hover:-translate-y-0.5 hover:bg-[var(--erp-tone-382a43)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  Menyimpan...
                </>
              ) : (
                <>
                  <Save size={16} />
                  Simpan Pengaturan
                </>
              )}
            </button>
          </div>
        </div>

        {/* ================================================= */}
        {/* SUCCESS */}
        {/* ================================================= */}

        {saved && (
          <div className="mb-5 flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
            <CheckCircle2 size={18} />
            Pengaturan berhasil disimpan pada sesi
            ini.
          </div>
        )}

        {/* ================================================= */}
        {/* INFO */}
        {/* ================================================= */}

        <div className="mb-6 rounded-[24px] border border-[var(--erp-tone-e2dee5)] bg-[var(--erp-tone-281d30)] p-5 text-white shadow-[0_18px_50px_rgba(24,53,45,0.10)] sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-[#b9d7cd]">
              <Hash size={21} />
            </div>

            <div className="flex-1">
              <p className="text-sm font-black">
                Format penomoran MGB ERP
              </p>

              <p className="mt-1 text-xs leading-5 text-white/60">
                Format preview menggunakan pola{" "}
                <span className="font-bold text-white/90">
                  PREFIX-YYYYMM-NOMOR
                </span>
                . Contoh akan mengikuti periode
                tahun dan bulan saat ini.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
              <p className="text-[9px] font-black uppercase tracking-[0.15em] text-white/40">
                Periode Aktif
              </p>

              <p className="mt-1 text-sm font-black text-[#b9d7cd]">
                {getCurrentPeriod()}
              </p>
            </div>
          </div>
        </div>

        {/* ================================================= */}
        {/* CONTENT */}
        {/* ================================================= */}

        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          {/* DOCUMENT TABLE */}

          <section className="overflow-hidden rounded-[28px] border border-[var(--erp-tone-e2dee5)] bg-card shadow-[0_18px_60px_rgba(24,53,45,0.07)]">
            <div className="border-b border-[var(--erp-tone-efeef0)] p-5 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-lg font-black text-[var(--erp-arb-281d30)]">
                    Format Dokumen
                  </h2>

                  <p className="mt-1 text-xs text-slate-400">
                    Tentukan prefix untuk masing-masing
                    jenis dokumen.
                  </p>
                </div>

                <div className="relative w-full sm:w-[260px]">
                  <Search
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />

                  <input
                    value={search}
                    onChange={(event) =>
                      setSearch(
                        event.target.value
                      )
                    }
                    placeholder="Cari dokumen..."
                    className="h-10 w-full rounded-xl border border-[var(--erp-tone-e4e1e6)] bg-[var(--erp-panel-tone-f9f8fa)] pl-10 pr-3 text-xs font-medium text-[var(--erp-arb-281d30)] outline-none transition focus:border-[#82a99e] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                  />
                </div>
              </div>
            </div>

            {/* DESKTOP TABLE */}

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px]">
                <thead>
                  <tr className="border-b border-[var(--erp-tone-efeef0)] bg-[#FBFBFB]">
                    <th className="px-6 py-4 text-left text-[10px] font-black uppercase tracking-[0.15em] text-slate-400">
                      Dokumen
                    </th>

                    <th className="px-6 py-4 text-left text-[10px] font-black uppercase tracking-[0.15em] text-slate-400">
                      Prefix
                    </th>

                    <th className="px-6 py-4 text-left text-[10px] font-black uppercase tracking-[0.15em] text-slate-400">
                      Contoh Nomor
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {filteredDocuments.map(
                    (document) => (
                      <tr
                        key={document.id}
                        className="border-b border-[var(--erp-tone-f2f1f2)] transition hover:bg-[#FCFCFC]"
                      >
                        <td className="px-6 py-5">
                          <div className="flex items-center gap-3">
                            <div
                              className={`flex h-10 w-10 items-center justify-center rounded-xl ${document.color}`}
                            >
                              {document.icon}
                            </div>

                            <div>
                              <p className="text-sm font-black text-[var(--erp-arb-281d30)]">
                                {document.name}
                              </p>

                              <p className="mt-1 text-[10px] text-slate-400">
                                {document.description}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-6 py-5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-400">
                              #
                            </span>

                            <input
                              value={
                                document.prefix
                              }
                              onChange={(
                                event
                              ) =>
                                updatePrefix(
                                  document.id,
                                  event.target
                                    .value
                                )
                              }
                              maxLength={10}
                              className="h-10 w-[110px] rounded-xl border border-[var(--erp-tone-e4e1e6)] bg-[var(--erp-panel-tone-f9f8fa)] px-3 text-sm font-black uppercase tracking-wider text-[var(--erp-arb-281d30)] outline-none transition focus:border-[#82a99e] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                            />
                          </div>
                        </td>

                        <td className="px-6 py-5">
                          <div className="inline-flex items-center rounded-xl border border-[var(--erp-tone-e7e4e9)] bg-[var(--erp-panel-tone-f9f8fa)] px-4 py-2.5">
                            <span className="font-mono text-xs font-bold tracking-wide text-[var(--erp-legacy-7a4e73)]">
                              {
                                document.example
                              }
                            </span>
                          </div>
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>

            {/* MOBILE CARDS */}

            <div className="divide-y divide-[var(--erp-arb-efeef0)] md:hidden">
              {filteredDocuments.map(
                (document) => (
                  <div
                    key={document.id}
                    className="p-5"
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${document.color}`}
                      >
                        {document.icon}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-black text-[var(--erp-arb-281d30)]">
                          {document.name}
                        </p>

                        <p className="mt-1 text-[10px] leading-5 text-slate-400">
                          {
                            document.description
                          }
                        </p>

                        <div className="mt-4 grid grid-cols-2 gap-3">
                          <div>
                            <p className="mb-1.5 text-[9px] font-black uppercase tracking-wider text-slate-400">
                              Prefix
                            </p>

                            <input
                              value={
                                document.prefix
                              }
                              onChange={(
                                event
                              ) =>
                                updatePrefix(
                                  document.id,
                                  event.target
                                    .value
                                )
                              }
                              maxLength={10}
                              className="h-10 w-full rounded-xl border border-[var(--erp-tone-e4e1e6)] bg-[var(--erp-panel-tone-f9f8fa)] px-3 text-sm font-black uppercase text-[var(--erp-arb-281d30)] outline-none focus:border-[#82a99e] focus:bg-white"
                            />
                          </div>

                          <div>
                            <p className="mb-1.5 text-[9px] font-black uppercase tracking-wider text-slate-400">
                              Contoh
                            </p>

                            <div className="flex h-10 items-center overflow-hidden rounded-xl border border-[var(--erp-tone-e7e4e9)] bg-[var(--erp-panel-tone-f9f8fa)] px-3">
                              <span className="truncate font-mono text-[10px] font-bold text-[var(--erp-legacy-7a4e73)]">
                                {
                                  document.example
                                }
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              )}
            </div>

            {filteredDocuments.length ===
              0 && (
              <div className="px-6 py-16 text-center">
                <Search
                  size={28}
                  className="mx-auto text-slate-300"
                />

                <p className="mt-3 text-sm font-black text-[var(--erp-arb-281d30)]">
                  Dokumen tidak ditemukan
                </p>

                <p className="mt-1 text-xs text-slate-400">
                  Coba gunakan kata pencarian lain.
                </p>
              </div>
            )}

            <div className="border-t border-[var(--erp-tone-efeef0)] bg-[#FBFBFB] px-5 py-4 sm:px-6">
              <div className="flex items-start gap-2">
                <Info
                  size={15}
                  className="mt-0.5 shrink-0 text-[var(--erp-legacy-7a4e73)]"
                />

                <p className="text-[10px] leading-5 text-slate-400">
                  Perubahan prefix di halaman ini
                  saat ini hanya merupakan konfigurasi
                  tampilan. Generator nomor dokumen
                  existing tidak diubah sampai
                  konfigurasi nomor dokumen di database
                  tersedia.
                </p>
              </div>
            </div>
          </section>

          {/* PREVIEW PANEL */}

          <aside className="space-y-5">
            <div className="overflow-hidden rounded-[28px] border border-[var(--erp-tone-e2dee5)] bg-card shadow-[0_18px_60px_rgba(24,53,45,0.07)]">
              <div className="border-b border-[var(--erp-tone-efeef0)] p-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f1eff3)] text-[var(--erp-legacy-7a4e73)]">
                    <Hash size={19} />
                  </div>

                  <div>
                    <h3 className="text-sm font-black text-[var(--erp-arb-281d30)]">
                      Preview Format
                    </h3>

                    <p className="mt-0.5 text-[10px] text-slate-400">
                      Contoh nomor dokumen
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-3 p-5">
                {documents.map(
                  (document) => (
                    <div
                      key={document.id}
                      className="rounded-2xl border border-[var(--erp-tone-e9e7ea)] bg-[var(--erp-panel-tone-f9f8fa)] p-4"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                          {document.name}
                        </span>

                        <span className="rounded-lg bg-card px-2 py-1 text-[9px] font-black text-[var(--erp-legacy-7a4e73)] shadow-sm">
                          {document.prefix ||
                            "DOC"}
                        </span>
                      </div>

                      <p className="mt-3 truncate font-mono text-xs font-bold text-[var(--erp-arb-281d30)]">
                        {document.example}
                      </p>
                    </div>
                  )
                )}
              </div>
            </div>

            <div className="rounded-[28px] border border-[var(--erp-tone-e2dee5)] bg-[var(--erp-tone-281d30)] p-6 text-white shadow-[0_18px_60px_rgba(24,53,45,0.12)]">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-[#b9d7cd]">
                <CheckCircle2 size={19} />
              </div>

              <h3 className="mt-5 text-sm font-black">
                Penomoran Konsisten
              </h3>

              <p className="mt-2 text-xs leading-6 text-white/55">
                Gunakan prefix yang singkat dan mudah
                dikenali agar dokumen lebih mudah
                dicari, dilacak, dan direferensikan
                oleh tim operasional.
              </p>

              <div className="mt-5 border-t border-white/10 pt-4">
                <p className="text-[9px] font-black uppercase tracking-[0.15em] text-white/35">
                  Format
                </p>

                <p className="mt-2 font-mono text-xs font-bold text-[#b9d7cd]">
                  PREFIX - YYYYMM - 00001
                </p>
              </div>
            </div>
          </aside>
        </div>

        {/* ================================================= */}
        {/* FOOTER */}
        {/* ================================================= */}

        <div className="mt-6 flex flex-col gap-2 border-t border-[var(--erp-tone-e2dee5)] pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-slate-400">
            MGB ERP • Document Number Configuration
          </p>

          <p className="text-[10px] text-slate-400">
            PT. MITRA GARAM BOGATAMA
          </p>
        </div>
      </div>
    </main>
  );
}