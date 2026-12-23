"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  Plus,
  Pencil,
  WalletCards,
  Search,
  Power,
  X,
  Save,
  RefreshCw,
  MapPin,
  Building2,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

interface Outlet {
  id: number;
  code: string;
  name: string;
  active: boolean;
}

interface PettyCashAccount {
  id: number;
  code: string;
  name: string;
  openingBalance: number;
  currentBalance: number;
  isActive: boolean;
  outletId?: number | null;
  outlet?: Outlet | null;
  createdAt?: string;
  updatedAt?: string;
}

interface FormData {
  code: string;
  name: string;
  openingBalance: string;
  outletId: string;
  isActive: boolean;
}

interface ApiResponse<T = unknown> {
  success?: boolean;
  message?: string;
  error?: string;
  data?: T;
  accounts?: PettyCashAccount[];
  outlets?: Outlet[];
}

const emptyForm: FormData = {
  code: "",
  name: "",
  openingBalance: "0",
  outletId: "",
  isActive: true,
};

function formatRupiah(value: number | string | null | undefined) {
  const numberValue = Number(value ?? 0);
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 2,
  }).format(Number.isFinite(numberValue) ? numberValue : 0);
}

function readError(data: ApiResponse | null, fallback: string) {
  return data?.message || data?.error || fallback;
}

export default function PettyCashAccountsPage() {
  const [accounts, setAccounts] = useState<PettyCashAccount[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingOutlets, setLoadingOutlets] = useState(false);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormData>(emptyForm);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pageError, setPageError] = useState("");

  const loadAccounts = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);
      setPageError("");

      const res = await fetch("/api/petty-cash/accounts", {
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      const data = (await res.json().catch(() => null)) as ApiResponse | null;

      if (!res.ok) throw new Error(readError(data, "Gagal mengambil data akun petty cash."));

      const accountData = Array.isArray(data?.data)
        ? (data.data as PettyCashAccount[])
        : Array.isArray(data?.accounts)
          ? data.accounts
          : Array.isArray(data)
            ? (data as unknown as PettyCashAccount[])
            : [];

      setAccounts(accountData);

      // API akun adalah sumber utama daftar outlet; tidak melakukan request duplikat.
      if (Array.isArray(data?.outlets)) {
        setOutlets(data.outlets);
        setLoadingOutlets(false);
      }
    } catch (err) {
      console.error("LOAD PETTY CASH ACCOUNTS ERROR:", err);
      setPageError(err instanceof Error ? err.message : "Gagal mengambil data akun petty cash.");
    } finally {
      if (showLoader) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setSuccess("");
    setShowModal(true);
  }

  function openEdit(account: PettyCashAccount) {
    setEditingId(account.id);
    setForm({
      code: account.code || "",
      name: account.name || "",
      openingBalance: String(account.openingBalance ?? 0),
      outletId: account.outletId == null ? "" : String(account.outletId),
      isActive: Boolean(account.isActive),
    });
    setError("");
    setSuccess("");
    setShowModal(true);
  }

  function closeModal() {
    if (saving) return;
    setShowModal(false);
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setSuccess("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    const code = form.code.trim();
    const name = form.name.trim();
    const openingBalance = Number(form.openingBalance);
    const outletId = form.outletId.trim() === "" ? null : Number(form.outletId);

    if (!code) return setError("Kode akun wajib diisi.");
    if (!name) return setError("Nama akun wajib diisi.");
    if (form.openingBalance.trim() === "" || !Number.isFinite(openingBalance) || openingBalance < 0) {
      return setError("Saldo awal harus berupa angka yang valid dan tidak boleh negatif.");
    }
    if (outletId !== null && (!Number.isInteger(outletId) || outletId <= 0)) {
      return setError("Lokasi outlet tidak valid.");
    }

    // Saat edit, field saldo awal memang dikirim hanya dari form edit.
    // API harus tetap membiarkan currentBalance tidak berubah.
    const payload = {
      code,
      name,
      openingBalance,
      outletId,
      isActive: form.isActive,
    };

    try {
      setSaving(true);
      const url = editingId ? `/api/petty-cash/accounts/${editingId}` : "/api/petty-cash/accounts";
      const res = await fetch(url, {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => null)) as ApiResponse | null;
      if (!res.ok) throw new Error(readError(data, "Gagal menyimpan akun petty cash."));

      setSuccess(editingId ? "Akun petty cash berhasil diperbarui." : "Akun petty cash berhasil ditambahkan.");
      await loadAccounts(false);
      window.setTimeout(() => {
        setShowModal(false);
        setEditingId(null);
        setForm(emptyForm);
        setSuccess("");
      }, 650);
    } catch (err) {
      console.error("SAVE PETTY CASH ACCOUNT ERROR:", err);
      setError(err instanceof Error ? err.message : "Gagal menyimpan akun petty cash.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(account: PettyCashAccount) {
    const nextActive = !account.isActive;
    const action = nextActive ? "mengaktifkan" : "menonaktifkan";
    if (!window.confirm(`Yakin ingin ${action} akun "${account.name}"?`)) return;

    try {
      setTogglingId(account.id);
      setPageError("");
      const res = await fetch(`/api/petty-cash/accounts/${account.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        // Partial update: API mempertahankan field lain, termasuk openingBalance dan currentBalance.
        body: JSON.stringify({ isActive: nextActive }),
      });
      const data = (await res.json().catch(() => null)) as ApiResponse | null;
      if (!res.ok) throw new Error(readError(data, "Gagal mengubah status akun."));
      await loadAccounts(false);
    } catch (err) {
      console.error("TOGGLE PETTY CASH ACCOUNT ERROR:", err);
      setPageError(err instanceof Error ? err.message : "Gagal mengubah status akun.");
    } finally {
      setTogglingId(null);
    }
  }

  const filteredAccounts = useMemo(() => {
    const keyword = search.toLowerCase().trim();
    if (!keyword) return accounts;
    return accounts.filter((account) =>
      [account.code, account.name, account.outlet?.name ?? "", account.outlet?.code ?? ""]
        .some((value) => value.toLowerCase().includes(keyword)),
    );
  }, [accounts, search]);

  const totalBalance = useMemo(
    () => accounts.filter((account) => account.isActive).reduce((sum, account) => sum + (Number(account.currentBalance) || 0), 0),
    [accounts],
  );
  const activeCount = accounts.filter((account) => account.isActive).length;

  return (
    <div className="min-h-full bg-[var(--erp-panel-tone-f6f5f6)] p-4 text-[var(--erp-arb-2d2632)] transition-colors dark:bg-[var(--erp-tone-141116)] dark:text-[var(--erp-arb-eae8ec)] sm:p-6">
      <div className="mx-auto max-w-[1400px]">
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="mb-1 flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--erp-tone-dfdbe2)] bg-card text-[var(--erp-arb-72456b)] shadow-sm dark:border-[var(--erp-tone-3d3444)] dark:bg-[var(--erp-tone-1f1b23)] dark:text-[#8BC5A5]">
                <WalletCards size={19} />
              </div>
              <h1 className="text-[22px] font-bold tracking-tight text-[var(--erp-arb-2d2732)] dark:text-[var(--erp-arb-f1eff3)]">Akun Petty Cash</h1>
            </div>
            <p className="ml-11 text-[12px] text-[var(--erp-arb-81727f)] dark:text-[#9AAEA3]">Kelola akun kas kecil, lokasi, saldo awal, dan status akun.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void loadAccounts()} disabled={loading} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[var(--erp-tone-dad7dd)] bg-card px-4 text-[12px] font-semibold text-[var(--erp-legacy-645461)] transition hover:bg-[var(--erp-panel-tone-f4f2f5)] disabled:cursor-not-allowed disabled:opacity-60 dark:border-[var(--erp-tone-403946)] dark:bg-[var(--erp-tone-1f1b23)] dark:text-[#C4D4CA] dark:hover:bg-[var(--erp-tone-2b2530)]">
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
            </button>
            <button type="button" onClick={openCreate} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--erp-tone-513c61)] px-4 text-[12px] font-bold text-white shadow-sm transition hover:bg-[var(--erp-tone-42314f)] focus:outline-none focus:ring-2 focus:ring-[#5B9B78]/40 dark:bg-[var(--erp-tone-733f6a)] dark:hover:bg-[var(--erp-tone-844a7b)]">
              <Plus size={16} /> Tambah Akun
            </button>
          </div>
        </div>

        {pageError && (
          <div className="mb-5 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] font-medium text-red-700 dark:border-red-900/70 dark:bg-red-950/30 dark:text-red-300">
            <AlertCircle size={16} className="mt-0.5 shrink-0" /> <span>{pageError}</span>
            <button type="button" onClick={() => setPageError("")} className="ml-auto rounded p-0.5 hover:bg-red-100 dark:hover:bg-red-900/40" aria-label="Tutup pesan"><X size={14} /></button>
          </div>
        )}

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <SummaryCard label="Total Akun" value={String(accounts.length)} detail="Seluruh akun terdaftar" icon={<WalletCards size={17} />} />
          <SummaryCard label="Akun Aktif" value={String(activeCount)} detail={`${accounts.length - activeCount} akun nonaktif`} icon={<CheckCircle2 size={17} />} accent />
          <SummaryCard label="Total Saldo Aktif" value={formatRupiah(totalBalance)} detail="Saldo berjalan akun aktif" icon={<Building2 size={17} />} />
        </div>

        <section className="overflow-hidden rounded-2xl border border-[var(--erp-tone-e2dfe5)] bg-card shadow-[0_4px_18px_rgba(22,45,34,0.04)] dark:border-[var(--erp-tone-352e3b)] dark:bg-[var(--erp-tone-1c191f)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
          <div className="flex flex-col gap-3 border-b border-[var(--erp-tone-e9e7ea)] p-4 dark:border-[var(--erp-tone-352e3b)] md:flex-row md:items-center md:justify-between md:px-5">
            <div>
              <h2 className="text-[14px] font-bold text-[var(--erp-arb-312937)] dark:text-[var(--erp-arb-eceaee)]">Daftar Akun</h2>
              <p className="mt-0.5 text-[11px] text-[#84948D] dark:text-[#94A79B]">Pusat dan outlet dikelola sebagai akun yang terpisah.</p>
            </div>
            <div className="relative w-full md:w-[300px]">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#91A19A] dark:text-[#82968A]" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari kode, nama, atau outlet..." className="h-9 w-full rounded-lg border border-[var(--erp-tone-dedae1)] bg-[#FBFBFB] pl-9 pr-3 text-[12px] text-[var(--erp-arb-312937)] outline-none transition placeholder:text-[#9AA9A2] focus:border-[var(--erp-tone-84517c)] focus:ring-2 focus:ring-[var(--erp-tone-84517c)]/10 dark:border-[var(--erp-tone-403946)] dark:bg-[var(--erp-tone-161318)] dark:text-[var(--erp-arb-e9e6eb)] dark:placeholder:text-[#74877B] dark:focus:border-[#65A77F]" />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse">
              <thead><tr className="border-b border-[var(--erp-tone-e9e7ea)] bg-[var(--erp-panel-tone-f9f8f9)] dark:border-[var(--erp-tone-352e3b)] dark:bg-[var(--erp-tone-241e28)]">
                {[
                  { label: "Kode", align: "text-left" },
                  { label: "Nama Akun", align: "text-left" },
                  { label: "Lokasi", align: "text-left" },
                  { label: "Saldo Awal", align: "text-right" },
                  { label: "Saldo Berjalan", align: "text-right" },
                  { label: "Status", align: "text-center" },
                  { label: "Aksi", align: "text-center" },
                ].map(({ label, align }) => <th key={label} className={`px-5 py-3 ${align} text-[10px] font-bold uppercase tracking-[0.08em] text-[#75877F] dark:text-[#9BAEA2]`}>{label}</th>)}
              </tr></thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={7} className="px-5 py-14 text-center text-[12px] text-[#84948D] dark:text-[#91A498]"><RefreshCw size={18} className="mx-auto mb-2 animate-spin" />Memuat akun petty cash...</td></tr>
                ) : filteredAccounts.length === 0 ? (
                  <tr><td colSpan={7} className="px-5 py-14 text-center">
                    <WalletCards size={30} className="mx-auto text-[#B6C5BF] dark:text-[#665463]" />
                    <p className="mt-3 text-[12px] font-semibold text-[var(--erp-arb-766774)] dark:text-[#C2D1C7]">{search ? "Akun tidak ditemukan" : "Belum ada akun petty cash"}</p>
                    <p className="mt-1 text-[11px] text-[#95A49E] dark:text-[#819589]">{search ? "Coba kata kunci lain." : "Tambahkan akun untuk mulai mengelola kas kecil."}</p>
                  </td></tr>
                ) : filteredAccounts.map((account) => (
                  <tr key={account.id} className="border-b border-[var(--erp-tone-f0eef1)] transition last:border-b-0 hover:bg-[#FBFBFB] dark:border-[var(--erp-tone-302936)] dark:hover:bg-[var(--erp-tone-231d27)]">
                    <td className="px-5 py-4"><span className="rounded-md bg-[var(--erp-panel-tone-f2f0f3)] px-2 py-1 text-[11px] font-bold text-[var(--erp-arb-584369)] dark:bg-[var(--erp-tone-302837)] dark:text-[#A2D6B4]">{account.code}</span></td>
                    <td className="px-5 py-4"><p className="text-[12px] font-bold text-[var(--erp-arb-342d3a)] dark:text-[var(--erp-arb-e7e4e9)]">{account.name}</p><p className="mt-0.5 text-[10px] text-[#9AA8A1] dark:text-[#819589]">ID akun: {account.id}</p></td>
                    <td className="px-5 py-4">{account.outlet ? <div className="flex items-center gap-2"><MapPin size={14} className="shrink-0 text-[var(--erp-arb-7c4974)] dark:text-[#8FC5A2]" /><div><p className="text-[11px] font-bold text-[var(--erp-legacy-4b4451)] dark:text-[var(--erp-arb-d8d4db)]">{account.outlet.name}</p><p className="text-[10px] text-[#8A9993] dark:text-[#8EA195]">{account.outlet.code}</p></div></div> : <span className="inline-flex rounded-md bg-[var(--erp-panel-tone-f2f0f3)] px-2 py-1 text-[10px] font-bold text-[var(--erp-arb-584369)] dark:bg-[var(--erp-tone-302837)] dark:text-[#A2D6B4]">PUSAT</span>}</td>
                    <td className="px-5 py-4 text-right text-[12px] font-semibold tabular-nums text-[var(--erp-arb-675865)] dark:text-[#AFC0B5]">{formatRupiah(account.openingBalance)}</td>
                    <td className="px-5 py-4 text-right text-[12px] font-bold tabular-nums text-[var(--erp-arb-342d3a)] dark:text-[var(--erp-arb-e5e2e8)]">{formatRupiah(account.currentBalance)}</td>
                    <td className="px-5 py-4 text-center">{account.isActive ? <span className="inline-flex rounded-full bg-[var(--erp-panel-tone-edebef)] px-2.5 py-1 text-[10px] font-bold text-[var(--erp-arb-574366)] dark:bg-[var(--erp-tone-362a40)] dark:text-[#A6D8B6]">AKTIF</span> : <span className="inline-flex rounded-full bg-[var(--erp-panel-tone-f1f0f2)] px-2.5 py-1 text-[10px] font-bold text-[#7A8581] dark:bg-[var(--erp-tone-353238)] dark:text-[#B2BDB6]">NONAKTIF</span>}</td>
                    <td className="px-5 py-4"><div className="flex justify-center gap-1.5">
                      <button type="button" onClick={() => openEdit(account)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--erp-tone-dfdbe2)] text-[#72626F] transition hover:border-[#B7C9C1] hover:bg-[var(--erp-panel-tone-f4f2f5)] hover:text-[var(--erp-arb-584369)] dark:border-[var(--erp-tone-463e4c)] dark:text-[#B0C2B6] dark:hover:border-[var(--erp-tone-71576d)] dark:hover:bg-[var(--erp-tone-302936)] dark:hover:text-[#A4D7B5]" title="Edit akun" aria-label={`Edit akun ${account.name}`}><Pencil size={14} /></button>
                      <button type="button" onClick={() => void toggleStatus(account)} disabled={togglingId === account.id} className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--erp-tone-dfdbe2)] text-[#72626F] transition hover:border-[#B7C9C1] hover:bg-[var(--erp-panel-tone-f4f2f5)] hover:text-[var(--erp-arb-584369)] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[var(--erp-tone-463e4c)] dark:text-[#B0C2B6] dark:hover:border-[var(--erp-tone-71576d)] dark:hover:bg-[var(--erp-tone-302936)] dark:hover:text-[#A4D7B5]" title={account.isActive ? "Nonaktifkan" : "Aktifkan"} aria-label={account.isActive ? `Nonaktifkan ${account.name}` : `Aktifkan ${account.name}`}>
                        {togglingId === account.id ? <RefreshCw size={14} className="animate-spin" /> : <Power size={14} />}
                      </button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-1 border-t border-[var(--erp-tone-e9e7ea)] bg-[#FBFBFB] px-5 py-3 dark:border-[var(--erp-tone-352e3b)] dark:bg-[var(--erp-tone-19161c)] sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[10px] text-[#84948D] dark:text-[#91A498]">Menampilkan <span className="font-bold text-[var(--erp-legacy-645461)] dark:text-[#C1D1C6]">{filteredAccounts.length}</span> dari <span className="font-bold text-[var(--erp-legacy-645461)] dark:text-[#C1D1C6]">{accounts.length}</span> akun.</p>
            <p className="text-[10px] text-[#84948D] dark:text-[#91A498]">Saldo berjalan ditampilkan dari data API.</p>
          </div>
        </section>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[var(--erp-tone-0d0a10)]/55 p-3 backdrop-blur-[3px] sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) closeModal(); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="petty-cash-modal-title" className="my-auto w-full max-w-[520px] overflow-hidden rounded-2xl border border-[var(--erp-tone-e2dee5)] bg-card shadow-2xl dark:border-[var(--erp-tone-403946)] dark:bg-[var(--erp-tone-1c191f)]">
            <div className="flex items-center justify-between border-b border-[var(--erp-tone-e7e5e9)] px-5 py-4 dark:border-[var(--erp-tone-37303d)]">
              <div><h2 id="petty-cash-modal-title" className="text-[15px] font-bold text-[var(--erp-arb-312937)] dark:text-[var(--erp-arb-eceaee)]">{editingId ? "Edit Akun Petty Cash" : "Tambah Akun Petty Cash"}</h2><p className="mt-0.5 text-[10px] text-[#899891] dark:text-[#95A79B]">Kelola informasi akun dan lokasi kas kecil.</p></div>
              <button type="button" onClick={closeModal} disabled={saving} className="flex h-8 w-8 items-center justify-center rounded-lg text-[#87968F] transition hover:bg-[var(--erp-panel-tone-f3f2f4)] hover:text-[var(--erp-legacy-4b4451)] disabled:opacity-50 dark:text-[#A3B3A8] dark:hover:bg-[var(--erp-tone-302935)] dark:hover:text-white" aria-label="Tutup modal"><X size={17} /></button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="max-h-[calc(100vh-210px)] space-y-4 overflow-y-auto px-5 py-5">
                {error && <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-[11px] font-medium text-red-700 dark:border-red-900/70 dark:bg-red-950/30 dark:text-red-300"><AlertCircle size={14} className="mt-0.5 shrink-0" />{error}</div>}
                {success && <div className="flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2.5 text-[11px] font-medium text-green-700 dark:border-green-900/70 dark:bg-green-950/30 dark:text-green-300"><CheckCircle2 size={14} className="mt-0.5 shrink-0" />{success}</div>}

                <Field label="Kode Akun"><input value={form.code} onChange={(event) => setForm((prev) => ({ ...prev, code: event.target.value }))} placeholder="Contoh: PC-001" disabled={saving} maxLength={50} autoComplete="off" className={inputClass} /></Field>
                <Field label="Nama Akun"><input value={form.name} onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))} placeholder="Contoh: Kas Kecil Outlet" disabled={saving} maxLength={120} autoComplete="off" className={inputClass} /></Field>
                <Field label={<><MapPin size={13} /> Lokasi</>}>
                  <select value={form.outletId} onChange={(event) => setForm((prev) => ({ ...prev, outletId: event.target.value }))} disabled={saving || loadingOutlets} className={inputClass}>
                    <option value="">PUSAT</option>
                    {outlets.filter((outlet) => outlet.active || String(outlet.id) === form.outletId).map((outlet) => <option key={outlet.id} value={outlet.id}>{outlet.code} - {outlet.name}{outlet.active ? "" : " (Nonaktif)"}</option>)}
                  </select>
                  <p className="mt-1.5 text-[10px] leading-relaxed text-[#899891] dark:text-[#91A498]">PUSAT berarti akun kas kecil kantor pusat. Pilih outlet untuk akun kas kecil outlet. Akun yang sudah memiliki transaksi tidak dapat dipindahkan lokasinya.</p>
                </Field>
                <Field label="Saldo Awal"><input type="number" min="0" step="any" inputMode="decimal" value={form.openingBalance} onChange={(event) => setForm((prev) => ({ ...prev, openingBalance: event.target.value }))} placeholder="0" disabled={saving} className={inputClass} />
                  {editingId && <p className="mt-1.5 text-[10px] leading-relaxed text-amber-700 dark:text-amber-300">Mengubah saldo awal tidak mengubah saldo berjalan. Pastikan perubahan ini sesuai dengan pencatatan awal akun.</p>}
                </Field>
                <div className="flex items-center justify-between rounded-xl border border-[var(--erp-tone-e1dee4)] bg-[var(--erp-panel-tone-f9f8fa)] px-3.5 py-3 dark:border-[var(--erp-tone-3b3441)] dark:bg-[var(--erp-tone-241f28)]">
                  <div><p className="text-[11px] font-bold text-[var(--erp-arb-48414e)] dark:text-[var(--erp-arb-dcd8df)]">Status Akun</p><p className="mt-0.5 text-[10px] text-[#899891] dark:text-[#91A498]">Akun aktif dapat digunakan untuk transaksi petty cash.</p></div>
                  <button type="button" role="switch" aria-checked={form.isActive} aria-label="Status akun" disabled={saving} onClick={() => setForm((prev) => ({ ...prev, isActive: !prev.isActive }))} className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50 ${form.isActive ? "bg-[var(--erp-tone-733f6a)]" : "bg-[#B8C3BE] dark:bg-[var(--erp-tone-5f545e)]"}`}><span className={`absolute top-1 h-4 w-4 rounded-full bg-card shadow transition ${form.isActive ? "left-6" : "left-1"}`} /></button>
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-[var(--erp-tone-e7e5e9)] bg-[#FBFBFB] px-5 py-4 dark:border-[var(--erp-tone-37303d)] dark:bg-[var(--erp-tone-19161c)]">
                <button type="button" onClick={closeModal} disabled={saving} className="h-9 rounded-lg border border-[var(--erp-tone-ddd9e0)] bg-card px-4 text-[11px] font-bold text-[var(--erp-arb-726570)] transition hover:bg-[var(--erp-panel-tone-f3f2f4)] disabled:opacity-50 dark:border-[var(--erp-tone-463e4c)] dark:bg-[var(--erp-tone-211c25)] dark:text-[#C0D0C5] dark:hover:bg-[var(--erp-tone-302935)]">Batal</button>
                <button type="submit" disabled={saving} className="inline-flex h-9 items-center gap-2 rounded-lg bg-[var(--erp-tone-513c61)] px-4 text-[11px] font-bold text-white transition hover:bg-[var(--erp-tone-42314f)] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[var(--erp-tone-733f6a)] dark:hover:bg-[var(--erp-tone-844a7b)]">{saving ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}{saving ? "Menyimpan..." : "Simpan"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

const inputClass = "h-10 w-full rounded-lg border border-[var(--erp-tone-ddd9e0)] bg-card px-3 text-[12px] text-[var(--erp-arb-312937)] outline-none transition placeholder:text-[#9AA9A2] focus:border-[var(--erp-tone-84517c)] focus:ring-2 focus:ring-[var(--erp-tone-84517c)]/10 disabled:bg-[var(--erp-panel-tone-f5f4f5)] dark:border-[var(--erp-tone-403946)] dark:bg-[var(--erp-tone-161318)] dark:text-[var(--erp-arb-e9e6eb)] dark:placeholder:text-[#74877B] dark:focus:border-[#65A77F] dark:disabled:bg-[var(--erp-tone-221d26)]";

function Field({ label, children }: { label: ReactNode; children: ReactNode }) {
  return <div><label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-[var(--erp-legacy-645461)] dark:text-[#B8C9BE]">{label}</label>{children}</div>;
}

function SummaryCard({ label, value, detail, icon, accent = false }: { label: string; value: string; detail: string; icon: ReactNode; accent?: boolean }) {
  return <div className="rounded-2xl border border-[var(--erp-tone-e3dfe6)] bg-card p-5 shadow-[0_4px_18px_rgba(22,45,34,0.035)] dark:border-[var(--erp-tone-352e3b)] dark:bg-[var(--erp-tone-1c191f)]">
    <div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#82938C] dark:text-[#93A79A]">{label}</p><p className={`mt-2 break-words text-[23px] font-bold tracking-tight ${accent ? "text-[#733F6A] dark:text-[#94D0A8]" : "text-[var(--erp-arb-2d2732)] dark:text-[var(--erp-arb-eae8ec)]"}`}>{value}</p><p className="mt-1 text-[10px] text-[#95A49E] dark:text-[#819589]">{detail}</p></div><div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${accent ? "bg-[var(--erp-panel-tone-edebef)] text-[#733F6A] dark:bg-[var(--erp-tone-362a40)] dark:text-[#A6D8B6]" : "bg-[var(--erp-panel-tone-f2f0f3)] text-[var(--erp-arb-765671)] dark:bg-[var(--erp-tone-302837)] dark:text-[#A2D6B4]"}`}>{icon}</div></div>
  </div>;
}
