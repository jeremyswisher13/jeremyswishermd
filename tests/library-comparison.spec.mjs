import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const programs = JSON.parse(readFileSync(new URL('../scripts/hep-programs.json', import.meta.url)));
const library = '/home-exercise-programs/';
const toggle = 'label[for="show-plan-details"]';

test.beforeEach(async ({ context, page, baseURL }) => {
  const origin = new URL(baseURL).origin;
  await context.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('video cues are visible only on guides with a player in both library views', async ({ page }) => {
  await page.goto(library);
  const expected = programs.filter(p => p.video).map(p => p.slug).sort();
  for (const width of [320, 1280]) {
    await page.setViewportSize({width, height: 810});
    for (const compare of [false, true]) {
      if (await page.locator('#show-plan-details').isChecked() !== compare) await page.locator(toggle).click();
      const visible = page.locator('#program-grid .program-video-cue:visible');
      await expect(visible).toHaveCount(expected.length);
      const slugs = await visible.evaluateAll(cues => cues.map(cue => cue.closest('a').pathname.split('/')[1]));
      expect(slugs.sort()).toEqual(expected);
    }
  }
});

test('comparison keeps guide order and all equipment and schedules synchronized', async ({ page }) => {
  await page.goto(library);
  await expect(page.locator('.plan-overview:visible')).toHaveCount(0);
  const control = page.getByRole('switch', { name: /Compare plans/ });
  await control.focus();
  await page.keyboard.press('Space');
  await expect(control).toBeChecked();
  await expect(page.locator('.plan-overview:visible')).toHaveCount(programs.length);
  const rendered = await page.locator('#program-grid .program-card').evaluateAll(cards => cards.map(card => ({
    slug: card.pathname.split('/')[1],
    label: card.querySelector('.program-card-label').textContent,
    fields: [...card.querySelectorAll('dd')].map(dd => dd.innerText)
  })));
  for (const { slug, label, fields } of rendered) {
    const guide = programs.find(p => p.slug === slug);
    expect(fields[0]).toBeTruthy();
    expect(fields.slice(1)).toEqual([guide.frequency, guide.equipment]);
    expect(label).toMatch(/Start here|Advanced rehab|After foundation rehab|Assessment first|Includes early rehab/);
  }
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.plan-overview:visible')).toHaveCount(0);
  await expect(page.locator(toggle)).toBeHidden();
});

for (const width of [320, 1280]) {
  test('comparison follows search and preserves the first match at ' + width, async ({ page }) => {
    await page.setViewportSize({width, height: 810});
    await page.goto(library);
    const search = page.getByRole('searchbox');
    await search.fill('knee arthritis');
    await page.locator(toggle).click();
    const visible = page.locator('.plan-overview:visible');
    await expect(visible).toHaveCount(2);
    await expect(visible.first()).toContainText('supported exercises');
    await expect(visible.last()).toContainText('beginner plan');
    const [left, right] = await visible.evaluateAll(fields => fields.map(f => f.getBoundingClientRect().toJSON()));
    if (width > 1100) {
      expect(left.right).toBeLessThan(right.left);
      expect(left.top).toEqual(right.top);
    } else expect(left.bottom).toBeLessThan(right.top);
    expect((await new AxeBuilder({page}).include('#programs').analyze()).violations).toEqual([]);
    await search.fill('lateral ankle sprain return to sport');
    await search.press('Enter');
    await expect(page.locator('#program-grid a:focus')).toHaveAttribute('href','../ankle-sprain-return-to-sport-exercises/');
    await search.fill('postoperative ankle sprain');
    await expect(visible).toHaveCount(0);
    await expect(page.locator(toggle)).toBeHidden();
    await search.fill('insertional achilles');
    await expect(visible).toHaveCount(1);
    await expect(visible).toContainText('heel attachment');
    await page.locator(toggle).click();
    await expect(visible).toHaveCount(0);
    await expect(search).toHaveValue('insertional achilles');
  });
}

test.describe('no scripts', () => {
  test.use({ javaScriptEnabled: false, viewport: {width: 320, height: 760} });
  test('all plans can be compared without scripts', async ({ page }) => {
    await page.goto(library);
    await page.locator(toggle).click();
    await expect(page.locator('.plan-overview:visible')).toHaveCount(33);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await page.locator('#program-grid a').first().click();
    await expect(page).toHaveURL(/\/knee-osteoarthritis-exercises\/$/);
  });
});
