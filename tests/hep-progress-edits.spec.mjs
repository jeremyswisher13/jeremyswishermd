import { expect, test } from '@playwright/test';

const slug = 'knee-osteoarthritis-exercises';
const key = 'swishermd:hep-progress:v1:' + slug;
const read = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
const player = page => page.locator('[data-hep-focus]');
const panel = page => page.locator('.hep-session-panel');
const details = page => player(page).locator('.hep-session-log-details summary');

test.use({ reducedMotion: 'reduce' });
test.beforeEach(async ({ context, baseURL, page }) => {
  const origin = new URL(baseURL).origin;
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.goto('/' + slug + '/');
});

async function finish(page) {
  await panel(page).locator('[data-hep-start]').click();
  await player(page).locator('[data-hep-begin]').click();
  for (let n = 0; n < 5; n++) await player(page).locator('[data-hep-done]').click();
}

async function edit(page) {
  await details(page).click();
  await page.locator('#hep-session-date').fill('2026-10-03');
  await page.locator('#hep-session-notes').fill('Evening walk');
  await page.locator('#hep-session-goal').fill('Walk to the park');
}

for (const { auto, exit } of [
  { auto: false, exit: 'finish-done' },
  { auto: true, exit: 'log' },
]) {
  test(`${exit} applies pending edits to the same ${auto ? 'automatic' : 'manually saved'} entry`, async ({ page }) => {
    if (auto) {
      await panel(page).locator('[data-hep-log]').click();
      await page.locator('[data-hep-storage]').check();
    }
    await finish(page);
    if (!auto) await player(page).locator('[data-hep-save]').click();
    const [original] = (await read(page)).records;
    await edit(page);
    await expect(player(page).locator('[data-hep-saved]')).toContainText('Unsaved changes');
    expect((await read(page)).records).toEqual([original]);
    await details(page).click();
    await player(page).locator(`[data-hep-${exit}]`).click();
    await expect(player(page)).toBeHidden();
    const saved = await read(page);
    expect(saved.goal).toBe('Walk to the park');
    expect(saved.records).toEqual([expect.objectContaining({
      id: original.id, createdAt: original.createdAt, date: '2026-10-03', notes: 'Evening walk', goal: saved.goal,
    })]);
    if (!auto) await panel(page).locator('[data-hep-log]').click();
    await expect(panel(page).locator('[data-hep-entry]')).toContainText('Evening walk');
  });
}

test('updates compare against the last saved version, including a later goal removal and date-only edit', async ({ page }) => {
  await finish(page);
  await player(page).locator('[data-hep-save]').click();
  await details(page).click();
  await page.locator('#hep-session-goal').fill('Walk to the park');
  await player(page).locator('[data-hep-update-entry]').click();
  expect((await read(page)).goal).toBe('Walk to the park');
  await page.locator('#hep-session-goal').fill('');
  await player(page).locator('[data-hep-update-entry]').click();
  expect((await read(page)).goal).toBe('');
  await page.locator('#hep-session-date').fill('2026-10-02');
  await player(page).locator('[data-hep-finish-done]').click();
  expect((await read(page)).records).toEqual([expect.objectContaining({ goal: '', date: '2026-10-02' })]);
});

test('invalid edits stay available for correction on either exit, pause, and Previous exercise', async ({ page }) => {
  await finish(page);
  await player(page).locator('[data-hep-save]').click();
  await edit(page);
  await page.locator('#hep-session-date').fill('');
  for (const exit of ['finish-done', 'log']) {
    await details(page).click();
    await player(page).locator(`[data-hep-${exit}]`).click();
    await expect(page.locator('#hep-session-date')).toBeFocused();
    await expect(page.locator('[data-hep-status]')).toContainText('Check the session date');
  }
  await player(page).locator('[data-hep-close]').click();
  await expect(panel(page)).toContainText('unsaved changes');
  await panel(page).locator('[data-hep-resume]').click();
  await player(page).locator('[data-hep-back]').click();
  await player(page).locator('[data-hep-skip]').click();
  expect((await read(page)).records[0]).toMatchObject({ notes: '', goal: '', skipped: 1 });
  await details(page).click();
  await expect(page.locator('#hep-session-date')).toHaveValue('');
  await expect(page.locator('#hep-session-notes')).toHaveValue('Evening walk');
  await expect(page.locator('#hep-session-goal')).toHaveValue('Walk to the park');
  await page.locator('#hep-session-date').fill('2026-10-04');
  await player(page).locator('[data-hep-log]').click();
  expect((await read(page)).records[0]).toMatchObject({ date: '2026-10-04', notes: 'Evening walk', goal: 'Walk to the park', skipped: 1 });
});

test('a pending note survives browser Back and Escape, with a warning only until the edit is applied', async ({ page, context }) => {
  const warnsBeforeLeaving = () => page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
  await page.locator('[data-hep-launch-start]').click();
  await player(page).locator('[data-hep-begin]').click();
  for (let n = 0; n < 5; n++) await player(page).locator('[data-hep-done]').click();
  await player(page).locator('[data-hep-save]').click();
  expect(await warnsBeforeLeaving()).toBe(false);
  await details(page).click();
  await page.locator('#hep-session-notes').fill('Second walk');
  await page.goBack();
  await expect(panel(page)).toContainText('unsaved changes');
  expect(await warnsBeforeLeaving()).toBe(true);
  await panel(page).locator('[data-hep-resume]').click();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toContainText('unsaved changes');
  expect((await read(page)).records[0].notes).toBe('');
  const peer = await context.newPage();
  await peer.goto('/' + slug + '/');
  await panel(peer).locator('[data-hep-log]').click();
  await peer.locator('[data-hep-next-response]').selectOption('baseline');
  await expect(page.locator('[data-hep-status]')).toContainText('updated from another tab');
  await panel(page).locator('[data-hep-resume]').click();
  await player(page).locator('[data-hep-log]').click();
  expect((await read(page)).records[0]).toMatchObject({ notes: 'Second walk', response: 'baseline' });
  expect(await warnsBeforeLeaving()).toBe(false);
});

test('a previously open log stays private until opt-in, then refreshes the goal, entries and printable summary', async ({ page, context }) => {
  const peer = await context.newPage();
  await peer.goto('/' + slug + '/');
  await panel(peer).locator('[data-hep-log]').click();
  await finish(page);
  await edit(page);
  await player(page).locator('[data-hep-save]').click();
  const original = await read(page);
  await expect(peer.locator('[data-hep-clear]')).toBeEnabled();
  await expect(peer.locator('[data-hep-storage]')).not.toBeChecked();
  await expect(panel(peer)).not.toContainText('Evening walk');
  await expect(peer.locator('[data-hep-print-summary]')).toBeDisabled();
  await peer.locator('[data-hep-storage]').check();
  expect(await read(peer)).toEqual(original);
  await expect(panel(peer).locator('[data-hep-entry]')).toContainText('Evening walk');
  await peer.evaluate(() => { window.print = () => { window.printed = document.querySelector('.hep-summary-printout').textContent; }; });
  await peer.locator('[data-hep-print-summary]').click();
  expect(await peer.evaluate(() => window.printed)).toContain('Current activity goal: Walk to the park');
  await peer.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await peer.locator('[data-hep-clear]').click();
  await peer.locator('[data-hep-confirm-clear]').click();
  await expect(player(page).locator('[data-hep-save]')).toBeVisible();
  expect(await read(page)).toBeNull();
});

test('a new entry inherits the saved goal when a previously open tab opts in by saving a session', async ({ page, context }) => {
  const peer = await context.newPage();
  await peer.goto('/' + slug + '/');
  await finish(peer);
  await finish(page);
  await edit(page);
  await player(page).locator('[data-hep-save]').click();
  await player(peer).locator('[data-hep-save]').click();
  const stored = await read(peer);
  expect(stored.goal).toBe('Walk to the park');
  expect(stored.records.map(item => item.goal)).toEqual([stored.goal, stored.goal]);
  await details(peer).click();
  await peer.locator('#hep-session-goal').fill('');
  await player(peer).locator('[data-hep-finish-done]').click();
  expect((await read(peer)).goal).toBe('');
  expect((await read(peer)).records.map(item => item.goal)).toEqual(['', stored.goal]);
});

test('turning off saving in another tab keeps edits in the visit only', async ({ page, context }) => {
  await finish(page);
  await player(page).locator('[data-hep-save]').click();
  await edit(page);
  const peer = await context.newPage();
  await peer.goto('/' + slug + '/');
  await panel(peer).locator('[data-hep-log]').click();
  await peer.locator('[data-hep-storage]').uncheck();
  await expect(player(page).locator('[data-hep-saved]')).toContainText('for this visit');
  await player(page).locator('[data-hep-log]').click();
  await expect(panel(page).locator('[data-hep-entry]')).toContainText('Evening walk');
  await expect(page.locator('[data-hep-storage]')).not.toBeChecked();
  expect(await read(page)).toBeNull();
});

test('a failed update warns before leaving and keeps the edited entry in memory', async ({ page }) => {
  await finish(page);
  await player(page).locator('[data-hep-save]').click();
  const original = await read(page);
  await edit(page);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Storage full', 'QuotaExceededError'); };
  });
  await player(page).locator('[data-hep-finish-done]').click();
  await expect(page.locator('[data-hep-status]')).toContainText('Progress could not be saved');
  await expect(player(page).locator('[data-hep-saved]')).toContainText('for this visit');
  await player(page).locator('[data-hep-log]').click();
  await expect(panel(page).locator('[data-hep-entry]')).toContainText('Evening walk');
  await expect(page.locator('[data-hep-storage]')).toBeDisabled();
  expect(await read(page)).toEqual(original);
});
