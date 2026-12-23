import { REGIONS, TIERS, VEHICLE_TYPES } from '../config.js';
import { isValidEmail, isValidPhone } from './format.js';

export const MIN_PASSWORD_LENGTH = 6;
export const APPLICATION_NOTE_MAX = 600;
export const APPLICANT_NAME_MAX = 120;
export const APPLICANT_EMAIL_MAX = 160;
export const APPLICANT_PHONE_MAX = 40;
export const APPLICANT_CITY_MAX = 80;
export const APPLICANT_PLATE_MAX = 32;
export const APPLICANT_LICENSE_MAX = 40;
export const APPLICANT_EMERGENCY_NAME_MAX = 120;

export const EMPTY_APPLICANT_STEP = {
  name: '',
  email: '',
  password: ''
};

export const EMPTY_APPLICATION_DETAILS = {
  phone: '',
  tier: 'independent',
  region: 'Greater Accra',
  city: '',
  vehicleType: 'Dry van',
  vehiclePlate: '',
  licenseNumber: '',
  emergencyName: '',
  emergencyPhone: '',
  notes: ''
};

export function tierFromQuery(value) {
  return TIERS.some((tier) => tier.id === value) ? value : 'independent';
}

export function isValidApplicantClaims(claims = {}) {
  return Boolean(claims) && (claims.emailMfa === true || claims.email_verified === true);
}

export function validateApplicantStep(
  { name, email, password } = {},
  { requirePassword = true } = {}
) {
  const errors = {};
  const cleanName = String(name ?? '').trim();
  const cleanEmail = String(email ?? '').trim();
  if (!cleanName) errors.name = 'Enter your full name.';
  else if (cleanName.length > APPLICANT_NAME_MAX) {
    errors.name = `Keep your name under ${APPLICANT_NAME_MAX} characters.`;
  }
  if (!isValidEmail(cleanEmail) || cleanEmail.length > APPLICANT_EMAIL_MAX) {
    errors.email = 'Enter a valid email address.';
  }
  if (requirePassword && String(password ?? '').length < MIN_PASSWORD_LENGTH) {
    errors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return errors;
}

export function normalizeApplicationDetails(details = {}) {
  return {
    phone: String(details.phone ?? '').trim(),
    tier: String(details.tier ?? 'independent'),
    region: String(details.region ?? 'Greater Accra'),
    city: String(details.city ?? '').trim(),
    vehicleType: String(details.vehicleType ?? 'Dry van'),
    vehiclePlate: String(details.vehiclePlate ?? '').trim().toUpperCase(),
    licenseNumber: String(details.licenseNumber ?? '').trim().toUpperCase(),
    emergencyName: String(details.emergencyName ?? '').trim(),
    emergencyPhone: String(details.emergencyPhone ?? '').trim(),
    notes: String(details.notes ?? '').trim()
  };
}

export function validateApplicationDetails(details = {}) {
  const errors = {};
  const clean = normalizeApplicationDetails(details);

  if (!isValidPhone(clean.phone) || clean.phone.length > APPLICANT_PHONE_MAX) {
    errors.phone = 'Enter a phone number we can reach you on.';
  }
  if (!TIERS.some((tier) => tier.id === clean.tier)) errors.tier = 'Choose a membership tier.';
  if (!REGIONS.includes(clean.region)) errors.region = 'Choose your region.';
  if (!clean.city) errors.city = 'Enter your city or town.';
  else if (clean.city.length > APPLICANT_CITY_MAX) {
    errors.city = `Keep the city or town under ${APPLICANT_CITY_MAX} characters.`;
  }
  if (!VEHICLE_TYPES.includes(clean.vehicleType)) errors.vehicleType = 'Choose your vehicle type.';
  if (!clean.vehiclePlate) errors.vehiclePlate = 'Enter your vehicle registration.';
  else if (clean.vehiclePlate.length > APPLICANT_PLATE_MAX) {
    errors.vehiclePlate = `Keep the registration under ${APPLICANT_PLATE_MAX} characters.`;
  }
  if (!clean.licenseNumber) errors.licenseNumber = 'Enter your licence number.';
  else if (clean.licenseNumber.length > APPLICANT_LICENSE_MAX) {
    errors.licenseNumber = `Keep the licence number under ${APPLICANT_LICENSE_MAX} characters.`;
  }
  if (!clean.emergencyName) errors.emergencyName = 'Add an emergency contact.';
  else if (clean.emergencyName.length > APPLICANT_EMERGENCY_NAME_MAX) {
    errors.emergencyName = `Keep the contact name under ${APPLICANT_EMERGENCY_NAME_MAX} characters.`;
  }
  if (!isValidPhone(clean.emergencyPhone) || clean.emergencyPhone.length > APPLICANT_PHONE_MAX) {
    errors.emergencyPhone = 'Add a valid emergency number.';
  }
  if (clean.notes.length > APPLICATION_NOTE_MAX) {
    errors.notes = `Keep the note under ${APPLICATION_NOTE_MAX} characters.`;
  }
  return errors;
}

const AUTH_ERROR_MESSAGES = {
  'auth/email-already-in-use':
    'That email already has an account. Sign in instead, or enter its password to continue an unfinished application.',
  'auth/weak-password': `Choose a stronger password with at least ${MIN_PASSWORD_LENGTH} characters.`,
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/invalid-credential': 'That email and password combination is not recognised.',
  'auth/too-many-requests': 'Too many attempts. Wait a moment and try again.',
  'auth/network-request-failed': 'Could not reach the server. Check your connection and try again.',
  'auth/operation-not-allowed': 'Email sign-up is not enabled for this project yet.',
  'auth/unauthorized-domain': 'This website domain is not authorised for Firebase sign-in.',
  'auth/popup-closed-by-user': 'Google sign-in was closed before it finished.',
  'auth/popup-blocked': 'Your browser blocked the Google sign-in window. Allow pop-ups and try again.',
  'auth/account-exists-with-different-credential':
    'That email already has a union account with a password. Sign in with your email and password instead.',
  'auth/credential-already-in-use':
    'That Google account is already attached to another union account. Call the member line for help.'
};

export function applicationAuthMessage(error, fallback = 'Something went wrong. Try again.') {
  return AUTH_ERROR_MESSAGES[error?.code] || error?.message || fallback;
}
