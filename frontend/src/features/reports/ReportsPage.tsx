import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { DateRangeBar, type DatePreset } from '@/components/common/DateRangeBar';
import { useAuth } from '@/features/auth/AuthContext';
import { api } from '@/services/api';

type ReportTab = 'customer' | 'product' | 'outstanding' | 'gst';

export function ReportsPage() {
  const { hasPermission } = useAuth();
  const canFinancial = hasPermission('reports:financial');
  const [tab, setTab] = useState<ReportTab>('customer');
  const [preset, setPreset] = useState<DatePreset>('fy');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const { data: customerReport } = useQuery({
    queryKey: ['report-customer', preset, fromDate, toDate],
    queryFn: async () =>
      (
        await api.get<{ items: Array<{ customerCode: string; customerName: string; orderCount: number; totalUnits: number; totalSales: number }> }>(
          '/reports/sales-by-customer',
          { params: { preset, fromDate: fromDate || undefined, toDate: toDate || undefined } },
        )
      ).data,
    enabled: tab === 'customer',
  });

  const { data: productReport } = useQuery({
    queryKey: ['report-product', preset, fromDate, toDate],
    queryFn: async () =>
      (
        await api.get<{ items: Array<{ sku: string; productName: string; orderedQty: number; dispatchedQty: number; totalRevenue: number }> }>(
          '/reports/sales-by-product',
          { params: { preset, fromDate: fromDate || undefined, toDate: toDate || undefined } },
        )
      ).data,
    enabled: tab === 'product',
  });

  const { data: outstandingReport } = useQuery({
    queryKey: ['report-outstanding'],
    queryFn: async () =>
      (
        await api.get<{ items: Array<{ id: string; invoiceNumber: string; status: string; balanceDue: string; customer: { name: string } }> }>(
          '/reports/outstanding-invoices',
        )
      ).data,
    enabled: tab === 'outstanding',
  });

  const { data: gstReport } = useQuery({
    queryKey: ['report-gst', preset, fromDate, toDate],
    queryFn: async () =>
      (
        await api.get<{
          totals: { taxableAmount: number; cgstAmount: number; sgstAmount: number; igstAmount: number; grandTotal: number };
          invoices: Array<{ id: string; invoiceNumber: string; taxableAmount: string; cgstAmount: string; sgstAmount: string; igstAmount: string; grandTotal: string; customer: { name: string } }>;
        }>('/reports/gst', {
          params: { preset, fromDate: fromDate || undefined, toDate: toDate || undefined },
        })
      ).data,
    enabled: tab === 'gst' && canFinancial,
  });

  const handleExportCsv = () => {
    const base = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1';
    const endpoint =
      tab === 'customer'
        ? 'sales-by-customer'
        : tab === 'product'
          ? 'sales-by-product'
          : 'gst';
    const qs = new URLSearchParams({
      preset,
      format: 'csv',
      ...(fromDate ? { fromDate } : {}),
      ...(toDate ? { toDate } : {}),
    });
    window.open(`${base}/reports/${endpoint}?${qs.toString()}`, '_blank');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">Business Reports</h1>
          <p className="text-sm text-[#64748B]">Operational, sales, outstanding, and Indian GST reports.</p>
        </div>
        {tab !== 'outstanding' && (
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        )}
      </div>

      <DateRangeBar
        preset={preset}
        fromDate={fromDate}
        toDate={toDate}
        onPresetChange={setPreset}
        onFromChange={setFromDate}
        onToChange={setToDate}
      />

      <div className="flex gap-2 border-b border-[#E2E8F0]">
        <button type="button" onClick={() => setTab('customer')} className={`px-4 py-2 text-sm font-medium border-b-2 ${tab === 'customer' ? 'border-[#2563EB] text-[#2563EB]' : 'border-transparent text-[#64748B]'}`}>Customer Sales</button>
        <button type="button" onClick={() => setTab('product')} className={`px-4 py-2 text-sm font-medium border-b-2 ${tab === 'product' ? 'border-[#2563EB] text-[#2563EB]' : 'border-transparent text-[#64748B]'}`}>Product Sales</button>
        <button type="button" onClick={() => setTab('outstanding')} className={`px-4 py-2 text-sm font-medium border-b-2 ${tab === 'outstanding' ? 'border-[#2563EB] text-[#2563EB]' : 'border-transparent text-[#64748B]'}`}>Outstanding Invoices</button>
        {canFinancial && (
          <button type="button" onClick={() => setTab('gst')} className={`px-4 py-2 text-sm font-medium border-b-2 ${tab === 'gst' ? 'border-[#2563EB] text-[#2563EB]' : 'border-transparent text-[#64748B]'}`}>GST Report</button>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
        {tab === 'customer' && (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F4F6FA] text-xs uppercase text-[#64748B]">
              <tr><th className="px-4 py-3">Code</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Orders</th><th className="px-4 py-3">Units</th><th className="px-4 py-3">Sales (₹)</th></tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {customerReport?.items.map((r) => (
                <tr key={r.customerCode}><td className="px-4 py-3 font-mono text-xs">{r.customerCode}</td><td className="px-4 py-3">{r.customerName}</td><td className="px-4 py-3">{r.orderCount}</td><td className="px-4 py-3">{r.totalUnits}</td><td className="px-4 py-3 font-semibold">₹{r.totalSales.toLocaleString('en-IN')}</td></tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'product' && (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F4F6FA] text-xs uppercase text-[#64748B]">
              <tr><th className="px-4 py-3">SKU</th><th className="px-4 py-3">Product</th><th className="px-4 py-3">Ordered</th><th className="px-4 py-3">Dispatched</th><th className="px-4 py-3">Revenue (₹)</th></tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {productReport?.items.map((r) => (
                <tr key={r.sku}><td className="px-4 py-3 font-mono text-xs">{r.sku}</td><td className="px-4 py-3">{r.productName}</td><td className="px-4 py-3">{r.orderedQty}</td><td className="px-4 py-3">{r.dispatchedQty}</td><td className="px-4 py-3 font-semibold">₹{r.totalRevenue.toLocaleString('en-IN')}</td></tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'outstanding' && (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F4F6FA] text-xs uppercase text-[#64748B]">
              <tr><th className="px-4 py-3">Invoice #</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Balance Due</th></tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {outstandingReport?.items.map((r) => (
                <tr key={r.id}><td className="px-4 py-3 font-mono text-xs">{r.invoiceNumber}</td><td className="px-4 py-3">{r.customer.name}</td><td className="px-4 py-3">{r.status}</td><td className="px-4 py-3 font-semibold text-[#DC2626]">₹{Number(r.balanceDue).toLocaleString('en-IN')}</td></tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'gst' && gstReport && (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F4F6FA] text-xs uppercase text-[#64748B]">
              <tr><th className="px-4 py-3">Invoice #</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Taxable</th><th className="px-4 py-3">CGST</th><th className="px-4 py-3">SGST</th><th className="px-4 py-3">IGST</th><th className="px-4 py-3">Total</th></tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {gstReport.invoices.map((i) => (
                <tr key={i.id}><td className="px-4 py-3 font-mono text-xs">{i.invoiceNumber}</td><td className="px-4 py-3">{i.customer.name}</td><td className="px-4 py-3">₹{Number(i.taxableAmount).toLocaleString('en-IN')}</td><td className="px-4 py-3">₹{Number(i.cgstAmount).toLocaleString('en-IN')}</td><td className="px-4 py-3">₹{Number(i.sgstAmount).toLocaleString('en-IN')}</td><td className="px-4 py-3">₹{Number(i.igstAmount).toLocaleString('en-IN')}</td><td className="px-4 py-3 font-semibold">₹{Number(i.grandTotal).toLocaleString('en-IN')}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
