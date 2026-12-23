"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Boxes,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileDown,
  Package,
  PackageCheck,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Send,
  Warehouse,
  X,
} from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

type Outlet = { id: number; code: string; name: string };
type Stock = {
  id: number;
  barangId: number;
  stock: number;
  averageCost: number;
  barang: {
    id: number;
    code: string;
    name: string;
    unit: string;
    purchasePrice?: number;
  };
};
type Item = {
  id: number;
  barangId: number;
  qty: number;
  receivedQty: number;
  remainingQty: number;
  unitPrice: number;
  barang: { id: number; code: string; name: string; unit: string };
};
type ReceiveBatchDraft = { batchNumber: string; expiredDate: string; qty: number | string };
type ReceiveItemDraft = { transferItemId: number; batches: ReceiveBatchDraft[] };

type Transfer = {
  id: number;
  number: string;
  transferDate: string;
  status: string;
  remarks?: string | null;
  outlet: Outlet;
  items: Item[];
  totalQty: number;
  totalReceived: number;
  createdBy?: { fullname: string } | null;
};

const numberFormat = (value: unknown) =>
  new Intl.NumberFormat("id-ID", { maximumFractionDigits: 3 }).format(
    Number(value || 0),
  );

const currencyFormat = (value: unknown) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

const dateInputValue = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const formatDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const statusLabel = (status: string) => {
  if (status === "RECEIVED") return "Diterima";
  if (status === "PARTIAL") return "Diterima Sebagian";
  return "Menunggu";
};

const statusClasses = (status: string) => {
  if (status === "RECEIVED")
    return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300";
  if (status === "PARTIAL")
    return "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300";
  return "border-[var(--erp-tone-d4ced8)] bg-[var(--erp-panel-tone-efedf0)] text-[#493956] dark:border-[var(--erp-tone-493956)] dark:bg-[var(--erp-tone-281d30)]/60 dark:text-[#B8D7C8]";
};

const safeFileName = (value: string) =>
  value.replace(/[^a-zA-Z0-9-_]+/g, "-").replace(/-+/g, "-");

export default function TransferGudangPage() {
  const [role, setRole] = useState("");
  const [currentOutletId, setCurrentOutletId] = useState<number | null>(null);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [outletId, setOutletId] = useState("");
  const [stocks, setStocks] = useState<Stock[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [items, setItems] = useState<Record<number, number>>({});
  const [date, setDate] = useState(dateInputValue());
  const [remarks, setRemarks] = useState("");
  const [search, setSearch] = useState("");
  const [historySearch, setHistorySearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error">("success");
  const [generatingReceipt, setGeneratingReceipt] = useState<number | null>(null);
  const [receiveTarget, setReceiveTarget] = useState<Transfer | null>(null);
  const [receiveDrafts, setReceiveDrafts] = useState<ReceiveItemDraft[]>([]);
  const [batchCorrectionTarget, setBatchCorrectionTarget] = useState<Transfer | null>(null);
  const [correctionBatches, setCorrectionBatches] = useState<any[]>([]);
  const [correctionHistory, setCorrectionHistory] = useState<any[]>([]);
  const [correctionReason, setCorrectionReason] = useState<Record<string, string>>({});
  const [correctionLoading, setCorrectionLoading] = useState(false);
  const [correctionSavingId, setCorrectionSavingId] = useState<string | null>(null);
  const canCorrectBatch = ["ADMIN", "ADMIN_PUSAT", "MANAGER"].includes(role);

  const isCentral = ["ADMIN", "ADMIN_PUSAT", "MANAGER", "GUDANG"].includes(role);
  const isOutlet = ["OUTLET_ADMIN", "ADMIN_OUTLET"].includes(role);

  const load = useCallback(async (selectedOutlet?: string) => {
    setLoading(true);
    try {
      const query = selectedOutlet
        ? `?outletId=${encodeURIComponent(selectedOutlet)}`
        : "";
      const response = await fetch(`/api/outlet/transfer-gudang${query}`, {
        cache: "no-store",
      });
      const json = await response.json();
      if (!response.ok || !json.success) {
        throw new Error(json.message || "Gagal memuat data transfer.");
      }
      setRole(json.role || "");
      setCurrentOutletId(json.currentOutletId ?? null);
      setOutlets(json.outlets || []);
      setTransfers(json.data || []);
      setStocks(json.stocks || []);
      if (json.currentOutletId) {
        setOutletId((previous) => previous || String(json.currentOutletId));
      }
    } catch (error: unknown) {
      const text = error instanceof Error ? error.message : "Gagal memuat data.";
      setMessageType("error");
      setMessage(text);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (isCentral) void load(outletId);
  }, [outletId, isCentral, load]);

  const filteredStocks = useMemo(
    () =>
      stocks.filter((stock) =>
        `${stock.barang.code} ${stock.barang.name}`
          .toLowerCase()
          .includes(search.toLowerCase()),
      ),
    [stocks, search],
  );

  const filteredTransfers = useMemo(
    () =>
      transfers.filter((transfer) =>
        `${transfer.number} ${transfer.outlet.name} ${transfer.status}`
          .toLowerCase()
          .includes(historySearch.toLowerCase()),
      ),
    [transfers, historySearch],
  );

  const selectedItems = useMemo(
    () =>
      Object.entries(items)
        .filter(([, quantity]) => quantity > 0)
        .map(([barangId, quantity]) => ({
          barangId: Number(barangId),
          qty: quantity,
        })),
    [items],
  );

  const estimatedValue = selectedItems.reduce((total, item) => {
    const stock = stocks.find((entry) => entry.barangId === item.barangId);
    return (
      total +
      item.qty * Number(stock?.averageCost || stock?.barang.purchasePrice || 0)
    );
  }, 0);

  const stats = useMemo(() => {
    const pending = transfers.filter((transfer) => transfer.status === "SENT").length;
    const partial = transfers.filter((transfer) => transfer.status === "PARTIAL").length;
    const received = transfers.filter((transfer) => transfer.status === "RECEIVED").length;
    const quantity = transfers.reduce(
      (total, transfer) => total + Number(transfer.totalQty || 0),
      0,
    );
    return { total: transfers.length, pending, partial, received, quantity };
  }, [transfers]);

  async function createTransfer() {
    if (!selectedItems.length) {
      setMessageType("error");
      setMessage("Pilih barang dan isi qty transfer terlebih dahulu.");
      return;
    }

    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/outlet/transfer-gudang", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outletId: outletId ? Number(outletId) : undefined,
          transferDate: date,
          remarks,
          items: selectedItems,
        }),
      });
      const json = await response.json();
      if (!response.ok || !json.success) {
        throw new Error(json.message || "Gagal membuat transfer.");
      }
      setMessageType("success");
      setMessage(json.message || "Transfer berhasil dikirim.");
      setItems({});
      setRemarks("");
      setShowForm(false);
      await load(outletId);
    } catch (error: unknown) {
      setMessageType("error");
      setMessage(error instanceof Error ? error.message : "Gagal membuat transfer.");
    } finally {
      setSaving(false);
    }
  }

  function openReceiveModal(transfer: Transfer) {
    const drafts = transfer.items
      .filter((item) => Number(item.remainingQty) > 0)
      .map((item) => ({
        transferItemId: item.id,
        batches: [
          {
            batchNumber: "",
            expiredDate: "",
            qty: Number(item.remainingQty),
          },
        ],
      }));

    setReceiveTarget(transfer);
    setReceiveDrafts(drafts);
  }

  function updateReceiveBatch(
    transferItemId: number,
    batchIndex: number,
    patch: Partial<ReceiveBatchDraft>,
  ) {
    setReceiveDrafts((previous) =>
      previous.map((item) =>
        item.transferItemId !== transferItemId
          ? item
          : {
              ...item,
              batches: item.batches.map((batch, index) =>
                index === batchIndex ? { ...batch, ...patch } : batch,
              ),
            },
      ),
    );
  }

  function addReceiveBatch(transferItemId: number) {
    setReceiveDrafts((previous) =>
      previous.map((item) =>
        item.transferItemId !== transferItemId
          ? item
          : {
              ...item,
              batches: [
                ...item.batches,
                { batchNumber: "", expiredDate: "", qty: 0 },
              ],
            },
      ),
    );
  }

  function removeReceiveBatch(transferItemId: number, batchIndex: number) {
    setReceiveDrafts((previous) =>
      previous.map((item) =>
        item.transferItemId !== transferItemId
          ? item
          : {
              ...item,
              batches: item.batches.filter((_, index) => index !== batchIndex),
            },
      ),
    );
  }

  async function openBatchCorrection(transfer: Transfer) {
    setBatchCorrectionTarget(transfer);
    setCorrectionLoading(true);
    setCorrectionBatches([]);
    setCorrectionHistory([]);
    setCorrectionReason({});
    try {
      const response = await fetch(`/api/outlet/transfer-gudang/${transfer.id}/batch-correction`, { cache: "no-store" });
      const json = await response.json();
      if (!response.ok || !json.success) throw new Error(json.message || "Gagal memuat batch.");
      setCorrectionBatches((json.batches || []).map((batch: any) => ({
        ...batch,
        rowKey: batch.rowKey || (batch.id ? `batch-${batch.id}` : `missing-${batch.transferItemId}`),
        draftBatchNumber: batch.batchNumber || "",
        draftExpiredDate: batch.expiredDate ? new Date(batch.expiredDate).toISOString().slice(0, 10) : "",
      })));
      setCorrectionHistory(json.history || []);
    } catch (error) {
      setMessageType("error");
      setMessage(error instanceof Error ? error.message : "Gagal memuat batch.");
      setBatchCorrectionTarget(null);
    } finally { setCorrectionLoading(false); }
  }

  async function saveBatchCorrection(batch: any) {
    if (!batchCorrectionTarget) return;
    const rowKey = String(batch.rowKey || (batch.id ? `batch-${batch.id}` : `missing-${batch.transferItemId}`));
    const reason = String(correctionReason[rowKey] || "").trim();
    if (!reason) { setMessageType("error"); setMessage("Alasan koreksi / pelengkapan wajib diisi."); return; }
    setCorrectionSavingId(rowKey);
    try {
      const response = await fetch(`/api/outlet/transfer-gudang/${batchCorrectionTarget.id}/batch-correction`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(batch.id ? { batchStockId: batch.id } : {
            transferItemId: batch.transferItemId,
            missingQty: Number(batch.qty || 0),
          }),
          batchNumber: batch.draftBatchNumber,
          expiredDate: batch.draftExpiredDate,
          reason,
        }),
      });
      const json = await response.json();
      if (!response.ok || !json.success) throw new Error(json.message || "Gagal menyimpan koreksi.");
      setMessageType("success"); setMessage(json.message || "Koreksi batch tersimpan.");
      await openBatchCorrection(batchCorrectionTarget);
    } catch (error) {
      setMessageType("error"); setMessage(error instanceof Error ? error.message : "Gagal menyimpan koreksi.");
    } finally { setCorrectionSavingId(null); }
  }

  async function submitReceive() {
    if (!receiveTarget) return;

    const payloadItems = receiveDrafts
      .map((draft) => ({
        transferItemId: draft.transferItemId,
        batches: draft.batches
          .filter((batch) => Number(batch.qty) > 0)
          .map((batch) => ({
            batchNumber: batch.batchNumber.trim(),
            expiredDate: batch.expiredDate,
            qty: Number(batch.qty),
          })),
      }))
      .filter((item) => item.batches.length > 0);

    if (!payloadItems.length) {
      setMessageType("error");
      setMessage("Isi minimal satu batch dengan qty penerimaan lebih dari 0.");
      return;
    }

    for (const draft of payloadItems) {
      for (const batch of draft.batches) {
        if (!Number.isFinite(batch.qty) || batch.qty <= 0) {
          setMessageType("error");
          setMessage("Qty batch harus lebih besar dari 0.");
          return;
        }
      }

      const transferItem = receiveTarget.items.find((item) => item.id === draft.transferItemId);
      const totalBatchQty = draft.batches.reduce((sum, batch) => sum + batch.qty, 0);
      if (!transferItem || totalBatchQty > Number(transferItem.remainingQty) + 1e-9) {
        setMessageType("error");
        setMessage(`Total qty batch ${transferItem?.barang.name || "barang"} melebihi sisa qty transfer.`);
        return;
      }
    }

    setSaving(true);
    setMessage("");
    try {
      const response = await fetch(
        `/api/outlet/transfer-gudang/${receiveTarget.id}/receive`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: payloadItems }),
        },
      );
      const json = await response.json();
      if (!response.ok || !json.success) {
        throw new Error(json.message || "Gagal menerima transfer.");
      }
      setMessageType("success");
      setMessage(json.message || "Penerimaan transfer berhasil disimpan.");
      setReceiveTarget(null);
      setReceiveDrafts([]);
      await load(outletId);
    } catch (error: unknown) {
      setMessageType("error");
      setMessage(error instanceof Error ? error.message : "Gagal menerima transfer.");
    } finally {
      setSaving(false);
    }
  }

  function createReceipt(transfer: Transfer) {
    setGeneratingReceipt(transfer.id);
    try {
      const rows = transfer.items || [];
      const note = (transfer.remarks || "").trim();
      const itemHeight = rows.reduce((sum, item) => {
        const name = item.barang?.name || `Barang #${item.barangId}`;
        const code = item.barang?.code || "-";
        return sum + Math.max(13, Math.ceil(name.length / 28) * 3.2 + Math.ceil(code.length / 28) * 2.5 + 8);
      }, 0);
      const noteLines = Math.max(1, Math.ceil(note.length / 48));
      const estimatedHeight = Math.max(178, 145 + itemHeight + noteLines * 3.5);
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: [80, estimatedHeight],
        compress: true,
      });

      const pageWidth = 80;
      const margin = 5;
      const center = pageWidth / 2;
      const green = [24, 53, 45] as [number, number, number];
      const greenMid = [62, 110, 97] as [number, number, number];
      const greenSoft = [234, 243, 239] as [number, number, number];
      const ink = [35, 52, 46] as [number, number, number];
      const muted = [105, 125, 116] as [number, number, number];
      const line = [211, 226, 218] as [number, number, number];
      let y = 9;

      // Header identitas MGB: hijau hutan, aksen emerald, tanpa warna biru.
      pdf.setFillColor(...green);
      pdf.roundedRect(margin, y - 3, pageWidth - margin * 2, 22, 2, 2, "F");
      pdf.setTextColor(255, 255, 255);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(13);
      pdf.text("MGB INVENTORY", center, y + 5, { align: "center" });
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(6.3);
      pdf.setTextColor(218, 235, 226);
      pdf.text("PT. MITRA GARAM BOGATAMA", center, y + 10, { align: "center" });
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6);
      pdf.setTextColor(177, 224, 202);
      pdf.text("INTERNAL STOCK MOVEMENT", center, y + 15, { align: "center" });
      y += 27;

      pdf.setTextColor(...green);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(9);
      pdf.text("STRUK TRANSFER OUTLET", center, y, { align: "center" });
      y += 4;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(6);
      pdf.setTextColor(...muted);
      pdf.text("BUKTI PENGIRIMAN KE GUDANG PUSAT", center, y, { align: "center" });
      y += 5;

      pdf.setDrawColor(...greenMid);
      pdf.setLineWidth(0.35);
      pdf.setLineDashPattern([1.2, 1], 0);
      pdf.line(margin, y, pageWidth - margin, y);
      pdf.setLineDashPattern([], 0);
      y += 5;

      const addMeta = (label: string, value: string) => {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(6.3);
        pdf.setTextColor(...muted);
        pdf.text(label.toUpperCase(), margin, y);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(6.8);
        pdf.setTextColor(...ink);
        const valueLines = pdf.splitTextToSize(value || "-", 39);
        pdf.text(valueLines, pageWidth - margin, y, { align: "right" });
        y += Math.max(4.1, valueLines.length * 3.1);
      };

      addMeta("No. transfer", transfer.number || "-");
      addMeta("Tanggal", formatDate(transfer.transferDate));
      addMeta("Outlet asal", transfer.outlet?.name || "-");
      addMeta("Kode outlet", transfer.outlet?.code || "-");
      addMeta("Tujuan", "Gudang Pusat / MAIN");
      addMeta("Dibuat oleh", transfer.createdBy?.fullname || "-");
      y += 1.5;

      pdf.setFillColor(...greenSoft);
      pdf.roundedRect(margin, y, pageWidth - margin * 2, 8, 1.5, 1.5, "F");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.4);
      pdf.setTextColor(...green);
      pdf.text("STATUS DOKUMEN", margin + 2, y + 5);
      pdf.setFontSize(7);
      pdf.text(statusLabel(transfer.status).toUpperCase(), pageWidth - margin - 2, y + 5, { align: "right" });
      y += 13;

      const tableRows = rows.map((item) => {
        const unitPrice = Number(item.unitPrice || 0);
        const quantity = Number(item.qty || 0);
        const received = Number(item.receivedQty || 0);
        const remaining = Math.max(0, quantity - received);
        const itemName = item.barang?.name || `Barang #${item.barangId}`;
        const itemCode = item.barang?.code || "-";
        const unit = item.barang?.unit || "unit";
        return [
          `${itemName}\n${itemCode} · ${currencyFormat(unitPrice)}/${unit}`,
          `${numberFormat(quantity)}\nTerima ${numberFormat(received)}\nSisa ${numberFormat(remaining)}`,
          currencyFormat(quantity * unitPrice),
        ];
      });

      autoTable(pdf, {
        startY: y,
        margin: { left: margin, right: margin },
        tableWidth: pageWidth - margin * 2,
        theme: "plain",
        head: [["BARANG / HARGA SATUAN", "QTY", "JUMLAH"]],
        body: tableRows,
        styles: {
          font: "helvetica",
          fontSize: 6.1,
          cellPadding: { top: 2.3, right: 1.1, bottom: 2.3, left: 1.1 },
          textColor: ink,
          lineColor: line,
          lineWidth: 0.15,
          overflow: "linebreak",
          valign: "middle",
        },
        headStyles: {
          fillColor: green,
          textColor: [255, 255, 255],
          fontStyle: "bold",
          fontSize: 5.7,
          cellPadding: 2.2,
        },
        alternateRowStyles: { fillColor: [247, 250, 248] },
        columnStyles: {
          0: { cellWidth: 35, halign: "left" },
          1: { cellWidth: 15, halign: "center", fontStyle: "bold" },
          2: { cellWidth: 20, halign: "right", fontStyle: "bold" },
        },
        didParseCell(data) {
          if (data.section === "body" && data.column.index === 0) {
            data.cell.styles.fontSize = 6;
          }
        },
      });

      let finalY = (pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? y + 8;
      finalY += 5;

      const totalQty = rows.reduce((sum, item) => sum + Number(item.qty || 0), 0);
      const receivedQty = rows.reduce((sum, item) => sum + Number(item.receivedQty || 0), 0);
      const remainingQty = rows.reduce((sum, item) => sum + Math.max(0, Number(item.qty || 0) - Number(item.receivedQty || 0)), 0);
      const totalValue = rows.reduce((sum, item) => sum + Number(item.qty || 0) * Number(item.unitPrice || 0), 0);

      pdf.setDrawColor(...line);
      pdf.setLineWidth(0.25);
      pdf.line(margin, finalY, pageWidth - margin, finalY);
      finalY += 5;

      const addTotal = (label: string, value: string, strong = false) => {
        pdf.setFont("helvetica", strong ? "bold" : "normal");
        pdf.setFontSize(strong ? 8 : 6.7);
        pdf.setTextColor(...(strong ? green : muted));
        pdf.text(label, margin, finalY);
        pdf.setTextColor(...(strong ? green : ink));
        pdf.text(value, pageWidth - margin, finalY, { align: "right" });
        finalY += strong ? 6 : 4.4;
      };

      addTotal("Total qty dikirim", numberFormat(totalQty));
      addTotal("Total qty diterima", numberFormat(receivedQty));
      addTotal("Sisa belum diterima", numberFormat(remainingQty));
      addTotal("Jumlah jenis barang", `${rows.length} item`);
      finalY += 1.5;
      pdf.setFillColor(...greenSoft);
      pdf.roundedRect(margin, finalY - 3.5, pageWidth - margin * 2, 11, 1.5, 1.5, "F");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.3);
      pdf.setTextColor(...greenMid);
      pdf.text("TOTAL NILAI TRANSFER", margin + 2, finalY + 1);
      pdf.setFontSize(8.2);
      pdf.setTextColor(...green);
      pdf.text(currencyFormat(totalValue), pageWidth - margin - 2, finalY + 1, { align: "right" });
      finalY += 13;

      pdf.setDrawColor(...line);
      pdf.line(margin, finalY, pageWidth - margin, finalY);
      finalY += 5;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.5);
      pdf.setTextColor(...green);
      pdf.text("CATATAN TRANSFER", margin, finalY);
      finalY += 3.5;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(6.2);
      pdf.setTextColor(...muted);
      const wrappedNote = pdf.splitTextToSize(note || "Tidak ada catatan.", pageWidth - margin * 2);
      pdf.text(wrappedNote, margin, finalY);
      finalY += wrappedNote.length * 3.1 + 8;

      // Area tanda tangan pengirim dan penerima untuk verifikasi fisik.
      pdf.setDrawColor(...line);
      pdf.line(margin, finalY, pageWidth - margin, finalY);
      finalY += 5;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.2);
      pdf.setTextColor(...ink);
      pdf.text("PENGIRIM", 22, finalY, { align: "center" });
      pdf.text("PENERIMA", 58, finalY, { align: "center" });
      finalY += 17;
      pdf.setDrawColor(...muted);
      pdf.line(9, finalY, 35, finalY);
      pdf.line(45, finalY, 71, finalY);
      finalY += 3.5;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(5.5);
      pdf.setTextColor(...muted);
      pdf.text("(Nama & tanda tangan)", 22, finalY, { align: "center" });
      pdf.text("(Nama & tanda tangan)", 58, finalY, { align: "center" });
      finalY += 7;

      pdf.setFillColor(...green);
      pdf.roundedRect(margin, finalY, pageWidth - margin * 2, 10, 1.5, 1.5, "F");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.2);
      pdf.setTextColor(255, 255, 255);
      pdf.text("MGB INVENTORY  •  DOKUMEN INTERNAL", center, finalY + 4, { align: "center" });
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(5.2);
      pdf.setTextColor(218, 235, 226);
      pdf.text(`Dicetak ${new Date().toLocaleString("id-ID")}`, center, finalY + 7.2, { align: "center" });

      pdf.save(`Struk-${safeFileName(transfer.number || `Transfer-${transfer.id}`)}-80mm.pdf`);
    } catch (error: unknown) {
      setMessageType("error");
      setMessage(
        error instanceof Error
          ? `Gagal membuat PDF struk: ${error.message}`
          : "Gagal membuat PDF struk.",
      );
    } finally {
      setGeneratingReceipt(null);
    }
  }

  return (
    <main className="min-h-screen space-y-6 bg-[var(--erp-panel-tone-f7f6f7)] p-4 text-[#281D30] dark:bg-[var(--erp-tone-110d15)] dark:text-[#EFEDF0] md:p-7">
      <section className="relative isolate overflow-hidden rounded-[28px] bg-gradient-to-br from-[var(--erp-tone-110d15)] via-[var(--erp-tone-271d2f)] to-[var(--erp-tone-281d30)] p-6 text-white shadow-xl shadow-slate-900/10 md:p-8">
        <div className="pointer-events-none absolute -right-16 -top-24 -z-10 h-72 w-72 rounded-full bg-[#A9D6BE]/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 right-1/3 -z-10 h-64 w-64 rounded-full bg-[#A9D6BE]/10 blur-3xl" />
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-bold tracking-[0.18em] text-emerald-100">
              <ArrowLeftRight size={14} /> INVENTORY MOVEMENT
            </div>
            <h1 className="text-2xl font-black tracking-tight md:text-4xl">
              Transfer Outlet ke Gudang Pusat
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300 md:text-base">
              Kelola pengiriman stok dari outlet ke gudang pusat. Stok outlet
              berkurang saat dikirim dan stok pusat bertambah setelah diterima.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void load(outletId)}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/15 disabled:opacity-60"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
            {isOutlet && (
              <button
                type="button"
                onClick={() => setShowForm((value) => !value)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#A9D6BE] px-4 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-950/20 transition hover:bg-[var(--erp-tone-d5cfd9)]"
              >
                <Plus size={17} /> Transfer Baru
              </button>
            )}
          </div>
        </div>
        <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-white/[0.08] p-4 backdrop-blur-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-300">
              Total dokumen <ArrowLeftRight size={15} />
            </div>
            <div className="mt-2 text-2xl font-black tabular-nums">{numberFormat(stats.total)}</div>
            <div className="mt-1 text-[11px] text-slate-400">Seluruh riwayat transfer</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.08] p-4 backdrop-blur-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-300">
              Menunggu diterima <Clock3 size={15} />
            </div>
            <div className="mt-2 text-2xl font-black tabular-nums">{numberFormat(stats.pending)}</div>
            <div className="mt-1 text-[11px] text-slate-400">Perlu diproses gudang pusat</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.08] p-4 backdrop-blur-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-300">
              Sudah diterima <PackageCheck size={15} />
            </div>
            <div className="mt-2 text-2xl font-black tabular-nums">{numberFormat(stats.received)}</div>
            <div className="mt-1 text-[11px] text-slate-400">Dokumen selesai</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.08] p-4 backdrop-blur-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-300">
              Total kuantitas <Boxes size={15} />
            </div>
            <div className="mt-2 text-2xl font-black tabular-nums">{numberFormat(stats.quantity)}</div>
            <div className="mt-1 text-[11px] text-slate-400">Akumulasi qty transfer</div>
          </div>
        </div>
      </section>

      {message && (
        <div
          className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm shadow-sm ${
            messageType === "error"
              ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
              : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
          }`}
        >
          <span>{message}</span>
          <button type="button" onClick={() => setMessage("")} aria-label="Tutup pesan">
            <X size={16} />
          </button>
        </div>
      )}

      {isCentral && (
        <section className="rounded-2xl border border-slate-200/80 bg-card p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
            <Building2 size={15} /> Filter outlet asal
          </div>
          <select
            value={outletId}
            onChange={(event) => setOutletId(event.target.value)}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm font-semibold text-slate-800 outline-none transition focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <option value="">Semua outlet</option>
            {outlets.map((outlet) => (
              <option key={outlet.id} value={outlet.id}>
                {outlet.name} ({outlet.code})
              </option>
            ))}
          </select>
        </section>
      )}

      {showForm && isOutlet && (
        <section className="overflow-hidden rounded-3xl border border-emerald-100 bg-card shadow-lg shadow-emerald-950/5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-emerald-50 to-white px-5 py-4 dark:border-slate-800 dark:from-emerald-950/40 dark:to-slate-900">
            <div>
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-emerald-600 dark:text-emerald-300">
                <Send size={14} /> Form pengiriman
              </div>
              <h2 className="mt-1 text-lg font-black text-slate-900 dark:text-white">
                Buat Transfer ke Gudang Pusat
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {outlets.find((outlet) => outlet.id === currentOutletId)?.name || "Outlet Anda"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border border-slate-200 bg-card p-2 text-slate-500 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
              aria-label="Tutup form"
            >
              <X size={17} />
            </button>
          </div>

          <div className="space-y-4 p-5">
            <div className="grid gap-3 md:grid-cols-2">
              <label className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Tanggal transfer
                <div className="relative mt-2">
                  <CalendarDays className="pointer-events-none absolute left-3 top-3 text-slate-400" size={16} />
                  <input
                    type="date"
                    value={date}
                    onChange={(event) => setDate(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm font-medium normal-case text-slate-800 outline-none focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </label>
              <label className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Catatan transfer
                <input
                  value={remarks}
                  onChange={(event) => setRemarks(event.target.value)}
                  placeholder="Contoh: Pengiriman stok ke gudang pusat"
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium normal-case text-slate-800 outline-none focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
            </div>

            <div className="relative">
              <Search className="absolute left-3.5 top-3 text-slate-400" size={17} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari kode atau nama barang..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/15 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
              <div className="max-h-[430px] overflow-auto">
                <table className="w-full min-w-[680px] text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-100 text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3 text-left">Barang</th>
                      <th className="px-4 py-3 text-right">Stok tersedia</th>
                      <th className="px-4 py-3 text-right">Harga / unit</th>
                      <th className="px-4 py-3 text-right">Qty transfer</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStocks.map((stock) => (
                      <tr
                        key={stock.barangId}
                        className="border-t border-slate-100 transition hover:bg-emerald-50/40 dark:border-slate-800 dark:hover:bg-slate-800/50"
                      >
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-800 dark:text-slate-100">
                            {stock.barang.name}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-400">
                            {stock.barang.code}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums">
                          {numberFormat(stock.stock)} {stock.barang.unit}
                        </td>
                        <td className="px-4 py-3 text-right text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                          {currencyFormat(stock.averageCost || stock.barang.purchasePrice || 0)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <input
                            type="number"
                            min="0"
                            max={stock.stock}
                            step="0.001"
                            value={items[stock.barangId] ?? ""}
                            onChange={(event) =>
                              setItems((previous) => ({
                                ...previous,
                                [stock.barangId]:
                                  event.target.value === ""
                                    ? 0
                                    : Math.min(Number(event.target.value), Number(stock.stock)),
                              }))
                            }
                            className="w-28 rounded-lg border border-slate-200 bg-card px-2.5 py-2 text-right text-sm font-bold tabular-nums outline-none focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/15 dark:border-slate-700 dark:bg-slate-950"
                          />
                        </td>
                      </tr>
                    ))}
                    {!filteredStocks.length && (
                      <tr>
                        <td colSpan={4} className="px-4 py-12 text-center text-sm text-slate-400">
                          Tidak ada stok yang cocok dengan pencarian.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex flex-col gap-4 rounded-2xl bg-slate-50 p-4 dark:bg-slate-950/70 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {selectedItems.length} jenis barang dipilih
                </div>
                <div className="mt-1 text-xl font-black tracking-tight text-slate-900 dark:text-white">
                  {currencyFormat(estimatedValue)}
                </div>
                <div className="text-[11px] text-slate-400">Estimasi nilai berdasarkan harga rata-rata outlet</div>
              </div>
              <button
                type="button"
                disabled={saving || !selectedItems.length}
                onClick={() => void createTransfer()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-584666)] px-6 py-3 text-sm font-extrabold text-white shadow-lg shadow-emerald-600/20 transition hover:bg-[var(--erp-tone-483854)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send size={16} /> {saving ? "Memproses..." : "Kirim Transfer"}
              </button>
            </div>
          </div>
        </section>
      )}

      <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-card shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-5 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-emerald-600 dark:text-emerald-300">
              <ReceiptText size={15} /> Dokumen persediaan
            </div>
            <h2 className="mt-1 text-xl font-black tracking-tight text-slate-900 dark:text-white">
              Riwayat Transfer
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Lihat status pengiriman, proses penerimaan, dan cetak struk thermal 80mm.
            </p>
          </div>
          <div className="relative w-full lg:w-80">
            <Search className="absolute left-3.5 top-3 text-slate-400" size={17} />
            <input
              value={historySearch}
              onChange={(event) => setHistorySearch(event.target.value)}
              placeholder="Cari nomor, outlet, atau status..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/15 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1020px] text-sm">
            <thead className="bg-slate-50 text-[10px] font-extrabold uppercase tracking-[0.13em] text-slate-500 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3.5 text-left">Dokumen transfer</th>
                <th className="px-4 py-3.5 text-left">Outlet asal</th>
                <th className="px-4 py-3.5 text-left">Tanggal</th>
                <th className="px-4 py-3.5 text-right">Total qty</th>
                <th className="px-4 py-3.5 text-right">Diterima</th>
                <th className="px-4 py-3.5 text-center">Status</th>
                <th className="px-5 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredTransfers.map((transfer) => (
                <tr
                  key={transfer.id}
                  className="border-t border-slate-100 transition hover:bg-slate-50/80 dark:border-slate-800 dark:hover:bg-slate-800/40"
                >
                  <td className="px-5 py-4">
                    <div className="font-extrabold tracking-tight text-emerald-700 dark:text-emerald-300">
                      {transfer.number}
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      {transfer.items?.length || 0} jenis barang
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <div className="font-bold text-slate-800 dark:text-slate-100">
                      {transfer.outlet?.name || "-"}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">
                      {transfer.outlet?.code || "-"}
                    </div>
                  </td>
                  <td className="px-4 py-4 font-medium text-slate-600 dark:text-slate-300">
                    {formatDate(transfer.transferDate)}
                  </td>
                  <td className="px-4 py-4 text-right font-bold tabular-nums">
                    {numberFormat(transfer.totalQty)}
                  </td>
                  <td className="px-4 py-4 text-right font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                    {numberFormat(transfer.totalReceived)}
                  </td>
                  <td className="px-4 py-4 text-center">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-extrabold ${statusClasses(transfer.status)}`}
                    >
                      {transfer.status === "RECEIVED" ? (
                        <CheckCircle2 size={12} />
                      ) : (
                        <Clock3 size={12} />
                      )}
                      {statusLabel(transfer.status)}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => createReceipt(transfer)}
                        disabled={generatingReceipt === transfer.id}
                        title="Unduh struk transfer 80mm"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-card px-3 py-2 text-xs font-extrabold text-slate-700 shadow-sm transition hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-300"
                      >
                        {generatingReceipt === transfer.id ? (
                          <RefreshCw size={14} className="animate-spin" />
                        ) : (
                          <FileDown size={14} />
                        )}
                        Struk 80mm
                      </button>
                      {canCorrectBatch && Number(transfer.totalReceived || 0) > 0 && (
                        <button type="button" onClick={() => void openBatchCorrection(transfer)} className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-extrabold text-emerald-700 shadow-sm transition hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950">
                          <PackageCheck size={14} /> Koreksi / Lengkapi Batch
                        </button>
                      )}
                      {isCentral && transfer.status !== "RECEIVED" ? (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => openReceiveModal(transfer)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--erp-tone-584666)] px-3 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-[var(--erp-tone-483854)] disabled:opacity-50"
                        >
                          <CheckCircle2 size={14} /> Terima
                        </button>
                      ) : (
                        <span className="min-w-16 text-right text-[11px] font-semibold text-slate-400">
                          {transfer.status === "RECEIVED" ? "Selesai" : "Menunggu"}
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!filteredTransfers.length && (
                <tr>
                  <td colSpan={7} className="px-5 py-16 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800">
                      <Package size={22} />
                    </div>
                    <div className="mt-3 text-sm font-bold text-slate-700 dark:text-slate-200">
                      {loading ? "Memuat riwayat transfer..." : "Belum ada dokumen transfer"}
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      {historySearch
                        ? "Coba gunakan kata kunci pencarian yang lain."
                        : "Dokumen transfer outlet ke gudang pusat akan tampil di sini."}
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <span>Menampilkan {filteredTransfers.length} dari {transfers.length} dokumen</span>
          <span className="inline-flex items-center gap-1.5">
            <Warehouse size={14} /> Penerimaan berhasil menambah stok gudang MAIN dan tercatat di StockMutation serta StockCard.
          </span>
        </div>
      </section>

      {batchCorrectionTarget && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm">
          <section className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-card shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <div><h2 className="text-lg font-black text-slate-900 dark:text-white">Koreksi / Lengkapi Batch</h2><p className="mt-1 text-xs text-slate-500">{batchCorrectionTarget.number} · Data batch penerimaan gudang pusat</p></div>
              <button type="button" onClick={() => setBatchCorrectionTarget(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={20}/></button>
            </header>
            <div className="overflow-y-auto p-5">
              {correctionLoading ? <div className="py-12 text-center text-sm text-slate-500">Memuat data batch...</div> : correctionBatches.length === 0 ? <div className="rounded-xl border border-dashed p-8 text-center text-sm text-slate-500">Tidak ada qty penerimaan yang belum memiliki data batch. Jika dokumen ini sudah diterima, muat ulang halaman untuk mengambil rincian terbaru.</div> : (
                <div className="space-y-4">{correctionBatches.map((batch) => (
                  <article key={batch.rowKey || batch.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div className="font-extrabold text-slate-900 dark:text-white">{batch.barang?.name || `Barang #${batch.barangId}`} <span className="ml-1 text-xs font-semibold text-slate-400">{batch.barang?.code || ""}</span>{batch.isVirtual && <span className="ml-2 rounded-full bg-amber-100 px-2 py-1 text-[10px] font-extrabold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">Batch belum dibuat</span>}</div><div className="text-xs font-bold text-slate-500">Qty terkunci: {numberFormat(batch.qty)} {batch.barang?.unit || ""}</div></div>
                    <div className="grid gap-3 md:grid-cols-2">
                      <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Nomor Batch<input value={batch.draftBatchNumber} onChange={e => setCorrectionBatches(prev => prev.map(row => (row.rowKey || row.id) === (batch.rowKey || batch.id) ? {...row, draftBatchNumber:e.target.value} : row))} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold normal-case text-slate-900 outline-none focus:border-[var(--erp-tone-7a4e73)] dark:border-slate-700 dark:bg-slate-950 dark:text-white" placeholder="Isi nomor batch" /></label>
                      <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Tanggal Expired<input type="date" value={batch.draftExpiredDate} onChange={e => setCorrectionBatches(prev => prev.map(row => (row.rowKey || row.id) === (batch.rowKey || batch.id) ? {...row, draftExpiredDate:e.target.value} : row))} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold normal-case text-slate-900 outline-none focus:border-[var(--erp-tone-7a4e73)] dark:border-slate-700 dark:bg-slate-950 dark:text-white" /></label>
                    </div>
                    <label className="mt-3 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Alasan koreksi / pelengkapan<input value={correctionReason[String(batch.rowKey || batch.id)] || ""} onChange={e => setCorrectionReason(prev => ({...prev, [String(batch.rowKey || batch.id)]:e.target.value}))} maxLength={500} placeholder="Contoh: label batch sebelumnya belum dicatat saat penerimaan" className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-medium normal-case text-slate-900 outline-none focus:border-[var(--erp-tone-7a4e73)] dark:border-slate-700 dark:bg-slate-950 dark:text-white" /></label>
                    <div className="mt-3 flex justify-end"><button type="button" onClick={() => void saveBatchCorrection(batch)} disabled={correctionSavingId === String(batch.rowKey || batch.id) || !canCorrectBatch} className="rounded-lg bg-[var(--erp-tone-584666)] px-4 py-2 text-xs font-extrabold text-white hover:bg-[var(--erp-tone-483854)] disabled:opacity-50">{correctionSavingId === String(batch.rowKey || batch.id) ? "Menyimpan..." : (batch.isVirtual ? "Buat Batch & Simpan" : "Simpan Koreksi")}</button></div>
                  </article>
                ))}</div>
              )}
              <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">Qty batch dikunci. Proses ini hanya memperbarui nomor batch dan tanggal expired di BatchStock; tidak mengubah stok, receivedQty, StockMutation, StockCard, atau membuat transaksi penerimaan baru.</div>
              <div className="mt-6"><h3 className="mb-3 text-sm font-black text-slate-900 dark:text-white">Riwayat Koreksi</h3>{correctionHistory.length ? <div className="space-y-2">{correctionHistory.map((entry:any) => <div key={entry.id} className="rounded-lg border border-slate-100 p-3 text-xs dark:border-slate-800"><div className="flex flex-wrap justify-between gap-2 font-bold text-slate-800 dark:text-slate-100"><span>{entry.oldBatchNumber || "(kosong)"} → {entry.newBatchNumber || "(kosong)"}</span><span className="text-slate-400">{new Date(entry.createdAt).toLocaleString("id-ID")}</span></div><div className="mt-1 text-slate-500">Expired: {entry.oldExpiredDate ? formatDate(entry.oldExpiredDate) : "(kosong)"} → {entry.newExpiredDate ? formatDate(entry.newExpiredDate) : "(kosong)"}</div><div className="mt-1 text-slate-600 dark:text-slate-300">Alasan: {entry.reason}</div><div className="mt-1 text-slate-400">Oleh: {entry.correctedByName}</div></div>)}</div> : <p className="text-xs text-slate-400">Belum ada riwayat koreksi.</p>}</div>
            </div>
            <footer className="flex justify-end border-t border-slate-100 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/60"><button type="button" onClick={() => setBatchCorrectionTarget(null)} className="rounded-xl border border-slate-200 bg-card px-5 py-2 text-sm font-bold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">Tutup</button></footer>
          </section>
        </div>
      )}

      {receiveTarget && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm sm:p-6">
          <section className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-white/10 bg-card shadow-2xl dark:bg-slate-900">
            <header className="flex items-start justify-between gap-4 border-b border-slate-100 bg-gradient-to-r from-emerald-50 via-white to-white px-5 py-5 dark:border-slate-800 dark:from-emerald-950/40 dark:via-slate-900 dark:to-slate-900 sm:px-7">
              <div>
                <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-300">
                  <PackageCheck size={14} /> Penerimaan & pembuatan batch
                </div>
                <h2 className="mt-1 text-xl font-black tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                  Terima Transfer {receiveTarget.number}
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {receiveTarget.outlet.name} · Input nomor batch dan expired secara manual.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !saving && setReceiveTarget(null)}
                disabled={saving}
                className="rounded-xl border border-slate-200 bg-card p-2 text-slate-500 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800"
                aria-label="Tutup penerimaan"
              >
                <X size={18} />
              </button>
            </header>

            <div className="overflow-y-auto p-4 sm:p-6">
              <div className="mb-5 grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Outlet asal</div>
                  <div className="mt-1 font-black text-slate-900 dark:text-white">{receiveTarget.outlet.name}</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Tanggal transfer</div>
                  <div className="mt-1 font-black text-slate-900 dark:text-white">{formatDate(receiveTarget.transferDate)}</div>
                </div>
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Sisa belum diterima</div>
                  <div className="mt-1 text-xl font-black tabular-nums text-emerald-800 dark:text-emerald-200">
                    {numberFormat(receiveTarget.items.reduce((sum, item) => sum + Number(item.remainingQty || 0), 0))}
                  </div>
                </div>
              </div>

              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-black text-slate-900 dark:text-white">Rincian barang & batch</h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Satu barang boleh dibagi menjadi beberapa batch dengan expired berbeda.</p>
                </div>
                <span className="rounded-full bg-amber-50 px-3 py-1.5 text-[10px] font-bold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">Expired wajib diisi</span>
              </div>

              <div className="space-y-4">
                {receiveTarget.items.filter((item) => Number(item.remainingQty) > 0).map((transferItem) => {
                  const draft = receiveDrafts.find((entry) => entry.transferItemId === transferItem.id);
                  const batchTotal = draft?.batches.reduce((sum, batch) => sum + Math.max(0, Number(batch.qty) || 0), 0) || 0;
                  const remaining = Number(transferItem.remainingQty || 0);
                  const over = batchTotal > remaining + 1e-9;
                  return (
                    <article key={transferItem.id} className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
                      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 px-4 py-3 dark:bg-slate-950/70">
                        <div>
                          <div className="font-black text-slate-900 dark:text-white">{transferItem.barang.name}</div>
                          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{transferItem.barang.code} · {transferItem.barang.unit}</div>
                        </div>
                        <div className="flex gap-4 text-right text-xs">
                          <div><div className="text-slate-400">Qty dikirim</div><div className="font-black tabular-nums text-slate-800 dark:text-slate-100">{numberFormat(transferItem.qty)}</div></div>
                          <div><div className="text-slate-400">Sudah diterima</div><div className="font-black tabular-nums text-emerald-700 dark:text-emerald-300">{numberFormat(transferItem.receivedQty)}</div></div>
                          <div><div className="text-slate-400">Sisa</div><div className="font-black tabular-nums text-emerald-700 dark:text-emerald-300">{numberFormat(remaining)}</div></div>
                        </div>
                      </div>

                      <div className="space-y-3 p-4">
                        {(draft?.batches || []).map((batch, batchIndex) => (
                          <div key={`${transferItem.id}-${batchIndex}`} className="grid gap-3 rounded-xl border border-slate-100 bg-card p-3 dark:border-slate-800 dark:bg-slate-900 md:grid-cols-[1.2fr_1fr_0.7fr_auto]">
                            <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Nomor batch manual
                              <input
                                value={batch.batchNumber}
                                onChange={(event) => updateReceiveBatch(transferItem.id, batchIndex, { batchNumber: event.target.value })}
                                placeholder="Contoh: SP-CK-001"
                                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold normal-case text-slate-900 outline-none focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                              />
                            </label>
                            <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Tanggal expired manual
                              <input
                                type="date"
                                value={batch.expiredDate}
                                onChange={(event) => updateReceiveBatch(transferItem.id, batchIndex, { expiredDate: event.target.value })}
                                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold normal-case text-slate-900 outline-none focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                              />
                            </label>
                            <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Qty batch ({transferItem.barang.unit})
                              <input
                                type="number"
                                min="0"
                                max={remaining}
                                step="0.001"
                                value={batch.qty}
                                onChange={(event) => updateReceiveBatch(transferItem.id, batchIndex, { qty: event.target.value === "" ? "" : Number(event.target.value) })}
                                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-bold tabular-nums text-slate-900 outline-none focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                              />
                            </label>
                            <div className="flex items-end justify-end">
                              <button
                                type="button"
                                disabled={(draft?.batches.length || 0) <= 1}
                                onClick={() => removeReceiveBatch(transferItem.id, batchIndex)}
                                className="inline-flex h-10 items-center gap-1 rounded-lg border border-rose-200 px-3 text-xs font-bold text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-30 dark:border-rose-900 dark:hover:bg-rose-950/30"
                              ><X size={14} /> Hapus</button>
                            </div>
                          </div>
                        ))}

                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <button type="button" onClick={() => addReceiveBatch(transferItem.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 px-3 py-2 text-xs font-extrabold text-emerald-700 transition hover:bg-emerald-50 dark:border-emerald-900 dark:text-emerald-300 dark:hover:bg-emerald-950/40"><Plus size={14} /> Tambah batch</button>
                          <div className={`text-xs font-bold tabular-nums ${over ? "text-rose-600" : "text-slate-500 dark:text-slate-400"}`}>
                            Total dialokasikan: {numberFormat(batchTotal)} / {numberFormat(remaining)} {transferItem.barang.unit}
                            {over && <span className="ml-2">Qty melebihi sisa!</span>}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              <div className="mt-5 flex items-start gap-2 rounded-xl border border-[var(--erp-tone-d4ced8)] bg-[var(--erp-panel-tone-efedf0)] px-4 py-3 text-xs leading-5 text-[#493956] dark:border-[var(--erp-tone-493956)] dark:bg-[var(--erp-tone-281d30)]/50 dark:text-[#D5CFD9]">
                <CalendarDays size={16} className="mt-0.5 shrink-0" />
                <p>Nomor batch dan tanggal expired dapat diisi saat penerimaan atau dilengkapi kemudian melalui Koreksi / Lengkapi Batch. Setiap batch terhubung ke dokumen {receiveTarget.number}. Penerimaan sebagian diperbolehkan.</p>
              </div>
            </div>

            <footer className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-950/60 sm:flex-row sm:items-center sm:justify-between sm:px-7">
              <button type="button" onClick={() => setReceiveTarget(null)} disabled={saving} className="rounded-xl border border-slate-200 bg-card px-5 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">Batal</button>
              <button type="button" onClick={() => void submitReceive()} disabled={saving || !receiveDrafts.some((draft) => draft.batches.some((batch) => Number(batch.qty) > 0))} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-584666)] px-6 py-2.5 text-sm font-extrabold text-white shadow-lg shadow-emerald-600/20 transition hover:bg-[var(--erp-tone-483854)] disabled:cursor-not-allowed disabled:opacity-50">
                {saving ? <RefreshCw size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                {saving ? "Menyimpan penerimaan..." : "Konfirmasi Penerimaan & Buat Batch"}
              </button>
            </footer>
          </section>
        </div>
      )}
    </main>
  );
}
