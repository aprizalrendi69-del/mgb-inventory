import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  canManageEmployees,
  canAssignOutlet,
  employeeScope,
  forbidden,
  getEmployeeActor,
  unauthorized,
} from "@/lib/employee-auth";

const employeeSelect = {
  id: true,
  userId: true,
  outletId: true,
  workLocationType: true,
  nik: true,
  name: true,
  gender: true,
  position: true,
  department: true,
  phone: true,
  address: true,
  photo: true,
  active: true,
  createdAt: true,
  updatedAt: true,
  user: { select: { id: true, username: true, fullname: true, role: true, outletId: true } },
  outlet: { select: { id: true, code: true, name: true } },
} as const;

function optionalId(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : NaN;
}

export async function GET() {
  try {
    const actor = await getEmployeeActor();
    if (!actor) return unauthorized();

    const data = await prisma.employee.findMany({
      where: { ...employeeScope(actor) },
      orderBy: [{ active: "desc" }, { name: "asc" }],
      select: employeeSelect,
    });

    return NextResponse.json({ success: true, data, actor: {
      id: actor.id, role: actor.role, outletId: actor.outletId,
      employeeId: actor.employee?.id ?? null,
    } });
  } catch (error) {
    console.error("GET /api/employee error:", error);
    return NextResponse.json({ success: false, message: "Gagal memuat master karyawan." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await getEmployeeActor();
    if (!actor) return unauthorized();
    if (!canManageEmployees(actor)) return forbidden("Anda tidak diizinkan menambahkan karyawan.");

    const body = await req.json();
    const nik = String(body.nik ?? "").trim();
    const name = String(body.name ?? "").trim();
    const position = String(body.position ?? "").trim();
    if (!nik || !name || !position) {
      return NextResponse.json({ success: false, message: "NIK, nama, dan jabatan wajib diisi." }, { status: 400 });
    }

    let userId = optionalId(body.userId);
    let outletId = optionalId(body.outletId);
    if (Number.isNaN(userId) || Number.isNaN(outletId)) {
      return NextResponse.json({ success: false, message: "Akun User atau Outlet tidak valid." }, { status: 400 });
    }

    const locationType = String(body.workLocationType ?? (actor.role === "OUTLET_ADMIN" || outletId ? "OUTLET" : "PUSAT")).toUpperCase();
    if (!["PUSAT", "OUTLET"].includes(locationType)) {
      return NextResponse.json({ success: false, message: "Jenis penempatan harus PUSAT atau OUTLET." }, { status: 400 });
    }

    if (actor.role === "OUTLET_ADMIN" || (actor.role === "MANAGER" && actor.outletId !== null)) outletId = actor.outletId;
    if (!canAssignOutlet(actor, outletId)) return forbidden("Anda tidak dapat menempatkan karyawan di luar cakupan kerja Anda.");
    if (locationType === "PUSAT") outletId = null;
    if (locationType === "OUTLET" && !outletId) {
      return NextResponse.json({ success: false, message: "Outlet wajib dipilih untuk penempatan OUTLET." }, { status: 400 });
    }
    if ((actor.role === "OUTLET_ADMIN" || (actor.role === "MANAGER" && actor.outletId !== null)) && locationType !== "OUTLET") {
      return forbidden("Akun dengan penempatan outlet hanya dapat membuat karyawan untuk outletnya.");
    }

    if (outletId) {
      const outlet = await prisma.outlet.findUnique({ where: { id: outletId }, select: { id: true, active: true } });
      if (!outlet || !outlet.active) return NextResponse.json({ success: false, message: "Outlet tidak ditemukan atau tidak aktif." }, { status: 400 });
    }

    if (userId) {
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true, outletId: true, active: true, employee: { select: { id: true } } } });
      if (!user || !user.active) return NextResponse.json({ success: false, message: "Akun User tidak ditemukan atau tidak aktif." }, { status: 400 });
      if (user.employee) return NextResponse.json({ success: false, message: "Akun User tersebut sudah terhubung ke karyawan lain." }, { status: 409 });
      if (["OUTLET_ADMIN", "KASIR", "STAFF_OUTLET", "MANAGER"].includes(user.role) && user.outletId !== null) {
        if (!user.outletId || user.outletId !== outletId) return NextResponse.json({ success: false, message: "Outlet Employee harus sama dengan outlet akun User." }, { status: 400 });
      }
    }

    const duplicate = await prisma.employee.findUnique({ where: { nik }, select: { id: true } });
    if (duplicate) return NextResponse.json({ success: false, message: "NIK sudah digunakan." }, { status: 409 });

    const data = await prisma.employee.create({
      data: {
        nik, name, position, userId, outletId, workLocationType: locationType,
        gender: body.gender ? String(body.gender) : null,
        department: body.department ? String(body.department).trim() : null,
        phone: body.phone ? String(body.phone).trim() : null,
        address: body.address ? String(body.address).trim() : null,
        photo: body.photo ? String(body.photo) : null,
      },
      select: employeeSelect,
    });
    return NextResponse.json({ success: true, message: "Karyawan berhasil dibuat.", data }, { status: 201 });
  } catch (error: any) {
    console.error("POST /api/employee error:", error);
    if (error?.code === "P2002") return NextResponse.json({ success: false, message: "NIK atau akun User sudah terhubung ke karyawan lain." }, { status: 409 });
    return NextResponse.json({ success: false, message: "Gagal menyimpan karyawan." }, { status: 500 });
  }
}
