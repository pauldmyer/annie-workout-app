import { useEffect, useState } from 'react';
import { Brand, go } from '../App';
import { InstallHint, appleMobile, standalone } from '../pwa/InstallHint';
import { acceptInvite, ApiError, getInvite, requestCode, verifyCode } from '../store';

// Sign-in by 6-digit email code (not a magic link): on iOS a Home Screen app keeps its own
// cookies, so the code must be typed where the app will be used (docs/product-spec.md §Auth).
// One code per iPhone client: the invite page in iPhone/iPad Safari asks them to add the app to the
// Home Screen first; inside it, normal sign-in with the invited address joins them.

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
            <p className="hint">New here? Use the email address Annie invited.</p>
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
  // iPhone/iPad Safari: add to the Home Screen first and join there (one code). "Continue in Safari" skips it.
  const [inSafari, setInSafari] = useState(false);
  const iosBrowser = appleMobile() && !standalone();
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
            {iosBrowser ? (
              <>
                {/* Only here does a second sign-in still apply: they chose to join in Safari, and the Home Screen app keeps its own. */}
                <p>Keep Annie’s workouts one tap away:</p>
                <ol className="steps">
                  <li>Tap <strong>Share</strong>.</li>
                  <li>Tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</li>
                  <li>Open the new icon and sign in with your email. The Home Screen app keeps its own sign-in.</li>
                </ol>
              </>
            ) : (
              <>
                <p>Annie’s workouts for you and the class are on Today.</p>
                <InstallHint />
              </>
            )}
            <a className="btn primary block-btn" href="#/today" data-testid="go-today">Go to Today</a>
          </>
        ) : (
          <>
            <h1>Hi {invite.name.split(' ')[0]}</h1>
            {iosBrowser && !inSafari && step === 'email' ? (
              <div data-testid="home-screen-first">
                <p>Annie invited you to her workouts. Add the app to your Home Screen first, so you only sign in once:</p>
                <ol className="steps">
                  <li>Tap <strong>Share</strong> in Safari.</li>
                  <li>Tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</li>
                  <li>Open the new <strong>Annie</strong> icon and sign in with the email Annie used. Your invite is waiting there.</li>
                </ol>
                <p className="hint center"><button type="button" className="link tap" onClick={() => setInSafari(true)} data-testid="continue-in-safari">Continue in Safari instead</button></p>
              </div>
            ) : step === 'email' ? (
              <>
              <p>Annie invited you to her workouts. Confirm your email to join.</p>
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
              </>
            ) : (
              <CodeStep email={email.trim()} testCode={testCode} onBack={() => setStep('email')} onDone={() => setStep('joined')} resend={() => acceptInvite(token, email.trim())} />
            )}
          </>
        )}
      </div>
    </main>
  );
}
