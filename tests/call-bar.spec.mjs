import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 780 } });

test.beforeEach(async ({ context, page, baseURL }) => {
  const origin = new URL(baseURL).origin;
  await context.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort());
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

const callBar = page => page.locator('.mobile-call-bar');
const scrollTo = async (page, position) => {
  await page.evaluate(top => window.scrollTo(0, top), position);
  // Observers report after the next frames, so let them settle before asserting.
  await page.evaluate(() => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 60)));
  }));
};
const isCovered = page => callBar(page).evaluate(bar => {
  const { left, top, width, height } = bar.getBoundingClientRect();
  return !bar.contains(document.elementFromPoint(left + width / 2, top + height / 2));
});

const pages = [
  ['/', '#contact'],
  ['/locations/', '.conversion-band'],
  ['/knee-osteoarthritis/', '.conversion-band'],
  ['/prp-knee-osteoarthritis/', '.conversion-band'],
  ['/a2m-knee-osteoarthritis/', '.conversion-band'],
  ['/knee-osteoarthritis-exercises/', '.conversion-band'],
  ['/home-exercise-programs/', '.conversion-band'],
  ['/basketball-medicine/', '.court-visit'],
  ['/pickleball-medicine/', '.court-visit'],
  ['/patellar-tendinopathy/', '#visit'],
  ['/privacy/', 'footer'],
  ['/research/', 'footer'],
  ['/athlete-travel/', 'footer'],
];

for (const [path, closing] of pages) {
  test(`${path} offers one phone call bar between its opening and closing sections`, async ({ page }) => {
    await page.goto(path);
    const bar = callBar(page);
    await expect(bar).toHaveCount(1);
    await expect(bar).toBeHidden();

    const closingTop = await page.locator(closing).evaluate(element => element.getBoundingClientRect().top + scrollY);
    await scrollTo(page, closingTop - 1100);
    await expect(bar).toBeVisible();
    await expect(bar).toBeInViewport({ ratio: 1 });
    const actions = page.getByRole('region', { name: 'Call to schedule' }).getByRole('link');
    await expect(actions).toHaveCount(2);
    const link = actions.first();
    const online = actions.last();
    await expect(online).toHaveAttribute('href', /^https:\/\/cloud\.h\.uclahealth\.org\/appointment-request\?/);
    await expect(online).toHaveAttribute('data-analytics-location', 'mobile_sticky');
    await expect(online).toHaveAccessibleName(/Request online with UCLA Health/);
    await expect(online).toHaveAttribute('target', '_blank');
    await expect(online).toHaveAttribute('rel', /noreferrer/);
    expect((await online.boundingBox()).height).toBeGreaterThanOrEqual(44);
    expect((await link.boundingBox()).width).toBeGreaterThan((await online.boundingBox()).width);
    await expect(link).toHaveAttribute('href', 'tel:+13103191234');
    await expect(link).toHaveAccessibleName('Call 310-319-1234 to schedule with Dr. Swisher');
    await expect(link).toHaveAttribute('data-analytics-location', 'mobile_sticky');
    expect((await link.boundingBox()).height).toBeGreaterThanOrEqual(44);

    const closingPhone = page.locator(closing).locator('a[href^="tel:"]').first();
    if (await closingPhone.count()) {
      const phoneTop = await closingPhone.evaluate(element => element.getBoundingClientRect().top + scrollY);
      await scrollTo(page, phoneTop - 790);
      await expect(bar).toBeVisible();
      await scrollTo(page, phoneTop - 600);
      await expect(closingPhone).toBeInViewport({ ratio: 1 });
    } else {
      await scrollTo(page, closingTop - 300);
    }
    await expect(bar).toBeHidden();

    // Jumping from the top straight past the closing section must not cover the footer.
    await scrollTo(page, 0);
    await scrollTo(page, 1_000_000);
    await expect(bar).toBeHidden();
  });
}

test('the call bar stays away from wide, short and staff-facing screens', async ({ page }) => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 740, height: 360 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/prp-knee-osteoarthritis/');
    await scrollTo(page, 5000);
    await expect(callBar(page)).toBeHidden();
  }
  await page.setViewportSize({ width: 390, height: 780 });
  for (const path of ['/share-program/', '/404.html']) {
    await page.goto(path);
    await expect(callBar(page)).toHaveCount(0);
  }
});

test('the open menu and a guided workout cover the call bar', async ({ page }) => {
  await page.goto('/knee-osteoarthritis-exercises/');
  await scrollTo(page, 3000);
  await expect(callBar(page)).toBeVisible();
  expect(await isCovered(page)).toBe(false);

  await page.locator('#navToggle').click();
  await expect.poll(() => isCovered(page)).toBe(true);
  await page.keyboard.press('Escape');

  await page.locator('[data-hep-launch-start]').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect.poll(() => isCovered(page)).toBe(true);
});

test('keyboard focus is never hidden behind the call bar', async ({ page }) => {
  await page.goto('/prp-knee-osteoarthritis/');
  await scrollTo(page, 3000);
  await expect(callBar(page)).toBeVisible();
  await page.evaluate(() => {
    [...document.querySelectorAll('main a[href], main button, main summary')]
      .find(control => control.getBoundingClientRect().top > 100).focus();
  });
  for (let step = 0; step < 12; step += 1) {
    await page.keyboard.press('Tab');
    const { name, bottom, limit } = await page.evaluate(() => {
      const bar = document.querySelector('.mobile-call-bar');
      return {
        name: document.activeElement.textContent.trim(),
        bottom: document.activeElement.getBoundingClientRect().bottom,
        limit: bar.classList.contains('is-visible') ? bar.getBoundingClientRect().top : innerHeight,
      };
    });
    expect(bottom, name).toBeLessThanOrEqual(limit);
  }
});

test('enlarged text never lets the call bar take over a phone screen', async ({ page }) => {
  for (const viewport of [{ width: 390, height: 780 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/basketball-medicine/');
    for (const size of ['150%', '200%']) {
      await page.addStyleTag({ content: `html { font-size: ${size}; }` });
      await scrollTo(page, 3000);
      await expect(callBar(page)).toBeVisible();
      const bar = await callBar(page).boundingBox();
      const button = await callBar(page).locator('strong').boundingBox();
      expect(bar.height, `${size} at ${viewport.width}px`).toBeLessThan(viewport.height * 0.2);
      expect(button.x).toBeGreaterThanOrEqual(0);
      expect(button.x + button.width).toBeLessThanOrEqual(viewport.width);
    }
  }
});

test('the phone action stays in reach as a long introduction scrolls', async ({ page }) => {
  await page.goto('/');
  const phone = page.locator('.hero-actions a[href^="tel:"]');
  await expect(phone).toBeInViewport({ratio: 1});
  await scrollTo(page, await phone.evaluate(a => a.getBoundingClientRect().bottom));
  await expect(page.locator('.hero')).toBeInViewport();
  await expect(callBar(page)).toBeVisible();
  await scrollTo(page, 0);
  await expect(callBar(page)).toBeHidden();
});

test('a collapsed menu never hides the only call action', async ({ page }) => {
  for (const width of [320, 390, 820, 1024, 1280]) {
    await page.setViewportSize({ width, height: 780 });
    await page.goto('/plantar-fasciitis-exercises/');
    const phone = page.locator('.nav-call');
    await expect(phone).toBeInViewport({ratio: 1});
    await expect(phone).toHaveAttribute('href', 'tel:+13103191234');
    await expect(phone).toHaveAccessibleName(/Call 310-319-1234/);
    await scrollTo(page, 1900);
    if (width > 820) await expect(phone).toBeVisible();
    else {
      await expect(phone).toBeHidden();
      await expect(callBar(page)).toBeVisible();
    }
  }
});

test('small phones can call before reaching the opening button', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 500 });
  await page.goto('/knee-hip-shoulder-pain/');
  const openingPhone = page.locator('.landing-hero a[href^="tel:"]').first();
  await expect(openingPhone).not.toBeInViewport();
  await expect(page.locator('.nav-call')).toBeInViewport();
  await openingPhone.scrollIntoViewIfNeeded();
  await expect(openingPhone).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.nav-call')).toBeHidden();
  await expect(callBar(page)).toBeHidden();
});
