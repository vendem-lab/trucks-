export const BOOTSTRAP_STAFF_EMAIL = 'admin@haulwayunion.org';
export const BOOTSTRAP_STAFF_ROLE = 'Administrator';

export function isBootstrapStaffEmail(email) {
  return String(email ?? '').trim().toLowerCase() === BOOTSTRAP_STAFF_EMAIL;
}

export function bootstrapStaffProfile({
  uid,
  email,
  name,
  createdAt = new Date().toISOString()
} = {}) {
  const cleanName = String(name ?? '').trim().slice(0, 120);
  return {
    uid,
    email: String(email ?? '').trim().toLowerCase(),
    name: cleanName || 'Union Administrator',
    role: 'staff',
    memberId: uid,
    memberStatus: 'active',
    tier: 'independent',
    staffRole: BOOTSTRAP_STAFF_ROLE,
    createdAt
  };
}

export function bootstrapStaffPromotion() {
  return {
    role: 'staff',
    memberStatus: 'active',
    staffRole: BOOTSTRAP_STAFF_ROLE
  };
}
