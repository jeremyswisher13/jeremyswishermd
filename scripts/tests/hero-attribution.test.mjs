import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
const site = read('script.js');
const redirect = read('hero-download.html');
const fallback = redirect.match(/<script>([\s\S]*?)<\/script>/)[1];
const store = 'https://apps.apple.com/us/app/hero-recovery-performance/id6826496101';
const qrPaths = {home: '/', research: '/research/', travel: '/athlete-travel/'};
const pages = [...Object.values(qrPaths), '/basketball-medicine/', '/pickleball-medicine/'];

// No live page, analytics provider, Apple request or persistent storage.
function simulate(path, {privacy = {}, mode = 'callback', source = 'jeremyswishermd.com', link = store} = {}) {
    const timers = [], events = [], destinations = [], loads = [], handlers = {};
    const url = new URL('https://' + source + path);
    const qr = url.pathname === '/hero-download.html';
    const location = {hostname: url.hostname, pathname: url.pathname, href: url.href, hash: url.hash,
        replace: value => destinations.push(value)};
    const document = {
        body: {classList: {contains: () => false}},
        getElementById: id => qr && id === 'hero-store-redirect' ? {href: store} : null,
        querySelectorAll: () => [], querySelector: () => null,
        addEventListener(name, fn, options) { if (options?.capture) handlers[name] = fn; },
        head: {appendChild(script) { loads.push(script); }},
        createElement: () => ({dataset: {}})
    };
    const window = {
        location, addEventListener() {},
        history: {replaceState(_state, _title, p) {location.href = url.origin + p; location.hash = '';}},
        setTimeout(fn, ms) {timers.push({fn, ms});},
        sa_loaded: true,
        sa_event(name, data, callback) {
            events.push({name, ...data});
            if (mode === 'error') throw Error('offline');
            if (mode === 'callback') callback?.();
        }
    };
    if (mode === 'blocked') {delete window.sa_event; delete window.sa_loaded;}
    class Anchor {
        href = link;
        protocol = 'https:';
        dataset = {};
        classList = {contains: name => name === 'hero-store' && Object.values(qrPaths).includes(url.pathname)};
        getAttribute(name) {return name === 'href' ? link : null;}
        closest(selector) {return selector.includes('a[href]') ? this : null;}
        cloneNode() {return {click: () => {location.href = this.href;}};}
    }
    const context = {window, location, document, navigator: privacy, Element: Anchor, HTMLAnchorElement: Anchor, HTMLFieldSetElement: class {}, URL};
    if (qr) runInNewContext(fallback, context);
    if (mode !== 'no-script') runInNewContext(site, context);
    let prevented = false;
    if (!qr) handlers.click?.({type: 'click', button: 0, target: new Anchor(), preventDefault() {prevented = true;}});
    for (const timer of timers.sort((a,b) => a.ms-b.ms)) timer.fn();
    if (prevented) destinations.push(location.href);
    return {events, destinations, loads, href: location.href};
}

for (const path of pages) {
    test('HERO source for direct store action on ' + path, () => {
        const html = read(path.slice(1) + 'index.html');
        assert.equal(html.split('href="' + store + '"').length - 1, 1);
        const result = simulate(path + '?q=PRIVATE#PRIVATE');
        assert.deepEqual(result.events, [
            { name: 'page_view', page: path, cta_location: 'page' },
            { name: 'hero_app_store_click', page: path, cta_location: path.endsWith('-medicine/') ? 'inline' : 'badge' }
        ]);
        assert.deepEqual(result.destinations, [store]);
        assert.equal(result.loads[0].dataset.autoCollect, 'false');
    });
}
for (const [fragment, page] of Object.entries(qrPaths)) {
    test('HERO handoff measures exactly one QR open from ' + page, () => {
        assert.ok(read(page.slice(1) + 'index.html').includes('hero-app-store-qr-' + fragment + '.png'));
        const result = simulate('/hero-download.html?private=PRIVATE#' + fragment);
        assert.deepEqual(result.events, [{name: 'hero_qr_open', page, cta_location: 'qr'}]);
        assert.deepEqual(result.destinations, [store]);
        assert.equal(result.href, 'https://jeremyswishermd.com/hero-download.html');
    });
}
test('HERO honors both privacy signals for every placement', () => {
    for (const privacy of [{globalPrivacyControl: true}, {doNotTrack: '1'}]) {
        for (const path of [...pages, ...Object.keys(qrPaths).map(key => '/hero-download.html#' + key)]) {
            const result = simulate(path, {privacy});
            assert.deepEqual(result.events, []);
            assert.deepEqual(result.loads, []);
            assert.deepEqual(result.destinations, path.includes('.html') ? [store] : []);
        }
    }
});
test('Unknown sources never become metadata or redirect targets', () => {
    for (const hash of ['', '#unknown', '#home?foo=private', '#https://example.org', '#constructor']) {
        const result = simulate('/hero-download.html' + hash);
        assert.deepEqual(result.destinations, [store]);
        assert.deepEqual(result.events, []);
        assert.deepEqual(result.loads, []);
    }
    assert.equal(simulate('/research/', {link: store + '0'}).events.length, 1);
    assert.equal(simulate('/home-exercise-programs/').events.length, 1);
});
test('HERO opens Apple once even with script failure, callback failure or tracking blocked', () => {
    for (const mode of ['no-script', 'blocked', 'no-callback', 'error']) {
        const result = simulate('/hero-download.html#travel', {mode});
        assert.deepEqual(result.destinations, [store]);
        const click = simulate('/', {mode});
        assert.deepEqual(click.destinations, ['no-callback','error'].includes(mode) ? [store] : []);
    }
    assert.ok(redirect.includes('<noscript><meta http-equiv="refresh" content="0;url=' + store + '">'));
});
test('No measurement or automatic redirect in local previews', () => {
    for (const path of ['/', '/hero-download.html#research']) {
        const result = simulate(path, {source: 'localhost'});
        assert.deepEqual(result.loads, []);
        assert.deepEqual(result.events, []);
        assert.deepEqual(result.destinations, []);
    }
});
