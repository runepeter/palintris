import { expect, test } from '@playwright/test';

test('det ferdige VR-bygget starter uten feil og uten testverktøy', async ({ page }) => {
  const errors: string[] = [];
  const failed: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) failed.push(r.url()); });
  await page.goto('/?emulator');
  await expect(page.getByRole('status')).toContainText('VR er ikke tilgjengelig her');
  await expect(page.locator('canvas')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(await page.evaluate(() => '__palintrisVr' in window)).toBe(false);
  expect(errors).toEqual([]);
  expect(failed).toEqual([]);
});
