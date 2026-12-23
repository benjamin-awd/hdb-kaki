import { test, expect } from '@playwright/test';

// The privacy page promises that the postal code never reaches a third party, but Flat Insights
// keeps it in the URL. Cloudflare's hosted script can change under us, so check what it sends.
// Test builds have no token, so the test adds the script itself.
const BEACON = 'https://static.cloudflareinsights.com/beacon.min.js';

test('analytics never sends the postal code', async ({ page }) => {
  const sent: string[] = [];
  await page.route('**/cdn-cgi/rum*', async (route) => {
    sent.push(route.request().url() + (route.request().postData() ?? ''));
    await route.fulfill({ status: 204 });
  });

  await page.goto('/my-flat-insights/?postal=142088&flat=4+ROOM&area=990');
  const loaded = await page
    .addScriptTag({ url: `${BEACON}?token=test` })
    .then(() => true)
    .catch(() => false);
  test.skip(!loaded, 'the beacon is blocked on this network');
  await expect.poll(() => sent.length).toBeGreaterThan(0);

  // Hiding the page sends a second report with the load timings.
  const before = sent.length;
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(() => sent.length).toBeGreaterThan(before);

  expect(sent.join('\n')).toContain('/my-flat-insights/');
  expect(sent.join('\n')).not.toContain('142088');
});
