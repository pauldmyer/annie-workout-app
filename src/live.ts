import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';
import { LIVE, LiveFeed, type LiveAction, type LivePlace, type LivePress } from '../shared/live';

// "Join live class" on the app's side (shared/live.ts has the rules):
// - the class TV (a trainer's "Run on TV") sends each button press, with its time on the server's clock;
// - a phone that joins reads the presses about once a second and replays them (src/timer/live-replay.ts).
// Both line their clock up with the server's first (GET /api/live/clock, the quickest of three tries).

/** server time − performance.now(), from the quickest of `tries` round trips. */
export async function measureOffset(tries = 3): Promise<number | null> {
  let best: { rtt: number; offset: number } | null = null;
  for (let i = 0; i < tries; i++) {
    const sent = performance.now();
    try {
      const res = await fetch('/api/live/clock', { cache: 'no-store' });
      const { now } = (await res.json()) as { now: number };
      const back = performance.now();
      const rtt = back - sent;
      if (!best || rtt < best.rtt) best = { rtt, offset: now - (sent + back) / 2 };
    } catch { /* offline: try again, or give up below */ }
  }
  return best?.offset ?? null;
}

/**
 * The class TV leading: returns the timer's onControl, which sends each press to the server in order.
 * Off (undefined) when `on` is false. A press that fails is retried once; the TV never waits for it.
 */
export function useLiveLead(pubId: string, on: boolean): ((a: LiveAction, localMs: number, place?: LivePlace) => void) | undefined {
  const offset = useRef<Promise<number | null> | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => { if (on) offset.current = measureOffset(); }, [on]);
  const send = useCallback((a: LiveAction, localMs: number, place?: LivePlace) => {
    const off = (offset.current ??= measureOffset());
    queue.current = queue.current.then(async () => {
      const o = await off;
      const body = { action: a, ...(o !== null ? { at: Math.round(localMs + o) } : {}), ...(place ? { place } : {}) };
      for (let attempt = 0; attempt < 2; attempt++) {
        try { await api('POST', `/api/live/${pubId}`, body); return; } catch { await new Promise((r) => setTimeout(r, 800)); }
      }
    });
  }, [pubId]);
  return on ? send : undefined;
}

export type FollowStatus = 'joining' | 'waiting' | 'live' | 'offline' | 'unavailable';

export interface LiveFollow {
  status: FollowStatus;
  /** The class's presses so far (null before the TV starts). */
  session: { id: string; presses: LivePress[] } | null;
  /** A press's server time on this device's clock (performance.now()). */
  toLocal: (serverMs: number) => number;
}

/** A phone following the class TV. Reads the presses every LIVE.pollMs while the page is visible. */
export function useLiveFollow(pubId: string, on: boolean): LiveFollow {
  const [state, setState] = useState<{ status: FollowStatus; session: LiveFollow['session'] }>({ status: 'joining', session: null });
  const offset = useRef(0);
  useEffect(() => {
    if (!on) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let feed = '';
    let last = '';
    let wasOffline = false;
    const poll = async () => {
      if (stopped) return;
      if (!document.hidden) {
        try {
          const res = await fetch(`/api/live/feed/${feed}`);
          if (!res.ok) throw new Error(String(res.status));
          const { session } = LiveFeed.parse(await res.json());
          const key = `${session ? `${session.id}|${session.presses.length}|${session.presses.at(-1)?.t ?? ''}` : 'none'}`;
          // Only a change re-renders (and replays): decided here, not inside a state updater, which runs later.
          if (!stopped && (key !== last || wasOffline)) {
            last = key;
            wasOffline = false;
            setState({ status: session ? 'live' : 'waiting', session });
          }
        } catch {
          if (!stopped && !wasOffline) { wasOffline = true; setState((s) => ({ ...s, status: 'offline' })); }
        }
      }
      timer = setTimeout(() => void poll(), LIVE.pollMs);
    };
    void (async () => {
      try {
        ({ feed } = await api<{ feed: string }>('GET', `/api/live/${pubId}`));
      } catch { if (!stopped) setState({ status: 'unavailable', session: null }); return; }
      const o = await measureOffset();
      if (o !== null) offset.current = o;
      void poll();
    })();
    // The clock drifts a little over an hour: line it up again every minute.
    const realign = setInterval(() => { void measureOffset().then((o) => { if (o !== null) offset.current = o; }); }, 60_000);
    return () => { stopped = true; clearTimeout(timer); clearInterval(realign); };
  }, [pubId, on]);
  const toLocal = useCallback((serverMs: number) => serverMs - offset.current, []);
  return { ...state, toLocal };
}
