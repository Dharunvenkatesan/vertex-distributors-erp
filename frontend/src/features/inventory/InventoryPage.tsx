import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowDownCircle, ArrowUpCircle, SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/features/auth/AuthContext';
import { api } from '@/services/api';

interface BalanceItem {
  productId: string;
  sku: string;
  name: string;
  categoryName: string;
  unitSymbol: string;
  reorderLevel: number;
  availableQty: number;
  status: 'NORMAL' | 'LOW_STOCK' | 'NEGATIVE';
  warehouseName: string;
}

interface MovementItem {
  id: string;
  movementType: string;
  quantityDelta: number;
  balanceAfter: number;
  referenceId: string | null;
  reason: string | null;
  createdAt: string;
  product: { sku: string; name: string };
  performedBy: { firstName: string; lastName: string; employeeCode: string };
}

type ModalMode = 'receipt' | 'adjustment' | 'dispatch' | null;

export function InventoryPage() {
  const { hasPermission } = useAuth();
  const canReceive = hasPermission('inventory:receive');
  const canAdjust = hasPermission('inventory:adjust');
  const canDispatch = hasPermission('inventory:dispatch');
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'balances' | 'movements'>('balances');
  const [search, setSearch] = useState('');
  const [stockStatus, setStockStatus] = useState<'all' | 'low' | 'negative'>('all');
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [movementType, setMovementType] = useState('PURCHASE_RECEIPT');
  const [referenceId, setReferenceId] = useState('');
  const [reason, setReason] = useState('');
  const [bannerWarning, setBannerWarning] = useState<string | null>(null);

  const { data: invData, isLoading } = useQuery({
    queryKey: ['inventory', search, stockStatus],
    queryFn: async () =>
      (
        await api.get<{
          warehouse: { name: string; code: string };
          summary: { totalProducts: number; lowStockCount: number; negativeStockCount: number };
          items: BalanceItem[];
        }>('/inventory', {
          params: { search: search || undefined, stockStatus, limit: 50 },
        })
      ).data,
  });

  const { data: movementsData } = useQuery({
    queryKey: ['inventory-movements'],
    queryFn: async () =>
      (await api.get<{ items: MovementItem[] }>('/inventory/movements', { params: { limit: 50 } })).data,
    enabled: tab === 'movements',
  });

  const openModal = (mode: ModalMode, productId?: string) => {
    setModalMode(mode);
    setSelectedProductId(productId || invData?.items[0]?.productId || '');
    setQuantity('1');
    setReferenceId('');
    setReason('');
    if (mode === 'receipt') setMovementType('PURCHASE_RECEIPT');
    if (mode === 'adjustment') setMovementType('DAMAGED');
  };

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (modalMode === 'receipt') {
        return (
          await api.post<{ negativeStockWarning?: boolean }>('/inventory/receipts', {
            productId: selectedProductId,
            quantity: Number(quantity),
            movementType,
            referenceId: referenceId || undefined,
            reason: reason || undefined,
          })
        ).data;
      }
      if (modalMode === 'adjustment') {
        return (
          await api.post<{ negativeStockWarning?: boolean }>('/inventory/adjustments', {
            productId: selectedProductId,
            quantity: Number(quantity),
            movementType,
            referenceId: referenceId || undefined,
            reason: reason || 'Manual stock adjustment',
          })
        ).data;
      }
      return (
        await api.post<{ negativeStockWarning?: boolean }>('/inventory/dispatches', {
          productId: selectedProductId,
          quantity: Number(quantity),
          referenceId: referenceId || undefined,
          reason: reason || undefined,
        })
      ).data;
    },
    onSuccess: async (res) => {
      if (res?.negativeStockWarning) {
        setBannerWarning(
          'Warning: This operation resulted in negative stock. Please reconcile physical inventory.',
        );
      } else {
        setBannerWarning(null);
      }
      await queryClient.invalidateQueries({ queryKey: ['inventory'] });
      await queryClient.invalidateQueries({ queryKey: ['inventory-movements'] });
      setModalMode(null);
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">Inventory Management</h1>
          <p className="text-sm text-[#64748B]">
            Warehouse: {invData?.warehouse.name ?? 'Main Warehouse'} ({invData?.warehouse.code ?? 'WH-MAIN'})
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canReceive && (
            <button
              type="button"
              onClick={() => openModal('receipt')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A36A] px-3 py-2 text-xs font-medium text-white"
            >
              <ArrowDownCircle className="h-4 w-4" />
              Receive Stock
            </button>
          )}
          {canAdjust && (
            <button
              type="button"
              onClick={() => openModal('adjustment')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F59E0B] px-3 py-2 text-xs font-medium text-white"
            >
              <SlidersHorizontal className="h-4 w-4" />
              Adjust Stock
            </button>
          )}
          {canDispatch && (
            <button
              type="button"
              onClick={() => openModal('dispatch')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-2 text-xs font-medium text-white"
            >
              <ArrowUpCircle className="h-4 w-4" />
              Dispatch Stock
            </button>
          )}
        </div>
      </div>

      {/* Negative Stock Alert Banner */}
      {((invData?.summary.negativeStockCount ?? 0) > 0 || bannerWarning) && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-[#DC2626]">
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">
              {invData?.summary.negativeStockCount ?? 0} product(s) currently have negative stock
            </p>
            <p className="text-xs mt-0.5">
              {bannerWarning ||
                'Dispatches occurred with insufficient stock. Review and reconcile with stock receipts or adjustments.'}
            </p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 border-b border-[#E2E8F0]">
        <button
          type="button"
          onClick={() => setTab('balances')}
          className={`px-4 py-2 text-sm font-medium border-b-2 ${
            tab === 'balances'
              ? 'border-[#2563EB] text-[#2563EB]'
              : 'border-transparent text-[#64748B]'
          }`}
        >
          Stock Balances
        </button>
        <button
          type="button"
          onClick={() => setTab('movements')}
          className={`px-4 py-2 text-sm font-medium border-b-2 ${
            tab === 'movements'
              ? 'border-[#2563EB] text-[#2563EB]'
              : 'border-transparent text-[#64748B]'
          }`}
        >
          Movement Ledger
        </button>
      </div>

      {tab === 'balances' ? (
        <>
          <div className="flex flex-wrap gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SKU or product..."
              className="flex-1 min-w-[200px] rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
            />
            <select
              value={stockStatus}
              onChange={(e) => setStockStatus(e.target.value as 'all' | 'low' | 'negative')}
              className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
            >
              <option value="all">All Stock</option>
              <option value="low">Low & Negative Stock</option>
              <option value="negative">Negative Stock Only</option>
            </select>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F4F6FA] text-xs font-semibold uppercase text-[#64748B]">
                <tr>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Available Qty</th>
                  <th className="px-4 py-3">Reorder Level</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#64748B]">
                      Loading inventory...
                    </td>
                  </tr>
                ) : (
                  invData?.items.map((item) => (
                    <tr key={item.productId} className="hover:bg-[#F4F6FA]/60">
                      <td className="px-4 py-3 font-mono text-xs">{item.sku}</td>
                      <td className="px-4 py-3 font-medium text-[#172033]">{item.name}</td>
                      <td className="px-4 py-3 text-xs text-[#64748B]">{item.categoryName}</td>
                      <td
                        className={`px-4 py-3 font-mono text-sm font-semibold ${
                          item.availableQty < 0 ? 'text-[#DC2626]' : 'text-[#172033]'
                        }`}
                      >
                        {item.availableQty} {item.unitSymbol}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#64748B]">
                        {item.reorderLevel} {item.unitSymbol}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            item.status === 'NEGATIVE'
                              ? 'bg-red-100 text-[#DC2626]'
                              : item.status === 'LOW_STOCK'
                                ? 'bg-amber-100 text-[#F59E0B]'
                                : 'bg-green-50 text-[#16A36A]'
                          }`}
                        >
                          {item.status === 'NEGATIVE'
                            ? 'Negative Stock'
                            : item.status === 'LOW_STOCK'
                              ? 'Low Stock'
                              : 'In Stock'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F4F6FA] text-xs font-semibold uppercase text-[#64748B]">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Delta</th>
                <th className="px-4 py-3">Balance After</th>
                <th className="px-4 py-3">Employee / Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {movementsData?.items.map((m) => (
                <tr key={m.id} className="hover:bg-[#F4F6FA]/60">
                  <td className="px-4 py-3 text-xs text-[#64748B]">
                    {new Date(m.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-medium text-[#172033]">{m.product.name}</p>
                    <p className="font-mono text-[#64748B]">{m.product.sku}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{m.movementType}</td>
                  <td
                    className={`px-4 py-3 font-mono text-xs font-semibold ${
                      m.quantityDelta >= 0 ? 'text-[#16A36A]' : 'text-[#DC2626]'
                    }`}
                  >
                    {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{m.balanceAfter}</td>
                  <td className="px-4 py-3 text-xs text-[#64748B]">
                    {m.performedBy.firstName} {m.performedBy.lastName}
                    {m.reason ? ` — ${m.reason}` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-lg space-y-3">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-semibold text-[#172033] capitalize">
                {modalMode} Stock
              </h3>
              <button onClick={() => setModalMode(null)}>
                <X className="h-4 w-4 text-[#64748B]" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Product</label>
              <select
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white"
              >
                {invData?.items.map((item) => (
                  <option key={item.productId} value={item.productId}>
                    {item.sku} — {item.name} (Avail: {item.availableQty})
                  </option>
                ))}
              </select>
            </div>

            {modalMode === 'receipt' && (
              <div>
                <label className="block text-xs font-medium mb-1">Receipt Type</label>
                <select
                  value={movementType}
                  onChange={(e) => setMovementType(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white"
                >
                  <option value="PURCHASE_RECEIPT">Purchase Receipt</option>
                  <option value="OPENING_STOCK">Opening Stock</option>
                  <option value="RETURN_IN">Customer Return</option>
                </select>
              </div>
            )}

            {modalMode === 'adjustment' && (
              <div>
                <label className="block text-xs font-medium mb-1">Adjustment Type</label>
                <select
                  value={movementType}
                  onChange={(e) => setMovementType(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white"
                >
                  <option value="DAMAGED">Damaged Goods (-)</option>
                  <option value="ADJUSTMENT_OUT">Missing / Write-off (-)</option>
                  <option value="ADJUSTMENT_IN">Stock Found / Correction (+)</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium mb-1">Quantity</label>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Reference (Optional)</label>
              <input
                value={referenceId}
                onChange={(e) => setReferenceId(e.target.value)}
                placeholder="PO-2026-001"
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Reason / Notes</label>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => submitMutation.mutate()}
                disabled={submitMutation.isPending}
                className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
