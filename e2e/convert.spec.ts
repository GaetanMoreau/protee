import { readFileSync } from 'node:fs';
import { expect, test, type Download, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { readMetadata } from '../src/processing/exif.ts';

const source = 'src/processing/fixtures/source.png';
const gpsPhoto = 'src/processing/fixtures/gps.jpg';
const encoderFiles = { JPEG: 'mozjpeg_enc', WebP: 'webp_enc', AVIF: 'avif_enc', PNG: 'squoosh_oxipng' };
const extensions = { JPEG: 'jpg', WebP: 'webp', AVIF: 'avif', PNG: 'png' };
// Versions multicœurs, possibles parce que la page est isolée (COOP et COEP).
const multithreaded: Partial<Record<keyof typeof encoderFiles, string>> = {
  AVIF: 'avif_enc_mt',
  PNG: 'workerHelpers',
};

function fileInput(page: Page) {
  return page.getByLabel(/Déposez vos images/);
}

async function bytesOf(download: Download): Promise<Uint8Array> {
  return readFileSync(await download.path());
}

for (const format of Object.keys(encoderFiles) as (keyof typeof encoderFiles)[]) {
  test(`convertit une image en ${format} et ne télécharge que cet encodeur`, async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    const requested: string[] = [];
    page.on('request', (request) => requested.push(request.url()));

    await page.goto('/');
    await page.getByRole('radio', { name: format }).check();
    await fileInput(page).setInputFiles(source);

    const link = page.getByRole('link', { name: `Télécharger source.${extensions[format]}` });
    const downloading = page.waitForEvent('download');
    await link.click();
    expect((await downloading).suggestedFilename()).toBe(`source.${extensions[format]}`);
    await expect(page.getByText('32 × 16', { exact: true })).toBeVisible();
    // Une seule image : son fichier directement, pas de zip.
    await expect(page.getByRole('link', { name: 'Télécharger l’image' })).toHaveAttribute('download', `source.${extensions[format]}`);
    await expect(page.getByRole('button', { name: /\.zip/ })).toHaveCount(0);

    for (const [other, file] of Object.entries(encoderFiles)) {
      expect(requested.some((url) => url.includes(file)), `encodeur ${other} chargé`).toBe(other === format);
    }
    const threadedFile = multithreaded[format];
    if (threadedFile) expect(requested.some((url) => url.includes(threadedFile)), 'version multicœurs').toBe(true);
    // Une violation de la CSP (WebAssembly, worker, police) apparaît comme une erreur dans la console.
    expect(errors).toEqual([]);
  });
}

test('traite un lot : une erreur n’arrête pas les autres, le zip numérote les doublons', async ({ page }) => {
  await page.goto('/');
  const png = { name: 'source.png', mimeType: 'image/png', buffer: readFileSync(source) };
  await fileInput(page).setInputFiles([
    png,
    { name: 'devis.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
    png,
  ]);

  await expect(page.getByText('Format non pris en charge')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Télécharger source.webp' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Télécharger source-2.webp' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '3 images · 2 terminées · 1 en erreur' })).toBeVisible();

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Tout télécharger (.zip)' }).click();
  const zip = await downloading;
  expect(zip.suggestedFilename()).toBe('proteus.zip');
  expect(Object.keys(unzipSync(await bytesOf(zip))).sort()).toEqual(['source-2.webp', 'source.webp']);

  await page.getByRole('button', { name: 'Retirer les images en erreur' }).click();
  await expect(page.getByText('Format non pris en charge')).toBeHidden();
  await expect(page.getByRole('heading', { name: '2 images · 2 terminées' })).toBeVisible();
});

test('retire la position GPS par défaut et la garde sur demande', async ({ page }) => {
  await page.goto('/');
  await fileInput(page).setInputFiles([gpsPhoto, source]);

  await expect(page.getByRole('note')).toContainText('1 photo contient une position GPS.');
  await expect(page.getByText('GPS retiré')).toBeVisible();
  const link = page.getByRole('link', { name: 'Télécharger gps.webp' });
  let downloading = page.waitForEvent('download');
  await link.click();
  expect(readMetadata(await bytesOf(await downloading))).toBeUndefined();
  const stripped = await link.getAttribute('href');

  await page.getByRole('button', { name: 'Garder la position' }).click();
  await expect(page.getByRole('checkbox', { name: /Retirer la position GPS/ })).not.toBeChecked();
  await expect(page.getByRole('note')).toBeHidden();
  // Les images terminées gardent leur résultat jusqu'à ce qu'on les relance.
  await expect(page.getByText('Réglages modifiés')).toHaveCount(2);
  await expect(page.getByText('GPS retiré')).toBeVisible();
  await page.getByRole('button', { name: 'Relancer les 2 terminées' }).click();
  await expect(page.getByText('GPS gardé')).toBeVisible();
  await expect(link).not.toHaveAttribute('href', stripped ?? '');
  await expect(page.getByText('Réglages modifiés')).toHaveCount(0);
  downloading = page.waitForEvent('download');
  await link.click();
  expect(readMetadata(await bytesOf(await downloading))?.gps).toBe(true);
});

test('retire une image à l’unité, au clavier : le focus passe à la voisine, puis au choix des fichiers', async ({ page }) => {
  await page.goto('/');
  const files = ['un', 'deux', 'trois'].map((name) => ({ name: `${name}.png`, mimeType: 'image/png', buffer: readFileSync(source) }));
  await fileInput(page).setInputFiles(files);
  await expect(page.getByRole('heading', { name: '3 images · 3 terminées' })).toBeVisible();

  await page.getByRole('button', { name: 'Retirer deux.png de la liste' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: '2 images · 2 terminées' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retirer trois.png de la liste' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Retirer un.png de la liste' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(fileInput(page)).toBeFocused();
  await expect(page.getByRole('heading', { name: /images? ·/ })).toHaveCount(0);
});

test('annule le reste du lot : les images restent, marquées annulées, et se relancent ; une relance annulée garde son résultat', async ({ page }) => {
  await page.goto('/');
  // Des images assez grandes pour que l'AVIF prenne du temps : l'annulation a de quoi interrompre.
  // Renvoyée en base64 : un tableau de nombres mettrait plusieurs secondes à passer de la page au test.
  const large = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(2000, 2000);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Contexte 2D indisponible');
    const gradient = context.createLinearGradient(0, 0, 2000, 2000);
    gradient.addColorStop(0, 'red');
    gradient.addColorStop(1, 'blue');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 2000, 2000);
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.addEventListener('load', () => { resolve(reader.result as string); });
      reader.readAsDataURL(blob);
    });
    return dataUrl.slice(dataUrl.indexOf(',') + 1);
  });
  await page.getByRole('radio', { name: 'AVIF' }).check();
  const files = Array.from({ length: 6 }, (_, i) => ({
    name: `grande-${String(i + 1)}.png`,
    mimeType: 'image/png',
    buffer: Buffer.from(large, 'base64'),
  }));
  await fileInput(page).setInputFiles(files);
  await expect(page.getByText('En attente').first()).toBeVisible();

  await page.getByRole('button', { name: 'Annuler le reste' }).click();
  await expect(page.getByRole('heading', { name: /^6 images · .*6 annulées$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Relancer', exact: true })).toHaveCount(6);

  // Relancée en WebP, bien plus rapide que l'AVIF sur un serveur d'intégration continue.
  await page.getByRole('radio', { name: 'WebP' }).check();
  await page.getByRole('button', { name: 'Relancer', exact: true }).first().click();
  await expect(page.getByRole('link', { name: 'Télécharger grande-1.webp' })).toBeVisible();
  await page.getByRole('button', { name: 'Relancer', exact: true }).first().click();
  await expect(page.getByRole('link', { name: 'Télécharger grande-2.webp' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Relancer', exact: true })).toHaveCount(4);

  // Relance des terminées en AVIF, annulée en cours : elles retrouvent leur WebP, toujours téléchargeable.
  await page.getByRole('radio', { name: 'AVIF' }).check();
  await page.getByRole('button', { name: 'Relancer les 2 terminées' }).click();
  await page.getByRole('button', { name: 'Annuler le reste' }).click();
  await expect(page.getByRole('heading', { name: '6 images · 2 terminées · 4 annulées' })).toBeVisible();
  for (const name of ['grande-1.webp', 'grande-2.webp']) {
    const downloading = page.waitForEvent('download');
    await page.getByRole('link', { name: `Télécharger ${name}` }).click();
    expect((await bytesOf(await downloading)).length).toBeGreaterThan(0);
  }

  await page.getByRole('button', { name: 'Retirer les images en erreur' }).click();
  await expect(page.getByRole('heading', { name: '2 images · 2 terminées' })).toBeVisible();
});

test('compare avant et après, au clavier, avec des réglages propres à l’image', async ({ page }) => {
  await page.goto('/');
  await fileInput(page).setInputFiles([source]);
  await page.getByRole('link', { name: 'Comparer source.png' }).click();

  await expect(page.getByRole('heading', { name: 'Comparaison avant/après de source.png' })).toBeFocused();
  await expect(page.getByRole('navigation', { name: 'Fil d’Ariane' })).toContainText('source.png');
  await expect(page.getByRole('img', { name: 'Avant : source.png' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Après : source.webp' })).toBeVisible();

  const separation = page.getByRole('slider', { name: 'Séparation entre avant et après' });
  await separation.focus();
  for (let i = 0; i < 3; i++) await separation.press('ArrowLeft');
  await expect(separation).toHaveValue('47');

  const fit = page.getByRole('button', { name: 'Ajuster' });
  await expect(fit).toHaveAttribute('aria-pressed', 'true');
  const zoom = page.getByRole('group', { name: 'Zoom' }).locator('output');
  const fitted = await zoom.textContent();
  await page.getByRole('button', { name: 'Zoomer', exact: true }).click();
  await expect(fit).toHaveAttribute('aria-pressed', 'false');
  await expect(zoom).not.toHaveText(fitted ?? '');

  await page.getByRole('radio', { name: 'Côte à côte' }).check();
  await expect(separation).toBeHidden();
  await expect(page.getByRole('img', { name: 'Après : source.webp' })).toBeVisible();

  // Réglages propres : seule cette image passe en PNG ; les réglages communs restent en WebP.
  await expect(page.getByRole('radio', { name: 'PNG' })).toBeDisabled();
  await page.getByRole('checkbox', { name: 'Réglages propres à cette image' }).check();
  await page.getByRole('radio', { name: 'PNG' }).check();
  await expect(page.getByRole('link', { name: 'Télécharger l’image' })).toHaveAttribute('download', 'source.png');

  await page.getByRole('link', { name: 'Retour à la liste' }).click();
  await expect(page.getByRole('link', { name: 'Comparer source.png' })).toBeFocused();
  await expect(page.getByRole('radio', { name: 'WebP' })).toBeChecked();
  await expect(page.getByText('Réglages modifiés')).toBeHidden();

  // Le bouton Retour du navigateur fait l'aller-retour.
  await page.getByRole('link', { name: 'Comparer source.png' }).click();
  await page.goBack();
  await expect(page.getByRole('link', { name: 'Comparer source.png' })).toBeVisible();
});
