import { Header } from '../Header.tsx';
import { WarningIcon } from './icons.tsx';
import '../styles/unsupported.css';

/** Sans WebAssembly, Web Workers ou OffscreenCanvas, rien ne peut être traité dans ce navigateur. */
export function Unsupported() {
  return (
    <>
      <Header />
      <main className="unsupported">
        <WarningIcon />
        <h2 className="unsupported-title">Ce navigateur ne peut pas traiter les images ici.</h2>
        <p className="unsupported-text">
          Proteus a besoin de WebAssembly et des Web Workers, absents ou bloqués dans ce navigateur. Utilisez une version
          récente de Firefox, Chrome, Edge ou Safari. Aucun envoi vers un serveur n’est proposé à la place : c’est voulu.
        </p>
      </main>
    </>
  );
}
