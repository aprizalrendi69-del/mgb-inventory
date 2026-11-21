-- Add optional 1:1 User link and optional Outlet placement to Employee.
-- Existing employees are preserved and remain unlinked until assigned from Master Karyawan.
ALTER TABLE "Employee"
ADD COLUMN "userId" INTEGER REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Employee"
ADD COLUMN "outletId" INTEGER REFERENCES "Outlet"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX "Employee_userId_key" ON "Employee"("userId");
CREATE INDEX "Employee_outletId_active_idx" ON "Employee"("outletId", "active");
CREATE INDEX "Employee_name_idx" ON "Employee"("name");
