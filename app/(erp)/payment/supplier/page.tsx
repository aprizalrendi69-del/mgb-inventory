
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  CreditCard,
  FileCheck2,
  FileText,
  Fingerprint,
  Landmark,
  Loader2,
  LockKeyhole,
  ReceiptText,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from "lucide-react";

type Payable = {
  id: number;
  supplierId: number;
  supplierName: string;
  supplier?: { name?: string } | null;
  invoiceNumber: string;
  invoiceDate: string | null;
  dueDate: string | null;
  amount: number;
  paidAmount: number;
  outstanding: number;
  status: string;
  transactionNumber?: string;
  source?: string;
  outletName?: string;
  purchase?: { number?: string } | null;
  outletPurchase?: { number?: string; outlet?: { name?: string } } | null;
};

type SupplierGroup = {
  id: number;
  name: string;
  invoices: Payable[];
  total: number;
};

type Allocation = {
  paymentNumber?: string;
  invoiceNumber?: string;
  purchaseNumber?: string;
  allocatedAmount?: number;
};

type PaymentResult = {
  allocations?: Allocation[];
  [key: string]: any;
};

const money = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

const compactMoney = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(Number(value || 0));

const dateLabel = (value?: string | null) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const today = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000)
    .toISOString()
    .slice(0, 10);
};

const getNumericAmount = (value: string) =>
  Number(value.replace(/\./g, "").replace(",", "."));

export default function SupplierPaymentPage() {
  const [payables, setPayables] = useState<Payable[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(today());
  const [referenceNumber, setReferenceNumber] = useState("");
  const [note, setNote] = useState("");

  const [notice, setNotice] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const [lastResult, setLastResult] = useState<PaymentResult | null>(null);

  async function load() {
    setLoading(true);

    try {
      const response = await fetch("/api/purchase-payable", {
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok || !Array.isArray(data)) {
        throw new Error(
          data?.error || "Gagal memuat hutang supplier."
        );
      }

      setPayables(
        data.filter(
          (row: Payable) => Number(row.outstanding) > 0
        )
      );
    } catch (error: any) {
      setNotice({
        ok: false,
        text: error?.message || "Gagal memuat data.",
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const groups = useMemo<SupplierGroup[]>(() => {
    const map = new Map<number, SupplierGroup>();

    for (const row of payables) {
      const id = Number(row.supplierId || 0);
      if (!id) continue;

      const current = map.get(id);

      if (current) {
        current.invoices.push(row);
        current.total += Number(row.outstanding || 0);
      } else {
        map.set(id, {
          id,
          name:
            row.supplierName ||
            row.supplier?.name ||
            "Supplier",
          invoices: [row],
          total: Number(row.outstanding || 0),
        });
      }
    }

    return [...map.values()]
      .map((group) => ({
        ...group,
        invoices: group.invoices.sort(
          (a, b) =>
            new Date(a.invoiceDate || 0).getTime() -
            new Date(b.invoiceDate || 0).getTime()
        ),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "id"));
  }, [payables]);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();

    if (!keyword) return groups;

    return groups.filter(
      (group) =>
        group.name.toLowerCase().includes(keyword) ||
        group.invoices.some((invoice) =>
          [
            invoice.invoiceNumber,
            invoice.transactionNumber,
            invoice.purchase?.number,
            invoice.outletPurchase?.number,
          ]
            .filter(Boolean)
            .some((value) =>
              String(value).toLowerCase().includes(keyword)
            )
        )
    );
  }, [groups, query]);

  const selected =
    groups.find((group) => group.id === selectedId) || null;

  const totalOutstanding = groups.reduce(
    (sum, group) => sum + group.total,
    0
  );

  const invoiceCount = groups.reduce(
    (sum, group) => sum + group.invoices.length,
    0
  );

  const overdueCount = groups.reduce(
    (sum, group) =>
      sum +
      group.invoices.filter(
        (invoice) =>
          invoice.dueDate &&
          new Date(invoice.dueDate).getTime() <
            new Date(today()).getTime()
      ).length,
    0
  );

  const numericAmount = getNumericAmount(amount);

  async function submitPayment() {
    if (!selected) return;

    if (
      !Number.isFinite(numericAmount) ||
      numericAmount <= 0
    ) {
      setNotice({
        ok: false,
        text: "Masukkan nominal pembayaran yang valid.",
      });
      return;
    }

    if (numericAmount > selected.total) {
      setNotice({
        ok: false,
        text: `Nominal melebihi total hutang ${money(selected.total)}.`,
      });
      return;
    }

    if (!paymentDate) {
      setNotice({
        ok: false,
        text: "Tanggal pembayaran wajib diisi.",
      });
      return;
    }

    setSaving(true);
    setNotice(null);
    setLastResult(null);

    try {
      const response = await fetch(
        "/api/payment/supplier-settlement",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            supplierId: selected.id,
            amount: numericAmount,
            paymentDate,
            referenceNumber,
            note,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Pembayaran gagal diproses."
        );
      }

      setNotice({
        ok: true,
        text:
          data.message ||
          "Pembayaran berhasil diproses.",
      });

      setLastResult(data.data);
      setAmount("");
      setReferenceNumber("");
      setNote("");

      await load();
    } catch (error: any) {
      setNotice({
        ok: false,
        text: error?.message || "Pembayaran gagal.",
      });
    } finally {
      setSaving(false);
    }
  }

  function selectSupplier(id: number) {
    setSelectedId(id);
    setAmount("");
    setLastResult(null);
    setNotice(null);
  }

  function fillFullAmount() {
    if (selected) {
      setAmount(String(selected.total));
    }
  }

  return (
    <main className="min-h-screen overflow-hidden bg-[#f3f6fb] text-slate-900 transition-colors duration-500 dark:bg-[var(--erp-tone-100c14)] dark:text-white">

      {/* Ambient background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -right-40 -top-40 h-[500px] w-[500px] rounded-full bg-blue-400/[.07] blur-[120px] dark:bg-blue-500/[.09]" />
        <div className="absolute -bottom-40 -left-40 h-[500px] w-[500px] rounded-full bg-cyan-400/[.06] blur-[120px]" />
      </div>

      <div className="relative mx-auto max-w-[1600px] space-y-7 p-4 md:p-7 xl:p-9">

        {/* Header */}
        <header className="relative overflow-hidden rounded-[28px] border border-slate-200/80 bg-card shadow-sm dark:border-white/[.08] dark:bg-[#101d30]">

          <div className="absolute inset-0 bg-gradient-to-br from-blue-50 via-transparent to-cyan-50/70 dark:from-blue-500/[.08] dark:via-transparent dark:to-cyan-500/[.04]" />

          <div className="absolute -right-12 -top-24 h-72 w-72 rounded-full border-[35px] border-blue-500/[.04] dark:border-blue-400/[.06]" />
          <div className="absolute -right-4 -top-16 h-56 w-56 rounded-full border border-blue-500/[.08] dark:border-blue-300/[.10]" />

          <div className="relative flex flex-wrap items-center justify-between gap-5 p-5 md:p-8">

            <div className="min-w-0">
              <Link
                href="/payment"
                className="mb-6 inline-flex items-center gap-2 rounded-lg text-xs font-bold text-slate-500 transition hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-300"
              >
                <ArrowLeft size={15} />
                Kembali ke Payment
              </Link>

              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0753ad] to-[#087edb] text-white shadow-lg shadow-blue-900/20">
                  <Landmark size={24} />
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-[10px] font-black uppercase tracking-[.25em] text-blue-600 dark:text-blue-300">
                      MGB FINANCE
                    </p>
                    <span className="h-1 w-1 rounded-full bg-blue-400" />
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Corporate Banking
                    </p>
                  </div>

                  <h1 className="mt-1 text-2xl font-black tracking-tight md:text-3xl">
                    Pembayaran Supplier
                  </h1>
                </div>
              </div>

              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                Pusat kendali pembayaran hutang supplier.
                Kelola beberapa invoice dalam satu transaksi
                dengan alokasi pembayaran otomatis berdasarkan
                metode FIFO.
              </p>

              <div className="mt-5 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-[10px] font-bold text-blue-700 dark:border-blue-400/20 dark:bg-blue-400/[.08] dark:text-blue-300">
                  <ShieldCheck size={12} />
                  Secure Transaction
                </span>

                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3 py-1.5 text-[10px] font-bold text-slate-600 dark:border-white/10 dark:bg-white/[.04] dark:text-slate-300">
                  <Fingerprint size={12} />
                  FIFO Allocation
                </span>
              </div>
            </div>

            <div className="flex w-full flex-col gap-3 sm:w-auto">
              <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 backdrop-blur-xl dark:border-white/10 dark:bg-white/[.04]">
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <CalendarDays size={13} />
                  Tanggal operasional
                </div>

                <p className="mt-2 text-sm font-black">
                  {new Date().toLocaleDateString("id-ID", {
                    weekday: "long",
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                  })}
                </p>

                <div className="mt-2 flex items-center gap-1.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  Finance System Active
                </div>
              </div>

              <button
                onClick={() => void load()}
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-card px-5 py-3 text-xs font-bold shadow-sm transition hover:border-blue-300 hover:bg-blue-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/[.05] dark:hover:bg-blue-400/10"
              >
                <RefreshCw
                  size={15}
                  className={loading ? "animate-spin" : ""}
                />
                Refresh Data
              </button>
            </div>
          </div>
        </header>

        {/* Metrics */}
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

          <Metric
            icon={<Building2 size={20} />}
            label="Supplier Aktif"
            value={String(groups.length)}
            description="Memiliki hutang terbuka"
            color="blue"
            suffix="Supplier"
          />

          <Metric
            icon={<ReceiptText size={20} />}
            label="Invoice Terbuka"
            value={String(invoiceCount)}
            description="Dokumen belum lunas"
            color="cyan"
            suffix="Dokumen"
          />

          <Metric
            icon={<Wallet size={20} />}
            label="Total Outstanding"
            value={compactMoney(totalOutstanding)}
            description={money(totalOutstanding)}
            color="indigo"
            suffix="IDR"
          />

          <Metric
            icon={<Clock3 size={20} />}
            label="Invoice Jatuh Tempo"
            value={String(overdueCount)}
            description="Melewati tanggal tempo"
            color="amber"
            suffix="Invoice"
          />
        </section>

        {/* Notice */}
        {notice && (
          <div
            className={`flex items-start gap-3 rounded-2xl border p-4 shadow-sm animate-in fade-in slide-in-from-top-2 duration-300 ${
              notice.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/[.08] dark:text-emerald-200"
                : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-400/20 dark:bg-rose-400/[.08] dark:text-rose-200"
            }`}
          >
            {notice.ok ? (
              <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
            ) : (
              <X size={19} className="mt-0.5 shrink-0" />
            )}

            <div className="min-w-0 flex-1 text-sm font-semibold">
              {notice.text}
            </div>

            <button
              onClick={() => setNotice(null)}
              className="opacity-60 transition hover:opacity-100"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* Allocation success */}
        {lastResult && (
          <section className="overflow-hidden rounded-[24px] border border-emerald-200 bg-card shadow-sm dark:border-emerald-400/20 dark:bg-[#101e2c] animate-in fade-in slide-in-from-top-3 duration-500">

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 bg-emerald-50/70 p-5 dark:border-emerald-400/10 dark:bg-emerald-400/[.06]">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-lg shadow-emerald-900/15">
                  <Check size={21} />
                </div>

                <div>
                  <h3 className="font-black text-emerald-800 dark:text-emerald-200">
                    Pembayaran Berhasil Diproses
                  </h3>
                  <p className="mt-1 text-xs text-emerald-700/70 dark:text-emerald-300/70">
                    Rincian alokasi pembayaran berdasarkan FIFO
                  </p>
                </div>
              </div>

              <span className="rounded-full border border-emerald-200 bg-card px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/[.08] dark:text-emerald-300">
                Completed
              </span>
            </div>

            <div className="space-y-2 p-4 md:p-5">
              {lastResult.allocations?.map((row, index) => (
                <div
                  key={row.paymentNumber || index}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-white/[.06] dark:bg-white/[.03]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300">
                      <FileCheck2 size={17} />
                    </div>

                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold">
                        {row.invoiceNumber || "-"}
                      </p>
                      <p className="mt-1 truncate text-[10px] text-slate-500">
                        {row.purchaseNumber || "-"} · {row.paymentNumber || "-"}
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-sm font-black tabular-nums text-emerald-600 dark:text-emerald-300">
                      {money(Number(row.allocatedAmount || 0))}
                    </p>
                    <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                      Allocated
                    </p>
                  </div>
                </div>
              ))}

              {!lastResult.allocations?.length && (
                <p className="text-sm text-slate-500">
                  Transaksi berhasil. Tidak ada rincian alokasi yang dikembalikan.
                </p>
              )}
            </div>
          </section>
        )}

        {/* Main workspace */}
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_440px]">

          {/* Supplier list */}
          <section className="overflow-hidden rounded-[24px] border border-slate-200 bg-card shadow-sm transition-colors dark:border-white/[.08] dark:bg-[#101d30]">

            <div className="border-b border-slate-100 p-5 dark:border-white/[.07]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-400/10 dark:text-blue-300">
                      <Building2 size={18} />
                    </div>

                    <h2 className="text-base font-black">
                      Daftar Supplier
                    </h2>
                  </div>

                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    Pilih supplier untuk memulai pembayaran.
                  </p>
                </div>

                <span className="rounded-lg bg-blue-50 px-3 py-1.5 text-[10px] font-black text-blue-700 dark:bg-blue-400/10 dark:text-blue-300">
                  {filtered.length} SUPPLIER
                </span>
              </div>

              <div className="relative mt-5">
                <Search
                  size={17}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari nama supplier, invoice atau nomor PO..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3.5 pl-11 pr-4 text-sm font-medium outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-500/[.07] dark:border-white/10 dark:bg-white/[.03] dark:focus:border-blue-400 dark:focus:bg-white/[.05]"
                />
              </div>
            </div>

            {loading ? (
              <div className="flex min-h-[320px] flex-col items-center justify-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-400/10 dark:text-blue-300">
                  <Loader2 size={24} className="animate-spin" />
                </div>
                <p className="text-sm font-bold">Memuat data supplier...</p>
                <p className="text-xs text-slate-400">
                  Mengambil informasi accounts payable
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/[.06]">

                {filtered.map((group) => {
                  const active = selectedId === group.id;

                  const overdue = group.invoices.filter(
                    (invoice) =>
                      invoice.dueDate &&
                      new Date(invoice.dueDate).getTime() <
                        new Date(today()).getTime()
                  ).length;

                  return (
                    <button
                      key={group.id}
                      onClick={() => selectSupplier(group.id)}
                      className={`group relative w-full overflow-hidden p-5 text-left transition-all duration-300 ${
                        active
                          ? "bg-blue-50/80 dark:bg-blue-400/[.07]"
                          : "hover:bg-slate-50 dark:hover:bg-white/[.025]"
                      }`}
                    >
                      {active && (
                        <span className="absolute bottom-0 left-0 top-0 w-1 bg-blue-600 dark:bg-blue-400" />
                      )}

                      <div className="flex items-center gap-4">
                        <div
                          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-all duration-300 ${
                            active
                              ? "bg-gradient-to-br from-blue-600 to-blue-500 text-white shadow-lg shadow-blue-900/20"
                              : "bg-slate-100 text-slate-500 group-hover:bg-blue-50 group-hover:text-blue-600 dark:bg-white/[.06] dark:text-slate-400 dark:group-hover:bg-blue-400/10 dark:group-hover:text-blue-300"
                          }`}
                        >
                          <Building2 size={21} />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-black">
                              {group.name}
                            </p>

                            {overdue > 0 && (
                              <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[9px] font-black text-amber-700 dark:bg-amber-400/10 dark:text-amber-300">
                                {overdue} OVERDUE
                              </span>
                            )}
                          </div>

                          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            <span className="flex items-center gap-1">
                              <FileText size={11} />
                              {group.invoices.length} dokumen
                            </span>

                            <span className="flex items-center gap-1">
                              <CalendarDays size={11} />
                              Sejak {dateLabel(group.invoices[0]?.invoiceDate)}
                            </span>
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <p className="text-sm font-black tabular-nums tracking-tight">
                            {money(group.total)}
                          </p>
                          <p className="mt-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">
                            Outstanding
                          </p>
                        </div>

                        <ChevronRight
                          size={17}
                          className={`shrink-0 transition-all duration-300 ${
                            active
                              ? "translate-x-0 text-blue-600 dark:text-blue-300"
                              : "-translate-x-1 text-slate-300 group-hover:translate-x-0 group-hover:text-blue-500"
                          }`}
                        />
                      </div>
                    </button>
                  );
                })}

                {!filtered.length && (
                  <div className="flex min-h-[280px] flex-col items-center justify-center p-8 text-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-white/[.05]">
                      <Search size={24} />
                    </div>
                    <p className="mt-4 text-sm font-bold">
                      Supplier tidak ditemukan
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Coba gunakan kata kunci pencarian lain.
                    </p>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3 dark:border-white/[.06] dark:bg-white/[.02]">
              <span className="text-[10px] font-semibold text-slate-400">
                MGB Accounts Payable
              </span>

              <span className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Data Terhubung
              </span>
            </div>
          </section>

          {/* Payment form */}
          <section className="overflow-hidden rounded-[24px] border border-slate-200 bg-card shadow-sm dark:border-white/[.08] dark:bg-[#101d30] xl:sticky xl:top-5">

            {!selected ? (
              <div className="flex min-h-[560px] flex-col items-center justify-center p-8 text-center">
                <div className="relative flex h-24 w-24 items-center justify-center rounded-[30px] bg-gradient-to-br from-blue-50 to-cyan-50 text-blue-600 dark:from-blue-500/10 dark:to-cyan-500/[.06] dark:text-blue-300">
                  <CreditCard size={40} />
                  <div className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-xl border-4 border-white bg-blue-600 text-white dark:border-[#101d30]">
                    <Sparkles size={14} />
                  </div>
                </div>

                <h3 className="mt-6 text-lg font-black">
                  Pembayaran Supplier
                </h3>

                <p className="mt-2 max-w-[260px] text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Pilih supplier dari daftar di sebelah kiri untuk melihat invoice dan melakukan pembayaran gabungan.
                </p>

                <div className="mt-6 flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-4 py-2 text-[10px] font-bold text-blue-700 dark:border-blue-400/20 dark:bg-blue-400/[.07] dark:text-blue-300">
                  <ArrowLeft size={13} />
                  Pilih supplier terlebih dahulu
                </div>
              </div>
            ) : (
              <>
                {/* Form header */}
                <div className="relative overflow-hidden bg-gradient-to-br from-[#064b9b] via-[#075db8] to-[#0785d1] p-5 text-white">

                  <div className="absolute -right-10 -top-20 h-52 w-52 rounded-full border-[25px] border-white/[.06]" />
                  <div className="absolute -right-4 -top-14 h-40 w-40 rounded-full border border-white/[.12]" />

                  <div className="relative">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-[.2em] text-blue-100">
                        <LockKeyhole size={12} />
                        Payment Authorization
                      </span>

                      <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[9px] font-bold">
                        FIFO
                      </span>
                    </div>

                    <div className="mt-5 flex items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
                        <Building2 size={22} />
                      </div>

                      <div className="min-w-0">
                        <p className="text-[9px] font-bold uppercase tracking-wider text-blue-100">
                          Penerima Pembayaran
                        </p>
                        <h2 className="mt-1 truncate text-lg font-black">
                          {selected.name}
                        </h2>
                      </div>
                    </div>

                    <div className="mt-5 border-t border-white/15 pt-4">
                      <p className="text-[10px] font-medium text-blue-100">
                        Total Hutang Terbuka
                      </p>
                      <p className="mt-1 text-2xl font-black tracking-tight tabular-nums">
                        {money(selected.total)}
                      </p>

                      <div className="mt-3 flex items-center justify-between text-[10px] text-blue-100">
                        <span>{selected.invoices.length} invoice terbuka</span>
                        <span>Supplier ID #{selected.id}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-5 p-5">

                  {/* Invoice list */}
                  <div>
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-black">
                          Rincian Invoice
                        </h3>
                        <p className="mt-1 text-[10px] text-slate-400">
                          Urutan pelunasan otomatis FIFO
                        </p>
                      </div>

                      <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-[9px] font-black text-blue-700 dark:bg-blue-400/10 dark:text-blue-300">
                        {selected.invoices.length} DOKUMEN
                      </span>
                    </div>

                    <div className="max-h-64 space-y-2 overflow-y-auto pr-1">

                      {selected.invoices.map((invoice, index) => {
                        const overdue =
                          !!invoice.dueDate &&
                          new Date(invoice.dueDate).getTime() <
                            new Date(today()).getTime();

                        return (
                          <div
                            key={invoice.id}
                            className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 transition hover:border-blue-200 dark:border-white/[.07] dark:bg-white/[.025] dark:hover:border-blue-400/20"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-blue-100 text-[9px] font-black text-blue-700 dark:bg-blue-400/10 dark:text-blue-300">
                                  {index + 1}
                                </span>

                                <span className="text-[9px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-300">
                                  FIFO
                                </span>

                                {overdue && (
                                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[8px] font-black text-amber-700 dark:bg-amber-400/10 dark:text-amber-300">
                                    OVERDUE
                                  </span>
                                )}
                              </div>

                              <strong className="text-xs tabular-nums">
                                {money(invoice.outstanding)}
                              </strong>
                            </div>

                            <p className="mt-2 text-xs font-black">
                              {invoice.invoiceNumber}
                            </p>

                            <p className="mt-1 truncate text-[10px] text-slate-500">
                              {invoice.transactionNumber ||
                                invoice.purchase?.number ||
                                invoice.outletPurchase?.number ||
                                "-"}
                            </p>

                            <div className="mt-2 flex flex-wrap justify-between gap-2 text-[9px] text-slate-400">
                              <span>
                                {invoice.outletName ||
                                  invoice.outletPurchase?.outlet?.name ||
                                  "Pusat"}
                              </span>
                              <span>
                                {dateLabel(invoice.invoiceDate)}
                                {" · "}
                                Tempo {dateLabel(invoice.dueDate)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Payment amount */}
                  <div className="border-t border-slate-100 pt-5 dark:border-white/[.07]">
                    <div className="mb-3 flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-400/10 dark:text-blue-300">
                        <Banknote size={17} />
                      </div>

                      <div>
                        <h3 className="text-xs font-black">
                          Detail Transaksi
                        </h3>
                        <p className="text-[10px] text-slate-400">
                          Masukkan informasi pembayaran
                        </p>
                      </div>
                    </div>

                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      Nominal Pembayaran

                      <div className="relative mt-2">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-black text-slate-400">
                          Rp
                        </span>

                        <input
                          value={amount}
                          onChange={(e) => setAmount(e.target.value)}
                          inputMode="decimal"
                          placeholder="0"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-4 pl-12 pr-4 text-xl font-black tabular-nums outline-none transition placeholder:text-slate-300 focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-500/[.07] dark:border-white/10 dark:bg-white/[.04] dark:focus:border-blue-400 dark:focus:bg-white/[.06]"
                        />
                      </div>
                    </label>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="text-[10px] text-slate-400">
                        Maksimal {money(selected.total)}
                      </span>

                      <button
                        type="button"
                        onClick={fillFullAmount}
                        className="text-[10px] font-black text-blue-600 transition hover:text-blue-800 dark:text-blue-300 dark:hover:text-blue-200"
                      >
                        BAYAR SELURUHNYA
                      </button>
                    </div>

                    {Number.isFinite(numericAmount) &&
                      numericAmount > 0 && (
                        <div className="mt-3 flex items-center justify-between rounded-xl bg-blue-50 p-3 dark:bg-blue-400/[.07]">
                          <span className="text-[10px] font-bold text-blue-700 dark:text-blue-300">
                            Estimasi sisa hutang
                          </span>

                          <strong className="text-xs text-blue-800 dark:text-blue-200">
                            {money(
                              Math.max(
                                0,
                                selected.total - numericAmount
                              )
                            )}
                          </strong>
                        </div>
                      )}
                  </div>

                  {/* Date */}
                  <FormField
                    label="Tanggal Pembayaran"
                    icon={<CalendarDays size={15} />}
                  >
                    <input
                      type="date"
                      value={paymentDate}
                      onChange={(e) =>
                        setPaymentDate(e.target.value)
                      }
                      className="form-input-premium"
                    />
                  </FormField>

                  {/* Reference */}
                  <FormField
                    label="Nomor Referensi Transfer"
                    icon={<CreditCard size={15} />}
                  >
                    <input
                      value={referenceNumber}
                      onChange={(e) =>
                        setReferenceNumber(e.target.value)
                      }
                      placeholder="Nomor bukti / referensi bank"
                      className="form-input-premium"
                    />
                  </FormField>

                  {/* Note */}
                  <FormField
                    label="Catatan Pembayaran"
                    icon={<FileText size={15} />}
                  >
                    <textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Tambahkan catatan transaksi (opsional)"
                      rows={2}
                      className="form-input-premium resize-none"
                    />
                  </FormField>

                  {/* FIFO info */}
                  <div className="rounded-xl border border-blue-200/80 bg-blue-50/70 p-3.5 dark:border-blue-400/15 dark:bg-blue-400/[.06]">
                    <div className="flex items-center gap-2 text-blue-800 dark:text-blue-200">
                      <ShieldCheck size={16} />
                      <span className="text-[10px] font-black uppercase tracking-wider">
                        Sistem Alokasi FIFO
                      </span>
                    </div>

                    <p className="mt-2 text-[10px] leading-relaxed text-blue-700/80 dark:text-blue-200/70">
                      Pembayaran akan dialokasikan ke invoice
                      tertua terlebih dahulu. Sisa pembayaran
                      diteruskan ke dokumen berikutnya secara
                      otomatis. Invoice terakhir dapat dibayar
                      sebagian.
                    </p>
                  </div>

                  {/* Submit */}
                  <button
                    disabled={
                      saving ||
                      !amount ||
                      !paymentDate ||
                      !Number.isFinite(numericAmount) ||
                      numericAmount <= 0 ||
                      numericAmount > selected.total
                    }
                    onClick={() => void submitPayment()}
                    className="group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0753a5] via-[#076bc4] to-[#0786d4] px-4 py-4 text-sm font-black text-white shadow-lg shadow-blue-900/20 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-blue-900/25 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {saving ? (
                      <Loader2 size={18} className="animate-spin" />
                    ) : (
                      <CheckCircle2 size={18} />
                    )}

                    {saving
                      ? "Memproses transaksi..."
                      : "Konfirmasi Pembayaran"}

                    {!saving && (
                      <ChevronRight
                        size={17}
                        className="transition-transform group-hover:translate-x-1"
                      />
                    )}
                  </button>

                  <div className="flex items-center justify-center gap-1.5 text-[9px] font-medium text-slate-400">
                    <LockKeyhole size={11} />
                    MGB Finance · Secure Payment Processing
                  </div>
                </div>
              </>
            )}
          </section>
        </div>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-5 dark:border-white/[.07]">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[.2em] text-slate-500 dark:text-slate-400">
              PT. MITRA GARAM BOGATAMA
            </p>
            <p className="mt-1 text-[10px] text-slate-400">
              Finance & Accounting Department · MGB ERP
            </p>
          </div>

          <div className="flex items-center gap-2 text-[10px] font-semibold text-slate-400">
            <ShieldCheck size={14} className="text-emerald-500" />
            Corporate Financial Management
          </div>
        </footer>
      </div>

      {/* Scoped input styling */}
      <style jsx global>{`
        .form-input-premium {
          display: block;
          width: 100%;
          margin-top: 8px;
          border: 1px solid rgb(226 232 240);
          border-radius: 12px;
          background: rgb(248 250 252);
          padding: 12px 14px;
          font-size: 12px;
          font-weight: 600;
          color: inherit;
          outline: none;
          transition: all 200ms ease;
        }

        .form-input-premium:focus {
          border-color: rgb(96 165 250);
          background: white;
          box-shadow: 0 0 0 4px rgb(59 130 246 / 7%);
        }

        .dark .form-input-premium {
          border-color: rgb(255 255 255 / 10%);
          background: rgb(255 255 255 / 3%);
          color: white;
          color-scheme: dark;
        }

        .dark .form-input-premium:focus {
          border-color: rgb(96 165 250 / 70%);
          background: rgb(255 255 255 / 5%);
        }

        .form-input-premium::placeholder {
          color: rgb(148 163 184);
          font-weight: 400;
        }
      `}</style>
    </main>
  );
}

function Metric({
  icon,
  label,
  value,
  description,
  color,
  suffix,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  description: string;
  color: "blue" | "cyan" | "indigo" | "amber";
  suffix: string;
}) {
  const styles = {
    blue: {
      icon: "bg-blue-50 text-blue-600 dark:bg-blue-400/10 dark:text-blue-300",
      line: "from-blue-500 to-blue-300",
      dot: "bg-blue-500",
    },
    cyan: {
      icon: "bg-cyan-50 text-cyan-600 dark:bg-cyan-400/10 dark:text-cyan-300",
      line: "from-cyan-500 to-cyan-300",
      dot: "bg-cyan-500",
    },
    indigo: {
      icon: "bg-indigo-50 text-indigo-600 dark:bg-indigo-400/10 dark:text-indigo-300",
      line: "from-indigo-500 to-indigo-300",
      dot: "bg-indigo-500",
    },
    amber: {
      icon: "bg-amber-50 text-amber-600 dark:bg-amber-400/10 dark:text-amber-300",
      line: "from-amber-500 to-amber-300",
      dot: "bg-amber-500",
    },
  };

  const style = styles[color];

  return (
    <div className="group relative overflow-hidden rounded-[22px] border border-slate-200/80 bg-card p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-slate-900/[.04] dark:border-white/[.08] dark:bg-[#101d30] dark:hover:shadow-black/20">

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {label}
          </p>

          <p className="mt-3 truncate text-2xl font-black tracking-tight tabular-nums">
            {value}
          </p>

          <p className="mt-2 truncate text-[10px] font-medium text-slate-400">
            {description}
          </p>
        </div>

        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-transform duration-300 group-hover:scale-110 ${style.icon}`}>
          {icon}
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
          <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
            MGB Finance
          </span>
        </div>

        <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">
          {suffix}
        </span>
      </div>

      <div className={`absolute bottom-0 left-0 h-[3px] w-0 bg-gradient-to-r ${style.line} transition-all duration-500 group-hover:w-full`} />
    </div>
  );
}

function FormField({
  label,
  icon,
  children,
}: {
  label: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
      <span className="flex items-center gap-2">
        <span className="text-blue-500 dark:text-blue-300">
          {icon}
        </span>
        {label}
      </span>
      {children}
    </label>
  );
}
