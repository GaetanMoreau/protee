import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { Unsupported } from './components/Unsupported.tsx';
// Polices hébergées avec l'application : la CSP n'autorise que font-src 'self'.
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/geist-mono/400.css';
import '@fontsource/geist-mono/500.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/controls.css';

const root = document.getElementById('root');
if (!root) throw new Error('Élément #root introuvable dans index.html');

// Décodage, redimensionnement et encodage en ont besoin ; sans eux, aucune image ne pourrait sortir.
const supported = typeof WebAssembly === 'object' && typeof Worker === 'function' && typeof OffscreenCanvas === 'function';

createRoot(root).render(<StrictMode>{supported ? <App /> : <Unsupported />}</StrictMode>);
