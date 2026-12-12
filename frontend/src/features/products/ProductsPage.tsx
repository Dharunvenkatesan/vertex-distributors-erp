import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/features/auth/AuthContext';
import { api } from '@/services/api';

interface Product {
  id: string;
  sku: string;
  name: string;
  hsnCode: string | null;
  costPrice: string;
  sellingPrice: string;
  reorderLevel: number;
  isActive: boolean;
  category: { id: string; name: string };
  unit: { id: string; name: string; symbol: string };
  taxRate: { id: string; name: string; ratePercent: string };
}

export function ProductsPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('products:manage');
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [hsnCode, setHsnCode] = useState('');
  const [formCategoryId, setFormCategoryId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [taxRateId, setTaxRateId] = useState('');
  const [costPrice, setCostPrice] = useState('0');
  const [sellingPrice, setSellingPrice] = useState('0');
  const [reorderLevel, setReorderLevel] = useState('10');

  const { data: products, isLoading } = useQuery({
    queryKey: ['products', search, categoryId],
    queryFn: async () =>
      (
        await api.get<{ items: Product[] }>('/products', {
          params: {
            search: search || undefined,
            categoryId: categoryId || undefined,
            limit: 50,
          },
        })
      ).data,
  });

  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await api.get<Array<{ id: string; name: string }>>('/categories')).data,
  });

  const { data: units } = useQuery({
    queryKey: ['units'],
    queryFn: async () =>
      (await api.get<Array<{ id: string; name: string; symbol: string }>>('/categories/units')).data,
  });

  const { data: taxRates } = useQuery({
    queryKey: ['tax-rates'],
    queryFn: async () =>
      (await api.get<Array<{ id: string; name: string; ratePercent: string }>>('/settings/tax-rates?activeOnly=true')).data,
  });

  const openCreate = () => {
    setEditing(null);
    setSku('');
    setName('');
    setHsnCode('');
    setFormCategoryId(categories?.[0]?.id ?? '');
    setUnitId(units?.[0]?.id ?? '');
    setTaxRateId(taxRates?.[0]?.id ?? '');
    setCostPrice('0');
    setSellingPrice('0');
    setReorderLevel('10');
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setSku(p.sku);
    setName(p.name);
    setHsnCode(p.hsnCode ?? '');
    setFormCategoryId(p.category.id);
    setUnitId(p.unit.id);
    setTaxRateId(p.taxRate.id);
    setCostPrice(p.costPrice);
    setSellingPrice(p.sellingPrice);
    setReorderLevel(String(p.reorderLevel));
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name,
        hsnCode: hsnCode || undefined,
        categoryId: formCategoryId,
        unitId,
        taxRateId,
        costPrice: Number(costPrice),
        sellingPrice: Number(sellingPrice),
        reorderLevel: Number(reorderLevel),
      };
      if (editing) {
        await api.patch(`/products/${editing.id}`, payload);
      } else {
        await api.post('/products', { ...payload, sku });
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      setModalOpen(false);
    },
  });

  const toggleActive = useMutation({
    mutationFn: async (p: Product) => {
      await api.patch(`/products/${p.id}/${p.isActive ? 'deactivate' : 'activate'}`);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['products'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">Products & Catalog</h1>
          <p className="text-sm text-[#64748B]">
            Manage SKUs, HSN codes, GST slabs, and pricing in INR (₹).
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white"
          >
            <Plus className="h-4 w-4" />
            Add Product
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by SKU, name, or HSN..."
            className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
        >
          <option value="">All Categories</option>
          {categories?.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E2E8F0] bg-[#F4F6FA] text-xs font-semibold uppercase text-[#64748B]">
            <tr>
              <th className="px-4 py-3">SKU</th>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Category / Unit</th>
              <th className="px-4 py-3">GST</th>
              <th className="px-4 py-3">Selling Price</th>
              <th className="px-4 py-3">Status</th>
              {canManage && <th className="px-4 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-[#64748B]">
                  Loading products...
                </td>
              </tr>
            ) : (
              products?.items.map((p) => (
                <tr key={p.id} className="hover:bg-[#F4F6FA]/60">
                  <td className="px-4 py-3 font-mono text-xs">{p.sku}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#172033]">{p.name}</p>
                    <p className="text-xs text-[#64748B]">HSN: {p.hsnCode || '—'}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#64748B]">
                    {p.category.name} ({p.unit.symbol})
                  </td>
                  <td className="px-4 py-3 text-xs">{p.taxRate.name}</td>
                  <td className="px-4 py-3 font-mono text-xs">
                    ₹{Number(p.sellingPrice).toLocaleString('en-IN')}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        p.isActive ? 'bg-green-50 text-[#16A36A]' : 'bg-red-50 text-[#DC2626]'
                      }`}
                    >
                      {p.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  {canManage && (
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="rounded border border-[#E2E8F0] px-2.5 py-1 text-xs"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleActive.mutate(p)}
                        className="rounded border border-[#E2E8F0] px-2.5 py-1 text-xs"
                      >
                        {p.isActive ? 'Deactivate' : 'Activate'}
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
          <div className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-lg space-y-3">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-semibold text-[#172033]">
                {editing ? 'Edit Product' : 'Add Product'}
              </h3>
              <button onClick={() => setModalOpen(false)}>
                <X className="h-4 w-4 text-[#64748B]" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              {!editing && (
                <div>
                  <label className="block text-xs font-medium mb-1">SKU</label>
                  <input
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="SKU-1001"
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
                  />
                </div>
              )}
              <div className={editing ? 'col-span-2' : ''}>
                <label className="block text-xs font-medium mb-1">Product Name</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">HSN Code</label>
                <input
                  value={hsnCode}
                  onChange={(e) => setHsnCode(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Category</label>
                <select
                  value={formCategoryId}
                  onChange={(e) => setFormCategoryId(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 bg-white"
                >
                  {categories?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Unit</label>
                <select
                  value={unitId}
                  onChange={(e) => setUnitId(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 bg-white"
                >
                  {units?.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.symbol})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">GST Rate</label>
                <select
                  value={taxRateId}
                  onChange={(e) => setTaxRateId(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 bg-white"
                >
                  {taxRates?.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Cost Price (₹)</label>
                <input
                  type="number"
                  value={costPrice}
                  onChange={(e) => setCostPrice(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Selling Price (₹)</label>
                <input
                  type="number"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
                />
              </div>
            </div>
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
                Save Product
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
