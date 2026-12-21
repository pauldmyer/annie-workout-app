import { useState } from 'react';
import { reportProblem, useStore } from '../store';
import { APP_VERSION } from '../pwa/register';
import { Sheet } from './Sheet';
import { deviceTime, soundReport } from '../timer/voice';

// The Studio footer and everyone's Settings → App. Captures when, which screen and which workout,
// saves it on the server (it also lands in the server log), and gives one block of text to paste
// into Claude (Annie/Paul) or send on (clients).

function context() {
  const screen = location.hash || '#/';
  const parts = screen.replace(/^#\/?/, '').split('/');
  const workoutId = parts[0] === 'studio' && parts[1] === 'w' ? parts[2] : undefined;
  const publicationId = parts[0] === 'tv' || parts[0] === 'play' || parts[0] === 'workout' ? parts[1] : undefined;
  // What the timer's sound did lately on this device (Dec 21 2026), so a silent timer can be explained.
  return { screen, workoutId, publicationId, userAgent: navigator.userAgent.slice(0, 400), appVersion: APP_VERSION, sound: soundReport() };
}

export function ReportProblem({ onClose }: { onClose: () => void }) {
  const [ctx] = useState(context);
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const trainer = useStore((s) => s.viewer.role === 'trainer');

  const text = (at: string, id?: string) => [
    trainer ? 'Problem report from Annie’s Studio' : 'Problem report from Annie Exercises',
    `Time: ${deviceTime(at)}`,
    `Screen: ${ctx.screen}`,
    ctx.workoutId ? `Workout ID: ${ctx.workoutId}` : null,
    ctx.publicationId ? `Publication ID: ${ctx.publicationId}` : null,
    `App version: ${ctx.appVersion}`,
    `Device: ${ctx.userAgent}`,
    `Sound on this device:\n${ctx.sound}`,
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
          <p className="hint">The time, this screen and the app version are added for you.</p>
          <button className="btn primary block-btn" data-testid="problem-save">Save report</button>
        </form>
      ) : (
        <div className="stack">
          {error && <p className="warn-text">{error} Copy this anyway:</p>}
          <p className="hint">{trainer ? 'Saved. Copy this and send it to Paul, who looks after the app.' : 'Saved. If Annie asks, copy this and send it to her.'}</p>
          <pre className="report-text" data-testid="problem-text">{saved}</pre>
          <button className="btn primary" onClick={() => { void navigator.clipboard?.writeText(saved).then(() => setCopied(true)).catch(() => {}); }}>{copied ? 'Copied' : 'Copy'}</button>
          <button className="btn ghost" onClick={onClose}>Done</button>
        </div>
      )}
    </Sheet>
  );
}
