
"use client";

import { useEffect, useMemo, useState } from "react";

import {
  PackageCheck,
  ShoppingCart,
  CalendarDays,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  X,
  Barcode,
  ScanLine,
  Plus,
  Trash2,
  Package,
  ClipboardCheck,
  Boxes,
  ArrowRight,
  Sparkles,
  ChevronRight,
  CircleCheck,
  Clock3,
  ShieldCheck,
  ScanBarcode,
} from "lucide-react";

import BarcodeInputScanner from "@/components/BarcodeInputScanner";

interface ReceiveRow {
  rowId: string;
  barangId: number;
  name: string;
  poQty: number;
  alreadyReceivedQty: number;
  price: number;
  hasExpired: boolean;
  batchNumber: string;
  expiredDate: string;
  qty: number;
  isBatchRow: boolean;
}

export default function BarangMasukPage() {
  // =====================================================
  // PURCHASE ORDER
  // =====================================================

  const [purchase, setPurchase] = useState<any[]>([]);
  const [selected, setSelected] = useState<any | null>(null);

  // =====================================================
  // SUPPLIER INVOICE - WAJIB
  // =====================================================

  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [tempoBasis, setTempoBasis] = useState<"PO_DATE" | "INVOICE_EXCHANGE_DATE">("PO_DATE");
  const [invoiceExchangeDate, setInvoiceExchangeDate] = useState("");
  const [showTempoSettings, setShowTempoSettings] = useState(false);
  const isTempo = String(selected?.paymentMethod ?? "").trim().toUpperCase() === "TEMPO";

  // =====================================================
  // RECEIVE ROWS
  // =====================================================

  const [rows, setRows] = useState<ReceiveRow[]>([]);

  // =====================================================
  // LOADING
  // =====================================================

  const [loadingPurchase, setLoadingPurchase] = useState(true);
  const [receiving, setReceiving] = useState(false);

  // =====================================================
  // SCANNER BARANG
  // =====================================================

  const [showBarangScanner, setShowBarangScanner] = useState(false);
  const [barangScanMessage, setBarangScanMessage] = useState("");

  // =====================================================
  // SCANNER BATCH
  // =====================================================

  const [showBatchScanner, setShowBatchScanner] = useState(false);
  const [batchScanMessage, setBatchScanMessage] = useState("");
  const [batchScanTarget, setBatchScanTarget] = useState("");

  // =====================================================
  // LOAD PURCHASE
  // =====================================================

  async function loadPurchase() {
    try {
      setLoadingPurchase(true);

      const res = await fetch("/api/purchase", {
        cache: "no-store",
      });

      const json = await res.json();

      if (!res.ok) {
        throw new Error(
          json.message || "Gagal mengambil Purchase Order"
        );
      }

      const purchases = Array.isArray(json)
        ? json
        : Array.isArray(json.data)
        ? json.data
        : [];

      const approved = purchases.filter(
        (po: any) =>
          po.status === "APPROVED" &&
          po.source === "PUSAT"
      );

      setPurchase(approved);
    } catch (error) {
      console.error("LOAD PURCHASE ERROR:", error);
      setPurchase([]);
    } finally {
      setLoadingPurchase(false);
    }
  }

  useEffect(() => {
    loadPurchase();
  }, []);

  // =====================================================
  // PILIH PO
  // QTY OTOMATIS = SISA QTY PO
  // =====================================================

  function pilihPO(po: any) {
    setSelected(po);
    setTempoBasis("PO_DATE");
    setInvoiceExchangeDate("");
    setShowTempoSettings(false);

    setInvoiceNumber("");

    setBarangScanMessage("");
    setBatchScanMessage("");

    setShowBarangScanner(false);
    setShowBatchScanner(false);

    setBatchScanTarget("");

    const newRows: ReceiveRow[] = (po.items ?? []).map(
      (item: any, index: number) => {
        const poQty = Number(item.qty ?? 0);
        const alreadyReceivedQty = Number(item.receivedQty ?? 0);

        const remainingQty = Math.max(
          0,
          poQty - alreadyReceivedQty
        );

        return {
          rowId: `${item.barangId}-main-${index}`,

          barangId: Number(item.barangId),

          name: item.barang?.name ?? "-",

          poQty,

          alreadyReceivedQty,

          price: Number(item.price ?? 0),

          hasExpired: Boolean(item.barang?.hasExpired),

          batchNumber: "",

          expiredDate: "",

          // OTOMATIS TERISI SESUAI SISA PO
          qty: remainingQty,

          isBatchRow: false,
        };
      }
    );

    setRows(newRows);
  }

  // =====================================================
  // BARANG ROWS
  // =====================================================

  function getBarangRows(barangId: number) {
    return rows.filter(
      (row) => row.barangId === barangId
    );
  }

  // =====================================================
  // TOTAL INPUT QTY
  // =====================================================

  function getInputQty(barangId: number) {
    return getBarangRows(barangId).reduce(
      (total, row) =>
        total + Number(row.qty || 0),
      0
    );
  }

  // =====================================================
  // SISA QTY PO
  // =====================================================

  function getRemainingQty(barangId: number) {
    const barangRows = getBarangRows(barangId);

    if (!barangRows.length) {
      return 0;
    }

    const first = barangRows[0];

    const remainingPO = Math.max(
      0,
      first.poQty - first.alreadyReceivedQty
    );

    const inputQty = getInputQty(barangId);

    return Math.max(
      0,
      remainingPO - inputQty
    );
  }

  // =====================================================
  // UPDATE QTY
  // QTY BOLEH DIEDIT MANUAL
  // =====================================================

  function updateQty(index: number, value: string) {
    const row = rows[index];

    if (!row) return;

    let newQty = value === "" ? 0 : Number(value);

    if (!Number.isFinite(newQty)) {
      newQty = 0;
    }

    newQty = Math.max(0, Math.floor(newQty));

    const otherQty =
      getInputQty(row.barangId) -
      Number(row.qty || 0);

    const remainingForThisRow = Math.max(
      0,
      row.poQty -
        row.alreadyReceivedQty -
        otherQty
    );

    newQty = Math.min(
      newQty,
      remainingForThisRow
    );

    setRows((current) =>
      current.map((item, i) =>
        i === index
          ? {
              ...item,
              qty: newQty,
            }
          : item
      )
    );
  }

  // =====================================================
  // UPDATE BATCH
  // =====================================================

  function updateBatch(index: number, value: string) {
    setRows((current) =>
      current.map((item, i) =>
        i === index
          ? {
              ...item,
              batchNumber: value,
            }
          : item
      )
    );
  }

  // =====================================================
  // UPDATE EXPIRED
  // =====================================================

  function updateExpired(index: number, value: string) {
    setRows((current) =>
      current.map((item, i) =>
        i === index
          ? {
              ...item,
              expiredDate: value,
            }
          : item
      )
    );
  }

  // =====================================================
  // TAMBAH BATCH
  // =====================================================

  function addBatch(index: number) {
    const source = rows[index];

    if (!source || !source.hasExpired) {
      return;
    }

    const newRow: ReceiveRow = {
      ...source,

      rowId: `${source.barangId}-batch-${Date.now()}-${Math.random()}`,

      batchNumber: "",

      expiredDate: "",

      qty: 0,

      isBatchRow: true,
    };

    setRows((current) => {
      const result = [...current];

      result.splice(index + 1, 0, newRow);

      return result;
    });

    setBatchScanTarget(newRow.rowId);
  }

  // =====================================================
  // HAPUS BATCH
  // =====================================================

  function removeBatch(index: number) {
    const row = rows[index];

    if (!row || !row.isBatchRow) {
      return;
    }

    if (batchScanTarget === row.rowId) {
      setBatchScanTarget("");
    }

    setRows((current) =>
      current.filter((_, i) => i !== index)
    );
  }

  // =====================================================
  // SCAN BARANG
  // =====================================================

  function handleBarangScan(barcode: string) {
    const code = barcode.trim();

    if (!code) return;

    if (!selected) {
      setBarangScanMessage(
        "Pilih Purchase Order terlebih dahulu."
      );
      return;
    }

    const item = selected.items?.find((item: any) => {
      const itemBarcode = String(
        item.barang?.barcode ?? ""
      ).trim();

      const itemCode = String(
        item.barang?.code ?? ""
      ).trim();

      return itemBarcode === code || itemCode === code;
    });

    if (!item) {
      setBarangScanMessage(
        `Barcode ${code} tidak ditemukan di PO ${selected.number}.`
      );
      return;
    }

    const barangId = Number(item.barangId);

    const remaining = getRemainingQty(barangId);

    if (remaining <= 0) {
      setBarangScanMessage(
        `${item.barang?.name ?? "Barang"} sudah mencapai Qty PO.`
      );
      return;
    }

    const rowIndex = rows.findIndex(
      (row) =>
        row.barangId === barangId &&
        !row.isBatchRow
    );

    if (rowIndex === -1) {
      setBarangScanMessage(
        "Baris barang tidak ditemukan."
      );
      return;
    }

    setRows((current) =>
      current.map((row, index) => {
        if (index !== rowIndex) return row;

        return {
          ...row,
          qty: Number(row.qty || 0) + 1,
        };
      })
    );

    const newTotal = getInputQty(barangId) + 1;

    setBarangScanMessage(
      `✓ ${item.barang?.name ?? "Barang"} — Qty ${newTotal}/${Number(
        item.qty ?? 0
      ) - Number(item.receivedQty ?? 0)}`
    );
  }

  // =====================================================
  // PARSE BATCH SCAN
  // =====================================================

  function parseBatchScan(
    rawValue: string
  ): {
    batchNumber: string;
    expiredDate: string;
    barangId: number | null;
  } {
    const raw = rawValue.trim();

    try {
      const data = JSON.parse(raw);

      if (data && typeof data === "object") {
        return {
          batchNumber: String(
            data.batchNumber ?? data.batch ?? ""
          ).trim(),

          expiredDate: data.expiredDate
            ? String(data.expiredDate).substring(0, 10)
            : "",

          barangId:
            data.barangId !== undefined &&
            data.barangId !== null
              ? Number(data.barangId)
              : null,
        };
      }
    } catch {
      // Bukan JSON
    }

    if (raw.startsWith("MGB|")) {
      const parts = raw.split("|");

      const barangId = Number(parts[1]);

      return {
        batchNumber: String(parts[2] ?? "").trim(),

        expiredDate: parts[4]
          ? String(parts[4]).substring(0, 10)
          : "",

        barangId: Number.isInteger(barangId)
          ? barangId
          : null,
      };
    }

    return {
      batchNumber: raw,
      expiredDate: "",
      barangId: null,
    };
  }

  // =====================================================
  // SCAN BATCH
  // =====================================================

  function handleBatchScan(barcode: string) {
    const raw = barcode.trim();

    if (!raw) return;

    if (!batchScanTarget) {
      setBatchScanMessage(
        "Pilih barang/batch tujuan terlebih dahulu."
      );
      return;
    }

    const targetIndex = rows.findIndex(
      (row) => row.rowId === batchScanTarget
    );

    if (targetIndex === -1) {
      setBatchScanMessage(
        "Baris batch tujuan tidak ditemukan."
      );
      return;
    }

    const targetRow = rows[targetIndex];

    const parsed = parseBatchScan(raw);

    if (!parsed.batchNumber) {
      setBatchScanMessage(
        "Hasil scan tidak memiliki Batch Number."
      );
      return;
    }

    if (
      parsed.barangId !== null &&
      parsed.barangId !== targetRow.barangId
    ) {
      setBatchScanMessage(
        `QR Batch bukan untuk barang "${targetRow.name}".`
      );
      return;
    }

    setRows((current) =>
      current.map((row) =>
        row.rowId === batchScanTarget
          ? {
              ...row,
              batchNumber: parsed.batchNumber,
              expiredDate:
                parsed.expiredDate || row.expiredDate,
            }
          : row
      )
    );

    setBatchScanMessage(
      `✓ Batch "${parsed.batchNumber}" berhasil dimasukkan ke ${targetRow.name}.`
    );

    setShowBatchScanner(false);
  }

  // =====================================================
  // VALIDASI
  // =====================================================

  function validate() {
    if (!selected) {
      alert("Pilih Purchase Order terlebih dahulu.");
      return false;
    }

    if (!rows.length) {
      alert("Tidak ada barang pada Purchase Order.");
      return false;
    }

    // INVOICE WAJIB UNTUK SEMUA METODE PEMBAYARAN
    if (!invoiceNumber.trim()) {
      alert(
        "Nomor Invoice Supplier wajib diisi sebelum penerimaan barang diproses."
      );

      return false;
    }

    const barangIds = [
      ...new Set(rows.map((row) => row.barangId)),
    ];

    for (const barangId of barangIds) {
      const barangRows = getBarangRows(barangId);

      if (!barangRows.length) continue;

      const first = barangRows[0];

      const totalQty = barangRows.reduce(
        (total, row) =>
          total + Number(row.qty || 0),
        0
      );

      const sisaPO = Math.max(
        0,
        first.poQty - first.alreadyReceivedQty
      );

      if (totalQty <= 0) {
        alert(
          `Qty ${first.name} yang diterima harus lebih dari 0.`
        );

        return false;
      }

      if (totalQty > sisaPO) {
        alert(
          `Qty ${first.name} melebihi sisa PO.\n\n` +
          `Sisa PO: ${sisaPO}\n` +
          `Qty diterima: ${totalQty}`
        );

        return false;
      }

      if (first.hasExpired) {
        for (const row of barangRows) {
          const qty = Number(row.qty || 0);

          if (qty <= 0) continue;

          if (!row.batchNumber.trim()) {
            alert(
              `Batch Number wajib diisi untuk ${row.name}.`
            );

            return false;
          }

          if (!row.expiredDate) {
            alert(
              `Expired Date wajib diisi untuk batch ${row.batchNumber}.`
            );

            return false;
          }
        }
      }
    }

    // ===================================================
    // DUPLICATE BATCH
    // ===================================================

    for (const barangId of barangIds) {
      const barangRows = getBarangRows(barangId).filter(
        (row) => Number(row.qty || 0) > 0
      );

      if (barangRows.length <= 1) continue;

      const batches = barangRows.map(
        (row) => row.batchNumber.trim().toLowerCase()
      );

      const duplicate = batches.find(
        (batch, index) =>
          batches.indexOf(batch) !== index
      );

      if (duplicate) {
        const barang = barangRows[0]?.name ?? "Barang";

        alert(
          `Batch "${duplicate}" digunakan lebih dari satu kali untuk ${barang}.`
        );

        return false;
      }
    }

    return true;
  }

  // =====================================================
  // RECEIVE
  // =====================================================

  async function receive() {
    if (!validate()) return;

    setReceiving(true);

    try {
      const receiveItems = rows
        .filter((row) => Number(row.qty || 0) > 0)
        .map((row) => ({
          barangId: Number(row.barangId),

          qty: Number(row.qty),

          price: Number(row.price || 0),

          batchNumber: row.hasExpired
            ? row.batchNumber.trim()
            : null,

          expiredDate: row.hasExpired
            ? row.expiredDate
            : null,
        }));

      const payload = {
        purchaseId: Number(selected.id),

        items: receiveItems,

        invoiceNumber: invoiceNumber.trim(),
        ...(isTempo ? { tempoBasis, invoiceExchangeDate: tempoBasis === "INVOICE_EXCHANGE_DATE" ? invoiceExchangeDate || null : null } : {}),
      };

      console.log("GOODS RECEIPT PAYLOAD:", payload);

      const res = await fetch("/api/goods-receipt", {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify(payload),
      });

      const json = await res.json();

      if (!res.ok || !json.success) {
        alert(
          json.message ?? "Gagal menerima barang."
        );

        return;
      }

      alert(
        json.message ?? "Barang berhasil diterima."
      );

      resetForm();

      await loadPurchase();
    } catch (error) {
      console.error("RECEIVE BARANG ERROR:", error);

      alert(
        "Terjadi kesalahan saat menerima barang."
      );
    } finally {
      setReceiving(false);
    }
  }

  // =====================================================
  // TOTAL QTY
  // =====================================================

  const totalReceive = useMemo(
    () =>
      rows.reduce(
        (total, row) =>
          total + Number(row.qty || 0),
        0
      ),
    [rows]
  );

  // =====================================================
  // TOTAL ITEM
  // =====================================================

  const totalItem = useMemo(
    () =>
      new Set(rows.map((row) => row.barangId)).size,
    [rows]
  );

  // =====================================================
  // TOTAL PO QTY
  // =====================================================

  const totalPOQty = useMemo(
    () =>
      rows
        .filter((row) => !row.isBatchRow)
        .reduce(
          (total, row) =>
            total +
            Math.max(
              0,
              row.poQty - row.alreadyReceivedQty
            ),
          0
        ),
    [rows]
  );

  // =====================================================
  // RECEIVE PROGRESS
  // =====================================================

  const receiveProgress = useMemo(() => {
    if (totalPOQty <= 0) return 0;

    return Math.min(
      100,
      Math.round((totalReceive / totalPOQty) * 100)
    );
  }, [totalReceive, totalPOQty]);

  // =====================================================
  // TOTAL BATCH
  // =====================================================

  const totalBatch = useMemo(
    () =>
      rows.filter(
        (row) => row.hasExpired && row.isBatchRow
      ).length,
    [rows]
  );

  // =====================================================
  // TARGET BATCH
  // =====================================================

  const batchTargets = useMemo(
    () => rows.filter((row) => row.hasExpired),
    [rows]
  );

  // =====================================================
  // RESET
  // =====================================================

  function resetForm() {
    if (receiving) return;

    setSelected(null);
    setTempoBasis("PO_DATE");
    setInvoiceExchangeDate("");
    setShowTempoSettings(false);
    setInvoiceNumber("");
    setRows([]);

    setBarangScanMessage("");
    setBatchScanMessage("");

    setShowBarangScanner(false);
    setShowBatchScanner(false);

    setBatchScanTarget("");
  }

  // =====================================================
  // FORMAT DATE
  // =====================================================

  function formatDate(value: any) {
    if (!value) return "-";

    try {
      return new Date(value).toLocaleDateString(
        "id-ID",
        {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }
      );
    } catch {
      return "-";
    }
  }

  // =====================================================
  // LOCK BODY SCROLL
  // =====================================================

  useEffect(() => {
    if (!selected) return;

    const previousOverflow =
      document.body.style.overflow;

    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow =
        previousOverflow;
    };
  }, [selected]);

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <div className="mgb-barang-masuk-page min-h-screen bg-[var(--erp-panel-tone-f6f5f6)] text-[var(--erp-arb-281d30)]">
      <div className="mx-auto max-w-[1600px] p-4 md:p-6 lg:p-8">

        {/* PREMIUM HEADER */}

        <div className="relative mb-7 overflow-hidden rounded-[24px] border border-[var(--erp-tone-e3e0e6)] bg-card shadow-[0_8px_35px_rgba(24,53,45,0.06)]">
          <div className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[var(--erp-panel-tone-efedf0)] blur-3xl" />
          <div className="absolute -bottom-32 left-1/3 h-64 w-64 rounded-full bg-[var(--erp-panel-tone-f3f2f4)] blur-3xl" />

          <div className="relative flex flex-col gap-6 p-6 md:p-7 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--erp-tone-7a4e73)] text-white shadow-[0_8px_20px_rgba(73,127,112,0.25)]">
                <PackageCheck size={27} />
              </div>

              <div>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--erp-panel-tone-efedf0)] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--erp-legacy-7a4e73)]">
                    <Sparkles size={12} />
                    Inventory Receiving
                  </span>

                  <span className="rounded-full border border-[var(--erp-tone-e3e0e6)] bg-card px-3 py-1 text-[11px] font-semibold text-gray-500">
                    Gudang Pusat
                  </span>
                </div>

                <h1 className="text-2xl font-bold tracking-tight text-[var(--erp-arb-281d30)] md:text-3xl">
                  Barang Masuk
                </h1>

                <p className="mt-1.5 max-w-2xl text-sm leading-6 text-gray-500">
                  Kelola penerimaan barang dari Purchase Order
                  dengan Qty otomatis, kontrol batch, expired date,
                  dan validasi invoice supplier.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={loadPurchase}
              disabled={loadingPurchase}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card px-5 text-sm font-semibold text-[var(--erp-arb-473b50)] shadow-sm transition-all hover:-translate-y-0.5 hover:bg-[var(--erp-panel-tone-faf9fa)] disabled:opacity-50"
            >
              <RefreshCw
                size={17}
                className={loadingPurchase ? "animate-spin" : ""}
              />
              Refresh Data
            </button>
          </div>
        </div>

        {/* OVERVIEW CARDS */}

        <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

          <div className="group rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                  PO Siap Diproses
                </p>
                <p className="mt-2 text-3xl font-bold text-[var(--erp-arb-281d30)]">
                  {loadingPurchase ? "—" : purchase.length.toLocaleString("id-ID")}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                <ShoppingCart size={20} />
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2 text-xs text-gray-400">
              <Clock3 size={14} />
              Menunggu penerimaan
            </div>
          </div>

          <div className="group rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                  Item PO Aktif
                </p>
                <p className="mt-2 text-3xl font-bold text-[var(--erp-arb-281d30)]">
                  {selected ? totalItem.toLocaleString("id-ID") : "—"}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f1eff3)] text-[var(--erp-legacy-7a4e73)]">
                <Boxes size={20} />
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2 text-xs text-gray-400">
              <Package size={14} />
              {selected ? "Barang pada PO terpilih" : "Pilih PO untuk melihat"}
            </div>
          </div>

          <div className="group rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                  Qty Penerimaan
                </p>
                <p className="mt-2 text-3xl font-bold text-[var(--erp-arb-281d30)]">
                  {selected ? totalReceive.toLocaleString("id-ID") : "—"}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F1F5EE] text-[#607E4D]">
                <PackageCheck size={20} />
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2 text-xs text-gray-400">
              <ClipboardCheck size={14} />
              Qty aktual yang diterima
            </div>
          </div>

          <div className="group rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-[var(--erp-tone-281d30)] p-5 shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#BFD6CE]">
                  Progress
                </p>
                <p className="mt-2 text-3xl font-bold text-white">
                  {selected ? `${receiveProgress}%` : "—"}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-white">
                <CircleCheck size={20} />
              </div>
            </div>
            <div className="mt-4">
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-card transition-all duration-500"
                  style={{ width: `${selected ? receiveProgress : 0}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] text-[#BFD6CE]">
                {selected
                  ? `${totalReceive.toLocaleString("id-ID")} / ${totalPOQty.toLocaleString("id-ID")} Qty`
                  : "Pilih PO untuk memulai"}
              </p>
            </div>
          </div>
        </div>

        {/* PO LIST */}

        <div className="mb-7 overflow-hidden rounded-[24px] border border-[var(--erp-tone-e3e0e6)] bg-card shadow-[0_8px_30px_rgba(24,53,45,0.045)]">
          <div className="flex flex-col gap-4 border-b border-[var(--erp-tone-ebe9ed)] bg-[#FBFCFB] p-5 md:flex-row md:items-center md:justify-between md:px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                <ShoppingCart size={20} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-bold text-[var(--erp-arb-281d30)]">
                    Purchase Order Siap Diterima
                  </h2>
                  <span className="rounded-full bg-[var(--erp-panel-tone-efedf0)] px-2.5 py-1 text-[10px] font-bold text-[var(--erp-legacy-7a4e73)]">
                    {purchase.length}
                  </span>
                </div>
                <p className="mt-1 text-xs text-gray-500">
                  Pilih Purchase Order yang telah approved.
                </p>
              </div>
            </div>

            <div className="hidden items-center gap-2 text-xs font-medium text-gray-400 md:flex">
              <ShieldCheck size={15} />
              Approved PO only
            </div>
          </div>

          <div className="p-5 md:p-6">
            {loadingPurchase ? (
              <div className="grid gap-3">
                {[1, 2, 3].map((item) => (
                  <div
                    key={item}
                    className="animate-pulse rounded-2xl border border-[var(--erp-tone-ebe9ed)] p-5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="space-y-2">
                        <div className="h-4 w-40 rounded bg-gray-200" />
                        <div className="h-3 w-56 rounded bg-gray-100" />
                      </div>
                      <div className="h-10 w-24 rounded-xl bg-gray-100" />
                    </div>
                  </div>
                ))}
              </div>
            ) : purchase.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--erp-tone-ddd9e0)] bg-[#FBFCFB] px-6 py-16 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                  <CheckCircle2 size={30} />
                </div>
                <h3 className="mt-5 text-base font-bold text-[var(--erp-arb-281d30)]">
                  Semua PO Sudah Tertangani
                </h3>
                <p className="mt-2 max-w-md text-sm leading-6 text-gray-400">
                  Tidak ada Purchase Order pusat dengan status APPROVED.
                </p>
                <button
                  type="button"
                  onClick={loadPurchase}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card px-4 py-2.5 text-sm font-semibold text-[var(--erp-legacy-7a4e73)]"
                >
                  <RefreshCw size={15} />
                  Periksa Lagi
                </button>
              </div>
            ) : (
              <div className="grid gap-3">
                {purchase.map((po: any) => {
                  const itemCount = po.items?.length ?? 0;

                  const totalQty = (po.items ?? []).reduce(
                    (total: number, item: any) =>
                      total + Number(item.qty ?? 0),
                    0
                  );

                  return (
                    <button
                      type="button"
                      key={po.id}
                      onClick={() => pilihPO(po)}
                      className="group w-full rounded-2xl border border-[var(--erp-tone-e7e5e9)] bg-card p-4 text-left transition-all hover:border-[#B8D0C5] hover:bg-[#FCFCFC] hover:shadow-md md:p-5"
                    >
                      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                        <div className="flex min-w-0 items-start gap-4">
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f1eff3)] text-[var(--erp-legacy-7a4e73)]">
                            <ShoppingCart size={21} />
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate font-bold text-[var(--erp-arb-281d30)]">
                                {po.number}
                              </span>
                              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">
                                APPROVED
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--erp-panel-tone-efedf0)] px-2.5 py-1 text-[10px] font-bold text-[var(--erp-legacy-7a4e73)]">
                                <ScanLine size={11} />
                                BUKA PENERIMAAN
                              </span>
                            </div>

                            <p className="mt-1.5 truncate text-sm font-medium text-gray-600">
                              {po.supplier?.name ?? po.supplierName ?? "-"}
                            </p>

                            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-400">
                              <span className="inline-flex items-center gap-1.5">
                                <CalendarDays size={13} />
                                {formatDate(po.date ?? po.purchaseDate)}
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <Package size={13} />
                                {itemCount} item
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <Boxes size={13} />
                                {totalQty.toLocaleString("id-ID")} Qty
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-4 border-t border-[var(--erp-tone-ebe9ed)] pt-4 lg:min-w-[210px] lg:border-0 lg:pt-0">
                          <div className="lg:text-right">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                              Total PO
                            </p>
                            <p className="mt-1 text-base font-bold text-[var(--erp-arb-281d30)]">
                              Rp {Number(po.total ?? 0).toLocaleString("id-ID")}
                            </p>
                          </div>
                          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)] transition group-hover:bg-[var(--erp-tone-7a4e73)] group-hover:text-white">
                            <ChevronRight size={19} />
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* =====================================================
          RECEIVING WORKSPACE MODAL
      ===================================================== */}

      {selected && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[var(--erp-tone-1c1522)]/75 p-2 backdrop-blur-md sm:p-4 lg:p-6"
          onMouseDown={(e) => {
            if (
              e.target === e.currentTarget &&
              !receiving
            ) {
              resetForm();
            }
          }}
        >
          <div
            className="relative flex max-h-[96vh] w-full max-w-[1500px] flex-col overflow-hidden rounded-[22px] border border-[var(--erp-tone-e3e0e6)] bg-card shadow-[0_25px_100px_rgba(0,0,0,0.35)] sm:max-h-[94vh] sm:rounded-[28px]"
            onMouseDown={(e) => e.stopPropagation()}
          >
            {/* MODAL TOP BAR */}

            <div className="flex shrink-0 items-center justify-between border-b border-[var(--erp-tone-e9e7ea)] bg-card px-5 py-3.5 md:px-6">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--erp-arb-7e697b)]">
                <PackageCheck size={16} className="text-[var(--erp-legacy-7a4e73)]" />
                INVENTORY RECEIVING
                <ChevronRight size={13} />
                <span className="text-[var(--erp-arb-281d30)]">
                  {selected.number}
                </span>
              </div>

              <button
                type="button"
                onClick={resetForm}
                disabled={receiving}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--erp-tone-e5e3e7)] bg-card text-gray-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                title="Tutup modal"
              >
                <X size={19} />
              </button>
            </div>

            {/* MODAL CONTENT */}

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">

              {/* WORKSPACE HEADER */}

              <div className="relative overflow-hidden border-b border-[var(--erp-tone-e9e7ea)] bg-[var(--erp-tone-281d30)]">
                <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[var(--erp-tone-7a4e73)]/30 blur-3xl" />

                <div className="relative p-5 md:p-6">
                  <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
                    <div className="flex items-start gap-4">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white ring-1 ring-white/10">
                        <ClipboardCheck size={22} />
                      </div>

                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#B8D0C7]">
                          Receiving Workspace
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <h2 className="text-xl font-bold text-white md:text-2xl">
                            PO {selected.number}
                          </h2>
                          <span className="rounded-full bg-emerald-400/15 px-2.5 py-1 text-[10px] font-bold text-emerald-200">
                            APPROVED
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm text-[#B8D0C7]">
                          Supplier:{" "}
                          <span className="font-semibold text-white">
                            {selected.supplier?.name ?? selected.supplierName ?? "-"}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setBarangScanMessage("");
                          setShowBarangScanner(true);
                        }}
                        className="inline-flex h-11 items-center gap-2 rounded-xl bg-card px-4 text-sm font-bold text-[var(--erp-arb-281d30)]"
                      >
                        <ScanBarcode size={17} />
                        Scan Barang
                      </button>

                      {batchTargets.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setBatchScanMessage("");
                            setShowBatchScanner(true);

                            if (!batchScanTarget) {
                              setBatchScanTarget(batchTargets[0].rowId);
                            }
                          }}
                          className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 text-sm font-bold text-white"
                        >
                          <Barcode size={17} />
                          Scan Batch
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={resetForm}
                        disabled={receiving}
                        className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-sm font-bold text-white disabled:opacity-40"
                      >
                        <X size={17} />
                        Tutup
                      </button>
                    </div>
                  </div>

                  {/* PROGRESS */}

                  <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-4">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#AFCBC0]">
                          Progress Penerimaan
                        </p>
                        <p className="mt-1 text-sm font-semibold text-white">
                          {totalReceive.toLocaleString("id-ID")}{" "}
                          <span className="font-normal text-[#AFCBC0]">
                            dari
                          </span>{" "}
                          {totalPOQty.toLocaleString("id-ID")} Qty
                        </p>
                      </div>
                      <span className="text-lg font-bold text-white">
                        {receiveProgress}%
                      </span>
                    </div>

                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-card transition-all duration-500"
                        style={{ width: `${receiveProgress}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* INVOICE SUPPLIER */}

              <div className="border-b border-[var(--erp-tone-ebe9ed)] bg-card p-5 md:p-6">
                <div className="rounded-2xl border border-[#E4CACA] bg-[#FFFBFA] p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          htmlFor="supplier-invoice-number"
                          className="text-sm font-bold text-[var(--erp-arb-281d30)]"
                        >
                          Nomor Invoice Supplier
                        </label>

                        <span className="rounded-full bg-red-50 px-2.5 py-1 text-[10px] font-bold text-red-600">
                          WAJIB DIISI
                        </span>
                      </div>

                      <p className="mt-1.5 text-xs leading-5 text-gray-500">
                        Masukkan nomor invoice atau faktur resmi
                        yang diberikan supplier. Wajib untuk semua
                        metode pembayaran, termasuk CASH, COD,
                        TRANSFER, dan TEMPO.
                      </p>
                    </div>

                    <div className="w-full lg:max-w-md">
                      <div className="relative">
                        <ClipboardCheck
                          size={17}
                          className="absolute left-3.5 top-3.5 text-[var(--erp-legacy-7a4e73)]"
                        />

                        <input
                          id="supplier-invoice-number"
                          type="text"
                          value={invoiceNumber}
                          onChange={(e) =>
                            setInvoiceNumber(e.target.value)
                          }
                          placeholder="Masukkan nomor invoice supplier"
                          autoComplete="off"
                          required
                          className={`h-12 w-full rounded-xl border bg-card pl-10 pr-4 text-sm font-semibold text-[var(--erp-arb-281d30)] outline-none transition placeholder:font-normal placeholder:text-gray-300 focus:ring-4 ${
                            !invoiceNumber.trim()
                              ? "border-red-200 focus:border-red-400 focus:ring-red-400/10"
                              : "border-[#AFCBC0] focus:border-[var(--erp-tone-7a4e73)] focus:ring-[var(--erp-tone-7a4e73)]/10"
                          }`}
                        />
                      </div>

                      {!invoiceNumber.trim() ? (
                        <p className="mt-2 text-[11px] font-medium text-red-500">
                          Nomor invoice wajib diisi sebelum penerimaan diproses.
                        </p>
                      ) : (
                        <p className="mt-2 text-[11px] font-medium text-[var(--erp-legacy-7a4e73)]">
                          <CheckCircle2 size={12} className="mr-1 inline" />
                          Nomor invoice sudah diisi.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* PENGATURAN TEMPO — hanya untuk PO TEMPO */}
              {isTempo && (
                <div className="border-b border-emerald-200 bg-emerald-50/60 p-5 dark:border-emerald-900 dark:bg-emerald-950/30 md:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="rounded-xl bg-emerald-100 p-3 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200"><CalendarDays size={22} /></div>
                      <div>
                        <h3 className="font-bold text-emerald-950 dark:text-emerald-100">Penghitungan Tempo Supplier</h3>
                        <p className="mt-1 text-xs text-emerald-800 dark:text-emerald-300">
                          {tempoBasis === "PO_DATE" ? "Dasar: tanggal dokumen PO" : "Dasar: tanggal tukar faktur"} · {selected?.supplier?.tempoDays ?? "-"} hari
                        </p>
                      </div>
                    </div>
                    <button type="button" disabled={receiving} onClick={() => setShowTempoSettings(!showTempoSettings)} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-50">
                      <Clock3 size={16} /> {showTempoSettings ? "Tutup pengaturan" : "Atur penghitungan tempo"}
                    </button>
                  </div>
                  {showTempoSettings && (
                    <div className="mt-4 space-y-3 rounded-2xl border border-emerald-200 bg-card p-4 dark:border-emerald-800 dark:bg-slate-900">
                      <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-100">Dasar perhitungan jatuh tempo</p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {([['PO_DATE', 'Dari tanggal dokumen'], ['INVOICE_EXCHANGE_DATE', 'Dari tukar faktur']] as const).map(([value, label]) => (
                          <button key={value} type="button" onClick={() => setTempoBasis(value)} aria-pressed={tempoBasis === value} className={`rounded-xl border px-4 py-3 text-left text-sm font-semibold transition ${tempoBasis === value ? "border-emerald-600 bg-emerald-100 text-emerald-950 dark:bg-emerald-900 dark:text-emerald-100" : "border-slate-200 text-slate-700 hover:border-emerald-400 dark:border-slate-700 dark:text-slate-200"}`}>{label}</button>
                        ))}
                      </div>
                      {tempoBasis === "INVOICE_EXCHANGE_DATE" && (
                        <div>
                          <label htmlFor="central-exchange-date" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Tanggal tukar faktur</label>
                          <input id="central-exchange-date" type="date" value={invoiceExchangeDate} onChange={e => setInvoiceExchangeDate(e.target.value)} className="rounded-xl border border-slate-300 bg-card px-3 py-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white" />
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Kosongkan jika belum tukar faktur. Jatuh tempo menunggu tanggal tukar faktur.</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* SCANNER INFO */}

              <div className="border-b border-[var(--erp-tone-ebe9ed)] bg-[#FBFCFB] p-5 md:p-6">
                <div className="grid gap-4 lg:grid-cols-2">

                  <div className="rounded-2xl border border-[var(--erp-tone-e3e0e6)] bg-card p-5 shadow-sm">
                    <div className="flex items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                        <ScanLine size={20} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-bold text-[var(--erp-arb-281d30)]">
                            Scanner Barang
                          </h3>
                          <span className="rounded-full bg-[var(--erp-panel-tone-efedf0)] px-2 py-0.5 text-[9px] font-bold text-[var(--erp-legacy-7a4e73)]">
                            BARCODE
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-5 text-gray-500">
                          Scan barcode produk untuk menambahkan Qty penerimaan.
                        </p>
                      </div>
                    </div>

                    {barangScanMessage && (
                      <div className="mt-4 flex items-start gap-2 rounded-xl border border-[var(--erp-tone-d8d2dc)] bg-[var(--erp-panel-tone-f4f3f5)] px-3.5 py-3 text-xs font-semibold text-[var(--erp-arb-473b50)]">
                        <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
                        <span>{barangScanMessage}</span>
                      </div>
                    )}
                  </div>

                  {batchTargets.length > 0 && (
                    <div className="rounded-2xl border border-[#E8DEC5] bg-card p-5 shadow-sm">
                      <div className="flex items-start gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F7F1E4] text-[#8A6A28]">
                          <Barcode size={20} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-bold text-[var(--erp-arb-281d30)]">
                              Scanner Batch
                            </h3>
                            <span className="rounded-full bg-[#F7F1E4] px-2 py-0.5 text-[9px] font-bold text-[#8A6A28]">
                              BATCH
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs leading-5 text-gray-500">
                            Scan batch / QR dari kemasan barang expired.
                          </p>
                        </div>
                      </div>

                      <div className="mt-4">
                        <label className="mb-1.5 block text-xs font-semibold text-gray-600">
                          Target Scan
                        </label>

                        <select
                          value={batchScanTarget}
                          onChange={(e) =>
                            setBatchScanTarget(e.target.value)
                          }
                          className="h-10 w-full rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card px-3 text-sm font-medium text-gray-700 outline-none focus:border-[var(--erp-tone-7a4e73)]"
                        >
                          <option value="">Pilih barang / batch</option>
                          {batchTargets.map((row) => (
                            <option key={row.rowId} value={row.rowId}>
                              {row.name}
                              {row.isBatchRow
                                ? " — Batch tambahan"
                                : " — Batch utama"}
                              {row.batchNumber
                                ? ` (${row.batchNumber})`
                                : ""}
                            </option>
                          ))}
                        </select>
                      </div>

                      {batchScanMessage && (
                        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[var(--erp-tone-d8d2dc)] bg-[var(--erp-panel-tone-f4f3f5)] px-3.5 py-3 text-xs font-semibold text-[var(--erp-arb-473b50)]">
                          <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
                          <span>{batchScanMessage}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* TABLE */}

              <div className="p-5 md:p-6">
                <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="font-bold text-[var(--erp-arb-281d30)]">
                      Detail Barang
                    </h3>
                    <p className="mt-1 text-xs text-gray-400">
                      Qty Terima otomatis mengikuti sisa PO dan tetap bisa diedit.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {totalBatch > 0 && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F7F1E4] px-3 py-1.5 text-[11px] font-semibold text-[#8A6A28]">
                        <Barcode size={13} />
                        {totalBatch} batch tambahan
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--erp-panel-tone-efedf0)] px-3 py-1.5 text-[11px] font-semibold text-[var(--erp-legacy-7a4e73)]">
                      <Package size={13} />
                      {totalItem} item
                    </span>
                  </div>
                </div>

                <div className="overflow-hidden rounded-2xl border border-[var(--erp-tone-e5e3e7)]">
                  <div className="overflow-x-auto">
                    <table className="min-w-[1280px] w-full text-sm">
                      <thead className="bg-[var(--erp-panel-tone-f7f6f7)]">
                        <tr className="border-b border-[var(--erp-tone-e7e5e9)]">
                          <th className="w-14 px-4 py-3.5 text-center text-[11px] font-bold uppercase tracking-wide text-[var(--erp-arb-7e697b)]">
                            No
                          </th>
                          <th className="px-4 py-3.5 text-left text-[11px] font-bold uppercase tracking-wide text-[var(--erp-arb-7e697b)]">
                            Barang
                          </th>
                          <th className="w-28 px-4 py-3.5 text-right text-[11px] font-bold uppercase tracking-wide text-[var(--erp-arb-7e697b)]">
                            Qty PO
                          </th>
                          <th className="w-32 px-4 py-3.5 text-right text-[11px] font-bold uppercase tracking-wide text-[var(--erp-arb-7e697b)]">
                            Diterima
                          </th>
                          <th className="w-36 px-4 py-3.5 text-center text-[11px] font-bold uppercase tracking-wide text-[var(--erp-arb-7e697b)]">
                            Qty Terima
                          </th>
                          <th className="w-64 px-4 py-3.5 text-left text-[11px] font-bold uppercase tracking-wide text-[var(--erp-arb-7e697b)]">
                            Batch Number
                          </th>
                          <th className="w-56 px-4 py-3.5 text-left text-[11px] font-bold uppercase tracking-wide text-[var(--erp-arb-7e697b)]">
                            Expired Date
                          </th>
                          <th className="w-48 px-4 py-3.5 text-center text-[11px] font-bold uppercase tracking-wide text-[var(--erp-arb-7e697b)]">
                            Aksi
                          </th>
                        </tr>
                      </thead>

                      <tbody>
                        {rows.map((row, index) => {
                          const inputQty = getInputQty(row.barangId);
                          const remaining = getRemainingQty(row.barangId);
                          const isScanned = Number(row.qty) > 0;

                          const baseRemaining = Math.max(
                            0,
                            row.poQty - row.alreadyReceivedQty
                          );

                          const rowProgress =
                            baseRemaining > 0
                              ? Math.min(
                                  100,
                                  Math.round(
                                    (inputQty / baseRemaining) * 100
                                  )
                                )
                              : 0;

                          return (
                            <tr
                              key={row.rowId}
                              className={`border-b border-[var(--erp-tone-f0eef1)] transition ${
                                row.isBatchRow
                                  ? "bg-[var(--erp-panel-tone-f5f4f6)]"
                                  : isScanned
                                  ? "bg-[#FCFCFC]"
                                  : "bg-card"
                              } hover:bg-[var(--erp-panel-tone-faf9fa)]`}
                            >
                              <td className="px-4 py-4 text-center align-top">
                                <span
                                  className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold ${
                                    row.isBatchRow
                                      ? "bg-[var(--erp-panel-tone-e9e6ec)] text-[var(--erp-legacy-7a4e73)]"
                                      : "bg-[var(--erp-panel-tone-f3f2f3)] text-gray-500"
                                  }`}
                                >
                                  {index + 1}
                                </span>
                              </td>

                              <td className="px-4 py-4 align-top">
                                <div className={`flex items-start gap-3 ${row.isBatchRow ? "pl-5" : ""}`}>
                                  {row.isBatchRow && (
                                    <div className="mt-1 text-[var(--erp-legacy-7a4e73)]">↳</div>
                                  )}

                                  {!row.isBatchRow && isScanned && (
                                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--erp-tone-7a4e73)] text-white">
                                      <CheckCircle2 size={17} />
                                    </div>
                                  )}

                                  {!row.isBatchRow && !isScanned && (
                                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--erp-panel-tone-f2f1f2)] text-gray-400">
                                      <Package size={16} />
                                    </div>
                                  )}

                                  <div className="min-w-0">
                                    <p className="font-bold text-[var(--erp-arb-281d30)]">
                                      {row.name}
                                    </p>

                                    {row.hasExpired && (
                                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                                          <AlertTriangle size={11} />
                                          Batch + Expired
                                        </span>
                                      </div>
                                    )}

                                    {row.isBatchRow && (
                                      <p className="mt-1 text-[11px] font-medium text-[var(--erp-arb-7e697b)]">
                                        Batch tambahan
                                      </p>
                                    )}

                                    {!row.isBatchRow && (
                                      <div className="mt-2 h-1 w-28 overflow-hidden rounded-full bg-[var(--erp-panel-tone-ebe9ed)]">
                                        <div
                                          className="h-full rounded-full bg-[var(--erp-tone-7a4e73)] transition-all"
                                          style={{ width: `${rowProgress}%` }}
                                        />
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>

                              <td className="px-4 py-4 text-right align-top">
                                {!row.isBatchRow ? (
                                  <div>
                                    <p className="font-bold text-gray-700">
                                      {row.poQty.toLocaleString("id-ID")}
                                    </p>
                                    <p className="mt-1 text-[10px] text-gray-400">
                                      Qty order
                                    </p>
                                  </div>
                                ) : (
                                  <span className="text-gray-300">—</span>
                                )}
                              </td>

                              <td className="px-4 py-4 text-right align-top">
                                {!row.isBatchRow ? (
                                  <div>
                                    <p className="font-bold text-gray-700">
                                      {row.alreadyReceivedQty.toLocaleString("id-ID")}
                                    </p>
                                    <p className="mt-1 text-[10px] text-gray-400">
                                      Sebelumnya
                                    </p>
                                  </div>
                                ) : (
                                  <span className="text-gray-300">—</span>
                                )}
                              </td>

                              {/* QTY EDITABLE */}

                              <td className="px-4 py-4 text-center align-top">
                                <div className="flex flex-col items-center">
                                  <div className={`relative rounded-xl transition ${
                                    isScanned ? "ring-2 ring-[var(--erp-legacy-7a4e73)]/10" : ""
                                  }`}>
                                    <input
                                      type="number"
                                      min="0"
                                      step="1"
                                      value={row.qty}
                                      onChange={(e) =>
                                        updateQty(index, e.target.value)
                                      }
                                      className="h-11 w-28 rounded-xl border border-[#AFCBC0] bg-card px-3 text-center text-sm font-bold text-[var(--erp-arb-281d30)] outline-none transition focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                                    />
                                  </div>

                                  <div className="mt-2 flex items-center gap-1.5 text-[10px] text-gray-400">
                                    <span>
                                      Input{" "}
                                      <b className="text-gray-600">{inputQty}</b>
                                    </span>
                                    <span>•</span>
                                    <span>
                                      Sisa{" "}
                                      <b className="text-[var(--erp-legacy-7a4e73)]">{remaining}</b>
                                    </span>
                                  </div>

                                  {!row.isBatchRow && (
                                    <span className="mt-1 text-[9px] font-semibold text-[var(--erp-legacy-7a4e73)]">
                                      OTOMATIS DARI PO
                                    </span>
                                  )}
                                </div>
                              </td>

                              {/* BATCH */}

                              <td className="px-4 py-4 align-top">
                                {row.hasExpired ? (
                                  <div className="relative">
                                    <Barcode
                                      size={16}
                                      className="absolute left-3 top-3.5 text-[var(--erp-legacy-7a4e73)]"
                                    />
                                    <input
                                      type="text"
                                      value={row.batchNumber}
                                      onChange={(e) =>
                                        updateBatch(index, e.target.value)
                                      }
                                      placeholder="BATCH-001"
                                      className="h-11 w-full rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card pl-9 pr-3 text-sm font-medium text-gray-700 outline-none focus:border-[var(--erp-tone-7a4e73)]"
                                    />
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-2 rounded-xl bg-[var(--erp-panel-tone-f8f7f9)] px-3 py-3 text-xs text-gray-400">
                                    <Barcode size={15} />
                                    Tidak menggunakan batch
                                  </div>
                                )}
                              </td>

                              {/* EXPIRED */}

                              <td className="px-4 py-4 align-top">
                                {row.hasExpired ? (
                                  <div className="relative">
                                    <CalendarDays
                                      size={16}
                                      className="absolute left-3 top-3.5 text-[var(--erp-legacy-7a4e73)]"
                                    />
                                    <input
                                      type="date"
                                      value={row.expiredDate}
                                      onChange={(e) =>
                                        updateExpired(index, e.target.value)
                                      }
                                      className="h-11 w-full rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card pl-9 pr-3 text-sm font-medium text-gray-700 outline-none focus:border-[var(--erp-tone-7a4e73)]"
                                    />
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-2 rounded-xl bg-[var(--erp-panel-tone-f8f7f9)] px-3 py-3 text-xs text-gray-400">
                                    <CalendarDays size={15} />
                                    Tidak menggunakan expired
                                  </div>
                                )}
                              </td>

                              {/* AKSI */}

                              <td className="px-4 py-4 text-center align-top">
                                {row.hasExpired ? (
                                  <div className="flex items-center justify-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => addBatch(index)}
                                      className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--erp-tone-7a4e73)] px-3.5 text-xs font-bold text-white shadow-sm transition hover:bg-[var(--erp-tone-584766)]"
                                    >
                                      <Plus size={14} />
                                      Batch
                                    </button>

                                    {row.isBatchRow && (
                                      <button
                                        type="button"
                                        onClick={() => removeBatch(index)}
                                        className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-red-100 bg-red-50 px-3.5 text-xs font-bold text-red-600 transition hover:bg-red-100"
                                      >
                                        <Trash2 size={14} />
                                        Hapus
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-xs text-gray-300">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>

                      <tfoot>
                        <tr className="bg-[var(--erp-panel-tone-f7f6f7)]">
                          <td colSpan={4} className="px-4 py-5 text-right">
                            <div className="text-xs font-semibold uppercase tracking-wide text-[var(--erp-arb-7e697b)]">
                              Total Qty Penerimaan
                            </div>
                          </td>
                          <td className="px-4 py-5 text-center">
                            <div className="inline-flex min-w-[90px] flex-col items-center rounded-xl bg-card px-4 py-2 shadow-sm ring-1 ring-[var(--erp-tone-e5e2e7)]">
                              <span className="text-xl font-bold text-[var(--erp-arb-281d30)]">
                                {totalReceive.toLocaleString("id-ID")}
                              </span>
                              <span className="text-[9px] font-bold uppercase tracking-wide text-[var(--erp-legacy-7a4e73)]">
                                Qty
                              </span>
                            </div>
                          </td>
                          <td colSpan={3} />
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>

                {/* BATCH WARNING */}

                {rows.some((row) => row.hasExpired) && (
                  <div className="mt-5 overflow-hidden rounded-2xl border border-amber-200 bg-amber-50">
                    <div className="flex items-start gap-3 p-4">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-600">
                        <AlertTriangle size={18} />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-amber-800">
                          Perhatian Batch & Expired Date
                        </p>
                        <p className="mt-1 text-xs leading-5 text-amber-700">
                          Barang yang menggunakan sistem expired wajib
                          memiliki Batch Number dan Expired Date. Qty
                          dapat dibagi ke beberapa batch selama totalnya
                          tidak melebihi sisa PO.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* ACTION BAR */}

                <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-[var(--erp-tone-e5e3e7)] bg-[#FBFCFB] p-4 md:flex-row md:items-center md:justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0)] text-[var(--erp-legacy-7a4e73)]">
                      <ShieldCheck size={19} />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[var(--erp-arb-473b50)]">
                        Validasi penerimaan aktif
                      </p>
                      <p className="mt-0.5 text-[11px] text-gray-400">
                        Invoice wajib dan Qty tidak boleh melebihi sisa PO.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col-reverse gap-3 sm:flex-row">
                    <button
                      type="button"
                      onClick={resetForm}
                      disabled={receiving}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card px-5 text-sm font-semibold text-gray-600 transition hover:bg-[var(--erp-panel-tone-f6f5f6)] disabled:opacity-50"
                    >
                      <X size={16} />
                      Batal
                    </button>

                    <button
                      type="button"
                      onClick={receive}
                      disabled={
                        receiving ||
                        totalReceive <= 0 ||
                        !invoiceNumber.trim()
                      }
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-7a4e73)] px-6 text-sm font-bold text-white shadow-[0_6px_18px_rgba(73,127,112,0.22)] transition-all hover:-translate-y-0.5 hover:bg-[var(--erp-tone-584766)] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
                    >
                      {receiving ? (
                        <>
                          <RefreshCw size={17} className="animate-spin" />
                          Memproses Penerimaan...
                        </>
                      ) : (
                        <>
                          <PackageCheck size={17} />
                          Terima Barang
                          <ArrowRight size={16} />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================
          BARANG SCANNER MODAL
      ===================================================== */}

      {showBarangScanner && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[var(--erp-tone-1c1522)]/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl overflow-hidden rounded-[24px] border border-white/10 bg-card shadow-[0_25px_80px_rgba(0,0,0,0.30)]">
            <div className="relative overflow-hidden bg-[var(--erp-tone-281d30)] px-5 py-5 text-white">
              <div className="absolute -right-10 -top-14 h-36 w-36 rounded-full bg-[var(--erp-tone-7a4e73)]/30 blur-2xl" />
              <div className="relative flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10">
                    <ScanBarcode size={21} />
                  </div>
                  <div>
                    <h3 className="font-bold">Scan Barcode Barang</h3>
                    <p className="mt-1 text-xs text-[#B8D0C7]">
                      Scan barcode produk untuk menambah Qty.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBarangScanner(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white"
                >
                  <X size={19} />
                </button>
              </div>
            </div>

            <div className="p-5 md:p-6">
              <div className="mb-4 rounded-xl border border-[var(--erp-tone-e6e4e8)] bg-[var(--erp-panel-tone-f9f8fa)] p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--erp-legacy-7a4e73)]">
                  <ScanLine size={15} />
                  <span>PO {selected?.number}</span>
                </div>
              </div>

              <BarcodeInputScanner onScan={handleBarangScan} />

              {barangScanMessage && (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-[var(--erp-tone-d8d2dc)] bg-[var(--erp-panel-tone-f4f3f5)] px-4 py-3 text-xs font-semibold text-[var(--erp-arb-473b50)]">
                  <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
                  <span>{barangScanMessage}</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowBarangScanner(false)}
                className="mt-5 h-11 w-full rounded-xl border border-[var(--erp-tone-e1dfe3)] bg-card text-sm font-semibold text-gray-600 hover:bg-[var(--erp-panel-tone-f7f6f7)]"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================
          BATCH SCANNER MODAL
      ===================================================== */}

      {showBatchScanner && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[var(--erp-tone-1c1522)]/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl overflow-hidden rounded-[24px] border border-white/10 bg-card shadow-[0_25px_80px_rgba(0,0,0,0.30)]">
            <div className="relative overflow-hidden bg-[var(--erp-tone-281d30)] px-5 py-5 text-white">
              <div className="absolute -right-10 -top-14 h-36 w-36 rounded-full bg-[var(--erp-tone-7a4e73)]/30 blur-2xl" />
              <div className="relative flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10">
                    <Barcode size={21} />
                  </div>
                  <div>
                    <h3 className="font-bold">Scan Batch Number</h3>
                    <p className="mt-1 text-xs text-[#B8D0C7]">
                      Scan barcode atau QR batch dari kemasan.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBatchScanner(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white"
                >
                  <X size={19} />
                </button>
              </div>
            </div>

            <div className="space-y-5 p-5 md:p-6">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wide text-[var(--erp-arb-473b50)]">
                    Target Batch
                  </label>
                  <span className="text-[10px] font-medium text-gray-400">
                    Wajib dipilih
                  </span>
                </div>

                <select
                  value={batchScanTarget}
                  onChange={(e) =>
                    setBatchScanTarget(e.target.value)
                  }
                  className="h-12 w-full rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card px-4 text-sm font-medium text-gray-700 outline-none focus:border-[var(--erp-tone-7a4e73)]"
                >
                  <option value="">Pilih barang / batch</option>
                  {batchTargets.map((row) => (
                    <option key={row.rowId} value={row.rowId}>
                      {row.name}
                      {row.isBatchRow
                        ? " — Batch tambahan"
                        : " — Batch utama"}
                      {row.batchNumber
                        ? ` (${row.batchNumber})`
                        : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-2xl border border-[var(--erp-tone-e7e5e9)] bg-[#FBFCFB] p-4">
                <BarcodeInputScanner onScan={handleBatchScan} />
              </div>

              {batchScanMessage && (
                <div className="flex items-start gap-2 rounded-xl border border-[var(--erp-tone-d8d2dc)] bg-[var(--erp-panel-tone-f4f3f5)] px-4 py-3 text-xs font-semibold text-[var(--erp-arb-473b50)]">
                  <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
                  <span>{batchScanMessage}</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowBatchScanner(false)}
                className="h-11 w-full rounded-xl border border-[var(--erp-tone-e1dfe3)] bg-card text-sm font-semibold text-gray-600 hover:bg-[var(--erp-panel-tone-f7f6f7)]"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Browser-preference Dark Mode: Light Mode tetap mengikuti desain asli. */}
      <style jsx global>{`
        @media (prefers-color-scheme: dark) {
          .mgb-barang-masuk-page {
            background: var(--erp-legacy-110d14) !important;
            color: var(--erp-legacy-ece9ee) !important;
            color-scheme: dark;
          }

          /* Surface utama, kartu, panel, modal, field, dan area tabel. */
          .mgb-barang-masuk-page [class*="bg-card"],
          .mgb-barang-masuk-page [class*="bg-[#F"],
          .mgb-barang-masuk-page [class*="bg-[#E"],
          .mgb-barang-masuk-page [class*="bg-[#D"],
          .mgb-barang-masuk-page [class*="bg-gray-50"],
          .mgb-barang-masuk-page [class*="bg-gray-100"] {
            background-color: var(--erp-legacy-1c1522) !important;
          }

          /* Elemen aksen utama tetap emerald, bukan berubah menjadi abu-abu. */
          .mgb-barang-masuk-page [class*="bg-[var(--erp-tone-7a4e73)]"],
          .mgb-barang-masuk-page [class*="bg-[var(--erp-tone-281d30)]"] {
            background-color: var(--erp-legacy-2c2035) !important;
          }

          /* Transparansi pada header gelap tetap transparan. */
          .mgb-barang-masuk-page [class*="bg-white/"] {
            background-color: rgb(255 255 255 / 0.08) !important;
          }

          .mgb-barang-masuk-page [class*="border-[#"],
          .mgb-barang-masuk-page [class*="border-gray-"],
          .mgb-barang-masuk-page [class*="border-amber-200"] {
            border-color: var(--erp-legacy-3a2e43) !important;
          }

          .mgb-barang-masuk-page [class*="text-[var(--erp-arb-281d30)]"],
          .mgb-barang-masuk-page [class*="text-[var(--erp-arb-473b50)]"],
          .mgb-barang-masuk-page [class*="text-[var(--erp-legacy-7a4e73)]"],
          .mgb-barang-masuk-page [class*="text-[#607E4D]"],
          .mgb-barang-masuk-page [class*="text-[var(--erp-arb-7e697b)]"],
          .mgb-barang-masuk-page [class*="text-gray-700"],
          .mgb-barang-masuk-page [class*="text-gray-600"],
          .mgb-barang-masuk-page [class*="text-gray-500"],
          .mgb-barang-masuk-page [class*="text-gray-400"] {
            color: #b7cec3 !important;
          }

          .mgb-barang-masuk-page [class*="text-[var(--erp-arb-281d30)]"],
          .mgb-barang-masuk-page [class*="text-[var(--erp-arb-473b50)]"] {
            color: var(--erp-legacy-eae7ed) !important;
          }

          /* Input, select, date, dan textarea harus terbaca di tema gelap. */
          .mgb-barang-masuk-page input,
          .mgb-barang-masuk-page select,
          .mgb-barang-masuk-page textarea {
            background-color: var(--erp-legacy-16101b) !important;
            color: var(--erp-legacy-ece9ee) !important;
            border-color: var(--erp-legacy-493c54) !important;
            color-scheme: dark;
          }

          .mgb-barang-masuk-page input::placeholder,
          .mgb-barang-masuk-page textarea::placeholder {
            color: #829f91 !important;
            opacity: 1;
          }

          .mgb-barang-masuk-page option {
            background: var(--erp-legacy-1c1522);
            color: var(--erp-legacy-ece9ee);
          }

          /* Hover dan baris tabel. */
          .mgb-barang-masuk-page [class*="hover:bg-[#"],
          .mgb-barang-masuk-page [class*="hover:bg-gray-"] {
            --tw-bg-opacity: 1;
          }

          .mgb-barang-masuk-page tr,
          .mgb-barang-masuk-page thead,
          .mgb-barang-masuk-page tfoot {
            border-color: var(--erp-legacy-3a2e43) !important;
          }

          .mgb-barang-masuk-page [class*="border-b"],
          .mgb-barang-masuk-page [class*="border-t"] {
            border-color: var(--erp-legacy-3a2e43) !important;
          }

          /* Peringatan batch dan tombol hapus tetap memiliki penanda warna. */
          .mgb-barang-masuk-page [class*="bg-amber-50"] {
            background-color: #332914 !important;
          }
          .mgb-barang-masuk-page [class*="bg-amber-100"] {
            background-color: #493819 !important;
          }
          .mgb-barang-masuk-page [class*="text-amber-800"],
          .mgb-barang-masuk-page [class*="text-amber-700"],
          .mgb-barang-masuk-page [class*="text-amber-600"] {
            color: #f2cf83 !important;
          }
          .mgb-barang-masuk-page [class*="border-amber-"] {
            border-color: #765b2b !important;
          }
          .mgb-barang-masuk-page [class*="bg-red-50"] {
            background-color: #351c1c !important;
          }
          .mgb-barang-masuk-page [class*="border-red-100"] {
            border-color: #713737 !important;
          }
          .mgb-barang-masuk-page [class*="text-red-600"] {
            color: #ffaaaa !important;
          }

          /* Placeholder skeleton dan indikator nonaktif. */
          .mgb-barang-masuk-page [class*="bg-gray-200"],
          .mgb-barang-masuk-page [class*="bg-gray-100"] {
            background-color: var(--erp-legacy-362d3e) !important;
          }
          .mgb-barang-masuk-page [class*="text-gray-300"] {
            color: #789488 !important;
          }

          .mgb-barang-masuk-page button:disabled {
            opacity: 0.48;
          }
        }
      `}</style>
    </div>
  );
}
