import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { verifyToken } from "@/lib/auth";

const monitoringUserSelect = {
  id: true,
  username: true,
  fullname: true,
  role: true,
  outletId: true,
  outlet: { select: { name: true } },
} as const;

async function findActiveUser(id: number) {
  return prisma.user.findFirst({
    where: { id, active: true },
    select: monitoringUserSelect,
  });
}

export async function getMonitoringUser() {
  const cookieStore = await cookies();

  // Login utama ERP menggunakan JWT pada cookie "token".
  const jwtToken = cookieStore.get("token")?.value;
  if (jwtToken) {
    try {
      const decoded: any = verifyToken(jwtToken);
      const id = Number(decoded?.id);
      if (Number.isSafeInteger(id) && id > 0) {
        const user = await findActiveUser(id);
        if (user) return user;
      }
    } catch {
      // Lanjutkan kompatibilitas dengan format session lama.
    }
  }

  for (const key of ["erp-session", "session"]) {
    const raw = cookieStore.get(key)?.value;
    if (!raw) continue;

    try {
      const session = JSON.parse(raw);
      const id = Number(session?.user?.id ?? session?.id);
      if (Number.isSafeInteger(id) && id > 0) {
        const user = await findActiveUser(id);
        if (user) return user;
      }
      continue;
    } catch {
      // Bukan JSON: token session database.
    }

    const dbSession = await prisma.session.findUnique({
      where: { token: raw },
      select: {
        expiresAt: true,
        user: { select: { ...monitoringUserSelect, active: true } },
      },
    });
    if (dbSession && dbSession.expiresAt > new Date() && dbSession.user.active) {
      const { active, ...user } = dbSession.user;
      return user;
    }
  }

  return null;
}

export async function requireMonitoringAdmin() {
  const user = await getMonitoringUser();
  if (!user || user.role !== "ADMIN") return null;
  return user;
}

export function moduleFromPath(path: string) {
  const segment = path.split("/").filter(Boolean)[0] || "dashboard";
  const labels: Record<string, string> = {
    dashboard: "Dashboard", outlet: "Outlet", master: "Master Data",
    purchase: "Purchase", stock: "Stock", inventory: "Inventory",
    manufacture: "Manufacture", payment: "Payment", "petty-cash": "Petty Cash",
    laporan: "Laporan", attendance: "Attendance", employee: "Karyawan",
    supplier: "Supplier", customer: "Customer", pengaturan: "Pengaturan",
    "user-monitoring": "User Monitoring",
  };
  return labels[segment] || segment.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase());
}
