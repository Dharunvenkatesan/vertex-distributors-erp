import { describe, expect, it } from 'vitest';
import { computeOrderLineTotals, requiresManagerApproval } from './order-rules.util.js';

describe('Order Rules Utility', () => {
  it('evaluates approval threshold boundary accurately (50 vs 51)', () => {
    expect(requiresManagerApproval(50, 50)).toBe(false);
    expect(requiresManagerApproval(51, 50)).toBe(true);
    expect(requiresManagerApproval(10, 50)).toBe(false);
    expect(requiresManagerApproval(11, 10)).toBe(true);
  });

  it('computes line totals with discount and GST', () => {
    const res = computeOrderLineTotals({
      quantity: 10,
      unitPrice: 100,
      discountAmount: 50,
      gstRatePercent: 18,
      companyStateCode: '27',
      customerStateCode: '27',
    });

    expect(res.gross).toBe(1000);
    expect(res.taxable).toBe(950);
    expect(res.taxAmount).toBe(171);
    expect(res.lineTotal).toBe(1121);
  });
});
