-- Tambahkan referensi dokumen transfer asal pada batch pusat.
-- Kolom nullable agar seluruh batch historis tetap utuh dan tidak perlu diubah.
ALTER TABLE "BatchStock" ADD COLUMN "sourceTransferNumber" TEXT;
CREATE INDEX "BatchStock_sourceTransferNumber_idx" ON "BatchStock"("sourceTransferNumber");
