// Generate the social card from the same local fonts and anatomy illustration as the guide.
// Run with node scripts/export-patellar-share.mjs after installing the project's Playwright Chromium.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { startSiteServer } from './serve-site.mjs';

const server = await startSiteServer({ port: 0 });
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto('http://127.0.0.1:' + server.address().port + '/patellar-tendinopathy/');
  await page.addStyleTag({ content: `
    html,body { width:1200px; height:630px; overflow:hidden; }
    .navbar,.pt-page .pt-actions,.pt-page .pt-deck,.pt-page .pt-urgent,.pt-page .pt-layout,footer { display:none; }
    .pt-page main {padding:0;}
    .pt-cover {height:630px;background:#163c35;}
    .pt-cover .pt-wrap {width:1080px;}
    .pt-crumb {height:88px;justify-content:space-between;letter-spacing:.12em;text-transform:uppercase;color:#e1e8d7;font:600 14px/1.4 Inter,sans-serif;}
    .pt-crumb strong {color:#fffdf2;letter-spacing:-.025em;text-transform:none;font:500 34px/1.2 Newsreader,Georgia,serif;}
    .pt-cover-grid {padding:37px 0 25px;grid-template-columns:1.34fr 1fr;gap:30px;}
    .pt-page .pt-cover h1 {font-size:86px;}
    .pt-cover-copy .pt-alias {font-size:38px;margin-top:18px;}
    .pt-cover-copy .pt-label {font-size:12px;margin-bottom:27px;}
    .pt-plate {padding:15px 16px;}
    .pt-illustration {max-height:310px;}
    .pt-plate-head {font-size:11px;}
    .pt-plate figcaption {font-size:13px;}
    .pt-social-line {border-top:1px solid #6b8174;padding-top:13px;color:#f4f5ea;font:500 18px/1.4 Inter,sans-serif;}
  ` });
  await page.locator('.pt-crumb').evaluate(el => {
    const name = document.createElement('strong');
    const type = document.createElement('span');
    name.textContent = 'Jeremy Swisher, MD';
    type.textContent = 'Sports medicine patient guide';
    el.replaceChildren(name, type);
  });
  await page.locator('.pt-cover .pt-wrap').evaluate(el => {
    const line = document.createElement('div');
    line.className = 'pt-social-line';
    line.textContent = 'Diagnosis   /   Rehabilitation   /   Procedures   /   Return to sport';
    el.append(line);
  });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: fileURLToPath(new URL('../images/patellar-tendinopathy-share.jpg', import.meta.url)), type: 'jpeg', quality: 90 });
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
