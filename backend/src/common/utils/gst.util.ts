export interface GstCalculationInput {
  taxableAmount: number;
  gstRatePercent: number;
  companyStateCode: string;
  customerStateCode: string;
}

export interface GstCalculationResult {
  isInterState: boolean;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTaxAmount: number;
  grandTotal: number;
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Computes Indian GST breakdown:
 * - Same state (intra-state): CGST + SGST (split 50/50)
 * - Different state (inter-state): IGST
 */
export function calculateIndianGst(input: GstCalculationInput): GstCalculationResult {
  const taxable = round2(input.taxableAmount);
  const totalTax = round2((taxable * input.gstRatePercent) / 100);
  const isInterState =
    input.companyStateCode.trim() !== input.customerStateCode.trim();

  if (isInterState) {
    return {
      isInterState: true,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: totalTax,
      totalTaxAmount: totalTax,
      grandTotal: round2(taxable + totalTax),
    };
  }

  const cgstAmount = round2(totalTax / 2);
  const sgstAmount = round2(totalTax - cgstAmount);

  return {
    isInterState: false,
    cgstAmount,
    sgstAmount,
    igstAmount: 0,
    totalTaxAmount: totalTax,
    grandTotal: round2(taxable + totalTax),
  };
}
