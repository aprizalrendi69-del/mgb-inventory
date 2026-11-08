
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Beef,
  Boxes,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Factory,
  Package,
  RefreshCw,
  Search,
  Scissors,
  Sparkles,
  CalendarDays,
  TrendingUp,
  Weight,
  X,
  Loader2,
  History,
  MapPin,
  FileText,
  Warehouse,
  AlertTriangle,
} from "lucide-react";
import toast from "react-hot-toast";

// =====================================================
// TYPES
// =====================================================

type Outlet = {
  id: number;
  code: string;
  name: string;
  active: boolean;
};

type Barang = {
  id: number;
  code: string;
  name: string;
  unit: string;
  baseUnit?: string | null;
  conversionRate?: number;
  source?: string;
};

type OutletStock = {
  outletId: number;
  barangId: number;
  barang?: Barang;
  stock: number;
  baseStock: number;
  unit: string;
  baseUnit: string;
  conversionRate: number;
  averageCost: number;
  minimumStock: number;
  source?: string;
  active?: boolean;
};

type Line = {
  id: number;
  outputType: string;
  qty: number;
  unitCostPerBase: number;
  totalCost: number;
  barang: Barang;
};

type Process = {
  id: number;
  number: string;
  processDate: string;
  inputQty: number;
  inputUnitCost: number;
  saleableQty: number;
  unitCostPerKg: number;
  byproductQty: number;
  note?: string | null;
  outlet: Outlet;
  inputBarang: Barang;
  lines: Line[];
};

type Me = {
  id: number;
  role: string;
  outletId?: number | null;
};

type SelectOption = {
  value: string;
  label: string;
  description?: string;
  stock?: number;
  hasStockRecord?: boolean;
};

// =====================================================
// HELPERS
// =====================================================

const today = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);

const money = (v: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(v || 0);

const qty = (v: number) =>
  new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 3,
  }).format(v || 0);

const dateFormat = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};

const number = (value: unknown) => {
  const result = Number(value);
  return Number.isFinite(result) ? result : 0;
};

const inputClass =
  "w-full min-w-0 rounded-xl border border-[#DCE7E1] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-3 text-sm font-medium text-[#365447] dark:text-slate-100 outline-none transition placeholder:text-[#AAB6AF] placeholder:dark:text-slate-500 focus:border-[#6D9A82] focus:ring-4 focus:ring-[#6D9A82]/10 disabled:bg-[#F4F7F5] disabled:dark:bg-slate-800";

// =====================================================
// MAIN PAGE
// =====================================================

export default function CuttingProcessPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [barangs, setBarangs] = useState<Barang[]>([]);
  const [history, setHistory] = useState<Process[]>([]);
  const [stocks, setStocks] = useState<OutletStock[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // FORM
  const [outletId, setOutletId] = useState("");
  const [inputBarangId, setInputBarangId] = useState("");
  const [hasil1BarangId, setHasil1BarangId] = useState("");
  const [hasil2BarangId, setHasil2BarangId] = useState("");
  const [byproductBarangId, setByproductBarangId] = useState("");

  const [inputQty, setInputQty] = useState("");
  const [hasil1Qty, setHasil1Qty] = useState("");
  const [hasil2Qty, setHasil2Qty] = useState("");
  const [byproductQty, setByproductQty] = useState("0");

  const [processDate, setProcessDate] = useState(today());
  const [note, setNote] = useState("");

  // =====================================================
  // LOAD DATA
  // =====================================================

  const load = useCallback(async () => {
    setLoading(true);

    try {
      const [meRes, outletRes, barangRes] = await Promise.all([
        fetch("/api/manufacture/cutting", {
          cache: "no-store",
        }),
        fetch("/api/outlet", {
          cache: "no-store",
        }),
        fetch("/api/barang", {
          cache: "no-store",
        }),
      ]);

      const [meJson, outletJson, barangJson] = await Promise.all([
        meRes.json(),
        outletRes.json(),
        barangRes.json(),
      ]);

      if (!meRes.ok || !outletRes.ok || !barangRes.ok) {
        throw new Error("Gagal mengambil data server.");
      }

      if (!meJson.success) {
        throw new Error(
          meJson.message || "Gagal mengambil data Cutting Process."
        );
      }

      const current = meJson.user as Me;
      setMe(current);

      const activeOutlets = (outletJson.data ?? []).filter(
        (x: Outlet) => x.active
      );

      setOutlets(activeOutlets);

      setBarangs(
        (barangJson.data ?? []).filter(
          (x: Barang) =>
            x.baseUnit?.toLowerCase() === "kg" ||
            x.unit?.toLowerCase() === "kg"
        )
      );

      setHistory(meJson.data ?? []);

      // Stok dibaca dari API Cutting.
      // API perlu mengembalikan stocks atau outletStocks.
      const stockData: OutletStock[] =
        meJson.stocks ?? meJson.outletStocks ?? [];

      setStocks(stockData);

      if (current?.outletId) {
        setOutletId(String(current.outletId));
      } else {
        setOutletId((previous) => {
          if (
            previous &&
            activeOutlets.some(
              (item: Outlet) => String(item.id) === previous
            )
          ) {
            return previous;
          }

          if (activeOutlets.length === 1) {
            return String(activeOutlets[0].id);
          }

          return "";
        });
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Gagal memuat data Cutting Process."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // =====================================================
  // COMPUTED DATA
  // =====================================================

  const ownOutlet = [
    "OUTLET_ADMIN",
    "STAFF_OUTLET",
  ].includes(String(me?.role).toUpperCase());

  const selectedOutlet = outlets.find(
    (x) => String(x.id) === outletId
  );

  const outletStocks = useMemo(
    () =>
      stocks.filter(
        (stock) => String(stock.outletId) === outletId
      ),
    [stocks, outletId]
  );

  const stockMap = useMemo(
    () =>
      new Map(
        outletStocks.map((stock) => [
          Number(stock.barangId),
          stock,
        ])
      ),
    [outletStocks]
  );

  const selectedInput = barangs.find(
    (x) => String(x.id) === inputBarangId
  );

  const selectedInputStock = inputBarangId
    ? stockMap.get(Number(inputBarangId))
    : undefined;

  const availableInputKg = selectedInputStock
    ? number(selectedInputStock.baseStock)
    : 0;

  const inputRequested = number(inputQty);

  const inputStockInsufficient =
    !!inputBarangId &&
    inputRequested > 0 &&
    (
      !selectedInputStock ||
      inputRequested > availableInputKg + 0.000001
    );

  const saleableQty =
    number(hasil1Qty) + number(hasil2Qty);

  const yieldPercent =
    inputRequested > 0
      ? (saleableQty / inputRequested) * 100
      : 0;

  const remainingQty = Math.max(
    0,
    inputRequested -
      saleableQty -
      number(byproductQty)
  );

  // =====================================================
  // DROPDOWN OPTIONS + STOK
  // =====================================================

  const inputOptions: SelectOption[] = useMemo(
    () =>
      barangs.map((barang) => {
        const stock = stockMap.get(barang.id);
        const available = number(stock?.baseStock);

        return {
          value: String(barang.id),
          label: `${barang.code} — ${barang.name}`,
          description: stock
            ? `Stok tersedia: ${qty(available)} KG`
            : "Stok tersedia: 0 KG · Belum ada saldo stok",
          stock: available,
          hasStockRecord: !!stock,
        };
      }),
    [barangs, stockMap]
  );

  const barangOptions: SelectOption[] = useMemo(
    () =>
      barangs
        .filter((barang) => barang.id !== Number(inputBarangId))
        .map((barang) => {
          const stock = stockMap.get(barang.id);
          const available = number(stock?.baseStock);

          return {
            value: String(barang.id),
            label: `${barang.code} — ${barang.name}`,
            description: stock
              ? `Stok saat ini: ${qty(available)} KG`
              : "Stok saat ini: 0 KG · Belum ada saldo stok",
            stock: available,
            hasStockRecord: !!stock,
          };
        }),
    [barangs, inputBarangId, stockMap]
  );

  const outletOptions: SelectOption[] = useMemo(
    () =>
      outlets.map((x) => ({
        value: String(x.id),
        label: `${x.code} — ${x.name}`,
        description: "Lokasi proses cutting",
      })),
    [outlets]
  );

  const hasil1Options = barangOptions;

  const hasil2Options = barangOptions.filter(
    (x) => x.value !== hasil1BarangId
  );

  const byproductOptions = barangOptions.filter(
    (x) =>
      x.value !== hasil1BarangId &&
      x.value !== hasil2BarangId
  );

  const totalInputCost =
    inputRequested *
    (selectedInputStock
      ? number(selectedInputStock.averageCost) /
        (number(selectedInputStock.conversionRate) || 1)
      : 0);

  // =====================================================
  // SUBMIT
  // =====================================================

  async function submit(e: FormEvent) {
    e.preventDefault();

    if (
      !outletId ||
      !inputBarangId ||
      !hasil1BarangId ||
      !hasil2BarangId ||
      !inputQty ||
      !hasil1Qty ||
      !hasil2Qty
    ) {
      toast.error(
        "Lengkapi outlet, barang, dan seluruh qty hasil cutting."
      );
      return;
    }

    if (
      hasil1BarangId === hasil2BarangId ||
      inputBarangId === hasil1BarangId ||
      inputBarangId === hasil2BarangId
    ) {
      toast.error(
        "Barang bahan baku dan hasil cutting harus berbeda."
      );
      return;
    }

    if (
      byproductBarangId &&
      (
        byproductBarangId === inputBarangId ||
        byproductBarangId === hasil1BarangId ||
        byproductBarangId === hasil2BarangId
      )
    ) {
      toast.error("Barang byproduct harus berbeda.");
      return;
    }

    if (
      !Number.isFinite(inputRequested) ||
      !Number.isFinite(number(hasil1Qty)) ||
      !Number.isFinite(number(hasil2Qty)) ||
      inputRequested <= 0 ||
      number(hasil1Qty) <= 0 ||
      number(hasil2Qty) <= 0
    ) {
      toast.error("Qty harus lebih besar dari 0.");
      return;
    }

    if (
      !Number.isFinite(number(byproductQty)) ||
      number(byproductQty) < 0
    ) {
      toast.error("Qty byproduct tidak valid.");
      return;
    }

    if (
      saleableQty + number(byproductQty) >
      inputRequested + 0.000001
    ) {
      toast.error(
        "Total hasil utama dan byproduct tidak boleh melebihi bahan baku."
      );
      return;
    }

    if (!selectedInputStock) {
      toast.error(
        "Stok bahan baku belum terdaftar pada OutletStock CK."
      );
      return;
    }

    if (inputRequested > availableInputKg + 0.000001) {
      toast.error(
        `Stok tidak cukup. Tersedia ${qty(availableInputKg)} kg.`
      );
      return;
    }

    if (
      number(byproductQty) > 0 &&
      !byproductBarangId
    ) {
      toast.error(
        "Pilih barang byproduct jika qty byproduct diisi."
      );
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(
        "/api/manufacture/cutting",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            outletId: Number(outletId),
            inputBarangId: Number(inputBarangId),
            manisBarangId: Number(hasil1BarangId),
            pedasBarangId: Number(hasil2BarangId),
            byproductBarangId: byproductBarangId
              ? Number(byproductBarangId)
              : null,
            inputQty: inputRequested,
            manisQty: number(hasil1Qty),
            pedasQty: number(hasil2Qty),
            byproductQty: number(byproductQty || 0),
            processDate,
            note,
          }),
        }
      );

      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(
          json.message || "Gagal menyimpan cutting."
        );
      }

      toast.success(
        `Cutting ${json.data.number} berhasil diposting. Stok CK diperbarui.`
      );

      setInputQty("");
      setHasil1Qty("");
      setHasil2Qty("");
      setByproductQty("0");
      setNote("");

      await load();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Gagal menyimpan cutting."
      );
    } finally {
      setSaving(false);
    }
  }

  // =====================================================
  // LOADING
  // =====================================================

  if (loading && !me) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F4F7F5] dark:bg-slate-950">
        <div className="flex flex-col items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[#285C4A] dark:bg-emerald-900 text-white shadow-xl shadow-[#285C4A]/20">
            <Scissors size={30} />
          </div>

          <Loader2
            size={23}
            className="animate-spin text-[#497F70] dark:text-slate-100"
          />

          <p className="text-sm font-semibold text-[#71847A] dark:text-slate-100">
            Menyiapkan Cutting Process...
          </p>
        </div>
      </main>
    );
  }

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <main className="min-h-screen bg-[#F3F7F4] dark:bg-slate-950 px-3 py-5 text-[#203B31] dark:text-slate-100 sm:px-5 md:px-8 md:py-8">
      <div className="mx-auto max-w-[1500px] space-y-6">

        {/* HEADER */}

        <header className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#173F31] via-[#285C49] to-[#497F70] p-6 text-white shadow-[0_20px_60px_rgba(30,75,55,.18)] md:p-8">
          <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full border-[35px] border-white/5" />
          <div className="pointer-events-none absolute -bottom-32 right-40 h-64 w-64 rounded-full bg-white/[0.04] blur-2xl" />

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-5">
            <div className="flex items-start gap-4">
              <Link
                href="/manufacture"
                className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 transition hover:bg-white/20"
              >
                <ArrowLeft size={20} />
              </Link>

              <div>
                <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.22em] text-[#C2DFCE] dark:text-slate-300 sm:text-xs">
                  <Factory size={14} />
                  Central Kitchen / Manufacture
                </div>

                <h1 className="text-2xl font-black tracking-tight sm:text-3xl md:text-4xl">
                  Cutting Process CK
                </h1>

                <p className="mt-2 max-w-xl text-xs leading-relaxed text-white/70 sm:text-sm">
                  Pengelolaan pemotongan bahan baku, konversi hasil
                  produksi, perhitungan HPP, dan pembaruan stok
                  Central Kitchen.
                </p>

                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[10px] font-semibold text-white/90">
                    <CheckCircle2 size={12} />
                    Stock Integrated
                  </span>

                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[10px] font-semibold text-white/90">
                    <TrendingUp size={12} />
                    HPP Calculation
                  </span>

                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[10px] font-semibold text-white/90">
                    <Warehouse size={12} />
                    OutletStock CK
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-xs font-bold text-white transition hover:bg-white/20 disabled:opacity-50"
            >
              <RefreshCw
                size={15}
                className={loading ? "animate-spin" : ""}
              />
              Refresh Data
            </button>
          </div>
        </header>

        {/* SUMMARY */}

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SummaryCard
            icon={<ClipboardList size={19} />}
            label="Total Transaksi"
            value={String(history.length)}
            description="Histori cutting tercatat"
          />

          <SummaryCard
            icon={<Boxes size={19} />}
            label="Total Hasil Utama"
            value={`${qty(
              history.reduce(
                (sum, item) => sum + number(item.saleableQty),
                0
              )
            )} kg`}
            description="Akumulasi hasil utama"
          />

          <SummaryCard
            icon={<Weight size={19} />}
            label="Total Bahan Diproses"
            value={`${qty(
              history.reduce(
                (sum, item) => sum + number(item.inputQty),
                0
              )
            )} kg`}
            description="Akumulasi bahan baku masuk"
          />
        </section>

        {/* MAIN GRID */}

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(350px,.75fr)]">

          {/* FORM */}

          <form
            onSubmit={submit}
            className="overflow-visible rounded-[26px] border border-[#DDE8E2] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-[0_15px_50px_rgba(29,65,49,.055)]"
          >
            <div className="flex items-center gap-3 rounded-t-[26px] border-b border-[#EAF0EC] dark:border-slate-700 px-5 py-5 md:px-7">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#285C4A] to-[#497F70] text-white shadow-lg shadow-[#285C4A]/15">
                <Scissors size={23} />
              </div>

              <div className="min-w-0 flex-1">
                <h2 className="font-extrabold text-[#254B39] dark:text-slate-100">
                  Buat proses cutting baru
                </h2>
                <p className="mt-1 text-[11px] text-[#89988F] dark:text-slate-100">
                  Input bahan dan hasil produksi.
                </p>
              </div>

              <span className="rounded-full bg-[#EAF4ED] dark:bg-slate-800 px-3 py-1.5 text-[10px] font-bold text-[#47735F] dark:text-slate-100">
                NEW PROCESS
              </span>
            </div>

            <div className="space-y-6 p-5 md:p-7">

              {/* STEP 1 */}

              <FormSection
                number="01"
                title="Informasi Proses"
                description="Tentukan lokasi dan tanggal pelaksanaan."
                icon={<CalendarDays size={17} />}
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <SearchableSelect
                    label="Outlet / lokasi proses"
                    placeholder="Cari outlet..."
                    searchPlaceholder="Ketik kode atau nama outlet..."
                    options={outletOptions}
                    value={outletId}
                    onChange={setOutletId}
                    disabled={ownOutlet}
                    required
                  />

                  <Field label="Tanggal Cutting">
                    <div className="relative">
                      <CalendarDays
                        size={17}
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#83A08F] dark:text-slate-100"
                      />
                      <input
                        required
                        type="date"
                        value={processDate}
                        onChange={(e) =>
                          setProcessDate(e.target.value)
                        }
                        className={`${inputClass} pl-10`}
                      />
                    </div>
                  </Field>
                </div>
              </FormSection>

              {/* STEP 2 */}

              <FormSection
                number="02"
                title="Bahan Baku Masuk"
                description="Pilih bahan baku. Saldo stok ditampilkan langsung di dropdown."
                icon={<Beef size={17} />}
              >
                <div className="rounded-2xl border border-[#E4EDE7] dark:border-slate-700 bg-[#F8FBF9] dark:bg-slate-800 p-4">
                  <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_170px]">
                    <SearchableSelect
                      label="Barang bahan baku"
                      placeholder="Pilih bahan baku..."
                      searchPlaceholder="Ketik kode atau nama barang..."
                      options={inputOptions}
                      value={inputBarangId}
                      onChange={(value) => {
                        setInputBarangId(value);

                        if (value === hasil1BarangId) {
                          setHasil1BarangId("");
                        }

                        if (value === hasil2BarangId) {
                          setHasil2BarangId("");
                        }

                        if (value === byproductBarangId) {
                          setByproductBarangId("");
                        }
                      }}
                      required
                    />

                    <Field label="Qty Input (KG)">
                      <input
                        required
                        min="0.001"
                        step="0.001"
                        type="number"
                        value={inputQty}
                        onChange={(e) =>
                          setInputQty(e.target.value)
                        }
                        placeholder="0.000"
                        className={inputClass}
                      />
                    </Field>
                  </div>

                  {selectedInput && (
                    <div className="mt-3 rounded-xl border border-[#DDEBE1] dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CheckCircle2
                            size={15}
                            className="text-[#4D8B68] dark:text-slate-100"
                          />
                          <span className="text-[11px] font-semibold text-[#70857A] dark:text-slate-100">
                            {selectedInput.name}
                          </span>
                        </div>

                        <span className="rounded-lg bg-[#EDF6EF] dark:bg-slate-800 px-2.5 py-1 text-[10px] font-bold text-[#477653] dark:text-slate-100">
                          {selectedInput.baseUnit || selectedInput.unit}
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-3">
                        <div>
                          <p className="text-[9px] font-bold uppercase text-[#9AA79F] dark:text-slate-100">
                            Stok tersedia
                          </p>
                          <p
                            className={`mt-1 text-lg font-black ${
                              selectedInputStock
                                ? "text-[#356B4B] dark:text-slate-100"
                                : "text-red-500 dark:text-red-400"
                            }`}
                          >
                            {selectedInputStock
                              ? `${qty(availableInputKg)} kg`
                              : "Tidak tersedia"}
                          </p>
                        </div>

                        <div>
                          <p className="text-[9px] font-bold uppercase text-[#9AA79F] dark:text-slate-100">
                            Estimasi setelah cutting
                          </p>
                          <p className="mt-1 text-lg font-black text-[#426A55] dark:text-slate-100">
                            {qty(
                              Math.max(
                                0,
                                availableInputKg - inputRequested
                              )
                            )} kg
                          </p>
                        </div>
                      </div>

                      {inputStockInsufficient && (
                        <div className="mt-3 flex items-center gap-2 rounded-lg bg-red-50 dark:bg-red-950 p-2.5 text-[10px] font-semibold text-red-600 dark:text-red-400">
                          <AlertTriangle size={14} />
                          Stok bahan baku tidak mencukupi.
                        </div>
                      )}
                    </div>
                  )}

                  <p className="mt-3 flex items-start gap-2 text-[10px] leading-relaxed text-[#8A9A90] dark:text-slate-100">
                    <Sparkles size={13} className="mt-0.5 shrink-0" />
                    HPP bahan dihitung dari average cost stok outlet saat
                    cutting diposting.
                  </p>
                </div>
              </FormSection>

              {/* STEP 3 */}

              <FormSection
                number="03"
                title="Hasil Utama Cutting"
                description="Pilih dua jenis barang hasil proses sesuai kebutuhan. Barang hasil dapat berupa jenis daging atau bahan lain. Stok masing-masing barang terlihat di dropdown."
                icon={<Boxes size={17} />}
              >
                <div className="grid gap-3 lg:grid-cols-2">

                  {/* MANIS */}

                  <div className="rounded-2xl border border-[#E6ECE7] dark:border-slate-700 bg-white dark:bg-slate-900 p-4 transition hover:border-[#A9CBB3]">
                    <div className="mb-4 flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAF4ED] dark:bg-slate-800 text-[#477B5C] dark:text-slate-100">
                        <Beef size={19} />
                      </div>
                      <div>
                        <p className="text-sm font-extrabold text-[#365B45] dark:text-slate-100">
                          Hasil Cutting 1
                        </p>
                        <p className="text-[10px] text-[#91A098] dark:text-slate-100">
                          Output utama 01
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <SearchableSelect
                        label="Barang"
                        placeholder="Pilih barang hasil 1..."
                        searchPlaceholder="Cari barang..."
                        options={hasil1Options}
                        value={hasil1BarangId}
                        onChange={setHasil1BarangId}
                        required
                      />

                      <Field label="Hasil (KG)">
                        <input
                          required
                          min="0.001"
                          step="0.001"
                          type="number"
                          value={hasil1Qty}
                          onChange={(e) =>
                            setHasil1Qty(e.target.value)
                          }
                          placeholder="0.000"
                          className={inputClass}
                        />
                      </Field>
                    </div>
                  </div>

                  {/* PEDAS */}

                  <div className="rounded-2xl border border-[#E6ECE7] dark:border-slate-700 bg-white dark:bg-slate-900 p-4 transition hover:border-[#E4C6A9]">
                    <div className="mb-4 flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF3E8] dark:bg-slate-800 text-[#B57B4A] dark:text-slate-100">
                        <Beef size={19} />
                      </div>
                      <div>
                        <p className="text-sm font-extrabold text-[#76563D] dark:text-slate-100">
                          Hasil Cutting 2
                        </p>
                        <p className="text-[10px] text-[#A3988E] dark:text-slate-100">
                          Output utama 02
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <SearchableSelect
                        label="Barang"
                        placeholder="Pilih barang hasil 2..."
                        searchPlaceholder="Cari barang..."
                        options={hasil2Options}
                        value={hasil2BarangId}
                        onChange={setHasil2BarangId}
                        required
                      />

                      <Field label="Hasil (KG)">
                        <input
                          required
                          min="0.001"
                          step="0.001"
                          type="number"
                          value={hasil2Qty}
                          onChange={(e) =>
                            setHasil2Qty(e.target.value)
                          }
                          placeholder="0.000"
                          className={inputClass}
                        />
                      </Field>
                    </div>
                  </div>
                </div>
              </FormSection>

              {/* STEP 4 */}

              <FormSection
                number="04"
                title="Byproduct / Hasil Samping"
                description="Catat hasil samping jika ingin ditambahkan ke stok."
                icon={<Package size={17} />}
              >
                <div className="rounded-2xl border border-dashed border-[#D4E2DA] dark:border-slate-700 bg-[#FAFCFA] dark:bg-slate-800 p-4">
                  <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_170px]">
                    <SearchableSelect
                      label="Barang byproduct"
                      placeholder="Tidak dicatat sebagai stok"
                      searchPlaceholder="Cari barang byproduct..."
                      options={byproductOptions}
                      value={byproductBarangId}
                      onChange={setByproductBarangId}
                      allowClear
                    />

                    <Field label="Qty Byproduct (KG)">
                      <input
                        min="0"
                        step="0.001"
                        type="number"
                        value={byproductQty}
                        onChange={(e) =>
                          setByproductQty(e.target.value)
                        }
                        className={inputClass}
                      />
                    </Field>
                  </div>

                  <p className="mt-3 text-[10px] leading-relaxed text-[#8C9A91] dark:text-slate-100">
                    Byproduct dicatat terpisah dan tidak dibebani HPP
                    produk utama. Pilih barang agar qty masuk ke stok
                    byproduct.
                  </p>
                </div>
              </FormSection>

              {/* STEP 5 */}

              <FormSection
                number="05"
                title="Catatan Proses"
                description="Tambahkan informasi operator atau kondisi bahan."
                icon={<FileText size={17} />}
              >
                <Field label="Catatan (Opsional)">
                  <textarea
                    rows={3}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Catatan hasil cutting, operator, kondisi bahan..."
                    className={`${inputClass} resize-none`}
                  />
                </Field>
              </FormSection>

              {/* CALCULATION */}

              <div className="rounded-2xl border border-[#DDE9E1] dark:border-slate-700 bg-gradient-to-br from-[#F2F8F3] to-[#FAFCFA] p-4 md:p-5">
                <div className="mb-4 flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#285C4A] dark:bg-emerald-900 text-white">
                    <TrendingUp size={17} />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-[#365B45] dark:text-slate-100">
                      Ringkasan Produksi
                    </h3>
                    <p className="text-[10px] text-[#8A9B90] dark:text-slate-100">
                      Kalkulasi otomatis berdasarkan input.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                  <Metric
                    label="Total Hasil Utama"
                    value={`${qty(saleableQty)} kg`}
                    color="green"
                  />
                  <Metric
                    label="Estimasi Yield"
                    value={`${qty(yieldPercent)}%`}
                    color="blue"
                  />
                  <Metric
                    label="Sisa Belum Teralokasi"
                    value={`${qty(remainingQty)} kg`}
                    color="orange"
                  />
                </div>

                <div className="mt-4 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#789084] dark:text-slate-100">
                      Distribusi hasil utama
                    </span>
                    <b className="text-[#416B56] dark:text-slate-100">
                      {qty(yieldPercent)}%
                    </b>
                  </div>

                  <div className="h-2.5 overflow-hidden rounded-full bg-[#DDE8E0] dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#397A59] to-[#72A783] transition-all duration-300"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(0, yieldPercent)
                        )}%`,
                      }}
                    />
                  </div>

                  <div className="flex justify-between text-[10px] text-[#8B9A91] dark:text-slate-100">
                    <span>
                      Hasil 1: {qty(number(hasil1Qty))} kg
                    </span>
                    <span>
                      Hasil 2: {qty(number(hasil2Qty))} kg
                    </span>
                  </div>
                </div>

                {remainingQty > 0 && (
                  <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#E9DFBE] dark:border-slate-700 bg-[#FFF9E9] dark:bg-slate-800 p-3 text-[10px] leading-relaxed text-[#947B43] dark:text-slate-100">
                    <Sparkles size={14} className="mt-0.5 shrink-0" />
                    Terdapat {qty(remainingQty)} kg bahan yang belum
                    dialokasikan ke hasil utama atau byproduct.
                  </div>
                )}

                {remainingQty <= 0 && inputRequested > 0 && (
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#D6E9DB] dark:border-slate-700 bg-[#EDF7EF] dark:bg-slate-800 p-3 text-[10px] font-semibold text-[#477B58] dark:text-slate-100">
                    <CheckCircle2 size={14} />
                    Seluruh bahan sudah dialokasikan.
                  </div>
                )}
              </div>

              {/* SUBMIT */}

              <button
                type="submit"
                disabled={
                  saving ||
                  loading ||
                  !selectedInputStock ||
                  inputStockInsufficient
                }
                className="group flex w-full items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-[#285C4A] to-[#39785D] px-5 py-4 text-sm font-extrabold text-white shadow-lg shadow-[#285C4A]/20 transition hover:-translate-y-0.5 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
              >
                {saving ? (
                  <Loader2 size={19} className="animate-spin" />
                ) : (
                  <CheckCircle2 size={19} />
                )}

                {saving
                  ? "Memproses Stok..."
                  : "Posting Cutting & Perbarui Stok"}
              </button>

              <p className="text-center text-[10px] leading-relaxed text-[#98A59D] dark:text-slate-100">
                Posting mengurangi bahan baku dan menambahkan hasil
                produksi ke OutletStock CK serta mencatat StockCard
                dalam transaksi database.
              </p>
            </div>
          </form>

          {/* SIDEBAR */}

          <aside className="space-y-5">

            {/* HPP */}

            <section className="overflow-hidden rounded-[25px] border border-[#DDE8E2] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-[0_15px_45px_rgba(29,65,49,.05)]">
              <div className="flex items-center gap-3 border-b border-[#EAF0EC] dark:border-slate-700 p-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6F1] dark:bg-slate-800 text-[#568267] dark:text-slate-100">
                  <Sparkles size={19} />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#315744] dark:text-slate-100">
                    Kalkulasi HPP
                  </h2>
                  <p className="text-[10px] text-[#94A098] dark:text-slate-100">
                    Informasi biaya produksi
                  </p>
                </div>
              </div>

              <div className="space-y-4 p-5">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#9AA79F] dark:text-slate-100">
                    Bahan Baku
                  </p>
                  <p className="mt-1 text-sm font-bold text-[#355B46] dark:text-slate-100">
                    {selectedInput?.name || "Belum dipilih"}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-[#F6F9F7] dark:bg-slate-800 p-3">
                    <p className="text-[10px] text-[#8D9B92] dark:text-slate-100">
                      Qty Input
                    </p>
                    <p className="mt-1 text-sm font-extrabold text-[#416B56] dark:text-slate-100">
                      {qty(inputRequested)} kg
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#F6F9F7] dark:bg-slate-800 p-3">
                    <p className="text-[10px] text-[#8D9B92] dark:text-slate-100">
                      Total Output
                    </p>
                    <p className="mt-1 text-sm font-extrabold text-[#416B56] dark:text-slate-100">
                      {qty(saleableQty)} kg
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-[#DDE9E0] dark:border-slate-700 bg-[#F0F7F1] dark:bg-slate-800 p-3">
                  <p className="text-[11px] font-bold text-[#53765E] dark:text-slate-100">
                    Estimasi Nilai Bahan Baku
                  </p>
                  <p className="mt-1 text-lg font-black text-[#376A52] dark:text-slate-100">
                    {money(totalInputCost)}
                  </p>
                  <p className="mt-1 text-[10px] leading-relaxed text-[#799080] dark:text-slate-100">
                    Estimasi berdasarkan average cost stok outlet.
                    Nilai final dihitung kembali oleh API saat posting.
                  </p>
                </div>

                <div className="rounded-xl border border-[#DDE9E0] dark:border-slate-700 bg-[#F0F7F1] dark:bg-slate-800 p-3">
                  <p className="text-[11px] font-bold text-[#53765E] dark:text-slate-100">
                    Metode Perhitungan
                  </p>
                  <p className="mt-1 text-[10px] leading-relaxed text-[#799080] dark:text-slate-100">
                    HPP per kg Hasil Cutting 1 dan Hasil Cutting 2 dibuat
                    sama: total nilai bahan baku dibagi total kg kedua
                    hasil utama yang dipilih.
                  </p>
                </div>
              </div>
            </section>

            {/* HISTORY */}

            <section className="overflow-hidden rounded-[25px] border border-[#DDE8E2] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-[0_15px_45px_rgba(29,65,49,.05)]">
              <div className="flex items-center justify-between border-b border-[#EAF0EC] dark:border-slate-700 p-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6F1] dark:bg-slate-800 text-[#568267] dark:text-slate-100">
                    <History size={19} />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-[#315744] dark:text-slate-100">
                      Histori Cutting
                    </h2>
                    <p className="text-[10px] text-[#94A098] dark:text-slate-100">
                      Riwayat transaksi produksi
                    </p>
                  </div>
                </div>

                <span className="rounded-full bg-[#EDF5F0] dark:bg-slate-800 px-3 py-1.5 text-[10px] font-extrabold text-[#47735F] dark:text-slate-100">
                  {history.length}
                </span>
              </div>

              <div className="p-4">
                {loading ? (
                  <div className="flex justify-center py-12">
                    <Loader2
                      className="animate-spin text-[#6D927E] dark:text-slate-100"
                      size={24}
                    />
                  </div>
                ) : history.length === 0 ? (
                  <div className="py-12 text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F1F6F2] dark:bg-slate-800 text-[#8AA594] dark:text-slate-100">
                      <ClipboardList size={25} />
                    </div>
                    <p className="mt-3 text-sm font-bold text-[#587366] dark:text-slate-100">
                      Belum Ada Histori
                    </p>
                    <p className="mt-1 text-[10px] text-[#A0AAA4] dark:text-slate-100">
                      Transaksi cutting yang diposting akan tampil
                      di sini.
                    </p>
                  </div>
                ) : (
                  <div className="max-h-[800px] space-y-3 overflow-y-auto pr-1">
                    {history.map((item) => (
                      <HistoryCard key={item.id} item={item} />
                    ))}
                  </div>
                )}
              </div>
            </section>
          </aside>
        </div>

        <footer className="pb-3 text-center text-[10px] text-[#A0ADA4] dark:text-slate-100">
          MGB INVENTORY · CENTRAL KITCHEN · CUTTING PROCESS
        </footer>
      </div>
    </main>
  );
}

// =====================================================
// SEARCHABLE DROPDOWN
// =====================================================

function SearchableSelect({
  label,
  placeholder = "Pilih...",
  searchPlaceholder = "Ketik untuk mencari...",
  options,
  value,
  onChange,
  disabled = false,
  required = false,
  allowClear = false,
}: {
  label: string;
  placeholder?: string;
  searchPlaceholder?: string;
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
  allowClear?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const selected = options.find(
    (option) => option.value === value
  );

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) return options;

    return options.filter(
      (option) =>
        option.label.toLowerCase().includes(keyword) ||
        option.value.toLowerCase().includes(keyword) ||
        (option.description || "")
          .toLowerCase()
          .includes(keyword)
    );
  }, [options, search]);

  useEffect(() => {
    if (!open) setSearch("");
  }, [open]);

  return (
    <div className="relative min-w-0">
      <label className="mb-1.5 block text-xs font-bold text-[#71847A] dark:text-slate-100">
        {label}
        {required && (
          <span className="ml-1 text-red-500 dark:text-red-400">*</span>
        )}
      </label>

      <div className="relative">
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            if (!disabled) {
              setOpen((prev) => !prev);
              setSearch("");
            }
          }}
          className={`flex min-h-[46px] w-full items-center gap-2 rounded-xl border bg-white dark:bg-slate-900 px-3.5 py-3 text-left text-sm outline-none transition ${
            open
              ? "border-[#6D9A82] dark:border-slate-700 ring-4 ring-[#6D9A82]/10"
              : "border-[#DCE7E1] dark:border-slate-700 hover:border-[#A7C3B1]"
          } ${disabled ? "cursor-not-allowed bg-[#F4F7F5] dark:bg-slate-950 opacity-70" : ""}`}
        >
          <span
            className={`min-w-0 flex-1 truncate font-medium ${
              selected ? "text-[#365447] dark:text-slate-100" : "text-[#AAB6AF] dark:text-slate-300"
            }`}
          >
            {selected?.label || placeholder}
          </span>

          {selected && allowClear && !disabled && (
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
                setOpen(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange("");
                  setOpen(false);
                }
              }}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[#8C9B92] dark:text-slate-100 hover:bg-[#F0F5F1] hover:text-red-500 dark:hover:text-red-400"
              aria-label="Hapus pilihan"
            >
              <X size={14} />
            </span>
          )}

          <ChevronDown
            size={17}
            className={`shrink-0 text-[#81988A] dark:text-slate-100 transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>

        {open && (
          <>
            <button
              type="button"
              aria-label="Tutup dropdown"
              className="fixed inset-0 z-30 cursor-default"
              onClick={() => setOpen(false)}
            />

            <div className="absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden rounded-2xl border border-[#DCE8E0] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-[0_18px_55px_rgba(24,55,39,.18)]">
              <div className="border-b border-[#EDF1EE] dark:border-slate-700 bg-[#FAFCFA] dark:bg-slate-800 p-3">
                <div className="relative">
                  <Search
                    size={16}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8CA294] dark:text-slate-100"
                  />

                  <input
                    autoFocus
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        setOpen(false);
                      }

                      if (
                        e.key === "Enter" &&
                        filtered.length === 1
                      ) {
                        e.preventDefault();
                        onChange(filtered[0].value);
                        setOpen(false);
                      }
                    }}
                    placeholder={searchPlaceholder}
                    className="w-full rounded-xl border border-[#DCE7E1] dark:border-slate-700 bg-white dark:bg-slate-900 py-3 pl-10 pr-10 text-xs font-medium text-[#365447] dark:text-slate-100 outline-none transition placeholder:text-[#AAB6AF] focus:border-[#6D9A82] focus:ring-4 focus:ring-[#6D9A82]/10"
                  />

                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8A9A90] dark:text-slate-100 hover:text-red-500 dark:hover:text-red-400"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                <div className="mt-2 flex items-center justify-between px-1">
                  <span className="text-[10px] text-[#94A098] dark:text-slate-100">
                    Ketik kode atau nama barang
                  </span>
                  <span className="text-[10px] font-bold text-[#64856F] dark:text-slate-100">
                    {filtered.length} hasil
                  </span>
                </div>
              </div>

              <div className="max-h-64 overflow-y-auto p-2">
                {filtered.length === 0 ? (
                  <div className="px-3 py-8 text-center">
                    <Search
                      size={22}
                      className="mx-auto text-[#C1CDC5] dark:text-slate-300"
                    />
                    <p className="mt-2 text-xs font-bold text-[#75887D] dark:text-slate-100">
                      Data tidak ditemukan
                    </p>
                    <p className="mt-1 text-[10px] text-[#A0ACA4] dark:text-slate-100">
                      Coba gunakan kata kunci lain.
                    </p>
                  </div>
                ) : (
                  filtered.map((option) => {
                    const active = option.value === value;
                    const hasStock = option.hasStockRecord ?? false;
                    const stockAmount = number(option.stock);

                    return (
                      <button
                        type="button"
                        key={option.value}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          onChange(option.value);
                          setOpen(false);
                          setSearch("");
                        }}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition ${
                          active
                            ? "bg-[#EDF6EF] dark:bg-slate-800"
                            : "hover:bg-[#F5F8F5]"
                        }`}
                      >
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            active
                              ? "bg-[#D7EBDD] dark:bg-slate-800 text-[#397052] dark:text-slate-100"
                              : "bg-[#F0F4F1] dark:bg-slate-800 text-[#82958A] dark:text-slate-100"
                          }`}
                        >
                          {active ? (
                            <Check size={16} />
                          ) : (
                            <Package size={15} />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p
                            className={`truncate text-xs font-bold ${
                              active
                                ? "text-[#356449] dark:text-slate-100"
                                : "text-[#405B4B] dark:text-slate-100"
                            }`}
                          >
                            {option.label}
                          </p>

                          {option.description && (
                            <p
                              className={`mt-1 truncate text-[10px] font-medium ${
                                hasStock && stockAmount > 0
                                  ? "text-[#548064] dark:text-slate-100"
                                  : option.hasStockRecord === false
                                    ? "text-red-500 dark:text-red-400"
                                    : "text-[#97A39B] dark:text-slate-100"
                              }`}
                            >
                              {option.description}
                            </p>
                          )}
                        </div>

                        {option.stock !== undefined && (
                          <div
                            className={`shrink-0 rounded-lg px-2 py-1 text-[9px] font-extrabold ${
                              stockAmount > 0
                                ? "bg-[#EAF4ED] dark:bg-slate-800 text-[#477653] dark:text-slate-100"
                                : "bg-red-50 dark:bg-red-950 text-red-500 dark:text-red-400"
                            }`}
                          >
                            {qty(stockAmount)} KG
                          </div>
                        )}

                        {active && (
                          <span className="rounded-full bg-[#D9EDE0] dark:bg-slate-800 px-2 py-1 text-[9px] font-bold text-[#447653] dark:text-slate-100">
                            Dipilih
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="border-t border-[#EDF1EE] dark:border-slate-700 bg-[#FAFCFA] dark:bg-slate-800 px-4 py-2.5">
                <p className="text-center text-[9px] text-[#A0ADA4] dark:text-slate-100">
                  Saldo stok mengikuti outlet yang dipilih.
                </p>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// =====================================================
// FORM SECTION
// =====================================================

function FormSection({
  number,
  title,
  description,
  icon,
  children,
}: {
  number: string;
  title: string;
  description: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFF6F1] dark:bg-slate-800 text-[#568267] dark:text-slate-100">
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <span className="text-[9px] font-extrabold tracking-wider text-[#8DA797] dark:text-slate-100">
            STEP {number}
          </span>
          <h3 className="mt-0.5 text-sm font-extrabold text-[#365B45] dark:text-slate-100">
            {title}
          </h3>
          <p className="mt-1 text-[10px] text-[#91A098] dark:text-slate-100">
            {description}
          </p>
        </div>
      </div>
      <div>{children}</div>
    </section>
  );
}

// =====================================================
// SUMMARY CARD
// =====================================================

function SummaryCard({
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
    <div className="flex items-center gap-4 rounded-2xl border border-[#DDE8E2] dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-[0_8px_25px_rgba(29,65,49,.035)]">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFF6F1] dark:bg-slate-800 text-[#568267] dark:text-slate-100">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C9B92] dark:text-slate-100">
          {label}
        </p>
        <p className="mt-1 truncate text-xl font-black text-[#315B44] dark:text-slate-100">
          {value}
        </p>
        <p className="mt-0.5 text-[10px] text-[#A0AAA4] dark:text-slate-100">
          {description}
        </p>
      </div>
    </div>
  );
}

// =====================================================
// METRIC
// =====================================================

function Metric({
  label,
  value,
  color = "green",
}: {
  label: string;
  value: string;
  color?: "green" | "blue" | "orange";
}) {
  const styles = {
    green: "bg-[#EAF4ED] dark:bg-slate-800 text-[#447653] dark:text-slate-100",
    blue: "bg-[#EDF3F9] dark:bg-slate-800 text-[#557A9C] dark:text-slate-100",
    orange: "bg-[#FFF4E9] dark:bg-slate-800 text-[#A77849] dark:text-slate-100",
  };

  return (
    <div className="rounded-xl border border-[#E6EEE9] dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
      <p className="text-[9px] font-bold uppercase tracking-wide text-[#92A098] dark:text-slate-100">
        {label}
      </p>
      <p className="mt-2 text-sm font-extrabold text-[#416B56] dark:text-slate-100">
        {value}
      </p>
      <div
        className={`mt-2 inline-flex rounded-full px-2 py-1 text-[9px] font-bold ${styles[color]}`}
      >
        Live Calculation
      </div>
    </div>
  );
}

// =====================================================
// HISTORY CARD
// =====================================================

function HistoryCard({
  item,
}: {
  item: Process;
}) {
  return (
    <article className="overflow-hidden rounded-2xl border border-[#E6EDE8] dark:border-slate-700 bg-white dark:bg-slate-900 transition hover:border-[#BDD5C4] hover:shadow-md">
      <div className="border-b border-[#EEF2EF] dark:border-slate-700 bg-[#FAFCFA] dark:bg-slate-800 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-xs font-extrabold text-[#315744] dark:text-slate-100">
              {item.number}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-[#89998F] dark:text-slate-100">
              <span className="inline-flex items-center gap-1">
                <CalendarDays size={12} />
                {dateFormat(item.processDate)}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin size={12} />
                {item.outlet?.name || "-"}
              </span>
            </div>
          </div>

          <span className="shrink-0 rounded-full border border-[#D8EBDD] dark:border-slate-700 bg-[#EDF7EF] dark:bg-slate-800 px-2.5 py-1 text-[9px] font-extrabold text-[#4A805B] dark:text-slate-100">
            <CheckCircle2 size={10} className="mr-1 inline" />
            POSTED
          </span>
        </div>
      </div>

      <div className="space-y-3 p-4">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-[#F6F9F7] dark:bg-slate-800 p-3">
            <p className="text-[9px] font-bold uppercase tracking-wide text-[#94A098] dark:text-slate-100">
              Bahan Baku
            </p>
            <p className="mt-1 line-clamp-2 text-[11px] font-bold text-[#466A54] dark:text-slate-100">
              {item.inputBarang?.name || "-"}
            </p>
            <p className="mt-1 text-xs font-extrabold text-[#355E45] dark:text-slate-100">
              {qty(item.inputQty)} kg
            </p>
          </div>

          <div className="rounded-xl bg-[#EFF6F1] dark:bg-slate-800 p-3">
            <p className="text-[9px] font-bold uppercase tracking-wide text-[#82978A] dark:text-slate-100">
              HPP / KG
            </p>
            <p className="mt-2 text-sm font-extrabold text-[#376A52] dark:text-slate-100">
              {money(item.unitCostPerKg)}
            </p>
            <p className="mt-1 text-[9px] text-[#91A098] dark:text-slate-100">
              HPP hasil utama
            </p>
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center gap-2">
            <Boxes size={13} className="text-[#72917D] dark:text-slate-100" />
            <p className="text-[10px] font-extrabold text-[#668070] dark:text-slate-100">
              Hasil Produksi
            </p>
          </div>

          <div className="space-y-2">
            {item.lines.map((line) => (
              <div
                key={line.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-[#EDF1EE] dark:border-slate-700 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-[9px] font-bold uppercase tracking-wide text-[#94A098] dark:text-slate-100">
                    Hasil Cutting
                  </p>
                  <p className="mt-0.5 truncate text-[11px] font-semibold text-[#466A54] dark:text-slate-100">
                    {line.barang?.name || "-"}
                  </p>
                </div>
                <p className="shrink-0 text-xs font-extrabold text-[#3D6D50] dark:text-slate-100">
                  {qty(line.qty)} kg
                </p>
              </div>
            ))}
          </div>
        </div>

        {item.note && (
          <div className="flex items-start gap-2 border-t border-[#EEF2EF] dark:border-slate-700 pt-3">
            <FileText
              size={13}
              className="mt-0.5 shrink-0 text-[#A0ACA4] dark:text-slate-100"
            />
            <p className="text-[10px] leading-relaxed text-[#87958D] dark:text-slate-100">
              {item.note}
            </p>
          </div>
        )}
      </div>
    </article>
  );
}

// =====================================================
// FIELD
// =====================================================

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-xs font-bold text-[#71847A] dark:text-slate-100">
        {label}
      </span>
      {children}
    </label>
  );
}
