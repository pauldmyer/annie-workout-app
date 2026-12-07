import { useEffect, useState } from 'react';
import { Brand, go } from '../App';
import { acceptInvite, ApiError, getInvite, requestCode, verifyCode } from '../store';

// Sign-in by 6-digit email code (not a magic link): on iOS a Home Screen app keeps its own
// cookies, so the code must be typed where the app will be used (docs/product-spec.md §Auth).

function CodeStep({ email, testCode: firstTestCode, onBack, onDone, resend }: { email: string; testCode?: string; onBack: () => void; onDone: () => void; resend: () => Promise<{ testCode?: string }> }) {
  const [code, setCode] = useState('');
  // Trial versions only: no email leaves them, so the server hands the code back to show here.
  const [testCode, setTestCode] = useState(firstTestCode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const ok = /^\d{6}$/.test(code.trim());
  return (
    <form className="form" onSubmit={async (e) => {
      e.preventDefault();
      if (!ok || busy) return;
      setBusy(true); setError('');
      try { await verifyCode(email, code.trim()); onDone(); } catch (err) { setError(err instanceof Error ? err.message : 'That didn’t work.'); } finally { setBusy(false); }
    }}>
      <p>We emailed a 6-digit code to <strong>{email}</strong>. It works for 10 minutes.</p>
      {testCode && <p className="test-code" role="status" data-testid="test-code">Test version: your code is <strong>{testCode}</strong></p>}
      <label className="field"><span>Code</span>
        <input value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" autoFocus placeholder="123456" data-testid="code" />
      </label>
      {error && <p className="warn-text" role="alert">{error}</p>}
      {note && <p className="hint" role="status">{note}</p>}
      <button className="btn primary block-btn" disabled={!ok || busy} data-testid="verify">{busy ? 'Checking…' : 'Sign in'}</button>
      <div className="form-actions">
        <button type="button" className="btn ghost" onClick={onBack}>Use a different email</button>
        <button type="button" className="btn ghost" onClick={async () => { setError(''); try { setTestCode((await resend()).testCode); setNote('A new code is on its way.'); } catch (err) { setError(err instanceof Error ? err.message : 'Couldn’t send.'); } }}>Send a new code</button>
      </div>
    </form>
  );
}

export function SignIn() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<{ testCode?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ok = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
  return (
    <main className="center-page">
      <div className="empty-card signin">
        <Brand />
        <h1>Sign in</h1>
        {!sent ? (
          <form className="form" onSubmit={async (e) => {
            e.preventDefault();
            if (!ok || busy) return;
            setBusy(true); setError('');
            try { setSent(await requestCode(email.trim())); } catch (err) { setError(err instanceof Error ? err.message : 'Couldn’t send a code.'); } finally { setBusy(false); }
          }}>
            <label className="field"><span>Your email</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" placeholder="name@example.com" data-testid="email" />
            </label>
            {error && <p className="warn-text" role="alert">{error}</p>}
            <button className="btn primary block-btn" disabled={!ok || busy} data-testid="send-code">{busy ? 'Sending…' : 'Email me a code'}</button>
            <p className="hint">New here? Use the invite link Annie sent you.</p>
          </form>
        ) : (
          <CodeStep email={email.trim()} testCode={sent.testCode} onBack={() => setSent(null)} onDone={() => go('/')} resend={() => requestCode(email.trim())} />
        )}
      </div>
    </main>
  );
}

export function InvitePage({ token }: { token: string }) {
  const [invite, setInvite] = useState<{ name: string } | 'loading' | 'gone' | 'missing'>('loading');
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<'email' | 'code' | 'joined'>('email');
  const [testCode, setTestCode] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    getInvite(token).then(setInvite).catch((e) => setInvite(e instanceof ApiError && e.status === 410 ? 'gone' : 'missing'));
  }, [token]);
  const ok = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());

  if (invite === 'loading') return <main className="center-page" aria-busy="true"><Brand /></main>;
  if (invite === 'gone' || invite === 'missing') {
    return (
      <main className="center-page">
        <div className="empty-card">
          <Brand />
          <h1>{invite === 'gone' ? 'This invite has expired' : 'Invite not found'}</h1>
          <p className="muted">Invites work once, for 7 days. Ask Annie to send you a new one. Already joined? Sign in with your email.</p>
          <a className="btn primary" href="#/">Sign in</a>
        </div>
      </main>
    );
  }
  return (
    <main className="center-page">
      <div className="empty-card signin">
        <Brand />
        {step === 'joined' ? (
          <>
            <h1>You’re in</h1>
            <p>Keep Annie’s workouts one tap away:</p>
            <ol className="steps">
              <li>In Safari, tap <strong>Share</strong>.</li>
              <li>Tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</li>
              <li>Open the new icon and sign in once more with your email. The Home Screen app keeps its own sign-in.</li>
            </ol>
            <a className="btn primary block-btn" href="#/today" data-testid="go-today">Go to Today</a>
          </>
        ) : (
          <>
            <h1>Hi {invite.name.split(' ')[0]}</h1>
            <p>Annie invited you to her workouts. Confirm your email to join.</p>
            {step === 'email' ? (
              <form className="form" onSubmit={async (e) => {
                e.preventDefault();
                if (!ok || busy) return;
                setBusy(true); setError('');
                try { setTestCode((await acceptInvite(token, email.trim())).testCode); setStep('code'); } catch (err) { setError(err instanceof Error ? err.message : 'That didn’t work.'); } finally { setBusy(false); }
              }}>
                <label className="field"><span>The email Annie used</span>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" data-testid="email" />
                </label>
                {error && <p className="warn-text" role="alert">{error}</p>}
                <button className="btn primary block-btn" disabled={!ok || busy} data-testid="send-code">{busy ? 'Sending…' : 'Email me a code'}</button>
              </form>
            ) : (
              <CodeStep email={email.trim()} testCode={testCode} onBack={() => setStep('email')} onDone={() => setStep('joined')} resend={() => acceptInvite(token, email.trim())} />
            )}
          </>
        )}
      </div>
    </main>
  );
}
