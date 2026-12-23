"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDownToLine,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Clock3,
  Copy,
  FileSpreadsheet,
  Filter,
  Hash,
  Loader2,
  Package,
  MessageCircle,
  Printer,
  ScanLine,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import CameraBarcodeScanner from "@/components/CameraBarcodeScanner";

type UserData = {
  id?: number;
  role?: string;
  outletId?: number | null;
  outlet?: { id?: number; code?: string; name?: string } | null;
};

type OpnameItem = {
  id: number;
  barangId: number;
  code?: string | null;
  barcode?: string | null;
  name: string;
  unit?: string | null;
  systemQty: number;
  physicalQty: number;
  difference: number;
  note?: string | null;
};

type StockOpname = {
  id: number;
  code: string;
  date: string;
  type?: string;
  status: string;
  totalItem: number;
  totalDifference?: number;
  items?: OpnameItem[];
};

type DraftItem = { physicalQty: string; note: string };

const numberFormat = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 3,
});

function formatNumber(value: number) {
  return numberFormat.format(Number.isFinite(Number(value)) ? Number(value) : 0);
}

function formatDate(value?: string | Date | null) {
  if (!value) return "-";

  // Kolom tanggal opname adalah tanggal kalender (bukan timestamp).
  // Ambil bagian YYYY-MM-DD langsung dari string API agar tidak bergeser
  // sehari akibat konversi UTC ke timezone browser.
  if (typeof value === "string") {
    const match = value.trim().match(/^(\\d{4})-(\\d{2})-(\\d{2})(?:$|T| )/);
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      const date = new Date(year, month - 1, day);
      if (
        date.getFullYear() !== year ||
        date.getMonth() !== month - 1 ||
        date.getDate() !== day
      ) return "-";
      return date.toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      });
    }
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function statusLabel(status: string) {
  if (status === "APPROVED" || status === "CLOSED") return "Disahkan";
  if (status === "COUNTING" || status === "OPEN") return "Dalam pemeriksaan";
  return status || "Draft";
}

function isCompleted(status: string) {
  return status === "APPROVED" || status === "CLOSED";
}

export default function StockOpnamePage() {
  const [data, setData] = useState<StockOpname[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [opnameDate, setOpnameDate] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  });
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [user, setUser] = useState<UserData | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("SEMUA");
  const [selected, setSelected] = useState<StockOpname | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [itemSearch, setItemSearch] = useState("");
  const [itemFilter, setItemFilter] = useState("SEMUA");
  const [drafts, setDrafts] = useState<Record<number, DraftItem>>({});
  const [scannerOpen, setScannerOpen] = useState(false);
  const [copyingMessage, setCopyingMessage] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const isPusatUser = Boolean(
    user && (user.outletId === null || user.outletId === undefined)
  );
  // Hanya ADMIN dan MANAGER Pusat yang boleh menyetujui.
  // API tetap melakukan pemeriksaan otorisasi sebagai pengaman utama.
  const canApprove = Boolean(
    user &&
    ["ADMIN", "MANAGER"].includes(String(user.role ?? "").trim().toUpperCase())
  );

  const loadData = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch("/api/stock-opname?scope=PUSAT", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Gagal mengambil data opname.");
      setData(Array.isArray(json.data) ? json.data : []);
    } catch (error) {
      console.error("LOAD STOCK OPNAME PUSAT ERROR:", error);
      setNotice({ type: "error", text: error instanceof Error ? error.message : "Gagal memuat Stock Opname Pusat." });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await fetch("/api/me", { cache: "no-store" });
        const json = await res.json();
        const currentUser = json.user ?? json.data ?? json;
        if (!res.ok) throw new Error(json.message || "Sesi pengguna tidak ditemukan.");
        if (mounted) setUser(currentUser);
        if (mounted && (currentUser.outletId === null || currentUser.outletId === undefined)) {
          await loadData();
        } else if (mounted) {
          setLoading(false);
        }
      } catch (error) {
        console.error("LOAD CURRENT USER ERROR:", error);
        if (mounted) {
          setUser(null);
          setLoading(false);
        }
      } finally {
        if (mounted) setLoadingUser(false);
      }
    })();
    return () => { mounted = false; };
  }, [loadData]);

  const filteredData = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return data.filter((item) => {
      const matchesSearch = !keyword || `${item.code} ${item.type ?? ""}`.toLowerCase().includes(keyword);
      const completed = isCompleted(item.status);
      const matchesStatus = statusFilter === "SEMUA" ||
        (statusFilter === "COUNTING" && !completed) ||
        (statusFilter === "APPROVED" && completed);
      return matchesSearch && matchesStatus;
    });
  }, [data, search, statusFilter]);

  const totalCounting = data.filter((item) => !isCompleted(item.status)).length;
  const totalApproved = data.filter((item) => isCompleted(item.status)).length;
  const totalItems = data.reduce((sum, item) => sum + Number(item.totalItem || 0), 0);

  function bukaModalOpname() {
    if (!isPusatUser || creating) return;
    const now = new Date();
    setOpnameDate(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`);
    setCreateModalOpen(true);
  }

  async function buatOpname() {
    if (!isPusatUser || creating || !opnameDate) return;
    setCreating(true);
    setNotice(null);
    try {
      const res = await fetch("/api/stock-opname", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "PUSAT", onlyWithTransactions: true, date: opnameDate, type: "MONTHLY" }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Gagal membuat Stock Opname.");
      setCreateModalOpen(false);
      await loadData(true);
      if (json.data?.id) await openDetail(Number(json.data.id));
      setNotice({ type: "success", text: json.message || "Stock Opname Pusat berhasil dibuat." });
    } catch (error) {
      setNotice({ type: "error", text: error instanceof Error ? error.message : "Gagal membuat Stock Opname." });
    } finally {
      setCreating(false);
    }
  }

  async function openDetail(id: number) {
    setSelected(null);
    setDetailLoading(true);
    setItemSearch("");
    setItemFilter("SEMUA");
    setDrafts({});
    try {
      const res = await fetch(`/api/stock-opname/${id}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) throw new Error(json.message || "Detail Stock Opname tidak dapat dimuat.");
      const opname: StockOpname = json.data;
      setSelected(opname);
      const initial: Record<number, DraftItem> = {};
      for (const item of opname.items ?? []) {
        initial[item.id] = { physicalQty: String(item.physicalQty ?? 0), note: item.note ?? "" };
      }
      setDrafts(initial);
    } catch (error) {
      setNotice({ type: "error", text: error instanceof Error ? error.message : "Gagal membuka detail opname." });
    } finally {
      setDetailLoading(false);
    }
  }

  function closeDetail() {
    if (saving) return;
    setSelected(null);
    setDrafts({});
    setItemSearch("");
  }

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) closeDetail();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected, saving]);

  function updateDraft(itemId: number, key: keyof DraftItem, value: string) {
    setDrafts((current) => ({
      ...current,
      [itemId]: { ...(current[itemId] ?? { physicalQty: "0", note: "" }), [key]: value },
    }));
  }

  const detailItems = selected?.items ?? [];
  const visibleItems = useMemo(() => {
    const keyword = itemSearch.trim().toLowerCase();
    return detailItems.filter((item) => {
      const draft = drafts[item.id];
      const physical = Number(draft?.physicalQty ?? item.physicalQty);
      const difference = physical - Number(item.systemQty || 0);
      const matchesKeyword = !keyword || `${item.name} ${item.code ?? ""} ${item.barcode ?? ""}`.toLowerCase().includes(keyword);
      const matchesFilter = itemFilter === "SEMUA" ||
        (itemFilter === "SELISIH" && difference !== 0) ||
        (itemFilter === "SESUAI" && difference === 0);
      return matchesKeyword && matchesFilter;
    });
  }, [detailItems, drafts, itemSearch, itemFilter]);

  const detailStats = useMemo(() => {
    let different = 0;
    let matched = 0;
    let differenceTotal = 0;
    let plusTotal = 0;
    let minusTotal = 0;
    for (const item of detailItems) {
      const physical = Number(drafts[item.id]?.physicalQty ?? item.physicalQty);
      const diff = physical - Number(item.systemQty || 0);
      if (diff === 0) matched += 1;
      else different += 1;
      if (diff > 0) plusTotal += diff;
      if (diff < 0) minusTotal += Math.abs(diff);
      differenceTotal += diff;
    }
    const accuracy = detailItems.length ? (matched / detailItems.length) * 100 : 0;
    return { different, matched, differenceTotal, plusTotal, minusTotal, accuracy };
  }, [detailItems, drafts]);

  function buildWhatsAppMessage() {
    if (!selected) return "";
    const lines = [
      "*HASIL STOCK OPNAME*",
      "PT. MITRA GARAM BOGATAMA",
      "",
      `Nomor Opname: ${selected.code}`,
      `Tanggal: ${formatDate(selected.date)}`,
      `Lokasi: Gudang Pusat / MAIN`,
      `Status: ${statusLabel(selected.status)}`,
      "",
      "*RINGKASAN PEMERIKSAAN*",
      `Total barang: ${formatNumber(detailItems.length)}`,
      `Sesuai stok sistem: ${formatNumber(detailStats.matched)}`,
      `Barang memiliki selisih: ${formatNumber(detailStats.different)}`,
      `Total selisih (+): ${formatNumber(detailStats.plusTotal)}`,
      `Total selisih (-): ${formatNumber(detailStats.minusTotal)}`,
      `Selisih bersih: ${detailStats.differenceTotal > 0 ? "+" : ""}${formatNumber(detailStats.differenceTotal)}`,
      `Akurasi kesesuaian: ${detailStats.accuracy.toFixed(1)}%`,
      "",
      "*RINCIAN BARANG YANG MEMILIKI SELISIH*",
    ];
    const differences = detailItems.filter((item) => {
      const physical = Number(drafts[item.id]?.physicalQty ?? item.physicalQty);
      return physical - Number(item.systemQty || 0) !== 0;
    });
    if (!differences.length) lines.push("Tidak ada selisih. Seluruh barang sesuai stok sistem.");
    else differences.forEach((item, index) => {
      const physical = Number(drafts[item.id]?.physicalQty ?? item.physicalQty);
      const diff = physical - Number(item.systemQty || 0);
      lines.push(
        `${index + 1}. ${item.name}`,
        `   Kode: ${item.code || `ID ${item.barangId}`}`,
        `   Sistem: ${formatNumber(item.systemQty)} ${item.unit || ""}`,
        `   Fisik: ${formatNumber(physical)} ${item.unit || ""}`,
        `   Selisih: ${diff > 0 ? "+" : ""}${formatNumber(diff)} ${item.unit || ""}`,
        `   Catatan: ${drafts[item.id]?.note ?? item.note ?? "-"}`,
      );
    });
    lines.push(
      "",
      `Kesimpulan: ${detailStats.different === 0 ? "Seluruh stok sesuai dengan sistem." : `Ditemukan ${formatNumber(detailStats.different)} barang yang memiliki selisih dan perlu ditindaklanjuti.`}`,
      `Status pengesahan: ${isCompleted(selected.status) ? "Sudah disahkan" : "Belum disahkan"}`,
      "",
      "Pesan ini dibuat dari halaman Stock Opname Pusat MGB ERP."
    );
    return lines.join("\n");
  }

  async function copyWhatsAppMessage() {
    const message = buildWhatsAppMessage();
    if (!message) return;
    try {
      await navigator.clipboard.writeText(message);
      setCopyingMessage(true);
      window.setTimeout(() => setCopyingMessage(false), 1800);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = message;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand("copy");
      textarea.remove();
      if (copied) {
        setCopyingMessage(true);
        window.setTimeout(() => setCopyingMessage(false), 1800);
      } else {
        setNotice({ type: "error", text: "Pesan WhatsApp tidak dapat disalin oleh browser." });
      }
    }
  }

  function shareWhatsApp() {
    const message = buildWhatsAppMessage();
    if (!message) return;
    window.open(`https://web.whatsapp.com/send?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  }

  const handleBarcodeScan = useCallback((barcode: string) => {
    const matchedItem = detailItems.find((item) => (item.barcode ?? "").trim().toLowerCase() === barcode.trim().toLowerCase());
    setItemSearch(barcode);
    setItemFilter("SEMUA");
    setScannerOpen(false);
    if (matchedItem) {
      setNotice({ type: "success", text: `Barcode ${barcode} ditemukan: ${matchedItem.name}. Silakan periksa jumlah fisiknya.` });
    } else {
      setNotice({ type: "error", text: `Barcode ${barcode} tidak ditemukan pada sesi opname ini.` });
    }
  }, [detailItems]);

  async function saveDetail() {
    if (!selected || isCompleted(selected.status) || saving) return;
    const items = detailItems.map((item) => {
      const draft = drafts[item.id] ?? { physicalQty: String(item.physicalQty), note: item.note ?? "" };
      return { id: item.id, physicalQty: Number(draft.physicalQty), note: draft.note };
    });
    const invalid = items.find((item) => !Number.isFinite(item.physicalQty) || item.physicalQty < 0);
    if (invalid) {
      setNotice({ type: "error", text: "Jumlah fisik harus berupa angka yang valid dan tidak boleh negatif." });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/stock-opname/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Gagal menyimpan hasil pemeriksaan.");
      const updated: StockOpname = json.data;
      setSelected(updated);
      const nextDrafts: Record<number, DraftItem> = {};
      for (const item of updated.items ?? []) nextDrafts[item.id] = { physicalQty: String(item.physicalQty), note: item.note ?? "" };
      setDrafts(nextDrafts);
      await loadData(true);
      setNotice({ type: "success", text: "Hasil pemeriksaan berhasil disimpan. Stok sistem belum diubah." });
    } catch (error) {
      setNotice({ type: "error", text: error instanceof Error ? error.message : "Gagal menyimpan hasil pemeriksaan." });
    } finally {
      setSaving(false);
    }
  }

  async function approveOpname() {
    if (!canApprove || !selected || isCompleted(selected.status) || saving || approving) return;

    const items = detailItems.map((item) => {
      const draft = drafts[item.id] ?? { physicalQty: String(item.physicalQty), note: item.note ?? "" };
      return { id: item.id, physicalQty: Number(draft.physicalQty), note: draft.note };
    });
    const invalid = items.find((item) => !Number.isFinite(item.physicalQty) || item.physicalQty < 0);
    if (invalid) {
      setNotice({ type: "error", text: "Periksa kembali jumlah fisik. Semua jumlah harus valid dan tidak boleh negatif." });
      return;
    }

    const confirmed = window.confirm(
      `Approve Stock Opname ${selected.code}?\\n\\nSetelah disetujui, selisih hasil pemeriksaan akan diterapkan ke stok Gudang Pusat (MAIN) dan sesi menjadi terkunci.`
    );
    if (!confirmed) return;

    setApproving(true);
    setNotice(null);
    try {
      // Simpan nilai yang sedang tampil terlebih dahulu agar approval memakai hasil hitung terakhir.
      const saveRes = await fetch(`/api/stock-opname/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      const saveJson = await saveRes.json();
      if (!saveRes.ok || !saveJson.success) {
        throw new Error(saveJson.message || "Gagal menyimpan hasil pemeriksaan sebelum approval.");
      }

      const approveRes = await fetch(`/api/stock-opname/${selected.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const approveJson = await approveRes.json();
      if (!approveRes.ok || !approveJson.success) {
        throw new Error(approveJson.message || "Stock Opname gagal disetujui.");
      }

      await openDetail(selected.id);
      await loadData(true);
      setNotice({ type: "success", text: approveJson.message || "Stock Opname berhasil disetujui dan stok Pusat diperbarui." });
    } catch (error) {
      setNotice({ type: "error", text: error instanceof Error ? error.message : "Gagal approve Stock Opname." });
    } finally {
      setApproving(false);
    }
  }

  async function hapusOpname(item: StockOpname) {
    if (isCompleted(item.status) || deletingId !== null) return;
    if (!window.confirm(`Hapus ${item.code}?\n\nData opname dan rincian pemeriksaannya akan dihapus. Stok barang tidak akan diubah.`)) return;
    setDeletingId(item.id);
    try {
      const res = await fetch(`/api/stock-opname/${item.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Gagal menghapus opname.");
      if (selected?.id === item.id) closeDetail();
      await loadData(true);
      setNotice({ type: "success", text: `${item.code} berhasil dihapus.` });
    } catch (error) {
      setNotice({ type: "error", text: error instanceof Error ? error.message : "Gagal menghapus opname." });
    } finally {
      setDeletingId(null);
    }
  }

  if (!loadingUser && !isPusatUser) {
    return (
      <div className="min-h-full bg-[var(--erp-panel-tone-f6f5f6)] p-6 md:p-8">
        <div className="mx-auto flex min-h-[65vh] max-w-3xl items-center justify-center">
          <div className="w-full rounded-[28px] border border-[var(--erp-tone-e2dfe5)] bg-card p-9 text-center shadow-[0_20px_60px_-35px_rgba(24,53,45,0.25)]">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]"><ShieldCheck size={30} /></div>
            <h1 className="text-2xl font-bold text-[var(--erp-arb-281d30)]">Stock Opname Pusat</h1>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">Halaman ini khusus untuk area Pusat. User yang terikat pada outlet tidak dapat mengakses Stock Opname Pusat.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full bg-[var(--erp-panel-tone-f6f5f6)] p-4 text-slate-700 sm:p-6 xl:p-8">
      <div className="mx-auto max-w-[1600px] space-y-6">
        <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[var(--erp-tone-2a1f33)] via-[var(--erp-tone-382944)] to-[var(--erp-tone-543f65)] px-6 py-7 text-white shadow-[0_22px_55px_-30px_rgba(20,60,47,0.55)] sm:px-8 sm:py-8">
          <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full border-[36px] border-white/[0.06]" />
          <div className="pointer-events-none absolute -bottom-36 right-44 h-72 w-72 rounded-full border-[1px] border-white/[0.08]" />
          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-bold tracking-[0.16em] text-emerald-50"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" /> INVENTORY CONTROL <span className="text-white/45">/</span> PUSAT</div>
              <div className="flex items-start gap-4">
                <div className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 shadow-inner sm:flex"><ClipboardCheck size={27} /></div>
                <div>
                  <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Stock Opname Pusat</h1>
                  <p className="mt-2 max-w-xl text-sm leading-6 text-emerald-50/75">Kontrol pemeriksaan stok fisik gudang utama, bandingkan dengan stok sistem, dan simpan hasil perhitungan dalam satu ruang kerja.</p>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => loadData(true)} disabled={loading || refreshing} className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/15 disabled:opacity-50"><RefreshCw size={16} className={refreshing ? "animate-spin" : ""} /> Refresh</button>
              <button type="button" onClick={bukaModalOpname} disabled={loading || creating || loadingUser || !isPusatUser} className="inline-flex items-center justify-center gap-2 rounded-xl bg-card px-5 py-3 text-sm font-bold text-[var(--erp-arb-392a44)] shadow-lg shadow-black/10 transition hover:-translate-y-0.5 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60">{creating ? <Loader2 size={17} className="animate-spin" /> : <Plus size={18} />} Buat Opname Baru</button>
            </div>
          </div>
          <div className="relative mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/15 pt-4 text-xs text-emerald-50/75">
            <span className="inline-flex items-center gap-2"><ShieldCheck size={14} /> Scope gudang: MAIN / Pusat</span>
            <span className="inline-flex items-center gap-2"><Package size={14} /> Barang dengan transaksi Pusat</span>
            <span className="inline-flex items-center gap-2"><CheckCircle2 size={14} /> Pencatatan fisik tanpa mengubah stok sebelum proses pengesahan</span>
          </div>
        </section>

        {notice && <div className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm ${notice.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-700"}`}><div className="mt-0.5">{notice.type === "success" ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}</div><p className="flex-1 leading-6">{notice.text}</p><button type="button" onClick={() => setNotice(null)} className="rounded-lg p-1 opacity-60 transition hover:bg-black/5 hover:opacity-100"><X size={15} /></button></div>}

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-[var(--erp-tone-e5e2e7)] bg-card p-5 shadow-[0_8px_28px_-24px_rgba(24,53,45,0.35)]"><div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-500">Total sesi opname</span><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]"><ClipboardCheck size={19} /></span></div><p className="mt-3 text-3xl font-bold tracking-tight text-[var(--erp-arb-281d30)]">{loading ? "—" : data.length}</p><p className="mt-1 text-xs text-slate-400">Seluruh periode</p></div>
          <div className="rounded-2xl border border-[var(--erp-tone-e5e2e7)] bg-card p-5 shadow-[0_8px_28px_-24px_rgba(24,53,45,0.35)]"><div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-500">Dalam pemeriksaan</span><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600"><Clock3 size={19} /></span></div><p className="mt-3 text-3xl font-bold tracking-tight text-[var(--erp-arb-281d30)]">{loading ? "—" : totalCounting}</p><p className="mt-1 text-xs text-slate-400">Menunggu hasil pemeriksaan</p></div>
          <div className="rounded-2xl border border-[var(--erp-tone-e5e2e7)] bg-card p-5 shadow-[0_8px_28px_-24px_rgba(24,53,45,0.35)]"><div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-500">Sudah disahkan</span><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><CheckCircle2 size={19} /></span></div><p className="mt-3 text-3xl font-bold tracking-tight text-[var(--erp-arb-281d30)]">{loading ? "—" : totalApproved}</p><p className="mt-1 text-xs text-slate-400">Sesi berstatus selesai</p></div>
          <div className="rounded-2xl border border-[var(--erp-tone-e5e2e7)] bg-card p-5 shadow-[0_8px_28px_-24px_rgba(24,53,45,0.35)]"><div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-500">Total baris barang</span><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-700"><BarChart3 size={19} /></span></div><p className="mt-3 text-3xl font-bold tracking-tight text-[var(--erp-arb-281d30)]">{loading ? "—" : formatNumber(totalItems)}</p><p className="mt-1 text-xs text-slate-400">Akumulasi seluruh sesi</p></div>
        </section>

        <section className="overflow-hidden rounded-[24px] border border-[var(--erp-tone-e5e2e7)] bg-card shadow-[0_12px_35px_-28px_rgba(24,53,45,0.35)]">
          <div className="flex flex-col gap-4 border-b border-[#EDF1EE] px-5 py-5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
            <div><div className="flex items-center gap-2"><h2 className="text-lg font-bold text-[var(--erp-arb-281d30)]">Daftar Stock Opname</h2><span className="rounded-full bg-[var(--erp-panel-tone-efedf0)] px-2.5 py-1 text-[11px] font-bold text-[var(--erp-legacy-7a4e73)]">PUSAT</span></div><p className="mt-1 text-xs text-slate-400">Pilih salah satu sesi untuk membuka detail pemeriksaan di modal.</p></div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative min-w-0 sm:w-64"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nomor opname..." className="h-10 w-full rounded-xl border border-[var(--erp-tone-e4e1e6)] bg-[#FBFCFB] pl-9 pr-3 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#7AA795] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10" /></div>
              <div className="relative"><Filter size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-10 w-full appearance-none rounded-xl border border-[var(--erp-tone-e4e1e6)] bg-[#FBFCFB] pl-9 pr-9 text-sm font-medium text-slate-600 outline-none focus:border-[#7AA795] sm:w-44"><option value="SEMUA">Semua status</option><option value="COUNTING">Dalam pemeriksaan</option><option value="APPROVED">Disahkan</option></select><ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" /></div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead><tr className="bg-[var(--erp-panel-tone-f9f8f9)] text-[11px] uppercase tracking-[0.08em] text-slate-500"><th className="px-6 py-4 text-left font-bold">No.</th><th className="px-6 py-4 text-left font-bold">Nomor opname</th><th className="px-6 py-4 text-left font-bold">Tanggal dibuat</th><th className="px-6 py-4 text-center font-bold">Jumlah item</th><th className="px-6 py-4 text-center font-bold">Status</th><th className="px-6 py-4 text-right font-bold">Aksi</th></tr></thead>
              <tbody className="divide-y divide-[#EEF2EF]">
                {loading || loadingUser ? <tr><td colSpan={6} className="px-6 py-16 text-center"><div className="inline-flex items-center gap-3 text-sm text-slate-500"><Loader2 size={19} className="animate-spin text-[var(--erp-legacy-7a4e73)]" /> Memuat data Stock Opname Pusat...</div></td></tr> : filteredData.length === 0 ? <tr><td colSpan={6} className="px-6 py-16 text-center"><div className="mx-auto flex max-w-sm flex-col items-center"><div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]"><ClipboardCheck size={24} /></div><p className="font-semibold text-slate-700">{search || statusFilter !== "SEMUA" ? "Data tidak ditemukan" : "Belum ada Stock Opname Pusat"}</p><p className="mt-1 text-xs leading-5 text-slate-400">{search || statusFilter !== "SEMUA" ? "Ubah kata kunci atau filter status." : "Buat sesi opname baru untuk memulai pemeriksaan."}</p></div></td></tr> : filteredData.map((item, index) => {
                  const completed = isCompleted(item.status);
                  return <tr key={item.id} className="transition hover:bg-[#FBFBFB]"><td className="px-6 py-4 text-slate-400">{String(index + 1).padStart(2, "0")}</td><td className="px-6 py-4"><div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f3f2f4)] text-[var(--erp-legacy-7a4e73)]"><Hash size={16} /></div><div><p className="font-bold text-[var(--erp-arb-281d30)]">{item.code}</p><p className="mt-0.5 text-[11px] text-slate-400">Gudang utama · {"MONTHLY"}</p></div></div></td><td className="px-6 py-4 text-slate-600">{formatDate(item.date)}</td><td className="px-6 py-4 text-center"><span className="rounded-lg bg-slate-100 px-2.5 py-1 font-semibold tabular-nums text-slate-700">{formatNumber(item.totalItem || 0)} item</span></td><td className="px-6 py-4 text-center"><span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold ${completed ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}><span className={`h-1.5 w-1.5 rounded-full ${completed ? "bg-emerald-500" : "bg-amber-500"}`} />{statusLabel(item.status)}</span></td><td className="px-6 py-4"><div className="flex items-center justify-end gap-2"><button type="button" onClick={() => openDetail(item.id)} className="inline-flex items-center gap-2 rounded-xl bg-[var(--erp-panel-tone-efedf0)] px-3.5 py-2.5 text-xs font-bold text-[var(--erp-arb-523e62)] transition hover:bg-[var(--erp-panel-tone-e5e2e8)]"><ClipboardCheck size={14} /> Buka detail</button>{!completed && <button type="button" onClick={() => hapusOpname(item)} disabled={deletingId === item.id} title="Hapus sesi" className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-rose-100 text-rose-500 transition hover:bg-rose-50 disabled:opacity-50">{deletingId === item.id ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}</button>}</div></td></tr>;
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-2 border-t border-[#EDF1EE] px-5 py-4 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-6"><span>Menampilkan <b className="text-slate-600">{filteredData.length}</b> dari <b className="text-slate-600">{data.length}</b> sesi opname</span><span className="inline-flex items-center gap-1.5"><ShieldCheck size={13} className="text-[var(--erp-legacy-7a4e73)]" /> Data terisolasi untuk gudang Pusat</span></div>
        </section>
      </div>

      {createModalOpen && <div className="fixed inset-0 z-[130] flex items-center justify-center bg-[var(--erp-tone-1b1421)]/65 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget && !creating) setCreateModalOpen(false); }}>
        <div role="dialog" aria-modal="true" aria-labelledby="create-opname-title" className="w-full max-w-lg overflow-hidden rounded-[28px] border border-white/70 bg-card shadow-[0_35px_100px_-25px_rgba(0,0,0,0.55)]">
          <div className="relative overflow-hidden bg-gradient-to-br from-[var(--erp-tone-2a1f33)] via-[var(--erp-tone-382944)] to-[var(--erp-tone-543f65)] px-6 py-6 text-white">
            <div className="pointer-events-none absolute -right-12 -top-20 h-48 w-48 rounded-full border-[24px] border-white/[0.07]" />
            <div className="relative flex items-start justify-between gap-4">
              <div><div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-bold tracking-[0.15em]"><ClipboardCheck size={13}/> INVENTORY CONTROL</div><h2 id="create-opname-title" className="text-xl font-bold sm:text-2xl">Buat Opname Baru</h2><p className="mt-2 max-w-sm text-sm leading-6 text-emerald-50/80">Tentukan tanggal pemeriksaan. Tanggal ini akan dicatat sebagai tanggal opname.</p></div>
              <button type="button" onClick={() => setCreateModalOpen(false)} disabled={creating} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 transition hover:bg-white/20 disabled:opacity-50" aria-label="Tutup modal"><X size={18}/></button>
            </div>
          </div>
          <div className="space-y-5 p-6">
            <div className="rounded-2xl border border-[var(--erp-tone-e6e4e8)] bg-[var(--erp-panel-tone-f9f8f9)] p-4"><div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-e9e6ec)] text-[var(--erp-arb-523e62)]"><Package size={19}/></span><div><p className="text-sm font-bold text-[var(--erp-arb-281d30)]">Stock Opname Pusat</p><p className="mt-1 text-xs leading-5 text-slate-500">Barang Pusat yang memiliki transaksi di gudang utama (MAIN) akan dimasukkan ke sesi pemeriksaan.</p></div></div></div>
            <div><label htmlFor="opname-date" className="mb-2 block text-sm font-bold text-[var(--erp-arb-281d30)]">Tanggal opname <span className="text-rose-500">*</span></label><input id="opname-date" type="date" required value={opnameDate} onChange={(event) => setOpnameDate(event.target.value)} disabled={creating} className="h-12 w-full rounded-xl border border-[var(--erp-tone-e2dfe5)] bg-card px-4 text-sm font-semibold text-[var(--erp-arb-281d30)] outline-none transition focus:border-[#78A58F] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10 disabled:bg-slate-50"/><p className="mt-2 text-xs leading-5 text-slate-400">Tanggal yang dipilih akan tersimpan pada data opname dan ditampilkan di daftar serta detail.</p></div>
            <div className="flex flex-col-reverse gap-2 border-t border-[#EEF2EF] pt-4 sm:flex-row sm:justify-end"><button type="button" onClick={() => setCreateModalOpen(false)} disabled={creating} className="rounded-xl border border-[var(--erp-tone-e2dfe4)] px-5 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50">Batal</button><button type="button" onClick={buatOpname} disabled={creating || !opnameDate} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-523e62)] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--erp-tone-41304f)] disabled:cursor-not-allowed disabled:opacity-60">{creating ? <Loader2 size={16} className="animate-spin"/> : <Check size={16}/>} {creating ? "Membuat opname..." : "Buat Opname"}</button></div>
          </div>
        </div>
      </div>}

      {(detailLoading || selected) && <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[var(--erp-tone-1b1421)]/65 px-3 py-5 backdrop-blur-sm sm:px-6 sm:py-7" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDetail(); }}>
        <div className="my-auto flex max-h-[88vh] w-full max-w-[1420px] flex-col overflow-hidden rounded-[22px] border border-white/70 bg-[#F7F9F7] shadow-[0_35px_100px_-25px_rgba(0,0,0,0.55)] sm:rounded-[28px]">
          {detailLoading || !selected ? <div className="flex min-h-[420px] items-center justify-center"><div className="flex flex-col items-center gap-3 text-sm text-slate-500"><Loader2 size={28} className="animate-spin text-[var(--erp-legacy-7a4e73)]" />Menyiapkan detail Stock Opname...</div></div> : <>
            <div className="relative shrink-0 overflow-hidden bg-gradient-to-r from-[var(--erp-tone-2a1f33)] to-[var(--erp-tone-503c60)] px-5 py-5 text-white sm:px-7 sm:py-6"><div className="pointer-events-none absolute -right-10 -top-28 h-64 w-64 rounded-full border-[30px] border-white/[0.06]" /><div className="relative flex items-start justify-between gap-4"><div className="min-w-0"><div className="mb-2 flex flex-wrap items-center gap-2"><span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-bold tracking-[0.12em]">DETAIL PEMERIKSAAN</span><span className="rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold">GUDANG PUSAT</span></div><h2 className="truncate text-xl font-bold tracking-tight sm:text-2xl">{selected.code}</h2><p className="mt-1 text-xs text-emerald-50/75">Dibuat {formatDate(selected.date)} <span className="mx-1.5">·</span> {"MONTHLY"} <span className="mx-1.5">·</span> {formatNumber(detailItems.length)} item barang</p></div><button type="button" onClick={closeDetail} disabled={saving} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white transition hover:bg-white/20 disabled:opacity-50" aria-label="Tutup modal"><X size={20} /></button></div>
              <div className="relative mt-4 flex flex-col gap-3 border-t border-white/15 pt-4 xl:flex-row xl:items-center xl:justify-between"><div className="flex items-center gap-2 text-xs text-emerald-50/85"><span className={`h-2 w-2 rounded-full ${isCompleted(selected.status) ? "bg-emerald-300" : "bg-amber-300"}`} />{statusLabel(selected.status)}{isCompleted(selected.status) && " · Mode baca saja"}</div><div className="flex flex-wrap gap-2"><a href={`/api/stock-opname/export/excel?id=${selected.id}`} className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-white/20"><FileSpreadsheet size={15} /> Export Excel</a><a href={`/api/stock-opname/export/pdf?id=${selected.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-white/20"><ArrowDownToLine size={15} /> Export PDF</a><button type="button" onClick={shareWhatsApp} className="inline-flex items-center gap-2 rounded-xl bg-[#20A66A] px-3.5 py-2.5 text-xs font-bold text-white shadow-lg shadow-black/10 transition hover:-translate-y-0.5 hover:bg-[#168653]"><MessageCircle size={15} /> WhatsApp</button><button type="button" onClick={copyWhatsAppMessage} className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/15 px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-white/25"><Copy size={15} /> {copyingMessage ? "Pesan tersalin" : "Salin pesan"}</button><button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-white/20"><Printer size={15} /> Cetak</button></div></div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
              <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5"><div className="rounded-2xl border border-[var(--erp-tone-e6e4e8)] bg-card p-4"><p className="text-xs font-medium text-slate-400">Total barang</p><p className="mt-1.5 text-2xl font-bold text-[var(--erp-arb-281d30)]">{formatNumber(detailItems.length)}</p></div><div className="rounded-2xl border border-[var(--erp-tone-e6e4e8)] bg-card p-4"><p className="text-xs font-medium text-slate-400">Sesuai stok sistem</p><p className="mt-1.5 text-2xl font-bold text-emerald-700">{formatNumber(detailStats.matched)}</p></div><div className="rounded-2xl border border-[var(--erp-tone-e6e4e8)] bg-card p-4"><p className="text-xs font-medium text-slate-400">Memiliki selisih</p><p className="mt-1.5 text-2xl font-bold text-amber-600">{formatNumber(detailStats.different)}</p></div><div className="rounded-2xl border border-[var(--erp-tone-e6e4e8)] bg-card p-4"><p className="text-xs font-medium text-slate-400">Akumulasi selisih bersih</p><p className={`mt-1.5 text-2xl font-bold ${detailStats.differenceTotal === 0 ? "text-[var(--erp-arb-281d30)]" : detailStats.differenceTotal > 0 ? "text-emerald-700" : "text-rose-600"}`}>{detailStats.differenceTotal > 0 ? "+" : ""}{formatNumber(detailStats.differenceTotal)}</p></div><div className="rounded-2xl border border-[var(--erp-tone-e6e4e8)] bg-card p-4"><p className="text-xs font-medium text-slate-400">Akurasi kesesuaian</p><p className="mt-1.5 text-2xl font-bold text-[var(--erp-arb-523e62)]">{detailStats.accuracy.toFixed(1)}%</p><p className="mt-1 text-[10px] text-slate-400">{formatNumber(detailStats.matched)} dari {formatNumber(detailItems.length)} barang</p></div></div>

              {!isCompleted(selected.status) && <div className="mb-5 flex items-start gap-3 rounded-2xl border border-sky-100 bg-sky-50/80 p-4 text-sky-900"><div className="mt-0.5"><ShieldCheck size={18} /></div><div><p className="text-sm font-bold">Pemeriksaan aman — stok belum diubah</p><p className="mt-1 text-xs leading-5 text-sky-800/80">Masukkan jumlah fisik setiap barang lalu simpan. Penyimpanan ini hanya mencatat hasil hitung dan selisih; stok sistem tidak akan berubah pada tahap ini.</p></div></div>}

              <div className="mb-3 flex flex-col gap-3 rounded-2xl border border-[var(--erp-tone-e6e4e8)] bg-card p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4"><div><h3 className="font-bold text-[var(--erp-arb-281d30)]">Rincian barang</h3><p className="mt-0.5 text-xs text-slate-400">Periksa kuantitas sistem dan masukkan hasil fisik aktual.</p></div><div className="flex flex-col gap-2 sm:flex-row"><div className="relative sm:w-64"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={itemSearch} onChange={(event) => setItemSearch(event.target.value)} placeholder="Cari nama / kode barang..." className="h-10 w-full rounded-xl border border-[var(--erp-tone-e4e1e6)] bg-[#FBFCFB] pl-9 pr-3 text-xs outline-none focus:border-[#7AA795] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10" /></div><div className="relative"><SlidersHorizontal size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><select value={itemFilter} onChange={(event) => setItemFilter(event.target.value)} className="h-10 w-full appearance-none rounded-xl border border-[var(--erp-tone-e4e1e6)] bg-[#FBFCFB] pl-9 pr-8 text-xs font-semibold text-slate-600 outline-none sm:w-40"><option value="SEMUA">Semua barang</option><option value="SELISIH">Ada selisih</option><option value="SESUAI">Sesuai sistem</option></select></div>{!isCompleted(selected.status) && <button type="button" onClick={() => setScannerOpen(true)} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--erp-panel-tone-efedf0)] px-3.5 text-xs font-bold text-[var(--erp-arb-523e62)] transition hover:bg-[var(--erp-panel-tone-e5e2e8)]"><ScanLine size={15} /> Scan barcode</button>}</div></div>

              <div className="overflow-hidden rounded-2xl border border-[var(--erp-tone-e5e3e7)] bg-card"><div className="overflow-x-auto"><table className="w-full min-w-[900px] text-sm"><thead><tr className="bg-[var(--erp-panel-tone-f7f6f7)] text-[10px] uppercase tracking-[0.08em] text-slate-500"><th className="px-4 py-3 text-left font-bold">Barang</th><th className="px-4 py-3 text-right font-bold">Stok sistem</th><th className="px-4 py-3 text-right font-bold">Stok fisik</th><th className="px-4 py-3 text-right font-bold">Selisih</th><th className="px-4 py-3 text-left font-bold">Catatan</th></tr></thead><tbody className="divide-y divide-[#EEF2EF]">{visibleItems.length === 0 ? <tr><td colSpan={5} className="px-4 py-12 text-center text-sm text-slate-400">Tidak ada barang yang sesuai filter.</td></tr> : visibleItems.map((item) => {
                const draft = drafts[item.id] ?? { physicalQty: String(item.physicalQty), note: item.note ?? "" };
                const physical = Number(draft.physicalQty);
                const diff = (Number.isFinite(physical) ? physical : 0) - Number(item.systemQty || 0);
                return <tr key={item.id} className="hover:bg-[#FBFCFB]"><td className="px-4 py-3"><p className="font-semibold text-slate-700">{item.name}</p><p className="mt-0.5 text-[10px] text-slate-400">{item.code || `ID ${item.barangId}`}{item.barcode ? ` · ${item.barcode}` : ""}</p></td><td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-600">{formatNumber(item.systemQty)} <span className="text-[10px] font-normal text-slate-400">{item.unit || ""}</span></td><td className="px-4 py-3 text-right">{isCompleted(selected.status) ? <span className="font-bold tabular-nums text-[var(--erp-arb-281d30)]">{formatNumber(item.physicalQty)} <span className="text-[10px] font-normal text-slate-400">{item.unit || ""}</span></span> : <div className="ml-auto flex max-w-[150px] items-center gap-2"><input type="number" min="0" step="any" value={draft.physicalQty} onChange={(event) => updateDraft(item.id, "physicalQty", event.target.value)} className="h-9 w-full rounded-lg border border-[var(--erp-tone-e2dfe5)] bg-[#FBFCFB] px-2 text-right text-sm font-semibold tabular-nums text-[var(--erp-arb-281d30)] outline-none focus:border-[#78A58F] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10" /><span className="text-[10px] text-slate-400">{item.unit || ""}</span></div>}</td><td className="px-4 py-3 text-right"><span className={`inline-flex min-w-[72px] justify-center rounded-lg px-2.5 py-1.5 text-xs font-bold tabular-nums ${diff === 0 ? "bg-emerald-50 text-emerald-700" : diff > 0 ? "bg-sky-50 text-sky-700" : "bg-rose-50 text-rose-700"}`}>{diff > 0 ? "+" : ""}{formatNumber(diff)}</span></td><td className="px-4 py-3">{isCompleted(selected.status) ? <span className="text-xs text-slate-500">{item.note || "—"}</span> : <input value={draft.note} onChange={(event) => updateDraft(item.id, "note", event.target.value)} placeholder="Catatan (opsional)" className="h-9 w-full min-w-[170px] rounded-lg border border-transparent bg-[#F7F9F7] px-3 text-xs text-slate-600 outline-none transition placeholder:text-slate-400 focus:border-[#B9D4C5] focus:bg-white" />}</td></tr>;
              })}</tbody></table></div><div className="border-t border-[#EEF2EF] px-4 py-3 text-[11px] text-slate-400">Menampilkan {visibleItems.length} dari {detailItems.length} item barang</div></div>
            </div>

            <div className="flex shrink-0 flex-col gap-3 border-t border-[var(--erp-tone-e9e7ea)] bg-card px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"><div className="text-xs leading-5 text-slate-400">{isCompleted(selected.status) ? "Sesi ini sudah disahkan dan hanya dapat dilihat." : "Perubahan jumlah fisik belum tersimpan sampai tombol simpan ditekan."}</div><div className="flex flex-col-reverse gap-2 sm:flex-row"><button type="button" onClick={closeDetail} disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--erp-tone-e2dfe4)] px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50">Tutup</button>{!isCompleted(selected.status) && <><button type="button" onClick={saveDetail} disabled={saving || approving} className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#BFD3C7] bg-card px-5 py-2.5 text-sm font-bold text-[var(--erp-arb-523e62)] shadow-sm transition hover:bg-[var(--erp-panel-tone-f6f4f7)] disabled:cursor-not-allowed disabled:opacity-60">{saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} {saving ? "Menyimpan..." : "Simpan pemeriksaan"}</button>{canApprove && (<button type="button" onClick={approveOpname} disabled={saving || approving || !detailItems.length} className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[var(--erp-tone-2a1f33)] to-[var(--erp-tone-523e62)] px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-[var(--erp-arb-2a1f33)]/15 transition hover:-translate-y-0.5 hover:from-[var(--erp-tone-1f1726)] hover:to-[var(--erp-tone-41304f)] disabled:cursor-not-allowed disabled:opacity-60">{approving ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />} {approving ? "Memproses approval..." : "Approve"}</button>)}</>}</div></div>
          </>}
        </div>
      </div>}

      {scannerOpen && selected && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[var(--erp-tone-1b1421)]/75 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) setScannerOpen(false); }}><div className="w-full max-w-xl overflow-hidden rounded-[26px] border border-white/70 bg-card shadow-2xl"><div className="flex items-center justify-between bg-gradient-to-r from-[var(--erp-tone-2a1f33)] to-[var(--erp-tone-503c60)] px-5 py-4 text-white"><div><p className="text-[10px] font-bold tracking-[0.16em] text-emerald-100/80">INVENTORY SCANNER</p><h3 className="mt-1 text-lg font-bold">Scan barcode barang</h3></div><button type="button" onClick={() => setScannerOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/10 hover:bg-white/20" aria-label="Tutup scanner"><X size={18} /></button></div><div className="p-5"><CameraBarcodeScanner onScan={handleBarcodeScan} /><p className="mt-3 rounded-xl bg-[#F3F7F4] px-3 py-2.5 text-xs leading-5 text-slate-500">Setelah barcode terbaca, daftar barang akan otomatis difilter agar item yang cocok mudah ditemukan.</p></div></div></div>}
    </div>
  );
}
