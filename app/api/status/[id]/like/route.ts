import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStatusUser } from "@/lib/status-auth";

type Context = { params: Promise<{ id: string }> };
export async function POST(_request: NextRequest, context: Context) {
  try {
    const user = await getStatusUser();
    if (!user) return NextResponse.json({ success: false, message: "Sesi login tidak valid." }, { status: 401 });
    const id = Number((await context.params).id);
    if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ success: false, message: "Status tidak valid." }, { status: 400 });
    const post = await prisma.statusPost.findFirst({ where: { id }, select: { id: true } });
    if (!post) return NextResponse.json({ success: false, message: "Postingan tidak ditemukan." }, { status: 404 });
    const existing = await prisma.statusLike.findUnique({ where: { postId_userId: { postId: id, userId: user.id } } });
    if (existing) await prisma.statusLike.delete({ where: { id: existing.id } });
    else await prisma.statusLike.create({ data: { postId: id, userId: user.id } });
    const likeCount = await prisma.statusLike.count({ where: { postId: id } });
    return NextResponse.json({ success: true, liked: !existing, likeCount });
  } catch (error) {
    console.error("STATUS_LIKE_ERROR:", error);
    return NextResponse.json({ success: false, message: "Gagal memperbarui like." }, { status: 500 });
  }
}
