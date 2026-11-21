const keys = [
  "GOOGLE_SERVICE_ACCOUNT_EMAIL",
  "GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY",
  "GOOGLE_SHEETS_SPREADSHEET_ID"
];

for (const key of keys) {
  console.log(`${key}:`, process.env[key] ? "TERISI" : "KOSONG");
}
