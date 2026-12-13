import { expect, test } from '@playwright/test';
test('what controls a native date input format', async ({ page }) => {
  await page.setContent(`<html lang="ar" dir="rtl"><body>
    <input id="plain" type="date">
    <input id="gb" type="date" lang="en-GB">
    <input id="ar" type="date" lang="ar-JO">
  </body></html>`);
  for (const id of ['plain', 'gb', 'ar']) {
    const text = await page.locator('#' + id).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return `${Math.round(r.width)}px`;
    });
    console.log('PROBE', id, text);
  }
  // The real question: what placeholder text does the browser draw?
  const shot = await page.locator('#plain').screenshot();
  console.log('PROBE bytes', shot.length);
  expect(true).toBe(true);
});
