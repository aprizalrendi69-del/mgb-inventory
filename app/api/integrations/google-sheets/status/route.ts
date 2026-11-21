import { NextResponse } from "next/server";
import { requireGoogleSheetsAdmin } from "@/lib/integrations/google-sheets/access";
import { getGoogleSheetsPublicStatus } from "@/lib/integrations/google-sheets/config";
import { GOOGLE_SHEETS_DATASETS } from "@/lib/integrations/google-sheets/datasets";
export const dynamic = "force-dynamic";
export async function GET() {
  const access = await requireGoogleSheetsAdmin();
  if (!access.ok) return NextResponse.json({ success: false, message: access.message }, { status: access.status });
  return NextResponse.json({ success: true, config: getGoogleSheetsPublicStatus(), datasets: GOOGLE_SHEETS_DATASETS.map(({ table, sheet, label }) => ({ table, sheet, label })) });
}
