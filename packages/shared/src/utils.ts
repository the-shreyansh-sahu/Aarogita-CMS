/**
 * Shared Date, Currency & GST Snapshot Utilities
 * Note: Never performs reverse-percentage GST math. Always snapshots stored values.
 */

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/** Splits stored gst_amount 50/50 into CGST and SGST */
export function splitGst(gstAmount: number): { cgst: number; sgst: number } {
  const cgst = Math.round((gstAmount / 2) * 100) / 100;
  const sgst = Math.round((gstAmount - cgst) * 100) / 100;
  return { cgst, sgst };
}

/** Computes invoice number guaranteed <= 16 chars per Indian GST Rule 46 */
export function formatInvoiceNumber(prefix: string, serial: number): string {
  const cleanPrefix = prefix.trim().toUpperCase();
  const remaining = Math.max(1, 16 - cleanPrefix.length);
  const padded = String(serial).padStart(Math.min(4, remaining), "0");
  return `${cleanPrefix}${padded}`.slice(0, 16);
}

export function formatDateIN(date: string | Date): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(d);
}

export function formatDateTimeIN(date: string | Date): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(d);
}

export function remainingSessions(total: number, used: number): number {
  return Math.max(0, total - used);
}
