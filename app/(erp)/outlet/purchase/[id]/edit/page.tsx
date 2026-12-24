"use client";

import { useEffect, useMemo, useState } from "react";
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
} from "lucide-react";

import { exportPurchasePDF } from "@/lib/exportPurchasePdf";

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

  transactionCount?: number | string | null;
  lastTransactionAt?: string | Date | null;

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

export default function PurchaseOutletDetailPage() {
  const router = useRouter();
  const params = useParams();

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

  const [outletId, setOutletId] =
    useState("");

  const [supplierId, setSupplierId] =
    useState("");

  const [supplierSearch, setSupplierSearch] =
    useState("");

  const [supplierOpen, setSupplierOpen] =
    useState(false);

  const [purchaseDateInput, setPurchaseDateInput] = useState("");
  const [paymentMethodInput, setPaymentMethodInput] = useState("");

  const [remarks, setRemarks] =
    useState("");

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
  function getEffectivePurchasePrice(item?: Barang | null): number {
    if (!item) return 0;
    // Gunakan harga efektif dari API yang sama dengan PO baru.
    // Harga item PO yang sudah tersimpan tidak ditimpa oleh fungsi ini.
    const candidates = [item.hargaReceiptTerakhir, item.hargaPembelian,
      item.hargaTerakhir, item.hargaDefault, item.purchasePrice];
    for (const candidate of candidates) {
      const value = toNumber(candidate);
      if (value > 0) return value;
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

      transactionCount:
        source?.transactionCount ?? source?.barang?.transactionCount ?? 0,

      lastTransactionAt:
        source?.lastTransactionAt ?? source?.barang?.lastTransactionAt ?? null,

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
                  toNumber(
                    normalized.qty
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
      setPurchaseDateInput(data.purchaseDate ? String(data.purchaseDate).slice(0, 10) : "");
      setPaymentMethodInput(String(data.paymentMethod || "").toUpperCase());

      setOutletId(
        String(data.outletId)
      );

      setSupplierId(
        String(data.supplierId)
      );

      setRemarks(
        data.remarks || ""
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

  const isDraft =
    purchase?.status ===
    "DRAFT";

  const canEdit =
    purchase?.status === "DRAFT" ||
    purchase?.status === "APPROVED";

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

  function getStatusStyle(
    status: string
  ) {
    switch (status) {
      case "DRAFT":
        return {
          wrapper:
            "border-amber-200 bg-amber-50",
          text:
            "text-amber-700",
          dot:
            "bg-amber-500",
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
      alert(
        "Data Purchase Outlet belum tersedia"
      );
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
              isOutletUser &&
              userOutletId != null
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
            supplier.id ===
            Number(
              supplierId
            )
        ) ||
        null;

      const pdfItems =
        items.map(
          (item) => {
            const itemQty =
              toNumber(
                item.qty
              );

            const itemPrice =
              toNumber(
                item.price
              );

            return {
              ...item,

              qty:
                itemQty,

              price:
                itemPrice,

              subtotal:
                itemQty *
                itemPrice,
            };
          }
        );

      const pdfTotal =
        pdfItems.reduce(
          (
            sum,
            item
          ) =>
            sum +
            toNumber(
              item.subtotal
            ),
          0
        );

      const pdfData = {
        ...purchase,

        purchaseDate:
          purchase.purchaseDate ||
          null,

        outlet:
          currentOutlet,

        supplier:
          currentSupplier,

        remarks,

        items:
          pdfItems,

        total:
          pdfTotal,
      };

      await Promise.resolve(
        exportPurchasePDF(
          pdfData
        )
      );
    } catch (error) {
      console.error(
        "EXPORT OUTLET PURCHASE PDF ERROR:",
        error
      );

      alert(
        "Gagal membuat PDF Purchase Outlet"
      );
    } finally {
      setExporting(
        false
      );
    }
  }

  /*
   * ==========================================================
   * SAVE
   * ==========================================================
   */
  async function handleSave() {
    if (!canEdit) {
      alert(
        "Purchase Outlet ini sudah tidak dapat diedit"
      );
      return;
    }

    if (!purchaseDateInput || !paymentMethodInput) {
      alert("Tanggal dan metode pembayaran wajib diisi");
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
                purchaseDate: purchaseDateInput,
                paymentMethod: paymentMethodInput,

                outletId:
                  Number(
                    effectiveOutletId
                  ),

                supplierId:
                  Number(
                    supplierId
                  ),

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
    if (!isDraft) {
      alert(
        "Purchase Outlet ini tidak dapat dihapus"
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

    const ok =
      confirm(
        `Approve Purchase Outlet ${purchase.number}?`
      );

    if (!ok) {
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

  const statusStyle =
    getStatusStyle(
      purchase?.status || ""
    );

  /*
   * ==========================================================
   * LOADING
   * ==========================================================
   */
  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--erp-panel-tone-f7f6f7)]">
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
    <div className="min-h-screen bg-[var(--erp-panel-tone-f7f6f7)] text-[var(--erp-arb-281d30)]">
      <div className="mx-auto max-w-[1500px] p-5 md:p-8">

        {/* ==================================================
            PREMIUM HEADER
        ================================================== */}

        <div className="mb-6 overflow-hidden rounded-[28px] border border-[var(--erp-tone-e3e0e6)] bg-card shadow-[0_12px_40px_rgba(24,53,45,0.06)]">
          <div className="relative overflow-hidden px-5 py-6 md:px-7">

            <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[var(--erp-tone-7a4e73)]/5" />

            <div className="pointer-events-none absolute -bottom-32 right-20 h-64 w-64 rounded-full bg-[var(--erp-tone-7a4e73)]/5" />

            <div className="relative flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">

              <div className="flex items-start gap-4">

                <button
                  type="button"
                  onClick={() =>
                    router.push(
                      `/outlet/purchase/${id}`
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
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-amber-700">
                        <AlertTriangle
                          size={12}
                        />
                        {changedPriceCount} Harga Berubah
                      </span>
                    )}

                  </div>

                  <h1 className="truncate text-2xl font-black tracking-tight text-[var(--erp-arb-281d30)] md:text-3xl">
                    {purchase.number}
                  </h1>

                  <p className="mt-1 text-sm text-gray-500">
                    Detail dan pengelolaan Purchase Order Outlet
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

          <div className="border-t border-[var(--erp-tone-ebe9ed)] bg-[#FBFBFB] px-5 py-4 md:px-7">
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

              {isDraft && (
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

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">

          {/* ==================================================
              LEFT
          ================================================== */}

          <div className="min-w-0 space-y-6">

            {/* ==================================================
                INFORMATION CARD
            ================================================== */}

            <section className="overflow-hidden rounded-[26px] border border-[var(--erp-tone-e3e0e6)] bg-card shadow-[0_8px_30px_rgba(24,53,45,0.045)]">

              <div className="border-b border-[var(--erp-tone-ebe9ed)] px-5 py-5 md:px-6">

                <div className="flex items-center gap-3">

                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                    <FileText
                      size={19}
                    />
                  </div>

                  <div>
                    <h2 className="font-bold text-[var(--erp-arb-281d30)]">
                      Informasi Purchase Order
                    </h2>

                    <p className="mt-0.5 text-xs text-gray-500">
                      Informasi utama dan tujuan transaksi.
                    </p>
                  </div>

                </div>

              </div>

              <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2 md:p-6">

                <div className="rounded-2xl border border-[var(--erp-tone-e9e7ea)] bg-[#FBFBFB] p-4">

                  <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-400">
                    <Receipt
                      size={14}
                    />
                    Nomor PO
                  </div>

                  <p className="text-sm font-black text-[var(--erp-arb-281d30)]">
                    {purchase.number}
                  </p>

                </div>

                <div className="rounded-2xl border border-[var(--erp-tone-e9e7ea)] bg-[#FBFBFB] p-4">

                  <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-400">
                    <CalendarDays
                      size={14}
                    />
                    Tanggal
                  </div>

                  <input type="date" aria-label="Tanggal Purchase Order"
                    value={purchaseDateInput} disabled={!canEdit}
                    onChange={(e) => setPurchaseDateInput(e.target.value)}
                    className="h-11 w-full rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card px-3 text-sm font-semibold text-[var(--erp-arb-281d30)] outline-none focus:border-[var(--erp-tone-7a4e73)] disabled:opacity-60"
                  />

                </div>

                <div>

                  <label className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--erp-arb-776374)]">
                    <Building2
                      size={14}
                    />
                    Outlet
                  </label>

                  <div className="relative">

                    <select
                      value={
                        outletId
                      }
                      disabled={
                        !canEdit ||
                        isOutletUser
                      }
                      onChange={(e) => {
                        if (isOutletUser) {
                          return;
                        }

                        setOutletId(
                          e.target.value
                        );
                      }}
                      className="h-12 w-full appearance-none rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-[#FBFBFB] px-4 pr-10 text-sm font-semibold text-[var(--erp-arb-281d30)] outline-none transition focus:border-[var(--erp-tone-7a4e73)] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10 disabled:bg-gray-100 disabled:text-gray-500"
                    >
                      <option value="">
                        Pilih Outlet
                      </option>

                      {availableOutlets.map(
                        (
                          outlet
                        ) => (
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

                    <ChevronDown
                      size={17}
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />

                  </div>

                  {isOutletUser && (
                    <p className="mt-2 flex items-center gap-1.5 text-[10px] font-semibold text-gray-400">
                      <ShieldAlert size={12} />
                      Outlet terkunci sesuai outlet user.
                    </p>
                  )}

                </div>

                <div>

                  <label className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--erp-arb-776374)]">
                    <UserRound
                      size={14}
                    />
                    Supplier
                  </label>

                  <div className="relative">

                    <div
                      className={`flex h-12 w-full items-center rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-[#FBFBFB] transition focus-within:border-[var(--erp-tone-7a4e73)] focus-within:bg-white focus-within:ring-4 focus-within:ring-[var(--erp-tone-7a4e73)]/10 ${
                        !canEdit
                          ? "bg-gray-100 text-gray-500"
                          : ""
                      }`}
                    >
                      <Search
                        size={17}
                        className="ml-4 shrink-0 text-gray-400"
                      />

                      <input
                        type="text"
                        value={
                          supplierOpen
                            ? supplierSearch
                            : selectedSupplier
                              ? `${selectedSupplier.code} - ${selectedSupplier.name}`
                              : ""
                        }
                        disabled={!canEdit}
                        placeholder="Ketik untuk cari supplier..."
                        onFocus={() => {
                          setSupplierSearch(
                            selectedSupplier
                              ? `${selectedSupplier.code} ${selectedSupplier.name}`
                              : ""
                          );
                          setSupplierOpen(true);
                        }}
                        onChange={(e) => {
                          setSupplierSearch(e.target.value);
                          setSupplierId("");
                          setSupplierOpen(true);
                        }}
                        onBlur={() => {
                          setTimeout(() => {
                            setSupplierOpen(false);
                          }, 150);
                        }}
                        className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm font-semibold text-[var(--erp-arb-281d30)] outline-none placeholder:text-gray-400 disabled:cursor-not-allowed disabled:text-gray-500"
                      />

                      {supplierId && canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            setSupplierId("");
                            setSupplierSearch("");
                            setSupplierOpen(false);
                          }}
                          className="mr-1 rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600"
                          aria-label="Hapus supplier"
                        >
                          <X size={15} />
                        </button>
                      )}

                      <ChevronDown
                        size={17}
                        className="mr-3 shrink-0 text-gray-400"
                      />
                    </div>

                    {supplierOpen && canEdit && (
                      <div className="absolute z-50 mt-2 max-h-64 w-full overflow-y-auto rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card p-1.5 shadow-xl">
                        {filteredSuppliers.length > 0 ? (
                          filteredSuppliers.map((supplier) => {
                            const selected =
                              Number(supplierId) === supplier.id;

                            return (
                              <button
                                key={supplier.id}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  setSupplierId(String(supplier.id));
                                  setSupplierSearch(
                                    `${supplier.code} ${supplier.name}`
                                  );
                                  setSupplierOpen(false);
                                }}
                                className={`flex w-full items-center rounded-lg px-3 py-2.5 text-left text-sm transition ${
                                  selected
                                    ? "bg-[var(--erp-panel-tone-efedf1)] font-bold text-[var(--erp-arb-41304f)]"
                                    : "text-[var(--erp-arb-281d30)] hover:bg-[#F4F8F5]"
                                }`}
                              >
                                <span className="min-w-0">
                                  <span className="font-bold">
                                    {supplier.code}
                                  </span>{" "}
                                  <span className="text-gray-600">
                                    - {supplier.name}
                                  </span>
                                </span>
                              </button>
                            );
                          })
                        ) : (
                          <div className="px-3 py-3 text-sm text-gray-400">
                            Supplier tidak ditemukan.
                          </div>
                        )}
                      </div>
                    )}

                  </div>

                </div>

                <div className="rounded-2xl border border-[var(--erp-tone-e9e7ea)] bg-[#FBFBFB] p-4">

                  <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-400">
                    <CreditCard
                      size={14}
                    />
                    Metode Pembayaran
                  </div>

                  <select aria-label="Metode Pembayaran"
                    value={paymentMethodInput} disabled={!canEdit}
                    onChange={(e) => setPaymentMethodInput(e.target.value)}
                    className="h-11 w-full rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card px-3 text-sm font-semibold text-[var(--erp-arb-281d30)] outline-none focus:border-[var(--erp-tone-7a4e73)] disabled:opacity-60"
                  >
                    <option value="">Pilih metode pembayaran</option>
                    {["CASH", "COD", "CBD", "TRANSFER", "TEMPO"].map((method) => (
                      <option key={method} value={method}>{method}</option>
                    ))}
                  </select>

                </div>

                <div className="rounded-2xl border border-[var(--erp-tone-e9e7ea)] bg-[#FBFBFB] p-4">

                  <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-400">
                    <CircleCheck
                      size={14}
                    />
                    Dibuat
                  </div>

                  <p className="text-sm font-black text-[var(--erp-arb-281d30)]">
                    {formatPurchaseDate(
                      purchase.createdAt
                    )}
                  </p>

                </div>

                <div className="md:col-span-2">

                  <label className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--erp-arb-776374)]">
                    <MessageSquare
                      size={14}
                    />
                    Keterangan PO
                  </label>

                  <textarea
                    value={
                      remarks
                    }
                    disabled={
                      !canEdit
                    }
                    onChange={(e) =>
                      setRemarks(
                        e.target
                          .value
                      )
                    }
                    rows={4}
                    placeholder="Tambahkan komentar atau keterangan..."
                    className="w-full resize-none rounded-2xl border border-[var(--erp-tone-ddd9e1)] bg-[#FBFBFB] px-4 py-3 text-sm leading-6 text-[var(--erp-arb-281d30)] outline-none transition placeholder:text-gray-400 focus:border-[var(--erp-tone-7a4e73)] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10 disabled:bg-gray-100 disabled:text-gray-500"
                  />

                </div>

              </div>
            </section>

            {/* ==================================================
                ADD ITEM
            ================================================== */}

            {canEdit && (
              <section className="overflow-visible rounded-[26px] border border-[var(--erp-tone-e3e0e6)] bg-card shadow-[0_8px_30px_rgba(24,53,45,0.045)]">

                <div className="border-b border-[var(--erp-tone-ebe9ed)] px-5 py-5 md:px-6">

                  <div className="flex items-center gap-3">

                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                      <Plus
                        size={19}
                      />
                    </div>

                    <div>
                      <h2 className="font-bold text-[var(--erp-arb-281d30)]">
                        Tambah Barang
                      </h2>

                      <p className="mt-0.5 text-xs text-gray-500">
                        Harga otomatis mengambil harga pembelian terakhir outlet jika tersedia.
                      </p>
                    </div>

                  </div>

                </div>

                <div className="p-5 md:p-6">

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">

                    {/* BARANG */}

                    <div className="relative lg:col-span-5">

                      <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-[var(--erp-arb-776374)]">
                        Barang
                      </label>

                      <div className="relative">

                        <Search
                          size={17}
                          className="absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-gray-400"
                        />

                        <input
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
                              e.target
                                .value
                            );

                            setSelectedBarangId(
                              ""
                            );

                            setPrice(
                              ""
                            );

                            setBarangOpen(
                              true
                            );
                          }}
                          placeholder="Cari kode / nama / barcode..."
                          className="h-12 w-full rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-[#FBFBFB] pl-10 pr-10 text-sm outline-none transition placeholder:text-gray-400 focus:border-[var(--erp-tone-7a4e73)] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                        />

                        {barangSearch && (
                          <button
                            type="button"
                            onClick={() => {
                              setBarangSearch(
                                ""
                              );

                              setSelectedBarangId(
                                ""
                              );

                              setPrice(
                                ""
                              );
                            }}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                          >
                            <X
                              size={15}
                            />
                          </button>
                        )}

                      </div>

                      {barangOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-20"
                            onClick={() =>
                              setBarangOpen(
                                false
                              )
                            }
                          />

                          <div className="absolute left-0 right-0 top-[78px] z-30 max-h-80 overflow-y-auto rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-1.5 shadow-[0_18px_50px_rgba(24,53,45,0.15)]">

                            {filteredBarang.length ===
                            0 ? (
                              <div className="px-4 py-8 text-center text-sm text-gray-400">
                                Barang tidak ditemukan
                              </div>
                            ) : (
                              filteredBarang.map(
                                (
                                  item
                                ) => {
                                  const itemPurchasePrice =
                                    getEffectivePurchasePrice(
                                      item
                                    );

                                  const itemLastPrice =
                                    getLastPurchasePrice(
                                      item
                                    );

                                  return (
                                    <button
                                      key={
                                        item.id
                                      }
                                      type="button"
                                      onClick={() => {
                                        handleSelectBarang(
                                          String(
                                            item.id
                                          )
                                        );

                                        setBarangSearch(
                                          `${item.code} - ${item.name}`
                                        );

                                        setBarangOpen(
                                          false
                                        );
                                      }}
                                      className="flex w-full items-center justify-between gap-4 rounded-xl px-3 py-3 text-left transition hover:bg-[var(--erp-panel-tone-f5f3f6)]"
                                    >

                                      <div className="min-w-0">

                                        <div className="flex items-center gap-2">

                                          <p className="truncate text-sm font-bold text-[var(--erp-arb-281d30)]">
                                            {
                                              item.name
                                            }
                                          </p>

                                          {itemLastPrice >
                                            0 && (
                                            <span className="shrink-0 rounded-full bg-[var(--erp-panel-tone-f2f0f3)] px-2 py-0.5 text-[8px] font-bold uppercase tracking-wider text-[var(--erp-legacy-7a4e73)]">
                                              Histori tersedia
                                            </span>
                                          )}

                                        </div>

                                        <div className="mt-1 flex gap-2 text-xs text-gray-400">

                                          <span>
                                            {
                                              item.code
                                            }
                                          </span>

                                          <span>
                                            •
                                          </span>

                                          <span>
                                            {
                                              item.unit
                                            }
                                          </span>

                                        </div>

                                        <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[10px] font-semibold text-[var(--erp-accent)]">
                                          <span>{Number(item.transactionCount ?? 0).toLocaleString("id-ID")} transaksi</span>
                                          <span aria-hidden="true">•</span>
                                          <span>
                                            Terakhir: {item.lastTransactionAt && !Number.isNaN(new Date(item.lastTransactionAt).getTime())
                                              ? new Date(item.lastTransactionAt).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })
                                              : "Belum ada transaksi"}
                                          </span>
                                        </div>

                                      </div>

                                      <div className="shrink-0 text-right">

                                        <p className="text-[9px] font-bold uppercase tracking-wider text-gray-400">
                                          Harga Pembelian
                                        </p>

                                        <p className="text-sm font-bold text-[var(--erp-legacy-7a4e73)]">
                                          Rp{" "}
                                          {formatRupiah(
                                            itemPurchasePrice
                                          )}
                                        </p>

                                        {item.hargaSource && (
                                          <p className="mt-0.5 text-[9px] text-gray-400">
                                            {
                                              item.hargaSource
                                            }
                                          </p>
                                        )}

                                      </div>

                                    </button>
                                  );
                                }
                              )
                            )}

                          </div>
                        </>
                      )}

                    </div>

                    {/* QTY */}

                    <div className="lg:col-span-2">

                      <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-[var(--erp-arb-776374)]">
                        Qty
                      </label>

                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        value={
                          qty
                        }
                        onChange={(e) =>
                          setQty(
                            e.target
                              .value
                          )
                        }
                        className="h-12 w-full rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-[#FBFBFB] px-4 text-right text-sm font-semibold outline-none transition focus:border-[var(--erp-tone-7a4e73)] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                      />

                    </div>

                    {/* PRICE */}

                    <div className="lg:col-span-3">

                      <label className="mb-2 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--erp-arb-776374)]">
                        <span>
                          Harga Satuan
                        </span>

                        {selectedPriceChange && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[9px] font-black tracking-normal ${
                              selectedPriceChange.direction ===
                              "up"
                                ? "bg-amber-100 text-amber-700"
                                : "bg-blue-100 text-blue-700"
                            }`}
                          >
                            {selectedPriceChange.direction ===
                            "up" ? (
                              <TrendingUp
                                size={11}
                              />
                            ) : (
                              <TrendingDown
                                size={11}
                              />
                            )}

                            {selectedPriceChange.direction ===
                            "up"
                              ? "NAIK"
                              : "TURUN"}
                          </span>
                        )}
                      </label>

                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={
                          price
                        }
                        onChange={(e) =>
                          setPrice(
                            e.target
                              .value
                          )
                        }
                        placeholder="0"
                        className={`h-12 w-full rounded-xl border bg-[#FBFBFB] px-4 text-right text-sm font-semibold outline-none transition focus:bg-white focus:ring-4 ${
                          selectedPriceChange
                            ? selectedPriceChange.direction ===
                              "up"
                              ? "border-amber-300 focus:border-amber-500 focus:ring-amber-500/10"
                              : "border-blue-300 focus:border-blue-500 focus:ring-blue-500/10"
                            : "border-[var(--erp-tone-ddd9e1)] focus:border-[var(--erp-tone-7a4e73)] focus:ring-[var(--erp-tone-7a4e73)]/10"
                        }`}
                      />

                      {selectedBarang && (
                        <div className="mt-3 space-y-2">

                          <div className="flex items-center justify-between gap-3 text-[11px]">

                            <span className="text-gray-400">
                              Harga pembelian
                            </span>

                            <span className="font-bold text-[var(--erp-legacy-7a4e73)]">
                              Rp{" "}
                              {formatRupiah(
                                getEffectivePurchasePrice(
                                  selectedBarang
                                )
                              )}
                            </span>

                          </div>

                          {getLastPurchasePrice(
                            selectedBarang
                          ) > 0 && (
                            <div className="flex items-center justify-between gap-3 text-[11px]">

                              <span className="inline-flex items-center gap-1.5 text-gray-400">
                                <History
                                  size={12}
                                />
                                Pembelian terakhir
                              </span>

                              <span className="font-bold text-[var(--erp-arb-473b50)]">
                                Rp{" "}
                                {formatRupiah(
                                  getLastPurchasePrice(
                                    selectedBarang
                                  )
                                )}
                              </span>

                            </div>
                          )}

                          {selectedBarang.hargaSource && (
                            <p className="text-[10px] text-gray-400">
                              Sumber:
                              {" "}
                              {
                                selectedBarang.hargaSource
                              }
                            </p>
                          )}

                        </div>
                      )}

                      {/* ==================================================
                          PREMIUM PRICE CHANGE WARNING
                      ================================================== */}

                      {selectedPriceChange && (
                        <div
                          className={`relative mt-3 overflow-hidden rounded-2xl border ${
                            selectedPriceChange.direction ===
                            "up"
                              ? "border-amber-200 bg-gradient-to-br from-amber-50 via-white to-orange-50"
                              : "border-blue-200 bg-gradient-to-br from-blue-50 via-white to-sky-50"
                          }`}
                        >

                          <div
                            className={`absolute left-0 top-0 h-full w-1 ${
                              selectedPriceChange.direction ===
                              "up"
                                ? "bg-amber-500"
                                : "bg-blue-500"
                            }`}
                          />

                          <div className="p-3.5 pl-4">

                            <div className="flex items-start gap-3">

                              <div
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                                  selectedPriceChange.direction ===
                                  "up"
                                    ? "bg-amber-100 text-amber-600"
                                    : "bg-blue-100 text-blue-600"
                                }`}
                              >
                                {selectedPriceChange.direction ===
                                "up" ? (
                                  <TrendingUp
                                    size={17}
                                  />
                                ) : (
                                  <TrendingDown
                                    size={17}
                                  />
                                )}
                              </div>

                              <div className="min-w-0 flex-1">

                                <div className="flex flex-wrap items-center gap-2">

                                  <p className="text-xs font-black text-[var(--erp-arb-281d30)]">
                                    Perubahan Harga Terdeteksi
                                  </p>

                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-black ${
                                      selectedPriceChange.direction ===
                                      "up"
                                        ? "bg-amber-100 text-amber-700"
                                        : "bg-blue-100 text-blue-700"
                                    }`}
                                  >
                                    {selectedPriceChange.direction ===
                                    "up" ? (
                                      <ArrowUpRight
                                        size={11}
                                      />
                                    ) : (
                                      <ArrowDownRight
                                        size={11}
                                      />
                                    )}

                                    {selectedPriceChange.direction ===
                                    "up"
                                      ? "+"
                                      : "-"}
                                    {formatPercent(
                                      selectedPriceChange.percentage
                                    )}
                                    %
                                  </span>

                                </div>

                                <p className="mt-1 text-[10px] leading-5 text-gray-500">
                                  Harga yang Anda masukkan berbeda dari harga pembelian terakhir barang ini. Mohon periksa kembali sebelum melanjutkan.
                                </p>

                                <div className="mt-3 grid grid-cols-2 gap-2">

                                  <div className="rounded-xl border border-black/5 bg-white/80 px-3 py-2.5">

                                    <p className="text-[9px] font-bold uppercase tracking-wider text-gray-400">
                                      Harga terakhir
                                    </p>

                                    <p className="mt-1 text-xs font-black text-[var(--erp-arb-473b50)]">
                                      Rp{" "}
                                      {formatRupiah(
                                        selectedPriceChange.previousPrice
                                      )}
                                    </p>

                                  </div>

                                  <div className="rounded-xl border border-black/5 bg-white/80 px-3 py-2.5">

                                    <p className="text-[9px] font-bold uppercase tracking-wider text-gray-400">
                                      Harga baru
                                    </p>

                                    <p
                                      className={`mt-1 text-xs font-black ${
                                        selectedPriceChange.direction ===
                                        "up"
                                          ? "text-amber-700"
                                          : "text-blue-700"
                                      }`}
                                    >
                                      Rp{" "}
                                      {formatRupiah(
                                        selectedPriceChange.currentPrice
                                      )}
                                    </p>

                                  </div>

                                </div>

                                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[9px] text-gray-400">

                                  {selectedPriceChange.number && (
                                    <span className="inline-flex items-center gap-1">
                                      <Receipt
                                        size={10}
                                      />
                                      {
                                        selectedPriceChange.number
                                      }
                                    </span>
                                  )}

                                  {selectedPriceChange.date && (
                                    <span className="inline-flex items-center gap-1">
                                      <CalendarDays
                                        size={10}
                                      />
                                      {formatPurchaseDate(
                                        selectedPriceChange.date
                                      )}
                                    </span>
                                  )}

                                </div>

                              </div>

                            </div>

                          </div>
                        </div>
                      )}

                    </div>

                    {/* ADD */}

                    <div className="flex items-end lg:col-span-2">

                      <button
                        type="button"
                        onClick={
                          addItem
                        }
                        className="h-12 w-full rounded-xl bg-[var(--erp-tone-7a4e73)] px-4 text-sm font-bold text-white shadow-lg shadow-[var(--erp-legacy-7a4e73)]/15 transition hover:-translate-y-0.5 hover:bg-[var(--erp-tone-574565)]"
                      >
                        <span className="inline-flex items-center justify-center gap-2">
                          <Plus
                            size={17}
                          />
                          Tambah
                        </span>
                      </button>

                    </div>

                  </div>

                </div>
              </section>
            )}

            {/* ==================================================
                ITEMS
            ================================================== */}

            <section className="overflow-hidden rounded-[26px] border border-[var(--erp-tone-e3e0e6)] bg-card shadow-[0_8px_30px_rgba(24,53,45,0.045)]">

              <div className="flex flex-col gap-4 border-b border-[var(--erp-tone-ebe9ed)] px-5 py-5 md:flex-row md:items-center md:justify-between md:px-6">

                <div className="flex items-center gap-3">

                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                    <ShoppingCart
                      size={19}
                    />
                  </div>

                  <div>
                    <h2 className="font-bold text-[var(--erp-arb-281d30)]">
                      Detail Barang
                    </h2>

                    <p className="mt-0.5 text-xs text-gray-500">
                      {items.length} item •{" "}
                      {totalQty} total quantity
                    </p>
                  </div>

                </div>

                <div className="flex flex-wrap items-center gap-2">

                  {changedPriceCount >
                    0 && (
                    <div className="inline-flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5">

                      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 text-amber-600">
                        <AlertTriangle
                          size={14}
                        />
                      </div>

                      <div>
                        <p className="text-[9px] font-bold uppercase tracking-wider text-amber-600">
                          Harga berubah
                        </p>

                        <p className="text-xs font-black text-amber-800">
                          {changedPriceCount} item perlu diperiksa
                        </p>
                      </div>

                    </div>
                  )}

                  <div className="rounded-2xl bg-[var(--erp-panel-tone-f5f3f6)] px-4 py-3">

                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#70857D]">
                      Total Purchase
                    </p>

                    <p className="mt-0.5 text-xl font-black text-[var(--erp-legacy-7a4e73)]">
                      Rp{" "}
                      {formatRupiah(
                        total
                      )}
                    </p>

                  </div>

                </div>

              </div>

              <div className="overflow-x-auto">

                <table className="min-w-[950px] w-full text-sm">

                  <thead>
                    <tr className="border-b border-[var(--erp-tone-ebe9ed)] bg-[var(--erp-panel-tone-f9f8f9)]">

                      <th className="w-16 px-5 py-4 text-left text-[10px] font-bold uppercase tracking-wider text-[var(--erp-arb-776374)]">
                        No
                      </th>

                      <th className="px-5 py-4 text-left text-[10px] font-bold uppercase tracking-wider text-[var(--erp-arb-776374)]">
                        Barang
                      </th>

                      <th className="w-24 px-5 py-4 text-left text-[10px] font-bold uppercase tracking-wider text-[var(--erp-arb-776374)]">
                        Unit
                      </th>

                      <th className="w-28 px-5 py-4 text-right text-[10px] font-bold uppercase tracking-wider text-[var(--erp-arb-776374)]">
                        Qty
                      </th>

                      <th className="w-44 px-5 py-4 text-right text-[10px] font-bold uppercase tracking-wider text-[var(--erp-arb-776374)]">
                        Harga
                      </th>

                      <th className="w-48 px-5 py-4 text-right text-[10px] font-bold uppercase tracking-wider text-[var(--erp-arb-776374)]">
                        Subtotal
                      </th>

                      {canEdit && (
                        <th className="w-20 px-5 py-4 text-center text-[10px] font-bold uppercase tracking-wider text-[var(--erp-arb-776374)]">
                          Aksi
                        </th>
                      )}

                    </tr>
                  </thead>

                  <tbody>

                    {items.length ===
                    0 ? (
                      <tr>
                        <td
                          colSpan={
                            canEdit
                              ? 7
                              : 6
                          }
                          className="px-6 py-16"
                        >

                          <div className="flex flex-col items-center justify-center text-center">

                            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                              <Package
                                size={26}
                              />
                            </div>

                            <p className="font-bold text-gray-700">
                              Belum ada barang
                            </p>

                            <p className="mt-1 text-xs text-gray-400">
                              Tambahkan barang melalui form di atas.
                            </p>

                          </div>

                        </td>
                      </tr>
                    ) : (
                      items.map(
                        (
                          item,
                          index
                        ) => {

                          const itemQty =
                            toNumber(
                              item.qty
                            );

                          const itemPrice =
                            toNumber(
                              item.price
                            );

                          const itemSubtotal =
                            itemQty *
                            itemPrice;

                          const itemPriceChange =
                            getPriceChangeInfo(
                              {
                                ...item.barang,
                                hargaTerakhir:
                                  item.lastPurchasePrice,
                                lastPurchasePrice:
                                  item.lastPurchasePrice,
                                lastPurchaseDate:
                                  item.lastPurchaseDate,
                                hargaPurchaseNumber:
                                  item.lastPurchaseNumber,
                              },
                              itemPrice
                            );

                          return (
                            <tr
                              key={
                                item.barangId
                              }
                              className={`group border-b border-[var(--erp-tone-f0eef1)] transition ${
                                itemPriceChange
                                  ? "bg-amber-50/30 hover:bg-amber-50/60"
                                  : "hover:bg-[#FBFBFB]"
                              }`}
                            >

                              <td className="px-5 py-5">

                                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-f4f2f5)] text-[11px] font-bold text-[var(--erp-arb-776374)]">
                                  {String(
                                    index +
                                      1
                                  ).padStart(
                                    2,
                                    "0"
                                  )}
                                </span>

                              </td>

                              <td className="px-5 py-5">

                                <div className="flex items-center gap-3">

                                  <div
                                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                                      itemPriceChange
                                        ? "bg-amber-100 text-amber-600"
                                        : "bg-[var(--erp-panel-tone-f3f2f4)] text-[var(--erp-legacy-7a4e73)]"
                                    }`}
                                  >
                                    {itemPriceChange ? (
                                      <AlertTriangle
                                        size={
                                          17
                                        }
                                      />
                                    ) : (
                                      <Package
                                        size={
                                          17
                                        }
                                      />
                                    )}
                                  </div>

                                  <div className="min-w-0">

                                    <div className="flex flex-wrap items-center gap-2">

                                      <p className="truncate font-bold text-[var(--erp-arb-281d30)]">
                                        {
                                          item
                                            .barang
                                            .name
                                        }
                                      </p>

                                      {itemPriceChange && (
                                        <span
                                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[8px] font-black uppercase tracking-wider ${
                                            itemPriceChange.direction ===
                                            "up"
                                              ? "bg-amber-100 text-amber-700"
                                              : "bg-blue-100 text-blue-700"
                                          }`}
                                        >
                                          {itemPriceChange.direction ===
                                          "up" ? (
                                            <TrendingUp
                                              size={10}
                                            />
                                          ) : (
                                            <TrendingDown
                                              size={10}
                                            />
                                          )}

                                          Harga Berubah
                                        </span>
                                      )}

                                    </div>

                                    <p className="mt-1 text-xs text-gray-400">
                                      {
                                        item
                                          .barang
                                          .code
                                      }

                                      {item
                                        .barang
                                        .barcode && (
                                        <>
                                          {" "}
                                          •{" "}
                                          {
                                            item
                                              .barang
                                              .barcode
                                          }
                                        </>
                                      )}
                                    </p>

                                    {itemPriceChange && (
                                      <p className="mt-1 text-[10px] text-amber-700/80">
                                        Harga terakhir Rp{" "}
                                        {formatRupiah(
                                          itemPriceChange.previousPrice
                                        )}{" "}
                                        → sekarang Rp{" "}
                                        {formatRupiah(
                                          itemPriceChange.currentPrice
                                        )}
                                      </p>
                                    )}

                                  </div>

                                </div>

                              </td>

                              <td className="px-5 py-5">

                                <span className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-600">
                                  {
                                    item
                                      .barang
                                      .unit
                                  }
                                </span>

                              </td>

                              <td className="px-5 py-5 text-right">

                                {canEdit ? (
                                  <input
                                    type="number"
                                    min="0.01"
                                    step="any"
                                    value={
                                      itemQty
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
                                    className="h-9 w-24 rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card px-3 text-right text-xs font-semibold outline-none focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                                  />
                                ) : (
                                  <span className="font-semibold text-[var(--erp-arb-281d30)]">
                                    {
                                      itemQty
                                    }
                                  </span>
                                )}

                              </td>

                              <td className="px-5 py-5 text-right">

                                {canEdit ? (
                                  <div className="flex flex-col items-end gap-1.5">

                                    <input
                                      type="number"
                                      min="0"
                                      step="any"
                                      value={
                                        itemPrice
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
                                      className={`h-9 w-36 rounded-xl border bg-card px-3 text-right text-xs font-semibold outline-none focus:ring-4 ${
                                        itemPriceChange
                                          ? itemPriceChange.direction ===
                                            "up"
                                            ? "border-amber-300 focus:border-amber-500 focus:ring-amber-500/10"
                                            : "border-blue-300 focus:border-blue-500 focus:ring-blue-500/10"
                                          : "border-[var(--erp-tone-ddd9e1)] focus:border-[var(--erp-tone-7a4e73)] focus:ring-[var(--erp-tone-7a4e73)]/10"
                                      }`}
                                    />

                                    {itemPriceChange && (
                                      <span
                                        className={`inline-flex items-center gap-1 text-[9px] font-bold ${
                                          itemPriceChange.direction ===
                                          "up"
                                            ? "text-amber-700"
                                            : "text-blue-700"
                                        }`}
                                      >
                                        {itemPriceChange.direction ===
                                        "up" ? (
                                          <ArrowUpRight
                                            size={10}
                                          />
                                        ) : (
                                          <ArrowDownRight
                                            size={10}
                                          />
                                        )}

                                        {itemPriceChange.direction ===
                                        "up"
                                          ? "+"
                                          : "-"}
                                        {formatPercent(
                                          itemPriceChange.percentage
                                        )}
                                        %
                                      </span>
                                    )}

                                  </div>
                                ) : (
                                  <span className="font-semibold text-gray-600">
                                    Rp{" "}
                                    {formatRupiah(
                                      itemPrice
                                    )}
                                  </span>
                                )}

                              </td>

                              <td className="px-5 py-5 text-right">

                                <span className="font-black text-[var(--erp-arb-281d30)]">
                                  Rp{" "}
                                  {formatRupiah(
                                    itemSubtotal
                                  )}
                                </span>

                              </td>

                              {canEdit && (
                                <td className="px-5 py-5 text-center">

                                  <button
                                    type="button"
                                    onClick={() =>
                                      removeItem(
                                        item.barangId
                                      )
                                    }
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-500 opacity-70 transition hover:bg-red-100 hover:text-red-700 group-hover:opacity-100"
                                    title="Hapus barang"
                                  >
                                    <Trash2
                                      size={
                                        16
                                      }
                                    />
                                  </button>

                                </td>
                              )}

                            </tr>
                          );
                        }
                      )
                    )}

                  </tbody>

                  <tfoot>

                    <tr className="bg-[var(--erp-panel-tone-f9f8f9)]">

                      <td
                        colSpan={5}
                        className="px-5 py-5 text-right text-xs font-bold uppercase tracking-wider text-[var(--erp-arb-776374)]"
                      >
                        Grand Total
                      </td>

                      <td className="px-5 py-5 text-right">

                        <span className="text-xl font-black text-[var(--erp-arb-281d30)]">
                          Rp{" "}
                          {formatRupiah(
                            total
                          )}
                        </span>

                      </td>

                      {canEdit && (
                        <td />
                      )}

                    </tr>

                  </tfoot>

                </table>

              </div>

            </section>

            {/* ==================================================
                REMARKS
            ================================================== */}

            {remarks.trim() && (
              <section className="overflow-hidden rounded-[26px] border border-[var(--erp-tone-e3e0e6)] bg-card shadow-[0_8px_30px_rgba(24,53,45,0.045)]">

                <div className="border-b border-[var(--erp-tone-ebe9ed)] px-5 py-5 md:px-6">

                  <div className="flex items-center justify-between gap-4">

                    <div className="flex items-center gap-3">

                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                        <MessageSquare
                          size={19}
                        />
                      </div>

                      <div>
                        <h2 className="font-bold">
                          Keterangan PO
                        </h2>

                        <p className="text-xs text-gray-500">
                          Catatan yang tersimpan pada Purchase Order.
                        </p>
                      </div>

                    </div>


                  </div>

                </div>

                <div className="p-5 md:p-6">

                  <div className="rounded-2xl border border-[var(--erp-tone-e9e7ea)] bg-[#FBFBFB] px-5 py-4">

                    <p className="whitespace-pre-wrap text-sm leading-6 text-gray-600">
                      {remarks}
                    </p>

                  </div>

                </div>

              </section>
            )}

          </div>

          {/* ==================================================
              RIGHT SUMMARY
          ================================================== */}

          <aside className="xl:sticky xl:top-6 xl:self-start">

            <div className="overflow-hidden rounded-[28px] border border-[var(--erp-tone-e3e0e6)] bg-card shadow-[0_14px_45px_rgba(24,53,45,0.08)]">

              {/* DARK SUMMARY */}

              <div className="relative overflow-hidden bg-[var(--erp-tone-281d30)] p-6 text-white">

                <div className="pointer-events-none absolute -right-12 -top-16 h-40 w-40 rounded-full bg-white/5" />

                <div className="pointer-events-none absolute -bottom-20 -left-10 h-36 w-36 rounded-full bg-white/5" />

                <div className="relative">

                  <div className="flex items-center gap-3">

                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10">
                      <Sparkles
                        size={20}
                      />
                    </div>

                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-white/45">
                        ORDER SUMMARY
                      </p>

                      <h2 className="font-bold">
                        Ringkasan PO
                      </h2>
                    </div>

                  </div>

                  <div className="mt-8">

                    <p className="text-xs text-white/45">
                      Grand Total
                    </p>

                    <p className="mt-1 break-words text-3xl font-black tracking-tight">
                      Rp{" "}
                      {formatRupiah(
                        total
                      )}
                    </p>

                  </div>

                </div>

              </div>

              {/* SUMMARY */}

              <div className="space-y-5 p-5">

                <div className="grid grid-cols-2 gap-3">

                  <div className="rounded-2xl border border-[var(--erp-tone-e9e7ea)] bg-[#FBFBFB] p-4">

                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                      Items
                    </p>

                    <p className="mt-1 text-xl font-black text-[var(--erp-arb-281d30)]">
                      {items.length}
                    </p>

                  </div>

                  <div className="rounded-2xl border border-[var(--erp-tone-e9e7ea)] bg-[#FBFBFB] p-4">

                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                      Qty
                    </p>

                    <p className="mt-1 text-xl font-black text-[var(--erp-arb-281d30)]">
                      {totalQty}
                    </p>

                  </div>

                </div>

                {/* ==================================================
                    PREMIUM PRICE ALERT SUMMARY
                ================================================== */}

                {changedPriceCount >
                  0 && (
                  <div className="relative overflow-hidden rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-orange-50 p-4">

                    <div className="absolute -right-7 -top-7 h-20 w-20 rounded-full bg-amber-100/60" />

                    <div className="relative">

                      <div className="flex items-start gap-3">

                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
                          <ShieldAlert
                            size={18}
                          />
                        </div>

                        <div className="min-w-0">

                          <div className="flex items-center gap-2">

                            <p className="text-xs font-black text-[var(--erp-arb-281d30)]">
                              Perhatian Harga
                            </p>

                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[8px] font-black uppercase tracking-wider text-amber-700">
                              Review
                            </span>

                          </div>

                          <p className="mt-1 text-[10px] leading-5 text-gray-500">
                            Terdapat{" "}
                            <span className="font-black text-amber-700">
                              {changedPriceCount} item
                            </span>{" "}
                            dengan harga berbeda dari pembelian terakhir.
                          </p>

                        </div>

                      </div>

                      <div className="mt-3 rounded-xl border border-amber-100 bg-white/80 px-3 py-2.5">

                        <div className="flex items-center justify-between gap-3">

                          <span className="text-[9px] font-semibold text-gray-400">
                            Status pemeriksaan
                          </span>

                          <span className="inline-flex items-center gap-1.5 text-[9px] font-black text-amber-700">
                            <AlertTriangle
                              size={11}
                            />
                            Perlu perhatian
                          </span>

                        </div>

                      </div>

                    </div>

                  </div>
                )}

                <div className="space-y-4">

                  <div className="flex items-start gap-3">

                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                      <Building2
                        size={16}
                      />
                    </div>

                    <div className="min-w-0">

                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                        Outlet
                      </p>

                      <p className="mt-1 truncate text-sm font-bold text-[var(--erp-arb-473b50)]">
                        {selectedOutlet?.name ||
                          "-"}
                      </p>

                      {selectedOutlet?.code && (
                        <p className="mt-0.5 text-[11px] text-gray-400">
                          {
                            selectedOutlet.code
                          }
                        </p>
                      )}

                    </div>

                  </div>

                  <div className="flex items-start gap-3">

                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                      <UserRound
                        size={16}
                      />
                    </div>

                    <div className="min-w-0">

                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                        Supplier
                      </p>

                      <p className="mt-1 truncate text-sm font-bold text-[var(--erp-arb-473b50)]">
                        {selectedSupplier?.name ||
                          "-"}
                      </p>

                      {selectedSupplier?.code && (
                        <p className="mt-0.5 text-[11px] text-gray-400">
                          {
                            selectedSupplier.code
                          }
                        </p>
                      )}

                    </div>

                  </div>

                  <div className="flex items-start gap-3">

                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                      <CreditCard
                        size={16}
                      />
                    </div>

                    <div>

                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                        Pembayaran
                      </p>

                      <p className="mt-1 text-sm font-bold text-[var(--erp-arb-473b50)]">
                        {purchase.paymentMethod ||
                          "-"}
                      </p>

                    </div>

                  </div>

                  <div className="flex items-start gap-3">

                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                      <CalendarDays
                        size={16}
                      />
                    </div>

                    <div>

                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                        Tanggal
                      </p>

                      <p className="mt-1 text-sm font-bold text-[var(--erp-arb-473b50)]">
                        {formatPurchaseDate(
                          purchase.purchaseDate
                        )}
                      </p>

                    </div>

                  </div>

                </div>

                <div className="border-t border-[var(--erp-tone-ebe9ed)] pt-5">

                  <div className="flex items-end justify-between gap-4">

                    <div>
                      <p className="text-xs font-semibold text-gray-400">
                        Total Purchase
                      </p>

                      <p className="mt-1 text-sm text-gray-500">
                        {items.length} item
                      </p>
                    </div>

                    <p className="text-xl font-black text-[var(--erp-arb-281d30)]">
                      Rp{" "}
                      {formatRupiah(
                        total
                      )}
                    </p>

                  </div>

                </div>

                {/* DRAFT ACTION */}

                {isDraft && (
                  <div className="rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-[var(--erp-panel-tone-f9f8f9)] p-4">

                    <div className="flex gap-3">

                      <div className="mt-0.5 text-[var(--erp-legacy-7a4e73)]">
                        <Pencil
                          size={16}
                        />
                      </div>

                      <div>

                        <p className="text-xs font-bold text-[var(--erp-arb-473b50)]">
                          Mode Draft
                        </p>

                        <p className="mt-1 text-[11px] leading-5 text-gray-500">
                          PO masih dapat diedit sebelum di-approve.
                        </p>

                      </div>

                    </div>

                  </div>
                )}

                {!canEdit && (
                  <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4">

                    <div className="flex gap-3">

                      <div className="mt-0.5 text-emerald-600">
                        <CheckCircle2
                          size={17}
                        />
                      </div>

                      <div>

                        <p className="text-xs font-bold text-emerald-700">
                          Purchase Order Terkunci
                        </p>

                        <p className="mt-1 text-[11px] leading-5 text-emerald-700/70">
                          PO dengan status {purchase.status} tidak dapat diedit.
                        </p>

                      </div>

                    </div>

                  </div>
                )}

                {/* MAIN ACTION */}

                {canEdit && (
                  <button
                    type="button"
                    onClick={
                      handleSave
                    }
                    disabled={
                      saving ||
                      deleting ||
                      approving ||
                      exporting
                    }
                    className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--erp-tone-7a4e73)] px-5 text-sm font-bold text-white shadow-lg shadow-[var(--erp-legacy-7a4e73)]/20 transition hover:-translate-y-0.5 hover:bg-[var(--erp-tone-574565)] disabled:cursor-not-allowed disabled:opacity-50"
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
                        <Save
                          size={17}
                        />
                        Simpan Perubahan
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    router.push(
                      `/outlet/purchase/${id}`
                    )
                  }
                  className="h-11 w-full rounded-2xl border border-[var(--erp-tone-ddd9e1)] bg-card text-sm font-bold text-gray-600 transition hover:bg-[var(--erp-panel-tone-f7f6f7)]"
                >
                  Kembali ke Purchase
                </button>

              </div>
            </div>
          </aside>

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

          {canEdit && (
            <button
              type="button"
              onClick={
                handleSave
              }
              disabled={
                saving ||
                deleting ||
                approving ||
                exporting
              }
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-7a4e73)] px-6 text-sm font-bold text-white"
            >
              {saving ? (
                <RefreshCw
                  size={17}
                  className="animate-spin"
                />
              ) : (
                <Save
                  size={17}
                />
              )}

              {saving
                ? "Menyimpan..."
                : "Simpan Perubahan"}
            </button>
          )}

        </div>

      </div>
    </div>
  );
}