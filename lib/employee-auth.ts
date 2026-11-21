
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export type EmployeeActor = {
  id: number;
  username: string;
  fullname: string;
  role: string;
  outletId: number | null;
  active: boolean;
  employee: {
    id: number;
    outletId: number | null;
    workLocationType: string;
  } | null;
};

const CENTRAL_ROLES = new Set(["ADMIN", "PURCHASING", "GUDANG"]);
const OUTLET_ROLES = new Set(["OUTLET_ADMIN", "KASIR", "STAFF_OUTLET"]);

export async function getEmployeeActor(): Promise<EmployeeActor | null> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get("erp-session")?.value;

    if (!raw) return null;

    let session: { id?: number | string };

    try {
      session = JSON.parse(raw);
    } catch {
      return null;
    }

    const id = Number(session?.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return null;
    }

    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        username: true,
        fullname: true,
        role: true,
        outletId: true,
        active: true,
        employee: {
          select: {
            id: true,
            outletId: true,
            workLocationType: true,
          },
        },
      },
    });

    if (!user || !user.active) return null;

    return user;
  } catch (error) {
    console.error("EMPLOYEE ACTOR ERROR:", error);
    return null;
  }
}

export function unauthorized() {
  return NextResponse.json(
    {
      success: false,
      message: "Sesi login tidak valid atau sudah berakhir.",
    },
    { status: 401 },
  );
}

export function forbidden(
  message = "Anda tidak memiliki hak akses untuk data karyawan ini.",
) {
  return NextResponse.json(
    {
      success: false,
      message,
    },
    { status: 403 },
  );
}

export function isCentralActor(actor: EmployeeActor) {
  return CENTRAL_ROLES.has(actor.role);
}

export function isOutletActor(actor: EmployeeActor) {
  return (
    OUTLET_ROLES.has(actor.role) ||
    (actor.role === "MANAGER" && actor.outletId !== null)
  );
}

export function canManageEmployees(actor: EmployeeActor) {
  return (
    CENTRAL_ROLES.has(actor.role) ||
    actor.role === "MANAGER" ||
    actor.role === "OUTLET_ADMIN"
  );
}

export function employeeScope(actor: EmployeeActor) {
  if (
    isCentralActor(actor) ||
    (actor.role === "MANAGER" && actor.outletId === null)
  ) {
    return {};
  }

  if (
    actor.role === "OUTLET_ADMIN" ||
    (actor.role === "MANAGER" && actor.outletId !== null)
  ) {
    return { outletId: actor.outletId ?? -1 };
  }

  if (actor.employee) {
    return { id: actor.employee.id };
  }

  return { id: -1 };
}

export function canAccessEmployee(
  actor: EmployeeActor,
  employee: { id: number; outletId: number | null },
) {
  if (
    isCentralActor(actor) ||
    (actor.role === "MANAGER" && actor.outletId === null)
  ) {
    return true;
  }

  if (
    actor.role === "OUTLET_ADMIN" ||
    (actor.role === "MANAGER" && actor.outletId !== null)
  ) {
    return (
      employee.outletId !== null &&
      employee.outletId === actor.outletId
    );
  }

  return actor.employee?.id === employee.id;
}

export function canAssignOutlet(
  actor: EmployeeActor,
  outletId: number | null,
) {
  if (
    isCentralActor(actor) ||
    (actor.role === "MANAGER" && actor.outletId === null)
  ) {
    return true;
  }

  return isOutletActor(actor) && outletId === actor.outletId;
}
