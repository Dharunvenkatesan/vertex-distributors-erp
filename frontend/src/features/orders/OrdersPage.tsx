import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthContext';
import { api } from '@/services/api';

interface OrderSummary {
  id: string;
  orderNumber: string;
  status: string;
  approvalStatus: string;
  totalUnits: number;
  totalAmount: string;
  createdAt: string;
  customer: { id: string; code: string; name: string };
}

export function OrdersPage() {
  const { hasPermission } = useAuth();
  const canCreate = hasPermission('orders:create');
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [lines, setLines] = useState<Array<{ productId: string; quantity: number }>>([]);
  const [submitImmediately, setSubmitImmediately] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: ordersData, isLoading } = useQuery({
    queryKey: ['orders', search, statusFilter],
    queryFn: async () =>
      (
        await api.get<{ items: OrderSummary[] }>('/orders', {
          params: {
            search: search || undefined,
            status: statusFilter || undefined,
            limit: 50,
          },
        })
      ).data,
  });

  const { data: customers } = useQuery({
    queryKey: ['customers-select'],
    queryFn: async () =>
      (await api.get<{ items: Array<{ id: string; name: string; code: string }> }>('/customers', { params: { isActive: true, limit: 100 } })).data.items,
    enabled: modalOpen,
  });

  const { data: products } = useQuery({
    queryKey: ['products-select'],
    queryFn: async () =>
      (await api.get<{ items: Array<{ id: string; sku: string; name: string; sellingPrice: string }> }>('/products', { params: { isActive: true, limit: 100 } })).data.items,
    enabled: modalOpen,
  });

  const openCreateModal = () => {
    setErrorMsg(null);
    setCustomerId(customers?.[0]?.id ?? '');
    setLines(products?.[0] ? [{ productId: products[0].id, quantity: 1 }] : []);
    setModalOpen(true);
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      await api.post('/orders', {
        customerId: customerId || customers?.[0]?.id,
        items: lines,
        submitImmediately,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['orders'] });
      setModalOpen(false);
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to create order';
      setErrorMsg(Array.isArray(msg) ? msg[0] : msg);
    },
  });

  const badgeClass = (status: string) => {
    switch (status) {
      case 'CONFIRMED':
      case 'DISPATCHED':
      case 'DELIVERED':
        return 'bg-green-50 text-[#16A36A]';
      case 'PENDING_APPROVAL':
      case 'PARTIALLY_DISPATCHED':
        return 'bg-amber-50 text-[#F59E0B]';
      case 'REJECTED':
      case 'CANCELLED':
        return 'bg-red-50 text-[#DC2626]';
      default:
        return 'bg-slate-100 text-[#64748B]';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">Sales Orders</h1>
          <p className="text-sm text-[#64748B]">
            Create, approve, and dispatch customer orders.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            New Sales Order
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by order number or customer..."
            className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="DRAFT">DRAFT</option>
          <option value="PENDING_APPROVAL">PENDING_APPROVAL</option>
          <option value="CONFIRMED">CONFIRMED</option>
          <option value="PARTIALLY_DISPATCHED">PARTIALLY_DISPATCHED</option>
          <option value="DISPATCHED">DISPATCHED</option>
          <option value="REJECTED">REJECTED</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E2E8F0] bg-[#F4F6FA] text-xs font-semibold uppercase text-[#64748B]">
            <tr>
              <th className="px-4 py-3">Order #</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Units</th>
              <th className="px-4 py-3">Total (INR)</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-[#64748B]">
                  Loading sales orders...
                </td>
              </tr>
            ) : (
              ordersData?.items.map((o) => (
                <tr key={o.id} className="hover:bg-[#F4F6FA]/60">
                  <td className="px-4 py-3 font-mono text-xs font-semibold">
                    <Link to={`/orders/${o.id}`} className="text-[#2563EB] hover:underline">
                      {o.orderNumber}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-[#172033]">{o.customer.name}</td>
                  <td className="px-4 py-3 font-mono text-xs">{o.totalUnits}</td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold">
                    ₹{Number(o.totalAmount).toLocaleString('en-IN')}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${badgeClass(o.status)}`}
                    >
                      {o.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#64748B]">
                    {new Date(o.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-xl rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-lg space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-semibold text-[#172033]">New Sales Order</h3>
              <button onClick={() => setModalOpen(false)}>
                <X className="h-4 w-4 text-[#64748B]" />
              </button>
            </div>
            {errorMsg && (
              <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
                {errorMsg}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium mb-1">Customer</label>
              <select
                value={customerId || customers?.[0]?.id || ''}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white"
              >
                {customers?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium">Order Items</label>
                <button
                  type="button"
                  onClick={() =>
                    products?.[0] &&
                    setLines([...lines, { productId: products[0].id, quantity: 1 }])
                  }
                  className="text-xs text-[#2563EB] hover:underline"
                >
                  + Add Line
                </button>
              </div>
              {lines.map((line, idx) => (
                <div key={idx} className="flex gap-2">
                  <select
                    value={line.productId}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].productId = e.target.value;
                      setLines(next);
                    }}
                    className="flex-1 rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white"
                  >
                    {products?.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} — {p.name} (₹{p.sellingPrice})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={line.quantity}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].quantity = Number(e.target.value);
                      setLines(next);
                    }}
                    className="w-24 rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
                  />
                  {lines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                      className="text-[#DC2626] p-2"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <label className="flex items-center gap-2 text-xs text-[#172033]">
              <input
                type="checkbox"
                checked={submitImmediately}
                onChange={(e) => setSubmitImmediately(e.target.checked)}
              />
              Submit immediately (orders above threshold require Manager approval)
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => createMutation.mutate()}
                disabled={createMutation.isPending || lines.length === 0}
                className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white"
              >
                Create Order
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
