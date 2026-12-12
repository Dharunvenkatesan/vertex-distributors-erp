import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '@/services/api';

interface CompanySettings {
  id: string;
  companyName: string;
  legalName: string | null;
  gstin: string | null;
  stateCode: string;
  stateName: string;
  currencyCode: string;
  currencySymbol: string;
  approvalUnitThreshold: number;
  invoicePrefix: string;
  financialYearLabel: string;
  resetTokenExpiryMinutes: number;
}

interface TaxRate {
  id: string;
  name: string;
  ratePercent: string;
  isActive: boolean;
}

export function SettingsPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Partial<CompanySettings>>({});
  const [newTaxName, setNewTaxName] = useState('');
  const [newTaxPercent, setNewTaxPercent] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => (await api.get<CompanySettings>('/settings')).data,
  });

  const { data: taxRates } = useQuery({
    queryKey: ['tax-rates'],
    queryFn: async () => (await api.get<TaxRate[]>('/settings/tax-rates')).data,
  });

  useEffect(() => {
    if (settings) setForm(settings);
  }, [settings]);

  const saveSettings = useMutation({
    mutationFn: async () => {
      await api.patch('/settings', {
        companyName: form.companyName,
        legalName: form.legalName ?? undefined,
        gstin: form.gstin ?? undefined,
        stateCode: form.stateCode,
        stateName: form.stateName,
        approvalUnitThreshold: Number(form.approvalUnitThreshold),
        invoicePrefix: form.invoicePrefix,
        financialYearLabel: form.financialYearLabel,
        resetTokenExpiryMinutes: Number(form.resetTokenExpiryMinutes),
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['settings'] });
      setFeedback('Company & GST settings saved.');
    },
  });

  const createTaxRate = useMutation({
    mutationFn: async () => {
      await api.post('/settings/tax-rates', {
        name: newTaxName,
        ratePercent: Number(newTaxPercent),
      });
    },
    onSuccess: async () => {
      setNewTaxName('');
      setNewTaxPercent('');
      await queryClient.invalidateQueries({ queryKey: ['tax-rates'] });
    },
  });

  const deleteTaxRate = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/settings/tax-rates/${id}`);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['tax-rates'] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[#172033]">Company & GST Settings</h1>
        <p className="text-sm text-[#64748B]">
          Configure Indian GST details, approval unit threshold, and invoice numbering.
        </p>
      </div>

      {feedback && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-2.5 text-sm text-[#16A36A]">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Main Settings */}
        <div className="lg:col-span-2 rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#172033]">Business & Approval Rules</h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
            <div>
              <label className="block text-xs font-medium text-[#172033] mb-1">Company Name</label>
              <input
                value={form.companyName ?? ''}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172033] mb-1">GSTIN</label>
              <input
                value={form.gstin ?? ''}
                onChange={(e) => setForm({ ...form, gstin: e.target.value })}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172033] mb-1">
                Home State Code (e.g., 27)
              </label>
              <input
                value={form.stateCode ?? ''}
                onChange={(e) => setForm({ ...form, stateCode: e.target.value })}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172033] mb-1">State Name</label>
              <input
                value={form.stateName ?? ''}
                onChange={(e) => setForm({ ...form, stateName: e.target.value })}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172033] mb-1">
                Manager Approval Unit Threshold
              </label>
              <input
                type="number"
                value={form.approvalUnitThreshold ?? 50}
                onChange={(e) =>
                  setForm({ ...form, approvalUnitThreshold: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172033] mb-1">
                Invoice Prefix & Financial Year
              </label>
              <div className="flex gap-2">
                <input
                  value={form.invoicePrefix ?? 'INV'}
                  onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value })}
                  className="w-1/2 rounded-lg border border-[#E2E8F0] px-3 py-2"
                />
                <input
                  value={form.financialYearLabel ?? '2026-27'}
                  onChange={(e) => setForm({ ...form, financialYearLabel: e.target.value })}
                  className="w-1/2 rounded-lg border border-[#E2E8F0] px-3 py-2"
                />
              </div>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => saveSettings.mutate()}
              disabled={saveSettings.isPending}
              className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              <Save className="h-4 w-4" />
              Save Settings
            </button>
          </div>
        </div>

        {/* GST Tax Rates */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#172033]">GST Tax Slabs</h2>
          <div className="space-y-2">
            {taxRates?.map((rate) => (
              <div
                key={rate.id}
                className="flex items-center justify-between rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
              >
                <div>
                  <p className="font-medium text-[#172033]">{rate.name}</p>
                  <p className="text-xs text-[#64748B]">{rate.ratePercent}%</p>
                </div>
                <button
                  type="button"
                  onClick={() => deleteTaxRate.mutate(rate.id)}
                  className="text-[#64748B] hover:text-[#DC2626]"
                  title="Delete unused tax rate"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="border-t border-[#E2E8F0] pt-4 space-y-2">
            <p className="text-xs font-medium text-[#172033]">Add GST Slab</p>
            <input
              placeholder="Name (e.g., GST 12%)"
              value={newTaxName}
              onChange={(e) => setNewTaxName(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-sm"
            />
            <div className="flex gap-2">
              <input
                type="number"
                placeholder="Rate %"
                value={newTaxPercent}
                onChange={(e) => setNewTaxPercent(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-sm"
              />
              <button
                type="button"
                onClick={() => createTaxRate.mutate()}
                className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
