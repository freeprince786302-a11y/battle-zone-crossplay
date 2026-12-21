import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Fail silently if blocked by browser privacy settings or iframe sandbox
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
