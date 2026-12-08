import { ART } from '../../shared/art-registry';
import { primeArt } from '../ui/art-store';
import { StudioFrame } from './StudioFrame';
import { StudioHome } from './StudioHome';
import { Editor } from './Editor';
import { PublishPage } from './Publish';
import { BankPage } from './Bank';
import { ClientsPage } from './Clients';
import { PicturesPage } from './Pictures';
import { PastWorkout } from './PastWorkout';
import { VoiceCheck } from './VoiceCheck';
import { StudioSettings } from './Settings';

// Annie's Studio: its own bundle, loaded only for the trainer (src/App.tsx). Clients never
// download any of it. Every picture is in this bundle, so Studio screens never fetch one.
primeArt(ART);

/** The Studio's pages. `route` is the hash path split on "/", starting with "studio". */
export default function StudioApp({ route }: { route: string[] }) {
  const [, b, c, d] = route;
  if (b === 'w' && c && d === 'publish') return <PublishPage id={c} />;
  if (b === 'w' && c) return <Editor id={c} />;
  if (b === 'past' && c) return <PastWorkout id={c} />;
  if (b === 'voice-check' && import.meta.env.DEV) return <StudioFrame active="/studio/exercises"><VoiceCheck /></StudioFrame>;
  if (b === 'exercises') return <StudioFrame active="/studio/exercises"><BankPage /></StudioFrame>;
  if (b === 'settings') return <StudioFrame active="/studio/settings"><StudioSettings /></StudioFrame>;
  if (b === 'clients') return <StudioFrame active="/studio/clients"><ClientsPage /></StudioFrame>;
  if (b === 'art') return <StudioFrame active="/studio/exercises"><PicturesPage /></StudioFrame>;
  return <StudioFrame active="/studio"><StudioHome /></StudioFrame>;
}
