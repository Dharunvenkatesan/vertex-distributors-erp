/**
 * Computes Indian Financial Year label (April 1 to March 31).
 * Example: 2026-04-01 -> "2026-27", 2027-03-31 -> "2026-27", 2026-03-31 -> "2025-26".
 */
export function getIndianFinancialYearLabel(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth(); // 0 = Jan, 3 = Apr
  const startYear = month >= 3 ? year : year - 1;
  const endYearShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endYearShort}`;
}

export function formatInvoiceNumber(
  prefix: string,
  fyLabel: string,
  sequence: number,
): string {
  return `${prefix.trim()}/${fyLabel}/${String(sequence).padStart(4, '0')}`;
}
