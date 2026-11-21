
export const GOOGLE_SHEETS_SCOPE =
  "https://www.googleapis.com/auth/spreadsheets";

export function getGoogleSheetsConfig() {
  const spreadsheetId =
    process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim() || "";

  const clientEmail =
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() || "";

  const rawPrivateKey =
    process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || "";

  const privateKey = rawPrivateKey
    .replace(/^["']|["']$/g, "")
    .replace(/\\n/g, "\n")
    .replace(/\r\n/g, "\n")
    .trim();

  const missing: string[] = [];

  if (!spreadsheetId) {
    missing.push("GOOGLE_SHEETS_SPREADSHEET_ID");
  }

  if (!clientEmail) {
    missing.push("GOOGLE_SERVICE_ACCOUNT_EMAIL");
  }

  if (!privateKey) {
    missing.push("GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY");
  }

  return {
    configured: missing.length === 0,
    spreadsheetId,
    clientEmail,
    privateKey,
    missing,
  };
}

export function getGoogleSheetsPublicStatus() {
  const config = getGoogleSheetsConfig();

  return {
    configured: config.configured,
    spreadsheetId: config.spreadsheetId,
    serviceAccountEmail: config.clientEmail,
    missing: config.missing,
    intervalMinutes: Math.max(
      1,
      Number(process.env.GOOGLE_SHEETS_SYNC_INTERVAL_MINUTES || 5)
    ),
  };
}
