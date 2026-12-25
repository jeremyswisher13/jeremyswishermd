import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

async function localOnly(context, baseURL) {
  const origin = new URL(baseURL).origin;
  await context.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort());
}

test('homepage puts consultation routes and named booking guidance before biography', async ({ context, page, baseURL }) => {
  await localOnly(context, baseURL);
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('Nonsurgical sports injury care in West Hills and Westwood.');
  await expect(page.locator('.hero-description')).toContainText('UCLA team physician and former college basketball captain');
  await expect(page.locator('#about .about-text')).toContainText('head team physician for UCLA');
  await expect(page.locator('.hero-kicker')).toHaveText('Jeremy Swisher, MD | UCLA Sports Medicine');
  await expect(page.locator('.hero-booking-note')).toContainText('Jeremy Swisher, MD');
  await expect(page.locator('.hero-booking-note')).toContainText('Westwood or West Hills');
  const onlineRequest = /^https:\/\/cloud\.h\.uclahealth\.org\/appointment-request(?:\?|$)/;
  await expect(page.locator('.hero-booking-note').getByRole('link', { name: /Request on UCLA Health/ }))
    .toHaveAttribute('href', onlineRequest);
  const featured = page.locator('#expertise .treat-card');
  await expect(featured.nth(0)).toHaveAttribute('href', 'sports-injuries/');
  await expect(featured.nth(1)).toHaveAttribute('href', 'sports-injuries/#return-to-sport');
  for (const path of ['tendon-pain/', 'knee-hip-shoulder-pain/']) {
    await expect(page.locator(`#expertise a[href="${path}"]`)).toHaveCount(1);
  }
  const care = await page.locator('#expertise').boundingBox();
  const about = await page.locator('#about').boundingBox();
  expect(care.y + care.height).toBeLessThanOrEqual(about.y);
  await page.locator('.hero-insurance-link').click();
  await expect(page).toHaveURL(/\/locations\/#insurance$/);
  await expect(page.locator('#scheduling').getByRole('link', { name: /Request on UCLA Health/ }))
    .toHaveAttribute('href', onlineRequest);
  await expect(page.locator('#urgent-care').getByRole('link', { name: /Orthopedic Walk-In Clinic/i }))
    .toHaveAttribute('href', 'https://www.uclahealth.org/locations/orthopedic-walk-clinic');
  await expect(page.locator('#insurance')).toContainText('A consultation and a procedure are separate coverage questions.');
});

for (const width of [390, 1440]) {
  test(`joint links lead to the visible, named section at ${width}px`, async ({ page, context, baseURL }) => {
    await localOnly(context, baseURL);
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const joint of ['Knee', 'Hip', 'Shoulder']) {
      await page.goto('/#expertise');
      const links = page.getByRole('navigation', { name: 'Where does it hurt?' });
      const link = links.getByRole('link', { name: joint, exact: true });
      await expect(link).toBeInViewport({ ratio: 1 });
      await link.click();
      const id = joint.toLowerCase() + '-pain';
      await expect(page).toHaveURL(new URL('/knee-hip-shoulder-pain/#' + id, baseURL).href);
      const article = page.getByRole('article', { name: joint, exact: true });
      await expect(article).toHaveAttribute('id', id);
      await expect(article.locator('.region-label')).toBeInViewport({ ratio: 1 });
      const header = await page.locator('#navbar').boundingBox();
      expect((await article.boundingBox()).y).toBeGreaterThanOrEqual(header.y + header.height);
    }
  });
}

test('referral handoff links to the named physician instructions and downloadable PDF', async ({ context, page, request, baseURL }) => {
  await localOnly(context, baseURL);
  await page.goto('/');
  await page.locator('.hero-referral-link').click();
  await expect(page).toHaveURL(/\/locations\/#referrals$/);
  const referral = page.locator('#referrals');
  await expect(referral).toContainText('Requested physician: Jeremy Swisher, MD, Sports Medicine.');
  await expect(referral).toContainText('310-301-5391');
  const link = referral.getByRole('link', { name: 'Download the referral guide (PDF)' });
  await expect(link).toHaveAttribute('download', '');
  const response = await request.get(new URL(await link.getAttribute('href'), page.url()).href);
  expect(response.status()).toBe(200);
  expect((await response.body()).subarray(0, 5).toString()).toBe('%PDF-');
});

for (const path of ['/', '/locations/']) {
  test(`mobile navigation remains in flow without JavaScript: ${path}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
    await localOnly(context, baseURL);
    const page = await context.newPage();
    await page.goto(new URL(path, baseURL).href);
    await expect(page.locator('#navLinks a')).toHaveCount(7);
    const nav = await page.locator('#navLinks').boundingBox();
    const main = await page.locator('main').boundingBox();
    expect(nav.y + nav.height).toBeLessThanOrEqual(main.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await expect(page.locator('#navLinks').getByRole('link', { name: 'Appointments & Insurance' })).toBeVisible();
    await context.close();
  });
}

test('expanded appointment and insurance page has no accessibility violations', async ({ context, page, baseURL }) => {
  await localOnly(context, baseURL);
  await page.goto('/locations/');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('missing nested pages retain root-relative patient navigation', async ({ context, page, baseURL }) => {
  await localOnly(context, baseURL);
  const response = await page.goto('/missing/nested/page/');
  expect(response.status()).toBe(404);
  const hrefs = await page.locator('#navLinks a').evaluateAll(links => links.map(link => link.getAttribute('href')));
  expect(hrefs).toEqual([
    '/#expertise', '/locations/#scheduling', '/home-exercise-programs/',
    '/locations/', '/#about', '/#publications', 'tel:+13103191234',
  ]);
});

for (const width of [390, 820, 1280]) {
  for (const path of ['/', '/knee-osteoarthritis-exercises/']) {
    test(`pending navigation stays usable without obstructing or shifting content: ${path} at ${width}px`, async ({ context, page, baseURL }) => {
      await localOnly(context, baseURL);
      await page.setViewportSize({ width, height: 844 });
      let releaseScript;
      const scriptGate = new Promise(resolve => { releaseScript = resolve; });
      await context.route('**/script.js?*', async route => {
        await scriptGate;
        await route.continue();
      });
      await page.goto(path, { waitUntil: 'commit' });
      try {
        await expect(page.locator('h1')).toBeVisible();
        await expect(page.locator('.navbar')).toHaveCSS('position', 'fixed');
        await expect(page.locator('html')).not.toHaveClass(/nav-ready/);
        await expect(page.locator('#navToggle')).toBeHidden();
        await page.evaluate(() => document.fonts.ready);
        const before = await page.locator('h1').boundingBox();
        const navigation = await page.locator('#navLinks').boundingBox();
        const header = await page.locator('.navbar').boundingBox();
        expect(navigation.y + navigation.height).toBeLessThanOrEqual(header.y + header.height + 1);
        expect(navigation.y + navigation.height).toBeLessThanOrEqual(before.y);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

        // Tab through the native overflow row while enhancement is pending.
        // Each focused link must intersect the visible header, not be hidden
        // below it or trapped in an offscreen expanded menu.
        const links = page.locator('#navLinks a');
        await links.first().focus();
        for (let index = 0; index < await links.count(); index += 1) {
          if (index > 0) await page.keyboard.press('Tab');
          await expect(links.nth(index)).toBeFocused();
          const bounds = await links.nth(index).boundingBox();
          expect(bounds.x + bounds.width).toBeGreaterThan(navigation.x);
          expect(bounds.x).toBeLessThan(navigation.x + navigation.width);
          expect(bounds.y).toBeGreaterThanOrEqual(header.y);
          expect(bounds.y + bounds.height).toBeLessThanOrEqual(header.y + header.height);
        }
        await page.locator('.nav-logo').focus();
        releaseScript();
        await expect(page.locator('html')).toHaveClass(/nav-ready/);
        await expect(page.locator('#navLinks')).toBeHidden();
        await expect(page.locator('#navToggle')).toBeVisible();
        const after = await page.locator('h1').boundingBox();
        expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
      } finally {
        releaseScript();
      }
    });
  }
}

for (const width of [375, 390, 1440]) {
  test(`location links keep the requested heading below the fixed header at ${width}px`, async ({ page, context, baseURL }) => {
    await localOnly(context, baseURL);
    await page.setViewportSize({ width, height: 810 });
    for (const id of ['insurance', 'scheduling', 'referrals']) {
      const checkHeading = async () => {
        await expect.poll(() => page.locator('#' + id + ' h2').evaluate(heading => {
          const rect = heading.getBoundingClientRect();
          return rect.top >= document.querySelector('#navbar').getBoundingClientRect().bottom
            && rect.bottom < innerHeight - 80;
        })).toBe(true);
      };
      await page.goto('/');
      await page.locator('#home a[href="locations/#' + id + '"]').click();
      await page.waitForURL('**/locations/#' + id);
      await page.waitForLoadState('load');
      await checkHeading();
      // A late change above the anchor must not hide the heading on a cold load.
      await page.evaluate(() => {
        document.documentElement.style.overflowAnchor = 'none';
        document.querySelector('#clinics').style.marginBottom = '-230px';
      });
      await checkHeading();
      await page.reload();
      await checkHeading();
    }
  });
}

test('initial location alignment leaves deliberate scrolling alone', async ({ page, context, baseURL }) => {
  await localOnly(context, baseURL);
  await page.goto('/locations/#insurance');
  await page.keyboard.press('PageDown');
  await expect.poll(() => page.locator('#insurance h2').evaluate(el => el.getBoundingClientRect().bottom)).toBeLessThan(0);
  await page.evaluate(() => {
    window.dispatchEvent(new Event('scrollend'));
    document.body.style.paddingBottom = '100px';
  });
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  expect((await page.locator('#insurance h2').boundingBox()).y).toBeLessThan(0);
});

test('patients can find the library and researchers can reach the independent travel resource', async ({ page, context, baseURL }) => {
  await localOnly(context, baseURL);
  await page.goto('/');
  const shortcuts = page.getByRole('navigation', { name: 'Patient shortcuts' });
  await expect(shortcuts.locator('a')).toHaveCount(3);
  await expect(shortcuts.getByText('Explore your injury')).toHaveAttribute('href', '#expertise');
  await expect(page.locator('#home a[href*="herolabsportsmedicine.com"]')).toHaveCount(0);
  await shortcuts.getByText('Find an exercise program').click();
  await expect(page).toHaveURL(/home-exercise-programs\/#programs$/);
  await expect(page.locator('#programs')).toBeInViewport();
  await page.goto('/#publications');
  await expect(page.locator('#pubFullList')).toBeHidden();
  const sample = 'https://herolabsportsmedicine.com/app/#sample-trip';
  await expect(page.locator('#hero-app .hero-preview')).toHaveAttribute('href', sample);
  await page.locator('#publications a[href="research/"]').click();
  await expect(page.locator('.research-reading article')).toHaveCount(5);
  await page.locator('main a[href="../athlete-travel/"]').click();
  await expect(page.locator('.trip-schedule dt')).toHaveCount(6);
  await expect(page.locator('.research-tool .hero-preview')).toHaveAttribute('href', sample);
  for (const sport of ['basketball', 'pickleball']) {
    await page.goto('/' + sport + '-medicine/');
    await expect(page.locator('#player-guides a[href="' + sample + '"]')).toBeVisible();
    await expect(page.locator('#appointments a[href*="herolabsportsmedicine.com"]')).toHaveCount(0);
  }
});

test('HERO download badges and sports links go directly to the app without entering the appointment flow', async ({ page, context, baseURL }) => {
  await localOnly(context, baseURL);
  const store = 'https://apps.apple.com/us/app/hero-recovery-performance/id6826496101';
  for (const path of ['/', '/research/', '/athlete-travel/', '/basketball-medicine/', '/pickleball-medicine/']) {
    await page.goto(path);
    const link = page.locator('a[href="' + store + '"]');
    await expect(link).toHaveCount(1);
    await expect(link).toHaveAccessibleName(/download HERO on the App Store/i);
    await expect(page.locator('#navLinks, #home, #appointments').locator('a[href*="apps.apple.com"]')).toHaveCount(0);
    if (path.endsWith('-medicine/')) {
      await expect(page.locator('#player-guides .court-travel a[href="' + store + '"]')).toBeVisible();
      await expect(page.locator('.hero-download')).toHaveCount(0);
      continue;
    }

    const badge = link.locator('img');
    const qr = page.locator('.hero-download .hero-scan img');
    await expect(badge).toHaveAttribute('src', /images\/hero-app-store-badge\.svg$/);
    const source = { '/': 'home', '/research/': 'research', '/athlete-travel/': 'travel' }[path];
    await expect(qr).toHaveAttribute('src', (path === '/' ? '' : '../') + 'images/hero-app-store-qr-' + source + '.png');
    for (const width of [390, 1024]) {
      await page.setViewportSize({ width, height: 844 });
      await link.scrollIntoViewIfNeeded();
      await expect(badge).toBeVisible();
      await expect.poll(() => badge.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
      expect((await badge.boundingBox()).height).toBeGreaterThanOrEqual(40);
      if (width < 1024) await expect(qr).toBeHidden();
      else {
        await expect(qr).toBeVisible();
        await expect.poll(() => qr.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
        const { width: side, height } = await qr.boundingBox();
        expect(side).toBe(height);
        expect(side).toBeGreaterThanOrEqual(147);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  }
});
