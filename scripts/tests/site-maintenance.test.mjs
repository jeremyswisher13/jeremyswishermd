import assert from 'node:assert/strict';
import test from 'node:test';
import { checkLinks, inventory, summary } from '../check-site-maintenance.mjs';

const noDelay = async () => {};

test('review queue follows pending status and the review date of pages citing the OA summary', () => {
  const programs = [
    { slug: 'new', reviewStatus: 'pending', publishedDate: '2026-11-17' },
    { slug: 'reviewed', reviewedDate: '2026-10-01' },
  ];
  const citation = '<a href="https://example.org/oa-guideline-summary-2026.pdf">Summary</a>';
  const data = inventory(programs, [
    ['earlier/index.html', citation + '{"lastReviewed":"2026-09-07","dateModified":"2026-12-01"}'],
    ['same-day/index.html', citation + '{"lastReviewed":"2026-09-08"}'],
    ['later/index.html', citation + '{"lastReviewed":"2026-09-09"}'],
    ['no-date/index.html', citation],
    ['other/index.html', '{"lastReviewed":"2026-09-01"}'],
  ]);
  assert.deepEqual(data.pending, [programs[0]]);
  assert.deepEqual(data.earlierReviews, [{ route: '/earlier/', reviewed: '2026-09-07' }]);
});

test('external anchors are deduplicated across pages and retain query strings and source routes', () => {
  const { links } = inventory([], [
    ['index.html', '<a href="/local/"></a><a href="https://jeremyswishermd.com/local/"></a><a href="tel:123"></a><a href="https://example.org/?a=1&amp;b=2#section"></a>'],
    ['guide/index.html', "<a href='//example.org/?a=1&b=2'></a>"],
  ]);
  assert.deepEqual(links, new Map([['https://example.org/?a=1&b=2', new Set(['/', '/guide/'])]]));
});

test('only repeated 404 or 410 responses are confirmed, while transient or blocked responses remain advisory', async () => {
  const cases = [
    [[404, 404], 'missing'], [[410, 410], 'missing'], [[404, 410], 'missing'],
    [[404, 200], 'ok'], [[200], 'ok'], [[404, 403], 'uncertain'],
    [[401], 'uncertain'], [[403], 'uncertain'], [[503], 'uncertain'],
    [[new DOMException('Timeout', 'TimeoutError')], 'uncertain'],
    [[new Error('DNS failure')], 'uncertain'],
  ];
  for (const [responses, expected] of cases) {
    const links = new Map([['https://example.org/guide', new Set(['/guide/'])]]);
    let calls = 0;
    const results = await checkLinks(links, async () => {
      const next = responses[calls++];
      if (next instanceof Error) throw next;
      return { status: next };
    }, noDelay);
    assert.equal(calls, responses.length);
    assert.equal(results.missing.length, Number(expected === 'missing'));
    assert.equal(results.uncertain.length, Number(expected === 'uncertain'));
  }
});

test('rate limits defer only that host and the summary names the affected source pages', async () => {
  const data = inventory([], [['guide/index.html',
    '<a href="https://blocked.example/first"></a><a href="https://blocked.example/second"></a><a href="https://other.example/"></a>']]);
  const calls = [];
  const results = await checkLinks(data.links, async url => {
    calls.push(url);
    return { status: url.startsWith('https://blocked.example/') ? 429 : 200 };
  }, noDelay);
  assert.deepEqual(calls.sort(), ['https://blocked.example/first', 'https://other.example/']);
  assert.equal(results.missing.length, 0);
  assert.equal(results.uncertain.length, 2);
  const report = summary(data, results);
  assert.match(report, /Skipped after this host returned 429/);
  assert.ok(report.includes('https://blocked.example/second'));
  assert.ok(report.includes('https://jeremyswishermd.com/guide/'));
});
