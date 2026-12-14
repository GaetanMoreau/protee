import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const source = 'src/processing/fixtures/source.png';
const gpsPhoto = 'src/processing/fixtures/gps.jpg';
const heicPhoto = 'src/processing/fixtures/gps.heic';

function fileInput(page: Page) {
  return page.getByLabel(/Déposez vos images/);
}

/** Attend que le service worker contrôle la page : à partir de là, l'application tient hors ligne. */
async function waitForServiceWorker(page: Page) {
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

test('aucune requête ne quitte le site pendant un traitement complet', async ({ page, context, baseURL }) => {
  const origin = new URL(baseURL ?? '').origin;
  const outside: string[] = [];
  // Page, workers et service worker : toute requête vers un autre domaine est bloquée et relevée.
  await context.route(
    (url) => url.protocol.startsWith('http') && url.origin !== origin,
    (route) => {
      outside.push(route.request().url());
      return route.abort();
    },
  );
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.origin !== origin) outside.push(request.url());
  });
  // Une tentative bloquée d'avance par la CSP (connect-src 'self') ne devient pas une requête :
  // elle n'apparaît que comme une erreur dans la console.
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/');
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
  await waitForServiceWorker(page);

  // Les quatre formats, une photo avec GPS, la comparaison et le zip.
  const formats = [
    ['WebP', 'webp'],
    ['AVIF', 'avif'],
    ['JPEG', 'jpg'],
    ['PNG', 'png'],
  ] as const;
  for (const [format, extension] of formats) {
    await page.getByRole('radio', { name: format }).check();
    await fileInput(page).setInputFiles([gpsPhoto, source]);
    await expect(page.getByRole('link', { name: `Télécharger source.${extension}` })).toBeVisible();
    await expect(page.getByRole('link', { name: `Télécharger gps.${extension}` })).toBeVisible();
  }

  // Un HEIC, que Chromium ne lit pas : décodé par libheif, téléchargé depuis le site à ce moment-là.
  // Type vide, comme souvent sous Windows : l'extension suffit à l'accepter.
  await page.getByRole('radio', { name: 'WebP' }).check();
  await fileInput(page).setInputFiles({ name: 'iphone.heic', mimeType: '', buffer: readFileSync(heicPhoto) });
  await expect(page.getByRole('link', { name: 'Télécharger iphone.webp' })).toBeVisible();
  await expect(page.getByText('5 photos contiennent une position GPS.')).toBeVisible();
  // Vignette tirée de l'aperçu, créé une seule fois : une relance dans un autre format la garde.
  const thumbnail = page.locator('.image-row', { hasText: 'iphone.heic' }).locator('img.thumbnail');
  expect(await thumbnail.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(16);
  const thumbnailUrl = await thumbnail.getAttribute('src');
  await page.getByRole('radio', { name: 'JPEG' }).check();
  await page.getByRole('button', { name: /^Relancer les \d+ terminées$/ }).click();
  await expect(page.getByRole('link', { name: 'Télécharger iphone.jpg' })).toBeVisible();
  await expect(thumbnail).toHaveAttribute('src', thumbnailUrl ?? '');
  await page.getByRole('radio', { name: 'WebP' }).check();
  await page.getByRole('button', { name: /^Relancer les \d+ terminées$/ }).click();
  await expect(page.getByRole('link', { name: 'Télécharger iphone.webp' })).toBeVisible();
  await page.getByRole('link', { name: 'Comparer iphone.heic' }).click();
  await expect(page.getByText(/Avant · HEIC/)).toBeVisible();
  // L'original s'affiche quand même, debout : l'aperçu PNG remplace le fichier que Chromium ne lit pas.
  const before = page.getByRole('img', { name: 'Avant : iphone.heic' });
  await expect(before).toBeVisible();
  expect(await before.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight])).toEqual([16, 32]);
  await page.getByRole('link', { name: 'Retour à la liste' }).click();

  await page.getByRole('link', { name: 'Comparer gps.jpg' }).first().click();
  await expect(page.getByRole('img', { name: /^Après/ })).toBeVisible();
  await page.getByRole('link', { name: 'Retour à la liste' }).click();

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Tout télécharger (.zip)' }).click();
  await downloading;

  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});

test('fonctionne hors ligne une fois chargée, avec les encodeurs déjà utilisés', async ({ page, context }) => {
  await page.goto('/');
  await waitForServiceWorker(page);
  // En ligne, WebP sert une fois : son encodeur reste sur l'appareil.
  await fileInput(page).setInputFiles(source);
  await expect(page.getByRole('link', { name: 'Télécharger source.webp' })).toBeVisible();

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('status').filter({ hasText: 'Hors ligne · tout fonctionne' })).toBeVisible();
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
  const formats = page.getByRole('list', { name: 'Formats hors ligne' });
  await expect(formats.getByText('WebP ✓ disponible')).toBeVisible();
  await expect(formats.getByText('JPEG · à télécharger en ligne')).toBeVisible();
  await expect(formats.getByText('Lecture HEIC · à télécharger en ligne')).toBeVisible();

  // Redimensionnement compris : ses fichiers sont gardés dès la première visite.
  await page.getByLabel('Largeur maximale').fill('16');
  await fileInput(page).setInputFiles(source);
  await expect(page.getByRole('link', { name: 'Télécharger source.webp' })).toBeVisible();
  await expect(page.getByText('32 × 16 → 16 × 8')).toBeVisible();

  // Un format jamais utilisé le dit, et se rattrape une fois la connexion revenue.
  await page.getByRole('radio', { name: 'JPEG' }).check();
  await fileInput(page).setInputFiles(gpsPhoto);
  await expect(page.getByText('Hors ligne : l’encodeur JPEG n’est pas encore sur cet appareil.', { exact: false })).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole('status').filter({ hasText: 'Aucune image envoyée' })).toBeVisible();
  await page.getByRole('button', { name: 'Réessayer', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Télécharger gps.jpg' })).toBeVisible();
});
