import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getEmployeeActor, unauthorized, forbidden } from "@/lib/employee-auth";

export async function GET() {
  try {
    const actor = await getEmployeeActor();
    if (!actor) return unauthorized();
    const canManage = ["ADMIN", "PURCHASING", "GUDANG", "MANAGER", "OUTLET_ADMIN"].includes(actor.role);
    if (!canManage) return forbidden("Anda tidak memiliki akses untuk mengatur relasi akun karyawan.");

    const outletScoped = actor.role === "OUTLET_ADMIN" || (actor.role === "MANAGER" && actor.outletId !== null);
    const [users, outlets] = await Promise.all([
      prisma.user.findMany({
        where: {
          active: true,
          ...(outletScoped ? { outletId: actor.outletId } : {}),
          employee: null,
        },
        select: { id: true, username: true, fullname: true, role: true, outletId: true },
        orderBy: { fullname: "asc" },
      }),
      prisma.outlet.findMany({
        where: outletScoped ? { id: actor.outletId ?? -1, active: true } : { active: true },
        select: { id: true, code: true, name: true, active: true },
        orderBy: { name: "asc" },
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: { users, outlets },
      currentUser: { id: actor.id, role: actor.role, outletId: actor.outletId },
    });
  } catch (error) {
    console.error("GET /api/employee/options error:", error);
    return NextResponse.json({ success: false, message: "Gagal memuat opsi akun dan outlet." }, { status: 500 });
  }
}
