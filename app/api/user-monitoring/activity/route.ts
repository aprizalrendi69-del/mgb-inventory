import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getMonitoringUser, moduleFromPath } from "@/lib/user-monitoring";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const user = await getMonitoringUser();
    if (!user) return NextResponse.json({ success: false, message: "Session tidak valid." }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const page = typeof body.page === "string" ? body.page.slice(0, 300) : "/";
    const title = typeof body.title === "string" ? body.title.slice(0, 200) : page;
    const now = new Date();

    await prisma.userPresence.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        currentPath: page,
        pageTitle: title,
        lastHeartbeat: now,
        lastActivity: now,
      },
      update: {
        currentPath: page,
        pageTitle: title,
        lastHeartbeat: now,
        lastActivity: now,
      },
    });

    // Simpan NAVIGATE hanya saat halaman berubah; heartbeat periodik tidak
    // membanjiri ActivityLog dengan record duplikat.
    if (body.event === "navigate") {
      await prisma.activityLog.create({
        data: {
          userId: user.id,
          username: user.username,
          fullname: user.fullname,
          role: user.role,
          outletId: user.outletId,
          outletName: user.outlet?.name ?? null,
          module: moduleFromPath(page),
          page,
          action: "NAVIGATE",
          description: `Membuka halaman ${title}`,
          status: "SUCCESS",
        },
      });
    }

    return NextResponse.json({ success: true, heartbeatAt: now.toISOString() }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[USER ACTIVITY]", error);
    return NextResponse.json({ success: false }, { status: 500 });
  }
}
