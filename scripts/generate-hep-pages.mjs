import { guideStyles, guideStylesFile, guideStylesHref } from './hep-styles.mjs';
import { planOverview } from './hep-library.mjs';
import { GUIDED_PROGRAM_SLUGS } from '../hep-session.js';
import { prescribedTimerOptions } from './hep-timer-presets.mjs';
import { validateWorkoutOptions } from '../hep-workout.js';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const root = resolve(scriptDirectory, '..');
writeFileSync(join(root, guideStylesFile), guideStyles);
const template = readFileSync(join(scriptDirectory, 'hep-page.template'), 'utf8');
const programs = JSON.parse(readFileSync(join(scriptDirectory, 'hep-programs.json'), 'utf8'));
const workoutOptions = JSON.parse(readFileSync(join(scriptDirectory, 'hep-workout-options.json'), 'utf8'));
const siteRoot = 'https://jeremyswishermd.com';
const youtubeIdPattern = /^[A-Za-z0-9_-]{11}$/;
const guidedSessionSlugs = new Set(GUIDED_PROGRAM_SLUGS);

function renderGuidedSessionData(program, canonical, timerOptions) {
    const fields = ['slug', 'title', 'fitIntro', 'programIntro', 'frequency', 'equipment', 'checkpoint', 'goal', 'responseIntro', 'green', 'yellow', 'red', 'exercises', 'sessionHints'];
    const data = Object.fromEntries(fields.map(field => [field, program[field]]));
    if (program.guidedExerciseOrder) data.exercises = program.guidedExerciseOrder.map(index => program.exercises[index]);
    if (program.firstStrengthExercise !== undefined) {
        const index = program.guidedExerciseOrder?.indexOf(program.firstStrengthExercise);
        if (!(index > 0)) throw new Error('Invalid strength shortcut for ' + program.slug);
        data.strengthStartIndex = index;
    }
    data.canonical = canonical;
    if (Object.keys(timerOptions).length) data.timerOptions = timerOptions;
    const options = validateWorkoutOptions(workoutOptions[program.slug], program.exercises.length);
    if (!options) throw new Error('Invalid workout options for ' + program.slug);
    data.workoutOptions = program.guidedExerciseOrder ? program.guidedExerciseOrder.map(index => options[index]) : options;
    // JSON remains data even if a future exercise cue contains an HTML delimiter.
    const serialized = JSON.stringify(data).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e').replaceAll('&', '\\u0026');
    return '                    <section id="guided-session" class="hep-session no-print" data-hep-session hidden></section>\n'
        + '                    <script type="application/json" id="hep-session-data">' + serialized + '</script>';
}

function formatDate(value, slug, fieldName) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw new Error('Invalid ' + fieldName + ' for ' + slug + ': expected YYYY-MM-DD');
    }

    const date = new Date(value + 'T00:00:00Z');
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
        throw new Error('Invalid ' + fieldName + ' for ' + slug + ': ' + value);
    }

    return new Intl.DateTimeFormat('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC'
    }).format(date);
}

function escapeHtml(value) {
    return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

function renderAuthorityItems(items) {
    return items.map((item) => [
        '                            <li>',
        '                                <span class="material-symbols-outlined" aria-hidden="true" data-icon="' + escapeHtml(item.icon) + '"></span>',
        '                                <span>' + escapeHtml(item.text) + '</span>',
        '                            </li>'
    ].join('\n')).join('\n');
}

function renderProofItems(items) {
    return items.map((item) =>
        '                <li class="proof-stat"><strong>' + escapeHtml(item.strong) + '</strong><span>' + escapeHtml(item.span) + '</span></li>'
    ).join('\n');
}

function renderExercises(items, timerOptions) {
    return items.map((item, index) => [
        '                            <li class="exercise-item">',
        '                                <span class="exercise-number" aria-hidden="true">' + String(index + 1).padStart(2, '0') + '</span>',
        '                                <div class="exercise-content">',
        '                                    <div class="exercise-heading">',
        '                                        <div><span class="sr-only">Exercise ' + (index + 1) + '</span><h3>' + escapeHtml(item.name) + '</h3></div>',
        '                                        <span class="exercise-frequency">' + escapeHtml(item.frequency) + '</span>',
        '                                    </div>',
        '                                    <p class="exercise-dose"><strong>Dose</strong><span>' + escapeHtml(item.dose) + '</span></p>',
        '                                    <p class="exercise-instructions">' + escapeHtml(item.how) + '</p>',
        ...(timerOptions[item.name] ? ['                                    <div class="no-print" data-hep-card-timer="' + escapeHtml(item.name) + '"></div>'] : []),
        '                                    <div class="exercise-cues">',
        '                                        <div><strong>Make it easier</strong><p>' + escapeHtml(item.easier) + '</p></div>',
        '                                        <div><strong>Progress it</strong><p>' + escapeHtml(item.harder) + '</p></div>',
        '                                    </div>',
        '                                    <p class="print-only print-exercise-prescription"><strong>My starting dose or notes</strong><span aria-hidden="true"></span></p>',
        '                                </div>',
        '                            </li>'
    ].join('\n')).join('\n');
}

function renderProgression(items) {
    return items.map((item) => [
        '                            <li class="care-step">',
        '                                <div><h3>' + escapeHtml(item.title) + '</h3><p>' + escapeHtml(item.text) + '</p>'
            + (item.calfWork ? '<p><strong>Calf work:</strong> ' + escapeHtml(item.calfWork) + '</p>' : '') + '</div>',
        '                            </li>'
    ].join('\n')).join('\n');
}

function renderReadyItems(items) {
    return items.map((item) => '                            <li>' + escapeHtml(item) + '</li>').join('\n');
}

function renderLabeledItems(items) {
    return items.map((item) =>
        '                                <li><strong>' + escapeHtml(item.label) + '</strong> ' + escapeHtml(item.text) + '</li>'
    ).join('\n');
}

// Optional blocks. A program without one leaves no trace of it on the page.
function renderLoadGuide(guide) {
    if (!guide) return '';
    return [
        '                        <div class="hep-extra-block">',
        '                            <h3>' + escapeHtml(guide.title) + '</h3>',
        '                            <ul class="option-list">',
        renderLabeledItems(guide.items),
        '                            </ul>',
        '                        </div>'
    ].join('\n');
}

function renderSampleWeek(week) {
    if (!week) return '';
    return [
        '                        <div class="hep-extra-block hep-week">',
        '                            <h3>' + escapeHtml(week.title) + '</h3>',
        '                            <p>' + escapeHtml(week.intro) + '</p>',
        '                            <dl>',
        ...week.days.map((item) => '                                <div><dt>' + escapeHtml(item.day) + '</dt><dd>' + escapeHtml(item.text) + '</dd></div>'),
        '                            </dl>',
        '                        </div>',
        '                        <div class="hep-extra-block">',
        '                            <h3>' + escapeHtml(week.restTitle) + '</h3>',
        '                            <p>' + escapeHtml(week.restIntro) + '</p>',
        '                            <ul class="option-list">',
        renderLabeledItems(week.rest),
        '                            </ul>',
        '                        </div>'
    ].join('\n');
}

function renderNextSteps(next) {
    if (!next) return '';
    return [
        '',
        '                    <section class="content-section print-secondary" id="next-steps" aria-labelledby="next-steps-title">',
        '                        <p class="section-label">Next steps</p>',
        '                        <h2 id="next-steps-title">' + escapeHtml(next.title) + '</h2>',
        '                        <p class="section-intro">' + escapeHtml(next.intro) + '</p>',
        '                        <div class="topic-grid">',
        ...next.checks.map((item) => '                            <div class="topic-card"><span class="material-symbols-outlined" aria-hidden="true" data-icon="' + escapeHtml(item.icon) + '"></span><h3>' + escapeHtml(item.title) + '</h3><p>' + escapeHtml(item.text) + '</p></div>'),
        '                        </div>',
        '                        <div class="hep-extra-block">',
        '                            <h3>' + escapeHtml(next.optionsTitle) + '</h3>',
        '                            <ul class="option-list">',
        renderLabeledItems(next.options),
        '                            </ul>',
        '                            <a class="text-link" href="' + escapeHtml(next.link.href) + '">' + escapeHtml(next.link.label) + '</a>',
        '                        </div>',
        '                    </section>'
    ].join('\n');
}

function renderTrackerRows({ slug, trackerWeeks = 6 }) {
    if (![6, 8].includes(trackerWeeks)) throw new Error('Invalid trackerWeeks for ' + slug);
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
        .map(day => `<span title="${day}">${day[0]}</span>`).join('');
    return Array.from({ length: trackerWeeks }, (_, index) => {
        const week = index + 1;
        const sessions = [1, 2, 3].map(session =>
            `<td><input type="checkbox" aria-label="Week ${week} session ${session}"></td>`
        ).join('');
        return `                                <tr><th scope="row">${week}</th>${sessions}<td class="daily-checks">${days}</td><td></td></tr>`;
    }).join('\n');
}

function renderFaqs(items) {
    return items.map((item) =>
        '                        <details class="faq-item"><summary>' + escapeHtml(item.q) + '</summary><p>' + escapeHtml(item.a) + '</p></details>'
    ).join('\n');
}

function renderSources(items) {
    return items.map((item) =>
        '                                <li><a href="' + escapeHtml(item.href) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(item.label) + '<span class="sr-only"> (opens in a new tab)</span></a></li>'
    ).join('\n');
}

function renderRelated(items) {
    return items.map((item) => [
        '                    <a class="related-card" href="' + escapeHtml(item.href) + '">',
        '                        <span>' + escapeHtml(item.eyebrow) + '</span><strong>' + escapeHtml(item.title) + '</strong>',
        item.description ? '                        <p>' + escapeHtml(item.description) + '</p>' : '',
        '                        <span class="related-link">' + escapeHtml(item.linkLabel || 'Open guide') + ' <span class="material-symbols-outlined" aria-hidden="true" data-icon="arrow_forward"></span></span>',
        '                    </a>'
    ].filter(Boolean).join('\n')).join('\n');
}

function validateVideo({ video, slug, exercises }) {
    if (!video) return;

    for (const field of ['id', 'title', 'description', 'caution']) {
        if (typeof video[field] !== 'string' || !video[field].trim()) {
            throw new Error('Invalid video.' + field + ' for ' + slug);
        }
    }

    if (!youtubeIdPattern.test(video.id)) {
        throw new Error('Invalid YouTube video ID for ' + slug + ': ' + video.id);
    }

    if (video.exercise !== undefined && (!exercises.some(item => item.name === video.exercise)
        || !Number.isInteger(video.startSeconds) || !Number.isInteger(video.endSeconds))) {
        throw new Error('A movement demonstration needs a matching exercise and a timed segment for ' + slug);
    }

    if (video.startSeconds !== undefined || video.endSeconds !== undefined) {
        if (
            !Number.isInteger(video.startSeconds)
            || !Number.isInteger(video.endSeconds)
            || video.startSeconds < 0
            || video.endSeconds <= video.startSeconds
        ) {
            throw new Error('Invalid YouTube chapter timing for ' + slug);
        }
    }

    if (video.related) {
        if (
            typeof video.related.href !== 'string'
            || !/^\.\.\/[a-z0-9-]+\/(?:#[a-z0-9-]+)?$/.test(video.related.href)
            || typeof video.related.label !== 'string'
            || !video.related.label.trim()
        ) {
            throw new Error('Invalid related video link for ' + slug);
        }
    }
}

function renderJumpLinks(program, indentation) {
    const links = [
        '<a href="#fit">Is this for me?</a>',
        program.guidedSession === true && '<a href="#guided-session" data-hep-launch hidden>Guided session</a>',
        program.video && '<a href="#video">Video</a>',
        '<a href="#program">The program</a>',
        '<a href="#response">Symptom rules</a>',
        '<a href="#progress">Progression</a>',
        program.nextSteps && '<a href="#next-steps">After 12 weeks</a>',
        '<a href="#sources">Evidence</a>'
    ];
    return links.filter(Boolean).map(link => indentation + link).join('\n');
}

function chapterTime(seconds) {
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

function renderVideoSection(video) {
    if (!video) return '';

    const demonstration = Boolean(video.exercise);
    const heading = demonstration ? escapeHtml(video.exercise) + ' demonstration' : 'See the movement principles in context.';
    const guidance = demonstration
        ? '                        <p class="section-intro" id="video-guidance">' + escapeHtml(video.caution) + ' The written program below remains the prescription.</p>'
        : '                        <p class="section-intro">The written program below remains the prescription. This independent third-party video adds a visual explanation of the condition and common exercise options.</p>';
    const describedBy = demonstration ? ' aria-describedby="video-guidance"' : '';
    const chapterQuery = Number.isInteger(video.startSeconds) ? '&t=' + video.startSeconds + 's' : '';
    const watchUrl = 'https://www.youtube.com/watch?v=' + video.id + chapterQuery;
    const timingAttributes = Number.isInteger(video.startSeconds)
        ? ' data-video-start="' + video.startSeconds + '" data-video-end="' + video.endSeconds + '"'
        : '';
    const relatedLink = video.related
        ? '                            <a class="text-link video-evidence-link" href="' + escapeHtml(video.related.href) + '">' + escapeHtml(video.related.label) + '</a>'
        : '';

    return [
        '                    <section class="content-section no-print video-section" id="video" aria-labelledby="video-section-title">',
        '                        <p class="section-label">Optional video companion</p>',
        '                        <h2 id="video-section-title">' + heading + '</h2>',
        guidance,
        '                        <figure class="video-resource" data-video-resource data-video-id="' + escapeHtml(video.id) + '" data-video-title="' + escapeHtml(video.title) + '"' + timingAttributes + '>',
        '                            <div class="video-stage" data-video-stage>',
        '                                <div class="video-facade">',
        '                                    <p class="video-facade-label">E3 Rehab video</p>',
        '                                    <h3>' + escapeHtml(video.title) + '</h3>',
        '                                    <p class="video-facade-byline">Third-party educational resource</p>',
        '                                    <button class="video-load-button" type="button" data-load-video data-analytics-event="exercise_video_load"' + describedBy + '>',
        '                                        <span class="video-play-mark" aria-hidden="true"></span>',
        '                                        <span>Load video player</span>',
        '                                    </button>',
        '                                    <p class="video-privacy-note">YouTube content does not load until you choose this button.</p>',
        '                                </div>',
        '                            </div>',
        '                            <figcaption class="video-caption">',
        '                                <p>' + escapeHtml(video.description) + '</p>',
        timingAttributes ? '                                <p>Suggested ' + (demonstration ? 'clip' : 'chapter') + ' from ' + chapterTime(video.startSeconds) + ' to ' + chapterTime(video.endSeconds) + '. YouTube may keep playing after this section.</p>' : '',
        '                                <a class="text-link" href="' + escapeHtml(watchUrl) + '" target="_blank" rel="noopener noreferrer">Watch on YouTube<span class="sr-only"> (opens in a new tab)</span></a>',
        '                            </figcaption>',
        '                        </figure>',
        '                        <p class="sr-only" data-video-status role="status" aria-live="polite"></p>',
        '                        <div class="video-use-note">',
        '                            <strong>Use with this program</strong>',
        demonstration
            ? '                            <p>Use the clip to check technique. Follow the <a href="#program">written exercises</a> for how much to do and when to progress. Skip extra exercises and promotions in the full video.</p>'
            : '                            <p>Use this video for education and technique, not as a second exercise program. Follow the exercises, dose, progression, and symptom rules on this page. Video examples are options, not additions. Links or promotions inside the video are provided by E3 Rehab and are not part of this program. ' + escapeHtml(video.caution) + '</p>',
        relatedLink,
        '                        </div>',
        '                    </section>'
    ].filter(Boolean).join('\n');
}

function renderVideoPrintNote(video) {
    if (!video) return '';

    return '                        <p><strong>Optional video:</strong> An E3 Rehab technique companion is available in the full online guide listed above.</p>';
}

function buildSchema(program) {
    const canonical = siteRoot + '/' + program.slug + '/';
    return {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'MedicalWebPage',
                '@id': canonical + '#webpage',
                url: canonical,
                name: program.seoTitle + ' | Jeremy Swisher, MD',
                description: program.metaDescription,
                inLanguage: 'en-US',
                datePublished: program.publishedDate || '2026-07-17',
                dateModified: program.modifiedDate || program.reviewedDate,
                lastReviewed: program.reviewedDate,
                ...(program.reviewedDate && {
                    author: { '@id': siteRoot + '/#jeremy-swisher' },
                    reviewedBy: { '@id': siteRoot + '/#jeremy-swisher' }
                }),
                medicalAudience: { '@type': 'MedicalAudience', audienceType: 'Patient' },
                about: { '@id': canonical + '#condition' },
                mainEntity: { '@id': canonical + '#exercise-plan' },
                breadcrumb: { '@id': canonical + '#breadcrumb' }
            },
            {
                '@type': 'ExercisePlan',
                '@id': canonical + '#exercise-plan',
                name: program.title,
                description: program.summary,
                url: canonical,
                about: { '@id': canonical + '#condition' },
                activityFrequency: program.frequency
            },
            {
                '@type': 'MedicalCondition',
                '@id': canonical + '#condition',
                name: program.conditionName
            },
            {
                '@type': 'BreadcrumbList',
                '@id': canonical + '#breadcrumb',
                itemListElement: [
                    { '@type': 'ListItem', position: 1, name: 'Home', item: siteRoot + '/' },
                    { '@type': 'ListItem', position: 2, name: 'Home Exercise Programs', item: siteRoot + '/home-exercise-programs/' },
                    { '@type': 'ListItem', position: 3, name: program.breadcrumb, item: canonical }
                ]
            },
            {
                '@type': 'Person',
                '@id': siteRoot + '/#jeremy-swisher',
                name: 'Jeremy R. Swisher',
                honorificSuffix: 'MD',
                jobTitle: 'Primary Care Sports Medicine Physician',
                url: siteRoot + '/',
                worksFor: {
                    '@type': 'Organization',
                    name: 'UCLA Health',
                    url: 'https://www.uclahealth.org/'
                },
                sameAs: ['https://www.uclahealth.org/providers/jeremy-swisher']
            }
        ]
    };
}

for (const program of programs) {
    if (program.guidedSession !== undefined && typeof program.guidedSession !== 'boolean') {
        throw new Error('Invalid guidedSession flag for ' + program.slug);
    }
    if (program.guidedSession && !guidedSessionSlugs.has(program.slug)) {
        throw new Error('Guided sessions are not configured for ' + program.slug);
    }
    if (program.guidedExerciseOrder !== undefined) {
        const order = program.guidedExerciseOrder;
        if (!Array.isArray(order) || order.length !== program.exercises.length
            || new Set(order).size !== order.length
            || !order.every(index => Number.isInteger(index) && index >= 0 && index < program.exercises.length)) {
            throw new Error('Invalid guided exercise order for ' + program.slug);
        }
    }
    const canonical = siteRoot + '/' + program.slug + '/';
    const guidedSession = program.guidedSession === true;
    const timerOptions = prescribedTimerOptions(program);
    const reviewedDate = program.reviewedDate && formatDate(program.reviewedDate, program.slug, 'reviewedDate');
    const displayDate = reviewedDate || formatDate(program.publishedDate, program.slug, 'publishedDate');
    const modifiedDate = program.modifiedDate || program.reviewedDate;
    const formattedModifiedDate = formatDate(modifiedDate, program.slug, 'modifiedDate');
    // When a page changed after its clinical review, say so instead of letting
    // the review date vouch for later wording.
    const updatedAfterReview = Boolean(reviewedDate) && modifiedDate !== program.reviewedDate;
    formatDate(program.publishedDate || '2026-07-17', program.slug, 'publishedDate');
    validateVideo(program);
    const afterReviewNote = reviewedDate && program.reviewedDate < '2026-09-08'
        && program.sources.some(source => source.href?.includes('oa-guideline-summary-2026.pdf'))
        ? ' The 2026 American College of Rheumatology summary was added after that review.' : '';
    const replacements = {
        PAGE_CLASS: 'hep-program-' + program.slug,
        PRINT_BUTTON_CLASS: guidedSession ? 'btn-outline' : 'btn-primary',
        SESSION_NOJS: guidedSession ? ',[data-hep-launch]' : '',
        GUIDE_STYLE_HREF: guideStylesHref,
        SESSION_LAUNCH: guidedSession ? '                            <a href="#guided-session" class="btn btn-primary" data-hep-launch data-hep-launch-start hidden>Start a guided session</a>' : '',
        SESSION_SECTION: guidedSession ? renderGuidedSessionData(program, canonical, timerOptions) : '',
        // Prioritize the readable guide and its fonts over the optional interactive session.
        SESSION_SCRIPT: guidedSession ? '    <script type="module" fetchpriority="low" src="../hep-session.js?v=20261226-save1"></script>' : '',
        TITLE: program.title,
        SEO_TITLE: program.seoTitle,
        SHORT_TITLE: program.shortTitle,
        SLUG: program.slug,
        META_DESCRIPTION: program.metaDescription,
        CANONICAL: canonical,
        DATE_LINE: reviewedDate
            ? 'Clinically reviewed ' + displayDate + (updatedAfterReview ? '. Page updated ' + formattedModifiedDate + '.' : '') + afterReviewNote
            : 'Published ' + displayDate + (modifiedDate !== program.publishedDate ? '. Page updated ' + formattedModifiedDate : '') + '. Clinical review pending.',
        PRINT_REVIEW_STATUS: reviewedDate ? '' : ' · Clinical review pending',
        DATE_LABEL: reviewedDate ? 'Clinical review' : 'Published',
        DISPLAY_DATE: displayDate,
        SOURCE_DATE_LINE: reviewedDate ? 'Last clinical review: ' + displayDate : 'Published ' + displayDate,
        MODIFIED_DATE_ISO: modifiedDate,
        REVIEWED_DATE: reviewedDate || '',
        SCHEMA: JSON.stringify(buildSchema(program), null, 2).split('\n').map((line) => '    ' + line).join('\n'),
        BREADCRUMB: program.breadcrumb,
        KICKER: program.kicker,
        H1: program.h1,
        SUMMARY: program.summary,
        PROGRAM_LEVEL: program.programLevel || 'Starter program',
        AUTHORITY_TITLE: program.authorityTitle,
        AUTHORITY_ITEMS: renderAuthorityItems(program.authorityItems),
        PROOF_ITEMS: renderProofItems(program.proof),
        FIT_INTRO: program.fitIntro,
        FIT: program.fit,
        ASSESS_FIRST: program.assessFirst,
        RED_FLAGS: program.redFlags,
        PROGRAM_HEADING: program.programHeading,
        PROGRAM_INTRO: program.programIntro,
        FREQUENCY: program.frequency,
        EQUIPMENT: program.equipment,
        CHECKPOINT: program.checkpoint,
        GOAL: program.goal,
        EXERCISES: renderExercises(program.exercises, timerOptions),
        OPTIONAL_LOAD_GUIDE: renderLoadGuide(program.loadGuide),
        OPTIONAL_PROGRESS_INTRO: program.progressIntro ? '                            <p class="section-intro">' + escapeHtml(program.progressIntro) + '</p>' : '',
        OPTIONAL_SAMPLE_WEEK: renderSampleWeek(program.sampleWeek),
        OPTIONAL_NEXT_STEPS: renderNextSteps(program.nextSteps),
        MOBILE_JUMP_LINKS: renderJumpLinks(program, '                                '),
        DESKTOP_JUMP_LINKS: renderJumpLinks(program, '                '),
        VIDEO_SECTION: renderVideoSection(program.video),
        VIDEO_PRINT_NOTE: renderVideoPrintNote(program.video),
        RESPONSE_INTRO: program.responseIntro,
        GREEN: program.green,
        YELLOW: program.yellow,
        RED: program.red,
        PROGRESSION: renderProgression(program.progression),
        READY_ITEMS: renderReadyItems(program.readyItems),
        EVALUATION: program.evaluation,
        TRACKER_ROWS: renderTrackerRows(program),
        FAQS: renderFaqs(program.faqs),
        SOURCES: renderSources(program.sources),
        SOURCE_COUNT: String(program.sources.length),
        RELATED: renderRelated(program.related)
    };

    let output = template.replace(/^[ \t]*\{\{#REVIEWED\}\}\r?\n([\s\S]*?)^[ \t]*\{\{\/REVIEWED\}\}\r?\n/gm,
        (_, section) => reviewedDate ? section : '');
    for (const [token, value] of Object.entries(replacements)) {
        if (value === '' && /^(?:SESSION|OPTIONAL)_/.test(token)) {
            if (token === 'SESSION_SECTION') output = output.replace('{{SESSION_SECTION}}\n\n', '');
            output = output.replace(new RegExp('^[ \\t]*\\{\\{' + token + '\\}\\}\\r?\\n', 'gm'), '');
        }
        output = output.replaceAll('{{' + token + '}}', escapeHtml(value));
    }

    const htmlTokens = [
        'SESSION_LAUNCH',
        'SESSION_SECTION',
        'SESSION_SCRIPT',
        'SCHEMA',
        'AUTHORITY_ITEMS',
        'PROOF_ITEMS',
        'EXERCISES',
        'OPTIONAL_LOAD_GUIDE',
        'OPTIONAL_PROGRESS_INTRO',
        'OPTIONAL_SAMPLE_WEEK',
        'OPTIONAL_NEXT_STEPS',
        'MOBILE_JUMP_LINKS',
        'DESKTOP_JUMP_LINKS',
        'VIDEO_SECTION',
        'VIDEO_PRINT_NOTE',
        'PROGRESSION',
        'READY_ITEMS',
        'TRACKER_ROWS',
        'FAQS',
        'SOURCES',
        'RELATED'
    ];
    for (const token of htmlTokens) {
        output = output.replaceAll(escapeHtml(replacements[token]), replacements[token]);
    }

    if (output.includes('{{')) {
        throw new Error('Unresolved template token in ' + program.slug);
    }

    const outputDirectory = join(root, program.slug);
    mkdirSync(outputDirectory, { recursive: true });
    // Keep the template readable without shipping its indentation on every guide.
    // Preserve line breaks, text, and the whitespace between inline elements.
    const html = output.replace(/^ +(?=<)/gm, '');
    writeFileSync(join(outputDirectory, 'index.html'), html);
}

// Keep the visible video cue, schedule and equipment synchronized with the full plans.
const libraryPath = join(root, 'home-exercise-programs/index.html');
const guides = new Map(programs.map(program => [program.slug, program]));
const library = readFileSync(libraryPath, 'utf8').replace(
    /(<a class="program-card"[^>]*href="\.\.\/([a-z0-9-]+)\/">[\s\S]*?<\/p>)(?:\s*<dl class="plan-overview">[\s\S]*?<\/dl>)?/g,
    (_, head, slug) => {
        const program = guides.get(slug);
        const cue = program.video ? ' <span class="program-video-cue">Video available</span>' : '';
        const card = head
            .replace(/(?: data-exercise-count="\d+")? href=/, ` data-exercise-count="${program.exercises.length}" href=`)
            .replace(/(?: <span class="program-video-cue">[^<]*<\/span>)?<\/p>$/, cue + '</p>');
        return card + '\n        ' + planOverview(program);
    }
);
writeFileSync(libraryPath, library);

const sharePath = join(root, 'share-program/index.html');
const shareData = JSON.stringify(programs.map(({ slug, title }) => ({ slug, title })))
    .replaceAll('<', '\\u003c').replaceAll('>', '\\u003e').replaceAll('&', '\\u0026');
const shareOptions = programs.map(program => `                            <option value="${escapeHtml(program.slug)}" id="program=${escapeHtml(program.slug)}">${escapeHtml(program.title)}</option>`).join('\n');
const sharingPage = readFileSync(sharePath, 'utf8')
    .replace(/(<!-- CLINIC_PROGRAM_OPTIONS_START -->)[\s\S]*?(<!-- CLINIC_PROGRAM_OPTIONS_END -->)/,
        (_, start, end) => `${start}\n${shareOptions}\n                            ${end}`)
    .replace(/(<!-- CLINIC_PROGRAM_DATA_START -->)[\s\S]*?(<!-- CLINIC_PROGRAM_DATA_END -->)/,
        (_, start, end) => `${start}\n    <script type="application/json" id="clinic-program-data">${shareData}</script>\n    ${end}`);
writeFileSync(sharePath, sharingPage);
console.log('Generated ' + programs.length + ' home exercise program pages and synchronized clinic sharing.');
