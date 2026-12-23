import { randomInt, randomUUID, createHmac, timingSafeEqual } from 'node:crypto';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';
import { bearerToken, HttpError, projectIdFrom, verifyFirebaseToken } from './firebaseRest.js';

const CODE_TTL_MS = 10 * 60 * 1000;
const SEND_COOLDOWN_MS = 60 * 1000;
const SEND_WINDOW_MS = 60 * 60 * 1000;
const MAX_SENDS_PER_WINDOW = 5;
const MAX_ATTEMPTS = 5;

function parseBody(body) {
  if (body && typeof body === 'object') return body;
  if (typeof body !== 'string') throw new HttpError(400, 'A JSON request body is required.');
  try {
    return JSON.parse(body);
  } catch {
    throw new HttpError(400, 'The request body is not valid JSON.');
  }
}

function adminApp(env) {
  const raw = env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new HttpError(503, 'Email verification is not configured.');

  let serviceAccount;
  try {
    serviceAccount = JSON.parse(raw);
  } catch {
    throw new HttpError(503, 'Email verification is not configured correctly.');
  }
  if (!serviceAccount.project_id || !serviceAccount.client_email || !serviceAccount.private_key) {
    throw new HttpError(503, 'Email verification is not configured correctly.');
  }

  const projectId = projectIdFrom(env);
  if (serviceAccount.project_id !== projectId) {
    throw new HttpError(503, 'The Firebase service account belongs to a different project.');
  }
  const existing = getApps().find((app) => app.name === 'email-mfa');
  if (existing) return existing;
  return initializeApp({
    credential: cert({
      ...serviceAccount,
      private_key: serviceAccount.private_key.replace(/\\n/g, '\n')
    }),
    projectId
  }, 'email-mfa');
}

function codeDigest(secret, uid, challengeId, code) {
  return createHmac('sha256', secret)
    .update(`${uid}:${challengeId}:${code}`)
    .digest('hex');
}

function matchesDigest(expected, actual) {
  const expectedBuffer = Buffer.from(expected, 'hex');
  const actualBuffer = Buffer.from(actual, 'hex');
  return expectedBuffer.length === actualBuffer.length && timingSafeEqual(expectedBuffer, actualBuffer);
}

async function sendCode(email, code, purpose, env) {
  if (!env.MAIL_API_KEY || !env.NOTIFICATION_FROM) {
    throw new HttpError(503, 'Email verification is not configured.');
  }
  const application = purpose === 'application';
  const label = application ? 'application verification' : 'sign-in verification';

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.MAIL_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: env.NOTIFICATION_FROM,
      to: email,
      subject: `Your Haulway ${label} code`,
      text: `Your Haulway ${application ? 'application' : 'sign-in'} code is ${code}. It expires in 10 minutes. If you did not request this code, you can ignore this email.`
    })
  });
  if (!response.ok) throw new HttpError(502, 'The verification email could not be sent.');
}

async function beginChallenge({ auth, body, db, env }) {
  const uid = String(auth.sub || '');
  const email = String(auth.email || '').trim().toLowerCase();
  const purpose = body.purpose === 'application' ? 'application' : 'login';
  if (!uid || !email) throw new HttpError(400, 'This account does not have a usable email address.');
  if (auth.emailMfa === true) throw new HttpError(409, 'This account is already verified for this sign-in.');
  if (purpose === 'application') {
    const profile = await db.doc(`users/${uid}`).get();
    if (profile.exists) throw new HttpError(409, 'An account already exists for this email. Sign in instead.');
  }

  const secret = env.EMAIL_MFA_HMAC_SECRET;
  if (!secret || secret.length < 32) {
    throw new HttpError(503, 'Email verification is not configured.');
  }

  const challengeId = randomUUID();
  const code = String(randomInt(0, 1000000)).padStart(6, '0');
  const now = Date.now();
  const challengeRef = db.doc(`emailMfaChallenges/${uid}`);
  const rateRef = db.doc(`emailMfaRateLimits/${uid}`);
  const expiresAt = now + CODE_TTL_MS;

  await db.runTransaction(async (transaction) => {
    const [rateSnapshot] = await Promise.all([
      transaction.get(rateRef),
      transaction.get(challengeRef)
    ]);
    const rate = rateSnapshot.exists ? rateSnapshot.data() : {};
    const windowStart = Number(rate.windowStart || 0);
    const sendCount = windowStart > now - SEND_WINDOW_MS ? Number(rate.sendCount || 0) : 0;
    if (Number(rate.lastSentAt || 0) > now - SEND_COOLDOWN_MS) {
      throw new HttpError(429, 'Wait a minute before requesting another verification code.');
    }
    if (sendCount >= MAX_SENDS_PER_WINDOW) {
      throw new HttpError(429, 'Too many verification emails. Try again in an hour.');
    }

    transaction.set(rateRef, {
      windowStart: sendCount ? windowStart : now,
      sendCount: sendCount + 1,
      lastSentAt: now
    });
    transaction.set(challengeRef, {
      challengeId,
      uid,
      email,
      purpose,
      codeHash: codeDigest(secret, uid, challengeId, code),
      attempts: 0,
      expiresAt: Timestamp.fromMillis(expiresAt),
      createdAt: FieldValue.serverTimestamp()
    });
  });

  try {
    await sendCode(email, code, purpose, env);
  } catch (error) {
    await db.runTransaction(async (transaction) => {
      const current = await transaction.get(challengeRef);
      if (current.data()?.challengeId === challengeId) transaction.delete(challengeRef);
    });
    throw error;
  }

  return {
    status: 200,
    body: { challengeId, uid, email, purpose, expiresInSeconds: CODE_TTL_MS / 1000 }
  };
}

async function verifyChallenge({ body, db, env }) {
  const uid = String(body.uid || '');
  const challengeId = String(body.challengeId || '');
  const code = String(body.code || '');
  if (!uid || !/^[0-9a-f-]{36}$/i.test(challengeId) || !/^\d{6}$/.test(code)) {
    throw new HttpError(400, 'Enter the six-digit verification code.');
  }

  const secret = env.EMAIL_MFA_HMAC_SECRET;
  if (!secret || secret.length < 32) {
    throw new HttpError(503, 'Email verification is not configured.');
  }

  const challengeRef = db.doc(`emailMfaChallenges/${uid}`);
  const verified = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(challengeRef);
    const challenge = snapshot.exists ? snapshot.data() : null;
    if (
      !challenge ||
      challenge.uid !== uid ||
      challenge.challengeId !== challengeId ||
      challenge.expiresAt.toMillis() <= Date.now() ||
      challenge.attempts >= MAX_ATTEMPTS
    ) {
      return false;
    }

    const supplied = codeDigest(secret, uid, challengeId, code);
    if (!matchesDigest(challenge.codeHash, supplied)) {
      transaction.update(challengeRef, { attempts: FieldValue.increment(1) });
      return false;
    }

    transaction.delete(challengeRef);
    return true;
  });

  if (!verified) throw new HttpError(401, 'That verification code is incorrect or expired.');

  const customToken = await getAuth(adminApp(env)).createCustomToken(uid, { emailMfa: true });
  return { status: 200, body: { customToken } };
}

export async function handleEmailMfaRequest({ method = 'GET', headers = {}, body, env = {} }) {
  try {
    if (String(method).toUpperCase() !== 'POST') {
      throw new HttpError(405, 'Use POST for email verification.');
    }
    const requestBody = parseBody(body);
    const action = String(requestBody.action || '');
    const projectId = projectIdFrom(env);

    if (action === 'begin') {
      const token = bearerToken(headers);
      if (!token) throw new HttpError(401, 'Sign in before requesting a verification code.');
      const auth = await verifyFirebaseToken(token, projectId);
      const db = getFirestore(adminApp(env));
      return await beginChallenge({ auth, body: requestBody, db, env });
    }
    if (action === 'verify') {
      const db = getFirestore(adminApp(env));
      return await verifyChallenge({ body: requestBody, db, env });
    }
    throw new HttpError(400, 'Choose a valid email verification action.');
  } catch (error) {
    const status = error.status && error.status >= 400 && error.status < 600 ? error.status : 500;
    if (status === 500) console.error('Email MFA request failed.', error);
    return {
      status,
      body: { error: error.message || 'Email verification failed.' }
    };
  }
}
