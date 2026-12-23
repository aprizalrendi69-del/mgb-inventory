"use client";

import {
  KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Save,
  Trash2,
  Plus,
  Search,
  ShoppingCart,
  RefreshCw,
  CheckCircle2,
  FileText,
  CalendarDays,
  Building2,
  UserRound,
  CreditCard,
  Package,
  ChevronDown,
  X,
  Receipt,
  Sparkles,
  Pencil,
  CircleCheck,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  ShieldAlert,
  ArrowUpRight,
  ArrowDownRight,
  History,
  MessageSquare,
  MessageCircle,
  AtSign,
  ImagePlus,
  Check,
  Copy,
  Send,
} from "lucide-react";

import { exportPurchasePDF } from "@/lib/exportPurchasePdf";
import PurchaseOutletPaymentModal from "@/components/outlet/PurchaseOutletPaymentModal";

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
  unit: string;

  purchasePrice?: number | string | null;

  hargaPembelian?: number | string | null;
  hargaDefault?: number | string | null;
  hargaTerakhir?: number | string | null;

  lastPurchasePrice?: number | string | null;
  lastPurchaseDate?: string | Date | null;

  hargaSource?: string | null;

  hargaReceiptTerakhir?: number | string | null;
  hargaReceiptTanggal?: string | Date | null;
  hargaReceiptNumber?: string | null;
  hargaReceiptInvoice?: string | null;
  hargaReceiptId?: number | null;

  hargaPurchaseTerakhir?: number | string | null;
  hargaPurchaseTanggal?: string | Date | null;
  hargaPurchaseNumber?: string | null;
  hargaPurchaseId?: number | null;

  priceInfo?: {
    purchasePrice?: number | string | null;
    lastPurchasePrice?: number | string | null;
    masterPurchasePrice?: number | string | null;
    source?: string | null;
    date?: string | Date | null;
    number?: string | null;
    id?: number | null;
  } | null;
};

type PurchaseItem = {
  id?: number;
  barangId: number;
  barang: Barang;
  qty: number | string;
  price: number | string;
  subtotal?: number | string | null;

  /*
   * Snapshot histori harga ketika item dimasukkan
   * ke form Purchase.
   */
  lastPurchasePrice?: number | string | null;
  lastPurchaseDate?: string | Date | null;
  lastPurchaseNumber?: string | null;
};

type Purchase = {
  id: number;
  number: string;
  outletId: number;
  supplierId: number;
  total: number | string;
  remarks: string | null;
  status: string;
  paymentMethod?: string | null;
  purchaseDate?: string | Date | null;
  createdAt?: string | Date | null;
  outlet: Outlet;
  supplier: Supplier;
  items: PurchaseItem[];

  // Optional Purchase Payable data returned by the API.
  // Kept flexible so this page remains compatible with
  // existing Purchase responses that may use different
  // relation/property names.
  purchasePayable?: any | null;
  payable?: any | null;
  PurchasePayable?: any | null;
  paymentStatus?: string | null;
  paidAmount?: number | string | null;
  outstanding?: number | string | null;
};

type Me = {
  id: number;
  username: string;
  fullname: string;
  role: string;
  outletId?: number | null;
};

type PriceChangeInfo = {
  previousPrice: number;
  currentPrice: number;
  difference: number;
  percentage: number;
  direction: "up" | "down";
  date?: string | Date | null;
  number?: string | null;
};

function displayPurchaseQty(value: number, _unit?: string | null) {
  // Display the stored quantity without rounding decimal places.
  return value;
}

export default function PurchaseOutletDetailPage() {
  const router = useRouter();
  const params = useParams();
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);

  const id = String(params.id);

  const [purchase, setPurchase] =
    useState<Purchase | null>(null);

  const [me, setMe] =
    useState<Me | null>(null);

  /*
   * ==========================================================
   * OUTLET ACCESS CONTROL
   * ==========================================================
   *
   * ADMIN / Admin Pusat:
   * - dapat memilih outlet mana pun.
   *
   * ADMIN_OUTLET / OUTLET_ADMIN:
   * - outlet mengikuti outletId user/session.
   * - dropdown outlet dikunci.
   * - payload save juga dipaksa menggunakan outlet user.
   */
  const normalizedRole =
    String(me?.role || "").trim().toUpperCase();

  const isOutletUser =
    normalizedRole === "ADMIN_OUTLET" ||
    normalizedRole === "OUTLET_ADMIN";

  const userOutletId =
    me?.outletId != null
      ? Number(me.outletId)
      : null;

  const [outlets, setOutlets] =
    useState<Outlet[]>([]);

  const [suppliers, setSuppliers] =
    useState<Supplier[]>([]);

  const [barang, setBarang] =
    useState<Barang[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [deleting, setDeleting] =
    useState(false);

  const [approving, setApproving] =
    useState(false);

  const [exporting, setExporting] =
    useState(false);

  const [copyingWhatsApp, setCopyingWhatsApp] =
    useState(false);

  const [outletId, setOutletId] =
    useState("");

  const [supplierId, setSupplierId] =
    useState("");

  const [supplierSearch, setSupplierSearch] =
    useState("");

  const [supplierOpen, setSupplierOpen] =
    useState(false);

  const [remarks, setRemarks] =
    useState("");

  // Tanggal Purchase Order / Tanggal Pengiriman.
  // Hanya dapat diubah ketika status Purchase masih DRAFT.
  // Disimpan dalam format YYYY-MM-DD agar aman untuk input type="date".
  const [purchaseDate, setPurchaseDate] =
    useState("");

  // Metode pembayaran Purchase.
  // Hanya dapat diubah ketika Purchase masih DRAFT.
  const [paymentMethod, setPaymentMethod] =
    useState("TRANSFER");

  const [barangSearch, setBarangSearch] =
    useState("");

  const [selectedBarangId, setSelectedBarangId] =
    useState("");

  const [barangOpen, setBarangOpen] =
    useState(false);

  const [qty, setQty] =
    useState("1");

  const [price, setPrice] =
    useState("");

  const [items, setItems] =
    useState<PurchaseItem[]>([]);

  function toNumber(
    value: unknown
  ): number {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return 0;
    }

    const number = Number(value);

    return Number.isFinite(number)
      ? number
      : 0;
  }

  function formatRupiah(
    value: unknown
  ) {
    return toNumber(value).toLocaleString(
      "id-ID"
    );
  }

  function formatPercent(
    value: number
  ) {
    return Math.abs(value).toLocaleString(
      "id-ID",
      {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }
    );
  }

  /*
   * ==========================================================
   * LAST PURCHASE PRICE
   * ==========================================================
   *
   * Berbeda dengan effective price.
   *
   * Fungsi ini sengaja mencari histori pembelian terakhir,
   * bukan harga master/default.
   */
  function getLastPurchasePrice(
    item?: Barang | null
  ): number {
    if (!item) {
      return 0;
    }

    const candidates = [
      item.hargaTerakhir,
      item.lastPurchasePrice,
      item.hargaReceiptTerakhir,
      item.hargaPurchaseTerakhir,
      item.priceInfo?.lastPurchasePrice,
    ];

    for (const candidate of candidates) {
      const value = toNumber(candidate);

      if (value > 0) {
        return value;
      }
    }

    return 0;
  }

  function getLastPurchaseDate(
    item?: Barang | null
  ): string | Date | null {
    if (!item) {
      return null;
    }

    return (
      item.hargaPurchaseTanggal ??
      item.hargaReceiptTanggal ??
      item.lastPurchaseDate ??
      item.priceInfo?.date ??
      null
    );
  }

  function getLastPurchaseNumber(
    item?: Barang | null
  ): string | null {
    if (!item) {
      return null;
    }

    return (
      item.hargaPurchaseNumber ??
      item.hargaReceiptNumber ??
      item.priceInfo?.number ??
      null
    );
  }

  function getPriceChangeInfo(
    item?: Barang | null,
    currentPrice?: unknown
  ): PriceChangeInfo | null {
    if (!item) {
      return null;
    }

    const previousPrice =
      getLastPurchasePrice(item);

    const current =
      toNumber(currentPrice);

    if (
      previousPrice <= 0 ||
      current <= 0
    ) {
      return null;
    }

    const difference =
      current - previousPrice;

    if (
      Math.abs(difference) <
      0.01
    ) {
      return null;
    }

    const percentage =
      (difference /
        previousPrice) *
      100;

    return {
      previousPrice,
      currentPrice: current,
      difference,
      percentage,
      direction:
        difference > 0
          ? "up"
          : "down",
      date:
        getLastPurchaseDate(
          item
        ),
      number:
        getLastPurchaseNumber(
          item
        ),
    };
  }

  /*
   * ==========================================================
   * EFFECTIVE PURCHASE PRICE
   * ==========================================================
   *
   * Prioritas:
   *
   * 1. hargaPembelian
   * 2. hargaTerakhir
   * 3. lastPurchasePrice
   * 4. hargaReceiptTerakhir
   * 5. hargaPurchaseTerakhir
   * 6. priceInfo.purchasePrice
   * 7. priceInfo.lastPurchasePrice
   * 8. hargaDefault
   * 9. purchasePrice
   */
  function getEffectivePurchasePrice(
    item?: Barang | null
  ): number {
    if (!item) {
      return 0;
    }

    const candidates = [
      item.hargaPembelian,
      item.hargaTerakhir,
      item.lastPurchasePrice,
      item.hargaReceiptTerakhir,
      item.hargaPurchaseTerakhir,
      item.priceInfo?.purchasePrice,
      item.priceInfo?.lastPurchasePrice,
      item.hargaDefault,
      item.purchasePrice,
    ];

    for (const candidate of candidates) {
      const value = toNumber(candidate);

      if (value > 0) {
        return value;
      }
    }

    return 0;
  }

  function calculateSubtotal(
    item: PurchaseItem
  ): number {
    const itemQty = toNumber(item.qty);
    const itemPrice = toNumber(item.price);

    if (
      itemQty <= 0 ||
      itemPrice <= 0
    ) {
      return 0;
    }

    return itemQty * itemPrice;
  }

  /*
   * ==========================================================
   * NORMALIZE PURCHASE ITEM
   * ==========================================================
   */
  function normalizePurchaseItem(
    item: any
  ): PurchaseItem {
    const itemQty = toNumber(item?.qty);
    const itemPrice = toNumber(item?.price);

    const rawBarang = item?.barang || {};

    const normalizedBarang: Barang = {
      id: Number(
        rawBarang?.id ??
          item?.barangId
      ),

      code:
        rawBarang?.code || "",

      barcode:
        rawBarang?.barcode || null,

      name:
        rawBarang?.name ||
        "Barang",

      unit:
        rawBarang?.unit || "",

      purchasePrice:
        rawBarang?.purchasePrice ??
        0,

      hargaPembelian:
        rawBarang?.hargaPembelian ??
        rawBarang?.hargaTerakhir ??
        rawBarang?.lastPurchasePrice ??
        rawBarang?.purchasePrice ??
        0,

      hargaDefault:
        rawBarang?.hargaDefault ??
        rawBarang?.purchasePrice ??
        0,

      hargaTerakhir:
        rawBarang?.hargaTerakhir ??
        rawBarang?.lastPurchasePrice ??
        null,

      lastPurchasePrice:
        rawBarang?.lastPurchasePrice ??
        null,

      lastPurchaseDate:
        rawBarang?.lastPurchaseDate ??
        null,

      hargaSource:
        rawBarang?.hargaSource ??
        null,

      hargaReceiptTerakhir:
        rawBarang?.hargaReceiptTerakhir ??
        null,

      hargaReceiptTanggal:
        rawBarang?.hargaReceiptTanggal ??
        null,

      hargaReceiptNumber:
        rawBarang?.hargaReceiptNumber ??
        null,

      hargaReceiptInvoice:
        rawBarang?.hargaReceiptInvoice ??
        null,

      hargaReceiptId:
        rawBarang?.hargaReceiptId ??
        null,

      hargaPurchaseTerakhir:
        rawBarang?.hargaPurchaseTerakhir ??
        null,

      hargaPurchaseTanggal:
        rawBarang?.hargaPurchaseTanggal ??
        null,

      hargaPurchaseNumber:
        rawBarang?.hargaPurchaseNumber ??
        null,

      hargaPurchaseId:
        rawBarang?.hargaPurchaseId ??
        null,

      priceInfo:
        rawBarang?.priceInfo ??
        null,
    };

    return {
      id:
        item?.id !== undefined
          ? Number(item.id)
          : undefined,

      barangId:
        Number(item?.barangId),

      barang:
        normalizedBarang,

      qty: itemQty,

      price: itemPrice,

      subtotal:
        itemQty * itemPrice,

      lastPurchasePrice:
        item?.lastPurchasePrice ??
        getLastPurchasePrice(
          normalizedBarang
        ),

      lastPurchaseDate:
        item?.lastPurchaseDate ??
        getLastPurchaseDate(
          normalizedBarang
        ),

      lastPurchaseNumber:
        item?.lastPurchaseNumber ??
        getLastPurchaseNumber(
          normalizedBarang
        ),
    };
  }

  /*
   * ==========================================================
   * NORMALIZE MASTER BARANG RESPONSE
   * ==========================================================
   */
  function normalizeMasterBarang(
    raw: any
  ): Barang | null {
    if (!raw) {
      return null;
    }

    const source =
      raw?.barang &&
      typeof raw.barang === "object"
        ? {
            ...raw.barang,
            ...raw,
          }
        : raw;

    const barangId = Number(
      source?.barangId ??
        source?.id
    );

    if (
      !Number.isFinite(barangId) ||
      barangId <= 0
    ) {
      return null;
    }

    return {
      id: barangId,

      code:
        source?.code ||
        source?.barang?.code ||
        "",

      barcode:
        source?.barcode ??
        source?.barang?.barcode ??
        null,

      name:
        source?.name ||
        source?.barang?.name ||
        "Barang",

      unit:
        source?.unit ||
        source?.barang?.unit ||
        "",

      purchasePrice:
        source?.purchasePrice ??
        source?.barang?.purchasePrice ??
        0,

      hargaPembelian:
        source?.hargaPembelian ??
        source?.barang?.hargaPembelian ??
        source?.hargaTerakhir ??
        source?.barang?.hargaTerakhir ??
        source?.lastPurchasePrice ??
        source?.barang?.lastPurchasePrice ??
        source?.purchasePrice ??
        source?.barang?.purchasePrice ??
        0,

      hargaDefault:
        source?.hargaDefault ??
        source?.barang?.hargaDefault ??
        source?.purchasePrice ??
        source?.barang?.purchasePrice ??
        0,

      hargaTerakhir:
        source?.hargaTerakhir ??
        source?.barang?.hargaTerakhir ??
        source?.lastPurchasePrice ??
        source?.barang?.lastPurchasePrice ??
        null,

      lastPurchasePrice:
        source?.lastPurchasePrice ??
        source?.barang?.lastPurchasePrice ??
        null,

      lastPurchaseDate:
        source?.lastPurchaseDate ??
        source?.barang?.lastPurchaseDate ??
        null,

      hargaSource:
        source?.hargaSource ??
        source?.barang?.hargaSource ??
        null,

      hargaReceiptTerakhir:
        source?.hargaReceiptTerakhir ??
        source?.barang?.hargaReceiptTerakhir ??
        null,

      hargaReceiptTanggal:
        source?.hargaReceiptTanggal ??
        source?.barang?.hargaReceiptTanggal ??
        null,

      hargaReceiptNumber:
        source?.hargaReceiptNumber ??
        source?.barang?.hargaReceiptNumber ??
        null,

      hargaReceiptInvoice:
        source?.hargaReceiptInvoice ??
        source?.barang?.hargaReceiptInvoice ??
        null,

      hargaReceiptId:
        source?.hargaReceiptId ??
        source?.barang?.hargaReceiptId ??
        null,

      hargaPurchaseTerakhir:
        source?.hargaPurchaseTerakhir ??
        source?.barang?.hargaPurchaseTerakhir ??
        null,

      hargaPurchaseTanggal:
        source?.hargaPurchaseTanggal ??
        source?.barang?.hargaPurchaseTanggal ??
        null,

      hargaPurchaseNumber:
        source?.hargaPurchaseNumber ??
        source?.barang?.hargaPurchaseNumber ??
        null,

      hargaPurchaseId:
        source?.hargaPurchaseId ??
        source?.barang?.hargaPurchaseId ??
        null,

      priceInfo:
        source?.priceInfo ??
        source?.barang?.priceInfo ??
        null,
    };
  }

  useEffect(() => {
    loadData();
  }, [id]);

  /*
   * ==========================================================
   * FORCE OUTLET FOR OUTLET USER
   * ==========================================================
   */
  useEffect(() => {
    if (!isOutletUser) {
      return;
    }

    if (
      userOutletId != null &&
      Number.isFinite(userOutletId) &&
      userOutletId > 0
    ) {
      setOutletId(String(userOutletId));
    }
  }, [isOutletUser, userOutletId]);

  /*
   * ==========================================================
   * LOAD DATA
   * ==========================================================
   */
  async function loadData() {
    try {
      setLoading(true);

      const [
        purchaseRes,
        outletRes,
        supplierRes,
        meRes,
      ] = await Promise.all([
        fetch(
          `/api/outlet/purchase/${id}`,
          {
            cache: "no-store",
          }
        ),

        fetch("/api/outlet", {
          cache: "no-store",
        }),

        fetch("/api/master/supplier", {
          cache: "no-store",
        }),

        fetch("/api/me", {
          cache: "no-store",
        }),
      ]);

      const purchaseJson =
        await purchaseRes.json();

      const outletJson =
        await outletRes.json();

      const supplierJson =
        await supplierRes.json();

      let meJson: any = null;

      try {
        meJson = await meRes.json();
      } catch {
        meJson = null;
      }

      if (
        !purchaseRes.ok ||
        !purchaseJson.success
      ) {
        alert(
          purchaseJson.message ||
            "Purchase Outlet tidak ditemukan"
        );

        router.push(
          "/outlet/purchase"
        );

        return;
      }

      const rawData =
        purchaseJson.data as Purchase;

      let barangJson: any = null;

      try {
        const masterBarangUrl =
          `/api/outlet/master-barang?usedOnly=1&search=&outletId=${encodeURIComponent(
            String(rawData.outletId)
          )}`;

        const barangRes =
          await fetch(
            masterBarangUrl,
            {
              cache: "no-store",
            }
          );

        barangJson =
          await barangRes.json();

        console.log(
          "OUTLET PURCHASE PRICE SOURCE:",
          {
            purchaseId: rawData.id,
            outletId:
              rawData.outletId,
            barangCount:
              Array.isArray(
                barangJson?.data
              )
                ? barangJson.data.length
                : 0,
          }
        );
      } catch (error) {
        console.error(
          "LOAD OUTLET MASTER BARANG ERROR:",
          error
        );

        barangJson = null;
      }

      const normalizedMasterBarang: Barang[] =
        Array.isArray(
          barangJson?.data
        )
          ? barangJson.data
              .map(
                normalizeMasterBarang
              )
              .filter(
                (
                  item
                ): item is Barang =>
                  Boolean(item)
              )
          : [];

      const masterBarangMap =
        new Map<
          number,
          Barang
        >();

      for (
        const masterItem of
          normalizedMasterBarang
      ) {
        masterBarangMap.set(
          Number(
            masterItem.id
          ),
          masterItem
        );
      }

      const normalizedItems =
        Array.isArray(
          rawData.items
        )
          ? rawData.items.map(
              (
                rawItem
              ) => {
                const normalized =
                  normalizePurchaseItem(
                    rawItem
                  );

                const masterItem =
                  masterBarangMap.get(
                    Number(
                      normalized.barangId
                    )
                  );

                const mergedBarang: Barang =
                  masterItem
                    ? {
                        ...normalized.barang,
                        ...masterItem,

                        id:
                          normalized.barangId,

                        code:
                          masterItem.code ||
                          normalized
                            .barang
                            .code,

                        barcode:
                          masterItem.barcode ??
                          normalized
                            .barang
                            .barcode,

                        name:
                          masterItem.name ||
                          normalized
                            .barang
                            .name,

                        unit:
                          masterItem.unit ||
                          normalized
                            .barang
                            .unit,
                      }
                    : normalized.barang;

                let effectivePrice =
                  toNumber(
                    normalized.price
                  );

                if (
                  effectivePrice <= 0 &&
                  rawData.status ===
                    "DRAFT"
                ) {
                  const suggestedPrice =
                    getEffectivePurchasePrice(
                      mergedBarang
                    );

                  if (
                    suggestedPrice >
                    0
                  ) {
                    effectivePrice =
                      suggestedPrice;
                  }
                }

                const normalizedQty =
                  displayPurchaseQty(
                    toNumber(normalized.qty),
                    normalized.barang?.unit
                  );

                const historicalPrice =
                  normalized.lastPurchasePrice ??
                  getLastPurchasePrice(
                    mergedBarang
                  );

                return {
                  ...normalized,

                  barang:
                    mergedBarang,

                  qty:
                    normalizedQty,

                  price:
                    effectivePrice,

                  lastPurchasePrice:
                    historicalPrice,

                  lastPurchaseDate:
                    normalized.lastPurchaseDate ??
                    getLastPurchaseDate(
                      mergedBarang
                    ),

                  lastPurchaseNumber:
                    normalized.lastPurchaseNumber ??
                    getLastPurchaseNumber(
                      mergedBarang
                    ),

                  subtotal:
                    normalizedQty *
                    effectivePrice,
                };
              }
            )
          : [];

      const data: Purchase = {
        ...rawData,

        total: toNumber(
          rawData.total
        ),

        items:
          normalizedItems,
      };

      setPurchase(data);

      setOutletId(
        String(data.outletId)
      );

      setSupplierId(
        String(data.supplierId)
      );

      setRemarks(
        data.remarks || ""
      );

      setPurchaseDate(
        toDateInputValue(
          data.purchaseDate ??
            data.createdAt ??
            null
        )
      );

      setPaymentMethod(
        String(
          data.paymentMethod ||
            "TRANSFER"
        )
          .trim()
          .toUpperCase()
      );

      setItems(
        normalizedItems
      );

      if (
        outletJson?.success
      ) {
        setOutlets(
          Array.isArray(
            outletJson.data
          )
            ? outletJson.data
            : []
        );
      }

      if (
        supplierJson?.success
      ) {
        setSuppliers(
          Array.isArray(
            supplierJson.data
          )
            ? supplierJson.data
            : []
        );
      }

      setBarang(
        normalizedMasterBarang
      );

      let loadedMe: Me | null = null;

      if (
        meJson?.success &&
        meJson?.data
      ) {
        loadedMe = meJson.data;
      } else if (
        meJson?.data
      ) {
        loadedMe = meJson.data;
      } else if (
        meJson?.user
      ) {
        loadedMe = meJson.user;
      }

      if (loadedMe) {
        setMe(loadedMe);

        const loadedRole =
          String(
            loadedMe.role || ""
          )
            .trim()
            .toUpperCase();

        const loadedIsOutletUser =
          loadedRole === "ADMIN_OUTLET" ||
          loadedRole === "OUTLET_ADMIN";

        if (
          loadedIsOutletUser &&
          loadedMe.outletId != null &&
          Number.isFinite(
            Number(loadedMe.outletId)
          ) &&
          Number(loadedMe.outletId) > 0
        ) {
          setOutletId(
            String(
              loadedMe.outletId
            )
          );
        }
      }
    } catch (error) {
      console.error(
        "LOAD OUTLET PURCHASE DETAIL ERROR:",
        error
      );

      alert(
        "Gagal mengambil data Purchase Outlet"
      );
    } finally {
      setLoading(false);
    }
  }

  // Finance hanya dapat melihat detail Purchase Outlet dan melakukan pembayaran.
  // Seluruh mode edit pada halaman ini tetap khusus role operasional yang berwenang.
  const isFinance =
    normalizedRole === "FINANCE";

  const isDraft =
    purchase?.status === "DRAFT" &&
    !isFinance;

  const canApprove =
    Boolean(
      isDraft &&
        (
          me?.role ===
            "ADMIN" ||
          me?.role ===
            "PURCHASING"
        )
    );

  /*
   * ==========================================================
   * PAYMENT BUSINESS RULE
   * ==========================================================
   *
   * Payment button:
   * - untuk ADMIN / Admin Pusat dan FINANCE
   * - hanya Purchase dengan metode TEMPO
   * - hanya tampil setelah Purchase berstatus RECEIVED
   * - APPROVED belum boleh melakukan Payment
   * - tidak tampil jika Purchase Payable sudah LUNAS
   * - tidak tampil jika outstanding hutang <= 0
   *
   * Status lunas TIDAK ditentukan dari status Purchase.
   * Yang menjadi acuan adalah Purchase Payable: outstanding
   * dan/atau status PAID.
   *
   * CASH / COD / CBD tidak diblokir oleh saldo petty cash
   * pada halaman Purchase ini. Petty cash boleh menjadi minus.
   */

  const isAdminPusat =
    normalizedRole === "ADMIN";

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
        payable?.paid ??
        purchase?.paidAmount ??
        0
    );

  const payableOutstanding =
    Number(
      payable?.outstanding ??
        purchase?.outstanding ??
        Math.max(
          0,
          payableAmount -
            payablePaidAmount
        )
    );

  const payableStatus =
    String(
      payable?.status ??
        purchase?.paymentStatus ??
        ""
    )
      .trim()
      .toUpperCase();

  const isTempoPurchase =
    purchasePaymentMethod ===
    "TEMPO";

  const hasPayable =
    isTempoPurchase &&
    (
      !!payable ||
      !!payableStatus ||
      purchase?.outstanding != null ||
      purchase?.paidAmount != null
    );

  const isTempoPaid =
    isTempoPurchase &&
    hasPayable &&
    (
      payableStatus === "PAID" ||
      payableStatus === "LUNAS" ||
      payableStatus === "SETTLED" ||
      payableStatus === "COMPLETED" ||
      payableOutstanding <= 0.01
    );


  // Semua metode non-TEMPO dianggap dibayar langsung.
  // Khusus TEMPO, stamp hanya muncul setelah Purchase Payable benar-benar lunas.
  const isPaidTransaction =
    Boolean(purchasePaymentMethod) &&
    (isTempoPurchase ? isTempoPaid : true);

  /*
   * Payment button hanya boleh muncul jika:
   * 1. User adalah Admin Pusat atau Finance.
   * 2. Metode pembayaran adalah TEMPO.
   * 3. Purchase sudah RECEIVED.
   * 4. Purchase Payable masih memiliki outstanding/hutang.
   *
   * APPROVED sengaja TIDAK boleh menampilkan tombol Payment.
   * Setelah hutang lunas, tombol juga langsung hilang.
   */
  const purchaseStatus =
    String(purchase?.status || "")
      .trim()
      .toUpperCase();

  const hasOutstandingDebt =
    isTempoPurchase &&
    hasPayable &&
    !isTempoPaid &&
    payableOutstanding > 0.01;

  const canPayment =
    Boolean(
      purchase &&
      (isAdminPusat || normalizedRole === "FINANCE") &&
      isTempoPurchase &&
      purchaseStatus === "RECEIVED" &&
      hasOutstandingDebt
    );

  function handlePayment() {
    if (!purchase || !canPayment) {
      return;
    }

    setPaymentModalOpen(true);
  }

  const filteredBarang =
    useMemo(() => {
      const keyword =
        barangSearch
          .toLowerCase()
          .trim();

      if (!keyword) {
        return barang.slice(
          0,
          30
        );
      }

      return barang
        .filter((item) => {
          return (
            item.code
              ?.toLowerCase()
              .includes(
                keyword
              ) ||
            item.name
              ?.toLowerCase()
              .includes(
                keyword
              ) ||
            item.barcode
              ?.toLowerCase()
              .includes(
                keyword
              )
          );
        })
        .slice(
          0,
          30
        );
    }, [
      barang,
      barangSearch,
    ]);

  const selectedBarang =
    useMemo(() => {
      return barang.find(
        (item) =>
          item.id ===
          Number(
            selectedBarangId
          )
      );
    }, [
      barang,
      selectedBarangId,
    ]);

  const selectedOutlet =
    useMemo(() => {
      return (
        outlets.find(
          (outlet) =>
            outlet.id ===
            Number(
              outletId
            )
        ) ||
        purchase?.outlet ||
        null
      );
    }, [
      purchase,
      outlets,
      outletId,
    ]);

  const selectedSupplier =
    useMemo(() => {
      return (
        suppliers.find(
          (supplier) =>
            supplier.id ===
            Number(
              supplierId
            )
        ) ||
        purchase?.supplier ||
        null
      );
    }, [
      purchase,
      suppliers,
      supplierId,
    ]);

  const filteredSuppliers =
    useMemo(() => {
      const keyword = supplierSearch.trim().toLowerCase();

      if (!keyword) {
        return suppliers;
      }

      return suppliers.filter((supplier) =>
        `${supplier.code} ${supplier.name}`
          .toLowerCase()
          .includes(keyword)
      );
    }, [
      suppliers,
      supplierSearch,
    ]);

  const availableOutlets =
    useMemo(() => {
      if (!isOutletUser) {
        return outlets;
      }

      if (
        userOutletId == null ||
        !Number.isFinite(userOutletId) ||
        userOutletId <= 0
      ) {
        return [];
      }

      return outlets.filter(
        (outlet) =>
          outlet.id === userOutletId
      );
    }, [
      outlets,
      isOutletUser,
      userOutletId,
    ]);

  /*
   * ==========================================================
   * CURRENT INPUT PRICE WARNING
   * ==========================================================
   */
  const selectedPriceChange =
    useMemo(() => {
      return getPriceChangeInfo(
        selectedBarang,
        price
      );
    }, [
      selectedBarang,
      price,
    ]);

  /*
   * ==========================================================
   * CHANGED PRICE ITEMS
   * ==========================================================
   */
  const changedPriceItems =
    useMemo(() => {
      return items.filter(
        (item) => {
          const previousPrice =
            toNumber(
              item.lastPurchasePrice
            );

          const currentPrice =
            toNumber(
              item.price
            );

          return (
            previousPrice > 0 &&
            currentPrice > 0 &&
            Math.abs(
              currentPrice -
                previousPrice
            ) >= 0.01
          );
        }
      );
    }, [items]);

  const changedPriceCount =
    changedPriceItems.length;

  const total =
    useMemo(() => {
      return items.reduce(
        (
          sum,
          item
        ) =>
          sum +
          calculateSubtotal(
            item
          ),
        0
      );
    }, [items]);

  const totalQty =
    useMemo(() => {
      return items.reduce(
        (
          sum,
          item
        ) =>
          sum +
          toNumber(
            item.qty
          ),
        0
      );
    }, [items]);

  function formatPurchaseDate(
    value?:
      | string
      | Date
      | null
  ) {
    if (!value) {
      return "-";
    }

    const date =
      value instanceof Date
        ? value
        : new Date(value);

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

  function toDateInputValue(
    value?: string | Date | null
  ): string {
    if (!value) {
      return "";
    }

    if (typeof value === "string") {
      // Jika API sudah mengembalikan YYYY-MM-DD,
      // gunakan langsung agar tidak terkena pergeseran timezone.
      const dateOnlyMatch =
        value.match(/^\\d{4}-\\d{2}-\\d{2}/);

      if (dateOnlyMatch) {
        return dateOnlyMatch[0];
      }
    }

    const date =
      value instanceof Date
        ? value
        : new Date(value);

    if (
      Number.isNaN(
        date.getTime()
      )
    ) {
      return "";
    }

    const year =
      date.getFullYear();

    const month = String(
      date.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
      date.getDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  function getStatusStyle(
    status: string
  ) {
    switch (status) {
      case "DRAFT":
        return {
          wrapper:
            "border-amber-200 bg-amber-50",
          text:
            "text-[var(--erp-arb-7650b5)]",
          dot:
            "bg-[var(--erp-tone-8b63c7)]",
          label:
            "Draft",
        };

      case "APPROVED":
        return {
          wrapper:
            "border-blue-200 bg-blue-50",
          text:
            "text-blue-700",
          dot:
            "bg-blue-500",
          label:
            "Approved",
        };

      case "COMPLETED":
        return {
          wrapper: "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950",
          text: "text-emerald-700 dark:text-emerald-300",
          dot: "bg-emerald-500",
          label: "Completed",
        };

      case "RECEIVED":
        return {
          wrapper:
            "border-emerald-200 bg-emerald-50",
          text:
            "text-emerald-700",
          dot:
            "bg-emerald-500",
          label:
            "Received",
        };

      default:
        return {
          wrapper:
            "border-gray-200 bg-gray-50",
          text:
            "text-gray-600",
          dot:
            "bg-gray-400",
          label:
            status,
        };
    }
  }

  /*
   * ==========================================================
   * SELECT BARANG
   * ==========================================================
   */
  function handleSelectBarang(
    value: string
  ) {
    setSelectedBarangId(
      value
    );

    const selected =
      barang.find(
        (item) =>
          item.id ===
          Number(value)
      );

    if (selected) {
      const effectivePrice =
        getEffectivePurchasePrice(
          selected
        );

      setPrice(
        effectivePrice > 0
          ? String(
              effectivePrice
            )
          : ""
      );
    } else {
      setPrice("");
    }
  }

  /*
   * ==========================================================
   * ADD ITEM
   * ==========================================================
   */
  function addItem() {
    if (!selectedBarangId) {
      alert(
        "Pilih barang terlebih dahulu"
      );
      return;
    }

    const selected =
      barang.find(
        (item) =>
          item.id ===
          Number(
            selectedBarangId
          )
      );

    if (!selected) {
      alert(
        "Barang tidak ditemukan"
      );
      return;
    }

    const itemQty =
      toNumber(qty);

    const itemPrice =
      toNumber(price);

    if (
      !Number.isFinite(
        itemQty
      ) ||
      itemQty <= 0
    ) {
      alert(
        "Qty harus lebih dari 0"
      );
      return;
    }

    if (
      !Number.isFinite(
        itemPrice
      ) ||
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
          selected.id
      );

    const historicalPrice =
      getLastPurchasePrice(
        selected
      );

    const historicalDate =
      getLastPurchaseDate(
        selected
      );

    const historicalNumber =
      getLastPurchaseNumber(
        selected
      );

    if (
      existingIndex >= 0
    ) {
      const updated =
        [...items];

      const oldQty =
        toNumber(
          updated[
            existingIndex
          ].qty
        );

      const newQty =
        oldQty +
        itemQty;

      updated[
        existingIndex
      ] = {
        ...updated[
          existingIndex
        ],

        qty:
          newQty,

        price:
          itemPrice,

        lastPurchasePrice:
          historicalPrice,

        lastPurchaseDate:
          historicalDate,

        lastPurchaseNumber:
          historicalNumber,

        subtotal:
          newQty *
          itemPrice,
      };

      setItems(
        updated
      );
    } else {
      setItems([
        ...items,
        {
          barangId:
            selected.id,

          barang:
            selected,

          qty:
            itemQty,

          price:
            itemPrice,

          lastPurchasePrice:
            historicalPrice,

          lastPurchaseDate:
            historicalDate,

          lastPurchaseNumber:
            historicalNumber,

          subtotal:
            itemQty *
            itemPrice,
        },
      ]);
    }

    setSelectedBarangId(
      ""
    );

    setBarangSearch(
      ""
    );

    setQty("1");

    setPrice("");

    setBarangOpen(
      false
    );
  }

  function updateQty(
    barangId: number,
    value: string
  ) {
    const newQty =
      toNumber(value);

    setItems(
      (current) =>
        current.map(
          (item) => {
            if (
              item.barangId !==
              barangId
            ) {
              return item;
            }

            const itemPrice =
              toNumber(
                item.price
              );

            return {
              ...item,

              qty:
                newQty,

              subtotal:
                newQty *
                itemPrice,
            };
          }
        )
    );
  }

  function updatePrice(
    barangId: number,
    value: string
  ) {
    const newPrice =
      toNumber(value);

    setItems(
      (current) =>
        current.map(
          (item) => {
            if (
              item.barangId !==
              barangId
            ) {
              return item;
            }

            const itemQty =
              toNumber(
                item.qty
              );

            return {
              ...item,

              price:
                newPrice,

              subtotal:
                itemQty *
                newPrice,
            };
          }
        )
    );
  }

  function removeItem(
    barangId: number
  ) {
    setItems(
      (current) =>
        current.filter(
          (item) =>
            item.barangId !==
            barangId
        )
    );
  }

  /*
   * ==========================================================
   * EXPORT PDF
   * ==========================================================
   */
  async function handleExportPDF() {
    if (!purchase) {
      alert("Data Purchase Outlet belum tersedia");
      return;
    }

    if (exporting) {
      return;
    }

    try {
      setExporting(true);

      const currentOutlet =
        outlets.find(
          (outlet) =>
            outlet.id ===
            Number(
              isOutletUser && userOutletId != null
                ? userOutletId
                : outletId
            )
        ) ||
        purchase.outlet ||
        null;

      const currentSupplier =
        purchase.supplier ||
        suppliers.find(
          (supplier) =>
            supplier.id === Number(supplierId)
        ) ||
        null;

      const pdfItems = items.map((item) => {
        const itemQty = toNumber(item.qty);
        const itemPrice = toNumber(item.price);

        return {
          ...item,
          qty: itemQty,
          price: itemPrice,
          subtotal: itemQty * itemPrice,
        };
      });

      const pdfTotal = pdfItems.reduce(
        (sum, item) => sum + toNumber(item.subtotal),
        0
      );

      /*
       * Payload PDF dibuat lengkap supaya lib/exportPurchasePdf.ts
       * mempunyai seluruh informasi yang dibutuhkan untuk membuat
       * dokumen PO yang rapi, termasuk area tanda tangan.
       *
       * Catatan:
       * - Tidak mengubah data database.
       * - Nomor, barang, qty, harga dan total selalu mengambil data
       *   yang sedang tampil pada halaman.
       * - Area tanda tangan disiapkan sebagai bagian dari dokumen,
       *   bukan sebagai tanda tangan digital palsu.
       */
      const pdfData = {
        ...purchase,

        id: purchase.id,
        number: purchase.number,
        documentTitle: "PURCHASE ORDER",
        companyName: "PT.MITRA GARAM BOGATAMA",

        purchaseDate:
          purchase.purchaseDate ||
          purchase.createdAt ||
          null,

        outlet: currentOutlet,
        supplier: currentSupplier,

        remarks:
          remarks.trim() ||
          purchase.remarks ||
          null,

        items: pdfItems,
        total: pdfTotal,

        signature: {
          enabled: true,
          title: "TANDA TANGAN",
          left: {
            label: "Dibuat Oleh",
            name: "",
            role: "Outlet",
            line: "____________________________",
          },
          middle: {
            label: "Diperiksa Oleh",
            name: "",
            role: "Purchasing",
            line: "____________________________",
          },
          right: {
            label: "Disetujui Oleh",
            name: "",
            role: "Management",
            line: "____________________________",
          },
        },
      };

      await Promise.resolve(
        exportPurchasePDF(pdfData)
      );
    } catch (error) {
      console.error(
        "EXPORT OUTLET PURCHASE PDF ERROR:",
        error
      );

      alert("Gagal membuat PDF Purchase Order");
    } finally {
      setExporting(false);
    }
  }

  /*
   * ==========================================================
   * WHATSAPP PURCHASE ORDER
   * ==========================================================
   *
   * Format pesan mengikuti template Purchase Order perusahaan:
   *
   * 🛒 *PURCHASE ORDER*
   * ━━━━━━━━━━━━━━━━━━━━
   * *PT.MITRA GARAM BOGATAMA*
   * ━━━━━━━━━━━━━━━━━━━━
   *
   * 📋 *PO* : ...
   * 🏪 *Outlet* : ...
   * 🏢 *Supplier* : ...
   * 📅 *Tanggal Pengiriman* : ...
   * ━━━━━━━━━━━━━━━━━━━━
   * > 📦 *DETAIL BARANG*
   * ━━━━━━━━━━━━━━━━━━━━
   * 1. Nama Barang : 2 tbg ↝ (Harga Rp.1.020.000/tbg)
   * ━━━━━━━━━━━━━━━━━━━━
   *   💰 *SUBTOTAL PO* Rp 2.040.000
   * ━━━━━━━━━━━━━━━━━━━━
   *
   * Note standar tetap dibuat sebagai bagian dari pesan PO.
   * Jika PO memiliki remarks, remarks tersebut ditambahkan
   * sebagai informasi tambahan setelah note standar.
   *
   * Satu sumber pesan dipakai oleh WhatsApp dan tombol Salin,
   * sehingga isi yang disalin selalu identik dengan isi yang
   * dikirim ke WhatsApp.
   */
  function buildWhatsappMessage(): string | null {
    if (!purchase) {
      return null;
    }

    if (items.length === 0) {
      return null;
    }

    const currentOutlet =
      outlets.find(
        (outlet) =>
          outlet.id ===
          Number(
            isOutletUser && userOutletId != null
              ? userOutletId
              : outletId
          )
      ) ||
      purchase.outlet ||
      null;

    const currentSupplier =
      purchase.supplier ||
      suppliers.find(
        (supplier) =>
          supplier.id === Number(supplierId)
      ) ||
      null;

    const purchaseDate = formatPurchaseDate(
      purchase.purchaseDate ||
        purchase.createdAt ||
        null
    );

    const formatWhatsappQty = (
      value: number | string
    ) => {
      const numericValue = toNumber(value);

      if (Number.isInteger(numericValue)) {
        return numericValue.toLocaleString("id-ID");
      }

      return numericValue.toLocaleString("id-ID", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 3,
      });
    };

    // Sapaan dihitung saat tombol WhatsApp/Salin ditekan, selalu WIB.
    const hourWib = Number(
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        hourCycle: "h23",
      }).format(new Date())
    );
    const greeting =
      hourWib >= 4 && hourWib < 11 ? "Selamat pagi" :
      hourWib >= 11 && hourWib < 15 ? "Selamat siang" :
      hourWib >= 15 && hourWib < 18 ? "Selamat sore" :
      "Selamat malam";

    const detailLines = items.map((item, index) => {
      const qty = formatWhatsappQty(item.qty);
      const unit = String(item.barang?.unit || "").trim();
      const price = formatRupiah(item.price);
      const subtotal = formatRupiah(calculateSubtotal(item));
      return `${index + 1}. ${item.barang?.name || "Barang"} : ${qty}${unit ? ` ${unit}` : ""} × Rp${price} = *Rp${subtotal}*`;
    });

    const remarksText = remarks.trim() || purchase.remarks?.trim() || "";
    const outletName = currentOutlet?.name || "-";
    const additionalRemarks = remarksText &&
      remarksText !== "Mohon diproses sesuai Purchase Order di atas ya Bapak/Ibu."
      ? ["", `_${remarksText}_`]
      : [];

    return [
      `${greeting}, Pak/Bu. 🙏🏼`,
      `*${currentSupplier?.name || "Supplier"}*`,
      `Berikut PO untuk *${outletName}*`,
      "",
      `📅 ${purchaseDate}`,
      `📄 No. PO: *${purchase.number}*`,
      "",
      ...detailLines,
      "",
      `> *Total: Rp${formatRupiah(total)}*`,
      "",
      `Mohon dikirim ke *${outletName}* sebelum jam 10:00 pagi ya Pak/bu.`,
      ...additionalRemarks,
      "Terima kasih, Pak/Bu. 🙏🏼",
    ].join("\n");
  }

  function handleWhatsApp() {
    if (!purchase) {
      alert("Data Purchase Outlet belum tersedia");
      return;
    }

    if (items.length === 0) {
      alert("Purchase Order belum memiliki barang");
      return;
    }

    const whatsappMessage =
      buildWhatsappMessage();

    if (!whatsappMessage) {
      alert("Pesan WhatsApp tidak dapat dibuat");
      return;
    }

    const whatsappUrl =
      `https://web.whatsapp.com/send?text=${encodeURIComponent(
        whatsappMessage
      )}`;

    window.open(
      whatsappUrl,
      "_blank",
      "noopener,noreferrer"
    );
  }

  async function handleCopyWhatsApp() {
    if (!purchase) {
      alert("Data Purchase Outlet belum tersedia");
      return;
    }

    if (items.length === 0) {
      alert("Purchase Order belum memiliki barang");
      return;
    }

    const whatsappMessage =
      buildWhatsappMessage();

    if (!whatsappMessage) {
      alert("Pesan WhatsApp tidak dapat dibuat");
      return;
    }

    try {
      setCopyingWhatsApp(true);

      await navigator.clipboard.writeText(
        whatsappMessage
      );

      window.setTimeout(() => {
        setCopyingWhatsApp(false);
      }, 1800);
    } catch (error) {
      console.error(
        "COPY WHATSAPP MESSAGE ERROR:",
        error
      );

      setCopyingWhatsApp(false);

      /*
       * Fallback untuk browser/environment yang tidak
       * menyediakan Clipboard API.
       */
      try {
        const textarea =
          document.createElement("textarea");

        textarea.value =
          whatsappMessage;
        textarea.style.position =
          "fixed";
        textarea.style.left =
          "-9999px";
        textarea.style.top =
          "0";

        document.body.appendChild(
          textarea
        );

        textarea.focus();
        textarea.select();

        const copied =
          document.execCommand(
            "copy"
          );

        textarea.remove();

        if (!copied) {
          throw new Error(
            "document.execCommand('copy') gagal"
          );
        }

        setCopyingWhatsApp(true);

        window.setTimeout(() => {
          setCopyingWhatsApp(false);
        }, 1800);
      } catch (fallbackError) {
        console.error(
          "COPY WHATSAPP MESSAGE FALLBACK ERROR:",
          fallbackError
        );

        alert(
          "Pesan WhatsApp gagal disalin. Silakan salin secara manual."
        );
      }
    }
  }

  /*
   * ==========================================================
   * SAVE
   * ==========================================================
   */
  async function handleSave() {
    if (!isDraft) {
      alert(
        "Purchase Outlet ini sudah tidak dapat diedit"
      );
      return;
    }

    const effectiveOutletId =
      isOutletUser &&
      userOutletId != null &&
      Number.isFinite(userOutletId) &&
      userOutletId > 0
        ? String(userOutletId)
        : outletId;

    if (!effectiveOutletId) {
      alert(
        "Outlet wajib dipilih"
      );
      return;
    }

    if (isOutletUser && !userOutletId) {
      alert(
        "User outlet belum memiliki outlet yang valid"
      );
      return;
    }

    if (!supplierId) {
      alert(
        "Supplier wajib dipilih"
      );
      return;
    }

    if (
      items.length ===
      0
    ) {
      alert(
        "Minimal harus ada 1 barang"
      );
      return;
    }

    const invalidItem =
      items.find(
        (item) => {
          const itemQty =
            toNumber(
              item.qty
            );

          const itemPrice =
            toNumber(
              item.price
            );

          return (
            !Number.isFinite(
              itemQty
            ) ||
            itemQty <= 0 ||
            !Number.isFinite(
              itemPrice
            ) ||
            itemPrice <= 0
          );
        }
      );

    if (invalidItem) {
      alert(
        "Qty dan harga semua barang harus valid"
      );
      return;
    }

    if (!purchaseDate) {
      alert(
        "Tanggal Purchase Order wajib diisi"
      );
      return;
    }

    const ok =
      confirm(
        "Simpan perubahan Purchase Outlet?"
      );

    if (!ok) {
      return;
    }

    try {
      setSaving(true);

      const payloadItems =
        items.map(
          (item) => ({
            barangId:
              Number(
                item.barangId
              ),

            qty:
              toNumber(
                item.qty
              ),

            price:
              toNumber(
                item.price
              ),
          })
        );

      const res =
        await fetch(
          `/api/outlet/purchase/${id}`,
          {
            method:
              "PATCH",

            headers: {
              "Content-Type":
                "application/json",
            },

            body:
              JSON.stringify({
                outletId:
                  Number(
                    effectiveOutletId
                  ),

                supplierId:
                  Number(
                    supplierId
                  ),

                paymentMethod:
                  paymentMethod,

                // Simpan tanggal yang dipilih user.
                // Format YYYY-MM-DD dapat diproses langsung oleh
                // backend sebagai tanggal Purchase Order.
                purchaseDate:
                  purchaseDate,

                remarks:
                  remarks.trim() ||
                  null,

                items:
                  payloadItems,
              }),
          }
        );

      const json =
        await res.json();

      if (
        !res.ok ||
        !json.success
      ) {
        alert(
          json.message ||
            "Gagal menyimpan perubahan"
        );
        return;
      }

      alert(
        "Purchase Outlet berhasil diperbarui"
      );

      await loadData();
    } catch (error) {
      console.error(
        "UPDATE OUTLET PURCHASE ERROR:",
        error
      );

      alert(
        "Terjadi kesalahan saat menyimpan"
      );
    } finally {
      setSaving(
        false
      );
    }
  }

  /*
   * ==========================================================
   * DELETE
   * ==========================================================
   */
  async function handleDelete() {
    // Penghapusan di halaman ini diizinkan untuk DRAFT dan APPROVED.
    // RECEIVED tidak boleh dihapus dari halaman ini karena dapat
    // berdampak pada stok outlet dan transaksi pembayaran.
    const deletableStatus = ["DRAFT", "APPROVED"];
    const currentStatus = String(purchase?.status || "")
      .trim()
      .toUpperCase();

    if (!purchase || !deletableStatus.includes(currentStatus)) {
      alert(
        "Purchase Outlet hanya dapat dihapus saat status DRAFT atau APPROVED"
      );
      return;
    }

    const ok =
      confirm(
        `Hapus Purchase Outlet ${purchase?.number}?`
      );

    if (!ok) {
      return;
    }

    try {
      setDeleting(
        true
      );

      const res =
        await fetch(
          `/api/outlet/purchase/${id}`,
          {
            method:
              "DELETE",
          }
        );

      const json =
        await res.json();

      if (
        !res.ok ||
        !json.success
      ) {
        alert(
          json.message ||
            "Gagal menghapus Purchase Outlet"
        );
        return;
      }

      alert(
        "Purchase Outlet berhasil dihapus"
      );

      router.push(
        "/outlet/purchase"
      );

      router.refresh();
    } catch (error) {
      console.error(
        "DELETE OUTLET PURCHASE ERROR:",
        error
      );

      alert(
        "Terjadi kesalahan saat menghapus"
      );
    } finally {
      setDeleting(
        false
      );
    }
  }

  /*
   * ==========================================================
   * APPROVE
   * ==========================================================
   */
  async function handleApprove() {
    if (!purchase) {
      return;
    }

    const canUserApprove =
      me?.role ===
        "ADMIN" ||
      me?.role ===
        "PURCHASING";

    if (!canUserApprove) {
      alert(
        "Hanya Admin Pusat atau Purchasing yang boleh approve Purchase Outlet"
      );
      return;
    }

    if (!isDraft) {
      alert(
        "Purchase Outlet ini sudah tidak dapat diapprove"
      );
      return;
    }

    if (
      items.length ===
      0
    ) {
      alert(
        "Purchase Outlet tidak memiliki barang"
      );
      return;
    }

    const invalidPrice =
      items.find(
        (item) =>
          toNumber(
            item.price
          ) <= 0
      );

    if (invalidPrice) {
      alert(
        `Harga barang "${invalidPrice.barang.name}" masih 0. Silakan isi harga pembelian terlebih dahulu.`
      );
      return;
    }

    try {
      setApproving(
        true
      );

      const res =
        await fetch(
          `/api/outlet/purchase/${id}/approve`,
          {
            method:
              "POST",

            headers: {
              "Content-Type":
                "application/json",
            },
          }
        );

      const json =
        await res.json();

      if (
        !res.ok ||
        !json.success
      ) {
        alert(
          json.message ||
            "Gagal approve Purchase Outlet"
        );
        return;
      }

      alert(
        "Purchase Outlet berhasil diapprove"
      );

      await loadData();
    } catch (error) {
      console.error(
        "APPROVE OUTLET PURCHASE ERROR:",
        error
      );

      alert(
        "Terjadi kesalahan saat approve"
      );
    } finally {
      setApproving(
        false
      );
    }
  }

  // Status tampilan: penerimaan selesai dan pembayaran sudah lunas.
  // Jangan mengubah status database dari halaman detail.
  const displayPurchaseStatus =
    purchaseStatus === "RECEIVED" && isPaidTransaction
      ? "COMPLETED"
      : purchaseStatus;

  const statusStyle = getStatusStyle(displayPurchaseStatus);

  /*
   * ==========================================================
   * LOADING
   * ==========================================================
   */
  if (loading) {
    return (
      <div className="outlet-po-loading min-h-screen bg-[var(--erp-panel-tone-f7f6f7)] dark:bg-[var(--erp-tone-0c090f)]">
        <style jsx global>{`@media (prefers-color-scheme: dark) { .outlet-po-loading { background:var(--erp-legacy-0c090f) !important; } .outlet-po-loading .bg-card { background:var(--erp-legacy-201a24) !important; } }`}</style>
        <div className="mx-auto max-w-[1500px] p-5 md:p-8">
          <div className="animate-pulse space-y-6">
            <div className="h-32 rounded-[28px] bg-card" />

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_350px]">
              <div className="space-y-6">
                <div className="h-64 rounded-[26px] bg-card" />
                <div className="h-96 rounded-[26px] bg-card" />
                <div className="h-64 rounded-[26px] bg-card" />
              </div>

              <div className="h-[500px] rounded-[26px] bg-card" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!purchase) {
    return null;
  }

  return (
    <div className="outlet-po-detail relative isolate min-h-screen overflow-hidden bg-[var(--erp-panel-tone-f4f3f5)] text-[var(--erp-arb-281d30)]">
      <style jsx global>{`
        .outlet-po-detail { --po-panel:#fff; --po-soft:#F6F5F7; --po-line:var(--erp-legacy-dfdbe2); --po-text:var(--erp-legacy-281d30); --po-muted:var(--erp-legacy-746371); --po-accent:var(--erp-legacy-794571); background-image:radial-gradient(ellipse at 5% 0%,rgba(62,128,109,.13),transparent 35%),radial-gradient(ellipse at 100% 16%,rgba(95,161,142,.12),transparent 30%); }
        .outlet-po-detail .po-hero { background:linear-gradient(115deg,var(--po-panel) 30%,var(--po-soft) 100%); border-color:var(--po-line); box-shadow:0 16px 50px rgba(24,53,45,.09); }
        .outlet-po-detail .po-hero-title { color:var(--po-text); }
        .outlet-po-detail .po-panel { background:var(--po-panel); border-color:var(--po-line); box-shadow:0 12px 40px rgba(24,53,45,.06); }
        .outlet-po-detail .po-panel-head { background:linear-gradient(105deg,var(--po-soft),var(--po-panel)); border-color:var(--po-line); }
        .outlet-po-detail .po-metric { background:var(--po-panel); border:1px solid var(--po-line); border-radius:20px; padding:20px; box-shadow:0 8px 24px rgba(24,53,45,.06); }
        .outlet-po-detail .po-muted { color:var(--po-muted); }
        .outlet-po-detail .po-value { color:var(--po-text); }
        .outlet-po-detail .po-table thead { background:var(--po-soft); }
        .outlet-po-detail .po-table th { color:var(--po-muted); }
        .outlet-po-detail .po-table tbody tr { border-color:var(--po-line); }
        .outlet-po-detail .po-actions { background:var(--po-soft); border-color:var(--po-line); }
        .dark .outlet-po-detail, .outlet-po-detail.dark { --po-panel:var(--erp-legacy-16121a); --po-soft:var(--erp-legacy-201a24); --po-line:var(--erp-legacy-362d3e); --po-text:var(--erp-legacy-edebef); --po-muted:#a2b7ac; --po-accent:#80c6ad; background-color:var(--erp-legacy-0c090f); color:var(--po-text); }
        .dark .outlet-po-detail .po-panel, .outlet-po-detail.dark .po-panel { color:var(--po-text); }
        .dark .outlet-po-detail .po-panel-head h2, .outlet-po-detail.dark .po-panel-head h2 { color:var(--po-text); }
        .dark .outlet-po-detail .po-table td, .outlet-po-detail.dark .po-table td { color:var(--po-text); }
        .dark .outlet-po-detail .po-panel p, .outlet-po-detail.dark .po-panel p { color:var(--po-text); }
        .dark .outlet-po-detail .po-panel p.text-slate-500, .outlet-po-detail.dark .po-panel p.text-slate-500 { color:var(--po-muted); }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="bg-card"] { background-color:var(--erp-legacy-16121a) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="bg-[#FBFBFB]"] { background-color:var(--erp-legacy-201a24) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="bg-[var(--erp-panel-tone-f5f3f6)]"] { background-color:var(--erp-legacy-201a24) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="bg-[var(--erp-panel-tone-f3f2f4)]"] { background-color:var(--erp-legacy-2c2432) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="bg-[var(--erp-panel-tone-efedf0)]"] { background-color:var(--erp-legacy-2c2432) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="bg-[var(--erp-panel-tone-f7f6f7)]"] { background-color:var(--erp-legacy-16121a) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="bg-[var(--erp-panel-tone-f7f6f8)]"] { background-color:var(--erp-legacy-16121a) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="bg-[var(--erp-panel-tone-f4f3f5)]"] { background-color:var(--erp-legacy-0c090f) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="bg-[#FFF8F8]"] { background-color:#2b1c20 !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="bg-[#FFF0F0]"] { background-color:#352127 !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="bg-slate-50"] { background-color:var(--erp-legacy-201a24) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="bg-gray-100"] { background-color:var(--erp-legacy-29232e) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="bg-emerald-50"] { background-color:var(--erp-legacy-221929) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="bg-emerald-100"] { background-color:var(--erp-legacy-2b2034) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="bg-red-50"] { background-color:#321e23 !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="text-[var(--erp-arb-281d30)]"] { color:var(--erp-legacy-edebef) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="text-[var(--erp-arb-372a42)]"] { color:var(--erp-legacy-ded9e2) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="text-[var(--erp-legacy-7a4e73)]"] { color:#9ad4bd !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="text-[#7F6D7C]"] { color:#a2b7ac !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="text-[var(--erp-arb-786375)]"] { color:#b1c7bc !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="text-gray-400"] { color:#a0b4a9 !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="text-gray-500"] { color:#a8bcb2 !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="text-gray-600"] { color:#bdcfc5 !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="text-gray-700"] { color:var(--erp-legacy-ded9e2) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="text-slate-500"] { color:#a8bcb2 !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="text-slate-600"] { color:#bdcfc5 !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="text-slate-700"] { color:var(--erp-legacy-ded9e2) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="text-slate-900"] { color:var(--erp-legacy-edebef) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="text-emerald-950"] { color:var(--erp-legacy-e3dfe6) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="text-emerald-800"] { color:#a5e5c6 !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="text-emerald-700"] { color:#9ad4bd !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="text-emerald-900"] { color:var(--erp-legacy-d8d3dc) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="text-red-600"] { color:#ff9ca6 !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="text-[var(--erp-arb-6d45a8)]"] { color:var(--erp-legacy-d6bcff) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="border-[var(--erp-tone-e3e0e6)]"] { border-color:var(--erp-legacy-3d3444) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="border-[var(--erp-tone-e9e7ea)]"] { border-color:var(--erp-legacy-3d3444) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="border-[var(--erp-tone-e0dce3)]"] { border-color:var(--erp-legacy-3d3444) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="border-[var(--erp-tone-dcd8e0)]"] { border-color:var(--erp-legacy-3d3444) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="border-[var(--erp-tone-ddd9e1)]"] { border-color:var(--erp-legacy-3d3444) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="border-[#BFD3CA]"] { border-color:var(--erp-legacy-3d3444) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="border-slate-200"] { border-color:var(--erp-legacy-3d3444) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="border-emerald-100"] { border-color:var(--erp-legacy-3d3444) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="border-emerald-200"] { border-color:var(--erp-legacy-3d3444) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="border-red-200"] { border-color:var(--erp-legacy-3d3444) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="border-[var(--erp-tone-d9d3dd)]"] { border-color:var(--erp-legacy-3d3444) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) .po-hero { background:linear-gradient(115deg,var(--erp-legacy-16121a) 30%,var(--erp-legacy-201a24) 100%) !important; border-color:var(--erp-legacy-362d3e) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) .po-panel { background:var(--erp-legacy-16121a) !important; border-color:var(--erp-legacy-362d3e) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) .po-panel-head { background:linear-gradient(105deg,var(--erp-legacy-201a24),var(--erp-legacy-16121a)) !important; border-color:var(--erp-legacy-362d3e) !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) .po-value { color:var(--erp-legacy-edebef) !important; } .po-muted { color:#a2b7ac !important; }
:is(.dark .outlet-po-detail, .outlet-po-detail.dark) [class~="from-[var(--erp-arb-f3eeff)]"] { --tw-gradient-from:var(--erp-legacy-30233e) !important; --tw-gradient-to:rgba(48,35,62,0) !important; --tw-gradient-stops:var(--tw-gradient-from),#243247 !important; }
@media (prefers-color-scheme: dark) {
.outlet-po-detail [class~="bg-card"] { background-color:var(--erp-legacy-16121a) !important; }
.outlet-po-detail [class~="bg-[#FBFBFB]"] { background-color:var(--erp-legacy-201a24) !important; }
.outlet-po-detail [class~="bg-[var(--erp-panel-tone-f5f3f6)]"] { background-color:var(--erp-legacy-201a24) !important; }
.outlet-po-detail [class~="bg-[var(--erp-panel-tone-f3f2f4)]"] { background-color:var(--erp-legacy-2c2432) !important; }
.outlet-po-detail [class~="bg-[var(--erp-panel-tone-efedf0)]"] { background-color:var(--erp-legacy-2c2432) !important; }
.outlet-po-detail [class~="bg-[var(--erp-panel-tone-f7f6f7)]"] { background-color:var(--erp-legacy-16121a) !important; }
.outlet-po-detail [class~="bg-[var(--erp-panel-tone-f7f6f8)]"] { background-color:var(--erp-legacy-16121a) !important; }
.outlet-po-detail [class~="bg-[var(--erp-panel-tone-f4f3f5)]"] { background-color:var(--erp-legacy-0c090f) !important; }
.outlet-po-detail [class~="bg-[#FFF8F8]"] { background-color:#2b1c20 !important; }
.outlet-po-detail [class~="bg-[#FFF0F0]"] { background-color:#352127 !important; }
.outlet-po-detail [class~="bg-slate-50"] { background-color:var(--erp-legacy-201a24) !important; }
.outlet-po-detail [class~="bg-gray-100"] { background-color:var(--erp-legacy-29232e) !important; }
.outlet-po-detail [class~="bg-emerald-50"] { background-color:var(--erp-legacy-221929) !important; }
.outlet-po-detail [class~="bg-emerald-100"] { background-color:var(--erp-legacy-2b2034) !important; }
.outlet-po-detail [class~="bg-red-50"] { background-color:#321e23 !important; }
.outlet-po-detail [class~="text-[var(--erp-arb-281d30)]"] { color:var(--erp-legacy-edebef) !important; }
.outlet-po-detail [class~="text-[var(--erp-arb-372a42)]"] { color:var(--erp-legacy-ded9e2) !important; }
.outlet-po-detail [class~="text-[var(--erp-legacy-7a4e73)]"] { color:#9ad4bd !important; }
.outlet-po-detail [class~="text-[#7F6D7C]"] { color:#a2b7ac !important; }
.outlet-po-detail [class~="text-[var(--erp-arb-786375)]"] { color:#b1c7bc !important; }
.outlet-po-detail [class~="text-gray-400"] { color:#a0b4a9 !important; }
.outlet-po-detail [class~="text-gray-500"] { color:#a8bcb2 !important; }
.outlet-po-detail [class~="text-gray-600"] { color:#bdcfc5 !important; }
.outlet-po-detail [class~="text-gray-700"] { color:var(--erp-legacy-ded9e2) !important; }
.outlet-po-detail [class~="text-slate-500"] { color:#a8bcb2 !important; }
.outlet-po-detail [class~="text-slate-600"] { color:#bdcfc5 !important; }
.outlet-po-detail [class~="text-slate-700"] { color:var(--erp-legacy-ded9e2) !important; }
.outlet-po-detail [class~="text-slate-900"] { color:var(--erp-legacy-edebef) !important; }
.outlet-po-detail [class~="text-emerald-950"] { color:var(--erp-legacy-e3dfe6) !important; }
.outlet-po-detail [class~="text-emerald-800"] { color:#a5e5c6 !important; }
.outlet-po-detail [class~="text-emerald-700"] { color:#9ad4bd !important; }
.outlet-po-detail [class~="text-emerald-900"] { color:var(--erp-legacy-d8d3dc) !important; }
.outlet-po-detail [class~="text-red-600"] { color:#ff9ca6 !important; }
.outlet-po-detail [class~="text-[var(--erp-arb-6d45a8)]"] { color:var(--erp-legacy-d6bcff) !important; }
.outlet-po-detail [class~="border-[var(--erp-tone-e3e0e6)]"] { border-color:var(--erp-legacy-3d3444) !important; }
.outlet-po-detail [class~="border-[var(--erp-tone-e9e7ea)]"] { border-color:var(--erp-legacy-3d3444) !important; }
.outlet-po-detail [class~="border-[var(--erp-tone-e0dce3)]"] { border-color:var(--erp-legacy-3d3444) !important; }
.outlet-po-detail [class~="border-[var(--erp-tone-dcd8e0)]"] { border-color:var(--erp-legacy-3d3444) !important; }
.outlet-po-detail [class~="border-[var(--erp-tone-ddd9e1)]"] { border-color:var(--erp-legacy-3d3444) !important; }
.outlet-po-detail [class~="border-[#BFD3CA]"] { border-color:var(--erp-legacy-3d3444) !important; }
.outlet-po-detail [class~="border-slate-200"] { border-color:var(--erp-legacy-3d3444) !important; }
.outlet-po-detail [class~="border-emerald-100"] { border-color:var(--erp-legacy-3d3444) !important; }
.outlet-po-detail [class~="border-emerald-200"] { border-color:var(--erp-legacy-3d3444) !important; }
.outlet-po-detail [class~="border-red-200"] { border-color:var(--erp-legacy-3d3444) !important; }
.outlet-po-detail [class~="border-[var(--erp-tone-d9d3dd)]"] { border-color:var(--erp-legacy-3d3444) !important; }
.outlet-po-detail .po-hero { background:linear-gradient(115deg,var(--erp-legacy-16121a) 30%,var(--erp-legacy-201a24) 100%) !important; border-color:var(--erp-legacy-362d3e) !important; }
.outlet-po-detail .po-panel { background:var(--erp-legacy-16121a) !important; border-color:var(--erp-legacy-362d3e) !important; }
.outlet-po-detail .po-panel-head { background:linear-gradient(105deg,var(--erp-legacy-201a24),var(--erp-legacy-16121a)) !important; border-color:var(--erp-legacy-362d3e) !important; }
.outlet-po-detail .po-value { color:var(--erp-legacy-edebef) !important; } .po-muted { color:#a2b7ac !important; }
.outlet-po-detail [class~="from-[var(--erp-arb-f3eeff)]"] { --tw-gradient-from:var(--erp-legacy-30233e) !important; --tw-gradient-to:rgba(48,35,62,0) !important; --tw-gradient-stops:var(--tw-gradient-from),#243247 !important; }
.outlet-po-detail { --po-panel:var(--erp-legacy-16121a); --po-soft:var(--erp-legacy-201a24); --po-line:var(--erp-legacy-362d3e); --po-text:var(--erp-legacy-edebef); --po-muted:#a2b7ac; --po-accent:#80c6ad; background-color:var(--erp-legacy-0c090f) !important; color:var(--erp-legacy-edebef) !important; color-scheme:dark; }
}
      `}</style>
      {isPaidTransaction && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-[43%] z-30 -translate-x-1/2 -translate-y-1/2 rotate-[-13deg] select-none"
        >
          <div
            className="relative flex h-[220px] w-[min(82vw,620px)] items-center justify-center border-[5px] border-[#F0263C] bg-white/[0.035] px-5 py-5 text-[#F0263C] shadow-[0_0_0_2px_rgba(240,38,60,0.16),0_12px_36px_rgba(120,0,15,0.10)] sm:h-[270px] sm:border-[7px] sm:px-9"
            style={{ opacity: 0.24 }}
          >
            <div className="absolute inset-[7px] border-2 border-[#F0263C]" />
            <div className="absolute inset-[14px] border border-dashed border-[#F0263C]/90" />
            <span className="absolute left-5 top-3 text-xl font-black sm:left-7 sm:top-4 sm:text-2xl">✦</span>
            <span className="absolute right-5 top-3 text-xl font-black sm:right-7 sm:top-4 sm:text-2xl">✦</span>
            <span className="absolute bottom-3 left-5 text-xl font-black sm:bottom-4 sm:left-7 sm:text-2xl">✦</span>
            <span className="absolute bottom-3 right-5 text-xl font-black sm:bottom-4 sm:right-7 sm:text-2xl">✦</span>

            <div className="relative flex w-full flex-col items-center justify-center text-center">
              <div className="mb-2 flex items-center gap-3 text-[10px] font-extrabold tracking-[0.42em] sm:mb-3 sm:text-xs">
                <span className="h-px w-8 bg-[#F0263C] sm:w-14" />
                PAYMENT CONFIRMED
                <span className="h-px w-8 bg-[#F0263C] sm:w-14" />
              </div>
              <p className="text-[clamp(3.4rem,11vw,6.8rem)] font-black leading-[0.92] tracking-[0.12em] drop-shadow-[0_1px_0_rgba(240,38,60,0.18)]">
                LUNAS
              </p>
              <div className="my-3 h-[3px] w-[78%] bg-[#F0263C] sm:my-4" />
              <p className="text-[9px] font-black tracking-[0.28em] sm:text-xs sm:tracking-[0.38em]">
                OFFICIALLY PAID · VERIFIED
              </p>
              <p className="mt-2 text-[8px] font-extrabold tracking-[0.2em] sm:mt-3 sm:text-[10px] sm:tracking-[0.3em]">
                PT. MITRA GARAM BOGATAMA
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="h-1 w-full bg-gradient-to-r from-[var(--erp-tone-2a1f33)] via-[#5FA18E] to-[#8EB8A9]" />
      <div className="relative z-10 mx-auto max-w-[1680px] p-4 sm:p-6 lg:p-8">
        <div className="mb-5">
          <button type="button" onClick={() => router.push("/outlet/purchase")} className="inline-flex items-center gap-2 rounded-xl border border-[var(--erp-tone-dcd8e0)] bg-card px-4 py-2.5 text-sm font-bold text-[var(--erp-arb-372a42)] shadow-sm transition hover:bg-[var(--erp-panel-tone-efedf0)] dark:border-[var(--erp-tone-3a2e43)] dark:bg-[var(--erp-tone-1c1620)] dark:text-[var(--erp-arb-e1dde5)]">
            <ArrowLeft size={17} /> Kembali ke daftar PO
          </button>
        </div>

        {/* ==================================================
            PREMIUM HEADER
        ================================================== */}

        <div className="po-hero mb-6 overflow-hidden rounded-[28px] border">
          <div className="relative overflow-hidden px-5 py-6 md:px-7">

            <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[var(--erp-tone-7a4e73)]/5" />

            <div className="pointer-events-none absolute -bottom-32 right-20 h-64 w-64 rounded-full bg-[var(--erp-tone-7a4e73)]/5" />

            <div className="relative flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">

              <div className="flex items-start gap-4">

                <button
                  type="button"
                  onClick={() =>
                    router.push(
                      "/outlet/purchase"
                    )
                  }
                  className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-[#FBFBFB] text-gray-500 transition hover:border-[#BFD3CA] hover:bg-[var(--erp-panel-tone-f3f2f4)] hover:text-[var(--erp-arb-281d30)]"
                >
                  <ArrowLeft
                    size={19}
                  />
                </button>

                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--erp-tone-7a4e73)] text-white shadow-lg shadow-[var(--erp-legacy-7a4e73)]/20">
                  <Receipt
                    size={22}
                  />
                </div>

                <div className="min-w-0">

                  <div className="mb-2 flex flex-wrap items-center gap-2">

                    {isPaidTransaction && (
                      <span className="inline-flex rotate-[-8deg] items-center rounded border-2 border-red-500/60 px-2 py-0.5 text-xs font-black tracking-widest text-red-600/70 dark:border-red-400/60 dark:text-red-400">PAID</span>
                    )}
                    <span className="rounded-full bg-[var(--erp-panel-tone-efedf0)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--erp-legacy-7a4e73)]">
                      Purchase Outlet
                    </span>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] ${statusStyle.wrapper} ${statusStyle.text}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${statusStyle.dot}`}
                      />

                      {statusStyle.label}
                    </span>

                    {changedPriceCount >
                      0 && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--erp-arb-d8c7f5)] bg-gradient-to-r from-[var(--erp-arb-f3eeff)] to-[#EAF3FF] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--erp-arb-6d45a8)]">
                        <AlertTriangle
                          size={12}
                        />
                        {changedPriceCount} Harga Berubah
                      </span>
                    )}

                  </div>

                  <h1 className="po-hero-title truncate text-2xl font-black tracking-tight md:text-3xl">
                    {purchase.number}
                  </h1>

                  <p className="mt-1 text-sm text-gray-500">
                    Detail dokumen Purchase Order Outlet
                  </p>

                </div>

              </div>

              <div className="grid grid-cols-2 gap-3 sm:flex">

                <div className="rounded-2xl border border-[var(--erp-tone-e9e7ea)] bg-[#FBFBFB] px-4 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    Items
                  </p>

                  <p className="mt-1 text-lg font-black text-[var(--erp-arb-281d30)]">
                    {items.length}
                  </p>
                </div>

                <div className="rounded-2xl border border-[var(--erp-tone-e9e7ea)] bg-[#FBFBFB] px-4 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    Total Qty
                  </p>

                  <p className="mt-1 text-lg font-black text-[var(--erp-arb-281d30)]">
                    {totalQty}
                  </p>
                </div>

                <div className="col-span-2 rounded-2xl border border-[var(--erp-tone-e0dce3)] bg-[var(--erp-panel-tone-f5f3f6)] px-5 py-3 sm:col-span-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#7F6D7C]">
                    Grand Total
                  </p>

                  <p className="mt-1 text-lg font-black text-[var(--erp-legacy-7a4e73)]">
                    Rp{" "}
                    {formatRupiah(
                      total
                    )}
                  </p>
                </div>

              </div>

            </div>
          </div>

          {/* ACTION BAR */}

          <div className="po-actions border-t px-5 py-4 md:px-7">
            <div className="flex flex-wrap items-center justify-end gap-2">

              <button
                type="button"
                onClick={
                  handleExportPDF
                }
                disabled={
                  exporting
                }
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 text-xs font-bold text-red-600 transition hover:bg-red-100 disabled:opacity-50"
              >
                {exporting ? (
                  <RefreshCw
                    size={16}
                    className="animate-spin"
                  />
                ) : (
                  <FileText
                    size={16}
                  />
                )}

                {exporting
                  ? "Membuat PDF..."
                  : "Export PDF"}
              </button>

              <button
                type="button"
                onClick={() =>
                  void handleCopyWhatsApp()
                }
                disabled={
                  items.length === 0 ||
                  copyingWhatsApp
                }
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-card px-4 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                title="Salin pesan WhatsApp"
              >
                {copyingWhatsApp ? (
                  <Check
                    size={16}
                    className="text-emerald-600"
                  />
                ) : (
                  <Copy size={16} />
                )}

                {copyingWhatsApp
                  ? "Tersalin"
                  : "Salin"}
              </button>

              <button
                type="button"
                onClick={handleWhatsApp}
                disabled={items.length === 0}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <MessageCircle size={16} />
                WhatsApp
              </button>

              {canPayment && (
                <button
                  type="button"
                  onClick={handlePayment}
                  title="Payment Purchase TEMPO - Admin Pusat"
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-bold text-white shadow-[0_6px_18px_rgba(37,99,235,0.18)] transition hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-[0_9px_24px_rgba(37,99,235,0.24)] active:translate-y-0"
                >
                  <CreditCard size={16} />
                  Payment
                </button>
              )}

              {canApprove && (
                <button
                  type="button"
                  onClick={
                    handleApprove
                  }
                  disabled={
                    approving ||
                    saving ||
                    deleting ||
                    exporting
                  }
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50"
                >
                  {approving ? (
                    <RefreshCw
                      size={16}
                      className="animate-spin"
                    />
                  ) : (
                    <CheckCircle2
                      size={16}
                    />
                  )}

                  {approving
                    ? "Approving..."
                    : "Approve PO"}
                </button>
              )}

              {!isFinance &&
                (String(purchase.status || "").trim().toUpperCase() === "DRAFT" ||
                  (!isOutletUser && String(purchase.status || "").trim().toUpperCase() === "APPROVED")) && (
                <button
                  type="button"
                  onClick={() => router.push(`/outlet/purchase/${id}/edit`)}
                  disabled={deleting || saving || approving || exporting}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-xs font-bold text-white transition hover:bg-emerald-800 disabled:opacity-50"
                >
                  <Pencil size={16} />
                  Edit PO
                </button>
              )}

              {!isFinance &&
                (String(purchase.status || "").trim().toUpperCase() === "DRAFT" ||
                  (!isOutletUser && String(purchase.status || "").trim().toUpperCase() === "APPROVED")) && (
                <button
                  type="button"
                  onClick={
                    handleDelete
                  }
                  disabled={
                    deleting ||
                    saving ||
                    approving ||
                    exporting
                  }
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-red-600 px-4 text-xs font-bold text-white transition hover:bg-red-700 disabled:opacity-50"
                >
                  {deleting ? (
                    <RefreshCw
                      size={16}
                      className="animate-spin"
                    />
                  ) : (
                    <Trash2
                      size={16}
                    />
                  )}

                  {deleting
                    ? "Menghapus..."
                    : "Hapus"}
                </button>
              )}

            </div>
          </div>
        </div>

        {/* ==================================================
            CONTENT
        ================================================== */}

        {/* Reference layout: document metrics and full-width status progress. */}
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
          {[
            { label: "Jumlah Barang", value: String(items.length), caption: "Item dalam PO", icon: Package, tone: "#794571" },
            { label: "Total Qty", value: String(totalQty), caption: "Kuantitas pesanan", icon: ShoppingCart, tone: "#b47736" },
            { label: "Metode Bayar", value: purchase.paymentMethod || "-", caption: "Pembayaran", icon: CreditCard, tone: "#5279a1" },
            { label: "Nilai Purchase", value: `Rp ${formatRupiah(total)}`, caption: "Grand total PO", icon: Receipt, tone: "#7956a4" },
          ].map(({label, value, caption, icon: Icon, tone}) => (
            <div key={label} className="po-metric flex min-w-0 flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="po-muted text-[10px] font-black uppercase tracking-wider">{label}</span>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl" style={{color:tone, backgroundColor:`${tone}20`}}><Icon size={20} /></span>
              </div>
              <div className="po-value break-words text-xl font-black tracking-tight">{value}</div>
              <span className="po-muted text-xs">{caption}</span>
            </div>
          ))}
        </div>
        <section className="po-panel mb-6 overflow-hidden rounded-[28px] border">
          <div className="po-panel-head flex flex-wrap items-center justify-between gap-3 border-b px-5 py-5 md:px-7">
            <div><h2 className="po-value text-lg font-black">Status Purchase Order</h2><p className="po-muted mt-1 text-sm">Progress dokumen PO Outlet</p></div>
            <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold ${statusStyle.wrapper} ${statusStyle.text}`}><span className={`h-2 w-2 rounded-full ${statusStyle.dot}`} />{statusStyle.label}</span>
          </div>
          <div className="overflow-x-auto px-5 py-6 md:px-8">
            <div className="flex min-w-[520px] items-start">
              {["DRAFT", "APPROVED", "RECEIVED", "COMPLETED"].map((step, index, steps) => {
                const current = steps.indexOf(displayPurchaseStatus);
                const active = current >= index;
                return (
                  <div key={step} className="relative flex flex-1 flex-col items-center gap-2">
                    {index < steps.length - 1 && <span className={`absolute left-1/2 top-5 h-0.5 w-full ${current > index ? "bg-[#5FA18E]" : "bg-[#8BA99C]/30"}`} />}
                    <span className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 ${active ? "border-[var(--erp-tone-794571)] bg-[var(--erp-tone-794571)] text-white" : "border-[#8BA99C]/40 bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-arb-786375)] dark:bg-[var(--erp-tone-201a24)]"}`}>{current > index ? <Check size={18} /> : <span className="text-sm font-black">{index + 1}</span>}</span>
                    <span className={`text-xs font-black ${active ? "po-value" : "po-muted"}`}>{step}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <div className="grid gap-6">

          {/* ==================================================
              LEFT
          ================================================== */}

          <div className="min-w-0 space-y-6">
            {/* Read-only document information */}
            <section className="po-panel overflow-hidden rounded-[28px] border">
              <div className="po-panel-head flex items-center gap-3 border-b px-5 py-6 md:px-7">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-700 text-white"><FileText size={21} /></div>
                <div>
                  <h2 className="text-lg font-bold text-emerald-950 dark:text-emerald-100">Informasi Purchase Order</h2>
                  <p className="text-xs text-emerald-700 dark:text-emerald-300">Detail dokumen PO outlet</p>
                </div>
              </div>
              <div className="grid gap-x-8 gap-y-5 p-5 sm:grid-cols-2 md:p-7">
                {[
                  { label: "Nomor PO", value: purchase.number, icon: Receipt },
                  { label: "Tanggal PO", value: formatPurchaseDate(purchase.purchaseDate), icon: CalendarDays },
                  { label: "Outlet", value: purchase.outlet?.name || "-", icon: Building2 },
                  { label: "Supplier", value: purchase.supplier?.name || "-", icon: UserRound },
                  { label: "Metode pembayaran", value: purchase.paymentMethod || "-", icon: CreditCard },
                  { label: "Tanggal dibuat", value: formatPurchaseDate(purchase.createdAt), icon: CalendarDays },
                ].map(({ label, value, icon: Icon }) => (
                  <div key={label} className="flex min-w-0 items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"><Icon size={17} /></div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</p>
                      <p className="mt-1 break-words text-sm font-bold text-slate-900 dark:text-slate-100">{value}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Read-only order lines: editing is available on the edit page only. */}
            <section className="po-panel overflow-hidden rounded-[28px] border">
              <div className="po-panel-head flex flex-wrap items-center justify-between gap-3 border-b px-5 py-6 md:px-7">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"><Package size={21} /></div>
                  <div>
                    <h2 className="text-lg font-bold text-emerald-950 dark:text-emerald-100">Rincian Barang</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Daftar barang dalam Purchase Order</p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">{items.length} item</span>
              </div>
              <div className="overflow-x-auto">
                <table className="po-table w-full min-w-[650px] text-sm">
                  <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                    <tr>
                      <th className="px-5 py-4">No.</th>
                      <th className="px-5 py-4">Barang</th>
                      <th className="px-5 py-4 text-right">Qty</th>
                      <th className="px-5 py-4 text-right">Harga satuan</th>
                      <th className="px-5 py-4 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {items.length === 0 ? (
                      <tr><td colSpan={5} className="px-5 py-12 text-center text-slate-500">Belum ada barang dalam PO ini.</td></tr>
                    ) : items.map((item, index) => (
                      <tr key={item.id ?? item.barangId} className="transition hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20">
                        <td className="px-5 py-5 text-slate-500 dark:text-slate-400">{index + 1}</td>
                        <td className="px-5 py-5">
                          <p className="font-bold text-slate-900 dark:text-slate-100">{item.barang.name}</p>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{item.barang.code}</p>
                        </td>
                        <td className="whitespace-nowrap px-5 py-5 text-right font-semibold text-slate-700 dark:text-slate-200">{displayPurchaseQty(toNumber(item.qty), item.barang.unit)} {item.barang.unit}</td>
                        <td className="whitespace-nowrap px-5 py-5 text-right text-slate-700 dark:text-slate-200">Rp {formatRupiah(item.price)}</td>
                        <td className="whitespace-nowrap px-5 py-5 text-right font-bold text-emerald-800 dark:text-emerald-300">Rp {formatRupiah(calculateSubtotal(item))}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-emerald-100 bg-emerald-50/70 dark:border-emerald-950 dark:bg-emerald-950/40">
                    <tr>
                      <td colSpan={4} className="px-5 py-5 text-right text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">Grand Total</td>
                      <td className="whitespace-nowrap px-5 py-5 text-right text-lg font-black text-emerald-900 dark:text-emerald-200">Rp {formatRupiah(total)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>

            {remarks.trim() && (
              <section className="rounded-3xl border border-emerald-100 bg-card p-5 shadow-sm dark:border-emerald-950 dark:bg-slate-900 md:p-7">
                <div className="mb-3 flex items-center gap-2 text-emerald-800 dark:text-emerald-300"><MessageSquare size={19} /><h2 className="font-bold">Keterangan PO</h2></div>
                <p className="whitespace-pre-wrap text-sm leading-6 text-slate-600 dark:text-slate-300">{remarks}</p>
              </section>
            )}
          </div>



        </div>

        {/* ==================================================
            MOBILE / BOTTOM ACTION
        ================================================== */}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end xl:hidden">


          <button
            type="button"
            onClick={
              handleExportPDF
            }
            disabled={
              exporting
            }
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-red-600 px-5 text-sm font-bold text-white"
          >
            {exporting ? (
              <RefreshCw
                size={17}
                className="animate-spin"
              />
            ) : (
              <FileText
                size={17}
              />
            )}

            Export PDF
          </button>


        </div>

        {/* ==================================================
            COMMENT / DISKUSI PURCHASE OUTLET
            Render langsung di bawah seluruh detail Purchase.
            Tidak mengubah data/database Purchase.
        ================================================== */}

        <PurchaseOutletCommentSection purchaseId={id} />

        {paymentModalOpen && purchase && (
          <PurchaseOutletPaymentModal
            purchaseId={purchase.id}
            purchaseNumber={purchase.number}
            onClose={() => setPaymentModalOpen(false)}
            onSuccess={() => {
              setPaymentModalOpen(false);
              loadData();
            }}
          />
        )}

      </div>
    </div>
  );
}

type User = {
  id: number;
  fullname: string;
  role: string;
  outletId?: number | null;
  active?: boolean;
};

type Mention = {
  id: number;
  userId: number;
  createdAt: string;
  user: User;
};

type Comment = {
  id: number;
  comment: string;
  createdAt: string;
  user: User;
  mentions?: Mention[];

  // Foto komentar. Backend dapat mengembalikan salah satu nama field berikut.
  photo?: string | null;
  photoUrl?: string | null;
  imageUrl?: string | null;
  attachmentUrl?: string | null;
  image?: string | null;
  fileUrl?: string | null;
  filePath?: string | null;
};

type CommentPurchase = {
  id: number;
  number: string;
  outletId: number;
  outlet?: {
    id: number;
    code: string;
    name: string;
  } | null;
};

type SelectedMention = {
  id: number;
  fullname: string;
  token: string;
};

type MeApiResponse = {
  success?: boolean;
  data?: {
    id?: number;
    fullname?: string;
    name?: string;
    username?: string;
    role?: string;
    outletId?: number | null;
  };
  user?: {
    id?: number;
    fullname?: string;
    name?: string;
    username?: string;
    role?: string;
    outletId?: number | null;
  };
  id?: number;
};

// =====================================================
// COMPONENT
// =====================================================

function PurchaseOutletCommentSection({
  purchaseId,
}: {
  purchaseId: string | number;
}) {
  const router = useRouter();
  const id = String(purchaseId);

  const textareaRef =
    useRef<HTMLTextAreaElement | null>(null);

  // =====================================================
  // STATE
  // =====================================================

  const [purchase, setPurchase] =
    useState<CommentPurchase | null>(null);

  const [comments, setComments] =
    useState<Comment[]>([]);

  const [comment, setComment] =
    useState("");

  const [commentPhoto, setCommentPhoto] =
    useState<{ url: string; name: string } | null>(null);

  // Foto komentar dibuka di modal aplikasi, bukan tab/browser baru.
  const [selectedPhoto, setSelectedPhoto] =
    useState<{ url: string; name: string } | null>(null);

  const [commentPhotoLoading, setCommentPhotoLoading] =
    useState(false);
    useState(false);

  const commentPhotoInputRef =
    useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [sending, setSending] =
    useState(false);

  // =====================================================
  // CURRENT USER
  // =====================================================

  const [currentUserId, setCurrentUserId] =
    useState<number | null>(null);

  const [loadingCurrentUser, setLoadingCurrentUser] =
    useState(false);

  const [deletingCommentId, setDeletingCommentId] =
    useState<number | null>(null);

  // =====================================================
  // MENTION STATE
  // =====================================================

  const [mentionUsers, setMentionUsers] =
    useState<User[]>([]);

  const [mentionLoading, setMentionLoading] =
    useState(false);

  const [showMentionDropdown, setShowMentionDropdown] =
    useState(false);

  const [mentionQuery, setMentionQuery] =
    useState("");

  const [mentionStart, setMentionStart] =
    useState<number | null>(null);

  const [selectedMentions, setSelectedMentions] =
    useState<SelectedMention[]>([]);

  const [activeMentionIndex, setActiveMentionIndex] =
    useState(0);

  // =====================================================
  // LOAD
  // =====================================================

  useEffect(() => {
    void loadData();
    void loadMentionUsers();
    void loadCurrentUser();
  }, [id]);

  // =====================================================
  // LOAD CURRENT USER
  // =====================================================

  async function loadCurrentUser() {
    try {
      setLoadingCurrentUser(true);

      const res = await fetch("/api/me", {
        method: "GET",
        cache: "no-store",
        credentials: "include",
        headers: {
          Accept: "application/json",
        },
      });

      if (!res.ok) {
        setCurrentUserId(null);
        return;
      }

      const json =
        (await res.json()) as MeApiResponse;

      const user =
        json.data ||
        json.user ||
        json;

      const userId = Number(user?.id);

      if (
        Number.isInteger(userId) &&
        userId > 0
      ) {
        setCurrentUserId(userId);
      } else {
        setCurrentUserId(null);
      }
    } catch (error) {
      console.error(
        "LOAD CURRENT USER ERROR:",
        error
      );

      setCurrentUserId(null);
    } finally {
      setLoadingCurrentUser(false);
    }
  }

  // =====================================================
  // LOAD DATA
  // =====================================================

  async function loadData() {
    try {
      setLoading(true);

      // ===============================================
      // PURCHASE
      // ===============================================

      const purchaseRes =
        await fetch(
          `/api/outlet/purchase/${id}`,
          {
            cache: "no-store",
            credentials: "include",
            headers: {
              Accept: "application/json",
            },
          }
        );

      const purchaseJson =
        await purchaseRes.json();

      if (
        !purchaseRes.ok ||
        !purchaseJson.success
      ) {
        alert(
          purchaseJson.message ||
            "Purchase Outlet tidak ditemukan"
        );

        router.push(
          "/outlet/purchase"
        );

        return;
      }

      setPurchase(
        purchaseJson.data
      );

      // ===============================================
      // COMMENTS
      // ===============================================

      const commentRes =
        await fetch(
          `/api/outlet/purchase/${id}/comment`,
          {
            method: "GET",
            cache: "no-store",
            credentials: "include",
            headers: {
              Accept: "application/json",
            },
          }
        );

      const commentJson =
        await commentRes.json();

      if (
        !commentRes.ok ||
        !commentJson.success
      ) {
        alert(
          commentJson.message ||
            "Gagal mengambil komentar"
        );

        return;
      }

      // =================================================
      // IMPORTANT
      // API COMMENT JUGA MENGEMBALIKAN currentUserId
      // =================================================

      const apiCurrentUserId =
        Number(
          commentJson.currentUserId
        );

      if (
        Number.isInteger(
          apiCurrentUserId
        ) &&
        apiCurrentUserId > 0
      ) {
        setCurrentUserId(
          apiCurrentUserId
        );
      }

      // =================================================
      // NORMALIZE COMMENTS
      // =================================================

      const rawComments =
        Array.isArray(
          commentJson.data
        )
          ? commentJson.data
          : [];

      const normalizedComments: Comment[] =
        rawComments.map(
          (item: any) => ({
            ...item,

            id: Number(
              item?.id
            ),

            user: item?.user
              ? {
                  ...item.user,
                  id: Number(
                    item.user.id
                  ),
                }
              : item.user,

            photo:
              item?.photo ??
              item?.photoUrl ??
              item?.imageUrl ??
              item?.attachmentUrl ??
              item?.image ??
              item?.fileUrl ??
              item?.filePath ??
              null,

            photoUrl:
              item?.photoUrl ??
              null,

            imageUrl:
              item?.imageUrl ??
              null,

            attachmentUrl:
              item?.attachmentUrl ??
              null,

            mentions:
              Array.isArray(
                item?.mentions
              )
                ? item.mentions.map(
                    (mention: any) => ({
                      ...mention,
                      id: Number(
                        mention?.id
                      ),
                      userId: Number(
                        mention?.userId
                      ),
                      user:
                        mention?.user
                          ? {
                              ...mention.user,
                              id: Number(
                                mention.user.id
                              ),
                            }
                          : mention.user,
                    })
                  )
                : [],
          })
        );

      setComments(
        normalizedComments
      );
    } catch (error) {
      console.error(
        "LOAD OUTLET PURCHASE COMMENT ERROR:",
        error
      );

      alert(
        "Gagal mengambil data komentar Purchase Outlet"
      );
    } finally {
      setLoading(false);
    }
  }

  // =====================================================
  // DELETE COMMENT
  // =====================================================

  async function handleDeleteComment(
    item: Comment
  ) {
    const commentUserId =
      Number(
        item?.user?.id
      );

    const loggedInUserId =
      Number(
        currentUserId
      );

    // =================================================
    // USER BELUM TERBACA
    // =================================================

    if (loadingCurrentUser) {
      alert(
        "Data user sedang dimuat. Silakan coba lagi."
      );
      return;
    }

    // =================================================
    // SESSION USER TIDAK TERSEDIA
    // =================================================

    if (
      !Number.isInteger(
        loggedInUserId
      ) ||
      loggedInUserId <= 0
    ) {
      alert(
        "Data user belum tersedia. Silakan login ulang atau refresh halaman."
      );
      return;
    }

    // =================================================
    // HANYA PEMILIK KOMENTAR
    // =================================================

    if (
      !Number.isInteger(
        commentUserId
      ) ||
      commentUserId !==
        loggedInUserId
    ) {
      alert(
        "Anda hanya dapat menghapus komentar yang Anda buat."
      );
      return;
    }

    // =================================================
    // PREVENT DOUBLE DELETE
    // =================================================

    if (
      deletingCommentId !== null
    ) {
      return;
    }

    const confirmed =
      window.confirm(
        "Hapus komentar ini?\n\nKomentar yang sudah dihapus tidak dapat dikembalikan."
      );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingCommentId(
        Number(item.id)
      );

      const deleteUrl =
        `/api/outlet/purchase/${encodeURIComponent(
          id
        )}/comment/${encodeURIComponent(
          String(item.id)
        )}`;

      const res =
        await fetch(
          deleteUrl,
          {
            method: "DELETE",
            credentials: "include",
            cache: "no-store",
            headers: {
              Accept:
                "application/json",
            },
          }
        );

      const json =
        await res.json().catch(
          () => null
        );

      if (
        !res.ok ||
        !json?.success
      ) {
        alert(
          json?.message ||
            "Gagal menghapus komentar"
        );

        return;
      }

      // =================================================
      // REMOVE FROM UI
      // =================================================

      setComments(
        (current) =>
          current.filter(
            (commentItem) =>
              Number(
                commentItem.id
              ) !==
              Number(item.id)
          )
      );
    } catch (error) {
      console.error(
        "DELETE OUTLET PURCHASE COMMENT ERROR:",
        error
      );

      alert(
        "Terjadi kesalahan saat menghapus komentar."
      );
    } finally {
      setDeletingCommentId(
        null
      );
    }
  }

  // =====================================================
  // LOAD MENTION USERS
  // =====================================================

  async function loadMentionUsers() {
    try {
      setMentionLoading(true);

      const res =
        await fetch(
          "/api/user/online",
          {
            cache: "no-store",
            credentials: "include",
            headers: {
              Accept: "application/json",
            },
          }
        );

      const json =
        await res.json();

      if (
        !res.ok ||
        !json.success
      ) {
        return;
      }

      const rawUsers =
        Array.isArray(
          json.data
        )
          ? json.data
          : Array.isArray(
                json.users
              )
            ? json.users
            : [];

      const normalized: User[] =
        rawUsers
          .map(
            (item: any) => ({
              id: Number(
                item?.id
              ),

              fullname:
                String(
                  item?.fullname ??
                    item?.name ??
                    item?.username ??
                    "User"
                ),

              role:
                String(
                  item?.role ??
                    "-"
                ),

              outletId:
                item?.outletId ??
                null,

              active:
                item?.active ??
                true,
            })
          )
          .filter(
            (item: User) =>
              Number.isInteger(
                item.id
              ) &&
              item.id > 0 &&
              item.active !== false
          );

      const unique =
        Array.from(
          new Map(
            normalized.map(
              (item) => [
                item.id,
                item,
              ]
            )
          ).values()
        );

      setMentionUsers(
        unique
      );
    } catch (error) {
      console.error(
        "LOAD MENTION USERS ERROR:",
        error
      );
    } finally {
      setMentionLoading(false);
    }
  }

  // =====================================================
  // FILTER MENTION USERS
  // =====================================================

  const filteredMentionUsers =
    useMemo(() => {
      const query =
        mentionQuery
          .trim()
          .toLowerCase();

      return mentionUsers
        .filter(
          (user) =>
            !selectedMentions.some(
              (selected) =>
                selected.id ===
                user.id
            )
        )
        .filter(
          (user) => {
            if (!query) {
              return true;
            }

            return (
              user.fullname
                .toLowerCase()
                .includes(query) ||
              user.role
                .toLowerCase()
                .includes(query)
            );
          }
        )
        .slice(0, 8);
    }, [
      mentionUsers,
      mentionQuery,
      selectedMentions,
    ]);

  // =====================================================
  // DETECT MENTION
  // =====================================================

  function detectMention(
    value: string,
    cursorPosition: number
  ) {
    const beforeCursor =
      value.slice(
        0,
        cursorPosition
      );

    const match =
      beforeCursor.match(
        /(^|\s)@([^\s@]*)$/
      );

    if (!match) {
      setShowMentionDropdown(
        false
      );

      setMentionStart(
        null
      );

      return;
    }

    const query =
      match[2] || "";

    const start =
      cursorPosition -
      query.length -
      1;

    setMentionStart(
      start
    );

    setMentionQuery(
      query
    );

    setActiveMentionIndex(
      0
    );

    setShowMentionDropdown(
      true
    );
  }

  // =====================================================
  // COMMENT CHANGE
  // =====================================================

  function handleCommentChange(
    value: string,
    cursorPosition: number
  ) {
    setComment(
      value
    );

    detectMention(
      value,
      cursorPosition
    );
  }

  // =====================================================
  // TEXTAREA CLICK
  // =====================================================

  function handleTextareaClick() {
    const textarea =
      textareaRef.current;

    if (!textarea) {
      return;
    }

    detectMention(
      textarea.value,
      textarea.selectionStart
    );
  }

  // =====================================================
  // TEXTAREA KEYUP
  // =====================================================

  function handleTextareaKeyUp(
    e: KeyboardEvent<HTMLTextAreaElement>
  ) {
    if (
      e.key === "ArrowUp" ||
      e.key === "ArrowDown" ||
      e.key === "Enter" ||
      e.key === "Escape"
    ) {
      return;
    }

    const textarea =
      textareaRef.current;

    if (!textarea) {
      return;
    }

    detectMention(
      textarea.value,
      textarea.selectionStart
    );
  }

  // =====================================================
  // SELECT MENTION
  // =====================================================

  function selectMention(
    user: User
  ) {
    const textarea =
      textareaRef.current;

    if (
      !textarea ||
      mentionStart === null
    ) {
      return;
    }

    const cursorPosition =
      textarea.selectionStart;

    const beforeMention =
      comment.slice(
        0,
        mentionStart
      );

    const afterCursor =
      comment.slice(
        cursorPosition
      );

    const token =
      `@${user.fullname}`;

    const nextComment =
      `${beforeMention}${token} ${afterCursor}`;

    setComment(
      nextComment
    );

    setSelectedMentions(
      (current) => [
        ...current,
        {
          id: user.id,
          fullname:
            user.fullname,
          token,
        },
      ]
    );

    setShowMentionDropdown(
      false
    );

    setMentionQuery(
      ""
    );

    setMentionStart(
      null
    );

    setActiveMentionIndex(
      0
    );

    requestAnimationFrame(
      () => {
        const nextPosition =
          beforeMention.length +
          token.length +
          1;

        textarea.focus();

        textarea.setSelectionRange(
          nextPosition,
          nextPosition
        );
      }
    );
  }

  // =====================================================
  // REMOVE SELECTED MENTION
  // =====================================================

  function removeMention(
    mention: SelectedMention
  ) {
    const index =
      comment.indexOf(
        mention.token
      );

    if (index === -1) {
      setSelectedMentions(
        (current) =>
          current.filter(
            (item) =>
              item.id !==
              mention.id
          )
      );

      return;
    }

    const before =
      comment.slice(
        0,
        index
      );

    const after =
      comment.slice(
        index +
          mention.token.length
      );

    const nextComment =
      `${before}${after}`
        .replace(
          `${mention.token} `,
          ""
        )
        .replace(
          `${mention.token}`,
          ""
        );

    setComment(
      nextComment
    );

    setSelectedMentions(
      (current) =>
        current.filter(
          (item) =>
            item.id !==
            mention.id
        )
    );
  }

  // =====================================================
  // GET VALID MENTION IDS
  // =====================================================

  function getValidMentionIds(
    text: string
  ) {
    return selectedMentions
      .filter(
        (mention) =>
          text.includes(
            mention.token
          )
      )
      .map(
        (mention) =>
          mention.id
      );
  }

  // =====================================================
  // MENTION KEYBOARD
  // =====================================================

  function handleMentionKeyDown(
    e: KeyboardEvent<HTMLTextAreaElement>
  ) {
    if (
      !showMentionDropdown ||
      filteredMentionUsers.length ===
        0
    ) {
      return;
    }

    if (
      e.key === "ArrowDown"
    ) {
      e.preventDefault();

      setActiveMentionIndex(
        (current) =>
          current >=
          filteredMentionUsers.length -
            1
            ? 0
            : current + 1
      );

      return;
    }

    if (
      e.key === "ArrowUp"
    ) {
      e.preventDefault();

      setActiveMentionIndex(
        (current) =>
          current <= 0
            ? filteredMentionUsers.length -
              1
            : current - 1
      );

      return;
    }

    if (
      e.key === "Enter"
    ) {
      e.preventDefault();

      const selected =
        filteredMentionUsers[
          activeMentionIndex
        ];

      if (selected) {
        selectMention(
          selected
        );
      }

      return;
    }

    if (
      e.key === "Escape"
    ) {
      e.preventDefault();

      setShowMentionDropdown(
        false
      );

      return;
    }
  }

  // =====================================================
  // FORMAT DATE
  // =====================================================

  function formatDate(
    value: string
  ) {
    try {
      return new Date(
        value
      ).toLocaleString(
        "id-ID",
        {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }
      );
    } catch {
      return value;
    }
  }

  // =====================================================
  // ROLE LABEL
  // =====================================================

  function roleLabel(
    role: string
  ) {
    switch (role) {
      case "ADMIN":
        return "Admin";

      case "MANAGER":
        return "Manager";

      case "PURCHASING":
        return "Purchasing";

      case "OUTLET_ADMIN":
        return "Outlet Admin";

      case "KASIR":
        return "Kasir";

      case "STAFF_MANUFACTURE":
        return "Staff Manufacture";

      default:
        return role;
    }
  }

  // =====================================================
  // ESCAPE REGEX
  // =====================================================

  function escapeRegExp(
    value: string
  ) {
    return value.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&"
    );
  }

  // =====================================================
  // COMMENT PHOTO / IMAGE
  // =====================================================
  // Backend versi berbeda dapat menggunakan nama field foto yang berbeda.
  // Helper ini menjaga kompatibilitas tanpa mengubah struktur komentar lama.

  function getCommentPhotoUrl(
    item: Comment
  ): string | null {
    const candidates = [
      item?.photo,
      item?.photoUrl,
      (item as any)?.photo_url,
      (item as any)?.image_url,
      item?.imageUrl,
      item?.attachmentUrl,
      item?.image,
      item?.fileUrl,
      item?.filePath,
    ];

    for (const candidate of candidates) {
      if (typeof candidate !== "string") {
        continue;
      }

      const value = candidate.trim();

      if (!value) {
        continue;
      }

      // Data URL / URL absolut langsung dipakai.
      if (
        value.startsWith("data:") ||
        value.startsWith("blob:") ||
        value.startsWith("http://") ||
        value.startsWith("https://") ||
        value.startsWith("/")
      ) {
        return value;
      }

      // Path relatif dari backend dibuat menjadi URL root.
      return `/${value.replace(/^\/+/, "")}`;
    }

    return null;
  }

  function isImageFileUrl(
    url: string
  ): boolean {
    if (url.startsWith("data:image/")) {
      return true;
    }

    const cleanUrl = url
      .split("?")[0]
      .split("#")[0]
      .toLowerCase();

    return /\.(jpg|jpeg|png|gif|webp|bmp|svg|avif)$/i.test(
      cleanUrl
    );
  }

  // =====================================================
  // COMMENT PHOTO UPLOAD (mengikuti pola halaman Barang Masuk)
  // =====================================================

  async function compressCommentPhoto(file: File): Promise<File> {
    if (!file.type.startsWith("image/")) {
      throw new Error("File yang dipilih harus berupa gambar.");
    }

    if (typeof createImageBitmap !== "function") {
      // Browser lama: upload file asli, backend tetap memvalidasi tipe/ukuran.
      return file;
    }

    const bitmap = await createImageBitmap(file);
    const maxDimension = 1600;
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");

    if (!context) {
      bitmap.close();
      throw new Error("Browser tidak mendukung pemrosesan gambar.");
    }

    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => result ? resolve(result) : reject(new Error("Gagal memproses foto.")),
        "image/jpeg",
        0.82
      );
    });
    canvas.width = 1;
    canvas.height = 1;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  }

  async function uploadCommentPhoto(file: File): Promise<string> {
    const compressedFile = await compressCommentPhoto(file);
    const formData = new FormData();
    formData.append("file", compressedFile);

    // Endpoint upload dipisah dari endpoint komentar, seperti halaman Barang Masuk.
    const response = await fetch(
      `/api/outlet/purchase/${encodeURIComponent(id)}/comment/image`,
      { method: "POST", credentials: "include", body: formData }
    );
    const json = await response.json().catch(() => ({}));
    if (!response.ok || json?.success === false) {
      throw new Error(json?.message || json?.error || "Gagal mengunggah foto komentar.");
    }

    const payload = json?.data ?? json?.file ?? json?.image ?? json;
    const url = payload?.url ?? payload?.imageUrl ?? payload?.image_url ??
      payload?.photoUrl ?? payload?.photo_url ?? payload?.fileUrl ??
      payload?.filePath ?? payload?.path ?? payload?.photo ??
      json?.url ?? json?.imageUrl ?? json?.photoUrl ?? json?.fileUrl ?? json?.path;

    if (typeof url !== "string" || !url.trim()) {
      throw new Error("Foto berhasil diproses, tetapi URL foto tidak ditemukan dari respons API.");
    }
    return url.trim();
  }

  async function handleCommentPhotoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      alert("File yang dipilih harus berupa gambar.");
      event.target.value = "";
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      alert("Ukuran foto maksimal 15 MB.");
      event.target.value = "";
      return;
    }

    try {
      setCommentPhotoLoading(true);
      const url = await uploadCommentPhoto(file);
      setCommentPhoto({ url, name: file.name });
    } catch (error) {
      console.error("UPLOAD PURCHASE COMMENT PHOTO ERROR:", error);
      alert(error instanceof Error ? error.message : "Gagal mengunggah foto komentar.");
      event.target.value = "";
    } finally {
      setCommentPhotoLoading(false);
    }
  }

  // =====================================================
  // RENDER COMMENT WITH MENTIONS
  // =====================================================

  function renderCommentText(
    item: Comment
  ) {
    const mentions =
      item.mentions || [];

    if (
      mentions.length ===
      0
    ) {
      return item.comment;
    }

    const mentionNames =
      mentions
        .map(
          (mention) =>
            `@${mention.user.fullname}`
        )
        .filter(Boolean);

    if (
      mentionNames.length ===
      0
    ) {
      return item.comment;
    }

    const pattern =
      new RegExp(
        `(${mentionNames
          .map(escapeRegExp)
          .join("|")})`,
        "gi"
      );

    const parts =
      item.comment.split(
        pattern
      );

    return parts.map(
      (part, index) => {
        const isMention =
          mentionNames.some(
            (name) =>
              name.toLowerCase() ===
              part.toLowerCase()
          );

        if (!isMention) {
          return (
            <span
              key={index}
            >
              {part}
            </span>
          );
        }

        return (
          <span
            key={index}
            className="rounded-md bg-[var(--erp-panel-tone-efedf0)] px-1.5 py-0.5 font-semibold text-[var(--erp-legacy-7a4e73)]"
          >
            {part}
          </span>
        );
      }
    );
  }

  // =====================================================
  // SEND COMMENT
  // =====================================================

  async function handleSendComment() {
    const value =
      comment.trim();

    if (!value && !commentPhoto) {
      alert("Tulis komentar atau lampirkan foto terlebih dahulu.");
      return;
    }

    if (
      value.length > 2000
    ) {
      alert(
        "Komentar maksimal 2000 karakter"
      );

      return;
    }

    if (sending || commentPhotoLoading) {
      return;
    }

    try {
      setSending(true);

      const mentionedUserIds =
        getValidMentionIds(
          value
        );

      const res =
        await fetch(
          `/api/outlet/purchase/${id}/comment`,
          {
            method: "POST",
            credentials: "include",
            headers: {
              "Content-Type":
                "application/json",
              Accept:
                "application/json",
            },
            body: JSON.stringify({
              comment: value,
              // Field foto dikirim terpisah dari teks; dua nama field
              // disediakan untuk kompatibilitas API yang sudah ada.
              photo: commentPhoto?.url ?? null,
              photoUrl: commentPhoto?.url ?? null,
              mentionedUserIds,
            }),
          }
        );

      const json =
        await res.json();

      if (
        !res.ok ||
        !json.success
      ) {
        alert(
          json.message ||
            "Gagal menambahkan komentar"
        );

        return;
      }

      if (json.data) {
        const newComment =
          {
            ...json.data,
            id: Number(
              json.data.id
            ),
            user:
              json.data.user
                ? {
                    ...json.data.user,
                    id: Number(
                      json.data.user.id
                    ),
                  }
                : json.data.user,
            photo:
              json.data.photo ??
              json.data.photoUrl ??
              commentPhoto?.url ??
              json.data.imageUrl ??
              json.data.attachmentUrl ??
              json.data.image ??
              json.data.fileUrl ??
              json.data.filePath ??
              null,
            photoUrl:
              json.data.photoUrl ??
              commentPhoto?.url ??
              null,
            imageUrl:
              json.data.imageUrl ??
              null,
            attachmentUrl:
              json.data.attachmentUrl ??
              null,
          };

        setComments(
          (current) => [
            ...current,
            newComment,
          ]
        );
      } else {
        await loadData();
      }

      setComment("");
      setCommentPhoto(null);
      if (commentPhotoInputRef.current) {
        commentPhotoInputRef.current.value = "";
      }

      setSelectedMentions(
        []
      );

      setShowMentionDropdown(
        false
      );

      setMentionQuery(
        ""
      );

      setMentionStart(
        null
      );
    } catch (error) {
      console.error(
        "SEND OUTLET PURCHASE COMMENT ERROR:",
        error
      );

      alert(
        "Terjadi kesalahan saat menambahkan komentar"
      );
    } finally {
      setSending(false);
    }
  }

  // =====================================================
  // ENTER TO SEND / MENTION NAVIGATION
  // =====================================================

  function handleKeyDown(
    e: KeyboardEvent<HTMLTextAreaElement>
  ) {
    if (
      showMentionDropdown &&
      filteredMentionUsers.length >
        0
    ) {
      if (
        e.key === "ArrowDown" ||
        e.key === "ArrowUp" ||
        e.key === "Enter" ||
        e.key === "Escape"
      ) {
        handleMentionKeyDown(
          e
        );

        return;
      }
    }

    if (
      e.key === "Enter" &&
      !e.shiftKey
    ) {
      e.preventDefault();

      void handleSendComment();
    }
  }

  // =====================================================
  // LOADING
  // =====================================================

  if (loading) {
    return (
      <div className="min-h-full bg-[var(--erp-panel-tone-f7f6f8)] p-6 md:p-8">
        <div className="flex min-h-[400px] items-center justify-center">
          <div className="flex items-center gap-3 text-gray-500">
            <RefreshCw
              size={22}
              className="animate-spin text-[var(--erp-legacy-7a4e73)]"
            />

            Memuat komentar Purchase Outlet...
          </div>
        </div>
      </div>
    );
  }

  // =====================================================
  // PURCHASE NOT FOUND
  // =====================================================

  if (!purchase) {
    return null;
  }

  // =====================================================
  // PAGE — HANYA KOTAK COMMENT / DISKUSI
  // =====================================================

  return (
    <div className="overflow-hidden rounded-3xl border border-emerald-200/80 bg-card shadow-[0_8px_30px_rgba(16,65,48,0.07)] dark:border-emerald-900/70 dark:bg-[var(--erp-tone-1a131f)] dark:shadow-black/20">
  {/* HEADER */}

  <div className="flex items-center justify-between gap-3 border-b border-emerald-100 bg-gradient-to-r from-emerald-50 via-white to-white px-5 py-5 dark:border-emerald-900/60 dark:from-[var(--erp-tone-281e30)] dark:via-[var(--erp-tone-1e1625)] dark:to-[var(--erp-tone-1a131f)] sm:px-6">
    <div className="flex items-center gap-3">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-md shadow-emerald-700/20"><MessageSquare size={21} /></div>
      <div>
      <h2 className="text-lg font-bold tracking-tight text-[var(--erp-arb-281d30)] dark:text-emerald-100">
        Comment / Diskusi
      </h2>

      <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
        {comments.length} komentar
      </p>
      </div>
    </div>

    <button
      type="button"
      onClick={() =>
        void loadData()
      }
      disabled={loading}
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--erp-tone-e3e0e6)] dark:border-emerald-900 bg-card dark:bg-[var(--erp-tone-1f1725)] text-gray-500 dark:text-slate-400 transition hover:bg-[var(--erp-panel-tone-f7f6f7)] disabled:opacity-50"
      title="Refresh komentar"
    >
      <RefreshCw
        size={16}
        className={
          loading
            ? "animate-spin"
            : ""
        }
      />
    </button>
  </div>

  {/* =================================================
      COMMENT LIST
  ================================================= */}

  <div className="max-h-[520px] overflow-y-auto bg-[var(--erp-panel-tone-f8f7f8)] px-4 py-5 dark:bg-[var(--erp-tone-130e17)] sm:px-6">
    {comments.length ===
    0 ? (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--erp-panel-tone-f3f2f4)] text-[var(--erp-legacy-7a4e73)] dark:text-emerald-300">
          <MessageSquare
            size={25}
          />
        </div>

        <p className="font-medium text-gray-600 dark:text-slate-300">
          Belum ada komentar
        </p>

        <p className="mt-1 text-sm text-gray-400 dark:text-slate-400">
          Tambahkan komentar untuk Purchase Order ini.
        </p>
      </div>
    ) : (
      <div className="space-y-4">
        {comments.map(
          (item) => {
            const commentUserId =
              Number(
                item?.user?.id
              );

            const isOwnComment =
              currentUserId !==
                null &&
              Number.isInteger(
                commentUserId
              ) &&
              commentUserId ===
                Number(
                  currentUserId
                );

            const isDeleting =
              deletingCommentId ===
              Number(
                item.id
              );

            return (
              <div
                key={
                  item.id
                }
                className="rounded-2xl border border-emerald-100 bg-card p-4 shadow-[0_2px_8px_rgba(16,65,48,0.04)] transition hover:border-emerald-300 hover:shadow-md dark:border-emerald-900/70 dark:bg-[var(--erp-tone-1f1725)] dark:hover:border-emerald-700 sm:p-5"
              >
                {/* USER HEADER */}

                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    {/* AVATAR */}

                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--erp-tone-7a4e73)] text-sm font-bold text-white shadow-sm">
                      {item.user?.fullname
                        ?.charAt(
                          0
                        )
                        ?.toUpperCase() ||
                        "U"}
                    </div>

                    {/* USER INFO */}

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-[var(--erp-arb-281d30)] dark:text-emerald-100">
                          {
                            item
                              .user
                              ?.fullname
                          }
                        </p>

                        {/* OWN COMMENT BADGE */}

                        {isOwnComment && (
                          <span className="inline-flex items-center rounded-full border border-[var(--erp-tone-ddd9e1)] dark:border-emerald-800 bg-[var(--erp-panel-tone-efedf0)] dark:bg-emerald-950 px-2 py-0.5 text-[10px] font-semibold text-[var(--erp-legacy-7a4e73)] dark:text-emerald-300">
                            Anda
                          </span>
                        )}
                      </div>

                      <p className="mt-0.5 text-xs text-gray-400 dark:text-slate-400">
                        {roleLabel(
                          item
                            .user
                            ?.role ||
                            "-"
                        )}
                      </p>
                    </div>
                  </div>

                  {/* =================================================
                      RIGHT SIDE
                      DATE + DELETE
                  ================================================= */}

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="hidden text-xs text-gray-400 dark:text-slate-400 sm:block">
                      {formatDate(
                        item.createdAt
                      )}
                    </span>

                    {/* DELETE BUTTON
                        ALWAYS VISIBLE FOR OWN COMMENT */}

                    {isOwnComment && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleDeleteComment(
                            item
                          )
                        }
                        disabled={
                          isDeleting
                        }
                        title="Hapus komentar"
                        aria-label="Hapus komentar"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] border border-[#E7D2D2] bg-[#FFF8F8] text-[#B45B5B] opacity-100 shadow-[0_3px_10px_rgba(150,70,70,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D9BABA] hover:bg-[#FFF0F0] hover:text-[#A54545] hover:shadow-[0_7px_18px_rgba(150,70,70,0.12)] active:translate-y-0 active:scale-95 disabled:cursor-wait disabled:opacity-50"
                      >
                        {isDeleting ? (
                          <RefreshCw
                            size={
                              15
                            }
                            strokeWidth={
                              2
                            }
                            className="animate-spin"
                          />
                        ) : (
                          <Trash2
                            size={
                              15
                            }
                            strokeWidth={
                              1.9
                            }
                          />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* MOBILE DATE */}

                <div className="mt-2 sm:hidden">
                  <span className="text-[11px] text-gray-400 dark:text-slate-400">
                    {formatDate(
                      item.createdAt
                    )}
                  </span>
                </div>

                {/* COMMENT */}

                <div className="mt-3 rounded-xl border border-emerald-50 bg-[var(--erp-panel-tone-f8f7f8)] px-4 py-3 text-sm leading-6 text-gray-700 whitespace-pre-wrap dark:border-emerald-900/50 dark:bg-[var(--erp-tone-17111b)] dark:text-slate-200">
                  {renderCommentText(
                    item
                  )}
                </div>

                {/* COMMENT PHOTO */}

                {(() => {
                  const photoUrl =
                    getCommentPhotoUrl(
                      item
                    );

                  if (!photoUrl) {
                    return null;
                  }

                  if (!isImageFileUrl(photoUrl)) {
                    return (
                      <a
                        href={photoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-3 inline-flex items-center gap-2 rounded-xl border border-[var(--erp-tone-ddd9e1)] dark:border-emerald-800 bg-card dark:bg-[var(--erp-tone-1f1725)] px-3 py-2 text-xs font-semibold text-[var(--erp-legacy-7a4e73)] dark:text-emerald-300 transition hover:bg-[var(--erp-panel-tone-f5f3f6)]"
                      >
                        <FileText size={15} />
                        Lihat lampiran
                      </a>
                    );
                  }

                  return (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedPhoto({
                          url: photoUrl,
                          name: "Foto komentar",
                        })
                      }
                      className="group mt-3 block w-fit max-w-full overflow-hidden rounded-2xl border border-[var(--erp-tone-e3e0e6)] dark:border-emerald-900 bg-card dark:bg-[var(--erp-tone-1f1725)] text-left shadow-sm transition hover:border-[#BFD3CA] hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[var(--erp-tone-7a4e73)] focus:ring-offset-2"
                      title="Lihat foto komentar"
                      aria-label="Buka foto komentar dalam modal"
                    >
                      <img
                        src={photoUrl}
                        alt="Foto komentar — klik untuk memperbesar"
                        className="block max-h-[360px] max-w-full object-contain transition duration-200 group-hover:scale-[1.01]"
                        loading="lazy"
                        onError={(e) => {
                          const wrapper =
                            e.currentTarget.parentElement;

                          if (wrapper) {
                            wrapper.style.display =
                              "none";
                          }
                        }}
                      />
                    </button>
                  );
                })()}

                {/* MENTIONS */}

                {item.mentions &&
                  item.mentions
                    .length >
                    0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-[11px] font-medium text-gray-400 dark:text-slate-400">
                        Mention:
                      </span>

                      {item.mentions.map(
                        (
                          mention
                        ) => (
                          <span
                            key={
                              mention.id
                            }
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--erp-tone-ddd9e1)] dark:border-emerald-800 bg-[var(--erp-panel-tone-efedf0)] dark:bg-emerald-950 px-2.5 py-1 text-[11px] font-medium text-[var(--erp-legacy-7a4e73)] dark:text-emerald-300"
                          >
                            <AtSign
                              size={
                                11
                              }
                            />

                            {
                              mention
                                .user
                                ?.fullname
                            }
                          </span>
                        )
                      )}
                    </div>
                  )}
              </div>
            );
          }
        )}
      </div>
    )}
  </div>

  {/* =================================================
      INPUT
  ================================================= */}

  <div className="border-t border-emerald-100 bg-card p-5 dark:border-emerald-900/60 dark:bg-[var(--erp-tone-1a131f)] sm:px-6">
    <label className="mb-2 block text-sm font-semibold text-gray-700 dark:text-slate-200">
      Tambahkan Komentar
    </label>

    <input
      ref={commentPhotoInputRef}
      type="file"
      accept="image/*"
      onChange={handleCommentPhotoChange}
      className="hidden"
    />

    {commentPhoto && (
      <div className="mb-3 flex items-start gap-3 rounded-xl border border-[var(--erp-tone-ddd9e1)] dark:border-emerald-800 bg-card dark:bg-[var(--erp-tone-1f1725)] p-3">
        <button
          type="button"
          onClick={() => setSelectedPhoto(commentPhoto)}
          className="block h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-[var(--erp-tone-e3e0e6)] dark:border-emerald-900 bg-gray-50 focus:outline-none focus:ring-2 focus:ring-[var(--erp-tone-7a4e73)] focus:ring-offset-2"
          title="Perbesar foto"
          aria-label="Lihat foto yang akan dikirim"
        >
          <img src={commentPhoto.url} alt="Foto komentar yang akan dikirim" className="h-full w-full object-cover" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-[var(--erp-arb-281d30)] dark:text-emerald-100">Foto terlampir</p>
          <p className="mt-1 truncate text-xs text-gray-500 dark:text-slate-400">{commentPhoto.name}</p>
          <button type="button" onClick={() => { setCommentPhoto(null); if (commentPhotoInputRef.current) commentPhotoInputRef.current.value = ""; }} disabled={sending} className="mt-2 text-xs font-semibold text-red-600 disabled:opacity-50">Hapus foto</button>
        </div>
      </div>
    )}

    {/* SELECTED MENTIONS */}

    {selectedMentions.length >
      0 && (
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-gray-400 dark:text-slate-400">
          Mention:
        </span>

        {selectedMentions.map(
          (mention) => (
            <span
              key={
                mention.id
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--erp-tone-d9d3dd)] bg-[var(--erp-panel-tone-efedf0)] dark:bg-emerald-950 px-2.5 py-1 text-xs font-medium text-[var(--erp-legacy-7a4e73)] dark:text-emerald-300"
            >
              <AtSign
                size={12}
              />

              {
                mention.fullname
              }

              <button
                type="button"
                onClick={() =>
                  removeMention(
                    mention
                  )
                }
                className="ml-0.5 rounded-full p-0.5 text-[var(--erp-legacy-7a4e73)] dark:text-emerald-300 transition hover:bg-[var(--erp-panel-tone-e1dde5)]"
                title={`Hapus mention ${mention.fullname}`}
              >
                <X
                  size={12}
                />
              </button>
            </span>
          )
        )}
      </div>
    )}

    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="relative flex-1">
        <textarea
          ref={
            textareaRef
          }
          value={
            comment
          }
          onChange={(e) =>
            handleCommentChange(
              e.target.value,
              e.target
                .selectionStart
            )
          }
          onClick={
            handleTextareaClick
          }
          onKeyUp={
            handleTextareaKeyUp
          }
          onKeyDown={
            handleKeyDown
          }
          disabled={
            sending
          }
          rows={3}
          maxLength={2000}
          placeholder="Tulis komentar... ketik @ untuk mention user"
          className="w-full resize-none rounded-2xl border border-emerald-200 bg-card px-4 py-3 text-sm text-slate-800 placeholder:text-slate-400 dark:border-emerald-800 dark:bg-[var(--erp-tone-130e17)] dark:text-slate-100 dark:placeholder:text-slate-400 outline-none transition focus:border-[var(--erp-tone-7a4e73)] focus:ring-2 focus:ring-[var(--erp-tone-7a4e73)]/10 disabled:bg-gray-100"
        />

        {/* =================================================
            MENTION DROPDOWN
        ================================================= */}

        {showMentionDropdown && (
          <div className="absolute bottom-full left-0 z-[10020] mb-2 w-full max-w-[380px] overflow-hidden rounded-2xl border border-[var(--erp-tone-e3e0e6)] dark:border-emerald-900 bg-card dark:bg-[var(--erp-tone-1f1725)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--erp-tone-e9e7ea)] dark:border-emerald-900 bg-[#FBFBFB] dark:bg-[var(--erp-tone-1f1725)] px-4 py-3">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-efedf0)] dark:bg-emerald-950 text-[var(--erp-legacy-7a4e73)] dark:text-emerald-300">
                  <AtSign
                    size={14}
                  />
                </div>

                <div>
                  <p className="text-xs font-semibold text-[var(--erp-arb-281d30)] dark:text-emerald-100">
                    Mention User
                  </p>

                  <p className="text-[10px] text-gray-400 dark:text-slate-400">
                    Pilih user yang ingin diberi mention
                  </p>
                </div>
              </div>

              {mentionQuery && (
                <span className="rounded-full bg-[var(--erp-panel-tone-f3f2f4)] px-2 py-1 text-[10px] font-medium text-[var(--erp-legacy-7a4e73)] dark:text-emerald-300">
                  @{mentionQuery}
                </span>
              )}
            </div>

            {mentionLoading ? (
              <div className="flex items-center justify-center px-4 py-6 text-xs text-gray-500 dark:text-slate-400">
                <RefreshCw
                  size={14}
                  className="mr-2 animate-spin text-[var(--erp-legacy-7a4e73)] dark:text-emerald-300"
                />
                Memuat user...
              </div>
            ) : filteredMentionUsers.length ===
              0 ? (
              <div className="px-4 py-6 text-center">
                <UserRound
                  size={20}
                  className="mx-auto mb-2 text-gray-300"
                />

                <p className="text-xs font-medium text-gray-500 dark:text-slate-400">
                  User tidak ditemukan
                </p>

                <p className="mt-1 text-[10px] text-gray-400 dark:text-slate-400">
                  Coba ketik nama user yang berbeda.
                </p>
              </div>
            ) : (
              <div className="max-h-[280px] overflow-y-auto p-2">
                {filteredMentionUsers.map(
                  (
                    user,
                    index
                  ) => (
                    <button
                      key={
                        user.id
                      }
                      type="button"
                      onMouseDown={(
                        e
                      ) => {
                        e.preventDefault();

                        selectMention(
                          user
                        );
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                        index ===
                        activeMentionIndex
                          ? "bg-[var(--erp-panel-tone-efedf0)]"
                          : "hover:bg-[var(--erp-panel-tone-f7f6f7)]"
                      }`}
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--erp-tone-7a4e73)] text-xs font-bold text-white">
                        {user.fullname
                          ?.charAt(
                            0
                          )
                          ?.toUpperCase() ||
                          "U"}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[var(--erp-arb-281d30)] dark:text-emerald-100">
                          {
                            user.fullname
                          }
                        </p>

                        <p className="truncate text-[11px] text-gray-400 dark:text-slate-400">
                          {roleLabel(
                            user.role
                          )}

                          {user.outletId
                            ? ` · Outlet #${user.outletId}`
                            : " · Pusat"}
                        </p>
                      </div>

                      {index ===
                        activeMentionIndex && (
                        <Check
                          size={
                            16
                          }
                          className="shrink-0 text-[var(--erp-legacy-7a4e73)] dark:text-emerald-300"
                        />
                      )}
                    </button>
                  )
                )}
              </div>
            )}

            <div className="border-t border-[var(--erp-tone-e9e7ea)] dark:border-emerald-900 bg-[#FBFBFB] dark:bg-[var(--erp-tone-1f1725)] px-4 py-2">
              <p className="text-[10px] text-gray-400 dark:text-slate-400">
                ↑ ↓ navigasi · Enter pilih · Esc tutup
              </p>
            </div>
          </div>
        )}

        <div className="mt-1 flex justify-between">
          <p className="text-xs text-gray-400 dark:text-slate-400">
            Enter untuk kirim · Shift + Enter untuk baris baru · @ untuk mention
          </p>

          <p className="text-xs text-gray-400 dark:text-slate-400">
            {comment.length}/2000
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
      <button
        type="button"
        onClick={() => commentPhotoInputRef.current?.click()}
        disabled={sending || commentPhotoLoading}
        className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[var(--erp-tone-ddd9e1)] dark:border-emerald-800 bg-card dark:bg-[var(--erp-tone-1f1725)] px-3 text-sm font-semibold text-[var(--erp-legacy-7a4e73)] dark:text-emerald-300 transition hover:bg-[var(--erp-panel-tone-f5f3f6)] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {commentPhotoLoading ? <RefreshCw size={16} className="animate-spin" /> : <ImagePlus size={16} />}
        {commentPhotoLoading ? "Memproses..." : "Foto"}
      </button>
      <button
        type="button"
        onClick={() =>
          void handleSendComment()
        }
        disabled={
          sending ||
          commentPhotoLoading ||
          (!comment.trim() && !commentPhoto)
        }
        className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-7a4e73)] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--erp-tone-574565)] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {sending ? (
          <>
            <RefreshCw
              size={17}
              className="animate-spin"
            />
            Mengirim...
          </>
        ) : (
          <>
            <Send
              size={17}
            />
            Kirim
          </>
        )}
      </button>
      </div>
    </div>
  </div>

  {/* MODAL PREVIEW FOTO KOMENTAR */}
  {selectedPhoto && (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau foto komentar"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          setSelectedPhoto(null);
        }
      }}
    >
      <div className="relative flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#101820] shadow-2xl sm:rounded-3xl">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-300">
              <ImagePlus size={18} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                {selectedPhoto.name || "Foto komentar"}
              </p>
              <p className="text-xs text-slate-400">Pratinjau foto</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedPhoto(null)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-300 transition hover:bg-white/10 hover:text-white focus:outline-none focus:ring-2 focus:ring-emerald-400"
            aria-label="Tutup pratinjau foto"
            title="Tutup"
          >
            <X size={21} />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-2 sm:p-5">
          <img
            src={selectedPhoto.url}
            alt={selectedPhoto.name || "Foto komentar"}
            className="max-h-[calc(94vh-110px)] max-w-full rounded-lg object-contain"
            onError={(event) => {
              event.currentTarget.alt = "Foto tidak dapat dimuat";
            }}
          />
        </div>
        <div className="flex shrink-0 items-center justify-between border-t border-white/10 px-4 py-3">
          <p className="text-xs text-slate-400">Klik area gelap atau tombol X untuk menutup</p>
          <button
            type="button"
            onClick={() => setSelectedPhoto(null)}
            className="rounded-xl bg-[var(--erp-tone-7a4e73)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[var(--erp-tone-574565)]"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  )}
</div>
  );

}