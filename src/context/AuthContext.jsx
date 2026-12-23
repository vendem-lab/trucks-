import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthContext } from './authContext.js';
import {
  beginEmailMfa,
  completeEmailMfa,
  signIn,
  signInWithGoogle,
  signOut,
  subscribeToAuth
} from '../lib/auth.js';

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [pendingMfa, setPendingMfa] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  useEffect(() => subscribeToAuth((next) => {
    setSession(next);
    setAuthLoading(false);
    if (next?.profileError) setAuthError(`Signed in, but the account profile could not be loaded: ${next.profileError}`);
    else if (next?.profileMissing) setAuthError('Signed in, but no union profile exists for this account. Complete a membership application.');
    else setAuthError('');
  }), []);

  const login = useCallback(async (email, password) => {
    setAuthError('');
    try {
      const next = await signIn(email, password);
      if (next.mfaRequired) {
        setSession(null);
        setPendingMfa(next.challenge);
        return { ok: true, mfaRequired: true };
      }
      setSession(next);
      return { ok: true, session: next };
    } catch (error) {
      const messages = {
        'auth/invalid-credential': 'That email and password combination is not recognised.',
        'auth/user-disabled': 'This account is disabled. Contact the union office.',
        'auth/too-many-requests': 'Too many attempts. Wait a moment and try again.'
      };
      const message = messages[error.code] || error.message || 'Sign-in failed. Please try again.';
      setAuthError(message);
      return { ok: false, error: message };
    }
  }, []);

  const loginWithGoogle = useCallback(async () => {
    setAuthError('');
    try {
      const next = await signInWithGoogle();
      if (next.mfaRequired) {
        setSession(null);
        setPendingMfa(next.challenge);
        return { ok: true, mfaRequired: true };
      }
      setSession(next);
      return { ok: true, session: next };
    } catch (error) {
      const messages = {
        'auth/popup-closed-by-user': 'Google sign-in was closed before it finished.',
        'auth/popup-blocked': 'Your browser blocked the Google sign-in window. Allow pop-ups and try again.',
        'auth/unauthorized-domain': 'This website domain is not authorized for Firebase sign-in.',
        'auth/account-exists-with-different-credential':
          'That email already has a union account with a password. Sign in with your email and password instead.',
        'auth/credential-already-in-use':
          'That Google account is already attached to another union account. Call the member line for help.',
        'auth/operation-not-allowed': 'Google sign-in is not enabled for this project yet.',
        'auth/network-request-failed': 'Could not reach Google. Check your connection and try again.'
      };
      const message = messages[error.code] || error.message || 'Google sign-in failed. Please try again.';
      setAuthError(message);
      return { ok: false, error: message };
    }
  }, []);

  const beginMfa = useCallback(async (purpose = 'login') => {
    setAuthError('');
    try {
      const challenge = await beginEmailMfa(purpose);
      setSession(null);
      setPendingMfa(challenge);
      return { ok: true, challenge };
    } catch (error) {
      const message = error.message || 'Could not send a verification code.';
      setAuthError(message);
      return { ok: false, error: message };
    }
  }, []);

  const verifyMfa = useCallback(async (code, challenge = pendingMfa) => {
    setAuthError('');
    if (!challenge) return { ok: false, error: 'Start sign-in again to request a new code.' };
    try {
      const next = await completeEmailMfa(challenge, code);
      setSession(next);
      setPendingMfa(null);
      return { ok: true, session: next, purpose: challenge.purpose };
    } catch (error) {
      const message = error.message || 'Could not verify the code.';
      setAuthError(message);
      return { ok: false, error: message };
    }
  }, [pendingMfa]);

  const cancelMfa = useCallback(() => {
    setPendingMfa(null);
    setAuthError('');
  }, []);

  const logout = useCallback(async () => {
    await signOut();
    setSession(null);
    setPendingMfa(null);
    setAuthError('');
  }, []);

  const value = useMemo(
    () => ({
      session,
      pendingMfa,
      authLoading,
      authError,
      login,
      loginWithGoogle,
      beginMfa,
      verifyMfa,
      cancelMfa,
      logout
    }),
    [session, pendingMfa, authLoading, authError, login, loginWithGoogle, beginMfa, verifyMfa, cancelMfa, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
