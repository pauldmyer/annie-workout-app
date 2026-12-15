import { Brand } from '../App';
import { fmtLong, KIND_LABEL } from '../../shared/compile';
import { addDays, dayLabel, localDate, signOut, useClientArt, usePublication, useStore, visiblePublications, type Pub } from '../store';
import { MoveThumb, OrPair } from '../ui/Art';
import { MoveMedia } from './MoveMedia';
import { Icon } from '../ui/icons';
import { InstallHint } from '../pwa/InstallHint';
import { useKeepOffline } from '../pwa/useKeepOffline';
import { ClientNav } from './ClientNav';
import { RefreshButton } from '../ui/RefreshButton';

// Clients see only: live class workouts, and workouts addressed to them. No bank, drafts,
// roster or publishing controls exist on these screens. In production the API returns
// only these records; the client bundle never receives anything else.

export function Today() {
  const viewer = useStore((s) => s.viewer);
  const all = useStore(visiblePublications);
  const offline = useStore((s) => s.offline);
  const thisWeekIds = useStore((s) => s.thisWeek);
  const today = localDate();
  if (viewer.role === 'trainer') {
    return <main className="center-page"><div className="empty-card"><h1>Today is the client view</h1><p>{import.meta.env.DEV ? 'Switch “View as” to a client to see it.' : 'This is what your clients see. To run a class, open it in Schedule and tap Run on TV.'}</p><a className="btn" href="#/studio">Back to Studio</a></div></main>;
  }
  const live = all.filter((p) => p.status === 'live');
  const cls = live.filter((p) => p.audience.type === 'class');
  const mine = live.filter((p) => p.audience.type === 'person');
  // Today's class workouts in class order (6 am, then 7 am; no time last), the newest first within a class.
  const todayClass = cls.filter((p) => p.date === today).sort((a, b) => (a.classTime ?? '99:99').localeCompare(b.classTime ?? '99:99') || b.publishedAt.localeCompare(a.publishedAt));
  const upcoming = cls.filter((p) => p.date > today).sort((a, b) => a.date.localeCompare(b.date));
  const recent = cls.filter((p) => p.date < today).sort((a, b) => b.date.localeCompare(a.date)); // the server sends the most recent few (config.recentClassWorkouts)
  const lead = todayClass[0] ?? upcoming[0];
  const justForYou = mine.filter((p) => p.date >= addDays(today, -7)).sort((a, b) => a.date.localeCompare(b.date));
  // Only when Annie turned on "Clients can see upcoming workouts: This week" (the server decides what's in it).
  const thisWeek = (thisWeekIds ?? []).map((id) => live.find((p) => p.id === id)).filter((p): p is Pub => !!p && p.date > today && p.id !== lead?.id);

  return (
    <div className="client">
      <header className="client-head">
        <Brand />
        <span className="head-right"><span className="hello">Hi, {viewer.name?.split(' ')[0]}</span><RefreshButton /></span>
      </header>
      <main className="client-main">
        {offline && <p className="offline-note" role="status" data-testid="offline-note">You’re offline. These are the workouts saved on this device; the ones you’ve opened before run without Wi-Fi.</p>}
        {lead ? (
          <WorkoutCard p={lead} kicker={lead.date === today ? `Today’s ${lead.classNames?.join(' & ') || 'class'} · ${dayLabel(lead.date).replace('Today · ', '')}` : `Next ${lead.classNames?.join(' & ') || 'class'} · ${dayLabel(lead.date)}`} big />
        ) : (
          <div className="card empty-today"><h2 className="serif">No class workout yet</h2><p className="muted">Annie hasn’t sent today’s workout yet. Recent ones are below for travel days.</p></div>
        )}

        {justForYou.length > 0 && (
          <section className="block" aria-labelledby="jfy">
            <h2 id="jfy" className="section-title"><Icon name="user" size={16} /> Just for you</h2>
            {justForYou.map((p) => <WorkoutCard key={p.id} p={p} kicker={`From Annie · ${dayLabel(p.date)}`} />)}
          </section>
        )}

        {thisWeek.length > 0 && (
          <section className="block" aria-labelledby="week-h" data-testid="this-week">
            <h2 id="week-h" className="section-title"><Icon name="calendar" size={16} /> This week</h2>
            <ul className="list-card">
              {thisWeek.map((p) => (
                <li key={p.id}><a className="row-link" href={`#/workout/${p.id}`}><div><strong>{p.snapshot.title}</strong><span className="muted">{dayLabel(p.date)} · {p.audience.type === 'class' ? p.classNames?.join(' & ') || 'Class' : 'Just for you'} · {fmtLong(p.snapshot.totalSeconds)}</span></div><Icon name="chevron" /></a></li>
              ))}
            </ul>
          </section>
        )}

        {todayClass.length > 1 && (
          <section className="block"><h2 className="section-title">Also today</h2>{todayClass.slice(1).map((p) => <WorkoutCard key={p.id} p={p} kicker={`Today’s ${p.classNames?.join(' & ') || 'class'}`} />)}</section>
        )}

        {recent.length > 0 && (
          <section className="block" aria-labelledby="recent">
            <h2 id="recent" className="section-title">Recent class workouts</h2>
            <ul className="list-card">
              {recent.map((p) => (
                <li key={p.id}><a className="row-link" href={`#/workout/${p.id}`}><div><strong>{p.snapshot.title}</strong><span className="muted">{dayLabel(p.date)} · {fmtLong(p.snapshot.totalSeconds)}</span></div><Icon name="chevron" /></a></li>
              ))}
            </ul>
          </section>
        )}
        <InstallHint />
        <p className="hint center"><button className="link" onClick={() => void signOut()}>Sign out</button></p>
      </main>
      <ClientNav active="today" />
    </div>
  );
}

function WorkoutCard({ p, kicker, big }: { p: Pub; kicker: string; big?: boolean }) {
  const s = p.snapshot;
  return (
    <article className={'wo-card' + (big ? ' big' : '')} data-testid="workout-card">
      <p className="wo-when">{kicker}</p>
      <h2 className="serif">{s.title}</h2>
      <p className="wo-meta">{[fmtLong(s.totalSeconds), s.equipment.join(', '), s.focus.join(', ')].filter(Boolean).join(' · ')}</p>
      {p.note && <p className="note">“{p.note}” <span className="muted">— Annie</span></p>}
      <div className="wo-actions">
        <a className="btn primary big" href={`#/play/${p.id}`} data-testid="start"><Icon name="play" size={18} /> Start</a>
        <a className="btn ghost" href={`#/workout/${p.id}`}>See the moves</a>
      </div>
    </article>
  );
}

export function WorkoutDetail({ id }: { id: string }) {
  const r = usePublication(id);
  const showArt = useClientArt(r.state === 'ok' ? r.pub : undefined);
  // Opening a workout keeps it on this device, so it runs offline later.
  const kept = useKeepOffline(r.state === 'ok' ? r.pub : null);
  if (r.state === 'loading') return <main className="center-page" aria-busy="true"><Brand /></main>;
  if (r.state === 'missing') return <main className="center-page"><div className="empty-card"><h1>Workout not found</h1><p className="muted">It may have been removed, or it isn’t addressed to you.</p><a className="btn" href="#/today">Go to Today</a></div></main>;
  const p = r.pub;
  const s = p.snapshot;
  return (
    <div className="client">
      <header className="client-head"><a className="icon-btn" href="#/today" aria-label="Back to Today"><Icon name="back" /></a><span className="hello">{dayLabel(p.date)}</span></header>
      <main className="client-main">
        <p className="kicker">{s.kicker ?? 'Workout'}</p>
        <h1 className="serif">{s.title}</h1>
        <p className="meta-line"><Icon name="clock" size={16} /> {fmtLong(s.totalSeconds)} <span className="dot" /> {s.equipment.join(', ')}</p>
        <div className="chips">{s.focus.map((f) => <span key={f} className="chip">{f}</span>)}</div>
        {kept === 'ready' && <p className="hint offline-ready" data-testid="offline-ready"><Icon name="check" size={14} /> Saved on this device: runs without Wi-Fi</p>}
        {p.note && <p className="note">“{p.note}” <span className="muted">— Annie</span></p>}
        {s.sections.map((sec, i) => (
          <section key={i} className="detail-sec">
            <h2><span>{sec.name}</span><small>{sec.label ? sec.label + ' · ' : ''}{sec.stations ? `${sec.moves.length} stations · ${sec.rounds} rounds` : <>{KIND_LABEL[sec.kind]}{sec.rounds > 1 ? ` · ${sec.rounds}× ${sec.kind === 'straight' ? 'each' : 'through'}` : ''}</>}</small></h2>
            <ol className="detail-moves">
              {sec.moves.map((m, k) => (
                <li key={k}>
                  {m.or
                    ? <OrPair className="detail-or" a={<MoveThumb e={{ id: m.exerciseId, name: m.name, groups: m.groups ?? [] }} size={52} animate show={showArt(m.exerciseId)} />} b={<MoveThumb e={{ id: m.or.exerciseId, name: m.or.name, groups: m.or.groups ?? [] }} size={52} animate show={showArt(m.or.exerciseId)} />} />
                    : <MoveThumb e={{ id: m.exerciseId, name: m.name, groups: m.groups ?? [] }} size={72} animate show={showArt(m.exerciseId)} />}
                  <div>
                    <strong>{m.name}</strong>
                    <span className="muted small">{m.focus}</span>
                    {m.cue && <p className="small">{m.cue}</p>}
                    {(m.easier || m.harder) && <p className="small muted">{m.easier && `Easier: ${m.easier}. `}{m.harder && `Harder: ${m.harder}.`}</p>}
                    <MoveMedia name={m.or ? m.name.slice(0, m.name.length - m.or.name.length - 4) : m.name} demoUrl={m.demoUrl} video={m.video} />
                    {m.or && <>
                      <p className="small" data-testid="or-cue"><strong>Or {m.or.name}:</strong> {m.or.cue}</p>
                      {(m.or.easier || m.or.harder) && <p className="small muted">{m.or.easier && `Easier: ${m.or.easier}. `}{m.or.harder && `Harder: ${m.or.harder}.`}</p>}
                      <MoveMedia name={m.or.name} demoUrl={m.or.demoUrl} video={m.or.video} />
                    </>}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </main>
      <div className="sticky-cta"><a className="btn primary big block-btn" href={`#/play/${p.id}`}><Icon name="play" size={18} /> Start · {fmtLong(s.totalSeconds)}</a></div>
    </div>
  );
}

/** A clear button wherever a client sees a move with a demo link (YouTube or any https video). */
export function WatchHow({ url, name, compact }: { url: string; name: string; compact?: boolean }) {
  return (
    <a className={'btn small watch-how' + (compact ? ' compact' : '')} href={url} target="_blank" rel="noreferrer" aria-label={`Watch how to do ${name} (opens the video)`} data-testid="watch-how">
      <Icon name="play" size={14} /> Watch how
    </a>
  );
}
