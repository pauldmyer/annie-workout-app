import { useState } from 'react';
import { reportProblem } from '../store';
import { Sheet } from '../ui/Sheet';

// Studio only. Captures when, which screen and which workout, saves it on the server (it also
// lands in the server log), and gives Annie/Paul one block of text to paste into Claude.

declare const __APP_VERSION__: string;

function context() {
  const screen = location.hash || '#/';
  const parts = screen.replace(/^#\/?/, '').split('/');
  const workoutId = parts[0] === 'studio' && parts[1] === 'w' ? parts[2] : undefined;
  const publicationId = parts[0] === 'tv' || parts[0] === 'play' || parts[0] === 'workout' ? parts[1] : undefined;
  return { screen, workoutId, publicationId, userAgent: navigator.userAgent.slice(0, 400), appVersion: __APP_VERSION__ };
}

export function ReportProblem({ onClose }: { onClose: () => void }) {
  const [ctx] = useState(context);
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const text = (at: string, id?: string) => [
    'Problem report from Annie’s Studio',
    `Time: ${at}`,
    `Screen: ${ctx.screen}`,
    ctx.workoutId ? `Workout ID: ${ctx.workoutId}` : null,
    ctx.publicationId ? `Publication ID: ${ctx.publicationId}` : null,
    `App version: ${ctx.appVersion}`,
    `Device: ${ctx.userAgent}`,
    id ? `Report ID: ${id}` : null,
    '',
    `What happened: ${note.trim() || '(no note)'}`,
  ].filter((l) => l !== null).join('\n');

  return (
    <Sheet open onClose={onClose} title="Report a problem">
      {!saved ? (
        <form className="form" onSubmit={async (e) => {
          e.preventDefault();
          setError('');
          try {
            const r = await reportProblem({ note: note.trim(), ...ctx });
            setSaved(text(r.at, r.id));
          } catch (err) {
            // Still give them something to paste, even if the server can't be reached.
            setError(err instanceof Error ? err.message : 'Couldn’t save the report.');
            setSaved(text(new Date().toISOString()));
          }
        }}>
          <label className="field"><span>What happened? What did you expect?</span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} maxLength={2000} placeholder="e.g. The total time looks wrong after I swapped a move." data-testid="problem-note" />
          </label>
          <dl className="facts small">
            <dt>Time</dt><dd>{new Date().toLocaleString()}</dd>
            <dt>Screen</dt><dd>{ctx.screen}</dd>
            {ctx.workoutId && <><dt>Workout</dt><dd>{ctx.workoutId}</dd></>}
          </dl>
          <button className="btn primary block-btn" data-testid="problem-save">Save report</button>
        </form>
      ) : (
        <div className="stack">
          {error && <p className="warn-text">{error} Copy this anyway:</p>}
          <p className="hint">Copy this and paste it to Claude (or send it to Paul).</p>
          <pre className="report-text" data-testid="problem-text">{saved}</pre>
          <button className="btn primary" onClick={() => { void navigator.clipboard?.writeText(saved).then(() => setCopied(true)).catch(() => {}); }}>{copied ? 'Copied' : 'Copy'}</button>
          <button className="btn ghost" onClick={onClose}>Done</button>
        </div>
      )}
    </Sheet>
  );
}
