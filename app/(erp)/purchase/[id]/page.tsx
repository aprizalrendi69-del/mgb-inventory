"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useParams, useRouter } from "next/navigation";

import {
ArrowLeft,
AlertCircle,
ArrowDown,
ArrowUp,
Check,
CheckCircle2,
Copy,
Clock3,
CreditCard,
Edit,
FileSpreadsheet,
FileText,
Info,
Loader2,
PackageCheck,
Printer,
ReceiptText,
ShieldCheck,
Trash2,
Truck,
Wallet,
X,
} from "lucide-react";

import { exportPurchasePDF } from "@/lib/exportPurchasePdf";
import { exportPurchaseExcel } from "@/lib/exportPurchaseExcel";
import { buildWhatsAppPurchaseUrl } from "@/lib/whatsapp";
import PurchaseComments from "@/components/PurchaseComments";

/* =========================================================
TYPES
========================================================= */

type PriceChangeInfo = {
changed: boolean;
hargaLama: number;
hargaBaru: number;
persen: number;
supplier: string;
difference: number;
direction: "UP" | "DOWN" | null;
};

/* =========================================================
DEFAULT PRICE INFO
========================================================= */

const EMPTY_PRICE_INFO: PriceChangeInfo = {
changed: false,
hargaLama: 0,
hargaBaru: 0,
persen: 0,
supplier: "",
difference: 0,
direction: null,
};

export default function DetailPurchase() {
const params = useParams();
const router = useRouter();

const purchaseId = Array.isArray(params.id)
? params.id[0]
: params.id;

const [purchase, setPurchase] = useState<any>(null);
const [loading, setLoading] = useState(true);
const [deleting, setDeleting] = useState(false);
const [copyingWhatsApp, setCopyingWhatsApp] = useState(false);
const [whatsappCopied, setWhatsappCopied] = useState(false);
const [approving, setApproving] = useState(false);
const [showApproveModal, setShowApproveModal] = useState(false);
const [canDelete, setCanDelete] = useState(false);
const [isFinanceReadOnly, setIsFinanceReadOnly] = useState(false);
const [canEditPurchase, setCanEditPurchase] = useState(false);
const [canApprovePurchase, setCanApprovePurchase] = useState(false);
const [canProcessPayment, setCanProcessPayment] = useState(false);
const autoPaymentOpened = useRef(false);

  const [isDarkMode, setIsDarkMode] = useState(false);

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const syncTheme = () => {
      const theme = String(
        html.getAttribute("data-theme") ||
        html.getAttribute("data-color-scheme") ||
        body?.getAttribute("data-theme") ||
        body?.getAttribute("data-color-scheme") ||
        ""
      ).toLowerCase();
      const hasExplicitTheme =
        theme === "dark" || theme === "light" ||
        html.classList.contains("dark") ||
        html.classList.contains("light") ||
        html.classList.contains("theme-dark") ||
        html.classList.contains("theme-light") ||
        body?.classList.contains("dark") ||
        body?.classList.contains("light") ||
        body?.classList.contains("theme-dark") ||
        body?.classList.contains("theme-light");
      const dark = hasExplicitTheme
        ? theme === "dark" ||
          html.classList.contains("dark") ||
          html.classList.contains("theme-dark") ||
          body?.classList.contains("dark") ||
          body?.classList.contains("theme-dark")
        : media.matches;
      setIsDarkMode(dark);
    };
    syncTheme();
    media.addEventListener?.("change", syncTheme);
    const observer = new MutationObserver(syncTheme);
    observer.observe(html, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "data-color-scheme"],
    });
    if (body) {
      observer.observe(body, {
        attributes: true,
        attributeFilter: ["class", "data-theme", "data-color-scheme"],
      });
    }
    return () => {
      observer.disconnect();
      media.removeEventListener?.("change", syncTheme);
    };
  }, []);

/*

- =======================================================
- PRICE CHANGE STATE
-
- Acuan:
- Edit Purchase menggunakan:
-
- /api/master-harga/check/${barangId}/${price}
-
- Jadi halaman Detail juga menggunakan sumber data yang
- sama agar informasi harga konsisten.
- =======================================================
  */
  const [priceChangeMap, setPriceChangeMap] = useState<
  Record<number, PriceChangeInfo>

> ({});

const [loadingPriceMap, setLoadingPriceMap] = useState<
Record<number, boolean>

> ({});

// =====================================================
// PAYMENT STATE
// =====================================================

const [showPaymentModal, setShowPaymentModal] =
useState(false);

const [processingPayment, setProcessingPayment] =
useState(false);

const [paymentAmount, setPaymentAmount] =
useState("");

const [paymentMethod, setPaymentMethod] =
useState("");

const [referenceNumber, setReferenceNumber] =
useState("");

const [paymentRemarks, setPaymentRemarks] =
useState("");

const [paymentDate, setPaymentDate] =
useState("");

// =====================================================
// LOAD PURCHASE
// =====================================================

async function loadPurchase(
signal?: AbortSignal
) {
if (!purchaseId) return;

try {
  setLoading(true);

  const res = await fetch(
    `/api/purchase/${purchaseId}`,
    {
      cache: "no-store",
      signal,
    }
  );

  if (!res.ok) {
    throw new Error(
      `HTTP ${res.status}`
    );
  }

  const json = await res.json();

  if (json.success) {
    setPurchase(json.data);

    /*
     * API diharapkan mengirim:
     *
     * access: {
     *   canDelete: boolean
     * }
     *
     * Jika API belum mengirim access,
     * fallback tetap false agar aman.
     */
    setCanDelete(
      json.access?.canDelete === true
    );
    setIsFinanceReadOnly(
      json.access?.isReadOnly === true
    );
    setCanEditPurchase(
      json.access?.canEdit === true
    );
    setCanApprovePurchase(
      json.access?.canApprove === true
    );
    setCanProcessPayment(
      json.access?.canPayment === true
    );
  } else {
    setPurchase(null);
    setCanDelete(false);
    setIsFinanceReadOnly(false);
    setCanEditPurchase(false);
    setCanApprovePurchase(false);
    setCanProcessPayment(false);
  }
} catch (error: any) {
  if (
    error?.name ===
    "AbortError"
  ) {
    return;
  }

  console.error(
    "LOAD PURCHASE ERROR:",
    error
  );

  setPurchase(null);
  setCanDelete(false);
  setIsFinanceReadOnly(false);
  setCanEditPurchase(false);
  setCanApprovePurchase(false);
  setCanProcessPayment(false);
} finally {
  if (!signal?.aborted) {
    setLoading(false);
  }
}

}

useEffect(() => {
if (!purchaseId) {
setLoading(false);
setPurchase(null);
setCanDelete(false);
setIsFinanceReadOnly(false);
setCanEditPurchase(false);
setCanApprovePurchase(false);
setCanProcessPayment(false);
setPriceChangeMap({});
return;
}

const controller =
  new AbortController();

loadPurchase(
  controller.signal
);

return () => {
  controller.abort();
};

}, [purchaseId]);

useEffect(() => {
  if (typeof window === "undefined") return;
  const action = new URLSearchParams(window.location.search).get("action");
  if (
    action === "payment" &&
    purchase &&
    canProcessPayment &&
    !autoPaymentOpened.current
  ) {
    autoPaymentOpened.current = true;
    openPaymentModal();
  }
}, [purchase, canProcessPayment]);

// =====================================================
// LOAD PRICE CHANGE INFORMATION
// =====================================================

useEffect(() => {
if (!purchase?.items?.length) {
setPriceChangeMap({});
setLoadingPriceMap({});
return;
}

let cancelled = false;

async function loadPriceChanges() {
  const nextMap: Record<
    number,
    PriceChangeInfo
  > = {};

  const nextLoading: Record<
    number,
    boolean
  > = {};

  for (
    const item of purchase.items
  ) {
    const itemKey = Number(
      item?.id ??
        item?.barangId ??
        0
    );

    const barangId = Number(
      item?.barangId ??
        item?.barang?.id ??
        0
    );

    const purchasePrice = Number(
      item?.price ?? 0
    );

    if (
      !itemKey ||
      !barangId ||
      !Number.isFinite(
        purchasePrice
      ) ||
      purchasePrice <= 0
    ) {
      continue;
    }

    nextLoading[itemKey] =
      true;
  }

  if (!cancelled) {
    setLoadingPriceMap(
      nextLoading
    );
  }

  /*
   * Jalankan pengecekan secara paralel.
   * Endpoint sama dengan halaman Edit Purchase.
   */
  await Promise.all(
    purchase.items.map(
      async (
        item: any
      ) => {
        const itemKey = Number(
          item?.id ??
            item?.barangId ??
            0
        );

        const barangId = Number(
          item?.barangId ??
            item?.barang?.id ??
            0
        );

        const purchasePrice =
          Number(
            item?.price ?? 0
          );

        if (
          !itemKey ||
          !barangId ||
          !Number.isFinite(
            purchasePrice
          ) ||
          purchasePrice <= 0
        ) {
          return;
        }

        try {
          const res =
            await fetch(
              `/api/master-harga/check/${barangId}/${purchasePrice}`,
              {
                cache:
                  "no-store",
              }
            );

          if (!res.ok) {
            return;
          }

          const json =
            await res.json();

          if (
            cancelled
          ) {
            return;
          }

          const data =
            json?.data ??
            json;

          if (
            !data ||
            typeof data !==
              "object"
          ) {
            return;
          }

          /*
           * =====================================================
           * SUMBER WARNING HARGA
           * =====================================================
           *
           * PRIORITAS:
           * 1. Direction / warning yang SUDAH TERSIMPAN dari API.
           * 2. Persentase yang SUDAH TERSIMPAN dari API.
           * 3. Harga lama / harga baru yang SUDAH TERSIMPAN dari API.
           * 4. Perhitungan lokal hanya sebagai FALLBACK jika field
           *    tersebut memang tidak tersedia.
           *
           * Dengan urutan ini, UI tidak akan membalik warning
           * NAIK/TURUN hanya karena menghitung ulang dari harga.
           */

          const hargaLamaRaw =
            data?.hargaLama ??
            data?.lastPrice ??
            data?.hargaTerakhir ??
            data?.previousPrice ??
            data?.oldPrice ??
            0;

          const hargaBaruRaw =
            data?.hargaBaru ??
            data?.price ??
            data?.purchasePrice ??
            purchasePrice;

          const hargaLama =
            Number(
              hargaLamaRaw
            );

          const hargaBaru =
            Number(
              hargaBaruRaw
            );

          if (
            !Number.isFinite(
              hargaLama
            ) ||
            !Number.isFinite(
              hargaBaru
            ) ||
            hargaLama <= 0 ||
            hargaBaru <= 0
          ) {
            return;
          }

          const calculatedDifference =
            hargaBaru -
            hargaLama;

          /*
           * Jika API menyimpan selisih, gunakan nilai tersebut.
           * Jika tidak ada, baru hitung dari harga lama dan harga PO.
           */
          const storedDifferenceRaw =
            data?.difference ??
            data?.selisih ??
            data?.priceDifference ??
            data?.delta ??
            null;

          const storedDifference =
            storedDifferenceRaw ===
            null ||
            storedDifferenceRaw ===
            undefined ||
            storedDifferenceRaw ===
            ""
              ? NaN
              : Number(
                  storedDifferenceRaw
                );

          const difference =
            Number.isFinite(
              storedDifference
            )
              ? storedDifference
              : calculatedDifference;

          /*
           * =====================================================
           * DIRECTION TERSIMPAN = SUMBER UTAMA
           * =====================================================
           *
           * API bisa menyimpan:
           *   direction: "UP" / "DOWN"
           *   direction: "NAIK" / "TURUN"
           *   changeType / warning / status: varian yang sama
           *
           * Normalisasi dilakukan supaya seluruh UI cukup memakai
           * "UP" atau "DOWN".
           */
          const normalizeDirection = (
            value: unknown
          ): "UP" | "DOWN" | null => {
            const normalized =
              String(
                value ?? ""
              )
                .trim()
                .toUpperCase();

            if (
              normalized ===
                "UP" ||
              normalized ===
                "NAIK" ||
              normalized ===
                "INCREASE" ||
              normalized ===
                "INCREASED" ||
              normalized ===
                "RAISE" ||
              normalized ===
                "RAISED" ||
              normalized ===
                "PRICE_UP" ||
              normalized ===
                "HARGA NAIK"
            ) {
              return "UP";
            }

            if (
              normalized ===
                "DOWN" ||
              normalized ===
                "TURUN" ||
              normalized ===
                "DECREASE" ||
              normalized ===
                "DECREASED" ||
                normalized ===
                "DROP" ||
                normalized ===
                "DROPPED" ||
                normalized ===
                "PRICE_DOWN" ||
                normalized ===
                "HARGA TURUN"
            ) {
              return "DOWN";
            }

            return null;
          };

          /*
           * Jangan langsung memakai difference untuk menentukan
           * warning. Cari direction yang benar-benar tersimpan dulu.
           */
          const storedDirection =
            normalizeDirection(
              data?.direction ??
                data?.priceDirection ??
                data?.changeDirection ??
                data?.changeType ??
                data?.warningDirection ??
                data?.warning ??
                data?.priceChangeDirection ??
                data?.status
            );

          /*
           * Jika endpoint menyimpan flag changed, hormati flag tersebut.
           * Jika tidak ada, gunakan direction tersimpan.
           */
          const storedChangedRaw =
            data?.changed ??
            data?.hasChanged ??
            data?.priceChanged ??
            data?.isChanged ??
            null;

          const storedChanged =
            storedChangedRaw ===
              true ||
            storedChangedRaw ===
              false
              ? storedChangedRaw
              : null;

          /*
           * Jika direction tersimpan tersedia, ITULAH yang digunakan.
           * Hanya bila tidak tersedia, fallback ke selisih harga.
           */
          const direction =
            storedDirection ??
            (
              difference >
              0.01
                ? "UP"
                : difference <
                  -0.01
                ? "DOWN"
                : null
            );

          /*
           * Persentase tersimpan harus dipakai apa adanya.
           * Perhitungan hanya dilakukan jika API benar-benar tidak
           * memberikan angka persen yang valid.
           */
          const storedPercentRaw =
            data?.persen ??
            data?.percentage ??
            data?.percent ??
            data?.changePercent ??
            data?.priceChangePercent ??
            null;

          const storedPercent =
            storedPercentRaw ===
              null ||
            storedPercentRaw ===
              undefined ||
            storedPercentRaw ===
              ""
              ? NaN
              : Number(
                  storedPercentRaw
                );

          const persen =
            Number.isFinite(
              storedPercent
            )
              ? storedPercent
              : hargaLama > 0
              ? (difference /
                  hargaLama) *
                100
              : 0;

          /*
           * Jika API sudah menyimpan changed, gunakan itu.
           * Jika tidak, direction menjadi penentu.
           */
          const changed =
            storedChanged !==
            null
              ? storedChanged
              : direction !==
                null;

          /*
           * Bila harga sama tetapi API secara eksplisit menyimpan
           * direction/warning, warning tersebut tetap ditampilkan.
           * Ini penting agar UI mengikuti histori yang tersimpan.
           */
          if (
            !changed &&
            !storedDirection &&
            Math.abs(
              difference
            ) <= 0.01
          ) {
            nextMap[
              itemKey
            ] = {
              ...EMPTY_PRICE_INFO,
              hargaLama,
              hargaBaru,
              difference,
              persen,
            };

            return;
          }

          nextMap[
            itemKey
          ] = {
            changed,
            hargaLama,
            hargaBaru,
            persen,
            supplier:
              String(
                data?.supplier ??
                  data?.supplierName ??
                  data?.lastSupplier ??
                  ""
              ),
            difference,
            direction,
          };
        } catch (error) {
          console.error(
            "PRICE CHANGE CHECK ERROR:",
            error
          );
        } finally {
          if (
            !cancelled
          ) {
            setLoadingPriceMap(
              (
                current
              ) => ({
                ...current,
                [itemKey]:
                  false,
              })
            );
          }
        }
      }
    )
  );

  if (!cancelled) {
    setPriceChangeMap(
      nextMap
    );
  }
}

loadPriceChanges();

return () => {
  cancelled = true;
};

}, [purchase]);

// =====================================================
// DELETE PURCHASE
// =====================================================

async function deletePurchase() {
if (!purchase) return;

if (!canDelete) {
  alert(
    "Hanya Admin Pusat yang dapat menghapus Purchase Order."
  );

  return;
}

const confirmed =
  window.confirm(
    `Hapus Purchase Order ${purchase.number}?\n\nData PO beserta itemnya akan dihapus dan tidak dapat dikembalikan.`
  );

if (!confirmed) return;

try {
  setDeleting(true);

  const res = await fetch(
    `/api/purchase/${purchase.id}?source=PUSAT`,
    {
      method: "DELETE",
    }
  );

  const json =
    await res.json();

  if (json.success) {
    alert(
      "Purchase Order berhasil dihapus"
    );

    router.push(
      "/purchase"
    );

    router.refresh();
  } else {
    alert(
      json.message ||
        "Gagal menghapus Purchase Order"
    );
  }
} catch (error) {
  console.error(
    "DELETE PURCHASE ERROR:",
    error
  );

  alert(
    "Terjadi kesalahan saat menghapus Purchase Order"
  );
} finally {
  setDeleting(false);
}

}

// =====================================================
// APPROVE PURCHASE ORDER
// =====================================================

function openApproveModal() {
if (!purchase) return;

if (!canApprovePurchase || isFinanceReadOnly) {
  alert("Akses read-only. FINANCE tidak dapat melakukan approval Purchase Order.");
  return;
}

if (purchase.status !== "DRAFT") {
  alert("Purchase Order ini sudah tidak berstatus DRAFT.");
  return;
}

setShowApproveModal(true);

}

async function approvePurchase() {
if (!purchase || approving) return;

if (!canApprovePurchase || isFinanceReadOnly) {
  setShowApproveModal(false);
  alert("Akses read-only. FINANCE tidak dapat melakukan approval Purchase Order.");
  return;
}

if (purchase.status !== "DRAFT") {
  setShowApproveModal(false);
  alert("Purchase Order ini sudah tidak berstatus DRAFT.");
  return;
}

try {
  setApproving(true);

  const res = await fetch(
    `/api/purchase/${purchase.id}/approve`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
    }
  );

  const json = await res.json().catch(() => null);

  if (!res.ok || !json?.success) {
    throw new Error(
      json?.message ||
        "Gagal melakukan approval Purchase Order."
    );
  }

  setShowApproveModal(false);

  await loadPurchase();
  router.refresh();

  alert(
    json?.message ||
      `Purchase Order ${purchase.number} berhasil di-approve.`
  );
} catch (error) {
  console.error(
    "APPROVE PURCHASE ERROR:",
    error
  );

  alert(
    error instanceof Error
      ? error.message
      : "Terjadi kesalahan saat approve Purchase Order."
  );
} finally {
  setApproving(false);
}

}

// =====================================================
// WHATSAPP PURCHASE ORDER — RINCIAN LENGKAP & PREMIUM
// =====================================================

/**
 * Format pesan mengikuti template yang diminta:
 * - Identitas PO, supplier, dan tanggal
 * - Semua item disertakan lengkap dengan qty, satuan, harga, subtotal
 * - Total pembelian dan catatan pemrosesan
 * - Penutup nama perusahaan
 *
 * Fungsi ini dipakai oleh tombol kirim dan salin agar hasilnya konsisten.
 */
function buildCompactWhatsAppMessage() {
  if (!purchase) return "";

  const items = Array.isArray(purchase.items) ? purchase.items : [];
  const formatMoney = (value: unknown) =>
    `Rp ${Number(value ?? 0).toLocaleString("id-ID")}`;

  const dateValue = purchase.purchaseDate ?? purchase.date ?? purchase.createdAt;
  const date = dateValue
    ? new Date(dateValue).toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "-";

  const itemLines = items.flatMap((item: any, index: number) => {
    const name = String(
      item?.barang?.name ??
      item?.barang?.nama ??
      item?.barang?.namaBarang ??
      item?.name ??
      item?.namaBarang ??
      item?.description ??
      `Item ${index + 1}`
    ).trim();

    const qty = Number(item?.qty ?? item?.quantity ?? 0);
    const unit = String(
      item?.barang?.unit ??
      item?.unit ??
      item?.satuan ??
      "unit"
    ).trim();
    const price = Number(item?.price ?? item?.harga ?? item?.unitPrice ?? 0);
    const subtotal = Number(
      item?.subtotal ??
      item?.subTotal ??
      item?.total ??
      qty * price
    );

    return [
      `${index + 1}. ${name}`,
      `   ${qty.toLocaleString("id-ID")} ${unit} × ${formatMoney(price)}`,
      `   Subtotal: ${formatMoney(subtotal)}`,
    ];
  });

  const itemSummary = itemLines.length
    ? itemLines.join("\n")
    : "Belum ada rincian barang.";

  return [
    "📦 *PURCHASE ORDER*",
    "━━━━━━━━━━━━━━━━━━",
    `*No. PO:* ${purchase.number ?? "-"}`,
    `*Supplier:* ${purchase.supplier?.name ?? purchase.supplierName ?? "-"}`,
    `*Tanggal:* ${date}`,
    "",
    "*RINCIAN BARANG*",
    "",
    itemSummary,
    "",
    "━━━━━━━━━━━━━━━━━━",
    `*TOTAL: ${formatMoney(purchase.total)}*`,
    "",
    "Mohon Purchase Order ini diproses sesuai dengan rincian pesanan yang tercantum di atas ya Bapak/Ibu.",
    "Apabila terdapat perubahan harga, jumlah, ketersediaan barang, maupun ketentuan lainnya, mohon dikonfirmasikan terlebih dahulu kepada pihak kami.",
    "Terima kasih atas perhatian, kerja sama, dan pelayanan yang diberikan.",
    "",
    "━━━━━━━━━━━━━━━━",
    "✨ *PT. MITRA GARAM BOGATAMA*",
  ].join("\n");
}

function buildCompactWhatsAppUrl() {
  const originalUrl = buildWhatsAppPurchaseUrl(purchase);
  const url = new URL(originalUrl, window.location.origin);
  url.searchParams.set("text", buildCompactWhatsAppMessage());
  return url.toString();
}

function sendPurchaseWhatsApp() {
if (!purchase) return;

try {
  const whatsappUrl = buildCompactWhatsAppUrl();

  window.open(
    whatsappUrl,
    "MGB_WHATSAPP",
    "noopener,noreferrer"
  );
} catch (error) {
  console.error(
    "WHATSAPP PURCHASE ERROR:",
    error
  );

  alert(
    error instanceof Error
      ? error.message
      : "Gagal membuka WhatsApp untuk Purchase Order."
  );
}

}

// =====================================================
// COPY WHATSAPP PURCHASE ORDER MESSAGE
// =====================================================

async function copyPurchaseWhatsAppMessage() {
if (!purchase || copyingWhatsApp) return;

try {
  setCopyingWhatsApp(true);
  setWhatsappCopied(false);

  /*
   * Gunakan builder yang sama dengan tombol Kirim WhatsApp
   * agar isi yang disalin 100% mengikuti pesan WhatsApp yang
   * akan dikirim oleh Purchase Order ini.
   */
  const whatsappUrl = buildCompactWhatsAppUrl();

  const parsedUrl = new URL(
    whatsappUrl,
    window.location.origin
  );

  const message =
    parsedUrl.searchParams.get("text") ?? "";

  if (!message.trim()) {
    throw new Error(
      "Isi pesan WhatsApp tidak ditemukan."
    );
  }

  /*
   * Clipboard API dipakai terlebih dahulu.
   * Fallback textarea menjaga kompatibilitas browser yang
   * tidak mengizinkan navigator.clipboard pada konteks tertentu.
   */
  if (
    navigator.clipboard &&
    window.isSecureContext
  ) {
    await navigator.clipboard.writeText(
      message
    );
  } else {
    const textarea =
      document.createElement("textarea");

    textarea.value = message;
    textarea.setAttribute(
      "readonly",
      ""
    );
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.top = "0";
    textarea.style.opacity = "0";

    document.body.appendChild(
      textarea
    );

    textarea.focus();
    textarea.select();

    const copied =
      document.execCommand(
        "copy"
      );

    document.body.removeChild(
      textarea
    );

    if (!copied) {
      throw new Error(
        "Browser tidak mengizinkan penyalinan otomatis."
      );
    }
  }

  setWhatsappCopied(true);

  window.setTimeout(() => {
    setWhatsappCopied(false);
  }, 2200);
} catch (error) {
  console.error(
    "COPY WHATSAPP MESSAGE ERROR:",
    error
  );

  alert(
    error instanceof Error
      ? error.message
      : "Gagal menyalin pesan WhatsApp."
  );
} finally {
  setCopyingWhatsApp(false);
}

}

// =====================================================
// FORMAT
// =====================================================

function formatRupiah(
value: any
) {
const numericValue =
Number(value);

if (
  !Number.isFinite(
    numericValue
  )
) {
  return "0";
}

return numericValue.toLocaleString(
  "id-ID"
);

}

function formatSignedRupiah(
value: number
) {
const numericValue =
Number(value);

if (
  !Number.isFinite(
    numericValue
  )
) {
  return "+Rp 0";
}

const absolute =
  Math.abs(
    numericValue
  );

return `${
  numericValue >= 0
    ? "+"
    : "-"
}Rp ${formatRupiah(
  absolute
)}`;

}

function formatPercent(
value: number
) {
const numericValue =
Number(value);

if (
  !Number.isFinite(
    numericValue
  )
) {
  return "0%";
}

const sign =
  numericValue > 0
    ? "+"
    : "";

return `${sign}${numericValue.toLocaleString(
  "id-ID",
  {
    maximumFractionDigits: 2,
  }
)}%`;

}

function formatDate(
value: any
) {
if (!value) return "-";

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
    month: "long",
    year: "numeric",
  }
);

}

function getTodayDate() {
const now =
new Date();

const year =
  now.getFullYear();

const month =
  String(
    now.getMonth() + 1
  ).padStart(2, "0");

const day =
  String(
    now.getDate()
  ).padStart(2, "0");

return `${year}-${month}-${day}`;

}

function getStatusClass(
status: string
) {
switch (status) {
case "DRAFT":
return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/35 dark:text-amber-300 dark:border-amber-800/60";

  case "APPROVED":
    return "bg-blue-950/40 text-blue-300 border-blue-800/60";

  case "RECEIVED":
    return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/35 dark:text-emerald-300 dark:border-emerald-800/60";

  case "COMPLETED":
    return "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/35 dark:text-purple-300 dark:border-purple-800/60";

  case "CANCELLED":
    return "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/35 dark:text-red-300 dark:border-red-800/60";

  default:
    return "bg-[var(--erp-panel-tone-f9f8f9)] dark:bg-[var(--erp-tone-18141b)] text-gray-700 dark:text-gray-200 border-[var(--erp-tone-dcd8e0)] dark:border-[var(--erp-tone-3a2e43)]";
}

}

function getStatusIcon(
status: string
) {
switch (status) {
case "DRAFT":
return Clock3;

  case "APPROVED":
    return ShieldCheck;

  case "RECEIVED":
    return PackageCheck;

  case "COMPLETED":
    return CheckCircle2;

  case "CANCELLED":
    return X;

  default:
    return Info;
}

}

// =====================================================
// PRICE CHANGE
//
// Sekarang sumber utama adalah priceChangeMap,
// bukan item.barang.purchasePrice.
// =====================================================

function getPriceChangeInfo(
item: any
): PriceChangeInfo {
const itemKey = Number(
item?.id ??
item?.barangId ??
0
);

if (
  itemKey &&
  priceChangeMap[itemKey]
) {
  return priceChangeMap[
    itemKey
  ];
}

return EMPTY_PRICE_INFO;

}

// =====================================================
// PAYMENT / PAYABLE DATA
// =====================================================

const purchasePaymentMethod =
String(
purchase?.paymentMethod ||
""
)
.trim()
.toUpperCase();

const payable =
purchase?.purchasePayable ??
purchase?.payable ??
purchase?.PurchasePayable ??
null;

const payableAmount =
Number(
payable?.amount ??
purchase?.total ??
0
);

const payablePaidAmount =
Number(
payable?.paidAmount ??
0
);

const payableOutstanding =
Number(
payable?.outstanding ??
Math.max(
0,
payableAmount -
payablePaidAmount
)
);

const payableStatus =
String(
payable?.status || ""
)
.trim()
.toUpperCase();

// =====================================================
// PAYMENT BUSINESS RULE
// =====================================================

const isTempoPurchase =
purchasePaymentMethod ===
"TEMPO";

const hasPayable =
isTempoPurchase &&
!!payable;

const hasOutstanding =
hasPayable &&
payableOutstanding >
0.01 &&
payableStatus !==
"PAID";

const isTempoInitialPayment =
isTempoPurchase &&
!hasPayable;

const isTempoSettlement =
isTempoPurchase &&
hasPayable &&
hasOutstanding;

const isTempoPaid =
isTempoPurchase &&
hasPayable &&
!hasOutstanding;

// TEMPO harus benar-benar lunas; metode langsung tidak menunggu payable.
const showPaidStamp =
  !!purchase &&
  purchase.status !== "DRAFT" &&
  purchase.status !== "CANCELLED" &&
  (isTempoPurchase
    ? hasPayable && (payableStatus === "PAID" ||
        (Number.isFinite(payableOutstanding) && payableOutstanding <= 0.01))
    : ["CASH", "TRANSFER", "COD", "CBD"].includes(purchasePaymentMethod));

const pettyCashPaymentMethods = [
"CASH",
"COD",
"CBD",
];

const settlementMethods = [
"CASH",
"TRANSFER",
"COD",
"CBD",
];

// =====================================================
// PAYMENT BUTTON
// =====================================================

const canPayment =
  !!purchase &&
  isTempoPurchase &&
  purchase.status !== "DRAFT" &&
  purchase.status !== "COMPLETED" &&
  purchase.status !== "CANCELLED" &&
  (
    isTempoInitialPayment ||
    isTempoSettlement
  );

// =====================================================
// PAYMENT LABEL
// =====================================================

const paymentButtonLabel =
  isTempoInitialPayment
    ? "Buat Hutang"
    : isTempoSettlement
    ? "Bayar Hutang"
    : "Proses Payment";

// =====================================================
// PAYMENT MODAL TITLE
// =====================================================

const paymentModalTitle =
isTempoInitialPayment
? "Buat Purchase Payable"
: isTempoSettlement
? "Pelunasan Purchase"
: "Payment Purchase";

// =====================================================
// OPEN PAYMENT MODAL
// =====================================================

function openPaymentModal() {
if (!purchase) return;

if (!canProcessPayment) {
  alert("Akun ini tidak memiliki izin pembayaran Purchase.");
  return;
}

const method =
  String(
    purchase.paymentMethod ||
      ""
  )
    .trim()
    .toUpperCase();

if (!method) {
  alert(
    "Purchase belum memiliki metode pembayaran."
  );

  return;
}

if (
  purchase.status ===
  "COMPLETED"
) {
  alert(
    "Purchase ini sudah COMPLETED dan tidak dapat diproses Payment lagi."
  );

  return;
}

if (
  method === "TEMPO" &&
  hasPayable &&
  !hasOutstanding
) {
  alert(
    "Purchase Payable ini sudah lunas."
  );

  return;
}

if (
  method === "TEMPO" &&
  !hasPayable
) {
  setPaymentAmount(
    String(
      Number(
        purchase.total || 0
      )
    )
  );

  setPaymentMethod(
    "TEMPO"
  );

  setReferenceNumber("");
  setPaymentRemarks("");

  setPaymentDate(
    getTodayDate()
  );

  setShowPaymentModal(
    true
  );

  return;
}

if (
  method === "TEMPO" &&
  hasPayable &&
  hasOutstanding
) {
  setPaymentAmount(
    String(
      payableOutstanding
    )
  );

  setPaymentMethod(
    "TRANSFER"
  );

  setReferenceNumber("");
  setPaymentRemarks("");

  setPaymentDate(
    getTodayDate()
  );

  setShowPaymentModal(
    true
  );

  return;
}

setPaymentAmount(
  String(
    Number(
      purchase.total || 0
    )
  )
);

setPaymentMethod(
  method
);

setReferenceNumber("");
setPaymentRemarks("");

setPaymentDate(
  getTodayDate()
);

setShowPaymentModal(
  true
);

}

// =====================================================
// CLOSE PAYMENT MODAL
// =====================================================

function closePaymentModal() {
if (
processingPayment
) {
return;
}

setShowPaymentModal(
  false
);

}

// =====================================================
// PROCESS PAYMENT
// =====================================================

async function processPurchasePayment() {
if (!purchase) return;

if (!canProcessPayment) {
  setShowPaymentModal(false);
  alert("Akun ini tidak memiliki izin pembayaran Purchase.");
  return;
}

const purchaseMethod =
  String(
    purchase.paymentMethod ||
      ""
  )
    .trim()
    .toUpperCase();

const selectedMethod =
  String(
    paymentMethod || ""
  )
    .trim()
    .toUpperCase();

if (!purchaseMethod) {
  alert(
    "Purchase belum memiliki metode pembayaran."
  );

  return;
}

if (!selectedMethod) {
  alert(
    "Metode pembayaran wajib dipilih."
  );

  return;
}

if (
  purchase.status ===
  "DRAFT"
) {
  alert(
    "Purchase Order masih DRAFT. Payment belum dapat diproses."
  );

  return;
}

if (
  purchase.status ===
  "COMPLETED"
) {
  alert(
    "Purchase Order sudah COMPLETED. Payment tidak dapat diproses lagi."
  );

  return;
}

if (
  purchase.status ===
  "CANCELLED"
) {
  alert(
    "Purchase Order CANCELLED. Payment tidak dapat diproses."
  );

  return;
}

if (
  purchaseMethod ===
    "TEMPO" &&
  !hasPayable
) {
  if (
    selectedMethod !==
    "TEMPO"
  ) {
    alert(
      "Untuk pembuatan Purchase Payable pertama, metode harus TEMPO."
    );

    setPaymentMethod(
      "TEMPO"
    );

    return;
  }
}

if (
  purchaseMethod ===
    "TEMPO" &&
  hasPayable
) {
  if (!hasOutstanding) {
    alert(
      "Purchase Payable ini sudah lunas."
    );

    return;
  }

  if (
    !settlementMethods.includes(
      selectedMethod
    )
  ) {
    alert(
      "Pelunasan hutang TEMPO hanya dapat menggunakan CASH, TRANSFER, COD, atau CBD."
    );

    return;
  }
}

if (
  purchaseMethod !==
    "TEMPO" &&
  selectedMethod !==
    purchaseMethod
) {
  alert(
    `Metode pembayaran tidak boleh berbeda dari Purchase.\n\nMetode Purchase: ${purchaseMethod}`
  );

  setPaymentMethod(
    purchaseMethod
  );

  return;
}

const normalizedAmount =
  String(
    paymentAmount
  ).trim();

const amount =
  Number(
    normalizedAmount.replace(
      /[^0-9.-]/g,
      ""
    )
  );

if (
  !Number.isFinite(
    amount
  ) ||
  amount <= 0
) {
  alert(
    "Jumlah pembayaran tidak valid."
  );

  return;
}

if (
  purchaseMethod ===
    "TEMPO" &&
  !hasPayable
) {
  const total =
    Number(
      purchase.total || 0
    );

  if (
    Math.abs(
      amount - total
    ) > 0.01
  ) {
    alert(
      `Jumlah untuk pembuatan Purchase Payable harus sama dengan total Purchase.\n\nTotal Purchase: Rp ${formatRupiah(
        total
      )}`
    );

    return;
  }
}

if (
  purchaseMethod ===
    "TEMPO" &&
  hasPayable
) {
  if (
    amount >
    payableOutstanding +
      0.01
  ) {
    alert(
      `Jumlah pembayaran tidak boleh melebihi outstanding.\n\nOutstanding: Rp ${formatRupiah(
        payableOutstanding
      )}`
    );

    return;
  }
}

if (
  purchaseMethod !==
    "TEMPO"
) {
  const total =
    Number(
      purchase.total || 0
    );

  if (
    Math.abs(
      amount - total
    ) > 0.01
  ) {
    alert(
      `Jumlah pembayaran harus sama dengan total Purchase.\n\nTotal Purchase: Rp ${formatRupiah(
        total
      )}`
    );

    return;
  }
}

if (
  selectedMethod ===
    "TRANSFER" &&
  !referenceNumber.trim()
) {
  alert(
    "Nomor referensi wajib diisi untuk pembayaran Transfer."
  );

  return;
}

if (!paymentDate) {
  alert(
    "Tanggal pembayaran wajib diisi."
  );

  return;
}

let confirmMessage =
  "";

if (
  purchaseMethod ===
    "TEMPO" &&
  !hasPayable
) {
  confirmMessage =
    `Buat Purchase Payable ${purchase.number}?\n\n` +
    `Metode: TEMPO\n` +
    `Nilai Hutang: Rp ${formatRupiah(
      amount
    )}\n\n` +
    `Tidak ada pengeluaran Petty Cash.`;
} else if (
  purchaseMethod ===
  "TEMPO"
) {
  const remaining =
    Math.max(
      0,
      payableOutstanding -
        amount
    );

  const cashImpact =
    pettyCashPaymentMethods.includes(
      selectedMethod
    );

  confirmMessage =
    `Proses pelunasan Purchase ${purchase.number}?\n\n` +
    `Metode: ${selectedMethod}\n` +
    `Pembayaran: Rp ${formatRupiah(
      amount
    )}\n` +
    `Outstanding sebelum: Rp ${formatRupiah(
      payableOutstanding
    )}\n` +
    `Sisa setelah pembayaran: Rp ${formatRupiah(
      remaining
    )}\n\n` +
    (
      cashImpact
        ? `Petty Cash akan berkurang Rp ${formatRupiah(
            amount
          )}.`
        : "Petty Cash tidak berkurang karena pembayaran menggunakan TRANSFER."
    );
} else {
  const cashImpact =
    pettyCashPaymentMethods.includes(
      selectedMethod
    );

  confirmMessage =
    `Proses pembayaran Purchase ${purchase.number}?\n\n` +
    `Metode: ${selectedMethod}\n` +
    `Jumlah: Rp ${formatRupiah(
      amount
    )}\n\n` +
    (
      cashImpact
        ? `Petty Cash akan berkurang Rp ${formatRupiah(
            amount
          )}.`
        : "Petty Cash tidak berkurang karena menggunakan TRANSFER."
    );
}

const confirmed =
  window.confirm(
    confirmMessage
  );

if (!confirmed) return;

try {
  setProcessingPayment(
    true
  );

  const res =
    await fetch(
      `/api/purchase/${purchase.id}/payment`,
      {
        method: "POST",

        headers: {
          "Content-Type":
            "application/json",
        },

        body: JSON.stringify({
          amount,
          method:
            selectedMethod,
          referenceNumber:
            referenceNumber.trim() ||
            null,
          remarks:
            paymentRemarks.trim() ||
            null,
          paymentDate,
        }),
      }
    );

  const json =
    await res.json();

  if (
    !res.ok ||
    !json.success
  ) {
    throw new Error(
      json.message ||
        "Gagal melakukan pembayaran Purchase."
    );
  }

  if (
    json.data?.type ===
    "PAYABLE"
  ) {
    const resultPayable =
      json.data?.payable;

    alert(
      `Purchase Payable berhasil dibuat.\n\n` +
      `Nilai Hutang: Rp ${formatRupiah(
        resultPayable?.amount ??
          purchase.total
      )}\n` +
      `Outstanding: Rp ${formatRupiah(
        resultPayable?.outstanding ??
          purchase.total
      )}\n\n` +
      `Tidak ada pengeluaran Petty Cash.`
    );
  } else if (
    json.data?.type ===
    "PAYABLE_PAYMENT"
  ) {
    const resultPayable =
      json.data?.payable;

    const resultStatus =
      String(
        resultPayable?.status ||
          ""
      ).toUpperCase();

    if (
      resultStatus ===
      "PAID"
    ) {
      alert(
        "Pembayaran berhasil. Purchase Payable sudah LUNAS."
      );
    } else {
      alert(
        `Pembayaran berhasil.\n\nSisa hutang: Rp ${formatRupiah(
          resultPayable?.outstanding
        )}`
      );
    }
  } else {
    const cashImpact =
      pettyCashPaymentMethods.includes(
        selectedMethod
      );

    alert(
      cashImpact
        ? "Pembayaran Purchase berhasil dan Petty Cash telah dikurangi."
        : "Pembayaran Purchase berhasil. Karena menggunakan TRANSFER, Petty Cash tidak dikurangi."
    );
  }

  setShowPaymentModal(
    false
  );

  setPaymentAmount("");
  setPaymentMethod("");
  setReferenceNumber("");
  setPaymentRemarks("");
  setPaymentDate("");

  await loadPurchase();

  router.refresh();
} catch (error) {
  console.error(
    "PAYMENT PURCHASE ERROR:",
    error
  );

  alert(
    error instanceof Error
      ? error.message
      : "Terjadi kesalahan saat melakukan pembayaran."
  );
} finally {
  setProcessingPayment(
    false
  );
}

}

// =====================================================
// PAYMENT UI STATE
// =====================================================

const isSettlementModal =
isTempoSettlement;

const isInitialTempoModal =
isTempoInitialPayment;

const paymentUsesPettyCash =
pettyCashPaymentMethods.includes(
String(
paymentMethod || ""
)
.trim()
.toUpperCase()
);

const paymentIsTransfer =
String(
paymentMethod || ""
)
.trim()
.toUpperCase() ===
"TRANSFER";

const paymentInfoText =
isInitialTempoModal
? "Purchase akan dicatat sebagai hutang supplier. Tidak ada pengeluaran Petty Cash."
: isSettlementModal
? paymentUsesPettyCash
? `Pelunasan ${paymentMethod}: Payment akan dicatat dan Petty Cash akan berkurang.`
: paymentIsTransfer
? "TRANSFER: pelunasan akan dicatat sebagai Payment tanpa mengurangi Petty Cash."
: "Pilih metode pelunasan."
: paymentUsesPettyCash
? `${paymentMethod}: pembayaran akan dicatat sebagai Payment dan mengurangi Petty Cash.`
: paymentIsTransfer
? "TRANSFER: pembayaran akan dicatat sebagai Payment tanpa mengurangi Petty Cash."
: "Metode pembayaran mengikuti Purchase Order.";

// =====================================================
// LOADING
// =====================================================

if (loading) {
return (
<div className={`${isDarkMode ? "dark" : ""} dark-theme-scope min-h-screen bg-[radial-gradient(circle_at_top_right,rgba(73,127,112,0.13),transparent_32%),radial-gradient(circle_at_bottom_left,rgba(24,53,45,0.05),transparent_28%),#F6F5F7] dark:bg-[radial-gradient(circle_at_top_right,rgba(73,127,112,0.14),transparent_30%),#0F0C11]`}>
<div className="flex min-h-screen items-center justify-center p-6">
<div className="w-full max-w-sm rounded-[28px] border border-[var(--erp-tone-dcd8e0)] dark:border-[var(--erp-tone-3a2e43)] bg-[white] dark:bg-[var(--erp-tone-141117)] p-8 text-center shadow-[0_20px_60px_rgba(24,53,45,0.08)]">
<div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-eae7ec)] dark:bg-[var(--erp-tone-271e2e)]">
<Loader2
size={28}
className="animate-spin text-[#794571] dark:text-[#5FA18E]"
/>
</div>

        <h2 className="mt-5 text-lg font-bold text-[#281D30] dark:text-[#EDEBEF]">
          Memuat Purchase Order
        </h2>

        <p className="mt-1 text-sm text-gray-400">
          Menyiapkan detail transaksi...
        </p>

        <div className="mx-auto mt-6 h-1.5 w-32 overflow-hidden rounded-full bg-[var(--erp-panel-tone-e2dfe5)] dark:bg-[var(--erp-tone-302836)]">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-[#5FA18E]" />
        </div>
      </div>
    </div>
  </div>
);

}

// =====================================================
// NOT FOUND
// =====================================================

if (!purchase) {
return (
<div className={`${isDarkMode ? "dark" : ""} dark-theme-scope min-h-screen bg-[radial-gradient(circle_at_top_right,rgba(73,127,112,0.13),transparent_32%),radial-gradient(circle_at_bottom_left,rgba(24,53,45,0.05),transparent_28%),#F6F5F7] dark:bg-[radial-gradient(circle_at_top_right,rgba(73,127,112,0.14),transparent_30%),#0F0C11] p-6 md:p-8`}>
<div className="flex min-h-[70vh] items-center justify-center">
<div className="w-full max-w-lg rounded-[30px] border border-[var(--erp-tone-dcd8e0)] dark:border-[var(--erp-tone-3a2e43)] bg-[white] dark:bg-[var(--erp-tone-141117)] p-10 text-center shadow-[0_20px_60px_rgba(24,53,45,0.08)]">
<div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-eeecf0)] dark:bg-[var(--erp-tone-201b24)] text-gray-400">
<FileText size={30} />
</div>

        <h2 className="mt-5 text-xl font-bold text-[#281D30] dark:text-[#EDEBEF]">
          Purchase Order tidak ditemukan
        </h2>

        <p className="mt-2 text-sm leading-6 text-gray-400">
          Data Purchase Order yang kamu cari
          tidak tersedia atau sudah tidak dapat
          diakses.
        </p>

        <button
          onClick={() =>
            router.push(
              "/purchase"
            )
          }
          className="mt-7 inline-flex items-center gap-2 rounded-xl bg-[var(--erp-panel-tone-edebef)] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-[#EDEBEF]/10 transition hover:bg-[var(--erp-tone-4c385c)]"
        >
          <ArrowLeft size={16} />
          Kembali ke Purchase
        </button>
      </div>
    </div>
  </div>
);

}

// =====================================================
// SUMMARY
// =====================================================

const totalItem =
purchase.items?.length ?? 0;

const totalQty =
purchase.items?.reduce(
(
sum: number,
item: any
) =>
sum +
Number(
item.qty || 0
),
0
) ?? 0;

const totalNilai =
Number(
purchase.total ?? 0
);

const supplier =
purchase.supplier?.name ??
"-";

const isDraft =
purchase.status ===
"DRAFT";

const isApproved =
purchase.status ===
"APPROVED";

const isReceived =
purchase.status ===
"RECEIVED";

const statusOrder = [
"DRAFT",
"APPROVED",
"RECEIVED",
"COMPLETED",
];

const currentStatusIndex =
statusOrder.indexOf(
purchase.status
);

const CurrentStatusIcon =
getStatusIcon(
purchase.status
);

return (
<div className={`${isDarkMode ? "dark" : ""} dark-theme-scope purchase-detail-premium min-h-screen bg-[var(--erp-panel-tone-f4f3f5)] dark:bg-[var(--erp-tone-0c090f)]`}>

  <style jsx global>{`
    .purchase-detail-premium .purchase-paid-stamp {
      position: absolute;
      left: 50%;
      top: 50%;
      z-index: 1;
      width: clamp(116px, 14vw, 190px);
      aspect-ratio: 1;
      transform: translate(-50%, -50%) rotate(-15deg);
      color: #c62828;
      opacity: .28;
      pointer-events: none;
      user-select: none;
    }
    .purchase-detail-premium .purchase-paid-stamp svg {
      display: block;
      width: 100%;
      height: 100%;
    }
    .purchase-detail-premium.dark .purchase-paid-stamp {
      color: #ff6262;
      opacity: .38;
    }
    @media print {
      .purchase-detail-premium .purchase-paid-stamp {
        print-color-adjust: exact;
        -webkit-print-color-adjust: exact;
      }
    }
    .purchase-detail-premium {
      --pd-bg: #F4F3F5; --pd-panel: #ffffff; --pd-panel-soft: #F9F8F9;
      --pd-line: var(--erp-legacy-e2dee5); --pd-text: var(--erp-legacy-281e30); --pd-muted: #71847b;
      --pd-accent: var(--erp-legacy-553f66); --pd-accent-strong: var(--erp-legacy-3a2b45);
      color: var(--pd-text); background-color: var(--pd-bg);
      background-image: radial-gradient(ellipse at 8% 0%, rgba(35,130,103,.11), transparent 32%), radial-gradient(ellipse at 100% 18%, rgba(115,160,143,.12), transparent 30%);
      min-height: 100vh;
    }
    .purchase-detail-premium.dark {
      --pd-bg: var(--erp-legacy-0c090f); --pd-panel: var(--erp-legacy-16121a); --pd-panel-soft: var(--erp-legacy-1c1720);
      --pd-line: var(--erp-legacy-332a3a); --pd-text: #F2F0F3; --pd-muted: #91a69b;
      --pd-accent: #65b99b; --pd-accent-strong: var(--erp-legacy-7e3c73);
      color: var(--pd-text) !important;
      background-color: var(--pd-bg) !important;
      background-image: radial-gradient(ellipse at 8% 0%, rgba(51,151,117,.16), transparent 34%), radial-gradient(ellipse at 100% 18%, rgba(47,112,87,.12), transparent 32%) !important;
    }
    .purchase-detail-premium.dark {
      --pd-bg: var(--erp-legacy-0c090f); --pd-panel: var(--erp-legacy-16121a); --pd-panel-soft: var(--erp-legacy-1c1720);
      --pd-line: var(--erp-legacy-332a3a); --pd-text: #F2F0F3; --pd-muted: #91a69b;
      --pd-accent: #65b99b; --pd-accent-strong: var(--erp-legacy-7e3c73);
      color: var(--pd-text); background-color: var(--pd-bg);
      background-image: radial-gradient(ellipse at 8% 0%, rgba(51,151,117,.16), transparent 34%), radial-gradient(ellipse at 100% 18%, rgba(47,112,87,.12), transparent 32%);
    }
    .purchase-detail-premium > .h-1 { height: 3px; opacity: .95; box-shadow: 0 1px 18px rgba(53,143,111,.28); }
    .purchase-detail-premium .mx-auto.w-full.max-w-\[1700px\] { max-width: 1680px; padding: 28px clamp(16px, 3vw, 48px) 64px; }
    .purchase-detail-premium [class*="rounded-[28px]"],
    .purchase-detail-premium [class*="rounded-[30px]"],
    .purchase-detail-premium [class*="rounded-[24px]"] { border-radius: 24px !important; }
    .purchase-detail-premium [class*="border-[var(--erp-tone-dcd8e0)]"],
    .purchase-detail-premium [class*="border-[var(--erp-tone-e2dfe5)]"],
    .purchase-detail-premium [class*="border-[var(--erp-tone-3a2e43)]"],
    .purchase-detail-premium [class*="border-[var(--erp-tone-473853)]"] { border-color: var(--pd-line) !important; }
    .purchase-detail-premium.dark [class*="border-[var(--erp-tone-dcd8e0)]"],
    .purchase-detail-premium.dark [class*="border-[var(--erp-tone-e2dfe5)]"],
    .purchase-detail-premium.dark [class*="border-[var(--erp-tone-3a2e43)]"],
    .purchase-detail-premium.dark [class*="border-[var(--erp-tone-473853)]"] { border-color: var(--pd-line) !important; }
    .purchase-detail-premium [class*="bg-[white]"],
    .purchase-detail-premium [class*="bg-card"] { background-color: var(--pd-panel) !important; }
    .purchase-detail-premium.dark [class*="bg-[white]"],
    .purchase-detail-premium.dark [class*="bg-card"],
    .purchase-detail-premium.dark [class*="bg-[#F"],
    .purchase-detail-premium.dark [class*="bg-[#E"] {
      background-color: var(--pd-panel) !important;
      color: var(--pd-text);
    }
    /* Force every light surface used by this page to a dark panel.
       Exact class-token selectors avoid depending on Tailwind dark variants. */
    .purchase-detail-premium.dark [class~="bg-card"],
    .purchase-detail-premium.dark [class~="bg-white/15"],
    .purchase-detail-premium.dark [class~="bg-amber-50"],
    .purchase-detail-premium.dark [class~="bg-blue-100"],
    .purchase-detail-premium.dark [class~="bg-emerald-50"],
    .purchase-detail-premium.dark [class~="bg-emerald-100"],
    .purchase-detail-premium.dark [class~="bg-purple-50"],
    .purchase-detail-premium.dark [class~="bg-red-50"],
    .purchase-detail-premium.dark [class~="bg-red-100"],
    .purchase-detail-premium.dark [class~="bg-[var(--erp-panel-tone-f4f3f5)]"],
    .purchase-detail-premium.dark [class~="bg-[var(--erp-panel-tone-f4f3f5)]"],
    .purchase-detail-premium.dark [class~="bg-[var(--erp-panel-tone-f5f4f5)]"],
    .purchase-detail-premium.dark [class~="bg-[var(--erp-panel-tone-f8f7f8)]"],
    .purchase-detail-premium.dark [class~="bg-[var(--erp-panel-tone-f9f8f9)]"],
    .purchase-detail-premium.dark [class~="bg-[#FBFBFB]"],
    .purchase-detail-premium.dark [class~="bg-[var(--erp-panel-tone-eae7ec)]"],
    .purchase-detail-premium.dark [class~="bg-[var(--erp-panel-tone-edebef)]"],
    .purchase-detail-premium.dark [class~="bg-[var(--erp-panel-tone-eeecf0)]"],
    .purchase-detail-premium.dark [class~="bg-[var(--erp-panel-tone-efedf0)]"] {
      background-color: var(--erp-legacy-1c1720) !important;
      background-image: none !important;
      color: #F2F0F3 !important;
      border-color: var(--erp-legacy-332a3a) !important;
    }
    .purchase-detail-premium.dark [class~="text-[#281D30]"],
    .purchase-detail-premium.dark [class~="text-[#372A42]"],
    .purchase-detail-premium.dark [class~="text-gray-500"],
    .purchase-detail-premium.dark [class~="text-gray-600"],
    .purchase-detail-premium.dark [class~="text-gray-700"],
    .purchase-detail-premium.dark [class~="text-slate-500"],
    .purchase-detail-premium.dark [class~="text-slate-600"],
    .purchase-detail-premium.dark [class~="text-slate-700"] {
      color: var(--erp-legacy-ddd9e1) !important;
    }
    .purchase-detail-premium [class*="bg-[var(--erp-panel-tone-f9f8f9)]"],
    .purchase-detail-premium [class*="bg-[var(--erp-panel-tone-eeecf0)]"],
    .purchase-detail-premium [class*="bg-[var(--erp-panel-tone-eae7ec)]"],
    .purchase-detail-premium [class*="bg-[var(--erp-panel-tone-efedf0)]"] { background-color: var(--pd-panel-soft) !important; }
    .purchase-detail-premium.dark [class*="bg-[var(--erp-panel-tone-f9f8f9)]"],
    .purchase-detail-premium.dark [class*="bg-[var(--erp-panel-tone-eeecf0)]"],
    .purchase-detail-premium.dark [class*="bg-[var(--erp-panel-tone-eae7ec)]"],
    .purchase-detail-premium.dark [class*="bg-[var(--erp-panel-tone-efedf0)]"] { background-color: var(--pd-panel-soft) !important; }
    .purchase-detail-premium [class*="text-[#281D30]"],
    .purchase-detail-premium [class*="text-[#372A42]"] { color: var(--pd-text) !important; }
    .purchase-detail-premium [class*="text-gray-400"] { color: var(--pd-muted) !important; }
    /* Light-mode contrast corrections for labels originally styled for dark panels. */
    .purchase-detail-premium:not(.dark) .text-amber-100 { color: #92400e !important; }
    .purchase-detail-premium:not(.dark) .text-amber-300 { color: #92400e !important; }
    .purchase-detail-premium:not(.dark) .text-blue-100 { color: #1e40af !important; }
    .purchase-detail-premium:not(.dark) .text-blue-300 { color: #1d4ed8 !important; }
    .purchase-detail-premium:not(.dark) .text-emerald-100 { color: var(--erp-legacy-3f2f4c) !important; }
    .purchase-detail-premium:not(.dark) .text-emerald-300 { color: #047857 !important; }
    .purchase-detail-premium:not(.dark) .text-orange-100 { color: #9a3412 !important; }
    .purchase-detail-premium:not(.dark) .text-orange-300 { color: #c2410c !important; }
    .purchase-detail-premium:not(.dark) .text-purple-200 { color: var(--erp-legacy-6b21a8) !important; }
    .purchase-detail-premium:not(.dark) .text-purple-300 { color: var(--erp-legacy-7e22ce) !important; }
    .purchase-detail-premium:not(.dark) [class*="bg-[var(--erp-tone-1f1725)]"] { background-color: var(--erp-legacy-eae7ec) !important; }
    .purchase-detail-premium:not(.dark) [class*="bg-amber-950"] { background-color: #fffbeb !important; }
    .purchase-detail-premium:not(.dark) [class*="bg-emerald-950"] { background-color: #ecfdf5 !important; }
    .purchase-detail-premium:not(.dark) [class*="bg-blue-950"] { background-color: #eff6ff !important; }
    .purchase-detail-premium:not(.dark) [class*="bg-orange-950"] { background-color: #fff7ed !important; }
    .purchase-detail-premium:not(.dark) [class*="bg-purple-950"] { background-color: #faf5ff !important; }
    .purchase-detail-premium.dark [class*="text-gray-500"],
    .purchase-detail-premium.dark [class*="text-gray-600"],
    .purchase-detail-premium.dark [class*="text-gray-700"] { color: #b5c7be !important; }
    .purchase-detail-premium [class*="shadow-[0_16px_50px"],
    .purchase-detail-premium [class*="shadow-[0_12px_40px"] { box-shadow: 0 18px 48px rgba(20,53,42,.075), 0 2px 8px rgba(20,53,42,.035) !important; }
    .purchase-detail-premium.dark [class*="shadow-[0_16px_50px"],
    .purchase-detail-premium.dark [class*="shadow-[0_12px_40px"] { box-shadow: 0 22px 60px rgba(0,0,0,.28), inset 0 1px 0 rgba(255,255,255,.025) !important; }
    .purchase-detail-premium button, .purchase-detail-premium a { transition: transform .18s ease, box-shadow .18s ease, border-color .18s ease, background-color .18s ease; }
    .purchase-detail-premium button:not(:disabled):hover { transform: translateY(-1px); }
    .purchase-detail-premium input, .purchase-detail-premium select, .purchase-detail-premium textarea {
      border-color: var(--pd-line) !important; background-color: var(--pd-panel) !important; color: var(--pd-text) !important;
      border-radius: 14px !important; box-shadow: inset 0 1px 2px rgba(20,53,42,.025);
    }
    .purchase-detail-premium input::placeholder, .purchase-detail-premium textarea::placeholder { color: var(--pd-muted) !important; opacity: .8; }
    .purchase-detail-premium input:focus, .purchase-detail-premium select:focus, .purchase-detail-premium textarea:focus { outline: none; border-color: var(--pd-accent) !important; box-shadow: 0 0 0 4px rgba(54,151,117,.13) !important; }
    .purchase-detail-premium.dark input, .purchase-detail-premium.dark select, .purchase-detail-premium.dark textarea { color-scheme: dark; }
    .purchase-detail-premium:not(.dark) input,
    .purchase-detail-premium:not(.dark) select,
    .purchase-detail-premium:not(.dark) textarea { color-scheme: light; }
    .purchase-detail-premium:not(.dark) .text-gray-500 { color: var(--erp-legacy-645461) !important; }
    .purchase-detail-premium:not(.dark) .text-gray-600,
    .purchase-detail-premium:not(.dark) .text-gray-700 { color: var(--erp-legacy-4b4451) !important; }
    .purchase-detail-premium table { border-collapse: separate; border-spacing: 0; }
    .purchase-detail-premium thead th { background: var(--pd-panel-soft) !important; color: var(--pd-muted) !important; font-size: 10px; letter-spacing: .12em; text-transform: uppercase; border-bottom: 1px solid var(--pd-line) !important; }
    .purchase-detail-premium tbody tr { background: var(--pd-panel) !important; }
    .purchase-detail-premium tbody tr:hover { background: var(--pd-panel-soft) !important; }
    .purchase-detail-premium tbody td { border-bottom-color: var(--pd-line) !important; }
    .purchase-detail-premium [class*="overflow-hidden rounded-[28px]"],
    .purchase-detail-premium [class*="overflow-hidden rounded-[24px]"] { isolation: isolate; }
    .purchase-detail-premium.dark [class*="to-white"],
    .purchase-detail-premium.dark [class*="via-white"] {
      --tw-gradient-to: var(--erp-legacy-1c1720) var(--tw-gradient-to-position) !important;
      --tw-gradient-stops: var(--tw-gradient-from), var(--erp-legacy-1c1720) var(--tw-gradient-via-position), var(--erp-legacy-1c1720) var(--tw-gradient-to-position) !important;
    }
    .purchase-detail-premium .fixed.inset-0 { backdrop-filter: blur(14px) saturate(125%); }
    .purchase-detail-premium .fixed.inset-0 > div { border-color: var(--pd-line) !important; box-shadow: 0 32px 100px rgba(0,0,0,.32) !important; }
    .purchase-detail-premium.dark .fixed.inset-0 > div { background: var(--erp-legacy-16121a) !important; }
    .purchase-detail-premium .fixed.inset-0 input, .purchase-detail-premium .fixed.inset-0 select, .purchase-detail-premium .fixed.inset-0 textarea { min-height: 46px; }
    @media (max-width: 640px) {
      .purchase-detail-premium .mx-auto.w-full.max-w-\[1700px\] { padding: 16px 12px 40px; }
      .purchase-detail-premium [class*="rounded-[28px]"], .purchase-detail-premium [class*="rounded-[30px]"], .purchase-detail-premium [class*="rounded-[24px]"] { border-radius: 18px !important; }
    }
  `}</style>

  <div className="h-1 w-full bg-gradient-to-r from-[var(--erp-tone-2a1f33)] via-[#5FA18E] to-[#8EB8A9]" />

  <div className="mx-auto w-full max-w-[1700px] p-4 sm:p-6 lg:p-8">

    <div className="mb-4 flex items-center">
      <button
        type="button"
        onClick={() => router.push("/purchase")}
        className="inline-flex items-center gap-2 rounded-xl border border-[var(--erp-tone-dcd8e0)] dark:border-[var(--erp-tone-3a2e43)] bg-card dark:bg-[var(--erp-tone-1c1620)] px-4 py-2.5 text-sm font-bold text-[#372A42] dark:text-[#E1DDE5] shadow-[0_8px_24px_rgba(0,0,0,0.18)] transition hover:border-[#5FA18E] hover:bg-[var(--erp-tone-241d2a)] hover:text-white"
      >
        <ArrowLeft size={17} />
        Kembali
      </button>
    </div>

    {/* =====================================================
        HEADER
    ===================================================== */}

    <div className="mb-6 overflow-hidden rounded-[28px] border border-[var(--erp-tone-dcd8e0)] dark:border-[var(--erp-tone-3a2e43)] bg-[white] dark:bg-[var(--erp-tone-141117)] shadow-[0_16px_50px_rgba(24,53,45,0.07)]">
      <div className="relative overflow-hidden">
        {/* Stempel pelunasan: hanya tampil untuk TEMPO yang sudah lunas,
            atau metode non-TEMPO yang sudah dipilih (bukan draft/cancelled). */}
        {showPaidStamp && (
          <div className="purchase-paid-stamp" aria-label="Lunas" role="img">
            <svg viewBox="0 0 200 200" fill="none" aria-hidden="true">
              <circle cx="100" cy="100" r="94" stroke="currentColor" strokeWidth="3" />
              <circle cx="100" cy="100" r="87" stroke="currentColor" strokeWidth="1.5" />
              <circle cx="100" cy="100" r="78" stroke="currentColor" strokeWidth="1" strokeDasharray="2 3" />
              <path d="M43 76H157 M43 124H157" stroke="currentColor" strokeWidth="2" />
              <path d="M100 35l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z M100 145l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z" fill="currentColor" />
              <text x="100" y="68" textAnchor="middle" fill="currentColor" fontSize="11" fontWeight="800" letterSpacing="3">PAID</text>
              <text x="100" y="111" textAnchor="middle" fill="currentColor" fontSize="32" fontWeight="900" letterSpacing="2">LUNAS</text>
              <text x="100" y="139" textAnchor="middle" fill="currentColor" fontSize="8" fontWeight="800" letterSpacing="2">VERIFIED</text>
            </svg>
          </div>
        )}


        <div className="absolute -right-24 -top-32 h-72 w-72 rounded-full bg-[#5FA18E]/8 blur-3xl" />

        <div className="absolute -bottom-32 left-1/3 h-60 w-60 rounded-full bg-[var(--erp-panel-tone-edebef)]/5 blur-3xl" />

        <div className="relative flex flex-col gap-6 p-5 md:p-7 xl:p-8">

          <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">

            <div className="flex min-w-0 items-center gap-4">

              <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--erp-tone-4c385c)] dark:bg-[var(--erp-tone-1f1725)] text-white shadow-xl shadow-[#EDEBEF]/15">
                <ShoppingCartIcon />

                <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[var(--erp-tone-141117)] bg-[#5FA18E]">
                  <Check
                    size={11}
                    strokeWidth={3}
                  />
                </span>
              </div>

              <div className="min-w-0">

                <div className="flex flex-wrap items-center gap-2">

                  <h1 className="text-xl font-black tracking-tight text-[#281D30] dark:text-[#EDEBEF] sm:text-2xl lg:text-3xl">
                    Detail Purchase Order
                  </h1>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${getStatusClass(
                      purchase.status
                    )}`}
                  >
                    <CurrentStatusIcon
                      size={12}
                    />
                    {purchase.status}
                  </span>

                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-400">

                  <span className="font-semibold text-[#794571] dark:text-[#5FA18E]">
                    {purchase.number}
                  </span>

                  <span className="hidden h-1 w-1 rounded-full bg-gray-300 sm:block" />

                  <span>
                    {formatDate(
                      purchase.purchaseDate
                    )}
                  </span>

                  <span className="hidden h-1 w-1 rounded-full bg-gray-300 sm:block" />

                  <span>
                    {supplier}
                  </span>

                </div>

                {isFinanceReadOnly && (
                  <span className="mt-3 inline-flex items-center gap-2 rounded-full border border-[#5FA18E]/40 bg-[var(--erp-panel-tone-edebef)] dark:bg-[var(--erp-tone-271e2e)] px-3 py-1 text-[11px] font-bold text-[#4C385C] dark:text-[#A8D1C1]">
                    <ShieldCheck size={13} />
                    Akses FINANCE · Lihat & Pembayaran
                  </span>
                )}

              </div>

            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">

              {isDraft && canEditPurchase && (
                <button
                  onClick={() =>
                    router.push(
                      `/purchase/${purchase.id}/edit`
                    )
                  }
                  title="Edit Purchase Order"
                  aria-label="Edit Purchase Order"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-50 text-amber-700 shadow-sm transition hover:-translate-y-0.5 hover:bg-amber-100 dark:border-amber-400/25 dark:bg-amber-950/35 dark:text-amber-300 dark:hover:bg-amber-900/50"
                >
                  <Edit size={18} />
                </button>
              )}

              {isDraft && canApprovePurchase && (
                <button
                  type="button"
                  onClick={openApproveModal}
                  disabled={approving || deleting}
                  className="group relative inline-flex min-w-[142px] items-center justify-center gap-3 overflow-hidden rounded-2xl border border-[#9AC8B7] bg-gradient-to-br from-[var(--erp-tone-4c385c)] via-[var(--erp-tone-2a1f33)] to-[var(--erp-tone-1e1624)] px-4 py-2.5 text-left text-white shadow-[0_12px_28px_rgba(24,53,45,0.22)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_34px_rgba(24,53,45,0.28)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent opacity-0 transition duration-500 group-hover:translate-x-full group-hover:opacity-100" />

                  <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[white] dark:bg-[var(--erp-tone-141117)]/10 ring-1 ring-white/15">
                    {approving ? (
                      <Loader2
                        size={17}
                        className="animate-spin"
                      />
                    ) : (
                      <ShieldCheck
                        size={17}
                      />
                    )}
                  </span>

                  <span className="relative flex min-w-0 flex-col">
                    <span className="text-[9px] font-bold uppercase tracking-[0.18em] text-emerald-100/60">
                      Approval
                    </span>
                    <span className="text-sm font-black tracking-tight">
                      {approving
                        ? "Memproses..."
                        : "Approve PO"}
                    </span>
                  </span>
                </button>
              )}

              {isDraft &&
                canDelete && (
                  <button
                    onClick={
                      deletePurchase
                    }
                    disabled={
                      deleting
                    }
                    title={deleting ? "Menghapus Purchase Order..." : "Hapus Purchase Order"}
                    aria-label={deleting ? "Menghapus Purchase Order" : "Hapus Purchase Order"}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-red-500/35 bg-red-50 text-red-600 shadow-sm transition hover:-translate-y-0.5 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-red-400/25 dark:bg-red-950/35 dark:text-red-300 dark:hover:bg-red-900/50"
                  >
                    <Trash2 size={18} />
                  </button>
                )}

              {canPayment && canProcessPayment && (
                <button
                  type="button"
                  onClick={openPaymentModal}
                  title={`${paymentButtonLabel}${isTempoSettlement && hasOutstanding ? ` · Sisa Rp ${formatRupiah(payableOutstanding)}` : ""}`}
                  aria-label={`${paymentButtonLabel}${isTempoSettlement && hasOutstanding ? `, sisa Rp ${formatRupiah(payableOutstanding)}` : ""}`}
                  className="group relative inline-flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl border border-emerald-300/40 bg-gradient-to-br from-[var(--erp-tone-553f66)] via-[var(--erp-tone-40304e)] to-[var(--erp-tone-2d2136)] text-white shadow-[0_10px_24px_rgba(24,110,80,.22)] transition hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(24,110,80,.3)]"
                >
                  <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/15 to-transparent opacity-0 transition duration-500 group-hover:translate-x-full group-hover:opacity-100" />
                  <CreditCard size={19} className="relative" />
                </button>
              )}

              <button
                type="button"
                onClick={
                  sendPurchaseWhatsApp
                }
                title="Kirim Purchase Order melalui WhatsApp"
                aria-label="Kirim Purchase Order melalui WhatsApp"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#25D366] text-white shadow-lg shadow-green-500/10 transition hover:-translate-y-0.5 hover:bg-[#20BD5B]"
              >
                <WhatsAppIcon />

              </button>

              <button
                type="button"
                onClick={
                  copyPurchaseWhatsAppMessage
                }
                disabled={copyingWhatsApp}
                title={copyingWhatsApp ? "Sedang menyalin pesan" : whatsappCopied ? "Pesan berhasil disalin" : "Salin pesan Purchase Order"}
                aria-label={copyingWhatsApp ? "Sedang menyalin pesan" : whatsappCopied ? "Pesan berhasil disalin" : "Salin pesan Purchase Order"}
                className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border transition disabled:cursor-not-allowed disabled:opacity-60 ${
                  whatsappCopied
                    ? "border-emerald-800/60 bg-emerald-950/35 text-emerald-300"
                    : "border-[var(--erp-tone-473853)] bg-[white] dark:bg-[var(--erp-tone-141117)] text-[#6F4368] dark:text-[#9AC8B7] hover:border-[#5FA18E] hover:bg-[var(--erp-panel-tone-eeecf0)] dark:bg-[var(--erp-tone-201b24)]"
                }`}
              >
                {whatsappCopied ? (
                  <Check size={16} />
                ) : (
                  <Copy size={16} />
                )}
                <span className="sr-only">{copyingWhatsApp ? "Menyalin..." : whatsappCopied ? "Tersalin" : "Salin Pesan"}</span>
              </button>

              <button
                onClick={() =>
                  exportPurchasePDF(
                    purchase
                  )
                }
                title="Unduh Purchase Order PDF"
                aria-label="Unduh Purchase Order PDF"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-red-500/35 bg-red-50 text-red-600 shadow-sm transition hover:-translate-y-0.5 hover:bg-red-100 dark:border-red-400/25 dark:bg-[var(--erp-tone-141117)] dark:text-red-300 dark:hover:bg-red-950/35"
              >
                <FileText size={18} />
              </button>

              <button
                onClick={() =>
                  exportPurchaseExcel(
                    purchase
                  )
                }
                title="Unduh Purchase Order Excel"
                aria-label="Unduh Purchase Order Excel"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-500/35 bg-emerald-50 text-emerald-700 shadow-sm transition hover:-translate-y-0.5 hover:bg-emerald-100 dark:border-emerald-400/25 dark:bg-[var(--erp-tone-141117)] dark:text-emerald-300 dark:hover:bg-emerald-950/35"
              >
                <FileSpreadsheet size={18} />
              </button>

              <a
                href={`/purchase/print?id=${purchase.id}`}
                target="_blank"
                rel="noopener noreferrer"
                title="Cetak Purchase Order"
                aria-label="Cetak Purchase Order"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-blue-500/35 bg-blue-50 text-blue-700 shadow-sm transition hover:-translate-y-0.5 hover:bg-blue-100 dark:border-blue-400/25 dark:bg-[var(--erp-tone-141117)] dark:text-blue-300 dark:hover:bg-blue-950/40"
              >
                <Printer size={18} />
              </a>

            </div>

          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-[var(--erp-tone-e2dfe5)] dark:border-[var(--erp-tone-302836)] pt-5 sm:grid-cols-3">

            <div className="rounded-2xl bg-[var(--erp-panel-tone-f9f8f9)] dark:bg-[var(--erp-tone-18141b)] p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                Supplier
              </p>

              <p className="mt-1 truncate text-sm font-bold text-[#281D30] dark:text-[#EDEBEF]">
                {supplier}
              </p>
            </div>

            <div className="rounded-2xl bg-[var(--erp-panel-tone-f9f8f9)] dark:bg-[var(--erp-tone-18141b)] p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                Payment
              </p>

              <p className="mt-1 text-sm font-bold text-[#281D30] dark:text-[#EDEBEF]">
                {purchasePaymentMethod ||
                  "-"}
              </p>
            </div>

            <div className="rounded-2xl bg-[var(--erp-tone-1f1725)] p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#794571] dark:text-[#5FA18E]">
                Total Purchase
              </p>

              <p className="mt-1 text-lg font-black text-[#281D30] dark:text-[#EDEBEF]">
                Rp{" "}
                {formatRupiah(
                  totalNilai
                )}
              </p>
            </div>

          </div>

        </div>
      </div>
    </div>

    {/* =====================================================
        DRAFT WARNING
    ===================================================== */}

    {isDraft && (
      <div className="mb-6 overflow-hidden rounded-[24px] border border-amber-800/60 bg-gradient-to-r from-amber-50 to-white dark:to-[var(--erp-tone-141117)] shadow-sm">

        <div className="flex items-start gap-4 p-5">

          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-900/50 text-amber-300">
            <Clock3
              size={21}
            />
          </div>

          <div className="min-w-0">

            <div className="flex flex-wrap items-center gap-2">
              <p className="font-bold text-amber-100">
                Purchase Order masih Draft
              </p>

              <span className="rounded-full bg-amber-900/50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-300">
                Editable
              </span>
            </div>

            <p className="mt-1 text-sm leading-6 text-amber-700 dark:text-amber-300">
              {isFinanceReadOnly
                ? "Akun FINANCE dapat melihat Purchase Order dan memproses pembayaran jika status serta izin pembayaran tersedia. FINANCE tidak dapat mengedit, melakukan approval, atau menghapus PO."
                : `PO masih dapat diedit.${canDelete ? " Sebagai Admin Pusat, PO juga dapat dihapus." : " Penghapusan PO hanya dapat dilakukan oleh Admin Pusat."} Setelah di-approve, data PO tidak dapat diubah atau dihapus. Pastikan seluruh data PO sudah benar sebelum menekan tombol Approve.`}
            </p>

          </div>

        </div>

      </div>
    )}

    {/* =====================================================
        PAYMENT METHOD INFO
    ===================================================== */}

    {purchasePaymentMethod && (
      <div className="mb-6 overflow-hidden rounded-[24px] border border-[var(--erp-tone-473853)] bg-[white] dark:bg-[var(--erp-tone-141117)] shadow-sm">

        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">

          <div className="flex items-center gap-4">

            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-eae7ec)] dark:bg-[var(--erp-tone-271e2e)] text-[#794571] dark:text-[#5FA18E]">
              <CreditCard
                size={21}
              />
            </div>

            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#794571] dark:text-[#5FA18E]">
                Metode Pembayaran
              </p>

              <p className="mt-1 text-lg font-black text-[#281D30] dark:text-[#EDEBEF]">
                {purchasePaymentMethod}
              </p>
            </div>

          </div>

          {isTempoPurchase &&
            hasPayable && (
              <div className="rounded-2xl bg-[var(--erp-panel-tone-f9f8f9)] dark:bg-[var(--erp-tone-18141b)] px-5 py-3 sm:text-right">

                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                  Status Hutang
                </p>

                <p
                  className={`mt-1 text-sm font-black ${
                    isTempoPaid
                      ? "text-emerald-300"
                      : "text-orange-300"
                  }`}
                >
                  {isTempoPaid
                    ? "LUNAS"
                    : payableStatus ||
                      "OUTSTANDING"}
                </p>

              </div>
            )}

        </div>

      </div>
    )}

    {/* =====================================================
        TEMPO PAYABLE SUMMARY
    ===================================================== */}

    {isTempoPurchase &&
      hasPayable && (
        <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">

          <PayableCard
            label="Nilai Hutang"
            value={payableAmount}
            icon={
              <Wallet
                size={21}
              />
            }
            tone="blue"
          />

          <PayableCard
            label="Sudah Dibayar"
            value={
              payablePaidAmount
            }
            icon={
              <CheckCircle2
                size={21}
              />
            }
            tone="green"
          />

          <PayableCard
            label="Outstanding"
            value={
              payableOutstanding
            }
            icon={
              hasOutstanding ? (
                <AlertCircle
                  size={21}
                />
              ) : (
                <CheckCircle2
                  size={21}
                />
              )
            }
            tone={
              hasOutstanding
                ? "orange"
                : "green"
            }
          />

        </div>
      )}

    {/* =====================================================
        TEMPO PAID INFO
    ===================================================== */}

    {isTempoPaid && (
      <div className="mb-6 overflow-hidden rounded-[24px] border border-emerald-800/60 bg-gradient-to-r from-emerald-50 to-white dark:to-[var(--erp-tone-141117)]">

        <div className="flex items-start gap-4 p-5">

          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-900/50 text-emerald-300">
            <CheckCircle2
              size={21}
            />
          </div>

          <div>
            <p className="font-bold text-emerald-100">
              Purchase Payable sudah LUNAS
            </p>

            <p className="mt-1 text-sm leading-6 text-emerald-300">
              Seluruh hutang Purchase ini sudah
              dibayar. Tidak ada outstanding yang
              tersisa.
            </p>
          </div>

        </div>

      </div>
    )}

    {/* =====================================================
        SUMMARY CARDS
    ===================================================== */}

    <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

      <SummaryCard
        label="Supplier"
        value={supplier}
        subtitle="Vendor Purchase"
        icon={
          <Truck size={21} />
        }
        tone="green"
      />

      <SummaryCard
        label="Jumlah Item"
        value={formatRupiah(
          totalItem
        )}
        subtitle="Jenis barang"
        icon={
          <ReceiptText
            size={21}
          />
        }
        tone="blue"
      />

      <SummaryCard
        label="Total Qty"
        value={formatRupiah(
          totalQty
        )}
        subtitle="Total kuantitas"
        icon={
          <PackageCheck
            size={21}
          />
        }
        tone="orange"
      />

      <SummaryCard
        label="Nilai Purchase"
        value={`Rp ${formatRupiah(
          totalNilai
        )}`}
        subtitle="Grand total"
        icon={
          <CreditCard
            size={21}
          />
        }
        tone="purple"
        emphasis
      />

    </div>

    {/* =====================================================
        STATUS TIMELINE
    ===================================================== */}

    <div className="mb-6 overflow-hidden rounded-[28px] border border-[var(--erp-tone-dcd8e0)] dark:border-[var(--erp-tone-3a2e43)] bg-[white] dark:bg-[var(--erp-tone-141117)] shadow-[0_12px_40px_rgba(24,53,45,0.05)]">

      <div className="border-b border-[var(--erp-tone-e2dfe5)] dark:border-[var(--erp-tone-302836)] px-5 py-5 md:px-7">

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">

          <div>
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-[#5FA18E]" />

              <h2 className="text-lg font-black text-[#281D30] dark:text-[#EDEBEF]">
                Status Purchase Order
              </h2>
            </div>

            <p className="mt-1 text-sm text-gray-400">
              Progress perjalanan Purchase Order
            </p>
          </div>

          <span
            className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold ${getStatusClass(
              purchase.status
            )}`}
          >
            <CurrentStatusIcon
              size={13}
            />
            {purchase.status}
          </span>

        </div>

      </div>

      <div className="overflow-x-auto p-6 md:p-8">

        <div className="flex min-w-[650px] items-start">

          {[
            {
              name: "DRAFT",
              label: "Draft",
            },
            {
              name: "APPROVED",
              label: "Approved",
            },
            {
              name: "RECEIVED",
              label: "Received",
            },
            {
              name: "COMPLETED",
              label: "Completed",
            },
          ].map(
            (
              step,
              index
            ) => {

              const active =
                index <=
                currentStatusIndex;

              const completed =
                index <
                currentStatusIndex;

              const isLast =
                index === 3;

              return (
                <div
                  key={
                    step.name
                  }
                  className="relative flex flex-1 flex-col items-center"
                >

                  <div className="flex w-full items-center">

                    <div
                      className={`h-[3px] flex-1 ${
                        index === 0
                          ? "bg-transparent"
                          : active
                          ? "bg-[#5FA18E]"
                          : "bg-[var(--erp-panel-tone-eeecf0)] dark:bg-[var(--erp-tone-201b24)]"
                      }`}
                    />

                    <div
                      className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-4 border-white text-sm font-bold shadow-md ${
                        active
                          ? "bg-[#5FA18E] text-white shadow-[#5FA18E]/20"
                          : "bg-[var(--erp-panel-tone-eeecf0)] dark:bg-[var(--erp-tone-201b24)] text-gray-400 shadow-none"
                      }`}
                    >
                      {active ? (
                        <Check
                          size={20}
                          strokeWidth={
                            2.8
                          }
                        />
                      ) : (
                        index + 1
                      )}
                    </div>

                    <div
                      className={`h-[3px] flex-1 ${
                        isLast
                          ? "bg-transparent"
                          : completed
                          ? "bg-[#5FA18E]"
                          : "bg-[var(--erp-panel-tone-eeecf0)] dark:bg-[var(--erp-tone-201b24)]"
                      }`}
                    />

                  </div>

                  <div className="mt-4 text-center">

                    <p
                      className={`text-sm font-bold ${
                        active
                          ? "text-[#281D30] dark:text-[#EDEBEF]"
                          : "text-gray-400"
                      }`}
                    >
                      {step.label}
                    </p>

                    <p
                      className={`mt-1 text-[10px] font-medium uppercase tracking-wider ${
                        active
                          ? "text-[#794571] dark:text-[#5FA18E]"
                          : "text-gray-600 dark:text-gray-300"
                      }`}
                    >
                      {step.name}
                    </p>

                  </div>

                </div>
              );
            }
          )}

        </div>

      </div>

    </div>

    {/* =====================================================
        INFORMATION
    ===================================================== */}

    <div className="mb-6 grid grid-cols-1 gap-5 lg:grid-cols-2">

      <InformationCard
        title="Informasi Purchase"
        icon={
          <FileText
            size={19}
          />
        }
      >

        <InfoRow
          label="No PO"
          value={
            purchase.number
          }
          strong
        />

        <InfoRow
          label="Tanggal"
          value={formatDate(
            purchase.purchaseDate
          )}
        />

        <InfoRow
          label="Status"
          value={
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${getStatusClass(
                purchase.status
              )}`}
            >
              <CurrentStatusIcon
                size={12}
              />
              {purchase.status}
            </span>
          }
        />

        <InfoRow
          label="Metode"
          value={
            purchase.paymentMethod ||
            "-"
          }
          strong
        />

        <InfoRow
          label="Total"
          value={`Rp ${formatRupiah(
            purchase.total
          )}`}
          strong
          highlight
        />

        <InfoRow
          label="Keterangan"
          value={
            purchase.remarks ||
            "-"
          }
        />

      </InformationCard>

      <InformationCard
        title="Informasi Supplier"
        icon={
          <Truck
            size={19}
          />
        }
      >

        <InfoRow
          label="Nama"
          value={
            purchase.supplier
              ?.name ||
            "-"
          }
          strong
        />

        <InfoRow
          label="PIC"
          value={
            purchase.supplier
              ?.contactPerson ||
            "-"
          }
        />

        <InfoRow
          label="Telepon"
          value={
            purchase.supplier
              ?.phone ||
            "-"
          }
        />

        <InfoRow
          label="Email"
          value={
            purchase.supplier
              ?.email ||
            "-"
          }
          breakWord
        />

        <InfoRow
          label="Alamat"
          value={
            purchase.supplier
              ?.address ||
            "-"
          }
        />

      </InformationCard>

    </div>

    {/* =====================================================
        DETAIL BARANG
    ===================================================== */}

    <div className="mb-6 overflow-hidden rounded-[28px] border border-[var(--erp-tone-dcd8e0)] dark:border-[var(--erp-tone-3a2e43)] bg-[white] dark:bg-[var(--erp-tone-141117)] shadow-[0_12px_40px_rgba(24,53,45,0.05)]">

      <div className="relative overflow-hidden border-b border-[var(--erp-tone-e2dfe5)] dark:border-[var(--erp-tone-302836)] bg-gradient-to-r from-[var(--erp-tone-efedf0)] via-white to-[var(--erp-tone-e3e0e6)] dark:from-[var(--erp-tone-141117)] dark:via-[var(--erp-tone-201b24)] dark:to-[var(--erp-tone-201b24)] px-5 py-6 md:px-7">

        <div className="absolute -right-20 -top-20 h-48 w-48 rounded-full bg-[#5FA18E]/6 blur-3xl" />

        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

          <div className="flex items-center gap-4">

            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-eae7ec)] dark:bg-[var(--erp-tone-271e2e)] text-[#794571] dark:text-[#5FA18E]">
              <PackageCheck
                size={22}
              />
            </div>

            <div>
              <h2 className="text-lg font-black text-[#281D30] dark:text-[#EDEBEF]">
                Detail Barang Purchase
              </h2>

              <p className="mt-1 text-sm text-gray-400">
                Daftar barang yang terdapat dalam
                Purchase Order
              </p>
            </div>

          </div>

          <div className="flex flex-wrap items-center gap-3">


            <div className="rounded-2xl border border-[var(--erp-tone-dcd8e0)] dark:border-[var(--erp-tone-3a2e43)] bg-[white] dark:bg-[var(--erp-tone-141117)] px-5 py-3 shadow-sm">

              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                Total Nilai Barang
              </p>

              <p className="mt-1 text-lg font-black text-[#281D30] dark:text-[#EDEBEF]">
                Rp{" "}
                {formatRupiah(
                  totalNilai
                )}
              </p>

            </div>

          </div>

        </div>

      </div>


      <div className="overflow-x-auto">

        <table className="min-w-[1250px] w-full text-sm">

          <thead className="bg-[var(--erp-panel-tone-f9f8f9)] dark:bg-[var(--erp-tone-18141b)]">

            <tr className="border-b border-[var(--erp-tone-e9e7ea)]">

              <th className="w-16 px-5 py-4 text-center text-[11px] font-black uppercase tracking-wider text-[#786375] dark:text-[#6F556B]">
                No
              </th>

              <th className="px-5 py-4 text-left text-[11px] font-black uppercase tracking-wider text-[#786375] dark:text-[#6F556B]">
                Nama Barang
              </th>

              <th className="px-5 py-4 text-left text-[11px] font-black uppercase tracking-wider text-[#786375] dark:text-[#6F556B]">
                Kode
              </th>

              <th className="px-5 py-4 text-center text-[11px] font-black uppercase tracking-wider text-[#786375] dark:text-[#6F556B]">
                Satuan
              </th>

              <th className="px-5 py-4 text-right text-[11px] font-black uppercase tracking-wider text-[#786375] dark:text-[#6F556B]">
                Qty
              </th>

              <th className="px-5 py-4 text-right text-[11px] font-black uppercase tracking-wider text-[#786375] dark:text-[#6F556B]">
                Harga Purchase
              </th>

              <th className="px-5 py-4 text-right text-[11px] font-black uppercase tracking-wider text-[#786375] dark:text-[#6F556B]">
                Subtotal
              </th>

            </tr>

          </thead>

          <tbody>

            {purchase.items?.map(
              (
                item: any,
                index: number
              ) => {

                const qty =
                  Number(
                    item.qty || 0
                  );

                const price =
                  Number(
                    item.price || 0
                  );

                const subtotal =
                  qty * price;

                const itemName =
                  item.barang
                    ?.name ||
                  item.name ||
                  "-";

                const itemCode =
                  item.barang
                    ?.code ||
                  item.code ||
                  "-";

                const itemUnit =
                  item.barang
                    ?.unit ||
                  item.unit ||
                  "-";

                const itemKey =
                  Number(
                    item?.id ??
                      item?.barangId ??
                      0
                  );

                const priceInfo =
                  getPriceChangeInfo(
                    item
                  );

                const priceLoading =
                  !!loadingPriceMap[
                    itemKey
                  ];

                return (
                  <Fragment key={item.id ?? `${itemCode}-${index}`}>
                  <tr
                    className={`group border-b transition ${
                      priceInfo.changed
                        ? priceInfo.direction ===
                          "UP"
                          ? "border-red-100 bg-red-950/35/30 hover:bg-red-950/35/55"
                          : "border-emerald-100 bg-emerald-950/35/25 hover:bg-emerald-950/35/45"
                        : "border-[var(--erp-tone-e7e4e9)] dark:border-[var(--erp-tone-2d2632)] hover:bg-[#FBFBFB] dark:hover:bg-[var(--erp-tone-201b24)]"
                    }`}
                  >

                    <td className="px-5 py-5 text-center align-middle">

                      <span
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold ${
                          priceInfo.changed
                            ? priceInfo.direction ===
                              "UP"
                              ? "bg-red-100 text-red-300"
                              : "bg-emerald-900/50 text-emerald-300"
                            : "bg-[var(--erp-panel-tone-f5f4f5)] dark:bg-[var(--erp-panel-tone-f5f4f5)] text-gray-400"
                        }`}
                      >
                        {index +
                          1}
                      </span>

                    </td>

                    <td className="min-w-[280px] px-5 py-5 align-middle">

                      <div className="flex items-center gap-3">

                        <div
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition ${
                            priceInfo.changed
                              ? priceInfo.direction ===
                                "UP"
                                ? "border-red-800/60 bg-red-100 text-red-300 group-hover:bg-red-200"
                                : "border-emerald-800/60 bg-emerald-900/50 text-emerald-300 group-hover:bg-emerald-200"
                              : "border-[var(--erp-tone-dcd8e0)] dark:border-[var(--erp-tone-3a2e43)] bg-[var(--erp-panel-tone-f4f3f5)] dark:bg-[var(--erp-panel-tone-f4f3f5)] text-[#794571] dark:text-[#5FA18E] group-hover:bg-[var(--erp-panel-tone-eae7ec)] dark:bg-[var(--erp-tone-271e2e)]"
                          }`}
                        >
                          <PackageCheck
                            size={19}
                          />
                        </div>

                        <div className="min-w-0">

                          <div className="flex flex-wrap items-center gap-2">

                            <p className="font-bold leading-5 text-[#281D30] dark:text-[#EDEBEF]">
                              {itemName}
                            </p>

                            {priceLoading && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--erp-tone-dcd8e0)] dark:border-[var(--erp-tone-3a2e43)] bg-[white] dark:bg-[var(--erp-tone-141117)] px-2 py-0.5 text-[9px] font-bold text-gray-400">
                                <Loader2
                                  size={10}
                                  className="animate-spin"
                                />
                                Cek harga
                              </span>
                            )}

                            {!priceLoading &&
                              priceInfo.changed &&
                              priceInfo.direction ===
                                "UP" && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-red-800/60 bg-red-100 px-2 py-0.5 text-[9px] font-black uppercase tracking-wide text-red-300">
                                  <ArrowUp
                                    size={10}
                                    strokeWidth={
                                      3
                                    }
                                  />
                                  Harga Naik
                                </span>
                              )}

                            {!priceLoading &&
                              priceInfo.changed &&
                              priceInfo.direction ===
                                "DOWN" && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-800/60 bg-emerald-900/50 px-2 py-0.5 text-[9px] font-black uppercase tracking-wide text-emerald-300">
                                  <ArrowDown
                                    size={10}
                                    strokeWidth={
                                      3
                                    }
                                  />
                                  Harga Turun
                                </span>
                              )}

                          </div>

                          <p className="mt-1 text-[11px] font-medium text-gray-400">
                            Barang Purchase
                          </p>

                        </div>

                      </div>

                    </td>

                    <td className="px-5 py-5 align-middle">

                      <span className="inline-flex rounded-lg border border-[var(--erp-tone-362f3c)] bg-[var(--erp-panel-tone-f9f8f9)] dark:bg-[var(--erp-tone-18141b)] px-3 py-1.5 font-mono text-xs font-bold text-gray-600 dark:text-gray-300">
                        {itemCode}
                      </span>

                    </td>

                    <td className="px-5 py-5 text-center align-middle">

                      <span className="inline-flex rounded-lg bg-[var(--erp-panel-tone-eeecf0)] dark:bg-[var(--erp-tone-201b24)] px-3 py-1.5 text-xs font-bold text-gray-600 dark:text-gray-300">
                        {itemUnit}
                      </span>

                    </td>

                    <td className="px-5 py-5 text-right align-middle">

                      <div className="inline-flex flex-col items-end">

                        <span className="text-base font-black text-[#281D30] dark:text-[#EDEBEF]">
                          {formatRupiah(
                            qty
                          )}
                        </span>

                        <span className="mt-0.5 text-[11px] text-gray-400">
                          {itemUnit}
                        </span>

                      </div>

                    </td>

                    <td className="px-5 py-5 text-right align-middle">

                      <div className="flex flex-col items-end">

                        <div className="flex items-center gap-2">

                          <span className="text-base font-black text-[#281D30] dark:text-[#EDEBEF]">
                            Rp{" "}
                            {formatRupiah(
                              price
                            )}
                          </span>

                          {priceInfo.changed && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[9px] font-black ${
                                priceInfo.direction ===
                                "UP"
                                  ? "bg-red-100 text-red-300"
                                  : "bg-emerald-900/50 text-emerald-300"
                              }`}
                            >
                              {priceInfo.direction ===
                              "UP" ? (
                                <ArrowUp
                                  size={10}
                                  strokeWidth={
                                    3
                                  }
                                />
                              ) : (
                                <ArrowDown
                                  size={10}
                                  strokeWidth={
                                    3
                                  }
                                />
                              )}

                              {priceInfo.direction ===
                              "UP"
                                ? "NAIK"
                                : "TURUN"}

                              <span>
                                {formatPercent(
                                  priceInfo.persen
                                )}
                              </span>
                            </span>
                          )}

                        </div>

                        <span className="mt-1 text-[11px] text-gray-400">
                          per {itemUnit}
                        </span>


                      </div>

                    </td>

                    <td className="px-5 py-5 text-right align-middle">

                      <div className="inline-flex flex-col items-end">

                        <span className="text-base font-black text-[#281D30] dark:text-[#EDEBEF]">
                          Rp{" "}
                          {formatRupiah(
                            subtotal
                          )}
                        </span>

                        <span className="mt-1 text-[11px] text-gray-400">
                          {formatRupiah(
                            qty
                          )}{" "}
                          × Rp{" "}
                          {formatRupiah(
                            price
                          )}
                        </span>

                      </div>

                    </td>

                  </tr>

                  {priceInfo.changed && (
                    <tr
                      key={`price-change-${item.id ?? itemCode}-${index}`}
                      className={`border-b ${
                        priceInfo.direction === "UP"
                          ? "border-red-200/70 bg-red-50/70 dark:border-red-900/50 dark:bg-red-950/20"
                          : "border-emerald-200/70 bg-emerald-50/70 dark:border-emerald-900/50 dark:bg-emerald-950/20"
                      }`}
                    >
                      <td className="p-0" />
                      <td colSpan={6} className="px-4 py-2 align-middle">
                        <div className="mb-1">
                          <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[9px] font-black uppercase ${
                            priceInfo.direction === "UP"
                              ? "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
                              : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                          }`}>
                            <Info size={11} />
                            Harga {priceInfo.direction === "UP" ? "Naik" : "Turun"}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] leading-4">
                          <span className="inline-flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
                            <span>Harga terakhir</span>
                            <strong className="font-extrabold text-[#281D30] dark:text-[#EDEBEF]">
                              Rp {formatRupiah(priceInfo.hargaLama)}
                            </strong>
                          </span>
                          <span className="text-gray-400" aria-hidden="true">→</span>
                          <span className="inline-flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
                            <span>Harga PO</span>
                            <strong className="font-extrabold text-[#281D30] dark:text-[#EDEBEF]">
                              Rp {formatRupiah(priceInfo.hargaBaru)}
                            </strong>
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="text-gray-500 dark:text-gray-400">Selisih</span>
                            <strong className={`font-extrabold ${
                              priceInfo.direction === "UP"
                                ? "text-red-700 dark:text-red-300"
                                : "text-emerald-700 dark:text-emerald-300"
                            }`}>
                              {formatSignedRupiah(priceInfo.difference)}
                            </strong>
                          </span>
                          <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-black ${
                            priceInfo.direction === "UP"
                              ? "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
                              : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                          }`}>
                            {formatPercent(priceInfo.persen)}
                          </span>
                          {priceInfo.supplier && (
                            <span className="inline-flex min-w-0 items-center gap-1.5 text-gray-500 dark:text-gray-400">
                              <span>Supplier terakhir:</span>
                              <strong className="max-w-[240px] truncate font-bold text-[#794571] dark:text-[#5FA18E]">
                                {priceInfo.supplier}
                              </strong>
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                  </Fragment>
                );
              }
            )}

            {(!purchase.items ||
              purchase.items
                .length ===
                0) && (
              <tr>
                <td
                  colSpan={7}
                  className="px-5 py-16 text-center"
                >
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-eeecf0)] dark:bg-[var(--erp-tone-201b24)] text-gray-400">
                    <PackageCheck
                      size={25}
                    />
                  </div>

                  <p className="mt-4 font-bold text-gray-600 dark:text-gray-300">
                    Tidak ada item Purchase
                  </p>

                  <p className="mt-1 text-sm text-gray-400">
                    Belum terdapat barang pada
                    Purchase Order ini.
                  </p>
                </td>
              </tr>
            )}

          </tbody>

          <tfoot>

            <tr className="border-t-2 border-[var(--erp-tone-dcd8e0)] dark:border-[var(--erp-tone-3a2e43)] bg-[var(--erp-panel-tone-eeecf0)] dark:bg-[var(--erp-tone-201b24)]">

              <td
                colSpan={4}
                className="px-5 py-5 text-right text-xs font-black uppercase tracking-wider text-[#786375] dark:text-[#6F556B]"
              >
                Total
              </td>

              <td className="px-5 py-5 text-right">

                <span className="text-base font-black text-[#281D30] dark:text-[#EDEBEF]">
                  {formatRupiah(
                    totalQty
                  )}
                </span>

                <p className="mt-1 text-[11px] text-gray-400">
                  Total Qty
                </p>

              </td>

              <td className="px-5 py-5 text-right text-sm font-semibold text-gray-400">
                —
              </td>

              <td className="px-5 py-5 text-right">

                <span className="text-lg font-black text-[#281D30] dark:text-[#EDEBEF]">
                  Rp{" "}
                  {formatRupiah(
                    totalNilai
                  )}
                </span>

                <p className="mt-1 text-[11px] text-gray-400">
                  Total Purchase
                </p>

              </td>

            </tr>

          </tfoot>

        </table>

      </div>

    </div>

    {/* =====================================================
        PURCHASE COMMENTS
    ===================================================== */}

    <div className="mb-6">
      <PurchaseComments
        purchaseId={
          purchase.id
        }
        source="PUSAT"
      />
    </div>

    {/* =====================================================
        BOTTOM ACTION
    ===================================================== */}

    <div className="mb-8 overflow-hidden rounded-[24px] border border-[var(--erp-tone-dcd8e0)] dark:border-[var(--erp-tone-3a2e43)] bg-[white] dark:bg-[var(--erp-tone-141117)] p-4 shadow-[0_12px_40px_rgba(24,53,45,0.05)]">

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

        <div className="flex items-center gap-3">

          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-eae7ec)] dark:bg-[var(--erp-tone-271e2e)] text-[#794571] dark:text-[#5FA18E]">
            <ShieldCheck
              size={19}
            />
          </div>

          <div>
            <p className="text-sm font-bold text-[#281D30] dark:text-[#EDEBEF]">
              {purchase.status ===
              "COMPLETED"
                ? "Purchase Order selesai diproses"
                : "Purchase Order"}
            </p>

            <p className="text-xs text-gray-400">
              {purchase.number}
            </p>
          </div>

        </div>



      </div>

    </div>

  </div>

  {/* =====================================================
      APPROVE PURCHASE MODAL
  ===================================================== */}

  {showApproveModal && purchase && (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !approving) {
          setShowApproveModal(false);
        }
      }}
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-[30px] border border-[var(--erp-tone-dcd8e0)] dark:border-[var(--erp-tone-3a2e43)] bg-[white] dark:bg-[var(--erp-tone-141117)] shadow-[0_30px_100px_rgba(8,32,25,0.30)]">
        <div className="relative overflow-hidden bg-gradient-to-br from-[var(--erp-tone-2a1f33)] via-[var(--erp-tone-362841)] to-[var(--erp-tone-1e1624)] px-6 pb-7 pt-6 text-white">
          <div className="absolute -right-16 -top-20 h-52 w-52 rounded-full bg-emerald-300/10 blur-3xl" />
          <div className="absolute -bottom-20 left-1/3 h-40 w-40 rounded-full bg-[white] dark:bg-[var(--erp-tone-141117)]/5 blur-3xl" />

          <div className="relative flex items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[white] dark:bg-[var(--erp-tone-141117)]/10 ring-1 ring-white/15 shadow-inner">
                <ShieldCheck size={27} />
              </div>

              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-100/60">
                  Purchase Order
                </p>
                <h2 className="mt-1 text-xl font-black tracking-tight">
                  Konfirmasi Approval
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowApproveModal(false)}
              disabled={approving}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[white] dark:bg-[var(--erp-tone-141117)]/10 text-white/60 transition hover:bg-[white] dark:bg-[var(--erp-tone-141117)]/15 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="px-6 py-6">
          <div className="rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-[var(--erp-panel-tone-f9f8f9)] dark:bg-[var(--erp-tone-18141b)] p-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  Nomor PO
                </p>
                <p className="mt-1 text-sm font-black text-[#281D30] dark:text-[#EDEBEF]">
                  {purchase.number}
                </p>
              </div>

              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-eae7ec)] dark:bg-[var(--erp-tone-271e2e)] text-[#6F4368] dark:text-[#9AC8B7]">
                <CheckCircle2 size={19} />
              </div>
            </div>
          </div>

          <div className="mt-5">
            <p className="text-sm font-bold text-[#281D30] dark:text-[#EDEBEF]">
              Anda yakin ingin approve Purchase Order ini?
            </p>

            <p className="mt-2 text-sm leading-6 text-gray-400">
              Setelah disetujui, PO akan berubah menjadi{" "}
              <span className="font-bold text-[#6F4368] dark:text-[#9AC8B7]">
                APPROVED
              </span>{" "}
              dan tidak dapat diedit atau dihapus lagi.
            </p>
          </div>

          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-800/60/80 bg-amber-950/35/70 p-4">
            <Info
              size={17}
              className="mt-0.5 shrink-0 text-amber-600"
            />
            <p className="text-xs leading-5 text-amber-800">
              Pastikan supplier, item, qty, harga, dan metode pembayaran
              sudah benar sebelum melanjutkan approval.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setShowApproveModal(false)}
              disabled={approving}
              className="rounded-2xl border border-[var(--erp-tone-dedbe1)] bg-[white] dark:bg-[var(--erp-tone-141117)] px-4 py-3 text-sm font-bold text-gray-600 dark:text-gray-300 transition hover:bg-[var(--erp-panel-tone-f8f7f8)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Batal
            </button>

            <button
              type="button"
              onClick={approvePurchase}
              disabled={approving}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-br from-[var(--erp-tone-4c385c)] via-[var(--erp-tone-2a1f33)] to-[var(--erp-tone-1e1624)] px-4 py-3 text-sm font-black text-white shadow-[0_10px_24px_rgba(24,53,45,0.20)] transition hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(24,53,45,0.26)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {approving ? (
                <Loader2
                  size={17}
                  className="animate-spin"
                />
              ) : (
                <ShieldCheck size={17} />
              )}
              {approving
                ? "Memproses..."
                : "Ya, Approve PO"}
            </button>
          </div>
        </div>
      </div>
    </div>
  )}

  {/* =====================================================
      PAYMENT MODAL
  ===================================================== */}

  {showPaymentModal && (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[var(--erp-tone-1b1421)]/65 p-3 backdrop-blur-md sm:p-5">

      <div className="relative flex max-h-[94vh] w-full max-w-xl flex-col overflow-hidden rounded-[30px] border border-[var(--erp-tone-dcd8e0)] dark:border-[var(--erp-tone-3a2e43)] bg-[white] dark:bg-[var(--erp-tone-141117)] shadow-[0_30px_100px_rgba(0,0,0,0.25)]">

        <div className="relative overflow-hidden bg-gradient-to-br from-[var(--erp-tone-4c385c)] via-[var(--erp-tone-392a44)] to-[var(--erp-tone-281d30)] dark:from-[var(--erp-tone-2b2033)] dark:via-[var(--erp-tone-261c2d)] dark:to-[var(--erp-tone-1b1421)] px-6 py-6 text-white">

          <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[#5FA18E]/30 blur-3xl" />

          <div className="absolute -bottom-24 left-1/3 h-48 w-48 rounded-full bg-[white] dark:bg-[var(--erp-tone-141117)]/5 blur-3xl" />

          <div className="relative flex items-start justify-between gap-4">

            <div className="flex min-w-0 items-center gap-4">

              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[white] dark:bg-[var(--erp-tone-141117)]/10 ring-1 ring-white/15">
                <CreditCard
                  size={22}
                />
              </div>

              <div className="min-w-0">

                <div className="flex flex-wrap items-center gap-2">

                  <h2 className="text-lg font-black sm:text-xl">
                    {paymentModalTitle}
                  </h2>

                  {isSettlementModal && (
                    <span className="rounded-full bg-orange-400/15 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-orange-200 ring-1 ring-orange-300/20">
                      Settlement
                    </span>
                  )}

                  {isInitialTempoModal && (
                    <span className="rounded-full bg-blue-400/15 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-blue-200 ring-1 ring-blue-300/20">
                      TEMPO
                    </span>
                  )}

                </div>

                <p className="mt-1 truncate text-sm text-white/60">
                  {purchase.number}
                </p>

              </div>

            </div>

            <button
              type="button"
              onClick={
                closePaymentModal
              }
              disabled={
                processingPayment
              }
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[white] dark:bg-[var(--erp-tone-141117)]/10 text-white/70 transition hover:bg-[white] dark:bg-[var(--erp-tone-141117)]/15 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <X size={19} />
            </button>

          </div>

          <div className="relative mt-6 grid grid-cols-2 gap-3">

            <div className="rounded-2xl border border-white/10 bg-[white] dark:bg-[var(--erp-tone-141117)]/8 px-4 py-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/45">
                Metode
              </p>

              <p className="mt-1 text-sm font-black">
                {paymentMethod ||
                  "-"}
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[white] dark:bg-[var(--erp-tone-141117)]/8 px-4 py-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/45">
                Nilai
              </p>

              <p className="mt-1 truncate text-sm font-black">
                Rp{" "}
                {formatRupiah(
                  paymentAmount
                )}
              </p>
            </div>

          </div>

        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-[var(--erp-panel-tone-f9f8f9)] dark:bg-[var(--erp-tone-18141b)] p-5 sm:p-6">

          <div className="space-y-5">

            {isSettlementModal && (
              <div className="overflow-hidden rounded-[22px] border border-orange-800/60 bg-[white] dark:bg-[var(--erp-tone-141117)] shadow-sm">

                <div className="flex items-center gap-3 border-b border-orange-100 bg-orange-950/35 px-5 py-4">

                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-900/50 text-orange-300">
                    <AlertCircle
                      size={18}
                    />
                  </div>

                  <div>
                    <p className="text-sm font-black text-orange-100">
                      Sisa Hutang Purchase
                    </p>

                    <p className="text-xs text-orange-300">
                      Masukkan nilai pelunasan
                    </p>
                  </div>

                </div>

                <div className="grid grid-cols-2 gap-4 p-5">

                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                      Total Hutang
                    </p>

                    <p className="mt-1 text-base font-black text-[#281D30] dark:text-[#EDEBEF]">
                      Rp{" "}
                      {formatRupiah(
                        payableAmount
                      )}
                    </p>
                  </div>

                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                      Sudah Dibayar
                    </p>

                    <p className="mt-1 text-base font-black text-emerald-300">
                      Rp{" "}
                      {formatRupiah(
                        payablePaidAmount
                      )}
                    </p>
                  </div>

                </div>

                <div className="border-t border-[var(--erp-tone-e2dfe5)] dark:border-[var(--erp-tone-302836)] bg-[var(--erp-panel-tone-f9f8f9)] dark:bg-[var(--erp-tone-18141b)] px-5 py-4">

                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                    Outstanding
                  </p>

                  <p className="mt-1 text-2xl font-black text-orange-300">
                    Rp{" "}
                    {formatRupiah(
                      payableOutstanding
                    )}
                  </p>

                </div>

              </div>
            )}

            {isInitialTempoModal && (
              <div className="rounded-[22px] border border-blue-800/60 bg-gradient-to-r from-blue-50 to-white dark:to-[var(--erp-tone-141117)] p-5">

                <div className="flex items-start gap-3">

                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-300">
                    <Wallet
                      size={19}
                    />
                  </div>

                  <div>

                    <p className="font-black text-blue-100">
                      Pembuatan Purchase Payable
                    </p>

                    <p className="mt-1 text-sm leading-6 text-blue-300">
                      Purchase ini menggunakan
                      metode TEMPO. Proses ini
                      hanya membuat catatan hutang
                      kepada supplier. Tidak ada
                      pengeluaran Petty Cash.
                    </p>

                  </div>

                </div>

              </div>
            )}

            {!isSettlementModal && (
              <div className="rounded-[22px] border border-[var(--erp-tone-dcd8e0)] dark:border-[var(--erp-tone-3a2e43)] bg-[white] dark:bg-[var(--erp-tone-141117)] p-5 shadow-sm">

                <div className="flex items-center justify-between gap-4">

                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                      Total Purchase
                    </p>

                    <p className="mt-1 text-sm font-semibold text-gray-600 dark:text-gray-300">
                      Nilai transaksi
                    </p>
                  </div>

                  <p className="text-xl font-black text-[#281D30] dark:text-[#EDEBEF]">
                    Rp{" "}
                    {formatRupiah(
                      purchase.total
                    )}
                  </p>

                </div>

              </div>
            )}

            <PaymentField
              label={
                isSettlementModal
                  ? "Metode Pelunasan"
                  : "Metode Pembayaran"
              }
              icon={
                <CreditCard
                  size={16}
                />
              }
            >

              {isSettlementModal ? (
                <select
                  value={
                    paymentMethod
                  }
                  onChange={(
                    e
                  ) =>
                    setPaymentMethod(
                      e.target.value
                    )
                  }
                  disabled={
                    processingPayment
                  }
                  className="w-full appearance-none rounded-xl border border-orange-800/60 bg-orange-950/35 px-4 py-3 text-sm font-bold text-orange-800 outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-500/10 disabled:cursor-not-allowed disabled:bg-[var(--erp-panel-tone-eeecf0)] dark:bg-[var(--erp-tone-201b24)]"
                >

                  {settlementMethods.map(
                    (
                      method
                    ) => (
                      <option
                        key={
                          method
                        }
                        value={
                          method
                        }
                      >
                        {
                          method
                        }
                      </option>
                    )
                  )}

                </select>
              ) : (
                <div className="relative">

                  <select
                    value={
                      paymentMethod
                    }
                    disabled
                    className="w-full cursor-not-allowed appearance-none rounded-xl border border-emerald-800/60 bg-emerald-950/35 px-4 py-3 text-sm font-bold text-emerald-200 outline-none disabled:opacity-100"
                  >
                    <option
                      value={
                        paymentMethod
                      }
                    >
                      {
                        paymentMethod
                      }
                    </option>
                  </select>

                  <ShieldCheck
                    size={16}
                    className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-emerald-600"
                  />

                </div>
              )}

              <p className="mt-2 text-xs leading-5 text-gray-400">
                {isInitialTempoModal
                  ? "Metode TEMPO mengikuti Purchase Order dan digunakan untuk membuat hutang."
                  : isSettlementModal
                  ? "CASH/COD/CBD mengurangi Petty Cash, sedangkan TRANSFER tidak."
                  : "Metode pembayaran mengikuti Purchase Order dan tidak dapat diubah."}
              </p>

            </PaymentField>

            <PaymentField
              label={
                isSettlementModal
                  ? "Jumlah Pelunasan"
                  : "Jumlah Pembayaran"
              }
              icon={
                <Wallet
                  size={16}
                />
              }
            >

              <div className="relative">

                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-black text-gray-400">
                  Rp
                </span>

                <input
                  type="number"
                  min="0"
                  max={
                    isSettlementModal
                      ? payableOutstanding
                      : undefined
                  }
                  step="1"
                  value={
                    paymentAmount
                  }
                  onChange={(
                    e
                  ) =>
                    setPaymentAmount(
                      e.target.value
                    )
                  }
                  disabled={
                    processingPayment
                  }
                  className="w-full rounded-xl border border-[var(--erp-tone-d7d3db)] dark:border-[var(--erp-tone-3c3443)] bg-[white] dark:bg-[var(--erp-tone-141117)] py-3.5 pl-12 pr-4 text-base font-bold text-[#281D30] dark:text-[#EDEBEF] outline-none transition placeholder:text-gray-600 dark:text-gray-300 focus:border-[#5FA18E] focus:ring-4 focus:ring-[#5FA18E]/10 disabled:cursor-not-allowed disabled:bg-[var(--erp-panel-tone-eeecf0)] dark:bg-[var(--erp-tone-201b24)]"
                />

              </div>

              {isSettlementModal ? (
                <div className="mt-2 flex items-center justify-between text-xs">

                  <span className="text-gray-400">
                    Maksimal pembayaran
                  </span>

                  <button
                    type="button"
                    disabled={
                      processingPayment
                    }
                    onClick={() =>
                      setPaymentAmount(
                        String(
                          payableOutstanding
                        )
                      )
                    }
                    className="font-bold text-[#794571] dark:text-[#5FA18E] hover:text-[#87537E] disabled:opacity-50"
                  >
                    Rp{" "}
                    {formatRupiah(
                      payableOutstanding
                    )}
                  </button>

                </div>
              ) : (
                <p className="mt-2 text-xs text-gray-400">
                  Jumlah harus sama dengan total
                  Purchase.
                </p>
              )}

            </PaymentField>

            <PaymentField
              label="Tanggal Pembayaran"
              icon={
                <Clock3
                  size={16}
                />
              }
            >

              <input
                type="date"
                value={
                  paymentDate
                }
                onChange={(
                  e
                ) =>
                  setPaymentDate(
                    e.target.value
                  )
                }
                disabled={
                  processingPayment
                }
                className="w-full rounded-xl border border-[var(--erp-tone-d7d3db)] dark:border-[var(--erp-tone-3c3443)] bg-[white] dark:bg-[var(--erp-tone-141117)] px-4 py-3.5 text-sm font-semibold text-[#281D30] dark:text-[#EDEBEF] outline-none transition focus:border-[#5FA18E] focus:ring-4 focus:ring-[#5FA18E]/10 disabled:cursor-not-allowed disabled:bg-[var(--erp-panel-tone-eeecf0)] dark:bg-[var(--erp-tone-201b24)]"
              />

            </PaymentField>

            {paymentMethod ===
              "TRANSFER" && (
              <PaymentField
                label="Nomor Referensi Transfer"
                required
                icon={
                  <ReceiptText
                    size={16}
                  />
                }
              >

                <input
                  type="text"
                  value={
                    referenceNumber
                  }
                  onChange={(
                    e
                  ) =>
                    setReferenceNumber(
                      e.target.value
                    )
                  }
                  placeholder="Masukkan nomor referensi / bukti transfer"
                  disabled={
                    processingPayment
                  }
                  className="w-full rounded-xl border border-[var(--erp-tone-d7d3db)] dark:border-[var(--erp-tone-3c3443)] bg-[white] dark:bg-[var(--erp-tone-141117)] px-4 py-3.5 text-sm font-semibold text-[#281D30] dark:text-[#EDEBEF] outline-none transition placeholder:font-normal placeholder:text-gray-600 dark:text-gray-300 focus:border-[#5FA18E] focus:ring-4 focus:ring-[#5FA18E]/10 disabled:cursor-not-allowed disabled:bg-[var(--erp-panel-tone-eeecf0)] dark:bg-[var(--erp-tone-201b24)]"
                />

              </PaymentField>
            )}

            <PaymentField
              label="Keterangan"
              icon={
                <FileText
                  size={16}
                />
              }
            >

              <textarea
                value={
                  paymentRemarks
                }
                onChange={(
                  e
                ) =>
                  setPaymentRemarks(
                    e.target.value
                  )
                }
                rows={3}
                placeholder={
                  isSettlementModal
                    ? "Keterangan pelunasan (opsional)"
                    : "Keterangan pembayaran (opsional)"
                }
                disabled={
                  processingPayment
                }
                className="w-full resize-none rounded-xl border border-[var(--erp-tone-d7d3db)] dark:border-[var(--erp-tone-3c3443)] bg-[white] dark:bg-[var(--erp-tone-141117)] px-4 py-3.5 text-sm text-[#281D30] dark:text-[#EDEBEF] outline-none transition placeholder:text-gray-600 dark:text-gray-300 focus:border-[#5FA18E] focus:ring-4 focus:ring-[#5FA18E]/10 disabled:cursor-not-allowed disabled:bg-[var(--erp-panel-tone-eeecf0)] dark:bg-[var(--erp-tone-201b24)]"
              />

            </PaymentField>

            <div
              className={`rounded-[22px] border p-5 ${
                isInitialTempoModal
                  ? "border-blue-800/60 bg-blue-950/40"
                  : paymentIsTransfer
                  ? "border-purple-800/60 bg-purple-950/35"
                  : "border-emerald-800/60 bg-emerald-950/35"
              }`}
            >

              <div className="flex items-start gap-3">

                <Info
                  size={18}
                  className={
                    isInitialTempoModal
                      ? "mt-0.5 shrink-0 text-blue-600"
                      : paymentIsTransfer
                      ? "mt-0.5 shrink-0 text-purple-300"
                      : "mt-0.5 shrink-0 text-emerald-600"
                  }
                />

                <p
                  className={`text-sm leading-6 ${
                    isInitialTempoModal
                      ? "text-blue-200"
                      : paymentIsTransfer
                      ? "text-purple-200"
                      : "text-emerald-200"
                  }`}
                >
                  <strong>
                    {paymentMethod}:
                  </strong>{" "}
                  {paymentInfoText.replace(
                    `${paymentMethod}: `,
                    ""
                  )}
                </p>

              </div>

            </div>

          </div>

        </div>

        <div className="border-t border-[var(--erp-tone-dcd8e0)] dark:border-[var(--erp-tone-322a39)] bg-[white] dark:bg-[var(--erp-tone-141117)] p-4 sm:p-5">

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">

            <button
              type="button"
              onClick={
                closePaymentModal
              }
              disabled={
                processingPayment
              }
              className="inline-flex items-center justify-center rounded-xl border border-[var(--erp-tone-d7d3db)] dark:border-[var(--erp-tone-3c3443)] bg-[white] dark:bg-[var(--erp-tone-141117)] px-5 py-3 text-sm font-bold text-gray-700 dark:text-gray-200 transition hover:bg-[var(--erp-panel-tone-eeecf0)] dark:bg-[var(--erp-tone-201b24)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Batal
            </button>

            <button
              type="button"
              onClick={
                processPurchasePayment
              }
              disabled={
                processingPayment
              }
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5FA18E] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#5FA18E]/20 transition hover:bg-[var(--erp-tone-87537e)] disabled:cursor-not-allowed disabled:opacity-60"
            >

              {processingPayment ? (
                <>
                  <Loader2
                    size={17}
                    className="animate-spin"
                  />
                  Memproses...
                </>
              ) : (
                <>
                  <CreditCard
                    size={17}
                  />

                  {isInitialTempoModal
                    ? "Buat Hutang"
                    : isSettlementModal
                    ? "Proses Pelunasan"
                    : "Proses Payment"}
                </>
              )}

            </button>

          </div>

        </div>

      </div>

    </div>
  )}

</div>

);
}

/* =========================================================
SUMMARY CARD
========================================================= */

function SummaryCard({
label,
value,
subtitle,
icon,
tone,
emphasis = false,
}: {
label: string;
value: string;
subtitle: string;
icon: ReactNode;
tone:
| "green"
| "blue"
| "orange"
| "purple";
emphasis?: boolean;
}) {
const toneMap = {
green: {
box: "bg-[var(--erp-panel-tone-eae7ec)] dark:bg-[var(--erp-tone-271e2e)] text-[#794571] dark:text-[#5FA18E]",
dot: "bg-[#5FA18E]",
},
blue: {
box: "bg-blue-950/40 text-blue-600",
dot: "bg-blue-950/400",
},
orange: {
box: "bg-orange-950/35 text-orange-300",
dot: "bg-orange-950/350",
},
purple: {
box: "bg-purple-950/35 text-purple-300",
dot: "bg-purple-950/350",
},
};

const current =
toneMap[tone];

return (
<div className="group rounded-[24px] border border-[var(--erp-tone-dcd8e0)] dark:border-[var(--erp-tone-3a2e43)] bg-[white] dark:bg-[var(--erp-tone-141117)] p-5 shadow-[0_8px_30px_rgba(24,53,45,0.04)] transition hover:-translate-y-0.5 hover:shadow-[0_14px_38px_rgba(24,53,45,0.07)]">

  <div className="flex items-start justify-between gap-4">

    <div className="min-w-0">

      <div className="flex items-center gap-2">

        <span
          className={`h-2 w-2 rounded-full ${current.dot}`}
        />

        <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
          {label}
        </p>

      </div>

      <p
        className={`mt-3 truncate ${
          emphasis
            ? "text-xl"
            : "text-lg"
        } font-black text-[#281D30] dark:text-[#EDEBEF]`}
      >
        {value}
      </p>

      <p className="mt-1 text-xs text-gray-400">
        {subtitle}
      </p>

    </div>

    <div
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${current.box}`}
    >
      {icon}
    </div>

  </div>

</div>

);
}

/* =========================================================
PAYABLE CARD
========================================================= */

function PayableCard({
label,
value,
icon,
tone,
}: {
label: string;
value: number;
icon: ReactNode;
tone:
| "blue"
| "green"
| "orange";
}) {
const styles = {
blue: {
card: "border-blue-800/60 bg-gradient-to-br from-blue-50 to-white dark:to-[var(--erp-tone-141117)]",
label: "text-blue-600",
value: "text-blue-100",
icon: "bg-blue-100 text-blue-300",
},
green: {
card: "border-emerald-800/60 bg-gradient-to-br from-emerald-50 to-white dark:to-[var(--erp-tone-141117)]",
label: "text-emerald-600",
value: "text-emerald-100",
icon: "bg-emerald-900/50 text-emerald-300",
},
orange: {
card: "border-orange-800/60 bg-gradient-to-br from-orange-50 to-white dark:to-[var(--erp-tone-141117)]",
label: "text-orange-300",
value: "text-orange-100",
icon: "bg-orange-900/50 text-orange-300",
},
};

const current =
styles[tone];

return (
<div
className={`rounded-[24px] border p-5 shadow-sm ${current.card}`}
>

  <div className="flex items-center justify-between gap-4">

    <div>
      <p
        className={`text-[11px] font-bold uppercase tracking-wider ${current.label}`}
      >
        {label}
      </p>

      <p
        className={`mt-2 text-xl font-black ${current.value}`}
      >
        Rp{" "}
        {Number(
          value || 0
        ).toLocaleString(
          "id-ID"
        )}
      </p>

    </div>

    <div
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${current.icon}`}
    >
      {icon}
    </div>

  </div>

</div>

);
}

/* =========================================================
INFORMATION CARD
========================================================= */

function InformationCard({
title,
icon,
children,
}: {
title: string;
icon: ReactNode;
children: ReactNode;
}) {
return (
<div className="overflow-hidden rounded-[26px] border border-[var(--erp-tone-dcd8e0)] dark:border-[var(--erp-tone-3a2e43)] bg-[white] dark:bg-[var(--erp-tone-141117)] shadow-[0_10px_35px_rgba(24,53,45,0.04)]">

  <div className="flex items-center gap-3 border-b border-[var(--erp-tone-e2dfe5)] dark:border-[var(--erp-tone-302836)] bg-[var(--erp-panel-tone-efedf0)] dark:bg-[var(--erp-tone-161319)] px-5 py-5 md:px-6">

    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-eae7ec)] dark:bg-[var(--erp-tone-271e2e)] text-[#794571] dark:text-[#5FA18E]">
      {icon}
    </div>

    <div>
      <h2 className="text-base font-black text-[#281D30] dark:text-[#EDEBEF]">
        {title}
      </h2>

      <p className="mt-0.5 text-xs text-gray-400">
        Informasi terkait transaksi
      </p>
    </div>

  </div>

  <div className="divide-y divide-[#2D2632] px-5 md:px-6">
    {children}
  </div>

</div>

);
}

/* =========================================================
INFO ROW
========================================================= */

function InfoRow({
label,
value,
strong = false,
highlight = false,
breakWord = false,
}: {
label: string;
value: ReactNode;
strong?: boolean;
highlight?: boolean;
breakWord?: boolean;
}) {
return (
<div className="grid grid-cols-[105px_minmax(0,1fr)] gap-4 py-4 sm:grid-cols-[125px_minmax(0,1fr)]">

  <span className="text-xs font-bold uppercase tracking-wide text-gray-400">
    {label}
  </span>

  <span
    className={`min-w-0 text-sm ${
      strong
        ? "font-bold text-[#281D30] dark:text-[#EDEBEF]"
        : "text-gray-600 dark:text-gray-300"
    } ${
      highlight
        ? "text-base font-black text-[#794571] dark:text-[#5FA18E]"
        : ""
    } ${
      breakWord
        ? "break-all"
        : ""
    }`}
  >
    {value}
  </span>

</div>

);
}

/* =========================================================
PAYMENT FIELD
========================================================= */

function PaymentField({
label,
icon,
required = false,
children,
}: {
label: string;
icon?: ReactNode;
required?: boolean;
children: ReactNode;
}) {
return (
<div>

  <label className="mb-2.5 flex items-center gap-2 text-sm font-bold text-[#281D30] dark:text-[#EDEBEF]">

    {icon && (
      <span className="text-[#794571] dark:text-[#5FA18E]">
        {icon}
      </span>
    )}

    {label}

    {required && (
      <span className="text-red-500">
        *
      </span>
    )}

  </label>

  {children}

</div>

);
}

/* =========================================================
ICON HELPER
========================================================= */

function ShoppingCartIcon() {
return (
<svg
width="23"
height="23"
viewBox="0 0 24 24"
fill="none"
stroke="currentColor"
strokeWidth="2"
strokeLinecap="round"
strokeLinejoin="round"
aria-hidden="true"
>
<circle
cx="9"
cy="20"
r="1"
/>

  <circle
    cx="20"
    cy="20"
    r="1"
  />

  <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
</svg>

);
}

/* =========================================================
WHATSAPP ICON HELPER
========================================================= */

function WhatsAppIcon() {
return (
<svg
width="17"
height="17"
viewBox="0 0 24 24"
fill="none"
stroke="currentColor"
strokeWidth="2"
strokeLinecap="round"
strokeLinejoin="round"
aria-hidden="true"
>
<path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.5 8.4 8.4 0 0 1-4.1-1.1L3 20l1.1-5.1A8.4 8.4 0 0 1 3 10.8 8.5 8.5 0 1 1 21 11.5Z" />

  <path d="M8.5 7.8c.2-.4.4-.4.7-.4h.5c.2 0 .4.1.5.4l.7 1.7c.1.3.1.5-.1.7l-.5.6c-.2.2-.2.4-.1.6.4.8 1 1.4 1.7 1.9.2.1.4.1.6-.1l.7-.8c.2-.2.4-.2.7-.1l1.7.8c.3.1.4.3.4.5v.5c0 .3-.1.6-.4.8-.4.3-1 .5-1.5.4-1.4-.2-2.8-1-4-2.1-4-2.1-1.1-3.5-1.9-3.5-2.3-.1-1.2.2-1.9.7-2.6Z" />
</svg>

);
}