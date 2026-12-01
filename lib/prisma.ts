import { PrismaClient } from "@prisma/client";
import { cookies } from "next/headers";
import { AsyncLocalStorage } from "node:async_hooks";
import { verifyToken } from "@/lib/auth";

// ============================================================
// GLOBAL PRISMA INSTANCE
// ============================================================

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const prismaBase =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prismaBase;
}

// ============================================================
// AUDIT CONFIGURATION
// ============================================================

const SECRET_KEY =
  /password|token|secret|credential|private.?key|authorization|cookie/i;

const IGNORED_MODELS = new Set([
  "AuditLog",
  "ActivityLog",
  "UserPresence",
  "Session",
]);

const AUDIT_OPERATIONS = new Set([
  "create",
  "createMany",
  "createManyAndReturn",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "delete",
  "deleteMany",
  "upsert",
]);

type AuditActor = {
  id: number;
  username: string;
  fullname: string | null;
  role: string;
  outletId: number | null;
  outlet?: { name: string } | null;
};

type AuditRecord = {
  model: string;
  operation: string;
  action: string;
  actor: AuditActor | null;
  before: any;
  after: any;
  result: any;
  args: any;
};

type AuditTransactionContext = {
  records: AuditRecord[];
  actorPromise?: Promise<AuditActor | null>;
};

// Menampung audit selama interactive transaction berlangsung.
// Audit baru ditulis setelah transaksi berhasil COMMIT.
const auditTransactionStorage =
  new AsyncLocalStorage<AuditTransactionContext>();

// ============================================================
// DATA SANITIZATION
// ============================================================

function scrub(value: any): any {
  if (value === null || value === undefined) return value;

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "bigint") {
    return value.toString();
  }

  if (Array.isArray(value)) {
    return value.map(scrub);
  }

  if (typeof value === "object") {
    if (typeof value.toJSON === "function") {
      return scrub(value.toJSON());
    }

    return Object.fromEntries(
      Object.entries(value).map(([key, val]) => [
        key,
        SECRET_KEY.test(key) ? "[REDACTED]" : scrub(val),
      ])
    );
  }

  return value;
}

function snapshot(value: any): string | null {
  if (value === null || value === undefined) return null;

  try {
    return JSON.stringify(scrub(value));
  } catch (error) {
    console.error("[AUDIT SNAPSHOT]", error);
    return JSON.stringify({
      warning: "Snapshot tidak dapat diserialisasi.",
    });
  }
}

// ============================================================
// ACTION MAPPING
// ============================================================

function actionFrom(
  operation: string,
  existed: boolean
): string | null {
  switch (operation) {
    case "create":
    case "createMany":
    case "createManyAndReturn":
      return "CREATE";

    case "update":
    case "updateMany":
    case "updateManyAndReturn":
      return "UPDATE";

    case "delete":
    case "deleteMany":
      return "DELETE";

    case "upsert":
      return existed ? "UPDATE" : "CREATE";

    default:
      return null;
  }
}

// ============================================================
// SKIP NON-BUSINESS HEARTBEAT UPDATE
// ============================================================

function isHeartbeatOnlyUpdate(
  model: string,
  operation: string,
  args: any
): boolean {
  if (model !== "User" || operation !== "updateMany") {
    return false;
  }

  const data = args?.data;

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return false;
  }

  const keys = Object.keys(data);

  // Hanya mengecualikan updateMany yang semata-mata
  // memperbarui lastSeen dari endpoint heartbeat.
  // Update User lainnya tetap masuk AuditLog.
  return keys.length === 1 && keys[0] === "lastSeen";
}

// ============================================================
// MODULE MAPPING
// ============================================================

function moduleFromModel(model: string): string {
  const groups: Record<string, string> = {
    User: "User & Access",
    Role: "User & Access",
    Outlet: "Master Outlet",

    Barang: "Master Barang",
    Supplier: "Master Supplier",
    Customer: "Master Customer",

    Purchase: "Purchase",
    PurchaseItem: "Purchase",
    PurchasePayment: "Purchase",

    Delivery: "Pengiriman",
    DeliveryItem: "Pengiriman",
    DeliveryOrder: "Pengiriman",
    DeliveryRequest: "Permintaan Barang",

    GoodsReceipt: "Barang Masuk",
    StockCard: "Stock & Inventory",
    Inventory: "Stock & Inventory",
    StockMutation: "Mutasi Stock",

    OutletStock: "Stock Outlet",
    OutletReceipt: "Barang Masuk Outlet",
    OutletTransfer: "Transfer Outlet",

    StockOpname: "Stock Opname",
    StockOpnameItem: "Stock Opname",

    ManufactureOrder: "Manufacture",
    Recipe: "Manufacture",
    CuttingProcess: "Cutting Process",

    Attendance: "Attendance",
    Employee: "Karyawan",
    PettyCash: "Petty Cash",
    Payment: "Payment",

    StatusPost: "Status",
    StatusComment: "Status",
  };

  return (
    groups[model] ??
    model.replace(/([a-z])([A-Z])/g, "$1 $2")
  );
}

// ============================================================
// GET AUTHENTICATED USER
// ============================================================

async function getAuditActor(): Promise<AuditActor | null> {
  try {
    const store = await cookies();

    const token = store.get("token")?.value;

    if (token) {
      try {
        const decoded: any = verifyToken(token);
        const id = Number(decoded?.id);

        if (Number.isSafeInteger(id) && id > 0) {
          const user = await prismaBase.user.findFirst({
            where: {
              id,
              active: true,
            },
            select: {
              id: true,
              username: true,
              fullname: true,
              role: true,
              outletId: true,
              outlet: {
                select: {
                  name: true,
                },
              },
            },
          });

          if (user) return user as AuditActor;
        }
      } catch (error) {
        console.error("[AUDIT TOKEN]", error);
      }
    }

    for (const key of ["erp-session", "session"]) {
      const raw = store.get(key)?.value;

      if (!raw) continue;

      try {
        const parsed = JSON.parse(raw);
        const id = Number(parsed?.user?.id ?? parsed?.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
          continue;
        }

        const user = await prismaBase.user.findFirst({
          where: {
            id,
            active: true,
          },
          select: {
            id: true,
            username: true,
            fullname: true,
            role: true,
            outletId: true,
            outlet: {
              select: {
                name: true,
              },
            },
          },
        });

        if (user) return user as AuditActor;
      } catch {
        try {
          const session = await prismaBase.session.findUnique({
            where: {
              token: raw,
            },
            select: {
              expiresAt: true,
              user: {
                select: {
                  id: true,
                  username: true,
                  fullname: true,
                  role: true,
                  outletId: true,
                  active: true,
                  outlet: {
                    select: {
                      name: true,
                    },
                  },
                },
              },
            },
          });

          if (
            session &&
            session.expiresAt > new Date() &&
            session.user.active
          ) {
            const { active, ...user } = session.user;
            return user as AuditActor;
          }
        } catch (error) {
          console.error("[AUDIT SESSION]", error);
        }
      }
    }
  } catch (error) {
    console.error(
      "[AUDIT ACTOR] Gagal membaca identitas user:",
      error
    );
  }

  return null;
}

async function getAuditActorForCurrentTransaction() {
  const context = auditTransactionStorage.getStore();

  if (!context) {
    return getAuditActor();
  }

  if (!context.actorPromise) {
    context.actorPromise = getAuditActor();
  }

  return context.actorPromise;
}

// ============================================================
// BEFORE SNAPSHOT
// ============================================================

async function getBeforeSnapshot(
  model: string,
  operation: string,
  args: any
) {
  const delegateName =
    model.charAt(0).toLowerCase() + model.slice(1);

  const delegate = (prismaBase as any)[delegateName];

  if (!delegate || !args?.where) {
    return null;
  }

  try {
    if (
      operation === "deleteMany" ||
      operation === "updateMany"
    ) {
      return await delegate.findMany({
        where: args.where,
        take: 100,
      });
    }

    return await delegate.findFirst({
      where: args.where,
    });
  } catch (error) {
    console.error(
      `[AUDIT BEFORE:${model}.${operation}]`,
      error
    );

    return null;
  }
}

// ============================================================
// AUDIT WRITER
// ============================================================

async function writeAuditLog(record: AuditRecord) {
  const {
    model,
    operation,
    action,
    actor,
    before,
    after,
    result,
    args,
  } = record;

  if (!actor) return;

  try {
    const entityId =
      result?.id ??
      (Array.isArray(before) ? before[0]?.id : before?.id) ??
      args?.where?.id ??
      args?.where?.ID ??
      null;

    const module = moduleFromModel(model);

    const label = model.replace(
      /([a-z])([A-Z])/g,
      "$1 $2"
    );

    const description =
      action === "CREATE"
        ? `Membuat ${label}`
        : action === "UPDATE"
          ? `Mengubah ${label}`
          : `Menghapus ${label}`;

    await prismaBase.auditLog.create({
      data: {
        userId: actor.id,
        username: actor.username,
        fullname: actor.fullname,
        role: actor.role,

        outletId: actor.outletId ?? null,
        outletName: actor.outlet?.name ?? null,

        module,

        page: `/${module
          .toLowerCase()
          .replace(/\s+/g, "-")}`,

        action,

        entityType: model,

        entityId:
          entityId == null ? null : String(entityId),

        description:
          entityId == null
            ? description
            : `${description} #${entityId}`,

        beforeData: snapshot(before),
        afterData: snapshot(after),

        status: "SUCCESS",
      },
    });

    console.info(
      `[AUDIT SUCCESS] ${model}.${operation} -> ${action}`
    );
  } catch (error) {
    // Audit failure tidak boleh menggagalkan transaksi bisnis
    // yang sudah berhasil di-commit.
    console.error(
      `[AUDIT WRITE:${model}.${operation}]`,
      error
    );
  }
}

// ============================================================
// FLUSH AUDIT AFTER TRANSACTION COMMIT
// ============================================================

async function flushAuditRecords(records: AuditRecord[]) {
  // Sequential write mengurangi kompetisi write-lock SQLite.
  for (const record of records) {
    await writeAuditLog(record);
  }
}

// ============================================================
// PRISMA CLIENT EXTENSION
// ============================================================

const prismaExtended = prismaBase.$extends({
  query: {
    $allModels: {
      async $allOperations({
        model,
        operation,
        args,
        query,
      }: any) {
        if (
          !model ||
          IGNORED_MODELS.has(model) ||
          !AUDIT_OPERATIONS.has(operation) ||
          isHeartbeatOnlyUpdate(model, operation, args)
        ) {
          return query(args);
        }

        const needsBefore = [
          "update",
          "delete",
          "upsert",
          "updateMany",
          "deleteMany",
        ].includes(operation);

        const before = needsBefore
          ? await getBeforeSnapshot(model, operation, args)
          : null;

        const actor = await getAuditActorForCurrentTransaction();

        const existed = Array.isArray(before)
          ? before.length > 0
          : Boolean(before);

        const action = actionFrom(operation, existed);

        // Operasi bisnis tetap dijalankan terlebih dahulu.
        // Jika query gagal/rollback, record audit tidak dibuat.
        const result = await query(args);

        if (!actor || !action) {
          return result;
        }

        let after: any = null;

        if (action !== "DELETE") {
          if (
            operation === "createMany" ||
            operation === "updateMany"
          ) {
            after = {
              affected: result?.count ?? null,
            };
          } else {
            after = result;
          }
        }

        const record: AuditRecord = {
          model,
          operation,
          action,
          actor,
          before,
          after,
          result,
          args,
        };

        const transactionContext =
          auditTransactionStorage.getStore();

        if (transactionContext) {
          // Jangan menulis AuditLog dengan koneksi terpisah
          // saat SQLite interactive transaction masih berjalan.
          transactionContext.records.push(record);
        } else {
          await writeAuditLog(record);
        }

        return result;
      },
    },
  },
});

// ============================================================
// TRANSACTION-AWARE PRISMA PROXY
// ============================================================

// Semua interactive transaction yang dipanggil melalui `prisma`
// akan mengumpulkan audit terlebih dahulu. Audit baru di-flush
// setelah callback transaksi selesai dan Prisma berhasil COMMIT.
// Jika callback melempar error/rollback, audit tidak di-flush.

const prismaWithAudit = new Proxy(prismaExtended, {
  get(target, property, receiver) {
    if (property === "$transaction") {
      const originalTransaction = (target as any).$transaction.bind(
        target
      );

      return (arg: any, options?: any) => {
        const context: AuditTransactionContext = {
          records: [],
        };

        return auditTransactionStorage.run(
          context,
          async () => {
            const result = await originalTransaction(
              arg,
              options
            );

            // Baris ini hanya tercapai jika transaksi sukses.
            await flushAuditRecords(context.records);

            return result;
          }
        );
      };
    }

    const value = Reflect.get(target, property, receiver);

    return typeof value === "function"
      ? value.bind(target)
      : value;
  },
});

// ============================================================
// EXPORT PRISMA
// ============================================================

export const prisma = prismaWithAudit;
