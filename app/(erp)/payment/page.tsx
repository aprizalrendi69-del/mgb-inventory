"use client";

import { useEffect, useMemo, useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import {
  ArrowDownCircle,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CircleDollarSign,
  Clock3,
  CreditCard,
  Download,
  FileText,
  Landmark,
  LockKeyhole,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Wallet,
  X,
} from "lucide-react";

/*
===========================================================
PAYMENT PAGE — PREMIUM ERP
===========================================================

DATA
-----------------------------------------------------------
1. Payment
   -> histori pembayaran

2. PurchasePayable
   -> hutang TEMPO / outstanding supplier

3. Supplier Invoice
   -> invoice seluruh metode pembayaran

SCOPE
-----------------------------------------------------------
Purchase        = PUSAT
OutletPurchase  = OUTLET

ACCESS
-----------------------------------------------------------
ADMIN OUTLET:
- boleh melihat histori
- tidak boleh membuat pembayaran
- outlet dikunci ke outlet user

ADMIN / MANAGER / PURCHASING / ADMIN PUSAT:
- boleh membuat pembayaran
- dapat filter outlet

===========================================================
*/

/* =========================================================
   TYPES
========================================================= */

type PaymentMethod =
  | "PETTY_CASH"
  | "TRANSFER"
  | "CASH"
  | "COD"
  | "CBD"
  | string;

type PaymentStatus =
  | "UNPAID"
  | "PARTIAL"
  | "PAID"
  | string;

type PayableStatus =
  | "UNPAID"
  | "PARTIAL"
  | "PAID"
  | string;

type Supplier = {
  id: number;
  code: string;
  name: string;
};

type Outlet = {
  id: number;
  code: string;
  name: string;
};

type PurchaseReference = {
  id: number;
  number: string;
  purchaseDate?: string | null;
  supplier?: Supplier | null;
  outlet?: Outlet | null;
};

type Payable = {
  id: number;

  invoiceNumber?: string | null;
  invoiceDate?: string | null;
  dueDate?: string | null;

  amount: number;
  paidAmount: number;
  outstanding: number;

  status: PayableStatus;

  supplier?: Supplier | null;
  outlet?: Outlet | null;

  purchaseId?: number | null;
  outletPurchaseId?: number | null;

  purchase?: PurchaseReference | null;
  outletPurchase?: PurchaseReference | null;

  source?: "PURCHASE" | "OUTLET_PURCHASE" | string;
  transactionNumber?: string | null;
  supplierName?: string | null;
  outletName?: string | null;
};

type Payment = {
  id: number;

  number: string;

  payableId?: number | null;

  paymentDate: string;

  amount: number;

  method: PaymentMethod;

  referenceNumber?: string | null;

  remarks?: string | null;

  invoiceNumber?: string | null;
  invoiceDate?: string | null;

  purchaseId?: number | null;
  outletPurchaseId?: number | null;

  purchaseNumber?: string | null;
  outletPurchaseNumber?: string | null;

  supplier?: Supplier | null;
  supplierName?: string | null;
  supplierCode?: string | null;

  outlet?: Outlet | null;
  outletName?: string | null;

  payable?: Payable | null;
};

type EnrichedPayment = Payment & {
  payable: Payable | null;
};

type PaidReceiptDocument = {
  key: string;
  payment: EnrichedPayment;
  relatedPayments: EnrichedPayment[];
  invoiceNumber: string;
  supplierName: string;
  supplierCode: string;
  scope: TransactionScope;
  outletName: string;
  purchaseNumber: string;
  invoiceAmount: number;
  paidAmount: number;
};

type TransactionScope =
  | "PUSAT"
  | "OUTLET"
  | "UNKNOWN";

type UserInfo = {
  id: number;
  fullname?: string;
  role: string;
  outletId?: number | null;
};

/* =========================================================
   FORMAT
========================================================= */

function formatRupiah(value: number) {
  const numeric = Number(value || 0);

  if (!Number.isFinite(numeric)) {
    return "0";
  }

  return numeric.toLocaleString("id-ID", {
    maximumFractionDigits: 6,
  });
}

function parseRupiah(value: string | number) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }

  let raw = String(value ?? "")
    .trim()
    .replace(/\s/g, "")
    .replace(/^Rp\.?/i, "");

  if (!raw) return 0;

  // Support Indonesian decimal input:
  //   0,4       -> 0.4
  //   0.4       -> 0.4
  //   1.234,56  -> 1234.56
  //   1,234.56  -> 1234.56
  // The last separator is treated as the decimal separator when
  // both separators are present. A single separator followed by
  // 1-2 digits is also treated as a decimal separator.
  raw = raw.replace(/[^0-9,.-]/g, "");

  const negative = raw.startsWith("-");
  raw = raw.replace(/-/g, "");

  const lastComma = raw.lastIndexOf(",");
  const lastDot = raw.lastIndexOf(".");
  const lastSeparator = Math.max(lastComma, lastDot);

  let normalized = raw;

  if (lastSeparator >= 0) {
    const fraction = raw.slice(lastSeparator + 1);
    const separatorCount =
      (raw.match(/,/g)?.length ?? 0) +
      (raw.match(/\./g)?.length ?? 0);

    if (separatorCount > 1 || fraction.length <= 2) {
      const integerPart = raw
        .slice(0, lastSeparator)
        .replace(/[,.]/g, "");
      const decimalPart = fraction.replace(/[,.]/g, "");

      normalized =
        decimalPart.length > 0
          ? `${integerPart || "0"}.${decimalPart}`
          : integerPart || "0";
    } else {
      normalized = raw.replace(/[,.]/g, "");
    }
  }

  const parsed = Number(
    `${negative ? "-" : ""}${normalized}`
  );

  return Number.isFinite(parsed) ? parsed : 0;
}

function sanitizeRupiahInput(value: string) {
  let raw = String(value ?? "")
    .replace(/\s/g, "")
    .replace(/^Rp\.?/i, "")
    .replace(/[^0-9,.]/g, "");

  if (!raw) return "";

  // Use comma as the Indonesian decimal separator in the UI.
  // A dot is accepted from keyboard/paste and normalized to comma.
  raw = raw.replace(/\./g, ",");

  const firstComma = raw.indexOf(",");

  if (firstComma >= 0) {
    const integerPart = raw
      .slice(0, firstComma)
      .replace(/,/g, "");
    const decimalPart = raw
      .slice(firstComma + 1)
      .replace(/,/g, "");

    return `${integerPart || "0"},${decimalPart}`;
  }

  return raw;
}

function formatPaymentInput(value: number) {
  const numeric = Number(value);

  if (!Number.isFinite(numeric)) return "";

  const fixed = numeric.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
  const [integerPart, decimalPart] = fixed.split(".");

  return decimalPart
    ? `${integerPart},${decimalPart}`
    : integerPart;
}

function formatDate(value?: string | null) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(value?: string | null) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/* =========================================================
   LABEL
========================================================= */

function getPaymentMethodLabel(method: string) {
  switch (method) {
    case "PETTY_CASH":
      return "PETTY CASH";

    case "TRANSFER":
      return "TRANSFER";

    case "CASH":
      return "CASH";

    case "COD":
      return "COD";

    case "CBD":
      return "CBD";

    default:
      return method || "-";
  }
}

function getPaymentStatusLabel(status: string) {
  switch (status) {
    case "UNPAID":
      return "BELUM BAYAR";

    case "PARTIAL":
      return "SEBAGIAN";

    case "PAID":
      return "LUNAS";

    default:
      return status || "-";
  }
}

/* =========================================================
   STATUS
========================================================= */

function normalizePayableStatus(
  status: unknown,
  outstanding: number,
  paidAmount: number
): PayableStatus {
  const raw = String(status || "")
    .trim()
    .toUpperCase();

  if (
    raw === "PAID" ||
    raw === "LUNAS" ||
    raw === "FULLY_PAID"
  ) {
    return "PAID";
  }

  if (
    raw === "PARTIAL" ||
    raw === "SEBAGIAN" ||
    raw === "PARTIALLY_PAID"
  ) {
    return "PARTIAL";
  }

  if (
    raw === "UNPAID" ||
    raw === "BELUM BAYAR" ||
    raw === "BELUM_BAYAR" ||
    raw === "OPEN" ||
    raw === "PENDING"
  ) {
    if (outstanding <= 0) return "PAID";

    if (paidAmount > 0) return "PARTIAL";

    return "UNPAID";
  }

  if (outstanding <= 0) return "PAID";

  if (paidAmount > 0) return "PARTIAL";

  return "UNPAID";
}

function getStatusClass(status: string) {
  switch (status) {
    case "PAID":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";

    case "PARTIAL":
      return "border-amber-200 bg-amber-50 text-amber-700";

    case "UNPAID":
      return "border-red-200 bg-red-50 text-red-700";

    default:
      return "border-slate-200 bg-slate-50 text-slate-600";
  }
}

function getMethodClass(method: string) {
  switch (method) {
    case "PETTY_CASH":
      return "border-violet-200 bg-violet-50 text-violet-700";

    case "TRANSFER":
      return "border-blue-200 bg-blue-50 text-blue-700";

    case "CASH":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";

    case "COD":
      return "border-orange-200 bg-orange-50 text-orange-700";

    case "CBD":
      return "border-cyan-200 bg-cyan-50 text-cyan-700";

    default:
      return "border-slate-200 bg-slate-50 text-slate-600";
  }
}

/* =========================================================
   TRANSACTION SCOPE
========================================================= */

function getTransactionScope(
  payment: EnrichedPayment
): TransactionScope {
  if (
    payment.purchaseId ||
    payment.payable?.purchaseId ||
    payment.payable?.purchase?.id
  ) {
    return "PUSAT";
  }

  if (
    payment.outletPurchaseId ||
    payment.payable?.outletPurchaseId ||
    payment.payable?.outletPurchase?.id
  ) {
    return "OUTLET";
  }

  return "UNKNOWN";
}

function getScopeLabel(scope: TransactionScope) {
  switch (scope) {
    case "PUSAT":
      return "PUSAT";

    case "OUTLET":
      return "OUTLET";

    default:
      return "LAINNYA";
  }
}

function getScopeDescription(scope: TransactionScope) {
  switch (scope) {
    case "PUSAT":
      return "Pembelian Pusat";

    case "OUTLET":
      return "Pembelian Outlet";

    default:
      return "Transaksi";
  }
}

/* =========================================================
   NORMALIZE PAYABLE
========================================================= */

function normalizePayable(item: any): Payable | null {
  const id = Number(item?.id);

  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }

  const amount = Math.max(
    0,
    Number(item?.amount ?? 0)
  );

  const paidAmount = Math.max(
    0,
    Number(item?.paidAmount ?? 0)
  );

  const rawOutstanding = Number(
    item?.outstanding
  );

  const outstanding = Number.isFinite(
    rawOutstanding
  )
    ? Math.max(rawOutstanding, 0)
    : Math.max(
        amount - paidAmount,
        0
      );

  const status = normalizePayableStatus(
    item?.status,
    outstanding,
    paidAmount
  );

  const purchaseIdRaw =
    item?.purchaseId ??
    item?.purchase?.id ??
    null;

  const purchaseId =
    purchaseIdRaw !== null &&
    purchaseIdRaw !== undefined &&
    Number.isInteger(
      Number(purchaseIdRaw)
    ) &&
    Number(purchaseIdRaw) > 0
      ? Number(purchaseIdRaw)
      : null;

  const outletPurchaseIdRaw =
    item?.outletPurchaseId ??
    item?.outletPurchase?.id ??
    null;

  const outletPurchaseId =
    outletPurchaseIdRaw !== null &&
    outletPurchaseIdRaw !== undefined &&
    Number.isInteger(
      Number(outletPurchaseIdRaw)
    ) &&
    Number(outletPurchaseIdRaw) > 0
      ? Number(outletPurchaseIdRaw)
      : null;

  const purchase = item?.purchase
    ? {
        ...item.purchase,
        id: Number(item.purchase.id),
      }
    : null;

  const outletPurchase =
    item?.outletPurchase
      ? {
          ...item.outletPurchase,
          id: Number(
            item.outletPurchase.id
          ),
        }
      : null;

  return {
    id,

    invoiceNumber:
      item?.invoiceNumber ??
      item?.invoiceNo ??
      item?.invoice ??
      null,

    invoiceDate:
      item?.invoiceDate ?? null,

    dueDate:
      item?.dueDate ?? null,

    amount,

    paidAmount,

    outstanding,

    status,

    supplier:
      item?.supplier ?? null,

    outlet:
      item?.outlet ?? null,

    purchaseId,

    outletPurchaseId,

    purchase,

    outletPurchase,

    source:
      item?.source ??
      (purchaseId
        ? "PURCHASE"
        : outletPurchaseId
        ? "OUTLET_PURCHASE"
        : "UNKNOWN"),

    transactionNumber:
      item?.transactionNumber ??
      purchase?.number ??
      outletPurchase?.number ??
      item?.invoiceNumber ??
      null,

    supplierName:
      item?.supplierName ??
      item?.supplier?.name ??
      purchase?.supplier?.name ??
      outletPurchase?.supplier?.name ??
      "-",

    outletName:
      item?.outletName ??
      item?.outlet?.name ??
      outletPurchase?.outlet?.name ??
      "-",
  };
}

/* =========================================================
   PAGE
========================================================= */

const PAYMENT_PAGE_SIZE = 50;

export default function PaymentPage() {
  const [user, setUser] =
    useState<UserInfo | null>(null);

  const [loadingUser, setLoadingUser] =
    useState(true);

  const [payments, setPayments] =
    useState<Payment[]>([]);

  const [copiedMessageId, setCopiedMessageId] = useState<number | null>(null);
  const [copiedBulkMessageKey, setCopiedBulkMessageKey] = useState<string | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [payables, setPayables] =
    useState<Payable[]>([]);

  const [loadingPayables, setLoadingPayables] =
    useState(false);

  const [hasLoadedPayables, setHasLoadedPayables] =
    useState(false);

  const [currentPage, setCurrentPage] =
    useState(1);

  const [search, setSearch] =
    useState("");

  const [statusFilter, setStatusFilter] =
    useState("ALL");

  const [methodFilter, setMethodFilter] =
    useState("ALL");

  const [outletFilter, setOutletFilter] =
    useState("ALL");

  const [tanggalMulai, setTanggalMulai] =
    useState("");

  const [tanggalSelesai, setTanggalSelesai] =
    useState("");

  const [showPayment, setShowPayment] =
    useState(false);

  const [savingPayment, setSavingPayment] =
    useState(false);

  const [selectedPayable, setSelectedPayable] =
    useState<Payable | null>(null);

  const [paymentPayableId, setPaymentPayableId] =
    useState("");

  const [paymentPayableSearch, setPaymentPayableSearch] =
    useState("");

  const [paymentPayableScope, setPaymentPayableScope] =
    useState<"ALL" | "PUSAT" | "OUTLET">("ALL");

  const [paymentPayableDropdownOpen, setPaymentPayableDropdownOpen] =
    useState(false);

  const [paymentAmount, setPaymentAmount] =
    useState("");

  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>(
      "PETTY_CASH"
    );

  const [paymentDate, setPaymentDate] =
    useState("");

  const [paymentReference, setPaymentReference] =
    useState("");

  const [paymentRemarks, setPaymentRemarks] =
    useState("");

  /* =======================================================
     LOAD USER
  ======================================================= */

  async function loadUser() {
    try {
      setLoadingUser(true);

      const res = await fetch(
        "/api/me",
        {
          cache: "no-store",
        }
      );

      const json = await res.json();

      const currentUser =
        json?.user ??
        json?.data?.user ??
        json?.data ??
        json;

      if (
        res.ok &&
        currentUser?.id
      ) {
        setUser(currentUser);
      } else {
        setUser(null);
      }
    } catch (error) {
      console.error(
        "LOAD USER ERROR:",
        error
      );

      setUser(null);
    } finally {
      setLoadingUser(false);
    }
  }

  /* =======================================================
     LOAD PAYMENT
  ======================================================= */

  async function loadPayments() {
    try {
      setLoading(true);

      const res = await fetch(
        "/api/payment",
        {
          cache: "no-store",
        }
      );

      const contentType =
        res.headers.get(
          "content-type"
        ) || "";

      if (
        !contentType.includes(
          "application/json"
        )
      ) {
        const text =
          await res.text();

        throw new Error(
          `API payment mengembalikan response bukan JSON (${res.status}). ${text.slice(
            0,
            150
          )}`
        );
      }

      const json =
        await res.json();

      if (!res.ok) {
        throw new Error(
          json?.message ||
            json?.error ||
            "Gagal mengambil data pembayaran."
        );
      }

      const payload =
        json?.data ??
        json?.payments ??
        json;

      const paymentData =
        Array.isArray(payload)
          ? payload
          : payload?.payments ??
            payload?.data ??
            [];

      setPayments(
        Array.isArray(
          paymentData
        )
          ? paymentData
          : []
      );
    } catch (error) {
      console.error(
        "LOAD PAYMENT ERROR:",
        error
      );

      setPayments([]);
    } finally {
      setLoading(false);
    }
  }

  /* =======================================================
     LOAD PAYABLE
  ======================================================= */

  async function loadPayables() {
    try {
      setLoadingPayables(true);

      const res = await fetch(
        "/api/purchase-payable",
        {
          cache: "no-store",
        }
      );

      const contentType =
        res.headers.get(
          "content-type"
        ) || "";

      if (
        !contentType.includes(
          "application/json"
        )
      ) {
        const text =
          await res.text();

        throw new Error(
          `API purchase-payable mengembalikan response bukan JSON (${res.status}). ${text.slice(
            0,
            150
          )}`
        );
      }

      const json =
        await res.json();

      if (!res.ok) {
        throw new Error(
          json?.message ||
            json?.error ||
            "Gagal mengambil data payable."
        );
      }

      const payload =
        json?.data ??
        json?.payables ??
        json;

      const payableData =
        Array.isArray(payload)
          ? payload
          : payload?.payables ??
            payload?.data ??
            [];

      const normalized =
        Array.isArray(
          payableData
        )
          ? payableData
              .map(normalizePayable)
              .filter(
                (
                  item
                ): item is Payable =>
                  item !== null
              )
          : [];

      setPayables(normalized);

      return normalized;
    } catch (error) {
      console.error(
        "LOAD PAYABLE ERROR:",
        error
      );

      setPayables([]);

      return [];
    } finally {
      setLoadingPayables(false);
      setHasLoadedPayables(true);
    }
  }

  /* =======================================================
     INITIAL LOAD
  ======================================================= */

  useEffect(() => {
    void loadUser();
    void loadPayments();
    void loadPayables();
  }, []);

  /* =======================================================
     ROLE
  ======================================================= */

  const role = String(
    user?.role || ""
  )
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "_");

  const isOutletAdmin =
    role === "OUTLET_ADMIN" ||
    role === "ADMIN_OUTLET";

  const canPay =
    !isOutletAdmin &&
    (
      role === "ADMIN" ||
      role === "MANAGER" ||
      role === "PURCHASING" ||
      role === "FINANCE" ||
      role === "ADMIN_PUSAT" ||
      role === "PUSAT_ADMIN" ||
      role === "SUPER_ADMIN" ||
      role === "SUPERADMIN"
    );

  /* =======================================================
     ENRICH PAYMENT
  ======================================================= */

  const enrichedPayments =
    useMemo<EnrichedPayment[]>(
      () => {
        const payableMap =
          new Map<
            number,
            Payable
          >();

        for (
          const payable of payables
        ) {
          payableMap.set(
            payable.id,
            payable
          );
        }

        return payments.map(
          (payment) => {
            const payableFromApi =
              payment.payable &&
              Number(
                payment.payable.id
              ) > 0
                ? payment.payable
                : null;

            const paymentPayableId =
              Number(
                payment.payableId ?? 0
              );

            const payable =
              paymentPayableId > 0
                ? payableMap.get(
                    paymentPayableId
                  ) ??
                  payableFromApi ??
                  null
                : payableFromApi;

            return {
              ...payment,
              payable,
            };
          }
        );
      },
      [
        payments,
        payables,
      ]
    );

  /* =======================================================
     HELPERS
  ======================================================= */

  function getInvoiceNumber(
    payment: EnrichedPayment
  ) {
    return (
      payment.invoiceNumber?.trim() ||
      payment.payable?.invoiceNumber?.trim() ||
      "-"
    );
  }

  function getSupplierName(
    payment: EnrichedPayment
  ) {
    return (
      payment.supplier?.name ||
      payment.supplierName ||
      payment.payable?.supplier?.name ||
      payment.payable?.supplierName ||
      "-"
    );
  }

  function getSupplierCode(
    payment: EnrichedPayment
  ) {
    return (
      payment.supplier?.code ||
      payment.supplierCode ||
      payment.payable?.supplier?.code ||
      "-"
    );
  }

  function getOutletName(
    payment: EnrichedPayment
  ) {
    const scope =
      getTransactionScope(
        payment
      );

    if (
      scope === "PUSAT"
    ) {
      return "Pusat";
    }

    return (
      payment.outlet?.name ||
      payment.outletName ||
      payment.payable?.outlet?.name ||
      payment.payable?.outletName ||
      payment.payable
        ?.outletPurchase
        ?.outlet?.name ||
      "-"
    );
  }

  function getOutletId(
    payment: EnrichedPayment
  ) {
    if (
      payment.outlet?.id
    ) {
      return Number(
        payment.outlet.id
      );
    }

    if (
      payment.payable?.outlet?.id
    ) {
      return Number(
        payment.payable.outlet.id
      );
    }

    if (
      payment.payable
        ?.outletPurchase
        ?.outlet?.id
    ) {
      return Number(
        payment.payable
          .outletPurchase
          .outlet.id
      );
    }

    return null;
  }

  function getPurchaseNumber(
    payment: EnrichedPayment
  ) {
    return (
      payment.purchaseNumber ||
      payment.outletPurchaseNumber ||
      payment.payable?.purchase?.number ||
      payment.payable?.outletPurchase?.number ||
      payment.payable?.transactionNumber ||
      "-"
    );
  }

  function getDisplayStatus(
    payment: EnrichedPayment
  ): PayableStatus {
    if (
      !payment.payable
    ) {
      return "PAID";
    }

    return (
      payment.payable.status ||
      "UNPAID"
    );
  }

  /* =======================================================
     PREMIUM 80MM PAID RECEIPT — jsPDF + autoTable
  ======================================================= */

  function buildPaidReceiptDocuments(
    source: EnrichedPayment[]
  ): PaidReceiptDocument[] {
    if (!source.length) return [];

    // Kelompokkan riwayat pembayaran sekali saja (O(n)).
    const paymentsByPayable = new Map<number, EnrichedPayment[]>();
    for (const item of enrichedPayments) {
      const payableId = Number(item.payableId ?? item.payable?.id ?? 0);
      if (payableId <= 0) continue;

      const group = paymentsByPayable.get(payableId);
      if (group) group.push(item);
      else paymentsByPayable.set(payableId, [item]);
    }

    const documentMap = new Map<string, EnrichedPayment>();
    for (const payment of source) {
      if (getDisplayStatus(payment) !== "PAID") continue;

      const payableId = Number(payment.payableId ?? payment.payable?.id ?? 0);
      const key = payableId > 0 ? `PAYABLE-${payableId}` : `PAYMENT-${payment.id}`;
      if (!documentMap.has(key)) documentMap.set(key, payment);
    }

    return Array.from(documentMap.entries()).map(([key, payment]) => {
      const payableId = Number(payment.payableId ?? payment.payable?.id ?? 0);
      const relatedPayments = payableId > 0
        ? [...(paymentsByPayable.get(payableId) ?? [payment])]
        : [payment];

      relatedPayments.sort(
        (a, b) => new Date(a.paymentDate).getTime() - new Date(b.paymentDate).getTime()
      );

      const payable = payment.payable;
      const paidAmount = Number(
        payable?.paidAmount ??
        relatedPayments.reduce((sum, item) => sum + Number(item.amount || 0), 0)
      );

      return {
        key,
        payment,
        relatedPayments,
        invoiceNumber: getInvoiceNumber(payment),
        supplierName: getSupplierName(payment),
        supplierCode: getSupplierCode(payment),
        scope: getTransactionScope(payment),
        outletName: getOutletName(payment),
        purchaseNumber: getPurchaseNumber(payment),
        invoiceAmount: Number(payable?.amount ?? paidAmount),
        paidAmount,
      };
    });
  }

  function downloadPaidReceipts(source: EnrichedPayment[], mode: "FILTERED" | "ALL" | "SINGLE" = "FILTERED") {
    const documents = buildPaidReceiptDocuments(source);
    if (documents.length === 0) {
      alert("Tidak ada invoice berstatus LUNAS untuk dibuatkan struk.");
      return;
    }

    const getReceiptPageHeight = (receipt: PaidReceiptDocument) => {
      const refs = receipt.relatedPayments.map((item) => item.referenceNumber).filter((value): value is string => Boolean(value?.trim()));
      const remarks = receipt.relatedPayments.map((item) => item.remarks).filter((value): value is string => Boolean(value?.trim()));
      const infoLength = [receipt.invoiceNumber, receipt.supplierName, receipt.supplierCode, receipt.purchaseNumber, ...refs, ...remarks].join(" ").length;
      return Math.max(205, Math.min(520, 190 + receipt.relatedPayments.length * 10 + Math.ceil(infoLength / 48) * 3.2));
    };

    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: [80, getReceiptPageHeight(documents[0])],
      compress: true,
    });

    documents.forEach((receipt, index) => {
      const pageHeight = getReceiptPageHeight(receipt);
      if (index > 0) pdf.addPage([80, pageHeight], "portrait");

      const centerX = 40;
      const left = 6;
      const right = 74;
      let y = 11;

      // Kertas struk thermal: putih hangat, garis potong tipis, tanpa bingkai tebal.
      pdf.setFillColor(255, 255, 252);
      pdf.rect(0, 0, 80, pageHeight, "F");
      pdf.setDrawColor(224, 231, 225);
      pdf.setLineWidth(0.18);
      pdf.setLineDashPattern([1.1, 1.1], 0);
      pdf.line(4, 4, 76, 4);
      pdf.line(4, pageHeight - 4, 76, pageHeight - 4);
      pdf.setLineDashPattern([], 0);

      // Watermark dibuat seperti tinta cap yang sangat tipis, bukan blok merah.
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(25);
      pdf.setTextColor(240, 245, 240);
      for (let watermarkY = 78; watermarkY < pageHeight - 18; watermarkY += 62) {
        pdf.text("LUNAS", centerX, watermarkY, { align: "center", angle: -24 });
      }

      // Header sederhana seperti struk kasir profesional.
      pdf.setTextColor(24, 53, 45);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(15);
      pdf.text("MGB", centerX, y + 4, { align: "center" });
      y += 10;
      pdf.setFontSize(7.2);
      pdf.text("MITRA GARAM BOGATAMA", centerX, y, { align: "center" });
      y += 4;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(5.6);
      pdf.setTextColor(104, 119, 109);
      pdf.text("FINANCE & ACCOUNTING", centerX, y, { align: "center" });
      y += 7;

      pdf.setDrawColor(170, 190, 176);
      pdf.setLineWidth(0.25);
      pdf.setLineDashPattern([1.2, 1], 0);
      pdf.line(left, y, right, y);
      pdf.setLineDashPattern([], 0);
      y += 7;

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(35, 51, 42);
      pdf.text("BUKTI PEMBAYARAN", centerX, y, { align: "center" });
      y += 5;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(5.6);
      pdf.setTextColor(112, 124, 114);
      pdf.text("SUPPLIER PAYMENT RECEIPT", centerX, y, { align: "center" });
      y += 8;

      const drawSection = (label: string) => {
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(6.4);
        pdf.setTextColor(38, 64, 48);
        pdf.text(label, left, y);
        y += 3;
        pdf.setDrawColor(207, 218, 208);
        pdf.setLineWidth(0.2);
        pdf.line(left, y, right, y);
        y += 5;
      };

      drawSection("INFORMASI TRANSAKSI");

      const infoRows: [string, string][] = [
        ["No. Invoice", receipt.invoiceNumber || "-"],
        ["Supplier", receipt.supplierName || "-"],
        ["Kode Supplier", receipt.supplierCode || "-"],
        ["Pembelian", receipt.scope === "PUSAT" ? "Pembelian Pusat" : receipt.scope === "OUTLET" ? "Pembelian Outlet" : "Transaksi"],
        ["Lokasi", receipt.scope === "PUSAT" ? "Gudang / Pusat" : receipt.outletName || "-"],
        ["No. PO", receipt.purchaseNumber || "-"],
      ];

      for (const [label, value] of infoRows) {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(5.8);
        pdf.setTextColor(112, 123, 114);
        pdf.text(label, left, y);
        pdf.setFont("helvetica", "bold");
        pdf.setTextColor(45, 59, 48);
        const wrapped = pdf.splitTextToSize(String(value), 42);
        pdf.text(wrapped, right, y, { align: "right" });
        y += Math.max(4.2, wrapped.length * 3.1);
      }

      y += 3;
      drawSection("RIWAYAT PEMBAYARAN");

      const paymentRows = receipt.relatedPayments.map((item) => [
        formatDate(item.paymentDate),
        getPaymentMethodLabel(item.method),
        `Rp ${formatRupiah(item.amount)}`,
      ]);

      autoTable(pdf, {
        startY: y,
        margin: { left, right: 6 },
        tableWidth: 68,
        head: [["TANGGAL", "METODE", "NOMINAL"]],
        body: paymentRows.length ? paymentRows : [["-", "-", `Rp ${formatRupiah(receipt.paidAmount)}`]],
        theme: "plain",
        styles: {
          font: "helvetica",
          fontSize: 5.5,
          cellPadding: { top: 1.7, right: 1, bottom: 1.7, left: 1 },
          textColor: [54, 67, 57],
          lineColor: [218, 226, 218],
          lineWidth: 0.12,
          overflow: "linebreak",
        },
        headStyles: {
          fontStyle: "bold",
          fontSize: 5.1,
          textColor: [83, 108, 88],
          fillColor: [242, 247, 241],
          lineColor: [218, 226, 218],
          lineWidth: 0.15,
        },
        alternateRowStyles: { fillColor: [250, 252, 249] },
        columnStyles: {
          0: { cellWidth: 19 },
          1: { cellWidth: 18 },
          2: { cellWidth: 31, halign: "right" },
        },
      });

      let finalY = (pdf as any).lastAutoTable?.finalY ?? y + 18;
      finalY += 5;
      pdf.setDrawColor(197, 211, 198);
      pdf.setLineWidth(0.25);
      pdf.line(left, finalY, right, finalY);
      finalY += 6;

      const totals: [string, string, boolean][] = [
        ["Total Invoice", `Rp ${formatRupiah(receipt.invoiceAmount)}`, false],
        ["Total Dibayarkan", `Rp ${formatRupiah(receipt.paidAmount)}`, true],
        ["Sisa Tagihan", `Rp ${formatRupiah(Math.max(0, receipt.invoiceAmount - receipt.paidAmount))}`, false],
      ];
      totals.forEach(([label, value, emphasis]) => {
        pdf.setFont("helvetica", emphasis ? "bold" : "normal");
        pdf.setFontSize(emphasis ? 7 : 6);
        pdf.setTextColor(emphasis ? 42 : 99, emphasis ? 91 : 109, emphasis ? 53 : 99);
        pdf.text(label, left, finalY);
        pdf.text(value, right, finalY, { align: "right" });
        finalY += 6;
      });

      finalY += 2;
      const refs = receipt.relatedPayments.map((item) => item.referenceNumber).filter((value): value is string => Boolean(value?.trim()));
      const uniqueRefs = Array.from(new Set(refs));
      const remarks = receipt.relatedPayments.map((item) => item.remarks).filter((value): value is string => Boolean(value?.trim()));
      const detailBlocks: [string, string][] = [
        ["REFERENSI", uniqueRefs.length ? uniqueRefs.join(", ") : "-"],
        ...(remarks.length ? [["CATATAN", Array.from(new Set(remarks)).join(" / ")] as [string, string]] : []),
      ];

      for (const [label, value] of detailBlocks) {
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(5.6);
        pdf.setTextColor(91, 112, 94);
        pdf.text(label, left, finalY);
        finalY += 3.1;
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(5.7);
        pdf.setTextColor(76, 88, 78);
        const wrapped = pdf.splitTextToSize(value, 68);
        pdf.text(wrapped, left, finalY);
        finalY += Math.max(4, wrapped.length * 3);
      }

      finalY += 4;
      pdf.setDrawColor(170, 190, 176);
      pdf.setLineDashPattern([1.2, 1], 0);
      pdf.line(left, finalY, right, finalY);
      pdf.setLineDashPattern([], 0);
      finalY += 7;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.2);
      pdf.setTextColor(48, 79, 55);
      pdf.text("TERIMA KASIH", centerX, finalY, { align: "center" });
      finalY += 4;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(5.2);
      pdf.setTextColor(112, 124, 114);
      pdf.text("Pembayaran invoice telah diselesaikan.", centerX, finalY, { align: "center" });
      finalY += 4;
      pdf.setFontSize(4.8);
      pdf.setTextColor(137, 147, 138);
      pdf.text(`Dicetak ${formatDateTime(new Date().toISOString())}`, centerX, finalY, { align: "center" });
      finalY += 7;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.3);
      pdf.setTextColor(91, 126, 99);
      pdf.text("STATUS PEMBAYARAN: LUNAS", centerX, finalY, { align: "center" });

      // Large translucent ink seal, centered over the receipt content.
      // Draw last so the underlying receipt remains readable through the ink.
      const stampY = pageHeight / 2;
      pdf.saveGraphicsState();
      pdf.setGState(new pdf.GState({ opacity: 0.34 }));
      pdf.setDrawColor(190, 24, 36);
      pdf.setTextColor(190, 24, 36);
      pdf.setLineWidth(1.05);
      pdf.circle(centerX, stampY, 25, "S");
      pdf.setLineWidth(0.38);
      pdf.circle(centerX, stampY, 22.8, "S");
      pdf.circle(centerX, stampY, 20.8, "S");
      pdf.setLineWidth(0.65);
      pdf.line(centerX - 17, stampY - 5.8, centerX + 17, stampY - 5.8);
      pdf.line(centerX - 17, stampY + 7.5, centerX + 17, stampY + 7.5);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(26);
      pdf.text("PAID", centerX, stampY + 3.8, { align: "center" });
      pdf.setFontSize(7.5);
      pdf.text("LUNAS", centerX, stampY + 13, { align: "center" });
      pdf.setFontSize(6.2);
      pdf.text("PAYMENT", centerX, stampY - 12, { align: "center" });
      pdf.restoreGraphicsState();
    });

    const suffix = mode === "SINGLE" ? "dokumen" : mode === "ALL" ? "semua-lunas" : "filter-lunas";
    pdf.save(`MGB-Bukti-Pembayaran-LUNAS-${suffix}-${new Date().toISOString().slice(0, 10)}.pdf`);
  }

  function downloadSinglePaidReceipt(payment: EnrichedPayment) {
    downloadPaidReceipts([payment], "SINGLE");
  }

  function buildSupplierWhatsAppMessage(payment: EnrichedPayment) {
    const payableId = Number(payment.payableId ?? payment.payable?.id ?? 0);
    const related = payableId > 0
      ? enrichedPayments.filter((item) => Number(item.payableId ?? item.payable?.id ?? 0) === payableId)
      : [payment];
    const paidAmount = Number(payment.payable?.paidAmount ?? related.reduce((sum, item) => sum + Number(item.amount || 0), 0));
    return [
      `Yth. ${getSupplierName(payment)},`,
      "",
      `Pembayaran invoice ${getInvoiceNumber(payment)} sebesar Rp ${formatRupiah(paidAmount)} telah kami selesaikan dan berstatus *LUNAS*.`,
      `No. PO: ${getPurchaseNumber(payment)}`,
      `Tanggal pembayaran: ${formatDate(payment.paymentDate)}`,
      "",
      "Terima kasih atas kerja sama yang baik.",
      "Finance & Accounting | Mitra Garam Bogatama (MGB)",
    ].join("\n");
  }

  function buildBulkSupplierWhatsAppMessage(source: EnrichedPayment[]) {
    const documents = buildPaidReceiptDocuments(source);
    if (!documents.length) return "";

    const grouped = new Map<string, PaidReceiptDocument[]>();
    for (const doc of documents) {
      const supplier = doc.supplierName || "Supplier";
      grouped.set(supplier, [...(grouped.get(supplier) ?? []), doc]);
    }

    const sections = Array.from(grouped.entries()).map(([supplier, docs]) => {
      const total = docs.reduce((sum, doc) => sum + doc.paidAmount, 0);
      return [
        `Supplier: ${supplier}`,
        ...docs.map((doc, index) => `${index + 1}. ${doc.invoiceNumber} | Rp ${formatRupiah(doc.paidAmount)} | LUNAS`),
        `Total: Rp ${formatRupiah(total)}`,
      ].join("\n");
    });

    const grandTotal = documents.reduce((sum, doc) => sum + doc.paidAmount, 0);
    return [
      "Yth. Bapak/Ibu Supplier,",
      "",
      "Berikut kami sampaikan konfirmasi pembayaran invoice yang termasuk dalam hasil filter:",
      "",
      ...sections.flatMap((section, index) => index === 0 ? [section] : ["", section]),
      "",
      `Jumlah invoice: ${documents.length}`,
      `Total pembayaran: Rp ${formatRupiah(grandTotal)}`,
      "",
      "Seluruh invoice tersebut telah berstatus LUNAS.",
      "Terima kasih atas kerja sama dan kepercayaannya.",
      "Finance & Accounting | Mitra Garam Bogatama (MGB)",
    ].join("\n");
  }

  async function copySupplierWhatsAppMessage(payment: EnrichedPayment) {
    try {
      await navigator.clipboard.writeText(buildSupplierWhatsAppMessage(payment));
      setCopiedMessageId(payment.id);
      window.setTimeout(() => setCopiedMessageId((current) => current === payment.id ? null : current), 2200);
    } catch (error) {
      console.error("COPY WHATSAPP MESSAGE ERROR:", error);
      alert("Pesan belum dapat disalin. Izinkan akses clipboard pada browser, lalu coba kembali.");
    }
  }

  async function copyBulkSupplierWhatsAppMessage(source: EnrichedPayment[]) {
    const message = buildBulkSupplierWhatsAppMessage(source);
    if (!message) return;
    const key = "ALL_FILTERED";
    try {
      await navigator.clipboard.writeText(message);
      setCopiedBulkMessageKey(key);
      window.setTimeout(() => setCopiedBulkMessageKey((current) => current === key ? null : current), 2200);
    } catch (error) {
      console.error("COPY BULK WHATSAPP MESSAGE ERROR:", error);
      alert("Pesan belum dapat disalin. Izinkan akses clipboard pada browser, lalu coba kembali.");
    }
  }

  /* =======================================================
     OUTLET OPTIONS
  ======================================================= */

  const outletOptions =
    useMemo(() => {
      const map =
        new Map<
          number,
          Outlet
        >();

      const addOutlet = (
        outlet?: Outlet | null
      ) => {
        if (
          !outlet?.id
        ) {
          return;
        }

        const id =
          Number(
            outlet.id
          );

        if (
          !Number.isInteger(id) ||
          id <= 0
        ) {
          return;
        }

        map.set(
          id,
          {
            id,
            code:
              outlet.code ||
              `OUTLET-${id}`,
            name:
              outlet.name ||
              `Outlet ${id}`,
          }
        );
      };

      for (
        const payment of enrichedPayments
      ) {
        addOutlet(
          payment.outlet
        );

        addOutlet(
          payment.payable?.outlet
        );

        addOutlet(
          payment.payable
            ?.outletPurchase
            ?.outlet
        );
      }

      for (
        const payable of payables
      ) {
        addOutlet(
          payable.outlet
        );

        addOutlet(
          payable.outletPurchase
            ?.outlet
        );
      }

      return Array.from(
        map.values()
      ).sort(
        (a, b) =>
          a.name.localeCompare(
            b.name,
            "id"
          )
      );
    }, [
      enrichedPayments,
      payables,
    ]);

  /* =======================================================
     FORCE OUTLET ADMIN
  ======================================================= */

  useEffect(() => {
    if (
      isOutletAdmin &&
      user?.outletId
    ) {
      setOutletFilter(
        String(
          user.outletId
        )
      );
    }
  }, [
    isOutletAdmin,
    user?.outletId,
  ]);

  /* =======================================================
     FILTER
  ======================================================= */

  const filteredPayments =
    useMemo(() => {
      const keyword =
        search
          .trim()
          .toLowerCase();

      return enrichedPayments.filter(
        (payment) => {
          const displayStatus =
            getDisplayStatus(
              payment
            );

          if (
            statusFilter !==
              "ALL" &&
            displayStatus !==
              statusFilter
          ) {
            return false;
          }

          if (
            methodFilter !==
              "ALL" &&
            payment.method !==
              methodFilter
          ) {
            return false;
          }

          if (
            outletFilter !==
              "ALL"
          ) {
            const selectedOutletId =
              Number(
                outletFilter
              );

            const paymentOutletId =
              getOutletId(
                payment
              );

            if (
              paymentOutletId !==
              selectedOutletId
            ) {
              return false;
            }
          }

          const paymentDateValue =
            new Date(
              payment.paymentDate
            );

          if (
            Number.isNaN(
              paymentDateValue.getTime()
            )
          ) {
            return false;
          }

          const year =
            paymentDateValue.getFullYear();

          const month =
            String(
              paymentDateValue.getMonth() +
                1
            ).padStart(2, "0");

          const day =
            String(
              paymentDateValue.getDate()
            ).padStart(2, "0");

          const dateOnly =
            `${year}-${month}-${day}`;

          if (
            tanggalMulai &&
            dateOnly <
              tanggalMulai
          ) {
            return false;
          }

          if (
            tanggalSelesai &&
            dateOnly >
              tanggalSelesai
          ) {
            return false;
          }

          if (!keyword) {
            return true;
          }

          const invoice =
            getInvoiceNumber(
              payment
            );

          const supplier =
            getSupplierName(
              payment
            );

          const supplierCode =
            getSupplierCode(
              payment
            );

          const po =
            getPurchaseNumber(
              payment
            );

          const outlet =
            getOutletName(
              payment
            );

          const scope =
            getTransactionScope(
              payment
            );

          return (
            payment.number
              ?.toLowerCase()
              .includes(
                keyword
              ) ||

            payment.referenceNumber
              ?.toLowerCase()
              .includes(
                keyword
              ) ||

            payment.remarks
              ?.toLowerCase()
              .includes(
                keyword
              ) ||

            invoice
              .toLowerCase()
              .includes(
                keyword
              ) ||

            supplier
              .toLowerCase()
              .includes(
                keyword
              ) ||

            supplierCode
              .toLowerCase()
              .includes(
                keyword
              ) ||

            po
              .toLowerCase()
              .includes(
                keyword
              ) ||

            outlet
              .toLowerCase()
              .includes(
                keyword
              ) ||

            scope
              .toLowerCase()
              .includes(
                keyword
              )
          );
        }
      );
    }, [
      enrichedPayments,
      search,
      statusFilter,
      methodFilter,
      outletFilter,
      tanggalMulai,
      tanggalSelesai,
    ]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredPayments.length / PAYMENT_PAGE_SIZE)
  );

  const paginatedPayments = useMemo(() => {
    const start = (currentPage - 1) * PAYMENT_PAGE_SIZE;
    return filteredPayments.slice(start, start + PAYMENT_PAGE_SIZE);
  }, [filteredPayments, currentPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    search,
    statusFilter,
    methodFilter,
    outletFilter,
    tanggalMulai,
    tanggalSelesai,
  ]);

  /* =======================================================
     SUMMARY
  ======================================================= */

  const totalPayment =
    useMemo(
      () =>
        payments.reduce(
          (
            sum,
            payment
          ) =>
            sum +
            Number(
              payment.amount || 0
            ),
          0
        ),
      [payments]
    );

  const totalTransaction =
    payments.length;

  const totalPaidInvoice =
    useMemo(
      () =>
        enrichedPayments.filter(
          (payment) =>
            getDisplayStatus(
              payment
            ) === "PAID"
        ).length,
      [enrichedPayments]
    );

  const totalPartialInvoice =
    useMemo(
      () =>
        enrichedPayments.filter(
          (payment) =>
            getDisplayStatus(
              payment
            ) === "PARTIAL"
        ).length,
      [enrichedPayments]
    );

  const totalOutstanding =
    useMemo(
      () =>
        payables
          .filter(
            (payable) =>
              payable.outstanding >
              0
          )
          .reduce(
            (
              sum,
              payable
            ) =>
              sum +
              Number(
                payable.outstanding ||
                  0
              ),
            0
          ),
      [payables]
    );

  const totalPusat =
    useMemo(
      () =>
        enrichedPayments.filter(
          (payment) =>
            getTransactionScope(
              payment
            ) === "PUSAT"
        ).length,
      [enrichedPayments]
    );

  const totalOutlet =
    useMemo(
      () =>
        enrichedPayments.filter(
          (payment) =>
            getTransactionScope(
              payment
            ) === "OUTLET"
        ).length,
      [enrichedPayments]
    );

  const filteredPaymentAmount =
    useMemo(
      () =>
        filteredPayments.reduce(
          (
            sum,
            payment
          ) =>
            sum +
            Number(
              payment.amount || 0
            ),
          0
        ),
      [filteredPayments]
    );

  const filteredPaidReceiptDocuments = useMemo(
    () => buildPaidReceiptDocuments(filteredPayments),
    [filteredPayments, enrichedPayments]
  );

  const allPaidReceiptDocuments = useMemo(
    () => buildPaidReceiptDocuments(enrichedPayments),
    [enrichedPayments]
  );

  /* =======================================================
     FILTER STATE
  ======================================================= */

  const hasActiveFilter =
    Boolean(
      search ||
        statusFilter !==
          "ALL" ||
        methodFilter !==
          "ALL" ||
        outletFilter !==
          "ALL" ||
        tanggalMulai ||
        tanggalSelesai
    );

  function resetFilter() {
    setSearch("");
    setStatusFilter("ALL");
    setMethodFilter("ALL");

    if (
      isOutletAdmin &&
      user?.outletId
    ) {
      setOutletFilter(
        String(
          user.outletId
        )
      );
    } else {
      setOutletFilter("ALL");
    }

    setTanggalMulai("");
    setTanggalSelesai("");
  }

  /* =======================================================
     PAYMENT FORM
  ======================================================= */

  function resetPaymentForm() {
    setSelectedPayable(null);
    setPaymentPayableId("");
    setPaymentPayableSearch("");
    setPaymentPayableScope("ALL");
    setPaymentPayableDropdownOpen(false);
    setPaymentAmount("");
    setPaymentMethod(
      "TRANSFER"
    );

    setPaymentDate(
      new Date()
        .toISOString()
        .slice(0, 10)
    );

    setPaymentReference("");
    setPaymentRemarks("");
  }

  function closePayment() {
    if (savingPayment) return;

    setShowPayment(false);
    resetPaymentForm();
  }

  /* =======================================================
     OPEN PAYMENT
  ======================================================= */

  async function openPayment(
    payableId?: number
  ) {
    if (!canPay) {
      alert(
        "User Admin Outlet tidak memiliki akses pembayaran."
      );

      return;
    }

    resetPaymentForm();
    setShowPayment(true);

    const freshPayables = hasLoadedPayables
      ? payables
      : await loadPayables();

    if (
      payableId &&
      payableId > 0
    ) {
      const selected =
        freshPayables.find(
          (item) =>
            item.id ===
              payableId &&
            item.outstanding >
              0
        );

      if (selected) {
        setSelectedPayable(
          selected
        );

        setPaymentPayableId(
          String(
            selected.id
          )
        );

        setPaymentAmount(
          formatPaymentInput(
            selected.outstanding
          )
        );
      }
    }
  }

  /* =======================================================
     SELECT PAYABLE
  ======================================================= */

  function handleSelectPayable(
    payableId: string
  ) {
    if (!canPay) return;

    if (!payableId) {
      setSelectedPayable(null);
      setPaymentPayableId("");
      setPaymentAmount("");

      return;
    }

    const payable =
      payables.find(
        (item) =>
          String(item.id) ===
            payableId &&
          item.outstanding > 0
      );

    if (!payable) {
      setSelectedPayable(null);
      setPaymentPayableId("");
      setPaymentAmount("");

      return;
    }

    setSelectedPayable(
      payable
    );

    setPaymentPayableId(
      String(
        payable.id
      )
    );

    setPaymentPayableSearch(
      payable.invoiceNumber ||
        `PAYABLE-${payable.id}`
    );

    setPaymentPayableDropdownOpen(false);

    setPaymentAmount(
      formatPaymentInput(
        payable.outstanding
      )
    );
  }

  /* =======================================================
     PAYMENT PAYABLE SEARCH
  ======================================================= */

  const paymentPayableOptions =
    useMemo(() => {
      const keyword =
        paymentPayableSearch
          .trim()
          .toLowerCase();

      return payables
        .filter(
          (payable) =>
            payable.outstanding > 0
        )
        .filter((payable) => {
          if (
            paymentPayableScope ===
            "ALL"
          ) {
            return true;
          }

          const scope =
            payable.purchaseId ||
            payable.purchase?.id
              ? "PUSAT"
              : payable.outletPurchaseId ||
                payable.outletPurchase?.id
              ? "OUTLET"
              : "LAINNYA";

          return (
            scope ===
            paymentPayableScope
          );
        })
        .filter((payable) => {
          if (!keyword) return true;

          const invoice =
            payable.invoiceNumber ||
            "";

          const po =
            payable.purchase?.number ||
            payable.outletPurchase
              ?.number ||
            payable.transactionNumber ||
            "";

          const supplier =
            payable.supplier?.name ||
            payable.supplierName ||
            "";

          const supplierCode =
            payable.supplier?.code ||
            "";

          const payableNumber =
            `PAYABLE-${payable.id}`;

          const payableId =
            String(payable.id);

          const outlet =
            payable.outlet?.name ||
            payable.outletName ||
            payable.outletPurchase
              ?.outlet?.name ||
            "";

          const haystack = [
            invoice,
            po,
            supplier,
            supplierCode,
            payableNumber,
            payableId,
            outlet,
          ]
            .join(" ")
            .toLowerCase();

          return haystack.includes(
            keyword
          );
        });
    }, [
      payables,
      paymentPayableSearch,
      paymentPayableScope,
    ]);

  function getPayableScope(
    payable: Payable
  ) {
    if (
      payable.purchaseId ||
      payable.purchase?.id
    ) {
      return "PUSAT";
    }

    if (
      payable.outletPurchaseId ||
      payable.outletPurchase?.id
    ) {
      return "OUTLET";
    }

    return "LAINNYA";
  }

  function getPayableSearchLabel(
    payable: Payable
  ) {
    return (
      payable.invoiceNumber ||
      `PAYABLE-${payable.id}`
    );
  }

  /* =======================================================
     GET PO REFERENCE
  ======================================================= */

  function getPurchaseReference(
    payable: Payable
  ) {
    const purchaseId =
      Number(
        payable.purchaseId ??
          payable.purchase?.id ??
          0
      );

    const outletPurchaseId =
      Number(
        payable.outletPurchaseId ??
          payable.outletPurchase?.id ??
          0
      );

    return {
      purchaseId:
        Number.isInteger(
          purchaseId
        ) &&
        purchaseId > 0
          ? purchaseId
          : null,

      outletPurchaseId:
        Number.isInteger(
          outletPurchaseId
        ) &&
        outletPurchaseId > 0
          ? outletPurchaseId
          : null,
    };
  }

  /* =======================================================
     SUBMIT PAYMENT
  ======================================================= */

  async function submitPayment() {
    if (!canPay) {
      alert(
        "Anda tidak memiliki akses untuk melakukan pembayaran."
      );

      return;
    }

    const payableId =
      Number(
        paymentPayableId
      );

    const amount =
      parseRupiah(
        paymentAmount
      );

    if (
      !Number.isInteger(
        payableId
      ) ||
      payableId <= 0
    ) {
      alert(
        "Pilih invoice/payable terlebih dahulu."
      );

      return;
    }

    const payable =
      payables.find(
        (item) =>
          item.id ===
          payableId
      );

    if (!payable) {
      alert(
        "Invoice/payable tidak ditemukan."
      );

      return;
    }

    const outstanding =
      Number(
        payable.outstanding ||
          0
      );

    if (
      outstanding <= 0
    ) {
      alert(
        "Invoice tersebut sudah lunas."
      );

      return;
    }

    const {
      purchaseId,
      outletPurchaseId,
    } =
      getPurchaseReference(
        payable
      );

    if (
      !purchaseId &&
      !outletPurchaseId
    ) {
      alert(
        "Invoice ini tidak memiliki referensi PO pusat atau PO outlet. Silakan periksa data PurchasePayable."
      );

      return;
    }

    if (
      !Number.isFinite(
        amount
      ) ||
      amount <= 0
    ) {
      alert(
        "Nominal pembayaran harus lebih dari 0."
      );

      return;
    }

    const EPSILON =
      0.000001;

    if (
      amount -
        outstanding >
      EPSILON
    ) {
      alert(
        `Nominal pembayaran tidak boleh melebihi outstanding Rp ${formatRupiah(
          outstanding
        )}.`
      );

      return;
    }

    if (!paymentMethod) {
      alert(
        "Pilih metode pembayaran."
      );

      return;
    }

    try {
      setSavingPayment(
        true
      );

      const paymentBody: Record<
        string,
        unknown
      > = {
        payableId,

        amount,

        method:
          paymentMethod ===
          "PETTY_CASH"
            ? "CASH"
            : paymentMethod,

        paymentDate:
          paymentDate ||
          undefined,

        referenceNumber:
          paymentReference.trim() ||
          undefined,

        remarks:
          paymentRemarks.trim() ||
          undefined,
      };

      if (purchaseId) {
        paymentBody.purchaseId =
          purchaseId;
      }

      if (
        outletPurchaseId
      ) {
        paymentBody.outletPurchaseId =
          outletPurchaseId;
      }

      const res =
        await fetch(
          "/api/payment",
          {
            method: "POST",

            headers: {
              "Content-Type":
                "application/json",
            },

            body: JSON.stringify(
              paymentBody
            ),
          }
        );

      const contentType =
        res.headers.get(
          "content-type"
        ) || "";

      if (
        !contentType.includes(
          "application/json"
        )
      ) {
        const text =
          await res.text();

        throw new Error(
          `Server mengembalikan response bukan JSON (${res.status}). ${text.slice(
            0,
            150
          )}`
        );
      }

      const json =
        await res.json();

      if (
        !res.ok ||
        json?.success ===
          false
      ) {
        throw new Error(
          json?.message ||
            json?.error ||
            "Gagal menyimpan pembayaran."
        );
      }

      setShowPayment(
        false
      );

      resetPaymentForm();

      await Promise.all([
        loadPayments(),
        loadPayables(),
      ]);

      alert(
        "Pembayaran berhasil disimpan."
      );
    } catch (error) {
      console.error(
        "SUBMIT PAYMENT ERROR:",
        error
      );

      alert(
        error instanceof Error
          ? error.message
          : "Gagal menyimpan pembayaran."
      );
    } finally {
      setSavingPayment(
        false
      );
    }
  }

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <div className="min-h-full bg-[#F4F8FC]">

      {/* ===================================================
          PREMIUM HERO
      =================================================== */}

      <section className="relative overflow-hidden border-b border-[#D9E7F4] bg-card">

        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(73,127,112,0.10),transparent_35%),radial-gradient(circle_at_bottom_left,rgba(24,53,45,0.05),transparent_35%)]" />

        <div className="relative px-5 py-7 md:px-7 md:py-8 xl:px-9">

          <div className="flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">

            <div className="flex items-start gap-4">

              <div className="relative shrink-0">

                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#003B73] text-white shadow-xl shadow-[#003B73]/15 md:h-16 md:w-16">

                  <CreditCard
                    size={27}
                    strokeWidth={2}
                  />

                </div>

                <div className="absolute -bottom-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-full border-[3px] border-white bg-emerald-500 text-white shadow-sm">

                  <CheckCircle2
                    size={12}
                    strokeWidth={3}
                  />

                </div>

              </div>

              <div className="min-w-0">

                <div className="flex flex-wrap items-center gap-2">

                  <span className="rounded-full border border-[#C8DDF0] bg-[var(--erp-panel-tone-f4f2f5)] px-2.5 py-1 text-[9px] font-extrabold tracking-[0.16em] text-[#00529C]">
                    FINANCE
                  </span>

                  {isOutletAdmin && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-[9px] font-extrabold tracking-wide text-violet-700">
                      <LockKeyhole
                        size={10}
                      />
                      VIEW ONLY
                    </span>
                  )}

                </div>

                <h1 className="mt-2 text-2xl font-black tracking-[-0.035em] text-[#003B73] md:text-3xl">
                  Pembayaran Supplier
                </h1>

                <p className="mt-1.5 max-w-2xl text-sm leading-6 text-[#7F737D]">
                  Kelola pembayaran supplier,
                  invoice, outstanding,
                  dan histori transaksi
                  secara terpusat.
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2">

                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C8DDF0] bg-[#EAF3FC] px-3 py-1.5 text-[10px] font-extrabold text-[#00529C]">
                    <Landmark size={11} />
                    PUSAT
                    <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[9px]">
                      {totalPusat}
                    </span>
                  </span>

                  <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-[10px] font-extrabold text-blue-700">
                    <Building2 size={11} />
                    OUTLET
                    <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[9px]">
                      {totalOutlet}
                    </span>
                  </span>

                  <span className="text-[10px] font-medium text-gray-400">
                    Sumber transaksi
                  </span>

                </div>

              </div>

            </div>

            <div className="flex flex-wrap items-center gap-2">

              <button
                type="button"
                onClick={() => {
                  void loadPayments();
                  void loadPayables();
                }}
                disabled={
                  loading ||
                  loadingPayables
                }
                className="group inline-flex items-center justify-center gap-2 rounded-xl border border-[#D5E3F0] bg-card px-4 py-3 text-xs font-bold text-[#625460] shadow-sm transition hover:-translate-y-0.5 hover:border-[#A9C8E6] hover:bg-[#F6FAFE] hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw
                  size={16}
                  className={
                    loading ||
                    loadingPayables
                      ? "animate-spin"
                      : "transition-transform group-hover:rotate-90"
                  }
                />
                Refresh
              </button>

              <button
                type="button"
                onClick={() => downloadPaidReceipts(filteredPayments, "FILTERED")}
                disabled={filteredPaidReceiptDocuments.length === 0}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-extrabold text-emerald-800 shadow-sm transition hover:-translate-y-0.5 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40"
                title="Unduh struk dari hasil filter yang sedang aktif"
              >
                <Download size={15} />
                Struk Filter ({filteredPaidReceiptDocuments.length})
              </button>

              <button
                type="button"
                onClick={() => void copyBulkSupplierWhatsAppMessage(filteredPayments)}
                disabled={filteredPaidReceiptDocuments.length === 0}
                className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-xs font-extrabold shadow-sm transition disabled:cursor-not-allowed disabled:opacity-40 ${copiedBulkMessageKey === "ALL_FILTERED" ? "border-emerald-300 bg-emerald-100 text-emerald-800" : "border-[var(--erp-tone-ddd9e1)] bg-card text-[#433151] hover:bg-[var(--erp-panel-tone-f5f3f6)]"}`}
                title="Salin pesan WhatsApp semua invoice lunas pada hasil filter"
              >
                <FileText size={15} />
                {copiedBulkMessageKey === "ALL_FILTERED" ? "Pesan Tersalin" : `Salin Pesan WhatsApp (${filteredPaidReceiptDocuments.length})`}
              </button>

              <button
                type="button"
                onClick={() => downloadPaidReceipts(enrichedPayments, "ALL")}
                disabled={allPaidReceiptDocuments.length === 0}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#C8DDF0] bg-card px-4 py-3 text-xs font-extrabold text-[#00529C] shadow-sm transition hover:-translate-y-0.5 hover:bg-[#F0F7FC] disabled:cursor-not-allowed disabled:opacity-40"
                title="Unduh semua struk invoice yang sudah lunas"
              >
                <Download size={15} />
                Semua Struk PAID ({allPaidReceiptDocuments.length})
              </button>

              {canPay && (
                <button
                  type="button"
                  onClick={() => {
                    void openPayment();
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#00529C] px-5 py-3 text-xs font-extrabold text-white shadow-lg shadow-[#00529C]/20 transition hover:-translate-y-0.5 hover:bg-[#00417D] hover:shadow-xl"
                >
                  <Plus size={16} />
                  Pembayaran Baru
                </button>
              )}

            </div>


          </div>

        </div>

      </section>

      <div className="space-y-6 px-5 py-6 md:px-7 md:py-7 xl:px-9">

        {/* =================================================
            OUTLET ADMIN NOTICE
        ================================================= */}

        {isOutletAdmin && (
          <div className="overflow-hidden rounded-2xl border border-violet-200 bg-card shadow-sm">

            <div className="flex items-start gap-4 bg-gradient-to-r from-violet-50 via-white to-white px-5 py-4">

              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-600">
                <LockKeyhole size={18} />
              </div>

              <div className="min-w-0">

                <div className="flex flex-wrap items-center gap-2">

                  <p className="text-sm font-extrabold text-violet-900">
                    Mode lihat saja
                  </p>

                  {user?.outletId && (
                    <span className="rounded-full bg-card px-2.5 py-1 text-[9px] font-extrabold text-violet-600 ring-1 ring-violet-200">
                      OUTLET #{user.outletId}
                    </span>
                  )}

                </div>

                <p className="mt-1 text-xs leading-5 text-violet-700/80">
                  Akun Admin Outlet dapat
                  melihat histori pembayaran
                  outletnya, tetapi tidak dapat
                  membuat pembayaran baru.
                </p>

              </div>

            </div>

          </div>
        )}

        {/* =================================================
            SUMMARY CARDS
        ================================================= */}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">

          {/* TOTAL PAYMENT */}

          <div className="group relative overflow-hidden rounded-2xl border border-[#D9E7F4] bg-card p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-xl">

            <div className="absolute right-0 top-0 h-24 w-24 rounded-full bg-[#00529C]/5 blur-2xl transition group-hover:bg-[#00529C]/10" />

            <div className="relative">

              <div className="flex items-start justify-between">

                <div>

                  <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-[#7892AA]">
                    Total Pembayaran
                  </p>

                  <p className="mt-2 text-lg font-black tracking-tight text-[#003B73]">
                    Rp {formatRupiah(totalPayment)}
                  </p>

                </div>

                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F2FB] text-[#00529C]">
                  <Wallet size={19} />
                </div>

              </div>

              <div className="mt-4 flex items-center gap-2 text-[10px] text-gray-400">

                <span className="h-1.5 w-1.5 rounded-full bg-[#00529C]" />

                Akumulasi seluruh pembayaran

              </div>

            </div>

          </div>

          {/* TRANSACTIONS */}

          <div className="group relative overflow-hidden rounded-2xl border border-[#D9E7F4] bg-card p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-xl">

            <div className="absolute right-0 top-0 h-24 w-24 rounded-full bg-blue-500/5 blur-2xl" />

            <div className="relative">

              <div className="flex items-start justify-between">

                <div>

                  <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-[#7892AA]">
                    Transaksi
                  </p>

                  <p className="mt-2 text-2xl font-black tracking-tight text-[#003B73]">
                    {totalTransaction}
                  </p>

                </div>

                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <ReceiptText size={19} />
                </div>

              </div>

              <div className="mt-4 text-[10px] text-gray-400">
                Jumlah transaksi pembayaran
              </div>

            </div>

          </div>

          {/* PAID */}

          <div className="group relative overflow-hidden rounded-2xl border border-[#D9E7F4] bg-card p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-xl">

            <div className="absolute right-0 top-0 h-24 w-24 rounded-full bg-emerald-500/5 blur-2xl" />

            <div className="relative">

              <div className="flex items-start justify-between">

                <div>

                  <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-[#7892AA]">
                    Invoice Lunas
                  </p>

                  <p className="mt-2 text-2xl font-black text-emerald-600">
                    {totalPaidInvoice}
                  </p>

                </div>

                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <CheckCircle2 size={19} />
                </div>

              </div>

              <div className="mt-4 text-[10px] text-gray-400">
                Transaksi yang sudah selesai
              </div>

            </div>

          </div>

          {/* PARTIAL */}

          <div className="group relative overflow-hidden rounded-2xl border border-[#D9E7F4] bg-card p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-xl">

            <div className="absolute right-0 top-0 h-24 w-24 rounded-full bg-amber-500/5 blur-2xl" />

            <div className="relative">

              <div className="flex items-start justify-between">

                <div>

                  <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-[#7892AA]">
                    Sebagian
                  </p>

                  <p className="mt-2 text-2xl font-black text-amber-600">
                    {totalPartialInvoice}
                  </p>

                </div>

                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <Clock3 size={19} />
                </div>

              </div>

              <div className="mt-4 text-[10px] text-gray-400">
                Invoice masih memiliki saldo
              </div>

            </div>

          </div>

          {/* OUTSTANDING */}

          <div className="group relative overflow-hidden rounded-2xl border border-red-100 bg-card p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-xl">

            <div className="absolute right-0 top-0 h-24 w-24 rounded-full bg-red-500/5 blur-2xl" />

            <div className="relative">

              <div className="flex items-start justify-between">

                <div>

                  <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-red-400">
                    Outstanding
                  </p>

                  <p className="mt-2 text-lg font-black tracking-tight text-red-600">
                    Rp {formatRupiah(totalOutstanding)}
                  </p>

                </div>

                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-red-600">
                  <Landmark size={19} />
                </div>

              </div>

              <div className="mt-4 text-[10px] text-gray-400">
                Total payable belum lunas
              </div>

            </div>

          </div>

        </div>

        {/* =================================================
            MAIN PAYMENT PANEL
        ================================================= */}

        <section className="overflow-hidden rounded-3xl border border-[#D9E7F4] bg-card shadow-sm">

          {/* PANEL HEADER */}

          <div className="border-b border-[#E1EBF5] bg-gradient-to-r from-white via-white to-[#F5F9FD] px-5 py-5 md:px-6">

            <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">

              <div>

                <div className="flex flex-wrap items-center gap-2">

                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#003B73] text-white">
                    <ReceiptText size={17} />
                  </div>

                  <h2 className="text-base font-black tracking-tight text-[#003B73]">
                    Riwayat Pembayaran
                  </h2>

                  <span className="rounded-full bg-[#E8F2FB] px-2.5 py-1 text-[9px] font-extrabold text-[#00529C]">
                    {filteredPayments.length} transaksi
                  </span>

                </div>

                <p className="mt-2 text-xs text-gray-400">
                  Invoice supplier ditampilkan
                  berdasarkan dokumen penerimaan
                  dan relasi Purchase.
                </p>

              </div>

              <div className="rounded-2xl border border-[#D9E7F4] bg-[#F6FAFE] px-4 py-3">

                <p className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#7892AA]">
                  Nilai hasil filter
                </p>

                <p className="mt-1 text-sm font-black text-[#003B73]">
                  Rp {formatRupiah(filteredPaymentAmount)}
                </p>

              </div>

            </div>

            {/* FILTERS */}

            <div className="mt-5 rounded-2xl border border-[#E0EBF5] bg-[var(--erp-panel-tone-faf9fb)] p-4">

              <div className="mb-3 flex items-center justify-between">

                <div className="flex items-center gap-2">

                  <SlidersHorizontal
                    size={14}
                    className="text-[#00529C]"
                  />

                  <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#58758E]">
                    Filter Transaksi
                  </span>

                </div>

                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={
                      resetFilter
                    }
                    className="text-[10px] font-extrabold text-[#00529C] transition hover:text-[#003B73]"
                  >
                    Reset Filter
                  </button>
                )}

              </div>

              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">

                {/* SEARCH */}

                <div className="xl:col-span-2">

                  <label className="mb-1.5 block text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#7892AA]">
                    Pencarian
                  </label>

                  <div className="relative">

                    <Search
                      size={16}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                    />

                    <input
                      type="text"
                      value={search}
                      onChange={(e) =>
                        setSearch(
                          e.target.value
                        )
                      }
                      placeholder="Invoice, supplier, PO, pembayaran..."
                      className="h-11 w-full rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card pl-10 pr-3 text-xs font-medium text-gray-700 outline-none transition placeholder:text-gray-400 focus:border-[#00529C] focus:ring-4 focus:ring-[#00529C]/10"
                    />

                  </div>

                </div>

                {/* OUTLET */}

                <div>

                  <label className="mb-1.5 block text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#7892AA]">
                    Outlet
                  </label>

                  <div className="relative">

                    <Building2
                      size={15}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#00529C]"
                    />

                    <select
                      value={
                        outletFilter
                      }
                      onChange={(e) =>
                        setOutletFilter(
                          e.target.value
                        )
                      }
                      disabled={
                        isOutletAdmin
                      }
                      className="h-11 w-full appearance-none rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card pl-10 pr-9 text-xs font-semibold text-gray-700 outline-none transition focus:border-[#00529C] focus:ring-4 focus:ring-[#00529C]/10 disabled:cursor-not-allowed disabled:bg-[var(--erp-panel-tone-f3f2f3)] disabled:text-gray-500"
                    >

                      {!isOutletAdmin && (
                        <option value="ALL">
                          Semua Outlet
                        </option>
                      )}

                      {outletOptions.map(
                        (
                          outlet
                        ) => (
                          <option
                            key={
                              outlet.id
                            }
                            value={String(
                              outlet.id
                            )}
                          >
                            {outlet.name}
                            {" — "}
                            {outlet.code}
                          </option>
                        )
                      )}

                    </select>

                    <ChevronDown
                      size={15}
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />

                  </div>

                </div>

                {/* STATUS */}

                <div>

                  <label className="mb-1.5 block text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#7892AA]">
                    Status
                  </label>

                  <div className="relative">

                    <select
                      value={
                        statusFilter
                      }
                      onChange={(e) =>
                        setStatusFilter(
                          e.target.value
                        )
                      }
                      className="h-11 w-full appearance-none rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card px-3 pr-9 text-xs font-semibold text-gray-700 outline-none transition focus:border-[#00529C] focus:ring-4 focus:ring-[#00529C]/10"
                    >

                      <option value="ALL">
                        Semua Status
                      </option>

                      <option value="UNPAID">
                        Belum Bayar
                      </option>

                      <option value="PARTIAL">
                        Sebagian
                      </option>

                      <option value="PAID">
                        Lunas
                      </option>

                    </select>

                    <ChevronDown
                      size={15}
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />

                  </div>

                </div>

                {/* METHOD */}

                <div>

                  <label className="mb-1.5 block text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#7892AA]">
                    Metode
                  </label>

                  <div className="relative">

                    <select
                      value={
                        methodFilter
                      }
                      onChange={(e) =>
                        setMethodFilter(
                          e.target.value
                        )
                      }
                      className="h-11 w-full appearance-none rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card px-3 pr-9 text-xs font-semibold text-gray-700 outline-none transition focus:border-[#00529C] focus:ring-4 focus:ring-[#00529C]/10"
                    >

                      <option value="ALL">
                        Semua Metode
                      </option>

                      <option value="PETTY_CASH">
                        Petty Cash
                      </option>

                      <option value="TRANSFER">
                        Transfer
                      </option>

                      <option value="CASH">
                        Cash
                      </option>

                      <option value="COD">
                        COD
                      </option>

                      <option value="CBD">
                        CBD
                      </option>

                      <option value="TEMPO">
                        Tempo
                      </option>

                    </select>

                    <ChevronDown
                      size={15}
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />

                  </div>

                </div>

                {/* START DATE */}

                <div>

                  <label className="mb-1.5 block text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#7892AA]">
                    Dari
                  </label>

                  <div className="relative">

                    <CalendarDays
                      size={14}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                    />

                    <input
                      type="date"
                      value={
                        tanggalMulai
                      }
                      onChange={(e) =>
                        setTanggalMulai(
                          e.target.value
                        )
                      }
                      className="h-11 w-full rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card pl-9 pr-3 text-xs font-medium text-gray-700 outline-none focus:border-[#00529C] focus:ring-4 focus:ring-[#00529C]/10"
                    />

                  </div>

                </div>

                {/* END DATE */}

                <div>

                  <label className="mb-1.5 block text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#7892AA]">
                    Sampai
                  </label>

                  <div className="relative">

                    <CalendarDays
                      size={14}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                    />

                    <input
                      type="date"
                      value={
                        tanggalSelesai
                      }
                      onChange={(e) =>
                        setTanggalSelesai(
                          e.target.value
                        )
                      }
                      className="h-11 w-full rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card pl-9 pr-3 text-xs font-medium text-gray-700 outline-none focus:border-[#00529C] focus:ring-4 focus:ring-[#00529C]/10"
                    />

                  </div>

                </div>

              </div>

              {hasActiveFilter && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E1EBF5] pt-3">

                  <span className="text-[10px] font-medium text-gray-400">
                    Filter aktif:
                  </span>

                  {outletFilter !==
                    "ALL" && (
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[9px] font-bold text-blue-700">
                      Outlet
                    </span>
                  )}

                  {statusFilter !==
                    "ALL" && (
                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[9px] font-bold text-amber-700">
                      Status
                    </span>
                  )}

                  {methodFilter !==
                    "ALL" && (
                    <span className="rounded-full bg-violet-50 px-2.5 py-1 text-[9px] font-bold text-violet-700">
                      Metode
                    </span>
                  )}

                  {(tanggalMulai ||
                    tanggalSelesai) && (
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[9px] font-bold text-slate-600">
                      Periode
                    </span>
                  )}

                </div>
              )}

            </div>

          </div>

          {/* =================================================
              TABLE
          ================================================= */}

          <div className="overflow-x-auto">

            <table className="w-full min-w-[1820px] text-sm">

              <thead>

                <tr className="border-b border-[var(--erp-tone-e8e6ea)] bg-[#F5F9FD]">

                  <th className="w-14 px-5 py-4 text-left text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#73867E]">
                    No
                  </th>

                  <th className="px-5 py-4 text-left text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#73867E]">
                    Pembayaran
                  </th>

                  <th className="px-5 py-4 text-left text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#73867E]">
                    Invoice Supplier
                  </th>

                  <th className="px-5 py-4 text-left text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#73867E]">
                    Supplier
                  </th>

                  <th className="px-5 py-4 text-left text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#73867E]">
                    Sumber
                  </th>

                  <th className="px-5 py-4 text-left text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#73867E]">
                    Outlet
                  </th>

                  <th className="px-5 py-4 text-left text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#73867E]">
                    Tanggal
                  </th>

                  <th className="px-5 py-4 text-left text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#73867E]">
                    Metode
                  </th>

                  <th className="px-5 py-4 text-right text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#73867E]">
                    Dibayar
                  </th>

                  <th className="px-5 py-4 text-right text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#73867E]">
                    Outstanding
                  </th>

                  <th className="px-5 py-4 text-center text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#73867E]">
                    Status
                  </th>

                  <th className="px-5 py-4 text-center text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#73867E]">
                    Aksi
                  </th>

                </tr>

              </thead>

              <tbody>

                {loading ||
                loadingUser ? (

                  <tr>

                    <td
                      colSpan={12}
                      className="px-5 py-20"
                    >

                      <div className="flex flex-col items-center">

                        <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E8F2FB] text-[#00529C]">

                          <div className="absolute inset-0 animate-ping rounded-2xl bg-[#00529C]/5" />

                          <RefreshCw
                            size={21}
                            className="relative animate-spin"
                          />

                        </div>

                        <p className="mt-4 text-sm font-extrabold text-[#003B73]">
                          Memuat pembayaran
                        </p>

                        <p className="mt-1 text-xs text-gray-400">
                          Memuat profil dan histori pembayaran...
                        </p>

                      </div>

                    </td>

                  </tr>

                ) : filteredPayments.length ===
                  0 ? (

                  <tr>

                    <td
                      colSpan={12}
                      className="px-5 py-20"
                    >

                      <div className="flex flex-col items-center">

                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#E8F2FB] text-[#00529C]">
                          <ReceiptText
                            size={27}
                          />
                        </div>

                        <p className="mt-4 text-sm font-extrabold text-[#003B73]">
                          Tidak ada transaksi
                        </p>

                        <p className="mt-1 max-w-md text-center text-xs leading-5 text-gray-400">
                          Belum ada pembayaran yang
                          sesuai dengan filter yang
                          dipilih.
                        </p>

                        {hasActiveFilter && (
                          <button
                            type="button"
                            onClick={
                              resetFilter
                            }
                            className="mt-4 rounded-xl border border-[#D1E1F0] bg-card px-4 py-2.5 text-xs font-extrabold text-[#00529C] shadow-sm transition hover:bg-[var(--erp-panel-tone-f7f6f7)]"
                          >
                            Bersihkan Filter
                          </button>
                        )}

                      </div>

                    </td>

                  </tr>

                ) : (

                  paginatedPayments.map(
                    (
                      payment,
                      index
                    ) => {

                      const payable =
                        payment.payable;

                      const outstanding =
                        Number(
                          payable?.outstanding ??
                            0
                        );

                      const displayStatus =
                        getDisplayStatus(
                          payment
                        );

                      const invoiceNumber =
                        getInvoiceNumber(
                          payment
                        );

                      const supplierName =
                        getSupplierName(
                          payment
                        );

                      const supplierCode =
                        getSupplierCode(
                          payment
                        );

                      const poNumber =
                        getPurchaseNumber(
                          payment
                        );

                      const outletName =
                        getOutletName(
                          payment
                        );

                      const scope =
                        getTransactionScope(
                          payment
                        );

                      const hasInvoice =
                        invoiceNumber !==
                        "-";

                      const isTempo =
                        payment.method ===
                        "TEMPO";

                      return (
                        <tr
                          key={
                            payment.id
                          }
                          className="group border-b border-[var(--erp-tone-f0eef1)] transition hover:bg-[#FCFCFC]"
                        >

                          {/* NO */}

                          <td className="px-5 py-5 align-top text-[10px] font-bold text-gray-300">
                            {String(
                              (currentPage - 1) * PAYMENT_PAGE_SIZE + index + 1
                            ).padStart(
                              2,
                              "0"
                            )}
                          </td>

                          {/* PAYMENT */}

                          <td className="px-5 py-5 align-top">

                            <div className="flex items-start gap-3">

                              <div
                                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                                  scope ===
                                  "PUSAT"
                                    ? "bg-[#E8F2FB] text-[#00529C]"
                                    : scope ===
                                      "OUTLET"
                                    ? "bg-blue-50 text-blue-600"
                                    : "bg-slate-100 text-slate-500"
                                }`}
                              >

                                {scope ===
                                "PUSAT" ? (
                                  <Landmark
                                    size={17}
                                  />
                                ) : (
                                  <Building2
                                    size={17}
                                  />
                                )}

                              </div>

                              <div className="min-w-0">

                                <div className="flex flex-wrap items-center gap-1.5">

                                  <span className="font-extrabold tracking-tight text-[#003B73]">
                                    {payment.number ||
                                      "-"}
                                  </span>

                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[8px] font-extrabold tracking-[0.12em] ${
                                      scope ===
                                      "PUSAT"
                                        ? "border-[var(--erp-tone-d4ced9)] bg-[#E8F2FB] text-[#00529C]"
                                        : scope ===
                                          "OUTLET"
                                        ? "border-blue-200 bg-blue-50 text-blue-700"
                                        : "border-slate-200 bg-slate-50 text-slate-500"
                                    }`}
                                  >

                                    {scope ===
                                    "PUSAT" ? (
                                      <Landmark
                                        size={9}
                                      />
                                    ) : (
                                      <Building2
                                        size={9}
                                      />
                                    )}

                                    {getScopeLabel(
                                      scope
                                    )}

                                  </span>

                                </div>

                                <div className="mt-1 text-[9px] font-medium text-gray-400">
                                  {getScopeDescription(
                                    scope
                                  )}
                                </div>

                                {payment.referenceNumber && (
                                  <div className="mt-2 inline-flex rounded-lg bg-[var(--erp-panel-tone-f7f6f7)] px-2.5 py-1.5 text-[9px] font-medium text-gray-500">
                                    Ref:{" "}
                                    {
                                      payment.referenceNumber
                                    }
                                  </div>
                                )}

                              </div>

                            </div>

                          </td>

                          {/* INVOICE */}

                          <td className="px-5 py-5 align-top">

                            <div className="min-w-[230px]">

                              {hasInvoice ? (

                                <div className="rounded-xl border border-[var(--erp-tone-e3e0e6)] bg-[#F6FAFE] p-3">

                                  <div className="flex items-start gap-2.5">

                                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E8F2FB] text-[#00529C]">
                                      <FileText
                                        size={14}
                                      />
                                    </div>

                                    <div className="min-w-0">

                                      <p className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#7892AA]">
                                        Invoice Supplier
                                      </p>

                                      <p className="mt-1 break-all text-xs font-black tracking-tight text-[#003B73]">
                                        {
                                          invoiceNumber
                                        }
                                      </p>

                                      {payment.invoiceDate && (
                                        <div className="mt-1.5 flex items-center gap-1 text-[9px] text-gray-400">
                                          <Clock3
                                            size={9}
                                          />
                                          {formatDate(
                                            payment.invoiceDate
                                          )}
                                        </div>
                                      )}

                                    </div>

                                  </div>

                                </div>

                              ) : (

                                <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-3 py-3">

                                  <span className="text-[10px] font-medium text-gray-400">
                                    Tidak ada nomor invoice
                                  </span>

                                </div>

                              )}

                              <div className="mt-2 flex items-center gap-1.5 text-[9px] text-gray-400">
                                <ReceiptText
                                  size={10}
                                />
                                PO:
                                <span className="font-semibold text-gray-500">
                                  {poNumber}
                                </span>
                              </div>

                              {isTempo &&
                                payable?.dueDate && (
                                  <div className="mt-2 inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[9px] font-extrabold text-amber-700">
                                    Jatuh tempo{" "}
                                    {formatDate(
                                      payable.dueDate
                                    )}
                                  </div>
                                )}

                            </div>

                          </td>

                          {/* SUPPLIER */}

                          <td className="px-5 py-5 align-top">

                            <div className="max-w-[180px]">

                              <div className="truncate text-xs font-extrabold text-gray-700">
                                {
                                  supplierName
                                }
                              </div>

                              <div className="mt-1 text-[9px] font-medium uppercase tracking-wide text-gray-400">
                                {
                                  supplierCode
                                }
                              </div>

                            </div>

                          </td>

                          {/* SCOPE */}

                          <td className="px-5 py-5 align-top">

                            {scope ===
                            "PUSAT" ? (

                              <div className="flex items-center gap-2">

                                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E8F2FB] text-[#00529C]">
                                  <Landmark
                                    size={14}
                                  />
                                </div>

                                <div>

                                  <span className="inline-flex rounded-full border border-[var(--erp-tone-d4ced9)] bg-[#E8F2FB] px-2.5 py-1 text-[8px] font-extrabold tracking-wider text-[#00529C]">
                                    PUSAT
                                  </span>

                                  <div className="mt-1 text-[9px] text-gray-400">
                                    Pembelian Pusat
                                  </div>

                                </div>

                              </div>

                            ) : scope ===
                              "OUTLET" ? (

                              <div className="flex items-center gap-2">

                                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                                  <Building2
                                    size={14}
                                  />
                                </div>

                                <div>

                                  <span className="inline-flex rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[8px] font-extrabold tracking-wider text-blue-700">
                                    OUTLET
                                  </span>

                                  <div className="mt-1 text-[9px] text-gray-400">
                                    Pembelian Outlet
                                  </div>

                                </div>

                              </div>

                            ) : (
                              <span className="text-gray-300">
                                —
                              </span>
                            )}

                          </td>

                          {/* OUTLET */}

                          <td className="px-5 py-5 align-top">

                            {scope ===
                            "PUSAT" ? (

                              <div className="flex items-center gap-2">

                                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E8F2FB] text-[#00529C]">
                                  <Landmark
                                    size={14}
                                  />
                                </div>

                                <div>

                                  <div className="text-xs font-extrabold text-[#003B73]">
                                    Pusat
                                  </div>

                                  <div className="mt-0.5 text-[9px] text-gray-400">
                                    Gudang Pusat
                                  </div>

                                </div>

                              </div>

                            ) : scope ===
                              "OUTLET" ? (

                              <div className="flex items-center gap-2">

                                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                                  <Building2
                                    size={14}
                                  />
                                </div>

                                <div className="min-w-0">

                                  <div className="max-w-[150px] truncate text-xs font-extrabold text-gray-700">
                                    {
                                      outletName
                                    }
                                  </div>

                                  {payment.outlet?.code && (
                                    <div className="mt-0.5 text-[9px] uppercase tracking-wide text-gray-400">
                                      {
                                        payment.outlet.code
                                      }
                                    </div>
                                  )}

                                </div>

                              </div>

                            ) : (
                              <span className="text-gray-300">
                                —
                              </span>
                            )}

                          </td>

                          {/* DATE */}

                          <td className="px-5 py-5 align-top">

                            <div className="flex items-start gap-2">

                              <CalendarDays
                                size={14}
                                className="mt-0.5 shrink-0 text-gray-400"
                              />

                              <div>

                                <div className="whitespace-nowrap text-[10px] font-bold text-gray-600">
                                  {formatDate(
                                    payment.paymentDate
                                  )}
                                </div>

                                <div className="mt-1 whitespace-nowrap text-[9px] text-gray-400">
                                  {formatDateTime(
                                    payment.paymentDate
                                  )
                                    .split(
                                      ", "
                                    )[1] ||
                                    ""}
                                </div>

                              </div>

                            </div>

                          </td>

                          {/* METHOD */}

                          <td className="px-5 py-5 align-top">

                            <span
                              className={`inline-flex rounded-full border px-3 py-1.5 text-[9px] font-extrabold tracking-wide ${getMethodClass(
                                payment.method
                              )}`}
                            >
                              {getPaymentMethodLabel(
                                payment.method
                              )}
                            </span>

                          </td>

                          {/* PAID */}

                          <td className="px-5 py-5 text-right align-top">

                            <div className="font-black text-red-600">
                              Rp{" "}
                              {formatRupiah(
                                payment.amount
                              )}
                            </div>

                            <div className="mt-1 text-[9px] text-gray-400">
                              pembayaran
                            </div>

                          </td>

                          {/* OUTSTANDING */}

                          <td className="px-5 py-5 text-right align-top">

                            {payable ? (

                              <div>

                                <div
                                  className={`font-black ${
                                    outstanding >
                                    0
                                      ? "text-red-600"
                                      : "text-emerald-600"
                                  }`}
                                >
                                  Rp{" "}
                                  {formatRupiah(
                                    outstanding
                                  )}
                                </div>

                                {outstanding >
                                  0 && (
                                  <div className="mt-1 text-[9px] text-red-400">
                                    masih terutang
                                  </div>
                                )}

                              </div>

                            ) : (

                              <div>

                                <div className="font-black text-emerald-600">
                                  Rp 0
                                </div>

                                <div className="mt-1 text-[9px] text-gray-400">
                                  dibayar langsung
                                </div>

                              </div>

                            )}

                          </td>

                          {/* STATUS */}

                          <td className="px-5 py-5 text-center align-top">

                            <span
                              className={`inline-flex rounded-full border px-3 py-1.5 text-[9px] font-extrabold tracking-wide ${getStatusClass(
                                displayStatus
                              )}`}
                            >
                              {getPaymentStatusLabel(
                                displayStatus
                              )}
                            </span>

                          </td>

                          {/* ACTION */}

                          <td className="px-5 py-5 text-center align-top">

                            {displayStatus === "PAID" && (
                              <div className="flex flex-col items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void copySupplierWhatsAppMessage(payment)}
                                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[9px] font-extrabold shadow-sm transition hover:-translate-y-0.5 ${
                                    copiedMessageId === payment.id
                                      ? "border-emerald-300 bg-emerald-100 text-emerald-800"
                                      : "border-[var(--erp-tone-d9d3dd)] bg-[var(--erp-panel-tone-f5f3f6)] text-[#433151] hover:bg-[var(--erp-panel-tone-ebe9ed)]"
                                  }`}
                                  title="Salin pesan konfirmasi pembayaran untuk WhatsApp"
                                >
                                  <FileText size={12} />
                                  {copiedMessageId === payment.id ? "Pesan Tersalin" : "Salin Pesan WA"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => downloadSinglePaidReceipt(payment)}
                                className="mb-2 inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[9px] font-extrabold text-emerald-700 shadow-sm transition hover:-translate-y-0.5 hover:bg-emerald-100"
                                title="Unduh struk konfirmasi pembayaran lunas"
                              >
                                <Download size={12} />
                                Struk 80mm
                                </button>
                              </div>
                            )}

                            {isOutletAdmin ? (

                              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[9px] font-extrabold text-slate-400">
                                <LockKeyhole
                                  size={11}
                                />
                                TERKUNCI
                              </span>

                            ) : payable &&
                              outstanding >
                                0 &&
                              canPay ? (

                              <button
                                type="button"
                                onClick={() => {
                                  void openPayment(
                                    payable.id
                                  );
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#00529C] px-3 py-2 text-[10px] font-extrabold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#00417D] hover:shadow-md"
                              >
                                <ArrowDownCircle
                                  size={13}
                                />
                                Bayar Lagi
                              </button>

                            ) : (

                              <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[9px] font-extrabold text-emerald-600">
                                <CheckCircle2
                                  size={12}
                                />
                                SELESAI
                              </span>

                            )}

                          </td>

                        </tr>
                      );
                    }
                  )

                )}

              </tbody>

            </table>

          </div>

          {filteredPayments.length > PAYMENT_PAGE_SIZE && (
            <div className="flex flex-col gap-3 border-t border-[var(--erp-tone-e8e6ea)] bg-[#FCFCFC] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] font-medium text-gray-500">
                Menampilkan{" "}
                <span className="font-extrabold text-gray-700">
                  {(currentPage - 1) * PAYMENT_PAGE_SIZE + 1}
                </span>
                {" - "}
                <span className="font-extrabold text-gray-700">
                  {Math.min(currentPage * PAYMENT_PAGE_SIZE, filteredPayments.length)}
                </span>
                {" dari "}
                <span className="font-extrabold text-gray-700">
                  {filteredPayments.length.toLocaleString("id-ID")}
                </span>
                {" transaksi"}
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                  disabled={currentPage <= 1}
                  className="rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card px-3.5 py-2 text-[11px] font-bold text-gray-600 transition hover:bg-[var(--erp-panel-tone-f5f4f6)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Sebelumnya
                </button>

                <span className="min-w-[92px] text-center text-[11px] font-extrabold text-[#433151]">
                  Halaman {currentPage} / {totalPages}
                </span>

                <button
                  type="button"
                  onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                  disabled={currentPage >= totalPages}
                  className="rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card px-3.5 py-2 text-[11px] font-bold text-gray-600 transition hover:bg-[var(--erp-panel-tone-f5f4f6)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          )}

        </section>

      </div>

      {/* ===================================================
          PAYMENT MODAL
      =================================================== */}

      {showPayment &&
        canPay && (

          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[var(--erp-tone-0f0b13)]/55 p-4 backdrop-blur-md">

            <div className="relative flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-[28px] border border-white/60 bg-card shadow-[0_30px_100px_rgba(0,0,0,0.25)]">

              {/* MODAL TOP ACCENT */}

              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#003B73] via-[#00529C] to-[#8CB5A6]" />

              {/* HEADER */}

              <div className="flex items-center justify-between border-b border-[#DFEAF4] bg-gradient-to-r from-[#F5F9FD] via-white to-white px-6 py-5">

                <div className="flex items-center gap-3">

                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#003B73] text-white shadow-lg shadow-[#003B73]/15">
                    <CircleDollarSign
                      size={21}
                    />
                  </div>

                  <div>

                    <div className="flex items-center gap-2">

                      <h2 className="text-lg font-black tracking-tight text-[#003B73]">
                        Pembayaran Supplier
                      </h2>

                      <span className="rounded-full bg-[#E8F2FB] px-2.5 py-1 text-[8px] font-extrabold tracking-[0.12em] text-[#00529C]">
                        PAYMENT
                      </span>

                    </div>

                    <p className="mt-1 text-[11px] text-gray-400">
                      Pilih invoice outstanding
                      dan masukkan detail pembayaran.
                    </p>

                  </div>

                </div>

                <button
                  type="button"
                  disabled={
                    savingPayment
                  }
                  onClick={
                    closePayment
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50"
                >
                  <X size={18} />
                </button>

              </div>

              {/* BODY */}

              <div className="min-h-0 flex-1 overflow-y-auto">

                <div className="space-y-5 p-6">

                  {/* PAYABLE / SEARCHABLE INVOICE */}

                  <div>

                    <div className="mb-2 flex items-center justify-between">

                      <label className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#426B89]">
                        Invoice / Payable
                      </label>

                      <span className="text-[9px] font-medium text-gray-400">
                        Required
                      </span>

                    </div>

                    <div className="relative">

                      <div className="relative">

                        <Search
                          size={16}
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                        />

                        <input
                          type="text"
                          value={
                            paymentPayableSearch
                          }
                          onFocus={() => {
                            if (!savingPayment) {
                              setPaymentPayableDropdownOpen(
                                true
                              );
                            }
                          }}
                          onChange={(e) => {
                            setPaymentPayableSearch(
                              e.target.value
                            );
                            setPaymentPayableDropdownOpen(
                              true
                            );

                            if (
                              selectedPayable &&
                              e.target.value !==
                                getPayableSearchLabel(
                                  selectedPayable
                                )
                            ) {
                              setSelectedPayable(
                                null
                              );
                              setPaymentPayableId(
                                ""
                              );
                              setPaymentAmount(
                                ""
                              );
                            }
                          }}
                          onKeyDown={(e) => {
                            if (
                              e.key === "Escape"
                            ) {
                              setPaymentPayableDropdownOpen(
                                false
                              );
                            }
                          }}
                          disabled={
                            savingPayment ||
                            loadingPayables
                          }
                          placeholder={
                            loadingPayables
                              ? "Memuat invoice..."
                              : "Ketik invoice, nomor PO, nomor payable, atau supplier..."
                          }
                          className="h-14 w-full rounded-xl border border-[#D1E1F0] bg-[#FBFBFB] py-3 pl-10 pr-11 text-xs font-semibold text-gray-700 outline-none transition placeholder:text-gray-400 focus:border-[#00529C] focus:ring-4 focus:ring-[#00529C]/10 disabled:bg-gray-100"
                        />

                        <button
                          type="button"
                          onClick={() => {
                            if (
                              !savingPayment
                            ) {
                              setPaymentPayableDropdownOpen(
                                (
                                  current
                                ) =>
                                  !current
                              );
                            }
                          }}
                          disabled={
                            savingPayment
                          }
                          className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-[#00529C] disabled:opacity-50"
                          aria-label="Buka daftar invoice"
                        >
                          <ChevronDown
                            size={17}
                            className={
                              paymentPayableDropdownOpen
                                ? "rotate-180 transition-transform"
                                : "transition-transform"
                            }
                          />
                        </button>

                      </div>

                      {paymentPayableDropdownOpen && (
                        <>

                          <button
                            type="button"
                            aria-label="Tutup daftar invoice"
                            className="fixed inset-0 z-10 cursor-default"
                            onClick={() =>
                              setPaymentPayableDropdownOpen(
                                false
                              )
                            }
                          />

                          <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-20 overflow-hidden rounded-2xl border border-[#D1E1F0] bg-card shadow-[0_20px_60px_rgba(0,59,115,0.16)]">

                            <div className="border-b border-[#E4EDF5] bg-[#F8FBFE] p-3">

                              <div className="mb-2 flex items-center justify-between gap-2">

                                <p className="text-[9px] font-extrabold uppercase tracking-[0.13em] text-[#426B89]">
                                  Filter Lokasi
                                </p>

                                <span className="text-[9px] font-medium text-gray-400">
                                  {paymentPayableOptions.length} invoice
                                </span>

                              </div>

                              <div className="grid grid-cols-3 gap-2">

                                <button
                                  type="button"
                                  onClick={() =>
                                    setPaymentPayableScope(
                                      "ALL"
                                    )
                                  }
                                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-[9px] font-extrabold transition ${
                                    paymentPayableScope ===
                                    "ALL"
                                      ? "border-[#00529C] bg-[#E8F2FB] text-[#00529C] shadow-sm"
                                      : "border-[#D7E5F0] bg-card text-gray-500 hover:border-[#A9C8E6] hover:text-[#00529C]"
                                  }`}
                                >
                                  Semua
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setPaymentPayableScope(
                                      "PUSAT"
                                    )
                                  }
                                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-[9px] font-extrabold transition ${
                                    paymentPayableScope ===
                                    "PUSAT"
                                      ? "border-[#00529C] bg-[#E8F2FB] text-[#00529C] shadow-sm"
                                      : "border-[#D7E5F0] bg-card text-gray-500 hover:border-[#A9C8E6] hover:text-[#00529C]"
                                  }`}
                                >
                                  <Landmark size={11} />
                                  Pusat
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setPaymentPayableScope(
                                      "OUTLET"
                                    )
                                  }
                                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-[9px] font-extrabold transition ${
                                    paymentPayableScope ===
                                    "OUTLET"
                                      ? "border-blue-600 bg-blue-50 text-blue-700 shadow-sm"
                                      : "border-[#D7E5F0] bg-card text-gray-500 hover:border-blue-200 hover:text-blue-700"
                                  }`}
                                >
                                  <Building2 size={11} />
                                  Outlet
                                </button>

                              </div>

                            </div>

                            <div className="max-h-72 overflow-y-auto p-2">

                              {loadingPayables ? (
                                <div className="px-4 py-8 text-center">

                                  <RefreshCw
                                    size={18}
                                    className="mx-auto animate-spin text-[#00529C]"
                                  />

                                  <p className="mt-2 text-[10px] font-semibold text-gray-400">
                                    Memuat invoice outstanding...
                                  </p>

                                </div>
                              ) : paymentPayableOptions.length ===
                                0 ? (
                                <div className="px-4 py-8 text-center">

                                  <Search
                                    size={20}
                                    className="mx-auto text-gray-300"
                                  />

                                  <p className="mt-2 text-xs font-extrabold text-gray-500">
                                    Invoice tidak ditemukan
                                  </p>

                                  <p className="mt-1 text-[9px] leading-4 text-gray-400">
                                    Coba ketik nomor invoice,
                                    nomor PO, nomor payable,
                                    atau nama supplier.
                                  </p>

                                </div>
                              ) : (
                                <div className="space-y-1">

                                  {paymentPayableOptions.map(
                                    (
                                      payable
                                    ) => {

                                      const payableScope =
                                        getPayableScope(
                                          payable
                                        );

                                      const poNumber =
                                        payable.purchase
                                          ?.number ||
                                        payable
                                          .outletPurchase
                                          ?.number ||
                                        payable.transactionNumber ||
                                        "-";

                                      const supplier =
                                        payable.supplier
                                          ?.name ||
                                        payable.supplierName ||
                                        "-";

                                      const invoiceNumber =
                                        getPayableSearchLabel(
                                          payable
                                        );

                                      const isSelected =
                                        String(
                                          payable.id
                                        ) ===
                                        paymentPayableId;

                                      return (
                                        <button
                                          key={
                                            payable.id
                                          }
                                          type="button"
                                          onClick={() =>
                                            handleSelectPayable(
                                              String(
                                                payable.id
                                              )
                                            )
                                          }
                                          className={`w-full rounded-xl border px-3.5 py-3 text-left transition ${
                                            isSelected
                                              ? "border-[#8CB5A6] bg-[var(--erp-panel-tone-f4f2f5)] shadow-sm"
                                              : "border-transparent hover:border-[#D9E7F4] hover:bg-[#F7FAFC]"
                                          }`}
                                        >

                                          <div className="flex items-start justify-between gap-3">

                                            <div className="min-w-0 flex-1">

                                              <div className="flex flex-wrap items-center gap-1.5">

                                                <span
                                                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[8px] font-extrabold ${
                                                    payableScope ===
                                                    "PUSAT"
                                                      ? "bg-[#E8F2FB] text-[#00529C]"
                                                      : payableScope ===
                                                        "OUTLET"
                                                      ? "bg-blue-50 text-blue-700"
                                                      : "bg-slate-100 text-slate-600"
                                                  }`}
                                                >
                                                  {payableScope ===
                                                  "PUSAT" ? (
                                                    <Landmark
                                                      size={9}
                                                    />
                                                  ) : (
                                                    <Building2
                                                      size={9}
                                                    />
                                                  )}
                                                  {payableScope}
                                                </span>

                                                <span className="truncate text-[11px] font-black text-[#003B73]">
                                                  {invoiceNumber}
                                                </span>

                                              </div>

                                              <p className="mt-1 truncate text-[10px] font-bold text-gray-600">
                                                {supplier}
                                                {payable.supplier
                                                  ?.code
                                                  ? ` • ${payable.supplier.code}`
                                                  : ""}
                                              </p>

                                              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[9px] text-gray-400">

                                                <span>
                                                  PO:{" "}
                                                  <b className="font-extrabold text-gray-500">
                                                    {poNumber}
                                                  </b>
                                                </span>

                                                <span>
                                                  Payable ID:{" "}
                                                  <b className="font-extrabold text-gray-500">
                                                    {payable.id}
                                                  </b>
                                                </span>

                                              </div>

                                            </div>

                                            <div className="shrink-0 text-right">

                                              <p className="text-[8px] font-extrabold uppercase tracking-wide text-gray-400">
                                                Outstanding
                                              </p>

                                              <p className="mt-0.5 text-[11px] font-black text-red-600">
                                                Rp{" "}
                                                {formatRupiah(
                                                  payable.outstanding
                                                )}
                                              </p>

                                            </div>

                                          </div>

                                        </button>
                                      );
                                    }
                                  )}

                                </div>
                              )}

                            </div>

                          </div>

                        </>

                      )}

                    </div>

                    <div className="mt-2 flex flex-wrap gap-2">

                      <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F2FB] px-2.5 py-1 text-[8px] font-extrabold text-[#00529C]">
                        <Landmark size={9} />
                        PUSAT
                      </span>

                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[8px] font-extrabold text-blue-700">
                        <Building2 size={9} />
                        OUTLET
                      </span>

                      <span className="text-[9px] text-gray-400">
                        Cari berdasarkan invoice, PO,
                        payable ID, atau supplier
                      </span>

                    </div>

                  </div>

                  {/* DETAIL */}

                  {selectedPayable && (() => {

                    const selectedScope =
                      selectedPayable.purchaseId ||
                      selectedPayable.purchase?.id
                        ? "PUSAT"
                        : selectedPayable.outletPurchaseId ||
                          selectedPayable.outletPurchase?.id
                        ? "OUTLET"
                        : "LAINNYA";

                    return (
                      <div className="overflow-hidden rounded-2xl border border-[#D9E7F4] bg-gradient-to-br from-[var(--erp-tone-f7f5f8)] via-white to-white">

                        <div className="border-b border-[var(--erp-tone-e8e6ea)] px-5 py-4">

                          <div className="flex items-start justify-between gap-4">

                            <div className="min-w-0">

                              <p className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#7892AA]">
                                Detail Hutang
                              </p>

                              <p className="mt-1 truncate text-base font-black tracking-tight text-[#003B73]">
                                {selectedPayable.invoiceNumber ||
                                  `PAYABLE-${selectedPayable.id}`}
                              </p>

                              <div className="mt-2 flex flex-wrap items-center gap-2">

                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[8px] font-extrabold tracking-wide ${
                                    selectedScope ===
                                    "PUSAT"
                                      ? "border-[var(--erp-tone-d4ced9)] bg-[#E8F2FB] text-[#00529C]"
                                      : selectedScope ===
                                        "OUTLET"
                                      ? "border-blue-200 bg-blue-50 text-blue-700"
                                      : "border-slate-200 bg-slate-50 text-slate-500"
                                  }`}
                                >

                                  {selectedScope ===
                                  "PUSAT" ? (
                                    <Landmark
                                      size={9}
                                    />
                                  ) : (
                                    <Building2
                                      size={9}
                                    />
                                  )}

                                  {selectedScope}

                                </span>

                                <span className="text-[9px] text-gray-400">
                                  {selectedScope ===
                                  "PUSAT"
                                    ? "Pembelian Pusat"
                                    : selectedScope ===
                                      "OUTLET"
                                    ? "Pembelian Outlet"
                                    : "Transaksi"}
                                </span>

                              </div>

                            </div>

                            <span
                              className={`shrink-0 rounded-full border px-3 py-1.5 text-[8px] font-extrabold ${getStatusClass(
                                selectedPayable.status
                              )}`}
                            >
                              {getPaymentStatusLabel(
                                selectedPayable.status
                              )}
                            </span>

                          </div>

                        </div>

                        <div className="grid gap-4 p-5 md:grid-cols-2">

                          <div>

                            <p className="text-[9px] font-extrabold uppercase tracking-wide text-gray-400">
                              Supplier
                            </p>

                            <p className="mt-1 text-xs font-extrabold text-gray-700">
                              {selectedPayable.supplier?.name ||
                                selectedPayable.supplierName ||
                                "-"}
                            </p>

                            <p className="mt-1 text-[9px] text-gray-400">
                              {selectedPayable.supplier?.code ||
                                "-"}
                            </p>

                          </div>

                          <div>

                            <p className="text-[9px] font-extrabold uppercase tracking-wide text-gray-400">
                              Purchase Order
                            </p>

                            <p className="mt-1 text-xs font-extrabold text-gray-700">
                              {selectedPayable.purchase?.number ||
                                selectedPayable.outletPurchase?.number ||
                                selectedPayable.transactionNumber ||
                                "-"}
                            </p>

                          </div>

                          {selectedScope ===
                            "OUTLET" && (
                            <div>

                              <p className="text-[9px] font-extrabold uppercase tracking-wide text-gray-400">
                                Outlet
                              </p>

                              <p className="mt-1 text-xs font-extrabold text-gray-700">
                                {selectedPayable.outlet?.name ||
                                  selectedPayable.outletName ||
                                  selectedPayable
                                    .outletPurchase
                                    ?.outlet
                                    ?.name ||
                                  "-"}
                              </p>

                            </div>
                          )}

                          {selectedScope ===
                            "PUSAT" && (
                            <div>

                              <p className="text-[9px] font-extrabold uppercase tracking-wide text-gray-400">
                                Lokasi
                              </p>

                              <div className="mt-1 flex items-center gap-2">

                                <Landmark
                                  size={14}
                                  className="text-[#00529C]"
                                />

                                <span className="text-xs font-extrabold text-[#003B73]">
                                  Gudang / Pusat
                                </span>

                              </div>

                            </div>
                          )}

                          <div>

                            <p className="text-[9px] font-extrabold uppercase tracking-wide text-gray-400">
                              Total Invoice
                            </p>

                            <p className="mt-1 text-xs font-extrabold text-gray-700">
                              Rp{" "}
                              {formatRupiah(
                                selectedPayable.amount
                              )}
                            </p>

                          </div>

                          <div>

                            <p className="text-[9px] font-extrabold uppercase tracking-wide text-gray-400">
                              Sudah Dibayar
                            </p>

                            <p className="mt-1 text-xs font-extrabold text-gray-700">
                              Rp{" "}
                              {formatRupiah(
                                selectedPayable.paidAmount
                              )}
                            </p>

                          </div>

                          <div className="md:col-span-2">

                            <div className="flex items-center justify-between rounded-xl border border-red-100 bg-gradient-to-r from-red-50 to-white px-4 py-3.5">

                              <div>

                                <p className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-red-500">
                                  Outstanding
                                </p>

                                <p className="mt-0.5 text-[9px] text-red-400">
                                  Saldo yang dapat dibayar
                                </p>

                              </div>

                              <p className="text-lg font-black tracking-tight text-red-600">
                                Rp{" "}
                                {formatRupiah(
                                  selectedPayable.outstanding
                                )}
                              </p>

                            </div>

                          </div>

                        </div>

                      </div>
                    );
                  })()}

                  {/* AMOUNT */}

                  <div>

                    <label className="mb-2 block text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#426B89]">
                      Nominal Pembayaran
                    </label>

                    <div className="relative">

                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-black text-gray-400">
                        Rp
                      </span>

                      <input
                        type="text"
                        inputMode="numeric"
                        value={
                          paymentAmount
                        }
                        onChange={(e) => {
                          setPaymentAmount(
                            sanitizeRupiahInput(
                              e.target.value
                            )
                          );
                        }}
                        placeholder="0"
                        disabled={
                          savingPayment
                        }
                        className="h-14 w-full rounded-xl border border-[#D1E1F0] bg-[#FBFBFB] py-3 pl-12 pr-4 text-lg font-black tracking-tight text-[#003B73] outline-none transition focus:border-[#00529C] focus:ring-4 focus:ring-[#00529C]/10"
                      />

                    </div>

                    {selectedPayable && (
                      <div className="mt-2 flex items-center justify-between rounded-xl border border-[#DFEAF4] bg-[#F5F9FD] px-3.5 py-2.5">

                        <span className="text-[10px] font-medium text-gray-500">
                          Maksimal pembayaran
                        </span>

                        <span className="text-xs font-black text-[#003B73]">
                          Rp{" "}
                          {formatRupiah(
                            selectedPayable.outstanding
                          )}
                        </span>

                      </div>
                    )}

                  </div>

                  {/* METHOD */}

                  <div>

                    <label className="mb-2 block text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#426B89]">
                      Metode Pembayaran
                    </label>

                    <div className="relative">

                      <select
                        value={
                          paymentMethod
                        }
                        onChange={(e) =>
                          setPaymentMethod(
                            e.target.value
                          )
                        }
                        disabled={
                          savingPayment
                        }
                        className="h-12 w-full appearance-none rounded-xl border border-[#D1E1F0] bg-[#FBFBFB] px-4 pr-10 text-xs font-bold text-gray-700 outline-none focus:border-[#00529C] focus:ring-4 focus:ring-[#00529C]/10"
                      >

                        <option value="TRANSFER">
                          Transfer
                        </option>

                        <option value="CASH">
                          Cash
                        </option>

                        <option value="COD">
                          COD
                        </option>

                        <option value="CBD">
                          CBD
                        </option>


                      </select>

                      <ChevronDown
                        size={16}
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                      />

                    </div>


                  </div>

                  {/* DATE */}

                  <div>

                    <label className="mb-2 block text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#426B89]">
                      Tanggal Pembayaran
                    </label>

                    <div className="relative">

                      <CalendarDays
                        size={15}
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                      />

                      <input
                        type="date"
                        value={
                          paymentDate
                        }
                        onChange={(e) =>
                          setPaymentDate(
                            e.target.value
                          )
                        }
                        disabled={
                          savingPayment
                        }
                        className="h-12 w-full rounded-xl border border-[#D1E1F0] bg-[#FBFBFB] px-4 pl-10 text-xs font-semibold text-gray-700 outline-none focus:border-[#00529C] focus:ring-4 focus:ring-[#00529C]/10"
                      />

                    </div>

                  </div>

                  {/* REFERENCE */}

                  <div>

                    <label className="mb-2 block text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#426B89]">
                      Nomor Referensi
                    </label>

                    <input
                      type="text"
                      value={
                        paymentReference
                      }
                      onChange={(e) =>
                        setPaymentReference(
                          e.target.value
                        )
                      }
                      disabled={
                        savingPayment
                      }
                      placeholder="No. transfer / bukti pembayaran"
                      className="h-12 w-full rounded-xl border border-[#D1E1F0] bg-[#FBFBFB] px-4 text-xs font-medium text-gray-700 outline-none focus:border-[#00529C] focus:ring-4 focus:ring-[#00529C]/10"
                    />

                  </div>

                  {/* REMARKS */}

                  <div>

                    <label className="mb-2 block text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#426B89]">
                      Keterangan
                    </label>

                    <textarea
                      value={
                        paymentRemarks
                      }
                      onChange={(e) =>
                        setPaymentRemarks(
                          e.target.value
                        )
                      }
                      disabled={
                        savingPayment
                      }
                      rows={3}
                      placeholder="Keterangan pembayaran..."
                      className="w-full resize-none rounded-xl border border-[#D1E1F0] bg-[#FBFBFB] px-4 py-3 text-xs font-medium text-gray-700 outline-none focus:border-[#00529C] focus:ring-4 focus:ring-[#00529C]/10"
                    />

                  </div>

                </div>

              </div>

              {/* FOOTER */}

              <div className="flex flex-col-reverse gap-2 border-t border-[#DFEAF4] bg-[#FBFBFB] px-6 py-4 sm:flex-row sm:justify-end">

                <button
                  type="button"
                  disabled={
                    savingPayment
                  }
                  onClick={
                    closePayment
                  }
                  className="rounded-xl border border-[#D1E1F0] bg-card px-5 py-3 text-xs font-extrabold text-gray-600 shadow-sm transition hover:bg-gray-50 disabled:opacity-50"
                >
                  Batal
                </button>

                <button
                  type="button"
                  disabled={
                    savingPayment ||
                    !paymentPayableId ||
                    !paymentAmount ||
                    !paymentMethod ||
                    !selectedPayable ||
                    (
                      !selectedPayable.purchaseId &&
                      !selectedPayable.outletPurchaseId &&
                      !selectedPayable.purchase?.id &&
                      !selectedPayable.outletPurchase?.id
                    )
                  }
                  onClick={
                    submitPayment
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#003B73] px-6 py-3 text-xs font-extrabold text-white shadow-lg shadow-[#003B73]/15 transition hover:bg-[var(--erp-tone-372942)] disabled:cursor-not-allowed disabled:opacity-50"
                >

                  {savingPayment && (
                    <RefreshCw
                      size={15}
                      className="animate-spin"
                    />
                  )}

                  {savingPayment
                    ? "Memproses Pembayaran..."
                    : "Simpan Pembayaran"}

                </button>

              </div>

            </div>

          </div>
        )}

    </div>
  );
}
