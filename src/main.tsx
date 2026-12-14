import './zod-config';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { registerServiceWorker } from './pwa/register';
import { installViewportHeal } from './pwa/viewport-heal';
import { applyTextSize, applyTheme } from './prefs';

// Settings → Display: the text size and the appearance (light, dark, or the phone's) chosen on this device, before the first paint.
applyTextSize();
applyTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// iPhone Home Screen app: put the tab bar back at the bottom after the keyboard or a picker closes (iOS 26 bug).
installViewportHeal();

// Installable, and workouts run offline once opened (production builds only; sw/sw.ts).
registerServiceWorker();
