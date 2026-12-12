export type DatePreset = 'all' | 'today' | 'week' | 'month' | 'fy' | 'custom';

export interface ResolvedDateRange {
  from?: Date;
  to?: Date;
}

export function resolveDateRange(
  preset: DatePreset = 'all',
  fromDate?: string,
  toDate?: string,
  now: Date = new Date(),
): ResolvedDateRange {
  if (preset === 'all' && !fromDate && !toDate) {
    return {};
  }

  if (preset === 'custom' || (!preset && (fromDate || toDate))) {
    return {
      from: fromDate ? new Date(`${fromDate}T00:00:00.000Z`) : undefined,
      to: toDate ? new Date(`${toDate}T23:59:59.999Z`) : undefined,
    };
  }

  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();

  if (preset === 'today') {
    return {
      from: new Date(Date.UTC(y, m, d, 0, 0, 0, 0)),
      to: new Date(Date.UTC(y, m, d, 23, 59, 59, 999)),
    };
  }

  if (preset === 'week') {
    const dayOfWeek = now.getUTCDay(); // 0 = Sun
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const monday = new Date(Date.UTC(y, m, d - diffToMonday, 0, 0, 0, 0));
    const sunday = new Date(Date.UTC(y, m, d - diffToMonday + 6, 23, 59, 59, 999));
    return { from: monday, to: sunday };
  }

  if (preset === 'month') {
    return {
      from: new Date(Date.UTC(y, m, 1, 0, 0, 0, 0)),
      to: new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999)),
    };
  }

  if (preset === 'fy') {
    // Indian Financial Year: April 1 to March 31
    const fyStartYear = m >= 3 ? y : y - 1;
    return {
      from: new Date(Date.UTC(fyStartYear, 3, 1, 0, 0, 0, 0)),
      to: new Date(Date.UTC(fyStartYear + 1, 2, 31, 23, 59, 59, 999)),
    };
  }

  return {};
}

export function toPrismaDateFilter(range: ResolvedDateRange) {
  if (!range.from && !range.to) return undefined;
  return {
    ...(range.from ? { gte: range.from } : {}),
    ...(range.to ? { lte: range.to } : {}),
  };
}
