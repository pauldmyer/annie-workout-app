import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useStore } from '../store';
import { stationSections } from '../player/stations';
import { appleMobile } from '../pwa/InstallHint';
import { artNow, hasArt, preloadArt, subscribeArt } from '../ui/art-store';
import { Icon } from '../ui/icons';
import type { ArtData } from '../../shared/types';
import { measureText, signsPdf } from './sign-pdf';
import { signSvg } from './sign-sheet';

/** Annie's official logo (the light version always: the signs print on white), drawn into each sign. */
function useLogo(): string | undefined {
  const [logo, setLogo] = useState<string>();
  useEffect(() => {
    let on = true;
    fetch('/brand/annie-logo-hrztl.svg').then((r) => (r.ok ? r.text() : '')).catch(() => '').then((t) => { if (on) setLogo(t); });
    return () => { on = false; };
  }, []);
  return logo;
}

/**
 * Printable station signs for a Friday Circuit (Luke, Dec 8 2026): one page per station with its big
 * number, the move's name, its picture and Annie's cue, to tape up before class. Works when the TV or
 * the Wi-Fi doesn't. `#/studio/signs/<publication id>`, from Schedule or a past workout.
 *
 * Print: a laptop or an Android phone prints the page. An iPhone or iPad gets the same signs as a PDF in its
 * share sheet, where Print is: the Home Screen app can't print a page itself (Luke, Dec 31 2026).
 */
export function StationSigns({ id }: { id: string }) {
  const p = useStore((s) => s.publications.find((x) => x.id === id));
  const moves = useMemo(() => (p ? [...stationSections(p.snapshot).values()][0] : undefined), [p]);
  const logo = useLogo();
  const [artReady, setArtReady] = useState(false);
  const artOf = useSyncExternalStore(subscribeArt, artNow);

  /** Each move's pictures: its own, or both of an "or" move's when both have one. */
  const ids = useMemo(() => moves?.map((m) => {
    if (m.showArt === false || !hasArt(m.exerciseId)) return [];
    return m.or && m.or.showArt !== false && hasArt(m.or.exerciseId) ? [m.exerciseId, m.or.exerciseId] : [m.exerciseId];
  }), [moves]);
  useEffect(() => {
    let on = true;
    if (ids) void preloadArt(ids.flat()).then(() => { if (on) setArtReady(true); });
    return () => { on = false; };
  }, [ids]);

  const svgs = useMemo(() => (moves && ids && artReady && logo !== undefined
    ? moves.map((move, i) => signSvg({ move, arts: ids[i]!.map((a) => artOf.get(a)).filter((a): a is ArtData => !!a), station: i + 1, stations: moves.length, logo, measure: measureText }))
    : undefined), [moves, ids, artReady, artOf, logo]);

  // iPhone and iPad: the PDF is made as soon as the signs are, because the share sheet only opens straight from a tap.
  const [viaPdf] = useState(() => appleMobile() && typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([''], 'signs.pdf', { type: 'application/pdf' })] }));
  const [pdf, setPdf] = useState<File | 'failed'>();
  const title = p?.snapshot.title;
  useEffect(() => {
    if (!viaPdf || !svgs) return;
    let on = true;
    setPdf(undefined);
    signsPdf(svgs, () => !on)
      .then((b) => { if (on && b) setPdf(new File([b], `${(title ?? '').replace(/[^\w -]+/g, '').trim() || 'Workout'} station signs.pdf`, { type: 'application/pdf' })); })
      .catch(() => { if (on) setPdf('failed'); });
    return () => { on = false; };
  }, [viaPdf, svgs, title]);
  const [shareFailed, setShareFailed] = useState(false);

  if (!p || !moves) {
    return <main className="center-page"><div className="empty-card"><h1>No stations here</h1><p className="muted">Station signs are for station circuits, like the Friday Circuit.</p><a className="btn" href="#/studio/schedule">Back to Schedule</a></div></main>;
  }
  const ready = !!svgs && (!viaPdf || !!pdf);
  const print = () => {
    if (!(pdf instanceof File)) { window.print(); return; }
    setShareFailed(false);
    // Closing the share sheet without printing isn't a problem to report.
    navigator.share({ files: [pdf] }).catch((e: unknown) => { if ((e as Error)?.name !== 'AbortError') setShareFailed(true); });
  };
  return (
    <div className="signs-page">
      <div className="signs-bar">
        <button className="icon-btn" onClick={() => (history.length > 1 ? history.back() : (location.hash = '#/studio/schedule'))} aria-label="Back"><Icon name="back" /></button>
        <div>
          <h1>Station signs</h1>
          <p className="muted">{p.snapshot.title} · {moves.length} stations, one page each. Tape them up in order; everyone moves to the next number.</p>
          {viaPdf && pdf !== 'failed' && <p className="muted signs-hint" data-testid="signs-hint">Tap <strong>Print</strong>, then choose <strong>Print</strong> in the list that opens (scroll down to find it).</p>}
          {shareFailed && <p className="warn-text signs-hint" role="alert">The list didn’t open. Tap Print again.</p>}
        </div>
        <button className="btn primary" onClick={print} disabled={!ready} data-testid="print-signs"><Icon name="download" size={18} /> {ready ? 'Print' : 'Getting ready…'}</button>
      </div>
      <div className="signs">
        {moves.map((m, i) => (
          <section key={i} className="sign" data-testid="sign" aria-label={`Station ${i + 1}: ${m.name}`}>
            {/* Drawn by signSvg, which escapes every name and cue. */}
            {svgs && <div dangerouslySetInnerHTML={{ __html: svgs[i]! }} />}
          </section>
        ))}
      </div>
    </div>
  );
}
