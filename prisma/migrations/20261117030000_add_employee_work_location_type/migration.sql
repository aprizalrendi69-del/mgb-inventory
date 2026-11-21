
ALTER TABLE "Employee"
ADD COLUMN "workLocationType" TEXT NOT NULL DEFAULT 'PUSAT';

-- Karyawan yang sudah memiliki outlet ditandai sebagai OUTLET.
UPDATE "Employee"
SET "workLocationType" = 'OUTLET'
WHERE "outletId" IS NOT NULL;
