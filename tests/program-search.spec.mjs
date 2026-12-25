import { expect, test } from '@playwright/test';

test.use({ reducedMotion: 'reduce', serviceWorkers: 'block', viewport: { width: 390, height: 720 } });

test.beforeEach(async ({ context, baseURL, page }) => {
  const origin = new URL(baseURL).origin;
  await context.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort());
  await page.goto('/home-exercise-programs/');
});

const results = page => page.locator('#program-grid .program-card:visible');
const paths = page => results(page).evaluateAll(cards => cards.map(card => card.pathname));

test('exact ankle progression leads the list, Enter, touch shortcut and tab order until cleared', async ({ page }) => {
  const search = page.getByRole('searchbox');
  const original = await paths(page);
  const expected = ['/ankle-sprain-return-to-sport-exercises/', '/lateral-ankle-sprain-exercises/'];
  for (const query of ['Lateral ankle sprain return to sport', 'ankle sprain return to sports']) {
    await search.fill(query);
    expect(await paths(page)).toEqual(expected);
    await search.press('Enter');
    await expect(results(page).first()).toBeFocused();
    await expect(results(page).first()).toBeInViewport();
    await page.keyboard.press('Tab');
    await expect(results(page).last()).toBeFocused();
    await page.locator('[data-program-results-jump]').click();
    await expect(results(page).first()).toBeFocused();
    await expect(page).toHaveURL(/\/home-exercise-programs\/$/);
    await page.locator('[data-program-search-clear]').click();
    expect(await paths(page)).toEqual(original);
  }
});

test('audience words, stage labels and sport plurals keep the correct programs', async ({ page }) => {
  const search = page.getByRole('searchbox');
  await page.locator('label[for="hep-athlete-only"]').click();
  const athletePaths = await paths(page);
  expect(athletePaths).toHaveLength(8);
  await page.locator('label[for="hep-athlete-only"]').click();
  for (const query of ['athlete', 'athletes', 'for athletes']) {
    await search.fill(query);
    expect(await paths(page), query).toEqual(athletePaths);
  }
  await search.fill('early rehab');
  const early = await paths(page);
  expect(early).toHaveLength(3);
  await search.fill('after foundation rehab');
  const later = await paths(page);
  expect(later).toHaveLength(5);
  expect([...early, ...later].sort()).toEqual([...athletePaths].sort());
  await search.fill('return to sport');
  const sport = await paths(page);
  expect(sport).toHaveLength(5);
  await search.fill('return to sports');
  expect(await paths(page)).toEqual(sport);
  await page.locator('label[for="hep-filter-foot-ankle"]').click();
  await search.fill('athletes');
  expect(await paths(page)).toEqual([
    '/achilles-tendinopathy-return-to-sport-exercises/', '/ankle-sprain-return-to-sport-exercises/',
  ]);
});

test('patient spelling variants preserve context and offer an optional correction', async ({ page }) => {
  const search = page.getByRole('searchbox');
  for (const [query, expected] of [
    ['thumb base pain', ['/thumb-cmc-osteoarthritis-exercises/']],
    ['back of my heel pain', ['/insertional-achilles-tendinopathy-exercises/']],
    ['back-of-heel pain', ['/insertional-achilles-tendinopathy-exercises/']],
    ['back pain', ['/low-back-pain-exercises/']],
    ['knee cap pain', ['/patellofemoral-pain-exercises/', '/patellar-tendinopathy-exercises/']],
    ['kneecap pain', ['/patellofemoral-pain-exercises/', '/patellar-tendinopathy-exercises/']],
    ['lateral epicondylitis', ['/lateral-elbow-tendinopathy-exercises/']],
    ['medial epicondylitis', ['/medial-elbow-tendinopathy-exercises/']],
    ['plantar fascitis', ['/plantar-fasciitis-exercises/']],
  ]) {
    await search.fill(query);
    expect(await paths(page), query).toEqual(expected);
    await expect(search).toHaveValue(query);
  }
  const correction = page.locator('[data-program-search-spelling]');
  await correction.click();
  await expect(search).toHaveValue('plantar fasciitis');
  await expect(search).toBeFocused();
  await expect(correction).toBeHidden();
});

test('no-match help stays near the field and allows a deliberate area choice', async ({ page }) => {
  const search = page.getByRole('searchbox');
  const help = page.locator('[data-program-search-hint]');
  await search.fill('my knee hurts');
  await expect(results(page)).toHaveCount(0);
  await expect(help).toBeVisible();
  // Measure in the same frame, even while the browser scrolls to the field.
  const gap = await help.evaluate(element => element.getBoundingClientRect().top
    - document.getElementById('hep-program-search').getBoundingClientRect().bottom);
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThan(24);
  await search.press('Enter');
  await expect(help).toBeFocused();
  await expect(help).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Tab');
  await expect(page.locator('[data-program-search-browse]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#hep-filter-knee-thigh')).toBeChecked();
  await expect(search).toHaveValue('');
  await expect(help).toBeHidden();
  await expect(results(page)).toHaveCount(9);
  await expect(results(page).first()).toBeFocused();
});

test('all fourteen audit exclusions and qualified variants remain empty without suggestions', async ({ page }) => {
  const search = page.getByRole('searchbox');
  for (const query of [
    'post-op meniscus rehab', 'postoperative meniscus', 'operative meniscus', 'child knee pain',
    'specific low back pain', 'Achilles rupture', 'Achilles tear', 'rotator cuff tear', 'fracture',
    'knee replacement', 'ACL tear', 'knee surgery', 'back pain in children', 'post surgical ankle sprain',
    'child with sore knee', 'plantar fascitis fracture', 'postoperative ankle sprain return to sports',
  ]) {
    await search.fill(query);
    await expect(results(page), query).toHaveCount(0);
    await expect(page.locator('[data-program-search-hint]')).toBeVisible();
    await expect(page.locator('[data-program-search-spelling]')).toBeHidden();
    await expect(page.locator('[data-program-search-browse]')).toBeHidden();
    await expect(page.locator('[data-program-results-jump]')).toBeHidden();
  }
  expect(await page.evaluate(() => [location.search, location.hash, localStorage.length, sessionStorage.length]))
    .toEqual(['', '', 0, 0]);
});
