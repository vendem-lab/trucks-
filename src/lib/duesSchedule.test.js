import { describe, expect, it } from 'vitest';
import { TIERS } from '../config.js';
import {
  buildMonthlyDuesInvoice,
  duesPeriodAt,
  MONTHLY_DUES_BY_TIER
} from './duesSchedule.js';

describe('monthly dues schedule', () => {
  it('uses the same monthly prices as the membership tiers', () => {
    expect(MONTHLY_DUES_BY_TIER).toEqual(
      Object.fromEntries(TIERS.map((tier) => [tier.id, tier.price]))
    );
  });

  it('builds a stable invoice due on the 28th of its billing period', () => {
    const first = buildMonthlyDuesInvoice(
      'member-1',
      { memberNumber: 'HU-2026-0001', name: 'Kofi Mensah', tier: 'owner_operator' },
      '2027-01',
      '2027-01-01T00:00:00.000Z'
    );

    expect(first).toMatchObject({
      id: 'monthly-2027-01-member-1',
      reference: 'DUE-202701-HU-2026-0001',
      memberId: 'member-1',
      period: '2027-01',
      amount: 120,
      dueDate: '2027-01-28',
      status: 'due',
      paidAt: '',
      method: '',
      createdAt: '2027-01-01T00:00:00.000Z'
    });
    expect(buildMonthlyDuesInvoice(
      'member-1',
      { tier: 'owner_operator' },
      '2027-01',
      '2027-01-01T00:00:00.000Z'
    ).id).toBe(first.id);
  });

  it('accepts a selected due date for bulk manual invoices', () => {
    expect(buildMonthlyDuesInvoice(
      'member-2',
      { tier: 'independent' },
      '2027-01',
      '2027-01-01T00:00:00.000Z',
      '2027-01-15'
    ).dueDate).toBe('2027-01-15');
  });

  it('formats the scheduled date as a year-month period', () => {
    expect(duesPeriodAt(new Date(2027, 0, 1))).toBe('2027-01');
  });

  it('rejects unknown tiers and malformed periods', () => {
    expect(() => buildMonthlyDuesInvoice(
      'member-1',
      { tier: 'unknown' },
      '2027-01',
      '2027-01-01T00:00:00.000Z'
    )).toThrow('Unknown dues tier');
    expect(() => buildMonthlyDuesInvoice(
      'member-1',
      { tier: 'independent' },
      '2027-13',
      '2027-01-01T00:00:00.000Z'
    )).toThrow('Invalid dues period');
  });
});
