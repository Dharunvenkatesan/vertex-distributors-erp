import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DateRangeBar, type DatePreset } from '@/components/common/DateRangeBar';
import { KpiCard } from '@/components/common/KpiCard';
import { api } from '@/services/api';

interface ManagerDashboardData {
  kpis: {
    pendingApprovals: number;
    totalOrders: number;
    confirmedOrders: number;
    dispatchedOrders: number;
    salesPerformance: number;
    negativeStockCount: number;
    activeCustomers: number;
  };
  pendingApprovalOrders: Array<{
    id: string;
    orderNumber: string;
    totalUnits: number;
    totalAmount: string;
    customer: { name: string };
  }>;
  topCustomers: Array<{ customerId: string; name: string; orderCount: number; totalValue: number }>;
}

export function ManagerDashboard() {
  const [preset, setPreset] = useState<DatePreset>('month');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const { data } = useQuery({
    queryKey: ['dashboard-manager', preset, fromDate, toDate],
    queryFn: async () =>
      (
        await api.get<ManagerDashboardData>('/dashboards/manager', {
          params: { preset, fromDate: fromDate || undefined, toDate: toDate || undefined },
        })
      ).data,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">Manager Operations Dashboard</h1>
          <p className="text-sm text-[#64748B]">Approvals, dispatch progress, and customer activity.</p>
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
        <KpiCard label="Pending Approvals" value={data?.kpis.pendingApprovals ?? 0} tone="warning" />
        <KpiCard label="Sales Performance" value={`₹${(data?.kpis.salesPerformance ?? 0).toLocaleString('en-IN')}`} tone="primary" />
        <KpiCard label="Confirmed / Dispatched" value={`${data?.kpis.confirmedOrders ?? 0} / ${data?.kpis.dispatchedOrders ?? 0}`} tone="success" />
        <KpiCard label="Negative Stock Alerts" value={data?.kpis.negativeStockCount ?? 0} tone={(data?.kpis.negativeStockCount ?? 0) > 0 ? 'danger' : 'success'} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h2 className="text-sm font-semibold text-[#172033] mb-3">Orders Awaiting Approval</h2>
          <div className="space-y-2 text-xs">
            {data?.pendingApprovalOrders.length ? (
              data.pendingApprovalOrders.map((o) => (
                <div key={o.id} className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
                  <Link to={`/orders/${o.id}`} className="font-mono font-semibold text-[#2563EB] hover:underline">
                    {o.orderNumber}
                  </Link>
                  <span>{o.customer.name} ({o.totalUnits} units)</span>
                  <span className="font-semibold">₹{Number(o.totalAmount).toLocaleString('en-IN')}</span>
                </div>
              ))
            ) : (
              <p className="text-[#64748B]">No orders pending approval.</p>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h2 className="text-sm font-semibold text-[#172033] mb-3">Top Customers</h2>
          <div className="space-y-2 text-xs">
            {data?.topCustomers.map((c) => (
              <div key={c.customerId} className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
                <span className="font-medium text-[#172033]">{c.name}</span>
                <span className="text-[#64748B]">{c.orderCount} orders</span>
                <span className="font-semibold">₹{c.totalValue.toLocaleString('en-IN')}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
