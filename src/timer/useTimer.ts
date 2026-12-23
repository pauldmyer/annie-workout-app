import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createTimer, type CountdownSeconds, type Timer, type TimerView } from './engine';
import { TIMER_DEFAULTS } from '../../shared/template-defaults';
import { Beeper } from './beeps';
import { cuesFor, isAppleMobile, routeAudio, silentSwitchMutes, soundLog, VoiceDriver } from './voice';
import { countsDown, type RunStep } from './run-steps';
import { HALFWAY } from './halfway';
import { getPrefs, setPref, usePrefs, type CountdownStyle } from '../prefs';
import { getState } from '../store';
import { replayTimer } from './live-replay';
import { clearProgress, loadProgress, saveProgress, timerAt } from './progress';
import type { LiveAction, LivePlace, LivePress } from '../../shared/live';

// React wiring for one running session. Follows reference app.js closely:
// - opening cue only after audio is confirmed running (no clipped "Start")
// - countdown joins mid-way at a whole word (or whole-second beep), never mid-number;
//   only at the end of exercises (and block items, and the lead-in), not rests (countsDown)
// - natural ends go straight into the next opening cue (no "Time." since Dec 2026), queued, no overlap
// - skip/pause stop the voice and beeps; +30 s fades the active countdown
// - Back (engine back(): restart this exercise, or the previous one) stops the voice and beeps of
//   the step it leaves (nothing of it can play late), then plays the arrival's own opening cue:
//   "Start <name>." (or "Start."), or "Starting in ten seconds." for the lead-in. While paused,
//   that cue waits for Resume. After the end, Back runs the last exercise again.
// - a "Get ready" lead-in on Start / Start again: "Starting in ten seconds.", a 10-second timer
//   ending with the device's usual countdown, then the first exercise's name; Skip starts it now
// - "That's halfway" once per work interval at its midpoint (rules: TIMER_DEFAULTS.halfway),
//   queued behind any other cue, also shown on screen
// - leaving the page pauses (decision: pause-and-offer-Resume; see docs/open-decisions.md)
// - screen wake lock while running, and while paused for up to 15 minutes (Annie, Dec 23 2026: the
//   phone locked during a pause, and after a while she had to start over)
// - the sound looks after itself (Dec 21 2026): every tap wakes it if the phone put it to sleep; back
//   from the background it starts fresh; if it goes to sleep mid-workout a "Tap to turn the sound back
//   on" bar shows; a slow first load waits for the voice instead of giving up; all of it is logged for
//   "Report a problem" (src/timer/voice.ts → soundLog)
// Countdown length (10/5/3) and style (spoken count or beeps) are per device (src/prefs.ts, also in
// Settings → Timer) and can be changed at any time, including mid-interval. A device that hasn't
// chosen uses the Studio's default (Settings → Admin), else TIMER_DEFAULTS. "That's halfway" and
// keeping the screen awake are per-device switches too (Settings → Timer), read live.

export type { CountdownStyle };

const H = TIMER_DEFAULTS.halfway;
/** Seconds before the count starts that its beeps are put on the audio clock. */
const BEEP_LOOKAHEAD = 0.5;
/** This device's countdown, or the Studio's default for devices that haven't chosen, or TIMER_DEFAULTS. */
export const deviceCountdown = (): CountdownSeconds => getPrefs().countdown ?? getState().app.timerDefaults.countdownSeconds ?? TIMER_DEFAULTS.countdownSeconds;
export const deviceCountdownStyle = (): CountdownStyle => getPrefs().countdownStyle ?? getState().app.timerDefaults.countdownStyle ?? TIMER_DEFAULTS.countdownStyle;

export interface TimerOptions {
  /** The class TV leading a live class: told about every press (Start, Pause, Resume, Skip, Back, +30), and its place on Resume. */
  onControl?: (a: LiveAction, localMs: number, place?: LivePlace) => void;
  /**
   * A phone following the class TV (Join live class): its own buttons do nothing, it starts silent
   * (without changing this device's sound setting), leaving the page doesn't pause the class, and
   * adopt() puts it where the TV is.
   */
  follow?: boolean;
  /**
   * Keep this workout's place on the device while paused (src/timer/progress.ts), and open at the
   * saved place: which workout and how it was started. Left out for a phone following a class.
   */
  progressKey?: string;
}

/** How long a paused workout keeps the screen awake before it may sleep (Annie, Dec 23 2026). */
export const PAUSE_AWAKE_MS = 15 * 60 * 1000;

export function useTimer(steps: readonly RunStep[], opts: TimerOptions = {}) {
  const prefs = usePrefs();
  const follow = !!opts.follow;
  const control = (a: LiveAction, place?: LivePlace) => opts.onControl?.(a, performance.now(), place);
  const [sound, setSoundState] = useState<boolean>(() => (follow ? false : getPrefs().sound));
  const [countdown, setCountdownState] = useState<CountdownSeconds>(deviceCountdown);
  const [style, setStyleState] = useState<CountdownStyle>(deviceCountdownStyle);
  const firstCount = (c: CountdownSeconds) => c; // the lead-in ends with the same countdown as every interval
  // Reopened after the phone closed the app mid-workout: paused where it was, not back at the start.
  const [saved] = useState(() => (opts.progressKey && !follow ? loadProgress(opts.progressKey, steps.length) : null));
  const machine = useRef<Timer<RunStep>>(saved
    ? timerAt(steps, saved.index, saved.left, () => performance.now(), firstCount(countdown), HALFWAY)
    : createTimer(steps, () => performance.now(), firstCount(countdown), HALFWAY));
  const [halfway, setHalfway] = useState(false);
  const halfwayTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [view, setView] = useState<TimerView<RunStep>>(() => machine.current.view());
  const [message, setMessage] = useState(saved ? 'Picked up where you left off. Tap Resume to continue.' : '');
  /** Reopened at a saved place and not resumed yet: the screen also offers to start from the beginning. */
  const [pickedUp, setPickedUp] = useState(!!saved);
  /** The phone put the sound to sleep while the timer runs: one tap on the bar wakes it. */
  const [asleep, setAsleep] = useState(false);
  const [wakeStatus, setWakeStatus] = useState('');
  const driver = useMemo(() => new VoiceDriver(steps), []); // eslint-disable-line react-hooks/exhaustive-deps
  const beeper = useMemo(() => new Beeper(() => driver.ctx), [driver]);
  const loop = useRef<ReturnType<typeof setInterval> | null>(null);
  /** Any tap on the timer: the one moment iOS lets the sound be woken, so wake it if it's asleep. */
  const wakeOnTap = () => { if (soundRef.current) driver.wake(); };
  const opening = useRef(false);
  const epoch = useRef(0);
  const wake = useRef<WakeLockSentinel | null>(null);
  const pausedByHide = useRef(false);
  /** Back moved to this step while paused: Resume plays its opening cue (it didn't on arrival). */
  const openOnResume = useRef<number | null>(saved ? saved.index : null); // picked up: Resume says the move
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const countdownRef = useRef(countdown);
  countdownRef.current = countdown;
  const styleRef = useRef(style);
  styleRef.current = style;

  const progressKey = useRef(follow ? undefined : opts.progressKey);
  /** Paused: keep the place (Pause, leaving the screen, Back or Skip while paused). Done or reset: forget it. */
  const keepPlace = (v: TimerView<RunStep>) => {
    const key = progressKey.current;
    if (!key) return;
    if (v.phase === 'paused') saveProgress(key, steps.length, v.index, v.left);
    else if (v.phase === 'done' || v.phase === 'ready') clearProgress(key);
  };
  const draw = useCallback(() => { const v = machine.current.view(); setView({ ...v }); keepPlace(v); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const stopLoop = () => { if (loop.current) { clearInterval(loop.current); loop.current = null; } };
  const stopVoice = useCallback(() => { epoch.current++; opening.current = false; driver.voice?.stop(); beeper.stop(); }, [driver, beeper]);
  /** Run `fn` after `ms`, unless the voice was stopped in between (pause, skip, leave). */
  const later = (ms: number, fn: () => void) => {
    const stamp = epoch.current;
    setTimeout(() => { if (stamp === epoch.current) fn(); }, ms);
  };

  const releaseWake = () => { const w = wake.current; wake.current = null; if (w && !w.released) void w.release().catch(() => {}); };
  /** When the timer was paused: the screen stays awake for PAUSE_AWAKE_MS after it, then may sleep. */
  const pausedAt = useRef(saved ? Date.now() : 0); // picked up: awake for a while from now
  const pauseSleep = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const awakeWanted = () => {
    const phase = machine.current.view().phase;
    return phase === 'running' || (phase === 'paused' && Date.now() - pausedAt.current < PAUSE_AWAKE_MS);
  };
  /** Just paused: keep the screen awake for a while (a water break, a demo), then let it sleep. */
  const pausedNow = () => {
    pausedAt.current = Date.now();
    clearTimeout(pauseSleep.current);
    pauseSleep.current = setTimeout(() => { if (machine.current.view().phase === 'paused') releaseWake(); }, PAUSE_AWAKE_MS);
  };
  const acquireWake = async () => {
    if (!getPrefs().keepAwake) { setWakeStatus(''); return; }
    if (wake.current || document.hidden || !awakeWanted()) return;
    if (!('wakeLock' in navigator)) { setWakeStatus('Keep the screen on — this browser can’t hold it awake.'); return; }
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (!awakeWanted()) { void lock.release(); return; }
      wake.current = lock;
      setWakeStatus('Screen stays awake while the timer runs or is paused.');
      lock.addEventListener('release', () => { if (wake.current === lock) wake.current = null; });
    } catch { setWakeStatus('Couldn’t keep the screen awake. Keep it visible.'); }
  };

  const announce = (event: 'start' | 'intervalEnd' | 'done', v: TimerView<RunStep>) => {
    if (!soundRef.current) return;
    const keys = cuesFor(event, v.current, driver.assets());
    // With beeps, let the end-of-interval tone finish before the next cue speaks.
    const wait = styleRef.current === 'beeps' ? beeper.msUntilQuiet() : 0;
    if (wait > 0) later(wait + 30, () => driver.voice?.announce(keys));
    else driver.voice?.announce(keys);
  };
  /** The countdown length: the device's setting, the lead-in included (3 s by default). */
  const effCountdown = () => countdownRef.current;
  /** Start (or join) this interval's countdown in the chosen style. Rests stay quiet (`countsDown`). */
  const countdownCue = (leftMs: number) => {
    if (!countsDown(machine.current.view().current)) return;
    if (styleRef.current === 'beeps') beeper.schedule(leftMs, effCountdown());
    else driver.voice?.countdown(leftMs);
  };
  const joinCountdown = () => {
    const v = machine.current.view();
    if (soundRef.current && !opening.current && v.phase === 'running' && v.left <= effCountdown() * 1000) countdownCue(v.left);
  };
  /**
   * The opening cue when Start is tapped: "Starting in ten seconds." for the lead-in ("Starting warm-up
   * in ten seconds." when the workout opens with its warm-up), else the first exercise's name.
   */
  const openWith = (v: TimerView<RunStep>) => {
    if (!soundRef.current) return;
    if (v.current?.lead) {
      if (v.current.warmup && driver.hasWarmupLeadIn()) driver.voice?.announce(['startingWarmupIn']);
      else if (driver.hasLeadIn()) driver.voice?.announce(['startingIn']);
    }
    else announce('start', v);
  };
  const clearCountdown = () => { driver.voice?.clearCountdown(); beeper.stop(); };

  const tick = useCallback(() => {
    const event = machine.current.tick();
    const v = machine.current.view();
    if (soundRef.current && !opening.current && event === 'count') countdownCue(v.left);
    // Beeps are scheduled half a second BEFORE the count starts, on the audio clock, so the
    // first low beep is never missed because a tick ran late (3 low beeps, then the high one).
    else if (soundRef.current && !opening.current && styleRef.current === 'beeps' && v.phase === 'running' && countsDown(v.current) && v.left <= (effCountdown() + BEEP_LOOKAHEAD) * 1000) beeper.schedule(v.left, effCountdown());
    if (event === 'halfway' && getPrefs().halfway) {
      // On screen always (TV, sound off); spoken only with sound on, queued behind any cue.
      setHalfway(true);
      clearTimeout(halfwayTimer.current);
      halfwayTimer.current = setTimeout(() => setHalfway(false), H.labelSeconds * 1000);
      if (soundRef.current) driver.voice?.announce(['halfway']);
    }
    if (event === 'intervalEnd') machine.current.setCountdown(effCountdown()); // out of the lead-in → the device's setting
    if (event === 'done' || event === 'intervalEnd') { opening.current = false; beeper.next(); setHalfway(false); announce(event, v); }
    if (event === 'done') { stopLoop(); releaseWake(); }
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draw, driver]);

  const startOrResume = () => {
    const phase = machine.current.view().phase;
    if (phase === 'running') return;
    if (phase === 'done') return;
    pausedByHide.current = false;
    if (pickedUp) { setPickedUp(false); setMessage(''); }
    stopVoice();
    const fresh = phase === 'ready';
    const stamp = epoch.current;
    const index = machine.current.view().index;
    const reopen = openOnResume.current === index;
    openOnResume.current = null;
    opening.current = soundRef.current && (fresh || reopen);
    if (soundRef.current) {
      setMessage('');
      const slow = () => { if (stamp === epoch.current) setMessage('Getting the voice ready…'); };
      void driver.ensure(slow).then((ok) => {
        if (stamp !== epoch.current || !soundRef.current) return;
        opening.current = false;
        const v = machine.current.view();
        if (ok) {
          setMessage('');
          setAsleep(false);
          if ((fresh || reopen) && v.phase === 'running' && v.index === index) openWith(v);
          joinCountdown();
        } else {
          setAsleep(v.phase === 'running');
          setMessage(isAppleMobile() ? 'No sound? Tap the bar above. Then check the volume, and Silent Mode.' : 'Couldn’t start audio. Tap the sound button to retry.');
        }
      });
    }
    // Resume says exactly where: phones following land there even if a press got lost when the app closed.
    const at = machine.current.view();
    if (fresh) control('start'); else control('resume', { index: at.index, left: at.left });
    machine.current.start();
    clearTimeout(pauseSleep.current);
    void acquireWake();
    if (!loop.current) loop.current = setInterval(tick, 100);
    tick();
  };

  const pause = () => {
    wakeOnTap();
    if (machine.current.view().phase !== 'running') return;
    control('pause');
    machine.current.pause(); stopVoice(); stopLoop(); draw();
    pausedNow(); // the screen stays awake (up to 15 minutes): no locked phone mid-workout
  };
  const toggle = () => { if (follow) return; if (machine.current.view().phase === 'running') pause(); else startOrResume(); };
  const skip = () => {
    if (follow) return;
    wakeOnTap();
    const before = machine.current.view().phase;
    if (before === 'running' || before === 'paused') control('skip');
    stopVoice(); setHalfway(false); machine.current.skip();
    machine.current.setCountdown(effCountdown());
    const v = machine.current.view();
    if (v.phase === 'running') announce('start', v);
    if (v.phase === 'done') { stopLoop(); releaseWake(); }
    tick();
  };
  /**
   * Back: restart this exercise, or go to the previous one (docs/timing-rules.md → Back). Like
   * skip, the step left behind goes quiet at once (queued cues, countdown, beeps, the halfway
   * label), and the arrival opens with its own cue. Paused stays paused; after the end it runs.
   */
  const back = () => {
    if (follow) return;
    wakeOnTap();
    const before = machine.current.view().phase;
    if (before === 'ready') return;
    control('back');
    stopVoice(); setHalfway(false); clearTimeout(halfwayTimer.current);
    machine.current.back();
    machine.current.setCountdown(effCountdown());
    const v = machine.current.view();
    openOnResume.current = v.phase === 'paused' ? v.index : null;
    if (v.phase === 'running') {
      // After the end the audio may have gone to sleep: wake it inside this tap or key press.
      if (before === 'done' && soundRef.current && driver.ctx?.state === 'suspended') void driver.ctx.resume().catch(() => {});
      openWith(v);
      // Tick in step with the new run (its whole seconds), and again after the end.
      stopLoop(); loop.current = setInterval(tick, 100);
      void acquireWake();
    }
    tick();
  };
  /** Where Back would go now (for its label). */
  const peekBack = () => machine.current.peekBack();
  const addRest = () => {
    if (follow) return;
    wakeOnTap();
    const v = machine.current.view();
    if ((v.phase === 'running' || v.phase === 'paused') && v.current?.kind === 'rest') control('addRest');
    clearCountdown(); machine.current.addRest(); tick();
  };
  /**
   * Following the class TV: jump to where it is, by replaying its presses (src/timer/live-replay.ts).
   * The step it leaves goes quiet; a new step opens with its own cue (when this phone's sound is on).
   */
  const adopt = (presses: readonly LivePress[], toLocal: (serverMs: number) => number) => {
    const prev = machine.current.view();
    const m = replayTimer(steps, presses, toLocal, () => performance.now(), effCountdown(), HALFWAY);
    m.tick(); // catch up from the last press to now, quietly
    machine.current = m;
    const v = m.view();
    openOnResume.current = null;
    stopVoice(); setHalfway(false); clearTimeout(halfwayTimer.current);
    if (v.phase === 'running') {
      if (!loop.current) loop.current = setInterval(tick, 100);
      void acquireWake();
      const moved = prev.phase !== 'running' || prev.index !== v.index;
      if (soundRef.current) {
        const stamp = epoch.current;
        void driver.ensure().then((ok) => {
          const now = machine.current.view();
          if (!ok || stamp !== epoch.current || now.phase !== 'running') return;
          if (moved && now.index === v.index) openWith(now);
          joinCountdown();
        });
      }
    } else {
      stopLoop();
      if (v.phase === 'paused') { pausedNow(); void acquireWake(); } else releaseWake(); // the class TV paused: stay awake too
    }
    draw();
  };
  const restart = () => {
    openOnResume.current = null;
    if (pickedUp) { setPickedUp(false); setMessage(''); }
    stopLoop(); stopVoice(); releaseWake(); clearTimeout(pauseSleep.current);
    machine.current = createTimer(steps, () => performance.now(), firstCount(countdownRef.current), HALFWAY);
    draw();
  };
  const setSound = (on: boolean) => {
    setSoundState(on); soundRef.current = on;
    if (!follow) setPref('sound', on); // a joined phone's sound is for this class only
    if (on) { setMessage(''); void driver.ensure().then((ok) => { if (ok) { setAsleep(false); joinCountdown(); } else setAsleep(machine.current.view().phase === 'running'); }); }
    else { stopVoice(); routeAudio(false); setAsleep(false); setMessage('Sound is off.'); }
  };
  /** The "Tap to turn the sound back on" bar: start the sound again inside this tap, and carry on. */
  const wakeSound = () => {
    soundLog('tapped "turn the sound back on"');
    setMessage('');
    void driver.ensure(() => setMessage('Getting the voice ready…')).then((ok) => {
      if (ok) { setAsleep(false); setMessage(''); joinCountdown(); }
      else setMessage(isAppleMobile() ? 'Still no sound: check the volume, and Silent Mode.' : 'Couldn’t start audio.');
    });
  };
  /** 10, 5 or 3 seconds. Works before and during a workout. */
  const setCountdown = (c: CountdownSeconds) => {
    setCountdownState(c); setPref('countdown', c); countdownRef.current = c;
    machine.current.setCountdown(c);
    clearCountdown();
    joinCountdown();
  };
  /** Spoken count or beeps. Works before and during a workout. */
  const setStyle = (s: CountdownStyle) => {
    setStyleState(s); setPref('countdownStyle', s); styleRef.current = s;
    clearCountdown();
    joinCountdown();
  };
  /** A short sample: an opening cue, the chosen countdown, then "Rest." */
  const preview = async () => {
    if (machine.current.view().phase === 'running') return;
    const ok = await driver.ensure();
    if (!ok || !driver.voice) { setMessage('Couldn’t start audio.'); return; }
    stopVoice();
    const n = countdownRef.current;
    driver.voice.announce(['start:Narrow Squat']);
    later(1700, () => {
      if (styleRef.current === 'beeps') beeper.schedule(n * 1000, n);
      else driver.voice?.countdown(n * 1000);
      later(n * 1000 + (styleRef.current === 'beeps' ? 480 : 60), () => driver.voice?.announce(['rest']));
    });
    setMessage(`Playing a ${n}-second ${styleRef.current === 'beeps' ? 'beep' : 'spoken'} countdown with sample cues.`);
  };

  // Settings → Timer changed on this device while the timer is open: keep the screen awake or let it sleep.
  useEffect(() => {
    if (prefs.keepAwake) void acquireWake(); else { releaseWake(); setWakeStatus(''); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs.keepAwake]);

  useEffect(() => {
    if (saved) pausedNow(); // picked up: let the screen sleep 15 minutes from now
    const leave = () => {
      // A joined phone never pauses the class: it just goes quiet, and catches up when it's back.
      if (!follow && machine.current.view().phase === 'running') {
        control('pause');
        machine.current.pause(); pausedByHide.current = true; stopLoop(); releaseWake(); pausedNow(); draw();
      }
      stopVoice(); routeAudio(false);
    };
    // Back on screen: fresh audio (the old one can claim to play and be silent). A paused timer's
    // Resume starts it; a phone following the class keeps going, so it offers the one-tap bar.
    const cameBack = () => {
      if (!soundRef.current) return;
      driver.refresh();
      if (machine.current.view().phase === 'running') setAsleep(true);
    };
    const onVis = () => {
      if (document.hidden) { leave(); return; }
      cameBack();
      void acquireWake(); // paused a moment ago: the screen stays awake again
      if (pausedByHide.current) setMessage('Paused while you were away. Tap Resume to continue.');
    };
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) cameBack(); };
    driver.onState = (state) => {
      if (state === 'running') { setAsleep(false); return; }
      if (state === 'closed') return;
      // Put to sleep by the phone (a call, Siri, an alarm) while the timer runs: try to wake it (that
      // works after some interruptions), and offer the one-tap bar in case it doesn't.
      if (soundRef.current && !document.hidden && machine.current.view().phase === 'running') {
        void driver.ctx?.resume().catch(() => {});
        setAsleep(true);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', onShow);
    routeAudio(soundRef.current);
    // This workout's clips, fetched and decoded before Start (works offline after Start), so Start
    // speaks at once.
    void (soundRef.current ? driver.prepare() : driver.preload());
    return () => {
      clearTimeout(halfwayTimer.current);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', onShow);
      driver.onState = undefined;
      clearTimeout(pauseSleep.current);
      stopLoop(); stopVoice(); releaseWake();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { view, steps, leadInVoice: () => driver.hasLeadIn(), sound, setSound, asleep: asleep && sound, wakeSound, silentSwitchMutes: silentSwitchMutes(), countdown, setCountdown, style, setStyle, halfway, toggle, skip, back, peekBack, addRest, restart, preview, message, pickedUp, wakeStatus, adopt };
}
