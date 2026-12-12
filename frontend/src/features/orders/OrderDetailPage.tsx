import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Truck, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthContext';
import { api } from '@/services/api';

interface OrderDetail {
  id: string;
  orderNumber: string;
  status: string;
  approvalStatus: string;
  requiresApproval: boolean;
  totalUnits: number;
  subtotalAmount: string;
  taxAmount: string;
  totalAmount: string;
  rejectionReason: string | null;
  approvedAt: string | null;
  customer: { name: string; code: string; billingStateName: string };
  approvedBy: { firstName: string; lastName: string } | null;
  items: Array<{
    id: string;
    orderedQty: number;
    dispatchedQty: number;
    invoicedQty: number;
    unitPrice: string;
    taxRatePercent: string;
    lineTotal: string;
    product: { sku: string; name: string; unit: { symbol: string } };
  }>;
  statusHistory: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    notes: string | null;
    createdAt: string;
    changedBy: { firstName: string; lastName: string };
  }>;
}

export function OrderDetailPage() {
  const { id } = useParams();
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const [rejectReason, setRejectReason] = useState('');
  const [rejectOpen, setRejectOpen] = useState(false);
  const [negWarning, setNegWarning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: order, isLoading } = useQuery({
    queryKey: ['order', id],
    queryFn: async () => (await api.get<OrderDetail>(`/orders/${id}`)).data,
    enabled: Boolean(id),
  });

  const refreshOrder = async () => {
    await queryClient.invalidateQueries({ queryKey: ['order', id] });
    await queryClient.invalidateQueries({ queryKey: ['orders'] });
  };

  const submitMutation = useMutation({
    mutationFn: () => api.post(`/orders/${id}/submit`),
    onSuccess: refreshOrder,
  });

  const approveMutation = useMutation({
    mutationFn: () => api.post(`/orders/${id}/approve`),
    onSuccess: refreshOrder,
  });

  const rejectMutation = useMutation({
    mutationFn: () => api.post(`/orders/${id}/reject`, { reason: rejectReason }),
    onSuccess: async () => {
      setRejectOpen(false);
      await refreshOrder();
    },
  });

  const dispatchRemainingMutation = useMutation({
    mutationFn: async () => {
      if (!order) return;
      const itemsToDispatch = order.items
        .map((i) => ({
          salesOrderItemId: i.id,
          quantity: i.orderedQty - i.dispatchedQty,
        }))
        .filter((i) => i.quantity > 0);
      return (await api.post<{ negativeStockWarning?: boolean }>(`/orders/${id}/dispatch`, {
        items: itemsToDispatch,
      })).data;
    },
    onSuccess: async (res) => {
      if (res?.negativeStockWarning) setNegWarning(true);
      await refreshOrder();
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Dispatch failed';
      setErrorMsg(Array.isArray(msg) ? msg[0] : msg);
    },
  });

  if (isLoading || !order) {
    return <p className="text-sm text-[#64748B]">Loading order details...</p>;
  }

  const canSubmit = hasPermission('orders:create') && order.status === 'DRAFT';
  const canApprove = hasPermission('orders:approve') && order.status === 'PENDING_APPROVAL';
  const canDispatch =
    hasPermission('inventory:dispatch') &&
    ['CONFIRMED', 'PROCESSING', 'PARTIALLY_DISPATCHED'].includes(order.status);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/orders" className="text-xs text-[#2563EB] hover:underline">
            ← Back to Sales Orders
          </Link>
          <h1 className="text-xl font-semibold text-[#172033] mt-1">
            Order {order.orderNumber}
          </h1>
          <p className="text-sm text-[#64748B]">
            {order.customer.name} ({order.customer.code}) • {order.totalUnits} units • ₹
            {Number(order.totalAmount).toLocaleString('en-IN')}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canSubmit && (
            <button
              type="button"
              onClick={() => submitMutation.mutate()}
              className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white"
            >
              Submit Order
            </button>
          )}
          {canApprove && (
            <>
              <button
                type="button"
                onClick={() => approveMutation.mutate()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A36A] px-4 py-2 text-sm font-medium text-white"
              >
                <CheckCircle2 className="h-4 w-4" />
                Approve
              </button>
              <button
                type="button"
                onClick={() => setRejectOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 py-2 text-sm font-medium text-white"
              >
                <XCircle className="h-4 w-4" />
                Reject
              </button>
            </>
          )}
          {canDispatch && (
            <button
              type="button"
              onClick={() => dispatchRemainingMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white"
            >
              <Truck className="h-4 w-4" />
              Dispatch Remaining
            </button>
          )}
        </div>
      </div>

      {negWarning && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-[#DC2626]">
          <AlertTriangle className="h-5 w-5" />
          Dispatch completed, but one or more products entered negative stock.
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-[#DC2626]">
          {errorMsg}
        </div>
      )}

      {/* Status & Approval Info */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <p className="text-xs text-[#64748B]">Order Status</p>
          <p className="text-base font-semibold text-[#172033] mt-1">{order.status}</p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <p className="text-xs text-[#64748B]">Approval Status</p>
          <p className="text-base font-semibold text-[#172033] mt-1">{order.approvalStatus}</p>
          {order.approvedBy && (
            <p className="text-xs text-[#64748B] mt-0.5">
              By {order.approvedBy.firstName} {order.approvedBy.lastName}
            </p>
          )}
          {order.rejectionReason && (
            <p className="text-xs text-[#DC2626] mt-0.5">Reason: {order.rejectionReason}</p>
          )}
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <p className="text-xs text-[#64748B]">Totals (INR)</p>
          <p className="text-base font-semibold text-[#172033] mt-1">
            ₹{Number(order.totalAmount).toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-[#64748B]">
            Subtotal ₹{Number(order.subtotalAmount).toLocaleString('en-IN')} + Tax ₹
            {Number(order.taxAmount).toLocaleString('en-IN')}
          </p>
        </div>
      </div>

      {/* Items Table */}
      <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E2E8F0] bg-[#F4F6FA] text-xs font-semibold uppercase text-[#64748B]">
            <tr>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Ordered</th>
              <th className="px-4 py-3">Dispatched</th>
              <th className="px-4 py-3">Invoiced</th>
              <th className="px-4 py-3">Unit Price</th>
              <th className="px-4 py-3">Line Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {order.items.map((item) => (
              <tr key={item.id}>
                <td className="px-4 py-3">
                  <p className="font-medium text-[#172033]">{item.product.name}</p>
                  <p className="font-mono text-xs text-[#64748B]">{item.product.sku}</p>
                </td>
                <td className="px-4 py-3 font-mono text-xs">
                  {item.orderedQty} {item.product.unit.symbol}
                </td>
                <td className="px-4 py-3 font-mono text-xs">{item.dispatchedQty}</td>
                <td className="px-4 py-3 font-mono text-xs">{item.invoicedQty}</td>
                <td className="px-4 py-3 font-mono text-xs">
                  ₹{Number(item.unitPrice).toLocaleString('en-IN')}
                </td>
                <td className="px-4 py-3 font-mono text-xs font-semibold">
                  ₹{Number(item.lineTotal).toLocaleString('en-IN')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Status History */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <h2 className="text-sm font-semibold text-[#172033] mb-3">Status History</h2>
        <div className="space-y-2 text-xs">
          {order.statusHistory.map((h) => (
            <div key={h.id} className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
              <div>
                <span className="font-semibold text-[#172033]">{h.toStatus}</span>
                {h.notes && <span className="text-[#64748B]"> — {h.notes}</span>}
              </div>
              <span className="text-[#64748B]">
                {h.changedBy.firstName} {h.changedBy.lastName} •{' '}
                {new Date(h.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>

      {rejectOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-3">
            <h3 className="text-base font-semibold text-[#172033]">Reject Order</h3>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Enter rejection reason..."
              rows={3}
              className="w-full rounded-lg border border-[#E2E8F0] p-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectOpen(false)}
                className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => rejectMutation.mutate()}
                disabled={rejectReason.trim().length < 3}
                className="rounded-lg bg-[#DC2626] px-4 py-2 text-sm font-medium text-white"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
