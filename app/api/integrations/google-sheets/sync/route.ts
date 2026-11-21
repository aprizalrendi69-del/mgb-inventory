import { NextResponse } from "next/server";
import { requireGoogleSheetsAdmin } from "@/lib/integrations/google-sheets/access";
import { runGoogleSheetsSync } from "@/lib/integrations/google-sheets/sync";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
export async function POST() {
  const access = await requireGoogleSheetsAdmin();
  if (!access.ok) return NextResponse.json({ success: false, message: access.message }, { status: access.status });
  try {
    const result = await runGoogleSheetsSync();
    return NextResponse.json(result, { status: ("busy" in result && result.busy) ? 409 : result.success ? 200 : 207 });
  } catch (error) {
    console.error("[GOOGLE SHEETS SYNC]", error);
    return NextResponse.json({ success: false, message: error instanceof Error ? error.message : "Sinkronisasi gagal." }, { status: 500 });
  }
}
