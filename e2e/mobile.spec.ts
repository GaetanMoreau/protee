import { expect, test, type Page } from '@playwright/test';

const source = 'src/processing/fixtures/source.png';
const gpsPhoto = 'src/processing/fixtures/gps.jpg';
const height = 844;

test.use({ viewport: { width: 390, height }, isMobile: true, hasTouch: true });

/** Toute cible visible (bouton, lien d'action, option) fait au moins 44 px de haut. */
async function expectTouchTargets(page: Page) {
  const small = await page
    .locator('button, a.button, a.icon-button, .image-row a, .segmented-option, .input-unit')
    .evaluateAll((elements) =>
      elements
        .filter((element) => element.checkVisibility())
        .filter((element) => element.getBoundingClientRect().height < 44)
        .map((element) => element.textContent),
    );
  expect(small).toEqual([]);
}

test('sur téléphone : ajout par bouton, réglages repliés, zip en bas de l’écran', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Déposez vos images')).toBeHidden();
  const summary = page.getByText('WebP · 75 · sans GPS');
  await expect(summary).toBeVisible();

  // Les réglages se déplient et se replient.
  const toggle = page.getByRole('button', { name: 'Modifier les réglages' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('radio', { name: 'AVIF' })).toBeHidden();
  await toggle.click();
  await page.getByRole('radio', { name: 'AVIF' }).check();
  await expectTouchTargets(page);
  await page.getByRole('button', { name: 'Fermer les réglages' }).click();
  await expect(page.getByText('AVIF · 75 · sans GPS')).toBeVisible();

  await page.getByLabel('+ Ajouter des images').setInputFiles([source, gpsPhoto]);
  const zip = page.getByRole('button', { name: 'Tout télécharger (.zip)' });
  await expect(zip).toBeEnabled({ timeout: 30_000 });
  const box = await zip.boundingBox();
  if (!box) throw new Error('Bouton du zip sans dimensions');
  expect(box.y + box.height).toBeLessThanOrEqual(height);
  expect(box.y).toBeGreaterThan(height - 120);
  await expectTouchTargets(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  // Toute la ligne ouvre la comparaison, d'où l'image se télécharge.
  await page.getByRole('link', { name: 'Comparer source.png' }).click();
  await expect(page.getByRole('link', { name: 'Télécharger l’image' })).toHaveAttribute('download', 'source.avif');
  await expectTouchTargets(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
