
"use client";

import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpRight,
  BellRing,
  CalendarClock,
  Check,
  CheckCheck,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Copy,
  ExternalLink,
  FileCheck2,
  FileText,
  MessageCircle,
  Phone,
  Printer,
  RefreshCw,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Users,
  WalletCards,
  X,
  Receipt,
  CircleCheck,
  Building2,
  ClipboardList,
  TrendingUp,
  Info,
} from "lucide-react";

type Payable = {
  id: number;
  supplierName: string;
  invoiceNumber: string;
  source: string;
  invoiceDate: string | null;
  dueDate: string | null;
  dueDateKey: string | null;
  daysLeft: number | null;
  amount: number;
  paidAmount: number;
  outstanding: number;
  status: string;
  supplierPhone?: string | null;
  whatsappPhone?: string | null;
};

type Reminder = {
  id: number;
  payableId: number;
  stage: string;
  supplierName: string;
  invoiceNumber: string;
  outstanding: number;
  dueDate: string;
  source: string;
  message: string;
  createdAt: string;
  readAt: string | null;
  whatsappStatus: string;
  whatsappSentAt: string | null;
  whatsappError: string | null;
  supplierPhone?: string | null;
  whatsappPhone?: string | null;
};

type Recipient = {
  id: number;
  fullname: string;
  username: string;
  role: string;
  whatsappPhone: string | null;
};

type DashboardData = {
  ok: boolean;
  today: string;
  summary: {
    openPayables: number;
    totalOutstanding: number;
    overdueCount: number;
    dueTodayCount: number;
    next7DaysCount: number;
    unreadReminders: number;
  };
  payables: Payable[];
  reminders: Reminder[];
  whatsappConfigured: boolean;
};

type InvoiceLine = {
  id: number;
  invoiceNumber: string;
  source: string;
  invoiceDate: string | null;
  dueDate: string | null;
  daysLeft: number | null;
  amount: number;
  paidAmount: number;
  outstanding: number;
};

type SupplierGroup = {
  supplierName: string;
  phone: string;
  invoices: InvoiceLine[];
  total: number;
};

type WhatsAppTarget = {
  mode: "SUPPLIER" | "INTERNAL";
  recipientName: string;
  phone: string;
  supplierName?: string;
  invoices: InvoiceLine[];
  message: string;
};

const COMPANY = {
  name: "PT. MITRA GARAM BOGATAMA",
  shortName: "MGB",
  address: "FINANCE & ACCOUNTING DEPARTMENT",
  module: "MGB ERP",
};

const IDR = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(n) ? n : 0);

const NUMBER = (n: number) =>
  new Intl.NumberFormat("id-ID").format(n);

const DATE = (value?: string | null) => {
  if (!value) return "Belum ditentukan";

  const d = new Date(value);

  return Number.isNaN(d.getTime())
    ? "Belum ditentukan"
    : d.toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      });
};

const DATE_TIME = (value?: string | null) => {
  if (!value) return "-";

  const d = new Date(value);

  return Number.isNaN(d.getTime())
    ? "-"
    : d.toLocaleString("id-ID", {
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
      });
};

function dueLabel(days: number | null) {
  if (days == null) return "Tempo belum diatur";
  if (days < 0) return `Terlambat ${Math.abs(days)} hari`;
  if (days === 0) return "Jatuh tempo hari ini";
  if (days === 1) return "Besok";
  return `${days} hari lagi`;
}

function statusTone(status: string) {
  if (["TERLAMBAT", "OVERDUE"].includes(status)) {
    return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300";
  }

  if (["DUE", "SEGERA", "H-1"].includes(status)) {
    return "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300";
  }

  if (status === "SENT") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300";
  }

  return "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300";
}

function stageLabel(stage: string) {
  if (stage === "DUE") return "Hari H";
  if (stage === "OVERDUE") return "Terlambat";
  return stage;
}

function normalizePhone(value: string) {
  let phone = value.replace(/[^\d+]/g, "");

  if (phone.startsWith("+")) phone = phone.slice(1);
  if (phone.startsWith("0")) phone = `62${phone.slice(1)}`;
  if (phone.startsWith("8")) phone = `62${phone}`;

  return phone.replace(/\D/g, "");
}

function phoneOf(p: Payable) {
  return normalizePhone(p.supplierPhone || p.whatsappPhone || "");
}

function toInvoiceLine(p: Payable): InvoiceLine {
  return {
    id: p.id,
    invoiceNumber: p.invoiceNumber || "-",
    source: p.source || "-",
    invoiceDate: p.invoiceDate,
    dueDate: p.dueDate,
    daysLeft: p.daysLeft,
    amount: p.amount,
    paidAmount: p.paidAmount,
    outstanding: p.outstanding,
  };
}

function groupPayables(payables: Payable[]): SupplierGroup[] {
  const groups = new Map<string, SupplierGroup>();

  for (const p of payables) {
    if (!(p.outstanding > 0)) continue;

    const name = p.supplierName.trim() || "Supplier tanpa nama";
    const key = name.toLocaleLowerCase("id-ID");
    const existing = groups.get(key);
    const invoice = toInvoiceLine(p);

    if (existing) {
      existing.invoices.push(invoice);
      existing.total += p.outstanding;

      if (!existing.phone) existing.phone = phoneOf(p);
    } else {
      groups.set(key, {
        supplierName: name,
        phone: phoneOf(p),
        invoices: [invoice],
        total: p.outstanding,
      });
    }
  }

  return [...groups.values()]
    .map((group) => ({
      ...group,
      invoices: [...group.invoices].sort((a, b) => {
        if (a.daysLeft == null) return 1;
        if (b.daysLeft == null) return -1;
        return a.daysLeft - b.daysLeft;
      }),
    }))
    .sort((a, b) => a.supplierName.localeCompare(b.supplierName, "id"));
}

function buildSupplierMessage(
  supplierName: string,
  invoices: InvoiceLine[]
) {
  const openInvoices = invoices.filter((i) => i.outstanding > 0);
  const total = openInvoices.reduce((sum, i) => sum + i.outstanding, 0);

  const invoiceLines = openInvoices.map((invoice, index) =>
    [
      `${index + 1}. Invoice: ${invoice.invoiceNumber}`,
      `   Sisa kewajiban MGB: ${IDR(invoice.outstanding)}`,
      `   Tanggal invoice: ${DATE(invoice.invoiceDate)}`,
      `   Jatuh tempo: ${DATE(invoice.dueDate)}`,
      `   Keterangan: ${dueLabel(invoice.daysLeft)}`,
    ].join("\n")
  );

  return [
    `Yth. Tim ${supplierName},`,
    "",
    "Salam hangat dari PT. Mitra Garam Bogatama (MGB).",
    "",
    "Melalui pesan ini, tim Finance MGB bermaksud melakukan konfirmasi dan rekonsiliasi atas kewajiban pembayaran kami kepada pihak supplier.",
    "",
    "Berdasarkan catatan administrasi kami, berikut rincian invoice yang masih tercatat memiliki saldo terbuka:",
    "",
    ...invoiceLines.flatMap((line) => [line, ""]),
    "━━━━━━━━━━━━━━━━━━━━",
    `JUMLAH INVOICE: ${openInvoices.length}`,
    `TOTAL SISA KEWAJIBAN MGB: ${IDR(total)}`,
    "━━━━━━━━━━━━━━━━━━━━",
    "",
    "Mohon bantuan tim Bapak/Ibu untuk mengonfirmasi apakah rincian invoice dan saldo tersebut telah sesuai dengan catatan pihak supplier.",
    "",
    "Apabila terdapat pembayaran yang sudah kami lakukan tetapi belum tercatat, perbedaan nominal, perubahan jatuh tempo, atau informasi lain yang perlu disesuaikan, mohon diinformasikan kepada tim Finance MGB agar dapat kami rekonsiliasi.",
    "",
    "Pesan ini merupakan konfirmasi administrasi atas kewajiban pembayaran MGB, bukan permintaan penagihan kepada pihak supplier.",
    "",
    "Terima kasih atas kerja sama dan dukungan yang telah terjalin dengan baik.",
    "",
    "Hormat kami,",
    "Finance",
    COMPANY.name,
  ].join("\n");
}

function buildInternalMessage(
  payables: Payable[],
  recipientName: string
) {
  const openPayables = payables.filter((p) => p.outstanding > 0);
  const groups = groupPayables(openPayables);
  const total = groups.reduce((sum, group) => sum + group.total, 0);

  const overdue = openPayables.filter(
    (p) => p.daysLeft != null && p.daysLeft < 0
  );

  const dueToday = openPayables.filter((p) => p.daysLeft === 0);

  const next7 = openPayables.filter(
    (p) => p.daysLeft != null && p.daysLeft >= 1 && p.daysLeft <= 7
  );

  const supplierLines = groups.map((group, index) => {
    const details = group.invoices.map(
      (invoice, invoiceIndex) =>
        `   ${invoiceIndex + 1}) ${invoice.invoiceNumber} | Sisa ${IDR(invoice.outstanding)} | Tempo ${DATE(invoice.dueDate)} | ${dueLabel(invoice.daysLeft)}`
    );

    return [
      `${index + 1}. ${group.supplierName}`,
      `   Total kewajiban: ${IDR(group.total)}`,
      ...details,
    ].join("\n");
  });

  return [
    `Yth. ${recipientName},`,
    "",
    "REKAP INTERNAL KEWAJIBAN PEMBAYARAN SUPPLIER",
    COMPANY.name,
    `Tanggal laporan: ${DATE_TIME(new Date().toISOString())}`,
    "",
    "Berikut ringkasan tagihan supplier yang masih memiliki saldo terbuka berdasarkan data PurchasePayable di MGB ERP.",
    "",
    "RINGKASAN KEUANGAN",
    "━━━━━━━━━━━━━━━━━━━━",
    `Total supplier: ${groups.length}`,
    `Total invoice terbuka: ${openPayables.length}`,
    `Total sisa kewajiban: ${IDR(total)}`,
    `Invoice terlambat: ${overdue.length}`,
    `Invoice jatuh tempo hari ini: ${dueToday.length}`,
    `Invoice jatuh tempo 7 hari ke depan: ${next7.length}`,
    "━━━━━━━━━━━━━━━━━━━━",
    "",
    "RINCIAN PER SUPPLIER",
    "",
    ...(supplierLines.length
      ? supplierLines.flatMap((line) => [line, ""])
      : ["Tidak ada tagihan terbuka saat laporan dibuat.", ""]),
    "ARAHAN TINDAK LANJUT",
    "1. Tinjau invoice yang telah melewati tanggal jatuh tempo.",
    "2. Koordinasikan prioritas dan jadwal pembayaran bersama Finance/Management.",
    "3. Cocokkan pembayaran yang sudah dilakukan dengan catatan supplier dan ERP.",
    "4. Perbarui status pembayaran setelah transaksi terverifikasi.",
    "",
    "Catatan: nilai pada laporan ini merupakan kewajiban MGB kepada supplier, bukan piutang yang harus ditagih kepada supplier.",
    "",
    "MGB ERP | Finance Control Center",
  ].join("\n");
}

/* =========================================================
   PREMIUM FINANCE RECEIPT / THERMAL PDF
   ========================================================= */

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function createReceiptNumber() {
  const now = new Date();
  const date = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("");

  const random = Math.floor(1000 + Math.random() * 9000);

  return `MGB-FIN-${date}-${random}`;
}

function createFinanceReceiptHTML(
  supplierName: string,
  invoices: InvoiceLine[],
  documentNumber: string,
  documentTitle = "PERMINTAAN PEMBAYARAN"
) {
  const now = DATE_TIME(new Date().toISOString());

  const openInvoices = invoices.filter((i) => i.outstanding > 0);

  const total = openInvoices.reduce(
    (sum, invoice) => sum + invoice.outstanding,
    0
  );

  const overdueInvoices = openInvoices.filter(
    (i) => i.daysLeft != null && i.daysLeft < 0
  );

  const dueTodayInvoices = openInvoices.filter(
    (i) => i.daysLeft === 0
  );

  const hasOverdue = overdueInvoices.length > 0;
  const priority = hasOverdue
    ? "PRIORITAS TINGGI"
    : dueTodayInvoices.length
      ? "JATUH TEMPO HARI INI"
      : "PERLU DIJADWALKAN";

  const priorityColor = hasOverdue ? "#be123c" : "#b45309";

  const rows = openInvoices
    .map((invoice, index) => {
      const status =
        invoice.daysLeft == null
          ? "TANPA TANGGAL TEMPO"
          : invoice.daysLeft < 0
            ? `TERLAMBAT ${Math.abs(invoice.daysLeft)} HARI`
            : invoice.daysLeft === 0
              ? "JATUH TEMPO HARI INI"
              : `${invoice.daysLeft} HARI LAGI`;

      return `
        <div class="invoice">
          <div class="invoice-head">
            <span>INVOICE ${String(index + 1).padStart(2, "0")}</span>
            <strong>${escapeHtml(invoice.invoiceNumber)}</strong>
          </div>

          <div class="line">
            <span>Tanggal invoice</span>
            <span>${escapeHtml(DATE(invoice.invoiceDate))}</span>
          </div>

          <div class="line">
            <span>Jatuh tempo</span>
            <strong>${escapeHtml(DATE(invoice.dueDate))}</strong>
          </div>

          <div class="line">
            <span>Nilai invoice</span>
            <span>${escapeHtml(IDR(invoice.amount))}</span>
          </div>

          <div class="line">
            <span>Sudah dibayar</span>
            <span>${escapeHtml(IDR(invoice.paidAmount))}</span>
          </div>

          <div class="line balance">
            <span>SISA WAJIB DIBAYAR</span>
            <strong>${escapeHtml(IDR(invoice.outstanding))}</strong>
          </div>

          <div class="status">${escapeHtml(status)}</div>
          <div class="source">Sumber: ${escapeHtml(invoice.source)}</div>
        </div>
      `;
    })
    .join("");

  return `
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(documentNumber)}</title>

  <style>
    @page {
      size: 80mm auto;
      margin: 3mm;
    }

    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      background: #fff;
      color: #172033;
      font-family: Arial, Helvetica, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .receipt {
      width: 74mm;
      margin: 0 auto;
      padding: 3mm 1mm 6mm;
      background: #fff;
    }

    .center {
      text-align: center;
    }

    .brand-icon {
      width: 43px;
      height: 43px;
      margin: 0 auto 9px;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 2px solid var(--erp-legacy-2b2034);
      border-radius: 13px;
      color: var(--erp-legacy-2b2034);
      font-size: 17px;
      font-weight: 900;
      letter-spacing: -1px;
    }

    .company {
      font-size: 13px;
      font-weight: 900;
      letter-spacing: .35px;
      line-height: 1.5;
    }

    .department {
      margin-top: 3px;
      color: #64748b;
      font-size: 8px;
      letter-spacing: 1.4px;
      font-weight: 700;
    }

    .separator {
      margin: 12px 0;
      border: 0;
      border-top: 1px dashed #64748b;
    }

    .title {
      font-size: 12px;
      font-weight: 900;
      letter-spacing: .8px;
      line-height: 1.5;
    }

    .subtitle {
      margin-top: 3px;
      font-size: 8px;
      color: #64748b;
      line-height: 1.5;
    }

    .doc-box {
      margin-top: 12px;
      padding: 9px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
    }

    .doc-number {
      font-size: 10px;
      font-weight: 900;
      overflow-wrap: anywhere;
    }

    .muted {
      color: #64748b;
      font-size: 8px;
    }

    .meta {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      margin-top: 7px;
      font-size: 8px;
    }

    .meta strong {
      text-align: right;
    }

    .priority {
      margin-top: 11px;
      padding: 9px 6px;
      border: 1px solid ${priorityColor};
      border-radius: 6px;
      color: ${priorityColor};
      text-align: center;
      font-size: 10px;
      font-weight: 900;
      letter-spacing: .8px;
    }

    .section-title {
      margin: 13px 0 7px;
      font-size: 9px;
      font-weight: 900;
      letter-spacing: .8px;
    }

    .supplier {
      padding: 9px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      font-size: 10px;
      font-weight: 900;
      overflow-wrap: anywhere;
    }

    .supplier-label {
      display: block;
      margin-bottom: 5px;
      color: #64748b;
      font-size: 8px;
      font-weight: 700;
      letter-spacing: .8px;
    }

    .invoice {
      padding: 10px 0;
      border-bottom: 1px dashed #94a3b8;
      page-break-inside: avoid;
      break-inside: avoid;
    }

    .invoice-head {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 8px;
      font-size: 9px;
    }

    .invoice-head span {
      color: #64748b;
      font-size: 8px;
    }

    .invoice-head strong {
      overflow-wrap: anywhere;
      text-align: right;
    }

    .line {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 7px;
      margin: 5px 0;
      font-size: 8px;
      line-height: 1.5;
    }

    .line span:first-child {
      color: #64748b;
    }

    .line span:last-child,
    .line strong {
      text-align: right;
      overflow-wrap: anywhere;
    }

    .balance {
      margin-top: 8px;
      padding-top: 7px;
      border-top: 1px solid #cbd5e1;
      color: var(--erp-legacy-2b2034);
      font-size: 9px;
      font-weight: 900;
    }

    .balance span:first-child {
      color: var(--erp-legacy-2b2034);
    }

    .status {
      display: inline-block;
      margin-top: 5px;
      padding: 4px 6px;
      border-radius: 4px;
      background: #fff1f2;
      color: #be123c;
      font-size: 7px;
      font-weight: 900;
      letter-spacing: .4px;
    }

    .source {
      margin-top: 6px;
      color: #94a3b8;
      font-size: 7px;
    }

    .total-box {
      margin-top: 13px;
      padding: 13px 10px;
      background: var(--erp-legacy-2b2034);
      color: white;
      border-radius: 9px;
    }

    .total-label {
      font-size: 8px;
      font-weight: 700;
      letter-spacing: 1px;
    }

    .total-value {
      margin-top: 8px;
      font-size: 18px;
      font-weight: 900;
      overflow-wrap: anywhere;
    }

    .total-detail {
      margin-top: 7px;
      color: var(--erp-legacy-ddd9e1);
      font-size: 8px;
      line-height: 1.6;
    }

    .instruction {
      margin-top: 12px;
      padding: 9px;
      border: 1px dashed #94a3b8;
      border-radius: 7px;
      font-size: 8px;
      line-height: 1.65;
    }

    .signatures {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin-top: 18px;
      text-align: center;
    }

    .signature {
      min-height: 70px;
      padding-top: 7px;
      border-top: 1px solid #94a3b8;
      font-size: 8px;
      font-weight: 700;
    }

    .signature small {
      display: block;
      margin-top: 48px;
      color: #64748b;
      font-weight: 400;
    }

    .footer {
      margin-top: 17px;
      padding-top: 10px;
      border-top: 1px dashed #64748b;
      text-align: center;
      font-size: 8px;
      line-height: 1.8;
      color: #64748b;
    }

    .footer strong {
      color: var(--erp-legacy-2b2034);
    }

    .actions {
      display: flex;
      gap: 8px;
      justify-content: center;
      margin: 15px auto;
      width: 74mm;
    }

    .actions button {
      flex: 1;
      border: 0;
      border-radius: 7px;
      padding: 12px 7px;
      background: var(--erp-legacy-2b2034);
      color: white;
      font-weight: 700;
      cursor: pointer;
    }

    .actions button:last-child {
      background: #e2e8f0;
      color: #172033;
    }

    @media print {
      .actions {
        display: none !important;
      }

      .receipt {
        width: 74mm;
        margin: 0 auto;
      }

      .invoice {
        break-inside: avoid;
      }
    }
  </style>
</head>

<body>
  <div class="actions">
    <button onclick="window.print()">Download / Cetak PDF</button>
    <button onclick="window.close()">Tutup</button>
  </div>

  <main class="receipt">
    <div class="center">
      <div class="brand-icon">MGB</div>
      <div class="company">${escapeHtml(COMPANY.name)}</div>
      <div class="department">${escapeHtml(COMPANY.address)}</div>
    </div>

    <hr class="separator" />

    <div class="center">
      <div class="title">${escapeHtml(documentTitle)}</div>
      <div class="subtitle">
        INTERNAL PAYMENT REQUEST<br/>
        Dokumen instruksi administrasi pembayaran
      </div>
    </div>

    <div class="doc-box">
      <div class="muted">NOMOR DOKUMEN</div>
      <div class="doc-number">${escapeHtml(documentNumber)}</div>

      <div class="meta">
        <span>Tanggal dibuat</span>
        <strong>${escapeHtml(now)}</strong>
      </div>

      <div class="meta">
        <span>Departemen tujuan</span>
        <strong>Finance / Accounting</strong>
      </div>

      <div class="meta">
        <span>Jenis dokumen</span>
        <strong>Permintaan pembayaran</strong>
      </div>

      <div class="meta">
        <span>Referensi</span>
        <strong>PurchasePayable</strong>
      </div>
    </div>

    <div class="priority">${escapeHtml(priority)}</div>

    <div class="section-title">DITUJUKAN KEPADA</div>

    <div class="supplier">
      <span class="supplier-label">FINANCE / ACCOUNTING</span>
      TIM FINANCE<br/>
      ${escapeHtml(COMPANY.name)}
    </div>

    <div class="section-title">KEWAJIBAN KEPADA SUPPLIER</div>

    <div class="supplier">
      <span class="supplier-label">NAMA SUPPLIER</span>
      ${escapeHtml(supplierName)}
    </div>

    <div class="section-title">RINCIAN TAGIHAN</div>

    ${rows || '<div class="muted">Tidak ada invoice terbuka.</div>'}

    <div class="total-box">
      <div class="total-label">TOTAL YANG PERLU DIBAYARKAN</div>
      <div class="total-value">${escapeHtml(IDR(total))}</div>
      <div class="total-detail">
        ${NUMBER(openInvoices.length)} invoice terbuka<br/>
        ${NUMBER(overdueInvoices.length)} invoice terlambat<br/>
        ${NUMBER(dueTodayInvoices.length)} invoice jatuh tempo hari ini
      </div>
    </div>

    <div class="instruction">
      <strong>INSTRUKSI UNTUK FINANCE</strong><br/>
      1. Verifikasi invoice dan saldo kewajiban terhadap dokumen asli.<br/>
      2. Periksa riwayat pembayaran dan rekening tujuan supplier.<br/>
      3. Koordinasikan persetujuan pembayaran sesuai otorisasi perusahaan.<br/>
      4. Lakukan pembayaran dan simpan bukti transfer.<br/>
      5. Perbarui status PurchasePayable setelah pembayaran terverifikasi.<br/><br/>

      <strong>Catatan:</strong> Dokumen ini merupakan permintaan pembayaran
      internal. Dokumen ini bukan bukti transfer, kuitansi pelunasan,
      maupun konfirmasi bahwa pembayaran telah dilakukan.
    </div>

    <div class="signatures">
      <div class="signature">
        Dibuat oleh
        <small>Finance / Admin</small>
      </div>

      <div class="signature">
        Disetujui oleh
        <small>Finance Manager / Management</small>
      </div>
    </div>

    <div class="footer">
      <strong>${escapeHtml(COMPANY.name)}</strong><br/>
      MGB ERP · FINANCE CONTROL CENTER<br/>
      Dokumen internal perusahaan<br/>
      ${escapeHtml(documentNumber)}
    </div>
  </main>

  <script>
    window.addEventListener("load", function() {
      document.title = ${JSON.stringify(documentNumber)};
    });
  </script>
</body>
</html>
`;
}

async function generateFinanceReceiptPDF(
  supplierName: string,
  invoices: InvoiceLine[],
  documentNumber: string
) {
  const openInvoices = invoices.filter(
    (invoice) => invoice.outstanding > 0
  );

  const total = openInvoices.reduce(
    (sum, invoice) => sum + invoice.outstanding,
    0
  );

  const overdueInvoices = openInvoices.filter(
    (invoice) =>
      invoice.daysLeft != null && invoice.daysLeft < 0
  );

  const dueTodayInvoices = openInvoices.filter(
    (invoice) => invoice.daysLeft === 0
  );

  // Ukuran thermal 80 mm. Tinggi disesuaikan dengan jumlah invoice.
  const pageHeight = Math.max(
    270,
    220 + openInvoices.length * 61
  );

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [80, pageHeight],
    compress: true,
  });

  const pageWidth = 80;
  const center = pageWidth / 2;
  const left = 6;
  const right = 74;
  const contentWidth = right - left;

  const green = [23, 61, 51] as [number, number, number];
  const slate = [100, 116, 139] as [number, number, number];
  const dark = [23, 32, 51] as [number, number, number];
  const border = [203, 213, 225] as [number, number, number];

  let y = 9;

  const setText = (
    value: string,
    x: number,
    yPosition: number,
    size = 8,
    style: "normal" | "bold" = "normal",
    color: [number, number, number] = dark,
    align: "left" | "center" | "right" = "left"
  ) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
    doc.text(value, x, yPosition, { align });
  };

  const line = (yPosition: number) => {
    doc.setDrawColor(...slate);
    doc.setLineWidth(0.25);
    doc.setLineDashPattern([1, 1], 0);
    doc.line(left, yPosition, right, yPosition);
    doc.setLineDashPattern([], 0);
  };

  const money = (value: number) => IDR(value);

  const wrappedText = (
    value: string,
    x: number,
    yPosition: number,
    maxWidth: number,
    fontSize = 8,
    style: "normal" | "bold" = "normal",
    color: [number, number, number] = dark
  ) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(fontSize);
    doc.setTextColor(...color);

    const lines = doc.splitTextToSize(value, maxWidth);

    doc.text(lines, x, yPosition);

    return lines.length * (fontSize * 0.42 + 1);
  };

  // BRAND
  doc.setDrawColor(...green);
  doc.setLineWidth(0.8);
  doc.roundedRect(center - 7, y, 14, 13, 2, 2);

  setText("MGB", center, y + 8.5, 11, "bold", green, "center");

  y += 19;

  const companyHeight = (() => {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...green);

  const companyLines = doc.splitTextToSize(COMPANY.name, 68);

  doc.text(companyLines, center, y, {
    align: "center",
    maxWidth: 68,
  });

  return companyLines.length * (10 * 0.42 + 1);
  })();

  y += companyHeight + 2;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(6);
  doc.setTextColor(...slate);

  const addressLines = doc.splitTextToSize(COMPANY.address, 68);

  doc.text(addressLines, center, y, {
  align: "center",
  });

  y += 6;
  line(y);
  y += 7;

  // DOCUMENT TITLE
  setText(
    "PERMINTAAN PEMBAYARAN",
    center,
    y,
    9,
    "bold",
    dark,
    "center"
  );

  y += 4;

  setText(
    "INTERNAL PAYMENT REQUEST",
    center,
    y,
    6,
    "normal",
    slate,
    "center"
  );

  y += 7;

  // DOCUMENT INFORMATION
  doc.setDrawColor(...border);
  doc.setLineWidth(0.3);
  doc.roundedRect(left, y, contentWidth, 29, 2, 2);

  y += 6;

  setText("NOMOR DOKUMEN", left + 3, y, 6, "normal", slate);

  y += 5;

  wrappedText(
    documentNumber,
    left + 3,
    y,
    contentWidth - 6,
    8,
    "bold"
  );

  y += 6;

  const createdAt = DATE_TIME(new Date().toISOString());

  setText("Tanggal dibuat", left + 3, y, 6, "normal", slate);
  setText(createdAt, right - 3, y, 6, "bold", dark, "right");

  y += 4;

  setText("Departemen tujuan", left + 3, y, 6, "normal", slate);
  setText("Finance / Accounting", right - 3, y, 6, "bold", dark, "right");

  y += 4;

  setText("Referensi", left + 3, y, 6, "normal", slate);
  setText("PurchasePayable", right - 3, y, 6, "bold", dark, "right");

  y += 8;

  // PRIORITY
  const hasOverdue = overdueInvoices.length > 0;

  const priority = hasOverdue
    ? "PRIORITAS TINGGI"
    : dueTodayInvoices.length
      ? "JATUH TEMPO HARI INI"
      : "PERLU DIJADWALKAN";

  const priorityColor: [number, number, number] = hasOverdue
    ? [190, 18, 60]
    : [180, 83, 9];

  doc.setDrawColor(...priorityColor);
  doc.roundedRect(left, y, contentWidth, 10, 1.5, 1.5);

  setText(
    priority,
    center,
    y + 6.5,
    8,
    "bold",
    priorityColor,
    "center"
  );

  y += 16;

  // INTERNAL RECIPIENT
  setText("DITUJUKAN KEPADA", left, y, 7, "bold");

  y += 4;

  doc.setDrawColor(...border);
  doc.roundedRect(left, y, contentWidth, 18, 2, 2);

  y += 6;

  setText(
    "FINANCE / ACCOUNTING",
    left + 3,
    y,
    6,
    "bold",
    slate
  );

  y += 5;

  setText("TIM FINANCE", left + 3, y, 8, "bold");

  y += 4;

  wrappedText(
    COMPANY.name,
    left + 3,
    y,
    contentWidth - 6,
    7,
    "bold"
  );

  y += 8;

  // SUPPLIER
  setText("KEWAJIBAN KEPADA SUPPLIER", left, y, 7, "bold");

  y += 4;

  const supplierLines = doc.splitTextToSize(
    supplierName,
    contentWidth - 6
  );

  const supplierHeight = Math.max(15, supplierLines.length * 4 + 9);

  doc.setDrawColor(...border);
  doc.roundedRect(
    left,
    y,
    contentWidth,
    supplierHeight,
    2,
    2
  );

  y += 5;

  setText("NAMA SUPPLIER", left + 3, y, 6, "bold", slate);

  y += 5;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...dark);
  doc.text(supplierLines, left + 3, y);

  y += supplierHeight - 2;

  // INVOICE DETAILS
  setText("RINCIAN TAGIHAN", left, y, 7, "bold");

  y += 4;

  for (let index = 0; index < openInvoices.length; index++) {
    const invoice = openInvoices[index];

    const status =
      invoice.daysLeft == null
        ? "TANPA TANGGAL TEMPO"
        : invoice.daysLeft < 0
          ? `TERLAMBAT ${Math.abs(invoice.daysLeft)} HARI`
          : invoice.daysLeft === 0
            ? "JATUH TEMPO HARI INI"
            : `${invoice.daysLeft} HARI LAGI`;

    const invoiceNumberLines = doc.splitTextToSize(
      invoice.invoiceNumber || "-",
      40
    );

    const sourceLines = doc.splitTextToSize(
      `Sumber: ${invoice.source || "-"}`,
      contentWidth
    );

    const blockHeight =
      37 +
      Math.max(0, invoiceNumberLines.length - 1) * 3.5 +
      Math.max(0, sourceLines.length - 1) * 3;

    // Prevent invoice block from being clipped.
    if (y + blockHeight > pageHeight - 60) {
      doc.addPage([80, pageHeight]);
      y = 10;
    }

    setText(
      `INVOICE ${String(index + 1).padStart(2, "0")}`,
      left,
      y + 3,
      6,
      "bold",
      slate
    );

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(...dark);
    doc.text(invoiceNumberLines, right, y + 3, {
      align: "right",
    });

    y += 8;

    const details = [
      ["Tanggal invoice", DATE(invoice.invoiceDate)],
      ["Jatuh tempo", DATE(invoice.dueDate)],
      ["Nilai invoice", money(invoice.amount)],
      ["Sudah dibayar", money(invoice.paidAmount)],
    ];

    for (const [label, value] of details) {
      setText(label, left, y, 6.5, "normal", slate);
      setText(value, right, y, 6.5, "normal", dark, "right");
      y += 4;
    }

    doc.setDrawColor(...border);
    doc.line(left, y, right, y);

    y += 4;

    setText(
      "SISA WAJIB DIBAYAR",
      left,
      y,
      7,
      "bold",
      green
    );

    setText(
      money(invoice.outstanding),
      right,
      y,
      7,
      "bold",
      green,
      "right"
    );

    y += 5;

    doc.setFillColor(255, 241, 242);
    doc.roundedRect(left, y - 3, 37, 6, 1, 1, "F");

    setText(
      status,
      left + 2,
      y + 1,
      5.5,
      "bold",
      [190, 18, 60]
    );

    y += 6;

    setText(
      `Sumber: ${invoice.source || "-"}`,
      left,
      y,
      5.5,
      "normal",
      slate
    );

    y += 6;

    doc.setDrawColor(...slate);
    doc.setLineDashPattern([1, 1], 0);
    doc.line(left, y, right, y);
    doc.setLineDashPattern([], 0);

    y += 5;
  }

  // SUMMARY
  const summaryHeight = 31;

  doc.setFillColor(...green);
  doc.roundedRect(
    left,
    y,
    contentWidth,
    summaryHeight,
    2,
    2,
    "F"
  );

  setText(
    "TOTAL YANG PERLU DIBAYARKAN",
    left + 3,
    y + 7,
    6,
    "bold",
    [255, 255, 255]
  );

  const totalLines = doc.splitTextToSize(
    money(total),
    contentWidth - 6
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text(totalLines, left + 3, y + 16);

  setText(
    `${NUMBER(openInvoices.length)} invoice terbuka`,
    left + 3,
    y + 24,
    6,
    "normal",
    [209, 233, 223]
  );

  setText(
    `${NUMBER(overdueInvoices.length)} terlambat · ${NUMBER(dueTodayInvoices.length)} jatuh tempo hari ini`,
    left + 3,
    y + 28,
    5.5,
    "normal",
    [209, 233, 223]
  );

  y += summaryHeight + 8;

  // FINANCE INSTRUCTIONS
  const instructions = [
    "1. Verifikasi invoice dan saldo kewajiban terhadap dokumen asli.",
    "2. Periksa riwayat pembayaran dan rekening tujuan supplier.",
    "3. Koordinasikan persetujuan pembayaran sesuai otorisasi perusahaan.",
    "4. Lakukan pembayaran dan simpan bukti transfer.",
    "5. Perbarui status PurchasePayable setelah pembayaran terverifikasi.",
  ];

  const instructionText = [
    "INSTRUKSI UNTUK FINANCE",
    ...instructions,
    "",
    "Catatan: Dokumen ini merupakan permintaan pembayaran internal. Dokumen ini bukan bukti transfer, kuitansi pelunasan, maupun konfirmasi bahwa pembayaran telah dilakukan.",
  ];

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6);
  const instructionLines = instructionText.flatMap((item) =>
    item ? doc.splitTextToSize(item, contentWidth - 8) : [""]
  );

  const instructionHeight = instructionLines.length * 3.2 + 8;

  doc.setDrawColor(...slate);
  doc.setLineDashPattern([1, 1], 0);
  doc.roundedRect(
    left,
    y,
    contentWidth,
    instructionHeight,
    2,
    2
  );
  doc.setLineDashPattern([], 0);

  let instructionY = y + 6;

  instructionText.forEach((item, index) => {
    if (!item) {
      instructionY += 2;
      return;
    }

    const height = wrappedText(
      item,
      left + 4,
      instructionY,
      contentWidth - 8,
      index === 0 ? 6.5 : 5.8,
      index === 0 ? "bold" : "normal",
      index === 0 ? dark : slate
    );

    instructionY += height + 1;
  });

  y += instructionHeight + 13;

  // SIGNATURES
  doc.setDrawColor(...slate);
  doc.line(left, y, 36, y);
  doc.line(44, y, right, y);

  setText("Dibuat oleh", 21, y + 5, 6, "bold", dark, "center");
  setText("Disetujui oleh", 59, y + 5, 6, "bold", dark, "center");

  setText(
    "Finance / Admin",
    21,
    y + 22,
    5.5,
    "normal",
    slate,
    "center"
  );

  setText(
    "Finance Manager / Management",
    59,
    y + 22,
    5,
    "normal",
    slate,
    "center"
  );

  y += 31;

  // FOOTER
  line(y);

  y += 6;

  setText(
    COMPANY.name,
    center,
    y,
    7,
    "bold",
    green,
    "center"
  );

  y += 4;

  setText(
    "MGB ERP · FINANCE CONTROL CENTER",
    center,
    y,
    5.5,
    "normal",
    slate,
    "center"
  );

  y += 4;

  setText(
    "Dokumen internal perusahaan",
    center,
    y,
    5.5,
    "normal",
    slate,
    "center"
  );

  y += 4;

  setText(
    documentNumber,
    center,
    y,
    5.5,
    "normal",
    slate,
    "center"
  );

  // AutoTable digunakan untuk menyusun data invoice secara terstruktur
  // dan menjaga kompatibilitas jsPDF-AutoTable.
  // Tabel ringkas ini ditempatkan sebagai metadata PDF.
  const tableDoc = doc as jsPDF & {
    lastAutoTable?: { finalY: number };
  };

  autoTable(doc, {
    startY: y + 5,
    head: [["INVOICE", "SISA KEWAJIBAN"]],
    body: openInvoices.map((invoice) => [
      invoice.invoiceNumber,
      money(invoice.outstanding),
    ]),
    theme: "plain",
    styles: {
      font: "helvetica",
      fontSize: 5,
      cellPadding: 1,
      textColor: dark,
      overflow: "linebreak",
    },
    headStyles: {
      fontStyle: "bold",
      textColor: green,
    },
    columnStyles: {
      0: { cellWidth: 39 },
      1: { halign: "right" },
    },
    margin: {
      left,
      right: 6,
    },
  });

  return doc;
}

async function downloadFinanceReceipt(
  supplierName: string,
  invoices: InvoiceLine[],
  notify: (message: string) => void
) {
  const openInvoices = invoices.filter(
    (invoice) => invoice.outstanding > 0
  );

  if (!openInvoices.length) {
    notify("Tidak ada tagihan terbuka untuk dibuatkan struk.");
    return;
  }

  const documentNumber = createReceiptNumber();

  // Buka tab secara langsung dari interaksi pengguna agar tidak
  // terblokir popup blocker browser.
  const popup = window.open("", "_blank");

  if (!popup) {
    notify(
      "Popup diblokir browser. Izinkan popup untuk MGB ERP lalu coba kembali."
    );
    return;
  }

  const html = createFinanceReceiptHTML(
    supplierName,
    openInvoices,
    documentNumber
  );

  popup.document.open();
  popup.document.write(html);
  popup.document.close();

  try {
    const pdf = await generateFinanceReceiptPDF(
      supplierName,
      openInvoices,
      documentNumber
    );

    const blob = pdf.output("blob");
    const pdfUrl = URL.createObjectURL(blob);

    const actions = popup.document.querySelector(".actions");

    if (actions) {
      actions.innerHTML = `
        <button
          type="button"
          id="download-finance-pdf"
          style="background:#2B2034;color:white"
        >
          Download PDF
        </button>

        <button
          type="button"
          id="print-finance-pdf"
          style="background:#e2e8f0;color:#172033"
        >
          Print PDF
        </button>

        <button
          type="button"
          id="close-finance-receipt"
          style="background:#64748b;color:white"
        >
          Tutup
        </button>
      `;

      const downloadButton = popup.document.getElementById(
        "download-finance-pdf"
      );

      const printButton = popup.document.getElementById(
        "print-finance-pdf"
      );

      const closeButton = popup.document.getElementById(
        "close-finance-receipt"
      );

      downloadButton?.addEventListener("click", () => {
        const link = popup.document.createElement("a");

        link.href = pdfUrl;
        link.download = `${documentNumber}.pdf`;

        popup.document.body.appendChild(link);
        link.click();
        link.remove();
      });

      printButton?.addEventListener("click", () => {
        popup.focus();
        popup.print();
      });

      closeButton?.addEventListener("click", () => {
        URL.revokeObjectURL(pdfUrl);
        popup.close();
      });

      popup.addEventListener(
        "beforeunload",
        () => URL.revokeObjectURL(pdfUrl),
        { once: true }
      );
    }

    notify(
      `Struk ${documentNumber} berhasil disiapkan. Pilih Download PDF atau Print PDF pada tab baru.`
    );
  } catch (error) {
    console.error("Finance receipt PDF error:", error);

    notify(
      "Struk berhasil dibuka, tetapi PDF gagal dibuat. Periksa console browser."
    );
  }
}

/* =========================================================
   UI COMPONENTS
   ========================================================= */

function WhatsAppIcon({ size = 17 }: { size?: number }) {
  return <MessageCircle size={size} />;
}

function Kpi({
  title,
  value,
  detail,
  icon,
  tone,
}: {
  title: string;
  value: string;
  detail: string;
  icon: ReactNode;
  tone: "emerald" | "rose" | "amber" | "blue";
}) {
  const tones = {
    emerald:
      "bg-emerald-50 text-emerald-700 ring-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900",
    rose:
      "bg-rose-50 text-rose-700 ring-rose-100 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900",
    amber:
      "bg-amber-50 text-amber-700 ring-amber-100 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900",
    blue:
      "bg-blue-50 text-blue-700 ring-blue-100 dark:bg-blue-950/40 dark:text-blue-300 dark:ring-blue-900",
  };

  return (
    <div className="group rounded-2xl border border-slate-200/80 bg-card p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-lg dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            {title}
          </p>
          <p className="mt-2 break-words text-xl font-bold tracking-tight text-slate-900 dark:text-orange-300 sm:text-2xl">
            {value}
          </p>
        </div>
        <div className={`rounded-xl p-3 ring-1 ${tones[tone]}`}>
          {icon}
        </div>
      </div>

      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
        {detail}
      </p>
    </div>
  );
}

function TableMessage({ text }: { text: string }) {
  return (
    <tr>
      <td
        colSpan={7}
        className="px-5 py-12 text-center text-sm text-slate-500 dark:text-slate-400"
      >
        {text}
      </td>
    </tr>
  );
}

/* =========================================================
   MAIN PAGE
   ========================================================= */

export default function PengingatHutangPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [canEditRecipients, setCanEditRecipients] = useState(false);

  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [savingPhone, setSavingPhone] = useState<number | null>(null);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("ALL");

  const [tab, setTab] = useState<
    "payables" | "history" | "settings"
  >("payables");

  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [waTarget, setWaTarget] = useState<WhatsAppTarget | null>(null);
  const [waPhone, setWaPhone] = useState("");
  const [waMessage, setWaMessage] = useState("");
  const [copiedMessage, setCopiedMessage] = useState(false);

  const [copiedInvoiceId, setCopiedInvoiceId] = useState<number | null>(
    null
  );

  const [copiedSupplierKey, setCopiedSupplierKey] = useState<string | null>(
    null
  );

  const [selectedInternalRecipient, setSelectedInternalRecipient] =
    useState("");

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);

    try {
      const [response, recipientResponse] = await Promise.all([
        fetch("/api/payable-reminders", { cache: "no-store" }),
        fetch("/api/payable-reminders/recipients", {
          cache: "no-store",
        }),
      ]);

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(
          payload?.error || "Gagal memuat pengingat hutang."
        );
      }

      setData(payload);

      if (recipientResponse.ok) {
        const recipientPayload = await recipientResponse.json();

        const users = (recipientPayload.users ?? []).map(
          (u: Recipient) => ({ ...u })
        );

        setRecipients(users);
        setCanEditRecipients(Boolean(recipientPayload.canEdit));

        setSelectedInternalRecipient((current) => {
          if (
            current &&
            users.some((u: Recipient) => String(u.id) === current)
          ) {
            return current;
          }

          const firstWithPhone = users.find((u: Recipient) =>
            Boolean(normalizePhone(u.whatsappPhone || ""))
          );

          return firstWithPhone ? String(firstWithPhone.id) : "";
        });
      }
    } catch (error) {
      setNotice({
        type: "error",
        text:
          error instanceof Error
            ? error.message
            : "Gagal memuat data.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredPayables = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("id-ID");

    return (data?.payables ?? []).filter((p) => {
      const matchesQuery =
        !normalized ||
        `${p.supplierName} ${p.invoiceNumber} ${p.source}`
          .toLocaleLowerCase("id-ID")
          .includes(normalized);

      const matchesFilter =
        filter === "ALL" ||
        (filter === "OVERDUE" &&
          p.daysLeft != null &&
          p.daysLeft < 0) ||
        (filter === "TODAY" && p.daysLeft === 0) ||
        (filter === "NEXT7" &&
          p.daysLeft != null &&
          p.daysLeft >= 0 &&
          p.daysLeft <= 7) ||
        (filter === "NO_DATE" && p.daysLeft == null);

      return matchesQuery && matchesFilter;
    });
  }, [data, filter, query]);

  const supplierGroups = useMemo(
    () => groupPayables(data?.payables ?? []),
    [data]
  );

  const overduePayables = useMemo(
    () =>
      (data?.payables ?? []).filter(
        (p) => p.outstanding > 0 && p.daysLeft != null && p.daysLeft < 0
      ),
    [data]
  );

  const dueTodayPayables = useMemo(
    () =>
      (data?.payables ?? []).filter(
        (p) => p.outstanding > 0 && p.daysLeft === 0
      ),
    [data]
  );

  const dueActionGroups = useMemo(
    () => groupPayables([...overduePayables, ...dueTodayPayables]),
    [overduePayables, dueTodayPayables]
  );

  async function copyText(text: string, successMessage: string) {
    try {
      await navigator.clipboard.writeText(text);

      setNotice({
        type: "success",
        text: successMessage,
      });

      return true;
    } catch {
      setNotice({
        type: "error",
        text: "Tidak dapat menyalin otomatis. Silakan salin pesan dari pratinjau.",
      });

      return false;
    }
  }

  async function copySupplierMessage(p: Payable) {
    const key = p.supplierName.trim().toLocaleLowerCase("id-ID");

    const group = supplierGroups.find(
      (item) =>
        item.supplierName.toLocaleLowerCase("id-ID") === key
    );

    const invoices = group?.invoices ?? [toInvoiceLine(p)];

    const message = buildSupplierMessage(
      p.supplierName || "Supplier",
      invoices
    );

    const ok = await copyText(
      message,
      `Pesan WhatsApp untuk ${p.supplierName} berhasil disalin.`
    );

    if (ok) {
      setCopiedInvoiceId(p.id);
      setCopiedSupplierKey(key);
    }
  }

  async function copyAllSupplierMessages() {
    const messages = supplierGroups.map((group) =>
      buildSupplierMessage(group.supplierName, group.invoices)
    );

    if (!messages.length) {
      setNotice({
        type: "error",
        text: "Tidak ada invoice dengan sisa hutang untuk disalin.",
      });
      return;
    }

    const ok = await copyText(
      messages.join("\n\n\n================================\n\n\n"),
      `Pesan untuk ${messages.length} supplier berhasil disalin.`
    );

    if (ok) setCopiedSupplierKey("ALL");
  }

  async function runCheck() {
    setChecking(true);
    setNotice(null);

    try {
      const response = await fetch("/api/payable-reminders", {
        method: "POST",
      });

      const payload = await response.json();

      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || "Pemeriksaan gagal.");
      }

      setNotice({
        type: "success",
        text: `Pemeriksaan selesai. ${payload.createdReminders ?? 0} pengingat baru dibuat. Pengiriman WhatsApp tetap manual melalui WhatsApp Web.`,
      });

      await load(true);
    } catch (error) {
      setNotice({
        type: "error",
        text:
          error instanceof Error
            ? error.message
            : "Pemeriksaan gagal.",
      });
    } finally {
      setChecking(false);
    }
  }

  async function markRead(reminder: Reminder) {
    try {
      const response = await fetch(
        `/api/payable-reminders/${reminder.id}/read`,
        { method: "PATCH" }
      );

      if (!response.ok) {
        throw new Error("Gagal menandai pengingat sebagai dibaca.");
      }

      setData((old) =>
        old
          ? {
              ...old,
              reminders: old.reminders.map((item) =>
                item.id === reminder.id
                  ? {
                      ...item,
                      readAt: new Date().toISOString(),
                    }
                  : item
              ),
              summary: {
                ...old.summary,
                unreadReminders: Math.max(
                  0,
                  old.summary.unreadReminders -
                    (reminder.readAt ? 0 : 1)
                ),
              },
            }
          : old
      );
    } catch (error) {
      setNotice({
        type: "error",
        text:
          error instanceof Error
            ? error.message
            : "Gagal menandai pengingat sebagai dibaca.",
      });
    }
  }

  async function savePhone(recipient: Recipient) {
    setSavingPhone(recipient.id);
    setNotice(null);

    try {
      const response = await fetch(
        "/api/payable-reminders/recipients",
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            userId: recipient.id,
            whatsappPhone: recipient.whatsappPhone ?? "",
          }),
        }
      );

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(
          payload.error || "Nomor WhatsApp gagal disimpan."
        );
      }

      setNotice({
        type: "success",
        text: `Nomor WhatsApp ${recipient.fullname} berhasil disimpan.`,
      });

      await load(true);
    } catch (error) {
      setNotice({
        type: "error",
        text:
          error instanceof Error
            ? error.message
            : "Gagal menyimpan nomor.",
      });
    } finally {
      setSavingPhone(null);
    }
  }

  function openWhatsAppDialog(target: WhatsAppTarget) {
    setWaTarget(target);
    setWaPhone(normalizePhone(target.phone));
    setWaMessage(target.message);
    setCopiedMessage(false);
  }

  function openFromPayable(p: Payable) {
    const key = p.supplierName.trim().toLocaleLowerCase("id-ID");

    const group = supplierGroups.find(
      (item) =>
        item.supplierName.toLocaleLowerCase("id-ID") === key
    );

    const invoices = group?.invoices ?? [toInvoiceLine(p)];

    const supplierName = p.supplierName || "Supplier";

    openWhatsAppDialog({
      mode: "SUPPLIER",
      recipientName: supplierName,
      supplierName,
      phone: group?.phone || phoneOf(p),
      invoices,
      message: buildSupplierMessage(supplierName, invoices),
    });
  }

  function openFromReminder(r: Reminder) {
    const payable = data?.payables.find(
      (p) => p.id === r.payableId
    );

    if (payable) {
      openFromPayable(payable);
      return;
    }

    const invoices: InvoiceLine[] = [
      {
        id: r.payableId,
        invoiceNumber: r.invoiceNumber,
        source: r.source,
        invoiceDate: null,
        dueDate: r.dueDate || null,
        daysLeft: null,
        amount: r.outstanding,
        paidAmount: 0,
        outstanding: r.outstanding,
      },
    ];

    openWhatsAppDialog({
      mode: "SUPPLIER",
      recipientName: r.supplierName,
      supplierName: r.supplierName,
      phone: normalizePhone(
        r.supplierPhone || r.whatsappPhone || ""
      ),
      invoices,
      message: buildSupplierMessage(r.supplierName, invoices),
    });
  }

  function openInternalSummary() {
    const recipient = recipients.find(
      (r) => String(r.id) === selectedInternalRecipient
    );

    if (!recipient) {
      setNotice({
        type: "error",
        text: "Pilih penerima Finance/Management terlebih dahulu.",
      });
      return;
    }

    const phone = normalizePhone(recipient.whatsappPhone || "");

    if (!phone) {
      setNotice({
        type: "error",
        text: `Nomor WhatsApp ${recipient.fullname} belum diatur. Isi nomornya di tab Pengaturan.`,
      });

      setTab("settings");
      return;
    }

    const payables = data?.payables ?? [];

    const invoices = payables
      .filter((p) => p.outstanding > 0)
      .map(toInvoiceLine);

    openWhatsAppDialog({
      mode: "INTERNAL",
      recipientName: recipient.fullname,
      phone,
      invoices,
      message: buildInternalMessage(
        payables,
        recipient.fullname
      ),
    });
  }

  function sendManualWhatsApp() {
    if (!waTarget) return;

    const phone = normalizePhone(waPhone);

    if (!phone || phone.length < 9 || phone.length > 15) {
      setNotice({
        type: "error",
        text: "Masukkan nomor WhatsApp yang valid. Contoh: 628123456789.",
      });
      return;
    }

    if (!waMessage.trim()) {
      setNotice({
        type: "error",
        text: "Isi pesan tidak boleh kosong.",
      });
      return;
    }

    const url = new URL("https://web.whatsapp.com/send");

    url.searchParams.set("phone", phone);
    url.searchParams.set("text", waMessage);

    window.open(url.toString(), "_blank", "noopener,noreferrer");

    const name = waTarget.recipientName;

    setWaTarget(null);

    setNotice({
      type: "success",
      text: `WhatsApp Web dibuka untuk ${name}. Periksa penerima dan isi pesan, lalu tekan Kirim di WhatsApp Web.`,
    });
  }

  async function copyMessage() {
    const ok = await copyText(
      waMessage,
      "Pesan berhasil disalin."
    );

    if (ok) setCopiedMessage(true);
  }

  const summary = data?.summary;

  const tabs = [
    {
      id: "payables",
      label: "Daftar hutang",
      icon: WalletCards,
    },
    {
      id: "history",
      label: "Riwayat pengingat",
      icon: BellRing,
    },
    {
      id: "settings",
      label: "Pengaturan",
      icon: Settings2,
    },
  ] as const;

  return (
    <main className="min-h-screen bg-[var(--erp-panel-tone-f6f5f6)] px-3 py-4 text-slate-800 dark:bg-[#0b1220] dark:text-slate-100 sm:px-6 sm:py-6 lg:px-8">
      <div className="mx-auto max-w-[1600px] space-y-6">

        {/* HEADER */}

        <section className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-[var(--erp-tone-201826)] via-[var(--erp-tone-31243b)] to-[var(--erp-tone-7a4e73)] p-5 text-white shadow-xl shadow-emerald-950/10 sm:rounded-[30px] sm:p-8">
          <div className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full border border-white/10" />
          <div className="pointer-events-none absolute -right-5 -top-12 h-56 w-56 rounded-full border border-white/10" />
          <div className="pointer-events-none absolute bottom-[-110px] left-[42%] h-64 w-64 rounded-full bg-white/[0.04] blur-2xl" />

          <div className="relative flex flex-col justify-between gap-7 xl:flex-row xl:items-end">
            <div className="max-w-3xl">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[10px] font-bold tracking-[0.18em] text-emerald-50 sm:text-xs">
                <ShieldCheck size={15} />
                FINANCE CONTROL CENTER
              </div>

              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">
                Pengingat Pembayaran Hutang
              </h1>

              <p className="mt-3 max-w-2xl text-sm leading-6 text-emerald-50/80 sm:text-base">
                Pusat kontrol kewajiban supplier, monitoring jatuh tempo,
                permintaan pembayaran internal, dan rekonsiliasi Finance.
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-white/85">
                  <CalendarClock size={13} />
                  Asia/Jakarta
                </span>

                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-white/85">
                  <FileText size={13} />
                  PurchasePayable
                </span>

                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/20 bg-emerald-300/15 px-3 py-1.5 font-semibold text-emerald-50">
                  <MessageCircle size={13} />
                  WhatsApp Web · Manual
                </span>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap gap-2">
              <button
                onClick={() => void load()}
                disabled={loading || checking}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold transition hover:bg-white/15 disabled:opacity-50"
              >
                <RefreshCw
                  size={16}
                  className={loading ? "animate-spin" : ""}
                />
                Segarkan
              </button>

              <button
                onClick={() => void runCheck()}
                disabled={checking || loading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-card px-4 py-2.5 text-sm font-bold text-[var(--erp-arb-2b2034)] shadow-lg transition hover:bg-emerald-50 disabled:opacity-50"
              >
                <BellRing
                  size={16}
                  className={checking ? "animate-pulse" : ""}
                />
                {checking ? "Memeriksa..." : "Periksa sekarang"}
              </button>
            </div>
          </div>
        </section>

        {/* NOTICE */}

        {notice && (
          <div
            role="status"
            className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm shadow-sm ${
              notice.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200"
                : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200"
            }`}
          >
            {notice.type === "success" ? (
              <Check size={18} className="mt-0.5 shrink-0" />
            ) : (
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
            )}

            <span className="flex-1 leading-6">
              {notice.text}
            </span>

            <button
              onClick={() => setNotice(null)}
              aria-label="Tutup pesan"
              className="rounded-lg p-1 opacity-70 transition hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* KPI */}

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi
            title="Total sisa hutang"
            value={IDR(summary?.totalOutstanding ?? 0)}
            detail={`${summary?.openPayables ?? 0} tagihan belum lunas`}
            icon={<CircleDollarSign size={20} />}
            tone="emerald"
          />

          <Kpi
            title="Sudah terlambat"
            value={String(summary?.overdueCount ?? 0)}
            detail="Tagihan melewati jatuh tempo"
            icon={<AlertTriangle size={20} />}
            tone="rose"
          />

          <Kpi
            title="Jatuh tempo hari ini"
            value={String(summary?.dueTodayCount ?? 0)}
            detail="Perlu ditinjau hari ini"
            icon={<CalendarClock size={20} />}
            tone="amber"
          />

          <Kpi
            title="7 hari ke depan"
            value={String(summary?.next7DaysCount ?? 0)}
            detail={`${summary?.unreadReminders ?? 0} pengingat belum dibaca`}
            icon={<BellRing size={20} />}
            tone="blue"
          />
        </section>

        {/* FINANCE PAYMENT RECEIPT PANEL */}

        <section className="relative overflow-hidden rounded-[25px] border border-amber-200/80 bg-card shadow-sm dark:border-amber-900/60 dark:bg-slate-900">
          <div className="absolute right-0 top-0 h-40 w-40 rounded-full bg-amber-100/50 blur-3xl dark:bg-amber-900/20" />

          <div className="relative p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="flex items-start gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                  <Receipt size={23} />
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 sm:text-lg">
                      Internal Payment Request
                    </h2>

                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-bold tracking-wide text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
                      FINANCE DOCUMENT
                    </span>
                  </div>

                  <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">
                    Buat struk permintaan pembayaran untuk Finance berdasarkan
                    invoice yang sudah jatuh tempo atau terlambat.
                    Format thermal receipt 80 mm dan dapat disimpan sebagai PDF.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  disabled={dueActionGroups.length === 0}
                  onClick={() =>
                    downloadFinanceReceipt(
                      "REKAP SELURUH SUPPLIER",
                      dueActionGroups.flatMap((group) =>
                        group.invoices.filter(
                          (i) =>
                            i.daysLeft != null &&
                            i.daysLeft <= 0
                        )
                      ),
                      (message) =>
                        setNotice({
                          type: "success",
                          text: message,
                        })
                    )
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-2b2034)] px-4 py-3 text-sm font-bold text-white shadow-md transition hover:bg-[var(--erp-tone-392c44)] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-orange-600 dark:hover:bg-orange-500"
                >
                  <Printer size={16} />
                  Cetak semua tagihan tempo
                </button>
              </div>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-rose-100 bg-rose-50/70 p-4 dark:border-rose-900/40 dark:bg-rose-950/20">
                <div className="flex items-center gap-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  <AlertTriangle size={15} />
                  Terlambat
                </div>
                <p className="mt-2 text-2xl font-bold text-rose-800 dark:text-rose-300">
                  {overduePayables.length}
                </p>
                <p className="mt-1 text-xs text-rose-600/80 dark:text-rose-300/70">
                  Invoice perlu segera dibayar
                </p>
              </div>

              <div className="rounded-2xl border border-amber-100 bg-amber-50/70 p-4 dark:border-amber-900/40 dark:bg-amber-950/20">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
                  <Clock3 size={15} />
                  Jatuh tempo hari ini
                </div>
                <p className="mt-2 text-2xl font-bold text-amber-800 dark:text-amber-300">
                  {dueTodayPayables.length}
                </p>
                <p className="mt-1 text-xs text-amber-700/80 dark:text-amber-300/70">
                  Invoice perlu diproses hari ini
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <WalletCards size={15} />
                  Total kewajiban jatuh tempo
                </div>
                <p className="mt-2 break-words text-xl font-bold text-slate-900 dark:text-orange-300">
                  {IDR(
                    [...overduePayables, ...dueTodayPayables].reduce(
                      (sum, p) => sum + p.outstanding,
                      0
                    )
                  )}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Berdasarkan saldo PurchasePayable
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-3 text-xs leading-5 text-slate-500 dark:bg-slate-950 dark:text-slate-400">
              <Info size={15} className="mt-0.5 shrink-0" />
              Struk ditujukan kepada Finance internal untuk proses pembayaran
              kewajiban perusahaan. Pembuatan struk tidak mengubah saldo,
              status invoice, ataupun status pembayaran.
            </div>
          </div>
        </section>

        {/* MAIN MANAGEMENT */}

        <section className="overflow-hidden rounded-[24px] border border-slate-200/80 bg-card shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-4 border-b border-slate-100 p-3 dark:border-slate-800 sm:p-5">
            <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 sm:text-lg">
                  Manajemen tagihan
                </h2>

                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
                  Pantau kewajiban MGB dan siapkan dokumen pembayaran.
                </p>
              </div>

              {tab === "payables" && (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <div className="relative">
                    <Search
                      size={16}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />

                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Cari supplier / invoice..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-950 sm:w-64"
                    />
                  </div>

                  <select
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-card px-3 py-2.5 text-sm outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="ALL">Semua tagihan</option>
                    <option value="OVERDUE">Terlambat</option>
                    <option value="TODAY">Jatuh tempo hari ini</option>
                    <option value="NEXT7">7 hari ke depan</option>
                    <option value="NO_DATE">Tanpa tanggal tempo</option>
                  </select>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {tabs.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                    tab === id
                      ? "bg-[var(--erp-panel-tone-ece9ee)] text-[var(--erp-arb-3c2c49)] dark:bg-orange-500/15 dark:text-orange-300"
                      : "text-slate-500 hover:bg-slate-50 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  }`}
                >
                  <Icon size={16} />
                  {label}

                  {id === "history" &&
                    (summary?.unreadReminders ?? 0) > 0 && (
                      <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {summary?.unreadReminders}
                      </span>
                    )}
                </button>
              ))}
            </div>
          </div>

          {/* PAYABLES TAB */}

          {tab === "payables" && (
            <>
              <div className="border-b border-slate-100 px-4 py-4 dark:border-slate-800 sm:px-5">
                <div className="grid gap-4 xl:grid-cols-[1fr_auto] xl:items-center">
                  <div>
                    <div className="flex items-center gap-2">
                      <Users
                        size={19}
                        className="text-emerald-700 dark:text-orange-300"
                      />

                      <h3 className="font-bold text-slate-900 dark:text-slate-100">
                        Rekap internal Finance / Management
                      </h3>
                    </div>

                    <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">
                      Gabungkan seluruh invoice terbuka dari semua supplier
                      menjadi satu laporan internal, lengkap dengan total
                      dan prioritas tempo.
                    </p>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <select
                      value={selectedInternalRecipient}
                      onChange={(e) =>
                        setSelectedInternalRecipient(e.target.value)
                      }
                      className="min-w-0 rounded-xl border border-slate-200 bg-card px-3 py-2.5 text-sm outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 sm:min-w-56"
                    >
                      <option value="">Pilih penerima internal</option>

                      {recipients.map((r) => (
                        <option key={r.id} value={String(r.id)}>
                          {r.fullname} · {r.role}
                        </option>
                      ))}
                    </select>

                    <button
                      onClick={openInternalSummary}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-281d30)] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--erp-tone-392c44)] dark:bg-orange-600 dark:hover:bg-orange-500"
                    >
                      <Send size={15} />
                      Siapkan rekap
                    </button>

                    <button
                      onClick={() => {
                        const recipient = recipients.find(
                          (r) =>
                            String(r.id) === selectedInternalRecipient
                        );

                        const message = buildInternalMessage(
                          data?.payables ?? [],
                          recipient?.fullname ||
                            "Finance / Management"
                        );

                        void copyText(
                          message,
                          "Rekap internal berhasil disalin."
                        );
                      }}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-card px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Copy size={15} />
                      Salin rekap semua
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800 sm:px-5">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Menampilkan{" "}
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {filteredPayables.length}
                  </span>{" "}
                  tagihan
                </p>

                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <MessageCircle size={13} />
                  Invoice supplier yang sama digabung otomatis
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[1250px] text-left text-sm">
                  <thead className="bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-950/60 dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-4 font-bold">
                        Supplier / Tagihan
                      </th>
                      <th className="px-4 py-4 font-bold">Sumber</th>
                      <th className="px-4 py-4 font-bold">Jatuh tempo</th>
                      <th className="px-4 py-4 text-right font-bold">
                        Total
                      </th>
                      <th className="px-4 py-4 text-right font-bold">
                        Terbayar
                      </th>
                      <th className="px-5 py-4 text-right font-bold">
                        Sisa hutang
                      </th>
                      <th className="px-5 py-4 text-right font-bold">
                        Tindakan
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {loading ? (
                      <TableMessage text="Memuat data hutang..." />
                    ) : filteredPayables.length === 0 ? (
                      <TableMessage text="Tidak ada tagihan sesuai filter." />
                    ) : (
                      filteredPayables.map((p) => {
                        const key = p.supplierName
                          .trim()
                          .toLocaleLowerCase("id-ID");

                        const group = supplierGroups.find(
                          (item) =>
                            item.supplierName.toLocaleLowerCase("id-ID") ===
                            key
                        );

                        const copied = copiedInvoiceId === p.id;

                        const isDue =
                          p.daysLeft != null && p.daysLeft <= 0;

                        return (
                          <tr
                            key={p.id}
                            className="transition hover:bg-emerald-50/40 dark:hover:bg-slate-800/50"
                          >
                            <td className="px-5 py-4">
                              <div className="font-semibold text-slate-900 dark:text-slate-100">
                                {p.supplierName}
                              </div>

                              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                {p.invoiceNumber}
                                <span className="px-1">·</span>
                                ID {p.id}
                              </div>

                              {group && group.invoices.length > 1 && (
                                <span className="mt-2 inline-flex rounded-full bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
                                  {group.invoices.length} invoice akan digabung
                                </span>
                              )}
                            </td>

                            <td className="px-4 py-4">
                              <span className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300">
                                {p.source}
                              </span>
                            </td>

                            <td className="px-4 py-4">
                              <div className="font-medium">
                                {DATE(p.dueDate)}
                              </div>

                              <span
                                className={`mt-1 inline-flex rounded-full border px-2 py-1 text-[11px] font-semibold ${statusTone(p.status)}`}
                              >
                                {dueLabel(p.daysLeft)}
                              </span>
                            </td>

                            <td className="px-4 py-4 text-right tabular-nums text-slate-500 dark:text-slate-400">
                              {IDR(p.amount)}
                            </td>

                            <td className="px-4 py-4 text-right tabular-nums text-slate-500 dark:text-slate-400">
                              {IDR(p.paidAmount)}
                            </td>

                            <td className="px-5 py-4 text-right">
                              <div className="font-bold tabular-nums text-slate-900 dark:text-orange-300">
                                {IDR(p.outstanding)}
                              </div>

                              <Link
                                href="/purchase-payable"
                                className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--erp-legacy-7a4e73)] hover:underline dark:text-orange-300"
                              >
                                Detail hutang
                                <ChevronRight size={13} />
                              </Link>
                            </td>

                            <td className="px-5 py-4">
                              <div className="flex flex-wrap justify-end gap-2">
                                {isDue && p.outstanding > 0 && (
                                  <button
                                    onClick={() =>
                                      downloadFinanceReceipt(
                                        p.supplierName,
                                        [toInvoiceLine(p)],
                                        (message) =>
                                          setNotice({
                                            type: "success",
                                            text: message,
                                          })
                                      )
                                    }
                                    title="Buat struk pembayaran Finance"
                                    className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-bold text-amber-800 transition hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300"
                                  >
                                    <Receipt size={14} />
                                    Struk Finance
                                  </button>
                                )}

                                <button
                                  onClick={() =>
                                    void copySupplierMessage(p)
                                  }
                                  disabled={p.outstanding <= 0}
                                  title="Salin pesan WhatsApp supplier"
                                  className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-card px-3 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                  {copied ? (
                                    <Check size={14} />
                                  ) : (
                                    <Copy size={14} />
                                  )}
                                  {copied ? "Tersalin" : "Salin pesan"}
                                </button>

                                <button
                                  onClick={() => openFromPayable(p)}
                                  disabled={p.outstanding <= 0}
                                  className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[var(--erp-tone-281d30)] px-3 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[var(--erp-tone-392c44)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-emerald-700 dark:hover:bg-emerald-600"
                                >
                                  <WhatsAppIcon size={15} />
                                  WhatsApp
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* SUPPLIER GROUPS */}

              {supplierGroups.length > 0 && (
                <div className="border-t border-slate-100 p-4 dark:border-slate-800 sm:p-5">
                  <div className="mb-3 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <h3 className="font-bold text-slate-900 dark:text-slate-100">
                        Pesan gabungan per supplier
                      </h3>

                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Salin pesan untuk satu supplier atau semua supplier sekaligus.
                      </p>
                    </div>

                    <button
                      onClick={() => void copyAllSupplierMessages()}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-bold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300 dark:hover:bg-emerald-950/60"
                    >
                      {copiedSupplierKey === "ALL" ? (
                        <Check size={15} />
                      ) : (
                        <Copy size={15} />
                      )}

                      {copiedSupplierKey === "ALL"
                        ? "Semua pesan tersalin"
                        : "Salin pesan semua supplier"}
                    </button>
                  </div>

                  <div className="grid gap-3 xl:grid-cols-2">
                    {supplierGroups.map((group) => {
                      const key = group.supplierName.toLocaleLowerCase(
                        "id-ID"
                      );

                      const copied = copiedSupplierKey === key;

                      const dueInvoices = group.invoices.filter(
                        (i) =>
                          i.daysLeft != null &&
                          i.daysLeft <= 0 &&
                          i.outstanding > 0
                      );

                      return (
                        <div
                          key={key}
                          className="rounded-2xl border border-slate-200 p-4 transition hover:border-emerald-200 hover:shadow-sm dark:border-slate-800 dark:hover:border-emerald-900"
                        >
                          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 dark:text-slate-100">
                                {group.supplierName}
                              </p>

                              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                {group.invoices.length} invoice terbuka
                              </p>

                              <p className="mt-2 text-lg font-bold text-emerald-800 dark:text-orange-300">
                                {IDR(group.total)}
                              </p>
                            </div>

                            <div className="flex flex-wrap gap-2">
                              {dueInvoices.length > 0 && (
                                <button
                                  onClick={() =>
                                    downloadFinanceReceipt(
                                      group.supplierName,
                                      dueInvoices,
                                      (message) =>
                                        setNotice({
                                          type: "success",
                                          text: message,
                                        })
                                    )
                                  }
                                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300"
                                >
                                  <Printer size={14} />
                                  Struk tempo ({dueInvoices.length})
                                </button>
                              )}

                              <button
                                onClick={() => {
                                  const message = buildSupplierMessage(
                                    group.supplierName,
                                    group.invoices
                                  );

                                  void copyText(
                                    message,
                                    `Pesan untuk ${group.supplierName} berhasil disalin.`
                                  ).then((ok) => {
                                    if (ok) setCopiedSupplierKey(key);
                                  });
                                }}
                                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                {copied ? (
                                  <Check size={14} />
                                ) : (
                                  <Copy size={14} />
                                )}
                                {copied ? "Tersalin" : "Salin pesan"}
                              </button>

                              <button
                                onClick={() =>
                                  openWhatsAppDialog({
                                    mode: "SUPPLIER",
                                    recipientName: group.supplierName,
                                    supplierName: group.supplierName,
                                    phone: group.phone,
                                    invoices: group.invoices,
                                    message: buildSupplierMessage(
                                      group.supplierName,
                                      group.invoices
                                    ),
                                  })
                                }
                                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--erp-tone-281d30)] px-3 py-2 text-xs font-bold text-white hover:bg-[var(--erp-tone-392c44)] dark:bg-emerald-700 dark:hover:bg-emerald-600"
                              >
                                <MessageCircle size={14} />
                                WhatsApp
                              </button>
                            </div>
                          </div>

                          <div className="mt-3 space-y-2">
                            {group.invoices.map((invoice) => (
                              <div
                                key={invoice.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-950"
                              >
                                <div>
                                  <p className="font-semibold text-slate-800 dark:text-slate-200">
                                    {invoice.invoiceNumber}
                                  </p>

                                  <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                                    Tempo {DATE(invoice.dueDate)} ·{" "}
                                    {dueLabel(invoice.daysLeft)}
                                  </p>
                                </div>

                                <p className="font-bold tabular-nums text-slate-900 dark:text-orange-300">
                                  {IDR(invoice.outstanding)}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {/* HISTORY TAB */}

          {tab === "history" && (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {(data?.reminders ?? []).length === 0 ? (
                <div className="p-12 text-center">
                  <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800">
                    <BellRing size={25} />
                  </div>

                  <p className="font-semibold">
                    Belum ada riwayat pengingat
                  </p>

                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Gunakan Periksa sekarang untuk memeriksa tagihan.
                  </p>
                </div>
              ) : (
                data?.reminders.map((r) => (
                  <div
                    key={r.id}
                    className={`flex flex-col gap-4 px-4 py-4 transition sm:px-5 ${
                      r.readAt
                        ? ""
                        : "bg-emerald-50/50 dark:bg-emerald-950/10"
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                          r.stage === "OVERDUE"
                            ? "bg-rose-100 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300"
                            : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                        }`}
                      >
                        <BellRing size={18} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">
                            {r.supplierName}
                          </span>

                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusTone(r.stage)}`}
                          >
                            {stageLabel(r.stage)}
                          </span>

                          {!r.readAt && (
                            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                              BARU
                            </span>
                          )}
                        </div>

                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                          {r.invoiceNumber} · Sisa {IDR(r.outstanding)} ·
                          Tempo {DATE(r.dueDate)}
                        </p>

                        <p className="mt-1 text-xs text-slate-400">
                          {DATE_TIME(r.createdAt)}
                        </p>

                        {r.whatsappError && (
                          <p className="mt-2 text-xs text-rose-600 dark:text-rose-300">
                            Catatan status WhatsApp sebelumnya:{" "}
                            {r.whatsappError}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                        <span
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${statusTone(r.whatsappStatus)}`}
                        >
                          {r.whatsappStatus === "SENT"
                            ? "Status lama: terkirim"
                            : r.whatsappStatus === "FAILED"
                              ? "Status lama: gagal"
                              : "Belum ada konfirmasi"}
                        </span>

                        {!r.readAt && (
                          <button
                            onClick={() => void markRead(r)}
                            className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:bg-white dark:border-slate-700 dark:hover:bg-slate-800"
                            title="Tandai dibaca"
                          >
                            <CheckCheck size={16} />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <button
                        onClick={() => {
                          const invoice = data?.payables.find(
                            (p) => p.id === r.payableId
                          );

                          const lines = invoice
                            ? [toInvoiceLine(invoice)]
                            : [
                                {
                                  id: r.payableId,
                                  invoiceNumber: r.invoiceNumber,
                                  source: r.source,
                                  invoiceDate: null,
                                  dueDate: r.dueDate || null,
                                  daysLeft: null,
                                  amount: r.outstanding,
                                  paidAmount: 0,
                                  outstanding: r.outstanding,
                                },
                              ];

                          void copyText(
                            buildSupplierMessage(
                              r.supplierName,
                              lines
                            ),
                            `Pesan konfirmasi untuk ${r.supplierName} berhasil disalin.`
                          );
                        }}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Copy size={15} />
                        Salin pesan supplier
                      </button>

                      <button
                        onClick={() => {
                          const invoice = data?.payables.find(
                            (p) => p.id === r.payableId
                          );

                          if (invoice && invoice.daysLeft != null && invoice.daysLeft <= 0) {
                            downloadFinanceReceipt(
                              r.supplierName,
                              [toInvoiceLine(invoice)],
                              (message) =>
                                setNotice({
                                  type: "success",
                                  text: message,
                                })
                            );
                            return;
                          }

                          setNotice({
                            type: "error",
                            text: "Struk Finance hanya dibuat untuk invoice yang sudah jatuh tempo dan masih memiliki saldo terbuka.",
                          });
                        }}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300"
                      >
                        <Receipt size={15} />
                        Struk Finance
                      </button>

                      <button
                        onClick={() => openFromReminder(r)}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-281d30)] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[var(--erp-tone-392c44)] dark:bg-emerald-700 dark:hover:bg-emerald-600"
                      >
                        <WhatsAppIcon size={15} />
                        Siapkan pesan supplier
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* SETTINGS TAB */}

          {tab === "settings" && (
            <div className="p-4 sm:p-6">
              <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900 dark:bg-emerald-950/20 sm:p-5">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                    <MessageCircle size={20} />
                  </div>

                  <div>
                    <p className="font-bold text-emerald-950 dark:text-emerald-200">
                      WhatsApp Web — pengiriman manual
                    </p>

                    <p className="mt-1 text-sm leading-6 text-emerald-900/80 dark:text-emerald-200/80">
                      Sistem menyiapkan nomor dan pesan. Pengguna tetap
                      memeriksa isi pesan dan menekan Kirim sendiri.
                      Tidak membutuhkan Cloud API, access token,
                      atau template Meta.
                    </p>
                  </div>
                </div>
              </div>

              <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                <div className="flex items-start gap-3">
                  <Phone size={19} className="mt-0.5 shrink-0" />

                  <div>
                    <p className="font-semibold">
                      Perbedaan nomor penerima
                    </p>

                    <p className="mt-1 text-sm leading-5">
                      Nomor di bagian ini adalah nomor penerima internal ERP.
                      Nomor supplier berasal dari data supplier atau tagihan.
                      Nomor internal tidak otomatis digunakan sebagai nomor supplier.
                    </p>
                  </div>
                </div>
              </div>

              {!canEditRecipients && (
                <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
                  Hanya ADMIN yang dapat mengubah nomor penerima notifikasi.
                </p>
              )}

              <div className="mb-4">
                <h3 className="font-bold text-slate-900 dark:text-slate-100">
                  Penerima notifikasi ERP
                </h3>

                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Gunakan nomor Finance atau Management untuk mengirim rekap internal.
                </p>
              </div>

              <div className="grid gap-3 lg:grid-cols-2">
                {recipients.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-2xl border border-slate-200 p-4 transition hover:border-emerald-200 dark:border-slate-800 dark:hover:border-emerald-900"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold">
                          {r.fullname}
                        </p>

                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {r.username} · {r.role}
                        </p>
                      </div>

                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        PENERIMA INTERNAL
                      </span>
                    </div>

                    <label className="mt-4 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Nomor WhatsApp
                    </label>

                    <div className="mt-1.5 flex gap-2">
                      <input
                        disabled={!canEditRecipients}
                        value={r.whatsappPhone ?? ""}
                        onChange={(e) =>
                          setRecipients((old) =>
                            old.map((item) =>
                              item.id === r.id
                                ? {
                                    ...item,
                                    whatsappPhone: e.target.value,
                                  }
                                : item
                            )
                          )
                        }
                        placeholder="62812xxxxxxxx"
                        className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-emerald-500 disabled:opacity-70 dark:border-slate-700 dark:bg-slate-950"
                      />

                      {canEditRecipients && (
                        <button
                          disabled={savingPhone === r.id}
                          onClick={() => void savePhone(r)}
                          className="inline-flex items-center justify-center rounded-xl bg-[var(--erp-tone-281d30)] px-4 text-white transition hover:bg-[var(--erp-tone-392c44)] disabled:opacity-50 dark:bg-orange-600 dark:hover:bg-orange-500"
                          title="Simpan nomor"
                        >
                          {savingPhone === r.id ? (
                            <RefreshCw
                              size={16}
                              className="animate-spin"
                            />
                          ) : (
                            <Check size={17} />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                {recipients.length === 0 && !loading && (
                  <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400 lg:col-span-2">
                    Belum ada data penerima notifikasi ERP.
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* FOOTER */}

        <div className="flex flex-col justify-between gap-3 px-1 text-xs text-slate-400 sm:flex-row sm:items-center">
          <p>
            Data saldo tetap mengacu pada PurchasePayable. Menyalin pesan,
            mencetak struk, atau membuka WhatsApp tidak mengubah transaksi
            maupun status pembayaran.
          </p>

          <Link
            href="/purchase-payable"
            className="inline-flex items-center gap-1 self-start font-semibold text-[var(--erp-legacy-7a4e73)] hover:underline dark:text-orange-300 sm:self-auto"
          >
            Buka modul hutang
            <ArrowUpRight size={13} />
          </Link>
        </div>
      </div>

      {/* WHATSAPP DIALOG */}

      {waTarget && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setWaTarget(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="wa-dialog-title"
            className="flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[26px] border border-slate-200 bg-card shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:max-h-[90dvh] sm:rounded-[26px]"
          >
            <div className="relative overflow-hidden bg-gradient-to-r from-[var(--erp-tone-201826)] to-[var(--erp-tone-7a4e73)] px-5 py-5 text-white sm:px-6">
              <div className="pointer-events-none absolute -right-8 -top-14 h-40 w-40 rounded-full border border-white/10" />

              <div className="relative flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
                    {waTarget.mode === "INTERNAL" ? (
                      <Users size={22} />
                    ) : (
                      <MessageCircle size={22} />
                    )}
                  </div>

                  <div>
                    <div className="mb-1 inline-flex rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-bold tracking-wider text-emerald-50">
                      {waTarget.mode === "INTERNAL"
                        ? "LAPORAN INTERNAL"
                        : "KONFIRMASI SUPPLIER"}
                    </div>

                    <h2
                      id="wa-dialog-title"
                      className="text-lg font-bold"
                    >
                      {waTarget.mode === "INTERNAL"
                        ? "Rekap Finance / Management"
                        : "Konfirmasi kewajiban pembayaran"}
                    </h2>

                    <p className="mt-1 text-sm text-emerald-50/80">
                      Tinjau atau salin pesan sebelum membuka WhatsApp Web.
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setWaTarget(null)}
                  aria-label="Tutup dialog"
                  className="rounded-xl border border-white/15 bg-white/10 p-2 transition hover:bg-white/20"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Penerima
                  </p>

                  <p className="mt-1 break-words font-bold text-slate-900 dark:text-slate-100">
                    {waTarget.recipientName}
                  </p>

                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {waTarget.mode === "INTERNAL"
                      ? "Finance / Management"
                      : "Supplier"}
                  </p>
                </div>

                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/25">
                  <p className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
                    Total sisa kewajiban
                  </p>

                  <p className="mt-1 break-words text-lg font-bold text-emerald-950 dark:text-orange-300">
                    {IDR(
                      waTarget.invoices.reduce(
                        (sum, invoice) =>
                          sum + invoice.outstanding,
                        0
                      )
                    )}
                  </p>

                  <p className="mt-1 text-xs text-emerald-800/80 dark:text-emerald-300/80">
                    {waTarget.invoices.length} invoice
                  </p>
                </div>

                <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-950/25">
                  <p className="text-xs font-medium text-blue-800 dark:text-blue-300">
                    Jenis pesan
                  </p>

                  <p className="mt-1 font-bold text-blue-950 dark:text-blue-200">
                    {waTarget.mode === "INTERNAL"
                      ? "Rekap seluruh supplier"
                      : "Konfirmasi invoice"}
                  </p>

                  <p className="mt-1 text-xs text-blue-800/80 dark:text-blue-300/80">
                    {waTarget.mode === "INTERNAL"
                      ? "Internal MGB"
                      : "Kewajiban MGB"}
                  </p>
                </div>
              </div>

              {waTarget.mode === "SUPPLIER" && (
                <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-3 bg-slate-50 px-4 py-3 dark:bg-slate-950">
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Rincian invoice yang digabung
                      </p>

                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Saldo terbuka yang tercatat sebagai kewajiban MGB.
                      </p>
                    </div>

                    <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      {waTarget.invoices.length} invoice
                    </span>
                  </div>

                  <div className="max-h-48 overflow-auto">
                    <table className="w-full min-w-[500px] text-left text-xs">
                      <thead className="sticky top-0 bg-card text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                        <tr>
                          <th className="px-4 py-3">Invoice</th>
                          <th className="px-4 py-3">Jatuh tempo</th>
                          <th className="px-4 py-3 text-right">
                            Sisa kewajiban
                          </th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {waTarget.invoices.map((invoice) => (
                          <tr key={invoice.id}>
                            <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-200">
                              {invoice.invoiceNumber}
                            </td>

                            <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                              <div>{DATE(invoice.dueDate)}</div>
                              <div className="mt-1">
                                {dueLabel(invoice.daysLeft)}
                              </div>
                            </td>

                            <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900 dark:text-orange-300">
                              {IDR(invoice.outstanding)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="wa-phone"
                  className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200"
                >
                  Nomor WhatsApp penerima
                </label>

                <div className="relative">
                  <Phone
                    size={17}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />

                  <input
                    id="wa-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={waPhone}
                    onChange={(e) => setWaPhone(e.target.value)}
                    placeholder="Contoh: 628123456789"
                    className="w-full rounded-xl border border-slate-200 bg-card py-3 pl-10 pr-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>

                <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  Gunakan kode negara 62 untuk nomor Indonesia.
                  Nomor dinormalisasi sebelum WhatsApp Web dibuka.
                </p>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label
                    htmlFor="wa-message"
                    className="text-sm font-semibold text-slate-800 dark:text-slate-200"
                  >
                    Isi pesan
                  </label>

                  <button
                    onClick={() => {
                      if (waTarget.mode === "INTERNAL") {
                        setWaMessage(
                          buildInternalMessage(
                            data?.payables ?? [],
                            waTarget.recipientName
                          )
                        );
                      } else {
                        setWaMessage(
                          buildSupplierMessage(
                            waTarget.supplierName ||
                              waTarget.recipientName,
                            waTarget.invoices
                          )
                        );
                      }
                    }}
                    className="text-xs font-semibold text-[var(--erp-legacy-7a4e73)] hover:underline dark:text-orange-300"
                  >
                    Pulihkan pesan awal
                  </button>
                </div>

                <textarea
                  id="wa-message"
                  value={waMessage}
                  onChange={(e) => setWaMessage(e.target.value)}
                  rows={15}
                  className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-700 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                />

                <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-400">
                  <span>
                    Pesan dapat diedit sebelum disalin atau dikirim manual.
                  </span>

                  <span>{waMessage.length} karakter</span>
                </div>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-xs leading-5 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                WhatsApp Web hanya dibuka dengan nomor dan pesan yang disiapkan.
                ERP tidak mengirim pesan otomatis. Periksa kembali penerima
                dan rincian kewajiban sebelum menekan Kirim.
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-card p-4 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <button
                onClick={() => void copyMessage()}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {copiedMessage ? (
                  <Check size={16} />
                ) : (
                  <Copy size={16} />
                )}

                {copiedMessage
                  ? "Pesan tersalin"
                  : "Salin pesan WhatsApp"}
              </button>

              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <button
                  onClick={() => setWaTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Batal
                </button>

                <button
                  onClick={sendManualWhatsApp}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-281d30)] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-950/10 transition hover:bg-[var(--erp-tone-392c44)] active:scale-[0.98] dark:bg-emerald-700 dark:hover:bg-emerald-600"
                >
                  <Send size={16} />
                  Buka WhatsApp Web
                  <ExternalLink size={14} />
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
