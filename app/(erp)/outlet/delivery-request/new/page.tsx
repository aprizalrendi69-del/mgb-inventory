"use client";

import {
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Boxes,
  Check,
  CheckCircle2,
  CalendarDays,
  ClipboardList,
  Info,
  Loader2,
  Package,
  Plus,
  Search,
  Send,
  ShoppingCart,
  Sparkles,
  Store,
  Trash2,
  Truck,
  User,
  Warehouse,
  X,
  AlertTriangle,
  ChevronDown,
  Minus,
} from "lucide-react";

// ============================================================
// TYPES
// ============================================================

type Outlet = {
  id: number;
  name: string;
  code?: string | null;
  active?: boolean;
};

type Customer = {
  id: number;
  code?: string | null;
  name?: string | null;
  address?: string | null;
  city?: string | null;
  phone?: string | null;
  email?: string | null;
  contactPerson?: string | null;
};

type Barang = {
  id: number;
  code?: string | null;
  kode?: string | null;
  name?: string | null;
  nama?: string | null;
  stock?: number | null;
  baseUnit?: string | null;
  satuan?: string | null;
  unit?: string | null;
  satuanTransaksi?: string | null;
  active?: boolean;
};

type RequestItem = {
  barangId: number;
  barang: Barang;
  qty: number;
  note: string;
};

type CurrentUser = {
  id?: number;
  username?: string;
  fullname?: string;
  role?: string;

  outletId?: number | null;
  outlet?: Outlet | null;

  customerId?: number | null;
  customer?: Customer | null;
};

// ============================================================
// HELPERS
// ============================================================

function getBarangName(barang: Barang) {
  return barang.name || barang.nama || `Barang #${barang.id}`;
}

function getBarangCode(barang: Barang) {
  return barang.code || barang.kode || `ID-${barang.id}`;
}

function getUnit(barang: Barang) {
  return (
    barang.unit ||
    barang.satuan ||
    barang.satuanTransaksi ||
    barang.baseUnit ||
    "PCS"
  );
}

function getStock(barang: Barang) {
  return Number(barang.stock ?? 0);
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 3,
  }).format(value);
}

function getTodayDate() {
  const now = new Date();

  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatDateIndonesia(value: string) {
  if (!value) {
    return "-";
  }

  const [year, month, day] = value.split("-");

  if (!year || !month || !day) {
    return value;
  }

  const date = new Date(
    Number(year),
    Number(month) - 1,
    Number(day)
  );

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

// ============================================================
// PAGE
// ============================================================

export default function DeliveryRequestNewPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // ==========================================================
  // CONFIRMATION MODAL
  // ==========================================================

  const [showConfirmModal, setShowConfirmModal] =
    useState(false);

  const [user, setUser] = useState<CurrentUser | null>(null);

  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [barangList, setBarangList] = useState<Barang[]>([]);

  const [outletId, setOutletId] = useState<number | "">("");

  // ==========================================================
  // TANGGAL
  // ==========================================================

  const [deliveryDate, setDeliveryDate] =
    useState(getTodayDate());

  const [remarks, setRemarks] = useState("");

  // ==========================================================
  // ADD BARANG FORM
  // ==========================================================

  const [search, setSearch] = useState("");
  const [showBarangDropdown, setShowBarangDropdown] =
    useState(false);

  const [selectedBarang, setSelectedBarang] =
    useState<Barang | null>(null);

  const [itemQty, setItemQty] = useState("1");
  const [itemNote, setItemNote] = useState("");

  const [items, setItems] = useState<RequestItem[]>([]);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // ==========================================================
  // ROLE
  // ==========================================================

  const userRole = String(user?.role || "")
    .trim()
    .toUpperCase();

  const isOutletAdmin = userRole === "OUTLET_ADMIN";

  // ==========================================================
  // CUSTOMER
  // ==========================================================

  const customerId = user?.customerId ?? null;
  const selectedCustomer = user?.customer ?? null;

  // ==========================================================
  // LOAD DATA
  // ==========================================================

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    try {
      setLoading(true);
      setError("");

      const [meRes, outletRes, barangRes] =
        await Promise.all([
          fetch("/api/me", {
            cache: "no-store",
          }),

          fetch("/api/outlet", {
            cache: "no-store",
          }),

          fetch("/api/barang", {
            cache: "no-store",
          }),
        ]);

      if (!meRes.ok) {
        throw new Error(
          "Gagal mengambil data user."
        );
      }

      const meData = await meRes.json();

      const outletData = outletRes.ok
        ? await outletRes.json()
        : [];

      const barangData = barangRes.ok
        ? await barangRes.json()
        : [];

      const currentUser: CurrentUser =
        meData?.user ||
        meData?.data ||
        meData ||
        null;

      setUser(currentUser);

      const normalizedOutlets: Outlet[] =
        Array.isArray(outletData)
          ? outletData
          : Array.isArray(outletData?.outlets)
          ? outletData.outlets
          : Array.isArray(outletData?.data)
          ? outletData.data
          : [];

      const normalizedBarang: Barang[] =
        Array.isArray(barangData)
          ? barangData
          : Array.isArray(barangData?.barang)
          ? barangData.barang
          : Array.isArray(barangData?.data)
          ? barangData.data
          : [];

      setOutlets(
        normalizedOutlets.filter(
          (outlet) => outlet.active !== false
        )
      );

      setBarangList(
        normalizedBarang.filter(
          (barang) => barang.active !== false
        )
      );

      if (currentUser?.outletId) {
        setOutletId(
          Number(currentUser.outletId)
        );
      }
    } catch (err) {
      console.error(
        "LOAD DELIVERY REQUEST ERROR:",
        err
      );

      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat Delivery Request."
      );
    } finally {
      setLoading(false);
    }
  }

  // ==========================================================
  // SELECTED OUTLET
  // ==========================================================

  const selectedOutlet = useMemo(() => {
    if (!outletId) {
      return null;
    }

    return outlets.find(
      (outlet) =>
        Number(outlet.id) === Number(outletId)
    );
  }, [outletId, outlets]);

  // ==========================================================
  // BARANG SEARCH
  // ==========================================================

  const filteredBarang = useMemo(() => {
    const keyword = search
      .trim()
      .toLowerCase();

    const availableBarang =
      barangList.filter(
        (barang) =>
          !items.some(
            (item) =>
              Number(item.barangId) ===
              Number(barang.id)
          )
      );

    if (!keyword) {
      return availableBarang.slice(0, 15);
    }

    return availableBarang
      .filter((barang) => {
        const name =
          getBarangName(barang).toLowerCase();

        const code =
          getBarangCode(barang).toLowerCase();

        return (
          name.includes(keyword) ||
          code.includes(keyword)
        );
      })
      .slice(0, 20);
  }, [barangList, items, search]);

  // ==========================================================
  // SUMMARY
  // ==========================================================

  const totalItems = items.length;

  const totalQty = useMemo(() => {
    return items.reduce(
      (sum, item) =>
        sum + Number(item.qty || 0),
      0
    );
  }, [items]);

  const totalNotes = useMemo(() => {
    return items.filter(
      (item) => item.note.trim()
    ).length;
  }, [items]);

  const warningItems = useMemo(() => {
    return items.filter(
      (item) =>
        Number(item.qty || 0) >
        getStock(item.barang)
    ).length;
  }, [items]);

  // ==========================================================
  // SELECT BARANG
  // ==========================================================

  function selectBarang(barang: Barang) {
    setError("");

    setSelectedBarang(barang);
    setSearch(getBarangName(barang));
    setShowBarangDropdown(false);

    setItemQty("1");
    setItemNote("");
  }

  // ==========================================================
  // CLEAR BARANG FORM
  // ==========================================================

  function clearBarangForm() {
    setSelectedBarang(null);
    setSearch("");
    setItemQty("1");
    setItemNote("");
    setShowBarangDropdown(false);
  }

  // ==========================================================
  // ADD BARANG KE TABLE
  // ==========================================================

  function addBarangToRequest() {
    setError("");

    if (!selectedBarang) {
      setError(
        "Silakan pilih barang terlebih dahulu."
      );
      return;
    }

    const qty = Number(itemQty);

    if (
      !Number.isFinite(qty) ||
      qty <= 0
    ) {
      setError(
        `Qty untuk ${getBarangName(
          selectedBarang
        )} harus lebih dari 0.`
      );
      return;
    }

    const existing = items.find(
      (item) =>
        Number(item.barangId) ===
        Number(selectedBarang.id)
    );

    if (existing) {
      setError(
        `${getBarangName(
          selectedBarang
        )} sudah ada di daftar request.`
      );
      return;
    }

    setItems((current) => [
      ...current,
      {
        barangId: selectedBarang.id,
        barang: selectedBarang,
        qty,
        note: itemNote.trim(),
      },
    ]);

    clearBarangForm();
  }

  // ==========================================================
  // UPDATE QTY
  // ==========================================================

  function updateQty(
    barangId: number,
    value: string
  ) {
    const numericValue = Number(value);

    if (value === "") {
      setItems((current) =>
        current.map((item) =>
          item.barangId === barangId
            ? {
                ...item,
                qty: 0,
              }
            : item
        )
      );

      return;
    }

    if (!Number.isFinite(numericValue)) {
      return;
    }

    setItems((current) =>
      current.map((item) =>
        item.barangId === barangId
          ? {
              ...item,
              qty: Math.max(
                0,
                numericValue
              ),
            }
          : item
      )
    );
  }

  // ==========================================================
  // UPDATE NOTE
  // ==========================================================

  function updateItemNote(
    barangId: number,
    value: string
  ) {
    setItems((current) =>
      current.map((item) =>
        item.barangId === barangId
          ? {
              ...item,
              note: value,
            }
          : item
      )
    );
  }

  // ==========================================================
  // REMOVE
  // ==========================================================

  function removeItem(barangId: number) {
    setItems((current) =>
      current.filter(
        (item) =>
          item.barangId !== barangId
      )
    );
  }

  // ==========================================================
  // VALIDATE BEFORE OPENING CONFIRMATION
  // ==========================================================

  function handleSubmitClick() {
    setError("");
    setSuccess("");

    if (!isOutletAdmin) {
      setError(
        "Hanya ADMIN OUTLET yang dapat membuat Delivery Request."
      );
      return;
    }

    if (!outletId) {
      setError(
        "Outlet user belum tersedia."
      );
      return;
    }

    if (!customerId) {
      setError(
        "Customer belum terhubung dengan user yang sedang login."
      );
      return;
    }

    if (!deliveryDate) {
      setError(
        "Tanggal Delivery wajib dipilih."
      );
      return;
    }

    if (!items.length) {
      setError(
        "Minimal tambahkan 1 barang."
      );
      return;
    }

    const invalidItem = items.find(
      (item) =>
        !Number.isFinite(item.qty) ||
        item.qty <= 0
    );

    if (invalidItem) {
      setError(
        `Qty untuk ${getBarangName(
          invalidItem.barang
        )} harus lebih dari 0.`
      );
      return;
    }

    // ========================================================
    // PENTING:
    // JANGAN POST DI SINI.
    // Hanya buka modal konfirmasi.
    // ========================================================

    setShowConfirmModal(true);
  }

  // ==========================================================
  // ACTUAL SUBMIT
  // ==========================================================

  async function confirmAndSubmitRequest() {
    if (submitting) {
      return;
    }

    try {
      setError("");
      setSuccess("");
      setSubmitting(true);

      const response = await fetch(
        "/api/delivery-request",
        {
          method: "POST",

          headers: {
            "Content-Type":
              "application/json",
          },

          body: JSON.stringify({
            outletId: Number(outletId),

            customerId: Number(
              customerId
            ),

            requestDate: deliveryDate,

            remarks:
              remarks.trim() || null,

            items: items.map(
              (item) => ({
                barangId:
                  item.barangId,

                qty: Number(
                  item.qty
                ),

                note:
                  item.note.trim() ||
                  null,
              })
            ),
          }),
        }
      );

      const data = await response
        .json()
        .catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.error ||
            data?.message ||
            "Gagal membuat Delivery Request."
        );
      }

      // Tutup modal setelah request sukses.
      setShowConfirmModal(false);

      setSuccess(
        data?.message ||
          `Delivery Request berhasil dibuat untuk tanggal ${formatDateIndonesia(
            deliveryDate
          )}.`
      );

      // ======================================================
      // LANGSUNG PINDAH KE HALAMAN LIST DELIVERY REQUEST
      // ======================================================

      router.push(
        "/outlet/delivery-request"
      );

      router.refresh();
    } catch (err) {
      console.error(
        "CREATE DELIVERY REQUEST ERROR:",
        err
      );

      setError(
        err instanceof Error
          ? err.message
          : "Gagal membuat Delivery Request."
      );

      setShowConfirmModal(false);
    } finally {
      setSubmitting(false);
    }
  }

  // ==========================================================
  // LOADING
  // ==========================================================

  if (loading) {
    return (
      <main className="dr-premium min-h-screen bg-slate-50 px-4 py-6 md:px-8 md:py-8">
        <div className="mx-auto flex min-h-[720px] max-w-[1600px] items-center justify-center">
          <div className="relative w-full max-w-md overflow-hidden rounded-[32px] border border-slate-200 bg-white p-8 shadow-[0_30px_90px_rgba(15,23,42,0.08)]">
            <div className="absolute -right-16 -top-16 h-44 w-44 rounded-full bg-emerald-50" />

            <div className="relative flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                <Loader2
                  size={23}
                  className="animate-spin"
                />
              </div>

              <div>
                <div className="text-sm font-black text-emerald-950">
                  Memuat Delivery Request
                </div>

                <div className="mt-1 text-xs font-medium text-slate-400">
                  Menyiapkan outlet, customer,
                  dan Master Barang...
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    );
  }

  // ==========================================================
  // ACCESS DENIED
  // ==========================================================

  if (!isOutletAdmin) {
    return (
      <main className="dr-premium min-h-screen bg-slate-50 px-4 py-6 md:px-8 md:py-8">
        <div className="mx-auto flex min-h-[720px] max-w-2xl items-center justify-center">
          <div className="w-full overflow-hidden rounded-[32px] border border-slate-200 bg-white shadow-[0_30px_90px_rgba(15,23,42,0.08)]">
            <div className="relative overflow-hidden bg-gradient-to-br from-emerald-950 via-emerald-900 to-emerald-800 px-6 py-14 text-center text-white md:px-10">
              <div className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-white/[0.06]" />
              <div className="absolute -bottom-24 -left-16 h-48 w-48 rounded-full bg-emerald-400/[0.08]" />

              <div className="relative">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-white/10 shadow-2xl">
                  <Store size={30} />
                </div>

                <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-3 py-1.5 text-[9px] font-black uppercase tracking-[0.18em] text-white/80">
                  <Truck size={12} />
                  Outlet Supply Request
                </div>

                <h1 className="mt-4 text-2xl font-black tracking-tight">
                  Delivery Request Outlet
                </h1>

                <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-white/70">
                  Halaman ini digunakan oleh
                  ADMIN OUTLET untuk mengajukan
                  kebutuhan barang ke Gudang Pusat.
                </p>
              </div>
            </div>

            <div className="p-6 md:p-8">
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
                    <X size={18} />
                  </div>

                  <div>
                    <div className="text-sm font-black text-amber-800">
                      Akses tidak tersedia
                    </div>

                    <div className="mt-1 text-xs font-medium leading-5 text-amber-700">
                      Hanya ADMIN OUTLET yang
                      dapat membuat Delivery Request.
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => router.back()}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-5 py-3.5 text-sm font-black text-white shadow-lg shadow-emerald-700/20 transition hover:-translate-y-0.5 hover:bg-emerald-800"
              >
                <ArrowLeft size={17} />
                Kembali
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  // ==========================================================
  // MAIN
  // ==========================================================

  return (
    <>
      <style jsx global>{`
        /* MGB Delivery Request — premium design tokens */
        .dr-premium {
          --dr-ink: #14233b;
          --dr-muted: #64748b;
          --dr-line: #e2e8f0;
          --dr-surface: #ffffff;
          --dr-canvas: #f4f7fb;
          --dr-navy: #142b49;
          --dr-emerald: #4f8a78;
          color: var(--dr-ink);
          background:
            radial-gradient(ellipse at 92% 0%, rgba(79,138,120,.08), transparent 30%),
            var(--dr-canvas) !important;
        }
        .dr-premium section {
          border-radius: 24px !important;
          box-shadow: 0 12px 34px rgba(15, 23, 42, .045) !important;
          transition: border-color .2s ease, box-shadow .2s ease;
        }
        .dr-premium input, .dr-premium textarea, .dr-premium select {
          color-scheme: light;
        }
        .dr-premium button { -webkit-tap-highlight-color: transparent; }
        .dr-premium button:focus-visible,
        .dr-premium input:focus-visible,
        .dr-premium textarea:focus-visible,
        .dr-premium select:focus-visible {
          outline: 2px solid #4f8a78;
          outline-offset: 2px;
        }
        .dr-premium .text-emerald-950 { color: #e87920 !important; }
        .dr-premium .text-emerald-900 { color: #d96b16 !important; }
        .dr-premium .text-emerald-800 { color: #285a50 !important; }
        .dr-premium .bg-emerald-700 { background-color: #315f58 !important; }
        .dr-premium .hover\\:bg-emerald-800:hover { background-color: #244a44 !important; }
        .dr-premium .border-emerald-100 { border-color: #dcebe5 !important; }
        .dr-premium .bg-emerald-50 { background-color: #edf6f2 !important; }
        .dr-premium .bg-emerald-50\\/70 { background-color: rgba(237,246,242,.82) !important; }
        .dr-premium .bg-emerald-50\\/60 { background-color: rgba(237,246,242,.68) !important; }

        :global(html.dark) .dr-premium,
        :global(.dark) .dr-premium {
          --dr-ink: #e6edf7;
          --dr-muted: #9aa9bd;
          --dr-line: #29384c;
          --dr-surface: #111c2d;
          --dr-canvas: #091321;
          --dr-navy: #dce8f7;
          --dr-emerald: #83b9a8;
          color: var(--dr-ink) !important;
          background:
            radial-gradient(ellipse at 92% 0%, rgba(79,138,120,.13), transparent 32%),
            #091321 !important;
        }
        :global(html.dark) .dr-premium section,
        :global(.dark) .dr-premium section {
          background-color: #111c2d !important;
          border-color: #29384c !important;
          box-shadow: 0 14px 38px rgba(0,0,0,.18) !important;
        }
        :global(html.dark) .dr-premium .bg-white,
        :global(.dark) .dr-premium .bg-white {
          background-color: #152236 !important;
        }
        :global(html.dark) .dr-premium .bg-slate-50,
        :global(.dark) .dr-premium .bg-slate-50,
        :global(html.dark) .dr-premium .bg-slate-50\\/60,
        :global(.dark) .dr-premium .bg-slate-50\\/60,
        :global(html.dark) .dr-premium .bg-slate-50\\/70,
        :global(.dark) .dr-premium .bg-slate-50\\/70 {
          background-color: #0d1929 !important;
        }
        :global(html.dark) .dr-premium .bg-emerald-50,
        :global(.dark) .dr-premium .bg-emerald-50,
        :global(html.dark) .dr-premium .bg-emerald-50\\/70,
        :global(.dark) .dr-premium .bg-emerald-50\\/70,
        :global(html.dark) .dr-premium .bg-emerald-50\\/60,
        :global(.dark) .dr-premium .bg-emerald-50\\/60 {
          background-color: #142b2b !important;
        }
        :global(html.dark) .dr-premium .bg-slate-100,
        :global(.dark) .dr-premium .bg-slate-100 {
          background-color: #263449 !important;
        }
        :global(html.dark) .dr-premium .border-slate-200,
        :global(.dark) .dr-premium .border-slate-200,
        :global(html.dark) .dr-premium .border-slate-100,
        :global(.dark) .dr-premium .border-slate-100,
        :global(html.dark) .dr-premium .border-emerald-100,
        :global(.dark) .dr-premium .border-emerald-100 {
          border-color: #29384c !important;
        }
        :global(html.dark) .dr-premium .text-emerald-950,
        :global(.dark) .dr-premium .text-emerald-950,
        :global(html.dark) .dr-premium .text-emerald-900,
        :global(.dark) .dr-premium .text-emerald-900,
        :global(html.dark) .dr-premium .text-slate-700,
        :global(.dark) .dr-premium .text-slate-700,
        :global(html.dark) .dr-premium .text-slate-600,
        :global(.dark) .dr-premium .text-slate-600 {
          color: #e3ebf7 !important;
        }
        :global(html.dark) .dr-premium .text-slate-500,
        :global(.dark) .dr-premium .text-slate-500,
        :global(html.dark) .dr-premium .text-slate-400,
        :global(.dark) .dr-premium .text-slate-400 {
          color: #9aa9bd !important;
        }
        /* Keep every common text utility readable in dark mode, including labels
           and helper text that may use gray/zinc/neutral utilities. */
        :global(html.dark) .dr-premium .text-gray-950,
        :global(.dark) .dr-premium .text-gray-950,
        :global(html.dark) .dr-premium .text-gray-900,
        :global(.dark) .dr-premium .text-gray-900,
        :global(html.dark) .dr-premium .text-gray-800,
        :global(.dark) .dr-premium .text-gray-800,
        :global(html.dark) .dr-premium .text-gray-700,
        :global(.dark) .dr-premium .text-gray-700,
        :global(html.dark) .dr-premium .text-gray-600,
        :global(.dark) .dr-premium .text-gray-600,
        :global(html.dark) .dr-premium .text-zinc-900,
        :global(.dark) .dr-premium .text-zinc-900,
        :global(html.dark) .dr-premium .text-zinc-800,
        :global(.dark) .dr-premium .text-zinc-800,
        :global(html.dark) .dr-premium .text-zinc-700,
        :global(.dark) .dr-premium .text-zinc-700,
        :global(html.dark) .dr-premium .text-neutral-900,
        :global(.dark) .dr-premium .text-neutral-900,
        :global(html.dark) .dr-premium .text-neutral-800,
        :global(.dark) .dr-premium .text-neutral-800,
        :global(html.dark) .dr-premium .text-black,
        :global(.dark) .dr-premium .text-black {
          color: #e8eef8 !important;
        }
        :global(html.dark) .dr-premium .text-gray-500,
        :global(.dark) .dr-premium .text-gray-500,
        :global(html.dark) .dr-premium .text-gray-400,
        :global(.dark) .dr-premium .text-gray-400,
        :global(html.dark) .dr-premium .text-zinc-500,
        :global(.dark) .dr-premium .text-zinc-500,
        :global(html.dark) .dr-premium .text-neutral-500,
        :global(.dark) .dr-premium .text-neutral-500 {
          color: #b2bfd1 !important;
        }
        :global(html.dark) .dr-premium label,
        :global(.dark) .dr-premium label,
        :global(html.dark) .dr-premium legend,
        :global(.dark) .dr-premium legend {
          color: #dce6f4;
        }
        :global(html.dark) .dr-premium p,
        :global(.dark) .dr-premium p,
        :global(html.dark) .dr-premium li,
        :global(.dark) .dr-premium li,
        :global(html.dark) .dr-premium small,
        :global(.dark) .dr-premium small {
          text-shadow: none;
        }
        :global(html.dark) .dr-premium .text-white,
        :global(.dark) .dr-premium .text-white {
          color: #ffffff !important;
        }
        :global(html.dark) .dr-premium input,
        :global(html.dark) .dr-premium textarea,
        :global(html.dark) .dr-premium select,
        :global(.dark) .dr-premium input,
        :global(.dark) .dr-premium textarea,
        :global(.dark) .dr-premium select {
          color: #e3ebf7 !important;
          background-color: #0d1929;
          border-color: #34445a;
          color-scheme: dark;
        }
        :global(html.dark) .dr-premium input::placeholder,
        :global(html.dark) .dr-premium textarea::placeholder,
        :global(.dark) .dr-premium input::placeholder,
        :global(.dark) .dr-premium textarea::placeholder {
          color: #74859c !important;
        }
        :global(html.dark) .dr-premium select option,
        :global(.dark) .dr-premium select option {
          color: #e3ebf7;
          background: #0d1929;
        }
        :global(html.dark) .dr-premium button:not(.bg-emerald-700),
        :global(.dark) .dr-premium button:not(.bg-emerald-700) {
          text-decoration-color: currentColor;
        }
        :global(html.dark) .dr-premium .bg-emerald-700,
        :global(.dark) .dr-premium .bg-emerald-700 {
          background-color: #3e7568 !important;
        }
        :global(html.dark) .dr-premium .text-emerald-700,
        :global(.dark) .dr-premium .text-emerald-700,
        :global(html.dark) .dr-premium .text-emerald-800,
        :global(.dark) .dr-premium .text-emerald-800 {
          color: #91c9b7 !important;
        }
        :global(html.dark) .dr-premium .hover\\:bg-emerald-50:hover,
        :global(.dark) .dr-premium .hover\\:bg-emerald-50:hover {
          background-color: #1b3537 !important;
        }
        :global(html.dark) .dr-premium .bg-amber-50,
        :global(.dark) .dr-premium .bg-amber-50 {
          background-color: #302719 !important;
        }
        :global(html.dark) .dr-premium .text-amber-800,
        :global(.dark) .dr-premium .text-amber-800 {
          color: #f4c77c !important;
        }
        :global(html.dark) .dr-premium .bg-red-50,
        :global(.dark) .dr-premium .bg-red-50 {
          background-color: #351e2a !important;
        }
        :global(html.dark) .dr-premium .text-red-700,
        :global(.dark) .dr-premium .text-red-700 {
          color: #fda4af !important;
        }
        :global(html.dark) .dr-confirm-modal .rounded-\\[32px\\],
        :global(.dark) .dr-confirm-modal .rounded-\\[32px\\],
        :global(html.dark) .dr-confirm-modal .bg-white,
        :global(.dark) .dr-confirm-modal .bg-white {
          background-color: #111c2d !important;
          border-color: #29384c !important;
          color: #e3ebf7 !important;
        }
        /* FINAL DARK-MODE CONTRAST OVERRIDE: prevent navy/dark text utilities
           from remaining dark on navy surfaces. */
        :global(html.dark) .dr-premium [class~="text-emerald-950"],
        :global(.dark) .dr-premium [class~="text-emerald-950"],
        :global(html.dark) .dr-premium [class~="text-emerald-900"],
        :global(.dark) .dr-premium [class~="text-emerald-900"],
        :global(html.dark) .dr-premium [class~="text-slate-900"],
        :global(.dark) .dr-premium [class~="text-slate-900"],
        :global(html.dark) .dr-premium [class~="text-slate-800"],
        :global(.dark) .dr-premium [class~="text-slate-800"],
        :global(html.dark) .dr-premium [class~="text-slate-700"],
        :global(.dark) .dr-premium [class~="text-slate-700"],
        :global(html.dark) .dr-premium [class~="text-slate-600"],
        :global(.dark) .dr-premium [class~="text-slate-600"],
        :global(html.dark) .dr-premium [class~="text-gray-950"],
        :global(.dark) .dr-premium [class~="text-gray-950"],
        :global(html.dark) .dr-premium [class~="text-gray-900"],
        :global(.dark) .dr-premium [class~="text-gray-900"],
        :global(html.dark) .dr-premium [class~="text-gray-800"],
        :global(.dark) .dr-premium [class~="text-gray-800"],
        :global(html.dark) .dr-premium [class~="text-gray-700"],
        :global(.dark) .dr-premium [class~="text-gray-700"],
        :global(html.dark) .dr-premium [class~="text-gray-600"],
        :global(.dark) .dr-premium [class~="text-gray-600"],
        :global(html.dark) .dr-premium [class~="text-zinc-900"],
        :global(.dark) .dr-premium [class~="text-zinc-900"],
        :global(html.dark) .dr-premium [class~="text-zinc-800"],
        :global(.dark) .dr-premium [class~="text-zinc-800"],
        :global(html.dark) .dr-premium [class~="text-zinc-700"],
        :global(.dark) .dr-premium [class~="text-zinc-700"],
        :global(html.dark) .dr-premium [class~="text-neutral-900"],
        :global(.dark) .dr-premium [class~="text-neutral-900"],
        :global(html.dark) .dr-premium [class~="text-neutral-800"],
        :global(.dark) .dr-premium [class~="text-neutral-800"] {
          color: #f3f7ff !important;
        }
        :global(html.dark) .dr-premium h1,
        :global(.dark) .dr-premium h1,
        :global(html.dark) .dr-premium h2,
        :global(.dark) .dr-premium h2,
        :global(html.dark) .dr-premium h3,
        :global(.dark) .dr-premium h3,
        :global(html.dark) .dr-premium h4,
        :global(.dark) .dr-premium h4 {
          color: #f5f8ff;
        }
        :global(html.dark) .dr-premium [data-theme="dark"],
        :global(.dark) .dr-premium [data-theme="dark"] {
          color: #eaf1fb;
        }
        /* MGB premium refinement: orange replaces navy for key headings and values. */
        .dr-premium [class~="text-emerald-950"] { color: #e87920 !important; }
        .dr-premium [class~="text-emerald-900"] { color: #d96b16 !important; }
        .dr-premium section {
          backdrop-filter: saturate(1.04);
        }
        .dr-premium input,
        .dr-premium textarea,
        .dr-premium select {
          border-radius: 14px;
          transition: border-color .18s ease, box-shadow .18s ease, background-color .18s ease;
        }
        .dr-premium button {
          transition: transform .18s ease, box-shadow .18s ease, background-color .18s ease, border-color .18s ease;
        }
        .dr-premium button:disabled {
          filter: saturate(.72);
        }
        :global(html.dark) .dr-premium [class~="text-emerald-950"],
        :global(.dark) .dr-premium [class~="text-emerald-950"] {
          color: #ffad5c !important;
        }
        :global(html.dark) .dr-premium [class~="text-emerald-900"],
        :global(.dark) .dr-premium [class~="text-emerald-900"] {
          color: #ff9a3d !important;
        }
        :global(html.dark) .dr-premium .bg-amber-50,
        :global(.dark) .dr-premium .bg-amber-50 {
          background-color: #302317 !important;
          border-color: #68431f !important;
        }
        :global(html.dark) .dr-premium .border-amber-200,
        :global(.dark) .dr-premium .border-amber-200 {
          border-color: #68431f !important;
        }
        :global(html.dark) .dr-premium .text-amber-700,
        :global(.dark) .dr-premium .text-amber-700 {
          color: #ffc078 !important;
        }
        :global(html.dark) .dr-premium .bg-red-100,
        :global(.dark) .dr-premium .bg-red-100 {
          background-color: #48232b !important;
        }
        :global(html.dark) .dr-premium .bg-emerald-100,
        :global(.dark) .dr-premium .bg-emerald-100 {
          background-color: #1d3937 !important;
        }
        :global(html.dark) .dr-premium .text-emerald-600,
        :global(.dark) .dr-premium .text-emerald-600 {
          color: #9bd3bd !important;
        }
        @media (prefers-reduced-motion: reduce) {
          .dr-premium *, .dr-confirm-modal * { transition-duration: .01ms !important; }
        }

        /*
         * MGB DELIVERY REQUEST — browser-aware dark palette.
         * Follows the operating-system/browser color preference and also
         * supports the application's html.dark class. No manual theme toggle.
         */
        @media (prefers-color-scheme: dark) {
          :global(html:not(.light)) .dr-premium {
            color-scheme: dark;
            --dr-ink: #e8f0f7;
            --dr-muted: #a8b8c8;
            --dr-line: #2b403d;
            --dr-surface: #14231f;
            --dr-canvas: #091510;
            color: #e8f0f7 !important;
            background:
              radial-gradient(ellipse at 90% 0%, rgba(68, 143, 116, .17), transparent 34%),
              #091510 !important;
          }
          :global(html:not(.light)) .dr-premium section,
          :global(html:not(.light)) .dr-premium [class~="bg-white"],
          :global(html:not(.light)) .dr-premium [class~="bg-slate-50"],
          :global(html:not(.light)) .dr-premium [class~="bg-slate-50/60"],
          :global(html:not(.light)) .dr-premium [class~="bg-slate-50/70"] {
            background-color: #14231f !important;
            border-color: #2b403d !important;
            box-shadow: 0 16px 42px rgba(0, 0, 0, .22) !important;
          }
          :global(html:not(.light)) .dr-premium [class~="bg-slate-100"],
          :global(html:not(.light)) .dr-premium [class~="bg-gray-100"] {
            background-color: #20342e !important;
          }
          :global(html:not(.light)) .dr-premium [class~="bg-emerald-50"],
          :global(html:not(.light)) .dr-premium [class~="bg-emerald-50/70"],
          :global(html:not(.light)) .dr-premium [class~="bg-emerald-50/60"] {
            background-color: #18352d !important;
          }
          :global(html:not(.light)) .dr-premium [class~="bg-emerald-100"] {
            background-color: #24463b !important;
          }
          :global(html:not(.light)) .dr-premium [class~="bg-amber-50"] {
            background-color: #392d1b !important;
            border-color: #71552b !important;
          }
          :global(html:not(.light)) .dr-premium [class~="bg-amber-100"] {
            background-color: #4a381f !important;
          }
          :global(html:not(.light)) .dr-premium [class~="bg-red-50"] {
            background-color: #3b2024 !important;
            border-color: #71363e !important;
          }
          :global(html:not(.light)) .dr-premium [class~="bg-red-100"] {
            background-color: #51282e !important;
          }
          :global(html:not(.light)) .dr-premium [class~="border-slate-100"],
          :global(html:not(.light)) .dr-premium [class~="border-slate-200"],
          :global(html:not(.light)) .dr-premium [class~="border-emerald-100"],
          :global(html:not(.light)) .dr-premium [class~="border-emerald-200"] {
            border-color: #2b403d !important;
          }
          :global(html:not(.light)) .dr-premium [class~="border-amber-200"] {
            border-color: #71552b !important;
          }
          :global(html:not(.light)) .dr-premium [class~="text-slate-900"],
          :global(html:not(.light)) .dr-premium [class~="text-slate-800"],
          :global(html:not(.light)) .dr-premium [class~="text-slate-700"],
          :global(html:not(.light)) .dr-premium [class~="text-slate-600"],
          :global(html:not(.light)) .dr-premium [class~="text-gray-900"],
          :global(html:not(.light)) .dr-premium [class~="text-gray-800"],
          :global(html:not(.light)) .dr-premium [class~="text-gray-700"],
          :global(html:not(.light)) .dr-premium [class~="text-gray-600"],
          :global(html:not(.light)) .dr-premium [class~="text-zinc-900"],
          :global(html:not(.light)) .dr-premium [class~="text-zinc-800"],
          :global(html:not(.light)) .dr-premium [class~="text-neutral-900"],
          :global(html:not(.light)) .dr-premium [class~="text-neutral-800"],
          :global(html:not(.light)) .dr-premium [class~="text-black"] {
            color: #e6f0eb !important;
          }
          :global(html:not(.light)) .dr-premium [class~="text-slate-500"],
          :global(html:not(.light)) .dr-premium [class~="text-slate-400"],
          :global(html:not(.light)) .dr-premium [class~="text-gray-500"],
          :global(html:not(.light)) .dr-premium [class~="text-gray-400"],
          :global(html:not(.light)) .dr-premium [class~="text-zinc-500"],
          :global(html:not(.light)) .dr-premium [class~="text-neutral-500"] {
            color: #a5b8ae !important;
          }
          :global(html:not(.light)) .dr-premium [class~="text-emerald-950"],
          :global(html:not(.light)) .dr-premium [class~="text-emerald-900"] {
            color: #f4a65d !important;
          }
          :global(html:not(.light)) .dr-premium [class~="text-emerald-800"],
          :global(html:not(.light)) .dr-premium [class~="text-emerald-700"],
          :global(html:not(.light)) .dr-premium [class~="text-emerald-600"] {
            color: #91cbb1 !important;
          }
          :global(html:not(.light)) .dr-premium [class~="text-amber-800"],
          :global(html:not(.light)) .dr-premium [class~="text-amber-700"] {
            color: #f5c77e !important;
          }
          :global(html:not(.light)) .dr-premium [class~="text-red-700"] {
            color: #ffabb2 !important;
          }
          :global(html:not(.light)) .dr-premium input,
          :global(html:not(.light)) .dr-premium textarea,
          :global(html:not(.light)) .dr-premium select {
            color: #edf6f1 !important;
            background-color: #0d1c16 !important;
            border-color: #365247 !important;
            color-scheme: dark;
          }
          :global(html:not(.light)) .dr-premium input::placeholder,
          :global(html:not(.light)) .dr-premium textarea::placeholder {
            color: #82998d !important;
          }
          :global(html:not(.light)) .dr-premium select option {
            color: #edf6f1;
            background: #14231f;
          }
          :global(html:not(.light)) .dr-premium button:not([class~="bg-emerald-700"]) {
            color: inherit;
          }
          :global(html:not(.light)) .dr-premium [class~="bg-emerald-700"] {
            background-color: #397a63 !important;
            color: #ffffff !important;
          }
          :global(html:not(.light)) .dr-premium [class~="bg-white/10"],
          :global(html:not(.light)) .dr-premium [class~="bg-white/[0.06]"] {
            background-color: rgba(255, 255, 255, .07) !important;
          }
          :global(html:not(.light)) .dr-premium .dr-confirm-modal,
          :global(html:not(.light)) .dr-premium .dr-confirm-modal [class~="bg-white"] {
            background-color: #14231f !important;
            border-color: #2b403d !important;
            color: #e6f0eb !important;
          }
          :global(html:not(.light)) .dr-premium h1,
          :global(html:not(.light)) .dr-premium h2,
          :global(html:not(.light)) .dr-premium h3,
          :global(html:not(.light)) .dr-premium h4 {
            color: #f0f7f3;
          }
          :global(html:not(.light)) .dr-premium [class~="placeholder:text-slate-400"]::placeholder {
            color: #82998d !important;
          }
        }

        /* Explicit app theme class takes precedence when the app controls theme. */
        :global(html.dark) .dr-premium,
        :global(.dark) .dr-premium {
          color-scheme: dark;
          background:
            radial-gradient(ellipse at 90% 0%, rgba(68, 143, 116, .17), transparent 34%),
            #091510 !important;
          color: #e8f0f7 !important;
        }
        :global(html.dark) .dr-premium section,
        :global(.dark) .dr-premium section,
        :global(html.dark) .dr-premium [class~="bg-white"],
        :global(.dark) .dr-premium [class~="bg-white"],
        :global(html.dark) .dr-premium [class~="bg-slate-50"],
        :global(.dark) .dr-premium [class~="bg-slate-50"],
        :global(html.dark) .dr-premium [class~="bg-slate-50/60"],
        :global(.dark) .dr-premium [class~="bg-slate-50/60"],
        :global(html.dark) .dr-premium [class~="bg-slate-50/70"],
        :global(.dark) .dr-premium [class~="bg-slate-50/70"] {
          background-color: #14231f !important;
          border-color: #2b403d !important;
          box-shadow: 0 16px 42px rgba(0, 0, 0, .22) !important;
        }
        :global(html.dark) .dr-premium [class~="bg-slate-100"],
        :global(.dark) .dr-premium [class~="bg-slate-100"] { background-color: #20342e !important; }
        :global(html.dark) .dr-premium [class~="bg-emerald-50"],
        :global(.dark) .dr-premium [class~="bg-emerald-50"],
        :global(html.dark) .dr-premium [class~="bg-emerald-50/70"],
        :global(.dark) .dr-premium [class~="bg-emerald-50/70"],
        :global(html.dark) .dr-premium [class~="bg-emerald-50/60"],
        :global(.dark) .dr-premium [class~="bg-emerald-50/60"] { background-color: #18352d !important; }
        :global(html.dark) .dr-premium [class~="bg-emerald-100"],
        :global(.dark) .dr-premium [class~="bg-emerald-100"] { background-color: #24463b !important; }
        :global(html.dark) .dr-premium [class~="bg-amber-50"],
        :global(.dark) .dr-premium [class~="bg-amber-50"] { background-color: #392d1b !important; border-color: #71552b !important; }
        :global(html.dark) .dr-premium [class~="bg-red-50"],
        :global(.dark) .dr-premium [class~="bg-red-50"] { background-color: #3b2024 !important; border-color: #71363e !important; }
        :global(html.dark) .dr-premium [class~="border-slate-100"],
        :global(.dark) .dr-premium [class~="border-slate-100"],
        :global(html.dark) .dr-premium [class~="border-slate-200"],
        :global(.dark) .dr-premium [class~="border-slate-200"],
        :global(html.dark) .dr-premium [class~="border-emerald-100"],
        :global(.dark) .dr-premium [class~="border-emerald-100"] { border-color: #2b403d !important; }
        :global(html.dark) .dr-premium [class~="text-slate-900"],
        :global(.dark) .dr-premium [class~="text-slate-900"],
        :global(html.dark) .dr-premium [class~="text-slate-800"],
        :global(.dark) .dr-premium [class~="text-slate-800"],
        :global(html.dark) .dr-premium [class~="text-slate-700"],
        :global(.dark) .dr-premium [class~="text-slate-700"],
        :global(html.dark) .dr-premium [class~="text-slate-600"],
        :global(.dark) .dr-premium [class~="text-slate-600"],
        :global(html.dark) .dr-premium [class~="text-gray-900"],
        :global(.dark) .dr-premium [class~="text-gray-900"],
        :global(html.dark) .dr-premium [class~="text-gray-800"],
        :global(.dark) .dr-premium [class~="text-gray-800"],
        :global(html.dark) .dr-premium [class~="text-gray-700"],
        :global(.dark) .dr-premium [class~="text-gray-700"],
        :global(html.dark) .dr-premium [class~="text-black"],
        :global(.dark) .dr-premium [class~="text-black"] { color: #e6f0eb !important; }
        :global(html.dark) .dr-premium [class~="text-slate-500"],
        :global(.dark) .dr-premium [class~="text-slate-500"],
        :global(html.dark) .dr-premium [class~="text-slate-400"],
        :global(.dark) .dr-premium [class~="text-slate-400"] { color: #a5b8ae !important; }
        :global(html.dark) .dr-premium [class~="text-emerald-950"],
        :global(.dark) .dr-premium [class~="text-emerald-950"],
        :global(html.dark) .dr-premium [class~="text-emerald-900"],
        :global(.dark) .dr-premium [class~="text-emerald-900"] { color: #f4a65d !important; }
        :global(html.dark) .dr-premium input,
        :global(html.dark) .dr-premium textarea,
        :global(html.dark) .dr-premium select,
        :global(.dark) .dr-premium input,
        :global(.dark) .dr-premium textarea,
        :global(.dark) .dr-premium select {
          color: #edf6f1 !important;
          background-color: #0d1c16 !important;
          border-color: #365247 !important;
          color-scheme: dark;
        }

            `}</style>

      <main className="dr-premium min-h-screen bg-slate-50 px-3 py-4 md:px-6 md:py-7 lg:px-8">
        <div className="mx-auto w-full max-w-[1320px] space-y-5">

          {/* TOP ACCENT */}

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-emerald-100">
            <div className="h-full w-1/3 rounded-full bg-emerald-700" />
          </div>

          {/* BREADCRUMB */}

          <div className="flex flex-wrap items-center gap-2 px-1 text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">
            <button
              type="button"
              onClick={() => router.back()}
              className="transition hover:text-emerald-700"
            >
              Outlet
            </button>

            <span className="text-slate-300">
              /
            </span>

            <button
              type="button"
              onClick={() =>
                router.push(
                  "/outlet/delivery-request"
                )
              }
              className="transition hover:text-emerald-700"
            >
              Delivery Request
            </button>

            <span className="text-slate-300">
              /
            </span>

            <span className="text-emerald-700">
              Buat Baru
            </span>
          </div>

          {/* HERO */}

          <section className="relative overflow-hidden rounded-[32px] border border-slate-200 bg-white shadow-[0_22px_70px_rgba(15,23,42,0.07)]">
            <div className="absolute inset-0 overflow-hidden">
              <div className="absolute -right-28 -top-36 h-[460px] w-[460px] rounded-full bg-emerald-50" />
              <div className="absolute -bottom-52 right-[18%] h-[400px] w-[400px] rounded-full bg-emerald-50/50" />
              <div className="absolute -left-32 bottom-[-180px] h-[360px] w-[360px] rounded-full bg-slate-50" />
            </div>

            <div className="relative p-4 sm:p-5 md:p-7 lg:p-8">
              <button
                type="button"
                onClick={() => router.back()}
                className="group inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-black text-slate-600 shadow-sm transition hover:-translate-x-0.5 hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700"
              >
                <ArrowLeft
                  size={16}
                  className="transition-transform group-hover:-translate-x-0.5"
                />
                Kembali
              </button>

              <div className="mt-7 flex flex-col gap-8 xl:flex-row xl:items-end xl:justify-between">
                <div className="max-w-4xl">
                  <div className="inline-flex items-center gap-2 rounded-full border border-emerald-100 bg-emerald-50 px-3.5 py-2 text-[9px] font-black uppercase tracking-[0.18em] text-emerald-700">
                    <Sparkles size={13} />
                    Premium Outlet Supply
                  </div>

                  <h1 className="mt-4 text-2xl font-black tracking-[-0.04em] text-emerald-950 sm:text-3xl md:text-4xl">
                    Buat Delivery Request
                  </h1>

                  <p className="mt-3 max-w-3xl text-sm font-medium leading-6 text-slate-500 md:text-base">
                    Ajukan kebutuhan barang outlet
                    ke Gudang Pusat dengan detail
                    item, qty, catatan, dan informasi
                    ketersediaan stock secara real-time
                    dari Master Barang.
                  </p>

                  <div className="mt-6 flex flex-wrap gap-2">
                    <HeaderBadge
                      icon={<Store size={13} />}
                      text={
                        selectedOutlet?.name ||
                        user?.outlet?.name ||
                        "Outlet Anda"
                      }
                    />

                    <HeaderBadge
                      icon={<User size={13} />}
                      text={
                        selectedCustomer?.name ||
                        "Customer belum terhubung"
                      }
                    />

                    <HeaderBadge
                      icon={<CalendarDays size={13} />}
                      text={`Delivery: ${formatDateIndonesia(
                        deliveryDate
                      )}`}
                    />

                    <HeaderBadge
                      icon={<ClipboardList size={13} />}
                      text="Status awal: PENDING"
                    />

                    <HeaderBadge
                      icon={<Warehouse size={13} />}
                      text="Stock pusat sebagai referensi"
                    />
                  </div>
                </div>

                <div className="grid w-full max-w-sm grid-cols-2 gap-3 xl:w-[320px] xl:max-w-none">
                  <HeroMetric
                    icon={<Boxes size={17} />}
                    label="Jenis Barang"
                    value={formatNumber(totalItems)}
                  />

                  <HeroMetric
                    icon={<ShoppingCart size={17} />}
                    label="Total Qty"
                    value={formatNumber(totalQty)}
                  />

                  <HeroMetric
                    icon={<ClipboardList size={17} />}
                    label="Catatan Item"
                    value={formatNumber(totalNotes)}
                  />

                  <HeroMetric
                    icon={<Info size={17} />}
                    label="Stock Warning"
                    value={
                      warningItems > 0
                        ? `${warningItems} Item`
                        : "Normal"
                    }
                    warning={warningItems > 0}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* ALERT */}

          {error && (
            <Alert
              type="error"
              message={error}
            />
          )}

          {success && (
            <Alert
              type="success"
              message={success}
            />
          )}

          {/* MAIN */}

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">

            {/* LEFT */}

            <div className="min-w-0 space-y-6">

              {/* IDENTITAS */}

              <section className="rounded-[28px] border border-slate-200 bg-white p-5 shadow-[0_12px_40px_rgba(15,23,42,0.045)] md:p-6">
                <SectionHeader
                  icon={<User size={20} />}
                  eyebrow="01 · IDENTITAS"
                  title="Identitas Request"
                  description="Outlet dan customer dikunci berdasarkan user yang sedang login."
                />

                <div className="mt-6 grid gap-4 lg:grid-cols-2">
                  <IdentityCard
                    icon={<Store size={19} />}
                    label="Outlet Tujuan"
                    value={
                      selectedOutlet?.name ||
                      user?.outlet?.name ||
                      "Outlet belum tersedia"
                    }
                    meta={
                      selectedOutlet?.code ||
                      user?.outlet?.code ||
                      "-"
                    }
                    verified={Boolean(outletId)}
                  />

                  <IdentityCard
                    icon={<User size={19} />}
                    label="Customer"
                    value={
                      selectedCustomer?.name ||
                      "Customer belum terhubung"
                    }
                    meta={
                      selectedCustomer?.code
                        ? `Kode: ${selectedCustomer.code}`
                        : customerId
                        ? `ID: ${customerId}`
                        : "Belum tersedia"
                    }
                    verified={Boolean(customerId)}
                  />
                </div>

                {!customerId && (
                  <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
                        <X size={17} />
                      </div>

                      <div>
                        <div className="text-xs font-black text-amber-800">
                          Customer belum terhubung
                        </div>

                        <p className="mt-1 text-[11px] font-semibold leading-5 text-amber-700">
                          User yang sedang login belum
                          memiliki Customer. Delivery
                          Request tidak dapat dibuat
                          sebelum customer user diatur.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* TANGGAL */}

              <section className="rounded-[28px] border border-slate-200 bg-white p-5 shadow-[0_12px_40px_rgba(15,23,42,0.045)] md:p-6">
                <SectionHeader
                  icon={<CalendarDays size={20} />}
                  eyebrow="02 · DELIVERY"
                  title="Tanggal Delivery"
                  description="Tanggal yang dipilih menjadi tanggal transaksi dan dipertahankan sepanjang proses delivery."
                />

                <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_310px]">
                  <div>
                    <label
                      htmlFor="delivery-date"
                      className="mb-2 block text-[9px] font-black uppercase tracking-[0.16em] text-slate-500"
                    >
                      Tanggal Delivery / Transaksi
                    </label>

                    <div className="group flex items-center rounded-2xl border border-slate-200 bg-slate-50/70 px-4 transition focus-within:border-emerald-500 focus-within:bg-white focus-within:ring-4 focus-within:ring-emerald-500/10">
                      <CalendarDays
                        size={18}
                        className="shrink-0 text-emerald-700"
                      />

                      <input
                        id="delivery-date"
                        type="date"
                        value={deliveryDate}
                        onChange={(event) => {
                          setDeliveryDate(
                            event.target.value
                          );
                          setError("");
                        }}
                        className="w-full bg-transparent px-3 py-3.5 text-sm font-bold text-emerald-950 outline-none"
                      />
                    </div>

                    <div className="mt-2 flex items-center gap-1.5 text-[10px] font-semibold text-slate-400">
                      <CheckCircle2
                        size={13}
                        className="text-emerald-600"
                      />
                      Dipilih:
                      <span className="font-black text-emerald-700">
                        {formatDateIndonesia(
                          deliveryDate
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 shadow-sm">
                        <Truck size={18} />
                      </div>

                      <div>
                        <div className="text-[9px] font-black uppercase tracking-[0.15em] text-slate-500">
                          Tanggal Transaksi
                        </div>

                        <div className="mt-1 text-sm font-black text-emerald-950">
                          {formatDateIndonesia(
                            deliveryDate
                          )}
                        </div>

                        <p className="mt-1 text-[10px] font-semibold leading-4 text-slate-500">
                          Tanggal ini mengikuti
                          request sampai release
                          dan penerimaan outlet.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* BARANG */}

              <section className="overflow-visible rounded-[28px] border border-slate-200 bg-white p-5 shadow-[0_12px_40px_rgba(15,23,42,0.045)] md:p-6">
                <SectionHeader
                  icon={<Boxes size={20} />}
                  eyebrow="03 · ITEM REQUEST"
                  title="Tambah Barang"
                  description="Cari barang, pilih dari dropdown, tentukan qty dan catatan, kemudian tambahkan ke tabel request."
                />

                <div className="mt-6 rounded-[24px] border border-slate-200 bg-slate-50/60 p-4 md:p-5">

                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[10px] font-black uppercase tracking-[0.16em] text-emerald-700">
                        Form Tambah Barang
                      </div>

                      <div className="mt-1 text-xs font-medium text-slate-400">
                        Pilih barang terlebih dahulu
                      </div>
                    </div>

                    <div className="hidden items-center gap-2 rounded-full border border-emerald-100 bg-white px-3 py-1.5 text-[9px] font-black text-emerald-700 sm:flex">
                      <Plus size={12} />
                      ADD ITEM
                    </div>
                  </div>

                  <div className="relative">
                    <label className="mb-2 block text-[9px] font-black uppercase tracking-[0.15em] text-slate-500">
                      Barang
                    </label>

                    <div
                      className={[
                        "flex items-center rounded-2xl border bg-white px-4 transition",
                        selectedBarang
                          ? "border-emerald-300 ring-4 ring-emerald-500/5"
                          : "border-slate-200 focus-within:border-emerald-500 focus-within:ring-4 focus-within:ring-emerald-500/10",
                      ].join(" ")}
                    >
                      <Search
                        size={18}
                        className="shrink-0 text-emerald-700"
                      />

                      <input
                        value={search}
                        onChange={(event) => {
                          const value =
                            event.target.value;

                          setSearch(value);
                          setSelectedBarang(null);
                          setShowBarangDropdown(true);
                        }}
                        onFocus={() =>
                          setShowBarangDropdown(true)
                        }
                        placeholder="Ketik nama atau kode barang..."
                        className="w-full bg-transparent px-3 py-3.5 text-sm font-semibold text-emerald-950 outline-none placeholder:text-slate-400"
                      />

                      {selectedBarang ? (
                        <button
                          type="button"
                          onClick={
                            clearBarangForm
                          }
                          className="rounded-xl p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-500"
                        >
                          <X size={16} />
                        </button>
                      ) : search ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSearch("");
                            setShowBarangDropdown(
                              true
                            );
                          }}
                          className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                        >
                          <X size={16} />
                        </button>
                      ) : (
                        <ChevronDown
                          size={17}
                          className="text-slate-400"
                        />
                      )}
                    </div>

                    {showBarangDropdown && (
                      <>
                        <button
                          type="button"
                          aria-label="Tutup daftar barang"
                          className="fixed inset-0 z-30 cursor-default"
                          onClick={() =>
                            setShowBarangDropdown(
                              false
                            )
                          }
                        />

                        <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-40 max-h-[430px] overflow-y-auto rounded-[22px] border border-slate-200 bg-white p-2 shadow-[0_30px_80px_rgba(15,23,42,0.14)]">

                          <div className="sticky top-0 z-10 mb-1 flex items-center justify-between border-b border-slate-100 bg-white px-3 py-3">
                            <div>
                              <div className="text-[9px] font-black uppercase tracking-[0.15em] text-emerald-700">
                                Master Barang
                              </div>

                              <div className="mt-0.5 text-[10px] font-semibold text-slate-400">
                                Pilih barang untuk request
                              </div>
                            </div>

                            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[9px] font-black text-emerald-700">
                              {filteredBarang.length} tersedia
                            </span>
                          </div>

                          {filteredBarang.length ===
                          0 ? (
                            <div className="px-4 py-12 text-center">
                              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                                <Package size={23} />
                              </div>

                              <p className="mt-3 text-sm font-black text-slate-700">
                                Barang tidak ditemukan
                              </p>

                              <p className="mt-1 text-xs font-medium text-slate-400">
                                Coba nama atau kode
                                barang lainnya.
                              </p>
                            </div>
                          ) : (
                            filteredBarang.map(
                              (barang) => {
                                const stock =
                                  getStock(
                                    barang
                                  );

                                return (
                                  <button
                                    key={
                                      barang.id
                                    }
                                    type="button"
                                    onClick={() =>
                                      selectBarang(
                                        barang
                                      )
                                    }
                                    className="group flex w-full items-center gap-3 rounded-2xl px-3 py-3.5 text-left transition hover:bg-emerald-50"
                                  >
                                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 transition group-hover:bg-emerald-700 group-hover:text-white">
                                      <Package
                                        size={
                                          18
                                        }
                                      />
                                    </div>

                                    <div className="min-w-0 flex-1">
                                      <div className="truncate text-sm font-black text-emerald-950">
                                        {getBarangName(
                                          barang
                                        )}
                                      </div>

                                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] font-semibold text-slate-400">
                                        <span>
                                          {getBarangCode(
                                            barang
                                          )}
                                        </span>

                                        <span className="text-slate-300">
                                          •
                                        </span>

                                        <span>
                                          {getUnit(
                                            barang
                                          )}
                                        </span>
                                      </div>
                                    </div>

                                    <div
                                      className={[
                                        "shrink-0 rounded-xl border px-3 py-2 text-right",
                                        stock >
                                        0
                                          ? "border-emerald-100 bg-emerald-50"
                                          : "border-red-100 bg-red-50",
                                      ].join(
                                        " "
                                      )}
                                    >
                                      <div className="text-[8px] font-black uppercase tracking-wider text-slate-400">
                                        Stock Pusat
                                      </div>

                                      <div
                                        className={[
                                          "mt-0.5 text-xs font-black",
                                          stock >
                                          0
                                            ? "text-emerald-700"
                                            : "text-red-500",
                                        ].join(
                                          " "
                                        )}
                                      >
                                        {formatNumber(
                                          stock
                                        )}{" "}
                                        {getUnit(
                                          barang
                                        )}
                                      </div>
                                    </div>

                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 transition group-hover:bg-emerald-700 group-hover:text-white">
                                      <Plus
                                        size={
                                          17
                                        }
                                      />
                                    </div>
                                  </button>
                                );
                              }
                            )
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  {selectedBarang && (
                    <div className="mt-4 rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                          <Package size={19} />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-black text-emerald-950">
                            {getBarangName(
                              selectedBarang
                            )}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] font-semibold text-slate-400">
                            <span>
                              {getBarangCode(
                                selectedBarang
                              )}
                            </span>

                            <span className="text-slate-300">
                              •
                            </span>

                            <span>
                              Satuan:{" "}
                              {getUnit(
                                selectedBarang
                              )}
                            </span>
                          </div>
                        </div>

                        <div
                          className={[
                            "rounded-xl px-3 py-2 text-right",
                            getStock(
                              selectedBarang
                            ) > 0
                              ? "bg-emerald-50"
                              : "bg-red-50",
                          ].join(" ")}
                        >
                          <div className="text-[8px] font-black uppercase tracking-wider text-slate-400">
                            Stock Pusat
                          </div>

                          <div
                            className={[
                              "mt-0.5 text-sm font-black",
                              getStock(
                                selectedBarang
                              ) > 0
                                ? "text-emerald-700"
                                : "text-red-500",
                            ].join(" ")}
                          >
                            {formatNumber(
                              getStock(
                                selectedBarang
                              )
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="mt-4 grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
                    <div>
                      <label
                        htmlFor="new-item-qty"
                        className="mb-2 block text-[9px] font-black uppercase tracking-[0.15em] text-slate-500"
                      >
                        Qty Request
                      </label>

                      <div className="flex items-center rounded-2xl border border-slate-200 bg-white p-1 focus-within:border-emerald-500 focus-within:ring-4 focus-within:ring-emerald-500/10">
                        <button
                          type="button"
                          disabled={
                            Number(
                              itemQty
                            ) <= 0
                          }
                          onClick={() => {
                            const current =
                              Number(
                                itemQty
                              ) || 0;

                            setItemQty(
                              String(
                                Math.max(
                                  0,
                                  current -
                                    1
                                )
                              )
                            );
                          }}
                          className="flex h-11 w-11 items-center justify-center rounded-xl text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-30"
                        >
                          <Minus
                            size={16}
                          />
                        </button>

                        <input
                          id="new-item-qty"
                          type="number"
                          min="0"
                          step="any"
                          value={itemQty}
                          onChange={(event) =>
                            setItemQty(
                              event.target
                                .value
                            )
                          }
                          placeholder="0"
                          className="h-11 min-w-0 flex-1 border-x border-slate-100 bg-transparent text-center text-sm font-black text-emerald-950 outline-none"
                        />

                        <button
                          type="button"
                          onClick={() => {
                            const current =
                              Number(
                                itemQty
                              ) || 0;

                            setItemQty(
                              String(
                                current + 1
                              )
                            );
                          }}
                          className="flex h-11 w-11 items-center justify-center rounded-xl text-emerald-700 transition hover:bg-emerald-50"
                        >
                          <Plus
                            size={17}
                          />
                        </button>
                      </div>

                      {selectedBarang && (
                        <div className="mt-2 flex items-center gap-1.5 text-[9px] font-semibold text-slate-400">
                          Satuan:
                          <strong className="text-emerald-700">
                            {getUnit(
                              selectedBarang
                            )}
                          </strong>
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <label
                          htmlFor="new-item-note"
                          className="text-[9px] font-black uppercase tracking-[0.15em] text-slate-500"
                        >
                          Catatan Barang
                        </label>

                        <span className="text-[9px] font-medium text-slate-400">
                          {itemNote.length}/500
                        </span>
                      </div>

                      <textarea
                        id="new-item-note"
                        value={itemNote}
                        onChange={(event) =>
                          setItemNote(
                            event.target.value
                          )
                        }
                        rows={3}
                        maxLength={500}
                        placeholder={
                          selectedBarang
                            ? `Catatan untuk ${getBarangName(
                                selectedBarang
                              )}...`
                            : "Pilih barang terlebih dahulu..."
                        }
                        disabled={
                          !selectedBarang
                        }
                        className="w-full resize-none rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs font-medium leading-5 text-emerald-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={
                      addBarangToRequest
                    }
                    disabled={
                      !selectedBarang
                    }
                    className="group mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-5 py-4 text-sm font-black text-white shadow-[0_14px_30px_rgba(6,95,70,0.20)] transition hover:-translate-y-0.5 hover:bg-emerald-800 disabled:cursor-not-allowed disabled:translate-y-0 disabled:opacity-40"
                  >
                    <Plus
                      size={19}
                      className="transition-transform group-hover:rotate-90"
                    />

                    Tambah Barang

                    <ArrowRight
                      size={16}
                      className="transition-transform group-hover:translate-x-0.5"
                    />
                  </button>

                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/60 px-3.5 py-3 text-[9px] font-semibold leading-4 text-emerald-700">
                    <Info
                      size={13}
                      className="shrink-0"
                    />

                    <span>
                      Stock Gudang Pusat hanya
                      sebagai informasi saat membuat
                      request. Jika qty melebihi stock,
                      item tetap dapat ditambahkan dan
                      dikirim.
                    </span>
                  </div>
                </div>

                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <div className="text-[9px] font-black uppercase tracking-[0.16em] text-emerald-700">
                      Daftar Barang Request
                    </div>

                    <div className="mt-1 text-xs font-medium text-slate-400">
                      Barang yang sudah ditambahkan
                      akan muncul di tabel berikut.
                    </div>
                  </div>

                  <div className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1.5 text-[9px] font-black text-emerald-700">
                    <Boxes size={12} />
                    {totalItems} Barang ·{" "}
                    {formatNumber(totalQty)} Qty
                  </div>
                </div>

                {items.length === 0 ? (
                  <div className="relative mt-4 overflow-hidden rounded-[24px] border border-dashed border-emerald-200 bg-emerald-50/40 px-6 py-16 text-center">
                    <div className="absolute -right-16 -top-16 h-40 w-40 rounded-full bg-emerald-100/50" />
                    <div className="absolute -bottom-20 -left-16 h-40 w-40 rounded-full bg-slate-100" />

                    <div className="relative">
                      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-emerald-700 shadow-[0_12px_30px_rgba(15,23,42,0.08)]">
                        <ShoppingCart
                          size={27}
                        />
                      </div>

                      <h3 className="mt-5 text-sm font-black text-emerald-950">
                        Belum ada barang
                      </h3>

                      <p className="mx-auto mt-2 max-w-sm text-xs font-medium leading-5 text-slate-400">
                        Pilih barang dari dropdown di
                        atas, isi qty dan catatan,
                        kemudian tekan{" "}
                        <strong className="text-emerald-700">
                          Tambah Barang
                        </strong>
                        .
                      </p>

                      <div className="mx-auto mt-4 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[9px] font-black text-emerald-700 shadow-sm">
                        <Search size={11} />
                        Cari barang di atas
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-sm">

                    {/* DESKTOP TABLE */}

                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full min-w-[900px] border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-emerald-50/70">
                            <th className="px-4 py-3.5 text-left text-[8px] font-black uppercase tracking-[0.14em] text-emerald-700">
                              #
                            </th>

                            <th className="px-4 py-3.5 text-left text-[8px] font-black uppercase tracking-[0.14em] text-emerald-700">
                              Barang
                            </th>

                            <th className="px-4 py-3.5 text-right text-[8px] font-black uppercase tracking-[0.14em] text-emerald-700">
                              Stock Pusat
                            </th>

                            <th className="px-4 py-3.5 text-center text-[8px] font-black uppercase tracking-[0.14em] text-emerald-700">
                              Qty Request
                            </th>

                            <th className="px-4 py-3.5 text-left text-[8px] font-black uppercase tracking-[0.14em] text-emerald-700">
                              Catatan
                            </th>

                            <th className="px-4 py-3.5 text-center text-[8px] font-black uppercase tracking-[0.14em] text-emerald-700">
                              Status
                            </th>

                            <th className="px-4 py-3.5 text-center text-[8px] font-black uppercase tracking-[0.14em] text-emerald-700">
                              Aksi
                            </th>
                          </tr>
                        </thead>

                        <tbody>
                          {items.map(
                            (
                              item,
                              index
                            ) => {
                              const stock =
                                getStock(
                                  item.barang
                                );

                              const qty =
                                Number(
                                  item.qty ||
                                    0
                                );

                              const stockWarning =
                                qty > stock;

                              return (
                                <tr
                                  key={
                                    item.barangId
                                  }
                                  className="group border-b border-slate-100 last:border-b-0 hover:bg-emerald-50/30"
                                >
                                  <td className="px-4 py-4 align-top">
                                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-[9px] font-black text-emerald-700">
                                      {String(
                                        index +
                                          1
                                      ).padStart(
                                        2,
                                        "0"
                                      )}
                                    </div>
                                  </td>

                                  <td className="max-w-[260px] px-4 py-4 align-top">
                                    <div className="font-black text-emerald-950">
                                      {getBarangName(
                                        item.barang
                                      )}
                                    </div>

                                    <div className="mt-1 text-[10px] font-semibold text-slate-400">
                                      {getBarangCode(
                                        item.barang
                                      )}
                                    </div>

                                    <div className="mt-1 inline-flex rounded-md bg-slate-50 px-2 py-1 text-[9px] font-bold text-slate-500">
                                      {getUnit(
                                        item.barang
                                      )}
                                    </div>
                                  </td>

                                  <td className="px-4 py-4 text-right align-top">
                                    <div
                                      className={[
                                        "inline-flex flex-col rounded-xl border px-3 py-2",
                                        stockWarning
                                          ? "border-amber-200 bg-amber-50"
                                          : "border-emerald-100 bg-emerald-50",
                                      ].join(
                                        " "
                                      )}
                                    >
                                      <span className="text-[8px] font-black uppercase tracking-wider text-slate-400">
                                        Stock
                                      </span>

                                      <span
                                        className={[
                                          "mt-0.5 text-sm font-black",
                                          stockWarning
                                            ? "text-amber-700"
                                            : "text-emerald-700",
                                        ].join(
                                          " "
                                        )}
                                      >
                                        {formatNumber(
                                          stock
                                        )}
                                      </span>

                                      <span className="text-[8px] font-bold uppercase text-slate-400">
                                        {getUnit(
                                          item.barang
                                        )}
                                      </span>
                                    </div>
                                  </td>

                                  <td className="px-4 py-4 align-top">
                                    <div className="mx-auto flex w-[130px] items-center rounded-xl border border-slate-200 bg-white p-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateQty(
                                            item.barangId,
                                            String(
                                              Math.max(
                                                0,
                                                qty -
                                                  1
                                              )
                                            )
                                          )
                                        }
                                        className="flex h-8 w-8 items-center justify-center rounded-lg text-emerald-700 hover:bg-emerald-50"
                                      >
                                        <Minus
                                          size={
                                            14
                                          }
                                        />
                                      </button>

                                      <input
                                        type="number"
                                        min="0"
                                        step="any"
                                        value={
                                          item.qty
                                        }
                                        onChange={(
                                          event
                                        ) =>
                                          updateQty(
                                            item.barangId,
                                            event
                                              .target
                                              .value
                                          )
                                        }
                                        className="h-8 min-w-0 flex-1 border-x border-slate-100 bg-transparent text-center text-xs font-black text-emerald-950 outline-none"
                                      />

                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateQty(
                                            item.barangId,
                                            String(
                                              qty +
                                                1
                                            )
                                          )
                                        }
                                        className="flex h-8 w-8 items-center justify-center rounded-lg text-emerald-700 hover:bg-emerald-50"
                                      >
                                        <Plus
                                          size={
                                            14
                                          }
                                        />
                                      </button>
                                    </div>

                                    <div className="mt-1 text-center text-[8px] font-bold uppercase text-slate-400">
                                      {getUnit(
                                        item.barang
                                      )}
                                    </div>
                                  </td>

                                  <td className="min-w-[190px] px-4 py-4 align-top">
                                    <textarea
                                      value={
                                        item.note
                                      }
                                      onChange={(
                                        event
                                      ) =>
                                        updateItemNote(
                                          item.barangId,
                                          event
                                            .target
                                            .value
                                        )
                                      }
                                      rows={3}
                                      maxLength={
                                        500
                                      }
                                      placeholder="Catatan..."
                                      className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[10px] font-medium leading-4 text-slate-700 outline-none focus:border-emerald-400 focus:bg-white focus:ring-2 focus:ring-emerald-500/10"
                                    />
                                  </td>

                                  <td className="px-4 py-4 align-top text-center">
                                    {stockWarning ? (
                                      <div className="inline-flex flex-col items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-amber-700">
                                        <AlertTriangle
                                          size={
                                            15
                                          }
                                        />

                                        <span className="text-[8px] font-black uppercase tracking-wider">
                                          Stock Kurang
                                        </span>

                                        <span className="text-[8px] font-semibold">
                                          Request tetap boleh
                                        </span>
                                      </div>
                                    ) : (
                                      <div className="inline-flex flex-col items-center gap-1 rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2 text-emerald-700">
                                        <CheckCircle2
                                          size={
                                            15
                                          }
                                        />

                                        <span className="text-[8px] font-black uppercase tracking-wider">
                                          Tersedia
                                        </span>

                                        <span className="text-[8px] font-semibold">
                                          Stock mencukupi
                                        </span>
                                      </div>
                                    )}
                                  </td>

                                  <td className="px-4 py-4 align-top text-center">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        removeItem(
                                          item.barangId
                                        )
                                      }
                                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                                      aria-label={`Hapus ${getBarangName(
                                        item.barang
                                      )}`}
                                    >
                                      <Trash2
                                        size={
                                          16
                                        }
                                      />
                                    </button>
                                  </td>
                                </tr>
                              );
                            }
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* MOBILE CARDS */}

                    <div className="space-y-3 p-3 md:hidden">
                      {items.map(
                        (
                          item,
                          index
                        ) => {
                          const stock =
                            getStock(
                              item.barang
                            );

                          const qty =
                            Number(
                              item.qty ||
                                0
                            );

                          const stockWarning =
                            qty > stock;

                          return (
                            <div
                              key={
                                item.barangId
                              }
                              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                            >
                              <div className="flex items-start gap-3">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[9px] font-black text-emerald-700">
                                  {String(
                                    index +
                                      1
                                  ).padStart(
                                    2,
                                    "0"
                                  )}
                                </div>

                                <div className="min-w-0 flex-1">
                                  <div className="font-black text-emerald-950">
                                    {getBarangName(
                                      item.barang
                                    )}
                                  </div>

                                  <div className="mt-1 text-[9px] font-semibold text-slate-400">
                                    {getBarangCode(
                                      item.barang
                                    )}{" "}
                                    ·{" "}
                                    {getUnit(
                                      item.barang
                                    )}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() =>
                                    removeItem(
                                      item.barangId
                                    )
                                  }
                                  className="rounded-xl p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                >
                                  <Trash2
                                    size={
                                      16
                                    }
                                  />
                                </button>
                              </div>

                              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:gap-3">
                                <div
                                  className={[
                                    "rounded-xl border p-3",
                                    stockWarning
                                      ? "border-amber-200 bg-amber-50"
                                      : "border-emerald-100 bg-emerald-50",
                                  ].join(
                                    " "
                                  )}
                                >
                                  <div className="text-[8px] font-black uppercase tracking-wider text-slate-400">
                                    Stock Pusat
                                  </div>

                                  <div
                                    className={[
                                      "mt-1 text-sm font-black",
                                      stockWarning
                                        ? "text-amber-700"
                                        : "text-emerald-700",
                                    ].join(
                                      " "
                                    )}
                                  >
                                    {formatNumber(
                                      stock
                                    )}{" "}
                                    {getUnit(
                                      item.barang
                                    )}
                                  </div>
                                </div>

                                <div className="rounded-xl border border-slate-200 bg-white p-3">
                                  <div className="text-[8px] font-black uppercase tracking-wider text-slate-400">
                                    Status
                                  </div>

                                  <div
                                    className={[
                                      "mt-1 flex items-center gap-1.5 text-[10px] font-black",
                                      stockWarning
                                        ? "text-amber-700"
                                        : "text-emerald-700",
                                    ].join(
                                      " "
                                    )}
                                  >
                                    {stockWarning ? (
                                      <>
                                        <AlertTriangle
                                          size={
                                            13
                                          }
                                        />
                                        Stock Kurang
                                      </>
                                    ) : (
                                      <>
                                        <CheckCircle2
                                          size={
                                            13
                                          }
                                        />
                                        Tersedia
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="mt-3">
                                <div className="mb-1.5 text-[8px] font-black uppercase tracking-wider text-slate-400">
                                  Qty Request
                                </div>

                                <div className="flex items-center rounded-xl border border-slate-200 bg-white p-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateQty(
                                        item.barangId,
                                        String(
                                          Math.max(
                                            0,
                                            qty -
                                              1
                                          )
                                        )
                                      )
                                    }
                                    className="flex h-10 w-10 items-center justify-center rounded-lg text-emerald-700 hover:bg-emerald-50"
                                  >
                                    <Minus
                                      size={
                                        15
                                      }
                                    />
                                  </button>

                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={
                                      item.qty
                                    }
                                    onChange={(
                                      event
                                    ) =>
                                      updateQty(
                                        item.barangId,
                                        event
                                          .target
                                          .value
                                      )
                                    }
                                    className="h-10 flex-1 border-x border-slate-100 text-center text-sm font-black text-emerald-950 outline-none"
                                  />

                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateQty(
                                        item.barangId,
                                        String(
                                          qty +
                                            1
                                        )
                                      )
                                    }
                                    className="flex h-10 w-10 items-center justify-center rounded-lg text-emerald-700 hover:bg-emerald-50"
                                  >
                                    <Plus
                                      size={
                                        15
                                      }
                                    />
                                  </button>
                                </div>
                              </div>

                              <div className="mt-3">
                                <div className="mb-1.5 text-[8px] font-black uppercase tracking-wider text-slate-400">
                                  Catatan Barang
                                </div>

                                <textarea
                                  value={
                                    item.note
                                  }
                                  onChange={(
                                    event
                                  ) =>
                                    updateItemNote(
                                      item.barangId,
                                      event
                                        .target
                                        .value
                                    )
                                  }
                                  rows={3}
                                  maxLength={
                                    500
                                  }
                                  placeholder="Catatan barang..."
                                  className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[10px] font-medium leading-4 outline-none focus:border-emerald-400 focus:bg-white"
                                />
                              </div>

                              {stockWarning && (
                                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[9px] font-bold leading-4 text-amber-700">
                                  Qty request melebihi
                                  stock Gudang Pusat.
                                  Request tetap dapat
                                  dikirim.
                                </div>
                              )}
                            </div>
                          );
                        }
                      )}
                    </div>
                  </div>
                )}
              </section>

              {/* CATATAN REQUEST */}

              <section className="rounded-[28px] border border-slate-200 bg-white p-5 shadow-[0_12px_40px_rgba(15,23,42,0.045)] md:p-6">
                <SectionHeader
                  icon={<ClipboardList size={20} />}
                  eyebrow="04 · INFORMASI"
                  title="Catatan Request"
                  description="Tambahkan informasi umum yang membantu Gudang Pusat menyiapkan request."
                />

                <div className="mt-6">
                  <textarea
                    value={remarks}
                    onChange={(event) =>
                      setRemarks(
                        event.target.value
                      )
                    }
                    rows={5}
                    maxLength={1000}
                    placeholder="Contoh: Mohon dikirim bersama delivery besok pagi..."
                    className="w-full resize-none rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3.5 text-sm font-medium leading-6 text-emerald-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10"
                  />

                  <div className="mt-2 flex items-center justify-between">
                    <div className="text-[10px] font-semibold text-slate-400">
                      Catatan ini akan terlihat oleh
                      tim Gudang/Pusat.
                    </div>

                    <div className="text-[9px] font-medium text-slate-400">
                      {remarks.length}/1000
                    </div>
                  </div>
                </div>
              </section>
            </div>

            {/* RIGHT */}

            <aside className="xl:sticky xl:top-6 xl:h-fit">
              <div className="overflow-hidden rounded-[30px] border border-slate-200 bg-white shadow-[0_22px_70px_rgba(15,23,42,0.08)]">

                {/* HEADER */}

                <div className="relative overflow-hidden border-b border-emerald-800/30 bg-gradient-to-br from-emerald-950 via-emerald-900 to-emerald-800 p-5 text-white md:p-6">
                  <div className="absolute -right-16 -top-20 h-48 w-48 rounded-full bg-emerald-400/[0.08]" />
                  <div className="absolute -bottom-24 left-1/3 h-44 w-44 rounded-full bg-white/[0.04]" />

                  <div className="relative flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 shadow-inner">
                      <ShoppingCart size={19} />
                    </div>

                    <div>
                      <div className="text-[9px] font-black uppercase tracking-[0.16em] text-emerald-200/60">
                        Review Sebelum Submit
                      </div>

                      <h2 className="mt-1 text-base font-black">
                        Ringkasan Request
                      </h2>
                    </div>
                  </div>

                  <div className="relative mt-5 flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.07] px-4 py-3">
                    <div>
                      <div className="text-[9px] font-bold uppercase tracking-wider text-white/45">
                        Status Awal
                      </div>

                      <div className="mt-1 flex items-center gap-2 text-sm font-black">
                        <span className="h-2 w-2 rounded-full bg-amber-300 shadow-[0_0_10px_rgba(252,211,77,0.6)]" />
                        PENDING
                      </div>
                    </div>

                    <div className="rounded-xl bg-white/10 px-3 py-2 text-right">
                      <div className="text-[8px] font-bold uppercase tracking-wider text-white/45">
                        Item
                      </div>

                      <div className="mt-0.5 text-lg font-black">
                        {totalItems}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 md:p-6">

                  <SummaryInfo
                    icon={<CalendarDays size={17} />}
                    label="Tanggal Delivery"
                    value={formatDateIndonesia(
                      deliveryDate
                    )}
                    description="Menjadi tanggal transaksi delivery."
                  />

                  <div className="mt-3">
                    <SummaryInfo
                      icon={<User size={17} />}
                      label="Customer"
                      value={
                        selectedCustomer?.name ||
                        "Customer belum terhubung"
                      }
                      description={
                        selectedCustomer?.code ||
                        "Belum tersedia"
                      }
                    />
                  </div>

                  <div className="mt-3">
                    <SummaryInfo
                      icon={<Store size={17} />}
                      label="Outlet Tujuan"
                      value={
                        selectedOutlet?.name ||
                        user?.outlet?.name ||
                        "Outlet belum tersedia"
                      }
                      description={
                        selectedOutlet?.code ||
                        user?.outlet?.code ||
                        "-"
                      }
                    />
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:gap-3">
                    <MiniStat
                      icon={<Boxes size={14} />}
                      label="Jenis Barang"
                      value={formatNumber(
                        totalItems
                      )}
                    />

                    <MiniStat
                      icon={<ShoppingCart size={14} />}
                      label="Total Qty"
                      value={formatNumber(
                        totalQty
                      )}
                    />
                  </div>

                  {warningItems > 0 && (
                    <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                      <div className="flex items-start gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
                          <AlertTriangle size={16} />
                        </div>

                        <div>
                          <div className="text-xs font-black text-amber-800">
                            {warningItems} item stock kurang
                          </div>

                          <p className="mt-1 text-[10px] font-semibold leading-4 text-amber-700">
                            Ini tidak menghalangi
                            pembuatan request.
                            Validasi dilakukan oleh
                            Gudang Pusat saat proses
                            berikutnya.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {items.length > 0 && (
                    <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-[9px] font-black uppercase tracking-[0.16em] text-emerald-700">
                            Detail Barang
                          </div>

                          <div className="mt-1 text-[10px] font-medium text-slate-400">
                            Barang yang akan diminta
                          </div>
                        </div>

                        <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[9px] font-black text-emerald-700">
                          {totalItems} Barang
                        </span>
                      </div>

                      <div className="mt-4 space-y-2">
                        {items.map(
                          (item, index) => {
                            const stock =
                              getStock(
                                item.barang
                              );

                            const stockWarning =
                              Number(
                                item.qty
                              ) > stock;

                            return (
                              <div
                                key={
                                  item.barangId
                                }
                                className="rounded-xl border border-slate-200 bg-white p-3"
                              >
                                <div className="flex items-start gap-2.5">
                                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[8px] font-black text-emerald-700">
                                    {String(
                                      index +
                                        1
                                    ).padStart(
                                      2,
                                      "0"
                                    )}
                                  </div>

                                  <div className="min-w-0 flex-1">
                                    <div className="truncate text-[11px] font-black text-emerald-950">
                                      {getBarangName(
                                        item.barang
                                      )}
                                    </div>

                                    <div className="mt-0.5 text-[9px] font-semibold text-slate-400">
                                      {getBarangCode(
                                        item.barang
                                      )}
                                    </div>

                                    <div
                                      className={[
                                        "mt-2 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[8px] font-black",
                                        stockWarning
                                          ? "bg-amber-50 text-amber-700"
                                          : "bg-emerald-50 text-emerald-700",
                                      ].join(
                                        " "
                                      )}
                                    >
                                      {stockWarning ? (
                                        <AlertTriangle
                                          size={
                                            10
                                          }
                                        />
                                      ) : (
                                        <CheckCircle2
                                          size={
                                            10
                                          }
                                        />
                                      )}

                                      {stockWarning
                                        ? "Stock kurang"
                                        : "Tersedia"}
                                    </div>
                                  </div>

                                  <div className="shrink-0 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-right">
                                    <div className="text-xs font-black text-emerald-700">
                                      {formatNumber(
                                        Number(
                                          item.qty
                                        )
                                      )}
                                    </div>

                                    <div className="text-[8px] font-bold uppercase text-slate-400">
                                      {getUnit(
                                        item.barang
                                      )}
                                    </div>
                                  </div>
                                </div>

                                {item.note.trim() && (
                                  <div className="mt-2 rounded-lg border border-emerald-100 bg-emerald-50/40 px-2.5 py-2">
                                    <div className="text-[8px] font-black uppercase tracking-[0.12em] text-emerald-700">
                                      Catatan
                                    </div>

                                    <div className="mt-1 line-clamp-3 text-[10px] font-semibold leading-4 text-slate-600">
                                      {item.note}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          }
                        )}
                      </div>
                    </div>
                  )}

                  <div className="my-6 border-t border-dashed border-slate-200" />

                  {/* FLOW */}

                  <div>
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-[9px] font-black uppercase tracking-[0.16em] text-emerald-700">
                          Workflow
                        </div>

                        <div className="mt-1 text-[10px] font-medium text-slate-400">
                          Alur Delivery Request
                        </div>
                      </div>

                      <div className="rounded-full bg-emerald-50 px-2.5 py-1 text-[8px] font-black uppercase tracking-wider text-emerald-700">
                        1 / 5
                      </div>
                    </div>

                    <div className="mt-4 space-y-1">
                      <FlowStep
                        number="01"
                        icon={
                          <ClipboardList
                            size={15}
                          />
                        }
                        title="Request"
                        description={`Outlet membuat kebutuhan — ${formatDateIndonesia(
                          deliveryDate
                        )}`}
                        active
                      />

                      <FlowLine />

                      <FlowStep
                        number="02"
                        icon={
                          <Warehouse
                            size={15}
                          />
                        }
                        title="Proses Gudang Pusat"
                        description="Pusat memeriksa request dan membuat Delivery Order"
                      />

                      <FlowLine />

                      <FlowStep
                        number="03"
                        icon={
                          <Truck size={15} />
                        }
                        title="Release"
                        description="Barang keluar dari Gudang Pusat"
                      />

                      <FlowLine />

                      <FlowStep
                        number="04"
                        icon={
                          <Store size={15} />
                        }
                        title="Barang Masuk"
                        description="Outlet menerima dan stock bertambah"
                      />
                    </div>
                  </div>

                  {/* BUSINESS RULE */}

                  <div className="mt-6 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 shadow-sm">
                        <CheckCircle2 size={17} />
                      </div>

                      <div>
                        <div className="text-xs font-black text-emerald-950">
                          Business Rule
                        </div>

                        <p className="mt-1.5 text-[10px] font-semibold leading-5 text-slate-600">
                          Tanggal{" "}
                          <strong className="text-emerald-700">
                            {formatDateIndonesia(
                              deliveryDate
                            )}
                          </strong>{" "}
                          menjadi tanggal transaksi
                          delivery dan harus
                          dipertahankan sampai
                          barang diterima outlet.
                        </p>

                        <div className="my-3 border-t border-dashed border-emerald-100" />

                        <p className="text-[10px] font-semibold leading-5 text-slate-600">
                          Membuat Delivery Request{" "}
                          <strong className="text-emerald-950">
                            tidak mengurangi stock
                            Gudang Pusat.
                          </strong>{" "}
                          Request tetap dapat dibuat
                          walaupun stock kosong atau
                          belum mencukupi. Validasi
                          stock dilakukan saat
                          PROCESS / RELEASE.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* SECURITY */}

                  <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-emerald-50/60 px-3.5 py-3">
                    <Check
                      size={14}
                      className="mt-0.5 shrink-0 text-emerald-600"
                    />

                    <div className="text-[9px] font-semibold leading-4 text-slate-500">
                      Request dibuat atas nama{" "}
                      <strong className="text-emerald-800">
                        {user?.fullname ||
                          user?.username ||
                          "user login"}
                      </strong>{" "}
                      dan customer mengikuti
                      akun tersebut.
                    </div>
                  </div>

                  {/* SUBMIT */}

                  <button
                    type="button"
                    disabled={
                      submitting ||
                      !outletId ||
                      !customerId ||
                      !deliveryDate ||
                      items.length === 0
                    }
                    onClick={
                      handleSubmitClick
                    }
                    className="group mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-5 py-4 text-sm font-black text-white shadow-[0_16px_35px_rgba(6,95,70,0.22)] transition hover:-translate-y-0.5 hover:bg-emerald-800 hover:shadow-[0_20px_45px_rgba(6,95,70,0.26)] disabled:cursor-not-allowed disabled:translate-y-0 disabled:opacity-40"
                  >
                    <Send
                      size={18}
                      className="transition-transform group-hover:translate-x-0.5"
                    />

                    Kirim Delivery Request

                    <ArrowRight
                      size={16}
                      className="transition-transform group-hover:translate-x-0.5"
                    />
                  </button>

                  <p className="mt-3 text-center text-[9px] font-semibold leading-4 text-slate-400">
                    Delivery dijadwalkan untuk{" "}
                    <strong className="text-slate-600">
                      {formatDateIndonesia(
                        deliveryDate
                      )}
                    </strong>
                    . Sebelum request dikirim,
                    sistem akan meminta konfirmasi
                    terlebih dahulu.
                  </p>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </main>

      {/* ======================================================
          CONFIRMATION MODAL
          ====================================================== */}

      {showConfirmModal && (
        <div
          className="dr-confirm-modal fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/55 p-3 sm:p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delivery-request-confirm-title"
          onMouseDown={(event) => {
            if (
              event.target ===
              event.currentTarget
            ) {
              if (!submitting) {
                setShowConfirmModal(false);
              }
            }
          }}
        >
          <div className="relative flex w-full max-w-[560px] max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] flex-col overflow-hidden rounded-[24px] sm:rounded-[28px] border border-white/20 bg-white shadow-[0_30px_80px_rgba(15,23,42,0.24)]">

            {/* MODAL HEADER */}

            <div className="relative shrink-0 overflow-hidden bg-gradient-to-br from-emerald-950 via-emerald-900 to-emerald-800 px-4 py-5 text-white sm:px-5 sm:py-6 md:px-6">
              <div className="absolute -right-16 -top-20 h-48 w-48 rounded-full bg-emerald-400/[0.08]" />
              <div className="absolute -bottom-20 -left-10 h-40 w-40 rounded-full bg-white/[0.04]" />

              <div className="relative flex items-start gap-3 sm:gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/10 shadow-inner sm:h-11 sm:w-11 sm:rounded-2xl">
                  <Send size={21} />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-[9px] font-black uppercase tracking-[0.18em] text-emerald-200/70">
                    Final Confirmation
                  </div>

                  <h2
                    id="delivery-request-confirm-title"
                    className="mt-1.5 text-lg font-black tracking-tight sm:text-xl"
                  >
                    Kirim Delivery Request?
                  </h2>

                  <p className="mt-1.5 text-xs font-medium leading-5 text-white/65">
                    Pastikan detail request sudah
                    benar sebelum dikirim ke Gudang
                    Pusat.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() =>
                    setShowConfirmModal(false)
                  }
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white/70 transition hover:bg-white/15 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Tutup konfirmasi"
                >
                  <X size={17} />
                </button>
              </div>
            </div>

            {/* MODAL BODY */}

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 md:p-6">
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 shadow-sm">
                    <CheckCircle2 size={19} />
                  </div>

                  <div className="min-w-0">
                    <div className="text-xs font-black text-emerald-950">
                      Data yang akan dikirim
                    </div>

                    <p className="mt-1 text-[10px] font-medium leading-5 text-slate-500">
                      Request akan dibuat dengan
                      status awal{" "}
                      <strong className="text-emerald-700">
                        PENDING
                      </strong>
                      .
                    </p>
                  </div>
                </div>
              </div>

              {/* SUMMARY */}

              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:gap-3">
                <ConfirmSummaryCard
                  icon={<Store size={15} />}
                  label="Outlet"
                  value={
                    selectedOutlet?.name ||
                    user?.outlet?.name ||
                    "-"
                  }
                />

                <ConfirmSummaryCard
                  icon={<User size={15} />}
                  label="Customer"
                  value={
                    selectedCustomer?.name ||
                    "-"
                  }
                />

                <ConfirmSummaryCard
                  icon={<CalendarDays size={15} />}
                  label="Tanggal"
                  value={formatDateIndonesia(
                    deliveryDate
                  )}
                />

                <ConfirmSummaryCard
                  icon={<Boxes size={15} />}
                  label="Barang"
                  value={`${formatNumber(
                    totalItems
                  )} item`}
                />
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:gap-3">
                <ConfirmSummaryCard
                  icon={
                    <ShoppingCart size={15} />
                  }
                  label="Total Qty"
                  value={formatNumber(
                    totalQty
                  )}
                />

                <ConfirmSummaryCard
                  icon={
                    <ClipboardList size={15} />
                  }
                  label="Status"
                  value="PENDING"
                  accent
                />
              </div>

              {/* WARNING */}

              {warningItems > 0 && (
                <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
                      <AlertTriangle size={17} />
                    </div>

                    <div>
                      <div className="text-xs font-black text-amber-800">
                        {warningItems} item melebihi
                        stock pusat
                      </div>

                      <p className="mt-1 text-[10px] font-semibold leading-4 text-amber-700">
                        Request tetap dapat dikirim.
                        Stock tidak akan berkurang
                        pada tahap ini dan akan
                        divalidasi saat PROCESS /
                        RELEASE.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* ITEMS PREVIEW */}

              {items.length > 0 && (
                <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[9px] font-black uppercase tracking-[0.15em] text-emerald-700">
                        Item Request
                      </div>

                      <div className="mt-1 text-[10px] font-medium text-slate-400">
                        Detail barang yang akan
                        dikirim.
                      </div>
                    </div>

                    <span className="rounded-full bg-white px-2.5 py-1 text-[9px] font-black text-emerald-700 shadow-sm">
                      {totalItems} Item
                    </span>
                  </div>

                  <div className="mt-3 max-h-[190px] space-y-2 overflow-y-auto pr-1">
                    {items.map((item, index) => {
                      const stock =
                        getStock(
                          item.barang
                        );

                      const stockWarning =
                        Number(
                          item.qty
                        ) > stock;

                      return (
                        <div
                          key={
                            item.barangId
                          }
                          className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5"
                        >
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[8px] font-black text-emerald-700">
                            {String(
                              index + 1
                            ).padStart(
                              2,
                              "0"
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[10px] font-black text-emerald-950">
                              {getBarangName(
                                item.barang
                              )}
                            </div>

                            <div className="mt-0.5 text-[8px] font-semibold text-slate-400">
                              {getBarangCode(
                                item.barang
                              )}
                            </div>
                          </div>

                          <div
                            className={[
                              "shrink-0 rounded-lg px-2.5 py-1.5 text-right",
                              stockWarning
                                ? "bg-amber-50"
                                : "bg-emerald-50",
                            ].join(" ")}
                          >
                            <div
                              className={[
                                "text-[10px] font-black",
                                stockWarning
                                  ? "text-amber-700"
                                  : "text-emerald-700",
                              ].join(" ")}
                            >
                              {formatNumber(
                                Number(
                                  item.qty
                                )
                              )}
                            </div>

                            <div className="text-[7px] font-bold uppercase text-slate-400">
                              {getUnit(
                                item.barang
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* FINAL INFO */}

              <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <Info size={15} />
                  </div>

                  <p className="text-[10px] font-semibold leading-5 text-slate-500">
                    Setelah menekan{" "}
                    <strong className="text-emerald-700">
                      OK, Kirim Request
                    </strong>
                    , Delivery Request akan
                    langsung dikirim ke sistem dan
                    kamu akan diarahkan ke halaman
                    daftar Delivery Request.
                  </p>
                </div>
              </div>

              {/* ACTIONS */}

              <div className="mt-4 grid shrink-0 grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() =>
                    setShowConfirmModal(false)
                  }
                  className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-black text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 sm:rounded-2xl sm:py-3.5"
                >
                  <X size={17} />
                  Batal
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={
                    confirmAndSubmitRequest
                  }
                  className="group flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-black text-white shadow-[0_12px_26px_rgba(6,95,70,0.20)] transition hover:-translate-y-0.5 hover:bg-emerald-800 disabled:cursor-not-allowed disabled:translate-y-0 disabled:opacity-50 sm:rounded-2xl sm:py-3.5"
                >
                  {submitting ? (
                    <>
                      <Loader2
                        size={17}
                        className="animate-spin"
                      />
                      Mengirim...
                    </>
                  ) : (
                    <>
                      <Check
                        size={17}
                        className="transition-transform group-hover:scale-110"
                      />
                      OK, Kirim Request
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ============================================================
// CONFIRM SUMMARY CARD
// ============================================================

function ConfirmSummaryCard({
  icon,
  label,
  value,
  accent = false,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div
      className={[
        "min-w-0 rounded-2xl border p-3",
        accent
          ? "border-emerald-100 bg-emerald-50"
          : "border-slate-200 bg-slate-50/70",
      ].join(" ")}
    >
      <div className="flex items-center gap-1.5">
        <span
          className={
            accent
              ? "text-emerald-700"
              : "text-slate-400"
          }
        >
          {icon}
        </span>

        <span className="text-[8px] font-black uppercase tracking-[0.12em] text-slate-400">
          {label}
        </span>
      </div>

      <div
        className={[
          "mt-1.5 truncate text-[11px] font-black",
          accent
            ? "text-emerald-800"
            : "text-emerald-950",
        ].join(" ")}
        title={value}
      >
        {value}
      </div>
    </div>
  );
}

// ============================================================
// HEADER BADGE
// ============================================================

function HeaderBadge({
  icon,
  text,
}: {
  icon: ReactNode;
  text: string;
}) {
  return (
    <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[10px] font-bold text-slate-600 shadow-sm">
      <span className="text-emerald-700">
        {icon}
      </span>

      {text}
    </div>
  );
}

// ============================================================
// HERO METRIC
// ============================================================

function HeroMetric({
  icon,
  label,
  value,
  warning = false,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  warning?: boolean;
}) {
  return (
    <div
      className={[
        "rounded-2xl border px-4 py-3.5",
        warning
          ? "border-amber-200 bg-amber-50"
          : "border-emerald-100 bg-emerald-50/70",
      ].join(" ")}
    >
      <div className="flex items-center gap-2">
        <span
          className={[
            "flex h-7 w-7 items-center justify-center rounded-lg",
            warning
              ? "bg-amber-100 text-amber-600"
              : "bg-white text-emerald-700",
          ].join(" ")}
        >
          {icon}
        </span>

        <span className="text-[8px] font-black uppercase tracking-[0.13em] text-slate-500">
          {label}
        </span>
      </div>

      <div
        className={[
          "mt-2 text-lg font-black",
          warning
            ? "text-amber-700"
            : "text-emerald-950",
        ].join(" ")}
      >
        {value}
      </div>
    </div>
  );
}

// ============================================================
// IDENTITY CARD
// ============================================================

function IdentityCard({
  icon,
  label,
  value,
  meta,
  verified,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  meta: string;
  verified: boolean;
}) {
  return (
    <div className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 transition hover:border-emerald-200 hover:bg-white hover:shadow-sm">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 shadow-sm">
        {icon}
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-[9px] font-black uppercase tracking-[0.16em] text-slate-400">
          {label}
        </div>

        <div className="mt-1 truncate text-sm font-black text-emerald-950">
          {value}
        </div>

        <div className="mt-1 truncate text-[10px] font-semibold text-slate-400">
          {meta}
        </div>
      </div>

      <div
        className={[
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
          verified
            ? "bg-emerald-100 text-emerald-600"
            : "bg-amber-100 text-amber-600",
        ].join(" ")}
      >
        {verified ? (
          <CheckCircle2 size={17} />
        ) : (
          <X size={16} />
        )}
      </div>
    </div>
  );
}

// ============================================================
// SUMMARY INFO
// ============================================================

function SummaryInfo({
  icon,
  label,
  value,
  description,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 shadow-sm">
          {icon}
        </div>

        <div className="min-w-0">
          <div className="text-[9px] font-black uppercase tracking-[0.15em] text-slate-400">
            {label}
          </div>

          <div className="mt-1 truncate text-sm font-black text-emerald-950">
            {value}
          </div>

          <div className="mt-0.5 truncate text-[9px] font-semibold text-slate-400">
            {description}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// MINI STAT
// ============================================================

function MiniStat({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
      <div className="flex items-center gap-1.5">
        <span className="text-emerald-700">
          {icon}
        </span>

        <div className="text-[8px] font-black uppercase tracking-[0.12em] text-slate-400">
          {label}
        </div>
      </div>

      <div className="mt-1.5 text-lg font-black text-emerald-950">
        {value}
      </div>
    </div>
  );
}

// ============================================================
// SECTION HEADER
// ============================================================

function SectionHeader({
  icon,
  eyebrow,
  title,
  description,
}: {
  icon: ReactNode;
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
        {icon}
      </div>

      <div className="min-w-0">
        <div className="text-[9px] font-black uppercase tracking-[0.16em] text-emerald-700">
          {eyebrow}
        </div>

        <h2 className="mt-1 text-base font-black text-emerald-950">
          {title}
        </h2>

        <p className="mt-1 max-w-2xl text-xs font-medium leading-5 text-slate-500">
          {description}
        </p>
      </div>
    </div>
  );
}

// ============================================================
// FLOW STEP
// ============================================================

function FlowStep({
  number,
  icon,
  title,
  description,
  active = false,
}: {
  number: string;
  icon: ReactNode;
  title: string;
  description: string;
  active?: boolean;
}) {
  return (
    <div className="flex gap-3">
      <div
        className={[
          "relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[10px] font-black",
          active
            ? "bg-emerald-700 text-white shadow-[0_7px_18px_rgba(6,95,70,0.22)]"
            : "bg-slate-100 text-slate-400",
        ].join(" ")}
      >
        {icon}
      </div>

      <div className="min-w-0 flex-1 pt-0.5">
        <div className="flex items-center gap-2">
          <span
            className={[
              "text-xs font-black",
              active
                ? "text-emerald-950"
                : "text-slate-600",
            ].join(" ")}
          >
            {title}
          </span>

          {active && (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[8px] font-black uppercase tracking-wider text-emerald-700">
              Saat ini
            </span>
          )}
        </div>

        <div className="mt-0.5 text-[10px] font-medium leading-4 text-slate-400">
          {description}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// FLOW LINE
// ============================================================

function FlowLine() {
  return (
    <div className="ml-[17px] h-3 border-l border-dashed border-slate-200" />
  );
}

// ============================================================
// ALERT
// ============================================================

function Alert({
  type,
  message,
}: {
  type: "error" | "success";
  message: string;
}) {
  const isError = type === "error";

  return (
    <div
      className={[
        "flex items-start gap-3 rounded-2xl border px-4 py-4 text-sm font-semibold shadow-sm",
        isError
          ? "border-red-200 bg-red-50 text-red-700"
          : "border-emerald-200 bg-emerald-50 text-emerald-700",
      ].join(" ")}
    >
      <div
        className={[
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
          isError
            ? "bg-red-100"
            : "bg-white",
        ].join(" ")}
      >
        {isError ? (
          <X size={17} />
        ) : (
          <CheckCircle2 size={17} />
        )}
      </div>

      <div className="pt-1">
        {message}
      </div>
    </div>
  );
}