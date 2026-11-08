import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStatusUser } from "@/lib/status-auth";

type Context = { params: Promise<{ id: string }> };
export async function POST(request: NextRequest, context: Context) {
  try {
    const user = await getStatusUser();
    if (!user) return NextResponse.json({ success: false, message: "Sesi login tidak valid." }, { status: 401 });
    const id = Number((await context.params).id);
    if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ success: false, message: "Status tidak valid." }, { status: 400 });
    const body = await request.json();
    const content = typeof body.content === "string" ? body.content.trim() : "";
    if (!content) return NextResponse.json({ success: false, message: "Komentar tidak boleh kosong." }, { status: 400 });
    if (content.length > 500) return NextResponse.json({ success: false, message: "Komentar maksimal 500 karakter." }, { status: 400 });
    const post = await prisma.statusPost.findFirst({ where: { id }, select: { id: true } });
    if (!post) return NextResponse.json({ success: false, message: "Postingan tidak ditemukan." }, { status: 404 });
    const comment = await prisma.statusComment.create({ data: { postId: id, authorId: user.id, content }, include: { author: { select: { id: true, fullname: true, username: true, photo: true } } } });
    const commentCount = await prisma.statusComment.count({ where: { postId: id } });
    return NextResponse.json({ success: true, comment, commentCount }, { status: 201 });
  } catch (error) {
    console.error("STATUS_COMMENT_ERROR:", error);
    return NextResponse.json({ success: false, message: "Gagal mengirim komentar." }, { status: 500 });
  }
}
