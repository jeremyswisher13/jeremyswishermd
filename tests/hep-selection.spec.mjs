import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 375, height: 812 }, reducedMotion: 'reduce' });
test.beforeEach(async ({ context, baseURL }) => {
  const origin = new URL(baseURL).origin;
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
});

async function select(page, slug, indexes) {
  await page.goto('/' + slug + '/');
  await page.locator('[data-hep-launch-start]').click();
  const modal = page.getByRole('dialog');
  const options = modal.locator('.hep-session-plan input');
  for (const i of indexes) await options.nth(i).check();
  await modal.getByRole('button', { name: 'Begin ' + indexes.length + (indexes.length > 1 ? ' exercises' : ' exercise'), exact: true }).click();
  await expect(modal.locator('progress')).toHaveAttribute('max', String(indexes.length));
  return modal;
}

test('heel plan counts only selected exercises through back, pause, saving, reload and optional printing', async ({ page }) => {
  const modal = await select(page, 'plantar-fasciitis-exercises', [0, 2, 3]);
  const name = modal.locator('[data-hep-exercise-title]');
  await expect(name).toHaveText('Seated plantar-fascia stretch');
  await modal.locator('[data-hep-done]').click();
  await expect(name).toHaveText('Bent-knee calf stretch');
  await modal.locator('[data-hep-back]').click();
  await expect(name).toHaveText('Seated plantar-fascia stretch');
  await modal.locator('[data-hep-done]').click();
  await modal.locator('[data-hep-close]').click();
  await expect(page.locator('.hep-session-panel')).toContainText('Exercise 2 of 3');
  await page.locator('.hep-session-panel [data-hep-resume]').click();
  await modal.locator('[data-hep-skip]').click();
  await expect(name).toHaveText('Slow supported heel raise');
  await modal.locator('[data-hep-done]').click();
  await expect(modal.locator('.hep-session-entry-summary')).toHaveText('2 done · 1 skipped');
  await modal.locator('[data-hep-save]').click();
  await expect(modal.locator('[data-hep-saved]')).toBeVisible();
  await page.reload();
  await page.locator('.hep-session-panel [data-hep-log]').click();
  const entry = page.locator('[data-hep-entry]');
  await entry.locator('summary').click();
  await expect(entry).toContainText('Done: Seated plantar-fascia stretch, Slow supported heel raise');
  await expect(entry).toContainText('Skipped: Bent-knee calf stretch');
  await expect(entry).not.toContainText('Straight-knee calf stretch');
  await page.evaluate(() => { window.print = () => {}; });
  for (const showNames of [false, true]) {
    await page.locator('[data-hep-preview-summary]').click();
    await page.locator('[data-hep-print-names]').setChecked(showNames);
    await page.locator('[data-hep-print-summary]').click();
    const row = page.locator('.hep-summary-printout tbody tr');
    if (showNames) await expect(row).toContainText('Skipped: Bent-knee calf stretch');
    else await expect(row).not.toContainText('Bent-knee calf stretch');
    await expect(row).not.toContainText('Straight-knee calf stretch');
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  }
});

test('a single selected strength exercise keeps its original set and weight slots', async ({ page }) => {
  const modal = await select(page, 'knee-osteoarthritis-exercises', [2]);
  await expect(modal.locator('[data-hep-exercise-title]')).toHaveText('Bridge');
  await expect(modal.locator('[data-hep-back]')).toBeDisabled();
  await modal.locator('[data-hep-settings]').click();
  await modal.locator('[data-hep-record-load]').check();
  await modal.locator('[data-hep-load]').fill('Test band');
  await modal.locator('[data-hep-set-count="1"]').click();
  await modal.locator('[data-hep-done]').click();
  await expect(modal.locator('.hep-session-entry-summary')).toHaveText('1 done · 0 skipped');
  await modal.locator('[data-hep-save]').click();
  await modal.locator('[data-hep-log]').click();
  const entry = page.locator('[data-hep-entry]');
  await entry.locator('summary').click();
  await expect(entry).toContainText('Bridge 1');
  await expect(entry).toContainText('Test band');
  await expect(entry.locator('.hep-workout-record-exercise h4')).toHaveText(['Bridge']);
});

test('impact shortcut cannot add unselected strength exercises to the meniscus session', async ({ page }) => {
  const modal = await select(page, 'advanced-meniscus-rehabilitation-exercises', [1, 4]);
  await modal.locator('[data-hep-strength-start]').click();
  await expect(modal.locator('[data-hep-exercise-title]')).toHaveText('Single-leg knee extension');
  await modal.locator('[data-hep-done]').click();
  await modal.locator('[data-hep-return-unmarked]').click();
  await expect(modal.locator('[data-hep-exercise-title]')).toHaveText('Jump and controlled-landing progression');
  await modal.locator('[data-hep-skip]').click();
  await expect(modal.locator('.hep-session-entry-summary')).toHaveText('1 done · 1 skipped');
});

test('the phone shortcut reaches the exercise choices and hides irrelevant weight tracking', async ({ page }) => {
  await page.goto('/plantar-fasciitis-exercises/');
  await page.locator('[data-hep-launch-start]').click();
  const modal = page.getByRole('dialog');
  await modal.getByRole('button', { name: 'Choose exercises' }).click();
  await expect(modal.getByRole('heading', { name: 'Available exercises' })).toBeFocused();
  await modal.getByRole('checkbox', { name: 'Seated plantar-fascia stretch' }).check();
  await expect(modal.locator('[data-hep-choose]')).toBeHidden();
  await modal.getByRole('button', { name: 'Begin 1 exercise' }).click();
  await expect(modal.locator('[data-hep-settings]')).toHaveCount(0);
  await expect(modal.locator('[data-hep-done]')).toHaveText('Done & finish');
});

test('a hold alternative is distinct from the movement and a changed dose keeps its label on resume', async ({ page }) => {
  const modal = await select(page, 'tibialis-posterior-tendinopathy-exercises', [0]);
  const selectDose = modal.locator('[data-hep-dose-option]');
  await selectDose.selectOption({ label: 'Easier timed holds' });
  await expect(modal.locator('[data-hep-set-count]')).toHaveCount(0);
  await expect(modal.locator('[data-hep-timer-preset]')).toHaveText(['Hold 20 sec']);
  await selectDose.selectOption('harder');
  await expect(modal.locator('[data-hep-timer-preset]')).toHaveText(['Return 4 sec']);
  await modal.locator('[data-hep-close]').click();
  await page.locator('.hep-session-panel [data-hep-resume]').click();
  await expect(modal.getByRole('heading', { name: 'How to do the starting exercise' })).toBeVisible();
  await selectDose.selectOption('starting');
  await expect(modal.getByRole('heading', { name: 'How to do it' })).toBeVisible();
});
