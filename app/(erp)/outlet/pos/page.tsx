"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Banknote,
  Beef,
  CakeSlice,
  ChevronDown,
  Clock3,
  CreditCard,
  FileText,
  Grid2X2,
  History,
  Landmark,
  List,
  Menu as MenuIcon,
  Minus,
  Plus,
  QrCode,
  ReceiptText,
  RefreshCw,
  Search,
  ShoppingCart,
  Soup,
  Trash2,
  UserCircle2,
  X,
  ScanLine,
  Utensils,
  Drumstick,
  CirclePower,
  Printer,
  Bookmark,
  Play,
  Eye,
  CheckCircle2,
  AlertTriangle,
  Package,
  Sparkles,
  ChevronRight,
  WalletCards,
  ArrowDownToLine,
  Download,
  TrendingUp,
  TrendingDown,
  Keyboard,
  MessageCircle,
  Copy,
} from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

type Outlet = {
  id: number;
  code: string;
  name: string;
};

type MenuItem = {
  id: number;
  menuId: number | null;
  code: string;
  name: string;
  description: string | null;
  category: string;
  price: number;
  image: string | null;
  stock: number;
  bomReady: boolean;
  recipeId: number | null;
  legacyBarangId?: number | null;
};

type SaleItem = {
  id: number;
  qty: number;
  unitPrice: number;
  subtotal: number;
  menu?: { name: string } | null;
  barang?: { name: string; unit: string } | null;
};

type PosStockUsage = {
  id: number;
  trxDate: string;
  trxType: string;
  trxNumber: string | null;
  referenceId: number | null;
  warehouse: string | null;
  qtyOut: number;
  unitPrice: number;
  totalValue: number;
  balance: number;
  note: string | null;
  barang: {
    id: number;
    code: string;
    name: string;
    unit: string;
    baseUnit?: string | null;
    conversionRate?: number;
  } | null;
};

type Sale = {
  id: number;
  number: string;
  saleDate: string;
  total: number;
  paidAmount: number;
  changeAmount: number;
  paymentMethod: string;
  customerName: string | null;
  note?: string | null;
  discount?: number;
  serviceCharge?: number;
  ppn?: number;
  ayce?: boolean;
  tableName?: string | null;
  pax?: number | null;
  packageKey?: string | null;
  packageName?: string | null;
  packagePrice?: number | null;
  packageTotal?: number | null;
  staffName?: string | null;
  durationMinutes?: number | null;
  startedAt?: string | null;
  expiresAt?: string | null;
  cashierName?: string | null;
  outlet: Outlet;
  items: SaleItem[];
};

type CartItem = {
  menuId: number;
  code: string;
  name: string;
  qty: number;
  stock: number;
  price: number;
  category: string;
  bomReady: boolean;
  recipeId: number | null;
};


type AycePackage = {
  key: string;
  name: string;
  price: number;
  durationMinutes: number;
};

type AyceSession = {
  id: string;
  tableName: string;
  pax: number;
  packageKey: string;
  packageName: string;
  packagePrice: number;
  durationMinutes: number;
  startedAt: string;
  expiresAt: string;
  status: "OPEN" | "EXPIRED" | "CLOSED";
  consumptionCount: number;
};

type ConsumptionEntry = {
  id: string;
  menuId: number;
  name: string;
  qty: number;
  orderedAt: string;
  sessionId: string;
};

type RefillRequest = {
  id: string;
  sessionId: string;
  tableName: string;
  pax: number;
  menuId: number;
  name: string;
  qty: number;
  requestedAt: string;
  staffName: string;
  status: "PENDING" | "DISERAHKAN" | "DIBATALKAN";
  deliveredAt?: string | null;
};

const AYCE_STORAGE_KEY = "mgb-pos-ayce-sessions-v1";

// Metadata transaksi yang wajib tetap terbaca oleh history/report/PDF walaupun
// endpoint POS lama belum menyimpan kolom AYCE/package/staff ke database.
// Jika API sudah menyimpan field tersebut, nilai API tetap menjadi sumber utama.
const SALE_META_STORAGE_KEY = "mgb-pos-sale-report-meta-v2";

type SaleReportMeta = {
  saleId?: number | null;
  saleNumber: string;
  cashierName: string;
  staffName: string;
  ayce: boolean;
  tableName: string | null;
  customerName: string | null;
  pax: number;
  packageKey: string | null;
  packageName: string | null;
  packagePrice: number;
  packageTotal: number;
  durationMinutes: number;
  startedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
};

const aycePackages: AycePackage[] = [
  { key: "AYCE_199K", name: "AYCE 199K", price: 199000, durationMinutes: 100 },
  { key: "AYCE_219K", name: "AYCE 219K", price: 219000, durationMinutes: 100 },
  { key: "AYCE_249K", name: "AYCE 249K", price: 249000, durationMinutes: 120 },
];

type HoldOrder = {
  id: string;
  createdAt: string;
  outletId: string;
  customerName: string;
  staffName: string;
  discount: string;
  paymentMethod: string;
  note: string;
  cart: CartItem[];
};

type Category = {
  key: string;
  label: string;
  icon: any;
};

type QuickPackage = {
  key: string;
  label: string;
  subtitle: string;
  accent: string;
};

const gangnamPackages: QuickPackage[] = [
  { key: "PAKET_PORKY", label: "PAKET PORKY", subtitle: "Signature Pork", accent: "red" },
  { key: "FREE_PORKY", label: "FREE PORKY", subtitle: "Free Flow Pork", accent: "orange" },
  { key: "PAKET_FAMILY", label: "PAKET FAMILY", subtitle: "Family Set", accent: "lime" },
  { key: "PAKET_STANDARD", label: "PAKET STANDARD", subtitle: "Standard Set", accent: "amber" },
  { key: "DAGING_PEDAS", label: "DAGING PEDAS", subtitle: "Spicy Meat", accent: "blue" },
  { key: "SUNDUBU_JIGAE", label: "SUNDUBU JIGAE", subtitle: "Korean Soup", accent: "violet" },
  { key: "DAGING_MANIS", label: "DAGING MANIS", subtitle: "Sweet Meat", accent: "rose" },
  { key: "PAJEON", label: "PAJEON", subtitle: "Korean Pancake", accent: "sky" },
  { key: "CRISPY_BELLY", label: "CRISPY BELLY", subtitle: "Crispy Pork", accent: "slate" },
  { key: "PORK_GARLIC", label: "PORK GARLIC", subtitle: "Garlic Pork", accent: "emerald" },
  { key: "BOKKEUMBAP", label: "BOKKEUMBAP", subtitle: "Fried Rice", accent: "cyan" },
  { key: "ARANG", label: "ARANG", subtitle: "Charcoal", accent: "stone" },
  { key: "PAKET_119K", label: "PAKET 119 K", subtitle: "Value Package", accent: "red" },
  { key: "PAKET_129K", label: "PAKET 129 K", subtitle: "Premium Package", accent: "orange" },
];

const HOLD_KEY = "mgb-pos-hold-orders-v1";

const money = (n: number) =>
  `Rp ${Math.round(Number(n || 0)).toLocaleString("id-ID")}`;

const roundMoney = (n: number) =>
  Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

const normalize = (s: string) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const gangnamCategories: Category[] = [
  { key: "ALL", label: "SEMUA", icon: Grid2X2 },
  { key: "PORK", label: "PORK", icon: Beef },
  { key: "BEEF", label: "BEEF", icon: Beef },
  { key: "CHICKEN", label: "CHICKEN", icon: Drumstick },
  { key: "SIDE", label: "SIDE DISH", icon: Utensils },
  { key: "SOUP", label: "SOUP", icon: Soup },
  { key: "DRINK", label: "DRINK", icon: Utensils },
  { key: "DESSERT", label: "DESSERT", icon: CakeSlice },
];

const categoryKey = (category: string | null, name: string) => {
  const s = normalize(`${category || ""} ${name}`);

  if (/pork|samgyeop|galbi|babi|go chu|dwae ji/.test(s)) return "PORK";
  if (/beef|sapi|bulgogi/.test(s)) return "BEEF";
  if (/chicken|ayam|chikin/.test(s)) return "CHICKEN";
  if (/soup|sundubu|jigae|kuah/.test(s)) return "SOUP";
  if (/drink|americano|coffee|tea|minum|sujeonggwa/.test(s)) return "DRINK";
  if (/dessert|pudding|fruit|es |ice|hotteok|campur/.test(s)) {
    return "DESSERT";
  }

  return "SIDE";
};

function foodEmoji(category: string) {
  if (category === "PORK") return "🥩";
  if (category === "BEEF") return "🥓";
  if (category === "CHICKEN") return "🍗";
  if (category === "SOUP") return "🍲";
  if (category === "DRINK") return "☕";
  if (category === "DESSERT") return "🍧";
  return "🥢";
}

function paymentIcon(method: string) {
  if (method === "QRIS") return QrCode;
  if (method === "TRANSFER") return Landmark;
  return Banknote;
}

function readSaleReportMeta(): Record<string, SaleReportMeta> {
  try {
    const raw = localStorage.getItem(SALE_META_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
}

function writeSaleReportMeta(meta: SaleReportMeta) {
  try {
    const current = readSaleReportMeta();
    const key = meta.saleId != null ? `id:${meta.saleId}` : `no:${meta.saleNumber}`;
    current[key] = meta;
    // Keep enough history for the POS report without allowing localStorage to grow forever.
    const entries = Object.entries(current)
      .sort((a, b) => String(b[1]?.createdAt || "").localeCompare(String(a[1]?.createdAt || "")))
      .slice(0, 5000);
    localStorage.setItem(SALE_META_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Report metadata is an enhancement/fallback; a storage failure must not block checkout.
  }
}

function enrichSalesWithReportMeta(input: Sale[]): Sale[] {
  const meta = readSaleReportMeta();
  return input.map((sale) => {
    const local = meta[`id:${sale.id}`] || meta[`no:${sale.number}`];
    if (!local) return sale;

    return {
      ...sale,
      cashierName: sale.cashierName || local.cashierName || local.staffName || null,
      staffName: sale.staffName || local.staffName || local.cashierName || null,
      ayce: typeof sale.ayce === "boolean" ? sale.ayce : local.ayce,
      tableName: sale.tableName || local.tableName || null,
      customerName: sale.customerName || local.customerName || null,
      pax: Number(sale.pax || local.pax || 0),
      packageKey: sale.packageKey || local.packageKey || null,
      packageName: sale.packageName || local.packageName || null,
      packagePrice: Number(sale.packagePrice || local.packagePrice || 0),
      packageTotal: Number(sale.packageTotal || local.packageTotal || 0),
      durationMinutes: Number(sale.durationMinutes || local.durationMinutes || 0),
      startedAt: sale.startedAt || local.startedAt || null,
      expiresAt: sale.expiresAt || local.expiresAt || null,
    };
  });
}

export default function PosOutletPage() {
  const router = useRouter();
  // Render POS directly into document.body so parent/layout stacking contexts
  // (including the global ERP header) cannot cover the POS screen.
  const [portalReady, setPortalReady] = useState(false);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  const [role, setRole] = useState("");
  const [cashier, setCashier] = useState("");
  // Nama staff yang benar-benar melakukan/mencatat transaksi.
  // Dipisahkan dari akun cashier agar rekap staff tidak bergantung pada nama login.
  const [transactionStaffName, setTransactionStaffName] = useState("");
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [outletId, setOutletId] = useState("");
  const [currentOutlet, setCurrentOutlet] = useState<Outlet | null>(null);

  const [menus, setMenus] = useState<MenuItem[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);

  const [search, setSearch] = useState("");
  const [historySearch, setHistorySearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const [selectedPackage, setSelectedPackage] = useState("");

  // ============================================================
  // AYCE SESSION
  // Meja → Session → Pax → Paket → Timer → Order → Consumption
  // ============================================================
  const [ayceEnabled, setAyceEnabled] = useState(false);
  const [tableName, setTableName] = useState("");
  const [pax, setPax] = useState("2");
  const [aycePackageKey, setAycePackageKey] = useState("AYCE_199K");
  const [manualDurationMinutes, setManualDurationMinutes] = useState("100");
  const [ayceSession, setAyceSession] = useState<AyceSession | null>(null);
  // Multiple concurrent AYCE tables. ayceSession = table/session yang sedang aktif di POS.
  const [ayceSessions, setAyceSessions] = useState<AyceSession[]>([]);
  const [sessionCarts, setSessionCarts] = useState<Record<string, CartItem[]>>({});
  const [sessionConsumptions, setSessionConsumptions] = useState<Record<string, ConsumptionEntry[]>>({});
  const [consumptions, setConsumptions] = useState<ConsumptionEntry[]>([]);
  const [refillRequests, setRefillRequests] = useState<RefillRequest[]>([]);
  const [refillOpen, setRefillOpen] = useState(false);
  const [refillStep, setRefillStep] = useState<"info" | "input">("info");
  const [refillMenuId, setRefillMenuId] = useState<number | null>(null);
  const [refillQty, setRefillQty] = useState("1");
  const [refillSearch, setRefillSearch] = useState("");
  const [refillCategory, setRefillCategory] = useState("ALL");
  const [aycePanelOpen, setAycePanelOpen] = useState(false);
  const [aycePanelMode, setAycePanelMode] = useState<"new" | "detail">("new");
  const [sessionLoading, setSessionLoading] = useState(false);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [discount, setDiscount] = useState("");
  const [paid, setPaid] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("CASH");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [payOpen, setPayOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportRange, setReportRange] = useState<"TODAY" | "ALL">("TODAY");
  const [reportDate, setReportDate] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  });
  const [reportStockUsage, setReportStockUsage] = useState<PosStockUsage[]>([]);
  const [reportPreviousStockUsage, setReportPreviousStockUsage] = useState<PosStockUsage[]>([]);
  const [reportStockLoading, setReportStockLoading] = useState(false);
  const [reportStockError, setReportStockError] = useState("");
  const [reportCopied, setReportCopied] = useState(false);
  const [printTarget, setPrintTarget] = useState<"receipt" | "report">("receipt");
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState("");

  const [view, setView] = useState<"GRID" | "LIST">("GRID");

  const [lastSale, setLastSale] = useState<Sale | null>(null);
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);

  const [clock, setClock] = useState(new Date());

  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  const [holdOpen, setHoldOpen] = useState(false);
  const [holds, setHolds] = useState<HoldOrder[]>([]);

  const [receiptOpen, setReceiptOpen] = useState(false);
  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);
  const [receiptMeta, setReceiptMeta] = useState({
    ayce: false,
    tableName: "",
    pax: 0,
    packageName: "",
    packagePrice: 0,
    durationMinutes: 0,
    startedAt: "",
    expiresAt: "",
    cashierName: "",
    staffName: "",
  });

  const searchRef = useRef<HTMLInputElement>(null);

  // ============================================================
  // TOUCH KEYBOARD
  // Designed for POS touchscreen monitors so the cashier can search
  // menu names / codes without relying on the physical keyboard.
  // ============================================================
  const [searchKeyboardOpen, setSearchKeyboardOpen] = useState(false);
  const [keyboardMode, setKeyboardMode] = useState<"LETTERS" | "NUMBERS">("LETTERS");

  const keyboardRows =
    keyboardMode === "LETTERS"
      ? [
          ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
          ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
          ["Z", "X", "C", "V", "B", "N", "M"],
        ]
      : [
          ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
          ["-", "/", "_", ".", ":", "(", ")", "+", "%"],
        ];

  const handleSearchKeyboardKey = (key: string) => {
    if (key === "BACKSPACE") {
      setSearch((value) => value.slice(0, -1));
      return;
    }

    if (key === "CLEAR") {
      setSearch("");
      return;
    }

    if (key === "SPACE") {
      setSearch((value) => `${value} `);
      return;
    }

    if (key === "ENTER") {
      scanOrSearch();
      setSearchKeyboardOpen(false);
      return;
    }

    setSearch((value) => `${value}${key}`);
  };

  const loadHolds = () => {
    try {
      const raw = localStorage.getItem(HOLD_KEY);
      const parsed = raw ? JSON.parse(raw) : [];

      setHolds(Array.isArray(parsed) ? parsed : []);
    } catch {
      setHolds([]);
    }
  };

  const persistHolds = (next: HoldOrder[]) => {
    setHolds(next);
    localStorage.setItem(HOLD_KEY, JSON.stringify(next));
  };

  const loadAyceSession = () => {
    try {
      const raw = localStorage.getItem(AYCE_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      const outletKey = String(outletId || "");
      const saved = parsed?.[outletKey];

      // New format: many simultaneous table sessions per outlet.
      if (Array.isArray(saved?.sessions)) {
        const sessions: AyceSession[] = saved.sessions;
        const carts: Record<string, CartItem[]> = saved.sessionCarts || {};
        const consumptionMap: Record<string, ConsumptionEntry[]> = saved.sessionConsumptions || {};
        const savedRefills: RefillRequest[] = Array.isArray(saved.refillRequests) ? saved.refillRequests : [];
        const activeId = saved.activeSessionId || sessions[0]?.id || "";
        const active = sessions.find((item) => item.id === activeId) || sessions[0] || null;
        const activeConsumptions = active ? (consumptionMap[active.id] || []) : [];

        setAyceSessions(sessions);
        setSessionCarts(carts);
        setSessionConsumptions(consumptionMap);
        setRefillRequests(savedRefills);
        setAyceSession(active);
        setAyceEnabled(Boolean(active));
        setTableName(active?.tableName || "");
        setPax(String(active?.pax || 1));
        setAycePackageKey(active?.packageKey || "AYCE_199K");
        setManualDurationMinutes(String(active?.durationMinutes || 100));
        setConsumptions(activeConsumptions);
        setCart(active ? (carts[active.id] || []) : []);
        return;
      }

      // Backward compatibility with the previous one-session format.
      if (saved?.session) {
        const session: AyceSession = saved.session;
        const entries = Array.isArray(saved.consumptions) ? saved.consumptions : [];
        const sessions = [session];
        const carts: Record<string, CartItem[]> = {};
        const consumptionMap: Record<string, ConsumptionEntry[]> = { [session.id]: entries };

        setAyceSessions(sessions);
        setSessionCarts(carts);
        setSessionConsumptions(consumptionMap);
        setRefillRequests([]);
        setAyceSession(session);
        setAyceEnabled(true);
        setTableName(session.tableName || "");
        setPax(String(session.pax || 1));
        setAycePackageKey(session.packageKey || "AYCE_199K");
        setManualDurationMinutes(String(session.durationMinutes || 100));
        setConsumptions(entries);
        setCart([]);
        return;
      }

      setAyceSessions([]);
      setSessionCarts({});
      setSessionConsumptions({});
      setRefillRequests([]);
      setAyceSession(null);
      setConsumptions([]);
      setAyceEnabled(false);
      setCart([]);
    } catch {
      setAyceSessions([]);
      setSessionCarts({});
      setSessionConsumptions({});
      setRefillRequests([]);
      setAyceSession(null);
      setConsumptions([]);
      setAyceEnabled(false);
      setCart([]);
    }
  };

  const persistAyceSessions = (
    sessions: AyceSession[],
    carts: Record<string, CartItem[]>,
    consumptionMap: Record<string, ConsumptionEntry[]>,
    activeSessionId: string | null,
    requests: RefillRequest[] = refillRequests
  ) => {
    try {
      const raw = localStorage.getItem(AYCE_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      const outletKey = String(outletId || "");

      if (sessions.length) {
        parsed[outletKey] = {
          sessions,
          sessionCarts: carts,
          sessionConsumptions: consumptionMap,
          refillRequests: requests,
          activeSessionId,
        };
      } else {
        delete parsed[outletKey];
      }

      localStorage.setItem(AYCE_STORAGE_KEY, JSON.stringify(parsed));
    } catch {
      // Local persistence is only a client-side convenience.
    }
  };

  // Keep the active table's cart isolated from every other open table.
  useEffect(() => {
    if (!ayceSession) return;
    setSessionCarts((current) => ({
      ...current,
      [ayceSession.id]: cart,
    }));
  }, [cart, ayceSession?.id]);

  function selectAyceSession(sessionId: string) {
    const target = ayceSessions.find((item) => item.id === sessionId);
    if (!target) return;

    if (ayceSession?.id === target.id) return;

    setAyceSession(target);
    setAyceEnabled(true);
    setTableName(target.tableName);
    setPax(String(target.pax));
    setAycePackageKey(target.packageKey);
    setManualDurationMinutes(String(target.durationMinutes));
    setConsumptions(sessionConsumptions[target.id] || []);
    setCart(sessionCarts[target.id] || []);
    setPayOpen(false);
    setMobileCartOpen(false);

    persistAyceSessions(
      ayceSessions,
      sessionCarts,
      sessionConsumptions,
      target.id
    );
  };

  const persistAyceSession = (
    session: AyceSession | null,
    entries: ConsumptionEntry[] = consumptions
  ) => {
    const nextSessions = session
      ? ayceSessions.some((item) => item.id === session.id)
        ? ayceSessions.map((item) => item.id === session.id ? session : item)
        : [...ayceSessions, session]
      : ayceSessions;

    const nextConsumptions = { ...sessionConsumptions };
    if (session) nextConsumptions[session.id] = entries;

    const nextCarts = { ...sessionCarts };
    if (session) nextCarts[session.id] = cart;

    setAyceSessions(nextSessions);
    setSessionConsumptions(nextConsumptions);
    setSessionCarts(nextCarts);
    persistAyceSessions(
      nextSessions,
      nextCarts,
      nextConsumptions,
      session?.id || ayceSession?.id || null
    );
  };

  const selectedAycePackage =
    aycePackages.find((item) => item.key === aycePackageKey) ||
    aycePackages[0];

  const ayceRemainingSeconds = useMemo(() => {
    if (!ayceSession) return 0;
    return Math.max(
      0,
      Math.floor(
        (new Date(ayceSession.expiresAt).getTime() - clock.getTime()) / 1000
      )
    );
  }, [ayceSession, clock]);

  const ayceExpired =
    Boolean(ayceSession) && ayceRemainingSeconds <= 0;

  const formatDuration = (seconds: number) => {
    const safe = Math.max(0, Math.floor(seconds));
    const h = Math.floor(safe / 3600);
    const m = Math.floor((safe % 3600) / 60);
    const s = safe % 60;
    return h > 0
      ? `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
      : `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  function openNewAyceSessionPanel() {
    setAycePanelMode("new");
    setTableName("");
    setPax("2");
    const defaultPackage = aycePackages[0];
    if (defaultPackage) {
      setAycePackageKey(defaultPackage.key);
      setManualDurationMinutes(String(defaultPackage.durationMinutes));
    }
    setAycePanelOpen(true);
  }

  function openAyceDetailPanel() {
    if (!ayceSession) return;
    setAycePanelMode("detail");
    setAycePanelOpen(true);
  }

  function openAyceRefill() {
    if (!ayceSession || ayceSession.status !== "OPEN") {
      alert("Pilih session AYCE aktif terlebih dahulu.");
      return;
    }
    if (ayceExpired) {
      alert("Waktu AYCE sudah habis. Refill tidak dapat dibuat.");
      return;
    }
    setRefillStep("info");
    setRefillMenuId(null);
    setRefillQty("1");
    setRefillSearch("");
    setRefillCategory("ALL");
    setRefillOpen(true);
  }

  function confirmAyceRefillInfo() {
    if (!ayceSession) return;
    setRefillStep("input");
  }

  function submitAyceRefillRequest() {
    if (!ayceSession) return;
    if (ayceExpired) {
      alert("Waktu AYCE sudah habis. Refill tidak dapat dibuat.");
      return;
    }
    const menu = menus.find((item) => item.menuId === refillMenuId);
    const qty = Math.max(1, Math.floor(Number(refillQty || 0)));
    if (!menu || !menu.menuId) { alert("Pilih item refill terlebih dahulu."); return; }
    if (!Number.isFinite(qty) || qty < 1) { alert("Qty refill minimal 1."); return; }
    if (!Number.isFinite(Number(menu.stock)) || Number(menu.stock) <= 0) { alert(`${menu.name} sedang habis.`); return; }
    if (qty > Number(menu.stock)) { alert(`Qty ${menu.name} melebihi stock tersedia (${menu.stock}).`); return; }
    const request: RefillRequest = {
      id: `REFILL-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sessionId: ayceSession.id, tableName: ayceSession.tableName, pax: ayceSession.pax,
      menuId: menu.menuId, name: menu.name, qty, requestedAt: new Date().toISOString(),
      staffName: cashier || "Kasir", status: "PENDING",
    };
    const nextRequests = [...refillRequests, request];
    setRefillRequests(nextRequests);
    persistAyceSessions(ayceSessions, sessionCarts, sessionConsumptions, ayceSession.id, nextRequests);
    setRefillOpen(false);
    alert(`Request refill ${menu.name} ×${qty} untuk Meja ${ayceSession.tableName} sudah dibuat PENDING.`);
  }

  function markRefillDelivered(requestId: string) {
    const request = refillRequests.find((item) => item.id === requestId);
    if (!request || request.status !== "PENDING") return;
    if (!ayceSession || request.sessionId !== ayceSession.id) { alert("Pilih meja/session yang sesuai untuk memproses refill ini."); return; }
    const now = new Date().toISOString();
    const nextEntries = [...(sessionConsumptions[request.sessionId] || consumptions)];
    const existing = nextEntries.find((entry) => entry.sessionId === request.sessionId && entry.menuId === request.menuId);
    if (existing) { existing.qty += request.qty; existing.orderedAt = now; }
    else nextEntries.push({ id: `CONS-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, menuId: request.menuId, name: request.name, qty: request.qty, orderedAt: now, sessionId: request.sessionId });
    const nextRequests = refillRequests.map((item) => item.id === requestId ? { ...item, status: "DISERAHKAN" as const, deliveredAt: now } : item);
    const updatedSession = { ...ayceSession, consumptionCount: nextEntries.reduce((sum, item) => sum + item.qty, 0) };
    const nextSessions = ayceSessions.map((item) => item.id === updatedSession.id ? updatedSession : item);
    const nextConsumptions = { ...sessionConsumptions, [updatedSession.id]: nextEntries };
    setRefillRequests(nextRequests); setConsumptions(nextEntries); setAyceSession(updatedSession); setAyceSessions(nextSessions); setSessionConsumptions(nextConsumptions);
    persistAyceSessions(nextSessions, sessionCarts, nextConsumptions, updatedSession.id, nextRequests);
  }

  function cancelRefillRequest(requestId: string) {
    const nextRequests = refillRequests.map((item) => item.id === requestId && item.status === "PENDING" ? { ...item, status: "DIBATALKAN" as const } : item);
    setRefillRequests(nextRequests);
    persistAyceSessions(ayceSessions, sessionCarts, sessionConsumptions, ayceSession?.id || null, nextRequests);
  }

  function startAyceSession() {
    if (!outletId) {
      alert("Pilih outlet terlebih dahulu.");
      return;
    }

    const parsedPax = Math.max(1, Math.floor(Number(pax || 0)));
    if (!Number.isFinite(parsedPax) || parsedPax < 1) {
      alert("Jumlah pax minimal 1 orang.");
      return;
    }

    if (!tableName.trim()) {
      alert("Isi nomor / nama meja terlebih dahulu.");
      return;
    }

    const normalizedTable = normalize(tableName);
    const occupied = ayceSessions.find(
      (item) => item.status === "OPEN" && normalize(item.tableName) === normalizedTable
    );
    if (occupied) {
      alert(`Meja ${occupied.tableName} sudah memiliki session AYCE aktif.`);
      selectAyceSession(occupied.id);
      return;
    }

    const parsedDuration = Math.floor(Number(manualDurationMinutes || 0));
    if (!Number.isFinite(parsedDuration) || parsedDuration < 1 || parsedDuration > 1440) {
      alert("Durasi AYCE harus 1–1440 menit.");
      return;
    }

    const now = new Date();
    const expires = new Date(
      now.getTime() + parsedDuration * 60 * 1000
    );

    const session: AyceSession = {
      id: `AYCE-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tableName: tableName.trim(),
      pax: parsedPax,
      packageKey: selectedAycePackage.key,
      packageName: selectedAycePackage.name,
      packagePrice: selectedAycePackage.price,
      durationMinutes: parsedDuration,
      startedAt: now.toISOString(),
      expiresAt: expires.toISOString(),
      status: "OPEN",
      consumptionCount: 0,
    };

    const nextSessions = [...ayceSessions, session];
    const nextCarts = { ...sessionCarts, [session.id]: [] };
    const nextConsumptions = { ...sessionConsumptions, [session.id]: [] };

    setAyceSessions(nextSessions);
    setSessionCarts(nextCarts);
    setSessionConsumptions(nextConsumptions);
    setAyceSession(session);
    setAyceEnabled(true);
    setConsumptions([]);
    setCart([]);
    setAycePanelOpen(false);
    setTableName(session.tableName);
    setPax(String(session.pax));
    setManualDurationMinutes(String(session.durationMinutes));
    persistAyceSessions(nextSessions, nextCarts, nextConsumptions, session.id);
  }

  function updateAyceTimer() {
    if (!ayceSession) return;

    const parsedDuration = Math.floor(Number(manualDurationMinutes || 0));
    if (!Number.isFinite(parsedDuration) || parsedDuration < 1 || parsedDuration > 1440) {
      alert("Durasi AYCE harus 1–1440 menit.");
      return;
    }

    const expires = new Date(clock.getTime() + parsedDuration * 60 * 1000);
    const updatedSession: AyceSession = {
      ...ayceSession,
      durationMinutes: parsedDuration,
      expiresAt: expires.toISOString(),
      status: "OPEN",
    };

    setAyceSession(updatedSession);
    setManualDurationMinutes(String(parsedDuration));
    persistAyceSession(updatedSession, consumptions);
  }

  function closeAyceSession() {
    if (!ayceSession) return;

    if (
      !confirm(
        `Tutup session ${ayceSession.tableName}? Session akan ditandai CLOSED dan tidak lagi menerima order AYCE.`
      )
    ) {
      return;
    }

    const remainingSessions = ayceSessions.filter((item) => item.id !== ayceSession.id);
    const nextCarts = { ...sessionCarts };
    const nextConsumptions = { ...sessionConsumptions };
    delete nextCarts[ayceSession.id];
    delete nextConsumptions[ayceSession.id];

    const nextActive = remainingSessions[0] || null;
    setAyceSessions(remainingSessions);
    setSessionCarts(nextCarts);
    setSessionConsumptions(nextConsumptions);
    setAyceSession(nextActive);
    setConsumptions(nextActive ? (nextConsumptions[nextActive.id] || []) : []);
    setAyceEnabled(Boolean(nextActive));
    setTableName(nextActive?.tableName || "");
    setPax(String(nextActive?.pax || 2));
    setAycePackageKey(nextActive?.packageKey || "AYCE_199K");
    setManualDurationMinutes(String(nextActive?.durationMinutes || 100));
    setCart(nextActive ? (nextCarts[nextActive.id] || []) : []);
    persistAyceSessions(remainingSessions, nextCarts, nextConsumptions, nextActive?.id || null);
  }

  function recordAyceConsumption(items: CartItem[]) {
    if (!ayceSession || ayceSession.status !== "OPEN") return;

    const now = new Date().toISOString();
    const nextEntries = [...(sessionConsumptions[ayceSession.id] || consumptions)];

    for (const item of items) {
      const existing = nextEntries.find(
        (entry) =>
          entry.sessionId === ayceSession.id &&
          entry.menuId === item.menuId
      );

      if (existing) {
        existing.qty += item.qty;
        existing.orderedAt = now;
      } else {
        nextEntries.push({
          id: `CONS-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          menuId: item.menuId,
          name: item.name,
          qty: item.qty,
          orderedAt: now,
          sessionId: ayceSession.id,
        });
      }
    }

    const updatedSession = {
      ...ayceSession,
      consumptionCount: nextEntries.reduce(
        (sum, item) => sum + item.qty,
        0
      ),
    };

    const nextSessions = ayceSessions.map((item) =>
      item.id === updatedSession.id ? updatedSession : item
    );
    const nextConsumptions = {
      ...sessionConsumptions,
      [updatedSession.id]: nextEntries,
    };

    setConsumptions(nextEntries);
    setAyceSession(updatedSession);
    setAyceSessions(nextSessions);
    setSessionConsumptions(nextConsumptions);
    persistAyceSessions(
      nextSessions,
      sessionCarts,
      nextConsumptions,
      updatedSession.id
    );
  }


  const load = async (requestedOutletId?: string) => {
    try {
      setLoading(true);
      setError("");

      const selected = requestedOutletId ?? outletId;

      const q = selected
        ? `?outletId=${encodeURIComponent(selected)}`
        : "";

      const response = await fetch(`/api/outlet/pos${q}`, {
        cache: "no-store",
      });

      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(json.message || "Gagal mengambil POS.");
      }

      setRole(json.role || "");

      const cashierData = json.cashier;

      const resolvedCashier =
        typeof cashierData === "string"
          ? cashierData
          : cashierData?.fullname ||
              cashierData?.username ||
              "Kasir";

      setCashier(resolvedCashier);
      setTransactionStaffName((current) => current.trim() ? current : resolvedCashier);

      setOutlets(Array.isArray(json.outlets) ? json.outlets : []);
      setMenus(Array.isArray(json.menus) ? json.menus : []);
      setSales(
        enrichSalesWithReportMeta(
          Array.isArray(json.sales) ? json.sales : []
        )
      );
      setCurrentOutlet(json.currentOutlet || null);

      if (json.role === "OUTLET_ADMIN" && json.currentOutlet) {
        setOutletId(String(json.currentOutlet.id));
      } else if (json.currentOutlet && !selected) {
        setOutletId(String(json.currentOutlet.id));
      }
    } catch (e: any) {
      setError(e?.message || "Gagal mengambil POS.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    loadHolds();

    const timer = window.setInterval(
      () => setClock(new Date()),
      1000
    );

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (outletId) {
      load(outletId);
      loadAyceSession();
    }

    setCart([]);
    setCategory("ALL");
    setSelectedPackage("");
    setMobileCartOpen(false);
  }, [outletId]);

  const selectedOutlet = useMemo(
    () =>
      currentOutlet ||
      outlets.find(
        (outlet) => String(outlet.id) === outletId
      ) ||
      null,
    [currentOutlet, outlets, outletId]
  );

  const isGangnam = useMemo(() => {
    const text = normalize(
      `${selectedOutlet?.code || ""} ${
        selectedOutlet?.name || ""
      }`
    );

    return text.includes("gangnam");
  }, [selectedOutlet]);

  const filtered = useMemo(() => {
    const q = normalize(search);

    return menus
      .filter((menu) => {
        const cat = categoryKey(
          menu.category,
          menu.name
        );

        return (
          (category === "ALL" || cat === category) &&
          (!q ||
            normalize(
              `${menu.code} ${menu.name}`
            ).includes(q))
        );
      })
      .slice(0, 100);
  }, [menus, search, category]);


  const aycePackageTotal = ayceSession
    ? roundMoney(ayceSession.packagePrice * Math.max(1, ayceSession.pax))
    : 0;

  // Dalam mode AYCE, item AYCE bernilai Rp0 di order/consumption.
  // Harga paket menjadi komponen revenue utama. Add-on tetap memakai harga item.
  const ayceOrderSubtotal = ayceSession
    ? roundMoney(
        cart.reduce((sum, item) => {
          const isAyceFood =
            item.price <= 0 ||
            !["DRINK", "DESSERT"].includes(item.category);

          return sum + (isAyceFood ? 0 : item.qty * item.price);
        }, 0)
      )
    : 0;

  const regularCartSubtotal = roundMoney(
    cart.reduce(
      (sum, item) =>
        sum + item.qty * item.price,
      0
    )
  );

  const subtotal = ayceSession
    ? roundMoney(aycePackageTotal + ayceOrderSubtotal)
    : regularCartSubtotal;

  const disc = roundMoney(
    Math.min(
      subtotal,
      Math.max(
        0,
        Number(discount || 0)
      )
    )
  );

  const taxable = roundMoney(
    Math.max(0, subtotal - disc)
  );

  // TAX & SERVICE — BUSINESS RULE LOCKED
  // Service Charge 5% dari taxable setelah diskon.
  // PPN 10% dihitung setelah Service Charge.
  const serviceCharge = roundMoney(
    taxable * 0.05
  );

  const ppn = roundMoney(
    (taxable + serviceCharge) * 0.10
  );

  const total = roundMoney(
    Math.max(
      0,
      taxable +
        serviceCharge +
        ppn
    )
  );

  // QRIS dan TRANSFER tidak memerlukan input uang tunai manual.
  // Nilai paid otomatis mengikuti grand total agar checkout tidak tertahan
  // karena kolom "Uang diterima" kosong.
  useEffect(() => {
    if (paymentMethod === "QRIS" || paymentMethod === "TRANSFER") {
      setPaid(String(total));
    }
  }, [paymentMethod, total]);

  const paidN = roundMoney(
    Math.max(0, Number(paid || 0))
  );

  const change = roundMoney(
    Math.max(0, paidN - total)
  );

  const itemCount = cart.reduce(
    (sum, item) => sum + item.qty,
    0
  );

  const missingBomCount = cart.filter(
    (item) =>
      !item.bomReady ||
      !item.recipeId
  ).length;

  const displayCategories =
    useMemo<Category[]>(() => {
      if (isGangnam) {
        return gangnamCategories;
      }

      const keys = Array.from(
        new Set(
          menus
            .map((menu) =>
              String(
                menu.category || ""
              ).trim()
            )
            .filter(Boolean)
        )
      ).slice(0, 7);

      return [
        {
          key: "ALL",
          label: "SEMUA",
          icon: Grid2X2,
        },
        ...keys.map((key) => ({
          key,
          label: key.toUpperCase(),
          icon: Utensils,
        })),
      ];
    }, [isGangnam, menus]);

  function selectQuickPackage(pkg: QuickPackage) {
    setSelectedPackage(pkg.key);

    const packageWords = normalize(pkg.label)
      .replace(/^paket\s+/, "")
      .trim();

    const candidates = menus.filter((menu) => {
      const name = normalize(menu.name);
      const code = normalize(menu.code);
      const label = normalize(pkg.label);
      return (
        name === label ||
        name.includes(label) ||
        label.includes(name) ||
        (packageWords.length > 3 && name.includes(packageWords)) ||
        (code && code === normalize(pkg.key))
      );
    });

    const target = candidates[0];

    if (target) {
      add(target);
      return;
    }

    // Package button remains useful even when the package has not yet
    // been connected to a Menu record: show matching items for the cashier.
    setSearch(pkg.label);
    setCategory("ALL");
  }

  function add(menu: MenuItem) {
    if (!menu.menuId) {
      alert(
        `${menu.name} belum memiliki menuId yang valid.`
      );
      return;
    }

    if (ayceSession && ayceExpired) {
      alert("Waktu AYCE sudah habis. Tutup session atau buat session baru.");
      return;
    }

    if (
      !Number.isFinite(
        Number(menu.stock)
      ) ||
      Number(menu.stock) <= 0
    ) {
      alert(`${menu.name} sedang habis.`);
      return;
    }

    setCart((current) => {
      const found = current.find(
        (item) =>
          item.menuId === menu.menuId
      );

      if (found) {
        if (
          found.qty >=
          Number(menu.stock)
        ) {
          alert(
            `Qty ${menu.name} sudah mencapai stock ${menu.stock}.`
          );

          return current;
        }

        return current.map((item) =>
          item.menuId === menu.menuId
            ? {
                ...item,
                qty: Math.min(
                  item.qty + 1,
                  Number(menu.stock)
                ),
                stock: Number(
                  menu.stock
                ),
                bomReady:
                  Boolean(
                    menu.bomReady
                  ),
                recipeId:
                  menu.recipeId ??
                  null,
              }
            : item
        );
      }

      return [
        ...current,
        {
          menuId: menu.menuId,
          code: menu.code,
          name: menu.name,
          qty: 1,
          stock: Number(menu.stock),
          price: Number(
            menu.price || 0
          ),
          category: categoryKey(
            menu.category,
            menu.name
          ),
          bomReady:
            Boolean(menu.bomReady),
          recipeId:
            menu.recipeId ?? null,
        },
      ];
    });
  }

  function changeQty(
    menuId: number,
    delta: number
  ) {
    setCart((current) =>
      current
        .map((item) =>
          item.menuId === menuId
            ? {
                ...item,
                qty: Math.max(
                  0,
                  Math.min(
                    item.stock,
                    item.qty + delta
                  )
                ),
              }
            : item
        )
        .filter(
          (item) => item.qty > 0
        )
    );
  }

  function removeItem(menuId: number) {
    setCart((current) =>
      current.filter(
        (item) =>
          item.menuId !== menuId
      )
    );
  }

  function clearCart() {
    setCart([]);
    setDiscount("");
    setPaid("");
    setCustomerName("");
    setTransactionStaffName("");
    setNote("");
    setSelectedPackage("");
  }

  function scanOrSearch() {
    const q = normalize(search);

    if (!q) return;

    const exact = menus.find(
      (menu) =>
        normalize(menu.code) === q
    );

    const exactName = menus.find(
      (menu) =>
        normalize(menu.name) === q
    );

    const target =
      exact || exactName;

    if (target) {
      add(target);
      setSearch("");
      setSearchKeyboardOpen(false);
      return;
    }

    alert(
      "Menu / kode menu tidak ditemukan."
    );
  }

  function saveHold() {
    if (!cart.length) {
      alert(
        "Keranjang masih kosong."
      );
      return;
    }

    if (!outletId) {
      alert(
        "Pilih outlet terlebih dahulu."
      );
      return;
    }

    const next: HoldOrder = {
      id: `HOLD-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`,
      createdAt:
        new Date().toISOString(),
      outletId,
      customerName,
      staffName: transactionStaffName.trim(),
      discount,
      paymentMethod,
      note,
      cart,
    };

    persistHolds(
      [next, ...holds].slice(
        0,
        100
      )
    );

    clearCart();
    setPayOpen(false);
    setMobileCartOpen(false);

    alert(
      `Transaksi ${next.id} berhasil di-HOLD.`
    );
  }

  function resumeHold(id: string) {
    const found = holds.find(
      (item) => item.id === id
    );

    if (!found) return;

    if (
      String(found.outletId) !==
      String(outletId)
    ) {
      alert(
        "HOLD ini berasal dari outlet yang berbeda."
      );
      return;
    }

    if (
      cart.length &&
      !confirm(
        "Keranjang aktif akan diganti. Lanjutkan HOLD?"
      )
    ) {
      return;
    }

    setCart(found.cart);
    setCustomerName(
      found.customerName || ""
    );
    setTransactionStaffName(
      found.staffName || cashier || ""
    );
    setDiscount(
      found.discount || ""
    );
    setPaymentMethod(
      found.paymentMethod ||
        "CASH"
    );
    setNote(found.note || "");

    persistHolds(
      holds.filter(
        (item) => item.id !== id
      )
    );

    setHoldOpen(false);
    setMobileCartOpen(true);
  }

  function deleteHold(id: string) {
    if (
      !confirm(
        "Hapus transaksi HOLD ini?"
      )
    ) {
      return;
    }

    persistHolds(
      holds.filter(
        (item) => item.id !== id
      )
    );
  }

  async function checkout() {
    if (!cart.length && !ayceSession) {
      return alert(
        "Keranjang masih kosong."
      );
    }

    if (!outletId) {
      return alert(
        "Pilih outlet terlebih dahulu."
      );
    }

    const normalizedTransactionStaff = transactionStaffName.trim();
    if (!normalizedTransactionStaff) {
      return alert(
        "Nama staff yang melakukan transaksi wajib diisi."
      );
    }

    if (missingBomCount) {
      alert(
        `Transaksi belum bisa diproses karena ${missingBomCount} menu belum memiliki BOM/Recipe.`
      );

      return;
    }

    // Bill AYCE tetap dapat ditutup setelah timer habis.
    // Timer adalah kontrol layanan; pembayaran/close bill tetap dapat diproses.

    if (total <= 0) {
      return alert(
        "Total transaksi harus lebih dari 0."
      );
    }

    const effectivePaidAmount =
      paymentMethod === "QRIS" || paymentMethod === "TRANSFER"
        ? total
        : paidN;

    if (effectivePaidAmount < total) {
      return alert(
        `Pembayaran kurang ${money(
          total - effectivePaidAmount
        )}.`
      );
    }

    try {
      setSaving(true);

      const response = await fetch(
        "/api/outlet/pos",
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json",
          },
          body: JSON.stringify({
            outletId:
              Number(outletId),
            customerName:
              customerName.trim() ||
              null,
            discount: disc,
            subtotal,
            serviceCharge,
            ppn,
            total,
            paidAmount: effectivePaidAmount,
            paymentMethod:
              paymentMethod === "QRIS" || paymentMethod === "TRANSFER"
                ? paymentMethod
                : "CASH",
            staffName: normalizedTransactionStaff,
            cashierName: cashier || null,
            note:
              note.trim() ||
              null,

            // Backward-compatible AYCE metadata.
            // API POS lama boleh mengabaikan field ini, sedangkan API yang
            // sudah mendukung AYCE dapat menyimpan session/pax/package/consumption.
            ayce: ayceSession
              ? {
                  enabled: true,
                  sessionId: ayceSession.id,
                  tableName: ayceSession.tableName,
                  pax: ayceSession.pax,
                  packageKey: ayceSession.packageKey,
                  packageName: ayceSession.packageName,
                  packagePrice: ayceSession.packagePrice,
                  durationMinutes: ayceSession.durationMinutes,
                  startedAt: ayceSession.startedAt,
                  expiresAt: ayceSession.expiresAt,
                  packageTotal: aycePackageTotal,
                  addonSubtotal: ayceOrderSubtotal,
                  subtotal,
                  discount: disc,
                  serviceCharge,
                  ppn,
                  total,
                }
              : null,
            // cashierName = akun kasir/login; staffName = nama staff yang
            // diinput untuk rekap transaksi.
            package: selectedPackage
              ? {
                  key: selectedPackage,
                  name: gangnamPackages.find((pkg) => pkg.key === selectedPackage)?.label || selectedPackage,
                  price: Number(
                    menus.find((menu) => {
                      const pkg = gangnamPackages.find((item) => item.key === selectedPackage);
                      if (!pkg) return false;
                      const name = normalize(menu.name);
                      const label = normalize(pkg.label);
                      const words = label.replace(/^paket\s+/, "").trim();
                      return (
                        name === label ||
                        name.includes(label) ||
                        label.includes(name) ||
                        (words.length > 3 && name.includes(words))
                      );
                    })?.price || 0
                  ),
                }
              : null,

            // Pricing dikirim lengkap agar API dan report menerima komponen
            // transaksi yang sama: subtotal, discount, service, PPN, total.
            pricing: {
              subtotal,
              discount: disc,
              taxable,
              serviceCharge,
              ppn,
              total,
            },
            consumption: ayceSession
              ? cart.map((item) => ({
                  menuId: item.menuId,
                  qty: item.qty,
                  unitPrice: 0,
                  outletId: Number(outletId),
                }))
              : [],
            items: cart.map(
              (item) => ({
                menuId:
                  item.menuId,
                qty: item.qty,
              })
            ),
          }),
        }
      );

      const json =
        await response
          .json()
          .catch(() => ({}));

      if (
        !response.ok ||
        !json.success
      ) {
        throw new Error(
          json.message ||
            "Gagal menyimpan transaksi."
        );
      }

      const checkoutAyce = ayceSession;
      const selectedQuickPackage = gangnamPackages.find(
        (pkg) => pkg.key === selectedPackage
      ) || null;
      const linkedQuickPackageMenu = selectedQuickPackage
        ? menus.find((menu) => {
            const name = normalize(menu.name);
            const label = normalize(selectedQuickPackage.label);
            const words = label.replace(/^paket\s+/, "").trim();
            return (
              name === label ||
              name.includes(label) ||
              label.includes(name) ||
              (words.length > 3 && name.includes(words))
            );
          })
        : null;

      const rawSale = json.data || null;
      const localSaleMeta: SaleReportMeta | null = rawSale
        ? {
            saleId: Number(rawSale.id || 0) || null,
            saleNumber: String(rawSale.number || ""),
            cashierName: String(
              rawSale.cashierName || cashier || "Kasir"
            ),
            staffName: String(
              rawSale.staffName || normalizedTransactionStaff || cashier || "Staff tidak tercatat"
            ),
            ayce: Boolean(checkoutAyce),
            tableName: checkoutAyce?.tableName || null,
            customerName: customerName.trim() || null,
            pax: Number(checkoutAyce?.pax || 0),
            packageKey: checkoutAyce?.packageKey || selectedQuickPackage?.key || null,
            packageName: checkoutAyce?.packageName || selectedQuickPackage?.label || null,
            packagePrice: Number(
              checkoutAyce?.packagePrice ||
                linkedQuickPackageMenu?.price ||
                0
            ),
            packageTotal: Number(
              checkoutAyce ? aycePackageTotal : linkedQuickPackageMenu?.price || 0
            ),
            durationMinutes: Number(checkoutAyce?.durationMinutes || 0),
            startedAt: checkoutAyce?.startedAt || null,
            expiresAt: checkoutAyce?.expiresAt || null,
            createdAt: new Date().toISOString(),
          }
        : null;

      if (localSaleMeta?.saleNumber) {
        writeSaleReportMeta(localSaleMeta);
      }

      const sale: Sale | null = rawSale
        ? {
            ...rawSale,
            cashierName: rawSale.cashierName || localSaleMeta?.cashierName || cashier || null,
            staffName: rawSale.staffName || localSaleMeta?.staffName || normalizedTransactionStaff || cashier || null,
            ayce: typeof rawSale.ayce === "boolean" ? rawSale.ayce : Boolean(checkoutAyce),
            tableName: rawSale.tableName || localSaleMeta?.tableName || null,
            pax: Number(rawSale.pax || localSaleMeta?.pax || 0),
            packageKey: rawSale.packageKey || localSaleMeta?.packageKey || null,
            packageName: rawSale.packageName || localSaleMeta?.packageName || null,
            packagePrice: Number(rawSale.packagePrice || localSaleMeta?.packagePrice || 0),
            packageTotal: Number(rawSale.packageTotal || localSaleMeta?.packageTotal || 0),
            durationMinutes: Number(rawSale.durationMinutes || localSaleMeta?.durationMinutes || 0),
            startedAt: rawSale.startedAt || localSaleMeta?.startedAt || null,
            expiresAt: rawSale.expiresAt || localSaleMeta?.expiresAt || null,
          }
        : null;

      setLastSale(sale);
      setReceiptSale(sale);
      setReceiptMeta({
        ayce: Boolean(checkoutAyce),
        tableName: checkoutAyce?.tableName || "",
        pax: checkoutAyce?.pax || 0,
        packageName: checkoutAyce?.packageName || "",
        packagePrice: checkoutAyce?.packagePrice || 0,
        durationMinutes: checkoutAyce?.durationMinutes || 0,
        startedAt: checkoutAyce?.startedAt || "",
        expiresAt: checkoutAyce?.expiresAt || "",
        cashierName: cashier || "",
        staffName: normalizedTransactionStaff,
      });
      setPayOpen(false);

      if (checkoutAyce) {
        recordAyceConsumption(cart);

        // Successful payment closes ONLY the active table. Other AYCE tables stay open.
        const remainingSessions = ayceSessions.filter((item) => item.id !== checkoutAyce.id);
        const nextCarts = { ...sessionCarts };
        const nextConsumptions = { ...sessionConsumptions };
        delete nextCarts[checkoutAyce.id];
        delete nextConsumptions[checkoutAyce.id];
        const nextActive = remainingSessions[0] || null;

        setAyceSessions(remainingSessions);
        setSessionCarts(nextCarts);
        setSessionConsumptions(nextConsumptions);
        setAyceSession(nextActive);
        setConsumptions(nextActive ? (nextConsumptions[nextActive.id] || []) : []);
        setAyceEnabled(Boolean(nextActive));
        setTableName(nextActive?.tableName || "");
        setPax(String(nextActive?.pax || 2));
        setAycePackageKey(nextActive?.packageKey || "AYCE_199K");
        setManualDurationMinutes(String(nextActive?.durationMinutes || 100));
        setCart(nextActive ? (nextCarts[nextActive.id] || []) : []);
        persistAyceSessions(remainingSessions, nextCarts, nextConsumptions, nextActive?.id || null);
      }

      clearCart();

      await load(outletId);

      alert(
        `${
          json.message ||
          "Transaksi berhasil."
        }\nKembalian: ${money(
          sale?.changeAmount ??
            change
        )}`
      );

      if (sale) {
        setReceiptOpen(true);
      }
    } catch (e: any) {
      alert(
        e?.message ||
          "Gagal menyimpan transaksi."
      );
    } finally {
      setSaving(false);
    }
  }

  function openReceipt(sale: Sale | null) {
    if (!sale) {
      alert("Belum ada transaksi untuk dicetak.");
      return;
    }

    setReceiptSale(sale);
    setReceiptMeta({
      ayce: Boolean(sale.ayce),
      tableName: sale.tableName || "",
      pax: Number(sale.pax || 0),
      packageName: sale.packageName || "",
      packagePrice: Number(sale.packagePrice || 0),
      durationMinutes: Number(sale.durationMinutes || 0),
      startedAt: sale.startedAt || "",
      expiresAt: sale.expiresAt || "",
      cashierName: sale.cashierName || cashier || "",
    });
    setReceiptOpen(true);
  }

  function printReceipt() {
    setPrintTarget("receipt");
    window.setTimeout(() => window.print(), 80);
  }

  function downloadReceiptPdf() {
    if (!receiptSale) return;

    const sale = receiptSale;
    const items = Array.isArray(sale.items) ? sale.items : [];
    const receiptSubtotal = Math.max(
      0,
      Number(sale.total || 0) -
        Number(sale.serviceCharge || 0) -
        Number(sale.ppn || 0) +
        Number(sale.discount || 0)
    );
    const isGangnamReceipt = isGangnam;
    const outletName =
      sale.outlet?.name || selectedOutlet?.name || currentOutlet?.name || "Outlet";
    const date = new Date(sale.saleDate);
    const dateText = Number.isNaN(date.getTime())
      ? "-"
      : date.toLocaleString("id-ID", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });

    const safeName = String(sale.number || sale.id)
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "");

    const itemRows = items.map((item) => [
      String(item.menu?.name || item.barang?.name || "Item"),
      `${Number(item.qty || 0).toLocaleString("id-ID", { maximumFractionDigits: 3 })} x ${money(item.unitPrice)}`,
      money(item.subtotal),
    ]);

    const estimatedRowsHeight = items.reduce((sum, item) => {
      const name = String(item.menu?.name || item.barang?.name || "Item");
      const wrappedLines = Math.max(1, Math.ceil(name.length / 25));
      return sum + Math.max(7, wrappedLines * 3.5 + 3);
    }, 0);
    const pageHeight = Math.max(
      145,
      Math.min(600, 116 + estimatedRowsHeight + (receiptMeta.ayce ? 15 : 0))
    );

    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: [80, pageHeight],
      compress: true,
    });

    const pageWidth = 80;
    const margin = 5;
    const contentWidth = pageWidth - margin * 2;
    const center = pageWidth / 2;
    const fmt = (value: number) =>
      `Rp ${Math.round(Number(value || 0)).toLocaleString("id-ID")}`;
    const putPair = (label: string, value: string, y: number, bold = false) => {
      doc.setFont("helvetica", bold ? "bold" : "normal");
      doc.setFontSize(bold ? 9 : 7.5);
      doc.text(label, margin, y);
      doc.text(value, pageWidth - margin, y, { align: "right" });
    };

    let y = 9;
    doc.setTextColor(177, 42, 48);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.text("강남", center, y, { align: "center" });
    y += 6;

    doc.setTextColor(24, 30, 32);
    doc.setFontSize(17);
    doc.text(isGangnamReceipt ? "Gangnam BBQ" : "MGB POS", center, y, {
      align: "center",
    });
    y += 4;

    doc.setTextColor(95, 105, 108);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6);
    doc.text(
      isGangnamReceipt ? "KOREAN GRILL RESTAURANT" : "OUTLET CASHIER",
      center,
      y,
      { align: "center" }
    );
    y += 4;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.text(outletName, center, y, { align: "center" });
    y += 5;

    doc.setDrawColor(35, 45, 48);
    doc.setLineWidth(0.45);
    doc.line(margin, y, pageWidth - margin, y);
    y += 5;

    doc.setTextColor(30, 38, 40);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text("PAYMENT RECEIPT", center, y, { align: "center" });
    y += 5;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.text(`No. ${sale.number || "-"}`, margin, y);
    y += 4;
    doc.text(dateText, margin, y);
    y += 4;
    doc.text(`Kasir: ${receiptMeta.cashierName || sale.cashierName || cashier || "-"}`, margin, y);
    y += 4;
    if (sale.customerName) {
      doc.text(`Pelanggan: ${String(sale.customerName)}`, margin, y);
      y += 4;
    }
    if (receiptMeta.ayce) {
      doc.setFont("helvetica", "bold");
      doc.text("AYCE • CLOSE BILL", margin, y);
      y += 4;
      doc.setFont("helvetica", "normal");
      doc.text(`Meja: ${receiptMeta.tableName || "-"}   Pax: ${receiptMeta.pax || 0}`, margin, y);
      y += 4;
      doc.text(`Paket: ${receiptMeta.packageName || "-"} • ${receiptMeta.durationMinutes || 0} menit`, margin, y);
      y += 4;
    }

    doc.setDrawColor(190, 198, 194);
    doc.setLineWidth(0.25);
    doc.setLineDashPattern([1, 1], 0);
    doc.line(margin, y, pageWidth - margin, y);
    doc.setLineDashPattern([], 0);
    y += 3;

    autoTable(doc, {
      startY: y,
      head: [["ITEM", "QTY / HARGA", "JUMLAH"]],
      body: itemRows.length ? itemRows : [["Tidak ada item", "-", fmt(0)]],
      theme: "plain",
      margin: { left: margin, right: margin },
      tableWidth: contentWidth,
      styles: {
        font: "helvetica",
        fontSize: 6.5,
        textColor: [35, 43, 45],
        cellPadding: { top: 1.6, right: 0.5, bottom: 1.6, left: 0.5 },
        overflow: "linebreak",
        valign: "middle",
        lineWidth: 0,
      },
      headStyles: {
        fontStyle: "bold",
        fontSize: 5.8,
        textColor: [105, 112, 114],
        fillColor: [255, 255, 255],
        lineWidth: 0,
      },
      columnStyles: {
        0: { cellWidth: 29, halign: "left" },
        1: { cellWidth: 23, halign: "left", fontSize: 5.8 },
        2: { cellWidth: 18, halign: "right", fontStyle: "bold" },
      },
      didDrawPage: () => {},
    });

    y = (doc as any).lastAutoTable.finalY + 4;
    doc.setDrawColor(190, 198, 194);
    doc.setLineDashPattern([1, 1], 0);
    doc.line(margin, y, pageWidth - margin, y);
    doc.setLineDashPattern([], 0);
    y += 5;

    putPair("Subtotal", fmt(receiptSubtotal), y);
    y += 4;
    putPair("Diskon", `- ${fmt(sale.discount || 0)}`, y);
    y += 4;
    putPair("Service (5%)", fmt(sale.serviceCharge || 0), y);
    y += 4;
    putPair("PPN (10%)", fmt(sale.ppn || 0), y);
    y += 5;

    doc.setFillColor(245, 247, 246);
    doc.roundedRect(margin, y - 3, contentWidth, 13, 1.5, 1.5, "F");
    doc.setTextColor(24, 30, 32);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text("TOTAL", margin + 2, y + 2);
    doc.setFontSize(10);
    doc.text(fmt(sale.total), pageWidth - margin - 2, y + 2, { align: "right" });
    y += 15;

    putPair("Metode", String(sale.paymentMethod || "CASH"), y);
    y += 4;
    putPair("Bayar", fmt(sale.paidAmount), y);
    y += 4;
    putPair("Kembalian", fmt(sale.changeAmount), y, true);
    y += 6;

    if (sale.note) {
      const noteLines = doc.splitTextToSize(`Catatan: ${String(sale.note)}`, contentWidth);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.5);
      doc.text(noteLines, margin, y);
      y += noteLines.length * 3 + 3;
    }

    doc.setDrawColor(190, 198, 194);
    doc.setLineDashPattern([1, 1], 0);
    doc.line(margin, y, pageWidth - margin, y);
    doc.setLineDashPattern([], 0);
    y += 6;
    doc.setTextColor(95, 105, 108);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.text("TERIMA KASIH", center, y, { align: "center" });
    y += 4;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(5.8);
    doc.text(
      receiptMeta.ayce
        ? "Session AYCE telah ditutup. Sampai jumpa kembali!"
        : "Terima kasih telah berkunjung. Sampai jumpa kembali!",
      center,
      y,
      { align: "center", maxWidth: contentWidth }
    );

    doc.save(`Receipt-${safeName || "TRANSAKSI"}-80mm.pdf`);
  }

  function printSalesReport() {
    setPrintTarget("report");
    window.setTimeout(() => window.print(), 50);
  }

  async function downloadPdfReport() {
    if (reportStockLoading) {
      alert("Laporan bahan masih dimuat. Tunggu sampai selesai lalu download PDF.");
      return;
    }

    try {
      const outletName =
        selectedOutlet?.name ||
        selectedOutlet?.code ||
        currentOutlet?.name ||
        "Outlet";

      const outletCode =
        selectedOutlet?.code ||
        currentOutlet?.code ||
        "OUTLET";

      const safeFilePart = (value: string) =>
        String(value || "")
          .trim()
          .replace(/[^a-zA-Z0-9_-]+/g, "-")
          .replace(/^-+|-+$/g, "") || "REPORT";

      const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
        compress: true,
      });

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();

      // ============================================================
      // PREMIUM PDF SYSTEM
      // - compact vertical rhythm
      // - no unnecessary blank pages
      // - every page has the same header/footer system
      // - detailed food-cost analysis
      // - native vector charts (no external chart dependency)
      // ============================================================

      const M = 9;
      const CONTENT_W = pageWidth - M * 2;
      const TOP = 29;
      const BOTTOM = 10;

      const C = {
        dark: [24, 53, 45] as [number, number, number],
        green: [73, 127, 112] as [number, number, number],
        green2: [35, 92, 76] as [number, number, number],
        pale: [239, 246, 243] as [number, number, number],
        pale2: [248, 251, 250] as [number, number, number],
        line: [211, 225, 219] as [number, number, number],
        text: [35, 45, 50] as [number, number, number],
        muted: [100, 116, 139] as [number, number, number],
        white: [255, 255, 255] as [number, number, number],
        good: [29, 112, 80] as [number, number, number],
        warn: [161, 108, 28] as [number, number, number],
        red: [166, 57, 57] as [number, number, number],
        gold: [176, 128, 44] as [number, number, number],
        blue: [66, 103, 151] as [number, number, number],
      };

      const fmtMoney = (value: number) =>
        `Rp ${Math.round(Number(value || 0)).toLocaleString("id-ID")}`;

      const fmtQty = (value: number) =>
        Number(value || 0).toLocaleString("id-ID", {
          maximumFractionDigits: 4,
        });

      const fmtPct = (value: number) =>
        `${Number(value || 0).toFixed(2)}%`;

      const fmtDateTime = (
        value: string | Date | null | undefined
      ) => {
        if (!value) return "-";
        const d = new Date(value);
        if (Number.isNaN(d.getTime())) return "-";
        return d.toLocaleString("id-ID", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });
      };

      const setFill = (c: [number, number, number]) => doc.setFillColor(...c);
      const setDraw = (c: [number, number, number]) => doc.setDrawColor(...c);
      const setText = (c: [number, number, number]) => doc.setTextColor(...c);

      const pageTitle = (
        title: string,
        subtitle = reportDateLabel
      ) => {
        setFill(C.dark);
        doc.roundedRect(M, 6, CONTENT_W, 19, 3, 3, "F");

        setText(C.white);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(14.5);
        doc.text("MGB", M + 5, 14.5);

        doc.setFontSize(6.2);
        doc.text(
          `${outletCode} • ${outletName}`,
          M + 25,
          11.5
        );

        doc.setFont("helvetica", "normal");
        doc.setFontSize(5.7);
        setText([205, 225, 218]);
        doc.text(
          `Periode: ${subtitle}`,
          M + 25,
          17.5
        );

        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.5);
        setText(C.white);
        doc.text(
          title,
          pageWidth - M - 5,
          15,
          { align: "right" }
        );
      };

      const footer = () => {
        const pages = doc.getNumberOfPages();

        for (let page = 1; page <= pages; page += 1) {
          doc.setPage(page);
          setDraw(C.line);
          doc.line(M, pageHeight - 6.5, pageWidth - M, pageHeight - 6.5);

          doc.setFont("helvetica", "normal");
          doc.setFontSize(5.5);
          setText(C.muted);

          doc.text(
            "PT. MITRA GARAM BOGATAMA • MGB POS",
            M,
            pageHeight - 3.1
          );

          doc.text(
            `Halaman ${page} / ${pages}`,
            pageWidth - M,
            pageHeight - 3.1,
            { align: "right" }
          );
        }
      };

      const section = (
        title: string,
        subtitle = "",
        y: number
      ) => {
        const h = subtitle ? 7.5 : 7;

        setFill(C.pale);
        setDraw(C.line);
        doc.roundedRect(
          M,
          y,
          CONTENT_W,
          h,
          2,
          2,
          "FD"
        );

        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.2);
        setText(C.dark);
        doc.text(
          title.toUpperCase(),
          M + 3.5,
          y + 4.8
        );

        if (subtitle) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(5.4);
          setText(C.muted);

          const subtitleMaxW = CONTENT_W * 0.52;
          const subtitleLines = doc.splitTextToSize(
            String(subtitle),
            subtitleMaxW
          );

          // Section bar tetap satu baris secara visual. Jika subtitle terlalu
          // panjang, gunakan baris pertama saja agar tidak keluar margin.
          doc.text(
            subtitleLines[0] || "",
            pageWidth - M - 3.5,
            y + 4.7,
            { align: "right" }
          );
        }

        return y + h + 2.2;
      };

      const table = (
        startY: number,
        head: string[][],
        body: (string | number)[][],
        options: Record<string, any> = {}
      ) => {
        const cols = Math.max(
          head?.[0]?.length || 0,
          ...body.slice(0, 20).map((row) => row.length)
        );

        const dense =
          cols >= 12 ? 4.7 :
          cols >= 10 ? 5.0 :
          cols >= 8 ? 5.3 :
          5.8;

        autoTable(doc, {
          startY,
          head,
          body,
          margin: {
            left: M,
            right: M,
            top: TOP,
            bottom: BOTTOM,
          },
          tableWidth: CONTENT_W,
          theme: "grid",
          styles: {
            font: "helvetica",
            fontSize: dense,
            textColor: C.text,
            cellPadding: cols >= 10 ? 0.9 : 1.15,
            lineColor: C.line,
            lineWidth: 0.18,
            overflow: "linebreak",
            cellWidth: "auto",
            valign: "middle",
            ...(options.styles || {}),
          },
          headStyles: {
            fillColor: C.dark,
            textColor: C.white,
            fontStyle: "bold",
            fontSize: dense,
            cellPadding: cols >= 10 ? 1.15 : 1.35,
            valign: "middle",
            ...(options.headStyles || {}),
          },
          alternateRowStyles: {
            fillColor: C.pale2,
            ...(options.alternateRowStyles || {}),
          },
          // ============================================================
          // HARD FIT: pastikan TOTAL lebar explicit columnStyles tidak
          // pernah melebihi CONTENT_W. Beberapa tabel detail memiliki
          // banyak kolom sehingga jika cellWidth dijumlahkan langsung
          // akan melewati batas kertas A4 landscape.
          //
          // Kita scale proporsional hanya jika memang overflow. Jadi
          // struktur/urutan/isi tabel tetap sama, tetapi seluruh kolom
          // dipaksa masuk ke area cetak.
          // ============================================================
          columnStyles: (() => {
            const source = options.columnStyles || {};
            const entries = Object.entries(source);
            const explicit = entries.filter(([, style]: any) =>
              style && typeof style.cellWidth === "number" && style.cellWidth > 0
            );

            const explicitTotal = explicit.reduce(
              (sum, [, style]: any) => sum + Number(style.cellWidth || 0),
              0
            );

            if (explicitTotal <= CONTENT_W || explicitTotal <= 0) {
              return source;
            }

            const scale = CONTENT_W / explicitTotal;
            const fitted: Record<string, any> = {};

            for (const [key, style] of entries as [string, any][]) {
              if (style && typeof style.cellWidth === "number" && style.cellWidth > 0) {
                fitted[key] = {
                  ...style,
                  cellWidth: Math.max(5, Number(style.cellWidth) * scale),
                };
              } else {
                fitted[key] = style;
              }
            }

            return fitted;
          })(),
          pageBreak: "auto",
          rowPageBreak: "avoid",
          showHead: "everyPage",
          didDrawPage: (data: any) => {
            if (data.pageNumber > 1) {
              pageTitle(
                "LAPORAN POS • LANJUTAN",
                reportDateLabel
              );
            }
          },
        });

        return (doc as any).lastAutoTable?.finalY || startY + 8;
      };

      const ensureSpace = (
        y: number,
        required: number,
        title: string
      ) => {
        if (y + required <= pageHeight - BOTTOM - 2) {
          return y;
        }

        doc.addPage();
        pageTitle(title, reportDateLabel);
        return TOP + 1;
      };

      const card = (
        x: number,
        y: number,
        w: number,
        h: number,
        label: string,
        value: string,
        accent: [number, number, number] = C.green
      ) => {
        setFill(C.pale2);
        setDraw(C.line);
        doc.roundedRect(x, y, w, h, 2.2, 2.2, "FD");

        setFill(accent);
        doc.roundedRect(x, y, 1.8, h, 0.9, 0.9, "F");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(5.2);
        setText(C.muted);
        doc.text(label.toUpperCase(), x + 4, y + 5);

        doc.setFontSize(value.length > 19 ? 7.2 : 8.2);
        setText(C.dark);
        doc.text(value, x + 4, y + 13);
      };

      // Native vector horizontal bar chart.
      const barChart = (
        x: number,
        y: number,
        w: number,
        h: number,
        title: string,
        rows: Array<{ label: string; value: number; color?: [number, number, number] }>,
        moneyMode = true
      ) => {
        const safeRows = rows
          .filter((row) => Number(row.value || 0) > 0)
          .slice(0, 8);

        setFill(C.white);
        setDraw(C.line);
        doc.roundedRect(x, y, w, h, 2.5, 2.5, "FD");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(6.3);
        setText(C.dark);
        doc.text(title.toUpperCase(), x + 4, y + 7);

        if (!safeRows.length) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(5.5);
          setText(C.muted);
          doc.text("Belum ada data chart.", x + 4, y + 17);
          return;
        }

        const max = Math.max(...safeRows.map((row) => Number(row.value || 0)), 1);
        const rowH = Math.min(12, (h - 14) / safeRows.length);
        const labelW = Math.min(46, w * 0.34);
        const chartW = w - labelW - 16;

        safeRows.forEach((row, index) => {
          const yy = y + 12 + index * rowH;
          const ratio = Math.max(0, Math.min(1, Number(row.value || 0) / max));
          const bw = chartW * ratio;

          doc.setFont("helvetica", "bold");
          doc.setFontSize(4.8);
          setText(C.text);

          const label = row.label.length > 22
            ? `${row.label.slice(0, 21)}…`
            : row.label;

          doc.text(label, x + 4, yy + 4);

          setFill(C.pale);
          doc.roundedRect(
            x + labelW,
            yy,
            chartW,
            5.2,
            1.5,
            1.5,
            "F"
          );

          setFill(row.color || C.green);
          doc.roundedRect(
            x + labelW,
            yy,
            Math.max(1.5, bw),
            5.2,
            1.5,
            1.5,
            "F"
          );

          doc.setFont("helvetica", "bold");
          doc.setFontSize(4.6);
          setText(C.dark);
          doc.text(
            moneyMode ? fmtMoney(row.value) : fmtPct(row.value),
            x + w - 4,
            yy + 4,
            { align: "right" }
          );
        });
      };

      const metricBar = (
        x: number,
        y: number,
        w: number,
        label: string,
        value: number,
        max: number,
        suffix = ""
      ) => {
        const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;

        doc.setFont("helvetica", "bold");
        doc.setFontSize(5.1);
        setText(C.text);
        doc.text(label, x, y);

        doc.setFont("helvetica", "bold");
        setText(C.dark);
        doc.text(
          `${fmtPct(value)}${suffix}`,
          x + w,
          y,
          { align: "right" }
        );

        setFill(C.pale);
        doc.roundedRect(x, y + 2.2, w, 3.2, 1, 1, "F");

        setFill(C.green);
        doc.roundedRect(
          x,
          y + 2.2,
          Math.max(1, w * ratio),
          3.2,
          1,
          1,
          "F"
        );
      };

      // ============================================================
      // PAGE 1 — EXECUTIVE SUMMARY
      // ============================================================
      pageTitle(
        "LAPORAN HARIAN POS",
        reportDateLabel
      );

      let y = 31;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(15);
      setText(C.dark);
      doc.text("EXECUTIVE SUMMARY", M, y + 1);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(5.8);
      setText(C.muted);
      doc.text(
        "Ringkasan untuk manajemen: angka utama, arus pembayaran, performa layanan, dan posisi food cost.",
        M,
        y + 6.5
      );

      y += 10;

      const gap = 2.6;
      const cardW = (CONTENT_W - gap * 5) / 6;

      [
        ["GRAND TOTAL", fmtMoney(reportTotal), C.green],
        ["NET SALES", fmtMoney(reportNetSales), C.green2],
        ["TRANSAKSI", String(reportSales.length), C.blue],
        ["PAX", String(reportPax), C.gold],
        ["ITEM QTY", fmtQty(reportItems), C.green],
        ["HPP BAHAN", fmtMoney(reportConsumptionHpp), C.red],
      ].forEach(([label, value, accent], index) => {
        card(
          M + index * (cardW + gap),
          y,
          cardW,
          20,
          String(label),
          String(value),
          accent as [number, number, number]
        );
      });

      y += 24;

      y = section(
        "ALUR NILAI PENJUALAN",
        "Cara sederhana membaca angka dari penjualan kotor sampai Grand Total",
        y
      );

      y = table(
        y,
        [["KOMPONEN", "NOMINAL", "ARTI SEDERHANA"]],
        [
          ["Gross Item Sales", fmtMoney(reportGrossItemSales), "Nilai item/menu sebelum pengurang."],
          ["Discount", fmtMoney(reportDiscount), "Potongan yang diberikan kepada customer."],
          ["Net Sales", fmtMoney(reportNetSales), "Penjualan setelah discount."],
          ["Service Charge 5%", fmtMoney(reportService), "Service charge berdasarkan taxable."],
          ["PPN 10%", fmtMoney(reportPpn), "PPN sesuai perhitungan POS."],
          ["Grand Total", fmtMoney(reportTotal), "Jumlah akhir yang harus dibayar customer."],
        ],
        {
          columnStyles: {
            0: { cellWidth: 48 },
            1: { cellWidth: 48, halign: "right" },
            2: { cellWidth: 100 },
          },
        }
      );

      y += 4;

      y = ensureSpace(y, 58, "PEMBAYARAN & OPERASIONAL");

      y = section(
        "PEMBAYARAN & REKONSILIASI",
        "Balance Rp 0 berarti pembayaran sesuai Grand Total",
        y
      );

      const paymentSubtotal = roundMoney(
        reportCash + reportTransfer + reportQris
      );
      const balance = roundMoney(
        reportTotal - paymentSubtotal
      );
      const balanceStatus =
        Math.abs(balance) < 0.01
          ? "MATCH"
          : balance > 0
          ? "BELUM TERBAYAR"
          : "LEBIH BAYAR / CEK";

      y = table(
        y,
        [["METODE", "NOMINAL", "% DARI TOTAL"]],
        [
          ["Cash", fmtMoney(reportCash), fmtPct(reportTotal ? reportCash / reportTotal * 100 : 0)],
          ["Transfer", fmtMoney(reportTransfer), fmtPct(reportTotal ? reportTransfer / reportTotal * 100 : 0)],
          ["QRIS", fmtMoney(reportQris), fmtPct(reportTotal ? reportQris / reportTotal * 100 : 0)],
          ["Subtotal Pembayaran", fmtMoney(paymentSubtotal), "100.00%*"],
          ["Balance", fmtMoney(balance), balanceStatus],
        ],
        {
          columnStyles: {
            0: { cellWidth: 70 },
            1: { cellWidth: 70, halign: "right" },
            2: { cellWidth: 55, halign: "right" },
          },
        }
      );

      // ============================================================
      // PAGE 2 — SALES & STAFF
      // ============================================================
      doc.addPage();
      pageTitle(
        "SALES • STAFF • PACKAGE",
        reportDateLabel
      );

      y = TOP + 1;

      y = section(
        "PERFORMA TRANSAKSI",
        "AYCE vs Regular dan rata-rata transaksi",
        y
      );

      const ayceSales = reportSales.filter((sale) => sale.ayce);
      const regularSales = reportSales.filter((sale) => !sale.ayce);

      y = table(
        y,
        [["TIPE", "TRANSAKSI", "PAX", "AVG / TX", "AVG / PAX", "GRAND TOTAL"]],
        [
          [
            "AYCE",
            ayceSales.length,
            ayceSales.reduce((n, s) => n + Number(s.pax || 0), 0),
            fmtMoney(ayceSales.length ? ayceSales.reduce((n, s) => n + Number(s.total || 0), 0) / ayceSales.length : 0),
            fmtMoney(ayceSales.reduce((n, s) => n + Number(s.pax || 0), 0) > 0 ? ayceSales.reduce((n, s) => n + Number(s.total || 0), 0) / ayceSales.reduce((n, s) => n + Number(s.pax || 0), 0) : 0),
            fmtMoney(ayceSales.reduce((n, s) => n + Number(s.total || 0), 0)),
          ],
          [
            "REGULAR",
            regularSales.length,
            regularSales.reduce((n, s) => n + Number(s.pax || 0), 0),
            fmtMoney(regularSales.length ? regularSales.reduce((n, s) => n + Number(s.total || 0), 0) / regularSales.length : 0),
            fmtMoney(regularSales.reduce((n, s) => n + Number(s.pax || 0), 0) > 0 ? regularSales.reduce((n, s) => n + Number(s.total || 0), 0) / regularSales.reduce((n, s) => n + Number(s.pax || 0), 0) : 0),
            fmtMoney(regularSales.reduce((n, s) => n + Number(s.total || 0), 0)),
          ],
          [
            "TOTAL",
            reportSales.length,
            reportPax,
            fmtMoney(reportSales.length ? reportTotal / reportSales.length : 0),
            fmtMoney(reportAvgPerPax),
            fmtMoney(reportTotal),
          ],
        ],
        {
          columnStyles: {
            0: { cellWidth: 45 },
            1: { cellWidth: 30, halign: "center" },
            2: { cellWidth: 30, halign: "center" },
            3: { cellWidth: 48, halign: "right" },
            4: { cellWidth: 48, halign: "right" },
            5: { cellWidth: 55, halign: "right" },
          },
        }
      );

      y += 4;

      y = section(
        "REKAP STAFF",
        "Staff transaksi = staff yang dicatat saat checkout, bukan sekadar akun login",
        y
      );

      y = table(
        y,
        [["STAFF", "TRANSAKSI", "QTY ITEM", "OMZET", "AVG / TX"]],
        reportStaffSummary.length
          ? reportStaffSummary.map((staff) => [
              staff.staff,
              staff.transactions,
              fmtQty(staff.items),
              fmtMoney(staff.total),
              fmtMoney(staff.transactions ? staff.total / staff.transactions : 0),
            ])
          : [["Belum ada staff tercatat", 0, "0", fmtMoney(0), fmtMoney(0)]],
        {
          columnStyles: {
            0: { cellWidth: 85 },
            1: { cellWidth: 35, halign: "center" },
            2: { cellWidth: 40, halign: "right" },
            3: { cellWidth: 55, halign: "right" },
            4: { cellWidth: 55, halign: "right" },
          },
        }
      );

      y += 4;
      y = ensureSpace(y, 62, "SALES • STAFF • PACKAGE");

      y = section(
        "PAKET & PRODUK YANG KELUAR",
        "Ringkasan paket dan item yang paling banyak tercatat",
        y
      );

      const packageRows = reportPackageSummary.length
        ? reportPackageSummary.map((item) => [
            item.name,
            item.qty,
            item.pax,
            fmtMoney(item.value),
            fmtPct(reportTotal ? item.value / reportTotal * 100 : 0),
          ])
        : [["Tidak ada paket tercatat", 0, 0, fmtMoney(0), "0.00%"]];

      y = table(
        y,
        [["PAKET", "TX", "PAX", "NILAI PAKET", "SHARE TOTAL"]],
        packageRows,
        {
          columnStyles: {
            0: { cellWidth: 90 },
            1: { cellWidth: 28, halign: "center" },
            2: { cellWidth: 30, halign: "center" },
            3: { cellWidth: 55, halign: "right" },
            4: { cellWidth: 45, halign: "right" },
          },
        }
      );

      y += 4;

      const topItems = reportItemSummary.slice(0, 7);
      barChart(
        M,
        y,
        CONTENT_W,
        Math.max(50, 17 + topItems.length * 8),
        "TOP ITEM BERDASARKAN QTY",
        topItems.map((item) => ({
          label: item.name,
          value: item.qty,
          color: C.green,
        })),
        false
      );

      // ============================================================
      // PAGE 3 — FOOD COST DETAIL + CHART
      // ============================================================
      doc.addPage();
      pageTitle(
        "FOOD COST • HPP DETAIL",
        reportDateLabel
      );

      y = TOP + 1;

      y = section(
        "FOOD COST EXECUTIVE",
        "HPP aktual bahan dari StockCard POS_OUT dibandingkan dengan Net Sales",
        y
      );

      const foodGap = roundMoney(
        reportNetSales - reportConsumptionHpp
      );

      const foodCostCards = [
        ["NET SALES", fmtMoney(reportNetSales), C.green],
        ["HPP BAHAN", fmtMoney(reportConsumptionHpp), C.red],
        ["FOOD COST", fmtPct(reportFoodCostRatio), C.gold],
        ["HPP / PAX", fmtMoney(reportPax > 0 ? reportConsumptionHpp / reportPax : 0), C.blue],
        ["HPP DAGING", fmtMoney(reportMeatHpp), C.red],
        ["MEAT SHARE", fmtPct(reportConsumptionHpp > 0 ? reportMeatHpp / reportConsumptionHpp * 100 : 0), C.gold],
      ];

      foodCostCards.forEach(([label, value, accent], index) => {
        card(
          M + index * (cardW + gap),
          y,
          cardW,
          20,
          String(label),
          String(value),
          accent as [number, number, number]
        );
      });

      y += 24;

      // Two visual panels: total food cost and composition.
      const chartH = 56;
      barChart(
        M,
        y,
        CONTENT_W * 0.48 - 2,
        chartH,
        "HPP PER KATEGORI",
        reportCategorySummary.map((item) => ({
          label: item.category,
          value: item.hpp,
          color:
            item.category === "PORK" || item.category === "BEEF" || item.category === "CHICKEN"
              ? C.red
              : C.green,
        })),
        true
      );

      const compositionRows = reportCategorySummary
        .filter((item) => item.hpp > 0)
        .slice(0, 8);

      const cx = M + CONTENT_W * 0.48 + 2;
      const cw = CONTENT_W * 0.52 - 2;

      setFill(C.white);
      setDraw(C.line);
      doc.roundedRect(cx, y, cw, chartH, 2.5, 2.5, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(6.3);
      setText(C.dark);
      doc.text("KOMPOSISI FOOD COST", cx + 4, y + 7);

      const totalCatHpp = compositionRows.reduce(
        (sum, item) => sum + Number(item.hpp || 0),
        0
      );

      const palette = [
        C.green,
        C.red,
        C.gold,
        C.blue,
        C.green2,
        [110, 92, 137] as [number, number, number],
        [95, 122, 105] as [number, number, number],
        [130, 103, 72] as [number, number, number],
      ];

      // Donut-like vector chart.
      const centerX = cx + 28;
      const centerY = y + 32;
      const radius = 17;
      const inner = 9;

      if (totalCatHpp > 0) {
        let startAngle = -Math.PI / 2;

        compositionRows.forEach((item, index) => {
          const share = Number(item.hpp || 0) / totalCatHpp;
          const endAngle = startAngle + share * Math.PI * 2;
          const color = palette[index % palette.length];

          // Approximate donut segment with radial polygons.
          const points: [number, number][] = [
            [centerX, centerY],
          ];

          const steps = Math.max(3, Math.ceil(Math.abs(endAngle - startAngle) / (Math.PI / 18)));

          for (let step = 0; step <= steps; step += 1) {
            const a = startAngle + (endAngle - startAngle) * (step / steps);
            points.push([
              centerX + Math.cos(a) * radius,
              centerY + Math.sin(a) * radius,
            ]);
          }

          setFill(color);
          for (let p = 1; p < points.length - 1; p += 1) {
            doc.triangle(
              points[0][0], points[0][1],
              points[p][0], points[p][1],
              points[p + 1][0], points[p + 1][1],
              "F"
            );
          }

          startAngle = endAngle;
        });

        setFill(C.white);
        doc.circle(centerX, centerY, inner, "F");
      } else {
        setFill(C.pale);
        doc.circle(centerX, centerY, radius, "F");
      }

      compositionRows.forEach((item, index) => {
        const yy = y + 14 + index * 5.1;
        const share = totalCatHpp > 0
          ? item.hpp / totalCatHpp * 100
          : 0;

        setFill(palette[index % palette.length]);
        doc.rect(cx + 52, yy - 3.1, 2.8, 2.8, "F");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(4.8);
        setText(C.text);
        doc.text(
          item.category.length > 17
            ? `${item.category.slice(0, 16)}…`
            : item.category,
          cx + 57,
          yy
        );

        doc.text(
          `${fmtMoney(item.hpp)} • ${fmtPct(share)}`,
          cx + cw - 4,
          yy,
          { align: "right" }
        );
      });

      y += chartH + 4;

      y = section(
        "FOOD COST PER KATEGORI",
        reportCategoryComparisonAvailable
          ? "Ratio = HPP kategori ÷ Net Sales. Trend memakai percentage point terhadap H-1."
          : "Ratio = HPP kategori ÷ Net Sales. Tidak ada pembanding H-1 untuk periode ALL.",
        y
      );

      y = table(
        y,
        [["KATEGORI", "QTY", "HPP", "SHARE HPP", "FOOD COST", "H-1", "DELTA", "TREND"]],
        reportCategorySummary.length
          ? reportCategorySummary.map((item) => [
              item.category,
              fmtQty(item.qty),
              fmtMoney(item.hpp),
              fmtPct(reportConsumptionHpp ? item.hpp / reportConsumptionHpp * 100 : 0),
              fmtPct(item.ratio),
              reportCategoryComparisonAvailable ? fmtPct(item.previousRatio) : "-",
              reportCategoryComparisonAvailable ? `${item.deltaRatio >= 0 ? "+" : ""}${item.deltaRatio.toFixed(2)} pp` : "-",
              reportCategoryComparisonAvailable
                ? item.deltaRatio > 0.005
                  ? "NAIK"
                  : item.deltaRatio < -0.005
                  ? "TURUN"
                  : "STABIL"
                : "-",
            ])
          : [["Tidak ada data", "0", fmtMoney(0), "0.00%", "0.00%", "-", "-", "-"]],
        {
          columnStyles: {
            0: { cellWidth: 45 },
            1: { cellWidth: 28, halign: "right" },
            2: { cellWidth: 43, halign: "right" },
            3: { cellWidth: 43, halign: "right" },
            4: { cellWidth: 42, halign: "right" },
            5: { cellWidth: 35, halign: "right" },
            6: { cellWidth: 35, halign: "right" },
            7: { cellWidth: 32, halign: "center" },
          },
        }
      );

      y += 4;
      y = ensureSpace(y, 48, "FOOD COST • HPP DETAIL");

      y = section(
        "INTERPRETASI UNTUK ORANG AWAM",
        "Cara membaca food cost tanpa harus memahami akuntansi restoran",
        y
      );

      const interpretation = [
        [
          "Food Cost",
          `${fmtPct(reportFoodCostRatio)} dari Net Sales`,
          reportFoodCostRatio > 0
            ? "Semakin tinggi angka ini, semakin besar bagian penjualan yang terserap untuk bahan."
            : "Belum ada HPP bahan tercatat pada periode ini.",
        ],
        [
          "HPP Daging",
          fmtMoney(reportMeatHpp),
          "Menunjukkan berapa rupiah nilai pemakaian bahan yang teridentifikasi sebagai protein/daging.",
        ],
        [
          "HPP / Pax",
          fmtMoney(reportPax > 0 ? reportConsumptionHpp / reportPax : 0),
          "Rata-rata nilai bahan yang terpakai untuk setiap customer/pax pada periode laporan.",
        ],
        [
          "Gross Profit Bahan*",
          fmtMoney(foodGap),
          "Net Sales dikurangi HPP bahan. Ini bukan laba bersih karena belum memperhitungkan gaji, sewa, utilitas, dan biaya lain.",
        ],
      ];

      y = table(
        y,
        [["INDIKATOR", "HASIL", "PENJELASAN SEDERHANA"]],
        interpretation,
        {
          columnStyles: {
            0: { cellWidth: 48 },
            1: { cellWidth: 52, halign: "right" },
            2: { cellWidth: 140 },
          },
        }
      );

      // ============================================================
      // PAGE 4 — FOOD COST ITEM DETAIL / STOCK CARD
      // ============================================================
      doc.addPage();
      pageTitle(
        "FOOD COST • ITEM DETAIL",
        reportDateLabel
      );

      y = TOP + 1;

      y = section(
        "DETAIL PEMAKAIAN BAHAN",
        "Level bahan: stock awal → pemakaian → stock akhir → base unit → HPP",
        y
      );

      const detailRows = reportStockSummary.length
        ? reportStockSummary.map((item) => [
            item.code,
            item.name,
            reportMaterialCategory(item.name, item.code),
            item.unit,
            fmtQty(item.startStock),
            fmtQty(item.qty),
            fmtQty(item.endStock),
            item.baseUnit,
            `${fmtQty(item.conversionRate)}x`,
            fmtMoney(item.qty > 0 ? item.hpp / item.qty : 0),
            fmtMoney(item.hpp),
            fmtPct(reportConsumptionHpp ? item.hpp / reportConsumptionHpp * 100 : 0),
          ])
        : [[
            "-", "Tidak ada pemakaian", "-", "-", "0", "0", "0",
            "-", "-", fmtMoney(0), fmtMoney(0), "0.00%",
          ]];

      y = table(
        y,
        [[
          "KODE",
          "BAHAN",
          "KATEGORI",
          "UNIT",
          "AWAL",
          "PAKAI",
          "AKHIR",
          "BASE UNIT",
          "KONV.",
          "HPP/UNIT",
          "TOTAL HPP",
          "SHARE HPP",
        ]],
        detailRows,
        {
          styles: {
            fontSize: 4.45,
            cellPadding: 0.82,
          },
          headStyles: {
            fontSize: 4.45,
            cellPadding: 1.05,
          },
          columnStyles: {
            0: { cellWidth: 25 },
            1: { cellWidth: 48 },
            2: { cellWidth: 32 },
            3: { cellWidth: 22 },
            4: { cellWidth: 27, halign: "right" },
            5: { cellWidth: 27, halign: "right" },
            6: { cellWidth: 27, halign: "right" },
            7: { cellWidth: 30 },
            8: { cellWidth: 24, halign: "right" },
            9: { cellWidth: 42, halign: "right" },
            10: { cellWidth: 46, halign: "right" },
            11: { cellWidth: 35, halign: "right" },
          },
        }
      );

      y += 4;

      y = ensureSpace(y, 58, "FOOD COST • ITEM DETAIL");

      y = section(
        "TOP COST DRIVER",
        "Bahan dengan kontribusi HPP terbesar perlu menjadi fokus kontrol pembelian, waste, dan portioning",
        y
      );

      const topCost = reportStockSummary.slice(0, 6);

      y = table(
        y,
        [["RANK", "BAHAN", "KATEGORI", "TOTAL HPP", "SHARE", "HPP / UNIT", "PEMAKAIAN"]],
        topCost.length
          ? topCost.map((item, index) => [
              index + 1,
              item.name,
              reportMaterialCategory(item.name, item.code),
              fmtMoney(item.hpp),
              fmtPct(reportConsumptionHpp ? item.hpp / reportConsumptionHpp * 100 : 0),
              fmtMoney(item.qty > 0 ? item.hpp / item.qty : 0),
              fmtQty(item.qty),
            ])
          : [["-", "Belum ada data", "-", fmtMoney(0), "0.00%", fmtMoney(0), "0"]],
        {
          columnStyles: {
            0: { cellWidth: 22, halign: "center" },
            1: { cellWidth: 72 },
            2: { cellWidth: 45 },
            3: { cellWidth: 52, halign: "right" },
            4: { cellWidth: 40, halign: "right" },
            5: { cellWidth: 50, halign: "right" },
            6: { cellWidth: 40, halign: "right" },
          },
        }
      );

      y += 4;

      barChart(
        M,
        y,
        CONTENT_W,
        Math.max(52, 18 + topCost.length * 7.5),
        "TOP 6 COST DRIVER",
        topCost.map((item) => ({
          label: item.name,
          value: item.hpp,
          color: reportIsMeat(item.name, item.code) ? C.red : C.green,
        })),
        true
      );

      // ============================================================
      // PAGE 5 — TRANSACTIONS + CONTROL + SIGN-OFF
      // ============================================================
      doc.addPage();
      pageTitle(
        "DETAIL TRANSAKSI • CONTROL",
        reportDateLabel
      );

      y = TOP + 1;

      y = section(
        "DETAIL TRANSAKSI",
        "Satu baris = satu transaksi; staff dan metode pembayaran tetap terlihat untuk audit",
        y
      );

      const txRows = reportSales.map((sale) => [
        sale.number,
        fmtDateTime(sale.saleDate),
        sale.ayce ? "AYCE" : "REG",
        sale.tableName || "-",
        String(sale.pax || 0),
        sale.staffName || sale.cashierName || "-",
        sale.paymentMethod || "-",
        fmtMoney(sale.discount || 0),
        fmtMoney(sale.serviceCharge || 0),
        fmtMoney(sale.ppn || 0),
        fmtMoney(sale.total || 0),
      ]);

      y = table(
        y,
        [[
          "TRANSAKSI",
          "WAKTU",
          "TIPE",
          "MEJA",
          "PAX",
          "STAFF",
          "PAYMENT",
          "DISKON",
          "SERVICE",
          "PPN",
          "TOTAL",
        ]],
        txRows.length
          ? txRows
          : [["-", "-", "-", "-", "0", "-", "-", fmtMoney(0), fmtMoney(0), fmtMoney(0), fmtMoney(0)]],
        {
          styles: {
            fontSize: 4.55,
            cellPadding: 0.9,
          },
          headStyles: {
            fontSize: 4.55,
            cellPadding: 1.1,
          },
          columnStyles: {
            0: { cellWidth: 29 },
            1: { cellWidth: 30 },
            2: { cellWidth: 22, halign: "center" },
            3: { cellWidth: 23 },
            4: { cellWidth: 17, halign: "center" },
            5: { cellWidth: 43 },
            6: { cellWidth: 28 },
            7: { cellWidth: 29, halign: "right" },
            8: { cellWidth: 31, halign: "right" },
            9: { cellWidth: 29, halign: "right" },
            10: { cellWidth: 39, halign: "right" },
          },
        }
      );

      y += 4;

      y = ensureSpace(y, 72, "DETAIL TRANSAKSI • CONTROL");

      y = section(
        "KONTROL AKHIR",
        "Pemeriksaan cepat sebelum laporan diserahkan ke manajemen",
        y
      );

      const grossByItems =
        reportSales.reduce(
          (sum, sale) =>
            sum +
            (sale.items || []).reduce(
              (n, item) => n + Number(item.subtotal || 0),
              0
            ),
          0
        );

      const expectedTotal =
        reportNetSales +
        reportService +
        reportPpn;

      const salesGap =
        reportGrossItemSales - grossByItems;

      const totalGap =
        reportTotal - expectedTotal;

      const paymentGap =
        reportPaid - reportTotal;

      const status = (value: number) =>
        Math.abs(value) < 0.01 ? "MATCH" : "PERLU CEK";

      y = table(
        y,
        [["KONTROL", "SISTEM", "PEMBANDING", "SELISIH", "STATUS"]],
        [
          [
            "Gross Item Sales",
            fmtMoney(reportGrossItemSales),
            fmtMoney(grossByItems),
            fmtMoney(salesGap),
            status(salesGap),
          ],
          [
            "Grand Total",
            fmtMoney(reportTotal),
            fmtMoney(expectedTotal),
            fmtMoney(totalGap),
            status(totalGap),
          ],
          [
            "Pembayaran",
            fmtMoney(reportPaid),
            fmtMoney(reportTotal),
            fmtMoney(paymentGap),
            paymentGap >= -0.01 ? "MATCH" : "PERLU CEK",
          ],
          [
            "Food Cost",
            fmtMoney(reportConsumptionHpp),
            fmtPct(reportFoodCostRatio),
            "-",
            reportNetSales > 0 ? "OK" : "PERLU CEK",
          ],
          [
            "Pemakaian Bahan",
            fmtQty(reportConsumptionQty),
            `${reportStockUsage.length} baris`,
            "-",
            reportStockUsage.length || reportSales.length === 0 ? "OK" : "PERLU CEK",
          ],
        ],
        {
          columnStyles: {
            0: { cellWidth: 65 },
            1: { cellWidth: 55, halign: "right" },
            2: { cellWidth: 60, halign: "right" },
            3: { cellWidth: 45, halign: "right" },
            4: { cellWidth: 35, halign: "center" },
          },
        }
      );

      y += 4;

      y = section(
        "KESIMPULAN MANAJEMEN",
        "Ringkasan yang bisa dibaca tanpa harus membuka detail tabel",
        y
      );

      const conclusions = [
        [
          "1",
          "Penjualan",
          `${reportSales.length} transaksi menghasilkan ${fmtMoney(reportTotal)} dengan ${reportPax} pax.`,
        ],
        [
          "2",
          "Food Cost",
          `HPP bahan ${fmtMoney(reportConsumptionHpp)} atau ${fmtPct(reportFoodCostRatio)} dari Net Sales.`,
        ],
        [
          "3",
          "Cost Driver",
          topCost.length
            ? `${topCost[0].name} adalah cost driver terbesar dengan HPP ${fmtMoney(topCost[0].hpp)}.`
            : "Belum ada cost driver karena belum ada pemakaian bahan.",
        ],
        [
          "4",
          "Staff",
          reportStaffSummary.length
            ? `${reportStaffSummary[0].staff} memiliki omzet tertinggi sebesar ${fmtMoney(reportStaffSummary[0].total)}.`
            : "Belum ada data staff transaksi.",
        ],
        [
          "5",
          "Rekonsiliasi",
          `Status pembayaran: ${balanceStatus}. Selisih pembayaran ${fmtMoney(Math.abs(balance))}.`,
        ],
      ];

      y = table(
        y,
        [["NO", "AREA", "KESIMPULAN"]],
        conclusions,
        {
          columnStyles: {
            0: { cellWidth: 20, halign: "center" },
            1: { cellWidth: 45 },
            2: { cellWidth: 170 },
          },
        }
      );

      y += 5;
      y = ensureSpace(y, 38, "DETAIL TRANSAKSI • CONTROL");

      setFill(C.pale2);
      setDraw(C.line);
      doc.roundedRect(M, y, CONTENT_W, 29, 2.5, 2.5, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(6);
      setText(C.dark);
      doc.text("OTORISASI / PEMERIKSAAN", M + 4, y + 7);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(5.2);
      setText(C.muted);
      doc.text(
        "Laporan ini digunakan sebagai bahan kontrol operasional. HPP bahan adalah nilai pemakaian StockCard POS_OUT dan bukan laba bersih.",
        M + 4,
        y + 12
      );

      const sigY = y + 20;
      const sigW = (CONTENT_W - 18) / 3;

      [
        ["DIBUAT OLEH", "Staff / Kasir"],
        ["DIPERIKSA OLEH", "Supervisor / Manager"],
        ["DISETUJUI OLEH", "Management"],
      ].forEach(([label, roleName], index) => {
        const sx = M + index * (sigW + 9);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(5);
        setText(C.muted);
        doc.text(String(label), sx, sigY);

        setDraw(C.line);
        doc.line(sx, sigY + 6, sx + sigW, sigY + 6);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(4.8);
        setText(C.muted);
        doc.text(String(roleName), sx, sigY + 10);
      });

      // Apply footer after all pages have been generated so page count is final.
      footer();

      const periodPart =
        reportRange === "ALL"
          ? "ALL"
          : reportDate;

      const filename =
        `MGB_POS_DAILY_REPORT_${safeFilePart(outletCode)}_${safeFilePart(periodPart)}_PREMIUM.pdf`;

      doc.save(filename);
    } catch (error: any) {
      console.error("DOWNLOAD POS PDF ERROR:", error);
      alert(
        error?.message ||
          "Gagal membuat PDF laporan POS."
      );
    }
  }

  const filteredSales =
    useMemo(() => {
      const q =
        normalize(historySearch);

      return sales.filter(
        (sale) => {
          if (!q) return true;

          return normalize(
            `${sale.number} ${
              sale.customerName ||
              ""
            } ${
              sale.paymentMethod
            } ${sale.tableName || ""} ${
              sale.cashierName || sale.staffName || ""
            } ${sale.packageName || ""} ${sale.packageKey || ""}`
          ).includes(q);
        }
      );
    }, [sales, historySearch]);

  const reportSales = useMemo(() => {
    if (reportRange === "ALL") return sales;

    return sales.filter((sale) => {
      const date = new Date(sale.saleDate);
      const saleKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      return saleKey === reportDate;
    });
  }, [sales, reportRange, reportDate]);

  async function fetchReportStockByDate(date: string) {
    const response = await fetch(
      `/api/outlet/pos?outletId=${encodeURIComponent(String(outletId))}&date=${encodeURIComponent(date)}`,
      { cache: "no-store" }
    );

    const json = await response.json().catch(() => ({}));

    if (!response.ok || !json.success) {
      throw new Error(json.message || "Gagal mengambil pemakaian bahan POS");
    }

    return Array.isArray(json.data) ? (json.data as PosStockUsage[]) : [];
  }

  function getPreviousReportDate(date: string) {
    const current = new Date(`${date}T00:00:00`);
    if (Number.isNaN(current.getTime())) return "";
    current.setDate(current.getDate() - 1);
    return `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, "0")}-${String(current.getDate()).padStart(2, "0")}`;
  }

  async function loadDailyReportStock() {
    if (!outletId) {
      setReportStockUsage([]);
      setReportPreviousStockUsage([]);
      setReportStockError("");
      return;
    }

    try {
      setReportStockLoading(true);
      setReportStockError("");

      if (reportRange === "TODAY") {
        const [currentRows, previousRows] = await Promise.all([
          fetchReportStockByDate(reportDate),
          fetchReportStockByDate(getPreviousReportDate(reportDate)),
        ]);
        setReportStockUsage(currentRows);
        setReportPreviousStockUsage(previousRows);
      } else {
        const uniqueDates = Array.from(new Set(
          sales.map((sale) => {
            const d = new Date(sale.saleDate);
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
          }).filter(Boolean)
        ));

        const chunks = await Promise.all(uniqueDates.map((date) => fetchReportStockByDate(date)));
        const merged = new Map<number, PosStockUsage>();
        for (const rows of chunks) {
          for (const row of rows) merged.set(Number(row.id), row);
        }
        setReportStockUsage(Array.from(merged.values()).sort((a, b) => new Date(a.trxDate).getTime() - new Date(b.trxDate).getTime()));
        setReportPreviousStockUsage([]);
      }
    } catch (error: any) {
      console.error("LOAD DAILY POS STOCK REPORT ERROR:", error);
      setReportStockUsage([]);
      setReportPreviousStockUsage([]);
      setReportStockError(error?.message || "Gagal mengambil pemakaian bahan POS");
    } finally {
      setReportStockLoading(false);
    }
  }

  useEffect(() => {
    if (!reportOpen) return;
    void loadDailyReportStock();
  }, [reportOpen, reportDate, reportRange, outletId]);

  const reportTotal = useMemo(
    () => roundMoney(reportSales.reduce((sum, sale) => sum + Number(sale.total || 0), 0)),
    [reportSales]
  );
  const reportPaid = useMemo(
    () => roundMoney(reportSales.reduce((sum, sale) => sum + Number(sale.paidAmount || 0), 0)),
    [reportSales]
  );
  const reportCash = useMemo(
    () => roundMoney(reportSales.filter((sale) => sale.paymentMethod === "CASH").reduce((sum, sale) => sum + Number(sale.total || 0), 0)),
    [reportSales]
  );
  const reportQris = useMemo(
    () => roundMoney(reportSales.filter((sale) => sale.paymentMethod === "QRIS").reduce((sum, sale) => sum + Number(sale.total || 0), 0)),
    [reportSales]
  );
  const reportTransfer = useMemo(
    () => roundMoney(reportSales.filter((sale) => sale.paymentMethod === "TRANSFER").reduce((sum, sale) => sum + Number(sale.total || 0), 0)),
    [reportSales]
  );
  const reportItems = useMemo(
    () => reportSales.reduce((sum, sale) => sum + (sale.items || []).reduce((itemSum, item) => itemSum + Number(item.qty || 0), 0), 0),
    [reportSales]
  );

  // Rekap item terjual lintas transaksi.
  // AYCE item tetap dihitung sebagai item/qty terjual, walaupun unitPrice = 0.
  const reportItemSummary = useMemo(() => {
    const map = new Map<string, {
      name: string;
      qty: number;
      salesValue: number;
      transactions: number;
      ayceQty: number;
      paidQty: number;
    }>();

    for (const sale of reportSales) {
      for (const item of sale.items || []) {
        const name = item.menu?.name || item.barang?.name || `Item #${item.id}`;
        const key = name.trim().toLowerCase();
        const qty = Number(item.qty || 0);
        const value = Number(item.subtotal || (item.unitPrice || 0) * qty || 0);
        const existing = map.get(key);

        if (existing) {
          existing.qty += qty;
          existing.salesValue += value;
          existing.transactions += 1;
          if (sale.ayce) existing.ayceQty += qty;
          else existing.paidQty += qty;
        } else {
          map.set(key, {
            name,
            qty,
            salesValue: value,
            transactions: 1,
            ayceQty: sale.ayce ? qty : 0,
            paidQty: sale.ayce ? 0 : qty,
          });
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => b.qty - a.qty || b.salesValue - a.salesValue || a.name.localeCompare(b.name));
  }, [reportSales]);

  const reportGrossItemSales = useMemo(
    () => roundMoney(reportItemSummary.reduce((sum, item) => sum + item.salesValue, 0)),
    [reportItemSummary]
  );
  const reportDiscount = useMemo(
    () => roundMoney(reportSales.reduce((sum, sale) => sum + Number(sale.discount || 0), 0)),
    [reportSales]
  );
  const reportService = useMemo(
    () => roundMoney(reportSales.reduce((sum, sale) => sum + Number(sale.serviceCharge || 0), 0)),
    [reportSales]
  );
  const reportPpn = useMemo(
    () => roundMoney(reportSales.reduce((sum, sale) => sum + Number(sale.ppn || 0), 0)),
    [reportSales]
  );
  const reportAyceTransactions = useMemo(
    () => reportSales.filter((sale) => sale.ayce).length,
    [reportSales]
  );
  const reportPax = useMemo(
    () => reportSales.reduce((sum, sale) => sum + Number(sale.pax || 0), 0),
    [reportSales]
  );
  const reportRegularTransactions = useMemo(
    () => reportSales.filter((sale) => !sale.ayce).length,
    [reportSales]
  );
  const reportStockSummary = useMemo(() => {
    const map = new Map<number, {
      barangId: number;
      code: string;
      name: string;
      unit: string;
      baseUnit: string;
      conversionRate: number;
      startStock: number;
      qty: number;
      endStock: number;
      hpp: number;
    }>();

    for (const row of [...reportStockUsage].sort(
      (a, b) => new Date(a.trxDate).getTime() - new Date(b.trxDate).getTime()
    )) {
      if (!row.barang) continue;

      const key = Number(row.barang.id);
      const qty = Number(row.qtyOut || 0);
      const hpp = Number(
        row.totalValue || qty * Number(row.unitPrice || 0)
      );
      const balance = Number(row.balance || 0);
      const conversionRate = Number(row.barang.conversionRate || 1);

      const existing = map.get(key);

      if (existing) {
        existing.qty += qty;
        existing.hpp += hpp;
        existing.endStock = balance;
        if (!existing.conversionRate && conversionRate) {
          existing.conversionRate = conversionRate;
        }
      } else {
        map.set(key, {
          barangId: key,
          code: row.barang.code,
          name: row.barang.name,
          unit: row.barang.unit || row.barang.baseUnit || "-",
          baseUnit: row.barang.baseUnit || row.barang.unit || "-",
          conversionRate,
          startStock: balance + qty,
          qty,
          endStock: balance,
          hpp,
        });
      }
    }

    return Array.from(map.values()).sort(
      (a, b) =>
        b.hpp - a.hpp ||
        b.qty - a.qty ||
        a.name.localeCompare(b.name)
    );
  }, [reportStockUsage]);
  const reportIsMeat = (name: string, code = "") => {
    const text = normalize(`${name} ${code}`);
    return /pork|babi|samgyeop|samgyeopsal|galbi|daging|beef|sapi|sirloin|tenderloin|brisket|chicken|ayam|chikin|drumstick|thigh|breast|paha|dada/.test(text);
  };

  const reportMaterialCategory = (name: string, code = "") => {
    const text = normalize(`${name} ${code}`);
    if (/pork|babi|samgyeop|samgyeopsal|galbi/.test(text)) return "PORK";
    if (/beef|sapi|sirloin|tenderloin|brisket/.test(text)) return "BEEF";
    if (/chicken|ayam|chikin|drumstick|thigh|breast|paha|dada/.test(text)) return "CHICKEN";
    if (/seafood|udang|shrimp|cumi|squid|fish|ikan|salmon|tuna/.test(text)) return "SEAFOOD";
    if (/rice|beras|nasi|mie|noodle|tepung|flour|pasta/.test(text)) return "CARB";
    if (/sayur|vegetable|lettuce|selada|sawi|kol|kubis|wortel|carrot|jamur|mushroom/.test(text)) return "VEGETABLE";
    if (/sauce|saus|gochujang|soy|kecap|mayonnaise|mayo|seasoning|bumbu|garam|gula|sugar|oil|minyak/.test(text)) return "SAUCE & SEASONING";
    if (/drink|coffee|tea|minum|sirup|syrup/.test(text)) return "BEVERAGE";
    return "OTHER";
  };

  const reportMeatStockSummary = useMemo(
    () => reportStockSummary.filter((item) => reportIsMeat(item.name, item.code)),
    [reportStockSummary]
  );

  const reportNetSales = useMemo(
    () => roundMoney(
      reportSales.reduce(
        (sum, sale) =>
          sum +
          Math.max(
            0,
            Number(sale.total || 0) -
              Number(sale.serviceCharge || 0) -
              Number(sale.ppn || 0)
          ),
        0
      )
    ),
    [reportSales]
  );


  // ============================================================
  // FOOD COST RATIO PER KATEGORI + PEMBANDING
  // ------------------------------------------------------------
  // Ratio = HPP kategori / Net Sales x 100.
  //
  // Mode TODAY:
  //   - current  = tanggal laporan
  //   - previous = H-1
  //   - SEMUA kategori yang muncul di current ATAU H-1 tetap ditampilkan.
  //     Jadi kategori yang hari ini 0 tetapi kemarin ada tetap terbaca TURUN.
  //   - Jika kemarin tidak memakai bahan kategori tersebut, previousRatio = 0%.
  //   - Trend dihitung dalam percentage point (pp), bukan persen relatif.
  //
  // Mode ALL:
  //   - menampilkan ratio agregat seluruh periode.
  //   - tidak mengarang pembanding karena tidak ada periode pembanding
  //     yang ditentukan user.
  // ============================================================
  const reportCategorySummary = useMemo(() => {
    type CategoryRatio = {
      category: string;
      hpp: number;
      qty: number;
      ratio: number;
      previousHpp: number;
      previousRatio: number;
      deltaRatio: number;
    };

    const map = new Map<string, CategoryRatio>();

    const addRows = (rows: PosStockUsage[], previous = false) => {
      for (const row of rows) {
        if (!row.barang) continue;

        const category = reportMaterialCategory(
          row.barang.name,
          row.barang.code
        );

        const qty = Number(row.qtyOut || 0);
        const hpp = Number(
          row.totalValue || qty * Number(row.unitPrice || 0)
        );

        const current = map.get(category) || {
          category,
          hpp: 0,
          qty: 0,
          ratio: 0,
          previousHpp: 0,
          previousRatio: 0,
          deltaRatio: 0,
        };

        if (previous) {
          current.previousHpp += hpp;
        } else {
          current.hpp += hpp;
          current.qty += qty;
        }

        map.set(category, current);
      }
    };

    // Masukkan dua periode supaya kategori yang hanya ada di salah satu
    // periode tetap muncul dan dapat dibandingkan.
    addRows(reportStockUsage, false);
    addRows(reportPreviousStockUsage, true);

    const previousDay = getPreviousReportDate(reportDate);

    const previousNetSales =
      reportRange === "TODAY"
        ? roundMoney(
            sales.reduce((sum, sale) => {
              const d = new Date(sale.saleDate);
              const key = `${d.getFullYear()}-${String(
                d.getMonth() + 1
              ).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

              if (key !== previousDay) return sum;

              return (
                sum +
                Math.max(
                  0,
                  Number(sale.total || 0) -
                    Number(sale.serviceCharge || 0) -
                    Number(sale.ppn || 0)
                )
              );
            }, 0)
          )
        : 0;

    return Array.from(map.values())
      .map((item) => {
        item.hpp = roundMoney(item.hpp);
        item.previousHpp = roundMoney(item.previousHpp);
        item.qty = Number(item.qty || 0);

        item.ratio =
          reportNetSales > 0
            ? (item.hpp / reportNetSales) * 100
            : 0;

        item.previousRatio =
          previousNetSales > 0
            ? (item.previousHpp / previousNetSales) * 100
            : 0;

        // Selisih ratio dalam percentage point.
        item.deltaRatio = item.ratio - item.previousRatio;

        return item;
      })
      .sort(
        (a, b) =>
          Math.max(b.hpp, b.previousHpp) -
            Math.max(a.hpp, a.previousHpp) ||
          a.category.localeCompare(b.category)
      );
  }, [
    reportStockUsage,
    reportPreviousStockUsage,
    reportNetSales,
    reportRange,
    reportDate,
    sales,
  ]);

  const reportCategoryComparisonAvailable = useMemo(
    () =>
      reportRange === "TODAY" &&
      Boolean(
        reportPreviousStockUsage.length ||
          sales.some((sale) => {
            const d = new Date(sale.saleDate);
            const previousDay = getPreviousReportDate(reportDate);
            const key = `${d.getFullYear()}-${String(
              d.getMonth() + 1
            ).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
            return key === previousDay;
          })
      ),
    [reportRange, reportPreviousStockUsage.length, sales, reportDate]
  );

  const reportMeatHpp = useMemo(
    () => roundMoney(reportMeatStockSummary.reduce((sum, item) => sum + item.hpp, 0)),
    [reportMeatStockSummary]
  );
  const reportMeatFoodCostRatio = useMemo(
    () => reportNetSales > 0 ? (reportMeatHpp / reportNetSales) * 100 : 0,
    [reportMeatHpp, reportNetSales]
  );

  const reportConsumptionQty = useMemo(
    () => reportStockUsage.reduce((sum, row) => sum + Number(row.qtyOut || 0), 0),
    [reportStockUsage]
  );
  const reportConsumptionHpp = useMemo(
    () => roundMoney(reportStockUsage.reduce((sum, row) => sum + Number(row.totalValue || Number(row.qtyOut || 0) * Number(row.unitPrice || 0)), 0)),
    [reportStockUsage]
  );
  const reportAvgPerPax = useMemo(
    () => reportPax > 0 ? roundMoney(reportTotal / reportPax) : 0,
    [reportPax, reportTotal]
  );
  const reportStaffSummary = useMemo(() => {
    const map = new Map<string, { staff: string; transactions: number; total: number; items: number }>();
    for (const sale of reportSales) {
      const staff = (sale.staffName || sale.cashierName || "Staff tidak tercatat").trim() || "Staff tidak tercatat";
      const existing = map.get(staff);
      const qty = (sale.items || []).reduce((sum, item) => sum + Number(item.qty || 0), 0);
      if (existing) {
        existing.transactions += 1;
        existing.total += Number(sale.total || 0);
        existing.items += qty;
      } else {
        map.set(staff, { staff, transactions: 1, total: Number(sale.total || 0), items: qty });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total || a.staff.localeCompare(b.staff));
  }, [reportSales]);

  const reportPackageSummary = useMemo(() => {
    const map = new Map<string, {
      name: string;
      qty: number;
      pax: number;
      value: number;
    }>();

    for (const sale of reportSales) {
      const name = (sale.packageName || "").trim();
      if (!name) continue;

      const pax = Math.max(0, Number(sale.pax || 0));
      const packagePrice = Number(sale.packagePrice || 0);
      const value = packagePrice > 0
        ? packagePrice * Math.max(1, pax)
        : sale.ayce
          ? Number(sale.total || 0)
          : Number(sale.total || 0);

      const existing = map.get(name.toLowerCase());

      if (existing) {
        existing.qty += 1;
        existing.pax += pax;
        existing.value += value;
      } else {
        map.set(name.toLowerCase(), {
          name,
          qty: 1,
          pax,
          value,
        });
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => b.value - a.value || b.qty - a.qty || a.name.localeCompare(b.name)
    );
  }, [reportSales]);

  const reportFoodCostRatio = useMemo(
    () => reportNetSales > 0
      ? (reportConsumptionHpp / reportNetSales) * 100
      : 0,
    [reportConsumptionHpp, reportNetSales]
  );

  const reportDateLabel = useMemo(() => {
    if (reportRange === "ALL") return "Semua tanggal";
    const date = new Date(`${reportDate}T00:00:00`);
    if (Number.isNaN(date.getTime())) return reportDate;
    return date.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
  }, [reportDate, reportRange]);

  const reportWhatsappText = useMemo(() => {
    const outletName =
      selectedOutlet?.name ||
      selectedOutlet?.code ||
      currentOutlet?.name ||
      "Outlet";

    const packageLines = reportPackageSummary.length
      ? reportPackageSummary
          .map(
            (item, index) =>
              `${index + 1}. ${item.name} — ${item.qty} transaksi | ${item.pax} pax | ${money(item.value)}`
          )
          .join("\n")
      : "• Tidak ada paket tercatat";

    const stockLines = reportMeatStockSummary.length
      ? reportMeatStockSummary
          .map(
            (item) =>
              `• ${item.name} (${item.unit})\n  Awal: ${item.startStock.toLocaleString("id-ID", { maximumFractionDigits: 3 })} | Pakai: ${item.qty.toLocaleString("id-ID", { maximumFractionDigits: 3 })} | Akhir: ${item.endStock.toLocaleString("id-ID", { maximumFractionDigits: 3 })}\n  Base Unit: ${item.baseUnit} | Konversi: ${item.conversionRate.toLocaleString("id-ID", { maximumFractionDigits: 4 })}x | HPP: ${money(item.hpp)}`
          )
          .join("\n")
      : "• Tidak ada pemakaian daging tercatat";

    const categoryLines = reportCategorySummary.length
      ? reportCategorySummary
          .map((item) => {
            const trend = reportCategoryComparisonAvailable
              ? `${
                  item.deltaRatio > 0.005
                    ? "↗️ Naik"
                    : item.deltaRatio < -0.005
                    ? "↘️ Turun"
                    : "→ Stabil"
                } ${Math.abs(item.deltaRatio).toFixed(2)} pp`
              : "Belum ada pembanding";
            return `• ${item.category} — HPP ${money(item.hpp)} | Ratio ${item.ratio.toFixed(2)}% | ${trend}`;
          })
          .join("\n")
      : "• Belum ada data kategori bahan";

    const paymentSubtotal = roundMoney(
      reportCash + reportTransfer + reportQris
    );
    const balance = roundMoney(reportTotal - paymentSubtotal);
    const balanceStatus =
      Math.abs(balance) < 0.01
        ? "SEIMBANG / MATCH"
        : balance > 0
        ? "BELUM TERBAYAR"
        : "LEBIH BAYAR / PERLU CEK";

    return [
      "🔖 *DAILY REPORT — MGB POS*",
      "━━━━━━━━━━━━━━━━━━━━",
      `🏪 *Outlet:* ${outletName}`,
      `📅 *Periode:* ${reportDateLabel}`,
      `📊 *Transaksi:* ${reportSales.length} | *PAX:* ${reportPax} | *Qty Item:* ${reportItems}`,
      "",
      "💰 *1. NOMINAL SALES*",
      `• Gross Item Sales : ${money(reportGrossItemSales)}`,
      `• Discount : ${money(reportDiscount)}`,
      `• Net Sales : ${money(reportNetSales)}`,
      `• Service 5% : ${money(reportService)}`,
      `• PPN 10% : ${money(reportPpn)}`,
      `• *Grand Total : ${money(reportTotal)}*`,
      "",
      "💳 *2. PEMBAYARAN & REKONSILIASI*",
      `• Cash : ${money(reportCash)}`,
      `• Transfer : ${money(reportTransfer)}`,
      `• QRIS : ${money(reportQris)}`,
      `• *Subtotal Pembayaran : ${money(paymentSubtotal)}*`,
      `• *Balance : ${money(balance)}*`,
      `• Status : ${balanceStatus}`,
      "",
      "🍽️ *3. PAKET KELUAR*",
      packageLines,
      "",
      "📦 *4. STOCK BAHAN / PEMAKAIAN*",
      stockLines,
      "",
      "🍳 *5. FOOD COST / HPP*",
      `• Total HPP Bahan : ${money(reportConsumptionHpp)}`,
      `• Food Cost : ${reportFoodCostRatio.toFixed(2)}% dari Net Sales`,
      `• HPP Daging : ${money(reportMeatHpp)}`,
      `• Food Cost Daging : ${reportMeatFoodCostRatio.toFixed(2)}%`,
      "• Ratio per kategori:",
      categoryLines,
      "",
      "━━━━━━━━━━━━━━━━━━━━",
      `📌 *CONTROL TOTAL:* ${reportSales.length} transaksi | ${reportPax} pax | ${reportItems} qty item`,
      `💵 *Grand Total:* ${money(reportTotal)} | *Pembayaran:* ${money(paymentSubtotal)} | *Balance:* ${money(balance)}`,
      `✅ *Status:* ${balanceStatus}`,
      "Terimakasih 🙏🏻",
    ].join("\n");
  }, [
    selectedOutlet,
    currentOutlet,
    reportPackageSummary,
    reportMeatStockSummary,
    reportCategorySummary,
    reportDateLabel,
    reportNetSales,
    reportGrossItemSales,
    reportPpn,
    reportService,
    reportDiscount,
    reportTotal,
    reportCash,
    reportTransfer,
    reportQris,
    reportConsumptionHpp,
    reportFoodCostRatio,
    reportMeatHpp,
    reportMeatFoodCostRatio,
    reportCategoryComparisonAvailable,
    reportSales,
    reportPax,
    reportItems,
  ]);

  async function copyWhatsappReport() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(reportWhatsappText);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = reportWhatsappText;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand("copy");
        textarea.remove();
      }

      setReportCopied(true);
      window.setTimeout(() => setReportCopied(false), 2200);
    } catch (error) {
      console.error("COPY WHATSAPP REPORT ERROR:", error);
      alert("Pesan Daily Report gagal disalin.");
    }
  }

  function openWhatsappReport() {
    const url = `https://web.whatsapp.com/send?text=${encodeURIComponent(reportWhatsappText)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  const theme = isGangnam
    ? "gangnam"
    : "generic";

  const isDark = theme === "gangnam";

  const activeHolds = holds.filter(
    (h) =>
      String(h.outletId) ===
      String(outletId)
  );

  async function logout() {
    if (!confirm("Yakin ingin logout dari POS?")) return;

    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Gagal logout.");
      }

      router.push("/login");
      router.refresh();
    } catch (e: any) {
      alert(e?.message || "Gagal logout.");
    }
  }

  /*
   * =========================================================
   * CART PANEL
   * =========================================================
   */

  const cartPanel = (
    <aside
      className={`flex w-full min-h-0 shrink-0 flex-col overflow-hidden rounded-[24px] border shadow-2xl ${
        isDark
          ? "border-white/[0.08] bg-[var(--erp-tone-0d0c0e)] text-white shadow-black/30"
          : "border-slate-200 bg-card text-slate-900 shadow-slate-200/70"
      } xl:w-[460px]`}
    >
      {/* CART HEADER */}
      <div
        className={`relative overflow-hidden border-b px-5 py-4 ${
          isDark
            ? "border-white/[0.07] bg-gradient-to-br from-[var(--erp-tone-251b2d)] via-[var(--erp-tone-110d15)] to-[var(--erp-tone-0a080c)]"
            : "border-slate-100 bg-gradient-to-br from-[var(--erp-tone-281d30)] via-[var(--erp-tone-372942)] to-[var(--erp-tone-4a3957)] text-white"
        }`}
      >
        <div className="pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full bg-emerald-400/10 blur-3xl" />

        <div className="relative flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-400/20 bg-emerald-400/10">
              <ShoppingCart className="h-5 w-5 text-emerald-300" />
            </div>

            <div>
              <div className="text-[9px] font-bold uppercase tracking-[0.22em] text-emerald-300/70">
                Current Order
              </div>

              <div className="mt-0.5 text-base font-black tracking-tight">
                KERANJANG
              </div>
            </div>

            {itemCount > 0 && (
              <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-black text-emerald-300">
                {itemCount} ITEM
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={clearCart}
            disabled={!cart.length}
            className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-2 text-[9px] font-bold uppercase tracking-wider text-slate-400 transition hover:border-red-400/30 hover:bg-red-400/10 hover:text-red-300 disabled:opacity-30"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </div>

      {/* BOM WARNING */}
      {missingBomCount > 0 && (
        <div className="border-b border-amber-500/10 bg-amber-500/[0.07] px-5 py-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />

            <div>
              <div className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                {missingBomCount} menu belum siap
              </div>

              <div className="mt-0.5 text-[9px] leading-relaxed text-amber-200/50">
                Checkout akan ditolak sampai BOM / Recipe tersedia.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TABLE HEADER */}
      <div
        className={`grid grid-cols-[1fr_76px_70px_80px_18px] gap-2 border-b px-4 py-3 text-[8px] font-black uppercase tracking-wider ${
          isDark
            ? "border-white/[0.06] text-slate-600"
            : "border-slate-100 text-slate-400"
        }`}
      >
        <span>Item</span>
        <span className="text-center">
          Qty
        </span>
        <span className="text-right">
          Harga
        </span>
        <span className="text-right">
          Total
        </span>
        <span />
      </div>

      {/* CART ITEMS */}
      <div className="min-h-0 flex-1 overflow-auto px-3">
        {cart.length ? (
          cart.map((item) => (
            <div
              key={item.menuId}
              className={`grid grid-cols-[1fr_76px_70px_80px_18px] items-center gap-2 border-b py-3.5 ${
                isDark
                  ? "border-white/[0.055]"
                  : "border-slate-100"
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg ${
                      isDark
                        ? "border border-white/[0.06] bg-white/[0.04]"
                        : "border border-slate-100 bg-slate-50"
                    }`}
                  >
                    {foodEmoji(
                      item.category
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="line-clamp-2 text-[9px] font-black uppercase leading-tight">
                      {item.name}
                    </div>

                    <div className="mt-0.5 text-[8px] text-slate-500">
                      {item.code}
                    </div>

                    <div
                      className={`mt-1 flex items-center gap-1 text-[7px] font-black uppercase ${
                        item.bomReady &&
                        item.recipeId
                          ? "text-emerald-400"
                          : "text-amber-400"
                      }`}
                    >
                      {item.bomReady &&
                      item.recipeId ? (
                        <>
                          <CheckCircle2 className="h-2.5 w-2.5" />
                          BOM READY
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="h-2.5 w-2.5" />
                          BOM BELUM ADA
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div
                className={`flex items-center justify-center gap-1 rounded-xl border px-1 py-1 ${
                  isDark
                    ? "border-white/[0.08] bg-white/[0.025]"
                    : "border-slate-200 bg-slate-50"
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    changeQty(
                      item.menuId,
                      -1
                    )
                  }
                  className="flex h-5 w-5 items-center justify-center rounded-md transition hover:bg-emerald-400/10 hover:text-emerald-400"
                >
                  <Minus className="h-3 w-3" />
                </button>

                <span className="min-w-5 text-center text-[10px] font-black tabular-nums">
                  {item.qty}
                </span>

                <button
                  type="button"
                  onClick={() =>
                    changeQty(
                      item.menuId,
                      1
                    )
                  }
                  disabled={
                    item.qty >=
                    item.stock
                  }
                  className="flex h-5 w-5 items-center justify-center rounded-md transition hover:bg-emerald-400/10 hover:text-emerald-400 disabled:opacity-20"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>

              <div className="text-right text-[9px] text-slate-500">
                {ayceSession &&
                (!["DRINK", "DESSERT"].includes(item.category) ||
                  item.price <= 0) ? (
                  <span className="font-black text-red-400">AYCE</span>
                ) : (
                  money(item.price)
                )}
              </div>

              <div className="text-right text-[10px] font-black tabular-nums">
                {ayceSession &&
                (!["DRINK", "DESSERT"].includes(item.category) ||
                  item.price <= 0)
                  ? money(0)
                  : money(
                      item.qty *
                        item.price
                    )}
              </div>

              <button
                type="button"
                onClick={() =>
                  removeItem(
                    item.menuId
                  )
                }
                className="flex justify-end text-slate-500 transition hover:text-red-400"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))
        ) : (
          <div className="flex h-full min-h-[220px] items-center justify-center">
            <div className="text-center">
              <div
                className={`mx-auto flex h-20 w-20 items-center justify-center rounded-3xl border ${
                  isDark
                    ? "border-white/[0.06] bg-white/[0.025]"
                    : "border-slate-100 bg-slate-50"
                }`}
              >
                <ShoppingCart className="h-8 w-8 text-slate-600" />
              </div>

              <div className="mt-4 text-xs font-bold text-slate-500">
                Keranjang masih kosong
              </div>

              <div className="mt-1 text-[9px] text-slate-600">
                Pilih menu untuk memulai transaksi
              </div>
            </div>
          </div>
        )}
      </div>

      {/* GANGNAM INFO */}
      {isGangnam && (
        <div className="border-t border-white/[0.06] px-4 py-3">
          <div className="flex items-center gap-3 rounded-xl border border-red-500/10 bg-red-500/[0.045] p-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-500/10">
              <Clock3 className="h-4 w-4 text-red-400" />
            </div>

            <div>
              <div className="text-[9px] font-black uppercase tracking-wider">
                All You Can Eat
              </div>

              <div className="mt-0.5 text-[8px] text-slate-500">
                Durasi layanan{" "}
                <b className="text-red-400">
                  100 menit
                </b>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUMMARY */}
      <div
        className={`border-t p-4 ${
          isDark
            ? "border-white/[0.06]"
            : "border-slate-100"
        }`}
      >
        <div className="space-y-2">
          <div className="flex justify-between text-[10px]">
            <span className="text-slate-500">
              {ayceSession ? "Paket + Add-on" : "Subtotal"}
            </span>
            <b>{money(subtotal)}</b>
          </div>

          <div className="flex justify-between text-[10px]">
            <span className="text-slate-500">
              Service Charge
            </span>
            <b>{money(serviceCharge)}</b>
          </div>

          <div className="flex justify-between text-[10px]">
            <span className="text-slate-500">
              PPN
            </span>
            <b>{money(ppn)}</b>
          </div>

          <div className="flex justify-between text-[10px]">
            <span className="text-slate-500">
              Diskon
            </span>
            <b className="text-red-400">
              - {money(disc)}
            </b>
          </div>
        </div>

        <div
          className={`mt-4 rounded-2xl border p-4 ${
            isDark
              ? "border-emerald-400/10 bg-emerald-400/[0.045]"
              : "border-emerald-100 bg-emerald-50"
          }`}
        >
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="text-[8px] font-bold uppercase tracking-[0.2em] text-slate-500">
                Grand Total
              </div>

              <div
                className={`mt-1 text-[9px] ${
                  isDark
                    ? "text-slate-600"
                    : "text-slate-400"
                }`}
              >
                {ayceSession ? `${ayceSession.pax} pax • ${ayceSession.packageName}` : `${itemCount} item dalam order`}
              </div>
            </div>

            <div className="text-right">
              <div className="text-xl font-black tracking-tight text-emerald-400">
                {money(total)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* QUICK ACTIONS */}
      <div className="grid grid-cols-4 gap-1.5 px-4 pb-3">
        {[
          {
            label: "HOLD",
            icon: Bookmark,
            action: saveHold,
            disabled: !cart.length,
          },
          {
            label: "AMBIL",
            icon: Play,
            action: () =>
              setHoldOpen(true),
            disabled: false,
          },
          {
            label: "NOTA",
            icon: ReceiptText,
            action: () =>
              openReceipt(lastSale),
            disabled: false,
          },
          {
            label: "CATATAN",
            icon: FileText,
            action: () =>
              setNoteOpen(true),
            disabled: false,
          },
        ].map((item) => {
          const Icon = item.icon;

          return (
            <button
              key={item.label}
              type="button"
              onClick={item.action}
              disabled={item.disabled}
              className={`rounded-xl border py-2.5 transition ${
                isDark
                  ? "border-white/[0.06] bg-white/[0.025] text-slate-400 hover:border-emerald-400/20 hover:bg-emerald-400/[0.05] hover:text-emerald-300"
                  : "border-slate-100 bg-slate-50 text-slate-500 hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-600"
              } disabled:opacity-20`}
            >
              <Icon className="mx-auto mb-1 h-4 w-4" />

              <span className="text-[7px] font-black uppercase tracking-wider">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* PAY BUTTON */}
      <button
        type="button"
        onClick={() =>
          setPayOpen(true)
        }
        disabled={
          (!cart.length && !ayceSession) ||
          !outletId
        }
        className="group relative mx-4 mb-4 overflow-hidden rounded-[20px] bg-gradient-to-r from-[var(--erp-tone-7a4e73)] via-emerald-500 to-teal-400 px-5 py-4 text-left text-slate-950 shadow-[0_12px_35px_rgba(16,185,129,0.18)] transition hover:shadow-[0_16px_45px_rgba(16,185,129,0.28)] disabled:cursor-not-allowed disabled:opacity-25"
      >
        <div className="absolute inset-0 bg-white/10 opacity-0 transition group-hover:opacity-100" />

        <div className="relative flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-black/10">
              <WalletCards className="h-5 w-5" />
            </div>

            <div>
              <div className="text-[9px] font-black uppercase tracking-[0.18em] opacity-60">
                Ready to checkout
              </div>

              <div className="mt-0.5 text-sm font-black">
                BAYAR SEKARANG
              </div>
            </div>
          </div>

          <ChevronRight className="h-5 w-5" />
        </div>
      </button>
    </aside>
  );

  if (!portalReady) return null;

  return createPortal(
    <div
      className={`pos-root print-${printTarget} fixed inset-0 z-[2147483647] flex min-h-screen flex-col overflow-hidden ${
        isDark
          ? "bg-[var(--erp-tone-070608)] text-white"
          : "bg-[var(--erp-panel-tone-f5f4f5)] text-slate-900"
      }`}
    >
      {/* BACKGROUND GLOW */}
      {isDark && (
        <>
          <div className="pointer-events-none fixed -left-40 -top-40 h-[500px] w-[500px] rounded-full bg-emerald-500/[0.035] blur-[120px]" />
          <div className="pointer-events-none fixed -bottom-60 right-0 h-[600px] w-[600px] rounded-full bg-teal-500/[0.025] blur-[140px]" />
        </>
      )}

      {/* ERROR */}
      {error && (
        <div className="absolute left-1/2 top-4 z-[300] flex -translate-x-1/2 items-center gap-2 rounded-xl border border-red-400/20 bg-red-950/95 px-4 py-2.5 text-xs font-semibold text-red-100 shadow-2xl backdrop-blur-xl">
          <AlertTriangle className="h-4 w-4 text-red-400" />
          {error}
        </div>
      )}

      {/* =====================================================
          HEADER
      ====================================================== */}
      <header
        className={`relative z-20 flex h-[78px] shrink-0 items-center gap-4 border-b px-4 lg:px-5 ${
          isDark
            ? "border-white/[0.06] bg-[var(--erp-tone-0c090e)]/95 backdrop-blur-2xl"
            : "border-slate-200/80 bg-white/95 backdrop-blur-2xl"
        }`}
      >
        {/* MENU
            User kasir / OUTLET_ADMIN tidak memiliki akses ke menu ERP.
            Tombol garis tiga tidak dirender untuk role kasir.
            Role selain kasir tetap melihat tombol kembali seperti sebelumnya.
        */}
        {role !== "OUTLET_ADMIN" &&
          role !== "KASIR" &&
          role !== "CASHIER" && (
            <button
              type="button"
              onClick={() =>
                window.history.back()
              }
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition ${
                isDark
                  ? "border-white/[0.08] bg-white/[0.025] text-slate-400 hover:border-emerald-400/20 hover:text-emerald-300"
                  : "border-slate-200 bg-slate-50 text-slate-500 hover:border-emerald-200 hover:text-emerald-600"
              }`}
              title="Kembali"
            >
              <MenuIcon className="h-5 w-5" />
            </button>
          )}

        {/* BRAND */}
        <div className="hidden w-[225px] shrink-0 sm:block">
          {isGangnam ? (
            <div>
              <div className="text-[9px] font-black uppercase tracking-[0.28em] text-red-400">
                강남
              </div>

              <div className="text-xl font-black tracking-tight">
                Gangnam BBQ
              </div>

              <div className="text-[7px] font-semibold tracking-[0.25em] text-slate-500">
                KOREAN GRILL RESTAURANT
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-400/10">
                  <ShoppingCart className="h-4 w-4 text-emerald-400" />
                </div>

                <div>
                  <div className="text-base font-black tracking-tight">
                    MGB POS
                  </div>

                  <div className="text-[7px] font-bold uppercase tracking-[0.25em] text-slate-500">
                    Outlet Cashier
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* CENTER BRAND INFO */}
        {isGangnam && (
          <div className="hidden flex-1 text-center lg:block">
            <div className="text-[8px] font-bold uppercase tracking-[0.35em] text-slate-500">
              ALL YOU CAN EAT
            </div>

            <div className="mt-0.5 text-2xl font-black tracking-tight">
              199k
              <span className="ml-0.5 text-xs align-top text-red-400">
                ++
              </span>
            </div>
          </div>
        )}

        {/* RIGHT HEADER */}
        <div className="ml-auto flex items-center gap-2.5">
          {/* OUTLET */}
          {role !== "OUTLET_ADMIN" ? (
            <div
              className={`hidden min-w-[190px] items-center gap-3 rounded-2xl border px-3.5 py-2.5 md:flex ${
                isDark
                  ? "border-white/[0.08] bg-white/[0.025]"
                  : "border-slate-200 bg-card"
              }`}
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-400/10">
                <Landmark className="h-4 w-4 text-emerald-400" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="text-[7px] font-bold uppercase tracking-wider text-slate-500">
                  Outlet
                </div>

                <select
                  value={outletId}
                  onChange={(event) =>
                    setOutletId(
                      event.target.value
                    )
                  }
                  className={`w-full truncate bg-transparent text-[10px] font-black outline-none ${
                    isDark
                      ? "text-white"
                      : "text-slate-900"
                  }`}
                >
                  <option value="">
                    Pilih Outlet
                  </option>

                  {outlets.map(
                    (outlet) => (
                      <option
                        key={outlet.id}
                        value={
                          outlet.id
                        }
                      >
                        {outlet.name}
                      </option>
                    )
                  )}
                </select>
              </div>

              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            </div>
          ) : (
            <div
              className={`hidden min-w-[170px] rounded-2xl border px-3.5 py-2.5 md:block ${
                isDark
                  ? "border-white/[0.08] bg-white/[0.025]"
                  : "border-slate-200 bg-card"
              }`}
            >
              <div className="text-[7px] font-bold uppercase tracking-wider text-slate-500">
                Outlet Aktif
              </div>

              <div className="mt-0.5 truncate text-[10px] font-black">
                {selectedOutlet?.name ||
                  "Outlet"}
              </div>
            </div>
          )}

          {/* CASHIER */}
          <div
            className={`hidden items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 md:flex ${
              isDark
                ? "border-white/[0.08] bg-white/[0.025]"
                : "border-slate-200 bg-card"
            }`}
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-400/10">
              <UserCircle2 className="h-4 w-4 text-emerald-400" />
            </div>

            <div>
              <div className="text-[7px] font-bold uppercase tracking-wider text-slate-500">
                Kasir
              </div>

              <div className="max-w-[120px] truncate text-[10px] font-black">
                {cashier ||
                  "Admin Outlet"}
              </div>
            </div>
          </div>

          {/* CLOCK */}
          <div
            className={`hidden min-w-[78px] rounded-2xl border px-3 py-2.5 text-center sm:block ${
              isDark
                ? "border-white/[0.08] bg-white/[0.025]"
                : "border-slate-200 bg-card"
            }`}
          >
            <div className="flex items-center justify-center gap-1.5">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400 opacity-50" />
                <span className="relative h-1.5 w-1.5 rounded-full bg-emerald-400" />
              </span>

              <span className="text-[7px] font-bold uppercase tracking-wider text-slate-500">
                Live
              </span>
            </div>

            <div className="mt-0.5 text-xs font-black tabular-nums">
              {clock.toLocaleTimeString(
                "id-ID",
                {
                  hour: "2-digit",
                  minute: "2-digit",
                }
              )}
            </div>
          </div>
        </div>
      </header>

      {/* =====================================================
          MAIN POS
      ====================================================== */}
      <main className="relative z-10 flex min-h-0 flex-1 gap-3 p-3 lg:p-3.5">
        {/* CATEGORY SIDEBAR */}
        <aside
          className={`hidden w-[104px] shrink-0 flex-col gap-1.5 overflow-auto rounded-[22px] border p-2 md:flex ${
            isDark
              ? "border-white/[0.06] bg-[var(--erp-tone-0d0a10)]/90"
              : "border-slate-200 bg-card"
          }`}
        >
          <div className="px-1 pb-2 pt-1 text-center">
            <div className="text-[7px] font-black uppercase tracking-[0.2em] text-slate-500">
              Kategori
            </div>
          </div>

          {displayCategories.map(
            (item) => {
              const Icon =
                item.icon;

              const active =
                category ===
                item.key;

              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() =>
                    setCategory(
                      item.key
                    )
                  }
                  className={`group relative flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl border px-1 text-[8px] font-black uppercase tracking-wide transition ${
                    active
                      ? isGangnam
                        ? "border-red-400/20 bg-gradient-to-br from-red-500 to-rose-600 text-white shadow-xl shadow-red-900/20"
                        : "border-emerald-400/20 bg-gradient-to-br from-[var(--erp-tone-7a4e73)] to-[var(--erp-tone-4a3957)] text-white shadow-xl shadow-emerald-900/10"
                      : isDark
                      ? "border-transparent bg-white/[0.018] text-slate-500 hover:border-white/[0.07] hover:bg-white/[0.04] hover:text-slate-200"
                      : "border-transparent bg-slate-50 text-slate-500 hover:border-slate-200 hover:bg-white"
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 transition ${
                      active
                        ? "scale-110"
                        : "group-hover:scale-105"
                    }`}
                  />

                  <span>
                    {item.label}
                  </span>

                  {active && (
                    <span className="absolute bottom-1.5 h-0.5 w-4 rounded-full bg-current opacity-60" />
                  )}
                </button>
              );
            }
          )}

          {isGangnam && (
            <div className="mt-auto rounded-xl border border-red-500/10 bg-red-500/[0.045] p-2.5 text-center">
              <div className="text-[6px] font-bold uppercase tracking-wider text-red-300/60">
                AYCE
              </div>

              <div className="mt-1 text-base font-black">
                199k
              </div>

              <div className="text-[7px] text-slate-500">
                ++ / orang
              </div>

              <div className="mt-1 text-[7px] font-bold text-red-400">
                100 MIN
              </div>
            </div>
          )}
        </aside>

        {/* CENTER */}
        <section className="relative flex min-w-0 flex-1 flex-col gap-3">
          {/* SEARCH / TOOLBAR */}
          <div className="flex shrink-0 gap-2">
            <div
              className={`group relative flex min-w-0 flex-1 items-center rounded-[18px] border transition ${
                isDark
                  ? "border-white/[0.07] bg-[var(--erp-tone-0e0b11)] focus-within:border-emerald-400/20"
                  : "border-slate-200 bg-card focus-within:border-emerald-300"
              }`}
            >
              <Search className="ml-4 h-4 w-4 shrink-0 text-slate-500 transition group-focus-within:text-emerald-400" />

              <input
                ref={searchRef}
                value={search}
                onChange={(event) =>
                  setSearch(
                    event.target.value
                  )
                }
                onFocus={() => setSearchKeyboardOpen(true)}
                onClick={() => setSearchKeyboardOpen(true)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    scanOrSearch();
                    setSearchKeyboardOpen(false);
                  }
                }}
                inputMode="none"
                placeholder="Cari menu atau scan kode..."
                className={`w-full bg-transparent px-3 py-3.5 text-xs font-semibold outline-none ${
                  isDark
                    ? "text-white placeholder:text-slate-600"
                    : "text-slate-900 placeholder:text-slate-400"
                }`}
              />

              <button
                type="button"
                onClick={
                  scanOrSearch
                }
                className={`mr-1 flex h-8 w-8 items-center justify-center rounded-lg transition ${
                  isDark
                    ? "bg-white/[0.04] text-slate-500 hover:bg-emerald-400/10 hover:text-emerald-300"
                    : "bg-slate-100 text-slate-500 hover:bg-emerald-50 hover:text-emerald-600"
                }`}
                title="Cari kode menu"
              >
                <ScanLine className="h-4 w-4" />
              </button>

              <button
                type="button"
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => {
                  setSearchKeyboardOpen(true);
                  window.setTimeout(() => searchRef.current?.focus(), 0);
                }}
                className={`mr-2 flex h-8 w-8 items-center justify-center rounded-lg transition ${
                  searchKeyboardOpen
                    ? isDark
                      ? "bg-emerald-400 text-slate-950"
                      : "bg-emerald-500 text-white"
                    : isDark
                      ? "bg-white/[0.04] text-slate-500 hover:bg-emerald-400/10 hover:text-emerald-300"
                      : "bg-slate-100 text-slate-500 hover:bg-emerald-50 hover:text-emerald-600"
                }`}
                title="Buka keyboard touchscreen"
              >
                <Keyboard className="h-4 w-4" />
              </button>
            </div>

            {/* HISTORY */}
            <button
              type="button"
              onClick={() =>
                setHistoryOpen(true)
              }
              className={`hidden items-center gap-2 rounded-[18px] border px-4 text-[9px] font-black uppercase tracking-wider transition sm:flex ${
                isDark
                  ? "border-white/[0.07] bg-white/[0.025] text-slate-400 hover:border-emerald-400/20 hover:text-emerald-300"
                  : "border-slate-200 bg-card text-slate-500 hover:border-emerald-200 hover:text-emerald-600"
              }`}
            >
              <History className="h-4 w-4" />
              Riwayat
            </button>

            {/* HOLD */}
            <button
              type="button"
              onClick={() =>
                setHoldOpen(true)
              }
              className={`hidden items-center gap-2 rounded-[18px] border px-4 text-[9px] font-black uppercase tracking-wider transition lg:flex ${
                isDark
                  ? "border-white/[0.07] bg-white/[0.025] text-slate-400 hover:border-emerald-400/20 hover:text-emerald-300"
                  : "border-slate-200 bg-card text-slate-500 hover:border-emerald-200 hover:text-emerald-600"
              }`}
            >
              <Bookmark className="h-4 w-4" />

              Hold

              {activeHolds.length >
                0 && (
                <span className="rounded-full bg-amber-400/10 px-1.5 py-0.5 text-[7px] text-amber-400">
                  {activeHolds.length}
                </span>
              )}
            </button>

            {/* SALES REPORT */}
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className={`hidden items-center gap-2 rounded-[18px] border px-4 text-[9px] font-black uppercase tracking-wider transition xl:flex ${
                isDark
                  ? "border-white/[0.07] bg-white/[0.025] text-slate-400 hover:border-emerald-400/20 hover:text-emerald-300"
                  : "border-slate-200 bg-card text-slate-500 hover:border-emerald-200 hover:text-emerald-600"
              }`}
            >
              <FileText className="h-4 w-4" />
              Sales Report
            </button>

            {/* VIEW */}
            <div
              className={`hidden overflow-hidden rounded-2xl border sm:flex ${
                isDark
                  ? "border-white/[0.07] bg-[var(--erp-tone-0e0b11)]"
                  : "border-slate-200 bg-card"
              }`}
            >
              <button
                type="button"
                onClick={() =>
                  setView(
                    "GRID"
                  )
                }
                className={`flex items-center gap-1.5 px-3 text-[8px] font-black uppercase tracking-wider transition ${
                  view === "GRID"
                    ? isDark
                      ? "bg-emerald-400 text-slate-950"
                      : "bg-emerald-500 text-white"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <Grid2X2 className="h-3.5 w-3.5" />
                Grid
              </button>

              <button
                type="button"
                onClick={() =>
                  setView(
                    "LIST"
                  )
                }
                className={`flex items-center gap-1.5 px-3 text-[8px] font-black uppercase tracking-wider transition ${
                  view === "LIST"
                    ? isDark
                      ? "bg-emerald-400 text-slate-950"
                      : "bg-emerald-500 text-white"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <List className="h-3.5 w-3.5" />
                List
              </button>
            </div>
          </div>

          {searchKeyboardOpen && (
            <div className="fixed inset-x-0 bottom-4 z-[220] flex justify-center px-2 sm:bottom-6 sm:px-4">
              <div
                className={`w-full max-w-[1180px] overflow-hidden rounded-[30px] border shadow-[0_-24px_90px_rgba(0,0,0,0.42)] backdrop-blur-2xl ${
                  isDark
                    ? "border-white/[0.10] bg-[#07100df7] text-white"
                    : "border-slate-200 bg-white/[0.98] text-slate-900 shadow-slate-400/30"
                }`}
              >
                <div className="flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-5 sm:py-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border ${
                        isDark
                          ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-300"
                          : "border-emerald-200 bg-emerald-50 text-emerald-600"
                      }`}
                    >
                      <div className="absolute inset-0 rounded-2xl bg-emerald-400/10 blur-md" />
                      <Keyboard className="relative h-5 w-5" />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[8px] font-black uppercase tracking-[0.24em] text-emerald-400">
                          MGB TOUCH INPUT
                        </span>
                        <span
                          className={`hidden rounded-full px-2 py-0.5 text-[7px] font-black uppercase tracking-wider sm:inline-flex ${
                            isDark
                              ? "bg-white/[0.05] text-slate-500"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {keyboardMode === "LETTERS" ? "ABC MODE" : "123 MODE"}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-xs font-black sm:text-sm">
                        {search || "Cari menu atau scan kode..."}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onPointerDown={(event) => event.preventDefault()}
                      onClick={() =>
                        setKeyboardMode((value) =>
                          value === "LETTERS" ? "NUMBERS" : "LETTERS"
                        )
                      }
                      className={`flex h-10 items-center gap-2 rounded-xl border px-3 text-[8px] font-black uppercase tracking-wider transition active:scale-95 ${
                        isDark
                          ? "border-white/[0.08] bg-white/[0.04] text-emerald-300 hover:bg-emerald-400/10"
                          : "border-slate-200 bg-slate-50 text-emerald-700 hover:bg-emerald-50"
                      }`}
                    >
                      <span className="hidden sm:inline">{keyboardMode === "LETTERS" ? "Angka" : "Huruf"}</span>
                      <span>{keyboardMode === "LETTERS" ? "123" : "ABC"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSearchKeyboardOpen(false)}
                      className={`flex h-10 w-10 items-center justify-center rounded-xl border transition active:scale-95 ${
                        isDark
                          ? "border-white/[0.08] bg-white/[0.04] text-slate-500 hover:bg-red-500/10 hover:text-red-300"
                          : "border-slate-200 bg-slate-50 text-slate-500 hover:bg-red-50 hover:text-red-500"
                      }`}
                      title="Tutup keyboard"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="px-3 pb-3 pt-2.5 sm:px-5 sm:pb-4">
                  <div className="space-y-1.5 sm:space-y-2">
                    {keyboardRows.map((row, rowIndex) => (
                      <div
                        key={rowIndex}
                        className={`mx-auto flex w-full max-w-[1050px] justify-center gap-1.5 sm:gap-2 ${
                          rowIndex === 1 ? "px-[3%] sm:px-[4%]" : "px-0"
                        }`}
                      >
                        {row.map((key) => (
                          <button
                            key={key}
                            type="button"
                            onPointerDown={(event) => event.preventDefault()}
                            onClick={() => handleSearchKeyboardKey(key)}
                            className={`h-11 min-w-0 flex-1 rounded-xl border text-sm font-black shadow-sm transition duration-100 active:translate-y-[1px] active:scale-[0.97] sm:h-12 sm:rounded-2xl sm:text-base ${
                              isDark
                                ? "border-white/[0.08] bg-[var(--erp-tone-161219)] text-white shadow-black/20 hover:border-emerald-400/25 hover:bg-[var(--erp-tone-1d1722)]"
                                : "border-slate-200 bg-slate-50 text-slate-800 shadow-slate-200/40 hover:border-emerald-200 hover:bg-emerald-50"
                            }`}
                          >
                            {key}
                          </button>
                        ))}
                      </div>
                    ))}

                    <div className="mx-auto grid w-full max-w-[1050px] grid-cols-[0.9fr_2.8fr_0.9fr_1.2fr] gap-1.5 sm:gap-2">
                      <button
                        type="button"
                        onPointerDown={(event) => event.preventDefault()}
                        onClick={() => handleSearchKeyboardKey("CLEAR")}
                        className="h-11 rounded-xl border border-red-400/20 bg-red-500/10 text-[8px] font-black uppercase tracking-wider text-red-400 transition active:scale-[0.97] hover:bg-red-500/15 sm:h-12 sm:rounded-2xl sm:text-[9px]"
                      >
                        CLEAR
                      </button>

                      <button
                        type="button"
                        onPointerDown={(event) => event.preventDefault()}
                        onClick={() => handleSearchKeyboardKey("SPACE")}
                        className={`h-11 rounded-xl border text-[8px] font-black uppercase tracking-wider transition active:scale-[0.97] sm:h-12 sm:rounded-2xl sm:text-[9px] ${
                          isDark
                            ? "border-white/[0.08] bg-[var(--erp-tone-161219)] text-slate-400 hover:bg-[var(--erp-tone-1d1722)]"
                            : "border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100"
                        }`}
                      >
                        SPACE
                      </button>

                      <button
                        type="button"
                        onPointerDown={(event) => event.preventDefault()}
                        onClick={() => handleSearchKeyboardKey("BACKSPACE")}
                        className={`h-11 rounded-xl border text-base font-black transition active:scale-[0.97] sm:h-12 sm:rounded-2xl sm:text-lg ${
                          isDark
                            ? "border-white/[0.08] bg-[var(--erp-tone-161219)] text-slate-300 hover:bg-[var(--erp-tone-1d1722)]"
                            : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                        }`}
                        title="Hapus karakter terakhir"
                      >
                        ←
                      </button>

                      <button
                        type="button"
                        onPointerDown={(event) => event.preventDefault()}
                        onClick={() => handleSearchKeyboardKey("ENTER")}
                        className="h-11 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 text-[8px] font-black uppercase tracking-wider text-white shadow-[0_8px_28px_rgba(16,185,129,0.22)] transition active:scale-[0.97] hover:from-emerald-500 hover:to-emerald-400 sm:h-12 sm:rounded-2xl sm:text-[9px]"
                      >
                        ENTER
                      </button>
                    </div>
                  </div>

                  <div className="mt-2 hidden items-center justify-center gap-2 text-[7px] font-bold uppercase tracking-[0.18em] text-slate-600 sm:flex">
                    <span className="h-1 w-1 rounded-full bg-emerald-400" />
                    Touchscreen Ready
                    <span className="h-1 w-1 rounded-full bg-slate-600" />
                    MGB POS
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =====================================================
              PACKAGE / QUICK ORDER BOARD
              ====================================================== */}
          {isGangnam && (
            <section
              className={`shrink-0 overflow-hidden rounded-[24px] border ${
                isDark
                  ? "border-white/[0.07] bg-[var(--erp-tone-0d0a10)] shadow-[0_18px_60px_rgba(0,0,0,0.22)]"
                  : "border-slate-200 bg-card shadow-sm"
              }`}
            >
              <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-red-500/20 to-orange-400/10 ring-1 ring-red-400/10">
                    <Sparkles className="h-4 w-4 text-red-300" />
                    <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,.8)]" />
                  </div>
                  <div>
                    <div className="text-[7px] font-black uppercase tracking-[0.28em] text-red-300/70">
                      Quick Service
                    </div>
                    <div className="mt-0.5 text-xs font-black tracking-tight">
                      PILIHAN PAKET
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="hidden rounded-full border border-white/[0.07] bg-white/[0.025] px-2.5 py-1 text-[6px] font-bold uppercase tracking-wider text-slate-500 sm:inline-flex">
                    Tap untuk pilih
                  </span>
                  <span className="rounded-full border border-red-400/15 bg-red-500/[0.06] px-2.5 py-1 text-[7px] font-black uppercase tracking-wider text-red-300">
                    {ayceSession
                      ? `SESSION • ${formatDuration(ayceRemainingSeconds)}`
                      : "AYCE • 100 MIN"}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 p-2 sm:grid-cols-4 xl:grid-cols-7">
                {gangnamPackages.map((pkg, index) => {
                  const active = selectedPackage === pkg.key;
                  const linkedMenu = menus.find((menu) => {
                    const name = normalize(menu.name);
                    const label = normalize(pkg.label);
                    const words = label.replace(/^paket\s+/, "").trim();
                    return (
                      name === label ||
                      name.includes(label) ||
                      label.includes(name) ||
                      (words.length > 3 && name.includes(words))
                    );
                  });

                  const gradients = [
                    "from-red-600 via-red-500 to-rose-500",
                    "from-orange-600 via-orange-500 to-amber-400",
                    "from-lime-500 via-emerald-500 to-green-500",
                    "from-amber-500 via-yellow-500 to-orange-400",
                    "from-blue-700 via-blue-600 to-sky-500",
                    "from-violet-700 via-violet-600 to-purple-500",
                    "from-rose-700 via-rose-600 to-pink-500",
                    "from-sky-700 via-sky-600 to-cyan-500",
                    "from-slate-700 via-slate-600 to-slate-500",
                    "from-emerald-700 via-emerald-600 to-teal-500",
                    "from-cyan-700 via-cyan-600 to-sky-500",
                    "from-stone-700 via-stone-600 to-zinc-500",
                    "from-red-700 via-red-600 to-orange-500",
                    "from-orange-700 via-orange-600 to-red-500",
                  ];

                  return (
                    <button
                      key={pkg.key}
                      type="button"
                      onClick={() => selectQuickPackage(pkg)}
                      className={`group relative min-h-[68px] overflow-hidden rounded-[15px] border px-2.5 py-2 text-left transition duration-200 hover:-translate-y-0.5 hover:shadow-xl ${
                        active
                          ? "border-white/40 shadow-[0_0_0_2px_rgba(255,255,255,.08),0_14px_30px_rgba(0,0,0,.28)]"
                          : "border-white/[0.08] shadow-sm"
                      } bg-gradient-to-br ${gradients[index % gradients.length]}`}
                    >
                      <div className="absolute inset-0 bg-black/10 transition group-hover:bg-black/0" />
                      <div className="absolute -right-4 -top-5 h-14 w-14 rounded-full bg-white/10 blur-xl transition group-hover:bg-white/20" />

                      <div className="relative flex h-full flex-col justify-between">
                        <div className="flex items-start justify-between gap-2">
                          <span className="line-clamp-2 text-[8px] font-black uppercase leading-[1.15] tracking-tight text-white drop-shadow-sm">
                            {pkg.label}
                          </span>
                          {active && (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-white" />
                          )}
                        </div>

                        <div className="flex items-end justify-between gap-1">
                          <span className="truncate text-[6px] font-semibold uppercase tracking-wider text-white/65">
                            {linkedMenu ? "MENU TERHUBUNG" : pkg.subtitle}
                          </span>
                          {linkedMenu && (
                            <span className="shrink-0 text-[7px] font-black text-white">
                              {money(linkedMenu.price)}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedPackage && (
                <div className="flex items-center justify-between border-t border-white/[0.06] bg-white/[0.015] px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,.8)]" />
                    <span className="truncate text-[7px] font-bold uppercase tracking-wider text-slate-500">
                      Paket dipilih:
                    </span>
                    <span className="truncate text-[8px] font-black text-white">
                      {gangnamPackages.find((pkg) => pkg.key === selectedPackage)?.label}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPackage("")}
                    className="rounded-lg px-2 py-1 text-[7px] font-black uppercase tracking-wider text-slate-500 transition hover:bg-white/[0.05] hover:text-white"
                  >
                    Reset
                  </button>
                </div>
              )}
            </section>
          )}

          {/* =====================================================
              AYCE SESSION BOARD
              Meja → Session → Pax → Paket → Timer → Consumption
              ====================================================== */}
          {isGangnam && (
            <section
              className={`shrink-0 overflow-hidden rounded-[24px] border ${
                isDark
                  ? "border-red-400/10 bg-[var(--erp-tone-0e0c10)]"
                  : "border-slate-200 bg-card"
              }`}
            >
              {/* MULTI-TABLE SESSION BOARD */}
              <div className={`border-b p-3 ${isDark ? "border-white/[0.06] bg-black/10" : "border-slate-100 bg-slate-50"}`}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[7px] font-black uppercase tracking-[0.22em] text-slate-500">
                      ACTIVE TABLE SESSIONS
                    </div>
                    <div className="mt-0.5 text-[8px] font-bold text-slate-400">
                      {ayceSessions.length} meja sedang memiliki session AYCE
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={openNewAyceSessionPanel}
                    className="rounded-xl bg-red-600 px-3 py-2 text-[7px] font-black uppercase tracking-wider text-white shadow-lg shadow-red-900/20 hover:bg-red-500"
                  >
                    + Buka Meja
                  </button>
                </div>

                {ayceSessions.length ? (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                    {ayceSessions.map((session) => {
                      const remaining = Math.max(
                        0,
                        Math.floor((new Date(session.expiresAt).getTime() - clock.getTime()) / 1000)
                      );
                      const expired = remaining <= 0;
                      const active = ayceSession?.id === session.id;
                      const sessionItemQty = (sessionCarts[session.id] || []).reduce((sum, item) => sum + item.qty, 0);

                      return (
                        <button
                          key={session.id}
                          type="button"
                          onClick={() => selectAyceSession(session.id)}
                          className={`relative overflow-hidden rounded-2xl border p-3 text-left transition hover:-translate-y-0.5 ${
                            active
                              ? "border-red-400/40 bg-red-500/10 shadow-[0_12px_30px_rgba(239,68,68,.12)]"
                              : isDark
                                ? "border-white/[0.07] bg-white/[0.025] hover:border-red-400/20"
                                : "border-slate-200 bg-card hover:border-red-200"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="truncate text-[10px] font-black">MEJA {session.tableName}</div>
                              <div className="mt-1 text-[7px] font-bold uppercase tracking-wider text-slate-500">
                                {session.pax} PAX · {session.packageName}
                              </div>
                            </div>
                            <span className={`shrink-0 rounded-full px-1.5 py-1 text-[6px] font-black ${expired ? "bg-red-500/15 text-red-400" : "bg-emerald-500/10 text-emerald-400"}`}>
                              {expired ? "HABIS" : "OPEN"}
                            </span>
                          </div>
                          <div className="mt-2 flex items-end justify-between gap-2">
                            <span className={`text-sm font-black tabular-nums ${expired ? "text-red-400" : "text-emerald-400"}`}>
                              {formatDuration(remaining)}
                            </span>
                            <span className="text-[7px] font-bold text-slate-500">{sessionItemQty} item</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className={`rounded-2xl border border-dashed p-3 text-center text-[8px] font-bold ${isDark ? "border-white/[0.08] text-slate-600" : "border-slate-200 text-slate-400"}`}>
                    Belum ada meja AYCE aktif. Klik <b>+ Buka Meja</b> untuk membuka session baru.
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 p-3">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      ayceSession
                        ? "bg-red-500/10 text-red-400"
                        : "bg-emerald-500/10 text-emerald-400"
                    }`}
                  >
                    <Clock3 className="h-5 w-5" />
                  </div>

                  <div className="min-w-0">
                    <div className="text-[7px] font-black uppercase tracking-[0.24em] text-slate-500">
                      AYCE SESSION
                    </div>

                    {ayceSession ? (
                      <div className="mt-0.5 flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-black">
                          MEJA {ayceSession.tableName}
                        </span>
                        <span className="rounded-full bg-red-500/10 px-2 py-1 text-[7px] font-black text-red-400">
                          {ayceSession.pax} PAX
                        </span>
                        <span className="rounded-full bg-white/[0.05] px-2 py-1 text-[7px] font-black text-slate-400">
                          {ayceSession.packageName}
                        </span>
                      </div>
                    ) : (
                      <div className="mt-0.5 text-xs font-black">
                        Belum ada session meja
                      </div>
                    )}
                  </div>
                </div>

                {ayceSession ? (
                  <>
                    <div
                      className={`min-w-[125px] rounded-xl border px-3 py-2 text-center ${
                        ayceExpired
                          ? "border-red-400/20 bg-red-500/10"
                          : "border-emerald-400/15 bg-emerald-400/5"
                      }`}
                    >
                      <div className="text-[6px] font-black uppercase tracking-wider text-slate-500">
                        SISA WAKTU
                      </div>
                      <div
                        className={`mt-0.5 text-base font-black tabular-nums ${
                          ayceExpired ? "text-red-400" : "text-emerald-400"
                        }`}
                      >
                        {formatDuration(ayceRemainingSeconds)}
                      </div>
                    </div>

                    <div className="hidden rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 sm:block">
                      <div className="text-[6px] font-black uppercase tracking-wider text-slate-500">
                        CONSUMPTION
                      </div>
                      <div className="mt-0.5 text-sm font-black">
                        {ayceSession.consumptionCount} item
                      </div>
                    </div>

                    <button type="button" onClick={openAyceRefill} disabled={ayceExpired} className={`rounded-xl border px-3 py-2 text-[7px] font-black uppercase tracking-wider transition ${ayceExpired ? "cursor-not-allowed border-white/[0.05] bg-white/[0.02] text-slate-600" : "border-amber-400/20 bg-amber-500/[0.08] text-amber-300 hover:bg-amber-500/[0.14]"}`}>+ Refill</button>

                    <button
                      type="button"
                      onClick={() => { setAycePanelMode("detail"); setAycePanelOpen(true); }}
                      className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-[7px] font-black uppercase tracking-wider text-slate-400 hover:text-white"
                    >
                      Session
                    </button>

                    <button
                      type="button"
                      onClick={closeAyceSession}
                      className="rounded-xl border border-red-400/10 bg-red-500/[0.06] px-3 py-2 text-[7px] font-black uppercase tracking-wider text-red-300"
                    >
                      Tutup
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={openNewAyceSessionPanel}
                    className="rounded-xl bg-red-600 px-4 py-2.5 text-[8px] font-black uppercase tracking-wider text-white shadow-lg shadow-red-900/20 hover:bg-red-500"
                  >
                    + BUKA SESSION AYCE
                  </button>
                )}
              </div>

              {ayceSession && (
                <div className="border-t border-white/[0.05] px-3 py-2">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[7px] text-slate-500">
                    <span>
                      Session: <b className="text-slate-300">{ayceSession.id}</b>
                    </span>
                    <span>
                      Paket:{" "}
                      <b className="text-slate-300">
                        {money(ayceSession.packagePrice)} / pax
                      </b>
                    </span>
                    <span>
                      Revenue paket:{" "}
                      <b className="text-red-300">
                        {money(aycePackageTotal)}
                      </b>
                    </span>
                    <span>
                      Consumption tersimpan:{" "}
                      <b className="text-emerald-300">
                        {consumptions.reduce((sum, item) => sum + item.qty, 0)}
                      </b>
                    </span>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* MENU AREA */}
          <div className="min-h-0 flex-1 overflow-auto pr-1">
            {loading ? (
              <div
                className={`flex h-full min-h-[400px] items-center justify-center rounded-[24px] border ${
                  isDark
                    ? "border-white/[0.06] bg-white/[0.015]"
                    : "border-slate-200 bg-card"
                }`}
              >
                <div className="text-center">
                  <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
                    <div className="absolute inset-0 rounded-full bg-emerald-400/10 blur-xl" />

                    <div className="h-10 w-10 animate-spin rounded-full border-2 border-emerald-400/10 border-t-emerald-400" />
                  </div>

                  <div className="mt-4 text-[9px] font-black uppercase tracking-[0.2em] text-emerald-400/70">
                    MGB POS
                  </div>

                  <div className="mt-1 text-xs text-slate-500">
                    Memuat menu...
                  </div>
                </div>
              </div>
            ) : !outletId ? (
              <div
                className={`flex h-full min-h-[400px] items-center justify-center rounded-[22px] border border-dashed ${
                  isDark
                    ? "border-white/[0.08] bg-white/[0.012]"
                    : "border-slate-200 bg-card"
                }`}
              >
                <div className="text-center">
                  <div
                    className={`mx-auto flex h-20 w-20 items-center justify-center rounded-3xl ${
                      isDark
                        ? "bg-emerald-400/[0.05]"
                        : "bg-emerald-50"
                    }`}
                  >
                    <Landmark className="h-8 w-8 text-emerald-400/60" />
                  </div>

                  <div className="mt-5 text-sm font-black">
                    Pilih outlet
                  </div>

                  <div className="mt-1 text-[10px] text-slate-500">
                    Pilih outlet terlebih dahulu untuk mulai kasir
                  </div>
                </div>
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex h-full min-h-[400px] items-center justify-center">
                <div className="text-center">
                  <div
                    className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl ${
                      isDark
                        ? "bg-white/[0.025]"
                        : "bg-slate-50"
                    }`}
                  >
                    <Search className="h-7 w-7 text-slate-500" />
                  </div>

                  <div className="mt-4 text-xs font-bold text-slate-500">
                    Menu tidak ditemukan
                  </div>

                  <div className="mt-1 text-[9px] text-slate-600">
                    Coba kata kunci atau kategori lain
                  </div>
                </div>
              </div>
            ) : view === "GRID" ? (
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                {filtered.map(
                  (menu) => {
                    const cat =
                      categoryKey(
                        menu.category,
                        menu.name
                      );

                    const canAdd =
                      Boolean(
                        menu.menuId
                      ) &&
                      Number(
                        menu.stock
                      ) > 0;

                    const inCart =
                      cart.find(
                        (item) =>
                          item.menuId ===
                          menu.menuId
                      );

                    return (
                      <button
                        key={
                          menu.menuId ??
                          menu.id
                        }
                        type="button"
                        onClick={() =>
                          add(menu)
                        }
                        disabled={
                          !canAdd
                        }
                        className={`group relative overflow-hidden rounded-[24px] border text-left transition-all duration-300 ${
                          isDark
                            ? "border-white/[0.06] bg-[var(--erp-tone-0e0b11)] hover:-translate-y-0.5 hover:border-emerald-400/20 hover:bg-[var(--erp-tone-120e15)] hover:shadow-[0_22px_55px_rgba(0,0,0,0.32)]"
                            : "border-slate-200 bg-card hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-[0_22px_50px_rgba(15,23,42,0.12)]"
                        } disabled:cursor-not-allowed disabled:opacity-30`}
                      >
                        {/* IMAGE */}
                        <div
                          className={`relative flex h-[142px] items-center justify-center overflow-hidden ${
                            isDark
                              ? "bg-gradient-to-b from-white/[0.025] to-transparent"
                              : "bg-slate-50"
                          }`}
                        >
                          {menu.image ? (
                            <img
                              src={
                                menu.image
                              }
                              alt={
                                menu.name
                              }
                              className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                            />
                          ) : (
                            <>
                              <div className="absolute h-24 w-24 rounded-full bg-emerald-400/[0.035] blur-2xl" />

                              <div
                                className={`relative flex h-20 w-20 items-center justify-center rounded-3xl border text-4xl shadow-xl ${
                                  isDark
                                    ? "border-white/[0.07] bg-[var(--erp-tone-151218)]"
                                    : "border-slate-100 bg-card"
                                }`}
                              >
                                {foodEmoji(
                                  cat
                                )}
                              </div>
                            </>
                          )}

                          {/* STOCK BADGE */}
                          <div className="absolute right-2 top-2">
                            <span
                              className={`rounded-full border px-2 py-1 text-[7px] font-black uppercase backdrop-blur-md ${
                                Number(
                                  menu.stock
                                ) >
                                0
                                  ? isDark
                                    ? "border-emerald-400/15 bg-emerald-400/10 text-emerald-300"
                                    : "border-emerald-200 bg-emerald-50 text-emerald-600"
                                  : "border-red-400/20 bg-red-500/10 text-red-400"
                              }`}
                            >
                              {Number(
                                menu.stock
                              ) >
                              0
                                ? `${menu.stock} STOCK`
                                : "HABIS"}
                            </span>
                          </div>

                          {/* CART QTY */}
                          {inCart && (
                            <div className="absolute left-2 top-2 flex h-7 min-w-7 items-center justify-center rounded-lg bg-emerald-400 px-2 text-[9px] font-black text-slate-950 shadow-lg">
                              {inCart.qty}
                            </div>
                          )}
                        </div>

                        {/* CONTENT */}
                        <div className="p-3">
                          <div className="line-clamp-2 min-h-9 text-[10px] font-black uppercase leading-tight">
                            {menu.name}
                          </div>

                          <div className="mt-1 flex items-center justify-between gap-2">
                            <span className="truncate text-[7px] font-bold uppercase tracking-wider text-slate-500">
                              {cat ===
                              "SIDE"
                                ? "SIDE DISH"
                                : cat}
                            </span>

                            <span
                              className={`flex items-center gap-1 text-[7px] font-black uppercase ${
                                menu.bomReady &&
                                menu.recipeId
                                  ? "text-emerald-400"
                                  : "text-amber-400"
                              }`}
                            >
                              {menu.bomReady &&
                              menu.recipeId ? (
                                <>
                                  <CheckCircle2 className="h-2.5 w-2.5" />
                                  READY
                                </>
                              ) : (
                                <>
                                  <AlertTriangle className="h-2.5 w-2.5" />
                                  BOM
                                </>
                              )}
                            </span>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2">
                            <div>
                              <div className="text-[7px] font-bold uppercase tracking-wider text-slate-500">
                                Harga
                              </div>

                              <div
                                className={`mt-0.5 text-sm font-black ${
                                  isGangnam
                                    ? "text-red-400"
                                    : "text-emerald-500"
                                }`}
                              >
                                {money(
                                  menu.price
                                )}
                              </div>
                            </div>

                            <div
                              className={`flex h-10 w-10 items-center justify-center rounded-xl border transition ${
                                canAdd
                                  ? isGangnam
                                    ? "border-red-400/20 bg-red-500 text-white group-hover:bg-red-400"
                                    : "border-emerald-400/20 bg-emerald-500 text-white group-hover:bg-emerald-400"
                                  : isDark
                                  ? "border-white/[0.06] bg-white/[0.025] text-slate-600"
                                  : "border-slate-100 bg-slate-50 text-slate-300"
                              }`}
                            >
                              <Plus className="h-4 w-4" />
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  }
                )}
              </div>
            ) : (
              <div
                className={`overflow-hidden rounded-[24px] border ${
                  isDark
                    ? "border-white/[0.06] bg-[var(--erp-tone-0e0b11)]"
                    : "border-slate-200 bg-card"
                }`}
              >
                <table className="w-full text-xs">
                  <thead
                    className={`sticky top-0 z-10 text-[8px] font-black uppercase tracking-wider ${
                      isDark
                        ? "bg-[var(--erp-tone-100d13)] text-slate-600"
                        : "bg-slate-50 text-slate-400"
                    }`}
                  >
                    <tr>
                      <th className="px-4 py-3 text-left">
                        Menu
                      </th>

                      <th className="px-4 py-3 text-left">
                        Kategori
                      </th>

                      <th className="px-4 py-3 text-right">
                        Stock
                      </th>

                      <th className="px-4 py-3 text-right">
                        BOM
                      </th>

                      <th className="px-4 py-3 text-right">
                        Harga
                      </th>

                      <th />
                    </tr>
                  </thead>

                  <tbody>
                    {filtered.map(
                      (menu) => {
                        const cat =
                          categoryKey(
                            menu.category,
                            menu.name
                          );

                        const canAdd =
                          Boolean(
                            menu.menuId
                          ) &&
                          Number(
                            menu.stock
                          ) > 0;

                        return (
                          <tr
                            key={
                              menu.menuId ??
                              menu.id
                            }
                            className={`border-t transition ${
                              isDark
                                ? "border-white/[0.05] hover:bg-white/[0.02]"
                                : "border-slate-100 hover:bg-slate-50"
                            }`}
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2.5">
                                <div
                                  className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                                    isDark
                                      ? "bg-white/[0.04]"
                                      : "bg-slate-50"
                                  }`}
                                >
                                  {foodEmoji(
                                    cat
                                  )}
                                </div>

                                <div>
                                  <div className="font-black">
                                    {
                                      menu.name
                                    }
                                  </div>

                                  <div className="mt-0.5 text-[8px] text-slate-500">
                                    {
                                      menu.code
                                    }
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="px-4 py-3 text-[9px] text-slate-500">
                              {cat}
                            </td>

                            <td className="px-4 py-3 text-right font-bold">
                              {menu.stock}
                            </td>

                            <td className="px-4 py-3 text-right">
                              <span
                                className={
                                  menu.bomReady &&
                                  menu.recipeId
                                    ? "text-emerald-400"
                                    : "text-amber-400"
                                }
                              >
                                {menu.bomReady &&
                                menu.recipeId
                                  ? "READY"
                                  : "BELUM ADA"}
                              </span>
                            </td>

                            <td
                              className={`px-4 py-3 text-right font-black ${
                                isGangnam
                                  ? "text-red-400"
                                  : "text-emerald-500"
                              }`}
                            >
                              {money(
                                menu.price
                              )}
                            </td>

                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  add(
                                    menu
                                  )
                                }
                                disabled={
                                  !canAdd
                                }
                                className="rounded-lg bg-emerald-500 px-3 py-2 text-[8px] font-black uppercase text-white transition hover:bg-emerald-400 disabled:opacity-20"
                              >
                                Tambah
                              </button>
                            </td>
                          </tr>
                        );
                      }
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* DESKTOP CART */}
        <div className="hidden min-h-0 xl:flex">
          {cartPanel}
        </div>
      </main>

      {/* =====================================================
          MOBILE CART BUTTON
      ====================================================== */}
      <div className="fixed bottom-[72px] right-4 z-[90] xl:hidden">
        <button
          type="button"
          onClick={() =>
            setMobileCartOpen(
              true
            )
          }
          className="flex items-center gap-3 rounded-2xl border border-emerald-300/20 bg-emerald-500 px-5 py-3.5 text-slate-950 shadow-[0_15px_40px_rgba(16,185,129,0.25)]"
        >
          <div className="relative">
            <ShoppingCart className="h-5 w-5" />

            {itemCount > 0 && (
              <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-slate-950 px-1 text-[7px] font-black text-white">
                {itemCount}
              </span>
            )}
          </div>

          <div className="text-left">
            <div className="text-[7px] font-black uppercase tracking-wider opacity-60">
              Current order
            </div>

            <div className="text-xs font-black">
              {money(total)}
            </div>
          </div>

          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* =====================================================
          FOOTER
      ====================================================== */}
      <footer
        className={`relative z-20 flex h-[62px] shrink-0 items-center gap-2 border-t px-3 ${
          isDark
            ? "border-white/[0.06] bg-[var(--erp-tone-0c090e)]/95"
            : "border-slate-200 bg-white/95"
        }`}
      >
        <button
          type="button"
          onClick={() => setReportOpen(true)}
          className={`hidden h-9 items-center gap-2 rounded-xl border px-4 text-[8px] font-black uppercase tracking-wider transition lg:flex ${
            isDark
              ? "border-white/[0.06] bg-white/[0.025] text-slate-500 hover:text-emerald-300"
              : "border-slate-200 bg-slate-50 text-slate-500 hover:text-emerald-600"
          }`}
        >
          <FileText className="h-3.5 w-3.5" />
          Sales Report
        </button>

        <button
          type="button"
          onClick={() =>
            setHistoryOpen(true)
          }
          className={`hidden h-9 items-center gap-2 rounded-xl border px-4 text-[8px] font-black uppercase tracking-wider transition sm:flex ${
            isDark
              ? "border-white/[0.06] bg-white/[0.025] text-slate-500 hover:text-emerald-300"
              : "border-slate-200 bg-slate-50 text-slate-500 hover:text-emerald-600"
          }`}
        >
          <History className="h-3.5 w-3.5" />
          Transaksi Terakhir
        </button>

        <button
          type="button"
          onClick={() =>
            setHoldOpen(true)
          }
          className={`flex h-9 items-center gap-2 rounded-xl border px-4 text-[8px] font-black uppercase tracking-wider transition ${
            isDark
              ? "border-white/[0.06] bg-white/[0.025] text-slate-500 hover:text-emerald-300"
              : "border-slate-200 bg-slate-50 text-slate-500 hover:text-emerald-600"
          }`}
        >
          <Bookmark className="h-3.5 w-3.5" />

          Hold

          <span className="rounded-full bg-amber-400/10 px-1.5 py-0.5 text-[7px] text-amber-400">
            {activeHolds.length}
          </span>
        </button>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              load(outletId)
            }
            className={`flex h-10 w-10 items-center justify-center rounded-xl border transition ${
              isDark
                ? "border-white/[0.06] bg-white/[0.025] text-slate-500 hover:text-emerald-300"
                : "border-slate-200 bg-card text-slate-500 hover:text-emerald-600"
            }`}
            title="Refresh"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${
                loading
                  ? "animate-spin"
                  : ""
              }`}
            />
          </button>

          {(role === "KASIR" || role === "CASHIER") && (
            <button
              type="button"
              onClick={logout}
              className={`flex h-9 items-center gap-2 rounded-xl border px-4 text-[8px] font-black uppercase tracking-wider transition ${
                isDark
                  ? "border-red-400/10 bg-red-500/[0.06] text-red-300 hover:border-red-400/20 hover:bg-red-500/10"
                  : "border-red-100 bg-red-50 text-red-500 hover:border-red-200 hover:bg-red-100"
              }`}
              title="Logout"
            >
              <CirclePower className="h-3.5 w-3.5" />
              Logout
            </button>
          )}
        </div>
      </footer>

      {/* =====================================================
          MOBILE CART MODAL
      ====================================================== */}
      {mobileCartOpen && (
        <div className="fixed inset-0 z-[110] flex items-end bg-black/75 backdrop-blur-sm xl:hidden">
          <div
            className={`max-h-[94vh] w-full overflow-auto rounded-t-[28px] border-t p-3 ${
              isDark
                ? "border-white/[0.08] bg-[var(--erp-tone-070608)]"
                : "border-slate-200 bg-slate-100"
            }`}
          >
            <div className="mb-2 flex justify-center">
              <div className="h-1 w-10 rounded-full bg-slate-500/30" />
            </div>

            <div className="mb-2 flex justify-end">
              <button
                type="button"
                onClick={() =>
                  setMobileCartOpen(
                    false
                  )
                }
                className="flex h-9 w-9 items-center justify-center rounded-full bg-card text-slate-900 shadow"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {cartPanel}
          </div>
        </div>
      )}

      {/* =====================================================
          AYCE SESSION MODAL
          ====================================================== */}
      {aycePanelOpen && (
        <div className="fixed inset-0 z-[125] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md">
          <div
            className={`w-full max-w-lg overflow-hidden rounded-[28px] border shadow-[0_30px_100px_rgba(0,0,0,0.5)] ${
              isDark
                ? "border-white/[0.08] bg-[var(--erp-tone-0c090f)] text-white"
                : "border-slate-200 bg-card text-slate-900"
            }`}
          >
            <div
              className={`border-b p-5 ${
                isDark
                  ? "border-white/[0.06] bg-gradient-to-r from-red-950/30 to-transparent"
                  : "border-slate-100 bg-slate-50"
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/10">
                    <Utensils className="h-5 w-5 text-red-400" />
                  </div>
                  <div>
                    <div className="text-[8px] font-black uppercase tracking-[0.22em] text-red-400/70">
                      Table Session
                    </div>
                    <div className="text-base font-black">
                      {aycePanelMode === "detail" && ayceSession ? `SESSION ${ayceSession.tableName}` : "BUKA SESSION AYCE BARU"}
                    </div>
                    <div className="mt-0.5 text-[8px] text-slate-500">
                      Meja → Pax → Paket → Timer → Consumption
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setAycePanelOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.04] text-slate-500 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-4 p-5">
              {aycePanelMode === "detail" && ayceSession ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
                      <div className="text-[7px] font-black uppercase tracking-wider text-slate-500">
                        MEJA
                      </div>
                      <div className="mt-1 text-lg font-black">
                        {ayceSession.tableName}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
                      <div className="text-[7px] font-black uppercase tracking-wider text-slate-500">
                        PAX
                      </div>
                      <div className="mt-1 text-lg font-black">
                        {ayceSession.pax} orang
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-red-400/10 bg-red-500/[0.05] p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-[7px] font-black uppercase tracking-wider text-slate-500">
                          PAKET
                        </div>
                        <div className="mt-1 text-sm font-black">
                          {ayceSession.packageName}
                        </div>
                        <div className="mt-1 text-[8px] text-slate-500">
                          {money(ayceSession.packagePrice)} × {ayceSession.pax}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[7px] font-black uppercase tracking-wider text-slate-500">
                          SISA
                        </div>
                        <div
                          className={`mt-1 text-xl font-black tabular-nums ${
                            ayceExpired ? "text-red-400" : "text-emerald-400"
                          }`}
                        >
                          {formatDuration(ayceRemainingSeconds)}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
                    <div className="flex items-end gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="mb-2 text-[7px] font-black uppercase tracking-wider text-slate-500">
                          Durasi Manual / Timer
                        </div>
                        <div className="relative">
                          <Clock3 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-red-400" />
                          <input
                            type="number"
                            min="1"
                            max="1440"
                            value={manualDurationMinutes}
                            onChange={(e) => setManualDurationMinutes(e.target.value)}
                            className={`w-full rounded-xl border py-3 pl-9 pr-3 text-xs font-black outline-none ${
                              isDark ? "border-white/[0.07] bg-white/[0.025] text-white" : "border-slate-200 bg-card text-slate-900"
                            }`}
                          />
                        </div>
                        <div className="mt-1 text-[7px] text-slate-500">Masukkan menit. Maksimal 24 jam.</div>
                      </div>
                      <button
                        type="button"
                        onClick={updateAyceTimer}
                        className="rounded-xl bg-red-600 px-4 py-3 text-[8px] font-black uppercase tracking-wider text-white hover:bg-red-500"
                      >
                        Terapkan
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 text-[7px] font-black uppercase tracking-wider text-slate-500">
                      Consumption
                    </div>
                    <div className="max-h-44 overflow-auto rounded-2xl border border-white/[0.06]">
                      {consumptions.length ? (
                        consumptions.map((entry) => (
                          <div
                            key={entry.id}
                            className="flex items-center justify-between border-b border-white/[0.05] px-3 py-2.5 last:border-b-0"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-[9px] font-black">
                                {entry.name}
                              </div>
                              <div className="text-[7px] text-slate-500">
                                {new Date(entry.orderedAt).toLocaleTimeString(
                                  "id-ID",
                                  { hour: "2-digit", minute: "2-digit" }
                                )}
                              </div>
                            </div>
                            <span className="rounded-full bg-emerald-400/10 px-2 py-1 text-[8px] font-black text-emerald-300">
                              ×{entry.qty}
                            </span>
                          </div>
                        ))
                      ) : (
                        <div className="p-6 text-center text-[9px] text-slate-500">
                          Belum ada consumption.
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="text-[7px] font-black uppercase tracking-wider text-slate-500">Refill / Request Item</div>
                      <button type="button" onClick={openAyceRefill} disabled={ayceExpired} className="rounded-lg bg-amber-500 px-2.5 py-1.5 text-[7px] font-black uppercase tracking-wider text-black disabled:opacity-40">+ Request Refill</button>
                    </div>
                    <div className="max-h-52 overflow-auto rounded-2xl border border-white/[0.06]">
                      {refillRequests.filter((item) => item.sessionId === ayceSession.id).length ? refillRequests.filter((item) => item.sessionId === ayceSession.id).slice().reverse().map((request) => (
                        <div key={request.id} className="border-b border-white/[0.05] px-3 py-3 last:border-b-0">
                          <div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="truncate text-[9px] font-black">{request.name} ×{request.qty}</div><div className="mt-1 text-[7px] text-slate-500">{new Date(request.requestedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })} · {request.staffName}</div></div><span className={`shrink-0 rounded-full px-2 py-1 text-[6px] font-black ${request.status === "PENDING" ? "bg-amber-500/15 text-amber-300" : request.status === "DISERAHKAN" ? "bg-emerald-500/15 text-emerald-300" : "bg-red-500/15 text-red-300"}`}>{request.status}</span></div>
                          {request.status === "PENDING" && <div className="mt-2 flex gap-2"><button type="button" onClick={() => markRefillDelivered(request.id)} className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[6px] font-black uppercase tracking-wider text-white">Tandai Diserahkan</button><button type="button" onClick={() => cancelRefillRequest(request.id)} className="rounded-lg border border-red-400/10 bg-red-500/[0.06] px-2.5 py-1.5 text-[6px] font-black uppercase tracking-wider text-red-300">Batal</button></div>}
                        </div>
                      )) : <div className="p-5 text-center text-[8px] text-slate-500">Belum ada request refill untuk meja ini.</div>}
                    </div>
                    <div className="mt-2 text-[7px] leading-relaxed text-slate-500">Alur: customer info → staff konfirmasi → input item/qty → PENDING → setelah barang benar-benar diberikan, klik <b className="text-emerald-300">Tandai Diserahkan</b>. Baru setelah itu masuk consumption/HPP.</div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setAycePanelOpen(false);
                      closeAyceSession();
                    }}
                    className="w-full rounded-xl bg-red-600 py-3.5 text-[9px] font-black uppercase tracking-wider text-white hover:bg-red-500"
                  >
                    Tutup Session
                  </button>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-[1fr_110px] gap-2">
                    <div>
                      <div className="mb-2 text-[7px] font-black uppercase tracking-wider text-slate-500">
                        Nomor / Nama Meja
                      </div>
                      <input
                        value={tableName}
                        onChange={(e) => setTableName(e.target.value)}
                        placeholder="Contoh: A12"
                        autoFocus
                        className={`w-full rounded-xl border px-4 py-3.5 text-xs font-bold outline-none ${
                          isDark
                            ? "border-white/[0.07] bg-white/[0.025] text-white placeholder:text-slate-600"
                            : "border-slate-200 bg-card placeholder:text-slate-400"
                        }`}
                      />
                    </div>

                    <div>
                      <div className="mb-2 text-[7px] font-black uppercase tracking-wider text-slate-500">
                        Pax
                      </div>
                      <input
                        type="number"
                        min="1"
                        max="50"
                        value={pax}
                        onChange={(e) => setPax(e.target.value)}
                        className={`w-full rounded-xl border px-4 py-3.5 text-xs font-black outline-none ${
                          isDark
                            ? "border-white/[0.07] bg-white/[0.025]"
                            : "border-slate-200 bg-card"
                        }`}
                      />
                    </div>
                  </div>

                  <div className="rounded-2xl border border-red-400/10 bg-red-500/[0.05] p-4">
                    <div className="mb-2 text-[7px] font-black uppercase tracking-wider text-slate-500">
                      TIMER MANUAL
                    </div>
                    <div className="grid grid-cols-[1fr_auto] items-center gap-3">
                      <div>
                        <input
                          type="number"
                          min="1"
                          max="1440"
                          value={manualDurationMinutes}
                          onChange={(e) => setManualDurationMinutes(e.target.value)}
                          placeholder="100"
                          className={`w-full rounded-xl border px-4 py-3 text-sm font-black outline-none ${
                            isDark ? "border-white/[0.07] bg-white/[0.025] text-white" : "border-slate-200 bg-card text-slate-900"
                          }`}
                        />
                        <div className="mt-1 text-[7px] text-slate-500">Bisa diisi sesuai durasi promo / operasional meja.</div>
                      </div>
                      <div className="rounded-xl border border-red-400/10 bg-red-500/10 px-4 py-3 text-center">
                        <div className="text-[6px] font-black uppercase tracking-wider text-red-300/70">Preview</div>
                        <div className="mt-0.5 text-sm font-black text-red-400">{manualDurationMinutes || 0} MIN</div>
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 text-[7px] font-black uppercase tracking-wider text-slate-500">
                      Paket AYCE
                    </div>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {aycePackages.map((pkg) => (
                        <button
                          key={pkg.key}
                          type="button"
                          onClick={() => {
                            setAycePackageKey(pkg.key);
                            setManualDurationMinutes(String(pkg.durationMinutes));
                          }}
                          className={`rounded-2xl border p-3 text-left transition ${
                            aycePackageKey === pkg.key
                              ? "border-red-400/30 bg-red-500 text-white"
                              : isDark
                              ? "border-white/[0.06] bg-white/[0.02] text-slate-400 hover:text-white"
                              : "border-slate-200 bg-card text-slate-500"
                          }`}
                        >
                          <div className="text-[8px] font-black">
                            {pkg.name}
                          </div>
                          <div className="mt-1 text-[10px] font-black">
                            {money(pkg.price)}
                          </div>
                          <div className="mt-0.5 text-[7px] opacity-60">
                            {pkg.durationMinutes} menit / pax
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-red-400/10 bg-red-500/[0.05] p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-[7px] font-black uppercase tracking-wider text-slate-500">
                          Estimasi Paket
                        </div>
                        <div className="mt-1 text-lg font-black text-red-400">
                          {money(
                            selectedAycePackage.price *
                              Math.max(1, Number(pax || 1))
                          )}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[7px] font-black uppercase tracking-wider text-slate-500">
                          Durasi
                        </div>
                        <div className="mt-1 text-sm font-black">
                          {selectedAycePackage.durationMinutes} MIN
                        </div>
                      </div>
                    </div>
                    <div className="mt-2 text-[8px] leading-relaxed text-slate-500">
                      Menu AYCE yang dipesan akan masuk ke consumption dengan
                      harga Rp0. Add-on tetap dihitung sesuai harga menu.
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={startAyceSession}
                    className="w-full rounded-xl bg-red-600 py-3.5 text-[9px] font-black uppercase tracking-wider text-white shadow-lg shadow-red-900/20 hover:bg-red-500"
                  >
                    Mulai Session & Timer
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================
          PREMIUM AYCE REFILL / REQUEST CENTER
      ====================================================== */}
      {refillOpen && ayceSession && (() => {
        const availableRefillMenus = menus.filter((menu) => {
          if (!menu.menuId || Number(menu.stock) <= 0) return false;
          const matchesSearch = !refillSearch.trim() || `${menu.name} ${menu.category} ${menu.code}`.toLowerCase().includes(refillSearch.trim().toLowerCase());
          const matchesCategory = refillCategory === "ALL" || menu.category === refillCategory;
          return matchesSearch && matchesCategory;
        });
        const refillCategories = Array.from(new Set(menus.filter((m) => m.menuId && Number(m.stock) > 0).map((m) => m.category).filter(Boolean)));
        const selectedRefillMenu = menus.find((m) => m.menuId === refillMenuId);
        const sessionRefills = refillRequests.filter((item) => item.sessionId === ayceSession.id);
        const pendingCount = sessionRefills.filter((item) => item.status === "PENDING").length;
        const deliveredCount = sessionRefills.filter((item) => item.status === "DISERAHKAN").length;
        const deliveredQty = sessionRefills.filter((item) => item.status === "DISERAHKAN").reduce((sum, item) => sum + item.qty, 0);
        return (
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md">
            <div className={`flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[30px] border shadow-[0_30px_120px_rgba(0,0,0,0.55)] ${isDark ? "border-white/[0.08] bg-[var(--erp-tone-0c090f)] text-white" : "border-slate-200 bg-card text-slate-900"}`}>
              <div className={`relative shrink-0 overflow-hidden border-b px-5 py-5 ${isDark ? "border-white/[0.06] bg-gradient-to-br from-amber-950/40 via-[var(--erp-tone-100d13)] to-[var(--erp-tone-0c090f)]" : "border-slate-100 bg-gradient-to-br from-amber-50 to-white"}`}>
                <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-amber-400/[0.08] blur-3xl" />
                <div className="relative flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-400/10 ring-1 ring-amber-400/20"><Drumstick className="h-6 w-6 text-amber-300" /></div>
                    <div className="min-w-0">
                      <div className="text-[8px] font-black uppercase tracking-[0.28em] text-amber-400">AYCE SERVICE CONTROL</div>
                      <div className="mt-1 truncate text-xl font-black">REFILL CENTER · MEJA {ayceSession.tableName}</div>
                      <div className="mt-1 text-[8px] text-slate-500">{ayceSession.pax} PAX · {ayceSession.packageName} · Staff {cashier || "Kasir"}</div>
                    </div>
                  </div>
                  <button type="button" onClick={() => setRefillOpen(false)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.04] text-slate-500 hover:text-white"><X className="h-5 w-5" /></button>
                </div>
                <div className="relative mt-4 grid grid-cols-3 gap-2">
                  <div className="rounded-2xl border border-amber-400/10 bg-amber-400/[0.05] px-3 py-2.5"><div className="text-[7px] font-black uppercase tracking-wider text-slate-500">Menunggu</div><div className="mt-1 text-lg font-black text-amber-300">{pendingCount}</div></div>
                  <div className="rounded-2xl border border-emerald-400/10 bg-emerald-400/[0.05] px-3 py-2.5"><div className="text-[7px] font-black uppercase tracking-wider text-slate-500">Diserahkan</div><div className="mt-1 text-lg font-black text-emerald-300">{deliveredCount}</div></div>
                  <div className="rounded-2xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5"><div className="text-[7px] font-black uppercase tracking-wider text-slate-500">Qty Refill</div><div className="mt-1 text-lg font-black">{deliveredQty}</div></div>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-auto p-5">
                {refillStep === "info" ? (
                  <div className="mx-auto max-w-2xl space-y-5 py-4">
                    <div className="rounded-[26px] border border-amber-400/20 bg-gradient-to-br from-amber-500/[0.10] to-transparent p-6">
                      <div className="flex items-start gap-4">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-400/10 text-amber-300"><AlertTriangle className="h-6 w-6" /></div>
                        <div><div className="text-base font-black">KONFIRMASI REFILL CUSTOMER</div><div className="mt-2 text-[10px] leading-relaxed text-slate-400">Sebelum staff memilih daging, pastikan customer sudah menyampaikan item yang ingin direfill dan staff sudah mengonfirmasi permintaannya. Setelah dikonfirmasi, request akan dicatat ke antrean refill meja ini.</div></div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4"><div className="text-[7px] font-black uppercase tracking-wider text-slate-500">MEJA / PAX</div><div className="mt-1 font-black">{ayceSession.tableName} · {ayceSession.pax} PAX</div></div>
                      <div className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4"><div className="text-[7px] font-black uppercase tracking-wider text-slate-500">STAFF</div><div className="mt-1 font-black">{cashier || "Kasir"}</div></div>
                    </div>
                    <div className="flex gap-2"><button type="button" onClick={() => setRefillOpen(false)} className="flex-1 rounded-2xl border border-white/[0.08] bg-white/[0.025] py-3.5 text-[8px] font-black uppercase tracking-wider text-slate-400">Batal</button><button type="button" onClick={confirmAyceRefillInfo} className="flex-[1.7] rounded-2xl bg-amber-400 py-3.5 text-[8px] font-black uppercase tracking-wider text-black shadow-lg shadow-amber-950/20">✓ Customer Sudah Diinfo · Pilih Item</button></div>
                  </div>
                ) : (
                  <div className="grid gap-5 lg:grid-cols-[1.55fr_0.85fr]">
                    <div className="min-w-0">
                      <div className="mb-3 flex items-center justify-between gap-3"><div><div className="text-[8px] font-black uppercase tracking-[0.2em] text-amber-400">STEP 2 · PILIH ITEM</div><div className="mt-1 text-xs font-black">Item refill tersedia</div></div><div className="rounded-xl bg-emerald-400/10 px-2.5 py-1.5 text-[7px] font-black text-emerald-300">{availableRefillMenus.length} ITEM</div></div>
                      <div className="relative mb-3"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" /><input value={refillSearch} onChange={(e) => setRefillSearch(e.target.value)} placeholder="Cari daging / menu..." className={`w-full rounded-2xl border py-3 pl-10 pr-4 text-xs font-bold outline-none ${isDark ? "border-white/[0.07] bg-white/[0.025] text-white placeholder:text-slate-600" : "border-slate-200 bg-card text-slate-900 placeholder:text-slate-400"}`} /></div>
                      <div className="mb-4 flex gap-2 overflow-x-auto pb-1"><button type="button" onClick={() => setRefillCategory("ALL")} className={`shrink-0 rounded-full px-3 py-2 text-[7px] font-black uppercase tracking-wider ${refillCategory === "ALL" ? "bg-amber-400 text-black" : "bg-white/[0.04] text-slate-500"}`}>Semua</button>{refillCategories.map((cat) => <button type="button" key={cat} onClick={() => setRefillCategory(cat)} className={`shrink-0 rounded-full px-3 py-2 text-[7px] font-black uppercase tracking-wider ${refillCategory === cat ? "bg-amber-400 text-black" : "bg-white/[0.04] text-slate-500"}`}>{cat}</button>)}</div>
                      <div className="grid max-h-[54vh] grid-cols-2 gap-3 overflow-auto pr-1 sm:grid-cols-3">
                        {availableRefillMenus.map((menu) => {
                          const selected = refillMenuId === menu.menuId;
                          const priorQty = sessionRefills.filter((r) => r.menuId === menu.menuId && r.status === "DISERAHKAN").reduce((sum, r) => sum + r.qty, 0);
                          return <button type="button" key={menu.menuId} onClick={() => setRefillMenuId(menu.menuId)} className={`group overflow-hidden rounded-[22px] border text-left transition ${selected ? "border-amber-400/60 bg-amber-400/[0.08] ring-2 ring-amber-400/10" : isDark ? "border-white/[0.06] bg-white/[0.02] hover:border-white/[0.12] hover:bg-white/[0.04]" : "border-slate-200 bg-card hover:border-slate-300"}`}>
                            <div className="relative aspect-[1.35/1] overflow-hidden bg-slate-900/20">{menu.image ? <img src={menu.image} alt={menu.name} className="h-full w-full object-cover transition duration-300 group-hover:scale-105" /> : <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-amber-500/10 to-transparent"><Drumstick className="h-9 w-9 text-amber-300/60" /></div>}<div className="absolute left-2 top-2 rounded-full bg-black/65 px-2 py-1 text-[6px] font-black text-white backdrop-blur">STOCK {menu.stock}</div>{selected && <div className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 text-black"><CheckCircle2 className="h-4 w-4" /></div>}</div>
                            <div className="p-3"><div className="truncate text-[9px] font-black">{menu.name}</div><div className="mt-1 truncate text-[7px] text-slate-500">{menu.category || "Menu AYCE"}</div><div className="mt-2 flex items-center justify-between"><span className="text-[6px] font-black uppercase text-amber-300">INCLUDED AYCE</span><span className="text-[6px] text-slate-600">Refill {priorQty}×</span></div></div>
                          </button>;
                        })}
                      </div>
                    </div>

                    <div className="lg:sticky lg:top-0 lg:self-start">
                      <div className={`rounded-[26px] border p-4 ${isDark ? "border-white/[0.07] bg-white/[0.025]" : "border-slate-200 bg-slate-50"}`}>
                        <div className="text-[8px] font-black uppercase tracking-[0.2em] text-slate-500">REQUEST PREVIEW</div>
                        {selectedRefillMenu ? <>
                          <div className="mt-4 flex gap-3"><div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-slate-900/20">{selectedRefillMenu.image ? <img src={selectedRefillMenu.image} alt={selectedRefillMenu.name} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center"><Drumstick className="h-6 w-6 text-amber-300/60" /></div>}</div><div className="min-w-0"><div className="truncate text-sm font-black">{selectedRefillMenu.name}</div><div className="mt-1 text-[7px] text-slate-500">Stock tersedia: {selectedRefillMenu.stock}</div><div className="mt-1 text-[7px] font-black text-amber-300">AYCE · Rp0</div></div></div>
                          <div className="mt-5"><div className="mb-2 text-[7px] font-black uppercase tracking-wider text-slate-500">JUMLAH REFILL</div><div className="flex items-center gap-2"><button type="button" onClick={() => setRefillQty(String(Math.max(1, Number(refillQty || 1) - 1)))} className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.025]"><Minus className="h-4 w-4" /></button><input type="number" min="1" max={Math.max(1, Number(selectedRefillMenu.stock || 1))} value={refillQty} onChange={(e) => setRefillQty(e.target.value)} className={`h-11 flex-1 rounded-xl border px-3 text-center text-base font-black outline-none ${isDark ? "border-white/[0.07] bg-white/[0.025]" : "border-slate-200 bg-card"}`} /><button type="button" onClick={() => setRefillQty(String(Math.min(Number(selectedRefillMenu.stock || 1), Number(refillQty || 1) + 1)))} className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.025]"><Plus className="h-4 w-4" /></button></div><div className="mt-2 flex gap-2">{[1,2,3,5].map((n) => <button type="button" key={n} onClick={() => setRefillQty(String(Math.min(Number(selectedRefillMenu.stock || 1), n)))} className={`flex-1 rounded-lg py-2 text-[7px] font-black ${Number(refillQty) === n ? "bg-amber-400 text-black" : "bg-white/[0.04] text-slate-500"}`}>×{n}</button>)}</div></div>
                          <div className="mt-4 rounded-2xl border border-amber-400/10 bg-amber-400/[0.05] p-3 text-[7px] leading-relaxed text-slate-400"><span className="font-black text-amber-300">PENDING:</span> belum masuk consumption. Setelah daging benar-benar diberikan ke customer, staff wajib menekan <b className="text-emerald-300">Tandai Diserahkan</b>.</div>
                          <button type="button" onClick={submitAyceRefillRequest} className="mt-4 w-full rounded-2xl bg-amber-400 py-3.5 text-[8px] font-black uppercase tracking-wider text-black shadow-lg shadow-amber-950/20">Kirim Request · ×{Math.max(1, Number(refillQty || 1))}</button>
                        </> : <div className="py-12 text-center"><Package className="mx-auto h-9 w-9 text-slate-600" /><div className="mt-3 text-[9px] font-black text-slate-500">Pilih item refill</div><div className="mt-1 text-[7px] text-slate-600">Klik kartu daging/menu di sebelah kiri</div></div>}
                      </div>
                      <button type="button" onClick={() => setRefillStep("info")} className="mt-3 w-full rounded-2xl border border-white/[0.07] bg-white/[0.025] py-3 text-[7px] font-black uppercase tracking-wider text-slate-500">← Kembali ke Konfirmasi Customer</button>
                    </div>
                  </div>
                )}

                {refillStep === "input" && sessionRefills.length > 0 && <div className="mt-6 border-t border-white/[0.06] pt-5"><div className="mb-3 flex items-center justify-between"><div><div className="text-[8px] font-black uppercase tracking-[0.2em] text-slate-500">REFILL QUEUE</div><div className="mt-1 text-xs font-black">Antrean Meja {ayceSession.tableName}</div></div><span className="text-[7px] text-slate-500">{sessionRefills.length} request</span></div><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{sessionRefills.slice().reverse().map((request) => <div key={request.id} className={`rounded-2xl border p-3 ${request.status === "PENDING" ? "border-amber-400/15 bg-amber-400/[0.04]" : request.status === "DISERAHKAN" ? "border-emerald-400/10 bg-emerald-400/[0.03]" : "border-red-400/10 bg-red-400/[0.03]"}`}><div className="flex items-start justify-between gap-2"><div className="min-w-0"><div className="truncate text-[9px] font-black">{request.name} <span className="text-amber-300">×{request.qty}</span></div><div className="mt-1 text-[6px] text-slate-500">{new Date(request.requestedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })} · {request.staffName}</div></div><span className={`shrink-0 rounded-full px-2 py-1 text-[6px] font-black ${request.status === "PENDING" ? "bg-amber-500/15 text-amber-300" : request.status === "DISERAHKAN" ? "bg-emerald-500/15 text-emerald-300" : "bg-red-500/15 text-red-300"}`}>{request.status}</span></div>{request.status === "PENDING" && <div className="mt-3 flex gap-2"><button type="button" onClick={() => markRefillDelivered(request.id)} className="flex-1 rounded-xl bg-emerald-600 py-2 text-[6px] font-black uppercase tracking-wider text-white">✓ Sudah Diberikan</button><button type="button" onClick={() => cancelRefillRequest(request.id)} className="rounded-xl border border-red-400/10 px-3 py-2 text-[6px] font-black uppercase text-red-300">Batal</button></div>}{request.status === "DISERAHKAN" && <div className="mt-2 text-[6px] font-bold text-emerald-400">Consumption tercatat · {request.deliveredAt ? new Date(request.deliveredAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "sudah diserahkan"}</div>}</div>)}</div></div>}
              </div>
            </div>
          </div>
        );
      })()}

      {/* =====================================================
          PAYMENT MODAL
      ====================================================== */}
      {payOpen && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md">
          <div
            className={`w-full max-w-[520px] overflow-hidden rounded-[28px] border shadow-[0_30px_100px_rgba(0,0,0,0.5)] ${
              isDark
                ? "border-white/[0.08] bg-[var(--erp-tone-0e0b10)] text-white"
                : "border-slate-200 bg-card text-slate-900"
            }`}
          >
            {/* PAYMENT HEADER */}
            <div
              className={`relative overflow-hidden border-b px-5 py-4 ${
                isDark
                  ? "border-white/[0.06] bg-gradient-to-br from-emerald-950/60 to-[var(--erp-tone-0e0b10)]"
                  : "border-slate-100 bg-slate-50"
              }`}
            >
              <div className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-emerald-400/[0.06] blur-3xl" />

              <div className="relative flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400/10">
                    <WalletCards className="h-5 w-5 text-emerald-400" />
                  </div>

                  <div>
                    <div className="text-[8px] font-bold uppercase tracking-[0.22em] text-emerald-400/70">
                      Checkout
                    </div>

                    <div className="text-base font-black">
                      PEMBAYARAN
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setPayOpen(
                      false
                    )
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.04] text-slate-500 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="max-h-[78vh] overflow-auto p-5">
              {/* BOM */}
              {missingBomCount >
                0 && (
                <div className="mb-4 flex items-start gap-3 rounded-2xl border border-amber-400/15 bg-amber-400/[0.06] p-4">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />

                  <div>
                    <div className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                      BOM belum siap
                    </div>

                    <div className="mt-1 text-[9px] leading-relaxed text-amber-200/50">
                      Ada{" "}
                      {
                        missingBomCount
                      }{" "}
                      menu yang belum memiliki BOM / Recipe.
                    </div>
                  </div>
                </div>
              )}

              {/* TOTAL */}
              <div
                className={`relative overflow-hidden rounded-[24px] p-5 text-center ${
                  isGangnam
                    ? "bg-gradient-to-br from-red-600 to-red-800 text-white"
                    : "bg-gradient-to-br from-emerald-500 to-teal-500 text-slate-950"
                }`}
              >
                <div className="pointer-events-none absolute -left-10 -top-10 h-32 w-32 rounded-full bg-white/10 blur-3xl" />

                <div className="relative text-[8px] font-bold uppercase tracking-[0.3em] opacity-60">
                  Grand Total
                </div>

                <div className="relative mt-1 text-4xl font-black tracking-tight">
                  {money(total)}
                </div>

                {ayceSession && (
                  <div className="relative mt-2 text-[8px] font-bold opacity-75">
                    MEJA {ayceSession.tableName} · {ayceSession.pax} PAX ·{" "}
                    {ayceSession.packageName}
                  </div>
                )}

                <div className="relative mt-1 text-[8px] font-semibold opacity-50">
                  {itemCount} item ·{" "}
                  {selectedOutlet?.name ||
                    "Outlet"}
                </div>
              </div>

              {/* PAYMENT METHODS */}
              <div className="mt-5">
                <div className="mb-2 text-[8px] font-black uppercase tracking-[0.2em] text-slate-500">
                  Metode Pembayaran
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    [
                      "CASH",
                      Banknote,
                    ],
                    [
                      "QRIS",
                      QrCode,
                    ],
                    [
                      "TRANSFER",
                      Landmark,
                    ],
                  ].map(
                    ([name, Icon]: any) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => {
                          const method = String(name).toUpperCase();
                          setPaymentMethod(
                            method === "QRIS"
                              ? "QRIS"
                              : method === "TRANSFER"
                              ? "TRANSFER"
                              : "CASH"
                          );
                        }}
                        className={`rounded-xl border p-3 transition ${
                          paymentMethod ===
                          name
                            ? isGangnam
                              ? "border-red-400/20 bg-red-500 text-white"
                              : "border-emerald-400/20 bg-emerald-500 text-white"
                            : isDark
                            ? "border-white/[0.06] bg-white/[0.025] text-slate-500 hover:text-white"
                            : "border-slate-200 bg-slate-50 text-slate-500"
                        }`}
                      >
                        <Icon className="mx-auto mb-1.5 h-5 w-5" />

                        <div className="text-[8px] font-black">
                          {name}
                        </div>
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* CUSTOMER */}
              <div className="mt-4">
                <div className="mb-2 text-[8px] font-black uppercase tracking-[0.2em] text-slate-500">
                  Informasi Transaksi
                </div>

                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="text-[7px] font-black uppercase tracking-[0.18em] text-emerald-500">
                        Staff Transaksi *
                      </label>
                      <span className="text-[7px] text-slate-500">
                        Untuk rekap staff
                      </span>
                    </div>
                    <input
                      value={transactionStaffName}
                      onChange={(e) =>
                        setTransactionStaffName(e.target.value)
                      }
                      placeholder="Nama staff yang melakukan transaksi"
                      autoComplete="off"
                      className={`w-full rounded-xl border px-4 py-3 text-xs font-semibold outline-none transition ${
                        isDark
                          ? "border-emerald-400/20 bg-emerald-400/[0.04] text-white placeholder:text-slate-600 focus:border-emerald-400/50"
                          : "border-emerald-200 bg-emerald-50/40 text-slate-900 placeholder:text-slate-400 focus:border-emerald-400"
                      }`}
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 text-[7px] font-black uppercase tracking-[0.18em] text-slate-500">
                      Pelanggan / Meja
                    </div>
                    <input
                      value={customerName}
                      onChange={(e) =>
                        setCustomerName(
                          e.target.value
                        )
                      }
                      placeholder="Nama pelanggan / meja (opsional)"
                      className={`w-full rounded-xl border px-4 py-3 text-xs outline-none transition ${
                        isDark
                          ? "border-white/[0.07] bg-white/[0.025] text-white placeholder:text-slate-600 focus:border-emerald-400/30"
                          : "border-slate-200 bg-card placeholder:text-slate-400 focus:border-emerald-300"
                      }`}
                    />
                  </div>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min="0"
                    value={
                      discount
                    }
                    onChange={(e) =>
                      setDiscount(
                        e.target
                          .value
                      )
                    }
                    placeholder="Diskon"
                    className={`w-full rounded-xl border px-4 py-3 text-xs outline-none ${
                      isDark
                        ? "border-white/[0.07] bg-white/[0.025]"
                        : "border-slate-200 bg-card"
                    }`}
                  />

                  <input
                    type="number"
                    min="0"
                    value={paid}
                    onChange={(e) =>
                      setPaid(
                        e.target
                          .value
                      )
                    }
                    placeholder="Uang diterima"
                    className={`w-full rounded-xl border px-4 py-3 text-xs outline-none ${
                      isDark
                        ? "border-white/[0.07] bg-white/[0.025]"
                        : "border-slate-200 bg-card"
                    }`}
                  />
                </div>
              </div>

              {/* SUMMARY */}
              <div
                className={`mt-5 space-y-2 border-t pt-4 ${
                  isDark
                    ? "border-white/[0.06]"
                    : "border-slate-100"
                }`}
              >
                <div className="flex justify-between text-[10px]">
                  <span className="text-slate-500">
                    {ayceSession ? "Paket + Add-on" : "Subtotal"}
                  </span>
                  <b>
                    {money(
                      subtotal
                    )}
                  </b>
                </div>

                <div className="flex justify-between text-[10px]">
                  <span className="text-slate-500">
                    Service Charge
                  </span>
                  <b>
                    {money(
                      serviceCharge
                    )}
                  </b>
                </div>

                <div className="flex justify-between text-[10px]">
                  <span className="text-slate-500">
                    PPN
                  </span>
                  <b>
                    {money(ppn)}
                  </b>
                </div>

                <div className="flex justify-between text-[10px]">
                  <span className="text-slate-500">
                    Diskon
                  </span>
                  <b className="text-red-400">
                    -{" "}
                    {money(disc)}
                  </b>
                </div>

                <div
                  className={`mt-3 flex items-center justify-between rounded-xl p-3 ${
                    isDark
                      ? "bg-emerald-400/[0.05]"
                      : "bg-emerald-50"
                  }`}
                >
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    Kembalian
                  </span>

                  <b className="text-base font-black text-emerald-400">
                    {money(change)}
                  </b>
                </div>
              </div>

              {/* ACTION */}
              <div className="mt-5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={
                    saveHold
                  }
                  disabled={
                    !cart.length
                  }
                  className={`rounded-xl border py-3.5 text-[9px] font-black uppercase tracking-wider ${
                    isDark
                      ? "border-white/[0.07] bg-white/[0.025] text-slate-400"
                      : "border-slate-200 bg-slate-50 text-slate-500"
                  } disabled:opacity-20`}
                >
                  <Bookmark className="mr-1.5 inline h-4 w-4" />
                  HOLD
                </button>

                <button
                  type="button"
                  onClick={
                    checkout
                  }
                  disabled={
                    saving ||
                    ((paymentMethod === "CASH" ? paidN : total) < total) ||
                    !transactionStaffName.trim() ||
                    missingBomCount >
                      0
                  }
                  className={`rounded-xl py-3.5 text-[9px] font-black uppercase tracking-wider text-white shadow-lg disabled:cursor-not-allowed disabled:opacity-25 ${
                    isGangnam
                      ? "bg-red-600 hover:bg-red-500"
                      : "bg-emerald-500 hover:bg-emerald-400"
                  }`}
                >
                  {saving
                    ? "MEMPROSES..."
                    : missingBomCount >
                      0
                    ? "BOM BELUM SIAP"
                    : ayceSession
                    ? "CLOSE BILL & BAYAR"
                    : "KONFIRMASI & BAYAR"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================
          DAILY POS REPORT MODAL
      ====================================================== */}
      {reportOpen && (
        <div className="fixed inset-0 z-[145] flex items-center justify-center bg-black/85 p-3 backdrop-blur-md">
          <div className={`flex max-h-[95vh] w-full max-w-[1500px] flex-col overflow-hidden rounded-[28px] border shadow-[0_30px_100px_rgba(0,0,0,0.6)] ${isDark ? "border-white/[0.08] bg-[var(--erp-tone-0c090f)] text-white" : "border-slate-200 bg-card text-slate-900"}`}>
            <div className={`report-no-print border-b px-5 py-4 ${isDark ? "border-white/[0.06] bg-gradient-to-r from-emerald-950/40 to-transparent" : "border-slate-100 bg-slate-50"}`}>
              <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                <div>
                  <div className="text-[8px] font-bold uppercase tracking-[0.25em] text-emerald-400">MGB POS • Daily Control Report</div>
                  <div className="mt-1 text-xl font-black">LAPORAN HARIAN POS</div>
                  <div className="mt-1 text-[8px] text-slate-500">Penjualan, pembayaran, pax, staff, dan pemakaian bahan aktual dari StockCard POS_OUT.</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${isDark ? "border-white/[0.07] bg-white/[0.025]" : "border-slate-200 bg-card"}`}>
                    <span className="text-[7px] font-black uppercase tracking-wider text-slate-500">Tanggal</span>
                    <input
                      type="date"
                      value={reportDate}
                      onChange={(e) => { setReportDate(e.target.value); setReportRange("TODAY"); }}
                      className={`bg-transparent text-[9px] font-black outline-none ${isDark ? "text-white" : "text-slate-900"}`}
                    />
                  </label>
                  <button type="button" onClick={() => void loadDailyReportStock()} className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-[8px] font-black uppercase tracking-wider text-emerald-400 hover:bg-emerald-500/15">
                    <RefreshCw className={`h-3.5 w-3.5 ${reportStockLoading ? "animate-spin" : ""}`} />
                    Refresh
                  </button>
                  <button type="button" onClick={copyWhatsappReport} className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-[8px] font-black uppercase tracking-wider transition ${reportCopied ? "border-emerald-400/30 bg-emerald-400/15 text-emerald-300" : isDark ? "border-white/[0.07] bg-white/[0.025] text-slate-300 hover:border-emerald-400/20 hover:text-emerald-300" : "border-slate-200 bg-card text-slate-600 hover:border-emerald-200 hover:text-emerald-600"}`}>
                    <Copy className="h-3.5 w-3.5" />
                    {reportCopied ? "Tersalin" : "Salin"}
                  </button>
                  <button type="button" onClick={openWhatsappReport} className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-3 py-2 text-[8px] font-black uppercase tracking-wider text-white shadow-lg shadow-emerald-900/20 hover:bg-[#20bd5a]">
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp
                  </button>
                  <button type="button" onClick={downloadPdfReport} className="inline-flex items-center gap-2 rounded-xl bg-[var(--erp-tone-281d30)] px-3 py-2 text-[8px] font-black uppercase tracking-wider text-white shadow-lg shadow-emerald-950/20 hover:bg-[var(--erp-tone-372942)]">
                    <Download className="h-3.5 w-3.5" />
                    PDF
                  </button>
                  <button type="button" onClick={() => setReportOpen(false)} className={`flex h-9 w-9 items-center justify-center rounded-xl border ${isDark ? "border-white/[0.07] bg-white/[0.025] text-slate-400" : "border-slate-200 bg-card text-slate-500"}`}>
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <div className={`flex items-center gap-1 rounded-xl border p-1 ${isDark ? "border-white/[0.06] bg-white/[0.02]" : "border-slate-200 bg-card"}`}>
                  {[['TODAY', 'Tanggal Dipilih'], ['ALL', 'Semua Sales']].map(([key, label]) => (
                    <button key={key} type="button" onClick={() => setReportRange(key as "TODAY" | "ALL")} className={`rounded-lg px-3 py-2 text-[8px] font-black ${reportRange === key ? "bg-emerald-500 text-white" : "text-slate-500 hover:text-emerald-500"}`}>{label}</button>
                  ))}
                </div>
                <span className="text-[8px] text-slate-500">{reportRange === "TODAY" ? reportDate : "Semua tanggal"} · {reportSales.length} transaksi · {reportItems} qty item · {reportAyceTransactions} AYCE</span>
              </div>
            </div>

            <div id="pos-sales-report" className="min-h-0 overflow-auto p-5">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
                {[
                  ['OMZET', money(reportTotal)],
                  ['TRANSAKSI', String(reportSales.length)],
                  ['ITEM TERJUAL', String(reportItems)],
                  ['PAX', String(reportPax)],
                  ['DISKON', money(reportDiscount)],
                  ['SERVICE + PPN', money(reportService + reportPpn)],
                ].map(([label,value]) => (
                  <div key={label} className={`rounded-2xl border p-4 ${isDark ? "border-white/[0.06] bg-white/[0.02]" : "border-slate-200 bg-slate-50"}`}>
                    <div className="text-[7px] font-black text-slate-500">{label}</div>
                    <div className="mt-2 text-lg font-black text-emerald-400">{value}</div>
                  </div>
                ))}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
                {[
                  ['CASH', money(reportCash)],
                  ['QRIS', money(reportQris)],
                  ['TRANSFER', money(reportTransfer)],
                  ['AVG / TX', money(reportSales.length ? reportTotal / reportSales.length : 0)],
                  ['AVG / PAX', money(reportAvgPerPax)],
                  ['REGULAR TX', String(reportRegularTransactions)],
                  ['AYCE TX', String(reportAyceTransactions)],
                  ['HPP BAHAN', money(reportConsumptionHpp)],
                ].map(([label,value]) => (
                  <div key={label} className={`rounded-2xl border p-3 ${isDark ? "border-white/[0.06] bg-white/[0.02]" : "border-slate-200 bg-card"}`}>
                    <div className="text-[7px] font-black text-slate-500">{label}</div>
                    <div className="mt-1 text-sm font-black">{value}</div>
                  </div>
                ))}
              </div>

              <section className={`mt-5 overflow-hidden rounded-2xl border ${isDark ? "border-white/[0.06]" : "border-slate-200"}`}>
                <div className={`border-b px-4 py-3 ${isDark ? "border-white/[0.06]" : "border-slate-100"}`}>
                  <div className="text-[9px] font-black uppercase">PAKET KELUAR</div>
                  <div className="text-[7px] text-slate-500">Rekap paket AYCE / paket yang tercatat pada transaksi laporan</div>
                </div>
                <div className="overflow-auto">
                  <table className="w-full min-w-[650px] text-[9px]">
                    <thead className={`${isDark ? "bg-[var(--erp-tone-151218)] text-slate-500" : "bg-slate-100 text-slate-500"}`}>
                      <tr>
                        <th className="p-3 text-left">Nama Paket</th>
                        <th className="p-3 text-right">Qty Paket</th>
                        <th className="p-3 text-right">Pax</th>
                        <th className="p-3 text-right">Nilai Paket</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reportPackageSummary.length ? reportPackageSummary.map((item) => (
                        <tr key={item.name} className={`border-t ${isDark ? "border-white/[0.05]" : "border-slate-100"}`}>
                          <td className="p-3 font-black">{item.name}</td>
                          <td className="p-3 text-right">{item.qty}</td>
                          <td className="p-3 text-right">{item.pax}</td>
                          <td className="p-3 text-right font-black text-emerald-400">{money(item.value)}</td>
                        </tr>
                      )) : (
                        <tr><td colSpan={4} className="p-8 text-center text-slate-500">Belum ada paket tercatat pada laporan.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <div className="mt-4 grid grid-cols-1 gap-5 xl:grid-cols-[1.05fr_1fr]">
                <section className={`overflow-hidden rounded-2xl border ${isDark ? "border-white/[0.06]" : "border-slate-200"}`}>
                  <div className={`flex items-center justify-between border-b px-4 py-3 ${isDark ? "border-white/[0.06]" : "border-slate-100"}`}>
                    <div>
                      <div className="text-[9px] font-black uppercase">STOCK BAHAN — DAGING SAJA</div>
                      <div className="text-[7px] text-slate-500">Sumber: StockCard.trxType = POS_OUT • hanya item daging</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[8px] font-black text-emerald-400">{reportMeatStockSummary.length} bahan daging</div>
                      <div className="text-[7px] text-slate-500">{reportMeatStockSummary.reduce((sum, item) => sum + item.qty, 0).toLocaleString("id-ID", { maximumFractionDigits: 3 })} qty</div>
                    </div>
                  </div>
                  {reportStockError && (
                    <div className="mx-4 mt-3 rounded-xl border border-red-400/20 bg-red-500/5 px-3 py-2 text-[8px] text-red-400">{reportStockError}</div>
                  )}
                  <div className="max-h-[330px] overflow-auto">
                    <table className="w-full text-[9px]">
                      <thead className="sticky top-0 z-10 bg-slate-100/95 text-slate-500 dark:bg-[var(--erp-tone-151218)]/95"><tr><th className="p-3 text-left">#</th><th className="p-3 text-left">Bahan</th><th className="p-3 text-left">Unit</th><th className="p-3 text-right">Stock Awal</th><th className="p-3 text-right">Pemakaian</th><th className="p-3 text-right">Stock Akhir</th><th className="p-3 text-left">Base Unit</th><th className="p-3 text-right">Konversi</th><th className="p-3 text-right">HPP</th></tr></thead>
                      <tbody>
                        {reportStockLoading ? (
                          <tr><td colSpan={9} className="p-8 text-center text-slate-500">Mengambil StockCard POS_OUT...</td></tr>
                        ) : reportMeatStockSummary.length === 0 ? (
                          <tr><td colSpan={9} className="p-8 text-center text-slate-500">Belum ada pemakaian daging POS pada tanggal ini.</td></tr>
                        ) : reportMeatStockSummary.map((item, index) => (
                          <tr key={item.barangId} className={`border-t ${isDark ? "border-white/[0.05]" : "border-slate-100"}`}>
                            <td className="p-3 text-slate-500">{index + 1}</td>
                            <td className="p-3"><div className="font-black">{item.name}</div><div className="text-[7px] text-slate-500">{item.code}</div></td>
                            <td className="p-3 text-slate-500">{item.unit}</td>
                            <td className="p-3 text-right">{item.startStock.toLocaleString("id-ID", { maximumFractionDigits: 3 })}</td>
                            <td className="p-3 text-right font-black text-emerald-400">{item.qty.toLocaleString("id-ID", { maximumFractionDigits: 3 })}</td>
                            <td className="p-3 text-right font-black">{item.endStock.toLocaleString("id-ID", { maximumFractionDigits: 3 })}</td>
                            <td className="p-3 text-slate-500">{item.baseUnit}</td>
                            <td className="p-3 text-right text-slate-500">{item.conversionRate.toLocaleString("id-ID", { maximumFractionDigits: 4 })}x</td>
                            <td className="p-3 text-right font-black">{money(item.hpp)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className={`${isDark ? "bg-white/[0.03]" : "bg-slate-50"}`}>
                        <tr><td colSpan={4} className="p-3 text-right text-[8px] font-black uppercase text-slate-500">Total Pemakaian / HPP</td><td className="p-3 text-right font-black text-emerald-400">{reportConsumptionQty.toLocaleString("id-ID", { maximumFractionDigits: 3 })}</td><td colSpan={3}></td><td className="p-3 text-right font-black text-emerald-400">{money(reportConsumptionHpp)}</td></tr>
                      </tfoot>
                    </table>
                  </div>
                </section>

                <section className={`overflow-hidden rounded-2xl border ${isDark ? "border-white/[0.06]" : "border-slate-200"}`}>
                  <div className={`border-b px-4 py-3 ${isDark ? "border-white/[0.06]" : "border-slate-100"}`}><div className="text-[9px] font-black uppercase">REKAP STAFF</div><div className="text-[7px] text-slate-500">Staff yang melakukan / mencatat transaksi pada laporan</div></div>
                  <div className="max-h-[330px] overflow-auto">
                    <table className="w-full text-[9px]">
                      <thead className="sticky top-0 z-10 bg-slate-100/95 text-slate-500 dark:bg-[var(--erp-tone-151218)]/95"><tr><th className="p-3 text-left">Staff</th><th className="p-3 text-right">Tx</th><th className="p-3 text-right">Qty</th><th className="p-3 text-right">Omzet</th></tr></thead>
                      <tbody>{reportStaffSummary.map((staff) => (
                        <tr key={staff.staff} className={`border-t ${isDark ? "border-white/[0.05]" : "border-slate-100"}`}><td className="p-3 font-bold">{staff.staff}</td><td className="p-3 text-right">{staff.transactions}</td><td className="p-3 text-right">{staff.items}</td><td className="p-3 text-right font-black text-emerald-400">{money(staff.total)}</td></tr>
                      ))}</tbody>
                    </table>
                  </div>
                </section>
              </div>

              <section className={`mt-5 overflow-hidden rounded-2xl border ${isDark ? "border-white/[0.06]" : "border-slate-200"}`}>
                <div className={`border-b px-4 py-3 ${isDark ? "border-white/[0.06] bg-gradient-to-r from-emerald-950/30 to-transparent" : "border-slate-50"}`}>
                  <div className="text-[9px] font-black uppercase">FOOD COST CONTROL</div>
                  <div className="text-[7px] text-slate-500">3 indikator utama: keseluruhan, daging, dan perubahan ratio per kategori bahan</div>
                </div>
                <div className="grid grid-cols-1 gap-3 p-4 md:grid-cols-2 xl:grid-cols-4">
                  <div className={`rounded-2xl border p-4 ${isDark ? "border-white/[0.06] bg-white/[0.02]" : "border-slate-100 bg-slate-50"}`}>
                    <div className="text-[7px] font-black uppercase text-slate-500">1 · FOOD COST KESELURUHAN</div>
                    <div className="mt-2 text-lg font-black text-emerald-400">{money(reportConsumptionHpp)}</div>
                    <div className="mt-1 text-[8px] text-slate-500">Ratio {reportFoodCostRatio.toFixed(2)}% terhadap Net Sales</div>
                  </div>
                  <div className={`rounded-2xl border p-4 ${isDark ? "border-amber-400/10 bg-amber-400/[0.04]" : "border-amber-100 bg-amber-50"}`}>
                    <div className="text-[7px] font-black uppercase text-slate-500">2 · FOOD COST DAGING</div>
                    <div className="mt-2 text-lg font-black text-amber-400">{money(reportMeatHpp)}</div>
                    <div className="mt-1 text-[8px] text-slate-500">Ratio {reportMeatFoodCostRatio.toFixed(2)}% terhadap Net Sales</div>
                  </div>
                  <div className={`rounded-2xl border p-4 ${isDark ? "border-white/[0.06] bg-white/[0.02]" : "border-slate-100 bg-card"}`}>
                    <div className="text-[7px] font-black uppercase text-slate-500">NET SALES</div>
                    <div className="mt-2 text-lg font-black">{money(reportNetSales)}</div>
                    <div className="mt-1 text-[8px] text-slate-500">{reportSales.length} transaksi</div>
                  </div>
                  <div className={`rounded-2xl border p-4 ${isDark ? "border-emerald-400/15 bg-emerald-400/[0.05]" : "border-emerald-100 bg-emerald-50"}`}>
                    <div className="text-[7px] font-black uppercase text-slate-500">MEAT SHARE OF FOOD COST</div>
                    <div className="mt-2 text-lg font-black text-emerald-400">{reportConsumptionHpp > 0 ? ((reportMeatHpp / reportConsumptionHpp) * 100).toFixed(2) : "0.00"}%</div>
                    <div className="mt-1 text-[8px] text-slate-500">Porsi HPP daging dari total HPP bahan</div>
                  </div>
                </div>
                <div className={`border-t px-4 py-3 ${isDark ? "border-white/[0.06]" : "border-slate-100"}`}>
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <div className="text-[8px] font-black uppercase">3 · RATIO PER KATEGORI BAHAN</div>
                      <div className="text-[7px] text-slate-500">Setiap kategori menampilkan ratio aktif, ratio H-1, selisih pp, dan status Naik / Turun / Stabil. Kategori yang H-1 = 0% tetap dibandingkan.</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4">
                    {reportCategorySummary.length ? reportCategorySummary.map((item) => {
                      const comparisonAvailable = reportCategoryComparisonAvailable;
                      const tolerance = 0.005;
                      const up = item.deltaRatio > tolerance;
                      const down = item.deltaRatio < -tolerance;
                      const stable = !up && !down;

                      return (
                        <div
                          key={item.category}
                          className={`rounded-2xl border p-3.5 ${isDark ? "border-white/[0.05] bg-white/[0.018]" : "border-slate-100 bg-card"}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="truncate text-[8px] font-black tracking-wide">
                                {item.category}
                              </div>
                              <div className="mt-0.5 text-[6px] font-bold uppercase tracking-wider text-slate-500">
                                Ratio Food Cost
                              </div>
                            </div>

                            {comparisonAvailable ? (
                              <span
                                className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-[6px] font-black uppercase tracking-wider ${
                                  up
                                    ? "border-red-400/20 bg-red-500/10 text-red-400"
                                    : down
                                    ? "border-emerald-400/20 bg-emerald-500/10 text-emerald-400"
                                    : "border-slate-400/15 bg-slate-400/10 text-slate-400"
                                }`}
                              >
                                {up ? (
                                  <TrendingUp className="h-3 w-3" />
                                ) : down ? (
                                  <TrendingDown className="h-3 w-3" />
                                ) : (
                                  <Minus className="h-3 w-3" />
                                )}
                                {up ? "Naik" : down ? "Turun" : "Stabil"}
                              </span>
                            ) : (
                              <span className="shrink-0 rounded-full border border-slate-400/10 bg-slate-400/5 px-2 py-1 text-[6px] font-black uppercase tracking-wider text-slate-500">
                                Tanpa pembanding
                              </span>
                            )}
                          </div>

                          <div className="mt-3 flex items-end justify-between gap-3">
                            <div>
                              <div className="text-base font-black tabular-nums">
                                {item.ratio.toFixed(2)}%
                              </div>
                              <div className="mt-0.5 text-[6px] font-bold uppercase tracking-wider text-slate-500">
                                Hari ini / periode aktif
                              </div>
                            </div>

                            {comparisonAvailable && (
                              <div className="text-right">
                                <div
                                  className={`text-sm font-black tabular-nums ${
                                    up
                                      ? "text-red-400"
                                      : down
                                      ? "text-emerald-400"
                                      : "text-slate-400"
                                  }`}
                                >
                                  {up ? "+" : ""}
                                  {item.deltaRatio.toFixed(2)} pp
                                </div>
                                <div className="text-[6px] font-bold uppercase tracking-wider text-slate-500">
                                  vs H-1
                                </div>
                              </div>
                            )}
                          </div>

                          <div className={`mt-3 grid grid-cols-2 gap-2 border-t pt-2.5 ${isDark ? "border-white/[0.05]" : "border-slate-100"}`}>
                            <div>
                              <div className="text-[6px] font-bold uppercase tracking-wider text-slate-500">
                                HPP Aktif
                              </div>
                              <div className="mt-0.5 text-[8px] font-black">
                                {money(item.hpp)}
                              </div>
                            </div>

                            <div className="text-right">
                              <div className="text-[6px] font-bold uppercase tracking-wider text-slate-500">
                                Ratio H-1
                              </div>
                              <div className="mt-0.5 text-[8px] font-black">
                                {comparisonAvailable
                                  ? `${item.previousRatio.toFixed(2)}%`
                                  : "—"}
                              </div>
                            </div>
                          </div>

                          <div className="mt-1 text-[7px] text-slate-500">
                            Qty aktif {item.qty.toLocaleString("id-ID", {
                              maximumFractionDigits: 3,
                            })}
                            {" · "}
                            HPP H-1 {comparisonAvailable ? money(item.previousHpp) : "—"}
                          </div>

                          {comparisonAvailable && (
                            <div
                              className={`mt-2 rounded-lg px-2 py-1.5 text-[6px] font-bold ${
                                stable
                                  ? isDark
                                    ? "bg-slate-400/[0.06] text-slate-400"
                                    : "bg-slate-50 text-slate-500"
                                  : up
                                  ? isDark
                                    ? "bg-red-500/[0.07] text-red-300"
                                    : "bg-red-50 text-red-600"
                                  : isDark
                                  ? "bg-emerald-500/[0.07] text-emerald-300"
                                  : "bg-emerald-50 text-emerald-600"
                              }`}
                            >
                              {stable
                                ? `Stabil · H-1 ${item.previousRatio.toFixed(2)}% → ${item.ratio.toFixed(2)}%`
                                : `${up ? "Naik" : "Turun"} · H-1 ${item.previousRatio.toFixed(2)}% → ${item.ratio.toFixed(2)}%`}
                            </div>
                          )}
                        </div>
                      );
                    }) : <div className="col-span-full p-5 text-center text-[8px] text-slate-500">Belum ada data kategori bahan.</div>}
                  </div>
                </div>
              </section>

              <section className={`mt-5 overflow-hidden rounded-2xl border ${isDark ? "border-white/[0.06]" : "border-slate-200"}`}>
                <div className={`border-b px-4 py-3 ${isDark ? "border-white/[0.06]" : "border-slate-100"}`}>
                  <div className="text-[9px] font-black uppercase">DETAIL TRANSAKSI</div>
                  <div className="text-[7px] text-slate-500">Nomor transaksi, staff, meja, pax, item, pembayaran dan komponen total</div>
                </div>
                <div className="overflow-auto">
                  <table className="w-full min-w-[1200px] text-[9px]">
                    <thead className="bg-slate-100 text-slate-500 dark:bg-[var(--erp-tone-151218)]"><tr><th className="p-3 text-left">Tanggal</th><th className="p-3 text-left">No. Transaksi</th><th className="p-3 text-left">Staff</th><th className="p-3 text-left">Tipe</th><th className="p-3 text-left">Meja / Pax</th><th className="p-3 text-left">Item</th><th className="p-3 text-left">Metode</th><th className="p-3 text-right">Diskon</th><th className="p-3 text-right">Service</th><th className="p-3 text-right">PPN</th><th className="p-3 text-right">Total</th></tr></thead>
                    <tbody>{reportSales.map((sale) => {
                      const itemsText = (sale.items || []).map((item) => `${item.menu?.name || item.barang?.name || `Item #${item.id}`} ×${item.qty}`).join(", ") || (sale.ayce ? `Paket AYCE${sale.packageName ? ` — ${sale.packageName}` : sale.packageKey ? ` — ${sale.packageKey}` : ""}` : "Tidak ada item");
                      return (
                        <tr key={sale.id} className={`border-t align-top ${isDark ? "border-white/[0.05]" : "border-slate-100"}`}>
                          <td className="p-3 text-slate-500">{new Date(sale.saleDate).toLocaleString("id-ID")}</td>
                          <td className="p-3 font-black">{sale.number}</td>
                          <td className="p-3 font-bold">{sale.staffName || sale.cashierName || "Staff tidak tercatat"}</td>
                          <td className="p-3"><span className={`rounded-full px-2 py-1 text-[7px] font-black ${sale.ayce ? "bg-red-500/10 text-red-400" : "bg-emerald-500/10 text-emerald-400"}`}>{sale.ayce ? "AYCE" : "REGULAR"}</span></td>
                          <td className="p-3">{sale.tableName || "-"}{sale.pax ? ` / ${sale.pax} pax` : ""}</td>
                          <td className="max-w-[360px] p-3 leading-5">{itemsText}</td>
                          <td className="p-3">{sale.paymentMethod}</td>
                          <td className="p-3 text-right">{money(sale.discount || 0)}</td>
                          <td className="p-3 text-right">{money(sale.serviceCharge || 0)}</td>
                          <td className="p-3 text-right">{money(sale.ppn || 0)}</td>
                          <td className="p-3 text-right font-black text-emerald-400">{money(sale.total)}</td>
                        </tr>
                      );
                    })}</tbody>
                  </table>
                </div>
              </section>

              <section className={`mt-5 overflow-hidden rounded-2xl border ${isDark ? "border-white/[0.06]" : "border-slate-200"}`}>
                <div className={`border-b px-4 py-3 ${isDark ? "border-white/[0.06]" : "border-slate-100"}`}>
                  <div className="text-[9px] font-black uppercase">DETAIL PEMAKAIAN DAGING</div>
                  <div className="text-[7px] text-slate-500">Hanya baris StockCard POS_OUT untuk bahan daging</div>
                </div>
                <div className="max-h-[360px] overflow-auto">
                  <table className="w-full min-w-[950px] text-[9px]">
                    <thead className="sticky top-0 z-10 bg-slate-100 text-slate-500 dark:bg-[var(--erp-tone-151218)]"><tr><th className="p-3 text-left">Waktu</th><th className="p-3 text-left">Referensi</th><th className="p-3 text-left">Bahan</th><th className="p-3 text-right">Qty Out</th><th className="p-3 text-left">Unit</th><th className="p-3 text-right">HPP / Unit</th><th className="p-3 text-right">Total HPP</th></tr></thead>
                    <tbody>{reportStockUsage.filter((row) => row.barang && reportIsMeat(row.barang.name, row.barang.code)).map((row) => (
                      <tr key={row.id} className={`border-t ${isDark ? "border-white/[0.05]" : "border-slate-100"}`}>
                        <td className="p-3 text-slate-500">{new Date(row.trxDate).toLocaleString("id-ID")}</td>
                        <td className="p-3 font-black">{row.trxNumber || (row.referenceId ? `#${row.referenceId}` : "-")}</td>
                        <td className="p-3"><div className="font-bold">{row.barang?.name || "Barang tidak ditemukan"}</div><div className="text-[7px] text-slate-500">{row.barang?.code || "-"}</div></td>
                        <td className="p-3 text-right font-black text-emerald-400">{Number(row.qtyOut || 0).toLocaleString("id-ID", { maximumFractionDigits: 3 })}</td>
                        <td className="p-3">{row.barang?.baseUnit || row.barang?.unit || "-"}</td>
                        <td className="p-3 text-right">{money(row.unitPrice)}</td>
                        <td className="p-3 text-right font-black">{money(row.totalValue || Number(row.qtyOut || 0) * Number(row.unitPrice || 0))}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              </section>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================
          HISTORY MODAL
      ====================================================== */}
      {historyOpen && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md">
          <div
            className={`flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-[28px] border shadow-[0_30px_100px_rgba(0,0,0,0.5)] ${
              isDark
                ? "border-white/[0.08] bg-[var(--erp-tone-0c090f)] text-white"
                : "border-slate-200 bg-card"
            }`}
          >
            {/* HEADER */}
            <div
              className={`relative border-b px-5 py-4 ${
                isDark
                  ? "border-white/[0.06] bg-gradient-to-r from-emerald-950/40 to-transparent"
                  : "border-slate-100 bg-slate-50"
              }`}
            >
              <div className="relative flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400/10">
                    <History className="h-5 w-5 text-emerald-400" />
                  </div>

                  <div>
                    <div className="text-[8px] font-bold uppercase tracking-[0.22em] text-emerald-400/70">
                      Transaction Center
                    </div>

                    <div className="text-base font-black">
                      RIWAYAT TRANSAKSI
                    </div>

                    <div className="mt-0.5 text-[8px] text-slate-500">
                      {sales.length} transaksi tercatat
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setHistoryOpen(
                      false
                    );
                    setSelectedSale(
                      null
                    );
                  }}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.04] text-slate-500 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* SEARCH */}
            <div
              className={`border-b p-4 ${
                isDark
                  ? "border-white/[0.06]"
                  : "border-slate-100"
              }`}
            >
              <div
                className={`relative rounded-xl border ${
                  isDark
                    ? "border-white/[0.07] bg-white/[0.025]"
                    : "border-slate-200 bg-card"
                }`}
              >
                <Search className="absolute left-3 top-3 h-4 w-4 text-slate-500" />

                <input
                  value={
                    historySearch
                  }
                  onChange={(e) =>
                    setHistorySearch(
                      e.target.value
                    )
                  }
                  placeholder="Cari nomor transaksi, pelanggan, metode..."
                  className="w-full bg-transparent py-3 pl-9 pr-4 text-xs outline-none"
                />
              </div>
            </div>

            {/* LIST */}
            <div className="min-h-0 flex-1 overflow-auto">
              {filteredSales.length ? (
                <div className="divide-y divide-white/[0.05]">
                  {filteredSales.map(
                    (sale) => {
                      const PaymentIcon =
                        paymentIcon(
                          sale.paymentMethod
                        );

                      return (
                        <div
                          key={
                            sale.id
                          }
                          className={`grid gap-3 p-4 transition md:grid-cols-[1.15fr_1.5fr_.7fr_1fr_auto] md:items-center ${
                            isDark
                              ? "hover:bg-white/[0.018]"
                              : "hover:bg-slate-50"
                          }`}
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <div className="font-black">
                                {
                                  sale.number
                                }
                              </div>

                              <span className="rounded-full bg-emerald-400/10 px-2 py-0.5 text-[6px] font-black uppercase text-emerald-400">
                                PAID
                              </span>
                            </div>

                            <div className="mt-1 text-[8px] text-slate-500">
                              {new Date(
                                sale.saleDate
                              ).toLocaleString(
                                "id-ID"
                              )}
                            </div>

                            {sale.customerName && (
                              <div className="mt-1 text-[9px] font-semibold text-slate-400">
                                {
                                  sale.customerName
                                }
                              </div>
                            )}
                          </div>

                          <div className="text-[9px] text-slate-500">
                            {sale.items
                              ?.map(
                                (
                                  item
                                ) =>
                                  `${
                                    item
                                      .menu
                                      ?.name ||
                                    item
                                      .barang
                                      ?.name ||
                                    "Item"
                                  } x${
                                    item.qty
                                  }`
                              )
                              .join(
                                ", "
                              ) ||
                              "-"}
                          </div>

                          <div className="flex items-center gap-2 text-[8px] font-black text-slate-400">
                            <PaymentIcon className="h-3.5 w-3.5 text-emerald-400" />
                            {
                              sale.paymentMethod
                            }
                          </div>

                          <div className="text-left font-black text-emerald-400 md:text-right">
                            {money(
                              sale.total
                            )}
                          </div>

                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedSale(
                                  sale
                                )
                              }
                              className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.04] text-slate-500 hover:bg-emerald-400/10 hover:text-emerald-300"
                              title="Detail"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                openReceipt(
                                  sale
                                )
                              }
                              className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-white hover:bg-emerald-400"
                              title="Cetak"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    }
                  )}
                </div>
              ) : (
                <div className="flex min-h-[300px] items-center justify-center">
                  <div className="text-center">
                    <History className="mx-auto h-8 w-8 text-slate-600" />

                    <div className="mt-3 text-xs font-bold text-slate-500">
                      Belum ada transaksi
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* DETAIL */}
            {selectedSale && (
              <div
                className={`max-h-[45vh] overflow-auto border-t p-5 ${
                  isDark
                    ? "border-white/[0.06] bg-[var(--erp-tone-0e0b11)]"
                    : "border-slate-100 bg-slate-50"
                }`}
              >
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <div className="text-[8px] font-bold uppercase tracking-[0.2em] text-emerald-400/70">
                      Transaction Detail
                    </div>

                    <div className="mt-1 text-base font-black">
                      {
                        selectedSale.number
                      }
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setSelectedSale(
                        null
                      )
                    }
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.04] text-slate-500"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                  {[
                    [
                      "TOTAL",
                      money(
                        selectedSale.total
                      ),
                    ],
                    [
                      "BAYAR",
                      money(
                        selectedSale.paidAmount
                      ),
                    ],
                    [
                      "KEMBALIAN",
                      money(
                        selectedSale.changeAmount
                      ),
                    ],
                    [
                      "METODE",
                      selectedSale.paymentMethod,
                    ],
                  ].map(
                    ([label, value]) => (
                      <div
                        key={label}
                        className={`rounded-xl border p-3 ${
                          isDark
                            ? "border-white/[0.06] bg-white/[0.02]"
                            : "border-slate-200 bg-card"
                        }`}
                      >
                        <div className="text-[7px] font-bold uppercase tracking-wider text-slate-500">
                          {label}
                        </div>

                        <div
                          className={`mt-1 text-xs font-black ${
                            label ===
                            "KEMBALIAN"
                              ? "text-emerald-400"
                              : ""
                          }`}
                        >
                          {value}
                        </div>
                      </div>
                    )
                  )}
                </div>

                <div className="mt-4 overflow-hidden rounded-xl border border-white/[0.06]">
                  <table className="w-full text-[10px]">
                    <thead className="bg-white/[0.025] text-[7px] uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="p-3 text-left">
                          Item
                        </th>

                        <th className="p-3 text-right">
                          Qty
                        </th>

                        <th className="p-3 text-right">
                          Harga
                        </th>

                        <th className="p-3 text-right">
                          Subtotal
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {(
                        selectedSale.items ||
                        []
                      ).map(
                        (item) => (
                          <tr
                            key={
                              item.id
                            }
                            className="border-t border-white/[0.05]"
                          >
                            <td className="p-3 font-semibold">
                              {item
                                .menu
                                ?.name ||
                                item
                                  .barang
                                  ?.name ||
                                "Item"}
                            </td>

                            <td className="p-3 text-right">
                              {
                                item.qty
                              }
                            </td>

                            <td className="p-3 text-right text-slate-500">
                              {money(
                                item.unitPrice
                              )}
                            </td>

                            <td className="p-3 text-right font-black">
                              {money(
                                item.subtotal
                              )}
                            </td>
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    openReceipt(
                      selectedSale
                    )
                  }
                  className="mt-4 rounded-xl bg-emerald-500 px-5 py-3 text-[9px] font-black uppercase tracking-wider text-white"
                >
                  <Printer className="mr-1.5 inline h-4 w-4" />
                  Cetak Nota
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================
          HOLD MODAL
      ====================================================== */}
      {holdOpen && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md">
          <div
            className={`max-h-[88vh] w-full max-w-3xl overflow-hidden rounded-[28px] border shadow-[0_30px_100px_rgba(0,0,0,0.5)] ${
              isDark
                ? "border-white/[0.08] bg-[var(--erp-tone-0c090f)] text-white"
                : "border-slate-200 bg-card"
            }`}
          >
            <div
              className={`border-b p-5 ${
                isDark
                  ? "border-white/[0.06]"
                  : "border-slate-100"
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/10">
                    <Bookmark className="h-5 w-5 text-amber-400" />
                  </div>

                  <div>
                    <div className="text-[8px] font-bold uppercase tracking-[0.2em] text-amber-400/70">
                      Saved Orders
                    </div>

                    <div className="text-base font-black">
                      TRANSAKSI HOLD
                    </div>

                    <div className="text-[8px] text-slate-500">
                      {activeHolds.length} order tersimpan
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setHoldOpen(
                      false
                    )
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.04] text-slate-500"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="max-h-[68vh] overflow-auto p-4">
              {activeHolds.length ? (
                activeHolds.map(
                  (hold) => (
                    <div
                      key={
                        hold.id
                      }
                      className={`mb-2.5 rounded-2xl border p-4 transition ${
                        isDark
                          ? "border-white/[0.06] bg-white/[0.018] hover:bg-white/[0.03]"
                          : "border-slate-200 bg-card hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <div className="truncate text-xs font-black">
                              {
                                hold.id
                              }
                            </div>

                            <span className="rounded-full bg-amber-400/10 px-2 py-0.5 text-[6px] font-black uppercase text-amber-400">
                              HOLD
                            </span>
                          </div>

                          <div className="mt-1 text-[8px] text-slate-500">
                            {new Date(
                              hold.createdAt
                            ).toLocaleString(
                              "id-ID"
                            )}
                          </div>

                          <div className="mt-1 text-[8px] text-slate-400">
                            {hold.customerName ||
                              "Tanpa nama"}{" "}
                            ·{" "}
                            {hold.cart.reduce(
                              (
                                sum,
                                x
                              ) =>
                                sum +
                                x.qty,
                              0
                            )}{" "}
                            item
                          </div>
                        </div>

                        <div className="flex shrink-0 gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              resumeHold(
                                hold.id
                              )
                            }
                            className="rounded-xl bg-emerald-500 px-3.5 py-2 text-[8px] font-black uppercase text-white"
                          >
                            <Play className="mr-1 inline h-3 w-3" />
                            Lanjutkan
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              deleteHold(
                                hold.id
                              )
                            }
                            className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-500/10 text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                )
              ) : (
                <div className="flex min-h-[280px] items-center justify-center">
                  <div className="text-center">
                    <Bookmark className="mx-auto h-8 w-8 text-slate-600" />

                    <div className="mt-3 text-xs font-bold text-slate-500">
                      Belum ada transaksi HOLD
                    </div>

                    <div className="mt-1 text-[9px] text-slate-600">
                      Order yang di-HOLD akan muncul di sini
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================
          NOTE MODAL
      ====================================================== */}
      {noteOpen && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md">
          <div
            className={`w-full max-w-md overflow-hidden rounded-[26px] border shadow-2xl ${
              isDark
                ? "border-white/[0.08] bg-[var(--erp-tone-0c090f)] text-white"
                : "border-slate-200 bg-card"
            }`}
          >
            <div className="flex items-center justify-between border-b border-white/[0.06] p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-400/10">
                  <FileText className="h-4 w-4 text-emerald-400" />
                </div>

                <div>
                  <div className="text-[8px] font-bold uppercase tracking-wider text-emerald-400/70">
                    Transaction Note
                  </div>

                  <div className="text-sm font-black">
                    CATATAN NOTA
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  setNoteOpen(
                    false
                  )
                }
                className="text-slate-500 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5">
              <textarea
                value={note}
                onChange={(e) =>
                  setNote(
                    e.target.value
                  )
                }
                rows={5}
                placeholder="Catatan untuk transaksi / meja..."
                className="w-full resize-none rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 text-xs outline-none transition focus:border-emerald-400/30"
              />

              <button
                type="button"
                onClick={() =>
                  setNoteOpen(
                    false
                  )
                }
                className="mt-3 w-full rounded-xl bg-emerald-500 py-3.5 text-[9px] font-black uppercase tracking-wider text-white"
              >
                Simpan Catatan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================
          RECEIPT — 80 MM THERMAL
      ====================================================== */}
      {receiptOpen && receiptSale && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-[var(--erp-tone-0b090c)]/90 p-3 backdrop-blur-md">
          <div className="flex max-h-[94vh] w-full max-w-[430px] flex-col overflow-hidden rounded-[26px] border border-white/10 bg-[var(--erp-tone-161318)] shadow-[0_30px_100px_rgba(0,0,0,0.65)]">
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-4 text-white">
              <div>
                <div className="text-[8px] font-black uppercase tracking-[0.24em] text-emerald-400">
                  Payment completed
                </div>
                <div className="mt-1 text-sm font-black tracking-wide">
                  STRUK PEMBAYARAN
                </div>
                <div className="mt-1 text-[9px] text-slate-400">
                  Thermal receipt · 80 mm
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReceiptOpen(false)}
                aria-label="Tutup struk"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 overflow-y-auto bg-[var(--erp-panel-tone-eceaed)] px-3 py-5 sm:px-5">
              <div
                id="pos-receipt"
                className="receipt-paper mx-auto w-full max-w-[80mm] bg-card px-[6mm] py-[7mm] text-[#252227] shadow-[0_8px_28px_rgba(15,23,42,0.16)]"
              >
                <div className="text-center">
                  {isGangnam && (
                    <div className="text-[10px] font-black tracking-[0.42em] text-[#b52e36]">
                      강남
                    </div>
                  )}
                  <div className="mt-1 text-[23px] font-black leading-none tracking-[-0.055em]">
                    {isGangnam ? "Gangnam BBQ" : "MGB POS"}
                  </div>
                  <div className="mt-1.5 text-[8px] font-extrabold uppercase tracking-[0.24em] text-[#7C747B]">
                    {isGangnam ? "Korean Grill Restaurant" : "Outlet Cashier"}
                  </div>
                  <div className="mt-2 text-[10px] font-semibold text-[#534F57]">
                    {receiptSale.outlet?.name || selectedOutlet?.name || "Outlet"}
                  </div>
                  <div className="mx-auto mt-4 h-px w-full border-t border-dashed border-[#9ca7a2]" />
                  <div className="mt-3 text-[9px] font-black uppercase tracking-[0.2em] text-[#726A71]">
                    Payment Receipt
                  </div>
                  <div className="mt-1 text-[12px] font-black tracking-wide">
                    {receiptSale.number}
                  </div>
                  <div className="mt-1 text-[9px] text-[#726A71]">
                    {new Date(receiptSale.saleDate).toLocaleString("id-ID", {
                      day: "2-digit",
                      month: "long",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1 border-y border-dashed border-[#c6ceca] py-3 text-[9px]">
                  <span className="text-[#77817d]">Kasir</span>
                  <b className="text-right">{receiptMeta.cashierName || receiptSale.cashierName || cashier || "-"}</b>
                  {receiptSale.customerName && (
                    <>
                      <span className="text-[#77817d]">Pelanggan</span>
                      <b className="text-right">{receiptSale.customerName}</b>
                    </>
                  )}
                  {receiptMeta.ayce && (
                    <>
                      <span className="col-span-2 mt-1 rounded-md bg-[#fff1f0] px-2 py-1.5 text-[8px] font-black uppercase tracking-[0.16em] text-[#b52e36]">
                        AYCE · Close Bill
                      </span>
                      <span className="text-[#77817d]">Meja / Pax</span>
                      <b className="text-right">{receiptMeta.tableName} / {receiptMeta.pax}</b>
                      <span className="text-[#77817d]">Paket</span>
                      <b className="text-right">{receiptMeta.packageName}</b>
                      <span className="text-[#77817d]">Durasi</span>
                      <b className="text-right">{receiptMeta.durationMinutes} menit</b>
                    </>
                  )}
                </div>

                <div className="mt-4">
                  <div className="mb-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2 text-[8px] font-black uppercase tracking-[0.13em] text-[#77817d]">
                    <span>Item / Qty × Harga</span>
                    <span>Jumlah</span>
                  </div>
                  <div className="space-y-3">
                    {(receiptSale.items || []).map((item) => (
                      <div key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                        <div className="min-w-0">
                          <div className="break-words text-[11px] font-extrabold leading-snug">
                            {item.menu?.name || item.barang?.name || "Item"}
                          </div>
                          <div className="mt-0.5 text-[9px] text-[#77817d]">
                            {Number(item.qty || 0).toLocaleString("id-ID", { maximumFractionDigits: 3 })} × {money(item.unitPrice)}
                          </div>
                        </div>
                        <div className="whitespace-nowrap pt-0.5 text-right text-[10px] font-black">
                          {money(item.subtotal)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-4 border-t border-dashed border-[#aeb9b4] pt-3 text-[9px]">
                  <div className="flex justify-between py-1">
                    <span className="text-[#726A71]">Subtotal</span>
                    <b>{money(Math.max(0, Number(receiptSale.total || 0) - Number(receiptSale.serviceCharge || 0) - Number(receiptSale.ppn || 0) + Number(receiptSale.discount || 0)))}</b>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-[#726A71]">Diskon</span>
                    <b>- {money(receiptSale.discount || 0)}</b>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-[#726A71]">Service (5%)</span>
                    <b>{money(receiptSale.serviceCharge || 0)}</b>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-[#726A71]">PPN (10%)</span>
                    <b>{money(receiptSale.ppn || 0)}</b>
                  </div>
                  <div className="mt-2 rounded-lg bg-[#f0f4f1] px-3 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[9px] font-black uppercase tracking-[0.16em]">Total</span>
                      <b className="text-[15px] font-black tracking-tight">{money(receiptSale.total)}</b>
                    </div>
                  </div>
                  <div className="mt-3 flex justify-between py-1">
                    <span className="text-[#726A71]">Metode pembayaran</span>
                    <b>{receiptSale.paymentMethod || "CASH"}</b>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-[#726A71]">Bayar</span>
                    <b>{money(receiptSale.paidAmount)}</b>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-[#726A71]">Kembalian</span>
                    <b className="text-[#18744f]">{money(receiptSale.changeAmount)}</b>
                  </div>
                </div>

                {receiptSale.note && (
                  <div className="mt-3 border-t border-dashed border-[#c6ceca] pt-3 text-[9px]">
                    <span className="font-black">Catatan: </span>
                    <span className="break-words">{receiptSale.note}</span>
                  </div>
                )}

                <div className="mt-5 border-t border-dashed border-[#aeb9b4] pt-4 text-center">
                  <div className="text-[10px] font-black uppercase tracking-[0.22em]">
                    Terima Kasih
                  </div>
                  <div className="mt-1 text-[8px] leading-relaxed text-[#77817d]">
                    {receiptMeta.ayce
                      ? "Session AYCE telah ditutup. Sampai jumpa kembali!"
                      : "Terima kasih telah berkunjung. Sampai jumpa kembali!"}
                  </div>
                  {isGangnam && (
                    <div className="mt-2 text-[7px] font-bold uppercase tracking-[0.2em] text-[#b52e36]">
                      Korean Grill · Good Food, Good Moment
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="grid shrink-0 grid-cols-3 gap-2 border-t border-white/10 bg-[var(--erp-tone-161318)] p-4">
              <button
                type="button"
                onClick={() => setReceiptOpen(false)}
                className="rounded-xl border border-white/10 bg-white/[0.04] py-3 text-[9px] font-black uppercase tracking-wider text-slate-300 transition hover:bg-white/10"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={downloadReceiptPdf}
                className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 py-3 text-[9px] font-black uppercase tracking-wider text-emerald-300 transition hover:bg-emerald-400/20"
              >
                <Download className="mr-1 inline h-3.5 w-3.5" />
                PDF 80mm
              </button>
              <button
                type="button"
                onClick={printReceipt}
                className="rounded-xl bg-emerald-500 py-3 text-[9px] font-black uppercase tracking-wider text-white shadow-lg shadow-emerald-950/30 transition hover:bg-emerald-400"
              >
                <Printer className="mr-1 inline h-3.5 w-3.5" />
                Print
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================
          PRINT STYLE
      ====================================================== */}
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden !important;
          }

          #pos-receipt,
          #pos-receipt *,
          #pos-sales-report,
          #pos-sales-report * {
            visibility: visible !important;
          }

          .print-receipt #pos-receipt {
            page: receipt;
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 80mm !important;
            max-width: 80mm !important;
            box-sizing: border-box !important;
            margin: 0 !important;
            padding: 5mm !important;
            background: white !important;
            color: black !important;
            overflow: visible !important;
            max-height: none !important;
            box-shadow: none !important;
          }

          .print-receipt button,
          .print-receipt [data-receipt-no-print] {
            display: none !important;
          }

          @page receipt {
            size: 80mm auto;
            margin: 0;
          }

          .print-receipt #pos-sales-report {
            display: none !important;
          }

          .print-report #pos-receipt {
            display: none !important;
          }

          @page {
            size: A4 landscape;
            margin: 8mm;
          }

          #pos-sales-report {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            background: white !important;
            color: #111827 !important;
            overflow: visible !important;
            max-height: none !important;
            font-size: 8px !important;
          }

          #pos-sales-report section,
          #pos-sales-report .rounded-2xl,
          #pos-sales-report .rounded-xl {
            break-inside: avoid;
            page-break-inside: avoid;
          }

          #pos-sales-report table {
            break-inside: auto;
            page-break-inside: auto;
          }

          #pos-sales-report tr {
            break-inside: avoid;
            page-break-inside: avoid;
          }

          .report-no-print {
            display: none !important;
          }
        }

        ::-webkit-scrollbar {
          width: 5px;
          height: 5px;
        }

        ::-webkit-scrollbar-track {
          background: transparent;
        }

        ::-webkit-scrollbar-thumb {
          background: rgba(100, 116, 139, 0.18);
          border-radius: 999px;
        }

        ::-webkit-scrollbar-thumb:hover {
          background: rgba(100, 116, 139, 0.32);
        }
      `}</style>
    </div>,
    document.body
  );
}
