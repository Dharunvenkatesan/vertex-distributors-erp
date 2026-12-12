import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/services/api';

interface AuditLogEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  beforeData: unknown;
  afterData: unknown;
  createdAt: string;
  user: {
    email: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  } | null;
}

export function AuditLogsPage() {
  const [entityType, setEntityType] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['audit-logs', entityType],
    queryFn: async () => {
      const res = await api.get<{ items: AuditLogEntry[] }>('/audit-logs', {
        params: { entityType: entityType || undefined, limit: 50 },
      });
      return res.data;
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">Audit Logs</h1>
          <p className="text-sm text-[#64748B]">
            Immutable trail of administrative and business actions.
          </p>
        </div>

        <select
          value={entityType}
          onChange={(e) => setEntityType(e.target.value)}
          className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#172033]"
        >
          <option value="">All Entities</option>
          <option value="User">User</option>
          <option value="Role">Role</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E2E8F0] bg-[#F4F6FA] text-xs font-semibold uppercase text-[#64748B]">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Entity</th>
              <th className="px-4 py-3">Changes (Before / After)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {isLoading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[#64748B]">
                  Loading audit logs...
                </td>
              </tr>
            ) : data?.items.length ? (
              data.items.map((log) => (
                <tr key={log.id} className="align-top hover:bg-[#F4F6FA]/60">
                  <td className="px-4 py-3 text-xs text-[#64748B] whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {log.user ? (
                      <>
                        <p className="font-medium text-[#172033]">
                          {log.user.firstName} {log.user.lastName}
                        </p>
                        <p className="text-[#64748B]">{log.user.email}</p>
                      </>
                    ) : (
                      <span className="text-[#64748B]">System</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-[#172033]">
                      {log.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#172033]">
                    {log.entityType}
                    <p className="font-mono text-[11px] text-[#64748B]">{log.entityId}</p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <pre className="max-w-md overflow-x-auto rounded bg-[#F4F6FA] p-2 text-[11px] text-[#172033]">
                      {JSON.stringify(
                        { before: log.beforeData ?? null, after: log.afterData ?? null },
                        null,
                        2,
                      )}
                    </pre>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[#64748B]">
                  No audit logs recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
