"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronDown,
  Clock3,
  CreditCard,
  FileClock,
  LockKeyhole,
  RefreshCw,
  Search,
  Store,
  WalletCards,
  X,
  SlidersHorizontal,
  ArrowUpRight,
  ReceiptText,
  CircleDollarSign,
  CalendarClock,
  Landmark,
  Sparkles,
  Command,
  FileDown,
} from "lucide-react";

/*
============================================================
PURCHASE PAYABLE
============================================================

SUMBER RESMI
------------------------------------------------------------
PurchasePayable adalah sumber resmi untuk:

- amount
- paidAmount
- outstanding
- status
- invoiceNumber
- invoiceDate
- dueDate

TEMPO
------------------------------------------------------------
Prioritas:

1. PurchasePayable.tempoDays dari API
2. Supplier.tempoDays
3. Selisih invoiceDate -> dueDate

ACCESS
------------------------------------------------------------
ADMIN PUSAT:
- Melihat Purchase Pusat
- Melihat Purchase Outlet
- Dapat membuka pembayaran

ADMIN OUTLET:
- Hanya melihat PurchasePayable outlet miliknya
- Tidak melihat Purchase Pusat
- Tidak melihat Outlet lain
- Tidak dapat melakukan pembayaran dari halaman ini

SECURITY
------------------------------------------------------------
Frontend hanya untuk visibility/UX.

Authorization sebenarnya tetap dilakukan
di endpoint:

GET /api/purchase-payable
============================================================
*/

/*
============================================================
TYPE
============================================================
*/

type Supplier = {
  id?: number;
  code?: string;
  name?: string;
  phone?: string | null;
  email?: string | null;
  tempoDays?: number | null;
};

type Outlet = {
  id?: number;
  code?: string;
  name?: string;
};

type Purchase = {
  paymentMethod?: string | null;
  id: number;
  number: string;
  supplierId?: number;
  purchaseDate?: string;
  status?: string;
  remarks?: string | null;
  total?: number;
  supplier?: Supplier | null;
  items?: any[];
};

type OutletPurchase = {
  id: number;
  number: string;
  supplierId?: number;
  outletId?: number;
  purchaseDate?: string;
  status?: string;
  remarks?: string | null;
  total?: number;
  supplier?: Supplier | null;
  outlet?: Outlet | null;
  items?: any[];
};

type PurchasePayable = {
  id: number;

  purchaseId?: number | null;

  outletPurchaseId?: number | null;

  supplierId?: number | null;

  outletId?: number | null;

  invoiceNumber?: string | null;

  invoiceDate?: string | null;

  dueDate?: string | null;

  tempoDays?: number | null;

  amount?: number;

  paidAmount?: number;

  outstanding?: number;

  status?: string;

  supplier?: Supplier | null;

  outlet?: Outlet | null;

  purchase?: Purchase | null;

  outletPurchase?: OutletPurchase | null;

  createdAt?: string;

  updatedAt?: string;

  [key: string]: any;
};

type PayableStatus =
  | "BELUM BAYAR"
  | "SEBAGIAN"
  | "LUNAS";

type SourceType =
  | "PUSAT"
  | "OUTLET";

type PayableRow = {
  payableId: number;

  source: SourceType;

  sourceKey: string;

  purchase: Purchase | OutletPurchase;

  supplier: Supplier | null;

  outlet: Outlet | null;

  invoiceNumber: string | null;

  invoiceDate: string | null;

  tempoBasis?: string | null;
  invoiceExchangeDate?: string | null;
  tempoDays: number | null;

  dueDate: string | null;

  paidAt: string | null;

  total: number;

  paid: number;

  remaining: number;

  status: PayableStatus;

  rawStatus: string;
};

type UserContext = {
  role: string;
  outletId: number | null;
  outlet: Outlet | null;
};

/*
============================================================
NUMBER
============================================================
*/

function toNumber(
  value: unknown,
  fallback = 0
) {
  const n = Number(value);

  return Number.isFinite(n)
    ? n
    : fallback;
}

/*
============================================================
RUPIAH
============================================================
*/

function formatRupiah(
  value: number
) {
  return new Intl.NumberFormat(
    "id-ID",
    {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }
  ).format(
    Number.isFinite(value)
      ? value
      : 0
  );
}

/*
============================================================
NUMBER
============================================================
*/

function formatNumber(
  value: number
) {
  return new Intl.NumberFormat(
    "id-ID"
  ).format(
    Number.isFinite(value)
      ? value
      : 0
  );
}

/*
============================================================
DATE
============================================================
*/

function formatDate(
  value?: string | null
) {
  if (!value) {
    return "-";
  }

  const date =
    new Date(value);

  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    return "-";
  }

  return date.toLocaleDateString(
    "id-ID",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }
  );
}

/*
============================================================
TEMPO FALLBACK
============================================================
*/

function getTempoDaysFromDates(
  invoiceDate?: string | null,
  dueDate?: string | null
) {
  if (
    !invoiceDate ||
    !dueDate
  ) {
    return null;
  }

  const invoice =
    new Date(invoiceDate);

  const due =
    new Date(dueDate);

  if (
    Number.isNaN(
      invoice.getTime()
    ) ||
    Number.isNaN(
      due.getTime()
    )
  ) {
    return null;
  }

  const diffMs =
    due.getTime() -
    invoice.getTime();

  const days =
    Math.round(
      diffMs /
        (1000 *
          60 *
          60 *
          24)
    );

  return days < 0
    ? 0
    : days;
}

/*
============================================================
TEMPO RESOLUTION
============================================================
*/

function resolveTempoDays(
  payable: PurchasePayable,
  supplier: Supplier | null
) {
  if (
    payable.tempoDays !==
      null &&
    payable.tempoDays !==
      undefined
  ) {
    const value =
      Number(
        payable.tempoDays
      );

    if (
      Number.isFinite(value)
    ) {
      return Math.max(
        0,
        value
      );
    }
  }

  if (
    supplier?.tempoDays !==
      null &&
    supplier?.tempoDays !==
      undefined
  ) {
    const value =
      Number(
        supplier.tempoDays
      );

    if (
      Number.isFinite(value)
    ) {
      return Math.max(
        0,
        value
      );
    }
  }

  return getTempoDaysFromDates(
    payable.invoiceDate,
    payable.dueDate
  );
}

/*
============================================================
TEMPO LABEL
============================================================
*/

function getFinalPaymentDate(payable: PurchasePayable): string | null {
  // Gunakan tanggal dari pembayaran yang sudah berhasil saja.
  // Pembayaran PENDING/REJECTED tidak boleh memengaruhi filter pelunasan.
  const successfulStatuses = new Set(["APPROVED", "PAID", "COMPLETED"]);
  const historyKeys = ["payments", "paymentHistory", "settlements", "paymentTransactions"];
  const successfulDates: string[] = [];
  let hasPaymentHistory = false;

  for (const key of historyKeys) {
    const history = payable[key];
    if (!Array.isArray(history)) continue;
    if (history.length > 0) hasPaymentHistory = true;

    for (const entry of history) {
      const status = String(entry?.status ?? "").trim().toUpperCase();
      if (status && !successfulStatuses.has(status)) continue;

      const value = entry?.paymentDate ?? entry?.paidAt ?? entry?.settledAt ?? entry?.date;
      if (value && !Number.isNaN(new Date(value).getTime())) {
        successfulDates.push(String(value));
      }
    }
  }

  if (successfulDates.length) {
    return successfulDates.sort(
      (a, b) => new Date(a).getTime() - new Date(b).getTime()
    ).at(-1) ?? null;
  }

  // Jika riwayat ada tetapi belum ada pembayaran berhasil, jangan gunakan
  // tanggal pembayaran dari field lama sebagai tanggal pelunasan.
  if (hasPaymentHistory) return null;

  // Fallback untuk data lama yang belum memiliki riwayat pembayaran.
  const direct = [
    payable.lastPaymentDate,
    payable.paymentDate,
    payable.paidAt,
    payable.settledAt,
    payable.fullPaidAt,
    payable.lunasAt,
  ].filter(
    (value): value is string =>
      Boolean(value) && !Number.isNaN(new Date(value as string).getTime())
  );

  return direct.sort(
    (a, b) => new Date(a).getTime() - new Date(b).getTime()
  ).at(-1) ?? null;
}

function dateInputValue(value?: string | null) {
  if (!value) return "";
  // ISO dari API sudah diawali YYYY-MM-DD. Ambil tanggal apa adanya
  // agar tidak bergeser karena konversi zona waktu browser.
  const raw = String(value);
  const isoDate = raw.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  if (isoDate) return isoDate;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatTempo(
  tempoDays: number | null
) {
  if (
    tempoDays === null ||
    !Number.isFinite(
      tempoDays
    )
  ) {
    return "-";
  }

  if (
    tempoDays <= 0
  ) {
    return "COD / Hari Ini";
  }

  return `${tempoDays} Hari`;
}

/*
============================================================
ROLE
============================================================
*/

function normalizeRole(
  value: unknown
) {
  return String(
    value ?? ""
  )
    .trim()
    .toUpperCase()
    .replace(
      /\s+/g,
      "_"
    );
}

function isOutletAdmin(
  role: string
) {
  return [
    "ADMIN_OUTLET",
    "OUTLET_ADMIN",
    "ADMINOUTLET",
    "OUTLET",
  ].includes(role);
}

function isCenterAdmin(
  role: string
) {
  return [
    "ADMIN_PUSAT",
    "PUSAT_ADMIN",
    "ADMINPUSAT",
    "SUPER_ADMIN",
    "SUPERADMIN",
    "ADMIN",
  ].includes(role);
}

/*
============================================================
STATUS
============================================================
*/

function normalizePayableStatus(
  payable: PurchasePayable,
  remaining: number,
  paid: number
): PayableStatus {
  const status =
    String(
      payable.status || ""
    )
      .trim()
      .toUpperCase();

  if (
    status === "PAID" ||
    status === "LUNAS" ||
    status === "FULLY_PAID"
  ) {
    return "LUNAS";
  }

  if (
    status === "PARTIAL" ||
    status === "SEBAGIAN" ||
    status === "PARTIALLY_PAID"
  ) {
    if (
      remaining <= 0
    ) {
      return "LUNAS";
    }

    return "SEBAGIAN";
  }

  if (
    status === "UNPAID" ||
    status === "BELUM BAYAR" ||
    status === "BELUM_BAYAR" ||
    status === "OPEN" ||
    status === "PENDING" ||
    status === "OUTSTANDING"
  ) {
    if (
      remaining <= 0
    ) {
      return "LUNAS";
    }

    if (
      paid > 0
    ) {
      return "SEBAGIAN";
    }

    return "BELUM BAYAR";
  }

  if (
    remaining <= 0
  ) {
    return "LUNAS";
  }

  if (
    paid > 0
  ) {
    return "SEBAGIAN";
  }

  return "BELUM BAYAR";
}

/*
============================================================
STATUS BADGE
============================================================
*/

function StatusBadge({
  status,
}: {
  status: PayableStatus;
}) {
  const config = {
    LUNAS: {
      icon: CheckCircle2,
      label: "PAID",
      className:
        "border-emerald-200 dark:border-emerald-900/70 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300",
    },

    SEBAGIAN: {
      icon: Clock3,
      label: "PARTIAL",
      className:
        "border-amber-200 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/35 text-amber-700 dark:text-amber-300",
    },

    "BELUM BAYAR": {
      icon: AlertCircle,
      label: "UNPAID",
      className:
        "border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/35 text-red-700 dark:text-red-300",
    },
  }[status];

  const Icon =
    config.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-extrabold tracking-wide ${config.className}`}
    >
      <Icon size={12} />
      {config.label}
    </span>
  );
}

/*
============================================================
SOURCE BADGE
============================================================
*/

function SourceBadge({
  source,
}: {
  source: SourceType;
}) {
  if (
    source === "PUSAT"
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C9D9CE] dark:border-[var(--erp-tone-44374e)] bg-[var(--erp-panel-tone-f1eff2)] dark:bg-[var(--erp-tone-291e31)] px-2.5 py-1 text-[10px] font-extrabold tracking-wide text-[#433251] dark:text-[#9BD5B5]">
        <Building2 size={12} />
        PUSAT
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F0D8B6] dark:border-[#6B512B] bg-[#FFF5E8] dark:bg-[#49391F]/55 px-2.5 py-1 text-[10px] font-extrabold tracking-wide text-[#A85B19] dark:text-[#F0BE7A]">
      <Store size={12} />
      OUTLET
    </span>
  );
}

/*
============================================================
STAT CARD
============================================================
*/

function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  tone,
  accent,
}: {
  label: string;
  value: string;
  sub: string;
  icon: any;
  tone:
    | "red"
    | "slate"
    | "emerald"
    | "amber";
  accent: string;
}) {
  const tones = {
    red:
      "bg-red-50 dark:bg-red-950/35 text-red-600 dark:text-red-300 border-red-100 dark:border-red-900/60",
    slate:
      "bg-slate-100 dark:bg-[var(--erp-tone-2c2035)] text-slate-600 dark:text-[#C1D6C9] border-slate-200 dark:border-[var(--erp-tone-44374e)]",
    emerald:
      "bg-emerald-50 dark:bg-emerald-950/35 text-emerald-600 dark:text-emerald-300 border-emerald-100 dark:border-emerald-900/60",
    amber:
      "bg-amber-50 dark:bg-amber-950/35 text-amber-600 dark:text-amber-300 border-amber-100 dark:border-amber-900/60",
  };

  return (
    <div className="group relative overflow-hidden rounded-[22px] border border-slate-200 dark:border-[var(--erp-tone-44374e)]/80 bg-card dark:bg-[var(--erp-tone-1e1624)] p-5 shadow-[0_4px_24px_rgba(15,23,42,0.045)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_16px_42px_rgba(15,23,42,0.09)]">

      <div
        className={`absolute inset-x-0 top-0 h-[3px] ${accent}`}
      />

      <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-slate-100 dark:bg-[var(--erp-tone-2c2035)]/40 dark:bg-[var(--erp-tone-291e31)]/60 blur-2xl transition group-hover:scale-150" />

      <div className="relative flex items-start justify-between gap-4">

        <div className="min-w-0">

          <div className="flex items-center gap-2">

            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-slate-400 dark:text-[#8DA99A]">
              {label}
            </p>

          </div>

          <p className="mt-2 truncate text-[23px] font-black tracking-[-0.03em] text-slate-800 dark:text-[#ECE9EE]">
            {value}
          </p>

          <p className="mt-2 text-[11px] leading-4 text-slate-500 dark:text-[#A5BEAF]">
            {sub}
          </p>

        </div>

        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${tones[tone]} shadow-sm`}
        >
          <Icon size={19} />
        </div>

      </div>
    </div>
  );
}

/*
============================================================
SUPPLIER SEARCH DROPDOWN
============================================================
*/

function SupplierSearchDropdown({
  suppliers,
  value,
  onChange,
}: {
  suppliers: Supplier[];
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] =
    useState(false);

  const [query, setQuery] =
    useState("");

  const wrapperRef =
    useRef<HTMLDivElement>(
      null
    );

  const selectedSupplier =
    suppliers.find(
      (supplier) =>
        String(
          supplier.id
        ) === value
    );

  const filteredSuppliers =
    useMemo(() => {
      const keyword =
        query
          .trim()
          .toLowerCase();

      if (!keyword) {
        return suppliers;
      }

      return suppliers.filter(
        (supplier) =>
          String(
            supplier.name ?? ""
          )
            .toLowerCase()
            .includes(
              keyword
            ) ||
          String(
            supplier.code ?? ""
          )
            .toLowerCase()
            .includes(
              keyword
            )
      );
    }, [
      suppliers,
      query,
    ]);

  useEffect(() => {
    function handleOutside(
      event: MouseEvent
    ) {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(
          event.target as Node
        )
      ) {
        setOpen(false);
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
  }, []);

  useEffect(() => {
    if (!open) {
      setQuery("");
    }
  }, [open]);

  return (
    <div
      ref={wrapperRef}
      className="relative"
    >
      <button
        type="button"
        onClick={() =>
          setOpen(
            (current) =>
              !current
          )
        }
        className={`flex h-11 w-full items-center justify-between rounded-xl border px-3.5 text-left text-sm font-semibold outline-none transition ${
          open
            ? "border-[var(--erp-tone-7a4e73)] bg-card dark:bg-[var(--erp-tone-1e1624)] ring-4 ring-[var(--erp-tone-765671)]/10"
            : "border-slate-200 dark:border-[var(--erp-tone-44374e)] bg-slate-50 dark:bg-[var(--erp-tone-221929)] hover:border-slate-300 dark:hover:border-[var(--erp-tone-73566f)] hover:bg-white dark:bg-[var(--erp-tone-1e1624)] dark:hover:bg-[var(--erp-tone-2c2135)]"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">

          <Search
            size={15}
            className="shrink-0 text-slate-400 dark:text-[#8DA99A]"
          />

          <span
            className={
              selectedSupplier
                ? "truncate text-slate-700 dark:text-[#DEDAE2]"
                : "truncate text-slate-400 dark:text-[#8DA99A]"
            }
          >
            {selectedSupplier
              ? selectedSupplier.name ||
                selectedSupplier.code ||
                `Supplier ${selectedSupplier.id}`
              : "Cari / pilih supplier..."}
          </span>

        </div>

        <div className="flex items-center gap-1">

          {selectedSupplier && (
            <span
              onClick={(event) => {
                event.stopPropagation();
                onChange("SEMUA");
                setQuery("");
              }}
              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 dark:text-[#8DA99A] hover:bg-slate-100 dark:bg-[var(--erp-tone-2c2035)] dark:hover:bg-[var(--erp-tone-2c2135)] hover:text-slate-700 dark:text-[#DEDAE2] dark:hover:text-[#ECE9EE]"
            >
              <X size={13} />
            </span>
          )}

          <ChevronDown
            size={15}
            className={`text-slate-400 dark:text-[#8DA99A] transition ${
              open
                ? "rotate-180"
                : ""
            }`}
          />

        </div>
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-2xl border border-slate-200 dark:border-[var(--erp-tone-44374e)] bg-card dark:bg-[var(--erp-tone-1e1624)] shadow-[0_18px_55px_rgba(15,23,42,0.15)]">

          <div className="border-b border-slate-100 dark:border-[var(--erp-tone-362a40)] bg-slate-50 dark:bg-[var(--erp-tone-221929)]/80 dark:bg-[var(--erp-tone-221929)]/90 p-2">

            <div className="relative">

              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#8DA99A]"
              />

              <input
                autoFocus
                type="text"
                value={query}
                onChange={(event) =>
                  setQuery(
                    event.target.value
                  )
                }
                placeholder="Ketik nama / kode supplier..."
                className="h-10 w-full rounded-xl border border-slate-200 dark:border-[var(--erp-tone-44374e)] bg-card dark:bg-[var(--erp-tone-1e1624)] pl-9 pr-3 text-sm font-medium text-slate-700 dark:text-[#DEDAE2] outline-none focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-765671)]/10"
              />

            </div>

          </div>

          <div className="max-h-[280px] overflow-y-auto p-1.5">

            <button
              type="button"
              onClick={() => {
                onChange("SEMUA");
                setOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition ${
                value === "SEMUA"
                  ? "bg-[var(--erp-tone-7a4e73)] dark:bg-[var(--erp-tone-493658)]/10 dark:bg-[var(--erp-tone-7a4e73)] dark:bg-[var(--erp-tone-493658)]/20 text-[#433251] dark:text-[#9BD5B5]"
                  : "text-slate-600 dark:text-[#C1D6C9] hover:bg-slate-50 dark:bg-[var(--erp-tone-221929)] dark:hover:bg-[var(--erp-tone-291e31)]"
              }`}
            >
              <div className="flex items-center gap-2.5">

                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--erp-tone-281d30)] text-[#E9C88F] shadow-sm">
                  <SlidersHorizontal
                    size={14}
                  />
                </div>

                <div>
                  <p className="text-xs font-bold">
                    Semua Supplier
                  </p>
                  <p className="text-[9px] text-slate-400 dark:text-[#8DA99A]">
                    Tampilkan seluruh supplier
                  </p>
                </div>

              </div>

              {value === "SEMUA" && (
                <CheckCircle2
                  size={15}
                  className="text-[#433251] dark:text-[#9BD5B5]"
                />
              )}

            </button>

            {filteredSuppliers.length ===
            0 ? (
              <div className="px-4 py-8 text-center">

                <Search
                  size={22}
                  className="mx-auto text-slate-300 dark:text-[#82697E]"
                />

                <p className="mt-2 text-xs font-bold text-slate-500 dark:text-[#A5BEAF]">
                  Supplier tidak ditemukan
                </p>

                <p className="mt-1 text-[10px] text-slate-400 dark:text-[#8DA99A]">
                  Coba nama atau kode supplier lain.
                </p>

              </div>
            ) : (
              filteredSuppliers.map(
                (supplier) => {
                  const supplierValue =
                    String(
                      supplier.id
                    );

                  const active =
                    value ===
                    supplierValue;

                  return (
                    <button
                      type="button"
                      key={`supplier-option-${supplier.id}`}
                      onClick={() => {
                        onChange(
                          supplierValue
                        );
                        setOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition ${
                        active
                          ? "bg-[var(--erp-tone-7a4e73)] dark:bg-[var(--erp-tone-493658)]/10 dark:bg-[var(--erp-tone-7a4e73)] dark:bg-[var(--erp-tone-493658)]/20"
                          : "hover:bg-slate-50 dark:bg-[var(--erp-tone-221929)] dark:hover:bg-[var(--erp-tone-291e31)]"
                      }`}
                    >

                      <div className="flex min-w-0 items-center gap-2.5">

                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            active
                              ? "bg-[var(--erp-tone-7a4e73)] dark:bg-[var(--erp-tone-493658)] text-white"
                              : "bg-slate-100 dark:bg-[var(--erp-tone-2c2035)] text-slate-500 dark:text-[#A5BEAF]"
                          }`}
                        >
                          <Landmark
                            size={14}
                          />
                        </div>

                        <div className="min-w-0">

                          <p
                            className={`truncate text-xs font-bold ${
                              active
                                ? "text-[#433251] dark:text-[#9BD5B5]"
                                : "text-slate-700 dark:text-[#DEDAE2]"
                            }`}
                          >
                            {supplier.name ||
                              supplier.code ||
                              `Supplier ${supplier.id}`}
                          </p>

                          <div className="mt-0.5 flex items-center gap-2">

                            {supplier.code && (
                              <span className="text-[9px] font-medium text-slate-400 dark:text-[#8DA99A]">
                                {supplier.code}
                              </span>
                            )}

                            {supplier.tempoDays !=
                              null && (
                              <span className="text-[9px] font-medium text-slate-400 dark:text-[#8DA99A]">
                                ·{" "}
                                {
                                  supplier.tempoDays
                                }{" "}
                                hari
                              </span>
                            )}

                          </div>

                        </div>

                      </div>

                      {active && (
                        <CheckCircle2
                          size={15}
                          className="shrink-0 text-[#433251] dark:text-[#9BD5B5]"
                        />
                      )}

                    </button>
                  );
                }
              )
            )}

          </div>

          <div className="border-t border-slate-100 dark:border-[var(--erp-tone-362a40)] bg-slate-50 dark:bg-[var(--erp-tone-221929)]/70 dark:bg-[var(--erp-tone-221929)]/85 px-3 py-2">

            <p className="text-[9px] font-medium text-slate-400 dark:text-[#8DA99A]">
              {filteredSuppliers.length} supplier tersedia
            </p>

          </div>

        </div>
      )}
    </div>
  );
}

/*
============================================================
PAGE
============================================================
*/

export default function PurchasePayablePage() {
  const searchParams = useSearchParams();
  const requestedPayableId = useMemo(() => {
    const raw = searchParams.get("payableId");
    const parsed = Number(raw);
    return raw && Number.isInteger(parsed) && parsed > 0
      ? parsed
      : null;
  }, [searchParams]);

  const [centralTermsRow, setCentralTermsRow] = useState<PayableRow | null>(null);
  const [centralBasis, setCentralBasis] = useState<"PO_DATE" | "INVOICE_EXCHANGE_DATE">("PO_DATE");
  const [centralExchange, setCentralExchange] = useState("");
  const [centralTermsError, setCentralTermsError] = useState("");
  const [savingCentralTerms, setSavingCentralTerms] = useState(false);
  const [exchangeRow, setExchangeRow] = useState<PayableRow | null>(null);
  const [exchangeDate, setExchangeDate] = useState("");
  const [exchangeError, setExchangeError] = useState("");
  const [savingExchange, setSavingExchange] = useState(false);

  const [
    payables,
    setPayables,
  ] = useState<
    PurchasePayable[]
  >([]);

  const [
    loading,
    setLoading,
  ] = useState(true);

  const [
    refreshing,
    setRefreshing,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState("");

  /*
   * FILTER
   */

  const [
    search,
    setSearch,
  ] = useState("");

  const [
    statusFilter,
    setStatusFilter,
  ] = useState<
    "SEMUA" | PayableStatus
  >("SEMUA");

  const [
    sourceFilter,
    setSourceFilter,
  ] = useState<
    "SEMUA" | SourceType
  >("SEMUA");

  const [
    supplierFilter,
    setSupplierFilter,
  ] = useState("SEMUA");

  const [paidFrom, setPaidFrom] = useState("");
  const [paidTo, setPaidTo] = useState("");
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfError, setPdfError] = useState("");

  /*
   * USER
   */

  const [
    userContext,
    setUserContext,
  ] = useState<UserContext>({
    role: "",
    outletId: null,
    outlet: null,
  });

  const [
    userLoading,
    setUserLoading,
  ] = useState(true);

  /*
   * ========================================================
   * PAYMENT MODAL
   * ========================================================
   */
  const [paymentModalRow, setPaymentModalRow] =
    useState<PayableRow | null>(null);

  const [paymentAmount, setPaymentAmount] =
    useState("");

  const [paymentMethod, setPaymentMethod] =
    useState("TRANSFER");

  const [paymentDate, setPaymentDate] =
    useState("");

  const [paymentReference, setPaymentReference] =
    useState("");

  const [paymentRemarks, setPaymentRemarks] =
    useState("");

  const [savingPayment, setSavingPayment] =
    useState(false);

  const [paymentError, setPaymentError] =
    useState("");

  /*
   * ========================================================
   * LOAD USER
   * ========================================================
   */

  async function loadUser() {
    try {
      const response =
        await fetch(
          "/api/me",
          {
            cache:
              "no-store",
          }
        );

      if (
        !response.ok
      ) {
        return;
      }

      const json =
        await response.json();

      const user =
        json?.user ??
        json?.data ??
        json ??
        {};

      const rawOutlet =
        user?.outlet ??
        user?.currentOutlet ??
        json?.outlet ??
        json?.currentOutlet ??
        null;

      const outletIdRaw =
        user?.outletId ??
        rawOutlet?.id ??
        json?.outletId ??
        json?.currentOutletId ??
        null;

      const parsedOutletId =
        Number(
          outletIdRaw
        );

      setUserContext({
        role: normalizeRole(
          user?.role ??
            json?.role
        ),

        outletId:
          Number.isInteger(
            parsedOutletId
          ) &&
          parsedOutletId > 0
            ? parsedOutletId
            : null,

        outlet: rawOutlet
          ? {
              id: Number(
                rawOutlet.id
              ),
              code:
                rawOutlet.code,
              name:
                rawOutlet.name,
            }
          : null,
      });
    } catch (err) {
      console.error(
        "LOAD /api/me ERROR:",
        err
      );
    } finally {
      setUserLoading(
        false
      );
    }
  }

  /*
   * ========================================================
   * LOAD PAYABLE
   * ========================================================
   */

  async function loadData(
    showRefresh = false
  ) {
    try {
      if (
        showRefresh
      ) {
        setRefreshing(
          true
        );
      } else {
        setLoading(
          true
        );
      }

      setError("");

      const response =
        await fetch(
          "/api/purchase-payable",
          {
            cache:
              "no-store",
          }
        );

      if (
        !response.ok
      ) {
        let message =
          "Gagal mengambil data Purchase Payable.";

        try {
          const body =
            await response.json();

          if (
            body?.error
          ) {
            message =
              body.error;
          } else if (
            body?.message
          ) {
            message =
              body.message;
          }
        } catch {}

        throw new Error(
          message
        );
      }

      const json =
        await response.json();

      const data =
        Array.isArray(
          json
        )
          ? json
          : Array.isArray(
              json?.data
            )
          ? json.data
          : Array.isArray(
              json?.payables
            )
          ? json.payables
          : [];

      setPayables(
        data as PurchasePayable[]
      );
    } catch (err: any) {
      console.error(
        "PURCHASE PAYABLE ERROR:",
        err
      );

      setError(
        err?.message ||
          "Terjadi kesalahan saat mengambil data Purchase Payable."
      );

      setPayables([]);
    } finally {
      setLoading(
        false
      );

      setRefreshing(
        false
      );
    }
  }

  /*
   * ========================================================
   * INITIAL LOAD
   * ========================================================
   */

  useEffect(() => {
    loadUser();
    loadData();
  }, []);

  const outletAdmin =
    isOutletAdmin(
      userContext.role
    );

  const centerAdmin =
    isCenterAdmin(
      userContext.role
    );

  // User FINANCE juga diizinkan melakukan pembayaran supplier. Admin Outlet tetap dibatasi.
  const canPay =
    !outletAdmin &&
    [
      "ADMIN",
      "MANAGER",
      "PURCHASING",
      "FINANCE",
      "ADMIN_PUSAT",
      "PUSAT_ADMIN",
      "SUPER_ADMIN",
      "SUPERADMIN",
    ].includes(userContext.role);

  /*
   * ========================================================
   * PAYMENT MODAL HANDLERS
   * ========================================================
   */

  function getTodayDateInput() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  function closePaymentModal() {
    if (savingPayment) return;

    setPaymentModalRow(null);
    setPaymentAmount("");
    setPaymentMethod("TRANSFER");
    setPaymentDate("");
    setPaymentReference("");
    setPaymentRemarks("");
    setPaymentError("");
  }

  async function saveCentralTerms() {
    if (!centralTermsRow || savingCentralTerms) return;
    setSavingCentralTerms(true);
    setCentralTermsError("");
    try {
      const response = await fetch("/api/purchase-payable/central-terms", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payableId: centralTermsRow.payableId, basis: centralBasis,
          invoiceExchangeDate: centralBasis === "INVOICE_EXCHANGE_DATE" ? centralExchange || null : null }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Gagal menyimpan tempo.");
      setCentralTermsRow(null);
      await loadData(true);
    } catch (error) {
      setCentralTermsError(error instanceof Error ? error.message : "Gagal menyimpan tempo.");
    } finally { setSavingCentralTerms(false); }
  }

  async function saveExchange() {
    if (!exchangeRow || !exchangeDate || savingExchange) return;
    setSavingExchange(true);
    setExchangeError("");
    try {
      const response = await fetch(`/api/purchase-payable/${exchangeRow.payableId}/invoice-exchange`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceExchangeDate: exchangeDate }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Gagal menyimpan tukar faktur.");
      setExchangeRow(null);
      setExchangeDate("");
      await loadData(true);
    } catch (error) {
      setExchangeError(error instanceof Error ? error.message : "Gagal menyimpan tukar faktur.");
    } finally { setSavingExchange(false); }
  }

  function openPaymentModal(row: PayableRow) {
    if (!canPay) {
      window.alert(
        "Anda tidak memiliki akses untuk melakukan pembayaran."
      );
      return;
    }

    if (row.remaining <= 0) {
      window.alert("Invoice tersebut sudah lunas.");
      return;
    }

    setPaymentError("");
    setPaymentModalRow(row);
    setPaymentAmount(String(row.remaining));
    setPaymentMethod("TRANSFER");
    setPaymentDate(getTodayDateInput());
    setPaymentReference("");
    setPaymentRemarks("");
  }

  async function submitPayment() {
    if (!canPay || !paymentModalRow) {
      setPaymentError(
        "Anda tidak memiliki akses untuk melakukan pembayaran."
      );
      return;
    }

    const row = paymentModalRow;
    const payableId = Number(row.payableId);
    const amount = Number(
      String(paymentAmount).trim().replace(",", ".")
    );

    if (!Number.isInteger(payableId) || payableId <= 0) {
      setPaymentError("Data payable tidak valid.");
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      setPaymentError("Nominal pembayaran harus lebih dari 0.");
      return;
    }

    if (amount - row.remaining > 0.000001) {
      setPaymentError(
        `Nominal pembayaran tidak boleh melebihi outstanding ${formatRupiah(row.remaining)}.`
      );
      return;
    }

    const purchaseId =
      row.source === "PUSAT"
        ? Number(row.purchase.id)
        : null;

    const outletPurchaseId =
      row.source === "OUTLET"
        ? Number(row.purchase.id)
        : null;

    if (
      (!purchaseId || !Number.isInteger(purchaseId) || purchaseId <= 0) &&
      (!outletPurchaseId ||
        !Number.isInteger(outletPurchaseId) ||
        outletPurchaseId <= 0)
    ) {
      setPaymentError(
        "Purchase tidak memiliki referensi PO pusat atau PO outlet yang valid."
      );
      return;
    }

    if (!paymentMethod) {
      setPaymentError("Pilih metode pembayaran.");
      return;
    }

    try {
      setSavingPayment(true);
      setPaymentError("");

      const paymentBody: Record<string, unknown> = {
        payableId,
        amount,
        method:
          paymentMethod === "PETTY_CASH"
            ? "CASH"
            : paymentMethod,
        paymentDate: paymentDate || undefined,
        referenceNumber: paymentReference.trim() || undefined,
        remarks: paymentRemarks.trim() || undefined,
      };

      if (purchaseId) {
        paymentBody.purchaseId = purchaseId;
      }

      if (outletPurchaseId) {
        paymentBody.outletPurchaseId = outletPurchaseId;
      }

      const response = await fetch("/api/payment", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(paymentBody),
      });

      const contentType =
        response.headers.get("content-type") || "";

      if (!contentType.includes("application/json")) {
        const responseText = await response.text();

        throw new Error(
          `Server mengembalikan response bukan JSON (${response.status}). ${responseText.slice(0, 150)}`
        );
      }

      const json = await response.json();

      if (!response.ok || json?.success === false) {
        throw new Error(
          json?.message ||
            json?.error ||
            "Gagal menyimpan pembayaran."
        );
      }

      setPaymentModalRow(null);
      setPaymentAmount("");
      setPaymentMethod("TRANSFER");
      setPaymentDate("");
      setPaymentReference("");
      setPaymentRemarks("");
      setPaymentError("");

      await loadData(true);

      window.alert("Pembayaran berhasil disimpan.");
    } catch (err) {
      console.error("SUBMIT PAYMENT ERROR:", err);
      setPaymentError(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan pembayaran."
      );
    } finally {
      setSavingPayment(false);
    }
  }

  /*
   * ========================================================
   * BUILD ROWS
   * ========================================================
   */

  const payableRows =
    useMemo<
      PayableRow[]
    >(() => {
      const rows: PayableRow[] =
        [];

      for (
        const payable of payables
      ) {
        const purchase =
          payable.purchase ??
          payable.outletPurchase;

        if (
          !purchase
        ) {
          continue;
        }

        const isOutlet =
          payable.outletPurchaseId !==
            null &&
          payable.outletPurchaseId !==
            undefined;

        const source: SourceType =
          isOutlet
            ? "OUTLET"
            : "PUSAT";

        const sourcePurchaseId =
          isOutlet
            ? payable.outletPurchaseId
            : payable.purchaseId;

        if (
          sourcePurchaseId ===
            null ||
          sourcePurchaseId ===
            undefined
        ) {
          continue;
        }

        const purchaseId =
          Number(
            sourcePurchaseId
          );

        if (
          !Number.isInteger(
            purchaseId
          ) ||
          purchaseId <= 0
        ) {
          continue;
        }

        /*
         * OUTLET ADMIN SECURITY
         */

        if (
          outletAdmin
        ) {
          const rowOutletId =
            Number(
              payable.outletId ??
                payable.outlet?.id ??
                payable.outletPurchase
                  ?.outletId ??
                payable.outletPurchase
                  ?.outlet?.id ??
                0
            );

          if (
            source !==
              "OUTLET" ||
            !userContext.outletId ||
            rowOutletId !==
              userContext.outletId
          ) {
            continue;
          }
        }

        /*
         * AMOUNT
         */

        const amount =
          Math.max(
            0,
            toNumber(
              payable.amount
            )
          );

        const paidAmount =
          Math.min(
            amount,
            Math.max(
              0,
              toNumber(
                payable.paidAmount
              )
            )
          );

        /*
         * OUTSTANDING
         */

        const rawOutstanding =
          Number(
            payable.outstanding
          );

        const remaining =
          Number.isFinite(
            rawOutstanding
          )
            ? Math.max(
                0,
                rawOutstanding
              )
            : Math.max(
                0,
                amount -
                  paidAmount
              );

        /*
         * STATUS
         */

        const status =
          normalizePayableStatus(
            payable,
            remaining,
            paidAmount
          );

        /*
         * SUPPLIER
         */

        const supplier =
          payable.supplier ??
          purchase.supplier ??
          null;

        /*
         * OUTLET
         */

        const outlet =
          payable.outlet ??
          ("outlet" in purchase
            ? purchase.outlet ??
              null
            : null);

        /*
         * TEMPO
         */

        const tempoDays =
          resolveTempoDays(
            payable,
            supplier
          );

        /*
         * DUE DATE
         */

        const dueDate =
          payable.dueDate ??
          null;

        rows.push({
          payableId:
            payable.id,

          source,

          sourceKey:
            `${source.toLowerCase()}-${purchaseId}-payable-${payable.id}`,

          purchase,

          supplier,

          outlet,

          invoiceNumber:
            payable.invoiceNumber ??
            null,

          invoiceDate:
            payable.invoiceDate ??
            null,

          tempoDays,

          dueDate,

          paidAt: getFinalPaymentDate(payable),
          tempoBasis: payable.tempoBasis,
          invoiceExchangeDate: payable.invoiceExchangeDate,

          total:
            amount,

          paid:
            paidAmount,

          remaining,

          status,

          rawStatus:
            String(
              payable.status ??
                ""
            ).toUpperCase(),
        });
      }

      return rows.sort(
        (a, b) => {
          const dateA =
            new Date(
              a.purchase
                .purchaseDate ??
                ""
            ).getTime();

          const dateB =
            new Date(
              b.purchase
                .purchaseDate ??
                ""
            ).getTime();

          if (
            Number.isFinite(
              dateA
            ) &&
            Number.isFinite(
              dateB
            ) &&
            dateA !== dateB
          ) {
            return (
              dateB -
              dateA
            );
          }

          return (
            b.payableId -
            a.payableId
          );
        }
      );
    }, [
      payables,
      outletAdmin,
      userContext.outletId,
    ]);

  /*
   * ========================================================
   * SUPPLIERS
   * ========================================================
   */

  const suppliers =
    useMemo(() => {
      const map =
        new Map<
          number,
          Supplier
        >();

      for (
        const row of payableRows
      ) {
        if (
          row.supplier?.id !=
          null
        ) {
          map.set(
            Number(
              row.supplier.id
            ),
            row.supplier
          );
        }
      }

      return Array.from(
        map.values()
      ).sort(
        (a, b) =>
          String(
            a.name ??
              ""
          ).localeCompare(
            String(
              b.name ??
                ""
            )
          )
      );
    }, [
      payableRows,
    ]);

  /*
   * ========================================================
   * FILTER
   * ========================================================
   */

  const filteredRows =
    useMemo(() => {
      const keyword =
        search
          .trim()
          .toLowerCase();

      return payableRows.filter(
        (row) => {
          // Jika halaman dibuka dari notifikasi pengingat hutang,
          // tampilkan hanya dokumen payable yang menjadi sumber notifikasi.
          if (
            requestedPayableId !== null &&
            Number(row.payableId) !== requestedPayableId
          ) {
            return false;
          }

          if (requestedPayableId !== null) return true;

          const purchase =
            row.purchase;

          const supplier =
            row.supplier;

          const outlet =
            row.outlet;

          const matchesSearch =
            !keyword ||
            String(
              purchase.number ??
                ""
            )
              .toLowerCase()
              .includes(
                keyword
              ) ||
            String(
              supplier?.name ??
                ""
            )
              .toLowerCase()
              .includes(
                keyword
              ) ||
            String(
              supplier?.code ??
                ""
            )
              .toLowerCase()
              .includes(
                keyword
              ) ||
            String(
              outlet?.name ??
                ""
            )
              .toLowerCase()
              .includes(
                keyword
              ) ||
            String(
              outlet?.code ??
                ""
            )
              .toLowerCase()
              .includes(
                keyword
              ) ||
            String(
              row.invoiceNumber ??
                ""
            )
              .toLowerCase()
              .includes(
                keyword
              ) ||
            String(
              row.payableId
            ).includes(
              keyword
            );

          const matchesStatus =
            statusFilter ===
              "SEMUA" ||
            row.status ===
              statusFilter;

          const matchesSource =
            sourceFilter ===
              "SEMUA" ||
            row.source ===
              sourceFilter;

          const matchesSupplier =
            supplierFilter ===
              "SEMUA" ||
            String(
              supplier?.id ??
                ""
            ) ===
              supplierFilter;

          const paidDate = dateInputValue(row.paidAt);
          const matchesPaidDate =
            (!paidFrom && !paidTo) ||
            (row.status === "LUNAS" &&
              Boolean(paidDate) &&
              (!paidFrom || paidDate >= paidFrom) &&
              (!paidTo || paidDate <= paidTo));

          return (
            matchesSearch &&
            matchesStatus &&
            matchesSource &&
            matchesSupplier &&
            matchesPaidDate
          );
        }
      );
    }, [
      payableRows,
      search,
      statusFilter,
      sourceFilter,
      supplierFilter,
      paidFrom,
      paidTo,
      requestedPayableId,
    ]);

  /*
   * ========================================================
   * SUMMARY
   * ========================================================
   */

  const summary =
    useMemo(() => {
      return payableRows.reduce(
        (acc, row) => {
          acc.total +=
            row.total;

          acc.paid +=
            row.paid;

          acc.remaining +=
            row.remaining;

          if (
            row.status ===
            "BELUM BAYAR"
          ) {
            acc.unpaid +=
              1;
          }

          if (
            row.status ===
            "SEBAGIAN"
          ) {
            acc.partial +=
              1;
          }

          if (
            row.status ===
            "LUNAS"
          ) {
            acc.paidCount +=
              1;
          }

          if (
            row.source ===
            "PUSAT"
          ) {
            acc.pusat +=
              1;
          }

          if (
            row.source ===
            "OUTLET"
          ) {
            acc.outlet +=
              1;
          }

          if (
            row.remaining >
              0 &&
            row.dueDate
          ) {
            const dueTime =
              new Date(
                row.dueDate
              ).getTime();

            if (
              Number.isFinite(
                dueTime
              ) &&
              dueTime <
                Date.now()
            ) {
              acc.overdue +=
                1;

              acc.overdueAmount +=
                row.remaining;
            }
          }

          return acc;
        },
        {
          total: 0,
          paid: 0,
          remaining: 0,
          unpaid: 0,
          partial: 0,
          paidCount: 0,
          pusat: 0,
          outlet: 0,
          overdue: 0,
          overdueAmount: 0,
        }
      );
    }, [
      payableRows,
    ]);

  /*
   * ========================================================
   * FILTER TOTAL
   * ========================================================
   */

  const filteredTotals =
    useMemo(
      () =>
        filteredRows.reduce(
          (acc, row) => {
            acc.total +=
              row.total;

            acc.paid +=
              row.paid;

            acc.remaining +=
              row.remaining;

            return acc;
          },
          {
            total: 0,
            paid: 0,
            remaining: 0,
          }
        ),
      [filteredRows]
    );

  /*
   * ========================================================
   * RESET
   * ========================================================
   */

  function resetFilters() {
    setSearch("");
    setStatusFilter(
      "SEMUA"
    );

    setSourceFilter(
      outletAdmin
        ? "OUTLET"
        : "SEMUA"
    );

    setSupplierFilter(
      "SEMUA"
    );
    setPaidFrom("");
    setPaidTo("");
  }

  /*
   * ========================================================
   * LOCK SOURCE
   * ========================================================
   */

  useEffect(() => {
    if (
      outletAdmin
    ) {
      setSourceFilter(
        "OUTLET"
      );
    }
  }, [
    outletAdmin,
  ]);

  // Struk per dokumen: ringkasan pembayaran terakumulasi dari payable.
  async function downloadReceipt(row: PayableRow) {
    if (row.paid <= 0 || (row.status !== "LUNAS" && row.status !== "SEBAGIAN")) return;
    try {
      const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
        import("jspdf"), import("jspdf-autotable"),
      ]);
      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: [80, 155] });
      const full = row.status === "LUNAS" && row.remaining <= 0;
      const money = (n: number) => `Rp ${formatNumber(n)}`;
      const w = 80, m = 5;
      doc.setFillColor(20, 59, 45); doc.rect(0, 0, w, 29, "F");
      doc.setFillColor(46, 133, 94); doc.rect(0, 27.5, w, 1.5, "F");
      doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold");
      doc.setFontSize(10); doc.text("MITRA GARAM BOGATAMA", 40, 8, { align: "center" });
      doc.setFontSize(13); doc.text("BUKTI PEMBAYARAN", 40, 16, { align: "center" });
      doc.setFontSize(7); doc.setFont("helvetica", "normal");
      doc.text(full ? "PELUNASAN PURCHASE" : "PEMBAYARAN SEBAGIAN", 40, 22, { align: "center" });
      autoTable(doc, {
        startY: 33, margin: { left: m, right: m }, theme: "plain",
        styles: { font: "helvetica", fontSize: 8, cellPadding: 1.5, textColor: [35, 53, 44], overflow: "linebreak" },
        columnStyles: { 0: { cellWidth: 25, fontStyle: "bold" }, 1: { cellWidth: 45 } },
        body: [
          ["Dokumen", row.purchase.number || "-"],
          ["Sumber", row.source === "PUSAT" ? "Gudang Pusat" : (row.outlet?.name || "Outlet")],
          ["Supplier", row.supplier?.name || "-"],
          ["No. invoice", row.invoiceNumber || "-"],
          ["Tgl. invoice", formatDate(row.invoiceDate)],
          ["Jatuh tempo", formatDate(row.dueDate)],
          ["Tgl. terakhir", formatDate(row.paidAt)],
        ],
      });
      const afterInfo = (doc as any).lastAutoTable.finalY as number;
      autoTable(doc, {
        startY: afterInfo + 3, margin: { left: m, right: m }, theme: "grid",
        head: [["RINCIAN", "NOMINAL"]],
        body: [["Total tagihan", money(row.total)], ["Total dibayar", money(row.paid)], ["Sisa tagihan", money(row.remaining)]],
        styles: { font: "helvetica", fontSize: 8, cellPadding: 2.2, textColor: [32, 52, 42], lineColor: [214, 226, 218], lineWidth: 0.15 },
        headStyles: { fillColor: [25, 76, 53], textColor: [255, 255, 255], fontStyle: "bold" },
        columnStyles: { 1: { halign: "right", fontStyle: "bold" } },
        alternateRowStyles: { fillColor: [242, 248, 244] },
      });
      let y = (doc as any).lastAutoTable.finalY as number;
      // Area khusus agar stempel tidak menutupi rincian dan tetap terbaca.
      if (y + 39 > doc.internal.pageSize.getHeight() - 5) { doc.addPage([80, 155]); y = 8; }
      doc.setDrawColor(214, 226, 218); doc.setLineWidth(0.25); doc.line(m, y + 4, 75, y + 4);
      doc.saveGraphicsState();
      doc.setGState(new doc.GState({ opacity: 0.62 }));
      doc.setDrawColor(190, 24, 40); doc.setTextColor(190, 24, 40);
      doc.setLineWidth(0.8); doc.circle(40, y + 19, 11, "S");
      doc.setLineWidth(0.3); doc.circle(40, y + 19, 9.7, "S");
      doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.text("PAID", 40, y + 19.5, { align: "center" });
      doc.setFontSize(5.5); doc.text(full ? "LUNAS" : "SEBAGIAN", 40, y + 23.5, { align: "center" });
      doc.restoreGraphicsState();
      doc.setTextColor(85, 103, 92); doc.setFont("helvetica", "normal"); doc.setFontSize(6.5);
      doc.text("Ringkasan pembayaran kumulatif", 40, y + 34, { align: "center" });
      doc.text("Dokumen dihasilkan oleh sistem ERP", 40, y + 38, { align: "center" });
      const safe = String(row.purchase.number || row.payableId).replace(/[^a-zA-Z0-9_-]/g, "_");
      doc.save(`Struk-${full ? "Lunas" : "Sebagian"}-${safe}.pdf`);
    } catch (error) {
      console.error("DOWNLOAD STRUK ERROR:", error);
      setPdfError("Gagal mengunduh struk pembayaran. Silakan coba kembali.");
    }
  }

  async function exportPaidPdf() {
    try {
      setExportingPdf(true);
      setPdfError("");
      const rows = filteredRows.filter((row) => row.status === "LUNAS" && row.paidAt);
      if (!rows.length) {
        setPdfError("Tidak ada transaksi LUNAS dengan tanggal pelunasan yang tersedia pada rentang ini. Pastikan API mengirim paymentDate / paymentHistory.");
        return;
      }

      const [{ default: jsPDF }, autoTableModule] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
      ]);
      const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      const autoTable = autoTableModule.default;
      const pageWidth = doc.internal.pageSize.getWidth();
      const generatedAt = new Date();
      const rangeLabel = paidFrom || paidTo
        ? `${paidFrom ? formatDate(paidFrom) : "Awal"} - ${paidTo ? formatDate(paidTo) : "Sekarang"}`
        : "Seluruh tanggal pelunasan";

      doc.setFillColor(24, 53, 45);
      doc.rect(0, 0, pageWidth, 43, "F");
      doc.setFillColor(73, 127, 112);
      doc.rect(0, 40, pageWidth, 3, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(17);
      doc.text("MITRA GARAM BOGATAMA", 14, 16);
      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      doc.text("PURCHASE PAYABLE · LAPORAN PELUNASAN", 14, 24);
      doc.setFontSize(8);
      doc.text(`Periode tanggal pelunasan: ${rangeLabel}`, 14, 32);
      doc.text(`Dicetak: ${generatedAt.toLocaleString("id-ID")}`, pageWidth - 14, 32, { align: "right" });

      const totalAmount = rows.reduce((sum, row) => sum + row.total, 0);
      const totalPaid = rows.reduce((sum, row) => sum + row.paid, 0);
      const cardsY = 51;
      const cardW = (pageWidth - 28 - 8) / 3;
      const cards = [
        ["JUMLAH DOKUMEN LUNAS", String(rows.length)],
        ["TOTAL NILAI PURCHASE", formatRupiah(totalAmount)],
        ["TOTAL SUDAH DIBAYAR", formatRupiah(totalPaid)],
      ];
      cards.forEach(([label, value], index) => {
        const x = 14 + index * (cardW + 4);
        doc.setFillColor(247, 249, 247);
        doc.roundedRect(x, cardsY, cardW, 18, 2, 2, "F");
        doc.setTextColor(112, 125, 119);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7);
        doc.text(label, x + 4, cardsY + 6);
        doc.setTextColor(24, 53, 45);
        doc.setFontSize(11);
        doc.text(value, x + 4, cardsY + 13.5);
      });

      autoTable(doc, {
        startY: 76,
        head: [["NO", "TGL. LUNAS", "NO. DOKUMEN", "SUMBER", "SUPPLIER", "OUTLET", "NO. INVOICE", "NILAI PURCHASE", "DIBAYAR", "STATUS"]],
        body: rows.map((row, index) => [
          String(index + 1).padStart(2, "0"),
          formatDate(row.paidAt),
          row.purchase.number || "-",
          row.source,
          row.supplier?.name || "-",
          row.outlet?.name || (row.source === "PUSAT" ? "Gudang Pusat" : "-"),
          row.invoiceNumber || "-",
          formatRupiah(row.total),
          formatRupiah(row.paid),
          "PAID",
        ]),
        theme: "grid",
        styles: { font: "helvetica", fontSize: 7.2, cellPadding: 2.8, textColor: [47, 61, 55], lineColor: [224, 231, 226], lineWidth: 0.15 },
        headStyles: { fillColor: [24, 53, 45], textColor: [255, 255, 255], fontStyle: "bold", halign: "center" },
        alternateRowStyles: { fillColor: [247, 250, 248] },
        columnStyles: { 0: { halign: "center", cellWidth: 10 }, 1: { cellWidth: 23 }, 2: { cellWidth: 31 }, 3: { cellWidth: 18 }, 7: { halign: "right" }, 8: { halign: "right" } },
        margin: { left: 14, right: 14, bottom: 18 },
        didDrawCell: (data) => {
          if (data.section !== "body" || data.column.index !== 9) return;
          const { x, y, width, height } = data.cell;
          const w = Math.min(17, width - 2);
          const h = Math.min(6, height - 1);
          const sx = x + (width - w) / 2;
          const sy = y + (height - h) / 2;
          doc.saveGraphicsState();
          doc.setGState(new doc.GState({ opacity: 0.55 }));
          doc.setDrawColor(190, 24, 36);
          doc.setTextColor(190, 24, 36);
          doc.setLineWidth(0.35);
          doc.rect(sx, sy, w, h, "S");
          doc.setLineWidth(0.15);
          doc.rect(sx + 0.6, sy + 0.6, w - 1.2, h - 1.2, "S");
          doc.setFont("helvetica", "bold");
          doc.setFontSize(6);
          doc.text("PAID", sx + w / 2, sy + h / 2 + 0.7, { align: "center" });
          doc.restoreGraphicsState();
        },
        didDrawPage: () => {
          const pageHeight = doc.internal.pageSize.getHeight();
          doc.setDrawColor(220, 228, 222);
          doc.line(14, pageHeight - 12, pageWidth - 14, pageHeight - 12);
          doc.setFontSize(7);
          doc.setTextColor(125, 137, 130);
          doc.text("Dokumen ini dihasilkan otomatis dari MGB ERP.", 14, pageHeight - 7);
          doc.text(`Halaman ${doc.getNumberOfPages()}`, pageWidth - 14, pageHeight - 7, { align: "right" });
        },
      });
      doc.save(`MGB-Purchase-Payable-Lunas-${paidFrom || "ALL"}-${paidTo || "ALL"}.pdf`);
    } catch (error) {
      console.error("EXPORT PURCHASE PAYABLE PDF:", error);
      setPdfError("Gagal membuat PDF. Pastikan package jspdf dan jspdf-autotable sudah terpasang.");
    } finally {
      setExportingPdf(false);
    }
  }

  /*
   * ========================================================
   * LABEL
   * ========================================================
   */

  const outletLabel =
    userContext.outlet
      ?.name ||
    (userContext.outletId
      ? `Outlet #${userContext.outletId}`
      : "Outlet Anda");

  /*
   * ========================================================
   * ACTIVE FILTER
   * ========================================================
   */

  const hasActiveFilter =
    Boolean(
      search ||
        statusFilter !==
          "SEMUA" ||
        (!outletAdmin &&
          sourceFilter !==
            "SEMUA") ||
        supplierFilter !==
          "SEMUA" ||
        paidFrom ||
        paidTo
    );

  /*
   * ========================================================
   * SELECTED SUPPLIER
   * ========================================================
   */

  const selectedSupplier =
    suppliers.find(
      (supplier) =>
        String(
          supplier.id
        ) ===
        supplierFilter
    );

  /*
   * ========================================================
   * RENDER
   * ========================================================
   */

  return (
    <div className="purchase-payable-page min-h-screen bg-[#F3F5F1] text-[#2C2433] dark:bg-[var(--erp-tone-110d15)] dark:text-[#ECE9EE] [color-scheme:light] dark:[color-scheme:dark]">

      {/* ==================================================
          HERO HEADER
      ================================================== */}

      <header className="relative overflow-hidden border-b border-[#DCE5DD] dark:border-[var(--erp-tone-44374e)] bg-[var(--erp-tone-281d30)]">

        <div className="absolute inset-0 bg-[radial-gradient(circle_at_82%_18%,rgba(214,165,91,0.22),transparent_25%),radial-gradient(circle_at_12%_100%,rgba(104,157,135,0.25),transparent_34%)]" />

        <div className="relative mx-auto max-w-[1800px] px-4 py-6 lg:px-7">

          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">

            <div className="flex items-center gap-4">

              <div className="relative">

                <div className="absolute inset-0 rounded-[19px] bg-[#D7A65B]/25 blur-md" />

                <div className="relative flex h-14 w-14 items-center justify-center rounded-[19px] bg-gradient-to-br from-[#D8AD68] via-[#B98945] to-[#8D6532] text-white shadow-[0_12px_30px_rgba(0,0,0,0.22)]">

                  <FileClock
                    size={24}
                    strokeWidth={1.8}
                  />

                </div>

              </div>

              <div>

                <div className="flex flex-wrap items-center gap-2">

                  <h1 className="text-[27px] font-black tracking-[-0.04em] text-white">
                    Purchase Payable
                  </h1>

                  <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-card dark:bg-[var(--erp-tone-1e1624)]/10 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.16em] text-[#E9D2A9]">
                    <Sparkles
                      size={10}
                    />
                    Finance
                  </span>

                  {outletAdmin && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D8B77C]/40 bg-[#D8B77C]/15 px-2.5 py-1 text-[10px] font-extrabold text-[#F0D7AA]">
                      <LockKeyhole
                        size={11}
                      />
                      OUTLET TERKUNCI
                    </span>
                  )}

                </div>

                <p className="mt-1 text-sm text-white/65">
                  Monitoring hutang pembelian supplier secara terpusat.
                </p>

              </div>

            </div>

            <div className="flex items-center gap-3">

              {outletAdmin && (
                <div className="hidden items-center gap-2.5 rounded-2xl border border-[#F0D8B6] dark:border-[#6B512B] bg-[#FFF5E8] dark:bg-[#49391F]/55/80 dark:bg-[#49391F]/55 px-3.5 py-2.5 shadow-sm sm:flex">

                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F8EBD8] dark:bg-[#49391F] text-[#B87931] dark:text-[#E8BD7D]">
                    <Store
                      size={15}
                    />
                  </div>

                  <div>

                    <p className="text-[8px] font-extrabold uppercase tracking-[0.14em] text-[#B87931] dark:text-[#E8BD7D]">
                      Outlet aktif
                    </p>

                    <p className="text-xs font-extrabold text-[#A85B19] dark:text-[#F0BE7A]">
                      {outletLabel}
                    </p>

                  </div>

                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  loadData(true)
                }
                disabled={
                  loading ||
                  refreshing
                }
                className="group inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-white/20 bg-card dark:bg-[var(--erp-tone-1e1624)]/10 px-4 text-sm font-bold text-white shadow-sm transition hover:border-white/40 hover:bg-white dark:bg-[var(--erp-tone-1e1624)]/10 dark:hover:bg-[var(--erp-tone-2c2135)] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw
                  size={16}
                  className={
                    refreshing
                      ? "animate-spin"
                      : "transition group-hover:rotate-45"
                  }
                />

                Refresh
              </button>

            </div>

          </div>

        </div>
      </header>

      <main className="mx-auto max-w-[1800px] px-4 py-6 lg:px-7">

        {/* ==================================================
            ERROR
        ================================================== */}

        {error && (
          <div className="mb-5 flex items-start gap-3 rounded-2xl border border-red-200 dark:border-red-900/70 bg-gradient-to-r from-red-50 to-white dark:from-red-950/40 dark:via-[var(--erp-tone-1e1624)] dark:to-[var(--erp-tone-1e1624)] px-4 py-3.5 shadow-sm">

            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 dark:bg-red-950/55 text-red-600 dark:text-red-300">
              <AlertCircle
                size={17}
              />
            </div>

            <div className="min-w-0">

              <p className="text-xs font-extrabold text-red-800 dark:text-red-200">
                Gagal memuat data
              </p>

              <p className="mt-0.5 text-xs text-red-700 dark:text-red-300">
                {error}
              </p>

            </div>

          </div>
        )}

        {/* ==================================================
            ROLE INFO
        ================================================== */}

        {!userLoading &&
          outletAdmin && (
            <div className="mb-5 flex items-start gap-3 rounded-2xl border border-[#F0D8B6] dark:border-[#6B512B] bg-gradient-to-r from-violet-50 via-white to-white dark:from-[#302719] dark:via-[var(--erp-tone-1e1624)] dark:to-[var(--erp-tone-1e1624)] px-4 py-3.5 shadow-sm">

              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F8EBD8] dark:bg-[#49391F] text-[#B87931] dark:text-[#E8BD7D]">
                <LockKeyhole
                  size={17}
                />
              </div>

              <div>

                <p className="text-xs font-extrabold text-[#8C4A12] dark:text-[#F0BE7A]">
                  Akses Outlet Terkunci
                </p>

                <p className="mt-0.5 text-xs leading-5 text-[#A85B19] dark:text-[#F0BE7A]/80">
                  Anda hanya dapat melihat Purchase Payable milik{" "}
                  <b>
                    {outletLabel}
                  </b>
                  . Pemilihan outlet lain dinonaktifkan.
                </p>

              </div>

            </div>
          )}

        {/* ==================================================
            SUMMARY
        ================================================== */}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">

          <StatCard
            label="Total Hutang"
            value={formatRupiah(
              summary.remaining
            )}
            sub={`${formatNumber(
              summary.unpaid +
                summary.partial
            )} transaksi belum lunas`}
            icon={WalletCards}
            tone="red"
            accent="bg-red-50 dark:bg-red-950/35"
          />

          <StatCard
            label="Nilai Purchase"
            value={formatRupiah(
              summary.total
            )}
            sub={`${summary.pusat} Pusat · ${summary.outlet} Outlet`}
            icon={ReceiptText}
            tone="slate"
            accent="bg-slate-400"
          />

          <StatCard
            label="Sudah Dibayar"
            value={formatRupiah(
              summary.paid
            )}
            sub={`${formatNumber(
              summary.paidCount
            )} transaksi sudah lunas`}
            icon={CircleDollarSign}
            tone="emerald"
            accent="bg-emerald-50 dark:bg-emerald-950/35"
          />

          <StatCard
            label="Jatuh Tempo"
            value={formatNumber(
              summary.overdue
            )}
            sub={
              summary.overdue >
              0
                ? `${formatRupiah(
                    summary.overdueAmount
                  )} masih terutang`
                : "Tidak ada hutang jatuh tempo"
            }
            icon={CalendarClock}
            tone="amber"
            accent="bg-amber-50 dark:bg-amber-950/35"
          />

        </div>

        {/* ==================================================
            FILTER PANEL
        ================================================== */}

        <section className="mt-6 overflow-visible rounded-[26px] border border-[#DDE6DE] dark:border-[var(--erp-tone-44374e)] bg-card dark:bg-[var(--erp-tone-1e1624)] shadow-[0_12px_38px_rgba(24,53,45,0.07)]">

          <div className="border-b border-slate-100 dark:border-[var(--erp-tone-362a40)] bg-gradient-to-r from-[#F8FAF7] via-white to-[#F5F8F4] dark:from-[var(--erp-tone-221929)] dark:via-[var(--erp-tone-1e1624)] dark:to-[var(--erp-tone-221929)] px-5 py-4">

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">

              <div className="flex items-center gap-3">

                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--erp-tone-7a4e73)] dark:bg-[var(--erp-tone-493658)]/10 dark:bg-[var(--erp-tone-7a4e73)] dark:bg-[var(--erp-tone-493658)]/20 text-[#433251] dark:text-[#9BD5B5]">
                  <SlidersHorizontal
                    size={16}
                  />
                </div>

                <div>

                  <h2 className="text-sm font-extrabold text-slate-800 dark:text-[#ECE9EE]">
                    Filter Purchase Payable
                  </h2>

                  <p className="mt-0.5 text-[11px] text-slate-400 dark:text-[#8DA99A]">
                    Cari dan kelompokkan hutang berdasarkan sumber, status, dan supplier.
                  </p>

                </div>

              </div>

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={
                    resetFilters
                  }
                  className="inline-flex items-center justify-center gap-1.5 self-start rounded-xl border border-slate-200 dark:border-[var(--erp-tone-44374e)] bg-card dark:bg-[var(--erp-tone-1e1624)] px-3 py-2 text-xs font-bold text-slate-500 dark:text-[#A5BEAF] shadow-sm transition hover:border-red-200 dark:border-red-900/70 hover:bg-red-50 dark:bg-red-950/35 hover:text-red-600 dark:text-red-300 sm:self-auto"
                >
                  <X
                    size={13}
                  />
                  Reset Filter
                </button>
              )}

            </div>

          </div>

          <div className="p-5">

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 2xl:grid-cols-[minmax(260px,1fr)_170px_170px_220px_170px_170px]">

              {/* SEARCH */}

              <div className="relative">

                <Search
                  size={17}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#8DA99A]"
                />

                <input
                  type="text"
                  value={search}
                  onChange={(e) =>
                    setSearch(
                      e.target.value
                    )
                  }
                  placeholder="Cari PO, supplier, invoice, atau outlet..."
                  className="h-11 w-full rounded-xl border border-slate-200 dark:border-[var(--erp-tone-44374e)] bg-slate-50 dark:bg-[var(--erp-tone-221929)] pl-10 pr-10 text-sm font-medium text-slate-700 dark:text-[#DEDAE2] outline-none transition placeholder:text-slate-400 dark:text-[#8DA99A] dark:placeholder:text-[#8DA99A] hover:border-slate-300 dark:hover:border-[var(--erp-tone-73566f)] hover:bg-white dark:bg-[var(--erp-tone-1e1624)] dark:hover:bg-[var(--erp-tone-2c2135)] focus:border-[var(--erp-tone-7a4e73)] focus:bg-white dark:bg-[var(--erp-tone-1e1624)] dark:focus:bg-[var(--erp-tone-1e1624)] focus:ring-4 focus:ring-[var(--erp-tone-765671)]/10"
                />

                {search ? (
                  <button
                    type="button"
                    onClick={() =>
                      setSearch("")
                    }
                    className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 dark:text-[#8DA99A] hover:bg-slate-100 dark:bg-[var(--erp-tone-2c2035)] dark:hover:bg-[var(--erp-tone-2c2135)] hover:text-slate-700 dark:text-[#DEDAE2] dark:hover:text-[#ECE9EE]"
                  >
                    <X size={13} />
                  </button>
                ) : (
                  <div className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 items-center gap-1 rounded-md border border-slate-200 dark:border-[var(--erp-tone-44374e)] bg-card dark:bg-[var(--erp-tone-1e1624)] px-1.5 py-0.5 text-[8px] font-bold text-slate-400 dark:text-[#8DA99A] xl:flex">
                    <Command
                      size={9}
                    />
                    K
                  </div>
                )}

              </div>

              {/* SOURCE */}

              <div className="relative">

                <select
                  value={
                    sourceFilter
                  }
                  onChange={(e) =>
                    setSourceFilter(
                      e.target
                        .value as
                        | "SEMUA"
                        | SourceType
                    )
                  }
                  disabled={
                    outletAdmin
                  }
                  className="h-11 w-full appearance-none rounded-xl border border-slate-200 dark:border-[var(--erp-tone-44374e)] bg-slate-50 dark:bg-[var(--erp-tone-221929)] px-3.5 pr-9 text-sm font-semibold text-slate-700 dark:text-[#DEDAE2] outline-none transition hover:border-slate-300 dark:hover:border-[var(--erp-tone-73566f)] hover:bg-white dark:bg-[var(--erp-tone-1e1624)] dark:hover:bg-[var(--erp-tone-2c2135)] focus:border-[var(--erp-tone-7a4e73)] focus:bg-white dark:bg-[var(--erp-tone-1e1624)] dark:focus:bg-[var(--erp-tone-1e1624)] focus:ring-4 focus:ring-[var(--erp-tone-765671)]/10 disabled:cursor-not-allowed disabled:border-[#F0D8B6] disabled:bg-[#FFF5E8] dark:bg-[#49391F]/55 disabled:text-[#A85B19] dark:text-[#F0BE7A]"
                >
                  <option value="SEMUA">
                    Semua Sumber
                  </option>

                  <option value="PUSAT">
                    Purchase Pusat
                  </option>

                  <option value="OUTLET">
                    Purchase Outlet
                  </option>
                </select>

                {outletAdmin ? (
                  <LockKeyhole
                    size={14}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#B87931] dark:text-[#E8BD7D]"
                  />
                ) : (
                  <ChevronDown
                    size={15}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#8DA99A]"
                  />
                )}

              </div>

              {/* STATUS */}

              <div className="relative">

                <select
                  value={
                    statusFilter
                  }
                  onChange={(e) =>
                    setStatusFilter(
                      e.target
                        .value as
                        | "SEMUA"
                        | PayableStatus
                    )
                  }
                  className="h-11 w-full appearance-none rounded-xl border border-slate-200 dark:border-[var(--erp-tone-44374e)] bg-slate-50 dark:bg-[var(--erp-tone-221929)] px-3.5 pr-9 text-sm font-semibold text-slate-700 dark:text-[#DEDAE2] outline-none transition hover:border-slate-300 dark:hover:border-[var(--erp-tone-73566f)] hover:bg-white dark:bg-[var(--erp-tone-1e1624)] dark:hover:bg-[var(--erp-tone-2c2135)] focus:border-[var(--erp-tone-7a4e73)] focus:bg-white dark:bg-[var(--erp-tone-1e1624)] dark:focus:bg-[var(--erp-tone-1e1624)] focus:ring-4 focus:ring-[var(--erp-tone-765671)]/10"
                >
                  <option value="SEMUA">
                    Semua Status
                  </option>

                  <option value="BELUM BAYAR">
                    Belum Bayar
                  </option>

                  <option value="SEBAGIAN">
                    Sebagian
                  </option>

                  <option value="LUNAS">
                    Lunas
                  </option>
                </select>

                <ChevronDown
                  size={15}
                  className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#8DA99A]"
                />

              </div>

              {/* SUPPLIER SEARCH */}

              <SupplierSearchDropdown
                suppliers={suppliers}
                value={supplierFilter}
                onChange={setSupplierFilter}
              />

              <label className="block">
                <span className="mb-1.5 block text-[9px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-[#8DA99A]">Tanggal pembayaran dari</span>
                <input type="date" value={paidFrom} max={paidTo || undefined} onChange={(e) => setPaidFrom(e.target.value)} className="h-11 w-full rounded-xl border border-slate-200 dark:border-[var(--erp-tone-44374e)] bg-slate-50 dark:bg-[var(--erp-tone-221929)] px-3 text-xs font-semibold text-slate-700 dark:text-[#DEDAE2] outline-none focus:border-[var(--erp-tone-7a4e73)] focus:bg-white dark:bg-[var(--erp-tone-1e1624)] dark:focus:bg-[var(--erp-tone-1e1624)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10" />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[9px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-[#8DA99A]">Tanggal pembayaran sampai</span>
                <input type="date" value={paidTo} min={paidFrom || undefined} onChange={(e) => setPaidTo(e.target.value)} className="h-11 w-full rounded-xl border border-slate-200 dark:border-[var(--erp-tone-44374e)] bg-slate-50 dark:bg-[var(--erp-tone-221929)] px-3 text-xs font-semibold text-slate-700 dark:text-[#DEDAE2] outline-none focus:border-[var(--erp-tone-7a4e73)] focus:bg-white dark:bg-[var(--erp-tone-1e1624)] dark:focus:bg-[var(--erp-tone-1e1624)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10" />
              </label>

            </div>

            {/* ACTIVE FILTER CHIPS */}

            {(hasActiveFilter ||
              selectedSupplier) && (
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 dark:border-[var(--erp-tone-362a40)] pt-4">

                <span className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-400 dark:text-[#8DA99A]">
                  Filter aktif
                </span>

                {search && (
                  <button
                    type="button"
                    onClick={() =>
                      setSearch("")
                    }
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--erp-tone-7a4e73)]/20 bg-[var(--erp-tone-7a4e73)] dark:bg-[var(--erp-tone-493658)]/5 dark:bg-[var(--erp-tone-7a4e73)] dark:bg-[var(--erp-tone-493658)]/15 px-2.5 py-1 text-[10px] font-bold text-[#433251] dark:text-[#9BD5B5]"
                  >
                    <Search
                      size={10}
                    />
                    "{search}"
                    <X
                      size={10}
                    />
                  </button>
                )}

                {statusFilter !==
                  "SEMUA" && (
                  <button
                    type="button"
                    onClick={() =>
                      setStatusFilter(
                        "SEMUA"
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/35 px-2.5 py-1 text-[10px] font-bold text-amber-700 dark:text-amber-300"
                  >
                    Status:{" "}
                    {
                      statusFilter
                    }
                    <X
                      size={10}
                    />
                  </button>
                )}

                {!outletAdmin &&
                  sourceFilter !==
                    "SEMUA" && (
                    <button
                      type="button"
                      onClick={() =>
                        setSourceFilter(
                          "SEMUA"
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#C9D9CE] dark:border-[var(--erp-tone-44374e)] bg-[var(--erp-panel-tone-f1eff2)] dark:bg-[var(--erp-tone-291e31)] px-2.5 py-1 text-[10px] font-bold text-[#433251] dark:text-[#9BD5B5]"
                    >
                      Sumber:{" "}
                      {
                        sourceFilter
                      }
                      <X
                        size={10}
                      />
                    </button>
                  )}

                {selectedSupplier && (
                  <button
                    type="button"
                    onClick={() =>
                      setSupplierFilter(
                        "SEMUA"
                      )
                    }
                    className="inline-flex max-w-[250px] items-center gap-1.5 rounded-full border border-[#F0D8B6] dark:border-[#6B512B] bg-[#FFF5E8] dark:bg-[#49391F]/55 px-2.5 py-1 text-[10px] font-bold text-[#A85B19] dark:text-[#F0BE7A]"
                  >
                    <Landmark
                      size={10}
                    />
                    <span className="truncate">
                      {selectedSupplier.name ||
                        selectedSupplier.code}
                    </span>
                    <X
                      size={10}
                    />
                  </button>
                )}

              </div>
            )}

            <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 dark:border-[var(--erp-tone-362a40)] pt-4 text-[11px] text-slate-500 dark:text-[#A5BEAF] sm:flex-row sm:items-center sm:justify-between">

              <span>
                Menampilkan{" "}
                <b className="text-slate-700 dark:text-[#DEDAE2]">
                  {filteredRows.length}
                </b>{" "}
                dari{" "}
                <b className="text-slate-700 dark:text-[#DEDAE2]">
                  {payableRows.length}
                </b>{" "}
                transaksi
              </span>

              <span className="inline-flex items-center gap-1.5">
                Sisa hasil filter:
                <b className="font-extrabold text-red-600 dark:text-red-300">
                  {formatRupiah(
                    filteredTotals.remaining
                  )}
                </b>
              </span>

            </div>

          </div>

        </section>

        {/* ==================================================
            TABLE
        ================================================== */}

        <section className="mt-5 overflow-hidden rounded-[26px] border border-[#DDE6DE] dark:border-[var(--erp-tone-44374e)] bg-card dark:bg-[var(--erp-tone-1e1624)] shadow-[0_14px_42px_rgba(24,53,45,0.075)]">

          {/* TABLE TOP BAR */}

          <div className="flex items-center justify-between border-b border-slate-100 dark:border-[var(--erp-tone-362a40)] bg-gradient-to-r from-[#F8FAF7] via-white to-[#F5F8F4] dark:from-[var(--erp-tone-221929)] dark:via-[var(--erp-tone-1e1624)] dark:to-[var(--erp-tone-221929)] px-5 py-3.5">

            <div className="flex items-center gap-2.5">

              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 dark:bg-[var(--erp-tone-2c2035)] text-slate-500 dark:text-[#A5BEAF]">
                <ReceiptText
                  size={15}
                />
              </div>

              <div>

                <p className="text-sm font-black tracking-tight text-[#281D30] dark:text-[#D7D1DB]">
                  Daftar Purchase Payable
                </p>

                <p className="text-[9px] text-slate-400 dark:text-[#8DA99A]">
                  Klik nomor OP / PO berwarna oranye untuk membuka detail dokumen.
                </p>

              </div>

            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <span className="rounded-full bg-slate-100 dark:bg-[var(--erp-tone-2c2035)] px-2.5 py-1 text-[9px] font-bold text-slate-500 dark:text-[#A5BEAF]">
                {filteredRows.length} transaksi
              </span>
              <button type="button" onClick={() => void exportPaidPdf()} disabled={exportingPdf || loading} className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--erp-tone-281d30)] bg-gradient-to-r from-[var(--erp-tone-281d30)] to-[var(--erp-tone-433251)] px-3.5 text-[10px] font-extrabold text-white shadow-[0_7px_18px_rgba(24,53,45,0.18)] transition hover:-translate-y-0.5 hover:shadow-[0_10px_22px_rgba(24,53,45,0.24)] disabled:cursor-not-allowed disabled:opacity-50">
                {exportingPdf ? <RefreshCw size={13} className="animate-spin" /> : <FileDown size={13} />}
                {exportingPdf ? "Membuat PDF..." : "Export PDF Lunas"}
              </button>

              {summary.overdue >
                0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-50 dark:bg-red-950/35 px-2.5 py-1 text-[9px] font-extrabold text-red-600 dark:text-red-300">
                  <AlertCircle
                    size={10}
                  />
                  {summary.overdue} jatuh tempo
                </span>
              )}

            </div>

          </div>

          {pdfError && (
            <div className="mx-5 mt-4 flex items-start gap-2 rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/35 px-3.5 py-2.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200">
              <AlertCircle size={14} className="mt-0.5 shrink-0" />
              <span>{pdfError}</span>
            </div>
          )}

          {loading ||
          userLoading ? (
            <div className="flex min-h-[470px] flex-col items-center justify-center gap-4 text-slate-500 dark:text-[#A5BEAF]">

              <div className="relative">

                <div className="absolute inset-0 rounded-2xl bg-[var(--erp-tone-7a4e73)] dark:bg-[var(--erp-tone-493658)]/10 dark:bg-[var(--erp-tone-7a4e73)] dark:bg-[var(--erp-tone-493658)]/20 blur-xl" />

                <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 dark:bg-[var(--erp-tone-2c2035)]">
                  <RefreshCw
                    size={23}
                    className="animate-spin text-[#433251] dark:text-[#9BD5B5]"
                  />
                </div>

              </div>

              <div className="text-center">

                <p className="text-sm font-extrabold text-slate-700 dark:text-[#DEDAE2]">
                  Memuat Purchase Payable...
                </p>

                <p className="mt-1 text-[10px] text-slate-400 dark:text-[#8DA99A]">
                  Menyiapkan data hutang supplier
                </p>

              </div>

            </div>
          ) : filteredRows.length ===
            0 ? (
            <div className="flex min-h-[470px] flex-col items-center justify-center px-6 text-center">

              <div className="relative">

                <div className="absolute inset-0 rounded-3xl bg-slate-200/60 dark:bg-[var(--erp-tone-372a42)]/70 blur-xl" />

                <div className="relative flex h-20 w-20 items-center justify-center rounded-[25px] border border-slate-200 dark:border-[var(--erp-tone-44374e)] bg-slate-50 dark:bg-[var(--erp-tone-221929)] text-slate-300 dark:text-[#82697E]">
                  <FileClock
                    size={32}
                  />
                </div>

              </div>

              <h3 className="mt-5 text-sm font-extrabold text-slate-700 dark:text-[#DEDAE2]">
                Tidak ada data hutang
              </h3>

              <p className="mt-1 max-w-md text-xs leading-5 text-slate-500 dark:text-[#A5BEAF]">
                Belum ada PurchasePayable yang sesuai dengan akses dan filter yang sedang digunakan.
              </p>

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={
                    resetFilters
                  }
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[var(--erp-tone-7a4e73)] dark:bg-[var(--erp-tone-493658)] px-4 py-2.5 text-xs font-bold text-white shadow-[0_7px_20px_rgba(82,122,107,0.2)] transition hover:bg-[var(--erp-tone-674962)] dark:hover:bg-[var(--erp-tone-58416b)] hover:shadow-[0_10px_25px_rgba(82,122,107,0.25)]"
                >
                  <RefreshCw
                    size={13}
                  />
                  Bersihkan Filter
                </button>
              )}

            </div>
          ) : (
            <div className="overflow-x-auto">

              <table className="w-full min-w-[1800px]">

                <thead className="border-b border-[#D8E2D9] dark:border-[var(--erp-tone-44374e)] bg-[#EAF0E9] dark:bg-[var(--erp-tone-291e31)]">

                  <tr>

                    {[
                      [
                        "No",
                        "left",
                      ],
                      [
                        "Sumber",
                        "left",
                      ],
                      [
                        "Purchase",
                        "left",
                      ],
                      [
                        "Supplier",
                        "left",
                      ],
                      [
                        "Outlet",
                        "left",
                      ],
                      [
                        "Tanggal Invoice",
                        "left",
                      ],
                      [
                        "Tanggal Pembayaran",
                        "left",
                      ],
                      [
                        "Tempo",
                        "left",
                      ],
                      [
                        "Jatuh Tempo",
                        "left",
                      ],
                      [
                        "Total",
                        "right",
                      ],
                      [
                        "Dibayar",
                        "right",
                      ],
                      [
                        "Sisa Hutang",
                        "right",
                      ],
                      [
                        "Status",
                        "center",
                      ],
                      [
                        "Aksi",
                        "center",
                      ],
                    ].map(
                      ([
                        label,
                        align,
                      ]) => (
                        <th
                          key={
                            label
                          }
                          className={`px-5 py-4 text-${align} text-[9px] font-black uppercase tracking-[0.16em] text-[#746572] dark:text-[#A5BEAF]`}
                        >
                          {label}
                        </th>
                      )
                    )}

                  </tr>

                </thead>

                <tbody className="divide-y divide-[#EDF1EC] dark:divide-[#44374E]">

                  {filteredRows.map(
                    (
                      row,
                      index
                    ) => {
                      const purchase =
                        row.purchase;

                      const dueTime =
                        row.dueDate
                          ? new Date(
                              row.dueDate
                            ).getTime()
                          : NaN;

                      const overdue =
                        row.remaining >
                          0 &&
                        Number.isFinite(
                          dueTime
                        ) &&
                        dueTime <
                          Date.now();

                      // Nomor PO menentukan modul detail: PO pusat dan OP outlet.
                      const purchaseNumber = String(purchase.number ?? "").trim().toUpperCase();
                      const purchaseHref = purchaseNumber.startsWith("PO-")
                        ? `/purchase/${purchase.id}`
                        : purchaseNumber.startsWith("OP-")
                          ? `/outlet/purchase/${purchase.id}`
                          : row.source === "PUSAT"
                            ? `/purchase/${purchase.id}`
                            : `/outlet/purchase/${purchase.id}`;

                      return (
                        <tr
                          key={
                            row.sourceKey
                          }
                          className="group relative transition duration-200 hover:bg-[#FFF9F1] dark:bg-[var(--erp-tone-1e1624)] dark:hover:bg-[#49391F]/45"
                        >

                          {/* PAID: overlay centered across the entire document row. */}
                          <td className="whitespace-nowrap px-5 py-4">
                            {row.status === "LUNAS" && (
                              <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center overflow-hidden">
                                <div className="flex -rotate-12 flex-col items-center justify-center rounded-md border-[3px] border-double border-red-700 px-5 py-1 text-red-700 opacity-40 dark:border-red-400 dark:text-red-400 dark:opacity-50">
                                  <span className="text-3xl font-black leading-none tracking-[0.16em]">PAID</span>
                                  <span className="text-[9px] font-extrabold leading-tight tracking-[0.22em]">LUNAS</span>
                                </div>
                              </div>
                            )}

                            <span className="text-xs font-extrabold text-slate-300 dark:text-[#82697E] group-hover:text-[#C8792A]">
                              {String(
                                index +
                                  1
                              ).padStart(
                                2,
                                "0"
                              )}
                            </span>

                          </td>

                          {/* SOURCE */}

                          <td className="whitespace-nowrap px-5 py-4">
                            <SourceBadge
                              source={
                                row.source
                              }
                            />
                          </td>

                          {/* PURCHASE */}

                          <td className="px-5 py-4">

                            <div>

                              <div className="flex items-center gap-2">

                                <Link
                                  href={purchaseHref}
                                  className="group/po inline-flex min-h-8 items-center gap-2 rounded-lg border border-[#F2C58F] bg-[#FFF4E6] dark:bg-[#49391F]/55 px-2.5 py-1.5 text-[11px] font-black tracking-[0.01em] text-[#B85C12] shadow-[0_2px_7px_rgba(184,92,18,0.08)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D97721] hover:bg-[#FFE8CC] dark:bg-[#59401F] hover:text-[#91440B] hover:shadow-[0_5px_14px_rgba(184,92,18,0.16)] focus:outline-none focus:ring-4 focus:ring-[#F59E0B]/20"
                                  title={`Buka dokumen ${purchase.number || purchase.id}`}
                                >
                                  {purchase.number || "-"}
                                  <ArrowUpRight size={13} className="transition-transform group-hover/po:translate-x-0.5 group-hover/po:-translate-y-0.5" />
                                </Link>

                              </div>

                              <p className="mt-1 text-[9px] font-medium text-slate-400 dark:text-[#8DA99A]">
                                {row.source ===
                                "PUSAT"
                                  ? "PO Pusat"
                                  : "PO Outlet"}{" "}
                                · ID #
                                {
                                  purchase.id
                                }
                              </p>

                              <p className="mt-1 text-[9px] font-extrabold text-[#433251] dark:text-[#9BD5B5]">
                                Payable #
                                {
                                  row.payableId
                                }
                              </p>

                              {row.invoiceNumber && (
                                <p className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-slate-50 dark:bg-[var(--erp-tone-221929)] px-1.5 py-0.5 text-[9px] font-medium text-slate-400 dark:text-[#8DA99A]">
                                  <ReceiptText
                                    size={9}
                                  />
                                  {
                                    row.invoiceNumber
                                  }
                                </p>
                              )}

                            </div>

                          </td>

                          {/* SUPPLIER */}

                          <td className="px-5 py-4">

                            <div className="flex items-start gap-2.5">

                              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-[var(--erp-tone-2c2035)] text-slate-500 dark:text-[#A5BEAF]">
                                <Landmark
                                  size={14}
                                />
                              </div>

                              <div className="min-w-0">

                                <p className="max-w-[190px] truncate text-sm font-bold text-slate-700 dark:text-[#DEDAE2]">
                                  {row.supplier
                                    ?.name ||
                                    "-"}
                                </p>

                                {row.supplier
                                  ?.code && (
                                  <p className="mt-1 text-[9px] font-medium text-slate-400 dark:text-[#8DA99A]">
                                    {
                                      row
                                        .supplier
                                        .code
                                    }
                                  </p>
                                )}

                                {row.supplier
                                  ?.tempoDays !=
                                  null && (
                                  <p className="mt-1 text-[9px] font-medium text-slate-400 dark:text-[#8DA99A]">
                                    Master tempo:{" "}
                                    <b className="text-slate-500 dark:text-[#A5BEAF]">
                                      {
                                        row
                                          .supplier
                                          .tempoDays
                                      }
                                    </b>{" "}
                                    hari
                                  </p>
                                )}

                              </div>

                            </div>

                          </td>

                          {/* OUTLET */}

                          <td className="px-5 py-4">

                            {row.source ===
                            "OUTLET" ? (
                              <div>

                                <p className="max-w-[180px] truncate text-sm font-bold text-slate-700 dark:text-[#DEDAE2]">
                                  {row.outlet
                                    ?.name ||
                                    "-"}
                                </p>

                                {row.outlet
                                  ?.code && (
                                  <p className="mt-1 text-[9px] font-medium text-slate-400 dark:text-[#8DA99A]">
                                    {
                                      row
                                        .outlet
                                        .code
                                    }
                                  </p>
                                )}

                              </div>
                            ) : (
                              <span className="text-sm text-slate-300 dark:text-[#82697E]">
                                —
                              </span>
                            )}

                          </td>

                          {/* TANGGAL */}

                          <td className="whitespace-nowrap px-5 py-4">

                            <p className="text-sm font-bold text-slate-600 dark:text-[#C1D6C9]">
                              {formatDate(
                                row.invoiceDate
                              )}
                            </p>

                            <p className="mt-1 text-[8px] font-extrabold uppercase tracking-[0.12em] text-slate-400 dark:text-[#8DA99A]">
                              Invoice
                            </p>
                            {row.tempoBasis === "INVOICE_EXCHANGE_DATE" && (
                              <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1.5 dark:border-emerald-800 dark:bg-emerald-950/40">
                                <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                                  {row.invoiceExchangeDate ? formatDate(row.invoiceExchangeDate) : "Menunggu tukar faktur"}
                                </p>
                                <p className="text-[9px] font-semibold text-emerald-700 dark:text-emerald-400">Tukar Faktur</p>
                              </div>
                            )}

                          </td>

                          {/* TANGGAL PEMBAYARAN / PELUNASAN */}

                          <td className="whitespace-nowrap px-5 py-4">
                            {row.paid > 0 && row.paidAt ? (
                              <div>
                                <p className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-extrabold text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300">
                                  <CheckCircle2 size={12} />
                                  {formatDate(row.paidAt)}
                                </p>
                                <p className="mt-1 text-[8px] font-extrabold uppercase tracking-[0.12em] text-emerald-600 dark:text-emerald-400">
                                  Lunas
                                </p>
                              </div>
                            ) : (
                              <span className="text-sm text-slate-300 dark:text-[#82697E]">—</span>
                            )}
                          </td>

                          {/* TEMPO */}

                          <td className="whitespace-nowrap px-5 py-4">

                            {row.tempoDays !==
                            null ? (
                              <div>

                                <p
                                  className={`text-sm font-extrabold ${
                                    row.tempoDays <=
                                    0
                                      ? "text-[#B87931] dark:text-[#E8BD7D]"
                                      : "text-slate-700 dark:text-[#DEDAE2]"
                                  }`}
                                >
                                  {formatTempo(
                                    row.tempoDays
                                  )}
                                </p>

                                <p className="mt-1 text-[8px] font-extrabold uppercase tracking-[0.12em] text-slate-400 dark:text-[#8DA99A]">
                                  Snapshot
                                </p>

                              </div>
                            ) : (
                              <span className="text-sm text-slate-300 dark:text-[#82697E]">
                                —
                              </span>
                            )}

                          </td>

                          {/* DUE DATE */}

                          <td className="whitespace-nowrap px-5 py-4">

                            {row.dueDate ? (
                              <div>

                                <p
                                  className={`text-sm font-extrabold ${
                                    overdue
                                      ? "text-red-600 dark:text-red-300"
                                      : "text-slate-600 dark:text-[#C1D6C9]"
                                  }`}
                                >
                                  {formatDate(
                                    row.dueDate
                                  )}
                                </p>

                                {overdue ? (
                                  <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-red-50 dark:bg-red-950/35 px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-wide text-red-500 dark:text-red-300">

                                    <AlertCircle
                                      size={
                                        9
                                      }
                                    />

                                    Jatuh tempo

                                  </span>
                                ) : (
                                  <span className="mt-1 inline-flex items-center gap-1 text-[8px] font-medium uppercase tracking-wide text-slate-400 dark:text-[#8DA99A]">

                                    <Clock3
                                      size={
                                        9
                                      }
                                    />

                                    Belum jatuh tempo

                                  </span>
                                )}

                              </div>
                            ) : (
                              <span className="text-sm text-slate-300 dark:text-[#82697E]">
                                —
                              </span>
                            )}

                          </td>

                          {/* TOTAL */}

                          <td className="whitespace-nowrap px-5 py-4 text-right">

                            <span className="text-sm font-extrabold text-slate-700 dark:text-[#DEDAE2]">
                              {formatRupiah(
                                row.total
                              )}
                            </span>

                          </td>

                          {/* PAID */}

                          <td className="whitespace-nowrap px-5 py-4 text-right">

                            <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-300">
                              {formatRupiah(
                                row.paid
                              )}
                            </span>

                          </td>

                          {/* REMAINING */}

                          <td className="whitespace-nowrap px-5 py-4 text-right">

                            <div>

                              <span
                                className={`text-sm font-black ${
                                  row.remaining >
                                  0
                                    ? "text-red-600 dark:text-red-300"
                                    : "text-emerald-600 dark:text-emerald-300"
                                }`}
                              >
                                {formatRupiah(
                                  row.remaining
                                )}
                              </span>

                              {row.remaining >
                                0 && (
                                <div className="mt-1 h-1 w-20 overflow-hidden rounded-full bg-red-100 dark:bg-red-950/55">

                                  <div
                                    className="h-full rounded-full bg-red-400"
                                    style={{
                                      width: `${Math.min(
                                        100,
                                        Math.max(
                                          0,
                                          (row.remaining /
                                            Math.max(
                                              row.total,
                                              1
                                            )) *
                                            100
                                        )
                                      )}%`,
                                    }}
                                  />

                                </div>
                              )}

                            </div>

                          </td>

                          {/* STATUS */}

                          <td className="whitespace-nowrap px-5 py-4 text-center">

                            <div className="flex flex-col items-center gap-2">
                              <StatusBadge status={row.status} />
                            </div>

                          </td>

                          {/* AKSI */}

                          <td className="whitespace-nowrap px-5 py-4 text-center">
                            <div className="flex flex-col items-center gap-2">
                            {row.paid > 0 && (row.status === "LUNAS" || row.status === "SEBAGIAN") && (
                              <button type="button" onClick={() => void downloadReceipt(row)}
                                title="Unduh struk ringkasan pembayaran"
                                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200 dark:hover:bg-emerald-900">
                                <ReceiptText size={14} /> Struk <FileDown size={13} />
                              </button>
                            )}

                            {row.source === "PUSAT" && (row.purchase as Purchase).paymentMethod === "TEMPO" && row.paid <= 0 && row.remaining > 0 &&
                              ["ADMIN", "ADMIN_PUSAT", "FINANCE"].includes(userContext.role) && (
                              <button type="button" onClick={() => {
                                setCentralTermsRow(row);
                                setCentralBasis(row.tempoBasis === "INVOICE_EXCHANGE_DATE" ? "INVOICE_EXCHANGE_DATE" : "PO_DATE");
                                setCentralExchange(row.invoiceExchangeDate?.slice(0, 10) || "");
                                setCentralTermsError("");
                              }} className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200">
                                Atur Perhitungan Tempo
                              </button>
                            )}
                            {row.tempoBasis === "INVOICE_EXCHANGE_DATE" && !row.invoiceExchangeDate && row.remaining > 0 ? (
                              <div className="flex flex-col items-center gap-2">
                                <span className="rounded-lg bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-200">Menunggu Tukar Faktur</span>
                                {row.source === "OUTLET" && ["ADMIN", "ADMIN_PUSAT", "FINANCE", "OUTLET_ADMIN"].includes(userContext.role) && (
                                  <button type="button" onClick={() => { setExchangeRow(row); setExchangeDate(""); setExchangeError(""); }}
                                    className="rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800">Catat Tukar Faktur</button>
                                )}
                              </div>
                            ) : row.remaining <=
                            0 ? (
                              <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50 dark:bg-emerald-950/35 px-3 py-2 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                                <CheckCircle2
                                  size={12}
                                />
                                Lunas
                              </span>
                            ) : !canPay ? (
                              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[var(--erp-tone-44374e)] bg-slate-50 dark:bg-[var(--erp-tone-221929)] px-3 py-2 text-[10px] font-bold text-slate-400 dark:text-[#8DA99A]">
                                <LockKeyhole
                                  size={12}
                                />
                                Tidak tersedia
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openPaymentModal(row)}
                                className="group/pay inline-flex items-center gap-1.5 rounded-xl bg-[var(--erp-tone-433251)] dark:bg-[var(--erp-tone-58416b)] px-3.5 py-2 text-[10px] font-extrabold text-white shadow-[0_5px_14px_rgba(24,53,45,0.20)] transition hover:-translate-y-0.5 hover:bg-[var(--erp-tone-281d30)] dark:hover:bg-[var(--erp-tone-3c2c49)] hover:shadow-[0_8px_18px_rgba(24,53,45,0.28)]"
                              >
                                <CreditCard
                                  size={12}
                                  className="transition group-hover/pay:scale-110"
                                />
                                Bayar
                              </button>
                            )}

                            </div>
                          </td>

                        </tr>
                      );
                    }
                  )}

                </tbody>

                {/* FOOTER */}

                <tfoot className="border-t border-slate-200 dark:border-[var(--erp-tone-44374e)] bg-slate-50 dark:bg-[var(--erp-tone-221929)]">

                  <tr>

                    <td
                      colSpan={
                        8
                      }
                      className="px-5 py-4 text-right text-[9px] font-black uppercase tracking-[0.16em] text-[#746572] dark:text-[#A5BEAF]"
                    >
                      Total Hasil Filter
                    </td>

                    <td className="px-5 py-4 text-right text-sm font-black text-slate-800 dark:text-[#ECE9EE]">
                      {formatRupiah(
                        filteredTotals.total
                      )}
                    </td>

                    <td className="px-5 py-4 text-right text-sm font-black text-emerald-600 dark:text-emerald-300">
                      {formatRupiah(
                        filteredTotals.paid
                      )}
                    </td>

                    <td className="px-5 py-4 text-right text-sm font-black text-red-600 dark:text-red-300">
                      {formatRupiah(
                        filteredTotals.remaining
                      )}
                    </td>

                    <td
                      colSpan={
                        2
                      }
                    />

                  </tr>

                </tfoot>

              </table>

            </div>
          )}

        </section>

        {/* ==================================================
            FOOTNOTE
        ================================================== */}

        <div className="mt-4 rounded-[22px] border border-slate-200 dark:border-[var(--erp-tone-44374e)]/80 bg-card dark:bg-[var(--erp-tone-1e1624)] px-5 py-4 shadow-sm">

          <div className="flex items-start gap-3">

            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-tone-7a4e73)] dark:bg-[var(--erp-tone-493658)]/10 dark:bg-[var(--erp-tone-7a4e73)] dark:bg-[var(--erp-tone-493658)]/20 text-[#433251] dark:text-[#9BD5B5]">
              <AlertCircle
                size={15}
              />
            </div>

            <div className="text-[11px] leading-5 text-slate-500 dark:text-[#A5BEAF]">

              <p>
                <b className="text-slate-700 dark:text-[#DEDAE2]">
                  PurchasePayable
                </b>{" "}
                adalah sumber resmi untuk Total, Dibayar, Sisa Hutang, dan Status.
              </p>

              <p className="mt-1.5">
                <b className="text-slate-700 dark:text-[#DEDAE2]">
                  Tempo
                </b>{" "}
                mengambil nilai dari{" "}
                <b className="text-slate-700 dark:text-[#DEDAE2]">
                  tempoDays
                </b>{" "}
                yang dikirim API. Jika tidak tersedia, sistem menggunakan tempo dari Supplier, kemudian menggunakan selisih Invoice dengan Jatuh Tempo sebagai fallback.
              </p>

              <p className="mt-1.5">
                <b className="text-slate-700 dark:text-[#DEDAE2]">
                  Jatuh Tempo
                </b>{" "}
                menggunakan langsung{" "}
                <b className="text-slate-700 dark:text-[#DEDAE2]">
                  PurchasePayable.dueDate
                </b>{" "}
                yang tersimpan. Sistem tidak menghitung ulang jatuh tempo transaksi lama berdasarkan Master Supplier saat ini.
              </p>

              <p className="mt-1.5">
                <b className="text-slate-700 dark:text-[#DEDAE2]">
                  Pembayaran TEMPO
                </b>{" "}
                bukan dilakukan dengan membuat payable baru dari halaman pembayaran. Payable TEMPO harus sudah terbentuk saat proses Receipt, kemudian pembayaran berikutnya melakukan settlement terhadap payable tersebut.
              </p>

              {outletAdmin && (
                <p className="mt-1.5">
                  <b className="text-[#A85B19] dark:text-[#F0BE7A]">
                    Admin Outlet:
                  </b>{" "}
                  data dibatasi berdasarkan outlet yang terhubung dengan session user. Purchase Pusat dan outlet lain tidak ditampilkan.
                </p>
              )}

              {centerAdmin && (
                <p className="mt-1.5">
                  <b className="text-blue-700">
                    Admin Pusat:
                  </b>{" "}
                  dapat memonitor Purchase Pusat dan Purchase Outlet serta membuka proses pembayaran untuk payable yang masih memiliki outstanding.
                </p>
              )}

            </div>

          </div>

        </div>

      </main>

      {/* ==================================================
          PREMIUM PAYMENT MODAL
      ================================================== */}
      {centralTermsRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Penghitungan tempo pusat">
          <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-emerald-200 bg-card shadow-2xl dark:border-emerald-900 dark:bg-zinc-950">
            <div className="border-b border-emerald-200 bg-emerald-50 p-6 dark:border-emerald-900 dark:bg-emerald-950/50">
              <p className="text-xs font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-300">Purchase Pusat · TEMPO</p>
              <h2 className="mt-2 text-2xl font-bold text-emerald-950 dark:text-emerald-100">Penghitungan jatuh tempo</h2>
              <p className="mt-1 text-sm text-emerald-800 dark:text-emerald-300">Invoice {centralTermsRow.invoiceNumber} · {centralTermsRow.tempoDays ?? 0} hari</p>
            </div>
            <div className="space-y-3 p-6">
              <p className="text-sm text-zinc-600 dark:text-zinc-300">Pilih dasar tanggal untuk menghitung jatuh tempo.</p>
              {(["PO_DATE", "INVOICE_EXCHANGE_DATE"] as const).map(basis => (
                <button key={basis} type="button" onClick={() => setCentralBasis(basis)}
                  className={"w-full rounded-2xl border p-4 text-left transition " + (centralBasis === basis
                    ? "border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
                    : "border-zinc-200 text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900")}>
                  <span className="block font-bold">{basis === "PO_DATE" ? "Dari tanggal dokumen" : "Dari tukar faktur"}</span>
                  <span className="mt-1 block text-xs">{basis === "PO_DATE" ? "Tanggal PO + jumlah hari tempo." : "Tanggal tukar faktur + jumlah hari tempo."}</span>
                </button>
              ))}
              {centralBasis === "INVOICE_EXCHANGE_DATE" && (
                <label className="block text-sm font-semibold text-zinc-700 dark:text-zinc-200">
                  Tanggal tukar faktur (boleh dikosongkan jika belum terjadi)
                  <input type="date" value={centralExchange} onChange={e => setCentralExchange(e.target.value)}
                    className="mt-2 block w-full rounded-xl border border-zinc-300 bg-card p-3 dark:border-zinc-700 dark:bg-zinc-900" />
                </label>
              )}
              {centralTermsError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{centralTermsError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" disabled={savingCentralTerms} onClick={() => setCentralTermsRow(null)} className="rounded-xl border border-zinc-300 px-4 py-2 dark:border-zinc-700">Batal</button>
                <button type="button" disabled={savingCentralTerms} onClick={saveCentralTerms} className="rounded-xl bg-emerald-700 px-4 py-2 font-bold text-white hover:bg-emerald-800 disabled:opacity-50">{savingCentralTerms ? "Menyimpan..." : "Simpan Tempo"}</button>
              </div>
            </div>
          </div>
        </div>
      )}
      {exchangeRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Catat Tukar Faktur">
          <div className="w-full max-w-md rounded-2xl border border-emerald-200 bg-card p-6 shadow-2xl dark:border-emerald-900 dark:bg-[var(--erp-tone-1d1623)] dark:text-emerald-50">
            <h2 className="text-xl font-bold">Catat Tukar Faktur</h2>
            <p className="mt-2 text-sm">Invoice {exchangeRow.invoiceNumber} · {exchangeRow.tempoDays} hari tempo</p>
            <label className="mt-4 block text-sm font-semibold">Tanggal Tukar Faktur
              <input type="date" value={exchangeDate} onChange={(e) => setExchangeDate(e.target.value)}
                className="mt-2 block w-full rounded-xl border border-emerald-300 bg-transparent p-3" />
            </label>
            {exchangeError && <p className="mt-2 text-sm text-red-600">{exchangeError}</p>}
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" disabled={savingExchange} onClick={() => setExchangeRow(null)} className="rounded-xl border px-4 py-2">Batal</button>
              <button type="button" disabled={!exchangeDate || savingExchange} onClick={saveExchange} className="rounded-xl bg-emerald-700 px-4 py-2 font-bold text-white disabled:opacity-50">{savingExchange ? "Menyimpan..." : "Simpan Tukar Faktur"}</button>
            </div>
          </div>
        </div>
      )}

      {paymentModalRow && canPay && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-[#071B2D]/60 p-3 backdrop-blur-md sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closePaymentModal();
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-modal-title"
            className="relative flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-[26px] border border-[var(--erp-tone-44374e)] dark:border-[var(--erp-tone-44374e)] bg-card dark:bg-[var(--erp-tone-1e1624)] shadow-[0_30px_100px_rgba(0,0,0,0.28)]"
          >
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[var(--erp-tone-281d30)] via-[var(--erp-tone-433251)] to-[#8CB5A6]" />

            <header className="flex items-start justify-between gap-4 border-b border-[#DFE9E0] dark:border-[var(--erp-tone-44374e)] bg-gradient-to-r from-[#F5F8F5] via-white to-white dark:from-[var(--erp-tone-291e31)] dark:via-[var(--erp-tone-1e1624)] dark:to-[var(--erp-tone-1e1624)] px-5 py-5 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--erp-tone-281d30)] text-white shadow-lg shadow-[#281D30]/20">
                  <CreditCard size={22} />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="payment-modal-title"
                      className="text-lg font-black tracking-tight text-[#281D30] dark:text-[#D7D1DB]"
                    >
                      Proses Pembayaran
                    </h2>
                    <span className="rounded-full bg-[var(--erp-panel-tone-eeecf0)] dark:bg-[var(--erp-tone-291e31)] px-2.5 py-1 text-[8px] font-extrabold tracking-[0.12em] text-[#433251] dark:text-[#9BD5B5]">
                      PAYMENT
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-5 text-slate-400 dark:text-[#8DA99A]">
                    Catat pembayaran supplier untuk invoice yang dipilih.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closePaymentModal}
                disabled={savingPayment}
                aria-label="Tutup modal pembayaran"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-[var(--erp-tone-44374e)] bg-card dark:bg-[var(--erp-tone-1e1624)] text-slate-400 dark:text-[#8DA99A] transition hover:border-red-200 dark:border-red-900/70 hover:bg-red-50 dark:bg-red-950/35 hover:text-red-600 dark:text-red-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <X size={17} />
              </button>
            </header>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
              <div className="rounded-2xl border border-[#D7E5DA] dark:border-[var(--erp-tone-44374e)] bg-gradient-to-br from-[#F4F8F4] via-white to-[#F7FAF7] dark:from-[var(--erp-tone-291e31)] dark:via-[var(--erp-tone-1e1624)] dark:to-[var(--erp-tone-221929)] p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--erp-tone-d3cdd8)] dark:border-[var(--erp-tone-44374e)] bg-[var(--erp-panel-tone-eeecf0)] dark:bg-[var(--erp-tone-291e31)] px-2.5 py-1 text-[9px] font-extrabold tracking-wide text-[#433251] dark:text-[#9BD5B5]">
                      {paymentModalRow.source === "PUSAT" ? (
                        <Building2 size={11} />
                      ) : (
                        <Store size={11} />
                      )}
                      PURCHASE {paymentModalRow.source}
                    </span>
                    <p className="mt-3 truncate text-sm font-black text-[#281D30] dark:text-[#D7D1DB]">
                      {paymentModalRow.purchase.number || "-"}
                    </p>
                    <p className="mt-1 truncate text-xs font-semibold text-slate-500 dark:text-[#A5BEAF]">
                      {paymentModalRow.supplier?.name || "Supplier tidak diketahui"}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-400 dark:text-[#8DA99A]">
                      Invoice: {paymentModalRow.invoiceNumber || `PAYABLE-${paymentModalRow.payableId}`}
                    </p>
                  </div>

                  <div className="min-w-[150px] rounded-xl border border-red-100 dark:border-red-900/60 bg-card dark:bg-[var(--erp-tone-1e1624)] px-3.5 py-3 text-right shadow-sm">
                    <p className="text-[8px] font-extrabold uppercase tracking-[0.14em] text-slate-400 dark:text-[#8DA99A]">
                      Outstanding
                    </p>
                    <p className="mt-1 text-base font-black tracking-tight text-red-600 dark:text-red-300">
                      {formatRupiah(paymentModalRow.remaining)}
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#E3EDF5] dark:border-[var(--erp-tone-44374e)] pt-4">
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-wide text-slate-400 dark:text-[#8DA99A]">
                      Total Invoice
                    </p>
                    <p className="mt-1 text-xs font-extrabold text-slate-700 dark:text-[#DEDAE2]">
                      {formatRupiah(paymentModalRow.total)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-wide text-slate-400 dark:text-[#8DA99A]">
                      Sudah Dibayar
                    </p>
                    <p className="mt-1 text-xs font-extrabold text-emerald-600 dark:text-emerald-300">
                      {formatRupiah(paymentModalRow.paid)}
                    </p>
                  </div>
                </div>
              </div>

              {paymentError && (
                <div className="flex items-start gap-2.5 rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/35 px-3.5 py-3 text-xs font-semibold leading-5 text-red-700 dark:text-red-300">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  <span>{paymentError}</span>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-500 dark:text-[#A5BEAF]">
                    Nominal Pembayaran <span className="text-red-500 dark:text-red-300">*</span>
                  </span>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-black text-[#433251] dark:text-[#9BD5B5]">
                      Rp
                    </span>
                    <input
                      type="number"
                      min="1"
                      max={paymentModalRow.remaining}
                      step="any"
                      value={paymentAmount}
                      onChange={(event) => {
                        setPaymentAmount(event.target.value);
                        setPaymentError("");
                      }}
                      placeholder="Masukkan nominal pembayaran"
                      className="h-12 w-full rounded-xl border border-[#D5E2D8] dark:border-[var(--erp-tone-44374e)] bg-[#F7FAF7] dark:bg-[var(--erp-tone-1e1624)] pl-10 pr-3 text-sm font-extrabold text-[#281D30] dark:text-[#D7D1DB] outline-none transition placeholder:font-medium placeholder:text-slate-300 dark:text-[#82697E] dark:placeholder:text-[#82697E] focus:border-[var(--erp-tone-433251)] focus:bg-white dark:bg-[var(--erp-tone-1e1624)] dark:focus:bg-[var(--erp-tone-1e1624)] focus:ring-4 focus:ring-[var(--erp-tone-433251)]/10"
                    />
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[9px] text-slate-400 dark:text-[#8DA99A]">
                      Pembayaran tidak boleh melebihi sisa hutang.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentAmount(String(paymentModalRow.remaining));
                        setPaymentError("");
                      }}
                      className="text-[9px] font-extrabold text-[#433251] dark:text-[#9BD5B5] transition hover:text-[#281D30] dark:text-[#D7D1DB]"
                    >
                      Bayar penuh
                    </button>
                  </div>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-500 dark:text-[#A5BEAF]">
                    Metode Pembayaran <span className="text-red-500 dark:text-red-300">*</span>
                  </span>
                  <select
                    value={paymentMethod}
                    onChange={(event) => setPaymentMethod(event.target.value)}
                    className="h-11 w-full rounded-xl border border-[#D5E2D8] dark:border-[var(--erp-tone-44374e)] bg-[#F7FAF7] dark:bg-[var(--erp-tone-1e1624)] px-3 text-xs font-bold text-slate-700 dark:text-[#DEDAE2] outline-none transition focus:border-[var(--erp-tone-433251)] focus:bg-white dark:bg-[var(--erp-tone-1e1624)] dark:focus:bg-[var(--erp-tone-1e1624)] focus:ring-4 focus:ring-[var(--erp-tone-433251)]/10"
                  >
                    <option className="bg-[var(--erp-tone-1e1624)] text-[#DEDAE2]" value="TRANSFER">Transfer Bank</option>
                    <option className="bg-[var(--erp-tone-1e1624)] text-[#DEDAE2]" value="CASH">Tunai / Cash</option>
                    <option className="bg-[var(--erp-tone-1e1624)] text-[#DEDAE2]" value="PETTY_CASH">Petty Cash</option>
                    <option className="bg-[var(--erp-tone-1e1624)] text-[#DEDAE2]" value="COD">COD</option>
                    <option className="bg-[var(--erp-tone-1e1624)] text-[#DEDAE2]" value="CBD">CBD</option>
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-500 dark:text-[#A5BEAF]">
                    Tanggal Pembayaran <span className="text-red-500 dark:text-red-300">*</span>
                  </span>
                  <input
                    type="date"
                    value={paymentDate}
                    onChange={(event) => setPaymentDate(event.target.value)}
                    className="h-11 w-full rounded-xl border border-[#D5E2D8] dark:border-[var(--erp-tone-44374e)] bg-[#F7FAF7] dark:bg-[var(--erp-tone-1e1624)] px-3 text-xs font-bold text-slate-700 dark:text-[#DEDAE2] outline-none transition focus:border-[var(--erp-tone-433251)] focus:bg-white dark:bg-[var(--erp-tone-1e1624)] dark:focus:bg-[var(--erp-tone-1e1624)] focus:ring-4 focus:ring-[var(--erp-tone-433251)]/10"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-500 dark:text-[#A5BEAF]">
                    Nomor Referensi
                  </span>
                  <input
                    type="text"
                    value={paymentReference}
                    onChange={(event) => setPaymentReference(event.target.value)}
                    placeholder="No. transfer / bukti pembayaran (opsional)"
                    maxLength={120}
                    className="h-11 w-full rounded-xl border border-[#D5E2D8] dark:border-[var(--erp-tone-44374e)] bg-[#F7FAF7] dark:bg-[var(--erp-tone-1e1624)] px-3.5 text-xs font-semibold text-slate-700 dark:text-[#DEDAE2] outline-none transition placeholder:font-medium placeholder:text-slate-300 dark:text-[#82697E] dark:placeholder:text-[#82697E] focus:border-[var(--erp-tone-433251)] focus:bg-white dark:bg-[var(--erp-tone-1e1624)] dark:focus:bg-[var(--erp-tone-1e1624)] focus:ring-4 focus:ring-[var(--erp-tone-433251)]/10"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-500 dark:text-[#A5BEAF]">
                    Catatan Pembayaran
                  </span>
                  <textarea
                    rows={3}
                    value={paymentRemarks}
                    onChange={(event) => setPaymentRemarks(event.target.value)}
                    placeholder="Tambahkan catatan jika diperlukan..."
                    maxLength={1000}
                    className="w-full resize-y rounded-xl border border-[#D5E2D8] dark:border-[var(--erp-tone-44374e)] bg-[#F7FAF7] dark:bg-[var(--erp-tone-1e1624)] px-3.5 py-3 text-xs font-medium leading-5 text-slate-700 dark:text-[#DEDAE2] outline-none transition placeholder:text-slate-300 dark:text-[#82697E] dark:placeholder:text-[#82697E] focus:border-[var(--erp-tone-433251)] focus:bg-white dark:bg-[var(--erp-tone-1e1624)] dark:focus:bg-[var(--erp-tone-1e1624)] focus:ring-4 focus:ring-[var(--erp-tone-433251)]/10"
                  />
                </label>
              </div>
            </div>

            <footer className="flex flex-col-reverse gap-2 border-t border-[#DFE9E0] dark:border-[var(--erp-tone-44374e)] bg-[#F7FAF7] dark:bg-[var(--erp-tone-221929)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p className="text-[9px] leading-4 text-slate-400 dark:text-[#8DA99A]">
                Data pembayaran akan diproses melalui sistem settlement Purchase Payable.
              </p>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={closePaymentModal}
                  disabled={savingPayment}
                  className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 dark:border-[var(--erp-tone-44374e)] bg-card dark:bg-[var(--erp-tone-1e1624)] px-4 text-xs font-bold text-slate-600 dark:text-[#C1D6C9] shadow-sm transition hover:bg-slate-50 dark:bg-[var(--erp-tone-221929)] dark:hover:bg-[var(--erp-tone-291e31)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => void submitPayment()}
                  disabled={savingPayment}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-433251)] dark:bg-[var(--erp-tone-58416b)] px-5 text-xs font-extrabold text-white shadow-lg shadow-[#433251]/20 transition hover:-translate-y-0.5 hover:bg-[var(--erp-tone-281d30)] dark:hover:bg-[var(--erp-tone-3c2c49)] hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {savingPayment ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      Memproses...
                    </>
                  ) : (
                    <>
                      <CreditCard size={14} />
                      Proses Pembayaran
                    </>
                  )}
                </button>
              </div>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
