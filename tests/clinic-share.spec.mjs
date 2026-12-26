import { readFileSync } from 'node:fs';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const programs = JSON.parse(readFileSync(new URL('../scripts/hep-programs.json', import.meta.url), 'utf8'));
const canonical = program => `https://jeremyswishermd.com/${program.slug}/`;
const vendorSource = readFileSync(new URL('../share-program/vendor/qrcodegen-v1.8.0.js', import.meta.url), 'utf8');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test.use({ reducedMotion: 'reduce', serviceWorkers: 'block' });

async function localOnly(context, baseURL) {
    const origin = new URL(baseURL).origin;
    const externalRequests = [];
    await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) {
            externalRequests.push(url.href);
            return route.abort();
        }
        return route.continue();
    });
    return externalRequests;
}

for (const width of [320, 390, 820, 1280]) {
    test(`exercise library exposes one usable sharing link beside program discovery at ${width}px`, async ({ context, page, baseURL }) => {
        await localOnly(context, baseURL);
        await page.setViewportSize({ width, height: 900 });
        await page.goto('/home-exercise-programs/');
        const share = page.getByRole('link', { name: 'Share a program by link or QR code', exact: true });
        await expect(share).toHaveCount(1);
        await expect(share).toHaveAttribute('href', '../share-program/');
        await page.getByRole('link', { name: 'Find a program', exact: true }).click();
        await expect(share).toBeInViewport();
        // Compare both positions in the same frame, even during a smooth jump.
        const bounds = await share.evaluate(link => {
            const { width, height, bottom } = link.getBoundingClientRect();
            const searchTop = document.getElementById('hep-program-search').getBoundingClientRect().top;
            return { width, height, bottom, searchTop };
        });
        expect(bounds.bottom).toBeLessThanOrEqual(bounds.searchTop);
        expect(bounds.height).toBeGreaterThanOrEqual(44);
        expect(bounds.width).toBeGreaterThanOrEqual(44);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await share.focus();
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(/\/share-program\/$/);
        await expect(page.getByLabel('Home exercise program', { exact: true })).toBeEnabled();
    });
}

test('mobile library sharing link works without JavaScript', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
    try {
        await localOnly(context, baseURL);
        const page = await context.newPage();
        await page.goto(new URL('/home-exercise-programs/', baseURL).href);
        await page.getByRole('link', { name: 'Share a program by link or QR code', exact: true }).click();
        await expect(page).toHaveURL(/\/share-program\/$/);
        await expect(page.locator('[data-clinic-fallback]')).toBeVisible();
    } finally {
        await context.close();
    }
});

for (const [width, height] of [[320, 568], [390, 844], [844, 390], [1280, 720]]) {
    test(`a guide opens its QR card in one tap and copies its public link in two at ${width}×${height}`, async ({ context, page, baseURL }) => {
        const externalRequests = await localOnly(context, baseURL);
        await page.setViewportSize({ width, height });
        await context.addInitScript(() => {
            Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
                writeText: async text => { window.__copiedProgram = text; },
            } });
        });
        const program = programs.find(item => item.slug === 'advanced-meniscus-rehabilitation-exercises');
        await page.goto(`/${program.slug}/`);
        const show = page.getByRole('link', { name: 'Show QR code', exact: true });
        await expect(show).toBeInViewport({ ratio: 1 });
        await expect(show).toHaveAttribute('href', `../share-program/#program=${program.slug}`);
        expect((await show.boundingBox()).height).toBeGreaterThanOrEqual(44);
        await show.click();
        await expect(page).toHaveURL(`/share-program/#program=${program.slug}`);
        await expect(page.locator('[data-clinic-title]')).toHaveText(program.title);
        const qr = page.locator('[data-clinic-qr] svg');
        const link = page.locator('[data-clinic-card-url]');
        const copy = page.getByRole('button', { name: 'Copy program link', exact: true });
        const change = page.getByRole('button', { name: 'Change program', exact: true });
        await expect(link).toHaveAttribute('href', canonical(program));
        await page.evaluate(() => document.fonts.ready);
        for (const element of [qr, link, copy, change]) {
            await expect(element).toBeInViewport({ ratio: 1 });
            expect((await element.boundingBox()).y).toBeGreaterThanOrEqual((await page.locator('.navbar').boundingBox()).height);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await copy.click();
        await expect(page.locator('[data-clinic-status]')).toHaveText('Program link copied.');
        expect(await page.evaluate(() => window.__copiedProgram)).toBe(canonical(program));
        if (width === 320) expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
        await change.click();
        const select = page.getByLabel('Home exercise program', { exact: true });
        await expect(select).toBeFocused();
        await expect(select).toBeInViewport({ ratio: 1 });
        await select.selectOption(programs[0].slug);
        await expect(link).toHaveAttribute('href', canonical(programs[0]));
        await copy.click();
        expect(await page.evaluate(() => window.__copiedProgram)).toBe(canonical(programs[0]));
        expect(externalRequests).toEqual([]);
    });
}

test('guide sharing preserves the exercise library fallback without JavaScript', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, javaScriptEnabled: false, viewport: { width: 320, height: 568 } });
    try {
        await localOnly(context, baseURL);
        const page = await context.newPage();
        await page.goto(`/${programs[0].slug}/`);
        await page.getByRole('link', { name: 'Show QR code', exact: true }).click();
        await expect(page.locator('[data-clinic-workspace]')).toBeHidden();
        await expect(page.locator('[data-clinic-fallback]')).toContainText('QR codes need JavaScript', { useInnerText: true });
        await expect(page.locator('[data-clinic-fallback] a')).toHaveAttribute('href', '../home-exercise-programs/');
        await page.locator('[data-clinic-fallback] a').click();
        await expect(page).toHaveURL('/home-exercise-programs/');
    } finally {
        await context.close();
    }
});

test('clinic tool starts with an explicit choice and shares every maintained canonical program', async ({ context, page, baseURL }) => {
    const externalRequests = await localOnly(context, baseURL);
    // Record the input to the actual bundled encoder, before the sharing tool runs.
    await context.route('**/share-program/vendor/qrcodegen-v1.8.0.js*', route => route.fulfill({
        contentType: 'application/javascript',
        body: `${vendorSource}\nwindow.__qrInputs = []; const originalEncodeText = qrcodegen.QrCode.encodeText; qrcodegen.QrCode.encodeText = function(text, ecc) { window.__qrInputs.push(text); return originalEncodeText.call(this, text, ecc); };`,
    }));
    await page.goto('/share-program/');
    const select = page.getByLabel('Home exercise program', { exact: true });
    await expect(select).toHaveValue('');
    await expect(page.getByRole('link', { name: 'Browse the full exercise library' })).toHaveCount(1);
    await expect(select.locator('option')).toHaveCount(programs.length + 1);
    await expect(page.locator('[data-clinic-card]')).toBeHidden();
    await expect(page.locator('[data-clinic-selection]')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Print program card', exact: true })).toBeHidden();
    for (const program of programs) {
        await select.selectOption(program.slug);
        await expect(page.locator('[data-clinic-title]')).toHaveText(program.title);
        await expect(page.locator('[data-clinic-selection]')).toBeVisible();
        await expect(page.locator('[data-clinic-selection]')).toHaveText(program.title);
        await expect(page.locator('[data-clinic-status]')).toHaveText('Card ready to share.');
        await expect(page.getByLabel('Program link', { exact: true })).toHaveValue(canonical(program));
        await expect(page.locator('[data-clinic-open]')).toHaveAttribute('href', canonical(program));
        await expect(page.locator('[data-clinic-card-url]')).toHaveText(canonical(program));
        await expect(page.locator('[data-clinic-card-url]')).toHaveAttribute('href', canonical(program));
        const svg = page.locator('[data-clinic-qr] svg');
        await expect(svg).toBeVisible();
        await expect(svg).toHaveAttribute('role', 'img');
        await expect(svg).toHaveAttribute('aria-label', `QR code for ${program.title}. The same program link is below.`);
        expect(await page.evaluate(() => window.__qrInputs.at(-1))).toBe(canonical(program));
        // Check all rendered modules against the encoder's complete matrix, including its quiet zone.
        expect(await svg.evaluate((element, url) => {
            const qr = qrcodegen.QrCode.encodeText(url, qrcodegen.QrCode.Ecc.MEDIUM);
            const expected = [];
            for (let y = 0; y < qr.size; y += 1) {
                for (let x = 0; x < qr.size; x += 1) {
                    if (qr.getModule(x, y)) expected.push(`M${x + 4},${y + 4}h1v1h-1z`);
                }
            }
            return element.getAttribute('viewBox') === `0 0 ${qr.size + 8} ${qr.size + 8}`
                && element.querySelector('path').getAttribute('d') === expected.join('')
                && element.querySelector('rect').getAttribute('fill') === '#fff';
        }, canonical(program))).toBe(true);
    }
    await select.selectOption('');
    await expect(page.locator('[data-clinic-card]')).toBeHidden();
    await expect(page.locator('[data-clinic-selection]')).toBeHidden();
    await expect(page.locator('[data-clinic-selection]')).toHaveText('');
    await expect(page.locator('[data-clinic-status]')).toBeEmpty();
    expect(externalRequests).toEqual([]);
    expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
});

for (const width of [1280, 320]) {
    test(`delayed sharing initialization preserves the chooser, preview, and footer layout at ${width}px`, async ({ context, page, baseURL }) => {
        await localOnly(context, baseURL);
        await page.setViewportSize({ width, height: 900 });
        await context.addInitScript(() => {
            window.__clinicLayoutShifts = [];
            new PerformanceObserver(list => {
                for (const entry of list.getEntries()) {
                    if (!entry.hadRecentInput) window.__clinicLayoutShifts.push({ value: entry.value, startTime: entry.startTime });
                }
            }).observe({ type: 'layout-shift', buffered: true });
        });
        let releaseSharingScript;
        let sharingScriptRequested;
        const sharingScriptHeld = new Promise(resolve => { releaseSharingScript = resolve; });
        const sharingScriptRequest = new Promise(resolve => { sharingScriptRequested = resolve; });
        await context.route('**/share-program/share-program.js*', async route => {
            sharingScriptRequested();
            await sharingScriptHeld;
            await route.continue();
        });
        // A deferred script blocks DOMContentLoaded, so inspect the rendered HTML before releasing it.
        await page.goto('/share-program/', { waitUntil: 'commit' });
        const select = page.getByLabel('Home exercise program', { exact: true });
        const layoutSelectors = ['.clinic-fallback', '.clinic-workspace', '.clinic-controls', '.clinic-preview', '.footer'];
        const readLayout = () => page.evaluate(selectors => Object.fromEntries(selectors.map(selector => {
            const { top, width, height } = document.querySelector(selector).getBoundingClientRect();
            return [selector, { top, width, height }];
        })), layoutSelectors);
        let initialLayout;
        let initializationStart;
        try {
            await sharingScriptRequest;
            await expect(page.locator('[data-clinic-workspace]')).toBeVisible();
            await expect(page.locator('[data-clinic-empty]')).toBeVisible();
            await expect(select).toBeDisabled();
            await expect(select).toHaveValue('');
            await expect(page.locator('[data-clinic-fallback] a')).toHaveAttribute('href', '../home-exercise-programs/');
            // fonts.ready waits for onload in Chromium; inspect the actual faces while the deferred script is held.
            await expect.poll(() => page.evaluate(() => ['Inter', 'Newsreader'].every(family => [...document.fonts]
                .some(font => font.family.replace(/['"]/g, '') === family && font.status === 'loaded')))).toBe(true);
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            initialLayout = await readLayout();
            initializationStart = await page.evaluate(() => performance.now());
        } finally {
            releaseSharingScript();
        }
        await page.waitForLoadState('load');
        await expect(select).toBeEnabled();
        await expect(select).toHaveValue('');
        await expect(page.locator('[data-clinic-card]')).toBeHidden();
        await expect(page.locator('[data-clinic-fallback]')).toBeVisible();
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const readyLayout = await readLayout();
        for (const selector of layoutSelectors) {
            for (const dimension of ['top', 'width', 'height']) {
                expect(readyLayout[selector][dimension], `${selector} ${dimension}`).toBeCloseTo(initialLayout[selector][dimension], 1);
            }
        }
        const initializationShift = await page.evaluate(start => window.__clinicLayoutShifts
            .filter(entry => entry.startTime >= start)
            .reduce((total, entry) => total + entry.value, 0), initializationStart);
        expect(initializationShift).toBeLessThan(0.01);
    });
}

test('copy succeeds locally and clipboard rejection selects the visible manual link', async ({ context, page, baseURL }) => {
    await localOnly(context, baseURL);
    await page.setViewportSize({ width: 320, height: 568 });
    await context.addInitScript(() => {
        window.__copiedLinks = [];
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
            writeText: async text => {
                if (window.__rejectCopy) throw new Error('Clipboard permission denied');
                window.__copiedLinks.push(text);
            },
        } });
    });
    await page.goto(`/share-program/#program=${programs[0].slug}`);
    await page.getByRole('button', { name: 'Copy program link', exact: true }).click();
    await expect(page.locator('[data-clinic-status]')).toHaveText('Program link copied.');
    expect(await page.evaluate(() => window.__copiedLinks)).toEqual([canonical(programs[0])]);
    await page.evaluate(() => { window.__rejectCopy = true; });
    await page.getByRole('button', { name: 'Copy program link', exact: true }).click();
    const field = page.getByLabel('Program link', { exact: true });
    await expect(field).toBeFocused();
    expect(await field.evaluate(element => element.value.slice(element.selectionStart, element.selectionEnd))).toBe(canonical(programs[0]));
    await expect(page.locator('[data-clinic-status]')).toContainText('The program link is selected');
    await expect(page.locator('[data-clinic-status]')).toBeInViewport({ ratio: 1 });
});

test('returning to clinic sharing rebuilds the card for the restored selection', async ({ context, page, baseURL }) => {
    await localOnly(context, baseURL);
    await page.goto('/share-program/');
    const select = page.getByLabel('Home exercise program', { exact: true });
    const program = programs[1];
    await select.selectOption(program.slug);
    await page.getByRole('link', { name: 'Browse the full exercise library' }).click();
    await expect(page).toHaveURL(/\/home-exercise-programs\/$/);
    await page.goBack();
    await expect(select).toHaveValue(program.slug);
    await expect(page.locator('[data-clinic-card]')).toBeVisible();
    await expect(page.locator('[data-clinic-open]')).toHaveAttribute('href', canonical(program));
    await expect(page.locator('[data-clinic-qr] svg')).toBeVisible();
});

test('fragment links only preselect maintained programs and unknown values stay unselected', async ({ context, page, baseURL }) => {
    await localOnly(context, baseURL);
    await page.goto(`/share-program/#program=${programs.at(-1).slug}`);
    await expect(page.getByLabel('Home exercise program', { exact: true })).toHaveValue(programs.at(-1).slug);
    await page.goto('/share-program/#program=https%3A%2F%2Fexample.com%2F');
    await expect(page.getByLabel('Home exercise program', { exact: true })).toHaveValue('');
    await expect(page.locator('[data-clinic-card]')).toBeHidden();
    await expect(page.locator('[data-clinic-status]')).toContainText('Choose a program from the list.');
});

test('changing a clinic choice replaces its fragment and section links preserve the card', async ({ context, page, baseURL }) => {
    await localOnly(context, baseURL);
    const [first, second] = programs;
    await page.goto(`/share-program/#program=${first.slug}`);
    const select = page.getByLabel('Home exercise program', { exact: true });
    const historyLength = await page.evaluate(() => history.length);
    await select.selectOption(second.slug);
    await expect(page).toHaveURL(`/share-program/#program=${second.slug}`);
    expect(await page.evaluate(() => history.length)).toBe(historyLength);
    await page.reload();
    await expect(select).toHaveValue(second.slug);
    await page.locator('.skip-link').focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/share-program/#main-content');
    await expect(select).toHaveValue(second.slug);
    await page.goto('/share-program/#clinic-choose-title');
    await expect(page.locator('[data-clinic-card-url]')).toHaveText(canonical(second));
    await select.selectOption(first.slug);
    await expect(page).toHaveURL(`/share-program/#program=${first.slug}`);
    await select.selectOption('');
    await expect(page).toHaveURL('/share-program/');
    await page.reload();
    await expect(page.locator('[data-clinic-card]')).toBeHidden();
});

for (const mode of ['unavailable', 'blocked', 'silent']) {
    test(`clinic card keeps browser print instructions when printing is ${mode}`, async ({ context, page, baseURL }) => {
        await localOnly(context, baseURL);
        const failures = [];
        page.on('pageerror', error => failures.push(error.message));
        await context.addInitScript(printMode => {
            window.print = printMode === 'unavailable' ? undefined : () => {
                if (printMode === 'blocked') throw new Error('Printing blocked');
            };
        }, mode);
        await page.goto(`/share-program/#program=${programs[0].slug}`);
        await page.getByRole('button', { name: 'Print program card', exact: true }).click();
        await expect(page.locator('[data-clinic-status]')).toContainText('Print from your browser menu');
        await page.emulateMedia({ media: 'print' });
        await expect(page.locator('[data-clinic-card-url]')).toHaveText(canonical(programs[0]));
        await expect(page.locator('[data-clinic-card]')).toBeVisible();
        expect(failures).toEqual([]);
    });
}

test('QR script failure preserves a complete printable link card', async ({ context, page, baseURL }) => {
    await localOnly(context, baseURL);
    await context.route('**/share-program/vendor/qrcodegen-v1.8.0.js*', route => route.abort());
    await page.goto(`/share-program/#program=${programs[0].slug}`);
    await expect(page.locator('[data-clinic-card]')).toBeVisible();
    await expect(page.locator('[data-clinic-qr-fallback]')).toBeVisible();
    await expect(page.locator('[data-clinic-card-url]')).toHaveAttribute('href', canonical(programs[0]));
    await expect(page.getByRole('button', { name: 'Print program card', exact: true })).toBeVisible();
});

test('sharing script failure leaves a clear library link and no inactive program selection', async ({ context, page, baseURL }) => {
    await localOnly(context, baseURL);
    await context.route('**/share-program/share-program.js*', route => route.abort());
    await page.goto('/share-program/');
    await expect(page.locator('[data-clinic-fallback]')).toBeVisible();
    await expect(page.locator('[data-clinic-fallback] a')).toHaveAttribute('href', '../home-exercise-programs/');
    const select = page.getByLabel('Home exercise program', { exact: true });
    await expect(select).toBeDisabled();
    await expect(select).toHaveValue('');
    await expect(page.locator('[data-clinic-card]')).toBeHidden();
    await expect(page.locator('[data-clinic-actions]')).toBeHidden();
});

test('print shows one small card with the full link and program fitting guidance', async ({ context, page, baseURL }) => {
    await localOnly(context, baseURL);
    await context.addInitScript(() => { window.__printCalls = 0; window.print = () => { window.__printCalls += 1; }; });
    const program = programs.find(item => item.slug === 'advanced-meniscus-rehabilitation-exercises');
    await page.goto(`/share-program/#program=${program.slug}`);
    await page.getByRole('button', { name: 'Print program card', exact: true }).click();
    expect(await page.evaluate(() => window.__printCalls)).toBe(1);
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('.navbar')).toBeHidden();
    await expect(page.locator('.clinic-controls')).toBeHidden();
    await expect(page.locator('[data-clinic-fallback]')).toBeHidden();
    await expect(page.locator('.footer')).toBeHidden();
    await expect(page.locator('[data-clinic-card]')).toBeVisible();
    await expect(page.locator('[data-clinic-card-url]')).toHaveText(canonical(program));
    await expect(page.locator('.clinic-card-note')).toContainText('This program was chosen by your clinician.');
    await expect(page.locator('.clinic-card-note')).toContainText('stages, exercise frequency');
    const box = await page.locator('[data-clinic-card]').boundingBox();
    expect(box.height).toBeLessThan(9.3 * 96);
    expect(box.width).toBeLessThanOrEqual(5.8 * 96 + 1);
    for (const format of ['Letter', 'A4']) {
        const pdf = await page.pdf({ format, printBackground: false, preferCSSPageSize: true });
        expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
    }
});

test('keyboard controls, mobile layout, and accessibility remain usable for a long program name', async ({ context, page, baseURL }) => {
    await localOnly(context, baseURL);
    await page.setViewportSize({ width: 320, height: 812 });
    await page.goto('/share-program/');
    const select = page.getByLabel('Home exercise program', { exact: true });
    await expect(select).toBeEnabled();
    await expect(select).toHaveValue('');
    await select.focus();
    // Exercise native type-ahead and commit with Tab. Popup arrow handling
    // differs across operating systems in headless Chromium.
    await page.keyboard.press('b');
    await page.keyboard.press('Tab');
    await expect(select).toHaveValue(programs[0].slug);
    await expect(page.locator('[data-clinic-card]')).toBeVisible();
    await select.selectOption('advanced-meniscus-rehabilitation-exercises');
    const title = page.locator('[data-clinic-selection]');
    await expect(title).toHaveAttribute('aria-hidden', 'true');
    await expect(select).toHaveAccessibleDescription(await page.locator('#clinic-choice-help').innerText());
    await select.scrollIntoViewIfNeeded();
    expect(await title.boundingBox()).toEqual(await select.boundingBox());
    expect(await title.evaluate(element => {
        const { left, top, width, height } = element.getBoundingClientRect();
        return element.scrollWidth <= element.clientWidth && element.scrollHeight <= element.clientHeight
            && document.elementFromPoint(left + width / 2, top + height / 2) === document.getElementById('clinic-program');
    })).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Copy program link', exact: true }).focus();
    await expect(page.getByRole('button', { name: 'Copy program link', exact: true })).toBeFocused();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
});

test('without JavaScript the exercise library remains available', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL, viewport: { width: 320, height: 812 } });
    await localOnly(context, baseURL);
    const page = await context.newPage();
    await page.goto('/share-program/');
    await expect(page.locator('[data-clinic-workspace]')).toBeHidden();
    await expect(page.locator('[data-clinic-fallback]')).toBeVisible();
    await expect(page.locator('[data-clinic-fallback] a')).toHaveAttribute('href', '../home-exercise-programs/');
    await context.close();
});

test('production analytics receive no program choice, canonical link, copy, QR, or card-print event', async ({ context, page }) => {
    const origin = 'https://jeremyswishermd.com';
    const requests = [];
    const contentTypes = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg' };
    await context.route('**/*', route => {
        const url = new URL(route.request().url());
        requests.push({ url: url.href, body: route.request().postData() });
        if (url.origin !== origin) return route.abort();
        const file = resolve(root, `.${decodeURIComponent(url.pathname)}`, ...(url.pathname.endsWith('/') ? ['index.html'] : []));
        if (!file.startsWith(root + sep)) return route.abort();
        try {
            return route.fulfill({ contentType: contentTypes[extname(file)] || 'application/octet-stream', body: readFileSync(file) });
        } catch {
            return route.fulfill({ status: 404, body: 'Not found' });
        }
    });
    await context.addInitScript(() => {
        window.__clinicAnalyticsEvents = [];
        window.sa_loaded = true;
        window.sa_event = (name, metadata) => window.__clinicAnalyticsEvents.push({ name, metadata });
        window.print = () => {};
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } });
    });
    const program = programs.at(-1);
    await page.goto(`${origin}/share-program/#program=${program.slug}`);
    await page.getByLabel('Home exercise program', { exact: true }).selectOption(programs[0].slug);
    await page.getByRole('button', { name: 'Copy program link', exact: true }).click();
    await page.getByRole('button', { name: 'Print program card', exact: true }).click();
    expect(await page.evaluate(() => window.__clinicAnalyticsEvents)).toEqual([
        { name: 'page_view', metadata: { page: '/share-program/', cta_location: 'page' } },
    ]);
    const sent = JSON.stringify(requests);
    expect(sent).not.toContain(program.slug);
    expect(sent).not.toContain(programs[0].slug);
});
