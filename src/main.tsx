import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { registerServiceWorker } from './pwa/register';
import { applyTextSize } from './prefs';

// Settings → Display: the text size chosen on this device, before the first paint.
applyTextSize();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Installable, and workouts run offline once opened (production builds only; sw/sw.ts).
registerServiceWorker();
