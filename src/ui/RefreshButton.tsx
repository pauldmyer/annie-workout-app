import { useEffect, useState } from 'react';
import { refreshSchedule } from '../store';
import { Icon } from './icons';

/** Refresh: Schedule (trainers) and Today (clients) fetch the newest sent workouts. */
export function RefreshButton() {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  useEffect(() => {
    if (state !== 'done') return;
    const t = setTimeout(() => setState('idle'), 2000);
    return () => clearTimeout(t);
  }, [state]);
  const go = async () => {
    if (state === 'busy') return;
    setState('busy');
    setState((await refreshSchedule()) ? 'done' : 'idle');
  };
  return (
    <button type="button" className="btn ghost small refresh-btn" onClick={go} aria-busy={state === 'busy'} data-testid="refresh">
      <Icon name={state === 'done' ? 'check' : 'restart'} size={16} />
      <span aria-live="polite">{state === 'busy' ? 'Refreshing…' : state === 'done' ? 'Up to date' : 'Refresh'}</span>
    </button>
  );
}
