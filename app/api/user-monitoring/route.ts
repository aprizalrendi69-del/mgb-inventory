import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireMonitoringAdmin } from "@/lib/user-monitoring";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const admin = await requireMonitoringAdmin();
    if (!admin) return NextResponse.json({ success: false, message: "Akses khusus ADMIN PUSAT." }, { status: 403 });

    const p = req.nextUrl.searchParams;
    const userId = Number(p.get("userId") || 0);
    const outletId = Number(p.get("outletId") || 0);
    const module = p.get("module") || "";
    const action = p.get("action") || "";
    const q = p.get("q") || "";
    const from = p.get("from");
    const to = p.get("to");
    const dateFilter: any = {};
    if (from) dateFilter.gte = new Date(`${from}T00:00:00.000`);
    if (to) dateFilter.lte = new Date(`${to}T23:59:59.999`);

    const baseWhere: any = {};
    if (userId > 0) baseWhere.userId = userId;
    if (outletId > 0) baseWhere.outletId = outletId;
    if (module) baseWhere.module = module;
    if (action) baseWhere.action = action;
    if (Object.keys(dateFilter).length) baseWhere.createdAt = dateFilter;
    if (q) baseWhere.OR = [
      { fullname: { contains: q } },
      { username: { contains: q } },
      { description: { contains: q } },
      { entityId: { contains: q } },
    ];

    const now = Date.now();
    const onlineSince = new Date(now - 45_000);
    const [users, outlets, presence, activities, audits, activityCount, auditCount] = await Promise.all([
      prisma.user.findMany({
        where: { active: true },
        select: { id: true, username: true, fullname: true, role: true, outletId: true, outlet: { select: { name: true } } },
        orderBy: { fullname: "asc" },
      }),
      prisma.outlet.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
      prisma.userPresence.findMany({
        where: { lastHeartbeat: { gte: onlineSince } },
        orderBy: { lastHeartbeat: "desc" },
      }),
      prisma.activityLog.findMany({ where: baseWhere, orderBy: { createdAt: "desc" }, take: 200 }),
      prisma.auditLog.findMany({ where: baseWhere, orderBy: { createdAt: "desc" }, take: 200 }),
      prisma.activityLog.count({ where: baseWhere }),
      prisma.auditLog.count({ where: baseWhere }),
    ]);

    const onlineIds = new Set(presence.map(x => x.userId));
    const onlineUsers = users.filter(x => onlineIds.has(x.id)).map(u => ({
      ...u,
      presence: presence.find(x => x.userId === u.id) || null,
    }));

    return NextResponse.json({
      success: true,
      summary: {
        online: onlineUsers.length,
        activitiesToday: await prisma.activityLog.count({
          where: { createdAt: { gte: new Date(new Date().setHours(0,0,0,0)) } },
        }),
        auditTotal: auditCount,
        activeUsers: users.length,
      },
      users,
      outlets,
      onlineUsers,
      activities,
      audits,
      activityCount,
      auditCount,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[USER MONITORING]", error);
    return NextResponse.json({ success: false, message: "Gagal memuat monitoring user." }, { status: 500 });
  }
}
