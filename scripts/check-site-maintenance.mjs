import { appendFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { publicSiteFiles } from './package-site.mjs';

const site = 'https://jeremyswishermd.com';
const guidelineDate = '2026-09-08';

export function inventory(programs, pages) {
  const pending = programs.filter(program => program.reviewStatus === 'pending');
  const earlierReviews = [];
  const links = new Map();
  for (const [file, html] of pages) {
    const route = '/' + file.replace(/index\.html$/, '');
    const reviewed = html.match(/"lastReviewed"\s*:\s*"(\d{4}-\d{2}-\d{2})/)?.[1];
    if (html.includes('oa-guideline-summary-2026.pdf') && reviewed && reviewed < guidelineDate) {
      earlierReviews.push({ route, reviewed });
    }
    for (const [, , href] of html.matchAll(/<a\b[^>]*?\shref\s*=\s*(["'])(.*?)\1/gi)) {
      const url = new URL(href.replaceAll('&amp;', '&'), site + route);
      if (!['https:', 'http:'].includes(url.protocol) || url.hostname === 'jeremyswishermd.com') continue;
      url.hash = '';
      if (!links.has(url.href)) links.set(url.href, new Set());
      links.get(url.href).add(route);
    }
  }
  return { pending, earlierReviews, links };
}

async function getStatus(url, request) {
  try {
    // Use a GET because some sites reject HEAD. Only the HTTP status is needed.
    const response = await request(url, {
      signal: AbortSignal.timeout(8000),
      headers: { 'User-Agent': 'SwisherMD-LinkChecker/1.0 (+https://jeremyswishermd.com/)' },
    });
    await response.body?.cancel();
    return response.status;
  } catch (error) {
    return error.name === 'TimeoutError' ? 'timeout' : 'network error';
  }
}

export async function checkLinks(links, request = fetch, wait = sleep) {
  const hosts = new Map();
  for (const url of links.keys()) {
    const host = new URL(url).hostname;
    if (!hosts.has(host)) hosts.set(host, []);
    hosts.get(host).push(url);
  }
  const missing = [], uncertain = [];
  const isMissing = status => status === 404 || status === 410;
  // Share the iterator between workers so a host only receives one request at a time.
  const queues = [...hosts.values()].sort((a, b) => b.length - a.length).values();
  async function worker() {
    for (const urls of queues) {
      let limited = false;
      for (const url of urls) {
        if (limited) {
          uncertain.push({ url, reason: 'Skipped after this host returned 429' });
          continue;
        }
        const first = await getStatus(url, request);
        let last = first;
        if (isMissing(first)) {
          await wait(2000);
          last = await getStatus(url, request);
        }
        if (!(last >= 200 && last < 300)) {
          const reason = isMissing(first) ? `${first} then ${last}` : String(first);
          (isMissing(last) ? missing : uncertain).push({ url, reason });
        }
        limited = last === 429;
        await wait(400);
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  return { missing, uncertain };
}

export function summary({ pending, earlierReviews, links }, { missing, uncertain }) {
  const page = route => `[${route}](${site}${route})`;
  const row = ({ url, reason }) => `- ${reason} · <${url}> · ${[...links.get(url)].map(page).join(', ')}`;
  return [
    '# Website maintenance',
    '## Clinical review queue',
    'These items need clinician review. The check does not change dates or mark reviews complete.',
    `### Exercise guides pending review (${pending.length})`,
    ...pending.map(({ slug, publishedDate }) => `- ${page('/' + slug + '/')} · published ${publishedDate}`),
    `### Pages last reviewed before the ${guidelineDate} osteoarthritis summary they cite (${earlierReviews.length})`,
    ...earlierReviews.map(({ route, reviewed }) => `- ${page(route)} · last reviewed ${reviewed}`),
    '## External links',
    `${links.size} unique links found. Only two consecutive 404 or 410 responses fail the link check.`,
    `### Repeatedly missing (${missing.length})`,
    ...missing.map(row),
    `### Check manually, including blocked or rate-limited requests (${uncertain.length})`,
    ...uncertain.map(row),
    '',
  ].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const root = resolve(import.meta.dirname, '..');
  const programs = JSON.parse(readFileSync(join(root, 'scripts/hep-programs.json'), 'utf8'));
  const pages = publicSiteFiles(root).filter(file => file.endsWith('.html'))
    .map(file => [file, readFileSync(join(root, file), 'utf8')]);
  const siteData = inventory(programs, pages);
  const results = await checkLinks(siteData.links);
  const report = summary(siteData, results);
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
  if (results.missing.length) process.exitCode = 1;
}
