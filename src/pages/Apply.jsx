import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import PageHero from '../components/PageHero.jsx';
import Field from '../components/Field.jsx';
import GoogleButton from '../components/GoogleButton.jsx';
import EmailMfaForm from '../components/EmailMfaForm.jsx';
import ApplyAside from '../components/ApplyAside.jsx';
import Icon from '../components/Icon.jsx';
import { DEMO_MODE, TIER_BY_ID } from '../config.js';
import {
  applicationAuthMessage,
  EMPTY_APPLICANT_STEP,
  tierFromQuery,
  validateApplicantStep
} from '../lib/applications.js';
import {
  checkApplicantVerification,
  getApplicantProgress,
  resendApplicantVerification,
  sendApplicantOtp,
  startApplicantAccount,
  startApplicantWithGoogle
} from '../lib/auth.js';
import { useAuth } from '../context/authContext.js';
import { useToast } from '../context/ToastContext.jsx';

export default function Apply() {
  const { session, verifyMfa, logout } = useAuth();
  const navigate = useNavigate();
  const { push } = useToast();
  const [searchParams] = useSearchParams();
  const requestedTier = TIER_BY_ID[searchParams.get('tier')] ? searchParams.get('tier') : '';
  const tier = tierFromQuery(requestedTier);

  const [form, setForm] = useState(EMPTY_APPLICANT_STEP);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [stage, setStage] = useState('form');
  const [applicant, setApplicant] = useState(null);
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [verifyError, setVerifyError] = useState('');
  const [otpChallenge, setOtpChallenge] = useState(null);
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpError, setOtpError] = useState('');

  const member = session?.role === 'member' && !session.profileMissing ? session : null;
  const isStaff = session?.role === 'staff' && !session.profileMissing;

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = window.setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (DEMO_MODE || session) return undefined;
    let cancelled = false;
    getApplicantProgress()
      .then((progress) => {
        if (cancelled || !progress) return;
        if (progress.stage === 'verified') {
          navigate(`/apply/details?tier=${tier}`, { replace: true });
          return;
        }
        if (progress.stage === 'verify-link') {
          setApplicant({
            uid: progress.uid,
            email: progress.email,
            name: progress.name
          });
          setStage('verify-link');
          setCooldown(60);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // Only check once when the applicant page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = (key) => (event) => {
    setForm((current) => ({ ...current, [key]: event.target.value }));
    setFormError('');
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setFormError('');
    const next = validateApplicantStep(form);
    setErrors(next);
    if (Object.keys(next).length) return;

    if (DEMO_MODE) {
      navigate(`/apply/details?tier=${tier}`, {
        state: {
          demo: true,
          name: form.name.trim(),
          email: form.email.trim().toLowerCase(),
          password: form.password
        }
      });
      return;
    }

    setBusy(true);
    try {
      const result = await startApplicantAccount(form);
      if (result.verified) {
        navigate(`/apply/details?tier=${tier}`);
        return;
      }
      setApplicant(result);
      setStage('verify-link');
      setCooldown(60);
      setVerifyError('');
      push('Verification email sent. Open the link to continue.', 'success');
    } catch (error) {
      const message = applicationAuthMessage(
        error,
        'We could not start your application. Check the form and try again.'
      );
      setFormError(message);
      if (
        error?.code === 'auth/email-already-in-use' ||
        /already exists|already has an account/i.test(message)
      ) {
        setErrors((current) => ({ ...current, email: message }));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    if (googleBusy) return;
    setFormError('');
    setGoogleBusy(true);
    try {
      await startApplicantWithGoogle();
      navigate(`/apply/details?tier=${tier}`);
    } catch (error) {
      const message = applicationAuthMessage(error, 'Google sign-in failed. Please try again.');
      setFormError(message);
      push(message, 'error');
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleCheckVerification = async () => {
    if (verificationBusy) return;
    setVerifyError('');
    setVerificationBusy(true);
    try {
      const result = await checkApplicantVerification();
      if (!result.verified) {
        setVerifyError(
          'We could not see a verified email yet. Open the link in your inbox, then try again.'
        );
        return;
      }
      navigate(`/apply/details?tier=${tier}`, { replace: true });
    } catch (error) {
      if (/already exists/i.test(error?.message || '')) {
        setStage('form');
        setApplicant(null);
        setFormError(error.message);
        setErrors({ email: error.message });
        return;
      }
      setVerifyError(applicationAuthMessage(error));
    } finally {
      setVerificationBusy(false);
    }
  };

  const handleResendLink = async () => {
    if (resendBusy || cooldown > 0) return;
    setVerifyError('');
    setResendBusy(true);
    try {
      await resendApplicantVerification();
      setCooldown(60);
      push('Verification email sent again.', 'success');
    } catch (error) {
      setVerifyError(
        applicationAuthMessage(error, 'The verification email could not be sent. Try again shortly.')
      );
    } finally {
      setResendBusy(false);
    }
  };

  const handleSendOtp = async () => {
    if (resendBusy) return;
    setVerifyError('');
    setResendBusy(true);
    try {
      const challenge = await sendApplicantOtp();
      setOtpChallenge(challenge);
      setOtpError('');
      setStage('verify-otp');
      push('A six-digit code has been sent to your email.', 'success');
    } catch (error) {
      setVerifyError(
        applicationAuthMessage(
          error,
          'Email codes are not available right now. Use the verification link instead.'
        )
      );
    } finally {
      setResendBusy(false);
    }
  };

  const handleOtpVerify = async (code) => {
    if (otpBusy) return;
    setOtpError('');
    setOtpBusy(true);
    try {
      const result = await verifyMfa(code, otpChallenge);
      if (!result.ok) {
        setOtpError(result.error);
        return;
      }
      if (result.session?.profileMissing) {
        navigate(`/apply/details?tier=${tier}`, { replace: true });
        return;
      }
      push('You already have a union account. Opening your account…', 'success');
      navigate(result.session?.role === 'staff' ? '/admin' : '/portal', { replace: true });
    } catch (error) {
      setOtpError(error?.message || 'Could not verify the code.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleCancelOtp = () => {
    setOtpChallenge(null);
    setOtpError('');
    setStage('form');
  };

  const handleResetAccount = async () => {
    await logout().catch(() => {});
    setStage('form');
    setApplicant(null);
    setOtpChallenge(null);
    setForm(EMPTY_APPLICANT_STEP);
    setErrors({});
    setFormError('');
    setVerifyError('');
    setOtpError('');
    setCooldown(0);
  };

  let content;

  if (member) {
    if (member.memberStatus === 'pending') {
      content = (
        <div className="card join-signed-in">
          <span className="empty-icon"><Icon name="clock" size={26} /></span>
          <h2>Your application is awaiting approval</h2>
          <p>
            The membership office is checking the details for {session.email}. Your member
            number activates once the application is approved.
          </p>
          <div className="join-signed-in-actions">
            <Link to="/portal" className="btn btn-outline">View application status</Link>
          </div>
        </div>
      );
    } else {
      content = (
        <div className="card join-signed-in">
          <span className="empty-icon"><Icon name="checkCircle" size={26} /></span>
          <h2>You are already a member</h2>
          <p>
            Your membership is linked to {session.email}. Manage your profile, dues and alerts
            from the member portal.
          </p>
          <div className="join-signed-in-actions">
            <Link to="/portal" className="btn btn-primary">
              Open my portal <Icon name="arrowRight" size={16} />
            </Link>
            <Link to="/portal/dues" className="btn btn-outline">View my dues</Link>
          </div>
        </div>
      );
    }
  } else if (isStaff) {
    content = (
      <div className="card join-signed-in">
        <span className="empty-icon"><Icon name="shield" size={26} /></span>
        <h2>You are signed in as union staff</h2>
        <p>
          Staff accounts manage the register from the admin workspace. Sign out first if you
          need to submit a membership application for a driver.
        </p>
        <div className="join-signed-in-actions">
          <Link to="/admin" className="btn btn-primary">
            Open the admin workspace <Icon name="arrowRight" size={16} />
          </Link>
        </div>
      </div>
    );
  } else if (session?.profileMissing) {
    content = (
      <div className="card join-signed-in">
        <span className="empty-icon"><Icon name="checkCircle" size={26} /></span>
        <span className="eyebrow">Step 1 of 2 complete</span>
        <h2>Email verified</h2>
        <p>
          Continue to add your phone, membership tier, vehicle and emergency contact details.
          The office reviews them before your portal opens.
        </p>
        <div className="join-signed-in-actions">
          <Link to={`/apply/details?tier=${tier}`} className="btn btn-primary">
            Continue application <Icon name="arrowRight" size={16} />
          </Link>
          <button type="button" className="btn btn-ghost" onClick={handleResetAccount}>
            Use a different account
          </button>
        </div>
      </div>
    );
  } else if (stage === 'verify-otp') {
    const email = otpChallenge?.email || applicant?.email || form.email;
    content = (
      <div className="card join-form-card">
        <div className="inline-note inline-note-info">
          <Icon name="mail" size={16} />
          <span>We sent a six-digit code to {email}. It expires in 10 minutes.</span>
        </div>
        <EmailMfaForm
          email={email}
          error={otpError}
          busy={otpBusy}
          onVerify={handleOtpVerify}
          onCancel={handleCancelOtp}
          title="Verify your email"
          description={`Enter the six-digit code sent to ${email}.`}
          cancelLabel="Start over"
        />
      </div>
    );
  } else if (stage === 'verify-link') {
    content = (
      <div className="card join-form-card">
        <div className="card-head">
          <div>
            <span className="eyebrow">Application · step 1 of 2</span>
            <h2>Check your inbox</h2>
            <p>
              We sent a verification link to <strong>{applicant?.email || form.email}</strong>.
              Open the link, then come back here to continue.
            </p>
          </div>
          <span className="card-chip">Verify email</span>
        </div>

        {verifyError && (
          <div className="form-error" role="alert">
            <Icon name="alert" size={16} /> {verifyError}
          </div>
        )}

        <div className="apply-verify-actions">
          <button
            type="button"
            className="btn btn-primary btn-lg btn-block"
            onClick={handleCheckVerification}
            disabled={verificationBusy}
          >
            {verificationBusy ? 'Checking…' : "I've verified my email"}{' '}
            <Icon name="arrowRight" size={17} />
          </button>

          <button
            type="button"
            className="btn btn-outline btn-block"
            onClick={handleResendLink}
            disabled={resendBusy || cooldown > 0}
          >
            {resendBusy
              ? 'Sending…'
              : cooldown > 0
                ? `Resend verification email in ${cooldown}s`
                : 'Resend verification email'}
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-block"
            onClick={handleSendOtp}
            disabled={resendBusy}
          >
            Email me a 6-digit code instead
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-block"
            onClick={handleResetAccount}
            disabled={verificationBusy || resendBusy}
          >
            Use a different email
          </button>
        </div>

        <p className="join-terms">
          The verification link is sent by Firebase at no cost. If it has not arrived after a
          minute, check your spam folder, resend it, or request a six-digit code instead.
        </p>
      </div>
    );
  } else {
    content = (
      <>
        {!DEMO_MODE && (
          <div className="card join-google">
            <div className="join-google-copy">
              <span className="eyebrow">Fast track</span>
              <h2>Apply with Google</h2>
              <p>
                Use your Google name and email. Google already verifies your email, so you go
                straight to step 2.
              </p>
            </div>
            <GoogleButton
              onClick={handleGoogle}
              disabled={googleBusy}
              label={googleBusy ? 'Opening Google…' : 'Continue with Google'}
            />
          </div>
        )}

        <form className="card join-form-card" onSubmit={handleSubmit} noValidate>
          <div className="card-head">
            <div>
              <span className="eyebrow">Application · step 1 of 2</span>
              <h2>Start with the basics</h2>
              <p>
                Just your name, email and a password. We will verify your email next, then ask
                for your vehicle and emergency contact.
              </p>
            </div>
            <span className="card-chip">Ghana</span>
          </div>

          {formError && (
            <div className="form-error" role="alert">
              <Icon name="alert" size={16} /> {formError}
            </div>
          )}

          <fieldset className="form-section">
            <legend><span className="form-step">1</span> Account</legend>
            <div className="form-grid">
              <Field label="Full name" htmlFor="apply-name" required error={errors.name}>
                <input
                  id="apply-name"
                  value={form.name}
                  onChange={update('name')}
                  placeholder="e.g. Kofi Mensah"
                  autoComplete="name"
                />
              </Field>
              <Field label="Email" htmlFor="apply-email" required error={errors.email}>
                <input
                  id="apply-email"
                  type="email"
                  value={form.email}
                  onChange={update('email')}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              </Field>
              <Field
                label="Create a password"
                htmlFor="apply-password"
                required
                error={errors.password}
                hint="You will use this to sign in once your application is approved."
              >
                <input
                  id="apply-password"
                  type="password"
                  value={form.password}
                  onChange={update('password')}
                  placeholder="At least 6 characters"
                  autoComplete="new-password"
                />
              </Field>
            </div>
          </fieldset>

          {requestedTier && TIER_BY_ID[requestedTier] && (
            <p className="join-terms">
              Selected tier: <strong>{TIER_BY_ID[requestedTier].name}</strong>. You can change
              this in step 2.
            </p>
          )}

          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
            {busy ? 'Sending verification email…' : 'Continue and verify email'}{' '}
            <Icon name="arrowRight" size={17} />
          </button>
          <p className="join-terms">
            By applying you agree to the union’s member handbook and dues schedule.{' '}
            {DEMO_MODE
              ? 'This demo stores your details in this browser only.'
              : 'We only ask for vehicle and emergency details after your email is verified.'}
          </p>
          <p className="join-terms">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </form>
      </>
    );
  }

  return (
    <>
      <PageHero
        eyebrow="Membership application"
        title="Start with just the basics."
        description="Create your account with your name, email and a password. Verify your email, then tell us about your vehicle and emergency contact."
      >
        <div className="page-hero-actions">
          <Link to="/membership" className="btn btn-outline">
            Compare tiers <Icon name="arrowRight" size={16} />
          </Link>
          <Link to="/login" className="btn btn-outline">Member login</Link>
        </div>
      </PageHero>

      <section className="section">
        <div className="container join-layout">
          <div className="join-main">{content}</div>
          <ApplyAside />
        </div>
      </section>
    </>
  );
}
