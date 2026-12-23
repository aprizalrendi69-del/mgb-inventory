"use client";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  CircleX,
  Clock3,
  CreditCard,
  FileDown,
  Landmark,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Truck,
  Wallet,
  Trash2,
  X,
} from "lucide-react";

/*
\===========================================================
TYPES
\===========================================================
*/

type Role =
  | "ADMIN"
  | "MANAGER"
  | "OUTLET_ADMIN"
  | "ADMIN_OUTLET"
  | string;

type PettyCashType = "IN" | "OUT";

type PettyCashStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | string;

interface UserData {
  id: number;
  fullname: string;
  role: Role;
  active: boolean;
  outletId: number | null;

  outlet?: {
    id: number;
    code: string;
    name: string;
  } | null;
}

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
  outletId: number | null;

  openingBalance: number | string;
  currentBalance: number | string;

  balance?: number | string;
  saldo?: number | string;

  isActive: boolean;

  outlet?: {
    id: number;
    code: string;
    name: string;
    active?: boolean;
  } | null;
}

interface OutletBalance {
  outletId: number | null;

  outletCode: string;
  outletName: string;

  openingBalance: number;
  balance: number;
  saldo: number;
  currentBalance: number;

  accountCount: number;
  accountId: number | null;
}

interface PettyCashTransaction {
  id: number;
  number: string;

  /*
  IMPORTANT:
  Tanggal transaksi yang dipilih user.
  BUKAN createdAt.
  */
  trxDate: string;
  createdAt?: string | null;

  type: PettyCashType;

  category: string;
  description: string | null;

  amount: number | string;

  balanceBefore: number | string;
  balanceAfter: number | string;

  accountId: number;

  paymentId: number | null;
  outletId: number | null;

  createdBy: number;

  status: PettyCashStatus;

  referenceNumber?: string | null;

  outlet?: {
    id: number;
    code: string;
    name: string;
  } | null;

  account?: {
    id: number;
    code: string;
    name: string;

    outletId: number | null;

    openingBalance: number | string;
    currentBalance: number | string;

    isActive: boolean;

    outlet?: {
      id: number;
      code: string;
      name: string;
    } | null;
  } | null;
}

interface PettyCashResponse {
  success: boolean;

  data: PettyCashTransaction[];

  accounts: PettyCashAccount[];

  outlets: Outlet[];

  outletBalances: OutletBalance[];

  summary: {
    totalIn: number;
    totalOut: number;
    currentBalance: number;
    totalOutletBalance: number;
    pusatBalance: number;
  };
}

/*
\===========================================================
HELPERS
\===========================================================
*/

function formatRupiah(
  value: number | string | null | undefined
) {
  const number = Number(value ?? 0);

  if (!Number.isFinite(number)) {
    return "0";
  }

  return Math.round(number).toLocaleString("id-ID");
}

function formatRupiahSigned(
  value: number | string | null | undefined
) {
  const number = Number(value ?? 0);

  if (!Number.isFinite(number)) {
    return "Rp 0";
  }

  const rounded = Math.round(number);

  if (rounded < 0) {
    return `-Rp ${Math.abs(rounded).toLocaleString("id-ID")}`;
  }

  return `Rp ${rounded.toLocaleString("id-ID")}`;
}

function parseRupiah(value: string) {
  const raw = value.replace(/\D/g, "");

  if (!raw) {
    return 0;
  }

  const number = Number(raw);

  if (!Number.isFinite(number)) {
    return 0;
  }

  return number;
}

/*
\===========================================================
DATE

Untuk response API DateTime ISO, kita tetap menggunakan
tanggal transaksi dari trxDate.

Frontend TIDAK PERNAH menggunakan createdAt.
\===========================================================
*/

function formatDateOnly(
  value: string | Date | null | undefined
) {
  if (!value) {
    return "-";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(
  value: string | Date | null | undefined
) {
  if (!value) {
    return "-";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Tanggal mutasi tetap trxDate; jam pencatatan diambil dari createdAt.
// Ini juga menampilkan jam untuk PO lama yang trxDate-nya pukul 00:00.
function formatTransactionClock(transaction: PettyCashTransaction) {
  const value = transaction.createdAt || transaction.trxDate;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleTimeString("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }) + " WIB";
}

function getTodayInput() {
  const date = new Date();

  const year = date.getFullYear();

  const month = String(
    date.getMonth() + 1
  ).padStart(2, "0");

  const day = String(
    date.getDate()
  ).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getCurrentDateTimeInput() {
  const date = new Date();

  const year = date.getFullYear();

  const month = String(
    date.getMonth() + 1
  ).padStart(2, "0");

  const day = String(
    date.getDate()
  ).padStart(2, "0");

  const hours = String(
    date.getHours()
  ).padStart(2, "0");

  const minutes = String(
    date.getMinutes()
  ).padStart(2, "0");

  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function toTransactionDateTimeISO(
  value: string
) {
  if (!value) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toISOString();
}

function isMoneyIn(type: string) {
  return type === "IN";
}

function isCentralRole(role?: string) {
  return (
    role === "ADMIN" ||
    role === "MANAGER"
  );
}

function isOutletRole(role?: string) {
  return (
    role === "OUTLET_ADMIN" ||
    role === "ADMIN_OUTLET"
  );
}

/*
\===========================================================
STATUS BADGE
\===========================================================
*/

function StatusBadge({
  status,
}: {
  status: PettyCashStatus;
}) {
  if (status === "APPROVED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[10px] font-extrabold tracking-wide text-emerald-700">
        <Check size={10} />
        APPROVED
      </span>
    );
  }

  if (status === "PENDING") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1.5 text-[10px] font-extrabold tracking-wide text-sky-700">
        <Clock3 size={10} />
        PENDING
      </span>
    );
  }

  if (status === "REJECTED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-[10px] font-extrabold tracking-wide text-red-700">
        <CircleX size={10} />
        REJECTED
      </span>
    );
  }

  return (
    <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[9px] font-bold text-slate-600">
      {status}
    </span>
  );
}

/*
\===========================================================
PAGE
\===========================================================
*/

export default function PettyCashPage() {
  /*
  \=========================================================
  USER
  \=========================================================
  */

  const [user, setUser] =
    useState<UserData | null>(null);

  const [loadingUser, setLoadingUser] =
    useState(true);

  /*
  \=========================================================
  DATA
  \=========================================================
  */

  const [transactions, setTransactions] =
    useState<PettyCashTransaction[]>([]);

  const [accounts, setAccounts] =
    useState<PettyCashAccount[]>([]);

  const [outlets, setOutlets] =
    useState<Outlet[]>([]);

  const [outletBalances, setOutletBalances] =
    useState<OutletBalance[]>([]);

  const [summary, setSummary] =
    useState<PettyCashResponse["summary"]>({
      totalIn: 0,
      totalOut: 0,
      currentBalance: 0,
      totalOutletBalance: 0,
      pusatBalance: 0,
    });

  const [loading, setLoading] =
    useState(true);

  /*
  \=========================================================
  LOCATION
  null = PUSAT
  number = OUTLET
  \=========================================================
  */

  const [
    selectedLocationId,
    setSelectedLocationId,
  ] = useState<number | null>(null);

  const [
    locationInitialized,
    setLocationInitialized,
  ] = useState(false);

  /*
  \=========================================================
  FILTER
  \=========================================================
  */

  const [search, setSearch] =
    useState("");

  const [statusFilter, setStatusFilter] =
    useState("ALL");

  const [tanggalMulai, setTanggalMulai] =
    useState(() => getTodayInput());

  const [tanggalSelesai, setTanggalSelesai] =
    useState(() => getTodayInput());

  /*
  \=========================================================
  MODALS
  \=========================================================
  */

  const [showManual, setShowManual] =
    useState(false);

  const [showTopUp, setShowTopUp] =
    useState(false);

  /*
  \=========================================================
  MANUAL OUT
  \=========================================================
  */

  const [manualCategory, setManualCategory] =
    useState("LALAMOVE");

  const [manualAmount, setManualAmount] =
    useState("");

  const [manualDate, setManualDate] =
    useState(getTodayInput());

  const [manualReference, setManualReference] =
    useState("");

  const [manualDescription, setManualDescription] =
    useState("");

  const [savingManual, setSavingManual] =
    useState(false);

  /*
  \=========================================================
  TOP UP
  \=========================================================
  */

  const [topUpAmount, setTopUpAmount] =
    useState("");

  const [topUpAccountId, setTopUpAccountId] =
    useState<number | "">("");

  const [topUpDate, setTopUpDate] =
    useState(getTodayInput());

  const [topUpTime, setTopUpTime] =
    useState(
      new Date().toTimeString().slice(0, 5)
    );

  const [topUpReference, setTopUpReference] =
    useState("");

  const [topUpDescription, setTopUpDescription] =
    useState("");

  const [savingTopUp, setSavingTopUp] =
    useState(false);

  /*
  \=========================================================
  APPROVAL
  \=========================================================
  */

  const [approvingId, setApprovingId] =
    useState<number | null>(null);

  const [rejectingId, setRejectingId] =
    useState<number | null>(null);

  const [deletingId, setDeletingId] =
    useState<number | null>(null);

  /*
  \=========================================================
  LOAD USER
  \=========================================================
  */

  const loadUser = useCallback(
    async () => {
      try {
        setLoadingUser(true);

        const res = await fetch(
          "/api/me",
          {
            cache: "no-store",
          }
        );

        const contentType =
          res.headers.get("content-type") || "";

        if (
          !contentType.includes(
            "application/json"
          )
        ) {
          const text =
            await res.text();

          console.error(
            "LOAD USER NON JSON RESPONSE:",
            text
          );

          throw new Error(
            `Server mengembalikan response bukan JSON (${res.status}).`
          );
        }

        const json =
          await res.json();

        if (!res.ok) {
          throw new Error(
            json?.message ||
              json?.error ||
              "Gagal mengambil data user."
          );
        }

        const userData =
          json?.user ??
          json?.data ??
          json;

        if (!userData?.id) {
          throw new Error(
            "Data user tidak ditemukan."
          );
        }

        setUser(userData);
      } catch (error) {
        console.error(
          "LOAD USER PETTY CASH ERROR:",
          error
        );

        alert(
          error instanceof Error
            ? error.message
            : "Gagal mengambil data user."
        );
      } finally {
        setLoadingUser(false);
      }
    },
    []
  );

  /*
  \=========================================================
  LOAD PETTY CASH
  \=========================================================
  */

  const loadPettyCash =
    useCallback(async () => {
      try {
        setLoading(true);

        const res =
          await fetch(
            "/api/petty-cash",
            {
              cache: "no-store",
            }
          );

        const contentType =
          res.headers.get(
            "content-type"
          ) || "";

        let json: any;

        if (
          contentType.includes(
            "application/json"
          )
        ) {
          json = await res.json();
        } else {
          const text =
            await res.text();

          console.error(
            "PETTY CASH NON JSON RESPONSE:",
            text
          );

          throw new Error(
            `Server mengembalikan response bukan JSON (${res.status}).`
          );
        }

        if (
          !res.ok ||
          json?.success === false
        ) {
          throw new Error(
            json?.message ||
              json?.error ||
              "Gagal mengambil data Petty Cash."
          );
        }

        const data =
          json as PettyCashResponse;

        setTransactions(
          Array.isArray(data.data)
            ? data.data
            : []
        );

        setAccounts(
          Array.isArray(data.accounts)
            ? data.accounts
            : []
        );

        setOutlets(
          Array.isArray(data.outlets)
            ? data.outlets
            : []
        );

        setOutletBalances(
          Array.isArray(
            data.outletBalances
          )
            ? data.outletBalances
            : []
        );

        setSummary(
          data.summary ?? {
            totalIn: 0,
            totalOut: 0,
            currentBalance: 0,
            totalOutletBalance: 0,
            pusatBalance: 0,
          }
        );
      } catch (error) {
        console.error(
          "LOAD PETTY CASH ERROR:",
          error
        );

        alert(
          error instanceof Error
            ? error.message
            : "Gagal mengambil data Petty Cash."
        );
      } finally {
        setLoading(false);
      }
    }, []);

  /*
  \=========================================================
  INITIAL LOAD
  \=========================================================
  */

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  useEffect(() => {
    loadPettyCash();
  }, [loadPettyCash]);

  /*
  \=========================================================
  DEFAULT LOCATION
  \=========================================================
  */

  useEffect(() => {
    if (
      locationInitialized ||
      loadingUser ||
      !user
    ) {
      return;
    }

    if (isOutletRole(user.role)) {
      if (
        user.outletId !== null &&
        user.outletId !== undefined
      ) {
        setSelectedLocationId(
          user.outletId
        );
      }

      setLocationInitialized(true);
      return;
    }

    setSelectedLocationId(null);
    setLocationInitialized(true);
  }, [
    user,
    loadingUser,
    locationInitialized,
  ]);

  /*
  \=========================================================
  ACCESS
  \=========================================================
  */

  const isCentralAdmin =
    isCentralRole(user?.role);

  const isOutletAdmin =
    isOutletRole(user?.role);

  const canTopUp =
    isCentralAdmin ||
    isOutletAdmin ||
    user?.role === "FINANCE";

  const canCreateTransaction =
    Boolean(user);

  const canApprove =
    isCentralAdmin;

  /*
  \=========================================================
  LOCATION DATA
  \=========================================================
  */

  const selectedOutlet =
    selectedLocationId === null
      ? null
      : outlets.find(
          (outlet) =>
            outlet.id ===
            selectedLocationId
        ) ?? null;

  const selectedBalance =
    outletBalances.find(
      (item) =>
        item.outletId ===
        selectedLocationId
    ) ?? null;

  const selectedAccount =
    accounts.find(
      (account) =>
        account.outletId ===
        selectedLocationId
    ) ?? null;

  const userLocationLabel =
    selectedLocationId === null
      ? "Pusat • Petty Cash Pusat"
      : selectedOutlet
        ? `${selectedOutlet.code} • ${selectedOutlet.name}`
        : user?.outletId ===
              selectedLocationId &&
            user.outlet
          ? `${user.outlet.code} • ${user.outlet.name}`
          : "Outlet";

  /*
  \=========================================================
  CURRENT BALANCE
  \=========================================================
  */

  const pettyCashBalance =
    selectedBalance
      ? Number(
          selectedBalance.balance ??
            selectedBalance.currentBalance ??
            selectedBalance.saldo ??
            0
        )
      : selectedAccount
        ? Number(
            selectedAccount.currentBalance ??
              selectedAccount.balance ??
              selectedAccount.saldo ??
              0
          )
        : selectedLocationId === null
          ? Number(
              summary.pusatBalance ?? 0
            )
          : 0;

  /*
  \=========================================================
  LOCATION TRANSACTIONS
  \=========================================================
  */

  const locationTransactions =
    useMemo(() => {
      return transactions.filter(
        (transaction) => {
          const transactionOutletId =
            transaction.outletId;

          if (
            selectedLocationId === null
          ) {
            return (
              transactionOutletId ===
                null ||
              transactionOutletId ===
                undefined
            );
          }

          return (
            Number(
              transactionOutletId
            ) ===
            Number(
              selectedLocationId
            )
          );
        }
      );
    }, [
      transactions,
      selectedLocationId,
    ]);

  /*
  \=========================================================
  FILTER
  \=========================================================
  */

  const filteredTransactions =
    useMemo(() => {
      const normalizedSearch =
        search
          .trim()
          .toLowerCase();

      return locationTransactions.filter(
        (transaction) => {
          if (
            normalizedSearch
          ) {
            const haystack = [
              transaction.number,
              transaction.category,
              transaction.description,
              transaction.referenceNumber,
              transaction.outlet?.code,
              transaction.outlet?.name,
              transaction.account?.code,
              transaction.account?.name,
            ]
              .filter(Boolean)
              .join(" ")
              .toLowerCase();

            if (
              !haystack.includes(
                normalizedSearch
              )
            ) {
              return false;
            }
          }

          if (
            statusFilter !== "ALL" &&
            transaction.status !==
              statusFilter
          ) {
            return false;
          }

          if (
            tanggalMulai
          ) {
            const transactionDate =
              new Date(
                transaction.trxDate
              );

            const from =
              new Date(
                `${tanggalMulai}T00:00:00`
              );

            if (
              transactionDate <
              from
            ) {
              return false;
            }
          }

          if (
            tanggalSelesai
          ) {
            const transactionDate =
              new Date(
                transaction.trxDate
              );

            const to =
              new Date(
                `${tanggalSelesai}T23:59:59.999`
              );

            if (
              transactionDate >
              to
            ) {
              return false;
            }
          }

          return true;
        }
      );
    }, [
      locationTransactions,
      search,
      statusFilter,
      tanggalMulai,
      tanggalSelesai,
    ]);

  // Tanggal mutasi untuk pengelompokan harian (bukan createdAt).
  function mutationDay(value: string) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  // Saldo awal setiap tanggal = saldo akhir APPROVED terakhir sebelum tanggal itu.
  // Riwayat lokasi dipakai sebelum filter tabel agar saldo bawaan tidak terputus.
  const dailyOpeningBalances = useMemo(() => {
    const ordered = [...locationTransactions].sort((a, b) =>
      new Date(a.trxDate).getTime() - new Date(b.trxDate).getTime() ||
      a.id - b.id
    );
    const openings = new Map<string, number>();
    let lastBalance: number | undefined;
    for (const transaction of ordered) {
      const day = mutationDay(transaction.trxDate);
      if (!day) continue;
      if (lastBalance === undefined && transaction.balanceBefore != null) {
        const before = Number(transaction.balanceBefore);
        if (Number.isFinite(before)) lastBalance = before;
      }
      if (!openings.has(day) && lastBalance !== undefined) {
        openings.set(day, lastBalance);
      }
      if (transaction.status === "APPROVED" && transaction.balanceAfter != null) {
        const after = Number(transaction.balanceAfter);
        if (Number.isFinite(after)) lastBalance = after;
      }
    }
    return openings;
  }, [locationTransactions]);

  // Urutkan agar semua transaksi pada tanggal yang sama selalu berdekatan.
  const dailyTransactions = useMemo(() =>
    [...filteredTransactions].sort((a, b) =>
      new Date(b.trxDate).getTime() - new Date(a.trxDate).getTime() ||
      b.id - a.id
    ), [filteredTransactions]);

  /*
  \=========================================================
  APPROVED TOTALS
  \=========================================================
  */

  const totalApprovedIn =
    useMemo(() => {
      return locationTransactions
        .filter(
          (transaction) =>
            transaction.status ===
              "APPROVED" &&
            transaction.type ===
              "IN"
        )
        .reduce(
          (total, transaction) =>
            total +
            Number(
              transaction.amount ?? 0
            ),
          0
        );
    }, [
      locationTransactions,
    ]);

  const totalApprovedOut =
    useMemo(() => {
      return locationTransactions
        .filter(
          (transaction) =>
            transaction.status ===
              "APPROVED" &&
            transaction.type ===
              "OUT"
        )
        .reduce(
          (total, transaction) =>
            total +
            Number(
              transaction.amount ?? 0
            ),
          0
        );
    }, [
      locationTransactions,
    ]);

  const pendingCount =
    useMemo(() => {
      return locationTransactions.filter(
        (transaction) =>
          transaction.status ===
          "PENDING"
      ).length;
    }, [
      locationTransactions,
    ]);

  const approvedCount =
    useMemo(() => {
      return locationTransactions.filter(
        (transaction) =>
          transaction.status ===
          "APPROVED"
      ).length;
    }, [
      locationTransactions,
    ]);

  const rejectedCount =
    useMemo(() => {
      return locationTransactions.filter(
        (transaction) =>
          transaction.status ===
          "REJECTED"
      ).length;
    }, [
      locationTransactions,
    ]);

  /*
  \=========================================================
  RESET
  \=========================================================
  */

  function resetFilter() {
    setSearch("");
    setStatusFilter("ALL");
    setTanggalMulai(getTodayInput());
    setTanggalSelesai(getTodayInput());
  }

  /*
  \=========================================================
  LOCATION CHANGE
  \=========================================================
  */

  function handleLocationChange(
    value: string
  ) {
    if (!isCentralAdmin) {
      return;
    }

    if (value === "PUSAT") {
      setSelectedLocationId(null);
    } else {
      const outletId =
        Number(value);

      if (
        Number.isInteger(outletId)
      ) {
        setSelectedLocationId(
          outletId
        );
      }
    }

    resetFilter();
  }

  /*
  \=========================================================
  OPEN MANUAL
  \=========================================================
  */

  function openManualTransaction() {
    if (!canCreateTransaction) {
      return;
    }

    setManualAmount("");
    setManualDate(
      getTodayInput()
    );
    setManualReference("");
    setManualDescription("");
    setManualCategory("LALAMOVE");

    setShowManual(true);
  }

  /*
  \=========================================================
  OPEN TOP UP
  \=========================================================
  */

  function openTopUp() {
    if (!canTopUp) {
      return;
    }

    // Outlet admin hanya boleh mengajukan top up untuk outlet miliknya.
    if (isOutletAdmin && (!user?.outletId || selectedLocationId !== user.outletId)) {
      alert("Anda hanya dapat melakukan Top Up untuk outlet sendiri.");
      return;
    }

    setTopUpAmount("");
    const preferredTopUpAccount = accounts.find(
      (account) => account.isActive && account.outletId === (isOutletAdmin ? user?.outletId ?? null : selectedLocationId)
    ) ?? accounts.find((account) => account.isActive);
    setTopUpAccountId(preferredTopUpAccount?.id ?? "");
    setTopUpDate(
      getTodayInput()
    );
    setTopUpTime(
      new Date().toTimeString().slice(0, 5)
    );
    setTopUpReference("");
    setTopUpDescription("");

    setShowTopUp(true);
  }

  /*
  \=========================================================
  SUBMIT MANUAL
  \=========================================================
  */

  async function submitManualTransaction() {
    if (savingManual) {
      return;
    }

    const amount =
      parseRupiah(
        manualAmount
      );

    if (amount <= 0) {
      alert(
        "Nominal transaksi harus lebih dari 0."
      );
      return;
    }

    if (!manualDate) {
      alert(
        "Tanggal transaksi wajib dipilih."
      );
      return;
    }

    try {
      setSavingManual(true);

      const res =
        await fetch(
          "/api/petty-cash",
          {
            method: "POST",
            headers: {
              "Content-Type":
                "application/json",
            },
            body: JSON.stringify({
              type: "OUT",
              category:
                manualCategory,
              amount,
              trxDate:
                manualDate,
              referenceNumber:
                manualReference.trim() ||
                null,
              description:
                manualDescription.trim() ||
                null,
              outletId:
                selectedLocationId,
              // Transaksi manual langsung diposting tanpa approval.
              status: "APPROVED",
            }),
          }
        );

      const contentType =
        res.headers.get(
          "content-type"
        ) || "";

      let json: any;

      if (
        contentType.includes(
          "application/json"
        )
      ) {
        json =
          await res.json();
      } else {
        const text =
          await res.text();

        throw new Error(
          `Server mengembalikan response bukan JSON (${res.status}). ${text}`
        );
      }

      if (!res.ok) {
        throw new Error(
          json?.message ||
            json?.error ||
            "Gagal membuat transaksi."
        );
      }

      setShowManual(false);

      await loadPettyCash();

      alert(
        "Transaksi manual berhasil dibuat dan langsung diposting ke Petty Cash."
      );
    } catch (error) {
      console.error(
        "SUBMIT MANUAL TRANSACTION ERROR:",
        error
      );

      alert(
        error instanceof Error
          ? error.message
          : "Gagal membuat transaksi."
      );
    } finally {
      setSavingManual(false);
    }
  }

  /*
  \=========================================================
  SUBMIT TOP UP
  \=========================================================
  */

  async function submitTopUp() {
    if (savingTopUp) {
      return;
    }

    if (!canTopUp) {
      alert(
        "Anda tidak memiliki akses Top Up."
      );
      return;
    }

    if (isOutletAdmin && (!user?.outletId || selectedLocationId !== user.outletId)) {
      alert("Anda hanya dapat melakukan Top Up untuk outlet sendiri.");
      return;
    }

    const selectedTopUpAccount = accounts.find(
      (account) => account.id === Number(topUpAccountId) && account.isActive
    );
    if (!selectedTopUpAccount) {
      alert("Silakan pilih rekening tujuan Top Up yang aktif.");
      return;
    }
    if (isOutletAdmin && selectedTopUpAccount.outletId !== user?.outletId) {
      alert("Anda hanya dapat Top Up ke rekening outlet sendiri.");
      return;
    }

    const amount =
      parseRupiah(
        topUpAmount
      );

    if (amount <= 0) {
      alert(
        "Nominal Top Up harus lebih dari 0."
      );
      return;
    }

    if (!topUpDate) {
      alert(
        "Tanggal Top Up wajib dipilih."
      );
      return;
    }

    if (!topUpTime) {
      alert(
        "Jam Top Up wajib dipilih."
      );
      return;
    }

    // IMPORTANT:
    // Tanggal dan jam dikirim TERPISAH.
    // trxDate selalu YYYY-MM-DD, tanpa jam/timezone.
    // trxTime selalu HH:mm.
    const normalizedTopUpDate =
      /^\d{4}-\d{2}-\d{2}$/.test(
        topUpDate
      )
        ? topUpDate
        : "";

    if (!normalizedTopUpDate) {
      alert(
        "Format tanggal Top Up harus YYYY-MM-DD."
      );
      return;
    }

    try {
      setSavingTopUp(true);

      const res =
        await fetch(
          "/api/petty-cash",
          {
            method: "POST",
            headers: {
              "Content-Type":
                "application/json",
            },
            body: JSON.stringify({
              type: "IN",
              category: "TOP UP",
              amount,
              trxDate:
                normalizedTopUpDate,
              trxTime:
                topUpTime,
              referenceNumber:
                topUpReference.trim() ||
                null,
              description:
                topUpDescription.trim() ||
                null,
              accountId: selectedTopUpAccount.id,
              outletId: selectedTopUpAccount.outletId,
              // Tujuan saldo ditentukan oleh rekening yang dipilih.
              // Semua transaksi Top Up langsung diposting tanpa approval.
              status: "APPROVED",
            }),
          }
        );

      const contentType =
        res.headers.get(
          "content-type"
        ) || "";

      let json: any;

      if (
        contentType.includes(
          "application/json"
        )
      ) {
        json =
          await res.json();
      } else {
        const text =
          await res.text();

        throw new Error(
          `Server mengembalikan response bukan JSON (${res.status}). ${text}`
        );
      }

      if (!res.ok) {
        throw new Error(
          json?.message ||
            json?.error ||
            "Gagal melakukan Top Up."
        );
      }

      setShowTopUp(false);

      await loadPettyCash();

      alert(
        "Top Up berhasil dan saldo Petty Cash telah ditambahkan."
      );
    } catch (error) {
      console.error(
        "SUBMIT TOP UP ERROR:",
        error
      );

      alert(
        error instanceof Error
          ? error.message
          : "Gagal melakukan Top Up."
      );
    } finally {
      setSavingTopUp(false);
    }
  }

  /*
  \=========================================================
  APPROVE
  \=========================================================
  */

  async function approveTransaction(
    transaction: PettyCashTransaction
  ) {
    if (
      approvingId !== null ||
      rejectingId !== null
    ) {
      return;
    }

    if (!canApprove) {
      return;
    }

    const confirmed =
      window.confirm(
        `Approve transaksi ${transaction.number} sebesar ${formatRupiahSigned(
          transaction.amount
        )}?`
      );

    if (!confirmed) {
      return;
    }

    try {
      setApprovingId(
        transaction.id
      );

      const res =
        await fetch(
          `/api/petty-cash/${transaction.id}/approve`,
          {
            method: "POST",
            headers: {
              "Content-Type":
                "application/json",
            },
          }
        );

      const contentType =
        res.headers.get(
          "content-type"
        ) || "";

      let json: any;

      if (
        contentType.includes(
          "application/json"
        )
      ) {
        json =
          await res.json();
      } else {
        const text =
          await res.text();

        throw new Error(
          `Server mengembalikan response bukan JSON (${res.status}). ${text}`
        );
      }

      if (!res.ok) {
        throw new Error(
          json?.message ||
            json?.error ||
            "Gagal approve transaksi."
        );
      }

      await loadPettyCash();

      alert(
        "Transaksi berhasil di-approve."
      );
    } catch (error) {
      console.error(
        "APPROVE PETTY CASH ERROR:",
        error
      );

      alert(
        error instanceof Error
          ? error.message
          : "Gagal approve transaksi."
      );
    } finally {
      setApprovingId(null);
    }
  }

  /*
  \=========================================================
  REJECT
  \=========================================================
  */

  async function rejectTransaction(
    transaction: PettyCashTransaction
  ) {
    if (
      approvingId !== null ||
      rejectingId !== null
    ) {
      return;
    }

    if (!canApprove) {
      return;
    }

    const confirmed =
      window.confirm(
        `Reject transaksi ${transaction.number}?`
      );

    if (!confirmed) {
      return;
    }

    try {
      setRejectingId(
        transaction.id
      );

      const res =
        await fetch(
          `/api/petty-cash/${transaction.id}/reject`,
          {
            method: "POST",
            headers: {
              "Content-Type":
                "application/json",
            },
          }
        );

      const contentType =
        res.headers.get(
          "content-type"
        ) || "";

      let json: any;

      if (
        contentType.includes(
          "application/json"
        )
      ) {
        json =
          await res.json();
      } else {
        const text =
          await res.text();

        throw new Error(
          `Server mengembalikan response bukan JSON (${res.status}). ${text}`
        );
      }

      if (!res.ok) {
        throw new Error(
          json?.message ||
            json?.error ||
            "Gagal reject transaksi."
        );
      }

      await loadPettyCash();

      alert(
        "Transaksi berhasil di-reject."
      );
    } catch (error) {
      console.error(
        "REJECT PETTY CASH ERROR:",
        error
      );

      alert(
        error instanceof Error
          ? error.message
          : "Gagal reject transaksi."
      );
    } finally {
      setRejectingId(null);
    }
  }

/*
\=========================================================
DELETE MANUAL / TOP UP
\=========================================================
*/

function isManualOrTopUpTransaction(transaction: PettyCashTransaction) {
  if (transaction.paymentId !== null && transaction.paymentId !== undefined) {
    return false;
  }

  const category = String(transaction.category || "").trim().toUpperCase();
  const manualCategories = new Set([
    "LALAMOVE",
    "OPERASIONAL",
    "TRANSPORTASI",
    "ATK",
    "KAS KECIL",
    "LAINNYA",
  ]);

  return category === "TOP UP" || (transaction.type === "OUT" && manualCategories.has(category));
}

async function deleteManualOrTopUpTransaction(transaction: PettyCashTransaction) {
  if (!user || !isManualOrTopUpTransaction(transaction)) return;
  if (deletingId !== null || approvingId !== null || rejectingId !== null) return;

  const amount = formatRupiahSigned(transaction.amount);
  const isTopUp = String(transaction.category || "").trim().toUpperCase() === "TOP UP";
  const refundMessage = transaction.status === "APPROVED"
    ? (isTopUp
        ? `Saldo Petty Cash akan dikurangi kembali sebesar ${amount}.`
        : `Saldo Petty Cash akan dikembalikan sebesar ${amount}.`)
    : "Transaksi belum memengaruhi saldo.";

  const confirmed = window.confirm(
    `Hapus transaksi ${transaction.number}?\n\n${refundMessage}\n\nTindakan ini hanya tersedia untuk transaksi manual dan Top Up, bukan transaksi dari Payment.`
  );
  if (!confirmed) return;

  try {
    setDeletingId(transaction.id);
    const res = await fetch(`/api/petty-cash/${transaction.id}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
    });

    const contentType = res.headers.get("content-type") || "";
    let json: any;
    if (contentType.includes("application/json")) {
      json = await res.json();
    } else {
      const body = await res.text();
      throw new Error(`Server mengembalikan response bukan JSON (${res.status}). ${body}`);
    }

    if (!res.ok || json?.success === false) {
      throw new Error(json?.message || json?.error || "Gagal menghapus transaksi Petty Cash.");
    }

    await loadPettyCash();
    alert("Transaksi berhasil dihapus dan saldo Petty Cash telah disesuaikan.");
  } catch (error) {
    console.error("DELETE PETTY CASH TRANSACTION ERROR:", error);
    alert(error instanceof Error ? error.message : "Gagal menghapus transaksi.");
  } finally {
    setDeletingId(null);
  }
}

/*
\=========================================================
EXPORT PDF
\=========================================================
*/

function exportPettyCashPDF() {
  if (
    loading ||
    loadingUser ||
    filteredTransactions.length === 0
  ) {
    return;
  }

  // =====================================================
  // LOCATION
  // =====================================================

  const locationName = String(
    userLocationLabel || "Pusat"
  );

  // =====================================================
  // CREATE PDF
  // =====================================================

  const doc = new jsPDF("l", "mm", "a4");

  const pageWidth =
    doc.internal.pageSize.getWidth();

  const pageHeight =
    doc.internal.pageSize.getHeight();

  const margin = 12;

  // =====================================================
  // HEADER
  // =====================================================

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(18, 59, 93);

  doc.text(
    "REKENING KORAN • PETTY CASH",
    margin,
    16
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 128);

  doc.text(
    `Lokasi: ${locationName}`,
    margin,
    22
  );

  // =====================================================
  // PERIOD / FILTER
  // =====================================================

  let periodText = "Semua periode";

  if (
    tanggalMulai &&
    tanggalSelesai
  ) {
    periodText =
      `${formatDateOnly(tanggalMulai)} - ${formatDateOnly(
        tanggalSelesai
      )}`;
  } else if (tanggalMulai) {
    periodText =
      `Mulai ${formatDateOnly(tanggalMulai)}`;
  } else if (tanggalSelesai) {
    periodText =
      `Sampai ${formatDateOnly(tanggalSelesai)}`;
  }

  doc.text(
    `Periode: ${periodText}`,
    margin,
    27
  );

  // =====================================================
  // SUMMARY CARDS
  // =====================================================

  const cardY = 33;
  const cardHeight = 18;
  const gap = 4;

  const cardWidth =
    (pageWidth -
      margin * 2 -
      gap * 3) /
    4;

  const summaryCards = [
    {
      label: "SALDO TERSEDIA",
      value: formatRupiahSigned(
        pettyCashBalance
      ),
    },
    {
      label: "TOTAL MASUK",
      value: formatRupiahSigned(
        totalApprovedIn
      ),
    },
    {
      label: "TOTAL KELUAR",
      value: formatRupiahSigned(
        totalApprovedOut
      ),
    },
    {
      label: "PENDING",
      value: String(
        pendingCount
      ),
    },
  ];

  summaryCards.forEach(
    (card, index) => {
      const x =
        margin +
        index *
          (cardWidth + gap);

      doc.setDrawColor(
        211,
        225,
        233
      );

      doc.setFillColor(
        247,
        250,
        252
      );

      doc.roundedRect(
        x,
        cardY,
        cardWidth,
        cardHeight,
        2,
        2,
        "FD"
      );

      doc.setFont(
        "helvetica",
        "bold"
      );

      doc.setFontSize(6.5);

      doc.setTextColor(
        113,
        136,
        153
      );

      doc.text(
        card.label,
        x + 4,
        cardY + 6
      );

      doc.setFont(
        "helvetica",
        "bold"
      );

      doc.setFontSize(10);

      doc.setTextColor(
        18,
        59,
        93
      );

      doc.text(
        card.value,
        x + 4,
        cardY + 13
      );
    }
  );

  // =====================================================
  // TABLE DATA
  // =====================================================

  const tableRows =
    filteredTransactions.map(
      (
        transaction,
        index
      ) => {
        const moneyIn =
          isMoneyIn(
            transaction.type
          );

        return [
          String(index + 1),

          // =================================================
          // TANGGAL TRANSAKSI
          // =================================================
          formatDateOnly(
            transaction.trxDate
          ),

          transaction.number ||
            "-",

          transaction.description ||
            "-",

          transaction.category ||
            "-",

          // =================================================
          // DEBET / KELUAR
          // =================================================
          !moneyIn &&
          transaction.status ===
            "APPROVED"
            ? formatRupiahSigned(
                transaction.amount
              )
            : "-",

          // =================================================
          // KREDIT / MASUK
          // =================================================
          moneyIn &&
          transaction.status ===
            "APPROVED"
            ? formatRupiahSigned(
                transaction.amount
              )
            : "-",

          // =================================================
          // SALDO
          // =================================================
          transaction.status ===
          "APPROVED"
            ? formatRupiahSigned(
                transaction.balanceAfter
              )
            : "Belum diposting",

          transaction.status ||
            "-",
        ];
      }
    );

  // =====================================================
  // TABLE
  // =====================================================

  autoTable(doc, {
    startY: 57,

    head: [
      [
        "No",
        "Tanggal",
        "Nomor Transaksi",
        "Keterangan",
        "Kategori",
        "Debet",
        "Kredit",
        "Saldo",
        "Status",
      ],
    ],

    body: tableRows,

    margin: {
      left: margin,
      right: margin,
    },

    theme: "grid",

    styles: {
      font: "helvetica",
      fontSize: 7.5,
      cellPadding: 3,

      textColor: [
        36,
        59,
        75,
      ],

      lineColor: [
        220,
        232,
        239,
      ],

      lineWidth: 0.2,

      valign: "middle",
    },

    headStyles: {
      font: "helvetica",
      fontStyle: "bold",
      fontSize: 7,

      textColor: [
        54,
        93,
        117,
      ],

      fillColor: [
        221,
        235,
        244,
      ],

      lineColor: [
        197,
        219,
        232,
      ],

      lineWidth: 0.2,

      halign: "left",
    },

    alternateRowStyles: {
      fillColor: [
        249,
        251,
        252,
      ],
    },

    columnStyles: {
      0: {
        halign: "center",
        cellWidth: 10,
      },

      1: {
        cellWidth: 25,
      },

      2: {
        cellWidth: 38,
      },

      3: {
        cellWidth: "auto",
      },

      4: {
        cellWidth: 28,
      },

      5: {
        halign: "right",
        cellWidth: 34,
      },

      6: {
        halign: "right",
        cellWidth: 34,
      },

      7: {
        halign: "right",
        cellWidth: 36,
      },

      8: {
        halign: "center",
        cellWidth: 24,
      },
    },

    // ===================================================
    // STATUS
    // ===================================================

    didParseCell(data) {
      if (
        data.section ===
          "body" &&
        data.column.index === 8
      ) {
        const status =
          String(
            data.cell.raw || ""
          );

        if (
          status === "APPROVED" ||
          status === "PENDING" ||
          status === "REJECTED"
        ) {
          data.cell.styles.fontStyle =
            "bold";
        }
      }
    },

    // ===================================================
    // FOOTER
    // ===================================================

    didDrawPage() {
      const pageNumber =
        doc.getNumberOfPages();

      doc.setFont(
        "helvetica",
        "normal"
      );

      doc.setFontSize(6.5);

      doc.setTextColor(
        129,
        147,
        160
      );

      doc.text(
        "MGB ERP • Petty Cash",
        margin,
        pageHeight - 7
      );

      doc.text(
        `Halaman ${pageNumber}`,
        pageWidth - margin,
        pageHeight - 7,
        {
          align: "right",
        }
      );
    },
  });

  // =====================================================
  // FILE NAME
  // =====================================================

  const safeLocation =
    locationName
      .replace(/[<>:"\/\\|?*]+/g, "")
      .replace(/\s+/g, "-")
      .trim() || "Pusat";

  const dateNow =
    new Date()
      .toISOString()
      .slice(0, 10);

  const fileName =
    `Petty-Cash-${safeLocation}-${dateNow}.pdf`;

  // =====================================================
  // DIRECT DOWNLOAD
  // =====================================================

  doc.save(fileName);
}

  /*
  \=========================================================
  RENDER
  \=========================================================
  */

  return (
    <div className="petty-cash-page min-h-screen bg-[radial-gradient(circle_at_top_right,\_rgba(0,82,156,0.08),\_transparent_28%),linear-gradient(180deg,#F7FAFC_0%,#EEF4F8_100%)] text-[#173D59]">

      {/* =================================================
          TOP HEADER
          \================================================= */}

      <header className="sticky top-0 z-30 border-b border-[#D7E5ED] bg-white/95 backdrop-blur-xl">

        <div className="px-5 py-4 lg:px-8">

          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">

            <div className="flex min-w-0 items-center gap-3">

              <div className="relative">

                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#00529C] to-[#0077C8] text-white shadow-[0_8px_20px_rgba(0,102,179,0.20)]">

                  <Wallet size={20} />

                </div>

                <span className="absolute -bottom-1 -right-1 h-3 w-3 rounded-full border-2 border-white bg-emerald-500" />

              </div>

              <div className="min-w-0">

                <div className="flex flex-wrap items-center gap-2">

                  <h1 className="text-[19px] font-extrabold tracking-[-0.025em] text-[#123B5D]">
                    Petty Cash
                  </h1>

                  <span className="rounded-full border border-[#CFE2ED] bg-[#F0F7FB] px-2 py-0.5 text-[8px] font-bold uppercase tracking-[0.12em] text-[#00529C]">
                    Finance
                  </span>

                </div>

                <p className="mt-0.5 text-[10px] font-medium text-[#8094A2]">
                  Mutasi rekening kas kecil • kontrol saldo dan transaksi terverifikasi
                </p>

              </div>

            </div>

            <div className="flex flex-wrap items-center gap-2">

              {/* LOCATION */}

              <div className="relative">

                {isCentralAdmin ? (
                  <select
                    value={
                      selectedLocationId ===
                      null
                        ? "PUSAT"
                        : String(
                            selectedLocationId
                          )
                    }
                    onChange={(e) =>
                      handleLocationChange(
                        e.target.value
                      )
                    }
                    className="h-10 min-w-[225px] appearance-none rounded-xl border border-[#C8DCE8] bg-[#F7FAFC] px-3.5 pr-9 text-[10px] font-bold text-[#315A78] shadow-sm outline-none transition focus:border-[#00529C] focus:bg-white focus:ring-4 focus:ring-[#00529C]/10"
                  >
                    <option value="PUSAT">
                      PUSAT • Petty Cash Pusat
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
                          {outlet.code} •{" "}
                          {outlet.name}
                        </option>
                      )
                    )}
                  </select>
                ) : (
                  <div className="flex h-10 items-center gap-2 rounded-xl border border-[#C8DCE8] bg-[#F1F7FB] px-3.5 text-[10px] font-bold text-[#315A78]">

                    {selectedLocationId ===
                    null ? (
                      <Landmark
                        size={14}
                        className="text-[#00529C]"
                      />
                    ) : (
                      <Building2
                        size={14}
                        className="text-[#00529C]"
                      />
                    )}

                    {userLocationLabel}

                  </div>
                )}

                {isCentralAdmin && (
                  <ChevronDown
                    size={13}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#7896AA]"
                  />
                )}

              </div>

              <button
                type="button"
                onClick={
                  loadPettyCash
                }
                disabled={loading}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#C8DCE8] bg-card px-3.5 text-[10px] font-bold text-[#315A78] shadow-sm transition hover:border-[#9DBDD0] hover:bg-[#F4F9FC] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw
                  size={14}
                  className={
                    loading
                      ? "animate-spin"
                      : ""
                  }
                />
                Refresh
              </button>

              {canCreateTransaction && (
                <button
                  type="button"
                  onClick={
                    openManualTransaction
                  }
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00529C] to-[#087CC1] px-4 text-[10px] font-extrabold text-white shadow-[0_8px_20px_rgba(0,102,179,0.18)] transition hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(0,102,179,0.24)]"
                >
                  <ArrowUpRight
                    size={15}
                  />
                  Transaksi Keluar
                </button>
              )}

              {canTopUp && (
                <button
                  type="button"
                  onClick={openTopUp}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#006BBA] to-[#0088D1] px-4 text-[10px] font-extrabold text-white shadow-[0_8px_20px_rgba(8,122,86,0.18)] transition hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(8,122,86,0.24)]"
                >
                  <Plus size={15} />
                  Top Up
                </button>
              )}

            </div>

          </div>

        </div>

      </header>

      {/* =================================================
          MAIN
          \================================================= */}

      <main className="px-4 py-6 sm:px-5 lg:px-8 lg:py-7">

        {/* =================================================
            HERO / BALANCE
            \================================================= */}

        <section className="grid gap-4 xl:grid-cols-[1.65fr_1fr_1fr_1fr]">

          {/* BALANCE CARD */}

          <div
            className={
              "relative min-h-[185px] overflow-hidden rounded-2xl p-6 text-white shadow-[0_18px_45px_rgba(22,75,110,0.14)] " +
              (pettyCashBalance < 0
                ? "bg-gradient-to-br from-[#A91D16] via-[#C62828] to-[#9E1B16]"
                : "bg-gradient-to-br from-[#004F98] via-[#0066B3] to-[#0088D1]")
            }
          >

            <div className="absolute -right-12 -top-20 h-64 w-64 rounded-full border-[32px] border-white/[0.06]" />

            <div className="absolute -bottom-24 right-20 h-52 w-52 rounded-full border-[25px] border-white/[0.05]" />

            <div className="absolute right-8 top-8 opacity-10">
              <Wallet size={90} />
            </div>

            <div className="relative z-10">

              <div className="flex items-center justify-between">

                <div className="flex items-center gap-2">

                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15">

                    <CreditCard
                      size={15}
                    />

                  </div>

                  <div>

                    <div className="text-[9px] font-bold uppercase tracking-[0.16em] text-white/70">
                      Saldo Tersedia
                    </div>

                    <div className="mt-0.5 text-[10px] font-medium text-white/85">
                      {selectedLocationId ===
                      null
                        ? "Petty Cash Pusat"
                        : "Petty Cash Outlet"}
                    </div>

                  </div>

                </div>

                <MoreHorizontal
                  size={18}
                  className="text-white/65"
                />

              </div>

              <div className="mt-6">

                <div className="text-[31px] font-extrabold tracking-[-0.04em]">

                  {formatRupiahSigned(
                    pettyCashBalance
                  )}

                </div>

                {pettyCashBalance < 0 ? (
                  <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[9px] font-bold text-white ring-1 ring-white/10">
                    <CircleX size={10} />
                    Saldo negatif
                  </div>
                ) : (
                  <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[9px] font-bold text-white ring-1 ring-white/10">
                    <Check size={10} />
                    Saldo aktif
                  </div>
                )}

              </div>

              <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-3">

                <span className="text-[9px] font-medium text-white/60">
                  Lokasi rekening
                </span>

                <span className="max-w-[65%] truncate text-right text-[9px] font-bold text-white/90">
                  {userLocationLabel}
                </span>

              </div>

            </div>

          </div>

          {/* TOTAL IN */}

          <div className="group rounded-2xl border border-[var(--erp-panel-tone-a7f3d0)] bg-gradient-to-br from-[var(--erp-panel-tone-ecfdf5)] via-[var(--erp-panel-tone-d1fae5)] to-[var(--erp-panel-tone-a7f3d0)] p-5 shadow-[0_8px_28px_rgba(5,150,105,0.10)] transition hover:-translate-y-0.5 hover:shadow-[0_12px_32px_rgba(5,150,105,0.16)]">

            <div className="flex items-start justify-between">

              <div>

                <div className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#8195A3]">
                  Total Masuk
                </div>

                <div className="mt-4 text-[21px] font-extrabold tracking-tight text-[#0284C7] dark:text-[#38BDF8]">
                  {formatRupiahSigned(
                    totalApprovedIn
                  )}
                </div>

              </div>

              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAF6FB] text-[#00529C] transition group-hover:scale-105">

                <ArrowDownLeft
                  size={18}
                />

              </div>

            </div>

            <div className="mt-5 flex items-center justify-between border-t border-[#EDF2F5] pt-3">

              <span className="text-[9px] text-[#91A1AC]">
                Transaksi approved
              </span>

              <span className="text-[9px] font-extrabold text-[#0284C7] dark:text-[#38BDF8]">
                Masuk
              </span>

            </div>

          </div>

          {/* TOTAL OUT */}

          <div className="group rounded-2xl border border-[var(--erp-panel-tone-a7f3d0)] bg-gradient-to-br from-[var(--erp-panel-tone-ecfdf5)] via-[var(--erp-panel-tone-d1fae5)] to-[var(--erp-panel-tone-a7f3d0)] p-5 shadow-[0_8px_28px_rgba(5,150,105,0.10)] transition hover:-translate-y-0.5 hover:shadow-[0_12px_32px_rgba(5,150,105,0.16)]">

            <div className="flex items-start justify-between">

              <div>

                <div className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#8195A3]">
                  Total Keluar
                </div>

                <div className="mt-4 text-[21px] font-extrabold tracking-tight text-[#C62828]">
                  {formatRupiahSigned(
                    totalApprovedOut
                  )}
                </div>

              </div>

              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF1F1] text-[#C62828] transition group-hover:scale-105">

                <ArrowUpRight
                  size={18}
                />

              </div>

            </div>

            <div className="mt-5 flex items-center justify-between border-t border-[#EDF2F5] pt-3">

              <span className="text-[9px] text-[#91A1AC]">
                Transaksi approved
              </span>

              <span className="text-[9px] font-bold text-[#C62828]">
                Keluar
              </span>

            </div>

          </div>

          {/* PENDING */}

          <div className="group rounded-2xl border border-[var(--erp-panel-tone-a7f3d0)] bg-gradient-to-br from-[var(--erp-panel-tone-ecfdf5)] via-[var(--erp-panel-tone-d1fae5)] to-[var(--erp-panel-tone-a7f3d0)] p-5 shadow-[0_8px_28px_rgba(5,150,105,0.10)] transition hover:-translate-y-0.5 hover:shadow-[0_12px_32px_rgba(5,150,105,0.16)]">

            <div className="flex items-start justify-between">

              <div>

                <div className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#8195A3]">
                  Menunggu Approval
                </div>

                <div className="mt-4 text-[27px] font-extrabold tracking-tight text-[#123B5D]">
                  {pendingCount}
                </div>

              </div>

              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF7FC] text-[#00529C] transition group-hover:scale-105">

                <Clock3 size={18} />

              </div>

            </div>

            <div className="mt-5 flex items-center justify-between border-t border-[#EDF2F5] pt-3">

              <span className="text-[9px] text-[#91A1AC]">
                Perlu tindakan
              </span>

              <span className="text-[9px] font-bold text-[#00529C]">
                {canApprove
                  ? "Approval"
                  : "Monitoring"}
              </span>

            </div>

          </div>

        </section>

        {/* =================================================
            MINI STAT BAR
            \================================================= */}

        <section className="mt-4 grid gap-3 sm:grid-cols-3">

          <div className="flex items-center justify-between rounded-2xl border border-[var(--erp-panel-tone-a7f3d0)] bg-gradient-to-br from-[var(--erp-panel-tone-ecfdf5)] via-[var(--erp-panel-tone-d1fae5)] to-[var(--erp-panel-tone-bbf7d0)] px-4 py-3.5 shadow-[0_8px_24px_rgba(5,150,105,0.10)] backdrop-blur-sm">

            <div className="flex items-center gap-2.5">

              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EAF6FB] text-[#00529C]">
                <CreditCard size={14} />
              </div>

              <div>
                <div className="text-[8px] font-bold uppercase tracking-[0.12em] text-[#91A0AB]">
                  Total Mutasi
                </div>

                <div className="mt-0.5 text-[12px] font-extrabold text-[#244B65]">
                  {locationTransactions.length}
                </div>
              </div>

            </div>

            <span className="text-[9px] font-semibold text-[#78909F]">
              transaksi
            </span>

          </div>

          <div className="flex items-center justify-between rounded-2xl border border-[var(--erp-panel-tone-a7f3d0)] bg-gradient-to-br from-[var(--erp-panel-tone-ecfdf5)] via-[var(--erp-panel-tone-d1fae5)] to-[var(--erp-panel-tone-bbf7d0)] px-4 py-3.5 shadow-[0_8px_24px_rgba(5,150,105,0.10)] backdrop-blur-sm">

            <div className="flex items-center gap-2.5">

              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-f1eff3)] text-[#006BBA]">
                <Check size={14} />
              </div>

              <div>
                <div className="text-[8px] font-bold uppercase tracking-[0.12em] text-[#91A0AB]">
                  Approved
                </div>

                <div className="mt-0.5 text-[12px] font-extrabold text-[#244B65]">
                  {approvedCount}
                </div>
              </div>

            </div>

            <span className="text-[9px] font-semibold text-[#006BBA]">
              selesai
            </span>

          </div>

          <div className="flex items-center justify-between rounded-2xl border border-[var(--erp-panel-tone-a7f3d0)] bg-gradient-to-br from-[var(--erp-panel-tone-ecfdf5)] via-[var(--erp-panel-tone-d1fae5)] to-[var(--erp-panel-tone-bbf7d0)] px-4 py-3.5 shadow-[0_8px_24px_rgba(5,150,105,0.10)] backdrop-blur-sm">

            <div className="flex items-center gap-2.5">

              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FFF1F1] text-[#C62828]">
                <CircleX size={14} />
              </div>

              <div>
                <div className="text-[8px] font-bold uppercase tracking-[0.12em] text-[#91A0AB]">
                  Rejected
                </div>

                <div className="mt-0.5 text-[12px] font-extrabold text-[#244B65]">
                  {rejectedCount}
                </div>
              </div>

            </div>

            <span className="text-[9px] font-semibold text-[#C62828]">
              ditolak
            </span>

          </div>

        </section>

        {/* =================================================
            REKENING KORAN
            \================================================= */}

        <section className="pc-statement mt-5 overflow-hidden rounded-[22px] border border-[#D2E0E8] bg-card shadow-[0_18px_55px_rgba(18,59,93,0.09)] ring-1 ring-white">

          {/* SECTION HEADER */}

          <div className="border-b border-[#D5E3EB] bg-[linear-gradient(135deg,#F8FBFD_0%,#FFFFFF_48%,#F2F8FC_100%)] px-5 py-5 lg:px-6">

            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">

              <div className="flex items-center gap-3">

                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#00529C] to-[#0A87C9] text-white shadow-[0_6px_16px_rgba(0,102,179,0.16)]">

                  <CreditCard size={17} />

                </div>

                <div>

                  <div className="flex flex-wrap items-center gap-2">

                    <h2 className="text-[16px] font-extrabold tracking-tight text-[#123B5D]">
                      Rekening Koran
                    </h2>

                    <span className="rounded-full border border-[#CFE1EC] bg-[#EFF7FB] px-2.5 py-1 text-[8px] font-bold tracking-wide text-[#00529C]">
                      {filteredTransactions.length} MUTASI
                    </span>

                  </div>

                  <p className="mt-1 text-[9px] font-medium text-[#879AA7]">
                    Riwayat transaksi, approval, dan pergerakan saldo Petty Cash
                  </p>

                </div>

              </div>

              <div className="flex items-center gap-2">

                <div className="hidden items-center gap-1.5 rounded-lg bg-[#F2F7FA] px-3 py-2 text-[9px] font-bold text-[#668196] lg:flex">

                  <SlidersHorizontal
                    size={12}
                    className="text-[#00529C]"
                  />

                  Filter mutasi

                </div>

                <button
                  type="button"
                  onClick={
                    exportPettyCashPDF
                  }
                  disabled={
                    loading ||
                    loadingUser ||
                    filteredTransactions.length ===
                      0
                  }
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-[#C7DBE7] bg-card px-3.5 text-[9px] font-bold text-[#00529C] shadow-sm transition hover:border-[#94BAD0] hover:bg-[#F0F7FB] disabled:cursor-not-allowed disabled:opacity-50"
                >

                  <FileDown
                    size={13}
                  />

                  Export PDF

                </button>

              </div>

            </div>

            {/* FILTER BAR */}

            <div className="mt-5 rounded-2xl border border-[#D7E5EC] bg-[#F4F8FB] p-3.5 shadow-inner">

              <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr_auto]">

                {/* SEARCH */}

                <div className="relative">

                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#7896AA]"
                  />

                  <input
                    type="text"
                    value={search}
                    onChange={(e) =>
                      setSearch(
                        e.target.value
                      )
                    }
                    placeholder="Cari nomor, keterangan, kategori, referensi..."
                    className="h-10 w-full rounded-lg border border-[#C9DCE8] bg-card pl-9 pr-3 text-[10px] font-medium text-[#344B5B] outline-none transition placeholder:text-[#9AAAB5] focus:border-[#00529C] focus:ring-4 focus:ring-[#00529C]/10"
                  />

                </div>

                {/* STATUS */}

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
                    className="h-10 w-full appearance-none rounded-lg border border-[#C9DCE8] bg-card px-3 pr-8 text-[10px] font-semibold text-[#4D6271] outline-none transition focus:border-[#00529C] focus:ring-4 focus:ring-[#00529C]/10"
                  >

                    <option value="ALL">
                      Semua Status
                    </option>

                    <option value="PENDING">
                      PENDING
                    </option>

                    <option value="APPROVED">
                      APPROVED
                    </option>

                    <option value="REJECTED">
                      REJECTED
                    </option>

                  </select>

                  <ChevronDown
                    size={12}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#7896AA]"
                  />

                </div>

                {/* FROM */}

                <div className="relative">

                  <CalendarDays
                    size={13}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#7896AA]"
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
                    className="h-10 w-full rounded-lg border border-[#C9DCE8] bg-card pl-9 pr-2 text-[10px] font-medium text-[#4D6271] outline-none transition focus:border-[#00529C] focus:ring-4 focus:ring-[#00529C]/10"
                  />

                </div>

                {/* TO */}

                <div className="relative">

                  <CalendarDays
                    size={13}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#7896AA]"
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
                    className="h-10 w-full rounded-lg border border-[#C9DCE8] bg-card pl-9 pr-2 text-[10px] font-medium text-[#4D6271] outline-none transition focus:border-[#00529C] focus:ring-4 focus:ring-[#00529C]/10"
                  />

                </div>

                {/* RESET */}

                {(
                  search ||
                  statusFilter !==
                    "ALL" ||
                  tanggalMulai ||
                  tanggalSelesai
                ) ? (
                  <button
                    type="button"
                    onClick={
                      resetFilter
                    }
                    className="h-10 rounded-lg border border-[#C7DBE7] bg-card px-3.5 text-[9px] font-bold text-[#00529C] transition hover:bg-[#EAF5FB]"
                  >
                    Reset Filter
                  </button>
                ) : (
                  <div className="hidden xl:block" />
                )}

              </div>

            </div>

          </div>

          {/* LOCATION BAR */}

          <div className="flex flex-col gap-3 border-b border-[#D7E4EC] bg-[#F5F9FC] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between lg:px-6">

            <div className="flex items-center gap-2.5">

              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#CFE0E9] bg-card text-[#00529C] shadow-sm">

                {selectedLocationId ===
                null ? (
                  <Landmark size={14} />
                ) : (
                  <Building2 size={14} />
                )}

              </div>

              <div>

                <div className="text-[8px] font-bold uppercase tracking-[0.14em] text-[#879BA8]">
                  Rekening / Lokasi Aktif
                </div>

                <div className="mt-0.5 text-[10px] font-extrabold text-[#245675]">
                  {userLocationLabel}
                </div>

              </div>

            </div>

            <div className="flex items-center gap-4">

              <div className="text-[9px] text-[#8195A3]">

                Menampilkan{" "}

                <span className="font-extrabold text-[#00529C]">
                  {filteredTransactions.length}
                </span>{" "}

                dari{" "}

                <span className="font-bold text-[#4D6677]">
                  {locationTransactions.length}
                </span>{" "}
                transaksi

              </div>

              {search ||
              statusFilter !==
                "ALL" ||
              tanggalMulai ||
              tanggalSelesai ? (
                <span className="rounded-full bg-[#EAF5FB] px-2.5 py-1 text-[8px] font-bold text-[#00529C]">
                  Filter aktif
                </span>
              ) : null}

            </div>

          </div>

          {/* =================================================
              TABLE
              \================================================= */}

          <div className="overflow-x-auto bg-[#F9FBFC]">

            <table className="pc-statement-table min-w-[1280px] w-full border-separate border-spacing-0">

              <thead>

                <tr className="bg-[linear-gradient(180deg,#0B4268_0%,#073754_100%)]">

                  <th className="w-[55px] px-4 py-4 text-center text-[10px] font-extrabold uppercase tracking-[0.12em] text-white">
                    No
                  </th>

                  <th className="w-[125px] px-4 py-4 text-left text-[10px] font-extrabold uppercase tracking-[0.12em] text-white">
                    Tanggal
                  </th>

                  <th className="w-[170px] px-4 py-4 text-left text-[10px] font-extrabold uppercase tracking-[0.12em] text-white">
                    Nomor Transaksi
                  </th>

                  <th className="min-w-[290px] px-4 py-4 text-left text-[10px] font-extrabold uppercase tracking-[0.12em] text-white">
                    Keterangan
                  </th>

                  <th className="w-[140px] px-4 py-4 text-left text-[10px] font-extrabold uppercase tracking-[0.12em] text-white">
                    Kategori
                  </th>

                  <th className="w-[160px] px-4 py-4 text-right text-[10px] font-extrabold uppercase tracking-[0.12em] text-white">
                    Keluar
                  </th>

                  <th className="w-[160px] px-4 py-4 text-right text-[10px] font-extrabold uppercase tracking-[0.12em] text-white">
                    Masuk
                  </th>

                  <th className="w-[170px] px-4 py-4 text-right text-[10px] font-extrabold uppercase tracking-[0.12em] text-white">
                    Saldo
                  </th>

                  <th className="w-[120px] px-4 py-4 text-center text-[10px] font-extrabold uppercase tracking-[0.12em] text-white">
                    Status
                  </th>

                  <th className="w-[170px] px-4 py-4 text-center text-[10px] font-extrabold uppercase tracking-[0.12em] text-white">
                    Aksi
                  </th>

                </tr>

              </thead>

              <tbody>

                {loading ||
                loadingUser ? (
                  <tr>

                    <td
                      colSpan={10}
                      className="px-5 py-24"
                    >

                      <div className="flex flex-col items-center">

                        <div className="relative">

                          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EAF4F9] text-[#00529C]">
                            <RefreshCw
                              size={21}
                              className="animate-spin"
                            />
                          </div>

                        </div>

                        <p className="mt-4 text-[11px] font-extrabold text-[#42647A]">
                          Memuat rekening koran
                        </p>

                        <p className="mt-1 text-[9px] text-[#91A3AE]">
                          Mengambil data Petty Cash...
                        </p>

                      </div>

                    </td>

                  </tr>
                ) : filteredTransactions.length ===
                  0 ? (
                  <tr>

                    <td
                      colSpan={10}
                      className="px-5 py-24"
                    >

                      <div className="flex flex-col items-center">

                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#DCE8EF] bg-[#F5F9FC] text-[#7B96A7]">

                          <Wallet size={24} />

                        </div>

                        <p className="mt-4 text-[12px] font-extrabold text-[#536F82]">
                          Tidak ada mutasi
                        </p>

                        <p className="mt-1 max-w-md text-center text-[9px] leading-5 text-[#91A3AE]">
                          Tidak ditemukan transaksi Petty Cash yang sesuai dengan filter dan lokasi yang dipilih.
                        </p>

                        {(search ||
                          statusFilter !==
                            "ALL" ||
                          tanggalMulai ||
                          tanggalSelesai) && (
                          <button
                            type="button"
                            onClick={
                              resetFilter
                            }
                            className="mt-4 rounded-lg border border-[#C7DBE7] bg-card px-3.5 py-2 text-[9px] font-bold text-[#00529C] shadow-sm transition hover:bg-[#EAF5FB]"
                          >
                            Hapus Filter
                          </button>
                        )}

                      </div>

                    </td>

                  </tr>
                ) : (
                  dailyTransactions.map(
                    (
                      transaction,
                      index
                    ) => {
                      const moneyIn =
                        isMoneyIn(
                          transaction.type
                        );

                      const isPending =
                        transaction.status ===
                        "PENDING";

                      const isApproving =
                        approvingId ===
                        transaction.id;

                      const isRejecting =
                        rejectingId ===
                        transaction.id;

                      const isDeleting =
                        deletingId === transaction.id;

                      const canDeleteManualOrTopUp =
                        isManualOrTopUpTransaction(transaction);

                      const transactionBalance =
                        Number(
                          transaction.balanceAfter ??
                            0
                        );

                      const day = mutationDay(transaction.trxDate);
                      const isFirstRowOfDay =
                        index === 0 ||
                        mutationDay(dailyTransactions[index - 1].trxDate) !== day;
                      const openingBalance = dailyOpeningBalances.get(day);

                      return (
                        <Fragment key={transaction.id}>
                        {isFirstRowOfDay && day && (
                          <tr className="border-y border-sky-200 bg-sky-50 dark:border-sky-800 dark:bg-sky-950">
                            <td colSpan={10} className="px-4 py-3">
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <span className="inline-flex items-center gap-2 text-xs font-extrabold text-sky-800 dark:text-sky-200">
                                  <Wallet size={15} />
                                  Saldo Awal Hari • {formatDateOnly(day)}
                                </span>
                                <span className={
                                  "text-sm font-extrabold tabular-nums " +
                                  (openingBalance !== undefined && openingBalance < 0
                                    ? "text-red-600 dark:text-red-400"
                                    : "text-[#0284C7] dark:text-[#38BDF8]")
                                }>
                                  {openingBalance === undefined ? "—" : formatRupiahSigned(openingBalance)}
                                </span>
                              </div>
                            </td>
                          </tr>
                        )}
                        <tr
                          key={
                            transaction.id
                          }
                          className={
                            "group border-b border-[#DCE7ED] transition-all duration-200 " +
                            (isPending
                              ? "bg-[#EEF8FC] hover:bg-[#E5F3F9] shadow-[inset_3px_0_0\_#00529C]"
                              : index %
                                    2 ===
                                  0
                                ? "bg-card hover:bg-[#F4F9FC]"
                                : "bg-[#F8FAFC] hover:bg-[#F1F6F9]")
                          }
                        >

                          {/* NO */}

                          <td className="px-4 py-4 text-center align-middle">

                            <span className="text-[11px] font-extrabold tabular-nums text-[#6C8291]">
                              {String(
                                index + 1
                              ).padStart(
                                2,
                                "0"
                              )}
                            </span>

                          </td>

                          {/* TANGGAL */}

                          <td className="px-4 py-4 align-middle">

                            <div className="flex items-start gap-2">

                              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F0F6FA] text-[#62849A]">

                                <CalendarDays
                                  size={12}
                                />

                              </div>

                              <div>

                                <div className="whitespace-nowrap text-[11px] font-extrabold text-[#173D59]">
                                  {formatDateOnly(
                                    transaction.trxDate
                                  )}
                                </div>

                                <div className="mt-1 inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-[#DCE7ED] bg-card px-2 py-1 text-[9px] font-bold text-[#5C7484]">
                                  <Clock3 size={9} />
                                  {formatTransactionClock(transaction)}
                                </div>

                              </div>

                            </div>

                          </td>

                          {/* NUMBER */}

                          <td className="px-4 py-4 align-middle">

                            <div className="text-[11px] font-extrabold tracking-tight text-[#00529C]">
                              {transaction.number ||
                                "-"}
                            </div>

                            {transaction.referenceNumber && (
                              <div className="mt-1 max-w-[145px] truncate text-[9px] font-semibold text-[#6D8290]">
                                Ref.{" "}
                                {
                                  transaction.referenceNumber
                                }
                              </div>
                            )}

                            {transaction.paymentId && (
                              <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-[#F1F6F9] px-1.5 py-0.5 text-[8px] font-bold text-[#5F7685]">
                                Payment #
                                {
                                  transaction.paymentId
                                }
                              </div>
                            )}

                          </td>

                          {/* KETERANGAN */}

                          <td className="px-4 py-4 align-middle">

                            <div className="flex items-center gap-3">

                              <div
                                className={
                                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border shadow-sm " +
                                  (moneyIn
                                    ? "border-[#CBE4EF] bg-[#EFF8FC] text-[#00529C]"
                                    : "border-[#E6D8D8] bg-[#FFF7F7] text-[#C62828]")
                                }
                              >

                                {moneyIn ? (
                                  <ArrowDownLeft
                                    size={15}
                                  />
                                ) : (
                                  <ArrowUpRight
                                    size={15}
                                  />
                                )}

                              </div>

                              <div className="min-w-0">

                                <div className="max-w-[330px] truncate text-[11px] font-extrabold text-[#243F50]">
                                  {transaction.description ||
                                    "Tanpa keterangan"}
                                </div>

                                <div className="mt-1 flex items-center gap-1.5">

                                  {transaction.outlet ? (
                                    <>
                                      <Building2
                                        size={9}
                                        className="text-[#8AA0AE]"
                                      />

                                      <span className="max-w-[230px] truncate text-[9px] font-semibold text-[#657D8D]">
                                        {
                                          transaction
                                            .outlet
                                            .code
                                        }{" "}
                                        •{" "}
                                        {
                                          transaction
                                            .outlet
                                            .name
                                        }
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <Landmark
                                        size={9}
                                        className="text-[#8AA0AE]"
                                      />

                                      <span className="text-[9px] font-semibold text-[#657D8D]">
                                        Petty Cash Pusat
                                      </span>
                                    </>
                                  )}

                                </div>

                              </div>

                            </div>

                          </td>

                          {/* CATEGORY */}

                          <td className="px-4 py-4 align-middle">

                            {transaction.category ===
                            "LALAMOVE" ? (
                              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#C7DDE9] bg-[#EFF7FB] px-3 py-1.5 text-[9px] font-extrabold tracking-[0.04em] text-[#00529C]">

                                <Truck size={10} />

                                LALAMOVE

                              </span>
                            ) : (
                              <span className="inline-flex max-w-[120px] truncate rounded-lg border border-[#DFE7EC] bg-[#F7FAFC] px-2.5 py-1.5 text-[8px] font-bold text-[#617C8E]">
                                {transaction.category ||
                                  "-"}
                              </span>
                            )}

                          </td>

                          {/* OUT */}

                          <td className="px-4 py-4 text-right align-middle">

                            {!moneyIn ? (
                              <div>

                                <div
                                  className={
                                    "text-[11px] font-extrabold tabular-nums " +
                                    (transaction.status ===
                                    "APPROVED"
                                      ? "text-[#C62828]"
                                      : "text-[#A7B6C0]")
                                  }
                                >
                                  {formatRupiahSigned(
                                    transaction.amount
                                  )}
                                </div>

                                {transaction.status !==
                                  "APPROVED" && (
                                  <div className="mt-0.5 text-[8px] font-bold text-[#8B9EA8]">
                                    Belum diposting
                                  </div>
                                )}

                              </div>
                            ) : (
                              <span className="text-[#CBD6DC]">
                                —
                              </span>
                            )}

                          </td>

                          {/* IN */}

                          <td className="px-4 py-4 text-right align-middle">

                            {moneyIn ? (
                              <div>

                                <div
                                  className={
                                    "text-[11px] font-extrabold tabular-nums " +
                                    (transaction.status ===
                                    "APPROVED"
                                      ? "text-[#0284C7] dark:text-[#38BDF8]"
                                      : "text-[#A7B6C0]")
                                  }
                                >
                                  {formatRupiahSigned(
                                    transaction.amount
                                  )}
                                </div>

                                {transaction.status !==
                                  "APPROVED" && (
                                  <div className="mt-0.5 text-[8px] font-bold text-[#8B9EA8]">
                                    Belum diposting
                                  </div>
                                )}

                              </div>
                            ) : (
                              <span className="text-[#CBD6DC]">
                                —
                              </span>
                            )}

                          </td>

                          {/* BALANCE */}

                          <td className="px-4 py-4 text-right align-middle">

                            {transaction.status ===
                            "APPROVED" ? (
                              <div>

                                <div
                                  className={
                                    "text-[11px] font-extrabold tabular-nums " +
                                    (transactionBalance <
                                    0
                                      ? "text-[#EF4444]"
                                      : "text-[#0284C7] dark:text-[#38BDF8]")
                                  }
                                >
                                  {formatRupiahSigned(
                                    transaction.balanceAfter
                                  )}
                                </div>

                                <div className="mt-0.5 text-[8px] font-semibold text-[#7E929F]">
                                  Saldo akhir
                                </div>

                              </div>
                            ) : (
                              <span className="inline-flex rounded-lg border border-[#DCE5EA] bg-[#F4F7F9] px-2.5 py-1.5 text-[9px] font-bold text-[#7C919E]">
                                Belum diposting
                              </span>
                            )}

                          </td>

                          {/* STATUS */}

                          <td className="px-4 py-4 text-center align-middle">

                            <StatusBadge
                              status={
                                transaction.status
                              }
                            />

                          </td>

                          {/* ACTION */}

                          <td className="px-4 py-4 text-center align-middle">

                            {canDeleteManualOrTopUp || (canApprove && isPending) ? (
                              <div className="flex flex-wrap items-center justify-center gap-1.5">

                                {canApprove && isPending && (
                                  <>
                                <button
                                  type="button"
                                  disabled={isApproving || isRejecting || isDeleting}
                                  onClick={() => approveTransaction(transaction)}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#00529C] px-2.5 text-[8px] font-extrabold text-white shadow-sm transition hover:bg-[#005596] hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {isApproving ? <RefreshCw size={10} className="animate-spin" /> : <Check size={10} />}
                                  {isApproving ? "..." : "Approve"}
                                </button>

                                <button
                                  type="button"
                                  disabled={isApproving || isRejecting || isDeleting}
                                  onClick={() => rejectTransaction(transaction)}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E3CACA] bg-card px-2.5 text-[8px] font-extrabold text-[#C62828] transition hover:bg-[#FFF4F4] disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {isRejecting ? <RefreshCw size={10} className="animate-spin" /> : <CircleX size={10} />}
                                  {isRejecting ? "..." : "Reject"}
                                </button>
                                  </>
                                )}

                                {canDeleteManualOrTopUp && (
                                  <button
                                    type="button"
                                    disabled={isApproving || isRejecting || isDeleting}
                                    onClick={() => deleteManualOrTopUpTransaction(transaction)}
                                    title="Hapus transaksi manual / Top Up"
                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E3CACA] bg-card px-2.5 text-[8px] font-extrabold text-[#C62828] transition hover:bg-[#FFF4F4] disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    {isDeleting ? <RefreshCw size={10} className="animate-spin" /> : <Trash2 size={10} />}
                                    {isDeleting ? "..." : "Hapus"}
                                  </button>
                                )}

                              </div>
                            ) : (
                              <span className="text-[11px] font-bold text-[#B2C0C9]">
                                —
                              </span>
                            )}
                          </td>

                        </tr>
                        </Fragment>
                      );
                    }
                  )
                )}

              </tbody>

            </table>

          </div>

          {/* TABLE FOOTER */}

          {!loading &&
            !loadingUser &&
            filteredTransactions.length >
              0 && (
              <div className="flex flex-col gap-3 border-t border-[#D5E2E9] bg-[#F5F9FC] px-5 py-4 sm:flex-row sm:items-center sm:justify-between lg:px-6">

                <div className="flex items-center gap-2">

                  <div className="h-2 w-2 rounded-full bg-[#00529C]" />

                  <span className="text-[8px] font-medium text-[#718B9C]">
                    Data transaksi berdasarkan tanggal transaksi
                    <span className="font-bold text-[#4D6677]">
                      {" "}
                      (trxDate)
                    </span>
                  </span>

                </div>

                <div className="flex items-center gap-4 text-[8px]">

                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#006BBA]" />
                    <span className="font-semibold text-[#718B9C]">
                      Masuk
                    </span>
                  </span>

                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#C62828]" />
                    <span className="font-semibold text-[#718B9C]">
                      Keluar
                    </span>
                  </span>

                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#00529C]" />
                    <span className="font-semibold text-[#718B9C]">
                      Pending
                    </span>
                  </span>

                </div>

              </div>
            )}

        </section>

      </main>

      {/* ===================================================
          MODAL TRANSAKSI KELUAR
          \=================================================== */}

      {showManual && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#061F31]/60 p-4 backdrop-blur-md"
          onMouseDown={(e) => {
            if (
              e.target === e.currentTarget &&
              !savingManual
            ) {
              setShowManual(false);
            }
          }}
        >

          <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/60 bg-card shadow-[0_30px_100px_rgba(0,30,50,0.30)]">

            {/* MODAL HEADER */}

            <div className="relative overflow-hidden border-b border-[#D9E6ED] bg-gradient-to-br from-[#F1F8FC] via-white to-[#F8FBFD] px-6 py-5">

              <div className="absolute -right-10 -top-16 h-40 w-40 rounded-full bg-[#00529C]/[0.04]" />

              <div className="relative flex items-center justify-between">

                <div className="flex items-center gap-3">

                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EAF5FB] text-[#00529C] shadow-sm">
                    <ArrowUpRight size={19} />
                  </div>

                  <div>

                    <h2 className="text-[16px] font-extrabold tracking-tight text-[#123B5D]">
                      Transaksi Keluar
                    </h2>

                    <p className="mt-0.5 text-[9px] font-medium text-[#8297A4]">
                      Catat pengeluaran Petty Cash
                    </p>

                  </div>

                </div>

                <button
                  type="button"
                  disabled={savingManual}
                  onClick={() =>
                    setShowManual(false)
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-[#8FA2AF] transition hover:bg-[#EDF4F8] hover:text-[#425766] disabled:opacity-50"
                >
                  <X size={17} />
                </button>

              </div>

            </div>

            {/* MODAL BODY */}

            <div className="max-h-[70vh] space-y-5 overflow-y-auto p-6">

              {/* LOCATION */}

              <div>

                <label className="mb-2 block text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#657B8A]">
                  Rekening / Lokasi
                </label>

                <div className="flex items-center gap-3 rounded-xl border border-[#D2E1E9] bg-[#F5F9FC] px-3.5 py-3">

                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-card text-[#00529C] shadow-sm">

                    {selectedLocationId ===
                    null ? (
                      <Landmark size={15} />
                    ) : (
                      <Building2 size={15} />
                    )}

                  </div>

                  <div>

                    <div className="text-[10px] font-extrabold text-[#315A78]">
                      {userLocationLabel}
                    </div>

                    <div className="mt-0.5 text-[8px] text-[#8B9EA9]">
                      Rekening yang akan digunakan
                    </div>

                  </div>

                </div>

              </div>

              {/* TYPE */}

              <div>

                <label className="mb-2 block text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#657B8A]">
                  Jenis Mutasi
                </label>

                <div className="flex items-center gap-3 rounded-xl border border-[#CBE0EB] bg-[#F0F8FC] px-3.5 py-3">

                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-card text-[#00529C] shadow-sm">
                    <ArrowUpRight size={15} />
                  </div>

                  <div>

                    <div className="text-[11px] font-extrabold tracking-tight text-[#00529C]">
                      KELUAR
                    </div>

                    <div className="mt-0.5 text-[8px] text-[#78909F]">
                      Saldo langsung berkurang saat transaksi disimpan
                    </div>

                  </div>

                </div>

              </div>

              {/* CATEGORY */}

              <div>

                <label className="mb-2 block text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#657B8A]">
                  Kategori
                </label>

                <div className="relative">

                  <select
                    value={
                      manualCategory
                    }
                    onChange={(e) =>
                      setManualCategory(
                        e.target.value
                      )
                    }
                    className="h-11 w-full appearance-none rounded-xl border border-[#D0E0E8] bg-card px-3.5 pr-10 text-[10px] font-semibold text-[#465B69] outline-none transition focus:border-[#00529C] focus:ring-4 focus:ring-[#00529C]/10"
                  >

                    <option value="LALAMOVE">
                      LALAMOVE
                    </option>

                    <option value="OPERASIONAL">
                      OPERASIONAL
                    </option>

                    <option value="TRANSPORTASI">
                      TRANSPORTASI
                    </option>

                    <option value="ATK">
                      ATK
                    </option>

                    <option value="KAS KECIL">
                      KAS KECIL
                    </option>

                    <option value="LAINNYA">
                      LAINNYA
                    </option>

                  </select>

                  <ChevronDown
                    size={14}
                    className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#8CA0AD]"
                  />

                </div>

              </div>

              {/* AMOUNT */}

              <div>

                <label className="mb-2 block text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#657B8A]">
                  Nominal Transaksi
                </label>

                <div className="relative">

                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[11px] font-extrabold text-[#738692]">
                    Rp
                  </span>

                  <input
                    type="text"
                    inputMode="numeric"
                    value={
                      manualAmount
                    }
                    onChange={(e) => {
                      const raw =
                        e.target.value.replace(
                          /\D/g,
                          ""
                        );

                      setManualAmount(
                        raw
                          ? Number(
                              raw
                            ).toLocaleString(
                              "id-ID"
                            )
                          : ""
                      );
                    }}
                    placeholder="0"
                    className="h-12 w-full rounded-xl border border-[#D0E0E8] bg-card pl-10 pr-4 text-[17px] font-extrabold tracking-tight text-[#123B5D] outline-none transition placeholder:text-[#C2CDD4] focus:border-[#00529C] focus:ring-4 focus:ring-[#00529C]/10"
                  />

                </div>

                {manualAmount && (
                  <div className="mt-1.5 text-[8px] font-medium text-[#8297A4]">
                    Nilai transaksi:{" "}
                    <span className="font-bold text-[#00529C]">
                      Rp{" "}
                      {formatRupiah(
                        parseRupiah(
                          manualAmount
                        )
                      )}
                    </span>
                  </div>
                )}

              </div>

              {/* DATE + REFERENCE */}

              <div className="grid gap-4 sm:grid-cols-2">

                <div>

                  <label className="mb-2 block text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#657B8A]">
                    Tanggal Transaksi
                  </label>

                  <div className="relative">

                    <CalendarDays
                      size={14}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8CA0AD]"
                    />

                    <input
                      type="date"
                      value={
                        manualDate
                      }
                      onChange={(e) =>
                        setManualDate(
                          e.target.value
                        )
                      }
                      className="h-11 w-full rounded-xl border border-[#D0E0E8] bg-card pl-10 pr-3 text-[10px] font-semibold text-[#465B69] outline-none transition focus:border-[#00529C] focus:ring-4 focus:ring-[#00529C]/10"
                    />

                  </div>

                  <p className="mt-1.5 text-[8px] text-[#91A1AC]">
                    Wajib YYYY-MM-DD (contoh: 2026-09-28).
                  </p>

                </div>

                <div>

                  <label className="mb-2 block text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#657B8A]">
                    Nomor Referensi
                  </label>

                  <input
                    type="text"
                    value={
                      manualReference
                    }
                    onChange={(e) =>
                      setManualReference(
                        e.target.value
                      )
                    }
                    placeholder="Contoh: LLMV-001"
                    className="h-11 w-full rounded-xl border border-[#D0E0E8] bg-card px-3.5 text-[10px] font-medium text-[#465B69] outline-none transition focus:border-[#00529C] focus:ring-4 focus:ring-[#00529C]/10"
                  />

                </div>

              </div>

              {/* DESCRIPTION */}

              <div>

                <label className="mb-2 block text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#657B8A]">
                  Keterangan
                </label>

                <textarea
                  value={
                    manualDescription
                  }
                  onChange={(e) =>
                    setManualDescription(
                      e.target.value
                    )
                  }
                  rows={3}
                  placeholder={
                    manualCategory ===
                    "LALAMOVE"
                      ? "Contoh: Ongkir Lalamove pengiriman barang..."
                      : "Keterangan transaksi..."
                  }
                  className="w-full resize-none rounded-xl border border-[#D0E0E8] bg-card px-3.5 py-3 text-[10px] font-medium leading-5 text-[#465B69] outline-none transition placeholder:text-[#A3B1BA] focus:border-[#00529C] focus:ring-4 focus:ring-[#00529C]/10"
                />

              </div>

              {/* INFO */}

              <div className="flex gap-3 rounded-xl border border-[#CDE1EC] bg-gradient-to-r from-[#EFF8FC] to-[#F8FBFD] px-4 py-3.5">

                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-card text-[#00529C] shadow-sm">
                  <Clock3 size={13} />
                </div>

                <div className="text-[9px] leading-5 text-[#637B8B]">

                  <span className="font-extrabold text-[#00529C]">
                    Menunggu approval.
                  </span>{" "}
                  Transaksi ini akan dibuat sebagai{" "}
                  <span className="font-bold text-[#17618B]">
                    KELUAR / PENDING
                  </span>
                  . Saldo Petty Cash belum berubah sampai transaksi disetujui.

                </div>

              </div>

            </div>

            {/* MODAL FOOTER */}

            <div className="flex flex-col-reverse gap-2 border-t border-[#D9E6ED] bg-[#F7FAFC] px-6 py-4 sm:flex-row sm:justify-end">

              <button
                type="button"
                disabled={
                  savingManual
                }
                onClick={() =>
                  setShowManual(
                    false
                  )
                }
                className="h-10 rounded-xl border border-[#CBDDE7] bg-card px-5 text-[9px] font-bold text-[#687B88] transition hover:bg-[#EDF5FA] disabled:opacity-50"
              >
                Batal
              </button>

              <button
                type="button"
                disabled={
                  savingManual ||
                  !manualAmount
                }
                onClick={
                  submitManualTransaction
                }
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00529C] to-[#087CC1] px-5 text-[9px] font-extrabold text-white shadow-[0_7px_18px_rgba(0,102,179,0.18)] transition hover:shadow-[0_9px_22px_rgba(0,102,179,0.24)] disabled:cursor-not-allowed disabled:opacity-50"
              >

                {savingManual ? (
                  <RefreshCw
                    size={13}
                    className="animate-spin"
                  />
                ) : (
                  <ArrowUpRight
                    size={13}
                  />
                )}

                {savingManual
                  ? "Memproses..."
                  : "Simpan Transaksi"}

              </button>

            </div>

          </div>

        </div>
      )}

      {/* ===================================================
          TOP UP MODAL
          \=================================================== */}

      {showTopUp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#061F31]/60 p-4 backdrop-blur-md"
          onMouseDown={(e) => {
            if (
              e.target === e.currentTarget &&
              !savingTopUp
            ) {
              setShowTopUp(false);
            }
          }}
        >

          <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/60 bg-card shadow-[0_30px_100px_rgba(0,30,50,0.30)]">

            {/* HEADER */}

            <div className="relative overflow-hidden border-b border-[#D9E6ED] bg-gradient-to-br from-[var(--erp-tone-f5f3f6)] via-white to-[var(--erp-tone-faf9fb)] px-6 py-5">

              <div className="absolute -right-10 -top-16 h-40 w-40 rounded-full bg-[#006BBA]/[0.04]" />

              <div className="relative flex items-center justify-between">

                <div className="flex items-center gap-3">

                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f1eff3)] text-[#006BBA] shadow-sm">
                    <Wallet size={19} />
                  </div>

                  <div>

                    <h2 className="text-[16px] font-extrabold tracking-tight text-[#123B5D]">
                      Top Up Petty Cash
                    </h2>

                    <p className="mt-0.5 text-[9px] font-medium text-[#8297A4]">
                      Tambahkan saldo ke rekening Petty Cash
                    </p>

                  </div>

                </div>

                <button
                  type="button"
                  disabled={savingTopUp}
                  onClick={() =>
                    setShowTopUp(
                      false
                    )
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-[#8FA2AF] transition hover:bg-[#EDF4F8] hover:text-[#425766] disabled:opacity-50"
                >
                  <X size={17} />
                </button>

              </div>

            </div>

            {/* BODY */}

            <div className="max-h-[70vh] space-y-5 overflow-y-auto p-6">

              {/* DESTINATION ACCOUNT */}

              <div>
                <label className="mb-2 block text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#657B8A]">
                  Rekening / Lokasi Tujuan
                </label>
                <select
                  value={topUpAccountId}
                  onChange={(e) => setTopUpAccountId(e.target.value ? Number(e.target.value) : "")}
                  disabled={savingTopUp}
                  className="h-12 w-full rounded-xl border border-[#D2E1E9] bg-card px-3.5 text-[11px] font-bold text-[#315A78] outline-none transition focus:border-[#006BBA] focus:ring-4 focus:ring-[#006BBA]/10 disabled:opacity-60"
                >
                  <option value="">Pilih rekening tujuan</option>
                  {accounts.filter((account) => account.isActive && (!isOutletAdmin || account.outletId === user?.outletId)).map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.outletId === null ? "Pusat" : account.outlet?.name || outlets.find((outlet) => outlet.id === account.outletId)?.name || `Outlet ${account.outletId}`} — {account.name} ({account.code})
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[8px] text-[#8B9EA9]">
                  Saldo hanya ditambahkan ke rekening tujuan yang dipilih. Rekening lain tidak berubah.
                </p>
                {topUpAccountId !== "" && (() => {
                  const account = accounts.find((item) => item.id === Number(topUpAccountId));
                  return account ? (
                    <div className="mt-2 rounded-lg bg-[#F5F9FC] px-3 py-2 text-[9px] text-[#657B8A]">
                      Saldo saat ini: <span className="font-extrabold text-[#315A78]">Rp {formatRupiah(account.currentBalance)}</span>
                    </div>
                  ) : null;
                })()}
              </div>

              {/* AMOUNT */}

              <div>

                <label className="mb-2 block text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#657B8A]">
                  Nominal Top Up
                </label>

                <div className="relative">

                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[11px] font-extrabold text-[#738692]">
                    Rp
                  </span>

                  <input
                    type="text"
                    inputMode="numeric"
                    value={
                      topUpAmount
                    }
                    onChange={(e) => {
                      const raw =
                        e.target.value.replace(
                          /\D/g,
                          ""
                        );

                      setTopUpAmount(
                        raw
                          ? Number(
                              raw
                            ).toLocaleString(
                              "id-ID"
                            )
                          : ""
                      );
                    }}
                    placeholder="0"
                    className="h-12 w-full rounded-xl border border-[#D0E0E8] bg-card pl-10 pr-4 text-[17px] font-extrabold tracking-tight text-[#123B5D] outline-none transition placeholder:text-[#C2CDD4] focus:border-[#006BBA] focus:ring-4 focus:ring-[#006BBA]/10"
                  />

                </div>

                {topUpAmount && (
                  <div className="mt-1.5 text-[8px] font-medium text-[#8297A4]">
                    Nilai top up:{" "}
                    <span className="font-bold text-[#006BBA]">
                      Rp{" "}
                      {formatRupiah(
                        parseRupiah(
                          topUpAmount
                        )
                      )}
                    </span>
                  </div>
                )}

              </div>

              {/* DATE + REF */}

              <div className="grid gap-4 sm:grid-cols-3">

                <div>
                  <label className="mb-2 block text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#657B8A]">
                    Tanggal Top Up
                  </label>

                  <div className="relative">

                    <CalendarDays
                      size={14}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8CA0AD]"
                    />

                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="YYYY-MM-DD"
                      maxLength={10}
                      value={topUpDate}
                      onChange={(e) => {
                        const value =
                          e.target.value
                            .replace(/[^0-9-]/g, "")
                            .slice(0, 10);

                        setTopUpDate(value);
                      }}
                      className="h-11 w-full rounded-xl border border-[#D0E0E8] bg-card pl-10 pr-3 text-[10px] font-semibold text-[#465B69] outline-none transition focus:border-[#006BBA] focus:ring-4 focus:ring-[#006BBA]/10"
                    />

                  </div>

                  <p className="mt-1.5 text-[8px] text-[#91A1AC]">
                    Format tanggal: YYYY-MM-DD.
                  </p>

                </div>

                <div>
                  <label className="mb-2 block text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#657B8A]">
                    Jam Top Up
                  </label>

                  <div className="relative">

                    <Clock3
                      size={14}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8CA0AD]"
                    />

                    <input
                      type="time"
                      value={topUpTime}
                      onChange={(e) =>
                        setTopUpTime(
                          e.target.value
                        )
                      }
                      className="h-11 w-full rounded-xl border border-[#D0E0E8] bg-card pl-10 pr-3 text-[10px] font-semibold text-[#465B69] outline-none transition focus:border-[#006BBA] focus:ring-4 focus:ring-[#006BBA]/10"
                    />

                  </div>

                  <p className="mt-1.5 text-[8px] text-[#91A1AC]">
                    Jam disimpan terpisah sebagai HH:mm.
                  </p>

                </div>

                <div>

                  <label className="mb-2 block text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#657B8A]">
                    Nomor Referensi
                  </label>

                  <input
                    type="text"
                    value={
                      topUpReference
                    }
                    onChange={(e) =>
                      setTopUpReference(
                        e.target.value
                      )
                    }
                    placeholder="Contoh: TOPUP-001"
                    className="h-11 w-full rounded-xl border border-[#D0E0E8] bg-card px-3.5 text-[10px] font-medium text-[#465B69] outline-none transition focus:border-[#006BBA] focus:ring-4 focus:ring-[#006BBA]/10"
                  />

                </div>

              </div>

              {/* DESCRIPTION */}

              <div>

                <label className="mb-2 block text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#657B8A]">
                  Keterangan
                </label>

                <textarea
                  value={
                    topUpDescription
                  }
                  onChange={(e) =>
                    setTopUpDescription(
                      e.target.value
                    )
                  }
                  rows={3}
                  placeholder="Keterangan Top Up..."
                  className="w-full resize-none rounded-xl border border-[#D0E0E8] bg-card px-3.5 py-3 text-[10px] font-medium leading-5 text-[#465B69] outline-none transition placeholder:text-[#A3B1BA] focus:border-[#006BBA] focus:ring-4 focus:ring-[#006BBA]/10"
                />

              </div>

              {/* INFO */}

              <div className="flex gap-3 rounded-xl border border-[var(--erp-tone-dbd6de)] bg-gradient-to-r from-[var(--erp-tone-f5f4f6)] to-[var(--erp-tone-faf9fb)] px-4 py-3.5">

                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-card text-[#006BBA] shadow-sm">
                  <Check size={13} />
                </div>

                <div className="text-[9px] leading-5 text-[#796576]">

                  <span className="font-extrabold text-[#006BBA]">
                    {isCentralAdmin ? "Top Up langsung approved." : "Menunggu approval Admin Pusat."}
                  </span>{" "}
                  {isCentralAdmin ? (
                    <>Transaksi akan dibuat sebagai <span className="font-bold text-[#006BBA]">IN / APPROVED</span> dan langsung menambah saldo rekening Petty Cash.</>
                  ) : (
                    <>Pengajuan akan dibuat sebagai <span className="font-bold text-amber-600">IN / PENDING</span>. Saldo outlet belum berubah sampai disetujui Admin Pusat.</>
                  )}

                </div>

              </div>

            </div>

            {/* FOOTER */}

            <div className="flex flex-col-reverse gap-2 border-t border-[#D9E6ED] bg-[#F7FAFC] px-6 py-4 sm:flex-row sm:justify-end">

              <button
                type="button"
                disabled={
                  savingTopUp
                }
                onClick={() =>
                  setShowTopUp(
                    false
                  )
                }
                className="h-10 rounded-xl border border-[#CBDDE7] bg-card px-5 text-[9px] font-bold text-[#687B88] transition hover:bg-[#EDF5FA] disabled:opacity-50"
              >
                Batal
              </button>

              <button
                type="button"
                disabled={
                  savingTopUp ||
                  !topUpAmount ||
                  !topUpAccountId
                }
                onClick={
                  submitTopUp
                }
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#006BBA] to-[#0088D1] px-5 text-[9px] font-extrabold text-white shadow-[0_7px_18px_rgba(8,122,86,0.18)] transition hover:shadow-[0_9px_22px_rgba(8,122,86,0.24)] disabled:cursor-not-allowed disabled:opacity-50"
              >

                {savingTopUp ? (
                  <RefreshCw
                    size={13}
                    className="animate-spin"
                  />
                ) : (
                  <Plus size={13} />
                )}

                {savingTopUp
                  ? "Memproses..."
                  : isCentralAdmin
                    ? "Top Up Sekarang"
                    : "Ajukan Top Up"}

              </button>

            </div>

          </div>

        </div>
      )}

      <style jsx global>{`
        .dark .petty-cash-page {
          background: radial-gradient(circle at top right, rgba(137,91,158,.12), transparent 28%), linear-gradient(180deg, var(--erp-legacy-151217) 0%, var(--erp-legacy-0f0c11) 100%) !important;
          color: var(--erp-legacy-e5e3e7) !important;
        }
        .dark .petty-cash-page header,
        .dark .petty-cash-page section,
        .dark .petty-cash-page [class*="bg-card"],
        .dark .petty-cash-page [class*="bg-[#F"],
        .dark .petty-cash-page [class*="bg-[#E"],
        .dark .petty-cash-page [class*="bg-[#D"] {
          background-color: var(--erp-legacy-1a171d) !important;
        }
        .dark .petty-cash-page header { border-color: var(--erp-legacy-342e38) !important; }
        .dark .petty-cash-page [class*="border-[#"] { border-color: var(--erp-legacy-3a333f) !important; }
        .dark .petty-cash-page [class*="text-[#1"],
        .dark .petty-cash-page [class*="text-[#2"],
        .dark .petty-cash-page [class*="text-[#3"],
        .dark .petty-cash-page [class*="text-[#4"],
        .dark .petty-cash-page [class*="text-[#5"],
        .dark .petty-cash-page [class*="text-[#6"],
        .dark .petty-cash-page [class*="text-[#7"],
        .dark .petty-cash-page [class*="text-[#8"],
        .dark .petty-cash-page [class*="text-[#9"] { color: var(--erp-legacy-c9bdcf) !important; }
        .dark .petty-cash-page input,
        .dark .petty-cash-page textarea,
        .dark .petty-cash-page select,
        .dark .petty-cash-page option {
          background-color: var(--erp-legacy-141117) !important;
          color: var(--erp-legacy-e5e3e7) !important;
          border-color: var(--erp-legacy-443d49) !important;
          color-scheme: dark;
        }
        .dark .petty-cash-page table tbody tr,
        .dark .petty-cash-page table tbody td { border-color: var(--erp-legacy-342e38) !important; }
        .dark .petty-cash-page [class*="hover:bg-[#"]\:hover { background-color: var(--erp-legacy-27222b) !important; }
        .dark .petty-cash-page [class*="bg-gradient-to-br from-[#F"],
        .dark .petty-cash-page [class*="bg-gradient-to-r from-[#F"] { background-image: linear-gradient(135deg, var(--erp-legacy-1f1923), var(--erp-legacy-161318)) !important; }
        .dark .petty-cash-page [class*="bg-[#FFF"],
        .dark .petty-cash-page [class*="bg-[#EFF"],
        .dark .petty-cash-page [class*="bg-[#F0"],
        .dark .petty-cash-page [class*="bg-[#F1"],
        .dark .petty-cash-page [class*="bg-[#F2"],
        .dark .petty-cash-page [class*="bg-[#F4"],
        .dark .petty-cash-page [class*="bg-[#F5"],
        .dark .petty-cash-page [class*="bg-[#F7"],
        .dark .petty-cash-page [class*="bg-[#F8"] { background-color: var(--erp-legacy-1e1a22) !important; }
        .dark .petty-cash-page [class*="text-[#00529C"] { color: #83c8ad !important; }

        /* Dark theme compatibility: support the common theme markers used by the ERP shell. */
        html.dark .petty-cash-page,
        body.dark .petty-cash-page,
        [data-theme="dark"] .petty-cash-page {
          background: radial-gradient(circle at top right, rgba(137,91,158,.12), transparent 28%), linear-gradient(180deg, var(--erp-legacy-151217) 0%, var(--erp-legacy-0f0c11) 100%) !important;
          color: var(--erp-legacy-e5e3e7) !important;
        }

        html.dark .petty-cash-page header,
        body.dark .petty-cash-page header,
        [data-theme="dark"] .petty-cash-page header {
          background-color: rgba(28, 22, 33, .96) !important;
          border-color: var(--erp-legacy-3a333f) !important;
        }

        /* Replace remaining light surfaces (cards, tables, modal bodies and footers). */
        html.dark .petty-cash-page [class\~="bg-card"],
        html.dark .petty-cash-page [class*="bg-white/"],
        html.dark .petty-cash-page [class*="bg-[#F"],
        html.dark .petty-cash-page [class*="bg-[#E"],
        html.dark .petty-cash-page [class*="bg-[#D"],
        html.dark .petty-cash-page [class*="bg-[#C"],
        body.dark .petty-cash-page [class\~="bg-card"],
        body.dark .petty-cash-page [class*="bg-white/"],
        body.dark .petty-cash-page [class*="bg-[#F"],
        body.dark .petty-cash-page [class*="bg-[#E"],
        body.dark .petty-cash-page [class*="bg-[#D"],
        body.dark .petty-cash-page [class*="bg-[#C"],
        [data-theme="dark"] .petty-cash-page [class\~="bg-card"],
        [data-theme="dark"] .petty-cash-page [class*="bg-white/"],
        [data-theme="dark"] .petty-cash-page [class*="bg-[#F"],
        [data-theme="dark"] .petty-cash-page [class*="bg-[#E"],
        [data-theme="dark"] .petty-cash-page [class*="bg-[#D"],
        [data-theme="dark"] .petty-cash-page [class*="bg-[#C"] {
          background-color: var(--erp-legacy-1a171d) !important;
          background-image: none;
        }

        html.dark .petty-cash-page [class*="bg-gradient-to-r from-[#F"],
        html.dark .petty-cash-page [class*="bg-gradient-to-br from-[#F"],
        body.dark .petty-cash-page [class*="bg-gradient-to-r from-[#F"],
        body.dark .petty-cash-page [class*="bg-gradient-to-br from-[#F"],
        [data-theme="dark"] .petty-cash-page [class*="bg-gradient-to-r from-[#F"],
        [data-theme="dark"] .petty-cash-page [class*="bg-gradient-to-br from-[#F"] {
          background-image: linear-gradient(135deg, var(--erp-legacy-1f1923), var(--erp-legacy-161318)) !important;
        }

        html.dark .petty-cash-page [class*="text-[#"],
        body.dark .petty-cash-page [class*="text-[#"],
        [data-theme="dark"] .petty-cash-page [class*="text-[#"] {
          color: var(--erp-legacy-c9bdcf) !important;
        }

        html.dark .petty-cash-page input,
        html.dark .petty-cash-page textarea,
        html.dark .petty-cash-page select,
        html.dark .petty-cash-page option,
        body.dark .petty-cash-page input,
        body.dark .petty-cash-page textarea,
        body.dark .petty-cash-page select,
        body.dark .petty-cash-page option,
        [data-theme="dark"] .petty-cash-page input,
        [data-theme="dark"] .petty-cash-page textarea,
        [data-theme="dark"] .petty-cash-page select,
        [data-theme="dark"] .petty-cash-page option {
          background-color: var(--erp-legacy-141117) !important;
          color: var(--erp-legacy-e5e3e7) !important;
          border-color: var(--erp-legacy-443d49) !important;
          color-scheme: dark;
        }

        html.dark .petty-cash-page table,
        html.dark .petty-cash-page table tbody tr,
        html.dark .petty-cash-page table tbody td,
        body.dark .petty-cash-page table,
        body.dark .petty-cash-page table tbody tr,
        body.dark .petty-cash-page table tbody td,
        [data-theme="dark"] .petty-cash-page table,
        [data-theme="dark"] .petty-cash-page table tbody tr,
        [data-theme="dark"] .petty-cash-page table tbody td {
          background-color: var(--erp-legacy-1a171d) !important;
          color: var(--erp-legacy-dcd8df) !important;
          border-color: var(--erp-legacy-342e38) !important;
        }

        html.dark .petty-cash-page [class*="hover:bg-[#"]\:hover,
        body.dark .petty-cash-page [class*="hover:bg-[#"]\:hover,
        [data-theme="dark"] .petty-cash-page [class*="hover:bg-[#"]\:hover {
          background-color: var(--erp-legacy-27222b) !important;
        }

        /*
         * FINAL DARK-MODE SURFACE PASS
         * Covers light Tailwind utility backgrounds and inline light surfaces
         * used by the Petty Cash page, including cards, table headers, badges,
         * modal panels, filter bars and modal footers.
         */
        html.dark .petty-cash-page,
        body.dark .petty-cash-page,
        [data-theme="dark"] .petty-cash-page {
          background-color: var(--erp-legacy-0f0c11) !important;
          color: var(--erp-legacy-eae7ec) !important;
          color-scheme: dark;
        }

        html.dark .petty-cash-page [class\~="bg-card"],
        html.dark .petty-cash-page [class*="bg-white/"],
        html.dark .petty-cash-page [class*="bg-slate-50"],
        html.dark .petty-cash-page [class*="bg-slate-100"],
        html.dark .petty-cash-page [class*="bg-gray-50"],
        html.dark .petty-cash-page [class*="bg-gray-100"],
        html.dark .petty-cash-page [class*="bg-zinc-50"],
        html.dark .petty-cash-page [class*="bg-zinc-100"],
        html.dark .petty-cash-page [class*="bg-neutral-50"],
        html.dark .petty-cash-page [class*="bg-neutral-100"],
        html.dark .petty-cash-page [class*="bg-sky-50"],
        html.dark .petty-cash-page [class*="bg-sky-100"],
        html.dark .petty-cash-page [class*="bg-blue-50"],
        html.dark .petty-cash-page [class*="bg-blue-100"],
        html.dark .petty-cash-page [class*="bg-cyan-50"],
        html.dark .petty-cash-page [class*="bg-cyan-100"],
        html.dark .petty-cash-page [class*="bg-emerald-50"],
        html.dark .petty-cash-page [class*="bg-emerald-100"],
        html.dark .petty-cash-page [class*="bg-green-50"],
        html.dark .petty-cash-page [class*="bg-green-100"],
        html.dark .petty-cash-page [class*="bg-red-50"],
        html.dark .petty-cash-page [class*="bg-red-100"],
        html.dark .petty-cash-page [class*="bg-rose-50"],
        html.dark .petty-cash-page [class*="bg-rose-100"],
        html.dark .petty-cash-page [class*="bg-amber-50"],
        html.dark .petty-cash-page [class*="bg-amber-100"],
        html.dark .petty-cash-page [class*="bg-yellow-50"],
        html.dark .petty-cash-page [class*="bg-yellow-100"],
        html.dark .petty-cash-page [class*="bg-orange-50"],
        html.dark .petty-cash-page [class*="bg-orange-100"],
        body.dark .petty-cash-page [class\~="bg-card"],
        body.dark .petty-cash-page [class*="bg-white/"],
        body.dark .petty-cash-page [class*="bg-slate-50"],
        body.dark .petty-cash-page [class*="bg-slate-100"],
        body.dark .petty-cash-page [class*="bg-gray-50"],
        body.dark .petty-cash-page [class*="bg-gray-100"],
        body.dark .petty-cash-page [class*="bg-zinc-50"],
        body.dark .petty-cash-page [class*="bg-zinc-100"],
        body.dark .petty-cash-page [class*="bg-neutral-50"],
        body.dark .petty-cash-page [class*="bg-neutral-100"],
        body.dark .petty-cash-page [class*="bg-sky-50"],
        body.dark .petty-cash-page [class*="bg-sky-100"],
        body.dark .petty-cash-page [class*="bg-blue-50"],
        body.dark .petty-cash-page [class*="bg-blue-100"],
        body.dark .petty-cash-page [class*="bg-cyan-50"],
        body.dark .petty-cash-page [class*="bg-cyan-100"],
        body.dark .petty-cash-page [class*="bg-emerald-50"],
        body.dark .petty-cash-page [class*="bg-emerald-100"],
        body.dark .petty-cash-page [class*="bg-green-50"],
        body.dark .petty-cash-page [class*="bg-green-100"],
        body.dark .petty-cash-page [class*="bg-red-50"],
        body.dark .petty-cash-page [class*="bg-red-100"],
        body.dark .petty-cash-page [class*="bg-rose-50"],
        body.dark .petty-cash-page [class*="bg-rose-100"],
        body.dark .petty-cash-page [class*="bg-amber-50"],
        body.dark .petty-cash-page [class*="bg-amber-100"],
        body.dark .petty-cash-page [class*="bg-yellow-50"],
        body.dark .petty-cash-page [class*="bg-yellow-100"],
        body.dark .petty-cash-page [class*="bg-orange-50"],
        body.dark .petty-cash-page [class*="bg-orange-100"],
        [data-theme="dark"] .petty-cash-page [class\~="bg-card"],
        [data-theme="dark"] .petty-cash-page [class*="bg-white/"],
        [data-theme="dark"] .petty-cash-page [class*="bg-slate-50"],
        [data-theme="dark"] .petty-cash-page [class*="bg-slate-100"],
        [data-theme="dark"] .petty-cash-page [class*="bg-gray-50"],
        [data-theme="dark"] .petty-cash-page [class*="bg-gray-100"],
        [data-theme="dark"] .petty-cash-page [class*="bg-sky-50"],
        [data-theme="dark"] .petty-cash-page [class*="bg-blue-50"],
        [data-theme="dark"] .petty-cash-page [class*="bg-emerald-50"],
        [data-theme="dark"] .petty-cash-page [class*="bg-green-50"],
        [data-theme="dark"] .petty-cash-page [class*="bg-red-50"],
        [data-theme="dark"] .petty-cash-page [class*="bg-rose-50"],
        [data-theme="dark"] .petty-cash-page [class*="bg-amber-50"],
        [data-theme="dark"] .petty-cash-page [class*="bg-yellow-50"],
        [data-theme="dark"] .petty-cash-page [class*="bg-orange-50"] {
          background-color: var(--erp-legacy-1d1920) !important;
          background-image: none !important;
        }

        /* Arbitrary light hex backgrounds: white, gray, pale blue/green and pale amber. */
        html.dark .petty-cash-page [class*="bg-[#F"],
        html.dark .petty-cash-page [class*="bg-[#E"],
        html.dark .petty-cash-page [class*="bg-[#D"],
        html.dark .petty-cash-page [class*="bg-[#C"],
        body.dark .petty-cash-page [class*="bg-[#F"],
        body.dark .petty-cash-page [class*="bg-[#E"],
        body.dark .petty-cash-page [class*="bg-[#D"],
        body.dark .petty-cash-page [class*="bg-[#C"],
        [data-theme="dark"] .petty-cash-page [class*="bg-[#F"],
        [data-theme="dark"] .petty-cash-page [class*="bg-[#E"],
        [data-theme="dark"] .petty-cash-page [class*="bg-[#D"],
        [data-theme="dark"] .petty-cash-page [class*="bg-[#C"] {
          background-color: var(--erp-legacy-1d1920) !important;
          background-image: none !important;
        }

        /* Darken pale gradient surfaces without touching blue/green action buttons. */
        html.dark .petty-cash-page [class*="bg-gradient-to-"][class*="from-[#F"],
        html.dark .petty-cash-page [class*="bg-gradient-to-"][class*="from-[#E"],
        body.dark .petty-cash-page [class*="bg-gradient-to-"][class*="from-[#F"],
        body.dark .petty-cash-page [class*="bg-gradient-to-"][class*="from-[#E"],
        [data-theme="dark"] .petty-cash-page [class*="bg-gradient-to-"][class*="from-[#F"],
        [data-theme="dark"] .petty-cash-page [class*="bg-gradient-to-"][class*="from-[#E"] {
          background-image: linear-gradient(135deg, var(--erp-legacy-221d26), var(--erp-legacy-161318)) !important;
        }

        html.dark .petty-cash-page table thead,
        html.dark .petty-cash-page table thead tr,
        html.dark .petty-cash-page table thead th,
        body.dark .petty-cash-page table thead,
        body.dark .petty-cash-page table thead tr,
        body.dark .petty-cash-page table thead th,
        [data-theme="dark"] .petty-cash-page table thead,
        [data-theme="dark"] .petty-cash-page table thead tr,
        [data-theme="dark"] .petty-cash-page table thead th {
          background-color: var(--erp-legacy-241e28) !important;
          color: var(--erp-legacy-e3dfe6) !important;
          border-color: var(--erp-legacy-3f3845) !important;
        }

        html.dark .petty-cash-page header,
        html.dark .petty-cash-page section,
        html.dark .petty-cash-page article,
        html.dark .petty-cash-page [role="dialog"],
        body.dark .petty-cash-page header,
        body.dark .petty-cash-page section,
        body.dark .petty-cash-page article,
        body.dark .petty-cash-page [role="dialog"],
        [data-theme="dark"] .petty-cash-page header,
        [data-theme="dark"] .petty-cash-page section,
        [data-theme="dark"] .petty-cash-page article,
        [data-theme="dark"] .petty-cash-page [role="dialog"] {
          border-color: var(--erp-legacy-3a333f) !important;
        }

        html.dark .petty-cash-page [class*="text-[#"],
        body.dark .petty-cash-page [class*="text-[#"],
        [data-theme="dark"] .petty-cash-page [class*="text-[#"] {
          color: #c7d6cd !important;
        }

        html.dark .petty-cash-page input,
        html.dark .petty-cash-page textarea,
        html.dark .petty-cash-page select,
        html.dark .petty-cash-page option,
        body.dark .petty-cash-page input,
        body.dark .petty-cash-page textarea,
        body.dark .petty-cash-page select,
        body.dark .petty-cash-page option,
        [data-theme="dark"] .petty-cash-page input,
        [data-theme="dark"] .petty-cash-page textarea,
        [data-theme="dark"] .petty-cash-page select,
        [data-theme="dark"] .petty-cash-page option {
          background-color: var(--erp-legacy-131016) !important;
          color: var(--erp-legacy-eae7ec) !important;
          border-color: var(--erp-legacy-443d49) !important;
          color-scheme: dark;
        }

        html.dark .petty-cash-page input::placeholder,
        html.dark .petty-cash-page textarea::placeholder,
        body.dark .petty-cash-page input::placeholder,
        body.dark .petty-cash-page textarea::placeholder,
        [data-theme="dark"] .petty-cash-page input::placeholder,
        [data-theme="dark"] .petty-cash-page textarea::placeholder {
          color: #84968b !important;
          opacity: 1;
        }

        html.dark .petty-cash-page [class*="divide-"],
        body.dark .petty-cash-page [class*="divide-"],
        [data-theme="dark"] .petty-cash-page [class*="divide-"] {
          \--tw-divide-opacity: 1 !important;
          \--tw-divide-color: var(--erp-legacy-342e38) !important;
        }

        html.dark .petty-cash-page [class*="shadow-"],
        body.dark .petty-cash-page [class*="shadow-"],
        [data-theme="dark"] .petty-cash-page [class*="shadow-"] {
          \--tw-shadow-color: rgb(0 0 0 / 0.25) !important;
        }

        html.dark .petty-cash-page [class*="hover:bg-white"]\:hover,
        html.dark .petty-cash-page [class*="hover:bg-[#"]\:hover,
        body.dark .petty-cash-page [class*="hover:bg-white"]\:hover,
        body.dark .petty-cash-page [class*="hover:bg-[#"]\:hover,
        [data-theme="dark"] .petty-cash-page [class*="hover:bg-white"]\:hover,
        [data-theme="dark"] .petty-cash-page [class*="hover:bg-[#"]\:hover {
          background-color: var(--erp-legacy-2d2732) !important;
        }


        /* Explicit light arbitrary gradients that do not use a bg-[#HEX] utility. */
        html.dark .petty-cash-page [class*="bg-[linear-gradient(135deg,#F"],
        body.dark .petty-cash-page [class*="bg-[linear-gradient(135deg,#F"],
        [data-theme="dark"] .petty-cash-page [class*="bg-[linear-gradient(135deg,#F"] {
          background-image: linear-gradient(135deg, var(--erp-legacy-221d26) 0%, var(--erp-legacy-1d1920) 48%, var(--erp-legacy-161318) 100%) !important;
        }

        /* Preserve the intentional high-contrast danger action. */
        html.dark .petty-cash-page [class*="bg-[#C62828"],
        body.dark .petty-cash-page [class*="bg-[#C62828"],
        [data-theme="dark"] .petty-cash-page [class*="bg-[#C62828"] {
          background-color: #b91c1c !important;
          background-image: none !important;
        }

        /*
         * PETTY CASH DARK MODE — FINAL OVERRIDE
         * This page uses many hard-coded Tailwind colors, so theme tokens alone
         * cannot replace its light surfaces. Keep this block last in the style.
         */
        .dark .petty-cash-page,
        html.dark .petty-cash-page,
        body.dark .petty-cash-page,
        [data-theme="dark"] .petty-cash-page {
          background: radial-gradient(circle at top right, rgba(107, 71, 126, 0.12), transparent 28%),
            linear-gradient(180deg, var(--erp-legacy-100d13) 0%, var(--erp-legacy-0c090e) 100%) !important;
          background-color: var(--erp-legacy-0c090e) !important;
          color: var(--erp-legacy-e7e4ea) !important;
          color-scheme: dark;
        }

        /* Replace hard-coded light card, panel, filter, modal and footer surfaces. */
        .dark .petty-cash-page [class\~="bg-card"],
        .dark .petty-cash-page [class*="bg-white/"],
        .dark .petty-cash-page [class*="bg-slate-50"],
        .dark .petty-cash-page [class*="bg-slate-100"],
        .dark .petty-cash-page [class*="bg-gray-50"],
        .dark .petty-cash-page [class*="bg-gray-100"],
        .dark .petty-cash-page [class*="bg-zinc-50"],
        .dark .petty-cash-page [class*="bg-neutral-50"],
        .dark .petty-cash-page [class*="bg-sky-50"],
        .dark .petty-cash-page [class*="bg-blue-50"],
        .dark .petty-cash-page [class*="bg-cyan-50"],
        .dark .petty-cash-page [class*="bg-emerald-50"],
        .dark .petty-cash-page [class*="bg-green-50"],
        .dark .petty-cash-page [class*="bg-red-50"],
        .dark .petty-cash-page [class*="bg-rose-50"],
        .dark .petty-cash-page [class*="bg-amber-50"],
        .dark .petty-cash-page [class*="bg-yellow-50"],
        .dark .petty-cash-page [class*="bg-orange-50"],
        html.dark .petty-cash-page [class\~="bg-card"],
        html.dark .petty-cash-page [class*="bg-white/"],
        html.dark .petty-cash-page [class*="bg-slate-50"],
        html.dark .petty-cash-page [class*="bg-gray-50"],
        html.dark .petty-cash-page [class*="bg-blue-50"],
        html.dark .petty-cash-page [class*="bg-emerald-50"],
        html.dark .petty-cash-page [class*="bg-green-50"],
        html.dark .petty-cash-page [class*="bg-red-50"],
        body.dark .petty-cash-page [class\~="bg-card"],
        body.dark .petty-cash-page [class*="bg-white/"],
        body.dark .petty-cash-page [class*="bg-slate-50"],
        body.dark .petty-cash-page [class*="bg-gray-50"],
        body.dark .petty-cash-page [class*="bg-blue-50"],
        body.dark .petty-cash-page [class*="bg-emerald-50"],
        body.dark .petty-cash-page [class*="bg-green-50"],
        body.dark .petty-cash-page [class*="bg-red-50"],
        [data-theme="dark"] .petty-cash-page [class\~="bg-card"],
        [data-theme="dark"] .petty-cash-page [class*="bg-white/"],
        [data-theme="dark"] .petty-cash-page [class*="bg-slate-50"],
        [data-theme="dark"] .petty-cash-page [class*="bg-gray-50"],
        [data-theme="dark"] .petty-cash-page [class*="bg-blue-50"],
        [data-theme="dark"] .petty-cash-page [class*="bg-emerald-50"],
        [data-theme="dark"] .petty-cash-page [class*="bg-green-50"],
        [data-theme="dark"] .petty-cash-page [class*="bg-red-50"] {
          background-color: var(--erp-legacy-1c1620) !important;
          background-image: none !important;
          color: var(--erp-legacy-e2dfe5) !important;
          border-color: var(--erp-legacy-3b3441) !important;
        }

        /* Hard-coded pale hex backgrounds, including #F7FAFC and #FFFFFF. */
        .dark .petty-cash-page [class*="bg-[#F"],
        .dark .petty-cash-page [class*="bg-[#E"],
        .dark .petty-cash-page [class*="bg-[#D"],
        .dark .petty-cash-page [class*="bg-[#C"],
        html.dark .petty-cash-page [class*="bg-[#F"],
        html.dark .petty-cash-page [class*="bg-[#E"],
        html.dark .petty-cash-page [class*="bg-[#D"],
        html.dark .petty-cash-page [class*="bg-[#C"],
        body.dark .petty-cash-page [class*="bg-[#F"],
        body.dark .petty-cash-page [class*="bg-[#E"],
        body.dark .petty-cash-page [class*="bg-[#D"],
        body.dark .petty-cash-page [class*="bg-[#C"],
        [data-theme="dark"] .petty-cash-page [class*="bg-[#F"],
        [data-theme="dark"] .petty-cash-page [class*="bg-[#E"],
        [data-theme="dark"] .petty-cash-page [class*="bg-[#D"],
        [data-theme="dark"] .petty-cash-page [class*="bg-[#C"] {
          background-color: var(--erp-legacy-1c1620) !important;
          background-image: none !important;
          color: var(--erp-legacy-e2dfe5) !important;
          border-color: var(--erp-legacy-3b3441) !important;
        }

        /* The page wrapper uses a pale arbitrary gradient rather than a bg color. */
        .dark .petty-cash-page[class*="bg-[radial-gradient"],
        .dark .petty-cash-page[class*="bg-[linear-gradient"],
        html.dark .petty-cash-page[class*="bg-[radial-gradient"],
        html.dark .petty-cash-page[class*="bg-[linear-gradient"],
        body.dark .petty-cash-page[class*="bg-[radial-gradient"],
        body.dark .petty-cash-page[class*="bg-[linear-gradient"],
        [data-theme="dark"] .petty-cash-page[class*="bg-[radial-gradient"],
        [data-theme="dark"] .petty-cash-page[class*="bg-[linear-gradient"] {
          background: radial-gradient(circle at top right, rgba(107, 71, 126, 0.12), transparent 28%),
            linear-gradient(180deg, var(--erp-legacy-100d13) 0%, var(--erp-legacy-0c090e) 100%) !important;
        }

        /* Keep action buttons visibly distinct; don't turn their blue gradients into panels. */
        .dark .petty-cash-page button[class*="from-[#00529C"],
        .dark .petty-cash-page button[class*="from-[#006BBA"],
        .dark .petty-cash-page button[class*="from-[#0077C8"],
        .dark .petty-cash-page button[class*="from-[#0088D1"],
        html.dark .petty-cash-page button[class*="from-[#00529C"],
        html.dark .petty-cash-page button[class*="from-[#006BBA"],
        html.dark .petty-cash-page button[class*="from-[#0077C8"],
        html.dark .petty-cash-page button[class*="from-[#0088D1"],
        body.dark .petty-cash-page button[class*="from-[#00529C"],
        body.dark .petty-cash-page button[class*="from-[#006BBA"],
        [data-theme="dark"] .petty-cash-page button[class*="from-[#00529C"],
        [data-theme="dark"] .petty-cash-page button[class*="from-[#006BBA"] {
          color: #ffffff !important;
        }

        /* Dark-friendly text, borders, form controls, table rows and separators. */
        .dark .petty-cash-page [class*="text-[#"],
        html.dark .petty-cash-page [class*="text-[#"],
        body.dark .petty-cash-page [class*="text-[#"],
        [data-theme="dark"] .petty-cash-page [class*="text-[#"] {
          color: #c7d8ce !important;
        }

        .dark .petty-cash-page input,
        .dark .petty-cash-page textarea,
        .dark .petty-cash-page select,
        .dark .petty-cash-page option,
        html.dark .petty-cash-page input,
        html.dark .petty-cash-page textarea,
        html.dark .petty-cash-page select,
        html.dark .petty-cash-page option,
        body.dark .petty-cash-page input,
        body.dark .petty-cash-page textarea,
        body.dark .petty-cash-page select,
        body.dark .petty-cash-page option,
        [data-theme="dark"] .petty-cash-page input,
        [data-theme="dark"] .petty-cash-page textarea,
        [data-theme="dark"] .petty-cash-page select,
        [data-theme="dark"] .petty-cash-page option {
          background-color: var(--erp-legacy-141017) !important;
          color: var(--erp-legacy-e7e4ea) !important;
          border-color: var(--erp-legacy-3b3441) !important;
          color-scheme: dark;
        }

        .dark .petty-cash-page table,
        .dark .petty-cash-page table tbody tr,
        .dark .petty-cash-page table tbody td,
        html.dark .petty-cash-page table,
        html.dark .petty-cash-page table tbody tr,
        html.dark .petty-cash-page table tbody td,
        body.dark .petty-cash-page table,
        body.dark .petty-cash-page table tbody tr,
        body.dark .petty-cash-page table tbody td,
        [data-theme="dark"] .petty-cash-page table,
        [data-theme="dark"] .petty-cash-page table tbody tr,
        [data-theme="dark"] .petty-cash-page table tbody td {
          background-color: var(--erp-legacy-16121a) !important;
          color: var(--erp-legacy-e2dfe5) !important;
          border-color: var(--erp-legacy-352e3a) !important;
        }

        .dark .petty-cash-page table thead,
        .dark .petty-cash-page table thead tr,
        .dark .petty-cash-page table thead th,
        html.dark .petty-cash-page table thead,
        html.dark .petty-cash-page table thead tr,
        html.dark .petty-cash-page table thead th,
        body.dark .petty-cash-page table thead,
        body.dark .petty-cash-page table thead tr,
        body.dark .petty-cash-page table thead th,
        [data-theme="dark"] .petty-cash-page table thead,
        [data-theme="dark"] .petty-cash-page table thead tr,
        [data-theme="dark"] .petty-cash-page table thead th {
          background-color: #103b55 !important;
          color: #e2edf5 !important;
          border-color: #24516a !important;
        }

        .dark .petty-cash-page input::placeholder,
        .dark .petty-cash-page textarea::placeholder,
        html.dark .petty-cash-page input::placeholder,
        html.dark .petty-cash-page textarea::placeholder,
        body.dark .petty-cash-page input::placeholder,
        body.dark .petty-cash-page textarea::placeholder,
        [data-theme="dark"] .petty-cash-page input::placeholder,
        [data-theme="dark"] .petty-cash-page textarea::placeholder {
          color: #84998d !important;
          opacity: 1;
        }


        /*
         * COMPATIBILITY FIX:
         * The ERP can activate dark mode on a parent .dark element or by the
         * browser preference. The earlier rules only checked html.dark/body.dark
         * and therefore missed the application's actual theme state in some layouts.
         */
        .dark .petty-cash-page,
        html.dark .petty-cash-page,
        body.dark .petty-cash-page,
        [data-theme="dark"] .petty-cash-page,
        [data-mode="dark"] .petty-cash-page {
          background-color: #0b1220 !important;
          background-image: none !important;
          color: #e7edf5 !important;
          color-scheme: dark;
        }

        .dark .petty-cash-page header,
        html.dark .petty-cash-page header,
        body.dark .petty-cash-page header,
        [data-theme="dark"] .petty-cash-page header,
        [data-mode="dark"] .petty-cash-page header {
          background-color: #101c2d !important;
          border-color: #2a3a50 !important;
        }

        .dark .petty-cash-page [class\~="bg-card"],
        .dark .petty-cash-page [class*="bg-white/"],
        .dark .petty-cash-page [class*="bg-slate-50"],
        .dark .petty-cash-page [class*="bg-slate-100"],
        .dark .petty-cash-page [class*="bg-gray-50"],
        .dark .petty-cash-page [class*="bg-gray-100"],
        .dark .petty-cash-page [class*="bg-zinc-50"],
        .dark .petty-cash-page [class*="bg-neutral-50"],
        .dark .petty-cash-page [class*="bg-[#F"],
        .dark .petty-cash-page [class*="bg-[#E"],
        .dark .petty-cash-page [class*="bg-[#D"],
        .dark .petty-cash-page [class*="bg-[#C"],
        html.dark .petty-cash-page [class\~="bg-card"],
        html.dark .petty-cash-page [class*="bg-white/"],
        html.dark .petty-cash-page [class*="bg-slate-50"],
        html.dark .petty-cash-page [class*="bg-slate-100"],
        html.dark .petty-cash-page [class*="bg-gray-50"],
        html.dark .petty-cash-page [class*="bg-gray-100"],
        html.dark .petty-cash-page [class*="bg-[#F"],
        html.dark .petty-cash-page [class*="bg-[#E"],
        html.dark .petty-cash-page [class*="bg-[#D"],
        html.dark .petty-cash-page [class*="bg-[#C"],
        body.dark .petty-cash-page [class\~="bg-card"],
        body.dark .petty-cash-page [class*="bg-white/"],
        body.dark .petty-cash-page [class*="bg-slate-50"],
        body.dark .petty-cash-page [class*="bg-slate-100"],
        body.dark .petty-cash-page [class*="bg-gray-50"],
        body.dark .petty-cash-page [class*="bg-gray-100"],
        body.dark .petty-cash-page [class*="bg-[#F"],
        body.dark .petty-cash-page [class*="bg-[#E"],
        body.dark .petty-cash-page [class*="bg-[#D"],
        body.dark .petty-cash-page [class*="bg-[#C"],
        [data-theme="dark"] .petty-cash-page [class\~="bg-card"],
        [data-theme="dark"] .petty-cash-page [class*="bg-white/"],
        [data-theme="dark"] .petty-cash-page [class*="bg-slate-50"],
        [data-theme="dark"] .petty-cash-page [class*="bg-slate-100"],
        [data-theme="dark"] .petty-cash-page [class*="bg-gray-50"],
        [data-theme="dark"] .petty-cash-page [class*="bg-gray-100"],
        [data-theme="dark"] .petty-cash-page [class*="bg-[#F"],
        [data-theme="dark"] .petty-cash-page [class*="bg-[#E"],
        [data-theme="dark"] .petty-cash-page [class*="bg-[#D"],
        [data-theme="dark"] .petty-cash-page [class*="bg-[#C"],
        [data-mode="dark"] .petty-cash-page [class\~="bg-card"],
        [data-mode="dark"] .petty-cash-page [class*="bg-white/"],
        [data-mode="dark"] .petty-cash-page [class*="bg-slate-50"],
        [data-mode="dark"] .petty-cash-page [class*="bg-slate-100"],
        [data-mode="dark"] .petty-cash-page [class*="bg-gray-50"],
        [data-mode="dark"] .petty-cash-page [class*="bg-gray-100"],
        [data-mode="dark"] .petty-cash-page [class*="bg-[#F"],
        [data-mode="dark"] .petty-cash-page [class*="bg-[#E"],
        [data-mode="dark"] .petty-cash-page [class*="bg-[#D"],
        [data-mode="dark"] .petty-cash-page [class*="bg-[#C"] {
          background-color: #111c2e !important;
          background-image: none !important;
          border-color: #2a3a50 !important;
        }

        .dark .petty-cash-page input,
        .dark .petty-cash-page textarea,
        .dark .petty-cash-page select,
        .dark .petty-cash-page option,
        html.dark .petty-cash-page input,
        html.dark .petty-cash-page textarea,
        html.dark .petty-cash-page select,
        html.dark .petty-cash-page option,
        body.dark .petty-cash-page input,
        body.dark .petty-cash-page textarea,
        body.dark .petty-cash-page select,
        body.dark .petty-cash-page option,
        [data-theme="dark"] .petty-cash-page input,
        [data-theme="dark"] .petty-cash-page textarea,
        [data-theme="dark"] .petty-cash-page select,
        [data-theme="dark"] .petty-cash-page option,
        [data-mode="dark"] .petty-cash-page input,
        [data-mode="dark"] .petty-cash-page textarea,
        [data-mode="dark"] .petty-cash-page select,
        [data-mode="dark"] .petty-cash-page option {
          background-color: #0d1728 !important;
          color: #e7edf5 !important;
          border-color: #304159 !important;
          color-scheme: dark;
        }

        .dark .petty-cash-page table,
        .dark .petty-cash-page table tbody,
        .dark .petty-cash-page table tbody tr,
        .dark .petty-cash-page table tbody td,
        html.dark .petty-cash-page table,
        html.dark .petty-cash-page table tbody,
        html.dark .petty-cash-page table tbody tr,
        html.dark .petty-cash-page table tbody td,
        body.dark .petty-cash-page table,
        body.dark .petty-cash-page table tbody,
        body.dark .petty-cash-page table tbody tr,
        body.dark .petty-cash-page table tbody td,
        [data-theme="dark"] .petty-cash-page table,
        [data-theme="dark"] .petty-cash-page table tbody,
        [data-theme="dark"] .petty-cash-page table tbody tr,
        [data-theme="dark"] .petty-cash-page table tbody td,
        [data-mode="dark"] .petty-cash-page table,
        [data-mode="dark"] .petty-cash-page table tbody,
        [data-mode="dark"] .petty-cash-page table tbody tr,
        [data-mode="dark"] .petty-cash-page table tbody td {
          background-color: #111c2e !important;
          color: #dce5f0 !important;
          border-color: #2a3a50 !important;
        }

        @media (prefers-color-scheme: dark) {
          .petty-cash-page {
            background-color: #0b1220 !important;
            background-image: none !important;
            color: #e7edf5 !important;
            color-scheme: dark;
          }

          .petty-cash-page header {
            background-color: #101c2d !important;
            border-color: #2a3a50 !important;
          }

          .petty-cash-page [class\~="bg-card"],
          .petty-cash-page [class*="bg-white/"],
          .petty-cash-page [class*="bg-slate-50"],
          .petty-cash-page [class*="bg-slate-100"],
          .petty-cash-page [class*="bg-gray-50"],
          .petty-cash-page [class*="bg-gray-100"],
          .petty-cash-page [class*="bg-[#F"],
          .petty-cash-page [class*="bg-[#E"],
          .petty-cash-page [class*="bg-[#D"],
          .petty-cash-page [class*="bg-[#C"] {
            background-color: #111c2e !important;
            background-image: none !important;
            border-color: #2a3a50 !important;
          }

          .petty-cash-page input,
          .petty-cash-page textarea,
          .petty-cash-page select,
          .petty-cash-page option {
            background-color: #0d1728 !important;
            color: #e7edf5 !important;
            border-color: #304159 !important;
            color-scheme: dark;
          }

          .petty-cash-page table,
          .petty-cash-page table tbody,
          .petty-cash-page table tbody tr,
          .petty-cash-page table tbody td {
            background-color: #111c2e !important;
            color: #dce5f0 !important;
            border-color: #2a3a50 !important;
          }
        }



        /*
         * REKENING KORAN — premium emerald dark mode.
         * Hanya mengubah warna workspace Rekening Koran pada dark mode.
         * Tampilan badge/status transaksi tetap mengikuti warna aslinya.
         */
        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement {
          color: #f4eaf8 !important;
          background: linear-gradient(145deg, var(--erp-legacy-17121b) 0%, var(--erp-legacy-120f15) 58%, var(--erp-legacy-1d1722) 100%) !important;
          background-image: none !important;
          border: 1px solid var(--erp-legacy-3f2f4c) !important;
          box-shadow: 0 22px 60px rgba(0, 0, 0, .48), 0 0 0 1px rgba(155, 110, 177, .10) !important;
          ring-color: var(--erp-legacy-79528b) !important;
        }

        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement > div:first-child {
          color: #ffffff !important;
          background: linear-gradient(120deg, var(--erp-legacy-34233e) 0%, var(--erp-legacy-51345f) 48%, var(--erp-legacy-79528b) 100%) !important;
          border-color: var(--erp-legacy-b28bc4) !important;
          box-shadow: inset 0 1px 0 rgba(255,255,255,.18) !important;
        }

        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement > div:first-child > div:last-child {
          background: rgba(47, 29, 59, .42) !important;
          border-color: rgba(222, 198, 235, .32) !important;
          color: #ffffff !important;
          backdrop-filter: blur(10px);
        }

        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement > div:nth-child(2) {
          background: linear-gradient(145deg, var(--erp-legacy-211a26) 0%, var(--erp-legacy-1b151f) 100%) !important;
          border-color: var(--erp-legacy-3e2e4a) !important;
          box-shadow: inset 0 1px 0 rgba(255,255,255,.035) !important;
        }

        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement > div:last-child {
          background: var(--erp-legacy-16121a) !important;
          border-color: var(--erp-legacy-3e2e4a) !important;
        }

        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement h2 {
          color: #ffffff !important;
          font-weight: 900 !important;
          letter-spacing: -.025em !important;
          text-shadow: 0 1px 12px rgba(0, 0, 0, .18) !important;
        }

        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement > div:first-child p,
        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement > div:first-child label {
          color: #f3eaf6 !important;
          opacity: 1 !important;
          font-weight: 650 !important;
        }

        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement input,
        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement select,
        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement option {
          background-color: var(--erp-legacy-1a131f) !important;
          color: #f4eaf8 !important;
          border-color: var(--erp-legacy-503b60) !important;
          font-weight: 650 !important;
          color-scheme: dark;
        }

        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement input::placeholder {
          color: #a7c8b4 !important;
          opacity: 1 !important;
        }

        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement button {
          border-color: var(--erp-legacy-503b60) !important;
        }

        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table {
          border-color: var(--erp-legacy-3e2e4a) !important;
          border-collapse: separate !important;
          border-spacing: 0 !important;
          overflow: hidden;
          border-radius: 14px;
        }

        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table thead tr {
          background: linear-gradient(105deg, var(--erp-legacy-40294d) 0%, var(--erp-legacy-51345f) 54%, var(--erp-legacy-684578) 100%) !important;
        }

        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table thead th {
          color: #ffffff !important;
          background: transparent !important;
          font-size: 10px !important;
          font-weight: 900 !important;
          letter-spacing: .105em !important;
          text-transform: uppercase;
          border-bottom: 1px solid var(--erp-legacy-b28bc4) !important;
          padding-top: 14px !important;
          padding-bottom: 14px !important;
        }

        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table tbody tr {
          background: var(--erp-legacy-1b151f) !important;
          transition: background-color .18s ease, box-shadow .18s ease;
        }

        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table tbody tr:nth-child(even) {
          background: var(--erp-legacy-211a27) !important;
        }

        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table tbody td {
          color: #f3eaf6 !important;
          background: transparent !important;
          border-color: var(--erp-legacy-3b2f45) !important;
          font-size: 11px !important;
          font-weight: 650 !important;
          padding-top: 12px !important;
          padding-bottom: 12px !important;
        }




        /*
         * KARTU RINGKASAN + MINI MUTASI
         * Disamakan dengan permukaan area mutasi Rekening Koran:
         * light mode #F9FBFC (warna area tabel mutasi, bukan putih polos/hijau).
         * dark mode memakai gradien dasar panel Rekening Koran.
         * Kartu pertama (Saldo Tersedia) sengaja dikecualikan.
         */
        .petty-cash-page main > section.grid > div:not(:first-child),
        .petty-cash-page main > section.mt-4.grid > div {
          border-color: #D2E0E8 !important;
          background: #F9FBFC !important;
          background-image: none !important;
          box-shadow: 0 18px 55px rgba(18, 59, 93, .09) !important;
        }

        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page main > section.grid > div:not(:first-child),
        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page main > section.mt-4.grid > div {
          border-color: var(--erp-legacy-3f2f4c) !important;
          background: linear-gradient(145deg, var(--erp-legacy-17121b) 0%, var(--erp-legacy-120f15) 58%, var(--erp-legacy-1d1722) 100%) !important;
          background-image: none !important;
          box-shadow: 0 22px 60px rgba(0, 0, 0, .48), 0 0 0 1px rgba(155, 110, 177, .10) !important;
        }

        @media (prefers-color-scheme: dark) {
          html:not(.light):not([data-theme="light"]):not([data-mode="light"])
            .petty-cash-page main > section.grid > div:not(:first-child),
          html:not(.light):not([data-theme="light"]):not([data-mode="light"])
            .petty-cash-page main > section.mt-4.grid > div {
            border-color: var(--erp-legacy-3f2f4c) !important;
            background: linear-gradient(145deg, var(--erp-legacy-17121b) 0%, var(--erp-legacy-120f15) 58%, var(--erp-legacy-1d1722) 100%) !important;
            background-image: none !important;
            box-shadow: 0 22px 60px rgba(0, 0, 0, .48), 0 0 0 1px rgba(155, 110, 177, .10) !important;
          }
        }

        /* Light mode Rekening Koran:
           teks transaksi yang sebelumnya biru muda dibuat hitam pekat.
           Kolom Status dikecualikan agar warna badge tidak berubah.
           Dark mode tetap memakai warna biru muda dari rule khusus di bawah. */
        .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
          [class*="text-[#00529C]"],
        .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
          [class*="text-[#173D59]"],
        .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
          [class*="text-[#243F50]"],
        .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
          [class*="text-[#245675]"],
        .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
          [class*="text-[#42647A]"] {
          color: #000000 !important;
          font-weight: 800 !important;
        }

        /* Teks transaksi yang sebelumnya biru/biru muda dibuat terang di dark mode.
           Kolom status (kolom ke-9) sengaja tidak disentuh agar warna badge tetap sama. */
        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
          [class*="text-[#00529C]"],
        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
          [class*="text-[#006BBA]"],
        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
          [class*="text-[#173D59]"],
        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
          [class*="text-[#243F50]"],
        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
          [class*="text-[#6C8291]"],
        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
          [class*="text-[#62849A]"],
        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
          [class*="text-[#5C7484]"],
        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
          [class*="text-[#657D8D]"],
        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
          [class*="text-[#617C8E]"],
        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
          [class*="text-[#8AA0AE"] {
          color: #F4EAF8 !important;
        }


        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
          [class*="text-[#00529C]"],
        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
          [class*="text-[#173D59]"],
        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
          [class*="text-[#243F50]"],
        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
          [class*="text-[#245675]"],
        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
          [class*="text-[#42647A]"] {
          color: #00BFFF !important;
          font-weight: 800 !important;
        }

        /* Jangan menimpa warna badge APPROVED / PENDING / REJECTED. */
        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table tbody td:nth-child(9) {
          color: inherit !important;
        }

        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table tbody td a {
          color: var(--erp-legacy-d6b9e6) !important;
          font-weight: 850 !important;
          text-decoration: underline;
          text-decoration-color: rgba(205, 174, 223, .55);
          text-underline-offset: 3px;
        }

        :is(.dark, html.dark, body.dark, [data-theme="dark"], [data-mode="dark"])
          .petty-cash-page .pc-statement-table tbody tr:hover {
          background: var(--erp-legacy-2d2236) !important;
          box-shadow: inset 3px 0 0 var(--erp-legacy-79528b);
        }

        @media (prefers-color-scheme: dark) {
          html:not(.light):not([data-theme="light"]):not([data-mode="light"])
            .petty-cash-page .pc-statement {
            background: linear-gradient(145deg, var(--erp-legacy-4e395e) 0%, var(--erp-legacy-34233e) 58%, var(--erp-legacy-49334f) 100%) !important;
            border-color: var(--erp-legacy-3f2f4c) !important;
            color: #f4eaf8 !important;
          }

          html:not(.light):not([data-theme="light"]):not([data-mode="light"])
            .petty-cash-page .pc-statement > div:first-child {
            background: linear-gradient(120deg, var(--erp-legacy-34233e) 0%, var(--erp-legacy-51345f) 48%, var(--erp-legacy-79528b) 100%) !important;
            border-color: var(--erp-legacy-b28bc4) !important;
          }

          html:not(.light):not([data-theme="light"]):not([data-mode="light"])
            .petty-cash-page .pc-statement h2 {
            color: #ffffff !important;
            font-weight: 900 !important;
          }

          html:not(.light):not([data-theme="light"]):not([data-mode="light"])
            .petty-cash-page .pc-statement-table thead tr {
            background: linear-gradient(105deg, var(--erp-legacy-40294d) 0%, var(--erp-legacy-51345f) 54%, var(--erp-legacy-684578) 100%) !important;
          }

          html:not(.light):not([data-theme="light"]):not([data-mode="light"])
            .petty-cash-page .pc-statement-table tbody tr {
            background: var(--erp-legacy-1b151f) !important;
          }

          html:not(.light):not([data-theme="light"]):not([data-mode="light"])
            .petty-cash-page .pc-statement-table tbody tr:nth-child(even) {
            background: var(--erp-legacy-211a27) !important;
          }

          html:not(.light):not([data-theme="light"]):not([data-mode="light"])
            .petty-cash-page .pc-statement-table tbody td {
            background: transparent !important;
            color: #f3eaf6 !important;
            border-color: var(--erp-legacy-3b2f45) !important;
          }


          /* Teks biru pada rincian transaksi menjadi putih terang; status tetap asli. */
          html:not(.light):not([data-theme="light"]):not([data-mode="light"])
            .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
            [class*="text-[#00529C]"],
          html:not(.light):not([data-theme="light"]):not([data-mode="light"])
            .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
            [class*="text-[#006BBA]"],
          html:not(.light):not([data-theme="light"]):not([data-mode="light"])
            .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
            [class*="text-[#173D59]"],
          html:not(.light):not([data-theme="light"]):not([data-mode="light"])
            .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
            [class*="text-[#243F50]"],
          html:not(.light):not([data-theme="light"]):not([data-mode="light"])
            .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
            [class*="text-[#6C8291]"],
          html:not(.light):not([data-theme="light"]):not([data-mode="light"])
            .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
            [class*="text-[#62849A]"],
          html:not(.light):not([data-theme="light"]):not([data-mode="light"])
            .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
            [class*="text-[#5C7484]"],
          html:not(.light):not([data-theme="light"]):not([data-mode="light"])
            .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
            [class*="text-[#657D8D]"],
          html:not(.light):not([data-theme="light"]):not([data-mode="light"])
            .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
            [class*="text-[#617C8E]"],
          html:not(.light):not([data-theme="light"]):not([data-mode="light"])
            .petty-cash-page .pc-statement-table tbody td:not(:nth-child(9))
            [class*="text-[#8AA0AE]"] {
            color: #F4EAF8 !important;
          }

          html:not(.light):not([data-theme="light"]):not([data-mode="light"])
            .petty-cash-page .pc-statement-table tbody td:nth-child(9) {
            color: inherit !important;
          }
        }
`}
      </style>

    </div>
  );
}