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

  await expect(page.getByRole('heading', { level: 1, name: 'Protée' })).toBeVisible();
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
  // Une violation de la CSP apparaît comme une erreur dans la console.
  expect(errors).toEqual([]);
});
