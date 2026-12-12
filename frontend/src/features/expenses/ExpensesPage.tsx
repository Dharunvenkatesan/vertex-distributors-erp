import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/features/auth/AuthContext';
import { api } from '@/services/api';

interface ExpenseItem {
  id: string;
  expenseNumber: string;
  category: string;
  description: string;
  amount: string;
  expenseDate: string;
  paymentMethod: string;
  vendorName: string | null;
}

export function ExpensesPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('expenses:manage');
  const queryClient = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseItem | null>(null);
  const [category, setCategory] = useState('Logistics & Freight');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('BANK_TRANSFER');
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));

  const { data, isLoading } = useQuery({
    queryKey: ['expenses'],
    queryFn: async () => (await api.get<{ items: ExpenseItem[] }>('/expenses', { params: { limit: 50 } })).data,
  });

  const openCreate = () => {
    setEditing(null);
    setCategory('Logistics & Freight');
    setDescription('');
    setAmount('');
    setPaymentMethod('BANK_TRANSFER');
    setExpenseDate(new Date().toISOString().slice(0, 10));
    setModalOpen(true);
  };

  const openEdit = (e: ExpenseItem) => {
    setEditing(e);
    setCategory(e.category);
    setDescription(e.description);
    setAmount(e.amount);
    setPaymentMethod(e.paymentMethod);
    setExpenseDate(e.expenseDate.slice(0, 10));
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        category,
        description,
        amount: Number(amount),
        paymentMethod,
        expenseDate,
      };
      if (editing) {
        await api.patch(`/expenses/${editing.id}`, payload);
      } else {
        await api.post('/expenses', payload);
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['expenses'] });
      await queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
      setModalOpen(false);
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">Business Expenses</h1>
          <p className="text-sm text-[#64748B]">Track operational costs and vendor disbursements.</p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white"
          >
            <Plus className="h-4 w-4" />
            Record Expense
          </button>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E2E8F0] bg-[#F4F6FA] text-xs font-semibold uppercase text-[#64748B]">
            <tr>
              <th className="px-4 py-3">Expense #</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Description</th>
              <th className="px-4 py-3">Method</th>
              <th className="px-4 py-3">Amount (INR)</th>
              <th className="px-4 py-3">Date</th>
              {canManage && <th className="px-4 py-3 text-right">Action</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-[#64748B]">
                  Loading expenses...
                </td>
              </tr>
            ) : (
              data?.items.map((e) => (
                <tr key={e.id} className="hover:bg-[#F4F6FA]/60">
                  <td className="px-4 py-3 font-mono text-xs">{e.expenseNumber}</td>
                  <td className="px-4 py-3 font-medium text-[#172033]">{e.category}</td>
                  <td className="px-4 py-3 text-xs text-[#64748B]">{e.description}</td>
                  <td className="px-4 py-3 font-mono text-xs">{e.paymentMethod}</td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold">
                    ₹{Number(e.amount).toLocaleString('en-IN')}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#64748B]">
                    {new Date(e.expenseDate).toLocaleDateString()}
                  </td>
                  {canManage && (
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEdit(e)}
                        className="rounded border border-[#E2E8F0] px-2.5 py-1 text-xs"
                      >
                        Edit
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-lg space-y-3">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-semibold text-[#172033]">
                {editing ? 'Edit Expense' : 'Record Expense'}
              </h3>
              <button onClick={() => setModalOpen(false)}>
                <X className="h-4 w-4 text-[#64748B]" />
              </button>
            </div>
            <input
              placeholder="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
            />
            <input
              placeholder="Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
            />
            <input
              type="number"
              placeholder="Amount (₹)"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
            />
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white"
            >
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="UPI">UPI</option>
              <option value="CASH">Cash</option>
              <option value="CARD">Card</option>
              <option value="CHEQUE">Cheque</option>
            </select>
            <input
              type="date"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
            />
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
                onClick={() => saveMutation.mutate()}
                className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white"
              >
                Save Expense
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
