import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save, Shield } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '@/services/api';

interface RoleData {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  userCount: number;
  permissions: string[];
}

interface PermissionItem {
  id: string;
  key: string;
  resource: string;
  action: string;
  description: string | null;
}

export function RolesPermissionsPage() {
  const queryClient = useQueryClient();
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [draftPermissions, setDraftPermissions] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const { data: roles } = useQuery({
    queryKey: ['roles'],
    queryFn: async () => (await api.get<RoleData[]>('/roles')).data,
  });

  const { data: permissions } = useQuery({
    queryKey: ['permissions'],
    queryFn: async () => (await api.get<PermissionItem[]>('/roles/permissions')).data,
  });

  useEffect(() => {
    if (roles?.length && !selectedRoleId) {
      setSelectedRoleId(roles[0].id);
      setDraftPermissions(roles[0].permissions);
    }
  }, [roles, selectedRoleId]);

  const activeRole = roles?.find((r) => r.id === selectedRoleId);

  const selectRole = (role: RoleData) => {
    setSelectedRoleId(role.id);
    setDraftPermissions(role.permissions);
    setFeedback(null);
  };

  const togglePermission = (key: string) => {
    setDraftPermissions((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      await api.patch(`/roles/${selectedRoleId}/permissions`, {
        permissionKeys: draftPermissions,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['roles'] });
      setFeedback({ type: 'success', text: 'Role permissions updated and logged to AuditLog.' });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to update permissions';
      setFeedback({ type: 'error', text: Array.isArray(msg) ? msg[0] : msg });
    },
  });

  const grouped = (permissions ?? []).reduce<Record<string, PermissionItem[]>>((acc, perm) => {
    acc[perm.resource] = acc[perm.resource] ?? [];
    acc[perm.resource].push(perm);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[#172033]">Roles & Permissions</h1>
        <p className="text-sm text-[#64748B]">
          Configure granular backend permissions for each employee role.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        {/* Role List */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 space-y-1">
          <p className="px-2 py-1 text-xs font-semibold uppercase text-[#64748B]">Roles</p>
          {roles?.map((role) => (
            <button
              key={role.id}
              type="button"
              onClick={() => selectRole(role)}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm ${
                role.id === selectedRoleId
                  ? 'bg-[#2563EB] text-white font-medium'
                  : 'text-[#172033] hover:bg-[#F4F6FA]'
              }`}
            >
              <span className="flex items-center gap-2">
                <Shield className="h-4 w-4" />
                {role.name}
              </span>
              <span className="text-xs opacity-80">{role.userCount}</span>
            </button>
          ))}
        </div>

        {/* Permission Matrix */}
        <div className="lg:col-span-3 rounded-xl border border-[#E2E8F0] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#172033]">
                {activeRole?.name ?? 'Select a role'} Permissions
              </h2>
              <p className="text-xs text-[#64748B]">
                {draftPermissions.length} permissions enabled
              </p>
            </div>
            <button
              type="button"
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending || !selectedRoleId}
              className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saveMutation.isPending ? 'Saving...' : 'Save Permissions'}
            </button>
          </div>

          {feedback && (
            <div
              className={`mb-4 rounded-lg border px-4 py-2.5 text-xs ${
                feedback.type === 'success'
                  ? 'border-green-200 bg-green-50 text-[#16A36A]'
                  : 'border-red-200 bg-red-50 text-[#DC2626]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {Object.entries(grouped).map(([resource, perms]) => (
              <div key={resource} className="rounded-lg border border-[#E2E8F0] p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-3">
                  {resource}
                </h3>
                <div className="space-y-2">
                  {perms.map((p) => (
                    <label
                      key={p.id}
                      className="flex items-start gap-2.5 text-sm cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={draftPermissions.includes(p.key)}
                        onChange={() => togglePermission(p.key)}
                        className="mt-1"
                      />
                      <div>
                        <p className="font-mono text-xs font-medium text-[#172033]">{p.key}</p>
                        {p.description && (
                          <p className="text-xs text-[#64748B]">{p.description}</p>
                        )}
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
