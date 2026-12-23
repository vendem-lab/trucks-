import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import PageHero from '../components/PageHero.jsx';
import Field from '../components/Field.jsx';
import Icon from '../components/Icon.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import ApplyAside from '../components/ApplyAside.jsx';
import { BRAND, DEMO_MODE, REGIONS, TIERS, TIER_BY_ID, VEHICLE_TYPES } from '../config.js';
import {
  applicationAuthMessage,
  EMPTY_APPLICATION_DETAILS,
  normalizeApplicationDetails,
  tierFromQuery,
  validateApplicationDetails
} from '../lib/applications.js';
import { createMemberAccount, getApplyApplicant, submitMemberApplication } from '../lib/auth.js';
import { useAuth } from '../context/authContext.js';
import { useToast } from '../context/ToastContext.jsx';

export default function ApplyDetails() {
  const location = useLocation();
  const navigate = useNavigate();
  const { session, logout } = useAuth();
  const { push } = useToast();
  const [searchParams] = useSearchParams();
  const requestedTier = TIER_BY_ID[searchParams.get('tier')] ? searchParams.get('tier') : '';
  const tier = tierFromQuery(requestedTier);
  const demoDraft = DEMO_MODE ? location.state?.demo || null : null;

  const [applicant, setApplicant] = useState(null);
  const [checking, setChecking] = useState(true);
  const [blocked, setBlocked] = useState('');
  const [form, setForm] = useState(() => ({ ...EMPTY_APPLICATION_DETAILS, tier }));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);

  useEffect(() => {
    let cancelled = false;
    if (DEMO_MODE) {
      if (!demoDraft?.email || !demoDraft?.name || !demoDraft?.password) {
        navigate('/apply', { replace: true });
        return undefined;
      }
      setApplicant({ name: demoDraft.name, email: demoDraft.email });
      setChecking(false);
      return undefined;
    }

    getApplyApplicant()
      .then((result) => {
        if (cancelled) return;
        if (!result) {
          setBlocked('unverified');
        } else if (result.existingAccount) {
          setBlocked('existing');
        } else {
          setApplicant(result);
        }
        setChecking(false);
      })
      .catch(() => {
        if (cancelled) return;
        setBlocked('unverified');
        setChecking(false);
      });

    return () => {
      cancelled = true;
    };
    // Applicant identity is checked once when the page opens.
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

  const handleCancel = async () => {
    if (!DEMO_MODE) await logout().catch(() => {});
    navigate('/apply', { replace: true });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (busy || !applicant) return;
    setFormError('');
    const clean = normalizeApplicationDetails(form);
    const next = validateApplicationDetails(clean);
    setErrors(next);
    if (Object.keys(next).length) {
      push('Check the highlighted fields before submitting.', 'error');
      return;
    }

    const payload = {
      ...clean,
      name: applicant.name,
      email: applicant.email
    };

    setBusy(true);
    try {
      const member = DEMO_MODE
        ? await createMemberAccount({ ...payload, password: demoDraft.password })
        : await submitMemberApplication(payload);
      if (!member) throw new Error('Could not submit the application.');
      setCreated(member);
      push('Application received. Your account is pending office approval.', 'success');
    } catch (error) {
      setFormError(
        applicationAuthMessage(error, 'We could not submit your application. Check the form and try again.')
      );
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    const firstName = String(created.name || 'member').split(' ')[0];
    return (
      <section className="section">
        <div className="container container-narrow">
          <div className="card application-success">
            <span className="quote-success-icon">
              <Icon name="checkCircle" size={30} />
            </span>
            <span className="eyebrow">Application received</span>
            <h2>Welcome to the union, {firstName}.</h2>
            <p>
              Your application is with the membership office. We verify licence and vehicle
              details within two working days, then your member number activates.
            </p>
            <dl className="application-receipt">
              <div><dt>Member number</dt><dd>{created.memberNumber}</dd></div>
              <div><dt>Tier</dt><dd>{TIER_BY_ID[created.tier]?.name || '—'}</dd></div>
              <div><dt>Status</dt><dd><StatusBadge status={created.status} /></dd></div>
              <div><dt>Sign-in email</dt><dd>{created.email}</dd></div>
            </dl>
            <div className="application-success-actions">
              <Link to="/login" className="btn btn-primary">
                Sign in after approval <Icon name="arrowRight" size={16} />
              </Link>
              <Link to="/loads" className="btn btn-outline">Browse the load board</Link>
            </div>
            <p className="application-help">
              Need to change something? Call the member line on {BRAND.memberLine} and quote your
              member number.
            </p>
          </div>
        </div>
      </section>
    );
  }

  if (checking) {
    return (
      <section className="section">
        <div className="container container-narrow">
          <div className="card join-signed-in">
            <span className="empty-icon"><Icon name="clock" size={26} /></span>
            <h2>Checking your email verification…</h2>
            <p>We are confirming that your email address is verified before continuing.</p>
          </div>
        </div>
      </section>
    );
  }

  if (blocked) {
    const destination =
      session?.role === 'staff'
        ? '/admin'
        : session?.role === 'member' && !session.profileMissing
          ? '/portal'
          : '/login';
    return (
      <section className="section">
        <div className="container container-narrow">
          <div className="card join-signed-in">
            <span className="empty-icon">
              <Icon name={blocked === 'existing' ? 'idCard' : 'mail'} size={26} />
            </span>
            <h2>
              {blocked === 'existing'
                ? 'You already have a union account'
                : 'Verify your email to continue'}
            </h2>
            <p>
              {blocked === 'existing'
                ? 'This account already has a union profile. Sign in instead of applying again.'
                : 'Enter your name, email and password on the first step and verify your email with the link or code we send you.'}
            </p>
            <div className="join-signed-in-actions">
              <Link
                to={blocked === 'existing' ? destination : '/apply'}
                className="btn btn-primary"
              >
                {blocked === 'existing' ? 'Sign in' : 'Start or verify application'}{' '}
                <Icon name="arrowRight" size={16} />
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <>
      <PageHero
        eyebrow="Membership application · step 2 of 2"
        title="Tell us about you and your vehicle."
        description="Your email is verified. These details go to the membership office so they can check your licence and vehicle before activating your membership."
      >
        <div className="page-hero-actions">
          <button type="button" className="btn btn-outline" onClick={handleCancel} disabled={busy}>
            Start over
          </button>
        </div>
      </PageHero>

      <section className="section">
        <div className="container join-layout">
          <div className="join-main">
            <form className="card join-form-card" onSubmit={handleSubmit} noValidate>
              <div className="card-head">
                <div>
                  <span className="eyebrow">Application · step 2 of 2</span>
                  <h2>Vehicle &amp; contact details</h2>
                  <p>All fields are required unless marked otherwise.</p>
                </div>
                <span className="card-chip">Ghana</span>
              </div>

              <div className="inline-note inline-note-info">
                <Icon name="checkCircle" size={16} />
                <span>
                  Email verified: <strong>{applicant?.email}</strong>
                </span>
              </div>

              {formError && (
                <div className="form-error" role="alert">
                  <Icon name="alert" size={16} /> {formError}
                </div>
              )}

              <fieldset className="form-section">
                <legend><span className="form-step">1</span> Contact</legend>
                <div className="form-grid">
                  <Field label="Phone" htmlFor="apply-phone" required error={errors.phone}>
                    <input
                      id="apply-phone"
                      type="tel"
                      value={form.phone}
                      onChange={update('phone')}
                      placeholder="+233 24 000 0000"
                      autoComplete="tel"
                    />
                  </Field>
                </div>
              </fieldset>

              <fieldset className="form-section">
                <legend><span className="form-step">2</span> Membership &amp; vehicle</legend>
                <div className="form-grid">
                  <Field label="Membership tier" htmlFor="apply-tier" required error={errors.tier}>
                    <select id="apply-tier" value={form.tier} onChange={update('tier')}>
                      {TIERS.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.name} — GH₵{option.price}/month
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Region" htmlFor="apply-region" required error={errors.region}>
                    <select id="apply-region" value={form.region} onChange={update('region')}>
                      {REGIONS.map((region) => (
                        <option key={region} value={region}>{region}</option>
                      ))}
                    </select>
                  </Field>
                  <Field
                    label="City or town"
                    htmlFor="apply-city"
                    required
                    error={errors.city}
                  >
                    <input
                      id="apply-city"
                      value={form.city}
                      onChange={update('city')}
                      placeholder="e.g. Tema"
                    />
                  </Field>
                  <Field
                    label="Vehicle type"
                    htmlFor="apply-vehicle"
                    required
                    error={errors.vehicleType}
                  >
                    <select
                      id="apply-vehicle"
                      value={form.vehicleType}
                      onChange={update('vehicleType')}
                    >
                      {VEHICLE_TYPES.map((type) => (
                        <option key={type} value={type}>{type}</option>
                      ))}
                    </select>
                  </Field>
                  <Field
                    label="Vehicle registration"
                    htmlFor="apply-plate"
                    required
                    error={errors.vehiclePlate}
                  >
                    <input
                      id="apply-plate"
                      value={form.vehiclePlate}
                      onChange={update('vehiclePlate')}
                      placeholder="e.g. GT 4821-24"
                    />
                  </Field>
                  <Field
                    label="Licence number"
                    htmlFor="apply-licence"
                    required
                    error={errors.licenseNumber}
                  >
                    <input
                      id="apply-licence"
                      value={form.licenseNumber}
                      onChange={update('licenseNumber')}
                      placeholder="e.g. DL-448201"
                    />
                  </Field>
                </div>
              </fieldset>

              <fieldset className="form-section">
                <legend><span className="form-step">3</span> Emergency contact</legend>
                <div className="form-grid">
                  <Field
                    label="Contact name"
                    htmlFor="apply-emergency-name"
                    required
                    error={errors.emergencyName}
                  >
                    <input
                      id="apply-emergency-name"
                      value={form.emergencyName}
                      onChange={update('emergencyName')}
                      placeholder="e.g. Efua Mensah"
                    />
                  </Field>
                  <Field
                    label="Contact phone"
                    htmlFor="apply-emergency-phone"
                    required
                    error={errors.emergencyPhone}
                  >
                    <input
                      id="apply-emergency-phone"
                      type="tel"
                      value={form.emergencyPhone}
                      onChange={update('emergencyPhone')}
                      placeholder="+233 24 000 0000"
                    />
                  </Field>
                </div>
                <Field
                  label="Anything else we should know?"
                  htmlFor="apply-notes"
                  hint="Optional — routes, experience or support you need."
                  error={errors.notes}
                >
                  <textarea
                    id="apply-notes"
                    rows="3"
                    value={form.notes}
                    onChange={update('notes')}
                    placeholder="e.g. I run Accra–Kumasi most weeks and want fuel rebate details."
                  />
                </Field>
              </fieldset>

              <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
                {busy ? 'Submitting…' : 'Submit application'}{' '}
                <Icon name="arrowRight" size={17} />
              </button>
              <p className="join-terms">
                By submitting you agree to the union’s member handbook and dues schedule.{' '}
                {DEMO_MODE
                  ? 'This demo stores your details in this browser only.'
                  : 'Your details are sent securely to the union office for review.'}
              </p>
            </form>
          </div>
          <ApplyAside />
        </div>
      </section>
    </>
  );
}
