import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const programs = JSON.parse(readFileSync(new URL('../scripts/hep-programs.json', import.meta.url), 'utf8'));
const knee = programs.find(program => program.slug === 'knee-osteoarthritis-exercises');
const storageKey = `swishermd:hep-progress:v1:${knee.slug}`;
const session = page => page.locator('[data-hep-session]');

test.use({ reducedMotion: 'reduce', serviceWorkers: 'block' });

test.beforeEach(async ({ context, baseURL }) => {
  const origin = new URL(baseURL).origin;
  await context.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort());
});

test('mobile navigation closes with Escape and reaches the exercise library', async ({ page }) => {
  await page.goto('/');
  const toggle = page.locator('#navToggle');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#navLinks')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle).toBeFocused();
  await toggle.click();
  await page.locator('#navLinks').getByRole('link', { name: 'Exercise Library', exact: true }).click();
  await expect(page).toHaveURL(/\/home-exercise-programs\/$/);
  await expect(page.locator('input[data-program-search]')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('mobile search and combined filters remain usable without recording the query', async ({ page }) => {
  await page.goto('/home-exercise-programs/');
  const search = page.locator('input[data-program-search]');
  const cards = page.locator('#program-grid .program-card:not([hidden])');
  await search.fill('frozen shoulder');
  await expect(cards).toHaveCount(1);
  await expect(cards).toHaveAttribute('href', '../adhesive-capsulitis-exercises/');
  await search.fill('sprained ankle');
  await expect(cards).toHaveCount(2);
  expect(await cards.evaluateAll(items => items.map(item => item.getAttribute('href')).sort())).toEqual([
    '../ankle-sprain-return-to-sport-exercises/', '../lateral-ankle-sprain-exercises/',
  ]);
  await search.fill('planter fasciitis');
  await expect(cards).toHaveCount(1);
  await expect(cards).toHaveAttribute('href', '../plantar-fasciitis-exercises/');
  await search.fill('torn rotator cuff');
  await expect(cards).toHaveCount(0);
  await page.locator('[data-program-search-clear]').click();
  await expect(search).toBeFocused();
  await expect(cards).toHaveCount(programs.length);
  await page.locator('label[for="hep-athlete-only"]').click();
  await expect(page.locator('#hep-filter-foot-ankle')).toHaveAccessibleName('Foot & ankle 4');
  await page.locator('label[for="hep-filter-foot-ankle"]').click();
  await search.fill('cutting');
  await expect(page.locator('#hep-filter-all')).toHaveAccessibleName('All 2');
  await expect(page.locator('#hep-filter-foot-ankle')).toHaveAccessibleName('Foot & ankle 1');
  await expect(page.locator('#hep-athlete-only')).toHaveAccessibleName(/programs \(1\)/);
  await expect(cards).toHaveCount(1);
  await expect(cards).toHaveAttribute('href', '../ankle-sprain-return-to-sport-exercises/');
  await search.fill('no matching program');
  await expect(page.locator('[data-program-empty]')).toBeVisible();
  await page.locator('[data-program-reset]').click();
  await expect(search).toHaveValue('');
  await expect(page.locator('#hep-filter-foot-ankle')).toHaveAccessibleName('Foot & ankle 10');
  await expect(cards).toHaveCount(programs.length);
  expect(await page.evaluate(() => [location.search, localStorage.length, sessionStorage.length])).toEqual(['', 0, 0]);
});

for (const width of [320, 390]) {
  test(`pending shared script leaves the hero unobstructed at ${width}px`, async ({ context, page }) => {
    await page.setViewportSize({ width, height: 844 });
    let releaseScript;
    const heldScript = new Promise(resolve => { releaseScript = resolve; });
    await context.route('**/script.js?*', async route => {
      await heldScript;
      await route.continue();
    });
    await page.goto('/', { waitUntil: 'commit' });
    try {
      await expect(page.locator('h1')).toBeVisible();
      await expect(page.locator('html')).not.toHaveClass(/nav-ready/);
      await expect(page.locator('#navToggle')).toBeHidden();
      // Waiting for document.fonts.ready can wait for the held deferred script
      // in some engines. Observe loaded local faces without waiting for onload.
      await expect.poll(() => page.evaluate(() => ['Inter', 'Newsreader'].every(family => [...document.fonts]
        .some(font => font.family.replace(/['"]/g, '') === family && font.status === 'loaded')))).toBe(true);
      const heading = await page.locator('h1').boundingBox();
      const header = await page.locator('.navbar').boundingBox();
      const navigation = await page.locator('#navLinks').boundingBox();
      expect(navigation.y + navigation.height).toBeLessThanOrEqual(header.y + header.height + 1);
      expect(header.y + header.height).toBeLessThanOrEqual(heading.y);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      releaseScript();
      await expect(page.locator('html')).toHaveClass(/nav-ready/);
      await expect(page.locator('#navToggle')).toBeVisible();
      const enhancedHeading = await page.locator('h1').boundingBox();
      expect(Math.abs(enhancedHeading.y - heading.y)).toBeLessThanOrEqual(1);
    } finally {
      releaseScript();
    }
  });
}

test('the mobile exercise library sharing entry reaches a usable chooser', async ({ page }) => {
  await page.goto('/home-exercise-programs/');
  const share = page.getByRole('link', { name: 'Share a program by link or QR code', exact: true });
  await expect(share).toHaveCount(1);
  await expect(share).toBeVisible();
  const bounds = await share.boundingBox();
  expect(bounds.height).toBeGreaterThanOrEqual(44);
  expect(bounds.width).toBeGreaterThanOrEqual(44);
  await share.click();
  await expect(page).toHaveURL(/\/share-program\/$/);
  await expect(page.getByLabel('Home exercise program', { exact: true })).toBeEnabled();
});

test('opted-in exercise progress survives a reload in WebKit', async ({ page }) => {
  await page.goto(`/${knee.slug}/`);
  await expect(session(page)).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), storageKey)).toBeNull();
  const view = page.locator('[data-hep-focus]');
  await session(page).locator('[data-hep-start]').click();
  await view.locator('[data-hep-begin]').click();
  for (let index = 0; index < knee.exercises.length; index += 1) {
    await expect(view.locator('[data-hep-done]')).toBeInViewport({ ratio: 1 });
    await view.locator('[data-hep-done]').click();
  }
  await view.locator('.hep-session-log-details > summary').click();
  await view.getByLabel('Notes (optional)', { exact: true }).fill('WebKit progress smoke check');
  await view.locator('[data-hep-save]').click();
  await view.locator('[data-hep-log]').click();
  await expect(session(page).locator('[data-hep-history]')).toContainText('WebKit progress smoke check');
  await page.reload();
  await session(page).locator('.hep-session-panel [data-hep-log]').click();
  await expect(session(page).locator('[data-hep-storage]')).toBeChecked();
  await expect(session(page).locator('[data-hep-history]')).toContainText('WebKit progress smoke check');
  await page.goto('/home-exercise-programs/');
  await page.locator('.landing-hero [data-open-saved]').click();
  await expect(page.locator('#saved-list a')).toHaveCount(1);
  await expect(page.locator('#saved-programs')).not.toContainText('WebKit progress smoke check');
  await page.locator('#saved-list a').click();
  await expect(page).toHaveURL(`/${knee.slug}/#guided-session`);
  await expect(session(page).locator('[data-hep-start]')).toBeInViewport();
  await session(page).locator('.hep-session-panel [data-hep-log]').click();
  await expect(session(page).locator('[data-hep-history]')).toContainText('WebKit progress smoke check');
});

test('blocked device storage still permits a guided session', async ({ context, page }) => {
  await context.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true, get() {
      throw new DOMException('Storage is unavailable', 'SecurityError');
    } });
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`/${knee.slug}/`);
  await session(page).locator('[data-hep-start]').click();
  await page.locator('[data-hep-focus] [data-hep-begin]').click();
  await expect(session(page).locator('[data-hep-exercise-title]')).toHaveText(knee.exercises[0].name);
  await session(page).locator('[data-hep-done]').click();
  await expect(session(page).locator('[data-hep-exercise-title]')).toHaveText(knee.exercises[1].name);
  expect(errors).toEqual([]);
});

test('mobile sharing renders the canonical QR link and supports clipboard denial', async ({ context, page }) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async () => { throw new DOMException('Clipboard is unavailable', 'NotAllowedError'); },
    } });
  });
  const program = programs.find(program => program.slug === 'advanced-meniscus-rehabilitation-exercises');
  const canonical = `https://jeremyswishermd.com/${program.slug}/`;
  await page.goto(`/share-program/#program=${program.slug}`);
  await expect(page.getByLabel('Home exercise program', { exact: true })).toHaveValue(program.slug);
  await expect(page.locator('[data-clinic-title]')).toHaveText(program.title);
  await expect(page.locator('[data-clinic-qr] svg')).toBeVisible();
  await expect(page.locator('[data-clinic-open]')).toHaveAttribute('href', canonical);
  await page.getByRole('button', { name: 'Copy program link', exact: true }).click();
  const link = page.getByLabel('Program link', { exact: true });
  await expect(link).toBeFocused();
  expect(await link.evaluate(element => element.value.slice(element.selectionStart, element.selectionEnd))).toBe(canonical);
  await expect(page.locator('[data-clinic-status]')).toContainText('The program link is selected');
  const layout = await page.evaluate(() => ({
    viewport: innerWidth,
    width: document.documentElement.scrollWidth,
    overflow: Array.from(document.querySelectorAll('body *'))
      .filter(el => el.getBoundingClientRect().right > innerWidth + 1)
      .map(el => el.id || el.className || el.tagName).slice(0, 12),
  }));
  expect(layout.width, JSON.stringify(layout)).toBeLessThanOrEqual(layout.viewport);
  await expect(page.locator('[data-clinic-selection]')).toBeVisible();
  expect(await page.locator('[data-clinic-selection]').boundingBox())
    .toEqual(await page.locator('#clinic-program').boundingBox());
});

test('the phone call bar appears mid-page and leaves the footer clear', async ({ page }) => {
  const bar = page.getByRole('region', { name: 'Call to schedule' });
  for (const path of ['/', '/prp-knee-osteoarthritis/', '/basketball-medicine/', '/knee-osteoarthritis-exercises/']) {
    await page.goto(path);
    await expect(bar).toBeHidden();
    await page.evaluate(() => window.scrollTo(0, 3000));
    await expect(bar).toBeVisible();
    await expect(bar.getByRole('link', { name: /Call 310-319-1234/ })).toHaveAttribute('href', 'tel:+13103191234');
    await expect(bar.getByRole('link', { name: /Request online/ })).toHaveAttribute('href', /^https:\/\/cloud\.h\.uclahealth\.org\/appointment-request/);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(bar).toBeHidden();
  }
  // Large text must not let the bar cover the page.
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  await page.evaluate(() => window.scrollTo(0, 3000));
  await expect(bar).toBeVisible();
  expect((await bar.boundingBox()).height).toBeLessThan(page.viewportSize().height * 0.2);
});

test('mobile appointment, referral and insurance links show the full heading after load', async ({ page }) => {
  for (const id of ['insurance', 'scheduling', 'referrals']) {
    await page.goto('/');
    await page.locator('#home a[href="locations/#' + id + '"]').click();
    await page.waitForURL('**/locations/#' + id);
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await expect.poll(() => page.locator('#' + id + ' h2').evaluate(heading => {
      const rect = heading.getBoundingClientRect();
      return rect.top >= document.querySelector('#navbar').getBoundingClientRect().bottom
        && rect.bottom < innerHeight - 80;
    })).toBe(true);
  }
});
