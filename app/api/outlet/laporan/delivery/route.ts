import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOutletActor } from "@/lib/outlet-access";

export const dynamic = "force-dynamic";

/**
 * Laporan Delivery Outlet.
 * - Hanya ADMIN/MANAGER pusat dan OUTLET_ADMIN yang boleh membaca.
 * - OUTLET_ADMIN selalu dibatasi ke outlet dari session, bukan query URL.
 * - Dokumen yang dihitung sebagai delivery aktif hanya RELEASED.
 * - Item VOID tetap ditampilkan sebagai histori, tetapi tidak masuk total.
 * - Harga laporan berasal dari snapshot DeliveryItem, bukan harga master terbaru.
 */
export async function GET(request: NextRequest) {
  try {
    const actor = await getOutletActor();

    if (!actor || !actor.active) {
      return NextResponse.json(
        { success: false, message: "Sesi tidak valid. Silakan login kembali." },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    const role = String(actor.role ?? "").toUpperCase();
    if (!["ADMIN", "MANAGER", "OUTLET_ADMIN"].includes(role)) {
      return NextResponse.json(
        { success: false, message: "Anda tidak memiliki akses laporan Delivery Outlet." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    if (role === "OUTLET_ADMIN" && (!actor.outletId || actor.outletId <= 0)) {
      return NextResponse.json(
        { success: false, message: "Akun outlet belum terhubung dengan outlet." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    const requestedOutlet = request.nextUrl.searchParams.get("outletId");
    let outletId: number | undefined;

    if (role === "OUTLET_ADMIN") {
      // Jangan pernah mempercayai outletId dari browser untuk akun outlet.
      outletId = Number(actor.outletId);
    } else if (requestedOutlet) {
      outletId = Number(requestedOutlet);
      if (!Number.isInteger(outletId) || outletId <= 0) {
        return NextResponse.json(
          { success: false, message: "outletId tidak valid." },
          { status: 400 },
        );
      }
    }

    const where = {
      status: "RELEASED" as const,
      ...(outletId ? { outletId } : {}),
    };

    const [deliveries, outlets] = await Promise.all([
      prisma.delivery.findMany({
        where,
        orderBy: [{ deliveryDate: "desc" }, { id: "desc" }],
        include: {
          customer: true,
          outlet: true,
          items: {
            include: {
              barang: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  unit: true,
                  sellingPrice: true,
                  purchasePrice: true,
                },
              },
            },
          },
          suratJalan: true,
        },
      }),
      role === "OUTLET_ADMIN"
        ? prisma.outlet.findMany({
            where: { id: Number(actor.outletId) },
            select: { id: true, code: true, name: true },
          })
        : prisma.outlet.findMany({
            where: { active: true },
            select: { id: true, code: true, name: true },
            orderBy: { name: "asc" },
          }),
    ]);

    const data = deliveries.map((delivery) => {
      let total = 0;
      let totalQty = 0;

      const items = delivery.items.map((item) => {
        const voided = Boolean(item.voided);
        const qty = Number(item.qty ?? 0);
        const voidedQty = Number((item as any).voidedQty ?? 0) || (voided ? qty : 0);
        const activeQty = Math.max(0, qty - voidedQty);
        // Snapshot transaksi adalah sumber laporan historis.
        // Jangan memakai sellingPrice/purchasePrice master saat snapshot 0.
        const price = Number(item.price ?? 0);
        const storedSubtotal = Number(item.subtotal ?? 0);
        const subtotal = activeQty * price;

        total += subtotal;
        totalQty += activeQty;

        return {
          id: item.id,
          barangId: item.barangId,
          qty,
          activeQty,
          voidedQty,
          price,
          subtotal,
          note: item.note,
          voided: activeQty <= 0.000001,
          voidedAt: item.voidedAt ?? null,
          voidReason: item.voidReason ?? null,
          barang: {
            id: item.barang.id,
            code: item.barang.code,
            name: item.barang.name,
            unit: item.barang.unit,
            // Harga master disediakan hanya untuk informasi master,
            // bukan sebagai pengganti snapshot harga transaksi.
            sellingPrice: Number(item.barang.sellingPrice ?? 0),
            purchasePrice: Number(item.barang.purchasePrice ?? 0),
          },
        };
      });

      return {
        id: delivery.id,
        number: delivery.number,
        deliveryDate: delivery.deliveryDate,
        status: delivery.status,
        remarks: delivery.remarks,
        totalQty,
        total,
        customer: delivery.customer,
        outlet: delivery.outlet,
        suratJalan: delivery.suratJalan,
        items,
      };
    });

    return NextResponse.json(
      {
        success: true,
        outlet: role === "OUTLET_ADMIN" ? outlets[0] ?? null : null,
        outlets,
        data,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("GET OUTLET DELIVERY REPORT ERROR:", error);
    return NextResponse.json(
      { success: false, message: "Gagal mengambil laporan Delivery." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
