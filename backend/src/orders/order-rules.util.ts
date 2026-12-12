import { calculateIndianGst } from '../common/utils/gst.util.js';

export function requiresManagerApproval(
  totalUnits: number,
  approvalUnitThreshold: number,
): boolean {
  return totalUnits > approvalUnitThreshold;
}

export function computeOrderLineTotals(params: {
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  gstRatePercent: number;
  companyStateCode: string;
  customerStateCode: string;
}) {
  const gross = Math.round((params.quantity * params.unitPrice + Number.EPSILON) * 100) / 100;
  const taxable = Math.max(
    0,
    Math.round((gross - params.discountAmount + Number.EPSILON) * 100) / 100,
  );
  const gst = calculateIndianGst({
    taxableAmount: taxable,
    gstRatePercent: params.gstRatePercent,
    companyStateCode: params.companyStateCode,
    customerStateCode: params.customerStateCode,
  });

  return {
    gross,
    taxable,
    taxAmount: gst.totalTaxAmount,
    lineTotal: gst.grandTotal,
  };
}
