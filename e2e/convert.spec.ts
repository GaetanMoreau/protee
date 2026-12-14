import { expect, test, type Page } from '@playwright/test';

const source = 'src/processing/fixtures/source.png';
const encoderFiles = { JPEG: 'mozjpeg_enc', WebP: 'webp_enc', AVIF: 'avif_enc', PNG: 'squoosh_oxipng' };
const extensions = { JPEG: 'jpg', WebP: 'webp', AVIF: 'avif', PNG: 'png' };
// Versions multicœurs, possibles parce que la page est isolée (COOP et COEP).
const multithreaded: Partial<Record<keyof typeof encoderFiles, string>> = {
  AVIF: 'avif_enc_mt',
  PNG: 'workerHelpers',
};

async function convert(page: Page, format: keyof typeof encoderFiles) {
  await page.getByLabel(/^Image/).setInputFiles(source);
  await page.getByLabel('Format de sortie').selectOption({ label: format });
  await page.getByRole('button', { name: 'Convertir' }).click();
  await expect(page.getByRole('status')).toContainText('Terminé : 32 × 16 px');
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
    await convert(page, format);

    const downloading = page.waitForEvent('download');
    await page.getByRole('link', { name: `Télécharger source.${extensions[format]}` }).click();
    expect((await downloading).suggestedFilename()).toBe(`source.${extensions[format]}`);

    for (const [other, file] of Object.entries(encoderFiles)) {
      expect(requested.some((url) => url.includes(file)), `encodeur ${other} chargé`).toBe(other === format);
    }
    const threadedFile = multithreaded[format];
    if (threadedFile) expect(requested.some((url) => url.includes(threadedFile)), 'version multicœurs').toBe(true);
    // Une violation de la CSP (WebAssembly, worker) apparaît comme une erreur dans la console.
    expect(errors).toEqual([]);
  });
}
