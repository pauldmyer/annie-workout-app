import { useEffect, useRef, useState } from 'react';
import { Icon } from './ui/icons';

// The Christmas welcome (Luke, Dec 14 2026): Annie scans the QR code in her present and this plays,
// then its last frame's "Open your app" button opens her app. Since Dec 23 2026 (Luke) it's kept for her
// to watch again: trainers only (src/App.tsx), from Settings → Admin → Welcome video, which × returns to.
//
// The video draws the button itself (at BUTTON, in its 1080×1920 picture); a real link sits
// exactly on top of it once the video ends, so tapping the button works.
//
// A seamless start (Luke, Dec 16 2026): the poster is the video's first frame, it stays on top until the
// video is really playing (no dark gap while it loads), and the play button fades out instead of vanishing.
//
// Pausing (Luke, Dec 17 2026): tapping the video while it plays pauses it and shows the play button and a
// bar along the bottom to move through it; playing again hides both. Never tapped, neither ever shows.
//
// The ending (Luke, Dec 18 2026): from "Merry Christmas, Mom" on (FINALE), a tap no longer pauses, and once
// the drawn button is up (BUTTON_UP) the real link sits on it, so tapping it opens the app straight away.

export const WELCOME_VIDEO = '/welcome/intro.mp4';
const POSTER = '/welcome/poster.jpg';
/** The drawn "Open your app" button in the video's 1080×1920 picture. */
export const BUTTON = { left: 250, top: 1400, width: 580, height: 132 };
/** Seconds into the video: the closing card ("Merry Christmas, Mom") starts, and its button is fully up. */
export const FINALE = 121.7;
export const BUTTON_UP = 126.5;
const pct = (v: number, of: number) => `${(v / of) * 100}%`;

type Stage = 'ready' | 'playing' | 'paused' | 'ended' | 'failed';

export function ChristmasWelcome() {
  const video = useRef<HTMLVideoElement>(null);
  const [stage, setStage] = useState<Stage>('ready');
  // The video has drawn a frame of its own: the poster on top can go.
  const [rolling, setRolling] = useState(false);
  // The play button stays a moment after the tap, fading out.
  const [leaving, setLeaving] = useState(false);
  // Paused: the play button says nothing but plays on from here, and the bar shows where we are.
  const [resuming, setResuming] = useState(false);
  const [at, setAt] = useState(0);
  const [length, setLength] = useState(0);
  // Where the video is, as far as the ending cares: before it, in it, or with the button up.
  const [finale, setFinale] = useState(false);
  const [buttonUp, setButtonUp] = useState(false);
  const track = (t: number) => {
    setFinale(t >= FINALE);
    setButtonUp(t >= BUTTON_UP);
  };
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setLeaving(false), 450);
    return () => clearTimeout(t);
  }, [leaving]);

  const play = () => {
    const v = video.current;
    if (!v) return;
    v.currentTime = 0;
    track(0);
    if (stage === 'ready') setLeaving(true);
    setResuming(false);
    setStage('playing');
    v.play().catch(() => setStage('failed'));
  };
  const pause = () => {
    const v = video.current;
    if (!v) return;
    v.pause();
    setAt(v.currentTime);
    setLength(Number.isFinite(v.duration) ? v.duration : 0);
    setResuming(true);
    setStage('paused');
  };
  const resume = () => {
    const v = video.current;
    if (!v) return;
    setLeaving(true);
    setStage('playing');
    v.play().catch(() => setStage('failed'));
  };
  const seek = (t: number) => {
    const v = video.current;
    if (v) v.currentTime = t;
    setAt(t);
    track(t);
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
          onTimeUpdate={(e) => track(e.currentTarget.currentTime)}
          onEnded={() => setStage('ended')}
          onError={() => setStage('failed')}
          data-testid="xmas-video"
        />
        <img className={'xmas-cover' + (rolling || stage === 'ended' ? ' off' : '')} src={POSTER} alt="" aria-hidden="true" />
        {stage === 'playing' && !finale && (
          <button className="xmas-tap" onClick={pause} aria-label="Pause" data-testid="xmas-pause" />
        )}
        {(stage === 'ready' || stage === 'paused' || leaving) && (
          <button
            className={'xmas-play' + (resuming ? ' resume' : '') + (stage === 'ready' || stage === 'paused' ? '' : ' leaving')}
            onClick={stage === 'paused' ? resume : play}
            disabled={stage !== 'ready' && stage !== 'paused'}
            aria-label={resuming ? 'Play' : undefined}
            data-testid="xmas-play"
          >
            <span className="xmas-play-disc" aria-hidden="true">
              <svg width="44" height="44" viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor" /></svg>
            </span>
            {!resuming && (
              <>
                <span>Tap to play</span>
                <span className="xmas-play-note">Turn your sound on</span>
              </>
            )}
          </button>
        )}
        {stage === 'paused' && (
          <div className="xmas-scrub" data-testid="xmas-scrub">
            <span>{clock(at)}</span>
            <input
              type="range"
              min={0}
              max={length}
              step={0.1}
              value={Math.min(at, length)}
              onChange={(e) => seek(Number(e.target.value))}
              aria-label="Where you are in the video"
              style={{ ['--done' as string]: length ? `${(Math.min(at, length) / length) * 100}%` : '0%' }}
            />
            <span>{clock(length)}</span>
          </div>
        )}
        {stage !== 'playing' && <a className="xmas-close" href="#/studio/settings/admin/welcome" aria-label="Close" data-testid="xmas-close"><Icon name="x" size={22} /></a>}
        {(stage === 'playing' || stage === 'paused') && (
          <button className="xmas-skip" onClick={skip} data-testid="xmas-skip">Skip</button>
        )}
        {(stage === 'ended' || stage === 'failed' || (stage === 'playing' && buttonUp)) && (
          <a
            href="#/"
            className={'xmas-open' + (stage === 'failed' ? ' shown' : '')}
            style={{ left: pct(BUTTON.left, 1080), top: pct(BUTTON.top, 1920), width: pct(BUTTON.width, 1080), height: pct(BUTTON.height, 1920) }}
            data-testid="xmas-open"
          >
            <span className={stage === 'failed' ? '' : 'sr-only'}>Open your app</span>
          </a>
        )}
        {(stage === 'ended' || stage === 'failed') && (
          <button className="xmas-again" onClick={play} data-testid="xmas-again">Watch again</button>
        )}
      </div>
    </main>
  );
}

// 83.4 seconds → "1:23".
function clock(t: number): string {
  const s = Math.max(0, Math.floor(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
