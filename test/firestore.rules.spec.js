import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} from '@firebase/rules-unit-testing';

let testEnv;

const projectId = 'haulway-rules-test';
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const authenticatedDb = (uid, claims = { emailMfa: true }) =>
  testEnv.authenticatedContext(uid, claims).firestore();

const fleetRecord = (photo = 'data:image/jpeg;base64,abc') => ({
  memberId: 'member-1',
  displayName: 'Test Member',
  vehicleType: 'Dry van',
  region: 'Greater Accra',
  city: 'Accra',
  tier: 'independent',
  joinedAt: '2026-01-01',
  photo,
  active: true,
  updatedAt: '2026-11-25T00:00:00.000Z'
});

const pendingProfileRecord = (uid, overrides = {}) => ({
  uid,
  email: `${uid}@example.com`,
  name: 'Applicant One',
  role: 'member',
  memberId: uid,
  memberStatus: 'pending',
  tier: 'independent',
  createdAt: '2026-12-01T00:00:00.000Z',
  ...overrides
});

const applicationRecord = (uid, overrides = {}) => ({
  uid,
  email: `${uid}@example.com`,
  name: 'Applicant One',
  phone: '+233 24 000 0000',
  tier: 'independent',
  region: 'Greater Accra',
  city: 'Accra',
  vehicleType: 'Dry van',
  vehiclePlate: 'GT 4821-24',
  licenseNumber: 'DL-448201',
  emergencyName: 'Efua Mensah',
  emergencyPhone: '+233 24 000 0001',
  notes: '',
  status: 'pending',
  memberNumber: 'HU-APPLICAN',
  joinedAt: '2026-12-01',
  createdAt: '2026-12-01T00:00:00.000Z',
  ...overrides
});

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: { rules }
  });

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const { setDoc, doc } = await import('firebase/firestore');
    await setDoc(doc(db, 'members/member-1'), {
      uid: 'member-1',
      status: 'active',
      publicProfile: true,
      fleetPhoto: ''
    });
    await setDoc(doc(db, 'members/pending-1'), {
      uid: 'pending-1',
      status: 'pending',
      publicProfile: true,
      fleetPhoto: ''
    });
    await setDoc(doc(db, 'members/other-1'), {
      uid: 'other-1',
      status: 'active',
      publicProfile: true,
      fleetPhoto: ''
    });
    await setDoc(doc(db, 'users/staff-1'), { role: 'staff' });
    await setDoc(doc(db, 'users/member-1'), { role: 'member' });
    await setDoc(doc(db, 'users/other-1'), { role: 'member' });
    await setDoc(doc(db, 'loads/load-claimed'), {
      reference: 'LD-2026-CLAIM01',
      status: 'filled',
      filledById: 'member-1',
      filledBy: 'Test Member'
    });
    await setDoc(doc(db, 'loads/load-other'), {
      reference: 'LD-2026-OTHER02',
      status: 'filled',
      filledById: 'other-1',
      filledBy: 'Other Member'
    });
    await setDoc(doc(db, 'loads/load-open'), {
      reference: 'LD-2026-OPEN003',
      status: 'open',
      filledById: '',
      filledBy: ''
    });
    await setDoc(doc(db, 'loads/race-load'), {
      reference: 'LD-2026-RACE007',
      status: 'open',
      filledById: '',
      filledBy: ''
    });
    await setDoc(doc(db, 'loadContacts/load-claimed'), {
      loadId: 'load-claimed',
      contactName: 'Test Shipper',
      contactPhone: '0240000000',
      contactEmail: 'shipper@example.com'
    });
    await setDoc(doc(db, 'loadContacts/load-other'), {
      loadId: 'load-other',
      contactName: 'Other Shipper',
      contactPhone: '0240000001',
      contactEmail: 'other@example.com'
    });
    await setDoc(doc(db, 'loadContacts/load-1'), {
      loadId: 'load-1',
      contactName: 'Unclaimed Shipper',
      contactPhone: '0240000002',
      contactEmail: 'unclaimed@example.com'
    });
    for (const [id, reference, status] of [
      ['confirm-valid', 'LD-2026-VALID001', 'delivered'],
      ['confirm-duplicate', 'LD-2026-DUPE0002', 'delivered'],
      ['confirm-race', 'LD-2026-RACE0003', 'delivered'],
      ['confirm-notdelivered', 'LD-2026-FILL0004', 'filled'],
      ['confirm-wrongemail', 'LD-2026-WRONG005', 'delivered'],
      ['confirm-wrongref', 'LD-2026-WRONG006', 'delivered']
    ]) {
      await setDoc(doc(db, `loads/${id}`), {
        reference,
        status,
        filledById: 'other-1',
        filledBy: 'Other Member'
      });
      await setDoc(doc(db, `loadContacts/${id}`), {
        loadId: id,
        contactName: 'Confirm Shipper',
        contactPhone: '0240000003',
        contactEmail: 'shipper@example.com'
      });
    }
    await setDoc(doc(db, 'dues/member-dues'), {
      reference: 'DUE-MEMBER-1',
      memberId: 'member-1',
      memberName: 'Test Member',
      period: '2026-01',
      amount: 120,
      dueDate: '2026-01-31',
      status: 'due',
      paidAt: '',
      method: '',
      note: ''
    });
    await setDoc(doc(db, 'dues/other-dues'), {
      reference: 'DUE-OTHER-1',
      memberId: 'other-1',
      memberName: 'Other Member',
      period: '2026-01',
      amount: 120,
      dueDate: '2026-01-31',
      status: 'due',
      paidAt: '',
      method: '',
      note: ''
    });
    await setDoc(doc(db, 'dues/staff-dues'), {
      reference: 'DUE-STAFF-1',
      memberId: 'member-1',
      memberName: 'Test Member',
      period: '2026-02',
      amount: 120,
      dueDate: '2026-02-28',
      status: 'due',
      paidAt: '',
      method: '',
      note: ''
    });
    await setDoc(doc(db, 'applications/victim-1'), applicationRecord('victim-1'));
  });
});

afterAll(async () => {
  if (testEnv) await testEnv.cleanup();
});

describe('public fleet photo rules', () => {
  it('allows an active member to publish a sanitized JPEG', async () => {
    const db = authenticatedDb('member-1');
    const { setDoc, doc } = await import('firebase/firestore');
    await assertSucceeds(setDoc(doc(db, 'fleet/member-1'), fleetRecord()));
  });

  it('rejects PNG, WebP, SVG payloads and HTML disguised as images', async () => {
    const db = authenticatedDb('member-1');
    const { setDoc, doc } = await import('firebase/firestore');
    await assertFails(setDoc(doc(db, 'fleet/member-1'), fleetRecord('data:image/png;base64,abc')));
    await assertFails(setDoc(doc(db, 'fleet/member-1'), fleetRecord('data:image/webp;base64,abc')));
    await assertFails(setDoc(doc(db, 'fleet/member-1'), fleetRecord('/fleet/../evil.svg')));
    await assertFails(setDoc(doc(db, 'fleet/member-1'), fleetRecord('data:text/html;base64,PHNjcmlwdD4=')));
  });

  it('rejects publication from a pending member', async () => {
    const db = authenticatedDb('pending-1');
    const { setDoc, doc } = await import('firebase/firestore');
    await assertFails(setDoc(doc(db, 'fleet/pending-1'), {
      ...fleetRecord(),
      memberId: 'pending-1'
    }));
  });

  it('allows staff to remove a suspicious public photo', async () => {
    const db = authenticatedDb('staff-1');
    const { deleteDoc, doc } = await import('firebase/firestore');
    await assertSucceeds(deleteDoc(doc(db, 'fleet/member-1')));
  });
});

describe('private member photo cache', () => {
  it('allows only a JPEG or an empty fleetPhoto value', async () => {
    const db = authenticatedDb('member-1');
    const { updateDoc, doc } = await import('firebase/firestore');
    await assertSucceeds(updateDoc(doc(db, 'members/member-1'), {
      fleetPhoto: 'data:image/jpeg;base64,abc',
      updatedAt: '2026-11-25T00:01:00.000Z'
    }));
    await assertFails(updateDoc(doc(db, 'members/member-1'), {
      fleetPhoto: 'data:image/png;base64,abc',
      updatedAt: '2026-11-25T00:02:00.000Z'
    }));
  });
});

describe('private shipper contact rules', () => {
  it('allows staff and the active member who claimed the load to read its contact', async () => {
    const { getDoc, doc } = await import('firebase/firestore');
    const staffDb = authenticatedDb('staff-1');
    const memberDb = authenticatedDb('member-1');
    const otherDb = authenticatedDb('other-1');
    await assertSucceeds(getDoc(doc(staffDb, 'loadContacts/load-claimed')));
    await assertSucceeds(getDoc(doc(staffDb, 'loadContacts/load-other')));
    await assertSucceeds(getDoc(doc(memberDb, 'loadContacts/load-claimed')));
    await assertSucceeds(getDoc(doc(otherDb, 'loadContacts/load-other')));
  });

  it('rejects members reading contacts for loads they did not claim', async () => {
    const { getDoc, getDocs, collection, doc } = await import('firebase/firestore');
    const memberDb = authenticatedDb('member-1');
    await assertFails(getDoc(doc(memberDb, 'loadContacts/load-other')));
    await assertFails(getDoc(doc(memberDb, 'loadContacts/load-open')));
    await assertFails(getDoc(doc(memberDb, 'loadContacts/load-1')));
    await assertFails(getDoc(doc(authenticatedDb('other-1'), 'loadContacts/load-claimed')));
    await assertFails(getDocs(collection(memberDb, 'loadContacts')));
  });

  it('rejects unauthenticated and pending-member reads', async () => {
    const { getDoc, doc } = await import('firebase/firestore');
    await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), 'loadContacts/load-claimed')));
    const pendingDb = authenticatedDb('pending-1');
    await assertFails(getDoc(doc(pendingDb, 'loadContacts/load-claimed')));
  });

  it('allows only staff to change shipper contacts', async () => {
    const { setDoc, doc } = await import('firebase/firestore');
    const staffDb = authenticatedDb('staff-1');
    const memberDb = authenticatedDb('member-1');
    await assertSucceeds(setDoc(doc(staffDb, 'loadContacts/load-2'), {
      loadId: 'load-2',
      contactName: 'Staff Shipper',
      contactPhone: '0240000001',
      contactEmail: 'staff-shipper@example.com'
    }));
    await assertFails(setDoc(doc(memberDb, 'loadContacts/load-2'), {
      loadId: 'load-2',
      contactName: 'Member Shipper',
      contactPhone: '0240000002',
      contactEmail: 'member-shipper@example.com'
    }));
  });

  it('rejects reads by an authenticated user without the MFA claim', async () => {
    const { getDoc, doc } = await import('firebase/firestore');
    const db = authenticatedDb('member-1', {});
    await assertFails(getDoc(doc(db, 'users/member-1')));
    await assertFails(getDoc(doc(db, 'loadContacts/load-claimed')));
  });

  it('allows verified-email staff and active members into their permitted areas', async () => {
    const { getDoc, doc } = await import('firebase/firestore');
    const staffDb = authenticatedDb('staff-1', { email_verified: true });
    await assertSucceeds(getDoc(doc(staffDb, 'users/member-1')));
    await assertSucceeds(getDoc(doc(staffDb, 'loadContacts/load-claimed')));

    const memberDb = authenticatedDb('member-1', { email_verified: true });
    await assertSucceeds(getDoc(doc(memberDb, 'users/member-1')));
    await assertSucceeds(getDoc(doc(memberDb, 'members/member-1')));
  });

  it('keeps unverified tokens and pending accounts restricted', async () => {
    const { getDoc, doc } = await import('firebase/firestore');
    for (const uid of ['member-1', 'staff-1']) {
      const db = authenticatedDb(uid, { email_verified: false });
      await assertFails(getDoc(doc(db, 'users/member-1')));
      await assertFails(getDoc(doc(db, 'loadContacts/load-claimed')));
    }
    const pendingDb = authenticatedDb('pending-1', { email_verified: true });
    await assertFails(getDoc(doc(pendingDb, 'loadContacts/load-claimed')));
  });

  it('keeps MFA challenge records inaccessible to clients', async () => {
    const { getDoc, setDoc, doc } = await import('firebase/firestore');
    const db = authenticatedDb('member-1');
    await assertFails(getDoc(doc(db, 'emailMfaChallenges/member-1')));
    await assertFails(setDoc(doc(db, 'emailMfaChallenges/member-1'), { code: '123456' }));
  });
});

describe('delivery confirmation rules', () => {
  const confirmation = (loadId, reference, overrides = {}) => ({
    loadId,
    loadReference: reference,
    outcome: 'delivered',
    note: 'Arrived on time and signed for.',
    contactEmail: 'shipper@example.com',
    status: 'pending',
    createdAt: '2026-01-15T10:00:00.000Z',
    ...overrides
  });

  it('accepts one anonymous confirmation with the matching reference and email', async () => {
    const { setDoc, doc } = await import('firebase/firestore');
    const anonDb = testEnv.unauthenticatedContext().firestore();
    await assertSucceeds(setDoc(
      doc(anonDb, 'deliveryConfirmations/confirm-valid'),
      confirmation('confirm-valid', 'LD-2026-VALID001')
    ));
  });

  it('rejects a second confirmation for the same load', async () => {
    const { setDoc, doc } = await import('firebase/firestore');
    const anonDb = testEnv.unauthenticatedContext().firestore();
    await assertSucceeds(setDoc(
      doc(anonDb, 'deliveryConfirmations/confirm-duplicate'),
      confirmation('confirm-duplicate', 'LD-2026-DUPE0002')
    ));
    await assertFails(setDoc(
      doc(anonDb, 'deliveryConfirmations/confirm-duplicate'),
      confirmation('confirm-duplicate', 'LD-2026-DUPE0002', { outcome: 'problem' })
    ));
  });

  it('allows only one of two concurrent confirmations for the same load', async () => {
    const { setDoc, doc } = await import('firebase/firestore');
    const anonDb = testEnv.unauthenticatedContext().firestore();
    const ref = doc(anonDb, 'deliveryConfirmations/confirm-race');
    const results = await Promise.allSettled([
      setDoc(ref, confirmation('confirm-race', 'LD-2026-RACE0003')),
      setDoc(ref, confirmation('confirm-race', 'LD-2026-RACE0003', { outcome: 'problem' }))
    ]);
    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');
    if (fulfilled.length !== 1 || rejected.length !== 1) {
      throw new Error(`Expected one confirmation to succeed, got ${fulfilled.length} successes.`);
    }
  });

  it('rejects wrong email, wrong reference, non-delivered loads, and mismatched document ids', async () => {
    const { setDoc, doc } = await import('firebase/firestore');
    const anonDb = testEnv.unauthenticatedContext().firestore();
    await assertFails(setDoc(
      doc(anonDb, 'deliveryConfirmations/confirm-wrongemail'),
      confirmation('confirm-wrongemail', 'LD-2026-WRONG005', { contactEmail: 'attacker@example.com' })
    ));
    await assertFails(setDoc(
      doc(anonDb, 'deliveryConfirmations/confirm-wrongref'),
      confirmation('confirm-wrongref', 'LD-2026-WRONG006', { loadReference: 'LD-2026-GUESSED' })
    ));
    await assertFails(setDoc(
      doc(anonDb, 'deliveryConfirmations/confirm-notdelivered'),
      confirmation('confirm-notdelivered', 'LD-2026-FILL0004')
    ));
    await assertFails(setDoc(
      doc(anonDb, 'deliveryConfirmations/confirm-wrong-id'),
      confirmation('confirm-valid', 'LD-2026-VALID001')
    ));
  });

  it('allows only staff to update or delete confirmations', async () => {
    const { updateDoc, deleteDoc, doc } = await import('firebase/firestore');
    const anonDb = testEnv.unauthenticatedContext().firestore();
    const memberDb = authenticatedDb('member-1');
    const staffDb = authenticatedDb('staff-1');
    await assertFails(updateDoc(doc(memberDb, 'deliveryConfirmations/confirm-valid'), { status: 'accepted' }));
    await assertFails(deleteDoc(doc(anonDb, 'deliveryConfirmations/confirm-valid')));
    await assertSucceeds(updateDoc(doc(staffDb, 'deliveryConfirmations/confirm-valid'), { status: 'accepted' }));
    await assertSucceeds(deleteDoc(doc(staffDb, 'deliveryConfirmations/confirm-valid')));
  });
});

describe('load claim concurrency rules', () => {
  it('allows only one of two concurrent claims on an open load', async () => {
    const { updateDoc, doc } = await import('firebase/firestore');
    const memberDb = authenticatedDb('member-1');
    const otherDb = authenticatedDb('other-1');
    const results = await Promise.allSettled([
      updateDoc(doc(memberDb, 'loads/race-load'), {
        status: 'filled',
        filledBy: 'Test Member',
        filledById: 'member-1',
        filledAt: '2026-01-15T10:00:00.000Z'
      }),
      updateDoc(doc(otherDb, 'loads/race-load'), {
        status: 'filled',
        filledBy: 'Other Member',
        filledById: 'other-1',
        filledAt: '2026-01-15T10:00:01.000Z'
      })
    ]);
    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');
    if (fulfilled.length !== 1 || rejected.length !== 1) {
      throw new Error(`Expected one claim to succeed, got ${fulfilled.length} successes.`);
    }
  });
});

describe('bootstrap staff access rules', () => {
  const bootstrapClaims = { email: 'admin@haulwayunion.org' };
  const bootstrapProfile = (uid, overrides = {}) => ({
    uid,
    email: 'admin@haulwayunion.org',
    name: 'Union Administrator',
    role: 'staff',
    memberId: uid,
    memberStatus: 'active',
    tier: 'independent',
    staffRole: 'Administrator',
    createdAt: '2026-12-24T00:00:00.000Z',
    ...overrides
  });

  it('lets the bootstrap admin create its own staff profile and use staff access without email MFA', async () => {
    const { setDoc, getDoc, doc } = await import('firebase/firestore');
    const db = authenticatedDb('admin-bootstrap-1', bootstrapClaims);
    await assertSucceeds(setDoc(
      doc(db, 'users/admin-bootstrap-1'),
      bootstrapProfile('admin-bootstrap-1')
    ));
    await assertSucceeds(getDoc(doc(db, 'users/member-1')));
    await assertSucceeds(getDoc(doc(db, 'applications/victim-1')));
  });

  it('accepts the bootstrap email case-insensitively without email MFA', async () => {
    const { setDoc, doc } = await import('firebase/firestore');
    const db = authenticatedDb('admin-case-1', {
      email: 'ADMIN@HAULWAYUNION.ORG'
    });
    await assertSucceeds(setDoc(
      doc(db, 'users/admin-case-1'),
      bootstrapProfile('admin-case-1')
    ));
  });

  it('promotes an existing non-staff profile for the bootstrap email', async () => {
    const { setDoc, getDoc, doc } = await import('firebase/firestore');
    const db = authenticatedDb('admin-promote-1', bootstrapClaims);
    await assertSucceeds(setDoc(
      doc(db, 'users/admin-promote-1'),
      pendingProfileRecord('admin-promote-1')
    ));
    await assertSucceeds(setDoc(
      doc(db, 'users/admin-promote-1'),
      { role: 'staff', memberStatus: 'active', staffRole: 'Administrator' },
      { merge: true }
    ));
    await assertSucceeds(getDoc(doc(db, 'users/member-1')));
  });

  it('allows an idempotent merge from a stale concurrent bootstrap read', async () => {
    const { setDoc, doc } = await import('firebase/firestore');
    const db = authenticatedDb('admin-race-1', bootstrapClaims);
    await assertSucceeds(setDoc(
      doc(db, 'users/admin-race-1'),
      bootstrapProfile('admin-race-1')
    ));
    await assertSucceeds(setDoc(
      doc(db, 'users/admin-race-1'),
      bootstrapProfile('admin-race-1', { createdAt: '2026-12-24T00:00:01.000Z' }),
      { merge: true }
    ));
  });

  it('requires a bootstrap staff profile before granting staff-only reads', async () => {
    const { setDoc, getDoc, doc } = await import('firebase/firestore');
    const db = authenticatedDb('admin-no-profile', { email: 'admin@haulwayunion.org' });
    await assertFails(getDoc(doc(db, 'loadContacts/load-claimed')));
    await assertSucceeds(setDoc(
      doc(db, 'users/admin-no-profile'),
      bootstrapProfile('admin-no-profile')
    ));
    await assertSucceeds(getDoc(doc(db, 'loadContacts/load-claimed')));
  });

  it('rejects whitespace-padded bootstrap email claims', async () => {
    const { setDoc, getDoc, doc } = await import('firebase/firestore');
    const db = authenticatedDb('admin-whitespace', {
      email: ' admin@haulwayunion.org '
    });
    await assertFails(setDoc(
      doc(db, 'users/admin-whitespace'),
      bootstrapProfile('admin-whitespace')
    ));
    await assertFails(getDoc(doc(db, 'users/member-1')));
  });

  it('rejects another email from creating or promoting to staff', async () => {
    const { setDoc, doc } = await import('firebase/firestore');
    const db = authenticatedDb('staff-email-denied', {
      emailMfa: true,
      email: 'staff@haulwayunion.org'
    });
    await assertFails(setDoc(
      doc(db, 'users/staff-email-denied'),
      bootstrapProfile('staff-email-denied', { email: 'staff@haulwayunion.org' })
    ));
    await assertSucceeds(setDoc(
      doc(db, 'users/staff-email-denied'),
      pendingProfileRecord('staff-email-denied')
    ));
    await assertFails(setDoc(
      doc(db, 'users/staff-email-denied'),
      { role: 'staff', memberStatus: 'active', staffRole: 'Administrator' },
      { merge: true }
    ));
  });

  it('rejects cross-user bootstrap writes and invalid staff profiles', async () => {
    const { setDoc, updateDoc, doc } = await import('firebase/firestore');
    const db = authenticatedDb('admin-cross-1', bootstrapClaims);
    await assertFails(setDoc(
      doc(db, 'users/admin-cross-victim'),
      bootstrapProfile('admin-cross-victim')
    ));
    await assertFails(updateDoc(doc(db, 'users/member-1'), {
      role: 'staff',
      memberStatus: 'active',
      staffRole: 'Administrator'
    }));
    await assertFails(setDoc(
      doc(db, 'users/admin-bad-email'),
      bootstrapProfile('admin-bad-email', { email: 'other@example.com' })
    ));
    await assertFails(setDoc(
      doc(db, 'users/admin-bad-extra'),
      bootstrapProfile('admin-bad-extra', { isAdmin: true })
    ));
    await assertFails(setDoc(
      doc(db, 'users/admin-bad-status'),
      bootstrapProfile('admin-bad-status', { memberStatus: 'pending' })
    ));
  });
});

describe('membership application rules', () => {
  it('allows a verified-email applicant to create their own pending profile and application', async () => {
    const { setDoc, getDoc, doc } = await import('firebase/firestore');
    const db = authenticatedDb('applicant-1', { email_verified: true });
    await assertSucceeds(setDoc(
      doc(db, 'users/applicant-1'),
      pendingProfileRecord('applicant-1')
    ));
    await assertSucceeds(getDoc(doc(db, 'users/applicant-1')));
    await assertSucceeds(setDoc(
      doc(db, 'applications/applicant-1'),
      applicationRecord('applicant-1')
    ));
    await assertSucceeds(setDoc(
      doc(db, 'applications/applicant-1'),
      applicationRecord('applicant-1', { phone: '+233 24 000 0099', notes: 'Updated details' })
    ));
  });

  it('keeps the email-MFA application path working', async () => {
    const { setDoc, doc } = await import('firebase/firestore');
    const db = authenticatedDb('mfa-applicant');
    await assertSucceeds(setDoc(
      doc(db, 'users/mfa-applicant'),
      pendingProfileRecord('mfa-applicant')
    ));
    await assertSucceeds(setDoc(
      doc(db, 'applications/mfa-applicant'),
      applicationRecord('mfa-applicant')
    ));
  });

  it('rejects unverified users and unauthenticated writes', async () => {
    const { setDoc, doc } = await import('firebase/firestore');
    for (const claims of [{}, { email_verified: false }]) {
      const db = authenticatedDb('unverified-1', claims);
      await assertFails(setDoc(
        doc(db, 'users/unverified-1'),
        pendingProfileRecord('unverified-1')
      ));
      await assertFails(setDoc(
        doc(db, 'applications/unverified-1'),
        applicationRecord('unverified-1')
      ));
    }
    const anonDb = testEnv.unauthenticatedContext().firestore();
    await assertFails(setDoc(
      doc(anonDb, 'users/anon-1'),
      pendingProfileRecord('anon-1')
    ));
    await assertFails(setDoc(
      doc(anonDb, 'applications/anon-1'),
      applicationRecord('anon-1')
    ));
  });

  it('rejects cross-user writes and application ids that do not match the uid', async () => {
    const { setDoc, doc } = await import('firebase/firestore');
    const db = authenticatedDb('applicant-2', { email_verified: true });
    await assertFails(setDoc(
      doc(db, 'users/applicant-9'),
      pendingProfileRecord('applicant-9')
    ));
    await assertFails(setDoc(
      doc(db, 'users/applicant-2'),
      pendingProfileRecord('applicant-9')
    ));
    await assertFails(setDoc(
      doc(db, 'applications/applicant-9'),
      applicationRecord('applicant-9')
    ));
    await assertFails(setDoc(
      doc(db, 'applications/arbitrary-id'),
      applicationRecord('applicant-2')
    ));
    await assertFails(setDoc(
      doc(db, 'applications/applicant-2'),
      applicationRecord('applicant-9')
    ));
  });

  it('rejects privilege fields, non-pending status and oversized or unknown application fields', async () => {
    const { setDoc, doc } = await import('firebase/firestore');
    const db = authenticatedDb('applicant-3', { email_verified: true });
    await assertFails(setDoc(
      doc(db, 'users/applicant-3'),
      pendingProfileRecord('applicant-3', { role: 'staff' })
    ));
    await assertFails(setDoc(
      doc(db, 'users/applicant-3'),
      pendingProfileRecord('applicant-3', { memberStatus: 'active' })
    ));
    await assertFails(setDoc(
      doc(db, 'users/applicant-3'),
      pendingProfileRecord('applicant-3', { tier: 'free' })
    ));
    await assertFails(setDoc(
      doc(db, 'users/applicant-3'),
      pendingProfileRecord('applicant-3', { isAdmin: true })
    ));
    await assertFails(setDoc(
      doc(db, 'applications/applicant-3'),
      applicationRecord('applicant-3', { role: 'staff' })
    ));
    await assertFails(setDoc(
      doc(db, 'applications/applicant-3'),
      applicationRecord('applicant-3', { status: 'active' })
    ));
    await assertFails(setDoc(
      doc(db, 'applications/applicant-3'),
      applicationRecord('applicant-3', { isAdmin: true })
    ));
    await assertFails(setDoc(
      doc(db, 'applications/applicant-3'),
      applicationRecord('applicant-3', { notes: 'x'.repeat(601) })
    ));
  });

  it('rejects privilege escalation when updating an existing pending profile or application', async () => {
    const { setDoc, doc } = await import('firebase/firestore');
    const db = authenticatedDb('applicant-6', { email_verified: true });
    await assertSucceeds(setDoc(
      doc(db, 'users/applicant-6'),
      pendingProfileRecord('applicant-6')
    ));
    await assertFails(setDoc(
      doc(db, 'users/applicant-6'),
      pendingProfileRecord('applicant-6', { role: 'staff' })
    ));
    await assertFails(setDoc(
      doc(db, 'users/applicant-6'),
      pendingProfileRecord('applicant-6', { memberStatus: 'active' })
    ));
    await assertSucceeds(setDoc(
      doc(db, 'applications/applicant-6'),
      applicationRecord('applicant-6')
    ));
    await assertFails(setDoc(
      doc(db, 'applications/applicant-6'),
      applicationRecord('applicant-6', { status: 'approved' })
    ));
    await assertFails(setDoc(
      doc(db, 'applications/applicant-6'),
      applicationRecord('applicant-6', { role: 'staff' })
    ));
    await assertFails(setDoc(
      doc(db, 'applications/applicant-6'),
      applicationRecord('applicant-6', { uid: 'victim-1' })
    ));
  });

  it('blocks verified applicants from member, dues, contact and load claim data', async () => {
    const { getDoc, setDoc, updateDoc, doc } = await import('firebase/firestore');
    const db = authenticatedDb('applicant-5', { email_verified: true });
    await assertFails(getDoc(doc(db, 'members/member-1')));
    await assertFails(getDoc(doc(db, 'users/member-1')));
    await assertFails(getDoc(doc(db, 'dues/member-dues')));
    await assertFails(getDoc(doc(db, 'loadContacts/load-claimed')));
    await assertFails(getDoc(doc(db, 'applications/victim-1')));
    await assertFails(updateDoc(doc(db, 'applications/victim-1'), { notes: 'Tampered' }));
    await assertFails(setDoc(doc(db, 'dues/forged-applicant-dues'), {
      reference: 'DUE-FORGED-APP',
      memberId: 'applicant-5',
      memberName: 'Applicant Five',
      period: '2026-03',
      amount: 1,
      dueDate: '2026-03-31',
      status: 'paid',
      paidAt: '2026-12-01T00:00:00.000Z',
      method: 'momo',
      note: ''
    }));
    await assertFails(updateDoc(doc(db, 'loads/load-open'), {
      status: 'filled',
      filledBy: 'Applicant Five',
      filledById: 'applicant-5',
      filledAt: '2026-12-01T00:00:00.000Z'
    }));
    await assertFails(setDoc(
      doc(db, 'fleet/applicant-5'),
      { ...fleetRecord(), memberId: 'applicant-5' }
    ));
  });
});

describe('dues payment rules', () => {
  it('rejects a member marking their own invoice as paid', async () => {
    const { updateDoc, setDoc, doc } = await import('firebase/firestore');
    const db = authenticatedDb('member-1');
    const paidFields = {
      status: 'paid',
      paidAt: '2026-01-15T10:00:00.000Z',
      method: 'momo',
      note: 'Payment recorded by momo.'
    };
    await assertFails(updateDoc(doc(db, 'dues/member-dues'), paidFields));
    await assertFails(setDoc(doc(db, 'dues/member-dues'), {
      reference: 'DUE-MEMBER-1',
      memberId: 'member-1',
      memberName: 'Test Member',
      period: '2026-01',
      amount: 120,
      dueDate: '2026-01-31',
      ...paidFields
    }));
  });

  it('rejects a member marking another member invoice as paid', async () => {
    const { updateDoc, doc } = await import('firebase/firestore');
    const db = authenticatedDb('member-1');
    await assertFails(updateDoc(doc(db, 'dues/other-dues'), {
      status: 'paid',
      paidAt: '2026-01-15T10:00:00.000Z',
      method: 'cash',
      note: 'Payment recorded by cash.'
    }));
  });

  it('lets members read only their own invoices', async () => {
    const { getDoc, doc } = await import('firebase/firestore');
    const memberDb = authenticatedDb('member-1');
    await assertSucceeds(getDoc(doc(memberDb, 'dues/member-dues')));
    await assertFails(getDoc(doc(memberDb, 'dues/other-dues')));
    await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), 'dues/member-dues')));
  });

  it('rejects dues updates from a member without the MFA claim', async () => {
    const { updateDoc, doc } = await import('firebase/firestore');
    const db = authenticatedDb('member-1', {});
    await assertFails(updateDoc(doc(db, 'dues/member-dues'), {
      status: 'paid',
      paidAt: '2026-01-15T10:00:00.000Z',
      method: 'momo',
      note: 'Payment recorded by momo.'
    }));
  });

  it('allows staff to record a verified payment', async () => {
    const { updateDoc, doc } = await import('firebase/firestore');
    const staffDb = authenticatedDb('staff-1');
    await assertSucceeds(updateDoc(doc(staffDb, 'dues/staff-dues'), {
      status: 'paid',
      paidAt: '2026-01-15T10:00:00.000Z',
      method: 'bank',
      note: 'Verified bank transfer.'
    }));
  });

  it('allows only staff to create or delete invoices', async () => {
    const { setDoc, deleteDoc, doc } = await import('firebase/firestore');
    const memberDb = authenticatedDb('member-1');
    const staffDb = authenticatedDb('staff-1');
    await assertFails(setDoc(doc(memberDb, 'dues/forged-dues'), {
      reference: 'DUE-FORGED-1',
      memberId: 'member-1',
      memberName: 'Test Member',
      period: '2026-03',
      amount: 1,
      dueDate: '2026-03-31',
      status: 'paid',
      paidAt: '2026-01-15T10:00:00.000Z',
      method: 'momo',
      note: ''
    }));
    await assertFails(deleteDoc(doc(memberDb, 'dues/member-dues')));
    await assertSucceeds(deleteDoc(doc(staffDb, 'dues/staff-dues')));
  });
});
