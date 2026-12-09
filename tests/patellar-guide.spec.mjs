import { expect, test } from '@playwright/test';

const guide = '/patellar-tendinopathy/';
const workout = '/patellar-tendinopathy-exercises/';
const planner = '/resources/patellar-tendon-visit-planner.pdf';
const procedureNames = [/platelet-rich plasma/i, /shockwave/i, /corticosteroid/i, /fenestration/i, /surgical debridement/i, /other injections/i, /electrolysis/i];

test.beforeEach(async ({ page, baseURL }) => {
  const siteOrigin = new URL(baseURL).origin;
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin === siteOrigin) return route.continue();
    return route.abort();
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('patients can reach the guide from tendon care, basketball and the exercise program, then resume the workout', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  for (const source of ['/', '/tendon-pain/', '/basketball-medicine/', workout]) {
    await page.goto(source);
    const link = page.locator('main a[href$="patellar-tendinopathy/"]').first();
    await link.click();
    await expect(page).toHaveURL(url => url.pathname === guide);
    await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(/patellar\s*tendinopathy/i);
  }
  await expect(page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Conditions & Care' })).toHaveAttribute('aria-current', 'location');
  const contents = page.getByRole('navigation', { name: 'In this guide' });
  for (const hash of ['diagnosis', 'rehab', 'sport', 'procedures', 'visit', 'evidence']) {
    await contents.locator(`a[href="#${hash}"]`).click();
    await expect(page).toHaveURL(url => url.hash === `#${hash}`);
    await expect(page.locator(`#${hash} h2`).first()).toBeInViewport();
  }
  await page.locator('#rehab').getByRole('link', { name: /exercise program/i }).click();
  await expect(page).toHaveURL(url => url.pathname === workout);
  await expect(page.getByRole('link', { name: /start a guided session/i }).first()).toBeVisible();
});

test('every numbered citation identifies the matching reference and the key treatment studies retain their destinations', async ({ page }) => {
  await page.goto(guide);
  const references = await page.locator('#evidence ol > li').evaluateAll(rows => rows.map((row, index) => ({
    id: row.id,
    number: index + 1,
    title: row.querySelector('a').textContent.trim(),
    url: row.querySelector('a').href,
  })));
  const cited = await page.locator('main a[href^="#source-"]').evaluateAll(links => links.map(link => ({
    id: link.hash.slice(1),
    number: Number(link.textContent.trim()),
    label: link.getAttribute('aria-label'),
  })));
  const byId = new Map(references.map(ref => [ref.id, ref]));
  expect(byId.size).toBe(references.length);
  expect(new Set(cited.map(c => c.id))).toEqual(new Set(byId.keys()));
  for (const citation of cited) {
    const ref = byId.get(citation.id);
    expect(citation.number, citation.id).toBe(ref.number);
    expect(citation.label).toContain(String(ref.number));
    expect(citation.label).toContain(ref.title);
    expect(new URL(ref.url).protocol).toBe('https:');
  }
  const keySources = {
    'source-guideline': 'https://doi.org/10.1002/ksa.12367',
    'source-jumper': 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8070614/',
    'source-prp': 'https://pubmed.ncbi.nlm.nih.gov/31038979/',
    'source-steroid': 'https://pubmed.ncbi.nlm.nih.gov/19793213/',
    'source-shock': 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8634001/',
    'source-ultra': 'https://doi.org/10.1186/s12891-026-09703-2',
    'source-open': 'https://www.cochrane.org/evidence/CD013034_surgery-patella-tendinopathy-jumpers-knee',
  };
  for (const [id, url] of Object.entries(keySources)) expect(byId.get(id)?.url, id).toBe(url);
  const sourceList = page.locator('#evidence details.pt-source-details');
  await expect(sourceList.locator('summary')).toHaveText(`Show all ${references.length} sources`);
  await expect(page.locator('#source-prp')).toBeHidden();
  const prp = page.locator('#procedures details').filter({ has: page.locator('summary', { hasText: /platelet-rich plasma/i }) });
  await prp.locator('summary').click();
  await prp.locator('a[href="#source-prp"]').click();
  await expect(page).toHaveURL(url => url.hash === '#source-prp');
  await expect(sourceList).toHaveAttribute('open', '');
  await expect(page.locator('#source-prp')).toBeInViewport();
});

test('the planner link serves an actual PDF and identifies its file type to readers', async ({ page, request }) => {
  await page.goto(guide);
  const link = page.locator('#visit').getByRole('link', { name: /planner.*PDF/i });
  await expect(link).toBeVisible();
  const url = await link.evaluate(element => element.href);
  expect(new URL(url).pathname).toBe(planner);
  const response = await request.get(url);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('application/pdf');
  const bytes = await response.body();
  expect(bytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  expect(bytes.subarray(-80).toString('ascii')).toContain('%%EOF');
});

test.describe('mobile with JavaScript disabled', () => {
  test.use({ viewport: { width: 375, height: 812 }, javaScriptEnabled: false });
  test('guide navigation, safety information, procedure disclosures and planner remain usable', async ({ page }) => {
    await page.goto(guide);
    await expect(page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Exercise Library' })).toBeVisible();
    const contents = page.getByRole('navigation', { name: 'In this guide' });
    await contents.getByRole('link', { name: /diagnosis/i }).click();
    await expect(page.getByRole('heading', { name: /urgent care/i })).toBeVisible();
    await page.locator('main').getByRole('link', { name: /compare procedures/i }).click();
    await expect(page).toHaveURL(url => url.hash === '#procedures');
    for (const name of procedureNames) {
      const details = page.locator('#procedures details').filter({ has: page.locator('summary', { hasText: name }) });
      const summary = details.locator('summary');
      const citation = details.locator('a[href^="#source-"]').first();
      if (await citation.isVisible()) await summary.click();
      await expect(citation).toBeHidden();
      await summary.focus();
      await page.keyboard.press('Enter');
      await expect(citation).toBeVisible();
      await page.keyboard.press('Enter');
      await expect(citation).toBeHidden();
    }
    await expect(page.locator('.pt-rail').getByRole('link', { name: /guided exercises/i })).toBeVisible();
    await contents.getByRole('link', { name: /visit planner/i }).click();
    const visit = page.locator('#visit');
    await expect(visit.getByRole('link', { name: /planner.*PDF/i })).toBeInViewport();
    await expect(visit.getByRole('link', { name: /call 310-319-1234/i })).toHaveAttribute('href', 'tel:+13103191234');
    await expect(page.getByRole('contentinfo')).toContainText(/independent professional website/i);
    await expect(page.getByRole('contentinfo')).toContainText(/general educat/i);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await visit.getByRole('link', { name: /scheduling and locations/i }).click();
    await expect(page).toHaveURL(url => url.pathname === '/locations/' && url.hash === '#scheduling');
    await expect(page.locator('#scheduling')).toBeVisible();
  });
});
