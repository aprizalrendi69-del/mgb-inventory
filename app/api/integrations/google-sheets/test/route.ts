import { NextResponse } from "next/server";
import { requireGoogleSheetsAdmin } from "@/lib/integrations/google-sheets/access";
import { testGoogleSheetsConnection } from "@/lib/integrations/google-sheets/sync";
export const dynamic = "force-dynamic";
export async function POST() {
  const access = await requireGoogleSheetsAdmin();
  if (!access.ok) return NextResponse.json({ success: false, message: access.message }, { status: access.status });
  try { return NextResponse.json({ success: true, ...(await testGoogleSheetsConnection()) }); }
  catch (error) { return NextResponse.json({ success: false, message: error instanceof Error ? error.message : "Uji koneksi gagal." }, { status: 400 }); }
}
