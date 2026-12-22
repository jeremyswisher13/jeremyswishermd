import { expect, test } from '@playwright/test';

// Readers who enlarge text on a phone must still see every column and line.
const sections = {
  '/': ['.hero-proof', '#contact .patient-rating'],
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
