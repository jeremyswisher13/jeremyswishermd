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

test('first finish keeps a draft private until it is explicitly saved or discarded', async ({ page }) => {
  const warnsBeforeLeaving = () => page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
  const view = player(page);
  await finish(page);
  await edit(page);
  expect(await warnsBeforeLeaving()).toBe(true);
  await view.getByRole('button', { name: 'Finish without saving' }).click();
  await expect(view.getByRole('heading', { name: 'Discard this session?' })).toBeFocused();
  expect(await read(page)).toBeNull();
  await view.getByRole('button', { name: 'Keep editing' }).click();
  await expect(view.locator('#hep-session-notes')).toHaveValue('Evening walk');
  await expect(view.locator('#hep-session-date')).toHaveValue('2026-10-03');
  await expect(view.locator('#hep-session-goal')).toHaveValue('Walk to the park');
  await page.keyboard.press('Escape');
  await expect(panel(page)).toContainText('unsaved changes');
  await panel(page).locator('[data-hep-resume]').click();
  expect(await read(page)).toBeNull();
  await view.getByRole('button', { name: 'Save session' }).click();
  expect((await read(page)).records).toEqual([expect.objectContaining({
    notes: 'Evening walk', date: '2026-10-03', goal: 'Walk to the park',
  })]);
  expect(await warnsBeforeLeaving()).toBe(false);
  await view.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(view).toBeHidden();
});

test('resume detects a cleared log even before a suspended tab receives storage events', async ({ page }) => {
  await finish(page);
  await edit(page);
  await player(page).locator('[data-hep-save]').click();
  await player(page).locator('[data-hep-close]').click();
  await expect(panel(page).locator('[data-hep-resume]')).toBeVisible();
  // Same-window changes do not dispatch a storage event to this page.
  await page.evaluate(key => {
    localStorage.removeItem(key);
    localStorage.setItem(key + ':clear', 'delayed-clear');
  }, key);
  await panel(page).locator('[data-hep-resume]').click();
  await expect(player(page).locator('[data-hep-save]')).toBeVisible();
  await expect(player(page).locator('#hep-session-goal')).toHaveValue('');
  await expect(player(page).locator('#hep-session-notes')).toHaveValue('Evening walk');
  await player(page).locator('[data-hep-finish]').click();
  await player(page).locator('[data-hep-confirm-discard]').click();
  await panel(page).locator('[data-hep-log]').click();
  await expect(page.locator('[data-hep-storage]')).not.toBeChecked();
  await expect(panel(page).locator('[data-hep-entry]')).toHaveCount(0);
  expect(await read(page)).toBeNull();
});

for (const clearInPeer of [false, true]) {
  test(`clearing in ${clearInPeer ? 'another' : 'this'} tab keeps the paused session out of a re-enabled log`, async ({ page, context }) => {
    const view = player(page);
    await panel(page).locator('[data-hep-start]').click();
    await view.locator('[data-hep-begin]').click();
    await view.locator('[data-hep-settings]').click();
    await view.locator('[data-hep-record-load]').check();
    await view.locator('[data-hep-set-count="2"]').click();
    await view.locator('[data-hep-load]').fill('5 lb');
    for (let n = 0; n < 5; n++) await view.locator('[data-hep-done]').click();
    await edit(page);
    await view.locator('[data-hep-save]').click();
    const [original] = (await read(page)).records;
    await view.locator('[data-hep-close]').click();
    await panel(page).locator('[data-hep-log]').click();
    const clearing = clearInPeer ? await context.newPage() : page;
    if (clearInPeer) {
      await clearing.goto('/' + slug + '/');
      await panel(clearing).locator('[data-hep-log]').click();
    }
    await clearing.locator('[data-hep-clear]').click();
    await clearing.locator('[data-hep-confirm-clear]').click();
    await expect(page.locator('[data-hep-entry]')).toHaveCount(0);
    await page.locator('[data-hep-storage]').check();
    await panel(page).locator('[data-hep-resume]').click();
    await expect(view.locator('[data-hep-save]')).toBeVisible();
    await expect(view.locator('#hep-session-goal')).toHaveValue('');
    await expect(view.locator('#hep-session-notes')).toHaveValue('Evening walk');
    await view.locator('[data-hep-back]').click();
    await view.locator('[data-hep-skip]').click();
    await expect(view.locator('[data-hep-save]')).toBeVisible();
    expect(await read(page)).toMatchObject({ goal: '', records: [] });
    await view.locator('[data-hep-save]').click();
    const restored = await read(page);
    expect(restored.records).toHaveLength(1);
    expect(restored.records[0].id).not.toBe(original.id);
    expect(restored.records[0]).toMatchObject({
      notes: 'Evening walk', completed: 4, skipped: 1, goal: '', setCounts: original.setCounts,
    });
    expect(restored.records[0].workout[0].sets[0].resistance).toBe('5 lb');
    await view.locator('[data-hep-finish-done]').click();
    await finish(page);
    await expect(view.locator('[data-hep-saved]')).toBeVisible();
    expect((await read(page)).records).toHaveLength(2);
  });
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
  await expect(peer.locator('[data-hep-preview-summary]')).toBeDisabled();
  await peer.locator('[data-hep-storage]').check();
  expect(await read(peer)).toEqual(original);
  await expect(panel(peer).locator('[data-hep-entry]')).toContainText('Evening walk');
  await peer.evaluate(() => { window.print = () => { window.printed = document.querySelector('.hep-summary-printout').textContent; }; });
  await peer.locator('[data-hep-preview-summary]').click();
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

for (const responseFirst of [false, true]) {
  test(`re-enabling the ${responseFirst ? 'response' : 'note'} tab first preserves both offline edits`, async ({ page, context }) => {
    await finish(page);
    await player(page).locator('[data-hep-save]').click();
    const [original] = (await read(page)).records;
    const peer = await context.newPage();
    await peer.goto('/' + slug + '/');
    await panel(peer).locator('[data-hep-log]').click();
    await peer.locator('[data-hep-storage]').uncheck();
    await expect(player(page).locator('[data-hep-saved]')).toContainText('for this visit');
    await peer.locator('[data-hep-next-response]').selectOption('baseline');
    await edit(page);
    await player(page).locator('[data-hep-update-entry]').click();
    await player(page).locator('[data-hep-close]').click();
    await panel(page).locator('[data-hep-log]').click();
    expect(await read(page)).toBeNull();
    const [first, second] = responseFirst ? [peer, page] : [page, peer];
    await first.locator('[data-hep-storage]').check();
    await second.locator('[data-hep-storage]').check();
    const saved = await read(page);
    expect(saved.goal).toBe('Walk to the park');
    expect(saved.records).toEqual([expect.objectContaining({
      id: original.id, response: 'baseline', date: '2026-10-03', notes: 'Evening walk', goal: 'Walk to the park',
    })]);
    for (const tab of [page, peer]) {
      await expect(panel(tab).locator('[data-hep-entry]')).toContainText('Evening walk');
      await expect(panel(tab).locator('[data-hep-next-response]')).toHaveValue('baseline');
    }
  });
}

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
