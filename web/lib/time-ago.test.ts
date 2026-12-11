import { describe, expect, it } from 'vitest';
import { timeAgo } from './time-ago';

const NOW = Date.parse('2026-12-11T12:00:00Z');
const before = (ms: number) => new Date(NOW - ms).toISOString();

describe('timeAgo', () => {
  it('words the gap in the largest whole unit', () => {
    expect(timeAgo(before(20_000), NOW)).toBe('just now');
    expect(timeAgo(before(5 * 60_000), NOW)).toBe('5 min ago');
    expect(timeAgo(before(60 * 60_000), NOW)).toBe('1 hour ago');
    expect(timeAgo(before(3 * 86_400_000), NOW)).toBe('3 days ago');
    // A clock a little ahead of the server never shows a negative time.
    expect(timeAgo(before(-30_000), NOW)).toBe('just now');
  });
});
