import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/features/auth/AuthContext';
import { api } from '@/services/api';

interface Supplier {
  id: string;
  code: string;
  name: string;
  contactPerson: string | null;
  email: string | null;
  phone: string | null;
  gstin: string | null;
  city: string | null;
  isActive: boolean;
}

export function SuppliersPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('suppliers:manage');
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [gstin, setGstin] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['suppliers', search],
    queryFn: async () =>
      (await api.get<{ items: Supplier[] }>('/suppliers', { params: { search: search || undefined, limit: 50 } })).data,
  });

  const openCreate = () => {
    setEditing(null);
    setCode('');
    setName('');
    setContactPerson('');
    setEmail('');
    setPhone('');
    setGstin('');
    setModalOpen(true);
  };

  const openEdit = (s: Supplier) => {
    setEditing(s);
    setCode(s.code);
    setName(s.name);
    setContactPerson(s.contactPerson ?? '');
    setEmail(s.email ?? '');
    setPhone(s.phone ?? '');
    setGstin(s.gstin ?? '');
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name,
        contactPerson: contactPerson || undefined,
        email: email || undefined,
        phone: phone || undefined,
        gstin: gstin || undefined,
      };
      if (editing) {
        await api.patch(`/suppliers/${editing.id}`, payload);
      } else {
        await api.post('/suppliers', { ...payload, code });
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      setModalOpen(false);
    },
  });

  const toggleActive = useMutation({
    mutationFn: async (s: Supplier) => {
      await api.patch(`/suppliers/${s.id}/${s.isActive ? 'deactivate' : 'activate'}`);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['suppliers'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">Suppliers</h1>
          <p className="text-sm text-[#64748B]">Manage vendors and procurement partners.</p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white"
          >
            <Plus className="h-4 w-4" />
            Add Supplier
          </button>
        )}
      </div>

      <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search suppliers..."
            className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-9 pr-3 text-sm"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E2E8F0] bg-[#F4F6FA] text-xs font-semibold uppercase text-[#64748B]">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Supplier</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">GSTIN</th>
              <th className="px-4 py-3">Status</th>
              {canManage && <th className="px-4 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-[#64748B]">
                  Loading suppliers...
                </td>
              </tr>
            ) : (
              data?.items.map((s) => (
                <tr key={s.id} className="hover:bg-[#F4F6FA]/60">
                  <td className="px-4 py-3 font-mono text-xs">{s.code}</td>
                  <td className="px-4 py-3 font-medium text-[#172033]">{s.name}</td>
                  <td className="px-4 py-3 text-xs text-[#64748B]">
                    {s.contactPerson || '—'} • {s.phone || s.email || '—'}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{s.gstin || '—'}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        s.isActive ? 'bg-green-50 text-[#16A36A]' : 'bg-red-50 text-[#DC2626]'
                      }`}
                    >
                      {s.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  {canManage && (
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        className="rounded border border-[#E2E8F0] px-2.5 py-1 text-xs"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleActive.mutate(s)}
                        className="rounded border border-[#E2E8F0] px-2.5 py-1 text-xs"
                      >
                        {s.isActive ? 'Deactivate' : 'Activate'}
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
                {editing ? 'Edit Supplier' : 'Add Supplier'}
              </h3>
              <button onClick={() => setModalOpen(false)}>
                <X className="h-4 w-4 text-[#64748B]" />
              </button>
            </div>
            {!editing && (
              <input
                placeholder="Supplier Code (SUP-001)"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            )}
            <input
              placeholder="Supplier Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
            />
            <input
              placeholder="Contact Person"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
            />
            <input
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
            />
            <input
              placeholder="Phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
            />
            <input
              placeholder="GSTIN"
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono"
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
                Save Supplier
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
