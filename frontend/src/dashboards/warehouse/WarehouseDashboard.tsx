import { useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { useState } from 'react';
import { DateRangeBar, type DatePreset } from '@/components/common/DateRangeBar';
import { KpiCard } from '@/components/common/KpiCard';
import { api } from '@/services/api';

interface WarehouseDashboardData {
  kpis: {
    totalProducts: number;
    totalAvailableUnits: number;
    negativeStockCount: number;
    recentReceipts: number;
    recentDispatches: number;
    recentAdjustments: number;
  };
  negativeStockAlerts: Array<{ productId: string; sku: string; name: string; availableQty: number }>;
  recentMovements: Array<{
    id: string;
    movementType: string;
    quantityDelta: number;
    balanceAfter: number;
    createdAt: string;
    product: { sku: string; name: string };
  }>;
}

export function WarehouseDashboard() {
  const [preset, setPreset] = useState<DatePreset>('week');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const { data } = useQuery({
    queryKey: ['dashboard-warehouse', preset, fromDate, toDate],
    queryFn: async () =>
      (
        await api.get<WarehouseDashboardData>('/dashboards/warehouse', {
          params: { preset, fromDate: fromDate || undefined, toDate: toDate || undefined },
        })
      ).data,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">Warehouse Dashboard</h1>
          <p className="text-sm text-[#64748B]">Stock balances, receipts, dispatches, and negative-stock alerts.</p>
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
        <KpiCard label="Total Products" value={data?.kpis.totalProducts ?? 0} />
        <KpiCard label="Available Units" value={data?.kpis.totalAvailableUnits ?? 0} tone="primary" />
        <KpiCard label="Receipts / Dispatches" value={`${data?.kpis.recentReceipts ?? 0} / ${data?.kpis.recentDispatches ?? 0}`} tone="success" />
        <KpiCard
          label="Negative Stock Alerts"
          value={data?.kpis.negativeStockCount ?? 0}
          tone={(data?.kpis.negativeStockCount ?? 0) > 0 ? 'danger' : 'success'}
        />
      </div>

      {(data?.negativeStockAlerts.length ?? 0) > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-[#DC2626]">
          <div className="flex items-center gap-2 font-semibold mb-2">
            <AlertTriangle className="h-4 w-4" /> Negative Stock Warnings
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
        <h2 className="text-sm font-semibold text-[#172033] mb-3">Recent Stock Movements</h2>
        <div className="space-y-2 text-xs">
          {data?.recentMovements.map((m) => (
            <div key={m.id} className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
              <span>
                <strong className="font-mono">{m.product.sku}</strong> — {m.movementType}
              </span>
              <span className={m.quantityDelta >= 0 ? 'text-[#16A36A] font-semibold' : 'text-[#DC2626] font-semibold'}>
                {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta} (Bal: {m.balanceAfter})
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
