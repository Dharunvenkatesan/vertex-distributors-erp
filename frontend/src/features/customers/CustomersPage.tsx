import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/features/auth/AuthContext';
import { api } from '@/services/api';

interface Customer {
  id: string;
  code: string;
  name: string;
  email: string | null;
  phone: string | null;
  gstin: string | null;
  billingCity: string | null;
  billingStateCode: string;
  billingStateName: string;
  creditLimit: string;
  isActive: boolean;
}

export function CustomersPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('customers:manage');
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [gstin, setGstin] = useState('');
  const [billingCity, setBillingCity] = useState('');
  const [billingStateCode, setBillingStateCode] = useState('27');
  const [billingStateName, setBillingStateName] = useState('Maharashtra');
  const [creditLimit, setCreditLimit] = useState('0');

  const { data, isLoading } = useQuery({
    queryKey: ['customers', search, statusFilter],
    queryFn: async () => {
      const res = await api.get<{ items: Customer[] }>('/customers', {
        params: {
          search: search || undefined,
          isActive: statusFilter === 'all' ? undefined : statusFilter,
          limit: 50,
        },
      });
      return res.data;
    },
  });

  const openCreate = () => {
    setEditing(null);
    setErrorMsg(null);
    setCode('');
    setName('');
    setEmail('');
    setPhone('');
    setGstin('');
    setBillingCity('');
    setBillingStateCode('27');
    setBillingStateName('Maharashtra');
    setCreditLimit('0');
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setErrorMsg(null);
    setCode(c.code);
    setName(c.name);
    setEmail(c.email ?? '');
    setPhone(c.phone ?? '');
    setGstin(c.gstin ?? '');
    setBillingCity(c.billingCity ?? '');
    setBillingStateCode(c.billingStateCode);
    setBillingStateName(c.billingStateName);
    setCreditLimit(c.creditLimit);
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name,
        email: email || undefined,
        phone: phone || undefined,
        gstin: gstin || undefined,
        billingCity: billingCity || undefined,
        billingStateCode,
        billingStateName,
        creditLimit: Number(creditLimit || 0),
      };
      if (editing) {
        await api.patch(`/customers/${editing.id}`, payload);
      } else {
        await api.post('/customers', { ...payload, code });
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      setModalOpen(false);
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to save customer';
      setErrorMsg(Array.isArray(msg) ? msg[0] : msg);
    },
  });

  const toggleActive = useMutation({
    mutationFn: async (c: Customer) => {
      await api.patch(`/customers/${c.id}/${c.isActive ? 'deactivate' : 'activate'}`);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">Customers</h1>
          <p className="text-sm text-[#64748B]">
            Manage B2B buyers, GSTINs, billing states, and credit limits.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Add Customer
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, code, GSTIN..."
            className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E2E8F0] bg-[#F4F6FA] text-xs font-semibold uppercase text-[#64748B]">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">GSTIN / State</th>
              <th className="px-4 py-3">Credit Limit</th>
              <th className="px-4 py-3">Status</th>
              {canManage && <th className="px-4 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-[#64748B]">
                  Loading customers...
                </td>
              </tr>
            ) : (
              data?.items.map((c) => (
                <tr key={c.id} className="hover:bg-[#F4F6FA]/60">
                  <td className="px-4 py-3 font-mono text-xs">{c.code}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#172033]">{c.name}</p>
                    <p className="text-xs text-[#64748B]">{c.email || c.phone || '—'}</p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-mono text-[#172033]">{c.gstin || 'Unregistered'}</p>
                    <p className="text-[#64748B]">
                      {c.billingStateName} ({c.billingStateCode})
                    </p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">
                    ₹{Number(c.creditLimit).toLocaleString('en-IN')}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        c.isActive ? 'bg-green-50 text-[#16A36A]' : 'bg-red-50 text-[#DC2626]'
                      }`}
                    >
                      {c.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  {canManage && (
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        className="rounded border border-[#E2E8F0] px-2.5 py-1 text-xs"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleActive.mutate(c)}
                        className="rounded border border-[#E2E8F0] px-2.5 py-1 text-xs"
                      >
                        {c.isActive ? 'Deactivate' : 'Activate'}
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
          <div className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 mb-4">
              <h3 className="text-base font-semibold text-[#172033]">
                {editing ? 'Edit Customer' : 'Add Customer'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-[#64748B]">
                <X className="h-4 w-4" />
              </button>
            </div>
            {errorMsg && (
              <div className="mb-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
                {errorMsg}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 text-sm">
              {!editing && (
                <div>
                  <label className="block text-xs font-medium mb-1">Code</label>
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="CUST-001"
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
                  />
                </div>
              )}
              <div className={editing ? 'col-span-2' : ''}>
                <label className="block text-xs font-medium mb-1">Customer Name</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Email</label>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Phone</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">GSTIN</label>
                <input
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Credit Limit (₹)</label>
                <input
                  type="number"
                  value={creditLimit}
                  onChange={(e) => setCreditLimit(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">State Code (e.g., 27)</label>
                <input
                  value={billingStateCode}
                  onChange={(e) => setBillingStateCode(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">State Name</label>
                <input
                  value={billingStateName}
                  onChange={(e) => setBillingStateName(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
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
                Save Customer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
