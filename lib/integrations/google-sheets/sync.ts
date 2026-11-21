import { prisma } from "@/lib/prisma";
import { getGoogleAccessToken } from "./auth";
import { getGoogleSheetsConfig } from "./config";
import { GOOGLE_SHEETS_DATASETS, sanitizeDatasetRows } from "./datasets";

type SheetGrid = { sheetId: number; rowCount: number; columnCount: number };
type SheetValueRange = { range: string; majorDimension: "ROWS"; values: unknown[][] };
let syncInProgress = false;

/**
 * Pemetaan foreign key berdasarkan tabel sumber dan kolomnya.
 * Konfigurasi mengikuti relasi eksplisit pada schema.prisma.
 * Format: "TabelSumber.kolomId": [TabelTujuan, kolomNamaUntukDitampilkan]
 *
 * Field numerik yang TIDAK memiliki deklarasi @relation di Prisma sengaja
 * tidak dimasukkan agar angka biasa tidak salah diterjemahkan menjadi nama.
 */
const RELATION_CONFIG: Record<string, [string, string]> = {
  "User.outletId": ["Outlet", "name"],
  "User.customerId": ["Customer", "name"],

  "OutletStockOut.outletId": ["Outlet", "name"],
  "OutletStockOut.barangId": ["Barang", "name"],
  "OutletStockOut.userId": ["User", "fullname"],
  "OutletTransfer.sourceOutletId": ["Outlet", "name"],
  "OutletTransfer.outletId": ["Outlet", "name"],

  "Barang.sourceOutletId": ["Outlet", "name"],
  "BarangBatch.barangId": ["Barang", "name"],
  "Purchase.supplierId": ["Supplier", "name"],
  "PurchaseItem.purchaseId": ["Purchase", "number"],
  "PurchaseItem.barangId": ["Barang", "name"],

  "OutletPurchase.outletId": ["Outlet", "name"],
  "OutletPurchase.supplierId": ["Supplier", "name"],
  "OutletPurchaseItem.purchaseId": ["OutletPurchase", "number"],
  "OutletPurchaseItem.barangId": ["Barang", "name"],

  "PurchaseComment.purchaseId": ["Purchase", "number"],
  "PurchaseComment.outletPurchaseId": ["OutletPurchase", "number"],
  "PurchaseComment.userId": ["User", "fullname"],
  "PurchaseCommentMention.commentId": ["PurchaseComment", "comment"],
  "PurchaseCommentMention.userId": ["User", "fullname"],
  "OutletTransferComment.transferId": ["OutletTransfer", "number"],
  "OutletTransferComment.userId": ["User", "fullname"],
  "OutletTransferCommentMention.commentId": ["OutletTransferComment", "comment"],
  "OutletTransferCommentMention.userId": ["User", "fullname"],

  "Payment.purchaseId": ["Purchase", "number"],
  "Payment.outletPurchaseId": ["OutletPurchase", "number"],
  "Payment.payableId": ["PurchasePayable", "invoiceNumber"],
  "Payment.supplierId": ["Supplier", "name"],
  "Payment.accountId": ["PettyCashAccount", "name"],

  "PettyCash.accountId": ["PettyCashAccount", "name"],
  "PettyCash.outletId": ["Outlet", "name"],

  "OutletReceipt.purchaseId": ["OutletPurchase", "number"],
  "OutletReceipt.outletId": ["Outlet", "name"],
  "OutletReceipt.supplierId": ["Supplier", "name"],
  "OutletReceiptItem.receiptId": ["OutletReceipt", "number"],
  "OutletReceiptItem.barangId": ["Barang", "name"],

  "OutletStock.outletId": ["Outlet", "name"],
  "OutletStock.barangId": ["Barang", "name"],
  "OutletBarang.outletId": ["Outlet", "name"],
  "OutletBarang.barangId": ["Barang", "name"],

  "OutletSale.outletId": ["Outlet", "name"],
  "OutletSale.userId": ["User", "fullname"],
  "OutletSaleItem.saleId": ["OutletSale", "number"],
  "OutletSaleItem.barangId": ["Barang", "name"],
  "OutletSaleItem.menuId": ["Menu", "name"],

  "Receipt.purchaseId": ["Purchase", "number"],
  "Receipt.supplierId": ["Supplier", "name"],
  "ReceiptItem.receiptId": ["Receipt", "number"],
  "ReceiptItem.barangId": ["Barang", "name"],

  "Delivery.customerId": ["Customer", "name"],
  "Delivery.outletId": ["Outlet", "name"],
  "DeliveryRequest.outletId": ["Outlet", "name"],
  "DeliveryRequest.createdById": ["User", "fullname"],
  "DeliveryRequest.customerId": ["Customer", "name"],
  "DeliveryRequest.deliveryId": ["Delivery", "number"],
  "DeliveryRequestItem.deliveryRequestId": ["DeliveryRequest", "number"],
  "DeliveryRequestItem.barangId": ["Barang", "name"],
  "DeliveryItem.deliveryId": ["Delivery", "number"],
  "DeliveryItem.barangId": ["Barang", "name"],
  "DeliveryItem.voidedById": ["User", "fullname"],
  "SuratJalan.deliveryId": ["Delivery", "number"],

  "StockCard.barangId": ["Barang", "name"],
  "MutationStock.barangId": ["Barang", "name"],
  "Inventory.barangId": ["Barang", "name"],
  "StockOpname.outletId": ["Outlet", "name"],
  "StockOpnameItem.opnameId": ["StockOpname", "code"],
  "StockOpnameItem.barangId": ["Barang", "name"],

  "History.userId": ["User", "fullname"],
  "Employee.userId": ["User", "fullname"],
  "Employee.outletId": ["Outlet", "name"],
  "Attendance.employeeId": ["Employee", "name"],
  "EmployeeWorkSchedule.employeeId": ["Employee", "name"],
  "AttendanceRequest.employeeId": ["Employee", "name"],
  "BatchStock.barangId": ["Barang", "name"],
  "StockMutation.outletId": ["Outlet", "name"],
  "StockMutation.barangId": ["Barang", "name"],

  "StockOpnameHistory.opnameId": ["StockOpname", "code"],
  "StockOpnameHistory.barangId": ["Barang", "name"],
  "MasterHarga.barangId": ["Barang", "name"],
  "MasterHarga.supplierId": ["Supplier", "name"],

  "PurchasePayable.purchaseId": ["Purchase", "number"],
  "PurchasePayable.outletPurchaseId": ["OutletPurchase", "number"],
  "PurchasePayable.supplierId": ["Supplier", "name"],
  "PurchasePayable.outletId": ["Outlet", "name"],
  "EmployeeLeaveBalance.employeeId": ["Employee", "name"],
  "PriceSummary.supplierId": ["Supplier", "name"],
  "PriceSummary.barangId": ["Barang", "name"],

  "OutletTransferItem.transferId": ["OutletTransfer", "number"],
  "OutletTransferItem.barangId": ["Barang", "name"],
  "ProductCK.outputBarangId": ["Barang", "name"],

  "Recipe.outletId": ["Outlet", "name"],
  "Recipe.menuId": ["Menu", "name"],
  "Recipe.productCkId": ["ProductCK", "name"],
  "Recipe.outputBarangId": ["Barang", "name"],
  "RecipeItem.recipeId": ["Recipe", "name"],
  "RecipeItem.barangId": ["Barang", "name"],

  "ManufactureOrder.outletId": ["Outlet", "name"],
  "ManufactureOrder.recipeId": ["Recipe", "name"],
  "ManufactureOrder.createdBy": ["User", "fullname"],
  "ManufactureOrderItem.orderId": ["ManufactureOrder", "number"],
  "ManufactureOrderItem.barangId": ["Barang", "name"],

  "StockWaste.barangId": ["Barang", "name"],
  "StockWaste.userId": ["User", "fullname"],
  "OutletAdjustment.outletId": ["Outlet", "name"],
  "OutletAdjustmentItem.outletAdjustmentId": ["OutletAdjustment", "number"],
  "OutletAdjustmentItem.barangId": ["Barang", "name"],
  "OutletInventoryMonthly.outletId": ["Outlet", "name"],
  "OutletInventoryMonthly.barangId": ["Barang", "name"],

  "CuttingProcess.outletId": ["Outlet", "name"],
  "CuttingProcess.inputBarangId": ["Barang", "name"],
  "CuttingProcess.createdBy": ["User", "fullname"],
  "CuttingProcessLine.processId": ["CuttingProcess", "number"],
  "CuttingProcessLine.barangId": ["Barang", "name"],

  "PayableReminderLog.payableId": ["PurchasePayable", "invoiceNumber"],
  "PayableReminderLog.userId": ["User", "fullname"],
  "CallRoom.hostId": ["User", "fullname"],
  "CallParticipant.roomId": ["CallRoom", "roomCode"],
  "CallParticipant.userId": ["User", "fullname"],
  "CallSignal.roomId": ["CallRoom", "roomCode"],
  "CallSignal.fromUserId": ["User", "fullname"],
  "FinancialManualEntry.outletId": ["Outlet", "name"],
};

type RelationMaps = Record<string, Map<string, string>>;

/**
 * Membaca tabel referensi satu kali per kombinasi tabel/kolom nama.
 * Cache mencegah query berulang untuk master yang dipakai banyak dataset.
 */
async function buildRelationMaps(): Promise<RelationMaps> {
  const maps: RelationMaps = {};
  const tableCache = new Map<string, Map<string, string>>();

  for (const [sourceKey, [targetTable, displayField]] of Object.entries(RELATION_CONFIG)) {
    const cacheKey = `${targetTable}.${displayField}`;
    let lookup = tableCache.get(cacheKey);

    if (!lookup) {
      lookup = new Map<string, string>();
      try {
        const rows = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
          `SELECT "id", "${displayField}" FROM "${targetTable}"`,
        );
        for (const row of rows) {
          const id = row.id;
          const label = row[displayField];
          if (
            id !== null &&
            id !== undefined &&
            label !== null &&
            label !== undefined &&
            String(label).trim() !== ""
          ) {
            lookup.set(String(id), String(label).trim());
          }
        }
      } catch {
        // Bila satu tabel referensi gagal dibaca, dataset lain tetap disinkronkan.
      }
      tableCache.set(cacheKey, lookup);
    }

    maps[sourceKey] = lookup;
  }

  return maps;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isQuotaError(status: number, body: any) {
  const message = String(body?.error?.message || body?.error_description || "").toLowerCase();
  const reasons = (body?.error?.errors || []).map((item: any) => String(item?.reason || "").toLowerCase());
  return (
    status === 429 ||
    reasons.some((reason: string) =>
      ["ratelimitexceeded", "userratelimitexceeded", "quotaexceeded"].includes(reason)
    ) ||
    (status === 403 && (
      message.includes("quota") ||
      message.includes("rate limit") ||
      message.includes("write requests per minute")
    ))
  );
}

async function googleRequest<T>(url: string, init: RequestInit = {}): Promise<T> {
  const maxAttempts = 6;
  let forceRefresh = false;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const token = await getGoogleAccessToken(forceRefresh);
    forceRefresh = false;

    const response = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...(init.headers || {}),
      },
      signal: init.signal || AbortSignal.timeout(120_000),
    });

    if (response.status === 401 && attempt < maxAttempts - 1) {
      forceRefresh = true;
      continue;
    }

    const body = await response.json().catch(() => ({}));
    if (response.ok) return body as T;

    if (isQuotaError(response.status, body) && attempt < maxAttempts - 1) {
      const retryAfterSeconds = Number(response.headers.get("retry-after") || 0);
      const backoffMs = Math.min(60_000, 3_000 * Math.pow(2, attempt));
      const jitterMs = Math.floor(Math.random() * 750);
      await sleep(Math.max(retryAfterSeconds * 1000, backoffMs) + jitterMs);
      continue;
    }

    throw new Error(
      body?.error?.message ||
      body?.error_description ||
      `Google Sheets API gagal (${response.status})`
    );
  }

  throw new Error("Google Sheets API masih terkena batas kuota setelah beberapa kali percobaan.");
}

function spreadsheetUrl(id: string) {
  return `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}`;
}
function columnLetter(column: number) {
  let value = column + 1, result = "";
  while (value > 0) { const remainder = (value - 1) % 26; result = String.fromCharCode(65 + remainder) + result; value = Math.floor((value - 1) / 26); }
  return result;
}

async function getOrCreateSheets(id: string, titles: string[]): Promise<Map<string, SheetGrid>> {
  const base = spreadsheetUrl(id);
  const read = () => googleRequest<{ sheets?: Array<{ properties: { sheetId: number; title: string; gridProperties?: { rowCount?: number; columnCount?: number } } }> }>(`${base}?fields=sheets.properties(sheetId,title,gridProperties(rowCount,columnCount))`);
  let result = await read();
  const existing = new Set((result.sheets || []).map((item) => item.properties.title));
  const missing = titles.filter((title) => !existing.has(title));
  if (missing.length) {
    await googleRequest(`${base}:batchUpdate`, { method: "POST", body: JSON.stringify({ requests: missing.map((title) => ({ addSheet: { properties: { title, gridProperties: { rowCount: 1000, columnCount: 26, frozenRowCount: 1, hideGridlines: true } } } })) }) });
    result = await read();
  }
  return new Map<string, SheetGrid>((result.sheets || []).map((item) => [item.properties.title, {
    sheetId: item.properties.sheetId,
    rowCount: Math.max(1, item.properties.gridProperties?.rowCount || 1000),
    columnCount: Math.max(1, item.properties.gridProperties?.columnCount || 26),
  }] as const));
}

function prepareSheetGrid(
  grid: SheetGrid,
  rows: number,
  columns: number,
  resizeRequests: unknown[]
) {
  const rowCount = Math.max(grid.rowCount, rows, 1);
  const columnCount = Math.max(grid.columnCount, columns, 1);

  if (rowCount !== grid.rowCount || columnCount !== grid.columnCount) {
    resizeRequests.push({
      updateSheetProperties: {
        properties: {
          sheetId: grid.sheetId,
          gridProperties: { rowCount, columnCount },
        },
        fields: "gridProperties.rowCount,gridProperties.columnCount",
      },
    });
  }

  return { ...grid, rowCount, columnCount };
}

function trailingRanges(title: string, grid: SheetGrid, usedRows: number, usedColumns: number) {
  const safe = `'${title.replace(/'/g, "''")}'`;
  const ranges: string[] = [];
  if (usedRows < grid.rowCount) ranges.push(`${safe}!A${usedRows + 1}:${columnLetter(grid.columnCount - 1)}${grid.rowCount}`);
  if (usedColumns < grid.columnCount) ranges.push(`${safe}!${columnLetter(usedColumns)}1:${columnLetter(grid.columnCount - 1)}${grid.rowCount}`);
  return ranges;
}

function appendValues(target: SheetValueRange[], title: string, headers: unknown[], rows: unknown[][]) {
  const safe = `'${title.replace(/'/g, "''")}'`;
  target.push({ range: `${safe}!A1`, majorDimension: "ROWS", values: [headers] });
  for (let offset = 0; offset < rows.length; offset += 1000) {
    target.push({ range: `${safe}!A${offset + 2}`, majorDimension: "ROWS", values: rows.slice(offset, offset + 1000) });
  }
}

async function batchWriteValues(id: string, data: SheetValueRange[]) {
  const url = `${spreadsheetUrl(id)}/values:batchUpdate`;
  const MAX_PAYLOAD_BYTES = 7 * 1024 * 1024;
  const MAX_RANGES = 100;

  let batch: SheetValueRange[] = [];
  let batchBytes = 0;

  const sendBatch = async () => {
    if (!batch.length) return;

    await googleRequest(url, {
      method: "POST",
      body: JSON.stringify({
        valueInputOption: "RAW",
        data: batch,
        includeValuesInResponse: false,
      }),
    });

    batch = [];
    batchBytes = 0;
  };

  for (const item of data) {
    const itemBytes = new TextEncoder().encode(JSON.stringify(item)).length;

    if (
      batch.length > 0 &&
      (batch.length >= MAX_RANGES || batchBytes + itemBytes > MAX_PAYLOAD_BYTES)
    ) {
      await sendBatch();
    }

    batch.push(item);
    batchBytes += itemBytes;
  }

  await sendBatch();
}

async function batchClearValues(id: string, ranges: string[]) {
  if (!ranges.length) return;

  for (let offset = 0; offset < ranges.length; offset += 200) {
    await googleRequest(`${spreadsheetUrl(id)}/values:batchClear`, {
      method: "POST",
      body: JSON.stringify({ ranges: ranges.slice(offset, offset + 200) }),
    });
  }
}

async function formatSheets(id: string, sheetIds: Map<string, number>, datasets: Array<{ title: string; columns: number; rows: number }>) {
  const requests: unknown[] = [];
  for (const dataset of datasets) {
    const sheetId = sheetIds.get(dataset.title);
    if (sheetId === undefined) continue;
    requests.push(
      { updateSheetProperties: { properties: { sheetId, gridProperties: { frozenRowCount: 1, hideGridlines: true } }, fields: "gridProperties.frozenRowCount,gridProperties.hideGridlines" } },
      { repeatCell: { range: { sheetId, startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { backgroundColor: { red: 0.09, green: 0.22, blue: 0.18 }, textFormat: { foregroundColor: { red: 1, green: 1, blue: 1 }, bold: true, fontSize: 10 }, verticalAlignment: "MIDDLE", wrapStrategy: "WRAP" } }, fields: "userEnteredFormat" } },
      { updateDimensionProperties: { range: { sheetId, dimension: "ROWS", startIndex: 0, endIndex: 1 }, properties: { pixelSize: 42 }, fields: "pixelSize" } },
      { autoResizeDimensions: { dimensions: { sheetId, dimension: "COLUMNS", startIndex: 0, endIndex: Math.max(1, Math.min(dataset.columns, 30)) } } },
      { clearBasicFilter: { sheetId } },
    );
    if (dataset.rows > 0 && dataset.columns > 0) requests.push({ setBasicFilter: { filter: { range: { sheetId, startRowIndex: 0, endRowIndex: dataset.rows + 1, startColumnIndex: 0, endColumnIndex: dataset.columns } } } });
  }
  for (let offset = 0; offset < requests.length; offset += 500) {
    await googleRequest(`${spreadsheetUrl(id)}:batchUpdate`, { method: "POST", body: JSON.stringify({ requests: requests.slice(offset, offset + 500) }) });
  }
}

export async function testGoogleSheetsConnection() {
  const config = getGoogleSheetsConfig();
  if (!config.configured) throw new Error(`Konfigurasi belum lengkap: ${config.missing.join(", ")}`);
  const result = await googleRequest<{ properties?: { title?: string } }>(`${spreadsheetUrl(config.spreadsheetId)}?fields=properties.title`);
  return { connected: true, spreadsheetTitle: result.properties?.title || "Google Spreadsheet", spreadsheetId: config.spreadsheetId };
}

export async function runGoogleSheetsSync() {
  if (syncInProgress) return { success: false, busy: true, message: "Sinkronisasi sedang berjalan. Silakan tunggu sampai selesai.", syncedTables: 0, totalRows: 0, errors: [] };
  syncInProgress = true;
  const startedAt = new Date();
  const config = getGoogleSheetsConfig();
  try {
    if (!config.configured) throw new Error(`Konfigurasi belum lengkap: ${config.missing.join(", ")}`);
    await testGoogleSheetsConnection();
    const titles = ["MGB_SYNC_INFO", ...GOOGLE_SHEETS_DATASETS.map((item) => item.sheet)];
    const grids = await getOrCreateSheets(config.spreadsheetId, titles);
    const results: Array<{ sheet: string; rows: number; columns: number; status: "SUCCESS" | "FAILED"; error?: string }> = [];
    const writes: SheetValueRange[] = [];
    const clearAfterWrite: string[] = [];
    const gridResizeRequests: unknown[] = [];
    let totalRows = 0;

    // Lookup master dibuat sekali, bukan diulang untuk setiap baris transaksi.
    const relationMaps = await buildRelationMaps();

    for (const dataset of GOOGLE_SHEETS_DATASETS) {
      try {
        // Table names are fixed in the allowlist; no user input reaches this SQL.
        const rows = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(`SELECT * FROM "${dataset.table}"`);
        const normalized = sanitizeDatasetRows(dataset.table, rows, relationMaps);
        const grid = grids.get(dataset.sheet);
        if (!grid) throw new Error("Sheet tujuan tidak ditemukan.");
        const prepared = prepareSheetGrid(
          grid,
          normalized.values.length + 1,
          normalized.headers.length,
          gridResizeRequests
        );
        appendValues(writes, dataset.sheet, normalized.headers, normalized.values);
        clearAfterWrite.push(...trailingRanges(dataset.sheet, prepared, normalized.values.length + 1, normalized.headers.length));
        grids.set(dataset.sheet, prepared);
        results.push({ sheet: dataset.sheet, rows: rows.length, columns: normalized.headers.length, status: "SUCCESS" });
        totalRows += rows.length;
      } catch (error) {
        results.push({ sheet: dataset.sheet, rows: 0, columns: 0, status: "FAILED", error: error instanceof Error ? error.message : "Gagal membaca tabel" });
      }
    }

    const failures = results.filter((item) => item.status === "FAILED");
    const summaryRows = [
      ["INFORMASI", "NILAI", "DETAIL", "JUMLAH BARIS", "ERROR"],
      ["Status", failures.length ? "PARTIAL" : "SUCCESS", "", "", ""],
      ["Mulai", startedAt.toISOString(), "", "", ""],
      ["Snapshot disiapkan", new Date().toISOString(), "", "", ""],
      ["Total tabel", String(GOOGLE_SHEETS_DATASETS.length), "", "", ""],
      ["Tabel berhasil", String(results.length - failures.length), "", "", ""],
      ["Tabel gagal", String(failures.length), "", "", ""],
      ["Total baris data", String(totalRows), "", "", ""],
      ["Mode", "FULL SNAPSHOT — READ ONLY", "", "", ""],
      ["Sumber data", "MGB ERP / Prisma / SQLite", "", "", ""],
      ["DATASET", "STATUS", "JUMLAH KOLOM", "JUMLAH BARIS", "ERROR"],
      ...results.map((item) => [item.sheet, item.status, String(item.columns), String(item.rows), item.error || ""]),
    ];
    const summaryGrid = grids.get("MGB_SYNC_INFO");
    if (!summaryGrid) throw new Error("Sheet MGB_SYNC_INFO tidak ditemukan.");
    const summaryColumns = 5;
    const preparedSummary = prepareSheetGrid(
      summaryGrid,
      summaryRows.length,
      summaryColumns,
      gridResizeRequests
    );
    appendValues(writes, "MGB_SYNC_INFO", summaryRows[0], summaryRows.slice(1));
    clearAfterWrite.push(...trailingRanges("MGB_SYNC_INFO", preparedSummary, summaryRows.length, summaryColumns));
    grids.set("MGB_SYNC_INFO", preparedSummary);

    // Perbesar grid seluruh sheet dalam satu API request, bukan satu request per sheet.
    if (gridResizeRequests.length) {
      await googleRequest(`${spreadsheetUrl(config.spreadsheetId)}:batchUpdate`, {
        method: "POST",
        body: JSON.stringify({ requests: gridResizeRequests }),
      });
    }

    // Tulis snapshot dalam batch besar; hapus sisa data lama hanya setelah semua write sukses.
    await batchWriteValues(config.spreadsheetId, writes);
    await batchClearValues(config.spreadsheetId, clearAfterWrite);

    const sheetIds = new Map<string, number>();
    for (const [title, grid] of grids.entries()) sheetIds.set(title, grid.sheetId);
    await formatSheets(config.spreadsheetId, sheetIds, [
      { title: "MGB_SYNC_INFO", columns: 5, rows: summaryRows.length - 1 },
      ...results.map((item) => ({ title: item.sheet, columns: item.columns, rows: item.rows })),
    ]);

    return { success: failures.length === 0, partial: failures.length > 0, startedAt: startedAt.toISOString(), finishedAt: new Date().toISOString(), syncedTables: results.length - failures.length, failedTables: failures.length, totalTables: GOOGLE_SHEETS_DATASETS.length, totalRows, errors: failures, spreadsheetId: config.spreadsheetId };
  } finally {
    syncInProgress = false;
  }
}
