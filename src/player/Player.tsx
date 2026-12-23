import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { fmt, fmtLong, movesText, roundText, whereText } from '../../shared/compile';
import type { Step } from '../../shared/types';
import { markStarted, useClientArt, usePublication, useStore, type Pub } from '../store';
import { useTimer } from '../timer/useTimer';
import { LEAD_IN, withLeadIn, workoutOffsets, type RunStep } from '../timer/run-steps';
import { TIMER_DEFAULTS } from '../../shared/template-defaults';
import { blockArtId } from '../ui/art-store';
import { MoveThumb, OrPair, PoseLoop } from '../ui/Art';
import { BOARD_STEP, boardSteps, fromStation, stationSections } from './stations';
import { HeartBeat } from '../ui/HeartBeat';
import { gearOf, upNextLine, visualFor, visualKey, type Visual } from './up-next';
import type { CountdownSeconds } from '../timer/engine';
import { Confirm, Sheet } from '../ui/Sheet';
import { WatchHow } from '../client/Today';
import { Icon } from '../ui/icons';
import { setBusy } from '../pwa/register';
import { useKeepOffline } from '../pwa/useKeepOffline';
import { fitColumn } from './fit';
import { useLiveFollow, useLiveLead, type LiveFollow } from '../live';
import { replayTimer } from '../timer/live-replay';
import { progressKeyFor, savedStation } from '../timer/progress';
import { localDate } from '../../shared/dates';

// One timer for every screen. `mode="tv"` is the high-contrast landscape view Annie
// mirrors to the class TV (AirPlay, or HDMI from a laptop). The session runs from the
// publication's frozen snapshot, captured once on mount: editing or unpublishing the
// workout later never changes a session that is already running.

export function Player({ pubId, mode }: { pubId: string; mode: 'solo' | 'tv' }) {
  const viewer = useStore((s) => s.viewer);
  // Captured once: usePublication never swaps the snapshot under a running session.
  const r = usePublication(pubId);
  if (r.state === 'loading') return <main className="center-page" aria-busy="true"><p className="muted">Loading…</p></main>;
  const pub = r.state === 'ok' ? r.pub : null;
  if (!pub) return <main className="center-page"><div className="empty-card"><h1>Workout not found</h1><p className="muted">It may have been removed, or it isn’t addressed to you.</p><a className="btn" href={viewer.role === 'trainer' ? '#/studio' : '#/today'}>Go back</a></div></main>;
  const exitTo = viewer.role === 'trainer' ? '#/studio' : '#/today';
  // The class TV leads a live class when a trainer runs it; phones can join today's class workouts.
  const lead = mode === 'tv' && viewer.role === 'trainer' ? 'lead' as const : undefined;
  const canJoin = mode === 'solo' && pub.status === 'live' && pub.audience.type === 'class' && pub.date === localDate();
  // Friday Circuit (stations): the class TV shows every station at once; a phone asks where you start.
  if (stationSections(pub.snapshot).size) return mode === 'tv' ? <Run pub={pub} mode="tv" exitTo={exitTo} board live={lead} /> : <StationRun pub={pub} exitTo={exitTo} canJoin={canJoin} />;
  if (mode === 'tv') return <Run pub={pub} mode="tv" exitTo={exitTo} live={lead} />;
  return <SoloRun pub={pub} exitTo={exitTo} canJoin={canJoin} />;
}

/** A phone: on its own (Start), or following the class TV (Join live class). */
function SoloRun({ pub, exitTo, canJoin }: { pub: Pub; exitTo: string; canJoin: boolean }) {
  const [follow, setFollow] = useState(false);
  return <Run key={follow ? 'live' : 'own'} pub={pub} mode="solo" exitTo={exitTo} live={follow ? 'follow' : undefined} onJoin={canJoin ? () => setFollow(true) : undefined} onLeaveFollow={() => setFollow(false)} />;
}

/**
 * Where the class is on its stations right now: the station number (in the TV's numbering) of the
 * station step running or coming up next, and whether the stations have begun. From the TV's presses.
 */
function classStation(pub: Pub, live: LiveFollow): { at: number; begun: boolean } {
  const steps = withLeadIn(pub.snapshot.steps as Step[]);
  if (!live.session) return { at: 1, begun: false };
  const m = replayTimer(steps, live.session.presses, live.toLocal, () => performance.now(), 3);
  m.tick();
  const v = m.view();
  const isStation = (s?: RunStep) => !!s && s.kind === 'work' && !s.block && !!s.station && !!s.stations;
  const first = steps.findIndex(isStation);
  const here = steps.findIndex((s, i) => i >= v.index && isStation(s));
  if (v.phase === 'done' || here < 0) return { at: 1, begun: true };
  return { at: steps[here]!.station!, begun: v.index > first };
}

/** A phone on a station circuit: pick your starting station, then the timer follows you round. */
function StationRun({ pub, exitTo, canJoin }: { pub: Pub; exitTo: string; canJoin: boolean }) {
  // Paused here earlier and the phone closed the app: straight back to that station's timer.
  const [start, setStart] = useState<number | null>(() => savedStation(pub.id));
  const [follow, setFollow] = useState(false);
  // Join live class with a station already picked: keep it (Luke, Dec 14 2026: pick it only once).
  const [joining, setJoining] = useState<number | null>(null);
  // Joining a class already under way: the station you're at right now, turned into the station
  // this person's turn started from (so the shared clock puts them in the right place).
  const live = useLiveFollow(pub.id, follow && start === null);
  const count = [...stationSections(pub.snapshot).values()][0]!.length;
  const where = follow && start === null && live.status !== 'joining' ? classStation(pub, live) : null;
  const fromHere = (n: number) => where?.begun ? ((n - where.at) % count + count) % count + 1 : n;
  useEffect(() => {
    if (joining !== null && where) { setStart(fromHere(joining)); setJoining(null); }
  }, [joining, live.status, live.session]); // eslint-disable-line react-hooks/exhaustive-deps
  if (start === null && joining !== null) {
    return (
      <div className="player solo is-ready station-pick" data-testid="station-joining">
        <header className="pl-top">
          <a className="pl-icon" href={exitTo} aria-label="Close timer"><Icon name="x" size={22} /></a>
          <div className="pl-where"><span className="pl-title">{pub.snapshot.title}</span></div>
        </header>
        <section className="pl-ready"><p className="kicker">Live class</p><h1>Joining the class…</h1></section>
      </div>
    );
  }
  if (start === null) {
    return <StationPicker pub={pub} exitTo={exitTo} onPick={(n) => setStart(fromHere(n))} live={follow ? { begun: !!where?.begun, status: live.status } : undefined} />;
  }
  return <Run key={`${start}-${follow}`} pub={pub} mode="solo" exitTo={exitTo} start={start} onChangeStart={() => setStart(null)}
    live={follow ? 'follow' : undefined} onJoin={canJoin ? () => { setJoining(start); setFollow(true); setStart(null); } : undefined} onLeaveFollow={() => setFollow(false)} />;
}

function StationPicker({ pub, exitTo, onPick, live }: { pub: Pub; exitTo: string; onPick: (n: number) => void; live?: { begun: boolean; status: LiveFollow['status'] } }) {
  const clientArt = useClientArt(pub);
  const moves = [...stationSections(pub.snapshot).values()][0]!;
  return (
    <div className="player solo is-ready station-pick" data-testid="station-picker">
      <header className="pl-top">
        <a className="pl-icon" href={exitTo} aria-label="Close timer"><Icon name="x" size={22} /></a>
        <div className="pl-where"><span className="pl-title">{pub.snapshot.title}</span></div>
      </header>
      <section className="pl-ready">
        <p className="kicker">{live ? 'Live class' : 'Station circuit'}</p>
        <h1 data-testid="station-question">{live?.begun ? 'Which station are you at right now?' : 'Which station are you starting at?'}</h1>
        <p className="pl-meta">Everyone moves to the next number at each switch (after {moves.length}, back to 1). Your phone follows you round.</p>
        {live ? <p className="pl-meta" data-testid="station-live-hint">{live.begun ? 'The class is under way: your phone joins it at your station.' : 'Your phone starts when the class TV starts.'}</p>
          : <p className="pl-meta" data-testid="station-solo-hint">On your own? Start at <strong>1</strong>.</p>}
        <ol className="station-list">
          {moves.map((m, i) => (
            <li key={i}>
              <button className="station-pick-btn" onClick={() => onPick(i + 1)} data-testid={`start-station-${i + 1}`}>
                <span className="station-n">{i + 1}</span>
                {m.or
                  ? <OrPair a={<MoveThumb e={{ id: m.exerciseId, groups: m.groups ?? [], name: m.name }} size={32} show={m.showArt !== false && clientArt(m.exerciseId)} />} b={<MoveThumb e={{ id: m.or.exerciseId, groups: m.or.groups ?? [], name: m.or.name }} size={32} show={m.or.showArt !== false && clientArt(m.or.exerciseId)} />} />
                  : <MoveThumb e={{ id: m.exerciseId, groups: m.groups ?? [], name: m.name }} size={44} show={m.showArt !== false && clientArt(m.exerciseId)} />}
                <span className="station-name">{m.name}</span>
              </button>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function Run({ pub, mode, exitTo, board = false, start, onChangeStart, live, onJoin, onLeaveFollow }: {
  pub: Pub; mode: 'solo' | 'tv'; exitTo: string; board?: boolean; start?: number; onChangeStart?: () => void;
  /** 'lead': the class TV, sending its presses. 'follow': a phone that joined the live class. */
  live?: 'lead' | 'follow'; onJoin?: () => void; onLeaveFollow?: () => void;
}) {
  const workoutSteps = pub.snapshot.steps as Step[];
  // Captured once with the snapshot: the "Get ready" lead-in, then the workout itself. On a station
  // circuit, the TV's steps carry no move names (the board shows them) and a phone's follow its station.
  const [steps] = useState<RunStep[]>(() => withLeadIn(board ? boardSteps(workoutSteps) : start ? fromStation(workoutSteps, start) : workoutSteps));
  const stationMoves = useMemo(() => stationSections(pub.snapshot), [pub.snapshot]);
  const following = live === 'follow';
  // Its place is kept while paused, so reopening picks up there: on a phone, and on the class TV
  // (Annie, Dec 23 2026). Not on a phone following the class: the TV says where that is.
  const progressKey = following ? undefined : progressKeyFor(pub.id, start, board ? 'board' : mode);
  const t = useTimer(steps, { onControl: useLiveLead(pub.id, live === 'lead'), follow: following, progressKey });
  const feed = useLiveFollow(pub.id, following);
  // A new press from the TV (or a fresh start): go to where the TV is.
  useEffect(() => { if (following && feed.session) t.adopt(feed.session.presses, feed.toLocal); }, [feed.session]); // eslint-disable-line react-hooks/exhaustive-deps
  const clientArt = useClientArt(pub);
  const v = t.view;
  const cur = v.current;
  const ready = v.phase === 'ready', running = v.phase === 'running', paused = v.phase === 'paused', done = v.phase === 'done';
  const resting = cur?.kind === 'rest';
  const lead = !!cur?.lead;
  const offsets = useMemo(() => workoutOffsets(steps), [steps]);
  const totalSecs = pub.snapshot.totalSeconds;
  // The lead-in isn't part of the workout: progress starts at the first exercise.
  const elapsed = done ? totalSecs : lead ? 0 : (offsets[v.index] ?? 0) + (v.length - v.left) / 1000;
  const nextWork = steps.slice(v.index + 1).find((s) => s.kind === 'work');
  /** The stations haven't started yet (a warm-up runs first): send people to their starting station. */
  const firstStation = nextWork?.name === BOARD_STEP && !steps.slice(0, v.index + 1).some((s) => s.name === BOARD_STEP);
  const demoFor = (exerciseId?: string) => (exerciseId ? pub.snapshot.sections.flatMap((x) => x.moves).find((m) => m.exerciseId === exerciseId)?.demoUrl : undefined);
  const sections = pub.snapshot.sections.length;
  // "Round 2 of 3 · Station 5 of 13" for circuits; during a switch, the station coming up.
  const onBoard = (s?: RunStep | null) => !!s && board && !s.block && stationMoves.has(s.section);
  const boardNow = onBoard(cur) || (lead && nextWork?.name === BOARD_STEP);
  const where = !cur ? '' : lead ? 'Get ready' : onBoard(cur) ? roundText(cur) : cur.kind === 'rest' && !cur.block && nextWork?.station && nextWork.section === cur.section
    ? `${roundText(nextWork)} · Station ${nextWork.station} of ${nextWork.stations} next`
    : whereText(cur, sections);
  // The lead-in shows the count itself ("10 … 1"); everything else shows m:ss.
  const clock = lead ? String(Math.max(1, Math.min(LEAD_IN.countSeconds, Math.ceil(v.left / 1000)))) : fmt(Math.ceil(v.left / 1000));
  // A move's animation shows only if it has a picture, it's switched on for that move (frozen in the
  // snapshot), and Annie hasn't asked for a change to it (useClientArt: the TV is seen by clients too).
  // Block items (Run, Farmer Carry, Plank) show the picture named for them (shared/art-registry.ts → blockArtId).
  const artOf = (s?: RunStep) => visualFor(s, clientArt, blockArtId);
  const anyArt = useMemo(() => steps.some((s) => artOf(s)), [steps]); // reserve the space for the whole workout: no layout shift
  const art = lead ? artOf(nextWork) : resting ? (TIMER_DEFAULTS.artDuringRest ? artOf(nextWork) : undefined) : artOf(cur ?? undefined);
  const gear = useMemo(() => gearOf(pub.snapshot), [pub.snapshot]);
  const [online, setOnline] = useState(navigator.onLine);
  const [settings, setSettings] = useState(false);
  // Opening the timer keeps this workout on the device: it then runs start to finish offline.
  const offline = useKeepOffline(pub);
  // While a workout runs (or is paused), nothing may reload the page: no app update, no re-load.
  useEffect(() => { setBusy(running || paused); }, [running, paused]);
  useEffect(() => () => setBusy(false), []);
  // Started once in this session: counted on the server (Schedule → Unpublish says whether anyone has run it).
  const counted = useRef(false);
  useEffect(() => { if (running && !counted.current) { counted.current = true; markStarted(pub.id); } }, [running, pub.id]);

  useEffect(() => {
    const on = () => setOnline(navigator.onLine);
    addEventListener('online', on); addEventListener('offline', on);
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.closest?.('[role="dialog"]')) return;
      if (e.code === 'Space') { e.preventDefault(); t.toggle(); }
      else if (e.key === 'ArrowRight') t.skip();
      else if (e.key === 'ArrowLeft') t.back();
      else if (e.key === '+' || e.key === '=') t.addRest();
      else if (e.key.toLowerCase() === 'm') t.setSound(!t.sound);
    };
    addEventListener('keydown', key);
    return () => { removeEventListener('online', on); removeEventListener('offline', on); removeEventListener('keydown', key); };
  });

  // What Back does right now, for screen readers (the button itself just says "Back").
  const backTo = t.peekBack();
  const backLabel = !backTo ? 'Back' : steps[backTo.index]?.lead ? 'Back: start the get-ready countdown again' : backTo.restart ? 'Back: restart this exercise' : 'Back: previous exercise';

  const leave = () => { t.restart(); location.hash = exitTo.slice(1); };
  // Mid-workout, ask first, in the app's own pop-up (not the browser's gray box).
  const [leaving, setLeaving] = useState(false);
  const [again, setAgain] = useState(false); // "Start from the beginning instead", on a picked-up workout
  const exit = () => { if (running || paused) setLeaving(true); else leave(); };

  // Short screens (a phone on its side, Large text): shrink the move column's words just enough to fit
  // (src/player/fit.ts). Again on every step, when the screen turns or resizes, and after a tap (the cue opens).
  const infoRef = useRef<HTMLDivElement>(null);
  const refit = () => requestAnimationFrame(() => { if (infoRef.current) fitColumn(infoRef.current); });
  useLayoutEffect(() => { if (infoRef.current) fitColumn(infoRef.current); }, [v.index, ready, done]);
  useEffect(() => {
    const stage = infoRef.current?.parentElement;
    if (!stage || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => { if (infoRef.current) fitColumn(infoRef.current); });
    ro.observe(stage);
    return () => ro.disconnect();
  }, [ready, done]);

  return (
    <div className={`player ${mode} ${resting ? 'is-rest' : 'is-work'} ${ready ? 'is-ready' : ''} ${done ? 'is-done' : ''}`} data-testid="player">
      <header className="pl-top">
        <button className="pl-icon" onClick={exit} aria-label="Close timer"><Icon name="x" size={22} /></button>
        <div className="pl-where" aria-live="polite">
          <span className="pl-title">{pub.snapshot.title}</span>
          {!ready && !done && <span className="pl-sub" data-testid="where">{where.split(' · ').map((part, i) => <Fragment key={i}>{i > 0 && ' · '}<span>{part}</span></Fragment>)}</span>}
        </div>
        <button className="pl-pill" onClick={() => setSettings(true)} aria-label={`Countdown: ${t.countdown} seconds, ${t.style === 'beeps' ? 'beeps' : 'spoken count'}. Change`} data-testid="countdown-settings">
          {t.countdown}s · {t.style === 'beeps' ? 'Beeps' : 'Count'}
        </button>
        <button className={'pl-icon' + (t.sound ? '' : ' off')} onClick={() => t.setSound(!t.sound)} aria-label={t.sound ? 'Turn sound off' : 'Turn sound on'} aria-pressed={t.sound} data-testid="sound">
          <Icon name={t.sound ? 'soundOn' : 'soundOff'} size={22} />
        </button>
      </header>
      {mode === 'tv' && <p className="pl-rotate-hint" data-testid="rotate-hint"><Icon name="restart" size={18} /> Turn your phone sideways so the TV fills the screen</p>}
      <div className="pl-progress" aria-hidden="true"><span style={{ width: `${Math.min(100, (100 * elapsed) / totalSecs)}%` }} /></div>

      {ready && (
        <section className="pl-ready">
          <p className="kicker" data-testid={live === 'lead' ? 'live-lead-hint' : undefined}>{mode === 'tv' ? (live === 'lead' ? 'Class TV · phones can follow' : 'Class TV') : 'Ready when you are'}</p>
          <h1>{pub.snapshot.title}</h1>
          <p className="pl-meta">{fmtLong(totalSecs)} · {movesText(workoutSteps)} · {pub.snapshot.equipment.join(', ')}</p>
          {board ? <p className="pl-first">Station circuit: <strong>everyone starts at their own station</strong></p>
            : start ? <p className="pl-first">You start at <strong>station {start}: {steps.find((s) => !s.lead && !s.warmup && s.kind === 'work')?.name}</strong> <button className="link" onClick={onChangeStart} data-testid="change-station">Change</button></p>
            : <p className="pl-first">First up: <strong>{workoutSteps[0]?.name}</strong></p>}
          <div className="pl-options">
            <CountdownSettings t={t} />
            <button className="btn ghost small" onClick={() => void t.preview()} disabled={!t.sound}><Icon name="soundOn" size={16} /> Test the sound</button>
          </div>
          {following ? (
            <div className="pl-waiting" data-testid="live-waiting" role="status">
              <span className="pl-live-dot" aria-hidden="true" />
              <strong>{feed.status === 'unavailable' ? 'This class can’t be joined.' : feed.status === 'offline' ? 'Reconnecting…' : 'Waiting for the class to start…'}</strong>
              <span>Your phone starts when the class TV starts, and follows it. Sound is off: the TV calls out the moves.</span>
              <button className="link" onClick={onLeaveFollow} data-testid="live-own">Start on my own instead</button>
            </div>
          ) : (
            <div className="pl-start-row">
              <button className="pl-start" onClick={t.toggle} data-testid="pl-start"><Icon name="play" size={28} /> Start</button>
              {onJoin && <button className="btn pl-join" onClick={onJoin} aria-description="At class: your phone follows the class TV" data-testid="live-join"><span className="pl-live-dot" aria-hidden="true" /> Join live class</button>}
            </div>
          )}
          {offline === 'ready' && <p className="pl-fine pl-offline" data-testid="offline-ready"><Icon name="check" size={14} /> Saved on this device: runs without Wi-Fi</p>}
          {/* An iPhone before iOS 17: its silent switch mutes the voice. Said in place of the usual small print,
              so the start screen still fits a sideways iPhone SE without scrolling. */}
          {t.sound && t.silentSwitchMutes
            ? <p className="pl-fine pl-silent" data-testid="silent-switch-hint">Silent Mode mutes the voice on this iPhone: turn it off first.</p>
            : <p className="pl-fine">{mode === 'tv' ? 'Space = pause/resume · ← back · → skip · + add 30 s rest' : 'Keep this screen open. Podcasts and music keep playing; the voice plays over them.'}</p>}
        </section>
      )}

      {/* The phone put the sound to sleep (a call, the lock screen, Siri…): one tap wakes it (Dec 21 2026). */}
      {t.asleep && !ready && !done && (
        <button className="pl-wake" onClick={t.wakeSound} data-testid="wake-sound"><Icon name="soundOn" size={22} /> Tap to turn the sound back on</button>
      )}
      {!ready && !done && cur && (
        <section className="pl-stage">
          <div className="pl-clockwrap">
            {t.halfway && !resting && <span className="pl-halfway" role="status" data-testid="halfway">Halfway</span>}
            <span className="pl-phase" data-testid="phase">{paused ? 'Paused' : lead ? (cur.warmup ? 'Starting warm-up in' : 'Starting in') : resting ? (cur.name === 'Rest' ? 'Rest' : cur.name) : cur.block ? cur.block : 'Work'}</span>
            <span className={'pl-clock tnum' + (lead ? ' lead' : '')} data-testid="clock" role="timer" aria-label={lead ? `${cur.warmup ? 'Starting warm-up in' : 'Starting in'} ${clock}` : `${clock} remaining`}>{clock}</span>
            <span className="pl-bar" aria-hidden="true"><span style={{ width: `${100 * (1 - v.left / v.length)}%` }} /></span>
          </div>
          {boardNow ? (
            <div className="pl-info pl-board-wrap">
              {cur.kind === 'rest' && !lead
                ? <div className="pl-switch" data-testid="switch-screen"><span>Next station</span><Icon name="chevron" size={96} /></div>
                : <>{lead && <p className="pl-label">Go to your starting station</p>}<StationBoard moves={[...stationMoves.values()][0]!} ok={clientArt} /></>}
            </div>
          ) : (
          <div className="pl-info" ref={infoRef} onClickCapture={refit}>
            {anyArt && <div className={'pl-art' + (art?.kind === 'pair' ? ' pair' : '')} data-testid="pl-art" aria-hidden="true"><ArtView key={visualKey(art)} art={art} /></div>}
            {lead ? (
              <>
                <p className="pl-label">First up · get set up</p>
                <h1 className="pl-move" data-testid="move">{nextWork?.name}</h1>
                {nextWork?.sideNote && <p className="pl-side">{nextWork.sideNote}</p>}
                {nextWork?.cue && <Cue key={nextWork.cue} text={nextWork.cue} />}
                {demoFor(nextWork?.exerciseId) && <p className="pl-watch"><WatchHow url={demoFor(nextWork?.exerciseId)!} name={nextWork!.name} compact /></p>}
              </>
            ) : resting ? (
              <>
                <p className="pl-label" data-testid="up-next-line">{nextWork?.name === BOARD_STEP ? (firstStation ? 'Up next — go to your starting station' : 'Up next — back to the stations') : upNextLine(nextWork, gear)}</p>
                <h1 className="pl-move" data-testid="move">{nextWork?.name === BOARD_STEP ? roundText(nextWork) : nextWork?.name ?? 'Finish'}</h1>
                {nextWork?.sideNote && <p className="pl-side">{nextWork.sideNote}</p>}
                {nextWork?.cue && <Cue key={nextWork.cue} text={nextWork.cue} />}
                {demoFor(nextWork?.exerciseId) && <p className="pl-watch"><WatchHow url={demoFor(nextWork?.exerciseId)!} name={nextWork!.name} compact /></p>}
              </>
            ) : (
              <>
                <h1 className="pl-move" data-testid="move">{cur.name}</h1>
                {cur.sideNote && <p className="pl-side">{cur.sideNote}</p>}
                {cur.cue && <Cue key={cur.cue} text={cur.cue} />}
                {demoFor(cur.exerciseId) && <p className="pl-watch"><WatchHow url={demoFor(cur.exerciseId)!} name={cur.name} compact /></p>}
                <p className="pl-next">Next: {v.next ? `${v.next.kind === 'rest' && v.next.name === 'Rest' ? 'Rest' : v.next.name} · ${fmt(v.next.seconds)}` : 'Finish'}{v.next?.kind === 'rest' && nextWork ? ` → ${nextWork.name}` : ''}</p>
              </>
            )}
          </div>
          )}
        </section>
      )}

      {done && (
        <section className="pl-ready">
          <h1>All done!</h1>
          <p className="pl-meta">{pub.snapshot.title} · {fmtLong(totalSecs)}</p>
          <div className="pl-options">
            <a className="btn" href={exitTo}>{exitTo.includes('studio') ? 'Back to Studio' : 'Back to Today'}</a>
            {!following && <button className="btn ghost" onClick={t.back} data-testid="back-done"><Icon name="skipBack" size={16} /> Back to the last exercise</button>}
            {!following && <button className="btn ghost" onClick={t.restart}><Icon name="restart" size={16} /> Start again</button>}
          </div>
        </section>
      )}

      {!ready && !done && following && (
        <footer className="pl-live" data-testid="live-bar" role="status">
          <span className="pl-live-dot" aria-hidden="true" />
          <span>{feed.status === 'offline' ? 'Reconnecting… your phone keeps going' : paused ? 'The class is paused' : 'Following the class TV'}</span>
        </footer>
      )}
      {!ready && !done && !following && (
        <footer className="pl-controls">
          <button className="pl-ctl" onClick={t.back} aria-label={backLabel} data-testid="back"><Icon name="skipBack" size={24} /><span>Back</span></button>
          <button className="pl-ctl main" onClick={t.toggle} aria-label={running ? 'Pause' : 'Resume'} data-testid="toggle"><Icon name={running ? 'pause' : 'play'} size={34} /><span>{running ? 'Pause' : 'Resume'}</span></button>
          <button className="pl-ctl" onClick={t.skip} aria-label="Skip to next interval" data-testid="skip"><Icon name="skip" size={24} /><span>Skip</span></button>
          <button className="pl-ctl" onClick={t.addRest} disabled={!resting} aria-label="Add 30 seconds of rest" data-testid="add-rest"><span className="plus30">+30</span><span>Rest</span></button>
        </footer>
      )}
      <Confirm open={leaving} title="Leave this workout?" body="Your place won’t be saved." yes="Leave" no="Keep going" danger
        onYes={() => { setLeaving(false); leave(); }} onNo={() => setLeaving(false)} testId="leave-workout" />
      {settings && (
        <Sheet open onClose={() => setSettings(false)} title="Countdown" footer={<button className="btn primary block-btn" onClick={() => setSettings(false)}>Done</button>}>
          <CountdownSettings t={t} />
          <p className="hint">Changes apply straight away{running ? ' — the timer keeps running' : ''}. Saved on this device for next time.</p>
          {!t.sound && <button className="btn" onClick={() => t.setSound(true)}><Icon name="soundOn" size={18} /> Turn sound on</button>}
        </Sheet>
      )}
      {t.pickedUp && paused && (
        <p className="pl-again"><button className="link tap" onClick={() => setAgain(true)} data-testid="from-start">Start from the beginning instead</button></p>
      )}
      <Confirm open={again} title="Start from the beginning?" body="The place you paused at will be forgotten." yes="Start over" no="Keep my place" danger
        onYes={() => { setAgain(false); t.restart(); }} onNo={() => setAgain(false)} testId="start-over" />
      {(t.message || !online || (t.wakeStatus && mode === 'solo' && running)) && (
        <p className="pl-status" role="status">{!online ? 'Offline — this workout is loaded and keeps running. ' : ''}{t.message} {mode === 'solo' && running ? t.wakeStatus : ''}</p>
      )}
    </div>
  );
}

/** Annie's cue. A long one folds to four lines (so the controls stay on screen); a tap shows the rest. */
const LONG_CUE_CHARS = 110;
function Cue({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  if (text.length <= LONG_CUE_CHARS) return <p className="pl-cue">{text}</p>;
  return (
    <p className={'pl-cue long' + (open ? ' open' : '')} role="button" tabIndex={0} aria-expanded={open}
      onClick={() => setOpen(!open)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setOpen(!open); } }}>{text}</p>
  );
}

/** Countdown length and style. Per device; usable before and during a workout. */
function CountdownSettings({ t }: { t: ReturnType<typeof useTimer> }) {
  return (
    <div className="cd-settings">
      <div className="cd-row">
        <span className="cd-label" id="cd-len">Countdown</span>
        <div className="seg cd-seg" role="radiogroup" aria-labelledby="cd-len">
          {([10, 5, 3] as CountdownSeconds[]).map((c) => (
            <button key={c} role="radio" aria-checked={t.countdown === c} className={t.countdown === c ? 'on' : ''} onClick={() => t.setCountdown(c)} data-testid={`countdown-${c}`}>{c} sec</button>
          ))}
        </div>
      </div>
      <div className="cd-row">
        <span className="cd-label" id="cd-style">Sound</span>
        <div className="seg cd-seg" role="radiogroup" aria-labelledby="cd-style">
          <button role="radio" aria-checked={t.style === 'voice'} className={t.style === 'voice' ? 'on' : ''} onClick={() => t.setStyle('voice')} data-testid="style-voice">Count<small>“3, 2, 1”</small></button>
          <button role="radio" aria-checked={t.style === 'beeps'} className={t.style === 'beeps' ? 'on' : ''} onClick={() => t.setStyle('beeps')} data-testid="style-beeps">Beeps<small>beep · beep · BEEP</small></button>
        </div>
      </div>
    </div>
  );
}

/** The timer's picture: the move's own, a beating heart (Cardio), or two pictures with "or" between them. */
function ArtView({ art }: { art?: Visual }) {
  if (!art) return null;
  if (art.kind === 'heart') return <HeartBeat />;
  if (art.kind === 'pair') return <><PoseLoop id={art.ids[0]} size={180} /><span className="pl-or">or</span><PoseLoop id={art.ids[1]} size={180} /></>;
  return <PoseLoop id={art.id} size={180} />;
}

/** The class TV during a station circuit: every station's number, name and picture, so anyone can check their move. */
function StationBoard({ moves, ok }: { moves: Pub['snapshot']['sections'][number]['moves']; ok: (id?: string) => boolean }) {
  return (
    // Sideways (the TV): every station fits on one screen, 3 rows (13 stations → 5 across). Upright: 3 across.
    <ol className="pl-board" data-testid="station-board" style={{ '--cols': Math.max(1, Math.ceil(moves.length / 3)), '--rows': Math.min(3, moves.length) } as CSSProperties}>
      {moves.map((m, i) => (
        <li key={i} className="pl-station">
          <span className="pl-station-n">{i + 1}</span>
          <span className="pl-station-art" aria-hidden="true">{m.or && m.or.showArt !== false && ok(m.or.exerciseId) && m.showArt !== false && ok(m.exerciseId)
            ? <OrPair a={<PoseLoop id={m.exerciseId} size={40} />} b={<PoseLoop id={m.or.exerciseId} size={40} />} />
            : m.showArt !== false && ok(m.exerciseId) ? <PoseLoop id={m.exerciseId} size={56} /> : null}</span>
          <span className="pl-station-name">{m.name}</span>
        </li>
      ))}
    </ol>
  );
}
