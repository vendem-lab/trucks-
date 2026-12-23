import { useState } from 'react';
import Field from './Field.jsx';
import Icon from './Icon.jsx';

export default function EmailMfaForm({
  email,
  error,
  busy = false,
  onVerify,
  onCancel,
  title = 'Check your email',
  description = '',
  cancelLabel = 'Cancel sign-in'
}) {
  const [code, setCode] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    await onVerify(code);
  };

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <div>
        <h3>{title}</h3>
        <p>{description || `Enter the six-digit sign-in code sent to ${email}.`}</p>
      </div>
      <Field label="Verification code" htmlFor="email-mfa-code" required>
        <input
          id="email-mfa-code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="000000"
          required
        />
      </Field>
      {error && (
        <div className="form-error" role="alert">
          <Icon name="alert" size={16} /> {error}
        </div>
      )}
      <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy || code.length !== 6}>
        {busy ? 'Verifying…' : 'Verify and continue'}
      </button>
      <button type="button" className="btn btn-ghost btn-block" onClick={onCancel} disabled={busy}>
        {cancelLabel}
      </button>
    </form>
  );
}
