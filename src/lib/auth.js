import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  GoogleAuthProvider,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithCustomToken,
  signOut as firebaseSignOut,
  updateProfile,
  updatePassword as firebaseUpdatePassword
} from 'firebase/auth';
import { doc, getDoc, runTransaction, setDoc } from 'firebase/firestore';
import { DEMO_MODE, DEMO_STAFF } from '../config.js';
import { firebaseAuth, firebaseDb } from './firebase.js';
import { photoForVehicleType } from './fleet.js';
import { isValidApplicantClaims } from './applications.js';
import {
  bootstrapStaffProfile,
  bootstrapStaffPromotion,
  isBootstrapStaffEmail
} from './staffAccess.js';
import { addMember, createMemberRecord, getState, updateMember } from './store.js';

const SESSION_KEY = 'haulway_union_session';

function today() {
  return new Date().toISOString().slice(0, 10);
}

function memberNumber(uid) {
  return `HU-${String(uid || '').slice(0, 8).toUpperCase()}`;
}

async function profileExists(uid) {
  const snapshot = await getDoc(doc(firebaseDb, 'users', uid));
  return snapshot.exists();
}

function applicantIdentity(user, fallbackName = '') {
  return {
    uid: user.uid,
    email: user.email || '',
    name: user.displayName || fallbackName || user.email?.split('@')[0] || 'Applicant'
  };
}

async function resolveAccountProfile(user, profileRef, profileSnapshot) {
  if (!profileSnapshot.exists()) {
    if (!isBootstrapStaffEmail(user.email)) {
      return { exists: false, data: null };
    }
    const record = bootstrapStaffProfile({
      uid: user.uid,
      email: user.email,
      name: user.displayName
    });
    // Merge makes the concurrent auth-listener and MFA-completion paths idempotent.
    await setDoc(profileRef, record, { merge: true });
    return { exists: true, data: record };
  }

  const data = profileSnapshot.data();
  if (isBootstrapStaffEmail(user.email) && data.role !== 'staff') {
    const promotion = bootstrapStaffPromotion();
    await setDoc(profileRef, promotion, { merge: true });
    return { exists: true, data: { ...data, ...promotion } };
  }
  return { exists: true, data };
}

async function loadAccountSession(user, { rejectPending = false } = {}) {
  const profileRef = doc(firebaseDb, 'users', user.uid);
  const profile = await getDoc(profileRef);
  const resolved = await resolveAccountProfile(user, profileRef, profile);
  if (!resolved.exists) {
    return {
      uid: user.uid,
      email: user.email || '',
      name: user.displayName || 'Member',
      role: 'member',
      memberId: user.uid,
      memberStatus: 'pending',
      tier: 'independent',
      profileMissing: true
    };
  }

  const data = resolved.data;
  if (rejectPending && data.memberStatus === 'pending') {
    await firebaseSignOut(firebaseAuth);
    throw new Error('Your application is awaiting office approval.');
  }
  return {
    uid: user.uid,
    email: user.email || '',
    name: data.name || user.displayName || 'Member',
    role: data.role === 'staff' ? 'staff' : 'member',
    memberId: data.memberId || user.uid,
    memberStatus: data.memberStatus || 'pending',
    tier: data.tier || 'independent',
    staffRole: data.staffRole || ''
  };
}

function readDemoSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    if (!session || !session.email || !session.role) return null;
    if (session.role === 'staff') return session;

    const member = getState().members.find((entry) => entry.id === session.memberId);
    if (!member) return null;
    return {
      ...session,
      name: member.name,
      email: member.email,
      memberStatus: member.status,
      tier: member.tier
    };
  } catch (error) {
    return null;
  }
}

function saveDemoSession(session) {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch (error) {
    console.warn('The member session could not be saved.', error);
  }
}

function clearDemoSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch (error) {
    /* ignore */
  }
}

export async function approveApplication(applicationId) {
  if (DEMO_MODE) throw new Error('Membership application approval is only available in Firebase mode.');
  if (!applicationId) throw new Error('Application id is required.');

  const applicationRef = doc(firebaseDb, 'applications', applicationId);
  return runTransaction(firebaseDb, async (transaction) => {
    const applicationSnapshot = await transaction.get(applicationRef);
    if (!applicationSnapshot.exists()) throw new Error('Application not found.');

    const application = applicationSnapshot.data();
    const uid = String(application.uid || '');
    if (!uid) throw new Error('This application is missing its account id.');

    const memberRef = doc(firebaseDb, 'members', uid);
    const userRef = doc(firebaseDb, 'users', uid);
    const fleetRef = doc(firebaseDb, 'fleet', uid);
    const [memberSnapshot, userSnapshot] = await Promise.all([
      transaction.get(memberRef),
      transaction.get(userRef)
    ]);

    if (application.status === 'approved' && memberSnapshot.exists() && userSnapshot.data()?.memberStatus === 'active') {
      return { ok: true, alreadyApproved: true };
    }
    if (application.status !== 'pending') throw new Error('This application is no longer pending.');
    if (memberSnapshot.exists()) throw new Error('A member record already exists for this applicant.');
    if (!userSnapshot.exists()) throw new Error('The applicant account profile is missing.');

    const approvedAt = new Date().toISOString();
    transaction.set(memberRef, { ...application, status: 'active', approvedAt });
    transaction.update(userRef, { memberStatus: 'active' });
    transaction.update(applicationRef, { status: 'approved', approvedAt });
    transaction.set(fleetRef, {
      memberId: uid,
      displayName: application.name || 'Union member',
      vehicleType: application.vehicleType || 'Dry van',
      region: application.region || '',
      city: application.city || '',
      tier: application.tier || 'independent',
      joinedAt: application.joinedAt || '',
      photo: photoForVehicleType(application.vehicleType),
      active: true,
      updatedAt: approvedAt
    }, { merge: true });
    return { ok: true };
  });
}

export function subscribeToAuth(callback) {
  if (DEMO_MODE) {
    callback(readDemoSession());
    return () => {};
  }

  return onAuthStateChanged(firebaseAuth, async (user) => {
    if (!user) {
      callback(null);
      return;
    }

    try {
      const token = await user.getIdTokenResult();
      const signedIn = token.claims.emailMfa === true
        || token.claims.email_verified === true
        || isBootstrapStaffEmail(user.email);
      if (!signedIn) {
        callback(null);
        return;
      }

      const next = await loadAccountSession(user);
      callback(next);
    } catch (error) {
      console.error('Could not load account profile.', error);
      callback({
        uid: user.uid,
        email: user.email || '',
        name: user.displayName || 'Member',
        role: 'member',
        memberId: user.uid,
        memberStatus: 'pending',
        tier: 'independent',
        profileError: error.message || 'Could not read your account profile.'
      });
    }
  });
}

async function requestEmailMfaChallenge(user, purpose = 'login') {
  const token = await user.getIdToken();
  const response = await fetch('/api/auth/mfa', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ action: 'begin', purpose })
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Could not send a verification code.');
  return result;
}

export async function beginEmailMfa(purpose = 'login') {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error('Sign in before requesting a verification code.');
  try {
    const challenge = await requestEmailMfaChallenge(user, purpose);
    await firebaseSignOut(firebaseAuth);
    return challenge;
  } catch (error) {
    await firebaseSignOut(firebaseAuth).catch(() => {});
    throw error;
  }
}

export async function completeEmailMfa(challenge, code) {
  const response = await fetch('/api/auth/mfa', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'verify',
      uid: challenge.uid,
      challengeId: challenge.challengeId,
      code: String(code || '').trim()
    })
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Could not verify the code.');

  const credential = await signInWithCustomToken(firebaseAuth, result.customToken);
  const token = await credential.user.getIdTokenResult();
  if (token.claims.emailMfa !== true) {
    await firebaseSignOut(firebaseAuth);
    throw new Error('Email verification did not complete. Please try again.');
  }

  return loadAccountSession(credential.user, { rejectPending: true });
}

async function beginVerifiedSignIn(user) {
  if (isBootstrapStaffEmail(user.email)) {
    return loadAccountSession(user, { rejectPending: true });
  }

  const token = await user.getIdTokenResult(true);
  if (token.claims.emailMfa === true || token.claims.email_verified === true) {
    return loadAccountSession(user, { rejectPending: true });
  }

  await sendEmailVerification(user);
  return { verificationRequired: true, email: user.email || '' };
}

export async function resendSignInVerification() {
  if (DEMO_MODE) throw new Error('Email verification is not available in demo mode.');
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error('Sign in again to request a new verification email.');

  const token = await user.getIdTokenResult(true);
  if (token.claims.emailMfa === true
    || token.claims.email_verified === true
    || isBootstrapStaffEmail(user.email)) {
    return { alreadyVerified: true };
  }
  await sendEmailVerification(user);
  return { sent: true };
}

export async function completeSignInVerification() {
  if (DEMO_MODE) throw new Error('Email verification is not available in demo mode.');
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error('Sign in again to verify your email.');

  await user.reload();
  const token = await user.getIdTokenResult(true);
  const verified = token.claims.emailMfa === true
    || token.claims.email_verified === true
    || isBootstrapStaffEmail(user.email);
  if (!verified) return { verified: false };

  const session = await loadAccountSession(user, { rejectPending: true });
  return { verified: true, session };
}

export async function signIn(email, password) {
  if (DEMO_MODE) {
    const value = String(email || '').trim().toLowerCase();
    if (value === DEMO_STAFF.email && password === DEMO_STAFF.password) {
      const session = {
        email: DEMO_STAFF.email,
        name: DEMO_STAFF.name,
        role: 'staff',
        staffRole: DEMO_STAFF.role,
        signedInAt: new Date().toISOString()
      };
      saveDemoSession(session);
      return session;
    }

    const member = getState().members.find((entry) => entry.email.toLowerCase() === value);
    if (!member || member.password !== password) {
      throw new Error(
        'That email and password combination is not recognised. Check your details or call the member line.'
      );
    }

    const session = {
      email: member.email,
      name: member.name,
      role: 'member',
      memberId: member.id,
      memberStatus: member.status,
      tier: member.tier,
      signedInAt: new Date().toISOString()
    };
    saveDemoSession(session);
    return session;
  }

  const credential = await signInWithEmailAndPassword(
    firebaseAuth,
    String(email || '').trim().toLowerCase(),
    password
  );

  try {
    return await beginVerifiedSignIn(credential.user);
  } catch (error) {
    await firebaseSignOut(firebaseAuth).catch(() => {});
    throw error;
  }
}

export async function signInWithGoogle() {
  if (DEMO_MODE) {
    throw new Error('Google sign-in is available in Firebase live mode only.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const credential = await signInWithPopup(firebaseAuth, provider);
  try {
    return await beginVerifiedSignIn(credential.user);
  } catch (error) {
    await firebaseSignOut(firebaseAuth).catch(() => {});
    throw error;
  }
}

function applicationRecord(payload, uid, email) {
  const member = {
    ...payload,
    id: uid,
    uid,
    email,
    name: String(payload.name || '').trim(),
    role: 'member',
    status: 'pending',
    memberNumber: memberNumber(uid),
    joinedAt: today(),
    createdAt: new Date().toISOString()
  };
  delete member.password;
  return member;
}

function accountProfile(uid, email, member) {
  return {
    uid,
    email,
    name: member.name,
    role: 'member',
    memberId: uid,
    memberStatus: 'pending',
    tier: member.tier,
    createdAt: member.createdAt
  };
}

async function submitApplication(member, uid, email) {
  // Write the application before the account profile. If the second write
  // fails, the office can still approve the application, and a retry is safe
  // because the application document id is the account uid.
  const result = await createMemberRecord(member);
  await setDoc(doc(firebaseDb, 'users', uid), accountProfile(uid, email, member));
  return { ...member, applicationId: result.applicationId };
}

export async function startApplicantAccount({ name, email, password } = {}) {
  if (DEMO_MODE) throw new Error('Use the demo application form to create an account.');
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();

  let credential;
  try {
    credential = await createUserWithEmailAndPassword(firebaseAuth, cleanEmail, password);
    if (cleanName) await updateProfile(credential.user, { displayName: cleanName });
  } catch (error) {
    if (error?.code !== 'auth/email-already-in-use') throw error;
    // Let an applicant resume an unfinished application with the same password.
    try {
      credential = await signInWithEmailAndPassword(firebaseAuth, cleanEmail, password);
      if (cleanName && !credential.user.displayName) {
        await updateProfile(credential.user, { displayName: cleanName });
      }
    } catch {
      throw error;
    }
  }

  const user = credential.user;
  try {
    await user.reload();
    if (user.emailVerified) {
      const token = await user.getIdTokenResult(true);
      if (isValidApplicantClaims(token.claims)) {
        if (await profileExists(user.uid)) {
          await firebaseSignOut(firebaseAuth);
          throw new Error('An account already exists for this email. Sign in instead.');
        }
        return { ...applicantIdentity(user, cleanName), verified: true };
      }
    }
    await sendEmailVerification(user);
    return { ...applicantIdentity(user, cleanName), verified: false };
  } catch (error) {
    if (error?.message === 'An account already exists for this email. Sign in instead.') throw error;
    await firebaseSignOut(firebaseAuth).catch(() => {});
    throw error;
  }
}

export async function resendApplicantVerification() {
  if (DEMO_MODE) throw new Error('Email verification is not available in demo mode.');
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error('Start the application again to resend the verification email.');
  await sendEmailVerification(user);
  return true;
}

export async function checkApplicantVerification() {
  if (DEMO_MODE) throw new Error('Email verification is not available in demo mode.');
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error('Start the application again to verify your email.');
  await user.reload();
  if (user.emailVerified) await user.getIdToken(true);
  const token = await user.getIdTokenResult();
  if (!isValidApplicantClaims(token.claims)) return { verified: false };
  if (await profileExists(user.uid)) {
    await firebaseSignOut(firebaseAuth);
    throw new Error('An account already exists for this email. Sign in instead.');
  }
  return { verified: true, applicant: applicantIdentity(user) };
}

export async function sendApplicantOtp() {
  if (DEMO_MODE) throw new Error('Email codes are not available in demo mode.');
  return beginEmailMfa('application');
}

export async function startApplicantWithGoogle() {
  if (DEMO_MODE) throw new Error('Google sign-in is available in Firebase live mode only.');
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const credential = await signInWithPopup(firebaseAuth, provider);
  const user = credential.user;
  try {
    const token = await user.getIdTokenResult(true);
    if (!isValidApplicantClaims(token.claims)) {
      await firebaseSignOut(firebaseAuth);
      throw new Error('Google did not confirm this email address. Verify your email with a link or code instead.');
    }
    if (await profileExists(user.uid)) {
      await firebaseSignOut(firebaseAuth);
      throw new Error('You already have a union account. Sign in instead.');
    }
    return { ...applicantIdentity(user), verified: true };
  } catch (error) {
    if (error?.message === 'Google did not confirm this email address. Verify your email with a link or code instead.'
      || error?.message === 'You already have a union account. Sign in instead.') {
      throw error;
    }
    await firebaseSignOut(firebaseAuth).catch(() => {});
    throw error;
  }
}

export async function getApplicantProgress() {
  if (DEMO_MODE) return null;
  const user = firebaseAuth.currentUser;
  if (!user) return null;
  try {
    await user.reload();
    if (user.emailVerified) await user.getIdToken(true);
    const token = await user.getIdTokenResult();
    const applicant = applicantIdentity(user);
    if (!isValidApplicantClaims(token.claims)) {
      return { stage: 'verify-link', ...applicant };
    }
    if (await profileExists(user.uid)) {
      return { stage: 'existing-account', ...applicant };
    }
    return { stage: 'verified', ...applicant };
  } catch {
    return null;
  }
}

export async function getApplyApplicant() {
  if (DEMO_MODE) return null;
  const user = firebaseAuth.currentUser;
  if (!user) return null;
  try {
    await user.reload();
    if (user.emailVerified) await user.getIdToken(true);
    const token = await user.getIdTokenResult();
    if (!isValidApplicantClaims(token.claims)) return null;
    const applicant = applicantIdentity(user);
    if (await profileExists(user.uid)) {
      return { ...applicant, existingAccount: true };
    }
    return applicant;
  } catch {
    return null;
  }
}

export async function createMemberAccount(payload) {
  if (DEMO_MODE) {
    const member = addMember(payload);
    if (!member) throw new Error('Could not create the member application.');
    return member;
  }

  const email = String(payload.email || '').trim().toLowerCase();
  let credential;
  try {
    credential = await createUserWithEmailAndPassword(firebaseAuth, email, payload.password);
    await updateProfile(credential.user, { displayName: String(payload.name || '').trim() });
  } catch (error) {
    if (error.code !== 'auth/email-already-in-use') throw error;
    // An earlier attempt may have created the account but failed before the
    // application was saved. Let the applicant finish with the same password.
    try {
      credential = await signInWithEmailAndPassword(firebaseAuth, email, payload.password);
    } catch {
      throw error;
    }
  }

  try {
    const challenge = await beginEmailMfa('application');
    return { mfaRequired: true, challenge };
  } catch (error) {
    await firebaseSignOut(firebaseAuth).catch(() => {});
    throw error;
  }
}

export async function submitMemberApplication(payload) {
  if (DEMO_MODE) throw new Error('Use the standard application form in demo mode.');

  const user = firebaseAuth.currentUser;
  if (!user) throw new Error('Verify your email again to finish your application.');

  try {
    const token = await user.getIdTokenResult();
    if (!isValidApplicantClaims(token.claims)) {
      throw new Error('Verify your email before submitting the application.');
    }
    const email = String(user.email || payload.email || '').trim().toLowerCase();
    const existingProfile = await getDoc(doc(firebaseDb, 'users', user.uid));
    if (existingProfile.exists()) {
      throw new Error('An account already exists for this email. Sign in instead.');
    }
    const member = applicationRecord(payload, user.uid, email);
    const submitted = await submitApplication(member, user.uid, email);
    await firebaseSignOut(firebaseAuth);
    return submitted;
  } catch (error) {
    await firebaseSignOut(firebaseAuth).catch(() => {});
    throw error;
  }
}

export function signOut() {
  if (DEMO_MODE) {
    clearDemoSession();
    return Promise.resolve();
  }
  return firebaseSignOut(firebaseAuth);
}

export function changeMemberPassword(password) {
  if (DEMO_MODE) {
    const session = readDemoSession();
    if (!session?.memberId) throw new Error('Sign in again before changing your password.');
    updateMember(session.memberId, { password });
    return Promise.resolve();
  }
  if (!firebaseAuth.currentUser) throw new Error('Sign in again before changing your password.');
  return firebaseUpdatePassword(firebaseAuth.currentUser, password);
}
