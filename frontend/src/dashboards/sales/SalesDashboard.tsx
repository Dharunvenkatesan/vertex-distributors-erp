import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DateRangeBar, type DatePreset } from '@/components/common/DateRangeBar';
import { KpiCard } from '@/components/common/KpiCard';
import { api } from '@/services/api';

interface SalesDashboardData {
  kpis: {
    totalOrders: number;
    pendingOrders: number;
    confirmedOrders: number;
    awaitingDispatch: number;
    dispatchedUnits: number;
    orderedUnits: number;
    invoicesGenerated: number;
  };
  recentOrders: Array<{ id: string; orderNumber: string; status: string; totalAmount: string; customer: { name: string } }>;
  customerPerformance: Array<{ customerId: string; customerName: string; orders: number; totalSales: number }>;
}

export function SalesDashboard() {
  const [preset, setPreset] = useState<DatePreset>('month');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const { data } = useQuery({
    queryKey: ['dashboard-sales', preset, fromDate, toDate],
    queryFn: async () =>
      (
        await api.get<SalesDashboardData>('/dashboards/sales', {
          params: { preset, fromDate: fromDate || undefined, toDate: toDate || undefined },
        })
      ).data,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">Sales Dashboard</h1>
          <p className="text-sm text-[#64748B]">Track orders, dispatch progress, and customer sales.</p>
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
        <KpiCard label="Total Orders" value={data?.kpis.totalOrders ?? 0} tone="primary" />
        <KpiCard label="Pending / Awaiting Dispatch" value={`${data?.kpis.pendingOrders ?? 0} / ${data?.kpis.awaitingDispatch ?? 0}`} tone="warning" />
        <KpiCard label="Dispatched Units" value={`${data?.kpis.dispatchedUnits ?? 0} / ${data?.kpis.orderedUnits ?? 0}`} tone="success" />
        <KpiCard label="Invoices from Dispatches" value={data?.kpis.invoicesGenerated ?? 0} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h2 className="text-sm font-semibold text-[#172033] mb-3">Recent Orders</h2>
          <div className="space-y-2 text-xs">
            {data?.recentOrders.map((o) => (
              <div key={o.id} className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
                <Link to={`/orders/${o.id}`} className="font-mono font-semibold text-[#2563EB] hover:underline">
                  {o.orderNumber}
                </Link>
                <span>{o.customer.name}</span>
                <span className="font-semibold">₹{Number(o.totalAmount).toLocaleString('en-IN')}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h2 className="text-sm font-semibold text-[#172033] mb-3">Customer-Wise Sales</h2>
          <div className="space-y-2 text-xs">
            {data?.customerPerformance.map((c) => (
              <div key={c.customerId} className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
                <span className="font-medium text-[#172033]">{c.customerName}</span>
                <span className="text-[#64748B]">{c.orders} orders</span>
                <span className="font-semibold">₹{c.totalSales.toLocaleString('en-IN')}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
