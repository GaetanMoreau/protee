import { useEffect, useMemo, useRef, useState } from 'react';
import { Commitments } from './components/Commitments.tsx';
import { Comparison } from './components/Comparison.tsx';
import { ComparisonPanel } from './components/ComparisonPanel.tsx';
import { DropOverlay } from './components/DropOverlay.tsx';
import { Dropzone } from './components/Dropzone.tsx';
import { ImageList } from './components/ImageList.tsx';
import { OfflineNotice } from './components/OfflineNotice.tsx';
import { SettingsPanel } from './components/SettingsPanel.tsx';
import { Header } from './Header.tsx';
import { uniqueNames } from './processing/formats.ts';
import { isDone, type Settings } from './queue/queue.ts';
import { useQueue } from './queue/useQueue.ts';
import { useCachedFormats, useOnline } from './offline.ts';
import { comparedId, useHash } from './route.ts';
import { useFileDrop } from './useFileDrop.ts';
import './styles/layout.css';

const defaultSettings: Settings = {
  format: 'webp',
  quality: 75,
  maxWidth: undefined,
  maxHeight: undefined,
  stripMetadata: true,
};

export function App() {
  const [settings, setSettings] = useState(defaultSettings);
  const [items, queue] = useQueue(settings);
  const hash = useHash();
  const compared = items.find((item) => item.id === comparedId(hash));
  const online = useOnline();
  const cachedFormats = useCachedFormats(online);

  // Un même nom pour la ligne et dans le zip : `photo.webp`, `photo-2.webp`…
  const downloadNames = useMemo(() => {
    const done = items.filter(isDone);
    const names = uniqueNames(done.map((item) => item.state.output.name));
    return new Map(done.map((item, index) => [item.id, names[index] ?? item.state.output.name]));
  }, [items]);

  // Dépôt n'importe où sur la page ; au clavier, la zone de dépôt reste le chemin principal.
  const dragging = useFileDrop((files) => { queue.add(files, settings); });

  // De retour sur la liste, le focus revient au lien « Comparer » de l'image quittée, ou à son nom
  // si elle est en cours de relance.
  const lastCompared = useRef<number>(undefined);
  const comparedKey = compared?.id;
  useEffect(() => {
    if (comparedKey !== undefined) {
      lastCompared.current = comparedKey;
      return;
    }
    if (lastCompared.current === undefined) return;
    const id = String(lastCompared.current);
    (document.getElementById(`compare-${id}`) ?? document.getElementById(`image-${id}`))?.focus();
    lastCompared.current = undefined;
  }, [comparedKey]);

  return (
    <>
      <Header current={compared?.file.name} />
      <main className={compared ? 'workspace' : 'workspace workspace--list'}>
        {compared ? (
          <>
            <Comparison key={compared.id} item={compared} settings={settings} />
            <ComparisonPanel
              item={compared}
              queue={queue}
              settings={settings}
              downloadName={downloadNames.get(compared.id)}
            />
          </>
        ) : (
          <>
            {/* Réglages entre l'ajout et la liste : sur téléphone, ils s'affichent dans cet ordre. */}
            <div className="intake">
              <Dropzone onFiles={(files) => { queue.add(files, settings); }} />
              {items.length === 0 && (online ? <Commitments /> : <OfflineNotice cached={cachedFormats} />)}
            </div>
            <SettingsPanel
              settings={settings}
              onChange={setSettings}
              items={items}
              queue={queue}
              downloadNames={downloadNames}
            />
            <section className="images" aria-label="Images">
              {items.length > 0 && (
                <ImageList
                  items={items}
                  queue={queue}
                  settings={settings}
                  downloadNames={downloadNames}
                  onKeepGps={() => { setSettings({ ...settings, stripMetadata: false }); }}
                />
              )}
              <p className="privacy-note">
                Vos images ne quittent pas cet appareil. Vérifiez-le : outils de développement, onglet Réseau.
              </p>
            </section>
          </>
        )}
      </main>
      {dragging !== undefined && <DropOverlay count={dragging} />}
    </>
  );
}
