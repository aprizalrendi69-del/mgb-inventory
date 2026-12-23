import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function currentUser(req: NextRequest) {
  try {
    const session = JSON.parse(req.cookies.get("erp-session")?.value || "{}");
    const id = Number(session.id);
    if (!Number.isSafeInteger(id) || id < 1) return null;
    return await prisma.user.findFirst({ where: { id, active: true }, select: { id: true, fullname: true } });
  } catch { return null; }
}
const fail = (message: string, status: number) => NextResponse.json({ success: false, message }, { status });
export async function GET(req: NextRequest) {
  const user = await currentUser(req);
  if (!user) return fail("Silakan login kembali.", 401);
  try {
    const discussions = await prisma.internalDiscussion.findMany({
      orderBy: { createdAt: "desc" }, take: 100,
      include: { replies: { orderBy: { createdAt: "asc" } } },
    });
    const ids = [...new Set(discussions.flatMap(d => [d.authorId, ...d.replies.map(r => r.authorId)]))];
    const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, fullname: true } });
    const names = new Map(users.map(u => [u.id, u.fullname]));
    return NextResponse.json({ success: true, userId: user.id, discussions: discussions.map(d => ({
      ...d, author: names.get(d.authorId) || "Pengguna",
      replies: d.replies.map(r => ({ ...r, author: names.get(r.authorId) || "Pengguna" })),
    })) });
  } catch { return fail("Diskusi belum dapat dimuat. Periksa migrasi database.", 500); }
}
export async function POST(req: NextRequest) {
  const user = await currentUser(req);
  if (!user) return fail("Silakan login kembali.", 401);
  try {
    const data = await req.json();
    const body = typeof data.body === "string" ? data.body.trim() : "";
    if (!body || body.length > 5000) return fail("Isi diskusi wajib diisi (maksimal 5000 karakter).", 400);
    if (data.discussionId != null) {
      const id = Number(data.discussionId);
      if (!Number.isSafeInteger(id) || id < 1 || !await prisma.internalDiscussion.findUnique({ where: { id } })) return fail("Diskusi tidak ditemukan.", 404);
      await prisma.internalDiscussionReply.create({ data: { discussionId: id, authorId: user.id, body } });
    } else {
      const title = typeof data.title === "string" ? data.title.trim() : "";
      if (!title || title.length > 160) return fail("Judul wajib diisi (maksimal 160 karakter).", 400);
      await prisma.internalDiscussion.create({ data: { title, body, authorId: user.id } });
    }
    return NextResponse.json({ success: true });
  } catch { return fail("Gagal menyimpan diskusi.", 500); }
}
