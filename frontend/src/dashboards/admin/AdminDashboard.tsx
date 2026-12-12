import { useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { useState } from 'react';
import { DateRangeBar, type DatePreset } from '@/components/common/DateRangeBar';
import { KpiCard } from '@/components/common/KpiCard';
import { api } from '@/services/api';

interface AdminDashboardData {
  kpis: {
    totalEmployees: number;
    activeEmployees: number;
    totalOrders: number;
    totalSalesValue: number;
    pendingApprovals: number;
    invoicedAmount: number;
    paymentsReceived: number;
    outstandingReceivables: number;
    totalExpenses: number;
    totalProducts: number;
    negativeStockCount: number;
  };
  negativeStockAlerts: Array<{ productId: string; sku: string; name: string; availableQty: number }>;
  recentAuditLogs: Array<{
    id: string;
    action: string;
    entityType: string;
    createdAt: string;
    user: { firstName: string; lastName: string } | null;
  }>;
}

export function AdminDashboard() {
  const [preset, setPreset] = useState<DatePreset>('fy');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const { data } = useQuery({
    queryKey: ['dashboard-admin', preset, fromDate, toDate],
    queryFn: async () =>
      (
        await api.get<AdminDashboardData>('/dashboards/admin', {
          params: { preset, fromDate: fromDate || undefined, toDate: toDate || undefined },
        })
      ).data,
  });

  const inr = (v: number) => `₹${v.toLocaleString('en-IN')}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">Admin Executive Dashboard</h1>
          <p className="text-sm text-[#64748B]">Enterprise overview across sales, finance, inventory, and team.</p>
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
        <KpiCard label="Invoiced Revenue" value={inr(data?.kpis.invoicedAmount ?? 0)} tone="primary" />
        <KpiCard label="Payments Received" value={inr(data?.kpis.paymentsReceived ?? 0)} tone="success" />
        <KpiCard label="Outstanding Receivables" value={inr(data?.kpis.outstandingReceivables ?? 0)} tone="warning" />
        <KpiCard label="Business Expenses" value={inr(data?.kpis.totalExpenses ?? 0)} tone="danger" />
        <KpiCard
          label="Employees (Active / Total)"
          value={`${data?.kpis.activeEmployees ?? 0} / ${data?.kpis.totalEmployees ?? 0}`}
        />
        <KpiCard label="Total Orders" value={data?.kpis.totalOrders ?? 0} />
        <KpiCard label="Pending Approvals" value={data?.kpis.pendingApprovals ?? 0} tone="warning" />
        <KpiCard
          label="Negative Stock SKUs"
          value={data?.kpis.negativeStockCount ?? 0}
          tone={(data?.kpis.negativeStockCount ?? 0) > 0 ? 'danger' : 'success'}
        />
      </div>

      {(data?.negativeStockAlerts.length ?? 0) > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-[#DC2626]">
          <div className="flex items-center gap-2 font-semibold mb-2">
            <AlertTriangle className="h-4 w-4" /> Negative Stock Alerts
          </div>
          <div className="space-y-1 text-xs">
            {data?.negativeStockAlerts.map((a) => (
              <p key={a.productId}>
                {a.sku} — {a.name}: <strong>{a.availableQty}</strong>
              </p>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <h2 className="text-sm font-semibold text-[#172033] mb-3">Recent Audit Activity</h2>
        <div className="space-y-2 text-xs">
          {data?.recentAuditLogs.map((l) => (
            <div key={l.id} className="flex justify-between border-b border-[#E2E8F0] pb-2">
              <span>
                <strong className="font-mono">{l.action}</strong> on {l.entityType}
                {l.user ? ` by ${l.user.firstName} ${l.user.lastName}` : ''}
              </span>
              <span className="text-[#64748B]">{new Date(l.createdAt).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
