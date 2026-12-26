import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { programShortcutKey, progressStorageKey } from '../hep-session.js';

const programs = JSON.parse(readFileSync(new URL('../scripts/hep-programs.json', import.meta.url), 'utf8'));
const [knee, advanced, third] = programs;
const library = '/home-exercise-programs/';
const trigger = page => page.locator('.landing-hero [data-open-saved]');
const links = page => page.locator('#saved-list a');
const saveProgram = page => page.getByRole('button', { name: 'Save My Program', exact: true });
const removeShortcut = page => page.getByRole('button', { name: 'Remove shortcut', exact: true });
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
  expect(await page.evaluate(() => window.readKeys.filter(key => key.includes('swishermd:hep-')))).toEqual([]);
  await trigger(page).focus();
  await page.keyboard.press('Enter');
  const panel = page.getByRole('dialog', { name: 'My saved programs' });
  await expect(panel.getByRole('status')).toContainText('No saved sessions');
  await expect(panel.getByRole('status')).toContainText('Save My Program');
  await expect(links(page)).toHaveCount(0);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
  await page.keyboard.press('Escape');
  await expect(trigger(page)).toBeFocused();
  await expect(page.locator('input[data-program-search]')).toHaveValue('elbow');
  await expect(page.locator('#saved-status')).toBeEmpty();
});

test('save from a scanned guide before the first session, reopen from the library and remove', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/' + knee.slug + '/');
  await page.evaluate(() => document.fonts.ready);
  await expect(saveProgram(page)).toBeInViewport({ ratio: 1 });
  await expect(saveProgram(page)).toHaveAccessibleDescription('This browser only');
  await expect(page.locator('[data-hep-launch-start]')).toBeInViewport({ ratio: 1 });
  expect((await saveProgram(page).boundingBox()).height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
  const requests = [];
  page.on('request', request => requests.push(request.url()));
  await saveProgram(page).press('Enter');
  await expect(removeShortcut(page)).toBeFocused();
  await expect(page.locator('#hep-save-status')).toContainText('My saved programs');
  await expect(page).toHaveURL('/' + knee.slug + '/');
  expect(requests).toEqual([]);
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual({ [programShortcutKey(knee.slug)]: expect.stringMatching(/^\d+$/) });
  await page.reload();
  await expect(removeShortcut(page)).toBeVisible();
  await expect(page.locator('[data-hep-storage]')).not.toBeChecked();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('[data-hep-save-program]')).toBeHidden();
  await expect(page.locator('#hep-save-status')).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await page.locator('.hep-guide-tools a[href="../home-exercise-programs/"]').click();
  await trigger(page).click();
  await expect(links(page)).toHaveCount(1);
  await expect(links(page)).toHaveAttribute('href', '../' + knee.slug + '/');
  await links(page).click();
  await expect(removeShortcut(page)).toBeInViewport({ ratio: 1 });
  await removeShortcut(page).click();
  await expect(saveProgram(page)).toBeVisible();
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  await page.goto(library);
  await trigger(page).click();
  await expect(page.locator('#saved-status')).toContainText('No saved sessions');
});

test('shortcuts and progress sort together once per guide, and can be cleared separately', async ({ page }) => {
  await page.goto(library);
  const progress = JSON.stringify(entry(knee, 600));
  await page.evaluate(data => Object.assign(localStorage, data), {
    [progressStorageKey(knee.slug)]: progress, [programShortcutKey(knee.slug)]: '100',
    [programShortcutKey(advanced.slug)]: '500', [progressStorageKey(third.slug)]: JSON.stringify(entry(third, 300)),
    [programShortcutKey(programs[3].slug)]: 'private-bogus', [programShortcutKey(programs[4].slug)]: '-1',
    [programShortcutKey('unknown-guide')]: '999', unrelated: 'keep',
  });
  await trigger(page).click();
  expect(await links(page).evaluateAll(items => items.map(item => item.getAttribute('href'))))
    .toEqual(['../' + knee.slug + '/', '../' + advanced.slug + '/', '../' + third.slug + '/#guided-session']);
  await expect(page.locator('#saved-programs')).not.toContainText('private-');
  await links(page).first().click();
  await removeShortcut(page).click();
  expect(await page.evaluate(key => localStorage.getItem(key), progressStorageKey(knee.slug))).toBe(progress);
  await page.goto(library);
  await trigger(page).click();
  await expect(links(page).first()).toHaveAttribute('href', '../' + knee.slug + '/#guided-session');
  await links(page).first().click();
  await saveProgram(page).click();
  await page.locator('#guided-session [data-hep-log]').click();
  await page.locator('[data-hep-clear]').click();
  await page.locator('[data-hep-confirm-clear]').click();
  await page.reload();
  await expect(removeShortcut(page)).toBeVisible();
  expect(await page.evaluate(key => [localStorage.getItem(key), localStorage.unrelated], progressStorageKey(knee.slug))).toEqual([null, 'keep']);
});

test('shortcut state follows other tabs, including a site data clear', async ({ page, context }) => {
  const peer = await context.newPage();
  await page.goto('/' + knee.slug + '/');
  await peer.goto('/' + knee.slug + '/');
  await saveProgram(page).click();
  await expect(removeShortcut(peer)).toBeVisible();
  await removeShortcut(peer).click();
  await expect(saveProgram(page)).toBeVisible();
  await saveProgram(page).click();
  await peer.goto(library);
  await trigger(peer).click();
  await expect(links(peer)).toHaveCount(1);
  await removeShortcut(page).click();
  await expect(peer.locator('#saved-programs')).toBeHidden();
  await saveProgram(page).click();
  await peer.evaluate(() => localStorage.clear());
  await expect(saveProgram(page)).toBeVisible();
  await expect(page.locator('#hep-save-status')).toBeEmpty();
});

test('all guides show an accessible shortcut before starting, with no visit history', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const program of programs) {
    await page.goto('/' + program.slug + '/');
    await expect(saveProgram(page)).toBeInViewport({ ratio: 1 });
  }
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
  await saveProgram(page).click();
  expect((await new AxeBuilder({ page }).include('.hep-guide-tools').analyze()).violations).toEqual([]);
  await page.locator('html').evaluate(el => { el.style.fontSize = '200%'; });
  expect(await page.locator('.hep-guide-tools').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

test('blocked storage, write failures and missing script preserve the written guide', async ({ page }) => {
  await page.addInitScript(() => {
    if (location.hash === '#blocked') Object.defineProperty(window, 'localStorage', { get() { throw new Error('denied'); } });
    else Storage.prototype.setItem = () => { throw new Error('quota exceeded'); };
  });
  await page.goto('/' + knee.slug + '/#blocked');
  await expect(saveProgram(page)).toBeDisabled();
  await expect(page.locator('#hep-save-status')).toContainText('unavailable');
  await expect(page.locator('#guided-session [data-hep-start]')).toBeVisible();
  await page.goto('/' + advanced.slug + '/');
  await saveProgram(page).click();
  await expect(page.locator('#hep-save-status')).toContainText('Could not save');
  await expect(saveProgram(page)).toBeEnabled();
  await page.route('**/hep-session.js*', route => route.abort());
  await page.reload();
  await expect(page.locator('[data-hep-save-program]')).toBeHidden();
  await expect(page.locator('#program')).toBeVisible();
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
