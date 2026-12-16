import { useEffect, useRef, useState } from 'react';

// The Christmas welcome (Luke, Dec 14 2026): Annie scans the QR code in her present and this plays,
// then its last frame's "Open your app" button takes her to sign-in. Nothing links here; it works
// signed in or out. Take it out after the reveal (HANDOFF.md → "Where things stand").
//
// The video draws the button itself (at BUTTON, in its 1080×1920 picture); a real link sits
// exactly on top of it once the video ends, so tapping the button works.
//
// A seamless start (Luke, Dec 16 2026): the poster is the video's first frame, it stays on top until the
// video is really playing (no dark gap while it loads), and the play button fades out instead of vanishing.

export const WELCOME_VIDEO = '/welcome/intro.mp4';
const POSTER = '/welcome/poster.jpg';
/** The drawn "Open your app" button in the video's 1080×1920 picture. */
export const BUTTON = { left: 250, top: 1400, width: 580, height: 132 };
const pct = (v: number, of: number) => `${(v / of) * 100}%`;

type Stage = 'ready' | 'playing' | 'ended' | 'failed';

export function ChristmasWelcome() {
  const video = useRef<HTMLVideoElement>(null);
  const [stage, setStage] = useState<Stage>('ready');
  // The video has drawn a frame of its own: the poster on top can go.
  const [rolling, setRolling] = useState(false);
  // The play button stays a moment after the tap, fading out.
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setLeaving(false), 450);
    return () => clearTimeout(t);
  }, [leaving]);

  const play = () => {
    const v = video.current;
    if (!v) return;
    v.currentTime = 0;
    if (stage === 'ready') setLeaving(true);
    setStage('playing');
    v.play().catch(() => setStage('failed'));
  };
  // Straight to the last frame, where the button is.
  const skip = () => {
    const v = video.current;
    if (v && Number.isFinite(v.duration)) { v.pause(); v.currentTime = Math.max(0, v.duration - 0.05); }
    setStage('ended');
  };

  return (
    <main className="xmas" data-testid="xmas">
      <div className="xmas-frame" data-testid="xmas-frame">
        <video
          ref={video}
          className="xmas-video"
          src={WELCOME_VIDEO}
          poster={POSTER}
          playsInline
          preload="metadata"
          aria-label="Welcome to Annie Exercises"
          onPlaying={() => setRolling(true)}
          onEnded={() => setStage('ended')}
          onError={() => setStage('failed')}
          data-testid="xmas-video"
        />
        <img className={'xmas-cover' + (rolling || stage === 'ended' ? ' off' : '')} src={POSTER} alt="" aria-hidden="true" />
        {(stage === 'ready' || leaving) && (
          <button className={'xmas-play' + (stage === 'ready' ? '' : ' leaving')} onClick={play} disabled={stage !== 'ready'} data-testid="xmas-play">
            <span className="xmas-play-disc" aria-hidden="true">
              <svg width="44" height="44" viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor" /></svg>
            </span>
            <span>Tap to play</span>
            <span className="xmas-play-note">Turn your sound on</span>
          </button>
        )}
        {stage === 'playing' && (
          <button className="xmas-skip" onClick={skip} data-testid="xmas-skip">Skip</button>
        )}
        {(stage === 'ended' || stage === 'failed') && (
          <>
            <a
              href="#/"
              className={'xmas-open' + (stage === 'failed' ? ' shown' : '')}
              style={{ left: pct(BUTTON.left, 1080), top: pct(BUTTON.top, 1920), width: pct(BUTTON.width, 1080), height: pct(BUTTON.height, 1920) }}
              data-testid="xmas-open"
            >
              <span className={stage === 'failed' ? '' : 'sr-only'}>Open your app</span>
            </a>
            <button className="xmas-again" onClick={play} data-testid="xmas-again">Watch again</button>
          </>
        )}
      </div>
    </main>
  );
}
