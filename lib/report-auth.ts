import { NextResponse } from "next/server";
import { getOutletActor } from "@/lib/outlet-access";

/**
 * Guard untuk endpoint laporan pusat.
 * Keberadaan cookie saja tidak cukup: identitas user harus valid,
 * aktif, dan memiliki role pusat yang berwenang membaca laporan.
 */
export async function requireCentralReportAccess() {
  const actor = await getOutletActor();

  if (!actor || !actor.active) {
    return {
      actor: null,
      response: NextResponse.json(
        { success: false, message: "Sesi tidak valid. Silakan login kembali." },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      ),
    };
  }

  const allowedRoles = ["ADMIN", "MANAGER", "PURCHASING", "GUDANG"];
  if (!allowedRoles.includes(String(actor.role).toUpperCase())) {
    return {
      actor: null,
      response: NextResponse.json(
        { success: false, message: "Anda tidak memiliki akses laporan pusat." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      ),
    };
  }

  return { actor, response: null };
}
