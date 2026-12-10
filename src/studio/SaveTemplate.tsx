import { useState } from 'react';
import { go } from '../App';
import { templateFrom } from '../../shared/builder-tools';
import type { Publication, Workout } from '../../shared/types';
import { saveMyTemplate, type Pub } from '../store';
import { Icon } from '../ui/icons';
import { Sheet } from '../ui/Sheet';

// "Save as template" (Luke, Dec 10 2026): one naming sheet, from three places: the builder's summary
// strip, a past workout and a Schedule entry's actions. It saves the workout's structure (sets, moves,
// times, warm-up, stretches; shared/builder-tools.ts → templateFrom), never a day or who it went to,
// and says where to find it: Build → Your templates.

/** The workout a sent one was built from (the copy "Edit a copy" uses), if it kept one. */
export const sourceOf = (p: Pub): Workout | null => (p as Publication).source ?? null;

/** Why a sent workout can't be saved as a template, or null when it can. */
export const cantSaveTemplate = (p: Pub) => (sourceOf(p) ? null : 'This one didn’t keep its sets, so it can’t be saved as a template.');

export function SaveTemplateSheet({ from, onClose }: { from: Workout; onClose: () => void }) {
  const [name, setName] = useState(from.title);
  const [saved, setSaved] = useState(false);
  return (
    <Sheet open onClose={onClose} title={saved ? 'Template saved' : 'Save as template'}>
      {saved ? (
        <div className="stack" role="status" data-testid="template-saved">
          <p><strong>Saved.</strong> Find it on Build → Your templates.</p>
          <button className="btn primary" onClick={() => { onClose(); go('/studio'); }} data-testid="open-build"><Icon name="chevron" size={18} /> Open Build</button>
          <button className="btn ghost" onClick={onClose}>Done</button>
        </div>
      ) : (
        <form className="form" onSubmit={(ev) => {
          ev.preventDefault();
          const n = name.trim();
          if (!n) return;
          saveMyTemplate(templateFrom(from, n));
          setSaved(true);
        }}>
          <label className="field"><span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus data-testid="template-name" />
          </label>
          <p className="hint">Saves the sets, moves, times, warm-up and stretches, not the day or who it goes to. Changing the workout later doesn’t change the template.</p>
          <div className="form-actions">
            <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
            <button className="btn primary" disabled={!name.trim()} data-testid="template-save">Save template</button>
          </div>
        </form>
      )}
    </Sheet>
  );
}
