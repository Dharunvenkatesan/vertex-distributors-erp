import { describe, expect, it } from 'vitest';
import { formatInvoiceNumber, getIndianFinancialYearLabel } from './finance.util.js';

describe('Indian Financial Year & Invoice Numbering', () => {
  it('calculates Indian FY boundaries (April to March)', () => {
    expect(getIndianFinancialYearLabel(new Date('2026-04-01T00:00:00Z'))).toBe('2026-27');
    expect(getIndianFinancialYearLabel(new Date('2027-03-31T23:59:59Z'))).toBe('2026-27');
    expect(getIndianFinancialYearLabel(new Date('2026-03-31T23:59:59Z'))).toBe('2025-26');
    expect(getIndianFinancialYearLabel(new Date('2027-04-01T00:00:00Z'))).toBe('2027-28');
  });

  it('formats invoice number as PREFIX/FY/0001', () => {
    expect(formatInvoiceNumber('INV', '2026-27', 1)).toBe('INV/2026-27/0001');
    expect(formatInvoiceNumber('INV', '2026-27', 42)).toBe('INV/2026-27/0042');
  });
});
