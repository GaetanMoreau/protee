import { expect, test, type Page } from '@playwright/test';

const source = 'src/processing/fixtures/source.png';

/** Glisse trois petites PNG au-dessus de la page, comme depuis le Finder ou l'Explorateur. */
async function drag(page: Page, type: 'dragenter' | 'dragleave' | 'drop') {
  await page.evaluate(async (type) => {
    const transfer = new DataTransfer();
    for (const name of ['un', 'deux', 'trois']) {
      const canvas = new OffscreenCanvas(4, 4);
      canvas.getContext('2d')?.fillRect(0, 0, 4, 4);
      transfer.items.add(new File([await canvas.convertToBlob()], `${name}.png`, { type: 'image/png' }));
    }
    document.querySelector('main')?.dispatchEvent(new DragEvent(type, { dataTransfer: transfer, bubbles: true, cancelable: true }));
  }, type);
}

test('au premier lancement, les trois engagements accompagnent la zone de dépôt', async ({ page }) => {
  await page.goto('/');
  const commitments = page.getByRole('list', { name: 'Engagements' });
  await expect(commitments.getByRole('listitem')).toHaveText([
    'Rien n’est envoyé. Le traitement se fait sur cet ordinateur.',
    'Hors ligne une fois la page chargée.',
    'Position GPS retirée par défaut, au choix.',
  ]);
  await page.getByLabel(/Déposez vos images/).setInputFiles(source);
  await expect(commitments).toBeHidden();
});

test('des fichiers glissés au-dessus de la page affichent le calque, puis s’ajoutent au dépôt', async ({ page }) => {
  await page.goto('/');
  await drag(page, 'dragenter');
  await expect(page.getByText('Déposez pour ajouter')).toBeVisible();
  await expect(page.getByText('3 fichiers · N’importe où sur la page')).toBeVisible();
  await drag(page, 'dragleave');
  await expect(page.getByText('Déposez pour ajouter')).toBeHidden();

  await drag(page, 'dragenter');
  await drag(page, 'drop');
  await expect(page.getByText('Déposez pour ajouter')).toBeHidden();
  await expect(page.getByRole('link', { name: 'Télécharger trois.webp' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '3 images · 3 terminées' })).toBeVisible();
});

test('un navigateur sans WebAssembly l’explique, sans rien proposer d’autre', async ({ page }) => {
  await page.addInitScript(() => {
    // @ts-expect-error : on simule un navigateur qui n'a pas WebAssembly.
    delete globalThis.WebAssembly;
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Ce navigateur ne peut pas traiter les images ici.' })).toBeVisible();
  await expect(page.getByLabel(/Déposez vos images/)).toHaveCount(0);
});

test('sans isolement de la page, AVIF prévient qu’il sera plus lent, et fonctionne', async ({ page }) => {
  // La page arrive sans COOP ni COEP, comme derrière un hébergeur qui les retirerait.
  await page.route(
    (url) => url.pathname === '/',
    async (route) => {
      const response = await route.fetch();
      const headers = response.headers();
      delete headers['cross-origin-opener-policy'];
      delete headers['cross-origin-embedder-policy'];
      await route.fulfill({ response, headers });
    },
  );
  await page.goto('/');
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(false);

  await expect(page.getByText(/plus lent/)).toBeHidden();
  await page.getByRole('radio', { name: 'AVIF' }).check();
  await expect(page.getByText('Encodage AVIF plus lent : la page n’a pas pu activer le multicœur.')).toBeVisible();
  await page.getByLabel(/Déposez vos images/).setInputFiles(source);
  await expect(page.getByRole('link', { name: 'Télécharger source.avif' })).toBeVisible();
});
