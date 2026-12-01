import { prisma } from "@/lib/prisma";

type AuditInput = {
  userId: number;
  username: string;
  fullname: string;
  role: string;
  outletId?: number | null;
  outletName?: string | null;
  module: string;
  page?: string | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  description: string;
  beforeData?: unknown;
  afterData?: unknown;
  status?: "SUCCESS" | "FAILED";
};

const SECRET_KEY = /password|token|secret|credential|private.?key|authorization|cookie/i;

function safeSnapshot(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const scrub = (input: any): any => {
    if (Array.isArray(input)) return input.map(scrub);
    if (input && typeof input === "object") {
      return Object.fromEntries(Object.entries(input).map(([key, val]) => [
        key,
        SECRET_KEY.test(key) ? "[REDACTED]" : scrub(val),
      ]));
    }
    if (typeof input === "bigint") return input.toString();
    return input;
  };
  try {
    return JSON.stringify(scrub(value));
  } catch {
    return JSON.stringify({ warning: "Snapshot tidak dapat diserialisasi." });
  }
}

/**
 * Panggil dari dalam API transaksi setelah operasi database berhasil,
 * idealnya menggunakan transaksi Prisma yang sama.
 */
export async function writeAuditLog(input: AuditInput, client: any = prisma) {
  return client.auditLog.create({
    data: {
      userId: input.userId,
      username: input.username,
      fullname: input.fullname,
      role: input.role,
      outletId: input.outletId ?? null,
      outletName: input.outletName ?? null,
      module: input.module,
      page: input.page ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId == null ? null : String(input.entityId),
      description: input.description,
      beforeData: safeSnapshot(input.beforeData),
      afterData: safeSnapshot(input.afterData),
      status: input.status ?? "SUCCESS",
    },
  });
}
