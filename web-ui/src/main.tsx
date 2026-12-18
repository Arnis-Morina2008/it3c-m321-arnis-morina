import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

/**
 * Startpunkt der Oberfläche: hängt die App in das leere div aus index.html.
 *
 * Das Ausrufezeichen sagt TypeScript, dass es dieses div sicher gibt.
 */
const rootElement = document.getElementById('root')!;
const root = createRoot(rootElement);
root.render(
  <StrictMode>
    <App />
  </StrictMode>,
);
