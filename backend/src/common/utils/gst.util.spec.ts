import { describe, expect, it } from 'vitest';
import { calculateIndianGst } from './gst.util.js';

describe('calculateIndianGst', () => {
  it('splits GST into CGST and SGST for intra-state transactions', () => {
    const result = calculateIndianGst({
      taxableAmount: 1000,
      gstRatePercent: 18,
      companyStateCode: '27',
      customerStateCode: '27',
    });

    expect(result.isInterState).toBe(false);
    expect(result.cgstAmount).toBe(90);
    expect(result.sgstAmount).toBe(90);
    expect(result.igstAmount).toBe(0);
    expect(result.totalTaxAmount).toBe(180);
    expect(result.grandTotal).toBe(1180);
  });

  it('applies IGST for inter-state transactions', () => {
    const result = calculateIndianGst({
      taxableAmount: 1000,
      gstRatePercent: 18,
      companyStateCode: '27',
      customerStateCode: '29',
    });

    expect(result.isInterState).toBe(true);
    expect(result.cgstAmount).toBe(0);
    expect(result.sgstAmount).toBe(0);
    expect(result.igstAmount).toBe(180);
    expect(result.totalTaxAmount).toBe(180);
    expect(result.grandTotal).toBe(1180);
  });

  it('preserves exact total tax when splitting odd-paise intra-state tax', () => {
    const result = calculateIndianGst({
      taxableAmount: 101,
      gstRatePercent: 5,
      companyStateCode: '27',
      customerStateCode: '27',
    });

    expect(result.totalTaxAmount).toBe(5.05);
    expect(result.cgstAmount + result.sgstAmount).toBe(5.05);
    expect(result.grandTotal).toBe(106.05);
  });
});
