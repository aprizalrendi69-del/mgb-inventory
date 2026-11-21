import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  canAccessEmployee,
  canManageEmployees,
  canAssignOutlet,
  forbidden,
  getEmployeeActor,
  unauthorized,
} from "@/lib/employee-auth";

const select = {
  id: true, userId: true, outletId: true, workLocationType: true,
  nik: true, name: true, gender: true, position: true, department: true,
  phone: true, address: true, photo: true, active: true,
  createdAt: true, updatedAt: true,
  user: { select: { id: true, username: true, fullname: true, role: true, outletId: true } },
  outlet: { select: { id: true, code: true, name: true } },
} as const;

type Context = { params: Promise<{ id: string }> };
function parseId(value: string) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function GET(_req: NextRequest, { params }: Context) {
  try {
    const actor = await getEmployeeActor();
    if (!actor) return unauthorized();
    const id = parseId((await params).id);
    if (!id) return NextResponse.json({ success: false, message: "ID karyawan tidak valid." }, { status: 400 });

    const employee = await prisma.employee.findUnique({
      where: { id },
      include: {
        attendances: { orderBy: { date: "desc" }, take: 100 },
        workSchedules: { orderBy: { workDate: "desc" }, take: 60 },
        attendanceRequests: { orderBy: { createdAt: "desc" }, take: 50 },
        leaveBalances: { orderBy: { year: "desc" } },
        user: { select: { id: true, username: true, fullname: true, role: true, outletId: true } },
        outlet: { select: { id: true, code: true, name: true } },
      },
    });
    if (!employee) return NextResponse.json({ success: false, message: "Karyawan tidak ditemukan." }, { status: 404 });
    if (!canAccessEmployee(actor, employee)) return forbidden();
    return NextResponse.json({ success: true, data: employee });
  } catch (error: any) {
    console.error("GET /api/employee/[id] error:", error);
    return NextResponse.json({ success: false, message: "Gagal memuat detail karyawan." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: Context) {
  try {
    const actor = await getEmployeeActor();
    if (!actor) return unauthorized();
    if (!canManageEmployees(actor)) return forbidden("Anda tidak diizinkan mengubah data karyawan.");
    const id = parseId((await params).id);
    if (!id) return NextResponse.json({ success: false, message: "ID karyawan tidak valid." }, { status: 400 });

    const current = await prisma.employee.findUnique({ where: { id }, select: { id: true, outletId: true, userId: true } });
    if (!current) return NextResponse.json({ success: false, message: "Karyawan tidak ditemukan." }, { status: 404 });
    if (!canAccessEmployee(actor, current)) return forbidden();

    const body = await req.json();
    const data: Record<string, any> = {};
    for (const field of ["nik", "name", "gender", "position", "department", "phone", "address", "photo"] as const) {
      if (field in body) data[field] = body[field] === null ? null : String(body[field]).trim();
    }
    if ("active" in body) data.active = Boolean(body.active);

    if ("workLocationType" in body || "outletId" in body) {
      const type = String(body.workLocationType ?? (body.outletId ? "OUTLET" : "PUSAT")).toUpperCase();
      const outletId = type === "PUSAT" ? null : Number(body.outletId);
      if (!["PUSAT", "OUTLET"].includes(type) || (type === "OUTLET" && (!Number.isSafeInteger(outletId) || outletId! <= 0))) {
        return NextResponse.json({ success: false, message: "Penempatan kerja tidak valid." }, { status: 400 });
      }
      if (!canAssignOutlet(actor, outletId)) return forbidden("Tidak dapat memindahkan karyawan ke outlet lain.");
      if (outletId) {
        const outlet = await prisma.outlet.findUnique({ where: { id: outletId }, select: { id: true, active: true } });
        if (!outlet || !outlet.active) return NextResponse.json({ success: false, message: "Outlet tidak ditemukan atau tidak aktif." }, { status: 400 });
      }
      data.workLocationType = type;
      data.outletId = outletId;
    }

    if ("userId" in body) {
      const userId = body.userId === null || body.userId === "" ? null : Number(body.userId);
      if (userId !== null && (!Number.isSafeInteger(userId) || userId <= 0)) return NextResponse.json({ success: false, message: "User ID tidak valid." }, { status: 400 });
      if (userId !== null) {
        const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, active: true, role: true, outletId: true, employee: { select: { id: true } } } });
        if (!user || !user.active) return NextResponse.json({ success: false, message: "Akun User tidak ditemukan atau tidak aktif." }, { status: 400 });
        if (user.employee && user.employee.id !== id) return NextResponse.json({ success: false, message: "Akun User sudah terhubung ke karyawan lain." }, { status: 409 });
        const finalOutletId = "outletId" in data ? data.outletId : current.outletId;
        if (["OUTLET_ADMIN", "KASIR", "STAFF_OUTLET"].includes(user.role) && user.outletId !== finalOutletId) {
          return NextResponse.json({ success: false, message: "Outlet akun User dan Employee harus sama." }, { status: 400 });
        }
      }
      data.userId = userId;
    }

    const updated = await prisma.employee.update({ where: { id }, data, select });
    return NextResponse.json({ success: true, message: "Data karyawan berhasil diperbarui.", data: updated });
  } catch (error: any) {
    console.error("PATCH /api/employee/[id] error:", error);
    if (error?.code === "P2002") return NextResponse.json({ success: false, message: "NIK atau akun User sudah digunakan." }, { status: 409 });
    return NextResponse.json({ success: false, message: "Gagal memperbarui data karyawan." }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: Context) {
  try {
    const actor = await getEmployeeActor();
    if (!actor) return unauthorized();
    if (!canManageEmployees(actor)) return forbidden("Anda tidak diizinkan menonaktifkan karyawan.");
    const id = parseId((await params).id);
    if (!id) return NextResponse.json({ success: false, message: "ID karyawan tidak valid." }, { status: 400 });
    const employee = await prisma.employee.findUnique({ where: { id }, select: { id: true, outletId: true } });
    if (!employee) return NextResponse.json({ success: false, message: "Karyawan tidak ditemukan." }, { status: 404 });
    if (!canAccessEmployee(actor, employee)) return forbidden();
    const data = await prisma.employee.update({ where: { id }, data: { active: false }, select });
    return NextResponse.json({ success: true, message: "Karyawan dinonaktifkan. Riwayat tetap disimpan.", data });
  } catch (error) {
    console.error("DELETE /api/employee/[id] error:", error);
    return NextResponse.json({ success: false, message: "Gagal menonaktifkan karyawan." }, { status: 500 });
  }
}
