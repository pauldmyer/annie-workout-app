import { useState, type ReactNode } from 'react';
import { go } from '../App';
import { markWelcomed } from '../store';
import { PoseArt, PoseLoop } from '../ui/Art';
import { AnnieMark } from '../ui/AnnieMark';
import { Icon } from '../ui/icons';

// The Studio's first-time welcome, for trainers: shown once per account (the server remembers it:
// POST /api/me/welcomed), and re-opened any time from Settings → App → Welcome tour (#/studio/welcome).
// Three short cards, then how to get the timer on the class TV. It never sends anything to anyone.

interface Card { title: string; body: ReactNode; figure: ReactNode }

const CARDS: Card[] = [
  {
    title: 'Build a workout',
    body: <>Start from a template (4x2, 3x3, Friday Circuit) or reuse a past workout. Tap a move to swap it; the time adds itself up.</>,
    figure: (
      <span className="wl-build" aria-hidden="true">
        <span className="wl-sheet">
          {['curl', 'goblet-squat', 'bent-over-row'].map((id) => <span key={id} className="wl-row"><PoseArt id={id} size={34} crop /><i /></span>)}
        </span>
        <span className="wl-big"><PoseLoop id="goblet-squat" size={120} /></span>
      </span>
    ),
  },
  {
    title: 'Send it to the class or one person',
    body: <>Pick who and which day. It shows up on their Today, ready to start. Nothing is emailed.</>,
    figure: (
      <span className="wl-send" aria-hidden="true">
        <span className="wl-group">{['curl', 'lateral-raise', 'goblet-squat'].map((id) => <PoseArt key={id} id={id} size={64} crop />)}</span>
        <span className="wl-chips"><span className="wl-chip">Whole class</span><span className="wl-chip">One person</span></span>
      </span>
    ),
  },
  {
    title: 'Run it on the TV',
    body: <>Open it with <strong>Run on TV</strong> and press Start. The voice, the moves and the rests run by themselves.</>,
    figure: (
      <span className="wl-tv" aria-hidden="true">
        <span className="wl-screen"><span className="wl-clock">0:45</span><PoseLoop id="kettlebell-swing" size={92} /></span>
        <span className="wl-stand" />
      </span>
    ),
  },
];

export function Welcome({ onDone }: { onDone?: () => void }) {
  const [step, setStep] = useState(0);
  const finish = () => { markWelcomed(); if (onDone) onDone(); else go('/studio'); };
  const tv = step === CARDS.length;
  const card = CARDS[step];
  return (
    <main className="welcome" data-testid="welcome">
      <div className="welcome-card" role="group" aria-roledescription="slide" aria-label={tv ? 'How to get this on your TV' : `${step + 1} of ${CARDS.length}: ${card!.title}`}>
        <div className="welcome-top">
          <AnnieMark size={34} />
          <button className="btn ghost small" onClick={finish} data-testid="welcome-skip">{tv ? 'Close' : 'Skip'}</button>
        </div>
        {!tv && card ? (
          <>
            <div className="welcome-figure">{card.figure}</div>
            <p className="kicker">Welcome to your studio · {step + 1} of {CARDS.length}</p>
            <h1 className="welcome-title">{card.title}</h1>
            <p className="welcome-body">{card.body}</p>
          </>
        ) : (
          <TvHowTo />
        )}
        <div className="welcome-dots" aria-hidden="true">{[...CARDS, null].map((_, i) => <i key={i} className={i === step ? 'on' : ''} />)}</div>
        <div className="welcome-actions">
          {step > 0 && <button className="btn" onClick={() => setStep(step - 1)} data-testid="welcome-back"><Icon name="back" size={18} /> Back</button>}
          {tv
            ? <button className="btn primary" onClick={finish} data-testid="welcome-done">Start using the studio</button>
            : <button className="btn primary" onClick={() => setStep(step + 1)} data-testid="welcome-next">Next <Icon name="chevron" size={18} /></button>}
        </div>
      </div>
    </main>
  );
}

function TvHowTo() {
  return (
    <div className="welcome-tv" data-testid="welcome-tv">
      <p className="kicker">Welcome to your studio</p>
      <h1 className="welcome-title">How to get this on your TV</h1>
      <section className="tv-way">
        <h2><Icon name="tv" size={20} /> From an iPhone or iPad</h2>
        <p className="hint">With an Apple TV, or a TV that has AirPlay.</p>
        <ol className="steps">
          <li>Open the workout in Schedule and tap <strong>Run on TV</strong>.</li>
          <li>Open Control Center (swipe down from the top-right corner) and tap <strong>Screen Mirroring</strong>.</li>
          <li>Pick the TV. Press <strong>Start</strong> on your phone.</li>
          <li>If the sound stays on the phone: open Control Center, press and hold the music tile, tap the AirPlay icon and pick the TV.</li>
        </ol>
      </section>
      <section className="tv-way">
        <h2><Icon name="tv" size={20} /> From a laptop</h2>
        <p className="hint">With an HDMI cable to the TV.</p>
        <ol className="steps">
          <li>Plug the laptop into the TV and pick that input on the TV.</li>
          <li>Open the workout in Schedule and click <strong>Run on TV</strong>.</li>
          <li>Make the browser full screen (on a Mac: Control-Command-F; on Windows: F11).</li>
          <li>The keyboard works the timer: <kbd>Space</kbd> pauses, <kbd>←</kbd> goes back, <kbd>→</kbd> skips.</li>
        </ol>
      </section>
    </div>
  );
}
