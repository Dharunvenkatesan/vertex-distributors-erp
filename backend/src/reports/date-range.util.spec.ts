import { describe, expect, it } from 'vitest';
import { resolveDateRange } from './date-range.util.js';

describe('resolveDateRange', () => {
  const refDate = new Date('2026-06-15T12:00:00.000Z'); // Monday, June 15, 2026

  it('resolves today boundaries in UTC', () => {
    const res = resolveDateRange('today', undefined, undefined, refDate);
    expect(res.from?.toISOString()).toBe('2026-06-15T00:00:00.000Z');
    expect(res.to?.toISOString()).toBe('2026-06-15T23:59:59.999Z');
  });

  it('resolves Indian Financial Year (April 1 to March 31)', () => {
    const resJune = resolveDateRange('fy', undefined, undefined, refDate);
    expect(resJune.from?.toISOString()).toBe('2026-04-01T00:00:00.000Z');
    expect(resJune.to?.toISOString()).toBe('2027-03-31T23:59:59.999Z');

    const janDate = new Date('2027-01-10T10:00:00.000Z');
    const resJan = resolveDateRange('fy', undefined, undefined, janDate);
    expect(resJan.from?.toISOString()).toBe('2026-04-01T00:00:00.000Z');
    expect(resJan.to?.toISOString()).toBe('2027-03-31T23:59:59.999Z');
  });
});
