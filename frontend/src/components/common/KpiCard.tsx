export function KpiCard({
  label,
  value,
  subtext,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  subtext?: string;
  tone?: 'default' | 'primary' | 'success' | 'warning' | 'danger';
}) {
  const toneColor =
    tone === 'primary'
      ? 'text-[#2563EB]'
      : tone === 'success'
        ? 'text-[#16A36A]'
        : tone === 'warning'
          ? 'text-[#F59E0B]'
          : tone === 'danger'
            ? 'text-[#DC2626]'
            : 'text-[#172033]';

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
      <p className="text-xs font-medium text-[#64748B]">{label}</p>
      <p className={`mt-1.5 text-2xl font-semibold ${toneColor}`}>{value}</p>
      {subtext && <p className="mt-1 text-xs text-[#64748B]">{subtext}</p>}
    </div>
  );
}
