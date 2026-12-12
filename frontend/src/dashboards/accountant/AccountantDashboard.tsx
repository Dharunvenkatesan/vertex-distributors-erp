import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { DateRangeBar, type DatePreset } from '@/components/common/DateRangeBar';
import { KpiCard } from '@/components/common/KpiCard';
import { api } from '@/services/api';

interface AccountantDashboardData {
  kpis: {
    totalInvoiced: number;
    paymentsReceived: number;
    outstandingReceivables: number;
    unpaidInvoices: number;
    partiallyPaidInvoices: number;
    totalExpenses: number;
  };
  gstSummary: { cgst: number; sgst: number; igst: number; totalTax: number };
  outstandingInvoices: Array<{
    id: string;
    invoiceNumber: string;
    status: string;
    balanceDue: string;
    customer: { name: string };
  }>;
}

export function AccountantDashboard() {
  const [preset, setPreset] = useState<DatePreset>('fy');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const { data } = useQuery({
    queryKey: ['dashboard-accountant', preset, fromDate, toDate],
    queryFn: async () =>
      (
        await api.get<AccountantDashboardData>('/dashboards/accountant', {
          params: { preset, fromDate: fromDate || undefined, toDate: toDate || undefined },
        })
      ).data,
  });

  const inr = (v: number) => `₹${v.toLocaleString('en-IN')}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">Accountant Finance Dashboard</h1>
          <p className="text-sm text-[#64748B]">Invoices, INR collections, receivables, expenses, and Indian GST.</p>
        </div>
        <DateRangeBar
          preset={preset}
          fromDate={fromDate}
          toDate={toDate}
          onPresetChange={setPreset}
          onFromChange={setFromDate}
          onToChange={setToDate}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Total Invoiced" value={inr(data?.kpis.totalInvoiced ?? 0)} tone="primary" />
        <KpiCard label="Payments Received" value={inr(data?.kpis.paymentsReceived ?? 0)} tone="success" />
        <KpiCard label="Outstanding Receivables" value={inr(data?.kpis.outstandingReceivables ?? 0)} tone="warning" />
        <KpiCard label="Business Expenses" value={inr(data?.kpis.totalExpenses ?? 0)} tone="danger" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h2 className="text-sm font-semibold text-[#172033] mb-3">GST Summary</h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div><p className="text-[#64748B]">CGST</p><p className="font-semibold text-sm">{inr(data?.gstSummary.cgst ?? 0)}</p></div>
            <div><p className="text-[#64748B]">SGST</p><p className="font-semibold text-sm">{inr(data?.gstSummary.sgst ?? 0)}</p></div>
            <div><p className="text-[#64748B]">IGST</p><p className="font-semibold text-sm">{inr(data?.gstSummary.igst ?? 0)}</p></div>
            <div><p className="text-[#64748B]">Total GST</p><p className="font-semibold text-sm text-[#2563EB]">{inr(data?.gstSummary.totalTax ?? 0)}</p></div>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h2 className="text-sm font-semibold text-[#172033] mb-3">
            Outstanding Invoices ({(data?.kpis.unpaidInvoices ?? 0) + (data?.kpis.partiallyPaidInvoices ?? 0)})
          </h2>
          <div className="space-y-2 text-xs">
            {data?.outstandingInvoices.map((i) => (
              <div key={i.id} className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
                <span className="font-mono font-semibold">{i.invoiceNumber}</span>
                <span>{i.customer.name}</span>
                <span className="font-semibold text-[#DC2626]">₹{Number(i.balanceDue).toLocaleString('en-IN')}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
