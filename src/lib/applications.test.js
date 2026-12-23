import { describe, expect, it } from 'vitest';
import {
  applicationAuthMessage,
  EMPTY_APPLICATION_DETAILS,
  isValidApplicantClaims,
  normalizeApplicationDetails,
  tierFromQuery,
  validateApplicantStep,
  validateApplicationDetails
} from './applications.js';

const validDetails = {
  ...EMPTY_APPLICATION_DETAILS,
  phone: '+233 24 000 0000',
  tier: 'owner_operator',
  region: 'Ashanti',
  city: 'Kumasi',
  vehicleType: 'Reefer',
  vehiclePlate: 'as 1234-24',
  licenseNumber: 'dl-448201',
  emergencyName: 'Efua Mensah',
  emergencyPhone: '+233 24 000 0001',
  notes: '  Accra–Kumasi most weeks.  '
};

describe('applicant step validation', () => {
  it('asks only for name, email and password on the first step', () => {
    expect(validateApplicantStep({
      name: 'Kofi Mensah',
      email: 'kofi@example.com',
      password: 'driver123'
    })).toEqual({});
  });

  it('rejects missing or malformed first-step fields', () => {
    const errors = validateApplicantStep({ name: '  ', email: 'not-an-email', password: '123' });
    expect(errors.name).toMatch(/full name/i);
    expect(errors.email).toMatch(/valid email/i);
    expect(errors.password).toMatch(/at least 6/i);
  });

  it('can skip the password requirement when the account is already verified', () => {
    expect(validateApplicantStep(
      { name: 'Kofi Mensah', email: 'kofi@example.com', password: '' },
      { requirePassword: false }
    )).toEqual({});
  });

  it('rejects names and emails beyond the server limits', () => {
    const errors = validateApplicantStep({
      name: 'K'.repeat(121),
      email: `${'a'.repeat(150)}@example.com`,
      password: 'driver123'
    });
    expect(errors.name).toMatch(/under 120/i);
    expect(errors.email).toMatch(/valid email/i);
  });
});

describe('application details validation', () => {
  it('accepts complete vehicle, licence and emergency details', () => {
    expect(validateApplicationDetails(validDetails)).toEqual({});
  });

  it('rejects incomplete details and oversized notes', () => {
    const errors = validateApplicationDetails({
      ...validDetails,
      phone: '123',
      tier: 'unknown',
      region: 'Atlantis',
      city: '',
      vehicleType: 'Spaceship',
      vehiclePlate: '',
      licenseNumber: '',
      emergencyName: '',
      emergencyPhone: 'abc',
      notes: 'x'.repeat(601)
    });
    expect(errors.phone).toBeTruthy();
    expect(errors.tier).toBeTruthy();
    expect(errors.region).toBeTruthy();
    expect(errors.city).toBeTruthy();
    expect(errors.vehicleType).toBeTruthy();
    expect(errors.vehiclePlate).toBeTruthy();
    expect(errors.licenseNumber).toBeTruthy();
    expect(errors.emergencyName).toBeTruthy();
    expect(errors.emergencyPhone).toBeTruthy();
    expect(errors.notes).toBeTruthy();
  });

  it('normalises text and registration values before saving', () => {
    const clean = normalizeApplicationDetails(validDetails);
    expect(clean.vehiclePlate).toBe('AS 1234-24');
    expect(clean.licenseNumber).toBe('DL-448201');
    expect(clean.notes).toBe('Accra–Kumasi most weeks.');
  });

  it('rejects details longer than the Firestore rules allow', () => {
    const errors = validateApplicationDetails({
      ...validDetails,
      phone: `+233 ${'1'.repeat(40)}`,
      city: 'C'.repeat(81),
      vehiclePlate: 'P'.repeat(33),
      licenseNumber: 'L'.repeat(41),
      emergencyName: 'E'.repeat(121),
      emergencyPhone: `+233 ${'2'.repeat(40)}`
    });
    expect(errors.phone).toBeTruthy();
    expect(errors.city).toBeTruthy();
    expect(errors.vehiclePlate).toBeTruthy();
    expect(errors.licenseNumber).toBeTruthy();
    expect(errors.emergencyName).toBeTruthy();
    expect(errors.emergencyPhone).toBeTruthy();
  });
});

describe('application helpers', () => {
  it('accepts only verified-email or email-MFA applicant claims', () => {
    expect(isValidApplicantClaims({ email_verified: true })).toBe(true);
    expect(isValidApplicantClaims({ emailMfa: true })).toBe(true);
    expect(isValidApplicantClaims({})).toBe(false);
    expect(isValidApplicantClaims({ email_verified: false })).toBe(false);
    expect(isValidApplicantClaims(null)).toBe(false);
  });

  it('defaults tier query values safely', () => {
    expect(tierFromQuery('fleet')).toBe('fleet');
    expect(tierFromQuery('owner_operator')).toBe('owner_operator');
    expect(tierFromQuery('not-a-tier')).toBe('independent');
    expect(tierFromQuery(null)).toBe('independent');
  });

  it('maps Firebase auth errors to applicant-friendly messages', () => {
    expect(applicationAuthMessage({ code: 'auth/weak-password' })).toMatch(/stronger password/i);
    expect(applicationAuthMessage(new Error('Custom failure'))).toBe('Custom failure');
    expect(applicationAuthMessage(null)).toBe('Something went wrong. Try again.');
  });
});
