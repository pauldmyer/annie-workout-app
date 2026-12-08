import { useReducedMotion } from './Art';

/**
 * The timer's picture for Cardio (Luke, Dec 8 2026): Annie calls a different cardio move each class,
 * so no one exercise is shown, just a heart that beats, with a heartbeat line under it. Same colours as
 * the figures (--art-near / --art-far), so it reads on the work and rest screens and on the TV.
 * Still when "Moving pictures" is off or the phone asks for reduced motion.
 */
export function HeartBeat() {
  const moving = !useReducedMotion();
  return (
    <span className="heart-beat" data-moving={moving || undefined} data-testid="heart-art">
      <svg viewBox="0 0 120 112" role="img" aria-label="Cardio">
        <path className="heart-shape" d="M60 92 C26 70 16 54 16 39 C16 27 25 18 37 18 C47 18 55 24 60 32 C65 24 73 18 83 18 C95 18 104 27 104 39 C104 54 94 70 60 92 Z" />
        <polyline className="heart-line" points="6,100 38,100 46,100 52,88 59,108 66,94 72,100 114,100" />
      </svg>
    </span>
  );
}
