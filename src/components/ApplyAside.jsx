import Icon from './Icon.jsx';
import { BRAND } from '../config.js';

const JOIN_STEPS = [
  {
    icon: 'fileText',
    title: 'Create your account',
    copy: 'Start with your name, email and a password.'
  },
  {
    icon: 'idCard',
    title: 'Verify your email',
    copy: 'Click the link we send you, or ask for a six-digit code instead.'
  },
  {
    icon: 'checkCircle',
    title: 'Add vehicle details',
    copy: 'Tell us what you drive and how to reach you. The office reviews it within two working days.'
  }
];

export default function ApplyAside() {
  return (
    <aside className="join-aside">
      <div className="card join-steps-card">
        <div className="card-head">
          <div>
            <h3>What happens next</h3>
            <p>From application to member card.</p>
          </div>
        </div>
        <ol className="join-steps">
          {JOIN_STEPS.map((step, index) => (
            <li key={step.title}>
              <span className="step-icon"><Icon name={step.icon} size={20} /></span>
              <div>
                <strong>{index + 1}. {step.title}</strong>
                <span>{step.copy}</span>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="card join-help-card">
        <h3>Need help applying?</h3>
        <p>
          The membership desk is open weekdays. Call and we will complete the form with you over
          the phone.
        </p>
        <a href={`tel:${BRAND.memberLine.replace(/\s/g, '')}`} className="join-help-link">
          <Icon name="phone" size={16} /> {BRAND.memberLine}
        </a>
        <a href={`mailto:${BRAND.email}`} className="join-help-link">
          <Icon name="mail" size={16} /> {BRAND.email}
        </a>
        <p className="join-help-hours">
          <Icon name="clock" size={14} /> {BRAND.hours}
        </p>
      </div>
    </aside>
  );
}
