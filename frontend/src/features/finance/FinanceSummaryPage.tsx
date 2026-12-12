import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/services/api';

interface FinanceSummary {
  totalInvoiced: number;
  totalPaymentsReceived: number;
  outstandingReceivables: number;
  totalExpenses: number;
  netCashPosition: number;
  gstCollected: {
    cgst: number;
    sgst: number;
    igst: number;
    total: number;
  };
}

export function FinanceSummaryPage() {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const { data } = useQuery({
    queryKey: ['finance-summary', fromDate, toDate],
    queryFn: async () =>
      (
        await api.get<FinanceSummary>('/finance/summary', {
          params: {
            fromDate: fromDate || undefined,
            toDate: toDate || undefined,
          },
        })
      ).data,
  });

  const formatInr = (val: number) => `₹${val.toLocaleString('en-IN')}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">Financial Summary & GST</h1>
          <p className="text-sm text-[#64748B]">
            Real-time revenue, receivables, payments, expenses, and GST summary.
          </p>
        </div>

        <div className="flex items-center gap-2 text-sm">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5"
          />
          <span className="text-[#64748B]">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs text-[#64748B]">Total Invoiced Revenue</p>
          <p className="mt-1 text-2xl font-semibold text-[#172033]">
            {formatInr(data?.totalInvoiced ?? 0)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs text-[#64748B]">Payments Received</p>
          <p className="mt-1 text-2xl font-semibold text-[#16A36A]">
            {formatInr(data?.totalPaymentsReceived ?? 0)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs text-[#64748B]">Outstanding Receivables</p>
          <p className="mt-1 text-2xl font-semibold text-[#F59E0B]">
            {formatInr(data?.outstandingReceivables ?? 0)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs text-[#64748B]">Business Expenses</p>
          <p className="mt-1 text-2xl font-semibold text-[#DC2626]">
            {formatInr(data?.totalExpenses ?? 0)}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
        <h2 className="text-base font-semibold text-[#172033] mb-4">Indian GST Summary</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 text-sm">
          <div>
            <p className="text-xs text-[#64748B]">CGST</p>
            <p className="font-semibold text-[#172033]">{formatInr(data?.gstCollected.cgst ?? 0)}</p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">SGST</p>
            <p className="font-semibold text-[#172033]">{formatInr(data?.gstCollected.sgst ?? 0)}</p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">IGST</p>
            <p className="font-semibold text-[#172033]">{formatInr(data?.gstCollected.igst ?? 0)}</p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Total GST Collected</p>
            <p className="font-semibold text-[#2563EB]">{formatInr(data?.gstCollected.total ?? 0)}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
