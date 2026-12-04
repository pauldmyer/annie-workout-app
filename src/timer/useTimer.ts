import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createTimer, type CountdownSeconds, type HalfwayRule, type Timer, type TimerView } from './engine';
import { TIMER_DEFAULTS } from '../../shared/template-defaults';
import { Beeper } from './beeps';
import { cuesFor, isAppleMobile, routeAudio, VoiceDriver } from './voice';
import type { Step } from '../../shared/types';

// React wiring for one running session. Follows reference app.js closely:
// - opening cue only after audio is confirmed running (no clipped "Start")
// - countdown joins mid-way at a whole word (or whole-second beep), never mid-number
// - natural ends go straight into the next opening cue (no "Time." since Dec 2026), queued, no overlap
// - skip/pause stop the voice and beeps; +30 s fades the active countdown
// - "That's halfway" once per work interval at its midpoint (rules: TIMER_DEFAULTS.halfway),
//   queued behind any other cue, also shown on screen
// - leaving the page pauses (decision: pause-and-offer-Resume; see docs/open-decisions.md)
// - screen wake lock while running
// Countdown length (10/5/3) and style (spoken count or beeps) are per device and can be
// changed at any time, including mid-interval.

export type CountdownStyle = 'voice' | 'beeps';

const H = TIMER_DEFAULTS.halfway;
/** Work intervals only; block items (cardio, run/carry, plank, stretches) only if configured. */
const HALFWAY: HalfwayRule<Step> | undefined = H.enabled
  ? { eligible: (s) => s.kind === 'work' && (!s.block || H.inBlocks), minSeconds: H.minIntervalSeconds, clearOfCountdown: H.clearOfCountdownSeconds }
  : undefined;
const validCountdown = (v: unknown): CountdownSeconds => (v === 10 || v === 5 || v === 3 ? v : TIMER_DEFAULTS.countdownSeconds);

function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : (JSON.parse(v) as T);
  } catch {
    return fallback;
  }
}
function store(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode */ }
}

export function useTimer(steps: readonly Step[]) {
  const [sound, setSoundState] = useState<boolean>(() => load('timer-sound', true));
  const [countdown, setCountdownState] = useState<CountdownSeconds>(() => validCountdown(load<unknown>('timer-countdown', TIMER_DEFAULTS.countdownSeconds)));
  const [style, setStyleState] = useState<CountdownStyle>(() => {
    const s = load<string>('timer-countdown-style', TIMER_DEFAULTS.countdownStyle);
    return s === 'beeps' || s === 'voice' ? s : TIMER_DEFAULTS.countdownStyle;
  });
  const machine = useRef<Timer<Step>>(createTimer(steps, () => performance.now(), countdown, HALFWAY));
  const [halfway, setHalfway] = useState(false);
  const halfwayTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [view, setView] = useState<TimerView<Step>>(() => machine.current.view());
  const [message, setMessage] = useState('');
  const [wakeStatus, setWakeStatus] = useState('');
  const driver = useMemo(() => new VoiceDriver(steps), []); // eslint-disable-line react-hooks/exhaustive-deps
  const beeper = useMemo(() => new Beeper(() => driver.ctx), [driver]);
  const loop = useRef<ReturnType<typeof setInterval> | null>(null);
  const opening = useRef(false);
  const epoch = useRef(0);
  const wake = useRef<WakeLockSentinel | null>(null);
  const pausedByHide = useRef(false);
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const countdownRef = useRef(countdown);
  countdownRef.current = countdown;
  const styleRef = useRef(style);
  styleRef.current = style;

  const draw = useCallback(() => setView({ ...machine.current.view() }), []);
  const stopLoop = () => { if (loop.current) { clearInterval(loop.current); loop.current = null; } };
  const stopVoice = useCallback(() => { epoch.current++; opening.current = false; driver.voice?.stop(); beeper.stop(); }, [driver, beeper]);
  /** Run `fn` after `ms`, unless the voice was stopped in between (pause, skip, leave). */
  const later = (ms: number, fn: () => void) => {
    const stamp = epoch.current;
    setTimeout(() => { if (stamp === epoch.current) fn(); }, ms);
  };

  const releaseWake = () => { const w = wake.current; wake.current = null; if (w && !w.released) void w.release().catch(() => {}); };
  const acquireWake = async () => {
    if (wake.current || document.hidden || machine.current.view().phase !== 'running') return;
    if (!('wakeLock' in navigator)) { setWakeStatus('Keep the screen on — this browser can’t hold it awake.'); return; }
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (machine.current.view().phase !== 'running') { void lock.release(); return; }
      wake.current = lock;
      setWakeStatus('Screen stays awake while the timer runs.');
      lock.addEventListener('release', () => { if (wake.current === lock) wake.current = null; });
    } catch { setWakeStatus('Couldn’t keep the screen awake. Keep it visible.'); }
  };

  const announce = (event: 'start' | 'intervalEnd' | 'done', v: TimerView<Step>) => {
    if (!soundRef.current) return;
    const keys = cuesFor(event, v.current, driver.assets());
    // With beeps, let the end-of-interval tone finish before the next cue speaks.
    const wait = styleRef.current === 'beeps' ? beeper.msUntilQuiet() : 0;
    if (wait > 0) later(wait + 30, () => driver.voice?.announce(keys));
    else driver.voice?.announce(keys);
  };
  /** Start (or join) this interval's countdown in the chosen style. */
  const countdownCue = (leftMs: number) => {
    if (styleRef.current === 'beeps') beeper.schedule(leftMs, countdownRef.current);
    else driver.voice?.countdown(leftMs);
  };
  const joinCountdown = () => {
    const v = machine.current.view();
    if (soundRef.current && !opening.current && v.phase === 'running' && v.left <= countdownRef.current * 1000) countdownCue(v.left);
  };
  const clearCountdown = () => { driver.voice?.clearCountdown(); beeper.stop(); };

  const tick = useCallback(() => {
    const event = machine.current.tick();
    const v = machine.current.view();
    if (soundRef.current && !opening.current && event === 'count') countdownCue(v.left);
    if (event === 'halfway') {
      // On screen always (TV, sound off); spoken only with sound on, queued behind any cue.
      setHalfway(true);
      clearTimeout(halfwayTimer.current);
      halfwayTimer.current = setTimeout(() => setHalfway(false), H.labelSeconds * 1000);
      if (soundRef.current) driver.voice?.announce(['halfway']);
    }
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
    stopVoice();
    const fresh = phase === 'ready';
    const stamp = epoch.current;
    const index = machine.current.view().index;
    opening.current = soundRef.current && fresh;
    if (soundRef.current) {
      setMessage('');
      void driver.ensure().then((ok) => {
        if (stamp !== epoch.current || !soundRef.current) return;
        opening.current = false;
        const v = machine.current.view();
        if (ok) {
          if (fresh && v.phase === 'running' && v.index === index) announce('start', v);
          joinCountdown();
        } else setMessage(isAppleMobile() ? 'No sound? Turn off Silent Mode and raise the volume.' : 'Couldn’t start audio. Tap the sound button to retry.');
      });
    }
    machine.current.start();
    void acquireWake();
    if (!loop.current) loop.current = setInterval(tick, 100);
    tick();
  };

  const pause = () => {
    if (machine.current.view().phase !== 'running') return;
    machine.current.pause(); stopVoice(); releaseWake(); stopLoop(); draw();
  };
  const toggle = () => (machine.current.view().phase === 'running' ? pause() : startOrResume());
  const skip = () => {
    stopVoice(); setHalfway(false); machine.current.skip();
    const v = machine.current.view();
    if (v.phase === 'running') announce('start', v);
    if (v.phase === 'done') { stopLoop(); releaseWake(); }
    tick();
  };
  const addRest = () => { clearCountdown(); machine.current.addRest(); tick(); };
  const restart = () => {
    stopLoop(); stopVoice(); releaseWake();
    machine.current = createTimer(steps, () => performance.now(), countdownRef.current, HALFWAY);
    draw();
  };
  const setSound = (on: boolean) => {
    setSoundState(on); store('timer-sound', on); soundRef.current = on;
    if (on) { setMessage(''); void driver.ensure().then((ok) => { if (ok) joinCountdown(); }); }
    else { stopVoice(); routeAudio(false); setMessage('Sound is off.'); }
  };
  /** 10, 5 or 3 seconds. Works before and during a workout. */
  const setCountdown = (c: CountdownSeconds) => {
    setCountdownState(c); store('timer-countdown', c); countdownRef.current = c;
    machine.current.setCountdown(c);
    clearCountdown();
    joinCountdown();
  };
  /** Spoken count or beeps. Works before and during a workout. */
  const setStyle = (s: CountdownStyle) => {
    setStyleState(s); store('timer-countdown-style', s); styleRef.current = s;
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

  useEffect(() => {
    const leave = () => {
      if (machine.current.view().phase === 'running') {
        machine.current.pause(); pausedByHide.current = true; stopLoop(); releaseWake(); draw();
      }
      stopVoice(); routeAudio(false);
    };
    const onVis = () => { if (document.hidden) leave(); else if (pausedByHide.current) setMessage('Paused while you were away. Tap Resume to continue.'); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', leave);
    routeAudio(soundRef.current);
    void driver.preload(); // this workout's clips, before Start (works offline after Start)
    return () => {
      clearTimeout(halfwayTimer.current);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', leave);
      stopLoop(); stopVoice(); releaseWake();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { view, steps, sound, setSound, countdown, setCountdown, style, setStyle, halfway, toggle, skip, addRest, restart, preview, message, wakeStatus };
}
