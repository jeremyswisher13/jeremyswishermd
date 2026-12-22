import { expect, test } from '@playwright/test';

// Readers who enlarge text on a phone must still see every column and line.
const sections = {
  '/': ['.hero-proof'],
  '/locations/': ['.landing-authority'],
  '/prp-knee-osteoarthritis/': ['.landing-authority'],
  '/basketball-medicine/': ['.court-contents', '#return-to-play', '#ankle-sprains', '#young-players', '.court-limits'],
};

test.beforeEach(async ({ context, baseURL }) => {
  const origin = new URL(baseURL).origin;
  await context.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort());
});

for (const [path, selectors] of Object.entries(sections)) {
  test(`${path} keeps its key sections on screen when text is enlarged`, async ({ page }) => {
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 780 });
      await page.goto(path);
      for (const size of ['100%', '150%', '200%']) {
        await page.addStyleTag({ content: `html { font-size: ${size}; }` });
        await page.evaluate(() => document.fonts.ready.then(() => true));
        for (const selector of selectors) {
          const overflow = await page.locator(selector).evaluate(section => Math.max(
            ...[section, ...section.querySelectorAll('*')]
              .filter(element => getComputedStyle(element).position !== 'absolute')
              .map(element => element.getBoundingClientRect().right)
          ) - innerWidth);
          expect(overflow, `${selector} at ${size} on ${width}px`).toBeLessThanOrEqual(0.5);
        }
      }
    }
  });
}

// Safari's page zoom lays the page out on a narrower screen: a 402px iPhone at
// 200% has 201px to work with.
test('every youth limit stays on screen beside its label at any zoom', async ({ page }) => {
  await page.goto('/basketball-medicine/');
  const headings = await page.locator('.court-limits thead th').allTextContents();
  const rows = await page.locator('.court-limits tbody tr').evaluateAll(all => all.map(row => (
    [...row.querySelectorAll('td')].map(cell => cell.dataset.label))));
  expect(rows).toHaveLength(4);
  for (const labels of rows) expect(labels).toEqual(headings.slice(1));

  for (const [width, size] of [[390, '100%'], [320, '150%'], [390, '200%'], [268, '100%'], [230, '100%'], [201, '100%'], [134, '100%']]) {
    await page.setViewportSize({ width, height: 780 });
    await page.goto('/basketball-medicine/');
    await page.addStyleTag({ content: `html { font-size: ${size}; }` });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const table = await page.locator('.court-table').evaluate(frame => ({
      hiddenPixels: frame.scrollWidth - frame.clientWidth,
      labeled: getComputedStyle(frame.querySelector('thead')).display !== 'none'
        || [...frame.querySelectorAll('td')].every(cell => getComputedStyle(cell, '::before').content.includes(cell.dataset.label)),
    }));
    expect(table, `${width}px at ${size}`).toEqual({ hiddenPixels: 0, labeled: true });
  }
});
