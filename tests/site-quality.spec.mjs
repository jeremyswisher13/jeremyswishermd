import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const exercisePrograms = JSON.parse(
  readFileSync(new URL('../scripts/hep-programs.json', import.meta.url), 'utf8'),
);
const exerciseProgramsWithVideo = exercisePrograms.filter((program) => program.video);
const exerciseProgramsWithoutVideo = exercisePrograms.filter((program) => !program.video);

const siteRoutes = [
  { name: 'homepage', path: '/', status: 200 },
  { name: 'research and innovation', path: '/research/', status: 200 },
  { name: 'athlete travel', path: '/athlete-travel/', status: 200 },
  { name: 'PRP guide', path: '/prp-knee-osteoarthritis/', status: 200 },
  { name: 'A2M evidence guide', path: '/a2m-knee-osteoarthritis/', status: 200 },
  { name: 'exercise library', path: '/home-exercise-programs/', status: 200 },
  { name: 'clinic program sharing', path: '/share-program/', status: 200 },
  { name: 'sports injury athlete hub', path: '/sports-injuries/', status: 200 },
  { name: 'basketball medicine', path: '/basketball-medicine/', status: 200 },
  { name: 'pickleball medicine', path: '/pickleball-medicine/', status: 200 },
  { name: 'hyaluronic acid guide', path: '/hyaluronic-acid-knee-osteoarthritis/', status: 200 },
  { name: 'injection comparison', path: '/knee-osteoarthritis-injection-comparison/', status: 200 },
  { name: 'orthobiologics', path: '/orthobiologics/', status: 200 },
  { name: 'ultrasound procedures', path: '/msk-ultrasound-guided-procedures/', status: 200 },
  { name: 'osteoarthritis care', path: '/osteoarthritis-care/', status: 200 },
  { name: 'knee osteoarthritis', path: '/knee-osteoarthritis/', status: 200 },
  { name: 'joint pain', path: '/knee-hip-shoulder-pain/', status: 200 },
  { name: 'tendon pain', path: '/tendon-pain/', status: 200 },
  { name: 'patellar tendinopathy guide', path: '/patellar-tendinopathy/', status: 200 },
  { name: 'locations and referrals', path: '/locations/', status: 200 },
  { name: 'privacy', path: '/privacy/', status: 200 },
  ...exercisePrograms.map(program => ({ name: program.slug, path: `/${program.slug}/`, status: 200 })),
  { name: 'custom 404', path: '/quality-check-missing-page/', status: 404 },
];

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('homepage publication totals, disclosure, and filters stay synchronized', async ({ page }) => {
  await blockThirdPartyRequests(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  const disclosure = page.locator('#pubToggleBtn');
  const fullList = page.locator('#pubFullList');
  const cards = fullList.locator('.pub-card');
  const filterButtons = page.locator('.pub-filter');
  const peerReviewedCount = await page.locator('#peer-reviewed .pub-card').count();
  const bookChapterCount = await page.locator('#book-chapters .pub-card').count();
  const otherCount = await page.locator('#other .pub-card').count();
  const total = peerReviewedCount + bookChapterCount + otherCount;

  await expect(page.getByText(`${peerReviewedCount} Peer-Reviewed Articles & Abstracts`, { exact: true })).toBeVisible();
  await expect(disclosure).toHaveText(`Browse All ${total} Scholarly Works`);
  await expect(disclosure).toHaveAttribute('aria-expanded', 'false');
  await expect(fullList).toBeHidden();
  await expect(cards).toHaveCount(total);
  await expect(filterButtons).toHaveCount(3);
  await expect(filterButtons.nth(0)).toHaveText(`Peer-Reviewed Work (${peerReviewedCount})`);
  await expect(filterButtons.nth(1)).toHaveText(`Book Chapters (${bookChapterCount})`);
  await expect(filterButtons.nth(2)).toHaveText(`Other Scholarly Work (${otherCount})`);

  await disclosure.click();
  await expect(disclosure).toHaveText('Show Less');
  await expect(disclosure).toHaveAttribute('aria-expanded', 'true');
  await expect(fullList).toBeVisible();

  await filterButtons.nth(1).click();
  await expect(filterButtons.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#book-chapters')).toBeVisible();
  await expect(page.locator('#peer-reviewed')).toBeHidden();
  await expect(page.locator('#other')).toBeHidden();

  await disclosure.click();
  await expect(disclosure).toHaveText(`Browse All ${total} Scholarly Works`);
  await expect(disclosure).toHaveAttribute('aria-expanded', 'false');
});

for (const failureMode of ['disabled', 'blocked']) {
  test(`all research stays readable when JavaScript is ${failureMode}`, async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: failureMode !== 'disabled' });
    const page = await context.newPage();
    await blockThirdPartyRequests(page);
    if (failureMode === 'blocked') {
      await page.route('**/script.js*', route => route.abort());
    }
    await page.goto('/', { waitUntil: 'load' });

    await expect(page.locator('#publications')).not.toHaveClass(/publications-enhanced/);
    await expect(page.locator('#pubToggleBtn')).toBeHidden();
    await expect(page.locator('.pub-filters')).toBeHidden();
    await expect(page.locator('#pubFullList')).toBeVisible();
    for (const id of ['peer-reviewed', 'book-chapters', 'other']) {
      await expect(page.locator(`#${id}`)).toBeVisible();
      for (const card of await page.locator(`#${id} .pub-card`).all()) {
        await expect(card).toBeVisible();
      }
    }
    expect(await page.locator('#pubFullList .pub-card').count()).toBeGreaterThan(0);
    if (failureMode === 'blocked') {
      await expect(page.locator('html')).toHaveClass(/\bnav-load-failed\b/);
      for (const width of [390, 1265]) {
        await page.setViewportSize({ width, height: 844 });
        await expect(page.locator('.nav-toggle')).toBeHidden();
        await expect(page.locator('.navbar')).toHaveCSS('position', 'relative');
        await expect(page.locator('.nav-links')).toHaveCSS('position', 'static');
        const headerBounds = await page.locator('.navbar').boundingBox();
        const mainBounds = await page.locator('main').boundingBox();
        expect(mainBounds.y, `main follows the expanded header at ${width}px`)
          .toBeGreaterThanOrEqual(headerBounds.y + headerBounds.height);
      }
    }
    await context.close();
  });
}

test('a failed shared script leaves the written HEP, browser print guidance, and independent guided session usable', async ({ page }) => {
  await blockThirdPartyRequests(page);
  await page.route('**/script.js*', route => route.abort());
  await page.goto('/knee-osteoarthritis-exercises/', { waitUntil: 'load' });

  await expect(page.locator('html')).toHaveClass(/\bnav-load-failed\b/);
  for (const button of await page.locator('.print-program-button, .video-load-button').all()) {
    await expect(button).toBeHidden();
  }
  await expect(page.locator('.print-dialog-guidance')).toBeHidden();
  await expect(page.locator('.print-fallback-guidance')).toBeVisible();
  await expect(page.locator('.print-fallback-guidance')).toHaveText('Use the browser menu and choose Print to print this program or save a PDF.');
  await expect(page.locator('#program')).toBeVisible();
  await expect(page.getByRole('link', { name: /Watch on YouTube/ })).toBeVisible();
  await expect(page.locator('[data-hep-session]')).toBeVisible();
  await page.locator('[data-hep-launch-start]').click();
  await expect(page.locator('[data-hep-session]')).toHaveAttribute('data-hep-session-ready', 'true');
  await page.locator('[data-hep-focus] [data-hep-begin]').click();
  await expect(page.locator('[data-hep-focus] [data-hep-done]')).toBeVisible();
});

test('exercise library combines athlete, region, and search filters and resets cleanly', async ({ page }) => {
  await blockThirdPartyRequests(page);
  await page.goto('/home-exercise-programs/', { waitUntil: 'domcontentloaded' });

  const controls = page.locator('[data-program-filter]');
  const athleteFilter = page.locator('[data-program-audience-filter]');
  const search = page.locator('[data-program-filter] input[data-program-search]');
  const status = page.locator('[data-program-filter-status]');
  const visibleCards = page.locator('#program-grid .program-card:not([hidden])');

  await expect(controls).toBeVisible();
  await page.locator('label[for="hep-athlete-only"]').click();
  await expect(athleteFilter).toBeChecked();
  await expect(visibleCards).toHaveCount(12);
  await expect(status).toHaveText('Showing 12 of 12 athlete programs.');

  await page.locator('label[for="hep-filter-foot-ankle"]').click();
  await expect(page.locator('#hep-filter-foot-ankle')).toBeChecked();
  await expect(visibleCards).toHaveCount(4);
  await expect(status).toHaveText('Showing 4 of 12 athlete programs for foot and ankle.');

  await search.fill('cutting');
  await expect(visibleCards).toHaveCount(1);
  await expect(visibleCards).toHaveAttribute('href', '../ankle-sprain-return-to-sport-exercises/');
  await expect(status).toHaveText('Showing 1 of 12 athlete programs for foot and ankle matching your search.');

  await search.fill('patellofemoral');
  await expect(visibleCards).toHaveCount(0);
  await expect(page.locator('[data-program-empty]')).toBeVisible();
  await expect(status).toHaveText('Showing 0 of 12 athlete programs for foot and ankle matching your search.');
  await expect(page.locator('[data-program-empty]').getByRole('link', { name: 'request an evaluation' }))
    .toHaveAttribute('href', '../locations/#scheduling');

  await page.locator('label[for="hep-filter-all"]').click();
  await search.fill('achilles');
  await expect(visibleCards).toHaveCount(1);
  await expect(status).toHaveText('Showing 1 of 12 athlete programs matching your search.');

  await page.locator('label[for="hep-athlete-only"]').click();
  await expect(visibleCards).toHaveCount(3);
  await expect(status).toHaveText('Showing 3 of 33 programs matching your search.');
  await page.locator('label[for="hep-athlete-only"]').click();
  await search.fill('doesnotmatchanyprogram');
  await expect(visibleCards).toHaveCount(0);
  await expect(page.locator('[data-program-empty]')).toBeVisible();

  await page.locator('[data-program-reset]').click();
  await expect(athleteFilter).not.toBeChecked();
  await expect(page.locator('#hep-filter-all')).toBeChecked();
  await expect(search).toHaveValue('');
  await expect(search).toBeFocused();
  await expect(visibleCards).toHaveCount(33);
  await expect(status).toHaveText('Showing all 33 programs.');
});

test('phone body-area filters show all eight choices without sideways scrolling', async ({ page }) => {
  await blockThirdPartyRequests(page);
  await page.goto('/home-exercise-programs/');
  const group = page.getByRole('radiogroup');
  await expect(group.locator('label')).toHaveCount(8);
  for (const width of [320, 375, 430, 560, 640, 759]) {
    await page.setViewportSize({ width, height: 740 });
    await group.evaluate(element => element.scrollIntoView({ block: 'center' }));
    await expect(group).toBeInViewport({ ratio: 1 });
    expect(await group.evaluate(element => {
      const bounds = element.getBoundingClientRect();
      return element.scrollWidth <= element.clientWidth
        && [...element.querySelectorAll('label')].every(label => {
          const rect = label.getBoundingClientRect();
          return rect.left >= bounds.left && rect.right <= bounds.right && rect.height >= 44
            && label.scrollWidth <= label.clientWidth;
        });
    }), `body-area choices at ${width}px`).toBe(true);
  }
  await page.setViewportSize({ width: 320, height: 740 });
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  await expect.poll(() => group.evaluate(element => [...element.querySelectorAll('label')].every(label => (
    label.offsetWidth === element.clientWidth && label.scrollWidth <= label.clientWidth
  )))).toBe(true);
});

test('phone body-area filters keep the focused choice visible during keyboard navigation', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await blockThirdPartyRequests(page);
  await page.goto('/home-exercise-programs/');
  const choices = page.getByRole('radiogroup').getByRole('radio');
  await choices.first().focus();
  for (let index = 1; index < await choices.count(); index++) {
    await page.keyboard.press('ArrowRight');
    await expect(choices.nth(index)).toBeFocused();
    await expect(page.locator('.hep-filter-list label').nth(index)).toBeInViewport({ ratio: 1 });
  }
  await expect(page.locator('#hep-filter-back')).toBeChecked();
  await expect(page.locator('#program-grid .program-card:visible')).toHaveCount(1);
  for (let index = await choices.count() - 2; index >= 0; index--) {
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('.hep-filter-list label').nth(index)).toBeInViewport({ ratio: 1 });
  }
  await expect(choices.first()).toBeChecked();
  await expect(page.locator('#program-grid .program-card:visible')).toHaveCount(33);
});

test('returning to the exercise library reapplies the restored search and filters', async ({ page }) => {
  await blockThirdPartyRequests(page);
  await page.goto('/home-exercise-programs/');
  const search = page.getByRole('searchbox');
  const results = page.locator('#program-grid .program-card:visible');
  await page.locator('label[for="hep-filter-shoulder"]').click();
  await page.locator('label[for="hep-athlete-only"]').click();
  await search.fill('throwing');
  await expect(results).toHaveCount(1);
  await search.press('Enter');
  await expect(results.first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/rotator-cuff-return-to-throwing-exercises\/$/);
  await page.goBack();
  await expect(search).toHaveValue('throwing');
  await expect(page.locator('#hep-filter-shoulder')).toBeChecked();
  await expect(page.locator('#hep-athlete-only')).toBeChecked();
  await expect(page.locator('[data-program-filter-status]')).toHaveText(
    'Showing 1 of 12 athlete programs for shoulder matching your search.',
  );
  await expect(results).toHaveCount(1);
  await expect(page.locator('[data-program-results-jump]')).toHaveText('View 1 matching program');
});

test('exercise library remains complete without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await blockThirdPartyRequests(page);
  await page.goto('/home-exercise-programs/', { waitUntil: 'domcontentloaded' });

  await expect(page.locator('[data-program-filter]')).toBeHidden();
  await expect(page.locator('#program-grid .program-card')).toHaveCount(33);
  expect(await page.locator('#program-grid .program-card').evaluateAll((cards) => (
    cards.every((card) => !card.hidden)
  ))).toBe(true);

  await context.close();
});

test('mobile exercise library links to programs and safety without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 320, height: 844 },
  });
  const page = await context.newPage();
  await blockThirdPartyRequests(page);
  await page.goto('/home-exercise-programs/');
  const jump = page.getByRole('navigation', { name: 'On this page' });
  await expect(jump).toBeVisible();
  const summary = jump.locator('summary');
  await summary.focus();
  await page.keyboard.press('Enter');

  for (const [name, target] of [
    ['Find a program', '#programs'],
    ['Symptom rules', '#symptoms'],
    ['Safety', '#safety'],
  ]) {
    const link = jump.getByRole('link', { name, exact: true });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', target);
  }

  await page.keyboard.press('Tab');
  await expect(jump.getByRole('link', { name: 'Find a program' })).toBeFocused();
  await jump.getByRole('link', { name: 'Safety' }).click();
  await expect(page).toHaveURL(/#safety$/);
  await expect(page.locator('#safety h2')).toBeInViewport();
  await context.close();
});

test('exercise search ranks every published title and library label first', async ({ page }) => {
  await blockThirdPartyRequests(page);
  await page.goto('/home-exercise-programs/');
  const search = page.getByRole('searchbox');
  const first = page.locator('#program-grid .program-card:visible').first();
  for (const program of exercisePrograms) {
    const card = page.locator(`#program-grid .program-card[href="../${program.slug}/"]`);
    const cardTitle = await card.locator('h3').textContent();
    const label = await card.locator('.program-card-label').textContent();
    for (const query of [program.h1, program.title, program.shortTitle, program.seoTitle, cardTitle, label]) {
      await search.fill(query);
      await expect(search).toHaveValue(query);
      await expect(first, query).toHaveAttribute('href', `../${program.slug}/`);
    }
  }
});

test('exercise library sports links open twelve athlete programs or the complete fallback list', async ({ browser }) => {
  const athletePaths = exercisePrograms.filter(program => program.audiences?.includes('athlete'))
    .map(program => `../${program.slug}/`).sort();
  for (const mode of ['disabled', 'blocked', 'enabled']) {
    const context = await browser.newContext({ javaScriptEnabled: mode !== 'disabled', viewport: { width: 320, height: 800 } });
    try {
      const page = await context.newPage();
      await blockThirdPartyRequests(page);
      if (mode === 'blocked') await page.route('**/script.js*', route => route.abort());
      for (const route of ['basketball-medicine', 'pickleball-medicine', 'sports-injuries']) {
        await page.goto(`/${route}/`);
        await page.locator('a[href="../home-exercise-programs/#athlete-programs"]').click();
        await expect(page).toHaveURL(/home-exercise-programs\/#athlete-programs$/);
        const target = page.locator('#athlete-programs');
        await expect(target).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
        if (mode === 'enabled') {
          await expect(target.locator('label')).toBeInViewport();
          await expect(target.getByRole('checkbox')).toBeChecked();
          const cards = page.locator('#program-grid .program-card:visible');
          await expect(cards).toHaveCount(12);
          expect(await cards.evaluateAll(links => links.map(link => link.getAttribute('href')).sort())).toEqual(athletePaths);
          await expect(page.locator('.program-card:visible .program-card-label').filter({ hasText: 'Includes early rehab' })).toHaveCount(7);
          await expect(page.locator('.program-card:visible .program-card-label').filter({ hasText: 'After foundation rehab' })).toHaveCount(5);
          const reset = page.getByRole('button', { name: 'Show all 33 programs' });
          await expect(reset).toBeInViewport();
          await reset.click();
          await expect(page).toHaveURL(/\/home-exercise-programs\/$/);
          await expect(target.getByRole('checkbox')).not.toBeChecked();
          await expect(cards).toHaveCount(33);
          await expect(cards.first()).toBeFocused();
          await expect(reset).toBeHidden();
        } else {
          await expect(target.locator('h3')).toBeInViewport();
          const paths = await target.locator('a').evaluateAll(links => links.map(link => link.getAttribute('href')).sort());
          expect(paths).toEqual(athletePaths);
          await expect(target.locator('ul').first().locator('a')).toHaveCount(7);
          await expect(target.locator('ul').last().locator('a')).toHaveCount(5);
          await expect(page.locator('#program-grid .program-card:visible')).toHaveCount(33);
        }
      }
    } finally {
      await context.close();
    }
  }
});

test('the athlete link works from within the library and resets cleanly on reload', async ({ page }) => {
  await blockThirdPartyRequests(page);
  await page.goto('/home-exercise-programs/');
  const cards = page.locator('#program-grid .program-card:visible');
  await expect(cards).toHaveCount(33);
  await page.goto('/home-exercise-programs/#athlete-programs');
  await expect(cards).toHaveCount(12);
  await page.locator('[data-program-reset]').click();
  await page.reload();
  await expect(cards).toHaveCount(33);
  await expect(page.locator('#hep-athlete-only')).not.toBeChecked();
});

test('returning through browser history respects changes made after following a sports link', async ({ page }) => {
  await blockThirdPartyRequests(page);
  await page.goto('/basketball-medicine/');
  await page.locator('a[href="../home-exercise-programs/#athlete-programs"]').click();
  const cards = page.locator('#program-grid .program-card:visible');
  await expect(cards).toHaveCount(12);
  await cards.first().click();
  await expect(page).toHaveURL(/\/patellofemoral-pain-return-to-running-exercises\/$/);
  await page.goBack();
  await expect(cards).toHaveCount(12);
  await page.locator('label[for="hep-athlete-only"]').click();
  await page.locator('label[for="hep-filter-back"]').click();
  await expect(cards).toHaveCount(1);
  await cards.first().click();
  await expect(page).toHaveURL(/\/low-back-pain-exercises\/$/);
  await page.goBack();
  await expect(page.locator('#hep-athlete-only')).not.toBeChecked();
  await expect(page.locator('#hep-filter-back')).toBeChecked();
  await expect(cards).toHaveCount(1);
  await page.goBack();
  await expect(page).toHaveURL(/\/basketball-medicine\/$/);
  await page.goForward();
  await expect(page.locator('#hep-athlete-only')).not.toBeChecked();
  await expect(page.locator('#hep-filter-back')).toBeChecked();
  await expect(cards).toHaveCount(1);
});

test('exercise search finds maintained programs for common phrasing and word forms', async ({ page }) => {
  await blockThirdPartyRequests(page);
  await page.goto('/home-exercise-programs/');
  const search = page.locator('input[data-program-search]');
  const visibleCards = page.locator('#program-grid .program-card:not([hidden])');
  const cases = [
    ['sprained ankle', 'ankle sprain', 2],
    ['torn meniscus', 'meniscus tear', 2],
    ['knees', 'knee', 9],
    ['tendinosis', ['tendinopathy', 'tendonitis'], 12],
    ['planter fasciitis', 'plantar fasciitis', 1],
    ['rotater cuff', 'rotator cuff', 2],
    ['strained hamstring', 'hamstring strain', 1],
    ['De Quervain’s exercises', 'De Quervain', 1],
    ['non-operative meniscus rehab', 'nonoperative meniscus rehab', 2],
    ['non operative meniscus rehab', 'nonoperative meniscus rehab', 2],
    ['non-specific low back pain', 'nonspecific low back pain', 1],
    ['non specific low back pain', 'nonspecific low back pain', 1],
    ['pain in my heel', 'heel pain', 3],
    ['pain on the outside of my knee', 'outside knee pain', 1],
    ['pain below the kneecap', "jumper's knee", 1],
    ['paddle-side elbow pain', 'elbow pain', 2],
    ['pickleball elbow', 'elbow pain', 2],
    ['pickleball outside elbow', 'tennis elbow', 1],
    ['O.A.', 'OA', 5],
    ['thumb OA', 'thumb CMC arthritis', 1],
    ['left shoulder pain', 'shoulder pain', 4],
    ['right shoulder pain', 'shoulder pain', 4],
    ['I.T. band', 'IT band', 1],
  ];

  for (const [query, canonicalQuery, count] of cases) {
    const canonicalQueries = Array.isArray(canonicalQuery) ? canonicalQuery : [canonicalQuery];
    const expectedPaths = new Set();
    for (const canonical of canonicalQueries) {
      await search.fill(canonical);
      for (const path of await visibleCards.evaluateAll(cards => cards.map(card => card.getAttribute('href')))) {
        expectedPaths.add(path);
      }
    }
    expect(expectedPaths.size, String(canonicalQuery)).toBe(count);
    await search.fill(query);
    await expect(visibleCards, query).toHaveCount(count);
    expect(await visibleCards.evaluateAll(cards => cards.map(card => card.getAttribute('href')).sort()), query)
      .toEqual([...expectedPaths].sort());
  }

  await search.fill('sprained ankle');
  await page.locator('label[for="hep-athlete-only"]').click();
  await expect(visibleCards).toHaveCount(1);
  await expect(visibleCards).toHaveAttribute('href', '../ankle-sprain-return-to-sport-exercises/');
  await page.locator('label[for="hep-filter-shoulder"]').click();
  await expect(visibleCards).toHaveCount(0);
  await expect(page.locator('[data-program-empty]')).toBeVisible();
});

test('exercise search retains specific injury and patient qualifiers', async ({ page }) => {
  await blockThirdPartyRequests(page);
  await page.goto('/home-exercise-programs/');
  const search = page.locator('input[data-program-search]');
  const visibleCards = page.locator('#program-grid .program-card:not([hidden])');
  for (const query of [
    'torn rotator cuff', 'Achilles rupture', 'postoperative meniscus', 'child knee pain',
    'operative meniscus rehab', 'specific low back pain',
    'post-op pain in my knee', 'post-op right shoulder pain', 'child with left shoulder pain',
    'right shoulder pain after a fall', 'left shoulder fracture', 'pediatric ankle sprain', 'numb knee', 'twisted ankle', 'unknowncondition',
  ]) {
    await search.fill(query);
    await expect(visibleCards, query).toHaveCount(0);
    await expect(page.locator('[data-program-empty]')).toBeVisible();
  }
  // Existing short clinical abbreviations and partial searches still work.
  await search.fill('IT');
  await expect(visibleCards).toHaveCount(1);
  await expect(visibleCards).toHaveAttribute('href', '../iliotibial-band-syndrome-exercises/');
  await search.fill('patell');
  await expect(visibleCards).toHaveCount(3);
});

test.describe('mobile exercise search shortcuts', () => {
  test.use({ isMobile: true, hasTouch: true, reducedMotion: 'reduce' });

  for (const width of [320, 390]) {
    test(`reach the first matching program by keyboard or touch at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 664 });
      await blockThirdPartyRequests(page);
      await page.goto('/home-exercise-programs/');
      const search = page.getByRole('searchbox');
      const jump = page.locator('[data-program-results-jump]');
      const firstResult = page.locator('#program-grid .program-card:visible').first();
      await expect(jump).toBeHidden();
      await search.tap();
      await search.pressSequentially('pickleball elbow');
      await expect(jump).toHaveText('View 2 matching programs');
      await search.press('Tab');
      await expect(page.getByRole('button', { name: 'Clear exercise program search' })).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(jump).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(firstResult).toBeFocused();
      await expect(firstResult).toBeInViewport({ ratio: 1 });
      await expect(firstResult).toHaveAttribute('href', '../lateral-elbow-tendinopathy-exercises/');

      await search.fill('pickleball inside elbow');
      await expect(jump).toHaveText('View 1 matching program');
      await jump.tap();
      await expect(firstResult).toBeFocused();
      await expect(firstResult).toHaveAttribute('href', '../medial-elbow-tendinopathy-exercises/');
      await search.press('Enter');
      await expect(firstResult).toBeFocused();
      await expect(page).toHaveURL(/\/home-exercise-programs\/$/);

      await page.locator('label[for="hep-athlete-only"]').tap();
      await expect(jump).toBeHidden();
      await page.locator('[data-program-reset]').tap();
      await expect(jump).toBeHidden();
      await expect(search).toBeFocused();
    });
  }
});

test('printing the exercise library keeps a complete directory without the search empty state', async ({ page }) => {
  await blockThirdPartyRequests(page);
  await page.goto('/home-exercise-programs/');
  const search = page.locator('input[data-program-search]');
  const cards = page.locator('#program-grid .program-card:visible');
  const emptyState = page.locator('[data-program-empty]');

  await search.fill('pain in my heel');
  await expect(cards).toHaveCount(3);
  await page.emulateMedia({ media: 'print' });
  await expect(cards).toHaveCount(exercisePrograms.length);
  await expect(search).toBeHidden();

  await page.emulateMedia({ media: 'screen' });
  await search.fill('doesnotmatchanyprogram');
  await expect(cards).toHaveCount(0);
  await expect(emptyState).toBeVisible();

  await page.emulateMedia({ media: 'print' });
  await expect(cards).toHaveCount(exercisePrograms.length);
  await expect(emptyState).toBeHidden();

  await page.emulateMedia({ media: 'screen' });
  await expect(search).toHaveValue('doesnotmatchanyprogram');
  await expect(cards).toHaveCount(0);
  await expect(emptyState).toBeVisible();
});

for (const program of exerciseProgramsWithVideo) {
  const path = `/${program.slug}/`;

  test(`${path} exposes and configures its verified E3 video companion`, async ({ page }) => {
    await blockThirdPartyRequests(page);
    await page.goto(path, { waitUntil: 'domcontentloaded' });

    const resource = page.locator('[data-video-resource]');
    await expect(resource).toHaveCount(1);
    await expect(resource).toHaveAttribute('data-video-id', program.video.id);
    await expect(resource).toHaveAttribute('data-video-title', program.video.title);

    if (Number.isInteger(program.video.startSeconds)) {
      await expect(resource).toHaveAttribute('data-video-start', String(program.video.startSeconds));
      await expect(resource).toHaveAttribute('data-video-end', String(program.video.endSeconds));
    } else {
      expect(await resource.getAttribute('data-video-start')).toBeNull();
      expect(await resource.getAttribute('data-video-end')).toBeNull();
    }

    const loadButton = resource.locator('[data-load-video]');
    const fallback = resource.getByRole('link', { name: /Watch on YouTube/ });
    await expect(loadButton).toBeVisible();
    await expect(loadButton).toBeEnabled();
    await expect(resource.locator('iframe')).toHaveCount(0);
    await expect(page.locator('#youtube-iframe-api')).toHaveCount(0);
    await expect(fallback).toHaveAttribute('target', '_blank');
    await expect(fallback).toHaveAttribute('rel', /\bnoopener\b/);

    const fallbackUrl = new URL(await fallback.getAttribute('href'));
    expect(fallbackUrl.hostname).toBe('www.youtube.com');
    expect(fallbackUrl.pathname).toBe('/watch');
    expect(fallbackUrl.searchParams.get('v')).toBe(program.video.id);
    if (Number.isInteger(program.video.startSeconds)) {
      expect(fallbackUrl.searchParams.get('t')).toBe(`${program.video.startSeconds}s`);
    } else {
      expect(fallbackUrl.searchParams.has('t')).toBe(false);
    }

    const embeddedPlayer = await resource.evaluate((element) => {
      const loadButton = element.querySelector('[data-load-video]');
      loadButton.click();
      const iframe = element.querySelector('iframe');
      const status = element.closest('.video-section')?.querySelector('[data-video-status]');
      return {
        allow: iframe?.getAttribute('allow') || '',
        allowFullscreen: Boolean(iframe?.allowFullscreen),
        buttonDisabled: loadButton.disabled,
        src: iframe?.src || '',
        stageBusy: element.querySelector('[data-video-stage]')?.getAttribute('aria-busy'),
        status: status?.textContent || '',
        title: iframe?.title || '',
      };
    });

    const iframeUrl = new URL(embeddedPlayer.src);
    expect(iframeUrl.protocol).toBe('https:');
    expect(iframeUrl.hostname).toBe('www.youtube-nocookie.com');
    expect(iframeUrl.pathname).toBe(`/embed/${program.video.id}`);
    expect(iframeUrl.searchParams.get('cc_load_policy')).toBe('1');
    expect(iframeUrl.searchParams.get('cc_lang_pref')).toBe('en');
    expect(iframeUrl.searchParams.get('enablejsapi')).toBe('1');
    expect(iframeUrl.searchParams.get('hl')).toBe('en');
    expect(iframeUrl.searchParams.get('playsinline')).toBe('1');
    expect(iframeUrl.searchParams.get('rel')).toBe('0');
    expect(iframeUrl.searchParams.get('origin')).toBe(new URL(page.url()).origin);
    expect(iframeUrl.searchParams.has('autoplay')).toBe(false);

    if (Number.isInteger(program.video.startSeconds)) {
      expect(iframeUrl.searchParams.get('start')).toBe(String(program.video.startSeconds));
      expect(iframeUrl.searchParams.get('end')).toBe(String(program.video.endSeconds));
    } else {
      expect(iframeUrl.searchParams.has('start')).toBe(false);
      expect(iframeUrl.searchParams.has('end')).toBe(false);
    }

    expect(embeddedPlayer.allow).not.toMatch(/\bautoplay\b/);
    expect(embeddedPlayer.allowFullscreen).toBe(true);
    expect(embeddedPlayer.buttonDisabled).toBe(true);
    expect(embeddedPlayer.stageBusy).toBe('true');
    expect(embeddedPlayer.status).toBe('Loading the YouTube video player.');
    expect(embeddedPlayer.title).toBe(`${program.video.title} | E3 Rehab`);
  });
}

for (const program of exerciseProgramsWithoutVideo) {
  const path = `/${program.slug}/`;

  test(`${path} does not present a video when no verified companion is configured`, async ({ page }) => {
    await blockThirdPartyRequests(page);
    await page.goto(path, { waitUntil: 'domcontentloaded' });

    await expect(page.locator('[data-video-resource]')).toHaveCount(0);
    await expect(page.locator('[data-video-status]')).toHaveCount(0);
    await expect(page.locator('.video-section')).toHaveCount(0);
    await expect(page.locator('iframe')).toHaveCount(0);
    await expect(page.locator('a[href*="youtube.com/watch"]')).toHaveCount(0);
  });
}

test('an E3 companion announces success and moves focus into the loaded player', async ({ page }) => {
  await page.addInitScript(() => {
    window.YT = {
      Player: class {
        constructor(iframe, options) {
          this.iframe = iframe;
          queueMicrotask(() => options.events.onReady());
        }

        destroy() {}

        getIframe() {
          return this.iframe;
        }
      },
    };
  });
  await blockThirdPartyRequests(page);
  await page.goto(`/${exerciseProgramsWithVideo[0].slug}/`, { waitUntil: 'domcontentloaded' });

  const resource = page.locator('[data-video-resource]');
  const status = page.locator('[data-video-status]');
  await resource.locator('[data-load-video]').click();

  await expect(resource).toHaveClass(/\bis-loaded\b/);
  await expect(resource).not.toHaveClass(/\bis-loading\b/);
  await expect(resource.locator('[data-video-stage]')).not.toHaveAttribute('aria-busy');
  await expect(status).toHaveText('YouTube video player loaded.');
  await expect(resource.locator('iframe')).toBeFocused();
});

test('a failed E3 companion restores a focused retry button and can then load', async ({ page }) => {
  await page.addInitScript(() => {
    window.__e3PlayerShouldFail = true;
    window.YT = {
      Player: class {
        constructor(iframe, options) {
          this.iframe = iframe;
          queueMicrotask(() => {
            if (window.__e3PlayerShouldFail) {
              window.__e3FailedPlayerEvents = options.events;
              options.events.onError();
            } else {
              options.events.onReady();
            }
          });
        }

        destroy() {}

        getIframe() {
          return this.iframe;
        }
      },
    };
  });
  await blockThirdPartyRequests(page);
  await page.goto(`/${exerciseProgramsWithVideo[0].slug}/`, { waitUntil: 'domcontentloaded' });

  const resource = page.locator('[data-video-resource]');
  const status = page.locator('[data-video-status]');
  await resource.locator('[data-load-video]').click();

  const retryButton = resource.locator('[data-load-video]');
  await expect(retryButton).toBeVisible();
  await expect(retryButton).toBeEnabled();
  await expect(retryButton).toContainText('Retry video player');
  await expect(retryButton).toBeFocused();
  await expect(resource.locator('iframe')).toHaveCount(0);
  await expect(status).toHaveText(
    'The embedded player could not load. Retry or use the Watch on YouTube link below.',
  );

  await page.evaluate(() => {
    window.__e3PlayerShouldFail = false;
  });
  await retryButton.click();

  await expect(resource).toHaveClass(/\bis-loaded\b/);
  await expect(status).toHaveText('YouTube video player loaded.');
  await expect(resource.locator('iframe')).toBeFocused();

  await page.evaluate(() => window.__e3FailedPlayerEvents.onError());
  await expect(resource).toHaveClass(/\bis-loaded\b/);
  await expect(resource.locator('iframe')).toBeFocused();
});

for (const { event, outcome, message } of [
  { event: 'onReady', outcome: 'success', message: 'YouTube video player loaded.' },
  {
    event: 'onError',
    outcome: 'failure',
    message: 'The embedded player could not load. Retry or use the Watch on YouTube link below.',
  },
]) {
  test(`delayed E3 player ${outcome} preserves focus on the YouTube link`, async ({ page }) => {
    await blockThirdPartyRequests(page);
    const { promise: requestedApi, resolve: captureApiRoute } = Promise.withResolvers();
    await page.route('https://www.youtube.com/iframe_api', captureApiRoute);
    await page.goto(`/${exerciseProgramsWithVideo[0].slug}/`, { waitUntil: 'domcontentloaded' });

    const resource = page.locator('[data-video-resource]');
    const status = page.locator('[data-video-status]');
    const fallback = resource.getByRole('link', { name: /Watch on YouTube/ });
    await resource.locator('[data-load-video]').press('Enter');
    await expect(status).toHaveText('Loading the YouTube video player.');
    const apiRoute = await requestedApi;

    await fallback.focus();
    await expect(fallback).toBeFocused();

    await apiRoute.fulfill({
      contentType: 'application/javascript',
      body: `
        window.YT = { Player: class {
          constructor(iframe, { events }) {
            this.iframe = iframe;
            queueMicrotask(events.${event});
          }
          getIframe() { return this.iframe; }
          destroy() {}
        } };
        window.onYouTubeIframeAPIReady();
      `,
    });

    await expect(status).toHaveText(message);
    await page.evaluate(() => new Promise(requestAnimationFrame));
    await expect(fallback).toBeFocused();
  });
}

for (const program of exercisePrograms) {
  const path = `/${program.slug}/`;

  test(`${path} keeps the complete prescription and canonical guide link in print`, async ({ page }) => {
    await blockThirdPartyRequests(page);
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await page.emulateMedia({ media: 'print' });

    await expect(page.locator('.print-program-header')).toBeVisible();
    await expect(page.locator('.print-program-brief')).toBeVisible();
    await expect(page.locator('.print-program-eligibility p')).toBeVisible();
    await expect(page.locator('.print-program-eligibility p')).toHaveText(program.fitIntro);
    await expect(page.locator('#program')).toBeVisible();
    await expect(page.locator('#response')).toBeVisible();
    await expect(page.locator('#progress')).toBeVisible();
    await expect(page.locator('.print-progress-tracker')).toBeVisible();
    // Verify the checkpoint independently of the generator's trackerWeeks setting.
    const weeks = /\b8 weeks\b/.test(program.checkpoint) ? 8 : 6;
    const trackerRows = page.locator('.print-progress-tracker tbody tr');
    await expect(trackerRows).toHaveCount(weeks);
    const rows = await trackerRows.evaluateAll(items => items.map(row => ({
      week: row.querySelector('th[scope="row"]').innerText,
      sessions: Array.from(row.querySelectorAll('input[type="checkbox"]'), box =>
        box.checkVisibility() && box.getAttribute('aria-label')),
      days: row.querySelector('.daily-checks').textContent,
      notes: row.cells[5].innerText,
    })));
    expect(rows).toEqual(Array.from({ length: weeks }, (_, index) => ({
      week: String(index + 1),
      sessions: [1, 2, 3].map(session => `Week ${index + 1} session ${session}`),
      days: 'MTWTFSS',
      notes: '',
    })));
    await expect(page.locator('.print-program-footer')).toBeVisible();
    await expect(page.locator('.navbar')).toBeHidden();
    await expect(page.locator('[data-print-program]').first()).toBeHidden();

    // Check rendered text, not merely the existence of section containers.
    const prescription = await page.locator('.landing-article').innerText();
    const normalize = (text) => text.replace(/\s+/g, ' ').trim();
    const expectedText = [
      program.fitIntro, program.fit, program.assessFirst, program.redFlags,
      program.programHeading, program.programIntro, program.frequency, program.equipment, program.checkpoint, program.goal,
      ...program.exercises.flatMap((exercise) => Object.values(exercise)),
      program.responseIntro, program.green, program.yellow, program.red,
      ...program.progression.flatMap((stage) => [stage.title, stage.text]),
      ...program.readyItems, program.evaluation,
    ];
    for (const text of expectedText) {
      expect(normalize(prescription), `Missing printed instruction: ${text}`).toContain(normalize(text));
    }

    const canonical = `https://jeremyswishermd.com/${program.slug}/`;
    const canonicalLink = page.locator(`.print-program-footer a[href="${canonical}"]`);
    await expect(canonicalLink).toHaveCount(1);
    await expect(canonicalLink).toBeVisible();
    await expect(canonicalLink).toHaveText(canonical);
  });
}

for (const mode of ['unavailable', 'throws', 'no-afterprint']) {
  test(`print controls remain usable when printing is ${mode}`, async ({ page }) => {
    await page.addInitScript((printMode) => {
      window.print = printMode === 'unavailable' ? undefined : () => {
        if (printMode === 'throws') throw new Error('Simulated print failure');
      };
    }, mode);
    await blockThirdPartyRequests(page);
    await page.goto(`/${exercisePrograms[0].slug}/`, { waitUntil: 'domcontentloaded' });
    await page.locator('[data-print-program]').first().click();
    for (const button of await page.locator('[data-print-program]').all()) {
      await expect(button).toBeEnabled();
      await expect(button).not.toHaveAttribute('aria-busy', 'true');
    }
    await expect(page.locator('body')).not.toHaveClass(/\bis-printing\b/);
    if (mode === 'unavailable') {
      await expect(page.locator('#printStatus')).toHaveText('Printing is unavailable in this browser. Use the browser menu and choose Print.');
    } else if (mode === 'throws') {
      await expect(page.locator('#printStatus')).toHaveText('The print dialog could not open. Use the browser menu and choose Print.');
    }
  });
}

test('the print control opens the native dialog and exposes its status lifecycle', async ({ page }) => {
  await page.addInitScript(() => {
    window.__printCallCount = 0;
    window.print = () => {
      window.__printCallCount += 1;
    };
  });
  await blockThirdPartyRequests(page);
  await page.goto(`/${exercisePrograms[0].slug}/`, { waitUntil: 'domcontentloaded' });

  const openedState = await page.locator('[data-print-program]').first().evaluate((button) => {
    button.click();
    const buttons = [...document.querySelectorAll('[data-print-program]')];
    return {
      bodyIsPrinting: document.body.classList.contains('is-printing'),
      buttonsAreBusy: buttons.every((item) => item.disabled && item.getAttribute('aria-busy') === 'true'),
      callCount: window.__printCallCount,
      status: document.getElementById('printStatus')?.textContent || '',
    };
  });

  expect(openedState).toEqual({
    bodyIsPrinting: true,
    buttonsAreBusy: true,
    callCount: 1,
    status: 'Print dialog opened. Choose a printer or Save as PDF.',
  });

  const closedState = await page.evaluate(() => {
    window.dispatchEvent(new Event('afterprint'));
    const buttons = [...document.querySelectorAll('[data-print-program]')];
    return {
      bodyIsPrinting: document.body.classList.contains('is-printing'),
      buttonsAreReady: buttons.every((item) => !item.disabled && !item.hasAttribute('aria-busy')),
      status: document.getElementById('printStatus')?.textContent || '',
    };
  });

  expect(closedState).toEqual({
    bodyIsPrinting: false,
    buttonsAreReady: true,
    status: 'Print dialog closed. Your program is ready on the page.',
  });
});

async function blockThirdPartyRequests(page) {
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') {
      await route.continue();
    } else {
      await route.abort();
    }
  });
}

async function waitForStableAccessibilityState(page) {
  await page.waitForLoadState('load');
  await page.evaluate(async () => {
    await document.fonts?.ready;
  });
  await expect(page.locator('.fade-in')).toHaveCount(0);
}

async function backgroundIsIsolated(locator) {
  return locator.evaluate((element) => (
    element.inert === true || element.getAttribute('aria-hidden') === 'true'
  ));
}

async function backgroundIsRestored(locator) {
  return locator.evaluate((element) => (
    element.inert === false && element.getAttribute('aria-hidden') !== 'true'
  ));
}

for (const viewport of [
  { name: 'desktop', width: 1440, height: 1000 },
  { name: 'mobile', width: 390, height: 844 },
]) {
  test.describe(`every site page on ${viewport.name}`, () => {
    for (const route of siteRoutes) {
      test(`${route.name} renders without errors, overflow, or axe violations`, async ({ page }) => {
        const runtimeErrors = [];
        page.on('pageerror', error => runtimeErrors.push(error.message));
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await blockThirdPartyRequests(page);
        const response = await page.goto(route.path, { waitUntil: 'domcontentloaded' });

        expect(response?.status()).toBe(route.status);
        await expect(page.locator('main')).toBeVisible();
        await expect(page.locator('h1')).toHaveCount(1);
        await waitForStableAccessibilityState(page);

        expect(runtimeErrors).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
        expect(await page.locator('img').evaluateAll(images => images
          .filter(image => image.complete && image.currentSrc && image.naturalWidth === 0)
          .map(image => image.currentSrc))).toEqual([]);

        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze();

        expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
      });
    }
  });
}

test('mobile navigation isolates the page and keeps keyboard focus inside the menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await blockThirdPartyRequests(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  const toggle = page.locator('#navToggle');
  const navigation = page.locator('#navLinks');
  const main = page.locator('main');
  const footer = page.locator('footer');
  const logo = page.locator('.nav-logo');

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(navigation).toHaveClass(/\bopen\b/);
  expect(await backgroundIsIsolated(main)).toBe(true);
  expect(await backgroundIsIsolated(footer)).toBe(true);
  expect(await backgroundIsIsolated(logo)).toBe(true);
  expect(await navigation.evaluate((element) => element.inert)).toBe(false);
  await expect(page.locator('#navLinks a').first()).toBeFocused();

  const lastNavigationLink = page.locator('#navLinks a').last();
  await lastNavigationLink.focus();
  await page.keyboard.press('Tab');
  await expect(toggle).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(lastNavigationLink).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle).toBeFocused();
  expect(await backgroundIsRestored(main)).toBe(true);
  expect(await backgroundIsRestored(footer)).toBe(true);
  expect(await backgroundIsRestored(logo)).toBe(true);

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await page.setViewportSize({ width: 1400, height: 900 });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(navigation).not.toHaveClass(/\bopen\b/);
  expect(await backgroundIsRestored(main)).toBe(true);
  expect(await backgroundIsRestored(footer)).toBe(true);
  expect(await backgroundIsRestored(logo)).toBe(true);
});

test('homepage current navigation follows linked sections and clears for other sections', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await blockThirdPartyRequests(page);
  await page.goto('/#contact');
  const currentLinks = page.locator('#navLinks .nav-link[aria-current]');
  await expect(currentLinks).toHaveCount(0);
  for (const [sectionId, targetId] of [
    ['home', null], ['referrals', null], ['expertise', 'expertise'], ['about', 'about'],
    ['exercise-programs', null], ['procedures', 'expertise'], ['publications', 'publications'],
    ['media', null], ['coverage', null], ['contact', null], ['about', 'about'],
  ]) {
    await page.locator(`#${sectionId}`).evaluate(section => {
      window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY - 100, behavior: 'instant' });
    });
    await expect.poll(() => currentLinks.evaluateAll(links => links.map(link => link.getAttribute('href'))), {
      message: `current section at #${sectionId}`,
    }).toEqual(targetId ? [`#${targetId}`] : []);
    await expect(page.locator('#navLinks .nav-link.active')).toHaveCount(targetId ? 1 : 0);
  }
});

for (const viewport of [
  { name: 'desktop', width: 1440, height: 1000 },
  { name: 'mobile', width: 390, height: 844 },
]) {
  test(`homepage serves optimized responsive images on ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await blockThirdPartyRequests(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const pictures = page.locator('picture');
    const pictureCount = await pictures.count();
    expect(pictureCount).toBeGreaterThanOrEqual(8);
    for (let index = 0; index < pictureCount; index += 1) {
      const optimizedSources = pictures.nth(index).locator(
        'source[type="image/avif"], source[type="image/webp"]',
      );
      await expect(optimizedSources.first()).toHaveAttribute('srcset', /\.(?:avif|webp)/);
    }

    await page.locator('picture img').evaluateAll((images) => {
      for (const image of images) image.loading = 'eager';
    });
    await expect.poll(async () => page.locator('picture img').evaluateAll((images) => (
      images.every((image) => Boolean(image.currentSrc))
    ))).toBe(true);

    const currentSources = await page.locator('picture img').evaluateAll((images) => (
      images.map((image) => new URL(image.currentSrc, document.baseURI).pathname)
    ));

    for (const source of currentSources) {
      expect(source, `Expected an optimized currentSrc, received ${source}`).toMatch(/\.(?:avif|webp)$/);
    }
  });
}
