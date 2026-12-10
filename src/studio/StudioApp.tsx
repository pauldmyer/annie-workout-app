import { ART } from '../../shared/art-registry';
import { primeArt } from '../ui/art-store';
import { StudioFrame } from './StudioFrame';
import { PastWorkoutsPage, StudioHome } from './StudioHome';
import { Editor } from './Editor';
import { PublishPage } from './Publish';
import { BankPage } from './Bank';
import { ClientsPage } from './Clients';
import { PicturesPage } from './Pictures';
import { PastWorkout } from './PastWorkout';
import { VoiceCheck } from './VoiceCheck';
import { StudioSettings } from './Settings';
import { SchedulePage } from './Schedule';
import { Welcome } from './Welcome';
import { StationSigns } from './StationSigns';
import { FromClaude } from './FromClaude';
import { useStore } from '../store';

// Annie's Studio: its own bundle, loaded only for the trainer (src/App.tsx). Clients never
// download any of it. Every picture is in this bundle, so Studio screens never fetch one.
primeArt(ART);

/** The Studio's pages. `route` is the hash path split on "/", starting with "studio". */
export default function StudioApp({ route }: { route: string[] }) {
  const [, b, c, d, e] = route;
  // A trainer's first visit (once per account): the welcome, then the page they opened.
  const welcomed = useStore((s) => s.account?.welcomed);
  if (b === 'welcome') return <Welcome />;
  if (welcomed === false) return <Welcome onDone={() => {}} />;
  if (b === 'signs' && c) return <StationSigns id={c} />;
  // An "Open in app" link from Claude (shared/claude-link.ts): fills in a new draft or the new-move form.
  if (b === 'from-claude') return <FromClaude key={c ?? ''} code={c ?? ''} />;
  if (b === 'w' && c && d === 'publish') return <PublishPage id={c} />;
  if (b === 'w' && c) return <Editor id={c} />;
  // Past workout; "…/again/<day>" opens Publish again with that day (Schedule → Copy, "+ Schedule").
  if (b === 'past' && c) return <PastWorkout key={`${c}/${d}/${e}`} id={c} again={d === 'again' ? e ?? '' : undefined} />;
  if (b === 'past') return <StudioFrame active="/studio"><PastWorkoutsPage /></StudioFrame>;
  if (b === 'schedule') return <StudioFrame active="/studio/schedule"><SchedulePage key={c ?? ''} day={/^\d{4}-\d{2}-\d{2}$/.test(c ?? '') ? c : undefined} /></StudioFrame>;
  if (b === 'voice-check' && import.meta.env.DEV) return <StudioFrame active="/studio/exercises"><VoiceCheck /></StudioFrame>;
  if (b === 'exercises') return <StudioFrame active="/studio/exercises"><BankPage /></StudioFrame>;
  if (b === 'settings') return <StudioFrame active="/studio/settings"><StudioSettings key={`${c}/${d}`} section={c} sub={d} /></StudioFrame>;
  if (b === 'clients') return <StudioFrame active="/studio/clients"><ClientsPage /></StudioFrame>;
  if (b === 'art') return <StudioFrame active="/studio/exercises"><PicturesPage /></StudioFrame>;
  return <StudioFrame active="/studio"><StudioHome /></StudioFrame>;
}
