import { useState } from 'react';
import { Icon } from '../ui/icons';

// Everything a client can watch for one move:
//  1. Annie's own form video (uploaded from her phone), first, playing inline;
//     "Open video" if this browser can't play it (e.g. an iPhone HEVC .mov on some laptops).
//  2. A demo link: YouTube plays inline in a privacy-friendly youtube-nocookie embed (with
//     "Open in YouTube" as the fallback); any other https link opens in a new tab.

/** The YouTube video id from youtube.com/watch?v=, youtu.be/, /shorts/, /embed/ or /live/ links. */
export function youTubeId(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^(www\.|m\.|music\.)/, '');
    let id: string | null = null;
    if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0] ?? null;
    else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      if (u.pathname === '/watch') id = u.searchParams.get('v');
      else id = /^\/(?:shorts|embed|live)\/([^/?#]+)/.exec(u.pathname)?.[1] ?? null;
    }
    return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export const embedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1`;

/** Can this browser play the video type? ("" means no.) */
function canPlay(contentType: string): boolean {
  if (typeof document === 'undefined') return false;
  return document.createElement('video').canPlayType(contentType) !== '';
}

/**
 * Only web addresses (https://, http://, or the app's own /…) become links or players: a stored value
 * like "javascript:…" never does (Dec 14 2026, security sweep; the server only saves https links anyway).
 */
export const webUrl = (u?: string) => (u && /^(https?:\/\/|\/(?!\/))/i.test(u.trim()) ? u : undefined);

export function MoveMedia({ name, demoUrl: rawDemo, video: rawVideo }: { name: string; demoUrl?: string; video?: { url: string; contentType: string } }) {
  const [open, setOpen] = useState(false);
  const demoUrl = webUrl(rawDemo);
  const video = rawVideo && webUrl(rawVideo.url) ? rawVideo : undefined;
  const yt = demoUrl ? youTubeId(demoUrl) : null;
  if (!demoUrl && !video) return null;
  return (
    <div className="move-media">
      {video && (
        <figure className="annie-video" data-testid="annie-video">
          <figcaption>Annie’s form video</figcaption>
          {canPlay(video.contentType)
            ? <video controls playsInline preload="metadata" src={video.url} aria-label={`Annie’s form video: ${name}`} />
            : <a className="btn small" href={video.url} target="_blank" rel="noreferrer" data-testid="open-video"><Icon name="play" size={14} /> Open video</a>}
        </figure>
      )}
      {demoUrl && yt && (
        <>
          <button className="btn small watch-how" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`Watch how to do ${name}`} data-testid="watch-how">
            <Icon name="play" size={14} /> {open ? 'Hide video' : 'Watch how'}
          </button>
          {open && (
            <div className="yt-embed">
              <iframe src={embedUrl(yt)} title={`How to do ${name}`} allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowFullScreen loading="lazy" referrerPolicy="strict-origin-when-cross-origin" data-testid="yt-embed" />
              <a className="small" href={demoUrl} target="_blank" rel="noreferrer">Open in YouTube</a>
            </div>
          )}
        </>
      )}
      {demoUrl && !yt && (
        <a className="btn small watch-how" href={demoUrl} target="_blank" rel="noreferrer" aria-label={`Watch how to do ${name} (opens the video)`} data-testid="watch-how">
          <Icon name="play" size={14} /> Watch how
        </a>
      )}
    </div>
  );
}
