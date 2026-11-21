import { runGoogleSheetsSync } from "../lib/integrations/google-sheets/sync";
import { prisma } from "../lib/prisma";
const intervalMinutes = Math.max(1, Number(process.env.GOOGLE_SHEETS_SYNC_INTERVAL_MINUTES || 5));
let running = false;
let stopping = false;
async function executeSync() {
  if (running || stopping) return;
  running = true;
  try {
    console.log(`[MGB Google Sheets] Sinkronisasi dimulai: ${new Date().toISOString()}`);
    console.log("[MGB Google Sheets] Hasil:", JSON.stringify(await runGoogleSheetsSync()));
  } catch (error) {
    console.error("[MGB Google Sheets] Sinkronisasi gagal:", error instanceof Error ? error.message : error);
  } finally { running = false; }
}
console.log(`[MGB Google Sheets] Worker aktif. Interval ${intervalMinutes} menit.`);
void executeSync();
const timer = setInterval(() => void executeSync(), intervalMinutes * 60 * 1000);
async function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  console.log(`[MGB Google Sheets] Menerima ${signal}, worker dihentikan.`);
  clearInterval(timer);
  while (running) await new Promise((resolve) => setTimeout(resolve, 500));
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
