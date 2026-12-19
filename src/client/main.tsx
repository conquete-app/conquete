// Point d'entrée du client.
import '@fontsource/oswald/latin-500.css';
import '@fontsource/oswald/latin-600.css';
import '@fontsource/source-serif-4/latin-400.css';
import '@fontsource/source-serif-4/latin-400-italic.css';
import '@fontsource/source-serif-4/latin-600.css';
import '@fontsource/roboto-mono/latin-500.css';
import '@fontsource/roboto-mono/latin-600.css';
import '@fontsource/roboto-mono/latin-700.css';
import './styles.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './audio';

createRoot(document.getElementById('root')!).render(<App />);

// iOS : on bloque le zoom de la page (pincement) ; la carte gère son propre zoom.
// Le double-toucher est déjà neutralisé par « touch-action: manipulation ».
document.addEventListener('gesturestart', (e) => e.preventDefault());

// Hors ligne minimal et installation sur l'écran d'accueil.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* pas grave */ });
  });
}
