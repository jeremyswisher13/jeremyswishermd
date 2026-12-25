import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const programs = JSON.parse(readFileSync(new URL('../scripts/hep-programs.json', import.meta.url), 'utf8'));

// Readers who enlarge text on a phone must still see every column and line.
const sections = {
  '/': ['.hero-proof', '.patient-shortcuts', '.travel-feature'],
  '/research/': ['.research-lead', '.research-reading'],
  '/athlete-travel/': ['.research-lead', '.trip-schedule', '.travel-copy'],
  '/locations/': ['.landing-authority'],
  '/prp-knee-osteoarthritis/': ['.landing-authority'],
  '/basketball-medicine/': ['.court-contents', '#return-to-play', '#achilles-pain', '#ankle-sprains', '#young-players', '.court-limits'],
  '/achilles-tendinopathy-return-to-sport-exercises/': ['#progress'],
  '/insertional-achilles-tendinopathy-exercises/': ['#next-steps'],
};

test.beforeEach(async ({ context, baseURL }) => {
  const origin = new URL(baseURL).origin;
  await context.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort());
});

for (const [path, selectors] of Object.entries(sections)) {
  test(`${path} keeps its key sections on screen when text is enlarged`, async ({ page }) => {
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 780 });
      await page.goto(path);
      for (const size of ['100%', '150%', '200%']) {
        await page.addStyleTag({ content: `html { font-size: ${size}; }` });
        await page.evaluate(() => document.fonts.ready.then(() => true));
        for (const selector of selectors) {
          const overflow = await page.locator(selector).evaluate(section => Math.max(
            ...[section, ...section.querySelectorAll('*')]
              .filter(element => getComputedStyle(element).position !== 'absolute')
              .map(element => element.getBoundingClientRect().right)
          ) - innerWidth);
          expect(overflow, `${selector} at ${size} on ${width}px`).toBeLessThanOrEqual(0.5);
        }
      }
    }
  });
}

// Safari's page zoom lays the page out on a narrower screen: a 402px iPhone at
// 200% has 201px to work with.
test('every youth limit stays on screen beside its label at any zoom', async ({ page }) => {
  await page.goto('/basketball-medicine/');
  const headings = await page.locator('.court-limits thead th').allTextContents();
  const rows = await page.locator('.court-limits tbody tr').evaluateAll(all => all.map(row => (
    [...row.querySelectorAll('td')].map(cell => cell.dataset.label))));
  expect(rows).toHaveLength(4);
  for (const labels of rows) expect(labels).toEqual(headings.slice(1));

  for (const [width, size] of [[390, '100%'], [320, '150%'], [390, '200%'], [268, '100%'], [230, '100%'], [201, '100%'], [134, '100%']]) {
    await page.setViewportSize({ width, height: 780 });
    await page.goto('/basketball-medicine/');
    await page.addStyleTag({ content: `html { font-size: ${size}; }` });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const table = await page.locator('.court-table').evaluate(frame => ({
      hiddenPixels: frame.scrollWidth - frame.clientWidth,
      labeled: getComputedStyle(frame.querySelector('thead')).display !== 'none'
        || [...frame.querySelectorAll('td')].every(cell => getComputedStyle(cell, '::before').content.includes(cell.dataset.label)),
    }));
    expect(table, `${width}px at ${size}`).toEqual({ hiddenPixels: 0, labeled: true });
  }
});

// Anything past the right edge is lost: the page does not scroll sideways.
const cutOff = () => {
  const reachable = element => {
    for (let node = element; node && node !== document.body; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return true;
      if (node.matches('.sr-only, .skip-link, script, style, noscript')) return true;
      if (/auto|scroll/.test(style.overflowX) && node.scrollWidth > node.clientWidth + 1) return true;
    }
    return false;
  };
  const lost = new Set();
  const text = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (text.nextNode()) {
    const range = document.createRange();
    range.selectNodeContents(text.currentNode);
    const right = Math.max(0, ...[...range.getClientRects()].filter(box => box.width > 1).map(box => box.right));
    if (text.currentNode.data.trim() && right > innerWidth + 1 && !reachable(text.currentNode.parentElement)) {
      lost.add(text.currentNode.data.trim().slice(0, 50));
    }
  }
  for (const control of document.querySelectorAll('a, button, summary, input, select')) {
    const box = control.getBoundingClientRect();
    if (box.width > 1 && box.height > 1 && box.right > innerWidth + 1 && !reachable(control)) {
      lost.add(control.getAttribute('aria-label') || control.textContent.trim().slice(0, 50));
    }
  }
  return [...lost];
};

// Sizes change through transitions, even with reduced motion, so measure only once those have finished.
const settled = async () => {
  do await new Promise(requestAnimationFrame);
  while (document.getAnimations().some(animation => animation instanceof CSSTransition && animation.playState === 'running'));
};

const callLinks = '.nav-appointment, :is(.btn, .court-button, .pt-button, .text-link)[href^="tel:"]';
const splitNumbers = selector => [...document.querySelectorAll(selector)].filter(link => {
  const number = /\d{3}-\d{3}-\d{4}/;
  const text = document.createTreeWalker(link, NodeFilter.SHOW_TEXT);
  while (text.nextNode() && !number.test(text.currentNode.data));
  const start = text.currentNode.data.search(number);
  const range = document.createRange();
  range.setStart(text.currentNode, start);
  range.setEnd(text.currentNode, start + 12);
  return new Set([...range.getClientRects()].map(box => Math.round(box.top))).size > 1;
}).map(link => link.textContent.trim());

// Below 320px long medical words may be hyphenated. Shorter words, and the name Swisher, must stay whole.
const choppedWords = (longest = 8) => {
  const chopped = new Set();
  const range = document.createRange();
  const text = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (text.nextNode()) {
    if (text.currentNode.parentElement.closest('.sr-only, .skip-link, script, style, noscript')) continue;
    for (const { 0: word, index } of text.currentNode.data.matchAll(/[^\s/\u2013-]{2,}/g)) {
      if (word.length > longest && !/swisher\P{L}/iu.test(`${word} `)) continue;
      range.setStart(text.currentNode, index);
      range.setEnd(text.currentNode, index + word.length);
      const boxes = [...range.getClientRects()].filter(box => box.width > 1);
      const [first, last] = [boxes[0], boxes.at(-1)];
      // A large first letter is its own box too, but the rest of its word sits to the right, not on the next line.
      if (boxes.length > 1 && last.top > first.top + 3 && last.left < first.right - 1) chopped.add(word);
    }
  }
  return [...chopped];
};

// The word fonts load as "optional", so a slow connection keeps the wider stand-in font for the whole visit.
// Some browsers also have no hyphenation dictionary, so the second run does without hyphens.
for (const [fonts, blocked] of [['site fonts', null], ['stand-in fonts and no hyphens', /(inter|newsreader)-site\.woff2/]]) {
  for (const path of ['/', '/locations/', '/prp-knee-osteoarthritis/', '/knee-osteoarthritis/', '/patellar-tendinopathy/', '/basketball-medicine/', '/pickleball-medicine/', '/home-exercise-programs/', '/knee-osteoarthritis-exercises/', '/404.html']) {
    test(`${path} keeps its menu, words and buttons on screen when zoomed, ${fonts}`, async ({ page }) => {
      if (blocked) await page.route(blocked, route => route.abort());
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(path);
      if (blocked) await page.addStyleTag({ content: 'body { -webkit-hyphens: manual !important; hyphens: manual !important; }' });
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await page.locator('details').evaluateAll(all => all.forEach(details => { details.open = true; }));
      // 402px iPhones at 125, 150, 175 and 200%.
      for (const width of [322, 268, 230, 201]) {
        await page.setViewportSize({ width, height: 2 * width });
        await page.evaluate(settled);
        expect(await page.evaluate(cutOff), `cut off at ${width}px`).toEqual([]);
        if (width < 320) expect(await page.evaluate(choppedWords), `words split at ${width}px`).toEqual([]);
        await page.locator('#navToggle').click();
        await page.evaluate(settled);
        const menu = await page.locator('#navLinks').evaluate(list => ({
          pastEdge: list.scrollWidth - list.clientWidth,
          squeezed: [...list.children].filter(link => link.scrollHeight > link.clientHeight + 1).map(link => link.textContent),
        }));
        expect(menu, `menu at ${width}px`).toEqual({ pastEdge: 0, squeezed: [] });
        expect(await page.evaluate(splitNumbers, callLinks), `phone number split at ${width}px`).toEqual([]);
        await page.locator('#navToggle').click();
      }
    });
  }
}

test('phone links keep the number on one line at every phone size', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/knee-osteoarthritis-exercises/');
  for (const width of [320, 375, 390, 402, 430]) {
    await page.setViewportSize({ width, height: 800 });
    await page.evaluate(settled);
    expect(await page.evaluate(splitNumbers, callLinks), `phone number split at ${width}px`).toEqual([]);
  }
});

test('small phones keep the words in exercise facts and the patellar guide whole', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of ['patellar-tendinopathy', ...programs.map(program => program.slug)]) {
    await page.goto(`/${path}/`);
    await page.evaluate(() => document.fonts.ready.then(() => true));
    // The smallest phones may hyphenate words of eleven letters or more.
    for (const [width, longest] of [[320, 10], [360, 99], [375, 99]]) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate(settled);
      expect(await page.evaluate(choppedWords, longest), `words split on ${path} at ${width}px`).toEqual([]);
    }
  }
});

test('the menu button stays on screen when text is enlarged', async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 780 });
    await page.goto('/');
    for (const size of ['100%', '150%', '200%']) {
      await page.addStyleTag({ content: `html { font-size: ${size}; }` });
      const right = await page.locator('#navToggle').evaluate(button => button.getBoundingClientRect().right);
      expect(right, `${width}px at ${size}`).toBeLessThanOrEqual(width);
    }
  }
});

test('the court pages keep their section menu clear of the link to the other sport', async ({ page }) => {
  for (const path of ['/basketball-medicine/', '/pickleball-medicine/']) {
    await page.goto(path);
    for (const width of [768, 820, 900, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      const last = await page.locator('.court-jumps a').last().boundingBox();
      const other = await page.locator('.court-switch').boundingBox();
      const clear = other.y >= last.y + last.height || other.x >= last.x + last.width + 16;
      expect(clear, `${path} at ${width}px`).toBe(true);
      expect(other.x + other.width, `${path} at ${width}px`).toBeLessThanOrEqual(width);
    }
  }
});
