import { useStore } from '../store';
import { stationSections } from '../player/stations';
import { OrPair, PoseArt } from '../ui/Art';
import { hasArt } from '../ui/art-store';
import { Icon } from '../ui/icons';

/**
 * Printable station signs for a Friday Circuit (Luke, Dec 8 2026): one page per station with its big
 * number, the move's name, its picture and Annie's cue, to tape up before class. Works when the TV or
 * the Wi-Fi doesn't. `#/studio/signs/<publication id>`, from Schedule or a past workout.
 */
export function StationSigns({ id }: { id: string }) {
  const p = useStore((s) => s.publications.find((x) => x.id === id));
  const moves = p ? [...stationSections(p.snapshot).values()][0] : undefined;
  if (!p || !moves) {
    return <main className="center-page"><div className="empty-card"><h1>No stations here</h1><p className="muted">Station signs are for station circuits, like the Friday Circuit.</p><a className="btn" href="#/studio/schedule">Back to Schedule</a></div></main>;
  }
  return (
    <div className="signs-page">
      <div className="signs-bar">
        <button className="icon-btn" onClick={() => (history.length > 1 ? history.back() : (location.hash = '#/studio/schedule'))} aria-label="Back"><Icon name="back" /></button>
        <div>
          <h1>Station signs</h1>
          <p className="muted">{p.snapshot.title} · {moves.length} stations, one page each. Tape them up in order; everyone moves to the next number.</p>
        </div>
        <button className="btn primary" onClick={() => window.print()} data-testid="print-signs"><Icon name="download" size={18} /> Print</button>
      </div>
      <div className="signs">
        {moves.map((m, i) => (
          <section key={i} className="sign" data-testid="sign">
            {/* Annie's official logo (light version always: the signs print on white). */}
            <img className="sign-logo" src="/brand/annie-logo-hrztl.svg" width={101} height={28} alt="Annie eats and exercises" data-testid="sign-logo" />
            <span className="sign-n">{i + 1}</span>
            {m.or && m.or.showArt !== false && hasArt(m.or.exerciseId) && m.showArt !== false && hasArt(m.exerciseId)
              ? <span className="sign-art"><OrPair a={<PoseArt id={m.exerciseId} size={240} />} b={<PoseArt id={m.or.exerciseId} size={240} />} /></span>
              : m.showArt !== false && hasArt(m.exerciseId) && <span className="sign-art"><PoseArt id={m.exerciseId} size={360} /></span>}
            <h2 className="sign-name">{m.name}</h2>
            {m.cue && <p className="sign-cue">{m.cue}</p>}
            {m.or?.cue && <p className="sign-cue">Or {m.or.name}: {m.or.cue}</p>}
            <p className="sign-next">Next: station {i + 2 > moves.length ? 1 : i + 2} →</p>
          </section>
        ))}
      </div>
    </div>
  );
}
