import { useAuth } from '@/features/auth/AuthContext';

export function RoleDashboardPlaceholder({ title }: { title: string }) {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[#172033]">{title}</h1>
        <p className="text-sm text-[#64748B]">
          Welcome back, {user?.firstName} {user?.lastName} ({user?.roles.join(', ')}).
        </p>
      </div>

      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
        <h2 className="text-sm font-semibold text-[#172033] mb-2">
          Phase 5 Foundation Active
        </h2>
        <p className="text-sm text-[#64748B] mb-4">
          Your shared enterprise navigation shell and permission-based access control are active.
          Full role KPIs and charts will be connected in Phase 10 after business modules are built.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {user?.permissions.map((perm) => (
            <span
              key={perm}
              className="rounded border border-[#E2E8F0] bg-[#F4F6FA] px-2 py-0.5 font-mono text-xs text-[#172033]"
            >
              {perm}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
