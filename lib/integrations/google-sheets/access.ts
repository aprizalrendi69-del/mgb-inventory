import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

export async function requireGoogleSheetsAdmin() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("erp-session") || cookieStore.get("session");
  if (!sessionCookie) return { ok: false as const, status: 401, message: "Silakan login kembali." };
  let userId = 0;
  try {
    const parsed = JSON.parse(sessionCookie.value);
    userId = Number(parsed?.id ?? parsed?.user?.id ?? 0);
  } catch {
    const dbSession = await prisma.session.findUnique({ where: { token: sessionCookie.value }, select: { userId: true, expiresAt: true } }).catch(() => null);
    if (dbSession && dbSession.expiresAt > new Date()) userId = dbSession.userId;
  }
  if (!userId) return { ok: false as const, status: 401, message: "Session tidak valid." };
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true, active: true } });
  if (!user || !user.active) return { ok: false as const, status: 401, message: "Akun tidak aktif." };
  if (!["ADMIN", "ADMIN_PUSAT", "MANAGER"].includes(String(user.role))) {
    return { ok: false as const, status: 403, message: "Hanya ADMIN, ADMIN_PUSAT, atau MANAGER yang dapat mengakses integrasi." };
  }
  return { ok: true as const, user };
}
