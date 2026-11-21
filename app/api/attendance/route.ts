import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { employeeScope, getEmployeeActor } from "@/lib/employee-auth";

export async function POST(req: Request) {
  try {
    const actor = await getEmployeeActor();
    if (!actor) return NextResponse.json({ success: false, message: "Sesi login tidak valid." }, { status: 401 });

    const body = await req.json();
    const type = String(body?.type ?? "").toUpperCase();
    if (type !== "IN" && type !== "OUT") {
      return NextResponse.json({ success: false, message: "Type absensi tidak valid." }, { status: 400 });
    }

    // STAFF_OUTLET/KASIR selalu memakai Employee yang terhubung ke akun login.
    // Tidak menerima employeeId dari browser untuk mencegah absensi atas nama orang lain.
    const selfOnly = ["STAFF_OUTLET", "KASIR"].includes(actor.role);
    const employeeId = selfOnly ? actor.employeeId : Number(body?.employeeId);
    if (!employeeId || !Number.isSafeInteger(employeeId) || employeeId < 1) {
      return NextResponse.json({ success: false, message: selfOnly ? "Akun login belum terhubung ke Master Karyawan. Hubungi Admin Pusat." : "Pegawai belum dipilih." }, { status: 400 });
    }

    const employee = await prisma.employee.findFirst({
      where: { id: employeeId, active: true, ...employeeScope(actor) },
      select: { id: true, name: true, outletId: true },
    });
    if (!employee) return NextResponse.json({ success: false, message: "Pegawai tidak ditemukan, nonaktif, atau di luar akses outlet Anda." }, { status: 404 });

    const now = new Date();
    const jakartaParts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const part = (key: string) => jakartaParts.find((item) => item.type === key)?.value ?? "";
    const jakartaDate = `${part("year")}-${part("month")}-${part("day")}`;
    const [jakartaYear, jakartaMonth, jakartaDay] = jakartaDate.split("-").map(Number);
    // Attendance timestamp range uses WIB (+07:00); schedule key is UTC midnight
    // so its date-only key remains stable across server timezone settings.
    const todayStart = new Date(`${jakartaDate}T00:00:00.000+07:00`);
    const todayEnd = new Date(`${jakartaDate}T23:59:59.999+07:00`);
    const photo = body?.photo ? String(body.photo) : null;
    const note = body?.note ? String(body.note).trim().slice(0, 1000) : null;

    if (type === "IN") {
      // Jadwal disimpan sebagai UTC midnight untuk tanggal kalender; gunakan komponen
      // tanggal lokal Jakarta agar tidak bergeser karena timezone server.
      const workDate = new Date(Date.UTC(jakartaYear, jakartaMonth - 1, jakartaDay));
      const schedule = await prisma.employeeWorkSchedule.findUnique({
        where: { employeeId_workDate: { employeeId, workDate } },
      });
      if (!schedule) return NextResponse.json({ success: false, message: "Jadwal kerja hari ini belum dibuat. Hubungi admin untuk mengatur shift sebelum absen." }, { status: 400 });
      if (String(schedule.shiftName).toUpperCase() === "OFF") {
        return NextResponse.json({ success: false, message: "Hari ini terjadwal OFF. Absensi masuk tidak dapat dilakukan." }, { status: 400 });
      }

      const [startHour, startMinute] = schedule.startTime.split(":").map(Number);
      if (!Number.isInteger(startHour) || !Number.isInteger(startMinute) || startHour < 0 || startHour > 23 || startMinute < 0 || startMinute > 59) {
        return NextResponse.json({ success: false, message: "Jam masuk pada jadwal tidak valid." }, { status: 400 });
      }
      const scheduledIn = new Date(`${jakartaDate}T${schedule.startTime}:00.000+07:00`);
      const actualCheckIn = new Date();
      const expectedCheckout = new Date(actualCheckIn.getTime() + schedule.workHours * 60 * 60 * 1000);
      const attendanceStatus = actualCheckIn.getTime() > scheduledIn.getTime() ? "LATE" : "ON_TIME";

      const existing = await prisma.attendance.findFirst({
        where: { employeeId, date: { gte: todayStart, lte: todayEnd } },
        select: { id: true },
      });
      if (existing) return NextResponse.json({ success: false, message: "Pegawai sudah Check In hari ini." }, { status: 409 });

      const data = await prisma.attendance.create({
        data: {
          employeeId,
          date: todayStart,
          checkIn: actualCheckIn,
          shiftName: schedule.shiftName,
          scheduledIn,
          expectedCheckout,
          attendanceStatus,
          photoIn: photo,
          note,
        },
      });
      return NextResponse.json({ success: true, message: `Check In ${employee.name} berhasil.`, data });
    }

    const attendance = await prisma.attendance.findFirst({
      where: { employeeId, date: { gte: todayStart, lte: todayEnd }, checkOut: null },
      orderBy: { id: "desc" },
    });
    if (!attendance) return NextResponse.json({ success: false, message: "Belum Check In atau sudah Check Out." }, { status: 400 });

    const updated = await prisma.attendance.update({
      where: { id: attendance.id },
      data: { checkOut: new Date(), photoOut: photo },
    });
    return NextResponse.json({ success: true, message: `Check Out ${employee.name} berhasil.`, data: updated });
  } catch (error) {
    console.error("ERROR ATTENDANCE:", error);
    return NextResponse.json({ success: false, message: error instanceof Error ? error.message : "Terjadi kesalahan saat menyimpan absensi." }, { status: 500 });
  }
}
