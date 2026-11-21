/**
 * Fixed, read-only allowlist of Prisma tables exported to Google Sheets.
 *
 * Catatan:
 * - File ini hanya mengatur dataset dan format tampilan.
 * - Foreign key seperti outletId/barangId baru bisa ditampilkan sebagai nama
 *   jika pemanggil sanitizeDatasetRows mengirimkan relationMaps.
 * - Tanpa relationMaps, nilai ID tetap dipertahankan dan header diberi penanda
 *   agar ID teknis tidak disalahartikan sebagai nama.
 */

export const GOOGLE_SHEETS_DATASETS = [
  { table: "Outlet", sheet: "MASTER_OUTLET", label: "Master Outlet" },
  { table: "Supplier", sheet: "MASTER_SUPPLIER", label: "Master Supplier" },
  { table: "Customer", sheet: "MASTER_CUSTOMER", label: "Master Customer" },
  { table: "Barang", sheet: "MASTER_BARANG", label: "Master Barang" },
  { table: "Menu", sheet: "MASTER_MENU", label: "Master Menu" },
  { table: "ProductCK", sheet: "MASTER_PRODUCT_CK", label: "Master Product CK" },
  { table: "Recipe", sheet: "MASTER_RECIPE", label: "Master Resep" },
  { table: "RecipeItem", sheet: "RECIPE_DETAIL", label: "Detail Resep" },
  { table: "Purchase", sheet: "PURCHASE_PUSAT", label: "Pembelian Pusat" },
  { table: "PurchaseItem", sheet: "PURCHASE_DETAIL_PUSAT", label: "Detail Pembelian Pusat" },
  { table: "Receipt", sheet: "BARANG_MASUK_PUSAT", label: "Barang Masuk Pusat" },
  { table: "ReceiptItem", sheet: "BARANG_MASUK_DETAIL_PUSAT", label: "Detail Barang Masuk Pusat" },
  { table: "OutletPurchase", sheet: "PURCHASE_OUTLET", label: "Pembelian Outlet" },
  { table: "OutletPurchaseItem", sheet: "PURCHASE_DETAIL_OUTLET", label: "Detail Pembelian Outlet" },
  { table: "OutletReceipt", sheet: "BARANG_MASUK_OUTLET", label: "Barang Masuk Outlet" },
  { table: "OutletReceiptItem", sheet: "BARANG_MASUK_DETAIL_OUTLET", label: "Detail Barang Masuk Outlet" },
  { table: "OutletTransfer", sheet: "TRANSFER_OUTLET", label: "Transfer Outlet" },
  { table: "OutletTransferItem", sheet: "TRANSFER_DETAIL", label: "Detail Transfer" },
  { table: "Delivery", sheet: "DELIVERY_PUSAT", label: "Pengiriman Pusat" },
  { table: "DeliveryItem", sheet: "DELIVERY_DETAIL", label: "Detail Pengiriman" },
  { table: "DeliveryRequest", sheet: "DELIVERY_REQUEST", label: "Permintaan Pengiriman" },
  { table: "DeliveryRequestItem", sheet: "DELIVERY_REQUEST_DETAIL", label: "Detail Permintaan Pengiriman" },
  { table: "SuratJalan", sheet: "SURAT_JALAN", label: "Surat Jalan" },
  { table: "OutletStock", sheet: "STOCK_OUTLET", label: "Stok Outlet" },
  { table: "OutletBarang", sheet: "BARANG_OUTLET", label: "Barang Outlet" },
  { table: "Inventory", sheet: "INVENTORY_PUSAT", label: "Persediaan Pusat" },
  { table: "StockCard", sheet: "STOCK_CARD_PUSAT", label: "Kartu Stok Pusat" },
  { table: "StockMutation", sheet: "STOCK_MUTATION", label: "Mutasi Stok" },
  { table: "MutationStock", sheet: "MUTASI_STOCK", label: "Mutasi Stok (Legacy)" },
  { table: "BatchStock", sheet: "BATCH_STOCK", label: "Stok Batch" },
  { table: "OutletSale", sheet: "POS_HEADER", label: "Transaksi POS" },
  { table: "OutletSaleItem", sheet: "POS_DETAIL", label: "Detail Transaksi POS" },
  { table: "Payment", sheet: "PAYMENT", label: "Pembayaran" },
  { table: "PurchasePayable", sheet: "PAYABLE_SUPPLIER", label: "Utang Supplier" },
  { table: "PettyCashAccount", sheet: "PETTY_CASH_ACCOUNT", label: "Akun Kas Kecil" },
  { table: "PettyCash", sheet: "PETTY_CASH", label: "Kas Kecil" },
  { table: "ManufactureOrder", sheet: "MANUFACTURE_ORDER", label: "Perintah Produksi" },
  { table: "ManufactureOrderItem", sheet: "MANUFACTURE_DETAIL", label: "Detail Produksi" },
  { table: "CuttingProcess", sheet: "CUTTING_PROCESS", label: "Proses Cutting" },
  { table: "CuttingProcessLine", sheet: "CUTTING_DETAIL", label: "Detail Cutting" },
  { table: "StockWaste", sheet: "STOCK_WASTE_PUSAT", label: "Waste Stok Pusat" },
  { table: "OutletStockOut", sheet: "STOCK_WASTE_OUTLET", label: "Waste Stok Outlet" },
  { table: "OutletAdjustment", sheet: "ADJUSTMENT_OUTLET", label: "Penyesuaian Stok Outlet" },
  { table: "OutletAdjustmentItem", sheet: "ADJUSTMENT_OUTLET_DETAIL", label: "Detail Penyesuaian Stok Outlet" },
  { table: "Adjustment", sheet: "ADJUSTMENT_PUSAT", label: "Penyesuaian Stok Pusat" },
  { table: "AdjustmentItem", sheet: "ADJUSTMENT_PUSAT_DETAIL", label: "Detail Penyesuaian Stok Pusat" },
  { table: "StockOpname", sheet: "STOCK_OPNAME", label: "Stok Opname" },
  { table: "StockOpnameItem", sheet: "STOCK_OPNAME_DETAIL", label: "Detail Stok Opname" },
  { table: "History", sheet: "HISTORY", label: "Riwayat ERP" },
  { table: "Employee", sheet: "MASTER_KARYAWAN", label: "Master Karyawan" },
  { table: "Attendance", sheet: "ATTENDANCE", label: "Absensi" },
  { table: "EmployeeWorkSchedule", sheet: "JADWAL_KERJA", label: "Jadwal Kerja" },
  { table: "AttendanceRequest", sheet: "PENGAJUAN_ABSENSI", label: "Pengajuan Absensi" },
  { table: "FinancialManualEntry", sheet: "FINANCIAL_MANUAL_ENTRY", label: "Jurnal Keuangan Manual" },
  { table: "MasterHarga", sheet: "MASTER_HARGA", label: "Master Harga" },
  { table: "PriceSummary", sheet: "PRICE_SUMMARY", label: "Ringkasan Harga" },
  { table: "Company", sheet: "COMPANY_PROFILE", label: "Profil Perusahaan" },
  { table: "OutletInventoryMonthly", sheet: "OUTLET_INVENTORY_MONTHLY", label: "Persediaan Bulanan Outlet" },
  { table: "StockOpnameHistory", sheet: "STOCK_OPNAME_HISTORY", label: "Riwayat Stok Opname" },
  { table: "EmployeeLeaveBalance", sheet: "EMPLOYEE_LEAVE_BALANCE", label: "Saldo Cuti Karyawan" },
  { table: "PayableReminderLog", sheet: "PAYABLE_REMINDER_LOG", label: "Log Pengingat Utang" },
] as const;

/** Kolom yang tidak boleh keluar ke Google Sheets. */
const NEVER_EXPORT_COLUMNS = new Set([
  "password",
  "token",
  "photo",
  "imageUrl",
  "privateKey",
  "certificate",
  "whatsappPhone",
  "photoIn",
  "photoOut",
  "npwp",
]);

/**
 * Nama kolom untuk tampilan Google Sheets.
 * Kolom yang belum terdaftar akan diubah otomatis dari camelCase/snake_case
 * menjadi judul Bahasa Indonesia yang lebih mudah dibaca.
 */
const COLUMN_LABELS: Record<string, string> = {
  id: "ID Referensi",
  outletId: "Outlet ID (perlu pemetaan)",
  barangId: "Barang ID (perlu pemetaan)",
  supplierId: "Supplier ID (perlu pemetaan)",
  customerId: "Customer ID (perlu pemetaan)",
  menuId: "Menu ID (perlu pemetaan)",
  userId: "Pengguna ID (perlu pemetaan)",
  recipeId: "Resep ID (perlu pemetaan)",
  accountId: "Akun ID (perlu pemetaan)",
  employeeId: "ID Karyawan",
  sourceOutletId: "ID Outlet Asal",
  inputBarangId: "ID Barang Masuk",
  outputBarangId: "ID Barang Hasil",
  createdById: "ID Pembuat",
  voidedById: "ID Pengguna Pembatal",
  productCkId: "ID Produk CK",
  outletPurchaseId: "ID Pembelian Outlet",
  payableId: "ID Utang",
  opnameId: "ID Stok Opname",
  orderId: "ID Perintah Produksi",
  outletAdjustmentId: "ID Penyesuaian Outlet",
  processId: "ID Proses Cutting",
  saleId: "ID Transaksi POS",
  commentId: "ID Komentar",
  hostId: "ID Host",
  fromUserId: "ID Pengirim",
  authorId: "ID Penulis",
  roomId: "ID Ruang Panggilan",
  conversationId: "ID Percakapan",
  purchaseId: "ID Pembelian",
  purchaseItemId: "ID Detail Pembelian",
  receiptId: "ID Penerimaan",
  receiptItemId: "ID Detail Penerimaan",
  transferId: "ID Transfer",
  deliveryId: "ID Pengiriman",
  deliveryRequestId: "ID Permintaan Pengiriman",
  stockOpnameId: "ID Stok Opname",
  manufactureOrderId: "ID Perintah Produksi",
  outletSaleId: "ID Transaksi POS",
  createdAt: "Tanggal Dibuat",
  updatedAt: "Terakhir Diperbarui",
  deletedAt: "Tanggal Dihapus",
  date: "Tanggal",
  transactionDate: "Tanggal Transaksi",
  receiveDate: "Tanggal Penerimaan",
  deliveryDate: "Tanggal Pengiriman",
  requestDate: "Tanggal Permintaan",
  opnameDate: "Tanggal Stok Opname",
  startDate: "Tanggal Mulai",
  endDate: "Tanggal Selesai",
  dueDate: "Jatuh Tempo",
  paidAt: "Tanggal Dibayar",
  approvedAt: "Tanggal Disetujui",
  name: "Nama",
  code: "Kode",
  sku: "SKU",
  barcode: "Barcode",
  description: "Keterangan",
  notes: "Catatan",
  note: "Catatan",
  status: "Status",
  type: "Jenis",
  category: "Kategori",
  unit: "Satuan",
  qty: "Kuantitas",
  quantity: "Kuantitas",
  stock: "Stok",
  stockAwal: "Stok Awal",
  stockAkhir: "Stok Akhir",
  minStock: "Stok Minimum",
  maxStock: "Stok Maksimum",
  price: "Harga",
  unitPrice: "Harga Satuan",
  total: "Total",
  subtotal: "Subtotal",
  grandTotal: "Total Keseluruhan",
  discount: "Diskon",
  tax: "Pajak",
  amount: "Jumlah",
  paidAmount: "Jumlah Dibayar",
  remainingAmount: "Sisa Pembayaran",
  paymentMethod: "Metode Pembayaran",
  invoiceNumber: "Nomor Invoice",
  invoiceNo: "Nomor Invoice",
  poNumber: "Nomor PO",
  referenceNumber: "Nomor Referensi",
  createdBy: "Dibuat Oleh",
  updatedBy: "Diperbarui Oleh",
  approvedBy: "Disetujui Oleh",
  receivedBy: "Diterima Oleh",
  senderName: "Nama Pengirim",
  receiverName: "Nama Penerima",
  isActive: "Status Aktif",
  active: "Aktif",
  isApproved: "Status Persetujuan",
  approved: "Disetujui",
  isPaid: "Status Pembayaran",
  paid: "Lunas",
  address: "Alamat",
  phone: "Nomor Telepon",
  email: "Email",
  fullname: "Nama Lengkap",
  username: "Nama Pengguna",
  role: "Hak Akses",
  stockBefore: "Stok Sebelum",
  stockAfter: "Stok Sesudah",
  qtyBefore: "Kuantitas Sebelum",
  qtyAfter: "Kuantitas Sesudah",
  qtyIn: "Kuantitas Masuk",
  qtyOut: "Kuantitas Keluar",
  wasteQty: "Kuantitas Terbuang",
  adjustmentQty: "Kuantitas Penyesuaian",
  actualQty: "Stok Aktual",
  systemQty: "Stok Sistem",
  varianceQty: "Selisih Stok",
  unitCost: "Biaya per Satuan",
  totalCost: "Total Biaya",
  sellingPrice: "Harga Jual",
  purchasePrice: "Harga Beli",
  openingBalance: "Saldo Awal",
  closingBalance: "Saldo Akhir",
  clockIn: "Jam Masuk",
  clockOut: "Jam Pulang",
  checkIn: "Waktu Masuk",
  checkOut: "Waktu Pulang",
  workDate: "Tanggal Kerja",
  reason: "Alasan",
  title: "Judul",
  content: "Isi",
};

/**
 * Foreign key yang dapat diterjemahkan menjadi nama.
 * relationMaps dikirim oleh pemanggil dengan format:
 * {
 *   outletId: Map([["id-outlet", "CK Gangnam"]]),
 *   barangId: Map([["id-barang", "Pork Belly"]])
 * }
 *
 * Nilai Map juga boleh berupa object Record<string, string>.
 */
export type GoogleSheetsRelationMaps = Record<
  string,
  Map<string, string> | Record<string, string>
>;

const RELATION_LABELS: Record<string, string> = {
  outletId: "Nama Outlet",
  sourceOutletId: "Nama Outlet Asal",
  barangId: "Nama Barang",
  inputBarangId: "Nama Barang Masuk",
  outputBarangId: "Nama Barang Hasil",
  supplierId: "Nama Supplier",
  customerId: "Nama Customer",
  menuId: "Nama Menu",
  userId: "Nama Pengguna",
  createdById: "Dibuat Oleh",
  createdBy: "Dibuat Oleh",
  voidedById: "Dibatalkan Oleh",
  employeeId: "Nama Karyawan",
  accountId: "Nama Akun",
  recipeId: "Nama Resep",
  productCkId: "Nama Produk CK",
  purchaseId: "Nomor Pembelian",
  outletPurchaseId: "Nomor Pembelian Outlet",
  purchaseItemId: "ID Detail Pembelian",
  receiptId: "Nomor Penerimaan",
  transferId: "Nomor Transfer",
  deliveryId: "Nomor Pengiriman",
  deliveryRequestId: "Nomor Permintaan Pengiriman",
  stockOpnameId: "Kode Stok Opname",
  opnameId: "Kode Stok Opname",
  payableId: "Nomor Invoice Utang",
  orderId: "Nomor Perintah Produksi",
  outletAdjustmentId: "Nomor Penyesuaian Outlet",
  processId: "Nomor Proses Cutting",
  saleId: "Nomor Transaksi POS",
  postId: "ID Postingan",
  commentId: "ID Komentar",
  roomId: "Kode Ruang Panggilan",
  conversationId: "ID Percakapan",
  hostId: "Nama Host",
  fromUserId: "Nama Pengirim",
  authorId: "Nama Pembuat",
};

function getRelationName(
  table: string,
  field: string,
  value: unknown,
  relationMaps?: GoogleSheetsRelationMaps,
): string | undefined {
  if (value === null || value === undefined || !relationMaps) return undefined;

  // Pemetaan spesifik tabel selalu didahulukan untuk mencegah ID yang sama
  // (contoh purchaseId) tertukar antara Purchase dan OutletPurchase.
  const map = relationMaps[`${table}.${field}`] ?? relationMaps[field];
  if (!map) return undefined;

  const key = String(value);
  if (map instanceof Map) {
    const result = map.get(key);
    return result === undefined || result === null ? undefined : String(result);
  }

  const result = map[key];
  return result === undefined || result === null ? undefined : String(result);
}

function humanizeColumnName(key: string): string {
  if (COLUMN_LABELS[key]) return COLUMN_LABELS[key];

  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function serializeCellValue(value: unknown): string | number {
  if (value === null || value === undefined) return "";
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";

  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }

  return value as string | number;
}

/**
 * Membersihkan dan menyiapkan baris dataset untuk Google Sheets.
 *
 * Pemanggilan lama tetap valid:
 * sanitizeDatasetRows("OutletStock", rows)
 *
 * Untuk menerjemahkan foreign key menjadi nama:
 * sanitizeDatasetRows("OutletStock", rows, {
 *   outletId: outletNameMap,
 *   barangId: barangNameMap,
 * })
 */
export function sanitizeDatasetRows(
  table: string,
  rows: Array<Record<string, unknown>>,
  relationMaps?: GoogleSheetsRelationMaps,
) {
  if (!rows.length) {
    return {
      headers: ["(belum ada data)"],
      values: [] as Array<Array<string | number>>,
    };
  }

  let headers = Object.keys(rows[0]).filter(
    (key) => !NEVER_EXPORT_COLUMNS.has(key),
  );

  // Pembatasan data pribadi karyawan tetap dipertahankan.
  if (table === "Employee") {
    headers = headers.filter(
      (key) =>
        !["nik", "phone", "email", "address", "birthDate"].includes(key),
    );
  }

  if (table === "AttendanceRequest") {
    headers = headers.filter((key) => key !== "reason");
  }

  const displayHeaders = headers.map((key) => {
    // Nama relasi hanya dipakai jika pemetaan benar-benar tersedia.
    if (
      RELATION_LABELS[key] &&
      (relationMaps?.[`${table}.${key}`] || relationMaps?.[key])
    ) {
      return RELATION_LABELS[key];
    }

    return humanizeColumnName(key);
  });

  const values = rows.map((row) =>
    headers.map((key) => {
      const rawValue = row[key];

      // Foreign key diterjemahkan melalui lookup map.
      const relationName = getRelationName(table, key, rawValue, relationMaps);
      if (relationName !== undefined) return relationName;

      // Jangan menghilangkan ID jika map belum dikirim.
      // Nilai teknis tetap utuh agar tidak ada data yang hilang.
      return serializeCellValue(rawValue);
    }),
  );

  return {
    headers: displayHeaders,
    values,
  };
}
