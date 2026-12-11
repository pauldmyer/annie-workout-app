import { useState } from 'react';
import { go } from '../App';
import { fmtLong } from '../../shared/compile';
import { FRIDAY_CIRCUIT, TEMPLATES } from '../../shared/template-defaults';
import { PastWorkouts, pastGroups, pubDate, pubMatches, templateTitle } from './PastWorkouts';
import { blankFrom, exampleFrom, templateSeconds } from '../../shared/templates';
import type { TemplateId } from '../../shared/template-defaults';
import type { MyTemplate, Workout } from '../../shared/types';
import { createWorkout, dayLabel, deleteMyTemplate, deleteWorkout, editCopyOf, getState, localDate, routines, saveMyTemplate, saveWorkout, useStore, type Pub } from '../store';
import { draftFrom, templateOutline, templateSeconds as mySeconds } from '../../shared/builder-tools';
import { Toast, useToast } from '../ui/Toast';
import { Icon } from '../ui/icons';
import { Sheet } from '../ui/Sheet';
import { classLabel } from '../../shared/classes';
import { PasteFromClaude } from './FromClaude';

// Studio → Build (Luke, Dec 8 2026): this tab is for making workouts. Schedule owns *when*.
// In the order a trainer reaches for things:
//   Start from a template (four tiles, then Your templates) · Copy last class · In progress (drafts) ·
//   Reuse a past workout.
// Every past workout, with filters, is one tap further: #/studio/past.

function start(w: Workout) {
  // A new blank workout takes the Studio's defaults (Settings → Admin); templates keep their own.
  const d = getState().admin?.settings.workoutDefaults;
  if (w.template === 'blank' && d) w = { ...w, work: d.work, rest: d.rest };
  const id = createWorkout(w);
  go(`/studio/w/${id}`);
}

/** "Use again" and "Copy last class": an editable copy in the builder (sending again lives in Schedule). */
function copyToBuilder(p: Pub) {
  const id = editCopyOf(p);
  go(id ? `/studio/w/${id}` : `/studio/past/${p.id}`);
}

export { pubDate };
const RECENT = 3;
const MATCHES = 6;
const TILES: TemplateId[] = ['4x2', '3x3', 'friday', 'blank'];
const tileTitle = (id: TemplateId) => (id === 'blank' ? 'Custom' : TEMPLATES[id].title);

/** A template at a glance: "3 sets · 4 moves · 2× + core". */
export function outline(id: TemplateId): string {
  if (id === 'friday') return `${FRIDAY_CIRCUIT.stations} stations · ${FRIDAY_CIRCUIT.rounds.length} rounds`;
  if (id === 'blank') return 'Your own sets and timing';
  const sets = TEMPLATES[id].sets;
  const main = sets.filter((s) => !s.label);
  const first = main[0]!;
  return `${main.length} sets · ${first.moves} moves · ${first.rounds}×${sets.length > main.length ? ' + core' : ''}`;
}

/** How filled-in a draft is: "3 of 4 sets filled", "5 of 13 stations filled", or "Every set filled". */
export function fillText(w: Workout): string {
  const secs = w.sections;
  if (!secs.length) return 'Empty';
  const only = secs[0]!;
  if (secs.length === 1 && only.slots) {
    if (only.moves.length >= only.slots) return 'Every move filled';
    return `${only.moves.length} of ${only.slots} ${only.stations ? 'stations' : 'moves'} filled`;
  }
  const full = secs.filter((s) => (s.slots ? s.moves.length >= s.slots : s.moves.length > 0)).length;
  return full === secs.length ? 'Every set filled' : `${full} of ${secs.length} sets filled`;
}

/** "Edited just now", "Edited 5 min ago", "Edited 3 h ago", or the day. */
export function editedText(iso: string, now = Date.now()): string {
  const mins = Math.floor((now - Date.parse(iso)) / 60_000);
  if (!(mins >= 1)) return 'Edited just now';
  if (mins < 60) return `Edited ${mins} min ago`;
  if (mins < 24 * 60) return `Edited ${Math.floor(mins / 60)} h ago`;
  return `Edited ${dayLabel(localDate(new Date(iso)))}`;
}

export function StudioHome() {
  const pubs = useStore((s) => s.publications);
  const workouts = useStore((s) => s.workouts);
  const clients = useStore((s) => s.clients);
  const drafts = workouts.filter((w) => w.dirty).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const [q, setQ] = useState('');
  const groups = pastGroups(pubs);
  const reuse = q.trim() ? groups.filter((list) => pubMatches(list[0]!, q)).slice(0, MATCHES) : groups.slice(0, RECENT);
  const lastClass = [...pubs].filter((p) => p.audience.type === 'class' && p.date <= localDate()).sort((a, b) => b.date.localeCompare(a.date))[0];
  const [tile, setTile] = useState<TemplateId | null>(null);
  const [menu, setMenu] = useState<{ w: Workout; title: string; confirm: boolean } | null>(null);
  const mine = useStore((s) => s.templates);
  const bank = useStore((s) => s.bank);
  const byId = new Map(bank.map((e) => [e.id, e]));
  const [tplMenu, setTplMenu] = useState<{ t: MyTemplate; name: string } | null>(null);
  const [toast, setToast] = useToast();
  const renameTemplate = () => {
    const name = tplMenu?.name.trim();
    if (tplMenu && name && name !== tplMenu.t.name) saveMyTemplate({ ...tplMenu.t, name });
    setTplMenu(null);
  };
  const classes = useStore((s) => s.admin?.settings.classes);
  const who = (p: Pub) => (p.audience.type === 'class' ? classLabel(classes, p.audience) : clients.find((c) => c.id === (p.audience as { clientId: string }).clientId)?.name ?? 'One person');
  const example = tile ? exampleFrom(tile, routines()) : null;
  const rename = () => {
    const title = menu?.title.trim();
    if (menu && title && title !== menu.w.title) saveWorkout({ ...menu.w, title });
    setMenu(null);
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="kicker">Your studio</p>
          <h1>Build a workout</h1>
        </div>
      </header>

      <section aria-labelledby="start-h" className="block" data-testid="home-templates">
        <h2 id="start-h" className="section-title">Start from a template</h2>
        <div className="tile-grid">
          {TILES.map((id) => (
            <button key={id} className="tile" data-testid={`template-${id}`}
              onClick={() => (exampleFrom(id) ? setTile(id) : start(blankFrom(id, routines())))}>
              <span className="tile-title">{tileTitle(id)}</span>
              {id !== 'blank' && <span className="tile-time"><Icon name="clock" size={14} /> {fmtLong(templateSeconds(id, routines()))}</span>}
              <span className="tile-outline">{outline(id)}</span>
            </button>
          ))}
        </div>
        <h3 className="section-title my-templates-h" id="mine-h">Your templates</h3>
        {mine.length === 0 ? <p className="hint" data-testid="no-my-templates">In the builder, tap Save as template to keep a workout’s sets and timing here, to start from again.</p> : (
          <div className="tile-grid" aria-labelledby="mine-h" data-testid="my-templates">
            {mine.map((t) => (
              <div key={t.id} className="tile-wrap">
                <button className="tile" onClick={() => { const id = createWorkout(draftFrom(t)); go(`/studio/w/${id}`); }} data-testid="my-template">
                  <span className="tile-title mine">{t.name}</span>
                  {mySeconds(t, byId) > 0 && <span className="tile-time"><Icon name="clock" size={14} /> {fmtLong(mySeconds(t, byId))}</span>}
                  <span className="tile-outline">{templateOutline(t)}</span>
                </button>
                <button className="icon-btn subtle tile-more" aria-label={`More for “${t.name}”`} onClick={() => setTplMenu({ t, name: t.name })} data-testid="my-template-menu"><Icon name="more" size={20} /></button>
              </div>
            ))}
          </div>
        )}
        {lastClass && (
          <button className="btn copy-last" onClick={() => copyToBuilder(lastClass)} data-testid="copy-last-class">
            <Icon name="copy" size={18} />
            <span><strong>Copy last class</strong><span className="muted">{lastClass.snapshot.title} · {pubDate(lastClass)}{classes && classes.length > 1 ? ` · ${who(lastClass)}` : ''}</span></span>
          </button>
        )}
      </section>

      {drafts.length > 0 && (
        <section aria-labelledby="drafts-h" className="block" data-testid="home-drafts">
          <h2 id="drafts-h" className="section-title">In progress</h2>
          <ul className="list-card">
            {drafts.map((w) => (
              <li key={w.id} className="draft-row">
                <a className="row-link" href={`#/studio/w/${w.id}`} data-testid="draft-row">
                  <div>
                    <strong className="row-title">{w.title}</strong>
                    <span className="muted" data-testid="draft-progress">{fillText(w)} · {editedText(w.updatedAt)}</span>
                    <span className="muted small">{w.publishedVersion ? 'Changed since you sent it' : 'Not sent yet'}</span>
                  </div>
                  <Icon name="chevron" />
                </a>
                <button className="icon-btn subtle" aria-label={`More for “${w.title}”`} onClick={() => setMenu({ w, title: w.title, confirm: false })} data-testid="draft-menu"><Icon name="more" size={20} /></button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="reuse-h" className="block" data-testid="home-reuse">
        <h2 id="reuse-h" className="section-title">Reuse a past workout</h2>
        {groups.length === 0 ? <p className="hint">Workouts you send show up here, ready to use again.</p> : (
          <>
            <div className="search">
              <Icon name="search" size={18} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title, muscle group or exercise" aria-label="Search past workouts to reuse" data-testid="reuse-search" />
            </div>
            {reuse.length === 0 ? <p className="hint">No past workouts match.</p> : (
              <ul className="list-card">
                {reuse.map((list) => {
                  const p = list[0]!;
                  return (
                    <li key={p.id} className="reuse-row" data-testid="recent-row">
                      <a className="row-link" href={`#/studio/past/${p.id}`}>
                        <div>
                          <strong className="row-title">{p.snapshot.title}</strong>
                          <span className="muted">{pubDate(p)} · {who(p)} · {fmtLong(p.snapshot.totalSeconds)} · {templateTitle(p.snapshot.template)}</span>
                        </div>
                      </a>
                      <button className="btn small" onClick={() => copyToBuilder(p)} data-testid="use-again">Use again</button>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
        <a className="btn ghost see-all" href="#/studio/past" data-testid="see-all-past">See all past workouts <Icon name="chevron" size={16} /></a>
      </section>

      <PasteFromClaude />

      {tile && (
        <Sheet open onClose={() => setTile(null)} title={tileTitle(tile)}>
          <p className="muted"><Icon name="clock" size={14} /> {fmtLong(templateSeconds(tile, routines()))} · {TEMPLATES[tile].summary}</p>
          <div className="stack">
            {example && (
              <button className="btn accent tall" onClick={() => start(example)} data-testid={`example-${tile}`}>
                <span><strong>Start with an example</strong><span className="muted">Filled in from your {tile === 'friday' ? 'station cards' : 'card'} “{example.title}”</span></span>
              </button>
            )}
            <button className="btn tall" onClick={() => start(blankFrom(tile, routines()))} data-testid={`start-${tile}`}>
              <span><strong>Start empty</strong><span className="muted">The sets and timing, ready for your moves</span></span>
            </button>
          </div>
        </Sheet>
      )}

      {tplMenu && (
        <Sheet open onClose={() => setTplMenu(null)} title="Your template">
          <form onSubmit={(e) => { e.preventDefault(); renameTemplate(); }}>
            <label className="field"><span>Name</span>
              <input value={tplMenu.name} onChange={(e) => setTplMenu({ ...tplMenu, name: e.target.value })} maxLength={80} data-testid="my-template-rename" />
            </label>
            <button className="btn primary full" type="submit" disabled={!tplMenu.name.trim()} data-testid="my-template-rename-save">Save name</button>
          </form>
          <p className="hint">Workouts you already made from it stay as they are.</p>
          <div className="stack">
            <button className="btn danger" onClick={() => {
              const t = tplMenu.t;
              deleteMyTemplate(t.id);
              setTplMenu(null);
              setToast({ text: `Deleted “${t.name}”`, undo: () => saveMyTemplate(t) });
            }} data-testid="my-template-delete"><Icon name="trash" size={18} /> Delete template</button>
          </div>
        </Sheet>
      )}

      <Toast toast={toast} onDone={() => setToast(null)} />

      {menu && (
        <Sheet open onClose={() => setMenu(null)} title={menu.confirm ? 'Delete this draft?' : 'This draft'}>
          {menu.confirm ? (
            <>
              <p><strong>{menu.w.title}</strong> will be deleted.{menu.w.publishedVersion ? ' What you already sent stays on the schedule, exactly as it was.' : ''} This can’t be undone.</p>
              <div className="stack">
                <button className="btn danger" onClick={() => { deleteWorkout(menu.w.id); setMenu(null); }} data-testid="draft-delete-confirm">Delete draft</button>
                <button className="btn" onClick={() => setMenu(null)}>Keep it</button>
              </div>
            </>
          ) : (
            <>
              <form onSubmit={(e) => { e.preventDefault(); rename(); }}>
                <label className="field"><span>Name</span>
                  <input value={menu.title} onChange={(e) => setMenu({ ...menu, title: e.target.value })} maxLength={80} data-testid="draft-rename" />
                </label>
                <button className="btn primary full" type="submit" disabled={!menu.title.trim()} data-testid="draft-rename-save">Save name</button>
              </form>
              <div className="stack">
                <button className="btn danger" onClick={() => setMenu({ ...menu, confirm: true })} data-testid="draft-delete"><Icon name="trash" size={18} /> Delete draft</button>
              </div>
            </>
          )}
        </Sheet>
      )}
    </div>
  );
}

/** Studio → Build → See all past workouts: everything sent, with search and filters. */
export function PastWorkoutsPage() {
  const pubs = useStore((s) => s.publications);
  return (
    <div className="page">
      <a className="back-link" href="#/studio"><Icon name="back" size={16} /> Build</a>
      <header className="page-head"><div><p className="kicker">Your studio</p><h1>Past workouts</h1></div></header>
      <PastWorkouts pubs={pubs} />
    </div>
  );
}
