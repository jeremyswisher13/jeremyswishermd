import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { progressStorageKey } from '../hep-session.js';

const programs = JSON.parse(readFileSync(new URL('../scripts/hep-programs.json', import.meta.url), 'utf8'));
const [knee, advanced, third] = programs;
const library = '/home-exercise-programs/';
const trigger = page => page.locator('.landing-hero [data-open-saved]');
const links = page => page.locator('#saved-list a');
function entry(program, time) {
  return {
    version: 1, slug: program.slug, goal: 'private-goal', records: [{
      id: 'rec1', date: '2026-01-01', notes: 'private-note', goal: 'private-goal',
      completed: program.exercises.length, skipped: 0, response: 'not-checked', createdAt: time,
    }],
  };
}

test.use({ reducedMotion: 'reduce' });
test.beforeEach(async ({ context, baseURL }) => {
  await context.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL).origin
    ? route.continue() : route.abort());
});

test('library reads opted-in programs on demand, with keyboard and close support', async ({ page }) => {
  await page.addInitScript(() => {
    window.readKeys = [];
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) { window.readKeys.push(key); return get.call(this, key); };
  });
  await page.goto(library);
  await page.locator('input[data-program-search]').fill('elbow');
  expect(await page.evaluate(() => window.readKeys.filter(key => key.includes('hep-progress')))).toEqual([]);
  await trigger(page).focus();
  await page.keyboard.press('Enter');
  const panel = page.getByRole('dialog', { name: 'My saved programs' });
  await expect(panel.getByRole('status')).toContainText('No saved sessions');
  await expect(links(page)).toHaveCount(0);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
  await page.keyboard.press('Escape');
  await expect(trigger(page)).toBeFocused();
  await expect(page.locator('input[data-program-search]')).toHaveValue('elbow');
  await expect(page.locator('#saved-status')).toBeEmpty();
});

test('last saved program is first, regardless of filters and later check-ins, with no private details', async ({ page }) => {
  const older = entry(knee, 200);
  older.records[0].updatedAt = 800;
  older.records[0].responseUpdatedAt = 800;
  const data = { [progressStorageKey(knee.slug)]: JSON.stringify(older),
    [progressStorageKey(advanced.slug)]: JSON.stringify(entry(advanced, 300)), unrelated: 'keep' };
  await page.goto(library + '#athlete-programs');
  await page.evaluate(data => Object.assign(localStorage, data), data);
  await page.locator('#programs [data-open-saved]').click();
  await expect(links(page)).toHaveCount(2);
  await expect(links(page).first()).toHaveAttribute('href', '../' + advanced.slug + '/#guided-session');
  await expect(links(page).last()).toHaveAttribute('href', '../' + knee.slug + '/#guided-session');
  await expect(page.locator('#saved-programs')).not.toContainText('private-');
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual(data);
  await links(page).first().click();
  await expect(page).toHaveURL('/' + advanced.slug + '/#guided-session');
  await expect(page.locator('#guided-session [data-hep-start]')).toBeInViewport();
  await page.locator('#guided-session [data-hep-log]').click();
  await expect(page.locator('[data-hep-history]')).toContainText('private-note');
  await page.goBack();
  await expect(page.locator('#saved-programs')).toBeHidden();
  await expect(links(page)).toHaveCount(0);
  await expect(page.locator('#hep-athlete-only')).toBeChecked();
});

test('removed, malformed, mismatched, empty and cleared logs never become shortcuts', async ({ page, context }) => {
  const peer = await context.newPage();
  await peer.goto(library);
  const key = progressStorageKey(knee.slug);
  await page.goto(library);
  await page.evaluate(data => Object.assign(localStorage, data), {
    [key]: JSON.stringify(entry(knee, 99)),
    [progressStorageKey(advanced.slug)]: JSON.stringify({ ...entry(advanced, 200), records: [] }),
    [progressStorageKey(third.slug)]: JSON.stringify(entry(advanced, 500)),
    [progressStorageKey(programs[3].slug)]: 'broken',
    [progressStorageKey(programs[4].slug)]: JSON.stringify(entry(programs[4], 700)),
    [progressStorageKey(programs[4].slug) + ':clear']: 'new-clear',
  });
  await trigger(page).click();
  await expect(links(page)).toHaveCount(1);
  await peer.evaluate(key => localStorage.removeItem(key), key);
  await expect(page.locator('#saved-programs')).toBeHidden();
  await expect(links(page)).toHaveCount(0);
  await trigger(page).click();
  await expect(page.locator('#saved-status')).toContainText('No saved sessions');
});

test('all library plans fit narrow screens, with valid links, and disappear for print', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(library);
  const data = Object.fromEntries(programs.map((p, i) => [progressStorageKey(p.slug), JSON.stringify(entry(p, i))]));
  await page.evaluate(data => Object.assign(localStorage, data), data);
  await trigger(page).click();
  await expect(links(page)).toHaveCount(programs.length);
  expect(await links(page).evaluateAll(items => items.map(item => item.getAttribute('href'))))
    .toEqual([...programs].reverse().map(p => '../' + p.slug + '/#guided-session'));
  const violations = (await new AxeBuilder({ page }).include('#saved-programs')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations;
  expect(violations).toEqual([]);
  await page.locator('html').evaluate(el => { el.style.fontSize = '200%'; });
  expect(await page.locator('#saved-programs').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#saved-programs')).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(links(page)).toHaveCount(0);
});

for (const mode of ['no session module', 'storage denied', 'no library module']) {
  test(mode + ' keeps the full library usable', async ({ page }) => {
    if (mode === 'storage denied') await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
    });
    else await page.route(mode === 'no session module' ? '**/hep-session.js*' : '**/saved-programs.js*', route => route.abort());
    await page.goto(library);
    if (mode === 'no library module') await expect(trigger(page)).toBeHidden();
    else {
      await trigger(page).click();
      await expect(page.locator('#saved-status')).toContainText('unavailable');
      await page.keyboard.press('Escape');
    }
    await expect(page.locator('#program-grid .program-card:visible')).toHaveCount(programs.length);
    await page.locator('input[data-program-search]').fill('frozen shoulder');
    await expect(page.locator('#program-grid .program-card:visible')).toHaveCount(1);
  });
}
