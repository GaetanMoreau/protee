import { expect, test } from '@playwright/test';

test('la page est isolée et protégée par les en-têtes de sécurité', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  const response = await page.goto('/');
  const headers = response?.headers() ?? {};
  expect(headers['content-security-policy']).toContain("connect-src 'self'");
  expect(headers['cross-origin-opener-policy']).toBe('same-origin');
  expect(headers['cross-origin-embedder-policy']).toBe('require-corp');
  // Deux ans, sous-domaines compris, sans préchargement dans les navigateurs.
  expect(headers['strict-transport-security']).toBe('max-age=63072000; includeSubDomains');

  await expect(page.getByRole('heading', { level: 1, name: 'Proteus' })).toBeVisible();
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
  // Une violation de la CSP apparaît comme une erreur dans la console.
  expect(errors).toEqual([]);
});

// Sans 404.html dans dist, Pages traite le site comme une application d'une seule page.
test('une adresse inconnue renvoie l’application, avec les mêmes en-têtes', async ({ page }) => {
  const response = await page.goto('/dossier/page-inconnue');
  expect(response?.status()).toBe(200);
  expect(response?.headers()['content-security-policy']).toContain("connect-src 'self'");
  await expect(page.getByRole('heading', { level: 1, name: 'Proteus' })).toBeVisible();
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
});
