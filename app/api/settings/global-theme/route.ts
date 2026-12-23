import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { defaultTheme, isTheme } from "@/lib/erp-theme";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const row = await prisma.globalThemeSetting.findUnique({ where: { id: 1 } });
    return NextResponse.json({ theme: isTheme(row?.theme) ? row.theme : defaultTheme }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { console.error("GLOBAL_THEME_GET", e); return NextResponse.json({ message: "Gagal membaca tema." }, { status: 500 }); }
}
export async function PUT(req: NextRequest) {
  try {
    const store = await cookies();
    let id: number;
    try { id = Number(JSON.parse(store.get("erp-session")?.value || "{}").id); } catch { id = 0; }
    if (!Number.isSafeInteger(id) || id < 1) return NextResponse.json({ message: "Login diperlukan." }, { status: 401 });
    const user = await prisma.user.findUnique({ where: { id }, select: { role: true, active: true } });
    if (!user?.active || user.role !== "ADMIN") return NextResponse.json({ message: "Hanya ADMIN yang dapat mengubah tema." }, { status: 403 });
    const body = await req.json();
    if (!isTheme(body.theme)) return NextResponse.json({ message: "Tema tidak valid." }, { status: 400 });
    const row = await prisma.globalThemeSetting.upsert({ where: { id: 1 }, create: { id: 1, theme: body.theme }, update: { theme: body.theme } });
    return NextResponse.json({ theme: row.theme });
  } catch (e) { console.error("GLOBAL_THEME_PUT", e); return NextResponse.json({ message: "Gagal menyimpan tema." }, { status: 500 }); }
}
