import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store';
import { loadManifest } from '../timer/voice';
import { withBuiltins, type ClipManifest } from '../timer/voice-clips';
import { Icon } from '../ui/icons';

// Studio → Settings → Admin → Voice check (every build since Dec 11 2026; before, `npm run dev` only):
// listen to every recorded name before shipping. Marks are kept in this browser only. To re-render one clip: change its seed or wording in tools/voice-overrides.json,
// run `~/.cache/annie-voice/venv/bin/python tools/render-names.py --only <id>`, listen again,
// then update the pinned manifest hash in scripts/check-voice.mjs.

type Mark = 'ok' | 'redo';
type Show = 'all' | 'start' | 'or';
const KEY = 'voice-check-marks';

export function VoiceCheck() {
  const bank = useStore((s) => s.bank);
  const [manifest, setManifest] = useState<ClipManifest>(() => withBuiltins(null));
  const [marks, setMarks] = useState<Record<string, Mark>>(() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } });
  const [playing, setPlaying] = useState<string | null>(null);
  // "Or <name>." clips (for "or" moves) apart from the "Start <name>." ones, to spot-check either.
  const [show, setShow] = useState<Show>('all');
  useEffect(() => { void loadManifest().then(setManifest); }, []);
  const all = useMemo(() => Object.entries(manifest.clips).sort(([a], [b]) => a.localeCompare(b)), [manifest]);
  const isOr = (id: string) => id.startsWith('or-');
  const clips = all.filter(([id]) => show === 'all' || (show === 'or') === isOr(id));
  const missing = bank.filter((e) => !manifest.clips[e.id]);
  const mark = (id: string, m: Mark) => {
    const next = { ...marks, [id]: marks[id] === m ? undefined : m } as Record<string, Mark>;
    setMarks(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* */ }
  };
  const play = (id: string) => {
    const c = manifest.clips[id]!;
    const builtin = c.builtin ? window.TimerVoiceAssets?.[c.builtin] : undefined;
    const src = c.file ? `/timer/names/${c.file}` : builtin ? `data:audio/wav;base64,${builtin}` : null;
    if (!src) return;
    const a = new Audio(src);
    setPlaying(id);
    a.onended = () => setPlaying(null);
    void a.play().catch(() => setPlaying(null));
  };
  const redo = clips.filter(([id]) => marks[id] === 'redo').map(([id]) => id);
  return (
    <div className="page">
      <header className="page-head"><div><p className="kicker">Settings · Admin</p><h1>Voice check</h1></div></header>
      <p className="hint">Every name the timer says, in Annie’s voice. Play each one and mark it; tell Claude which need re-rendering.</p>
      <div className="chips" role="radiogroup" aria-label="Show">
        {([['all', `All (${all.length})`], ['start', `“Start …” (${all.filter(([id]) => !isOr(id)).length})`], ['or', `“Or …” (${all.filter(([id]) => isOr(id)).length})`]] as [Show, string][]).map(([v, label]) => (
          <button key={v} role="radio" aria-checked={show === v} className={'chip-btn small' + (show === v ? ' on' : '')} onClick={() => setShow(v)} data-testid={`voice-show-${v}`}>{label}</button>
        ))}
      </div>
      <p className="hint">{clips.length} recorded clips · {clips.filter(([id]) => marks[id] === 'ok').length} marked “Sounds right” · {redo.length} to re-render. Marks stay in this browser.</p>
      {redo.length > 0 && <pre className="report-text" data-testid="redo-command">{`# change the seed (or "spoken") for each in tools/voice-overrides.json, then:\n~/.cache/annie-voice/venv/bin/python tools/render-names.py --only ${redo.join(' ')}`}</pre>}
      <ul className="list-card voice-list" data-testid="voice-clips">
        {clips.map(([id, c]) => (
          <li key={id} className="voice-row">
            <button className="btn small" onClick={() => play(id)} aria-label={`Play ${c.phrase}`} disabled={!c.file && !c.builtin}><Icon name={playing === id ? 'soundOn' : 'play'} size={16} /> Play</button>
            <span className="move-text"><strong>{c.phrase}</strong><span className="muted small">{id}{c.durationSec ? ` · ${c.durationSec.toFixed(2)} s` : ''}{c.builtin ? ' · original recording' : c.seed !== undefined ? ` · seed ${c.seed}` : ''}</span></span>
            <span className="voice-marks">
              <button className={'chip-btn small' + (marks[id] === 'ok' ? ' on' : '')} aria-pressed={marks[id] === 'ok'} onClick={() => mark(id, 'ok')}>Sounds right</button>
              <button className={'chip-btn small' + (marks[id] === 'redo' ? ' on warn' : '')} aria-pressed={marks[id] === 'redo'} onClick={() => mark(id, 'redo')}>Re-render</button>
            </span>
          </li>
        ))}
      </ul>
      <section className="block">
        <h2 className="section-title">Exercises with no clip ({missing.length})</h2>
        {missing.length === 0 ? <p className="hint">Every exercise in the bank says its name.</p> : (
          <>
            <p className="hint">These open with the recorded “Start.” until their name is rendered (render-names.py renders anything missing).</p>
            <ul className="list-card" data-testid="voice-missing">{missing.map((e) => <li key={e.id} className="voice-row"><span className="move-text"><strong>{e.name}</strong><span className="muted small">{e.id}</span></span></li>)}</ul>
          </>
        )}
      </section>
    </div>
  );
}
