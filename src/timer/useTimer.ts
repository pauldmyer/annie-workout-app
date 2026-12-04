import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createTimer, type Timer, type TimerView } from './engine';
import { cuesFor, isAppleMobile, routeAudio, VoiceDriver } from './voice';
import type { Step } from '../../shared/types';

// React wiring for one running session. Follows reference app.js closely:
// - opening cue only after audio is confirmed running (no clipped "Start")
// - countdown joins mid-way at a whole word, never mid-number
// - natural ends say "Time" then the next opening cue, queued (no overlap)
// - skip/pause stop the voice; +30 s fades the active countdown
// - leaving the page pauses (decision: pause-and-offer-Resume; see docs/open-decisions.md)
// - screen wake lock while running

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
  const [countdown, setCountdownState] = useState<5 | 10>(() => (load<number>('timer-countdown', 10) === 5 ? 5 : 10));
  const machine = useRef<Timer<Step>>(createTimer(steps, () => performance.now(), countdown));
  const [view, setView] = useState<TimerView<Step>>(() => machine.current.view());
  const [message, setMessage] = useState('');
  const [wakeStatus, setWakeStatus] = useState('');
  const driver = useMemo(() => new VoiceDriver(), []);
  const loop = useRef<ReturnType<typeof setInterval> | null>(null);
  const opening = useRef(false);
  const epoch = useRef(0);
  const wake = useRef<WakeLockSentinel | null>(null);
  const pausedByHide = useRef(false);
  const soundRef = useRef(sound);
  soundRef.current = sound;

  const draw = useCallback(() => setView({ ...machine.current.view() }), []);
  const stopLoop = () => { if (loop.current) { clearInterval(loop.current); loop.current = null; } };
  const stopVoice = useCallback(() => { epoch.current++; opening.current = false; driver.voice?.stop(); }, [driver]);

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
    if (soundRef.current) driver.voice?.announce(cuesFor(event, v.current));
  };
  const joinCountdown = () => {
    const v = machine.current.view();
    if (soundRef.current && !opening.current && v.phase === 'running' && v.left <= countdown * 1000) driver.voice?.countdown(v.left);
  };

  const tick = useCallback(() => {
    const event = machine.current.tick();
    const v = machine.current.view();
    if (soundRef.current && !opening.current && event === 'count') driver.voice?.countdown(v.left);
    if (event === 'done' || event === 'intervalEnd') { opening.current = false; announce(event, v); }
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
    stopVoice(); machine.current.skip();
    const v = machine.current.view();
    if (v.phase === 'running') announce('start', v);
    if (v.phase === 'done') { stopLoop(); releaseWake(); }
    tick();
  };
  const addRest = () => { driver.voice?.clearCountdown(); machine.current.addRest(); tick(); };
  const restart = () => {
    stopLoop(); stopVoice(); releaseWake();
    machine.current = createTimer(steps, () => performance.now(), countdown);
    draw();
  };
  const setSound = (on: boolean) => {
    setSoundState(on); store('timer-sound', on); soundRef.current = on;
    if (on) { setMessage(''); void driver.ensure().then((ok) => { if (ok) joinCountdown(); }); }
    else { stopVoice(); routeAudio(false); setMessage('Sound is off.'); }
  };
  const setCountdown = (c: 5 | 10) => {
    setCountdownState(c); store('timer-countdown', c);
    if (machine.current.view().phase === 'ready') { machine.current = createTimer(steps, () => performance.now(), c); draw(); }
  };
  const preview = async () => {
    if (machine.current.view().phase === 'running') return;
    const ok = await driver.ensure();
    setMessage(ok && driver.voice?.preview(countdown) ? `Playing the ${countdown}-second countdown with sample cues.` : 'Couldn’t start audio.');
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
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', leave);
      stopLoop(); stopVoice(); releaseWake();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { view, steps, sound, setSound, countdown, setCountdown, toggle, skip, addRest, restart, preview, message, wakeStatus };
}
