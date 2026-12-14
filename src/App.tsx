import { useEffect, useMemo, useState } from 'react';
import { Dropzone } from './components/Dropzone.tsx';
import { ImageList } from './components/ImageList.tsx';
import { SettingsPanel } from './components/SettingsPanel.tsx';
import { Header } from './Header.tsx';
import { uniqueNames } from './processing/formats.ts';
import { isDone, type Settings } from './queue/queue.ts';
import { useQueue } from './queue/useQueue.ts';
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

  // Un même nom pour la ligne et dans le zip : `photo.webp`, `photo-2.webp`…
  const downloadNames = useMemo(() => {
    const done = items.filter(isDone);
    const names = uniqueNames(done.map((item) => item.state.output.name));
    return new Map(done.map((item, index) => [item.id, names[index] ?? item.state.output.name]));
  }, [items]);

  // Dépôt n'importe où sur la page ; au clavier, la zone de dépôt reste le chemin principal.
  useEffect(() => {
    function allowDrop(event: DragEvent) {
      event.preventDefault();
    }
    function handleDrop(event: DragEvent) {
      event.preventDefault();
      if (event.dataTransfer?.files.length) queue.add(event.dataTransfer.files, settings);
    }
    document.addEventListener('dragover', allowDrop);
    document.addEventListener('drop', handleDrop);
    return () => {
      document.removeEventListener('dragover', allowDrop);
      document.removeEventListener('drop', handleDrop);
    };
  }, [queue, settings]);

  return (
    <>
      <Header />
      <main className="workspace">
        <section className="images" aria-label="Images">
          <Dropzone onFiles={(files) => { queue.add(files, settings); }} />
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
            Vos images ne quittent pas cet ordinateur. Vérifiez-le : outils de développement, onglet Réseau.
          </p>
        </section>
        <SettingsPanel
          settings={settings}
          onChange={setSettings}
          items={items}
          queue={queue}
          downloadNames={downloadNames}
        />
      </main>
    </>
  );
}
