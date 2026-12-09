import { TIMER_DEFAULTS } from '../../shared/template-defaults';
import type { HalfwayRule } from './engine';
import type { RunStep } from './run-steps';

const H = TIMER_DEFAULTS.halfway;
/**
 * Which intervals get "That's halfway": work intervals only, not the lead-in, and no block items
 * (warm-up, cardio, run/carry, stretches) unless configured, except an item marked for it: the
 * closing plank (Paul, Dec 8 2026).
 */
export const HALFWAY: HalfwayRule<RunStep> | undefined = H.enabled
  ? { eligible: (s) => s.kind === 'work' && !s.lead && (!s.block || H.inBlocks || !!s.halfway), minSeconds: H.minIntervalSeconds, clearOfCountdown: H.clearOfCountdownSeconds }
  : undefined;
