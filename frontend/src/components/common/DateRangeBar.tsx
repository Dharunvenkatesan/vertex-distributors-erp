export type DatePreset = 'all' | 'today' | 'week' | 'month' | 'fy' | 'custom';

export function DateRangeBar({
  preset,
  fromDate,
  toDate,
  onPresetChange,
  onFromChange,
  onToChange,
}: {
  preset: DatePreset;
  fromDate: string;
  toDate: string;
  onPresetChange: (p: DatePreset) => void;
  onFromChange: (v: string) => void;
  onToChange: (v: string) => void;
}) {
  const presets: Array<{ value: DatePreset; label: string }> = [
    { value: 'all', label: 'All Time' },
    { value: 'today', label: 'Today' },
    { value: 'week', label: 'This Week' },
    { value: 'month', label: 'This Month' },
    { value: 'fy', label: 'Financial Year' },
    { value: 'custom', label: 'Custom' },
  ];

  return (
    <div className="flex flex-wrap items-center gap-2">
      {presets.map((p) => (
        <button
          key={p.value}
          type="button"
          onClick={() => onPresetChange(p.value)}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium border ${
            preset === p.value
              ? 'border-[#2563EB] bg-[#2563EB] text-white'
              : 'border-[#E2E8F0] bg-white text-[#172033] hover:bg-[#F4F6FA]'
          }`}
        >
          {p.label}
        </button>
      ))}
      {preset === 'custom' && (
        <div className="flex items-center gap-2 text-xs">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => onFromChange(e.target.value)}
            className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5"
          />
          <span className="text-[#64748B]">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => onToChange(e.target.value)}
            className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5"
          />
        </div>
      )}
    </div>
  );
}
