"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import ChatItemAnalyzer from "../../../../../components/ChatItemAnalyzer";

import {
  ArrowLeft,
  Plus,
  Trash2,
  Search,
  ShoppingCart,
  Save,
  RefreshCw,
  ChevronDown,
  Check,
  CalendarDays,
  Building2,
  Store,
  CreditCard,
  FileText,
  Package,
  X,
  Receipt,
  Sparkles,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Info,
  CircleDollarSign,
} from "lucide-react";

type Outlet = {
  id: number;
  code: string;
  name: string;
};

type Supplier = {
  id: number;
  code: string;
  name: string;
};

type Barang = {
  id: number;
  code: string;
  barcode?: string | null;
  name: string;

  /*
   * unit tetap dipakai sebagai fallback karena
   * beberapa data lama mungkin belum memiliki baseUnit.
   */
  unit: string;

  baseUnit?: string | null;

  purchasePrice?: number | null;
  transactionCount?: number;
  lastTransactionAt?: string | Date | null;
};

type OutletBarang = {
  id?: number;

  barangId?: number;
  outletBarangId?: number | null;

  harga?: number | null;
  hargaTerakhir?: number | null;
  hargaReceiptTerakhir?: number | null;
  hargaSource?: string | null;
  hargaTerakhirTanggal?: string | null;
  hargaTerakhirPurchase?: string | null;

  aktif?: boolean;
  aktifDiOutlet?: boolean;
  terdaftarDiOutlet?: boolean;

  stock?: number | null;

  outlet?: Outlet | null;

  barang: Barang;

  outletMappings?: Array<{
    outlet?: Outlet | null;
    outletId?: number;
    aktif?: boolean;
    harga?: number | null;
  }>;

  outletStocks?: Array<{
    outletId?: number;
    qty?: number;
    stock?: number;
  }>;
};

type PurchaseItem = {
  barangId: number;
  barang: Barang;
  qty: number;
  price: number;
  subtotal: number;
  hargaTerakhir?: number | null;
};

type Me = {
  id: number;
  username: string;
  fullname: string;
  role: string;
  outletId?: number | null;
};

const PAYMENT_METHODS = [
  "CASH",
  "TRANSFER",
  "COD",
  "CBD",
  "TEMPO",
] as const;

function getTodayLocalDate() {
  const now = new Date();

  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatRupiah(value: number) {
  return Number(value || 0).toLocaleString("id-ID");
}

function formatPercent(value: number) {
  return Math.abs(value).toLocaleString("id-ID", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

function inputClass(extra = "") {
  return `
    h-[46px]
    w-full
    rounded-xl
    border
    border-[var(--erp-tone-ddd9e1)]
    bg-[#FBFBFB]
    px-4
    text-sm
    text-[var(--erp-arb-281d30)]
    outline-none
    transition
    placeholder:text-gray-400
    focus:border-[var(--erp-tone-7a4e73)]
    focus:bg-white
    focus:ring-4
    focus:ring-[var(--erp-legacy-7a4e73)]/10
    ${extra}
  `;
}

function Field({
  label,
  required,
  children,
  className = "",
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <label className="mb-2 block text-sm font-bold text-[var(--erp-arb-473b50)]">
        {label}

        {required && (
          <span className="ml-1 text-red-500">*</span>
        )}
      </label>

      {children}
    </div>
  );
}

function Hint({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <p className="mt-1.5 text-[11px] leading-4 text-gray-400">
      {children}
    </p>
  );
}

function EmptyState({
  icon,
  title,
  text,
  compact = false,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
  compact?: boolean;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center ${
        compact
          ? "py-3"
          : "rounded-2xl border border-dashed border-[var(--erp-tone-d8d3dc)] bg-[var(--erp-panel-tone-faf9fa)] px-5 py-12"
      }`}
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
        {icon}
      </div>

      <p className="font-bold text-gray-700">{title}</p>

      <p className="mt-1 max-w-md text-xs leading-5 text-gray-400">
        {text}
      </p>
    </div>
  );
}

function SummaryRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="text-xs font-medium text-gray-400">
        {label}
      </span>

      <span className="max-w-[190px] text-right text-xs font-bold text-[var(--erp-arb-473b50)]">
        {value}
      </span>
    </div>
  );
}

function PriceChangeWarning({
  previousPrice,
  currentPrice,
  compact = false,
}: {
  previousPrice: number;
  currentPrice: number;
  compact?: boolean;
}) {
  const previous = Number(previousPrice || 0);
  const current = Number(currentPrice || 0);

  if (
    !Number.isFinite(previous) ||
    !Number.isFinite(current) ||
    previous <= 0 ||
    current <= 0 ||
    previous === current
  ) {
    return null;
  }

  const difference = current - previous;

  const percentage =
    previous > 0
      ? (difference / previous) * 100
      : 0;

  const isIncrease = difference > 0;

  const theme = isIncrease
    ? {
        shell:
          "border-red-200 bg-gradient-to-r from-red-50 via-white to-orange-50",
        glow: "bg-red-300/30",
        icon: "bg-red-100 text-red-600",
        title: "text-red-700",
        badge:
          "border border-red-200 bg-red-100 text-red-700",
        description: "text-red-900/60",
        priceBox: "border-red-100 bg-white/80",
        priceLabel: "text-red-400",
        oldPrice: "text-[var(--erp-arb-473b50)]",
        newBox: "border-red-200 bg-red-50",
        newLabel: "text-red-500",
        newPrice: "text-red-700",
        diffBox: "border-orange-200 bg-orange-50",
        diffLabel: "text-orange-500",
        diffPrice: "text-orange-700",
        divider: "border-red-100",
        infoIcon: "text-red-500",
        infoText: "text-red-900/60",
      }
    : {
        shell:
          "border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-green-50",
        glow: "bg-emerald-300/30",
        icon: "bg-emerald-100 text-emerald-600",
        title: "text-emerald-700",
        badge:
          "border border-emerald-200 bg-emerald-100 text-emerald-700",
        description: "text-emerald-900/60",
        priceBox: "border-emerald-100 bg-white/80",
        priceLabel: "text-emerald-400",
        oldPrice: "text-[var(--erp-arb-473b50)]",
        newBox: "border-emerald-200 bg-emerald-50",
        newLabel: "text-emerald-500",
        newPrice: "text-emerald-700",
        diffBox: "border-green-200 bg-green-50",
        diffLabel: "text-green-500",
        diffPrice: "text-green-700",
        divider: "border-emerald-100",
        infoIcon: "text-emerald-500",
        infoText: "text-emerald-900/60",
      };

  if (compact) {
    return (
      <div
        className={`relative overflow-hidden rounded-2xl border ${theme.shell} mt-2`}
      >
        <div
          className={`pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full blur-2xl ${theme.glow}`}
        />

        <div className="relative flex gap-2.5 p-3">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${theme.icon}`}
          >
            {isIncrease ? (
              <TrendingUp size={17} />
            ) : (
              <TrendingDown size={17} />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p
                className={`text-xs font-black uppercase tracking-[0.08em] ${theme.title}`}
              >
                Harga {isIncrease ? "Naik" : "Turun"}
              </p>

              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-black ${theme.badge}`}
              >
                {isIncrease ? "+" : "-"}
                {formatPercent(percentage)}%
              </span>

              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${theme.badge}`}
              >
                {isIncrease ? "Kenaikan" : "Penurunan"}
              </span>
            </div>

            <p
              className={`mt-1 text-xs leading-5 ${theme.description}`}
            >
              Harga pembelian{" "}
              <strong>
                {isIncrease
                  ? "lebih tinggi"
                  : "lebih rendah"}
              </strong>{" "}
              dari harga terakhir.
            </p>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div
                className={`rounded-xl border px-3 py-2 ${theme.priceBox}`}
              >
                <p
                  className={`text-[9px] font-bold uppercase tracking-wider ${theme.priceLabel}`}
                >
                  Harga terakhir
                </p>

                <p
                  className={`mt-0.5 text-xs font-black ${theme.oldPrice}`}
                >
                  Rp {formatRupiah(previous)}
                </p>
              </div>

              <div
                className={`rounded-xl border px-3 py-2 ${theme.newBox}`}
              >
                <p
                  className={`text-[9px] font-bold uppercase tracking-wider ${theme.newLabel}`}
                >
                  Harga baru
                </p>

                <p
                  className={`mt-0.5 text-xs font-black ${theme.newPrice}`}
                >
                  Rp {formatRupiah(current)}
                </p>
              </div>

              <div
                className={`rounded-xl border px-3 py-2 ${theme.diffBox}`}
              >
                <p
                  className={`text-[9px] font-bold uppercase tracking-wider ${theme.diffLabel}`}
                >
                  Selisih
                </p>

                <p
                  className={`mt-0.5 text-xs font-black ${theme.diffPrice}`}
                >
                  {isIncrease ? "+" : "-"} Rp{" "}
                  {formatRupiah(Math.abs(difference))}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative mt-3 w-full overflow-hidden rounded-2xl border ${theme.shell}`}
    >
      <div
        className={`pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full blur-3xl ${theme.glow}`}
      />

      <div className="relative p-4 sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center">
          <div className="flex min-w-0 items-start gap-3 xl:w-[34%]">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${theme.icon}`}
            >
              {isIncrease ? (
                <TrendingUp size={20} />
              ) : (
                <TrendingDown size={20} />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p
                  className={`text-xs font-black uppercase tracking-[0.08em] ${theme.title}`}
                >
                  Harga {isIncrease ? "Naik" : "Turun"}
                </p>

                <span
                  className={`rounded-full px-2.5 py-1 text-[10px] font-black ${theme.badge}`}
                >
                  {isIncrease ? "+" : "-"}
                  {formatPercent(percentage)}%
                </span>
              </div>

              <p
                className={`mt-1 text-[11px] leading-5 ${theme.description}`}
              >
                Harga pembelian{" "}
                <strong>
                  {isIncrease
                    ? "lebih tinggi"
                    : "lebih rendah"}
                </strong>{" "}
                dari harga terakhir yang tercatat.
              </p>
            </div>
          </div>

          <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-3">
            <div
              className={`rounded-xl border px-3 py-2.5 ${theme.priceBox}`}
            >
              <p
                className={`text-[9px] font-bold uppercase tracking-wider ${theme.priceLabel}`}
              >
                Harga terakhir
              </p>

              <p
                className={`mt-1 text-sm font-black ${theme.oldPrice}`}
              >
                Rp {formatRupiah(previous)}
              </p>
            </div>

            <div
              className={`rounded-xl border px-3 py-2.5 ${theme.newBox}`}
            >
              <p
                className={`text-[9px] font-bold uppercase tracking-wider ${theme.newLabel}`}
              >
                Harga baru
              </p>

              <p
                className={`mt-1 text-sm font-black ${theme.newPrice}`}
              >
                Rp {formatRupiah(current)}
              </p>
            </div>

            <div
              className={`rounded-xl border px-3 py-2.5 ${theme.diffBox}`}
            >
              <p
                className={`text-[9px] font-bold uppercase tracking-wider ${theme.diffLabel}`}
              >
                Selisih
              </p>

              <p
                className={`mt-1 text-sm font-black ${theme.diffPrice}`}
              >
                {isIncrease ? "+" : "-"} Rp{" "}
                {formatRupiah(Math.abs(difference))}
              </p>
            </div>
          </div>

          <div
            className={`flex items-start gap-2 border-t pt-3 xl:w-[24%] xl:border-l xl:border-t-0 xl:pl-4 ${theme.divider}`}
          >
            <Info
              size={15}
              className={`mt-0.5 shrink-0 ${theme.infoIcon}`}
            />

            <p
              className={`text-[10px] leading-5 ${theme.infoText}`}
            >
              {isIncrease
                ? "Harga baru lebih tinggi dari histori. Pastikan kenaikan sesuai harga supplier terbaru."
                : "Harga baru lebih rendah dari histori. Pastikan harga diskon atau harga supplier terbaru sudah benar."}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function BarangDropdown({
  open,
  inputRef,
  dropdownRef,
  filteredBarang,
  selectedBarangId,
  onSelect,
  getDefaultPurchasePrice,
}: {
  open: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
  dropdownRef: React.RefObject<HTMLDivElement | null>;
  filteredBarang: OutletBarang[];
  selectedBarangId: string;
  onSelect: (item: OutletBarang) => void;
  getDefaultPurchasePrice: (item: OutletBarang) => number;
}) {
  const [style, setStyle] =
    useState<CSSProperties>({});

  useEffect(() => {
    if (!open) {
      return;
    }

    function updatePosition() {
      const element = inputRef.current;

      if (!element) {
        return;
      }

      const rect = element.getBoundingClientRect();

      const viewportPadding = 12;

      const width = Math.min(
        rect.width,
        window.innerWidth - viewportPadding * 2
      );

      const left = Math.max(
        viewportPadding,
        Math.min(
          rect.left,
          window.innerWidth -
            width -
            viewportPadding
        )
      );

      const estimatedHeight = 320;

      const spaceBelow =
        window.innerHeight - rect.bottom;

      const openAbove =
        spaceBelow < estimatedHeight &&
        rect.top > estimatedHeight;

      setStyle({
        position: "fixed",
        left,
        width,
        top: openAbove
          ? Math.max(
              viewportPadding,
              rect.top -
                estimatedHeight -
                8
            )
          : rect.bottom + 8,
        zIndex: 9999,
      });
    }

    updatePosition();

    window.addEventListener(
      "resize",
      updatePosition
    );

    window.addEventListener(
      "scroll",
      updatePosition,
      true
    );

    return () => {
      window.removeEventListener(
        "resize",
        updatePosition
      );

      window.removeEventListener(
        "scroll",
        updatePosition,
        true
      );
    };
  }, [open, inputRef]);

  if (
    !open ||
    typeof document === "undefined"
  ) {
    return null;
  }

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-[9998]"
        onMouseDown={() => {}}
        onClick={() => {}}
      />

      <div
        ref={dropdownRef}
        style={style}
        className="max-h-80 overflow-hidden rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-1.5 shadow-[0_18px_50px_rgba(24,53,45,0.15)]"
      >
        <div className="max-h-72 overflow-y-auto">
          {filteredBarang.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-gray-400">
              Barang tidak ditemukan
            </div>
          ) : (
            filteredBarang.map((item) => {
              const displayPrice =
                getDefaultPurchasePrice(item);

              const hasLatestPrice =
                Number(item.hargaTerakhir ?? 0) > 0;

              const selected =
                selectedBarangId ===
                String(item.barang.id);

              const unit =
                item.barang.baseUnit ||
                item.barang.unit ||
                "-";

              return (
                <button
                  key={item.barang.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                  }}
                  onClick={() => onSelect(item)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-3 text-left transition ${
                    selected
                      ? "bg-[var(--erp-panel-tone-efedf0)]"
                      : "hover:bg-[var(--erp-panel-tone-f5f3f6)]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[var(--erp-arb-281d30)]">
                      {item.barang.name}
                    </div>

                    <div className="mt-1 flex flex-wrap gap-x-2 text-xs text-gray-400">
                      <span>{item.barang.code}</span>

                      <span>•</span>

                      <span>{unit}</span>

                      {item.barang.barcode && (
                        <>
                          <span>•</span>

                          <span>
                            {item.barang.barcode}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="mt-1 text-[10px] font-semibold text-emerald-700">
                      {Number(item.barang.transactionCount ?? 0).toLocaleString("id-ID")} transaksi
                      <span className="mx-1.5 text-slate-300">•</span>
                      Terakhir: {item.barang.lastTransactionAt ? new Date(item.barang.lastTransactionAt).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" }) : "Belum ada transaksi"}
                    </div>

                    {!item.terdaftarDiOutlet && (
                      <div className="mt-1">
                        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-600">
                          Belum terdaftar di outlet
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="shrink-0 text-right">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                      {hasLatestPrice
                        ? "Harga terakhir"
                        : "Harga master"}
                    </div>

                    <div className="text-sm font-bold text-[var(--erp-legacy-7a4e73)]">
                      Rp {formatRupiah(displayPrice)}
                    </div>
                  </div>

                  {selected && (
                    <Check
                      size={18}
                      className="shrink-0 text-[var(--erp-legacy-7a4e73)]"
                    />
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </>,
    document.body
  );
}

export default function PurchaseOutletNewPage() {
  const router = useRouter();

  const [me, setMe] =
    useState<Me | null>(null);

  const [outlets, setOutlets] =
    useState<Outlet[]>([]);

  const [suppliers, setSuppliers] =
    useState<Supplier[]>([]);

  const [outletBarang, setOutletBarang] =
    useState<OutletBarang[]>([]);

  const [outletId, setOutletId] =
    useState("");

  const [supplierId, setSupplierId] =
    useState("");

  const [paymentMethod, setPaymentMethod] =
    useState("");

  const [purchaseDate, setPurchaseDate] =
    useState(getTodayLocalDate());

  const [remarks, setRemarks] =
    useState("");

  const [supplierSearch, setSupplierSearch] =
    useState("");

  const [supplierOpen, setSupplierOpen] =
    useState(false);

  const [barangSearch, setBarangSearch] =
    useState("");

  const [barangOpen, setBarangOpen] =
    useState(false);

  const barangInputRef =
    useRef<HTMLInputElement | null>(null);

  const barangDropdownRef =
    useRef<HTMLDivElement | null>(null);

  const [selectedBarangId, setSelectedBarangId] =
    useState("");

  const [qty, setQty] =
    useState("1");

  const [price, setPrice] =
    useState("");

  const [items, setItems] =
    useState<PurchaseItem[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [loadingBarang, setLoadingBarang] =
    useState(false);

  const [saving, setSaving] =
    useState(false);

  const isAdminPusat =
    me?.role === "ADMIN";

  const isPurchasing =
    me?.role === "PURCHASING";

  const isOutletAdmin =
    me?.role === "OUTLET_ADMIN";

  const canChooseOutlet =
    isAdminPusat ||
    isPurchasing;

  useEffect(() => {
    loadMaster();
  }, []);

  useEffect(() => {
    if (!barangOpen) {
      return;
    }

    function handleOutside(event: MouseEvent) {
      const target =
        event.target as Node;

      const insideInput =
        barangInputRef.current?.contains(
          target
        );

      const insideDropdown =
        barangDropdownRef.current?.contains(
          target
        );

      if (
        !insideInput &&
        !insideDropdown
      ) {
        setBarangOpen(false);
      }
    }

    document.addEventListener(
      "mousedown",
      handleOutside
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        handleOutside
      );
    };
  }, [barangOpen]);

  async function loadMaster() {
    try {
      setLoading(true);

      const [
        meRes,
        supplierRes,
      ] = await Promise.all([
        fetch("/api/me", {
          cache: "no-store",
        }),

        fetch("/api/master/supplier", {
          cache: "no-store",
        }),
      ]);

      let meJson: any = null;
      let supplierJson: any = null;

      try {
        meJson = await meRes.json();
      } catch {
        meJson = null;
      }

      try {
        supplierJson =
          await supplierRes.json();
      } catch {
        supplierJson = null;
      }

      let currentUser: Me | null =
        null;

      if (
        meJson?.success &&
        meJson?.data
      ) {
        currentUser = meJson.data;
      } else if (meJson?.data) {
        currentUser = meJson.data;
      } else if (meJson?.user) {
        currentUser = meJson.user;
      }

      if (!currentUser) {
        alert(
          "Data user tidak ditemukan"
        );

        router.push("/outlet/purchase");

        return;
      }

      setMe(currentUser);

      const allowedRoles = [
        "ADMIN",
        "PURCHASING",
        "OUTLET_ADMIN",
      ];

      if (
        !allowedRoles.includes(
          currentUser.role
        )
      ) {
        alert(
          "Anda tidak memiliki akses membuat Purchase Outlet"
        );

        router.push("/outlet/purchase");

        return;
      }

      if (supplierJson?.success) {
        setSuppliers(
          supplierJson.data || []
        );
      }

      if (
        currentUser.role === "ADMIN" ||
        currentUser.role === "PURCHASING"
      ) {
        const outletRes =
          await fetch("/api/outlet", {
            cache: "no-store",
          });

        let outletJson: any = null;

        try {
          outletJson =
            await outletRes.json();
        } catch {
          outletJson = null;
        }

        if (outletJson?.success) {
          setOutlets(
            outletJson.data || []
          );
        } else {
          setOutlets([]);

          alert(
            outletJson?.message ||
              "Gagal mengambil data outlet"
          );
        }

        setOutletId("");
      } else if (
        currentUser.role ===
        "OUTLET_ADMIN"
      ) {
        if (!currentUser.outletId) {
          alert(
            "User Anda belum terhubung ke outlet."
          );

          router.push(
            "/outlet/purchase"
          );

          return;
        }

        setOutletId(
          String(
            currentUser.outletId
          )
        );
      }
    } catch (error) {
      console.error(
        "LOAD MASTER OUTLET PURCHASE ERROR:",
        error
      );

      alert(
        "Gagal mengambil data master"
      );
    } finally {
      setLoading(false);
    }
  }

  const filteredSuppliers =
    useMemo(() => {
      const keyword =
        supplierSearch
          .toLowerCase()
          .trim();

      if (!keyword) {
        return suppliers.slice(0, 50);
      }

      return suppliers
        .filter((supplier) => {
          return (
            supplier.code
              ?.toLowerCase()
              .includes(keyword) ||
            supplier.name
              ?.toLowerCase()
              .includes(keyword)
          );
        })
        .slice(0, 50);
    }, [
      suppliers,
      supplierSearch,
    ]);

  const selectedSupplier =
    useMemo(() => {
      return suppliers.find(
        (supplier) =>
          supplier.id ===
          Number(supplierId)
      );
    }, [
      suppliers,
      supplierId,
    ]);

  function handleSelectSupplier(
    supplier: Supplier
  ) {
    setSupplierId(
      String(supplier.id)
    );

    setSupplierSearch(
      `${supplier.code} - ${supplier.name}`
    );

    setSupplierOpen(false);
  }

  function clearSupplier() {
    setSupplierId("");
    setSupplierSearch("");
    setSupplierOpen(false);
  }

  useEffect(() => {
    if (!outletId) {
      setOutletBarang([]);
      setSelectedBarangId("");
      setBarangSearch("");
      setBarangOpen(false);
      setPrice("");
      setItems([]);

      return;
    }

    loadOutletBarang(outletId);
  }, [outletId]);

  /*
   * ============================================================
   * LOAD BARANG OUTLET
   *
   * FIX:
   * Endpoint /api/outlet/master-barang sekarang mengembalikan
   * katalog Barang Central, bukan hanya record OutletBarang.
   *
   * Response bisa:
   *
   * {
   *   success: true,
   *   data: [...]
   * }
   *
   * atau:
   *
   * {
   *   success: true,
   *   data: {
   *     items: [...]
   *   }
   * }
   *
   * Kita normalisasi keduanya.
   *
   * Jangan filter dengan item.aktif karena field tersebut
   * sudah tidak menjadi field utama response.
   * ============================================================
   */
  async function loadOutletBarang(
    selectedOutletId: string
  ) {
    try {
      setLoadingBarang(true);

      const params =
        new URLSearchParams();

      params.set(
        "outletId",
        selectedOutletId
      );

      const res =
        await fetch(
          `/api/outlet/master-barang?usedOnly=1&${params.toString()}`,
          {
            cache: "no-store",
          }
        );

      let json: any = null;

      try {
        json = await res.json();
      } catch {
        json = null;
      }

      if (!res.ok || !json?.success) {
        setOutletBarang([]);

        alert(
          json?.message ||
            "Gagal mengambil barang outlet"
        );

        return;
      }

      /*
       * Support beberapa bentuk response agar UI tidak
       * kosong hanya karena wrapper response berubah.
       */
      const rawData = Array.isArray(json.data)
        ? json.data
        : Array.isArray(json.data?.items)
          ? json.data.items
          : Array.isArray(json.items)
            ? json.items
            : [];

      /*
       * Hanya validasi bahwa object mempunyai barang.
       *
       * Barang yang belum terdaftar pada outlet TETAP
       * ditampilkan karena API sekarang memang berfungsi
       * sebagai katalog Barang Central.
       *
       * Jangan lagi:
       *
       * .filter(item => item.aktif === true)
       */
      const normalizedBarang: OutletBarang[] =
        rawData
          .filter(
            (item: any) =>
              item &&
              item.barang &&
              Number(item.barang.id) > 0
          )
          .map((item: any) => {
            const barang =
              item.barang;

            /*
             * Cari mapping outlet jika response tidak
             * mengirim field harga/hargaTerakhir langsung.
             */
            const mapping =
              Array.isArray(
                item.outletMappings
              )
                ? item.outletMappings.find(
                    (mapping: any) =>
                      Number(
                        mapping?.outletId
                      ) ===
                      Number(
                        selectedOutletId
                      )
                  )
                : null;

            const outletStock =
              Array.isArray(
                item.outletStocks
              )
                ? item.outletStocks.find(
                    (stock: any) =>
                      Number(
                        stock?.outletId
                      ) ===
                      Number(
                        selectedOutletId
                      )
                  )
                : null;

            return {
              ...item,

              barang: {
                ...barang,

                /*
                 * Pastikan unit selalu tersedia.
                 */
                unit:
                  barang.unit ||
                  barang.baseUnit ||
                  "-",
              },

              outletBarangId:
                item.outletBarangId ??
                item.id ??
                null,

              harga:
                item.harga ??
                mapping?.harga ??
                null,

              stock:
                item.stock ??
                outletStock?.qty ??
                outletStock?.stock ??
                0,

              terdaftarDiOutlet:
                item.terdaftarDiOutlet ??
                Boolean(
                  item.outletBarangId
                ),

              aktifDiOutlet:
                item.aktifDiOutlet ??
                item.aktif ??
                Boolean(
                  item.outletBarangId
                ),

              outlet:
                item.outlet ??
                mapping?.outlet ??
                null,
            };
          });

      setOutletBarang(
        normalizedBarang
      );

      setSelectedBarangId("");
      setBarangSearch("");
      setBarangOpen(false);
      setPrice("");
      setItems([]);
    } catch (error) {
      console.error(
        "LOAD OUTLET BARANG ERROR:",
        error
      );

      setOutletBarang([]);

      alert(
        "Gagal mengambil master barang outlet"
      );
    } finally {
      setLoadingBarang(false);
    }
  }

  const filteredBarang =
    useMemo(() => {
      const keyword =
        barangSearch
          .toLowerCase()
          .trim();

      if (!keyword) {
        return outletBarang.slice(
          0,
          100
        );
      }

      return outletBarang
        .filter((item) => {
          const barang =
            item.barang;

          return (
            barang.code
              ?.toLowerCase()
              .includes(keyword) ||
            barang.name
              ?.toLowerCase()
              .includes(keyword) ||
            barang.barcode
              ?.toLowerCase()
              .includes(keyword)
          );
        })
        .slice(0, 100);
    }, [
      outletBarang,
      barangSearch,
    ]);

  const selectedOutletBarang =
    useMemo(() => {
      return outletBarang.find(
        (item) =>
          item.barang.id ===
          Number(selectedBarangId)
      );
    }, [
      outletBarang,
      selectedBarangId,
    ]);

  function getDefaultPurchasePrice(item: OutletBarang): number {
    // API mengirim hargaTerakhir sebagai harga efektif; histori receipt diprioritaskan.
    const candidates = [item.hargaReceiptTerakhir, item.hargaTerakhir,
      item.harga, item.barang.purchasePrice];
    for (const candidate of candidates) {
      const value = Number(candidate ?? 0);
      if (Number.isFinite(value) && value > 0) return value;
    }
    return 0;
  }

  function handleSelectBarang(
    item: OutletBarang
  ) {
    setSelectedBarangId(
      String(item.barang.id)
    );

    setBarangSearch(
      `${item.barang.code} - ${item.barang.name}`
    );

    const hargaDefault =
      getDefaultPurchasePrice(item);

    setPrice(
      hargaDefault > 0
        ? String(hargaDefault)
        : ""
    );

    setBarangOpen(false);
  }

  function clearBarang() {
    setSelectedBarangId("");
    setBarangSearch("");
    setPrice("");
    setBarangOpen(false);
  }

  function addItem() {
    if (!outletId) {
      alert("Outlet belum ditentukan");
      return;
    }

    if (!selectedBarangId) {
      alert(
        "Pilih barang terlebih dahulu"
      );
      return;
    }

    const selected =
      outletBarang.find(
        (item) =>
          item.barang.id ===
          Number(selectedBarangId)
      );

    if (!selected) {
      alert(
        "Barang tidak ditemukan di katalog"
      );
      return;
    }

    const itemQty =
      Number(qty);

    const itemPrice =
      Number(price);

    if (
      !Number.isFinite(itemQty) ||
      itemQty <= 0
    ) {
      alert(
        "Qty harus lebih dari 0"
      );
      return;
    }

    if (
      !Number.isFinite(itemPrice) ||
      itemPrice <= 0
    ) {
      alert(
        "Harga harus lebih dari 0"
      );
      return;
    }

    const existingIndex =
      items.findIndex(
        (item) =>
          item.barangId ===
          selected.barang.id
      );

    if (existingIndex >= 0) {
      const updated = [...items];

      const newQty =
        updated[existingIndex].qty +
        itemQty;

      updated[existingIndex] = {
        ...updated[existingIndex],
        qty: newQty,
        price: itemPrice,
        subtotal:
          newQty * itemPrice,
      };

      setItems(updated);
    } else {
      setItems([
        ...items,
        {
          barangId:
            selected.barang.id,
          barang:
            selected.barang,
          qty: itemQty,
          price: itemPrice,
          subtotal:
            itemQty * itemPrice,
          hargaTerakhir:
            Number(
              selected.hargaTerakhir ?? 0
            ) || null,
        },
      ]);
    }

    clearBarang();
    setQty("1");
  }

  function updateQty(
    barangId: number,
    value: string
  ) {
    const newQty =
      Number(value);

    setItems((current) =>
      current.map((item) => {
        if (
          item.barangId !==
          barangId
        ) {
          return item;
        }

        return {
          ...item,
          qty: newQty,
          subtotal:
            newQty *
            item.price,
        };
      })
    );
  }

  function updatePrice(
    barangId: number,
    value: string
  ) {
    const newPrice =
      Number(value);

    setItems((current) =>
      current.map((item) => {
        if (
          item.barangId !==
          barangId
        ) {
          return item;
        }

        return {
          ...item,
          price: newPrice,
          subtotal:
            item.qty *
            newPrice,
        };
      })
    );
  }

  function removeItem(
    barangId: number
  ) {
    setItems((current) =>
      current.filter(
        (item) =>
          item.barangId !==
          barangId
      )
    );
  }

  const priceChange =
    useMemo(() => {
      if (!selectedOutletBarang) {
        return null;
      }

      const previous =
        Number(
          selectedOutletBarang.hargaTerakhir ??
            0
        );

      const current =
        Number(price || 0);

      if (
        previous <= 0 ||
        current <= 0 ||
        previous === current
      ) {
        return null;
      }

      return {
        previous,
        current,
        difference:
          current - previous,
        percentage:
          ((current - previous) /
            previous) *
          100,
      };
    }, [
      selectedOutletBarang,
      price,
    ]);

  const total =
    useMemo(() => {
      return items.reduce(
        (sum, item) =>
          sum +
          Number(item.qty) *
            Number(item.price),
        0
      );
    }, [items]);

  const priceChangeSummary =
    useMemo(() => {
      let increase = 0;
      let decrease = 0;

      items.forEach((item) => {
        const latest =
          Number(
            item.hargaTerakhir ?? 0
          );

        const current =
          Number(item.price);

        if (
          latest <= 0 ||
          current <= 0 ||
          latest === current
        ) {
          return;
        }

        if (current > latest) {
          increase += 1;
        } else {
          decrease += 1;
        }
      });

      return {
        increase,
        decrease,
        total:
          increase + decrease,
      };
    }, [items]);

  async function handleSubmit(
    e: React.FormEvent
  ) {
    e.preventDefault();

    if (!outletId) {
      alert(
        canChooseOutlet
          ? "Outlet wajib dipilih"
          : "Outlet user belum ditentukan"
      );
      return;
    }

    if (
      isOutletAdmin &&
      me?.outletId &&
      Number(outletId) !==
        Number(me.outletId)
    ) {
      alert(
        "Outlet Purchase Order tidak sesuai dengan outlet user"
      );
      return;
    }

    if (!purchaseDate) {
      alert(
        "Tanggal Purchase Order wajib diisi"
      );
      return;
    }

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(
        purchaseDate
      )
    ) {
      alert(
        "Format tanggal Purchase Order tidak valid"
      );
      return;
    }

    const parsedDate =
      new Date(
        `${purchaseDate}T00:00:00`
      );

    if (
      Number.isNaN(
        parsedDate.getTime()
      )
    ) {
      alert(
        "Tanggal Purchase Order tidak valid"
      );
      return;
    }

    if (!supplierId) {
      alert("Supplier wajib dipilih");
      return;
    }

    if (!paymentMethod) {
      alert(
        "Metode pembayaran wajib dipilih"
      );
      return;
    }

    if (
      !PAYMENT_METHODS.includes(
        paymentMethod as
          (typeof PAYMENT_METHODS)[number]
      )
    ) {
      alert(
        "Metode pembayaran tidak valid"
      );
      return;
    }

    if (items.length === 0) {
      alert(
        "Minimal tambahkan 1 barang"
      );
      return;
    }

    const invalidItem =
      items.find(
        (item) =>
          !Number.isFinite(
            Number(item.qty)
          ) ||
          Number(item.qty) <= 0 ||
          !Number.isFinite(
            Number(item.price)
          ) ||
          Number(item.price) <= 0
      );

    if (invalidItem) {
      alert(
        "Qty dan harga semua barang harus valid"
      );
      return;
    }

    const changedPriceItems =
      items.filter((item) => {
        const latest =
          Number(
            item.hargaTerakhir ?? 0
          );

        const current =
          Number(item.price);

        return (
          latest > 0 &&
          current > 0 &&
          latest !== current
        );
      });

    if (
      changedPriceItems.length > 0
    ) {
      const details =
        changedPriceItems
          .map((item) => {
            const latest =
              Number(
                item.hargaTerakhir ?? 0
              );

            const current =
              Number(item.price);

            const diff =
              current - latest;

            return `• ${item.barang.name}: ${
              diff > 0
                ? "NAIK"
                : "TURUN"
            } Rp ${formatRupiah(
              Math.abs(diff)
            )}`;
          })
          .join("\n");

      const confirmed =
        confirm(
          `Terdapat ${changedPriceItems.length} barang dengan perubahan harga dari histori pembelian terakhir.\n\n${details}\n\nLanjutkan menyimpan Purchase Order?`
        );

      if (!confirmed) {
        return;
      }
    }

    const ok =
      confirm(
        `Simpan Purchase Order Outlet dengan tanggal ${parsedDate.toLocaleDateString(
          "id-ID",
          {
            day: "2-digit",
            month: "long",
            year: "numeric",
          }
        )}?`
      );

    if (!ok) {
      return;
    }

    try {
      setSaving(true);

      const res =
        await fetch(
          "/api/outlet/purchase",
          {
            method: "POST",
            headers: {
              "Content-Type":
                "application/json",
            },
            body: JSON.stringify({
              outletId:
                Number(outletId),
              supplierId:
                Number(supplierId),
              purchaseDate,
              paymentMethod,
              remarks:
                remarks.trim() ||
                null,
              items:
                items.map(
                  (item) => ({
                    barangId:
                      item.barangId,
                    qty:
                      Number(
                        item.qty
                      ),
                    price:
                      Number(
                        item.price
                      ),
                  })
                ),
            }),
          }
        );

      let json: any = null;

      try {
        json =
          await res.json();
      } catch {
        json = null;
      }

      if (
        !res.ok ||
        !json?.success
      ) {
        alert(
          json?.message ||
            "Gagal membuat Purchase Order Outlet"
        );
        return;
      }

      alert(
        "Purchase Order Outlet berhasil dibuat"
      );

      router.push(
        "/outlet/purchase"
      );

      router.refresh();
    } catch (error) {
      console.error(
        "CREATE OUTLET PURCHASE ERROR:",
        error
      );

      alert(
        "Terjadi kesalahan saat membuat Purchase Order Outlet"
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--erp-panel-tone-f7f6f7)]">
        <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8">
          <div className="animate-pulse space-y-6">
            <div className="h-28 rounded-[28px] bg-card shadow-sm" />

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_350px]">
              <div className="space-y-6">
                <div className="h-80 rounded-[26px] bg-card shadow-sm" />
                <div className="h-72 rounded-[26px] bg-card shadow-sm" />
                <div className="h-96 rounded-[26px] bg-card shadow-sm" />
              </div>

              <div className="h-[500px] rounded-[26px] bg-card shadow-sm" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--erp-panel-tone-f7f6f7)] text-[var(--erp-arb-281d30)]">
      <div className="mx-auto max-w-[1500px] px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
        <header className="mb-6 overflow-hidden rounded-[28px] border border-[var(--erp-tone-e3e0e6)] bg-card shadow-[0_12px_40px_rgba(24,53,45,0.06)]">
          <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4">
              <button
                type="button"
                onClick={() =>
                  router.push(
                    "/outlet/purchase"
                  )
                }
                className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-[#FBFBFB] text-gray-600 transition hover:bg-[var(--erp-panel-tone-f3f2f4)] hover:text-[var(--erp-arb-281d30)]"
              >
                <ArrowLeft size={19} />
              </button>

              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--erp-tone-7a4e73)] text-white shadow-lg shadow-[var(--erp-legacy-7a4e73)]/20">
                <Receipt size={22} />
              </div>

              <div>
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[var(--erp-panel-tone-efedf0)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--erp-legacy-7a4e73)]">
                    Purchase Workspace
                  </span>

                  <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-amber-700">
                    Draft
                  </span>
                </div>

                <h1 className="text-2xl font-black tracking-tight text-[var(--erp-arb-281d30)] sm:text-3xl">
                  Purchase Outlet Baru
                </h1>

                <p className="mt-1 text-sm text-gray-500">
                  Buat Purchase Order untuk kebutuhan operasional outlet.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex">
              <div className="min-w-[105px] rounded-2xl border border-[var(--erp-tone-e9e7ea)] bg-[#FBFBFB] px-4 py-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  Items
                </p>

                <p className="mt-0.5 text-lg font-black text-[var(--erp-arb-281d30)]">
                  {items.length}
                </p>
              </div>

              <div className="min-w-[145px] rounded-2xl border border-[var(--erp-tone-e9e7ea)] bg-[#FBFBFB] px-4 py-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  Total
                </p>

                <p className="mt-0.5 text-lg font-black text-[var(--erp-arb-281d30)]">
                  Rp {formatRupiah(total)}
                </p>
              </div>
            </div>
          </div>
        </header>

        <form onSubmit={handleSubmit}>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_350px]">
            <main className="min-w-0 space-y-6">
              <section className="overflow-visible rounded-[26px] border border-[var(--erp-tone-e3e0e6)] bg-card shadow-[0_8px_30px_rgba(24,53,45,0.045)]">
                <div className="border-b border-[var(--erp-tone-ebe9ed)] px-5 py-5 sm:px-6">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                      <FileText size={19} />
                    </div>

                    <div>
                      <h2 className="font-bold text-[var(--erp-arb-281d30)]">
                        Informasi Purchase Order
                      </h2>

                      <p className="text-xs text-gray-500">
                        Atur tujuan pembelian dan informasi transaksi.
                      </p>
                    </div>
                  </div>
                </div>

                <div
                  className={`grid grid-cols-1 gap-5 p-5 sm:p-6 ${
                    canChooseOutlet
                      ? "md:grid-cols-2"
                      : "md:grid-cols-1"
                  }`}
                >
                  <Field
                    label="Tanggal Purchase Order"
                    required
                  >
                    <div className="relative">
                      <CalendarDays
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                        size={17}
                      />

                      <input
                        type="date"
                        value={purchaseDate}
                        onChange={(e) =>
                          setPurchaseDate(
                            e.target.value
                          )
                        }
                        required
                        className={inputClass(
                          "pl-10"
                        )}
                      />
                    </div>

                    <Hint>
                      Tanggal resmi Purchase Order.
                    </Hint>
                  </Field>

                  {canChooseOutlet && (
                    <Field
                      label="Outlet"
                      required
                    >
                      <div className="relative">
                        <Store
                          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                          size={17}
                        />

                        <select
                          value={outletId}
                          onChange={(e) =>
                            setOutletId(
                              e.target.value
                            )
                          }
                          className={inputClass(
                            "pl-10"
                          )}
                        >
                          <option value="">
                            Pilih Outlet
                          </option>

                          {outlets.map(
                            (outlet) => (
                              <option
                                key={
                                  outlet.id
                                }
                                value={
                                  outlet.id
                                }
                              >
                                {
                                  outlet.code
                                }{" "}
                                -{" "}
                                {
                                  outlet.name
                                }
                              </option>
                            )
                          )}
                        </select>
                      </div>

                      {isPurchasing && (
                        <Hint>
                          Purchasing dapat membuat Purchase Order untuk outlet mana pun.
                        </Hint>
                      )}
                    </Field>
                  )}

                  <Field
                    label="Supplier"
                    required
                  >
                    <div className="relative">
                      <Search
                        className="absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-gray-400"
                        size={17}
                      />

                      <input
                        type="text"
                        value={supplierSearch}
                        onFocus={() =>
                          setSupplierOpen(
                            true
                          )
                        }
                        onChange={(e) => {
                          setSupplierSearch(
                            e.target.value
                          );

                          setSupplierId("");

                          setSupplierOpen(
                            true
                          );
                        }}
                        placeholder="Cari kode atau nama supplier..."
                        className={inputClass(
                          "pl-10 pr-20"
                        )}
                      />

                      {supplierSearch && (
                        <button
                          type="button"
                          onClick={
                            clearSupplier
                          }
                          className="absolute right-9 top-1/2 -translate-y-1/2 text-gray-400 transition hover:text-gray-700"
                        >
                          <X size={15} />
                        </button>
                      )}

                      <ChevronDown
                        size={17}
                        className={`absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 transition ${
                          supplierOpen
                            ? "rotate-180"
                            : ""
                        }`}
                      />
                    </div>

                    {supplierOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-20"
                          onClick={() =>
                            setSupplierOpen(
                              false
                            )
                          }
                        />

                        <div className="absolute left-0 right-0 top-full z-30 mt-2 max-h-72 overflow-y-auto rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-1.5 shadow-[0_18px_50px_rgba(24,53,45,0.15)]">
                          {filteredSuppliers.length ===
                          0 ? (
                            <div className="px-4 py-8 text-center text-sm text-gray-400">
                              Supplier tidak ditemukan
                            </div>
                          ) : (
                            filteredSuppliers.map(
                              (supplier) => (
                                <button
                                  key={
                                    supplier.id
                                  }
                                  type="button"
                                  onClick={() =>
                                    handleSelectSupplier(
                                      supplier
                                    )
                                  }
                                  className="flex w-full items-center justify-between rounded-xl px-3 py-3 text-left transition hover:bg-[var(--erp-panel-tone-f5f3f6)]"
                                >
                                  <div>
                                    <div className="font-semibold text-[var(--erp-arb-281d30)]">
                                      {
                                        supplier.name
                                      }
                                    </div>

                                    <div className="mt-0.5 text-xs text-gray-400">
                                      {
                                        supplier.code
                                      }
                                    </div>
                                  </div>

                                  {supplierId ===
                                    String(
                                      supplier.id
                                    ) && (
                                    <Check
                                      size={18}
                                      className="text-[var(--erp-legacy-7a4e73)]"
                                    />
                                  )}
                                </button>
                              )
                            )
                          )}
                        </div>
                      </>
                    )}

                    {selectedSupplier && (
                      <Hint>
                        Supplier dipilih:{" "}
                        {
                          selectedSupplier.code
                        }{" "}
                        —{" "}
                        {
                          selectedSupplier.name
                        }
                      </Hint>
                    )}
                  </Field>

                  <Field
                    label="Metode Pembayaran"
                    required
                  >
                    <div className="relative">
                      <CreditCard
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                        size={17}
                      />

                      <select
                        value={
                          paymentMethod
                        }
                        onChange={(e) =>
                          setPaymentMethod(
                            e.target.value
                          )
                        }
                        className={inputClass(
                          "pl-10"
                        )}
                      >
                        <option value="">
                          Pilih Metode Pembayaran
                        </option>

                        {PAYMENT_METHODS.map(
                          (method) => (
                            <option
                              key={method}
                              value={method}
                            >
                              {method}
                            </option>
                          )
                        )}
                      </select>
                    </div>

                    <Hint>
                      Digunakan pada proses pembayaran setelah PO disetujui.
                    </Hint>
                  </Field>

                  <div className="md:col-span-2">
                    <Field label="Keterangan">
                      <textarea
                        value={remarks}
                        onChange={(e) =>
                          setRemarks(
                            e.target.value
                          )
                        }
                        rows={3}
                        placeholder="Tambahkan catatan atau kebutuhan khusus..."
                        className={`${inputClass()} resize-none`}
                      />
                    </Field>
                  </div>
                </div>
              </section>

              <ChatItemAnalyzer
                key={String(outletId)}
                products={outletBarang.map(item => item.barang)}
                disabled={!outletId || loadingBarang || saving}
                getPrice={(id) => {
                  const selected = outletBarang.find(x => Number(x.barang.id) === id);
                  return selected ? getDefaultPurchasePrice(selected) : 0;
                }}
                onAdd={(rows) => {
                  const additions: PurchaseItem[] = [];
                  const ids = new Set(items.map(i => Number(i.barangId)));
                  for (const row of rows) {
                    const selected = outletBarang.find(x => Number(x.barang.id) === row.id);
                    if (!selected || !Number.isFinite(row.qty) || row.qty <= 0) return "Barang atau qty tidak valid.";
                    if (ids.has(row.id)) return `${selected.barang.name} sudah ada atau terpilih dua kali. Periksa detail PO.`;
                    const price = Number(row.price ?? getDefaultPurchasePrice(selected));
                    if (!Number.isFinite(price) || price <= 0) return `Harga ${selected.barang.name} belum tersedia. Tambahkan melalui form barang manual dan isi harga.`;
                    ids.add(row.id);
                    additions.push({ barangId: selected.barang.id, barang: selected.barang,
                      qty: row.qty, price, subtotal: row.qty * price,
                      hargaTerakhir: Number(selected.hargaTerakhir ?? 0) || null });
                  }
                  setItems(current => [...current, ...additions]);
                  return undefined;
                }}
              />

              <section className="overflow-visible rounded-[26px] border border-[var(--erp-tone-e3e0e6)] bg-card shadow-[0_8px_30px_rgba(24,53,45,0.045)]">
                <div className="border-b border-[var(--erp-tone-ebe9ed)] px-5 py-5 sm:px-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                        <Package size={19} />
                      </div>

                      <div>
                        <h2 className="font-bold">
                          Tambah Barang
                        </h2>

                        <p className="text-xs text-gray-500">
                          Pilih barang dari katalog Master Barang Pusat.
                        </p>
                      </div>
                    </div>

                    {outletId &&
                      !loadingBarang && (
                        <span className="rounded-full bg-[var(--erp-panel-tone-f4f2f5)] px-3 py-1.5 text-xs font-semibold text-[var(--erp-legacy-7a4e73)]">
                          {outletBarang.length}{" "}
                          barang tersedia
                        </span>
                      )}
                  </div>
                </div>

                <div className="p-5 sm:p-6">
                  {!outletId ? (
                    <EmptyState
                      icon={<Store size={27} />}
                      title="Pilih outlet terlebih dahulu"
                      text="Daftar barang akan muncul setelah outlet dipilih."
                    />
                  ) : loadingBarang ? (
                    <div className="flex items-center justify-center gap-3 rounded-2xl border border-[var(--erp-tone-e9e7ea)] bg-[#FBFBFB] py-12 text-sm text-gray-500">
                      <RefreshCw
                        size={19}
                        className="animate-spin text-[var(--erp-legacy-7a4e73)]"
                      />
                      Memuat barang outlet...
                    </div>
                  ) : outletBarang.length === 0 ? (
                    <EmptyState
                      icon={<Package size={27} />}
                      title="Belum ada barang di Master Barang Pusat"
                      text="Pastikan barang sudah tersedia di Master Barang Pusat."
                    />
                  ) : (
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                      <div className="relative lg:col-span-5">
                        <Field label="Barang">
                          <div className="relative">
                            <Search
                              className="absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-gray-400"
                              size={17}
                            />

                            <input
                              ref={
                                barangInputRef
                              }
                              type="text"
                              value={
                                barangSearch
                              }
                              onFocus={() =>
                                setBarangOpen(
                                  true
                                )
                              }
                              onChange={(e) => {
                                setBarangSearch(
                                  e.target.value
                                );

                                setSelectedBarangId(
                                  ""
                                );

                                setPrice("");

                                setBarangOpen(
                                  true
                                );
                              }}
                              placeholder="Kode / nama / barcode..."
                              className={inputClass(
                                "pl-10 pr-10"
                              )}
                            />

                            <ChevronDown
                              size={17}
                              className={`absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 transition ${
                                barangOpen
                                  ? "rotate-180"
                                  : ""
                              }`}
                            />
                          </div>

                          <BarangDropdown
                            open={
                              barangOpen
                            }
                            inputRef={
                              barangInputRef
                            }
                            dropdownRef={
                              barangDropdownRef
                            }
                            filteredBarang={
                              filteredBarang
                            }
                            selectedBarangId={
                              selectedBarangId
                            }
                            onSelect={
                              handleSelectBarang
                            }
                            getDefaultPurchasePrice={
                              getDefaultPurchasePrice
                            }
                          />
                        </Field>
                      </div>

                      <Field
                        label="Qty"
                        className="lg:col-span-2"
                      >
                        <input
                          type="number"
                          min="0.01"
                          step="any"
                          value={qty}
                          onChange={(e) =>
                            setQty(
                              e.target.value
                            )
                          }
                          className={`${inputClass()} text-right`}
                        />
                      </Field>

                      <Field
                        label="Harga"
                        className="lg:col-span-5"
                      >
                        <div className="relative">
                          <CircleDollarSign
                            size={16}
                            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                          />

                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={price}
                            onChange={(e) =>
                              setPrice(
                                e.target.value
                              )
                            }
                            placeholder="0"
                            className={`${inputClass(
                              "pl-10"
                            )} text-right`}
                          />
                        </div>

                        {selectedOutletBarang && (
                          <div className="mt-2 rounded-xl bg-[var(--erp-panel-tone-f8f7f9)] px-3 py-2">
                            {Number(
                              selectedOutletBarang.hargaTerakhir ??
                                0
                            ) > 0 ? (
                              <>
                                <div className="flex items-center justify-between gap-3">
                                  <div>
                                    <p className="text-xs font-semibold text-[var(--erp-legacy-7a4e73)]">
                                      Harga terakhir
                                    </p>

                                    <p className="mt-0.5 text-sm font-black text-[var(--erp-arb-281d30)]">
                                      Rp{" "}
                                      {formatRupiah(
                                        Number(
                                          selectedOutletBarang.hargaTerakhir
                                        )
                                      )}
                                    </p>
                                  </div>

                                  <div className="text-right">
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                      Histori
                                    </p>

                                    <p className="mt-0.5 text-[11px] text-gray-500">
                                      {selectedOutletBarang.hargaTerakhirTanggal
                                        ? new Date(
                                            selectedOutletBarang.hargaTerakhirTanggal
                                          ).toLocaleDateString(
                                            "id-ID"
                                          )
                                        : "-"}
                                    </p>
                                  </div>
                                </div>

                                <p className="mt-1 text-[11px] text-gray-400">
                                  PO{" "}
                                  {selectedOutletBarang.hargaTerakhirPurchase ||
                                    "-"}
                                </p>
                              </>
                            ) : (
                              <div className="flex items-start gap-2">
                                <Info
                                  size={14}
                                  className="mt-0.5 shrink-0 text-[var(--erp-legacy-7a4e73)]"
                                />

                                <p className="text-xs leading-5 text-gray-400">
                                  Belum ada histori
                                  pembelian. Harga
                                  awal menggunakan
                                  harga master.
                                </p>
                              </div>
                            )}
                          </div>
                        )}
                      </Field>

                      {priceChange && (
                        <div className="lg:col-span-12">
                          <PriceChangeWarning
                            previousPrice={
                              priceChange.previous
                            }
                            currentPrice={
                              priceChange.current
                            }
                          />
                        </div>
                      )}

                      <div className="flex items-end lg:col-span-12">
                        <button
                          type="button"
                          onClick={addItem}
                          className="inline-flex h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-7a4e73)] px-4 text-sm font-bold text-white shadow-lg shadow-[var(--erp-legacy-7a4e73)]/15 transition hover:-translate-y-0.5 hover:bg-[var(--erp-tone-574565)]"
                        >
                          <Plus size={17} />
                          Tambah
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </section>

              <section className="overflow-hidden rounded-[26px] border border-[var(--erp-tone-e3e0e6)] bg-card shadow-[0_8px_30px_rgba(24,53,45,0.045)]">
                <div className="flex flex-col gap-3 border-b border-[var(--erp-tone-ebe9ed)] px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                      <ShoppingCart size={19} />
                    </div>

                    <div>
                      <h2 className="font-bold">
                        Detail Barang
                      </h2>

                      <p className="text-xs text-gray-500">
                        {items.length}{" "}
                        barang ditambahkan ke Purchase Order.
                      </p>
                    </div>
                  </div>

                  <div className="text-left sm:text-right">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                      Total Purchase Order
                    </p>

                    <p className="text-xl font-black tracking-tight text-[var(--erp-arb-281d30)]">
                      Rp {formatRupiah(total)}
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[920px] text-sm">
                    <thead className="bg-[var(--erp-panel-tone-f9f8f9)]">
                      <tr className="border-b border-[var(--erp-tone-ebe9ed)]">
                        <th className="px-5 py-4 text-left text-[11px] font-bold uppercase tracking-wider text-[var(--erp-arb-776374)]">
                          No
                        </th>

                        <th className="px-5 py-4 text-left text-[11px] font-bold uppercase tracking-wider text-[var(--erp-arb-776374)]">
                          Barang
                        </th>

                        <th className="px-5 py-4 text-left text-[11px] font-bold uppercase tracking-wider text-[var(--erp-arb-776374)]">
                          Satuan
                        </th>

                        <th className="px-5 py-4 text-right text-[11px] font-bold uppercase tracking-wider text-[var(--erp-arb-776374)]">
                          Qty
                        </th>

                        <th className="px-5 py-4 text-right text-[11px] font-bold uppercase tracking-wider text-[var(--erp-arb-776374)]">
                          Harga
                        </th>

                        <th className="px-5 py-4 text-right text-[11px] font-bold uppercase tracking-wider text-[var(--erp-arb-776374)]">
                          Subtotal
                        </th>

                        <th className="px-5 py-4 text-center text-[11px] font-bold uppercase tracking-wider text-[var(--erp-arb-776374)]">
                          Aksi
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {items.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="px-5 py-16"
                          >
                            <EmptyState
                              icon={
                                <ShoppingCart
                                  size={27}
                                />
                              }
                              title="Belum ada barang"
                              text="Tambahkan barang menggunakan form di atas."
                              compact
                            />
                          </td>
                        </tr>
                      ) : (
                        items.map(
                          (
                            item,
                            index
                          ) => {
                            const latestPrice =
                              Number(
                                item.hargaTerakhir ??
                                  0
                              );

                            const currentPrice =
                              Number(
                                item.price
                              );

                            const hasPriceChange =
                              latestPrice >
                                0 &&
                              currentPrice >
                                0 &&
                              latestPrice !==
                                currentPrice;

                            const isItemPriceIncrease =
                              hasPriceChange &&
                              currentPrice >
                                latestPrice;

                            return (
                              <tr
                                key={
                                  item.barangId
                                }
                                className="border-b border-[var(--erp-tone-f0eef1)] transition hover:bg-[#FBFBFB]"
                              >
                                <td className="px-5 py-4 text-gray-400">
                                  {String(
                                    index + 1
                                  ).padStart(
                                    2,
                                    "0"
                                  )}
                                </td>

                                <td className="px-5 py-4">
                                  <div className="font-bold text-[var(--erp-arb-281d30)]">
                                    {
                                      item
                                        .barang
                                        .name
                                    }
                                  </div>

                                  <div className="mt-1 text-xs text-gray-400">
                                    {
                                      item
                                        .barang
                                        .code
                                    }
                                  </div>

                                  {hasPriceChange && (
                                    <div className="mt-2">
                                      <PriceChangeWarning
                                        previousPrice={
                                          latestPrice
                                        }
                                        currentPrice={
                                          currentPrice
                                        }
                                        compact
                                      />
                                    </div>
                                  )}
                                </td>

                                <td className="px-5 py-4 text-gray-600">
                                  {item.barang.baseUnit ||
                                    item.barang.unit ||
                                    "-"}
                                </td>

                                <td className="px-5 py-4">
                                  <input
                                    type="number"
                                    min="0.01"
                                    step="any"
                                    value={
                                      item.qty
                                    }
                                    onChange={(
                                      e
                                    ) =>
                                      updateQty(
                                        item.barangId,
                                        e.target
                                          .value
                                      )
                                    }
                                    className="w-24 rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card px-3 py-2 text-right text-sm outline-none transition focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                                  />
                                </td>

                                <td className="px-5 py-4">
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={
                                      item.price
                                    }
                                    onChange={(
                                      e
                                    ) =>
                                      updatePrice(
                                        item.barangId,
                                        e.target
                                          .value
                                      )
                                    }
                                    className={`w-36 rounded-xl border px-3 py-2 text-right text-sm outline-none transition focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10 ${
                                      hasPriceChange
                                        ? isItemPriceIncrease
                                          ? "border-red-300 bg-red-50 text-red-700"
                                          : "border-emerald-300 bg-emerald-50 text-emerald-700"
                                        : "border-[var(--erp-tone-ddd9e1)] bg-card"
                                    }`}
                                  />

                                  {hasPriceChange && (
                                    <div
                                      className={`mt-1.5 text-right text-[10px] font-semibold ${
                                        isItemPriceIncrease
                                          ? "text-red-600"
                                          : "text-emerald-600"
                                      }`}
                                    >
                                      {isItemPriceIncrease
                                        ? "Naik dari"
                                        : "Turun dari"}{" "}
                                      histori: Rp{" "}
                                      {formatRupiah(
                                        latestPrice
                                      )}
                                    </div>
                                  )}
                                </td>

                                <td className="px-5 py-4 text-right font-black text-[var(--erp-arb-281d30)]">
                                  Rp{" "}
                                  {formatRupiah(
                                    Number(
                                      item.qty
                                    ) *
                                      Number(
                                        item.price
                                      )
                                  )}
                                </td>

                                <td className="px-5 py-4 text-center">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      removeItem(
                                        item.barangId
                                      )
                                    }
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-500 transition hover:bg-red-100 hover:text-red-700"
                                    title="Hapus barang"
                                  >
                                    <Trash2
                                      size={16}
                                    />
                                  </button>
                                </td>
                              </tr>
                            );
                          }
                        )
                      )}
                    </tbody>

                    {items.length > 0 && (
                      <tfoot>
                        <tr className="bg-[var(--erp-panel-tone-f9f8f9)]">
                          <td
                            colSpan={5}
                            className="px-5 py-5 text-right text-sm font-bold text-[var(--erp-arb-281d30)]"
                          >
                            TOTAL
                          </td>

                          <td className="px-5 py-5 text-right text-lg font-black text-[var(--erp-arb-281d30)]">
                            Rp{" "}
                            {formatRupiah(total)}
                          </td>

                          <td />
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </section>
            </main>

            <aside className="lg:sticky lg:top-6 lg:self-start">
              <div className="overflow-hidden rounded-[26px] border border-[var(--erp-tone-e3e0e6)] bg-card shadow-[0_12px_40px_rgba(24,53,45,0.07)]">
                <div className="bg-[var(--erp-tone-281d30)] p-6 text-white">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10">
                      <Sparkles size={20} />
                    </div>

                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-white/50">
                        ORDER SUMMARY
                      </p>

                      <h2 className="font-bold">
                        Ringkasan Purchase
                      </h2>
                    </div>
                  </div>

                  <div className="mt-7">
                    <p className="text-xs text-white/50">
                      Grand Total
                    </p>

                    <p className="mt-1 break-words text-3xl font-black tracking-tight">
                      Rp {formatRupiah(total)}
                    </p>
                  </div>
                </div>

                <div className="space-y-4 p-5">
                  <SummaryRow
                    label="Jumlah barang"
                    value={`${items.length} item`}
                  />

                  <SummaryRow
                    label="Supplier"
                    value={
                      selectedSupplier?.name ||
                      "Belum dipilih"
                    }
                  />

                  <SummaryRow
                    label="Outlet"
                    value={
                      outletId
                        ? outlets.find(
                            (outlet) =>
                              outlet.id ===
                              Number(
                                outletId
                              )
                          )?.name ||
                          (isOutletAdmin
                            ? "Outlet user"
                            : "-")
                        : "Belum dipilih"
                    }
                  />

                  <SummaryRow
                    label="Pembayaran"
                    value={
                      paymentMethod ||
                      "Belum dipilih"
                    }
                  />

                  <div className="border-t border-[var(--erp-tone-ebe9ed)] pt-4">
                    <div className="flex items-end justify-between gap-4">
                      <span className="text-sm font-semibold text-gray-500">
                        Total PO
                      </span>

                      <span className="text-xl font-black text-[var(--erp-arb-281d30)]">
                        Rp {formatRupiah(total)}
                      </span>
                    </div>
                  </div>

                  {priceChangeSummary.total >
                    0 && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <AlertTriangle
                          size={15}
                          className="text-orange-500"
                        />

                        <p className="text-xs font-black uppercase tracking-wider text-[var(--erp-arb-473b50)]">
                          Perubahan Harga
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {priceChangeSummary.increase >
                          0 && (
                          <div className="rounded-2xl border border-red-200 bg-red-50 p-3">
                            <div className="flex items-center gap-2">
                              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-100 text-red-600">
                                <TrendingUp size={14} />
                              </div>

                              <div>
                                <p className="text-[9px] font-bold uppercase tracking-wider text-red-500">
                                  Naik
                                </p>

                                <p className="text-lg font-black text-red-700">
                                  {
                                    priceChangeSummary.increase
                                  }
                                </p>
                              </div>
                            </div>
                          </div>
                        )}

                        {priceChangeSummary.decrease >
                          0 && (
                          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3">
                            <div className="flex items-center gap-2">
                              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600">
                                <TrendingDown
                                  size={14}
                                />
                              </div>

                              <div>
                                <p className="text-[9px] font-bold uppercase tracking-wider text-emerald-500">
                                  Turun
                                </p>

                                <p className="text-lg font-black text-emerald-700">
                                  {
                                    priceChangeSummary.decrease
                                  }
                                </p>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      <div
                        className={`rounded-2xl border p-4 ${
                          priceChangeSummary.increase >
                          0
                            ? "border-red-200 bg-gradient-to-br from-red-50 to-orange-50"
                            : "border-emerald-200 bg-gradient-to-br from-emerald-50 to-green-50"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                              priceChangeSummary.increase >
                              0
                                ? "bg-red-100 text-red-600"
                                : "bg-emerald-100 text-emerald-600"
                            }`}
                          >
                            <AlertTriangle
                              size={17}
                            />
                          </div>

                          <div>
                            <p
                              className={`text-xs font-black ${
                                priceChangeSummary.increase >
                                0
                                  ? "text-red-800"
                                  : "text-emerald-800"
                              }`}
                            >
                              Perubahan harga terdeteksi
                            </p>

                            <p
                              className={`mt-1 text-[11px] leading-5 ${
                                priceChangeSummary.increase >
                                0
                                  ? "text-red-700/80"
                                  : "text-emerald-700/80"
                              }`}
                            >
                              {priceChangeSummary.increase >
                                0 &&
                                `${priceChangeSummary.increase} barang mengalami kenaikan harga.`}

                              {priceChangeSummary.increase >
                                0 &&
                                priceChangeSummary.decrease >
                                  0 &&
                                " "}

                              {priceChangeSummary.decrease >
                                0 &&
                                `${priceChangeSummary.decrease} barang mengalami penurunan harga.`}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="rounded-2xl bg-[var(--erp-panel-tone-f7f6f8)] p-4">
                    <div className="flex gap-3">
                      <div className="mt-0.5 text-[var(--erp-legacy-7a4e73)]">
                        <Building2 size={17} />
                      </div>

                      <div>
                        <p className="text-xs font-bold text-[var(--erp-arb-473b50)]">
                          Sebelum disimpan
                        </p>

                        <p className="mt-1 text-xs leading-5 text-gray-500">
                          Pastikan outlet, supplier,
                          harga, qty, dan metode
                          pembayaran sudah benar.
                        </p>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={
                      saving ||
                      !outletId ||
                      !supplierId ||
                      !purchaseDate ||
                      !paymentMethod ||
                      items.length === 0
                    }
                    className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--erp-tone-7a4e73)] px-5 text-sm font-bold text-white shadow-lg shadow-[var(--erp-legacy-7a4e73)]/20 transition hover:-translate-y-0.5 hover:bg-[var(--erp-tone-574565)] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {saving ? (
                      <>
                        <RefreshCw
                          size={17}
                          className="animate-spin"
                        />
                        Menyimpan...
                      </>
                    ) : (
                      <>
                        <Save size={17} />
                        Simpan Purchase Outlet
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      router.push(
                        "/outlet/purchase"
                      )
                    }
                    disabled={saving}
                    className="h-11 w-full rounded-2xl border border-[var(--erp-tone-ddd9e1)] bg-card text-sm font-bold text-gray-700 transition hover:bg-[var(--erp-panel-tone-f7f6f7)] disabled:opacity-50"
                  >
                    Batal
                  </button>
                </div>
              </div>
            </aside>
          </div>
        </form>
      </div>
    </div>
  );
}
