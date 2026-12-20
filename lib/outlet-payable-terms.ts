// Calendar arithmetic, independent of the server timezone.
export type OutletTempoBasis = "PO_DATE" | "INVOICE_EXCHANGE_DATE";

export function jakartaDate(value: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(value);
  const part = (name: string) => parts.find(p => p.type === name)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function parseCalendarDate(value: unknown): Date | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value ? d : null;
}

export function addCalendarDays(date: Date, days: number): Date {
  const day = parseCalendarDate(jakartaDate(date));
  if (!day || !Number.isInteger(days) || days < 0 || days > 36500)
    throw new Error("Tanggal atau jumlah hari tempo tidak valid.");
  day.setUTCDate(day.getUTCDate() + days);
  return day;
}
