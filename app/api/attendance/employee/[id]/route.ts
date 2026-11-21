import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { employeeScope, getEmployeeActor } from "@/lib/employee-auth";

export async function GET(
  req: Request,
  context: {
    params: Promise<{
      id: string;
    }>;
  }
) {
  try {
    const actor = await getEmployeeActor();
    if (!actor) return NextResponse.json({ success: false, message: "Sesi login tidak valid." }, { status: 401 });
    const { id: idParam } = await context.params;

    const id = Number(idParam);

    const employee = await prisma.employee.findFirst({
      where: {
        id,
        ...employeeScope(actor),
      },

      include: {
        attendances: {
          orderBy: {
            date: "desc",
          },
        },
      },
    });

    if (!employee) {
      return NextResponse.json(
        {
          success: false,
          message: "Pegawai tidak ditemukan",
        },
        {
          status: 404,
        }
      );
    }

    return NextResponse.json({
      success: true,
      data: employee,
    });
  } catch (error: any) {
    return NextResponse.json(
      {
        success: false,
        message: error.message,
      },
      {
        status: 500,
      }
    );
  }
}