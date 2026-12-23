import { describe, expect, it } from 'vitest';
import {
  BOOTSTRAP_STAFF_EMAIL,
  BOOTSTRAP_STAFF_ROLE,
  bootstrapStaffProfile,
  bootstrapStaffPromotion,
  isBootstrapStaffEmail
} from './staffAccess.js';

describe('bootstrap staff access helpers', () => {
  it('matches only the configured bootstrap admin email', () => {
    expect(isBootstrapStaffEmail('admin@haulwayunion.org')).toBe(true);
    expect(isBootstrapStaffEmail('  ADMIN@HAULWAYUNION.ORG ')).toBe(true);
    expect(isBootstrapStaffEmail('staff@haulwayunion.org')).toBe(false);
    expect(isBootstrapStaffEmail('admin@haulwayunion.org.attacker.test')).toBe(false);
    expect(isBootstrapStaffEmail('')).toBe(false);
    expect(isBootstrapStaffEmail(null)).toBe(false);
  });

  it('builds a strict staff profile for the bootstrap email', () => {
    const profile = bootstrapStaffProfile({
      uid: 'admin-1',
      email: 'ADMIN@HAULWAYUNION.ORG',
      name: '  Union Admin  ',
      createdAt: '2026-12-24T00:00:00.000Z'
    });
    expect(profile).toEqual({
      uid: 'admin-1',
      email: BOOTSTRAP_STAFF_EMAIL,
      name: 'Union Admin',
      role: 'staff',
      memberId: 'admin-1',
      memberStatus: 'active',
      tier: 'independent',
      staffRole: BOOTSTRAP_STAFF_ROLE,
      createdAt: '2026-12-24T00:00:00.000Z'
    });
  });

  it('falls back to a bounded display name and clips long names', () => {
    expect(bootstrapStaffProfile({
      uid: 'admin-2',
      email: BOOTSTRAP_STAFF_EMAIL,
      name: '  '
    }).name).toBe('Union Administrator');
    expect(bootstrapStaffProfile({
      uid: 'admin-3',
      email: BOOTSTRAP_STAFF_EMAIL,
      name: 'A'.repeat(200)
    }).name).toHaveLength(120);
  });

  it('returns only the fields needed to promote an existing profile', () => {
    expect(bootstrapStaffPromotion()).toEqual({
      role: 'staff',
      memberStatus: 'active',
      staffRole: BOOTSTRAP_STAFF_ROLE
    });
  });
});
