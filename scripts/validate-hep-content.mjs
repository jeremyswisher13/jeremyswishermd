import { guideStyles, guideStylesFile, guideStylesHref } from './hep-styles.mjs';
import { planOverview } from './hep-library.mjs';
import { GUIDED_PROGRAM_SLUGS } from '../hep-session.js';
import { prescribedTimerOptions } from './hep-timer-presets.mjs';
import { validateWorkoutOptions } from '../hep-workout.js';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createProgramSearchCard, getProgramSearchTokens, programSearchEntryMatches } from './program-search-validation.mjs';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const root = resolve(scriptDirectory, '..');
if (readFileSync(join(root, guideStylesFile), 'utf8') !== guideStyles) {
    throw new Error('Exercise styles are stale. Run node scripts/generate-hep-pages.mjs.');
}
const programs = JSON.parse(readFileSync(join(scriptDirectory, 'hep-programs.json'), 'utf8'));
const hub = readFileSync(join(root, 'home-exercise-programs', 'index.html'), 'utf8');
const sitemap = readFileSync(join(root, 'sitemap.xml'), 'utf8');
const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const requiredProgramFields = [
    'slug',
    'title',
    'seoTitle',
    'shortTitle',
    'conditionName',
    'metaDescription',
    'breadcrumb',
    'kicker',
    'h1',
    'summary',
    'authorityTitle',
    'fitIntro',
    'fit',
    'assessFirst',
    'redFlags',
    'programHeading',
    'programIntro',
    'frequency',
    'equipment',
    'checkpoint',
    'goal',
    'responseIntro',
    'green',
    'yellow',
    'red',
    'evaluation'
];
const requiredExerciseFields = ['name', 'dose', 'frequency', 'how', 'easier', 'harder'];
const guidedSessionSlugs = new Set(GUIDED_PROGRAM_SLUGS);
const guidedSessionFields = ['slug', 'title', 'fitIntro', 'programIntro', 'frequency', 'equipment', 'checkpoint', 'goal', 'responseIntro', 'green', 'yellow', 'red', 'exercises', 'sessionHints'];
const allowedProgramAudiences = new Set(['athlete']);
const retiredSourceUrls = new Set([
    'https://www.massgeneral.org/assets/mgh/pdf/orthopaedics/sports-medicine/physical-therapy/rehabilitation-protocol-for-iliotibial-band-syndrome.pdf',
    'https://www.dir.ca.gov/dwc/DWCPropRegs/2023/MTUS-Evidence-Based-Update-July/Hand-Wrist-Forearm-Disorders.pdf'
]);
const errors = [];
const slugs = new Set();

function assert(condition, message) {
    if (!condition) errors.push(message);
}

function count(value, pattern) {
    return (value.match(pattern) || []).length;
}

function escapeHtml(value) {
    return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

function validateDate(value, field, slug) {
    assert(typeof value === 'string' && isoDatePattern.test(value), `${slug}: invalid ${field}`);
    if (typeof value !== 'string' || !isoDatePattern.test(value)) return;

    const date = new Date(value + 'T00:00:00Z');
    assert(!Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value, `${slug}: invalid ${field}`);
}

// Every visible string in the optional blocks, so a missing or stale one is reported.
function optionalProgramText(program) {
    const { progressIntro, progression = [], loadGuide, sampleWeek, nextSteps } = program;
    const labeled = (group, items) => (items || []).flatMap((item, index) => [
        [`${group} ${index + 1} label`, item.label], [`${group} ${index + 1} text`, item.text]
    ]);
    return [
        ...(progressIntro === undefined ? [] : [['progressIntro', progressIntro]]),
        ...progression.flatMap((stage, index) => stage.calfWork === undefined ? [] : [[`stage ${index + 1} calfWork`, stage.calfWork]]),
        ...(loadGuide ? [['loadGuide.title', loadGuide.title], ...labeled('loadGuide', loadGuide.items)] : []),
        ...(sampleWeek ? [
            ...['title', 'intro', 'restTitle', 'restIntro'].map(field => [`sampleWeek.${field}`, sampleWeek[field]]),
            ...(sampleWeek.days || []).map((item, index) => [`sampleWeek day ${index + 1}`, item.text]),
            ...labeled('sampleWeek rest', sampleWeek.rest)
        ] : []),
        ...(nextSteps ? [
            ...['title', 'intro', 'optionsTitle'].map(field => [`nextSteps.${field}`, nextSteps[field]]),
            ...(nextSteps.checks || []).flatMap((item, index) => [
                [`nextSteps check ${index + 1} title`, item.title], [`nextSteps check ${index + 1} text`, item.text]
            ]),
            ...labeled('nextSteps option', nextSteps.options),
            ['nextSteps link', nextSteps.link?.label]
        ] : [])
    ];
}

function validateLocalHref(href, pagePath, page, slug) {
    if (
        !href
        || /^(?:https?:|mailto:|tel:)/.test(href)
        || href.startsWith('javascript:')
    ) {
        return;
    }

    const [pathPart, fragment] = href.split('#', 2);
    let targetPath = pagePath;
    if (pathPart) {
        const cleanPath = pathPart.split('?', 1)[0];
        targetPath = resolve(dirname(pagePath), cleanPath);
        if (cleanPath.endsWith('/')) targetPath = join(targetPath, 'index.html');
    }

    assert(existsSync(targetPath), `${slug}: missing local link target ${href}`);
    if (!existsSync(targetPath) || !fragment) return;

    const targetPage = targetPath === pagePath ? page : readFileSync(targetPath, 'utf8');
    assert(targetPage.includes(`id="${fragment}"`), `${slug}: missing local link fragment ${href}`);
}

for (const program of programs) {
    const slug = program.slug || '(missing slug)';
    assert(slugPattern.test(slug), `${slug}: invalid slug`);
    assert(!slugs.has(slug), `${slug}: duplicate slug`);
    slugs.add(slug);

    for (const field of requiredProgramFields) {
        assert(typeof program[field] === 'string' && program[field].trim(), `${slug}: missing ${field}`);
    }

    const publishedDate = program.publishedDate || '2026-07-17';
    const modifiedDate = program.modifiedDate || program.reviewedDate;
    validateDate(publishedDate, 'publishedDate', slug);
    if (program.reviewStatus === 'pending') {
        assert(!program.reviewedDate && Boolean(program.publishedDate), `${slug}: pending reviews need a publication date and no review date`);
    } else {
        validateDate(program.reviewedDate, 'reviewedDate', slug);
        assert(program.reviewedDate <= modifiedDate, `${slug}: reviewedDate is after modifiedDate`);
    }
    validateDate(modifiedDate, 'modifiedDate', slug);
    assert(publishedDate <= modifiedDate, `${slug}: publishedDate is after modifiedDate`);

    assert(Array.isArray(program.authorityItems) && program.authorityItems.length === 3, `${slug}: expected three authority items`);
    assert(Array.isArray(program.proof) && program.proof.length === 3, `${slug}: expected three proof items`);
    assert(Array.isArray(program.exercises) && program.exercises.length >= 4 && program.exercises.length <= 6, `${slug}: expected four to six exercises`);
    assert(Array.isArray(program.progression) && program.progression.length >= 3, `${slug}: expected at least three progression stages`);
    assert(Array.isArray(program.readyItems) && program.readyItems.length >= 4, `${slug}: expected at least four readiness items`);
    assert(Array.isArray(program.faqs) && program.faqs.length >= 4, `${slug}: expected at least four FAQs`);
    assert(Array.isArray(program.sources) && program.sources.length >= 3, `${slug}: expected at least three sources`);
    assert(Array.isArray(program.related) && program.related.length === 3, `${slug}: expected three related links`);

    if (program.loadGuide) assert(program.loadGuide.items?.length >= 3, `${slug}: expected at least three loading steps`);
    if (program.sampleWeek) {
        assert(program.sampleWeek.days?.map(item => item.day).join(' ') === 'Monday Tuesday Wednesday Thursday Friday Saturday Sunday',
            `${slug}: sample week must list the seven days in order`);
        assert(program.sampleWeek.rest?.length >= 3, `${slug}: expected at least three rest guides`);
    }
    if (program.nextSteps) {
        assert(program.nextSteps.checks?.length === 2 && program.nextSteps.options?.length >= 3,
            `${slug}: next steps need two checks and at least three options`);
        assert(/^\.\.\/[a-z0-9-]+\/(?:#[a-z0-9-]+)?$/.test(program.nextSteps.link?.href || ''), `${slug}: next-steps link must stay on this site`);
    }

    for (const [name, hint] of Object.entries(program.sessionHints || {})) {
        assert(program.exercises.some(exercise => exercise.name === name)
            && typeof hint === 'string' && hint.trim() && hint.length <= 160,
            `${slug}: invalid exercise choice hint for ${name}`);
    }
    if (program.audiences !== undefined) {
        assert(Array.isArray(program.audiences) && program.audiences.length > 0, `${slug}: audiences must be a non-empty array`);
        assert(new Set(program.audiences).size === program.audiences.length, `${slug}: duplicate audience value`);
        for (const audience of program.audiences || []) {
            assert(allowedProgramAudiences.has(audience), `${slug}: unsupported audience ${audience}`);
        }
        if (program.audiences?.includes('athlete')) {
            assert(
                typeof program.programLevel === 'string' && /athlete|runner/i.test(program.programLevel),
                `${slug}: athlete program must declare an athlete or runner program level`
            );
        }
    }

    const exerciseNames = new Set();
    for (const exercise of program.exercises || []) {
        for (const field of requiredExerciseFields) {
            assert(typeof exercise[field] === 'string' && exercise[field].trim(), `${slug}: exercise is missing ${field}`);
        }
        assert(!exerciseNames.has(exercise.name), `${slug}: duplicate exercise name ${exercise.name}`);
        exerciseNames.add(exercise.name);
    }

    for (const source of program.sources || []) {
        assert(/^https:\/\//.test(source.href), `${slug}: source is not HTTPS: ${source.href}`);
        assert(typeof source.label === 'string' && source.label.trim(), `${slug}: source label is missing`);
        assert(!retiredSourceUrls.has(source.href), `${slug}: source URL is retired: ${source.href}`);
    }

    if (slug === 'de-quervain-tenosynovitis-exercises') {
        const currentGuidelineUrl = 'https://www.dir.ca.gov/dwc/DWCPropRegs/2025/MTUS-Evidence-Based-Update-August/Hand-Wrist-Forearm-Disorders-Guideline.pdf';
        const thumbExtension = program.exercises.find(exercise => exercise.name === 'Slow thumb extension with light resistance');
        assert(
            program.sources.some(source => source.href === currentGuidelineUrl),
            `${slug}: missing current 2025 ACOEM guideline`
        );
        assert(Boolean(thumbExtension), `${slug}: missing dynamic thumb-extension exercise`);
        assert(
            thumbExtension?.how.includes('same plane as the palm')
                && thumbExtension.how.includes('away from the index finger')
                && thumbExtension.how.includes('do not lift it forward, out of the plane of the palm'),
            `${slug}: dynamic thumb-extension cue does not clearly distinguish extension from abduction`
        );
    }

    for (const related of program.related || []) {
        assert(typeof related.eyebrow === 'string' && related.eyebrow.trim(), `${slug}: related link eyebrow is missing`);
        assert(typeof related.title === 'string' && related.title.trim(), `${slug}: related link title is missing`);
        if (related.description !== undefined) {
            assert(typeof related.description === 'string' && related.description.trim(), `${slug}: related link description is empty`);
        }
        if (related.linkLabel !== undefined) {
            assert(typeof related.linkLabel === 'string' && related.linkLabel.trim(), `${slug}: related link label is empty`);
        }
        const relatedMatch = /^\.\.\/([a-z0-9-]+)\/(?:#([a-z0-9-]+))?$/.exec(related.href);
        assert(Boolean(relatedMatch), `${slug}: invalid related link ${related.href}`);
        if (!relatedMatch) continue;

        const target = join(root, relatedMatch[1], 'index.html');
        assert(existsSync(target), `${slug}: missing related-link target ${related.href}`);
        if (existsSync(target) && relatedMatch[2]) {
            const targetPage = readFileSync(target, 'utf8');
            assert(targetPage.includes(`id="${relatedMatch[2]}"`), `${slug}: missing related-link fragment ${related.href}`);
        }
    }

    const pagePath = join(root, slug, 'index.html');
    assert(existsSync(pagePath), `${slug}: generated page is missing`);
    if (!existsSync(pagePath)) continue;

    const page = readFileSync(pagePath, 'utf8');
    const canonical = `https://jeremyswishermd.com/${slug}/`;
    const guidedSession = guidedSessionSlugs.has(slug);
    assert(program.guidedSession === (guidedSession ? true : undefined), `${slug}: guided-session flag is incorrect`);
    if (program.guidedExerciseOrder !== undefined) {
        const order = program.guidedExerciseOrder;
        assert(Array.isArray(order) && order.length === program.exercises.length
            && new Set(order).size === order.length
            && order.every(index => Number.isInteger(index) && index >= 0 && index < program.exercises.length),
        `${slug}: guided exercise order must include each exercise exactly once`);
    }
    const sessionPayload = page.match(/<script type="application\/json" id="hep-session-data">([^<]*)<\/script>/);
    if (guidedSession) {
        assert(Boolean(sessionPayload), `${slug}: guided-session data is missing or unsafe`);
        if (sessionPayload) {
            try {
                const expected = Object.fromEntries(guidedSessionFields.map(field => [field, program[field]]));
                if (program.guidedExerciseOrder) expected.exercises = program.guidedExerciseOrder.map(index => program.exercises[index]);
                if (program.firstStrengthExercise !== undefined) expected.strengthStartIndex = program.guidedExerciseOrder.indexOf(program.firstStrengthExercise);
                expected.canonical = canonical;
                const timers = prescribedTimerOptions(program);
                if (Object.keys(timers).length) expected.timerOptions = timers;
                const writtenTimers = [...page.matchAll(/ data-hep-card-timer="([^"]+)"/g)].map(match => match[1]);
                const expectedTimers = program.exercises.filter(exercise => timers[exercise.name]).map(exercise => escapeHtml(exercise.name));
                assert(JSON.stringify(writtenTimers) === JSON.stringify(expectedTimers), `${slug}: written exercise timer placement differs from the prescribed options`);
                const options = JSON.parse(readFileSync(join(scriptDirectory, 'hep-workout-options.json'), 'utf8'))[slug];
                assert(Boolean(validateWorkoutOptions(options, program.exercises.length)), `${slug}: workout metadata is invalid`);
                expected.workoutOptions = program.guidedExerciseOrder ? program.guidedExerciseOrder.map(index => options[index]) : options;
                assert(JSON.stringify(JSON.parse(sessionPayload[1])) === JSON.stringify(expected), `${slug}: guided-session instructions differ from maintained program data`);
            } catch {
                assert(false, `${slug}: guided-session data is not valid JSON`);
            }
        }
        assert(page.includes('data-hep-session hidden'), `${slug}: guided session must start hidden until initialized`);
        assert(page.includes('data-hep-save-program') && page.includes('>Save My Program</span>'), `${slug}: missing program shortcut`);
        assert(page.includes('src="../hep-session.js?v=20261226-save1"'), `${slug}: guided-session module is missing`);
        assert(page.includes(`href="${guideStylesHref}"`), `${slug}: current guide stylesheet is missing`);
    } else {
        assert(!sessionPayload && !page.includes('hep-session.js') && !page.includes('hep-session.css'), `${slug}: non-guided page includes guided-session assets`);
    }
    assert(count(page, /<h1\b/g) === 1, `${slug}: expected one h1`);
    assert(page.includes(`class="landing-page hep-page hep-program-${slug}"`), `${slug}: program body class is incorrect`);
    assert(page.includes(`<link rel="canonical" href="${canonical}">`), `${slug}: canonical is incorrect`);
    assert(page.includes(`"datePublished": "${publishedDate}"`), `${slug}: schema published date is incorrect`);
    assert(page.includes(`"dateModified": "${modifiedDate}"`), `${slug}: schema modified date is incorrect`);
    if (program.reviewedDate) {
        assert(page.includes(`"lastReviewed": "${program.reviewedDate}"`), `${slug}: schema reviewed date is incorrect`);
    } else {
        assert(!/lastReviewed|reviewedBy|clinically reviewed|name="author"/i.test(page), `${slug}: attributes an unconfirmed clinical review or author`);
        assert(/class="page-update">[^<]*Clinical review pending/.test(page), `${slug}: missing visible pending-review notice`);
    }
    assert(!page.includes('{{'), `${slug}: unresolved template token`);
    assert(!page.includes('\u2014'), `${slug}: contains an em dash`);

    const renderedProgramFields = [
        'metaDescription',
        'breadcrumb',
        'kicker',
        'h1',
        'summary',
        'authorityTitle',
        'fitIntro',
        'fit',
        'assessFirst',
        'redFlags',
        'programHeading',
        'programIntro',
        'frequency',
        'equipment',
        'checkpoint',
        'goal',
        'responseIntro',
        'green',
        'yellow',
        'red',
        'evaluation'
    ];
    for (const field of renderedProgramFields) {
        assert(page.includes(escapeHtml(program[field])), `${slug}: generated page is stale for ${field}`);
    }

    for (const [field, value] of optionalProgramText(program)) {
        assert(typeof value === 'string' && value.trim() && page.includes(escapeHtml(value)), `${slug}: missing or stale ${field}`);
    }
    for (const [field, marker] of [['sampleWeek', 'class="hep-extra-block hep-week"'], ['nextSteps', 'id="next-steps"']]) {
        assert(page.includes(marker) === Boolean(program[field]), `${slug}: ${field} block does not match the program data`);
    }

    const renderedGroups = [
        ['authorityItems', ['text']],
        ['proof', ['strong', 'span']],
        ['exercises', requiredExerciseFields],
        ['progression', ['title', 'text']],
        ['faqs', ['q', 'a']],
        ['sources', ['href', 'label']],
        ['related', ['href', 'eyebrow', 'title']]
    ];
    for (const [groupName, fields] of renderedGroups) {
        for (const item of program[groupName] || []) {
            for (const field of fields) {
                assert(page.includes(escapeHtml(item[field])), `${slug}: generated page is stale for ${groupName}.${field}`);
            }
        }
    }
    for (const related of program.related || []) {
        for (const optionalField of ['description', 'linkLabel']) {
            if (related[optionalField] !== undefined) {
                assert(page.includes(escapeHtml(related[optionalField])), `${slug}: generated page is stale for related.${optionalField}`);
            }
        }
    }
    for (const item of program.readyItems || []) {
        assert(page.includes(escapeHtml(item)), `${slug}: generated page is stale for readyItems`);
    }

    const idMatches = [...page.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
    const duplicateIds = idMatches.filter((id, index) => idMatches.indexOf(id) !== index);
    assert(duplicateIds.length === 0, `${slug}: duplicate id ${duplicateIds[0]}`);

    for (const [, href] of page.matchAll(/\shref="([^"]+)"/g)) {
        validateLocalHref(href, pagePath, page, slug);
    }

    assert(hub.includes(`href="../${slug}/"`), `${slug}: missing library card`);
    assert(
        sitemap.split(`<loc>${canonical}</loc>`).length - 1 === 1,
        `${slug}: sitemap must contain the canonical exactly once`
    );
}

for (const field of ['seoTitle', 'h1', 'metaDescription']) {
    const values = programs.map(program => program[field]);
    assert(new Set(values).size === values.length, `Home exercise programs contain a duplicate ${field}`);
}

const athleteContinuationPairs = new Map([
    ['ankle-sprain-return-to-sport-exercises', 'lateral-ankle-sprain-exercises'],
    ['patellofemoral-pain-return-to-running-exercises', 'patellofemoral-pain-exercises'],
    ['achilles-tendinopathy-return-to-sport-exercises', 'achilles-tendinopathy-exercises'],
    ['rotator-cuff-return-to-throwing-exercises', 'rotator-cuff-pain-exercises']
]);
const verifiedAthleteVideoIds = new Map([
    ['ankle-sprain-return-to-sport-exercises', 'ga_OAPf6IOI'],
    ['patellofemoral-pain-return-to-running-exercises', 'K3HxB6rAeDo'],
    ['achilles-tendinopathy-return-to-sport-exercises', 'DnxahqgsAEw']
]);
const programsBySlug = new Map(programs.map(program => [program.slug, program]));
for (const [continuationSlug, foundationSlug] of athleteContinuationPairs) {
    const continuation = programsBySlug.get(continuationSlug);
    const foundation = programsBySlug.get(foundationSlug);
    assert(Boolean(continuation), `${continuationSlug}: athlete continuation is missing`);
    assert(Boolean(foundation), `${foundationSlug}: foundation program is missing`);
    assert(
        continuation?.related.some(item => item.href === `../${foundationSlug}/`),
        `${continuationSlug}: missing foundation-program link`
    );
    assert(
        foundation?.related.some(item => item.href === `../${continuationSlug}/`),
        `${foundationSlug}: missing reciprocal athlete-progression link`
    );
    assert(
        [continuation?.summary, ...(continuation?.readyItems || []), ...(continuation?.faqs || []).map(item => item.a)]
            .some(value => /does not independently|not independent|does not.*clear/i.test(value || '')),
        `${continuationSlug}: must distinguish progression from independent medical clearance`
    );
    if (verifiedAthleteVideoIds.has(continuationSlug)) {
        assert(continuation?.video?.id === verifiedAthleteVideoIds.get(continuationSlug),
            `${continuationSlug}: missing its verified diagnosis-specific E3 Rehab video`);
    }
}

assert(!hub.includes('\u2014'), 'Home exercise library contains an em dash');
assert(
    hub.includes('beginner and advanced describe exercise demand, not arthritis severity'),
    'Home exercise library must explain the knee OA beginner and advanced labels'
);
assert(count(hub, /class="program-card"/g) === programs.length, 'Library card count does not match program count');
assert(hub.includes(`"numberOfItems": ${programs.length}`), 'Library ItemList count does not match program count');

const cardSlugs = [...hub.matchAll(/<a class="program-card"[^>]*href="\.\.\/([a-z0-9-]+)\/"/g)]
    .map((match) => match[1]);
const programCardRecords = [...hub.matchAll(/<a class="program-card"([^>]*)>([\s\S]*?)<\/a>/g)]
    .map((match) => {
        const attributes = match[1];
        const body = match[2];
        const slug = attributes.match(/href="\.\.\/([a-z0-9-]+)\/"/)?.[1] || '';
        const aliases = attributes.match(/data-program-search="([^"]+)"/)?.[1] || '';
        const audiences = (attributes.match(/data-program-audience="([^"]+)"/)?.[1] || '')
            .split(/\s+/)
            .filter(Boolean);
        const title = body.match(/<h3>([\s\S]*?)<\/h3>/)?.[1] || '';
        const label = body.match(/class="program-card-label">([^<]+)</)?.[1] || '';
        return {
            title,
            label,
            aliases,
            audiences,
            exerciseCount: Number(attributes.match(/data-exercise-count="(\d+)"/)?.[1]),
            body,
            searchEntry: createProgramSearchCard(title, label, aliases, audiences.join(' ')).words,
            slug
        };
    });
const programCardsBySlug = new Map(programCardRecords.map(card => [card.slug, card]));
const itemListEntries = [...hub.matchAll(
    /\{\s*"@type":\s*"ListItem",\s*"position":\s*(\d+),\s*"name":\s*"[^"]+",\s*"url":\s*"https:\/\/jeremyswishermd\.com\/([a-z0-9-]+)\/"\s*\}/g
)].map((match) => ({ position: Number.parseInt(match[1], 10), slug: match[2] }));
const itemListSlugs = itemListEntries.map((entry) => entry.slug);

assert(cardSlugs.length === programs.length, 'Library card slug count does not match program count');
assert(new Set(cardSlugs).size === cardSlugs.length, 'Library contains a duplicate program card');
assert(programCardRecords.length === programs.length, 'Library searchable card count does not match program count');
assert(programCardsBySlug.size === programCardRecords.length, 'Library contains a duplicate searchable program card');
assert(itemListEntries.length === programs.length, 'Library ItemList entry count does not match program count');
assert(new Set(itemListSlugs).size === itemListSlugs.length, 'Library ItemList contains a duplicate program');
assert(
    itemListEntries.every((entry, index) => entry.position === index + 1),
    'Library ItemList positions must be continuous and start at one'
);
assert(
    cardSlugs.every((slug, index) => itemListSlugs[index] === slug),
    'Library ItemList order does not match the visible program-card order'
);

for (const program of programs) {
    const card = programCardsBySlug.get(program.slug);
    assert(Boolean(card), `${program.slug}: missing searchable library card`);
    if (!card) continue;

    assert(card.body.includes(planOverview(program)), `${program.slug}: regenerate the library plan overview`);
    assert(card.exerciseCount === program.exercises.length, `${program.slug}: regenerate the library exercise count`);
    const hasVideoCue = card.body.includes('Video available');
    assert(
        card.body.includes('Guided session · ') === guidedSessionSlugs.has(program.slug),
        `${program.slug}: library guided-session cue does not match guided programs`
    );
    assert(
        hasVideoCue === Boolean(program.video),
        `${program.slug}: library video cue does not match hep-programs.json`
    );

    const expectedAudiences = [...(program.audiences || [])].sort();
    const cardAudiences = [...card.audiences].sort();
    assert(
        JSON.stringify(cardAudiences) === JSON.stringify(expectedAudiences),
        `${program.slug}: library audience metadata does not match hep-programs.json`
    );

    assert(card.label, `${program.slug}: missing visible card label`);
    for (const title of [card.title, card.label, program.shortTitle, program.title, program.h1, program.seoTitle]) {
        assert(programSearchEntryMatches(card.searchEntry, getProgramSearchTokens(title)),
            `${program.slug}: the published title "${title}" does not return the program`);
    }
}

const athletePrograms = programs.filter(program => program.audiences?.includes('athlete'));
assert(athletePrograms.length === 12, 'Expected twelve athlete programs');
assert(
    programCardRecords.filter(card => card.audiences.includes('athlete')).length === athletePrograms.length,
    'Athlete filter count does not match athlete program metadata'
);
assert(
    hub.includes(`Only athlete and return-to-sport programs <span data-program-audience-count>(${athletePrograms.length})</span>`),
    'Library athlete-filter count is stale'
);

const expectedVideoCueCount = programs.filter(program => Boolean(program.video)).length;
assert(
    programCardRecords.filter(card => card.body.includes('Video available')).length === expectedVideoCueCount,
    'Library video cue count does not match hep-programs.json'
);

const broadSearchExpectations = [
    ['knee pain', [
        'osgood-schlatter-exercises',
        'knee-osteoarthritis-exercises',
        'knee-osteoarthritis-advanced-exercises',
        'patellofemoral-pain-exercises',
        'patellofemoral-pain-return-to-running-exercises',
        'patellar-tendinopathy-exercises',
        'meniscus-tear-rehabilitation-exercises',
        'advanced-meniscus-rehabilitation-exercises',
        'iliotibial-band-syndrome-exercises'
    ]],
    ['front knee pain', ['osgood-schlatter-exercises', 'patellofemoral-pain-exercises', 'patellofemoral-pain-return-to-running-exercises', 'patellar-tendinopathy-exercises']],
    ['hamstring pain', ['hamstring-strain-exercises', 'proximal-hamstring-tendinopathy-exercises']],
    ['meniscus pain', ['meniscus-tear-rehabilitation-exercises', 'advanced-meniscus-rehabilitation-exercises']],
    ['shoulder pain', ['rotator-cuff-pain-exercises', 'rotator-cuff-return-to-throwing-exercises', 'adhesive-capsulitis-exercises', 'shoulder-osteoarthritis-exercises']],
    ['elbow pain', ['lateral-elbow-tendinopathy-exercises', 'medial-elbow-tendinopathy-exercises']],
    ['hip pain', ['gluteal-tendinopathy-exercises', 'hip-osteoarthritis-exercises']],
    ['thumb pain', ['thumb-cmc-osteoarthritis-exercises', 'de-quervain-tenosynovitis-exercises']],
    ['heel pain', ['achilles-tendinopathy-exercises', 'insertional-achilles-tendinopathy-exercises', 'plantar-fasciitis-exercises']],
    ['ankle pain', [
        'chronic-ankle-instability-exercises',
        'achilles-tendinopathy-exercises',
        'lateral-ankle-sprain-exercises',
        'ankle-sprain-return-to-sport-exercises',
        'peroneal-tendinopathy-exercises',
        'tibialis-posterior-tendinopathy-exercises'
    ]],
    ['foot pain', ['plantar-fasciitis-exercises', 'tibialis-posterior-tendinopathy-exercises']],
    ['back ache', ['low-back-pain-exercises']]
];

for (const [query, expectedSlugs] of broadSearchExpectations) {
    const tokens = getProgramSearchTokens(query);
    for (const slug of expectedSlugs) {
        assert(slugs.has(slug), `Search expectation for "${query}" references unknown program ${slug}`);
        const card = programCardsBySlug.get(slug);
        assert(
            Boolean(card) && programSearchEntryMatches(card.searchEntry, tokens),
            `${slug}: broad search "${query}" would under-return`
        );
    }
}

const exactSearchExpectations = [
    ['gastrocnemius strain', ['calf-strain-exercises']],
    ['recurrent ankle sprains', ['chronic-ankle-instability-exercises']],
    ['adductor related groin pain', ['adductor-related-groin-pain-exercises']],
    ['Osgood-Schlatter', ['osgood-schlatter-exercises']],
    ['glenohumeral arthritis', ['shoulder-osteoarthritis-exercises']],
    ['postoperative shoulder arthritis', []],
    ['new calf swelling', []],
    ['torn adductor', []],
    ['insertional achilles', ['insertional-achilles-tendinopathy-exercises']],
    ['proximal hamstring', ['proximal-hamstring-tendinopathy-exercises']],
    ['return to throwing', ['rotator-cuff-return-to-throwing-exercises']],
    ['hamstring strain', ['hamstring-strain-exercises']],
    ['shoulder pain', ['rotator-cuff-pain-exercises', 'rotator-cuff-return-to-throwing-exercises', 'adhesive-capsulitis-exercises', 'shoulder-osteoarthritis-exercises']],
    ['back pain', ['low-back-pain-exercises']],
    ['operative meniscus rehab', []],
    ['specific low back pain', []],
    ['post-op meniscus rehab', []],
    ['child knee pain', []],
    ['nonoperative meniscus rehab', ['meniscus-tear-rehabilitation-exercises', 'advanced-meniscus-rehabilitation-exercises']],
    ['non-operative meniscus rehab', ['meniscus-tear-rehabilitation-exercises', 'advanced-meniscus-rehabilitation-exercises']],
    ['non specific low back pain', ['low-back-pain-exercises']]
];

for (const [query, expectedSlugs] of exactSearchExpectations) {
    const tokens = getProgramSearchTokens(query);
    const matchingSlugs = programCardRecords
        .filter(card => programSearchEntryMatches(card.searchEntry, tokens))
        .map(card => card.slug);
    assert(
        matchingSlugs.join('|') === expectedSlugs.join('|'),
        `Search "${query}" returned ${matchingSlugs.join(', ') || 'no programs'} instead of ${expectedSlugs.join(', ') || 'no programs'}`
    );
}

if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
} else {
    console.log(`Validated ${programs.length} home exercise programs, generated pages, library cards, search aliases, video cues, dates, local relationships, and sitemap entries.`);
}
