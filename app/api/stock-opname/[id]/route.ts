import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

/*
 * Stock Opname Pusat - detail, simpan hasil hitung, dan hapus draft.
 * Route ini tidak mengubah Barang.stock. Penyesuaian stok hanya boleh
 * dilakukan melalui proses pengesahan yang terpisah.
 */

async function getCurrentUser() {
  try {
    const cookieStore = await cookies();
    const session = cookieStore.get("erp-session") ?? cookieStore.get("session");
    if (!session) return null;

    let sessionData: any;
    try {
      sessionData = JSON.parse(session.value);
    } catch {
      return null;
    }

    if (!sessionData?.id) return null;
    const user = await prisma.user.findUnique({ where: { id: Number(sessionData.id) } });
    return user?.active ? user : null;
  } catch (error) {
    console.error("STOCK OPNAME DETAIL AUTH ERROR:", error);
    return null;
  }
}

function isPusatUser(user: any) {
  return Boolean(user && (user.outletId === null || user.outletId === undefined));
}

async function authorizePusat() {
  const user = await getCurrentUser();
  if (!user) {
    return { user: null, response: NextResponse.json({ success: false, message: "Session user tidak ditemukan." }, { status: 401 }) };
  }
  if (!isPusatUser(user)) {
    return { user: null, response: NextResponse.json({ success: false, message: "Stock Opname ini khusus untuk user Pusat." }, { status: 403 }) };
  }
  return { user, response: null };
}

function serializeOpname(opname: any) {
  return {
    id: opname.id,
    code: opname.code,
    date: opname.date,
    type: opname.type,
    status: opname.status,
    outletId: null,
    totalItem: opname.items.length,
    totalDifference: opname.items.reduce((sum: number, item: any) => sum + Number(item.difference || 0), 0),
    items: opname.items.map((item: any) => ({
      id: item.id,
      barangId: item.barangId,
      code: item.barang?.code ?? null,
      barcode: item.barang?.barcode ?? null,
      name: item.barang?.name ?? "Barang tidak ditemukan",
      unit: item.barang?.unit ?? null,
      systemQty: Number(item.systemQty || 0),
      physicalQty: Number(item.physicalQty || 0),
      difference: Number(item.difference || 0),
      note: item.note ?? null,
    })),
  };
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authorizePusat();
    if (auth.response) return auth.response;

    const { id: rawId } = await context.params;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ success: false, message: "ID Stock Opname tidak valid." }, { status: 400 });
    }

    const opname = await prisma.stockOpname.findFirst({
      where: { id, outletId: null },
      include: { items: { include: { barang: true }, orderBy: { id: "asc" } } },
    });

    if (!opname) {
      return NextResponse.json({ success: false, message: "Stock Opname Pusat tidak ditemukan." }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: serializeOpname(opname) });
  } catch (error) {
    console.error("GET STOCK OPNAME DETAIL ERROR:", error);
    return NextResponse.json({ success: false, message: "Gagal mengambil detail Stock Opname." }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authorizePusat();
    if (auth.response) return auth.response;

    const { id: rawId } = await context.params;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ success: false, message: "ID Stock Opname tidak valid." }, { status: 400 });
    }

    const body = await req.json().catch(() => null);
    if (!body || !Array.isArray(body.items)) {
      return NextResponse.json({ success: false, message: "Rincian hasil pemeriksaan tidak valid." }, { status: 400 });
    }

    const opname = await prisma.stockOpname.findFirst({
      where: { id, outletId: null },
      include: { items: { select: { id: true, systemQty: true } } },
    });

    if (!opname) {
      return NextResponse.json({ success: false, message: "Stock Opname Pusat tidak ditemukan." }, { status: 404 });
    }
    if (opname.status === "APPROVED" || opname.status === "CLOSED") {
      return NextResponse.json({ success: false, message: "Stock Opname sudah disahkan dan tidak dapat diubah." }, { status: 409 });
    }

    const knownItems = new Map(opname.items.map((item) => [item.id, item]));
    const seen = new Set<number>();
    const updates: Array<{ id: number; physicalQty: number; note: string | null; difference: number }> = [];

    for (const rawItem of body.items) {
      const itemId = Number(rawItem?.id);
      const physicalQty = Number(rawItem?.physicalQty);
      if (!Number.isInteger(itemId) || !knownItems.has(itemId) || seen.has(itemId)) {
        return NextResponse.json({ success: false, message: "Ada item yang tidak valid atau bukan bagian dari sesi opname ini." }, { status: 400 });
      }
      if (!Number.isFinite(physicalQty) || physicalQty < 0) {
        return NextResponse.json({ success: false, message: "Jumlah stok fisik harus berupa angka valid dan tidak boleh negatif." }, { status: 400 });
      }
      const note = rawItem?.note == null ? null : String(rawItem.note).trim().slice(0, 500) || null;
      const systemQty = Number(knownItems.get(itemId)!.systemQty || 0);
      updates.push({ id: itemId, physicalQty, note, difference: physicalQty - systemQty });
      seen.add(itemId);
    }

    if (updates.length !== knownItems.size) {
      return NextResponse.json({ success: false, message: "Semua item harus dikirim saat menyimpan hasil pemeriksaan." }, { status: 400 });
    }

    await prisma.$transaction(
      updates.map((item) => prisma.stockOpnameItem.update({
        where: { id: item.id },
        data: { physicalQty: item.physicalQty, difference: item.difference, note: item.note },
      }))
    );

    const updated = await prisma.stockOpname.findFirst({
      where: { id, outletId: null },
      include: { items: { include: { barang: true }, orderBy: { id: "asc" } } },
    });

    if (!updated) {
      return NextResponse.json({ success: false, message: "Data opname tidak ditemukan setelah disimpan." }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: "Hasil pemeriksaan berhasil disimpan. Stok sistem belum diubah.",
      data: serializeOpname(updated),
    });
  } catch (error) {
    console.error("SAVE STOCK OPNAME DETAIL ERROR:", error);
    return NextResponse.json({ success: false, message: "Gagal menyimpan hasil pemeriksaan Stock Opname." }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authorizePusat();
    if (auth.response) return auth.response;

    const { id: rawId } = await context.params;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ success: false, message: "ID Stock Opname tidak valid." }, { status: 400 });
    }

    const opname = await prisma.stockOpname.findFirst({ where: { id, outletId: null } });
    if (!opname) {
      return NextResponse.json({ success: false, message: "Stock Opname Pusat tidak ditemukan." }, { status: 404 });
    }
    if (opname.status === "APPROVED" || opname.status === "CLOSED") {
      return NextResponse.json({ success: false, message: "Stock Opname yang sudah disahkan tidak dapat dihapus." }, { status: 409 });
    }

    await prisma.stockOpname.delete({ where: { id } });
    return NextResponse.json({ success: true, message: "Stock Opname berhasil dihapus." });
  } catch (error) {
    console.error("DELETE STOCK OPNAME ERROR:", error);
    return NextResponse.json({ success: false, message: "Gagal menghapus Stock Opname." }, { status: 500 });
  }
}
