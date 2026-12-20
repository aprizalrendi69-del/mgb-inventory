
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ElementType } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  LayoutDashboard, CalendarCheck, History, Package, Truck, Users, UserCog,
  ShoppingCart, Tag, ClipboardCheck, ArrowDownToLine, Warehouse,
  Boxes, PackageMinus, ArrowLeftRight, ClipboardList, SlidersHorizontal,
  FileClock, Send, FileText, Settings, FileSpreadsheet, ChevronRight,
  TrendingUp, ArrowDownCircle, Trash2, CreditCard, WalletCards, Factory,
  Utensils, X, Search, Sparkles, Activity, ShieldCheck, ReceiptText,
  ChartNoAxesCombined, Building2, ContactRound, CircleDollarSign,
  ClipboardPenLine, PackageCheck, Store, CookingPot, Banknote,
  FileBarChart, TruckIcon, BadgeCheck, ShoppingBasket,
  Landmark, HandCoins, BellRing, Wallet, Gauge, Receipt,
} from "lucide-react";

type Role =
  | "ADMIN" | "ADMIN_PUSAT" | "MANAGER" | "FINANCE"
  | "PURCHASING" | "GUDANG" | "OUTLET_ADMIN"
  | "KASIR" | "STAFF_OUTLET";

type BadgeKey =
  | "approvalPurchase" | "purchasePayment" | "barangMasuk" | "deliveryOrder"
  | "deliveryRequest" | "barangKeluarPusat" | "suratJalan"
  | "approvalWastePusat"
  | "barangMasukOutlet" | "approvalWasteOutlet"
  | "approvalStockOpname" | "transferOutlet" | "transferGudang";

type IconTone =
  | "emerald" | "teal" | "cyan" | "sky" | "blue"
  | "violet" | "amber" | "orange" | "rose"
  | "indigo" | "slate" | "gold" | "burgundy";

interface User {
  id?: number | string;
  username?: string;
  fullname?: string;
  role?: Role;
  photo?: string | null;
  outletId?: number | null;
}

interface Menu {
  title: string;
  url?: string;
  roles?: Role[];
  header?: boolean;
  icon?: ElementType;
  iconTone?: IconTone;
  badgeKey?: BadgeKey;
  sectionIcon?: ElementType;
}

interface PendingCounts {
  approvalPurchase: number;
  purchasePayment: number;
  barangMasuk: number;
  deliveryOrder: number;
  deliveryRequest: number;
  barangKeluarPusat: number;
  suratJalan: number;
  approvalWastePusat: number;
  barangMasukOutlet: number;
  approvalWasteOutlet: number;
  approvalStockOpname: number;
  transferOutlet: number;
  transferGudang: number;
}

interface MenuSection {
  title: string;
  items: Menu[];
  icon?: ElementType;
}

interface SidebarProps {
  user: User | null;
  open: boolean;
  onClose: () => void;
}

const EMPTY_PENDING_COUNTS: PendingCounts = {
  approvalPurchase: 0,
  purchasePayment: 0,
  barangMasuk: 0,
  deliveryOrder: 0,
  deliveryRequest: 0,
  barangKeluarPusat: 0,
  suratJalan: 0,
  approvalWastePusat: 0,
  barangMasukOutlet: 0,
  approvalWasteOutlet: 0,
  approvalStockOpname: 0,
  transferOutlet: 0,
  transferGudang: 0,
};

const ICON_TONES: Record<IconTone, {
  icon: string;
  bg: string;
  border: string;
  glow: string;
}> = {
  emerald: {
    icon: "text-emerald-600 dark:text-emerald-300",
    bg: "bg-emerald-500/[0.13] dark:bg-emerald-400/[0.13]",
    border: "border-emerald-500/[0.22] dark:border-emerald-300/[0.18]",
    glow: "bg-emerald-400/[0.22]",
  },
  teal: {
    icon: "text-teal-600 dark:text-teal-300",
    bg: "bg-teal-500/[0.13] dark:bg-teal-400/[0.12]",
    border: "border-teal-500/[0.22] dark:border-teal-300/[0.18]",
    glow: "bg-teal-400/[0.21]",
  },
  cyan: {
    icon: "text-cyan-600 dark:text-cyan-300",
    bg: "bg-cyan-500/[0.13] dark:bg-cyan-400/[0.12]",
    border: "border-cyan-500/[0.22] dark:border-cyan-300/[0.18]",
    glow: "bg-cyan-400/[0.21]",
  },
  sky: {
    icon: "text-sky-600 dark:text-sky-300",
    bg: "bg-sky-500/[0.13] dark:bg-sky-400/[0.12]",
    border: "border-sky-500/[0.22] dark:border-sky-300/[0.18]",
    glow: "bg-sky-400/[0.20]",
  },
  blue: {
    icon: "text-blue-600 dark:text-blue-300",
    bg: "bg-blue-500/[0.13] dark:bg-blue-400/[0.12]",
    border: "border-blue-500/[0.22] dark:border-blue-300/[0.18]",
    glow: "bg-blue-400/[0.20]",
  },
  violet: {
    icon: "text-violet-600 dark:text-violet-300",
    bg: "bg-violet-500/[0.13] dark:bg-violet-400/[0.12]",
    border: "border-violet-500/[0.22] dark:border-violet-300/[0.18]",
    glow: "bg-violet-400/[0.21]",
  },
  amber: {
    icon: "text-amber-600 dark:text-amber-300",
    bg: "bg-amber-500/[0.14] dark:bg-amber-400/[0.12]",
    border: "border-amber-500/[0.23] dark:border-amber-300/[0.18]",
    glow: "bg-amber-400/[0.21]",
  },
  orange: {
    icon: "text-orange-600 dark:text-orange-300",
    bg: "bg-orange-500/[0.14] dark:bg-orange-400/[0.12]",
    border: "border-orange-500/[0.23] dark:border-orange-300/[0.18]",
    glow: "bg-orange-400/[0.20]",
  },
  rose: {
    icon: "text-rose-600 dark:text-rose-300",
    bg: "bg-rose-500/[0.13] dark:bg-rose-400/[0.12]",
    border: "border-rose-500/[0.22] dark:border-rose-300/[0.18]",
    glow: "bg-rose-400/[0.21]",
  },
  indigo: {
    icon: "text-indigo-600 dark:text-indigo-300",
    bg: "bg-indigo-500/[0.13] dark:bg-indigo-400/[0.12]",
    border: "border-indigo-500/[0.22] dark:border-indigo-300/[0.18]",
    glow: "bg-indigo-400/[0.20]",
  },
  slate: {
    icon: "text-slate-600 dark:text-slate-300",
    bg: "bg-slate-500/[0.10] dark:bg-slate-300/[0.09]",
    border: "border-slate-500/[0.17] dark:border-slate-300/[0.14]",
    glow: "bg-slate-300/[0.16]",
  },
  gold: {
    icon: "text-yellow-700 dark:text-amber-300",
    bg: "bg-amber-500/[0.15] dark:bg-amber-400/[0.13]",
    border: "border-amber-500/[0.25] dark:border-amber-300/[0.20]",
    glow: "bg-amber-400/[0.23]",
  },
  burgundy: {
    icon: "text-rose-800 dark:text-rose-300",
    bg: "bg-rose-700/[0.12] dark:bg-rose-400/[0.13]",
    border: "border-rose-700/[0.21] dark:border-rose-300/[0.19]",
    glow: "bg-rose-400/[0.22]",
  },
};

const SECTION_PRIORITY_BY_ROLE: Partial<Record<Role, string[]>> = {
  OUTLET_ADMIN: [
    "OUTLET PROCUREMENT & MASTER",
    "OUTLET INVENTORY & STOCK CONTROL",
    "OUTLET DELIVERY & POS",
    "OUTLET REPORTS & ANALYTICS",
    "MANUFACTURING & COST CONTROL",
    "MASTER DATA, HUMAN RESOURCES & ATTENDANCE",
    "FINANCE OVERVIEW & ANALYTICS",
    "FINANCE PAYMENT OPERATIONS",
    "ACCOUNT PAYABLE & DEBT",
    "FINANCE CONFIGURATION",
  ],
  ADMIN: [
    "PROCUREMENT & PURCHASING",
    "WAREHOUSE & CENTRAL INVENTORY",
    "DELIVERY & DISTRIBUTION",
    "MANUFACTURING & COST CONTROL",
    "OUTLET PROCUREMENT & MASTER",
    "OUTLET INVENTORY & STOCK CONTROL",
    "OUTLET DELIVERY & POS",
    "OUTLET REPORTS & ANALYTICS",
    "FINANCE OVERVIEW & ANALYTICS",
    "FINANCE PAYMENT OPERATIONS",
    "ACCOUNT PAYABLE & DEBT",
    "FINANCE CONFIGURATION",
  ],
  ADMIN_PUSAT: [
    "PROCUREMENT & PURCHASING",
    "WAREHOUSE & CENTRAL INVENTORY",
    "DELIVERY & DISTRIBUTION",
    "MANUFACTURING & COST CONTROL",
    "OUTLET PROCUREMENT & MASTER",
    "OUTLET INVENTORY & STOCK CONTROL",
    "OUTLET DELIVERY & POS",
    "OUTLET REPORTS & ANALYTICS",
    "FINANCE OVERVIEW & ANALYTICS",
    "FINANCE PAYMENT OPERATIONS",
    "ACCOUNT PAYABLE & DEBT",
    "FINANCE CONFIGURATION",
  ],
  FINANCE: [
    "FINANCE OVERVIEW & ANALYTICS",
    "FINANCE PAYMENT OPERATIONS",
    "ACCOUNT PAYABLE & DEBT",
    "FINANCE CONFIGURATION",
    "PROCUREMENT & PURCHASING",
    "WAREHOUSE & CENTRAL INVENTORY",
    "DELIVERY & DISTRIBUTION",
  ],
};

const menus: Menu[] = [
  { title: "Dashboard", url: "/dashboard", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "PURCHASING", "GUDANG"], icon: LayoutDashboard, iconTone: "emerald" },
  { title: "Finance Dashboard", url: "/finance/dashboard", roles: ["ADMIN_PUSAT", "FINANCE"], icon: Gauge, iconTone: "gold" },
  { title: "User Activity Monitoring", url: "/user-monitoring", roles: ["ADMIN"], icon: Activity, iconTone: "cyan" },
  { title: "Dashboard Outlet", url: "/outlet/dashboard", roles: ["OUTLET_ADMIN"], icon: Store, iconTone: "teal" },

  {
    title: "FINANCE OVERVIEW & ANALYTICS",
    header: true,
    sectionIcon: ChartNoAxesCombined,
  },
  { title: "Anggaran Pembayaran Harian", url: "/finance/daily-payment", roles: ["ADMIN", "ADMIN_PUSAT", "FINANCE"], icon: CalendarCheck, iconTone: "emerald" },
  { title: "Laporan Finance", url: "/finance/reports", roles: ["ADMIN", "ADMIN_PUSAT", "FINANCE"], icon: FileBarChart, iconTone: "gold" },
  { title: "Financial & Accounting", url: "/financial-report", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "FINANCE"], icon: ChartNoAxesCombined, iconTone: "teal" },

  {
    title: "FINANCE PAYMENT OPERATIONS",
    header: true,
    sectionIcon: HandCoins,
  },
  { title: "Payment", url: "/payment", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "FINANCE"], icon: CreditCard, iconTone: "sky" },
  { title: "Pembayaran Supplier (FIFO)", url: "/payment/supplier", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "FINANCE"], icon: Banknote, iconTone: "emerald" },
  { title: "Petty Cash", url: "/petty-cash", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "OUTLET_ADMIN", "FINANCE"], icon: Wallet, iconTone: "teal" },

  {
    title: "ACCOUNT PAYABLE & DEBT",
    header: true,
    sectionIcon: Receipt,
  },
  { title: "Purchase Payable / Hutang", url: "/purchase-payable", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "OUTLET_ADMIN", "FINANCE"], icon: ReceiptText, iconTone: "gold" },
  { title: "Pengingat Pembayaran Hutang", url: "/pengingat-hutang", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "PURCHASING", "FINANCE"], icon: BellRing, iconTone: "burgundy" },

  {
    title: "FINANCE CONFIGURATION",
    header: true,
    sectionIcon: Landmark,
  },
  { title: "Master Account", url: "/petty-cash/accounts", roles: ["ADMIN", "ADMIN_PUSAT"], icon: CircleDollarSign, iconTone: "gold" },

  { title: "PROCUREMENT & PURCHASING", header: true, sectionIcon: ShoppingBasket },
  { title: "Purchase Order", url: "/purchase", roles: ["ADMIN", "ADMIN_PUSAT"], icon: ShoppingCart, iconTone: "emerald", badgeKey: "purchasePayment" },
  { title: "Approval Purchase", url: "/purchase/approve", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "PURCHASING"], icon: BadgeCheck, iconTone: "burgundy", badgeKey: "approvalPurchase" },
  { title: "Master Harga", url: "/master-harga", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "PURCHASING"], icon: Tag, iconTone: "gold" },
  { title: "Master Supplier", url: "/supplier", roles: ["ADMIN", "ADMIN_PUSAT", "PURCHASING"], icon: Truck, iconTone: "cyan" },

  { title: "WAREHOUSE & CENTRAL INVENTORY", header: true, sectionIcon: Warehouse },
  { title: "Stock Pusat", url: "/stock", roles: ["ADMIN", "ADMIN_PUSAT", "GUDANG"], icon: Warehouse, iconTone: "emerald" },
  { title: "Cost Item Stock Pusat", url: "/inventory", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "GUDANG"], icon: Boxes, iconTone: "teal" },
  { title: "Barang Masuk", url: "/barang-masuk", roles: ["ADMIN", "ADMIN_PUSAT", "GUDANG"], icon: PackageCheck, iconTone: "cyan", badgeKey: "barangMasuk" },
  { title: "Expired Barang Pusat", url: "/expired", roles: ["ADMIN", "ADMIN_PUSAT", "GUDANG"], icon: Package, iconTone: "burgundy" },
  { title: "Stock Opname Pusat", url: "/stock-opname", roles: ["ADMIN", "ADMIN_PUSAT", "GUDANG"], icon: ClipboardPenLine, iconTone: "violet" },
  { title: "Adjustment Stock Pusat", url: "/adjustment", roles: ["ADMIN", "ADMIN_PUSAT", "GUDANG"], icon: SlidersHorizontal, iconTone: "gold" },
  { title: "History Stock Pusat", url: "/history", roles: ["ADMIN", "ADMIN_PUSAT", "GUDANG"], icon: History, iconTone: "slate" },
  { title: "Waste Pusat", url: "/waste", roles: ["ADMIN", "ADMIN_PUSAT", "GUDANG"], icon: Trash2, iconTone: "burgundy" },
  { title: "Approval Waste Pusat", url: "/waste/approval", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER"], icon: ShieldCheck, iconTone: "violet", badgeKey: "approvalWastePusat" },

  { title: "DELIVERY & DISTRIBUTION", header: true, sectionIcon: Truck },
  { title: "Barang Keluar Pusat & Delivery Request", url: "/barang-keluar", roles: ["ADMIN", "ADMIN_PUSAT", "GUDANG"], icon: PackageMinus, iconTone: "orange", badgeKey: "barangKeluarPusat" },
  { title: "Delivery Order", url: "/pengiriman", roles: ["ADMIN", "ADMIN_PUSAT", "GUDANG"], icon: Send, iconTone: "cyan", badgeKey: "deliveryOrder" },
  { title: "Surat Jalan", url: "/surat-jalan", roles: ["ADMIN", "ADMIN_PUSAT", "GUDANG"], icon: FileText, iconTone: "sky", badgeKey: "suratJalan" },

  { title: "MANUFACTURING & COST CONTROL", header: true, sectionIcon: CookingPot },
  { title: "Menu & BOM", url: "/menu", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER"], icon: Utensils, iconTone: "gold" },
  { title: "Manufacture", url: "/manufacture", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "GUDANG", "OUTLET_ADMIN", "STAFF_OUTLET"], icon: Factory, iconTone: "orange" },
  { title: "Cost Control", url: "/cost-control", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "OUTLET_ADMIN"], icon: TrendingUp, iconTone: "emerald" },
  { title: "Review Menyeluruh Outlet", url: "/outlet-review", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "OUTLET_ADMIN", "STAFF_OUTLET"], icon: ClipboardCheck, iconTone: "gold" },
  { title: "Inventory & Cost Control", url: "/inventory-cost-control", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "PURCHASING", "GUDANG", "OUTLET_ADMIN"], icon: Boxes, iconTone: "teal" },

  { title: "OUTLET PROCUREMENT & MASTER", header: true, sectionIcon: Building2 },
  { title: "Purchase Outlet", url: "/outlet/purchase", roles: ["ADMIN", "ADMIN_PUSAT", "OUTLET_ADMIN"], icon: ShoppingCart, iconTone: "emerald" },
  { title: "Transfer Outlet", url: "/outlet/transfer", roles: ["ADMIN", "ADMIN_PUSAT", "OUTLET_ADMIN"], icon: ArrowLeftRight, iconTone: "indigo", badgeKey: "transferOutlet" },
  { title: "Transfer Outlet ke Gudang", url: "/outlet/transfer-gudang", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "GUDANG", "OUTLET_ADMIN"], icon: TruckIcon, iconTone: "orange", badgeKey: "transferGudang" },
  { title: "Master Barang Outlet", url: "/outlet/master-barang", roles: ["ADMIN", "ADMIN_PUSAT", "OUTLET_ADMIN"], icon: Package, iconTone: "teal" },

  { title: "OUTLET INVENTORY & STOCK CONTROL", header: true, sectionIcon: Boxes },
  { title: "Inventory Outlet", url: "/outlet/inventory", roles: ["ADMIN", "OUTLET_ADMIN"], icon: Boxes, iconTone: "emerald" },
  { title: "Stock Outlet", url: "/outlet/stock", roles: ["ADMIN", "ADMIN_PUSAT", "OUTLET_ADMIN"], icon: Warehouse, iconTone: "teal" },
  { title: "Stock Awal Outlet", url: "/outlet/stock-awal", roles: ["ADMIN", "ADMIN_PUSAT"], icon: PackageCheck, iconTone: "gold" },
  { title: "Barang Masuk Outlet", url: "/outlet/barang-masuk", roles: ["ADMIN", "ADMIN_PUSAT", "OUTLET_ADMIN"], icon: ArrowDownToLine, iconTone: "cyan", badgeKey: "barangMasukOutlet" },
  { title: "Barang Keluar Outlet", url: "/outlet/barang-keluar", roles: ["ADMIN", "ADMIN_PUSAT", "OUTLET_ADMIN"], icon: ArrowDownCircle, iconTone: "orange" },
  { title: "Waste Outlet", url: "/outlet/waste", roles: ["ADMIN", "ADMIN_PUSAT", "OUTLET_ADMIN"], icon: Trash2, iconTone: "burgundy" },
  { title: "Approval Waste Outlet", url: "/outlet/waste/approval", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER"], icon: ShieldCheck, iconTone: "violet", badgeKey: "approvalWasteOutlet" },
  { title: "Stock Opname Outlet", url: "/outlet/stock-opname", roles: ["ADMIN", "ADMIN_PUSAT", "OUTLET_ADMIN"], icon: ClipboardPenLine, iconTone: "violet" },
  { title: "Approval Stock Opname", url: "/outlet/stock-opname/approval", roles: ["ADMIN", "ADMIN_PUSAT", "OUTLET_ADMIN"], icon: ClipboardCheck, iconTone: "cyan", badgeKey: "approvalStockOpname" },
  { title: "Adjustment Outlet", url: "/outlet/adjustment", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "OUTLET_ADMIN"], icon: SlidersHorizontal, iconTone: "gold" },
  { title: "History Stock Outlet", url: "/outlet/history-stock", roles: ["ADMIN", "ADMIN_PUSAT", "OUTLET_ADMIN"], icon: History, iconTone: "slate" },

  { title: "OUTLET DELIVERY & POS", header: true, sectionIcon: ShoppingCart },
  { title: "Delivery Request To Gudang Pusat", url: "/outlet/delivery-request", roles: ["ADMIN", "ADMIN_PUSAT", "OUTLET_ADMIN"], icon: Truck, iconTone: "cyan" },
  { title: "POS Outlet", url: "/outlet/pos", roles: ["ADMIN", "ADMIN_PUSAT", "KASIR"], icon: ShoppingCart, iconTone: "burgundy" },

  { title: "OUTLET REPORTS & ANALYTICS", header: true, sectionIcon: FileBarChart },
  { title: "Laporan Pemakaian Items Outlet", url: "/outlet/laporan/pemakaian", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "OUTLET_ADMIN"], icon: ChartNoAxesCombined, iconTone: "teal" },
  { title: "Laporan Barang Masuk Outlet", url: "/outlet/laporan/barang-masuk", roles: ["ADMIN", "ADMIN_PUSAT", "OUTLET_ADMIN"], icon: FileText, iconTone: "cyan" },
  { title: "Laporan Purchase Outlet", url: "/outlet/laporan/purchase", roles: ["ADMIN", "ADMIN_PUSAT", "OUTLET_ADMIN"], icon: ReceiptText, iconTone: "emerald" },
  { title: "Laporan Barang Keluar Outlet", url: "/outlet/laporan/barang-keluar", roles: ["ADMIN", "ADMIN_PUSAT", "OUTLET_ADMIN"], icon: PackageMinus, iconTone: "orange" },
  { title: "Perbandingan Harga Supplier Outlet", url: "/outlet/laporan/perbandingan-harga-supplier", roles: ["ADMIN", "ADMIN_PUSAT", "OUTLET_ADMIN"], icon: ArrowLeftRight, iconTone: "gold" },
  { title: "Laporan Delivery Outlet", url: "/outlet/laporan/delivery", roles: ["ADMIN", "ADMIN_PUSAT", "OUTLET_ADMIN"], icon: Truck, iconTone: "cyan" },
  { title: "Laporan Stock Outlet", url: "/outlet/laporan/stock", roles: ["ADMIN", "ADMIN_PUSAT", "OUTLET_ADMIN"], icon: FileBarChart, iconTone: "violet" },

  { title: "MASTER DATA, HUMAN RESOURCES & ATTENDANCE", header: true, sectionIcon: ContactRound },
  { title: "Master Barang", url: "/master-barang", roles: ["ADMIN", "ADMIN_PUSAT", "PURCHASING"], icon: Package, iconTone: "emerald" },
  { title: "Master Customer", url: "/customer", roles: ["ADMIN", "ADMIN_PUSAT"], icon: Users, iconTone: "violet" },
  { title: "Master User", url: "/master/user", roles: ["ADMIN", "ADMIN_PUSAT", "OUTLET_ADMIN"], icon: UserCog, iconTone: "indigo" },
  { title: "Master Outlet", url: "/master/outlet", roles: ["ADMIN", "ADMIN_PUSAT"], icon: Building2, iconTone: "gold" },
  { title: "Master Karyawan", url: "/employee", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER"], icon: ContactRound, iconTone: "burgundy" },

  { title: "Dashboard Absensi", url: "/attendance/dashboard", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "GUDANG", "OUTLET_ADMIN"], icon: ChartNoAxesCombined, iconTone: "cyan" },
  { title: "Attendance", url: "/attendance", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "GUDANG", "OUTLET_ADMIN"], icon: CalendarCheck, iconTone: "sky" },
  { title: "Riwayat Absensi", url: "/attendance/history", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "GUDANG", "OUTLET_ADMIN"], icon: History, iconTone: "violet" },
  { title: "Laporan Attendance", url: "/laporan/attendance", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "OUTLET_ADMIN"], icon: FileBarChart, iconTone: "gold" },

  { title: "REPORTS & ANALYTICS PUSAT", header: true, sectionIcon: ChartNoAxesCombined },
  { title: "Laporan To Owner", url: "/laporan/owner", roles: ["ADMIN", "MANAGER"], icon: TrendingUp, iconTone: "gold" },
  { title: "Laporan Purchase", url: "/laporan/purchase", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "PURCHASING", "GUDANG"], icon: ReceiptText, iconTone: "emerald" },
  { title: "Laporan Barang Masuk", url: "/laporan/barang-masuk", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "GUDANG"], icon: ArrowDownToLine, iconTone: "teal" },
  { title: "Laporan Barang Keluar", url: "/laporan/barang-keluar", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "GUDANG"], icon: PackageMinus, iconTone: "orange" },
  { title: "Laporan Inventory", url: "/laporan/inventory", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER"], icon: Boxes, iconTone: "emerald" },
  { title: "Laporan Supplier", url: "/laporan/supplier", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "PURCHASING"], icon: Truck, iconTone: "cyan" },
  { title: "Laporan Customer", url: "/laporan/customer", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "PURCHASING"], icon: Users, iconTone: "violet" },
  { title: "Laporan Stock Opname", url: "/laporan/stock-opname", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER", "GUDANG"], icon: ClipboardList, iconTone: "gold" },

  { title: "INTEGRATIONS", header: true, sectionIcon: FileSpreadsheet },
  { title: "Google Sheets Integration", url: "/integrations/google-sheets", roles: ["ADMIN", "ADMIN_PUSAT", "MANAGER"], icon: FileSpreadsheet, iconTone: "emerald" },

  { title: "SETTINGS", header: true, sectionIcon: Settings },
  { title: "Pengaturan", url: "/pengaturan", roles: ["ADMIN", "ADMIN_PUSAT"], icon: Settings, iconTone: "slate" },
];

export function canAccessMenuPath(
  role: string | undefined,
  pathname: string,
): boolean {
  const normalizedRole = String(role || "").trim().toUpperCase();
  if (!normalizedRole) return false;

  const normalizedPath =
    pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

  // FINANCE dapat membuka daftar dan detail Purchase Pusat
  // untuk memantau serta memproses pembayaran. Subhalaman
  // pembuatan/edit/approval tetap dibatasi.
  if (
    normalizedRole === "FINANCE" &&
    (
      normalizedPath === "/purchase" ||
      /^\/purchase\/[^/]+$/.test(normalizedPath)
    )
  ) {
    return true;
  }

  if (
    normalizedRole === "FINANCE" &&
    (
      normalizedPath === "/outlet/purchase" ||
      normalizedPath.startsWith("/outlet/purchase/")
    )
  ) {
    return true;
  }

  const matchingMenus = menus
    .filter((menu) => {
      if (!menu.url || menu.header) return false;
      const menuPath =
        menu.url.length > 1 ? menu.url.replace(/\/+$/, "") : menu.url;

      return normalizedPath === menuPath ||
        normalizedPath.startsWith(`${menuPath}/`);
    })
    .sort((a, b) => b.url!.length - a.url!.length);

  const matchedMenu = matchingMenus[0];
  if (!matchedMenu) return false;

  return Boolean(matchedMenu.roles?.includes(normalizedRole as Role));
}

function normalizeCount(value: unknown): number {
  const n = Number(value ?? 0);
  return !Number.isFinite(n) || n <= 0 ? 0 : Math.floor(n);
}

function isActivePath(pathname: string, url?: string): boolean {
  return Boolean(url && (pathname === url || pathname.startsWith(`${url}/`)));
}

export default function Sidebar({ user, open, onClose }: SidebarProps) {
  const pathname = usePathname();
  const rawRole = String(user?.role || "").trim().toUpperCase();
  const role = (rawRole === "ADMIN_OUTLET" ? "OUTLET_ADMIN" : rawRole) as Role | undefined;

  const [pendingCounts, setPendingCounts] =
    useState<PendingCounts>(EMPTY_PENDING_COUNTS);
  const [menuSearch, setMenuSearch] = useState("");
  const [activeSectionTitle, setActiveSectionTitle] =
    useState<string | null>(null);

  const [companyBrand, setCompanyBrand] = useState<{
    name: string;
    logo: string | null;
  }>({
    name: "PT. Mitra Garam Bogatama",
    logo: null,
  });

  useEffect(() => {
    let cancelled = false;

    const loadCompanyBrand = async () => {
      try {
        const response = await fetch("/api/company", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: {
            Accept: "application/json",
            "Cache-Control": "no-cache",
          },
        });

        if (!response.ok) {
          throw new Error(`Gagal memuat identitas perusahaan (${response.status})`);
        }

        const payload = await response.json();
        const company = payload?.data;

        if (!company || cancelled) return;

        setCompanyBrand({
          name:
            typeof company.name === "string" && company.name.trim()
              ? company.name.trim()
              : "PT. Mitra Garam Bogatama",
          logo:
            typeof company.logo === "string" && company.logo.trim()
              ? company.logo.trim()
              : null,
        });
      } catch (error) {
        console.error("SIDEBAR COMPANY BRAND FETCH ERROR:", error);
      }
    };

    void loadCompanyBrand();
    return () => { cancelled = true; };
  }, []);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const loadPendingCounts = useCallback(async () => {
    if (!user?.id) {
      setPendingCounts(EMPTY_PENDING_COUNTS);
      return;
    }

    try {
      const response = await fetch("/api/sidebar/pending-counts", {
        method: "GET",
        cache: "no-store",
        credentials: "include",
        headers: {
          Accept: "application/json",
          "Cache-Control": "no-cache",
        },
      });

      if (!response.ok) {
        console.error("SIDEBAR PENDING COUNTS HTTP ERROR:", response.status);
        return;
      }

      const data = await response.json();
      if (!data?.success) {
        console.error("SIDEBAR PENDING COUNTS API ERROR:", data?.message);
        return;
      }

      const c = data?.counts ?? {};

      setPendingCounts({
        approvalPurchase: normalizeCount(c.approvalPurchase),
        purchasePayment: normalizeCount(c.purchasePayment),
        barangMasuk: normalizeCount(c.barangMasuk),
        deliveryOrder: normalizeCount(c.deliveryOrder),
        deliveryRequest: normalizeCount(c.deliveryRequest),
        barangKeluarPusat: normalizeCount(c.barangKeluarPusat),
        suratJalan: normalizeCount(c.suratJalan),
        approvalWastePusat: normalizeCount(c.approvalWastePusat),
        barangMasukOutlet: normalizeCount(c.barangMasukOutlet),
        approvalWasteOutlet: normalizeCount(c.approvalWasteOutlet),
        approvalStockOpname: normalizeCount(c.approvalStockOpname),
        transferOutlet: normalizeCount(c.transferOutlet),
        transferGudang: normalizeCount(c.transferGudang),
      });
    } catch (error) {
      console.error("SIDEBAR PENDING COUNTS FETCH ERROR:", error);
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) {
      setPendingCounts(EMPTY_PENDING_COUNTS);
      return;
    }

    void loadPendingCounts();
    const id = window.setInterval(() => {
      void loadPendingCounts();
    }, 15000);

    return () => window.clearInterval(id);
  }, [user?.id, user?.role, user?.outletId, loadPendingCounts]);

  useEffect(() => {
    const refresh = () => void loadPendingCounts();
    window.addEventListener("erp:refresh-sidebar-counts", refresh);
    return () => window.removeEventListener("erp:refresh-sidebar-counts", refresh);
  }, [loadPendingCounts]);

  useEffect(() => {
    const visibility = () => {
      if (document.visibilityState === "visible") void loadPendingCounts();
    };
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, [loadPendingCounts]);

  const roleFilteredMenus = useMemo(
    () => menus.filter((menu) => {
      if (menu.header) return true;
      return Boolean(menu.roles && role && menu.roles.includes(role));
    }),
    [role],
  );

  const { standaloneMenus, sections } = useMemo(() => {
    const standalone: Menu[] = [];
    const grouped: MenuSection[] = [];
    let current: MenuSection | null = null;

    for (const menu of roleFilteredMenus) {
      if (menu.header) {
        if (current?.items.length) grouped.push(current);
        current = {
          title: menu.title,
          items: [],
          icon: menu.sectionIcon,
        };
      } else if (current) {
        current.items.push(menu);
      } else {
        standalone.push(menu);
      }
    }

    if (current?.items.length) grouped.push(current);

    // Urutan kategori mengikuti prioritas role.
    // Kategori yang tidak masuk daftar prioritas tetap mempertahankan
    // urutan aslinya sehingga tidak ada menu yang hilang.
    const priority = role
      ? SECTION_PRIORITY_BY_ROLE[role] ?? []
      : [];

    const priorityIndex = (title: string) => {
      const index = priority.indexOf(title);
      return index === -1 ? Number.MAX_SAFE_INTEGER : index;
    };

    const sortedSections = [...grouped].sort(
      (a, b) => priorityIndex(a.title) - priorityIndex(b.title),
    );

    return {
      standaloneMenus: standalone,
      sections: sortedSections,
    };
  }, [roleFilteredMenus, role]);

  const query = menuSearch.trim().toLowerCase();
  const hasSearch = query.length > 0;

  const searchMatches = useCallback(
    (menu: Menu) =>
      !query ||
      menu.title.toLowerCase().includes(query) ||
      Boolean(menu.url?.toLowerCase().includes(query)),
    [query],
  );

  const filteredStandaloneMenus = useMemo(
    () => standaloneMenus.filter(searchMatches),
    [standaloneMenus, searchMatches],
  );

  const filteredSections = useMemo(
    () => sections
      .map((section) => ({
        ...section,
        items: section.items.filter(searchMatches),
      }))
      .filter((section) => section.items.length > 0),
    [sections, searchMatches],
  );

  const searchResultCount =
    filteredStandaloneMenus.length +
    filteredSections.reduce((sum, section) => sum + section.items.length, 0);

  const openSection = useCallback((title: string) => {
    setActiveSectionTitle((current) => current === title ? null : title);
  }, []);

  const activeSection = useMemo(
    () => filteredSections.find(
      (section) => section.title === activeSectionTitle,
    ) ?? null,
    [filteredSections, activeSectionTitle],
  );

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (activeSectionTitle) {
          setActiveSectionTitle(null);
          return;
        }
        if (menuSearch) {
          setMenuSearch("");
          return;
        }
      }

      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };

    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [menuSearch, activeSectionTitle]);

  useEffect(() => {
    if (!open) {
      setMenuSearch("");
      setActiveSectionTitle(null);
    }
  }, [open]);

  const displayName = user?.fullname || user?.username || "User";

  const initials =
    displayName.split(" ").filter(Boolean).slice(0, 2)
      .map((word) => word.charAt(0)).join("").toUpperCase() || "U";

  const roleLabel =
    role === "ADMIN_PUSAT" ? "ADMIN PUSAT" :
    role === "OUTLET_ADMIN" ? "OUTLET ADMIN" :
    role === "STAFF_OUTLET" ? "STAFF OUTLET" :
    role || "USER";

  const getBadgeValue = (key?: BadgeKey) =>
    key ? normalizeCount(pendingCounts[key]) : 0;

  const renderMenuItem = (menu: Menu) => {
    if (!menu.url) return null;

    const active = isActivePath(pathname, menu.url);
    const Icon = menu.icon || Package;
    const tone = ICON_TONES[menu.iconTone || "emerald"];
    const badgeValue = getBadgeValue(menu.badgeKey);

    return (
      <Link
        key={menu.url}
        href={menu.url}
        onClick={() => {
          if (pathname !== menu.url) {
            window.dispatchEvent(new CustomEvent("erp:navigation-start"));
          }
          onClose();
        }}
        aria-current={active ? "page" : undefined}
        className={`group relative mb-1 flex min-h-[45px] items-center overflow-hidden rounded-xl border px-2.5 transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#06251A] ${
          active
            ? "border-emerald-500/20 bg-emerald-500/[0.10] text-emerald-950 shadow-sm dark:border-emerald-300/15 dark:bg-gradient-to-r dark:from-emerald-300/[0.13] dark:via-emerald-400/[0.07] dark:to-transparent dark:text-white dark:shadow-[0_8px_25px_rgba(0,0,0,0.16)]"
            : "border-transparent text-slate-600 hover:border-emerald-500/15 hover:bg-emerald-500/[0.055] hover:text-emerald-950 dark:text-emerald-100/60 dark:hover:border-emerald-100/[0.08] dark:hover:bg-emerald-100/[0.035] dark:hover:text-white"
        }`}
      >
        {active && (
          <>
            <span className="absolute left-0 top-1/2 h-7 w-[3px] -translate-y-1/2 rounded-r-full bg-emerald-500 dark:bg-emerald-300 dark:shadow-[0_0_15px_rgba(52,211,153,0.8)]" />
            <span className="pointer-events-none absolute -right-8 top-1/2 h-24 w-24 -translate-y-1/2 rounded-full bg-emerald-400/[0.08] blur-xl" />
          </>
        )}

        <span
          className={`relative flex h-[34px] w-[34px] shrink-0 items-center justify-center overflow-hidden rounded-[11px] border saturate-125 brightness-105 transition-colors duration-200 ${
            active
              ? "border-emerald-500/20 bg-gradient-to-br from-emerald-500/[0.16] to-emerald-400/[0.07] text-emerald-700 dark:border-emerald-200/[0.18] dark:from-emerald-300/[0.20] dark:to-emerald-400/[0.07] dark:text-emerald-200"
              : `${tone.bg} ${tone.border} ${tone.icon}`
          }`}
        >
          {!active && (
            <span className={`pointer-events-none absolute -right-2 -top-2 h-6 w-6 rounded-full ${tone.glow} blur-sm`} />
          )}
          <Icon
            aria-hidden="true"
            size={17.5}
            strokeWidth={2}
            className="relative z-10 transition-transform duration-150 group-hover:scale-110"
          />
        </span>

        <span
          className={`relative ml-2.5 min-w-0 flex-1 truncate text-[10.5px] leading-4 transition-colors duration-150 ${
            active ? "font-bold text-emerald-950 dark:text-white" : "font-medium"
          }`}
        >
          {menu.title}
        </span>

        {badgeValue > 0 && (
          <span
            aria-label={`${badgeValue} pending`}
            className="relative mr-1 flex h-[23px] min-w-[23px] shrink-0 items-center justify-center rounded-full border border-emerald-600/20 bg-emerald-100 px-1.5 text-[9px] font-black leading-none text-emerald-950 shadow-sm dark:border-emerald-100/30 dark:bg-emerald-100 dark:text-[#123D2B]"
          >
            {badgeValue > 99 ? "99+" : badgeValue}
            <span className="absolute right-[3px] top-[3px] h-1.5 w-1.5 rounded-full bg-emerald-500" />
          </span>
        )}

        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors ${
          active
            ? "text-emerald-600 dark:text-emerald-300/80"
            : "text-transparent group-hover:text-emerald-600/60 dark:group-hover:text-emerald-100/40"
        }`}>
          <ChevronRight size={13} strokeWidth={1.8} />
        </span>
      </Link>
    );
  };

  return (
    <>
      <style jsx global>{`
        @keyframes mgb-sidebar-enter {
          from { opacity: 0; transform: translate3d(-10px, 0, 0); }
          to { opacity: 1; transform: translate3d(0, 0, 0); }
        }
        @keyframes mgb-pulse-ring {
          0% { box-shadow: 0 0 0 0 rgba(16,185,129,.28); }
          70% { box-shadow: 0 0 0 5px rgba(16,185,129,0); }
          100% { box-shadow: 0 0 0 0 rgba(16,185,129,0); }
        }
        @keyframes mgb-modal-enter {
          from { opacity: 0; transform: translate3d(0, 7px, 0); }
          to { opacity: 1; transform: translate3d(0, 0, 0); }
        }
        .mgb-sidebar-panel { animation: mgb-sidebar-enter .24s ease-out both; }
        .mgb-online-pulse { animation: mgb-pulse-ring 2.4s ease-out infinite; }
        .mgb-modal-enter { animation: mgb-modal-enter .20s ease-out both; }
        .mgb-menu-tile {
          transition: transform .16s ease, box-shadow .16s ease, border-color .16s ease, background .16s ease;
        }
        .mgb-menu-tile:hover { transform: translateY(-2px); }
        .mgb-menu-tile:active { transform: scale(.985); }
        @media (prefers-reduced-motion: reduce) {
          .mgb-sidebar-panel, .mgb-online-pulse, .mgb-modal-enter {
            animation: none !important;
          }
          .mgb-menu-tile, .mgb-menu-tile:hover, .mgb-menu-tile:active {
            transition: none !important;
            transform: none !important;
          }
        }
      `}</style>

      {open && (
        <button
          type="button"
          aria-label="Tutup sidebar"
          onClick={onClose}
          className="fixed inset-0 z-40 cursor-default bg-slate-950/35 backdrop-blur-[4px] transition-opacity duration-200 dark:bg-[#03170F]/70"
        />
      )}

      <aside
        className={`mgb-sidebar-panel fixed left-0 top-0 z-50 flex h-dvh w-[292px] shrink-0 flex-col overflow-hidden border-r border-slate-200 bg-white text-slate-900 shadow-[24px_0_70px_rgba(15,23,42,0.16)] transition-transform duration-200 ease-out dark:border-emerald-100/[0.09] dark:bg-[#06251A] dark:text-white dark:shadow-[24px_0_70px_rgba(0,0,0,0.40)] ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -left-44 -top-40 h-[470px] w-[470px] rounded-full bg-emerald-400/[0.07] blur-[110px] dark:bg-emerald-400/[0.10]" />
          <div className="absolute -right-40 top-[28%] h-[390px] w-[390px] rounded-full bg-teal-300/[0.045] blur-[100px] dark:bg-teal-300/[0.055]" />
          <div className="absolute -bottom-48 -left-32 h-[440px] w-[440px] rounded-full bg-green-500/[0.045] blur-[110px] dark:bg-green-500/[0.07]" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_78%_0%,rgba(16,185,129,0.055),transparent_30%)] dark:bg-[radial-gradient(circle_at_78%_0%,rgba(167,243,208,0.07),transparent_30%)]" />
          <div className="absolute inset-0 bg-gradient-to-b from-white/20 via-transparent to-slate-100/30 dark:from-[#02150D]/25 dark:via-transparent dark:to-black/[0.20]" />
        </div>

        <div className="relative shrink-0 border-b border-slate-200 px-5 pb-4 pt-5 dark:border-emerald-100/[0.08]">
          <div className="flex items-start gap-3">
            <div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[14px] border border-emerald-500/20 bg-gradient-to-br from-emerald-100 via-emerald-50 to-white p-1.5 shadow-sm dark:border-emerald-200/[0.18] dark:from-emerald-300/[0.20] dark:via-emerald-100/[0.06] dark:to-transparent dark:shadow-lg">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(16,185,129,0.18),transparent_48%)] dark:bg-[radial-gradient(circle_at_30%_20%,rgba(110,231,183,0.25),transparent_48%)]" />
              {companyBrand.logo ? (
                <img
                  src={companyBrand.logo}
                  alt={`Logo ${companyBrand.name}`}
                  className="relative z-10 h-full w-full object-contain"
                  onError={() => setCompanyBrand((current) => ({
                    ...current,
                    logo: null,
                  }))}
                />
              ) : (
                <span className="relative z-10 text-[10px] font-black tracking-[-0.08em] text-emerald-800 dark:text-emerald-50">
                  MGB
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1 pt-0.5">
              <h1 className="whitespace-pre-line break-words text-[15px] font-bold uppercase leading-[1.2] tracking-[-0.04em] text-slate-900 dark:text-white">
                {companyBrand.name}
              </h1>
              <div className="mt-2.5 flex items-center gap-2">
                <span className="relative h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_10px_rgba(52,211,153,0.45)] dark:bg-emerald-300 dark:shadow-[0_0_10px_rgba(52,211,153,0.85)]" />
                <p className="text-[7px] font-semibold uppercase tracking-[0.20em] text-slate-500 dark:text-emerald-100/50">
                  ERP Inventory System
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup sidebar"
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 transition-all hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 active:scale-90 dark:border-emerald-100/[0.10] dark:bg-emerald-50/[0.035] dark:text-emerald-100/55 dark:hover:border-emerald-200/20 dark:hover:bg-emerald-300/[0.08] dark:hover:text-white"
            >
              <X size={15} strokeWidth={1.8} />
            </button>
          </div>

          <div className="group relative mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/90 p-3 shadow-sm backdrop-blur-md transition-colors hover:border-emerald-300/40 hover:bg-emerald-50/50 dark:border-emerald-100/[0.10] dark:bg-emerald-50/[0.035] dark:shadow-lg dark:hover:border-emerald-200/[0.16] dark:hover:bg-emerald-50/[0.05]">
            <div className="pointer-events-none absolute -left-12 -top-12 h-32 w-32 rounded-full bg-emerald-400/[0.07] blur-2xl dark:bg-emerald-400/[0.09]" />
            <div className="relative flex items-center gap-3">
              <div className="relative h-10 w-10 shrink-0">
                <div className="h-10 w-10 overflow-hidden rounded-xl border border-emerald-500/15 bg-emerald-100 dark:border-emerald-100/[0.13] dark:bg-emerald-300/[0.10]">
                  {user?.photo ? (
                    <img src={user.photo} alt={displayName} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[10px] font-black text-emerald-800 dark:text-emerald-50">
                      {initials}
                    </div>
                  )}
                </div>
                <span className="mgb-online-pulse absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border-2 border-white bg-emerald-500 shadow-[0_0_9px_rgba(52,211,153,0.45)] dark:border-[#06251A] dark:bg-emerald-300 dark:shadow-[0_0_9px_rgba(52,211,153,0.85)]" />
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-bold leading-4 text-slate-900 dark:text-white">
                  {displayName}
                </p>
                <div className="mt-1 flex items-center gap-1.5">
                  <span className="h-1 w-1 rounded-full bg-emerald-500/70 dark:bg-emerald-300/70" />
                  <p className="truncate text-[7px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-emerald-100/50">
                    {roleLabel}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/15 bg-emerald-50 px-2 py-1 dark:border-emerald-200/[0.10] dark:bg-emerald-300/[0.05]">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-300" />
                <span className="text-[6px] font-bold uppercase tracking-[0.12em] text-emerald-700 dark:text-emerald-100/55">
                  Online
                </span>
              </div>
            </div>
          </div>

          <div className="relative mt-3.5">
            <div className={`group relative flex h-[41px] items-center overflow-hidden rounded-xl border transition-colors duration-150 ${
              hasSearch
                ? "border-emerald-500/30 bg-emerald-50 shadow-sm dark:border-emerald-300/25 dark:bg-emerald-400/[0.06] dark:shadow-lg"
                : "border-slate-200 bg-slate-50 hover:border-emerald-300/50 hover:bg-white dark:border-emerald-100/[0.09] dark:bg-[#03170F]/35 dark:hover:border-emerald-100/[0.14] dark:hover:bg-emerald-50/[0.035]"
            }`}>
              <span className={`ml-3 flex shrink-0 items-center justify-center ${
                hasSearch ? "text-emerald-600 dark:text-emerald-300" :
                "text-slate-400 group-focus-within:text-emerald-600 dark:text-emerald-100/40 dark:group-focus-within:text-emerald-300"
              }`}>
                <Search size={15} strokeWidth={1.9} />
              </span>

              <input
                ref={searchInputRef}
                type="text"
                value={menuSearch}
                onChange={(event) => setMenuSearch(event.target.value)}
                placeholder="Cari menu..."
                aria-label="Cari menu sidebar"
                spellCheck={false}
                autoComplete="off"
                className="min-w-0 flex-1 bg-transparent px-2.5 text-[10px] font-medium text-slate-800 outline-none placeholder:text-slate-400 dark:text-white dark:placeholder:text-emerald-100/35"
              />

              {hasSearch ? (
                <button
                  type="button"
                  aria-label="Hapus pencarian"
                  onClick={() => {
                    setMenuSearch("");
                    searchInputRef.current?.focus();
                  }}
                  className="mr-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-200 hover:text-slate-800 dark:text-emerald-100/50 dark:hover:bg-emerald-50/[0.07] dark:hover:text-white"
                >
                  <X size={13} strokeWidth={2} />
                </button>
              ) : (
                <button
                  type="button"
                  aria-label="Fokus pencarian menu"
                  onClick={() => searchInputRef.current?.focus()}
                  className="mr-2 hidden h-6 shrink-0 items-center rounded-md border border-slate-200 bg-white px-1.5 text-[6px] font-bold tracking-[0.08em] text-slate-400 hover:text-emerald-700 dark:border-emerald-100/[0.08] dark:bg-emerald-50/[0.025] dark:text-emerald-100/35 dark:hover:text-emerald-100/65 min-[1100px]:flex"
                >
                  CTRL K
                </button>
              )}
            </div>

            {hasSearch && (
              <div className="mt-1.5 flex items-center justify-between px-1">
                <span className="text-[7px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-emerald-100/40">
                  Hasil pencarian
                </span>
                <span className="rounded-full border border-emerald-500/15 bg-emerald-50 px-1.5 py-0.5 text-[7px] font-bold text-emerald-700 dark:border-emerald-300/[0.10] dark:bg-emerald-300/[0.05] dark:text-emerald-300">
                  {searchResultCount}
                </span>
              </div>
            )}
          </div>
        </div>

        <nav
          aria-label="Navigasi utama"
          className="relative flex-1 overflow-y-auto px-3.5 py-3.5 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300 hover:[&::-webkit-scrollbar-thumb]:bg-slate-400 dark:[&::-webkit-scrollbar-thumb]:bg-emerald-100/[0.08] dark:hover:[&::-webkit-scrollbar-thumb]:bg-emerald-100/[0.16]"
        >
          {filteredStandaloneMenus.length > 0 && (
            <div className="mb-3">
              {filteredStandaloneMenus.map(renderMenuItem)}
            </div>
          )}

          {filteredSections.map((section) => {
            const selected = activeSectionTitle === section.title;
            const SectionIcon = section.icon || Package;

            const sectionActive = section.items.some((menu) =>
              isActivePath(pathname, menu.url),
            );

            const sectionPending = section.items.reduce(
              (total, menu) => total + getBadgeValue(menu.badgeKey),
              0,
            );

            return (
              <button
                key={section.title}
                type="button"
                onClick={() => openSection(section.title)}
                aria-haspopup="dialog"
                aria-expanded={selected}
                className={`group relative mb-2 flex min-h-[60px] w-full items-center gap-2.5 overflow-hidden rounded-xl border px-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 ${
                  selected || sectionActive
                    ? "border-emerald-500/20 bg-gradient-to-r from-emerald-500/[0.10] via-emerald-500/[0.045] to-transparent text-emerald-950 shadow-sm dark:border-emerald-200/[0.16] dark:from-emerald-300/[0.12] dark:via-emerald-300/[0.045] dark:to-transparent dark:text-white dark:shadow-[0_8px_24px_rgba(0,0,0,0.16)]"
                    : "border-slate-200/70 bg-slate-50/80 text-slate-600 hover:border-emerald-300/40 hover:bg-emerald-50 hover:text-emerald-950 dark:border-emerald-100/[0.045] dark:bg-emerald-50/[0.015] dark:text-emerald-100/65 dark:hover:border-emerald-100/[0.12] dark:hover:bg-emerald-50/[0.045] dark:hover:text-white"
                }`}
              >
                <span className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] border saturate-125 transition-colors duration-200 ${
                  selected || sectionActive
                    ? "border-emerald-500/20 bg-emerald-500/[0.10] text-emerald-700 dark:border-emerald-200/[0.18] dark:bg-emerald-300/[0.12] dark:text-emerald-200"
                    : "border-slate-200 bg-white text-slate-500 group-hover:border-emerald-300/30 group-hover:text-emerald-600 dark:border-emerald-100/[0.08] dark:bg-emerald-50/[0.035] dark:text-emerald-100/50 dark:group-hover:text-emerald-100/90"
                }`}>
                  <SectionIcon size={19} strokeWidth={1.9} />
                </span>

                <span className="min-w-0 flex-1">
                  <span className={`block text-[8px] font-extrabold uppercase leading-[1.5] tracking-[0.105em] ${
                    selected || sectionActive
                      ? "text-emerald-900 dark:text-emerald-50"
                      : "text-inherit"
                  }`}>
                    {section.title}
                  </span>
                  <span className="mt-1 block text-[7px] font-medium tracking-wide text-slate-400 dark:text-emerald-100/35">
                    {section.items.length} menu tersedia
                  </span>
                </span>

                {sectionPending > 0 && (
                  <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full border border-emerald-600/20 bg-emerald-100 px-1 text-[8px] font-black text-emerald-900 shadow-sm dark:border-emerald-100/25 dark:bg-emerald-200 dark:text-[#073522]">
                    {sectionPending > 99 ? "99+" : sectionPending}
                  </span>
                )}

                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-all ${
                  selected
                    ? "rotate-180 border-emerald-500/20 bg-emerald-500/[0.08] text-emerald-700 dark:border-emerald-200/20 dark:bg-emerald-300/10 dark:text-emerald-200"
                    : "border-transparent text-slate-400 group-hover:translate-x-0.5 group-hover:text-emerald-600 dark:text-emerald-100/35 dark:group-hover:text-emerald-100/80"
                }`}>
                  <ChevronRight size={15} strokeWidth={2} />
                </span>

                {sectionActive && (
                  <span className="absolute bottom-2 left-[13px] h-1 w-1 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(52,211,153,0.45)] dark:bg-emerald-300 dark:shadow-[0_0_8px_rgba(52,211,153,0.75)]" />
                )}
              </button>
            );
          })}

          {filteredStandaloneMenus.length === 0 &&
            filteredSections.length === 0 && (
              <div className="flex min-h-[210px] flex-col items-center justify-center px-5 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-400 dark:border-emerald-100/[0.09] dark:bg-emerald-50/[0.025] dark:text-emerald-100/40">
                  <Search size={18} strokeWidth={1.6} />
                </div>
                <p className="mt-3 text-[10px] font-bold text-slate-700 dark:text-emerald-50/80">
                  Menu tidak ditemukan
                </p>
                <p className="mt-1 max-w-[190px] text-[8px] leading-relaxed text-slate-400 dark:text-emerald-100/40">
                  Tidak ada menu yang cocok dengan pencarian &quot;{menuSearch.trim()}&quot;.
                </p>
                <button
                  type="button"
                  onClick={() => setMenuSearch("")}
                  className="mt-3 rounded-lg border border-emerald-500/20 bg-emerald-50 px-3 py-1.5 text-[8px] font-bold uppercase tracking-[0.10em] text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-300/[0.13] dark:bg-emerald-300/[0.05] dark:text-emerald-300 dark:hover:bg-emerald-300/[0.10]"
                >
                  Hapus Pencarian
                </button>
              </div>
            )}
        </nav>

        <div className="relative shrink-0 border-t border-slate-200 px-4 py-3.5 dark:border-emerald-100/[0.08]">
          <div className="flex items-center justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_9px_rgba(52,211,153,0.45)] dark:bg-emerald-300 dark:shadow-[0_0_9px_rgba(52,211,153,0.8)]" />
                <p className="text-[7px] font-bold uppercase tracking-[0.2em] text-slate-700 dark:text-emerald-50/80">
                  MGB ERP
                </p>
              </div>
              <p className="mt-1 truncate text-[7px] font-medium text-slate-400 dark:text-emerald-100/35">
                Enterprise Management
              </p>
            </div>

            <div className="flex items-center gap-1.5 rounded-full border border-emerald-500/15 bg-emerald-50 px-2.5 py-1.5 dark:border-emerald-200/[0.10] dark:bg-emerald-300/[0.045]">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-300" />
              <span className="text-[6.5px] font-bold uppercase tracking-[0.14em] text-emerald-700 dark:text-emerald-100/50">
                Online
              </span>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <div className="h-px flex-1 bg-slate-200 dark:bg-emerald-100/[0.06]" />
            <div className="flex items-center gap-1 text-slate-400 dark:text-emerald-100/35">
              <Sparkles size={9} strokeWidth={1.8} />
              <span className="text-[5.5px] font-semibold uppercase tracking-[0.16em]">
                Premium ERP
              </span>
            </div>
            <div className="h-px flex-1 bg-slate-200 dark:bg-emerald-100/[0.06]" />
          </div>
        </div>
      </aside>

      {open && activeSection && (
        <>
          <button
            type="button"
            aria-label="Tutup daftar menu"
            onClick={() => setActiveSectionTitle(null)}
            className="fixed inset-0 z-[55] bg-slate-950/20 backdrop-blur-[2px] dark:bg-[#03170F]/25 md:left-[292px]"
          />

          <section
            role="dialog"
            aria-modal="true"
            aria-label={activeSection.title}
            className="mgb-modal-enter fixed left-3 right-3 top-12 bottom-3 z-[60] flex flex-col overflow-hidden rounded-[24px] border border-slate-200 bg-white text-slate-900 shadow-[0_32px_90px_rgba(15,23,42,0.20)] dark:border-emerald-100/[0.15] dark:bg-[#08291E] dark:text-white dark:shadow-[0_32px_90px_rgba(0,0,0,0.55)] md:left-[306px] md:right-auto md:top-[14dvh] md:bottom-auto md:h-[62dvh] md:max-h-[590px] md:min-h-[340px] md:w-[540px]"
          >
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute -right-24 -top-28 h-72 w-72 rounded-full bg-emerald-300/[0.07] blur-[75px] dark:bg-emerald-300/[0.10]" />
              <div className="absolute -bottom-28 -left-24 h-72 w-72 rounded-full bg-teal-300/[0.05] blur-[75px] dark:bg-teal-300/[0.07]" />
            </div>

            <header className="relative shrink-0 border-b border-slate-200 px-5 pb-4 pt-5 dark:border-emerald-100/[0.09]">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="mb-2 flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_10px_rgba(52,211,153,.45)] dark:bg-emerald-300 dark:shadow-[0_0_10px_rgba(52,211,153,.8)]" />
                    <span className="text-[8px] font-bold uppercase tracking-[0.2em] text-emerald-700/70 dark:text-emerald-200/60">
                      MGB ERP · Navigation
                    </span>
                  </div>
                  <h2 className="text-[15px] font-extrabold leading-tight tracking-[-0.025em] text-slate-900 dark:text-white">
                    {activeSection.title}
                  </h2>
                  <p className="mt-1.5 text-[10px] text-slate-500 dark:text-emerald-100/45">
                    Pilih modul yang ingin Anda buka.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveSectionTitle(null)}
                  aria-label="Tutup panel menu"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-emerald-100/[0.10] dark:bg-emerald-50/[0.04] dark:text-emerald-100/65 dark:hover:border-emerald-200/25 dark:hover:bg-emerald-300/10 dark:hover:text-white"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-emerald-100/[0.08] dark:bg-black/10">
                <span className="text-[9px] font-semibold text-slate-500 dark:text-emerald-100/55">
                  Daftar modul
                </span>
                <span className="rounded-full border border-emerald-500/15 bg-emerald-50 px-2 py-1 text-[8px] font-bold text-emerald-700 dark:border-emerald-300/15 dark:bg-emerald-300/[0.08] dark:text-emerald-200">
                  {activeSection.items.length} MENU
                </span>
              </div>
            </header>

            <nav
              aria-label={`Menu ${activeSection.title}`}
              className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300 dark:[&::-webkit-scrollbar-thumb]:bg-emerald-100/10"
            >
              <div className="mb-3 flex items-center gap-2 px-1">
                <Sparkles size={12} className="text-emerald-600 dark:text-emerald-300" />
                <span className="text-[8px] font-bold uppercase tracking-[0.16em] text-slate-400 dark:text-emerald-100/40">
                  Pilih modul · Quick access
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {activeSection.items.map((menu) => {
                  if (!menu.url) return null;

                  const active = isActivePath(pathname, menu.url);
                  const Icon = menu.icon || Package;
                  const tone = ICON_TONES[menu.iconTone || "emerald"];
                  const badgeValue = getBadgeValue(menu.badgeKey);

                  return (
                    <Link
                      key={menu.url}
                      href={menu.url}
                      onClick={() => {
                        if (pathname !== menu.url) {
                          window.dispatchEvent(new CustomEvent("erp:navigation-start"));
                        }
                        setActiveSectionTitle(null);
                        onClose();
                      }}
                      aria-current={active ? "page" : undefined}
                      className={`mgb-menu-tile group relative flex min-h-[132px] flex-col items-center justify-center overflow-hidden rounded-[20px] border p-3 text-center transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(0,0,0,0.10)] active:scale-[0.985] dark:hover:shadow-[0_12px_28px_rgba(0,0,0,0.24)] ${
                        active
                          ? "border-emerald-500/30 bg-gradient-to-br from-emerald-100 via-emerald-50 to-white shadow-sm dark:border-emerald-200/35 dark:from-emerald-300/[0.19] dark:via-emerald-300/[0.09] dark:to-emerald-950/30 dark:shadow-[0_10px_32px_rgba(16,185,129,0.13)]"
                          : "border-slate-200 bg-gradient-to-br from-slate-50 to-white hover:border-emerald-300/50 hover:from-emerald-50 hover:to-white dark:border-emerald-100/[0.09] dark:from-white/[0.055] dark:to-white/[0.018] dark:hover:border-emerald-200/25 dark:hover:from-emerald-300/[0.10] dark:hover:to-emerald-300/[0.035]"
                      }`}
                    >
                      <span className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(16,185,129,0.07),transparent_58%)] opacity-70 transition-opacity duration-200 group-hover:opacity-100 dark:bg-[radial-gradient(circle_at_50%_0%,rgba(167,243,208,0.10),transparent_58%)]" />

                      {active && (
                        <span className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-emerald-300/15 blur-xl" />
                      )}

                      <span className={`relative flex h-[62px] w-[62px] shrink-0 items-center justify-center rounded-[20px] border saturate-125 shadow-sm transition-colors duration-200 dark:shadow-[0_8px_18px_rgba(0,0,0,0.18)] ${
                        active
                          ? "border-emerald-500/20 bg-gradient-to-br from-emerald-100 to-emerald-50 text-emerald-700 dark:border-emerald-100/30 dark:from-emerald-200/25 dark:to-emerald-500/10 dark:text-emerald-100"
                          : `${tone.bg} ${tone.border} ${tone.icon}`
                      }`}>
                        <span className={`pointer-events-none absolute inset-0 rounded-[20px] ${tone.glow} opacity-40 blur-lg`} />
                        <Icon
                          aria-hidden="true"
                          size={29}
                          strokeWidth={1.9}
                          className="relative z-10 drop-shadow-[0_2px_5px_rgba(0,0,0,0.10)] transition-transform duration-150 group-hover:scale-105"
                        />
                      </span>

                      <span className="relative mt-3 flex min-h-[30px] w-full items-center justify-center px-1">
                        <span className={`line-clamp-2 text-[10px] font-bold leading-[1.45] tracking-[-0.01em] ${
                          active
                            ? "text-emerald-950 dark:text-emerald-50"
                            : "text-slate-700 group-hover:text-emerald-900 dark:text-emerald-50/80 dark:group-hover:text-white"
                        }`}>
                          {menu.title}
                        </span>
                      </span>

                      {badgeValue > 0 && (
                        <span
                          aria-label={`${badgeValue} pending`}
                          className="absolute right-2.5 top-2.5 flex h-6 min-w-6 items-center justify-center rounded-full border border-emerald-500/20 bg-emerald-100 px-1.5 text-[9px] font-black text-emerald-900 shadow-sm dark:border-emerald-100/40 dark:bg-emerald-200 dark:text-[#073522]"
                        >
                          {badgeValue > 99 ? "99+" : badgeValue}
                        </span>
                      )}

                      {active && (
                        <span className="absolute bottom-2 h-1 w-7 rounded-full bg-emerald-500 shadow-[0_0_12px_rgba(52,211,153,0.45)] dark:bg-emerald-300 dark:shadow-[0_0_12px_rgba(52,211,153,0.85)]" />
                      )}

                      <span className="sr-only">{`Buka ${menu.title}`}</span>
                    </Link>
                  );
                })}
              </div>
            </nav>

            <footer className="relative shrink-0 border-t border-slate-200 px-5 py-3 dark:border-emerald-100/[0.08]">
              <p className="text-center text-[8px] font-medium tracking-wide text-slate-400 dark:text-emerald-100/35">
                MGB INVENTORY · ENTERPRISE MANAGEMENT
              </p>
            </footer>
          </section>
        </>
      )}
    </>
  );
}
