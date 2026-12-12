import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IndianRupee, Search, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthContext';
import { api } from '@/services/api';

interface InvoiceItem {
  id: string;
  invoiceNumber: string;
  status: string;
  issueDate: string;
  isInterState: boolean;
  taxableAmount: string;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
  grandTotal: string;
  paidAmount: string;
  balanceDue: string;
  customer: { name: string; code: string };
  salesOrder: { id: string; orderNumber: string };
}

export function InvoicesPage() {
  const { hasPermission } = useAuth();
  const canRecordPayment = hasPermission('payments:record');
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [payingInvoice, setPayingInvoice] = useState<InvoiceItem | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('UPI');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['invoices', search, statusFilter],
    queryFn: async () =>
      (
        await api.get<{ items: InvoiceItem[] }>('/invoices', {
          params: {
            search: search || undefined,
            status: statusFilter || undefined,
            limit: 50,
          },
        })
      ).data,
  });

  const openPaymentModal = (inv: InvoiceItem) => {
    setPayingInvoice(inv);
    setAmount(inv.balanceDue);
    setMethod('UPI');
    setReferenceNumber('');
    setErrorMsg(null);
  };

  const payMutation = useMutation({
    mutationFn: async () => {
      if (!payingInvoice) return;
      await api.post('/payments', {
        invoiceId: payingInvoice.id,
        amount: Number(amount),
        method,
        referenceNumber: referenceNumber || undefined,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['invoices'] });
      await queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
      setPayingInvoice(null);
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Payment failed';
      setErrorMsg(Array.isArray(msg) ? msg[0] : msg);
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[#172033]">GST Invoices & Payments</h1>
        <p className="text-sm text-[#64748B]">
          Auto-generated on warehouse dispatch with Indian GST (CGST/SGST/IGST) and INR payments.
        </p>
      </div>

      <div className="flex flex-wrap gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice #, order #, or customer..."
            className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="ISSUED">ISSUED</option>
          <option value="PARTIALLY_PAID">PARTIALLY_PAID</option>
          <option value="PAID">PAID</option>
          <option value="CANCELLED">CANCELLED</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E2E8F0] bg-[#F4F6FA] text-xs font-semibold uppercase text-[#64748B]">
            <tr>
              <th className="px-4 py-3">Invoice #</th>
              <th className="px-4 py-3">Order / Customer</th>
              <th className="px-4 py-3">Tax Breakdown</th>
              <th className="px-4 py-3">Grand Total</th>
              <th className="px-4 py-3">Balance Due</th>
              <th className="px-4 py-3">Status</th>
              {canRecordPayment && <th className="px-4 py-3 text-right">Action</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-[#64748B]">
                  Loading invoices...
                </td>
              </tr>
            ) : (
              data?.items.map((inv) => (
                <tr key={inv.id} className="hover:bg-[#F4F6FA]/60">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-[#172033]">
                    {inv.invoiceNumber}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <Link
                      to={`/orders/${inv.salesOrder.id}`}
                      className="font-mono text-[#2563EB] hover:underline"
                    >
                      {inv.salesOrder.orderNumber}
                    </Link>
                    <p className="text-[#64748B]">{inv.customer.name}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#64748B]">
                    {inv.isInterState ? (
                      <span>IGST: ₹{Number(inv.igstAmount).toLocaleString('en-IN')}</span>
                    ) : (
                      <span>
                        CGST ₹{Number(inv.cgstAmount).toLocaleString('en-IN')} + SGST ₹
                        {Number(inv.sgstAmount).toLocaleString('en-IN')}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold">
                    ₹{Number(inv.grandTotal).toLocaleString('en-IN')}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-[#DC2626]">
                    ₹{Number(inv.balanceDue).toLocaleString('en-IN')}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        inv.status === 'PAID'
                          ? 'bg-green-50 text-[#16A36A]'
                          : inv.status === 'PARTIALLY_PAID'
                            ? 'bg-amber-50 text-[#F59E0B]'
                            : inv.status === 'CANCELLED'
                              ? 'bg-red-50 text-[#DC2626]'
                              : 'bg-blue-50 text-[#2563EB]'
                      }`}
                    >
                      {inv.status}
                    </span>
                  </td>
                  {canRecordPayment && (
                    <td className="px-4 py-3 text-right">
                      {Number(inv.balanceDue) > 0 && inv.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          onClick={() => openPaymentModal(inv)}
                          className="inline-flex items-center gap-1 rounded bg-[#2563EB] px-2.5 py-1 text-xs font-medium text-white"
                        >
                          <IndianRupee className="h-3 w-3" />
                          Record Payment
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {payingInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-lg space-y-3">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-semibold text-[#172033]">
                Record Payment — {payingInvoice.invoiceNumber}
              </h3>
              <button onClick={() => setPayingInvoice(null)}>
                <X className="h-4 w-4 text-[#64748B]" />
              </button>
            </div>
            {errorMsg && (
              <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
                {errorMsg}
              </div>
            )}
            <p className="text-xs text-[#64748B]">
              Outstanding Balance: ₹{Number(payingInvoice.balanceDue).toLocaleString('en-IN')}
            </p>
            <div>
              <label className="block text-xs font-medium mb-1">Amount (₹)</label>
              <input
                type="number"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Payment Method</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white"
              >
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">Bank Transfer (NEFT/RTGS/IMPS)</option>
                <option value="CHEQUE">Cheque</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Reference / UTR (Optional)</label>
              <input
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayingInvoice(null)}
                className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => payMutation.mutate()}
                disabled={payMutation.isPending}
                className="rounded-lg bg-[#16A36A] px-4 py-2 text-sm font-medium text-white"
              >
                Save Payment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
