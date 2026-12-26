// Optional patient session tools. Clinical instructions come from the page's
// generated program data; personal entries stay in memory or opted-in storage.
import { MAX_PROGRESS_BYTES, MAX_SETS, appendWorkoutDetails, describeSet, hasRecordedSetDetails, mountExerciseTimer, stopActiveTimer, validateWorkoutEntries, validateWorkoutOptions } from './hep-workout.js?v=20261225-pause1';
export const SESSION_STORAGE_VERSION = 1;
export const MAX_RECORDS = 30;
export const NEXT_MORNING_RESPONSES = Object.freeze([
    { value: 'not-checked', label: 'Not checked yet' },
    { value: 'baseline', label: 'Back to usual baseline' },
    { value: 'more-symptomatic', label: 'Still more symptomatic' },
    { value: 'not-sure', label: 'Not sure' }
]);

export const GUIDED_PROGRAM_SLUGS = Object.freeze([
    'knee-osteoarthritis-exercises',
    'knee-osteoarthritis-advanced-exercises',
    'patellofemoral-pain-exercises',
    'rotator-cuff-pain-exercises',
    'achilles-tendinopathy-exercises',
    'gluteal-tendinopathy-exercises',
    'lateral-ankle-sprain-exercises',
    'lateral-elbow-tendinopathy-exercises',
    'medial-elbow-tendinopathy-exercises',
    'adhesive-capsulitis-exercises',
    'patellar-tendinopathy-exercises',
    'low-back-pain-exercises',
    'hip-osteoarthritis-exercises',
    'hamstring-strain-exercises',
    'plantar-fasciitis-exercises',
    'meniscus-tear-rehabilitation-exercises',
    'advanced-meniscus-rehabilitation-exercises',
    'iliotibial-band-syndrome-exercises',
    'peroneal-tendinopathy-exercises',
    'tibialis-posterior-tendinopathy-exercises',
    'thumb-cmc-osteoarthritis-exercises',
    'de-quervain-tenosynovitis-exercises',
    'ankle-sprain-return-to-sport-exercises',
    'patellofemoral-pain-return-to-running-exercises',
    'achilles-tendinopathy-return-to-sport-exercises',
    'insertional-achilles-tendinopathy-exercises',
    'proximal-hamstring-tendinopathy-exercises',
    'rotator-cuff-return-to-throwing-exercises',
    'calf-strain-exercises',
    'chronic-ankle-instability-exercises',
    'adductor-related-groin-pain-exercises',
    'osgood-schlatter-exercises',
    'shoulder-osteoarthritis-exercises'
]);
const SUPPORTED_PROGRAM_SLUGS = new Set(GUIDED_PROGRAM_SLUGS);
const RESPONSE_VALUES = new Set(NEXT_MORNING_RESPONSES.map(response => response.value));
const UNSAVED_ENTRIES_HELP = 'Unsaved entries can be lost if you refresh, leave this page, or close the tab.';
const DRAFT_PROGRESS_HELP = 'An unfinished session, including tapped sets and timers, is not saved. Refreshing, leaving this page, or closing the tab can erase it, even when saving is on.';
const SAVE_PROMPT_HELP = 'It stays in this browser only, and later sessions will save automatically. Anyone using this browser can see saved entries.';
const PROGRAM_FIELDS = [
    'title', 'fitIntro', 'programIntro', 'frequency', 'equipment', 'checkpoint', 'goal',
    'responseIntro', 'green', 'yellow', 'red'
];
const EXERCISE_FIELDS = ['name', 'dose', 'frequency', 'how', 'easier', 'harder'];

function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isText(value, maximum, allowEmpty = false) {
    return typeof value === 'string' && value.length <= maximum && (allowEmpty || value.trim().length > 0);
}

function isStorageToken(value) {
    return isText(value, 100) && /^[a-zA-Z0-9_-]+$/.test(value);
}

export function localDateString(date = new Date()) {
    if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return '';
    return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function isValidSessionDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    if (year < 1000 || month < 1 || month > 12 || day < 1 || day > 31) return false;
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function progressStorageKey(slug) {
    return `swishermd:hep-progress:v1:${slug}`;
}

// A shortcut is independent of logging consent. Store just the time under
// this guide's key, so clearing one program cannot affect another.
export function programShortcutKey(slug) {
    return `swishermd:hep-shortcut:v1:${slug}`;
}

export function programShortcutTime(storage, slug) {
    if (!SUPPORTED_PROGRAM_SLUGS.has(slug)) return null;
    const raw = storage.getItem(programShortcutKey(slug));
    if (!/^[1-9]\d{0,15}$/.test(raw)) return null;
    const time = Number(raw);
    return Number.isSafeInteger(time) ? time : null;
}

function initializeProgramShortcut(slug) {
    const save = document.querySelector('[data-hep-save-program]');
    const label = document.getElementById('hep-save-label');
    const help = document.getElementById('hep-save-help');
    const status = document.getElementById('hep-save-status');
    if (!save || !label || !help || !status) return;
    const key = programShortcutKey(slug);
    let saved = false;

    function refresh(message = '') {
        try {
            saved = programShortcutTime(window.localStorage, slug) !== null;
            label.textContent = saved ? 'Remove shortcut' : 'Save My Program';
            help.textContent = saved ? 'Saved here only' : 'This browser only';
            save.disabled = false;
            save.classList.toggle('btn-outline', saved);
            save.classList.toggle('btn-primary', !saved);
            status.textContent = message;
        } catch {
            save.disabled = true;
            status.textContent = 'Browser storage is unavailable. You can still bookmark this page or print the program.';
        }
    }
    save.addEventListener('click', () => {
        try {
            if (saved) {
                window.localStorage.removeItem(key);
                refresh('Shortcut removed. Programs with saved sessions stay in My saved programs.');
            } else {
                window.localStorage.setItem(key, String(Date.now()));
                refresh('Saved in this browser under Library → My saved programs. Session saving is separate.');
            }
        } catch {
            refresh(saved ? 'Could not remove this shortcut. Try again or clear site data in this browser.'
                : 'Could not save this shortcut. You can still bookmark this page or print the program.');
        }
    });
    window.addEventListener('storage', event => {
        if (event.key === key || event.key === null) refresh();
    });
    window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
    refresh();
    save.hidden = false;
}

// Reads the set range already written in a dose ("1 to 3 sets of ...") so a
// patient can tap off sets. Doses without sets (holds, minutes) get no circles.
export function doseSetRange(dose) {
    if (typeof dose !== 'string' || /\bthen\s+(?:progress\b|\d)/i.test(dose)) return null;
    // A single counter cannot represent separate set prescriptions for two movements.
    const matches = [...dose.matchAll(/\b(\d+)(?:\s+(?:to|or)\s+(\d+))?\s+sets?\b/gi)];
    if (matches.length !== 1) return null;
    const [match] = matches;
    const minimum = Number(match[1]);
    const maximum = Number(match[2] || match[1]);
    if (minimum < 1 || maximum < minimum || maximum > MAX_SETS) return null;
    return { minimum, maximum };
}

export function setTapInstruction(dose) {
    if (/\b(?:per|each) side\b/i.test(dose)) return 'Tap one circle per set after completing both sides.';
    if (/\beach selected direction\b/i.test(dose)) return 'Tap one circle per set after completing all selected directions.';
    if (/\beach direction\b/i.test(dose)) return /, or /.test(dose)
        ? 'Tap a circle after each set. For band walks, count both directions as one set.'
        : 'Tap one circle per set after completing both directions.';
    return 'Tap a circle after each set.';
}

// Only explicit set instructions count. A readiness criterion such as "after
// 3 sets" or a weekly time increment must never become a selectable dose.
export function doseOptions(exercise, presets = [], guided = true) {
    const range = guided ? doseSetRange(exercise.dose) : null;
    const starting = presets.filter(preset => !preset.variant);
    const options = { starting: { range, timers: starting } };
    for (const kind of ['easier', 'harder']) {
        const instruction = range && /\b(?:use|toward|start with|progress to) ((?:one|\d+) sets?)\b/i.exec(exercise[kind]);
        const sets = instruction && doseSetRange(instruction[1].replace(/^one/i, '1'));
        const alternate = presets.filter(preset => preset.variant === kind);
        if (!sets && !alternate.length) continue;
        options[kind] = {
            range: alternate.some(timer => timer.replacesSets) ? null : sets || range,
            timers: alternate.length ? [...alternate, ...starting.filter(timer => timer.label.startsWith('Rest '))] : starting
        };
    }
    return options;
}

export function validateProgramData(value) {
    if (!isObject(value) || !SUPPORTED_PROGRAM_SLUGS.has(value.slug)) return null;
    if (!PROGRAM_FIELDS.every(field => isText(value[field], 6000))) return null;
    if (!isText(value.canonical, 1000)) return null;
    try {
        const url = new URL(value.canonical);
        if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return null;
    } catch {
        return null;
    }
    if (!Array.isArray(value.exercises) || value.exercises.length < 1 || value.exercises.length > 24) return null;
    if (!value.exercises.every(exercise => isObject(exercise) && EXERCISE_FIELDS.every(field => isText(exercise[field], 6000)))) return null;
    const result = { slug: value.slug, canonical: value.canonical };
    PROGRAM_FIELDS.forEach(field => { result[field] = value[field]; });
    result.exercises = value.exercises.map(exercise => Object.fromEntries(EXERCISE_FIELDS.map(field => [field, exercise[field]])));
    if (Number.isInteger(value.strengthStartIndex) && value.strengthStartIndex > 0 && value.strengthStartIndex < result.exercises.length) {
        result.strengthStartIndex = value.strengthStartIndex;
    }
    if (isObject(value.sessionHints)) {
        result.sessionHints = Object.fromEntries(result.exercises
            .filter(({ name }) => isText(value.sessionHints[name], 160))
            .map(({ name }) => [name, value.sessionHints[name]]));
    }
    if (isObject(value.timerOptions)) {
        result.timerOptions = Object.fromEntries(result.exercises.flatMap(({ name }) => {
            const choices = value.timerOptions[name];
            if (!Array.isArray(choices) || !choices.length || choices.length > 12
                || !choices.every(choice => isObject(choice) && isText(choice.label, 60)
                    && Number.isInteger(choice.seconds) && choice.seconds > 0 && choice.seconds <= 3600
                    && (choice.variant === undefined || ['easier', 'harder'].includes(choice.variant))
                    && (choice.replacesSets === undefined || (choice.variant && choice.replacesSets === true)))) return [];
            return [[name, choices.map(({ label, seconds, variant, replacesSets }) => ({
                label, seconds, ...(variant && { variant }), ...(replacesSets && { replacesSets })
            }))]];
        }));
    }
    const options = validateWorkoutOptions(value.workoutOptions, result.exercises.length);
    if (options) result.workoutOptions = options;
    return result;
}

export function createSessionRecord(value, exerciseCount) {
    if (!isObject(value) || !Number.isInteger(exerciseCount) || exerciseCount < 1 || exerciseCount > 24) return null;
    if (!isText(value.id, 100) || !/^[a-zA-Z0-9_-]+$/.test(value.id) || !isValidSessionDate(value.date)) return null;
    if (!Number.isInteger(value.completed) || !Number.isInteger(value.skipped) || value.completed < 0 || value.skipped < 0) return null;
    if (!RESPONSE_VALUES.has(value.response)) return null;
    // Old logs contain only totals. New ones distinguish an unassigned movement from a skip.
    if (value.outcomes === undefined) {
        if (value.completed + value.skipped !== exerciseCount) return null;
    } else {
        const outcomes = value.outcomes;
        if (!Array.isArray(outcomes) || outcomes.length !== exerciseCount
            || !outcomes.every(step => ['done', 'skipped', 'not-planned'].includes(step))
            || value.completed + value.skipped === 0
            || outcomes.filter(step => step === 'done').length !== value.completed
            || outcomes.filter(step => step === 'skipped').length !== value.skipped) return null;
    }
    if (!isText(value.notes, 200, true) || !isText(value.goal, 140, true)) return null;
    const record = {
        id: value.id,
        date: value.date,
        completed: value.completed,
        skipped: value.skipped,
        response: value.response,
        notes: value.notes,
        goal: value.goal
    };
    for (const field of ['createdAt', 'updatedAt', 'entryUpdatedAt', 'responseUpdatedAt']) {
        if (value[field] !== undefined) {
            if (!Number.isSafeInteger(value[field]) || value[field] < 0) return null;
            record[field] = value[field];
        }
    }
    if (value.outcomes) record.outcomes = [...value.outcomes];
    if (value.workout !== undefined) {
        const workout = validateWorkoutEntries(value.workout, exerciseCount, value.completed);
        if (!workout || workout.some(({ status }, index) => record.outcomes
            ? status !== record.outcomes[index] : status === 'not-planned')) return null;
        record.workout = workout;
    }
    if (value.setCounts !== undefined) {
        if (!Array.isArray(value.setCounts) || value.setCounts.length !== exerciseCount
            || !value.setCounts.every(count => Number.isInteger(count) && count >= 0 && count <= MAX_SETS)) return null;
        record.setCounts = [...value.setCounts];
    }
    return record;
}

// A tab still running the original v1 player rejects the entire log unless
// every exercise is accounted for. For a partial session, use its supported
// workout rows and reserve a label on empty skipped rows for unassigned items.
// Older tabs preserve this label even when they rewrite the log. Do not use a
// separate storage key, which could survive a patient's opt-out in another tab.
const UNPLANNED_LABEL = 'Not planned';
export function storedSessionRecord(record, options) {
    if (!record.outcomes?.includes('not-planned')) return record;
    const { outcomes, ...stored } = record;
    stored.skipped = outcomes.length - record.completed;
    stored.workout = outcomes.map((status, index) => {
        const row = record.workout?.[index] || { status, measure: options?.[index]?.measure || 'reps', sets: [] };
        return status === 'not-planned' ? { ...row, status: 'skipped', label: UNPLANNED_LABEL } : row;
    });
    return stored;
}

function readStoredRecord(value, exerciseCount) {
    const record = createSessionRecord(value, exerciseCount);
    if (!record?.workout || record.outcomes) return record;
    const unassigned = row => row.status === 'skipped' && row.label === UNPLANNED_LABEL;
    if (!record.workout.some(unassigned)) return record;
    record.outcomes = record.workout.map(row => unassigned(row) ? 'not-planned' : row.status);
    record.skipped = record.outcomes.filter(status => status === 'skipped').length;
    if (record.workout.some(row => row.sets.length)) {
        record.workout.forEach((row, index) => { row.status = record.outcomes[index]; });
    } else {
        delete record.workout;
    }
    return createSessionRecord(record, exerciseCount);
}

// Programs that gained exercises at the end of their list, with the number they had before.
// Logs saved earlier stay readable: the added exercises are unassigned, never skipped.
const EARLIER_EXERCISE_COUNTS = Object.freeze({ 'insertional-achilles-tendinopathy-exercises': 4 });

function readEarlierRecord(value, earlierCount, exerciseCount) {
    const record = readStoredRecord(value, earlierCount);
    if (!record) return null;
    const outcomes = record.outcomes || record.workout?.map(row => row.status);
    // The oldest logs hold only totals, so they have no exercise list to extend.
    if (!outcomes) return record;
    const added = Array.from({ length: exerciseCount - earlierCount });
    record.outcomes = [...outcomes, ...added.map(() => 'not-planned')];
    if (record.setCounts) record.setCounts.push(...added.map(() => 0));
    if (record.workout) record.workout.push(...added.map(() => ({ status: 'not-planned', measure: 'reps', label: UNPLANNED_LABEL, sets: [] })));
    return createSessionRecord(record, exerciseCount);
}

export function validateProgressStore(value, slug, exerciseCount) {
    if (!isObject(value) || value.version !== SESSION_STORAGE_VERSION || value.slug !== slug || !SUPPORTED_PROGRAM_SLUGS.has(slug)) return null;
    if (!Number.isInteger(exerciseCount) || exerciseCount < 1 || exerciseCount > 24) return null;
    if (!isText(value.goal, 140, true) || !Array.isArray(value.records)) return null;
    const earlierCount = EARLIER_EXERCISE_COUNTS[slug];
    const records = value.records.slice(0, MAX_RECORDS).map(record => readStoredRecord(record, exerciseCount)
        || (earlierCount < exerciseCount ? readEarlierRecord(record, earlierCount, exerciseCount) : null));
    if (records.some(record => record === null) || new Set(records.map(record => record.id)).size !== records.length) return null;
    const store = { version: SESSION_STORAGE_VERSION, slug, goal: value.goal, records };
    for (const field of ['generation', 'clearRevision']) {
        if (value[field] === undefined) continue;
        if (!isStorageToken(value[field])) return null;
        store[field] = value[field];
    }
    return store;
}

function decodeProgress(raw, slug, exerciseCount) {
    if (typeof raw !== 'string' || raw.length > MAX_PROGRESS_BYTES) return null;
    try { return validateProgressStore(JSON.parse(raw), slug, exerciseCount); } catch { return null; }
}

// For the library's on-demand shortcut, return only a sort key. Editing a
// next-morning response should not move an older session to the top.
export function latestSavedSessionTime(storage, slug, exerciseCount) {
    if (!SUPPORTED_PROGRAM_SLUGS.has(slug)) return null;
    const key = progressStorageKey(slug);
    const progress = decodeProgress(storage.getItem(key), slug, exerciseCount);
    if (!progress?.records.length || progress.clearRevision !== (storage.getItem(key + ':clear') ?? undefined)) return null;
    return Math.max(...progress.records.map(entry => entry.createdAt ?? Date.parse(entry.date + 'T00:00:00')));
}

// The finish screen edits the entry. The log edits only the next-morning
// response. Track both independently, including while device saving is off.
// Older v1 records have only the overall updatedAt stamp, or no stamp at all.
function editStamps(record, field) {
    const previous = record.updatedAt ?? 0;
    const updatedAt = Math.max(Date.now(), Math.min(previous + 1, Number.MAX_SAFE_INTEGER));
    return {
        updatedAt,
        entryUpdatedAt: field === 'entry' ? updatedAt : record.entryUpdatedAt ?? previous,
        responseUpdatedAt: field === 'response' ? updatedAt : record.responseUpdatedAt ?? previous
    };
}

function mergeEntry(local, stored, pendingResponse) {
    const localResponse = local.responseUpdatedAt ?? local.updatedAt ?? 0;
    const storedResponse = stored.responseUpdatedAt ?? stored.updatedAt ?? 0;
    const takeLocalResponse = pendingResponse || localResponse > storedResponse
        || (localResponse === storedResponse && local.response > stored.response);
    const response = takeLocalResponse ? local : stored;
    // An older response-only edit has no independent stamp for its entry.
    // Its updatedAt cannot establish that the note or exercises changed.
    const localEntry = local.entryUpdatedAt ?? (pendingResponse ? 0 : local.updatedAt ?? 0);
    const storedEntry = stored.entryUpdatedAt ?? stored.updatedAt ?? 0;
    let entry = stored;
    if (localEntry > storedEntry) entry = local;
    else if (localEntry === storedEntry && !pendingResponse) entry = response;
    if (!pendingResponse && entry === response) return { ...entry };
    const entryUpdatedAt = Math.max(localEntry, storedEntry);
    const responseUpdatedAt = pendingResponse
        ? Math.max(localResponse, Math.min((stored.updatedAt ?? 0) + 1, Number.MAX_SAFE_INTEGER))
        : Math.max(localResponse, storedResponse);
    return { ...entry, response: response.response, updatedAt: Math.max(entryUpdatedAt, responseUpdatedAt), entryUpdatedAt, responseUpdatedAt };
}

export function mergeProgressRecords(localRecords, storedRecords, pendingResponses = new Set()) {
    const merged = new Map(storedRecords.map(record => [record.id, { ...record }]));
    localRecords.forEach(record => {
        const stored = merged.get(record.id);
        merged.set(record.id, stored ? mergeEntry(record, stored, pendingResponses.has(record.id)) : { ...record });
    });
    return [...merged.values()].sort((a, b) => {
        const timeDifference = (b.createdAt || 0) - (a.createdAt || 0);
        if (timeDifference) return timeDifference;
        // Preserve the order of older stores that have no timestamps.
        if (!a.createdAt && !b.createdAt) return 0;
        return b.id.localeCompare(a.id);
    }).slice(0, MAX_RECORDS);
}

function responseLabel(value) {
    return NEXT_MORNING_RESPONSES.find(response => response.value === value)?.label || 'Not checked yet';
}

function displayDate(value) {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function newRecordId() {
    if (typeof window.crypto?.randomUUID === 'function') return window.crypto.randomUUID();
    return `session-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function initializeGuidedSession(root, program) {
    const key = progressStorageKey(program.slug);
    const clearKey = `${key}:clear`;
    const firstStage = Array.from(document.querySelectorAll('#progress .care-step:first-child p'), line => line.textContent).join(' ');
    const exerciseCount = program.exercises.length;
    const perExercise = value => program.exercises.map(() => value);
    const state = {
        records: [], goal: '', draftGoal: null, keep: false, storageAvailable: true, hasStoredData: false,
        generation: undefined, clearRevision: undefined,
        pendingResponses: new Set(), goalChanged: false, historyNeedsRefresh: false,
        steps: perExercise(null), setCounts: perExercise(0), loads: perExercise(''), shown: perExercise(''), variants: perExercise('starting'),
        order: [], index: 0, started: false, recordLoad: false, settingsOpen: false, savedId: null, exerciseTimer: null,
        date: '', initialDate: '', notes: '', response: 'not-checked', requireExplicitSave: false,
        view: 'welcome', resumeView: 'exercise', afterClose: '',
        printout: null, printTimer: null, printing: false
    };

    // Read only this program's data and clear revision. No enumeration or
    // writing happens during initial page loading.
    let restorationMessage = '';
    try {
        state.clearRevision = readClearRevision();
        const stored = window.localStorage.getItem(key);
        if (stored !== null) {
            state.hasStoredData = true;
            const restored = decodeStoredProgress(stored);
            if (restored && restored.clearRevision === state.clearRevision) {
                state.records = restored.records;
                state.goal = restored.goal;
                state.keep = true;
                state.generation = restored.generation;
            } else {
                restorationMessage = `Saved progress could not be read. Saving is off. ${UNSAVED_ENTRIES_HELP}`;
            }
        }
    } catch {
        state.storageAvailable = false;
        restorationMessage = `Browser storage is unavailable. You can still use the session. ${UNSAVED_ENTRIES_HELP}`;
    }

    const element = (tag, className = '', text = '') => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text) node.textContent = text;
        return node;
    };
    const button = (label, action, dataName, secondary = false, quiet = false) => {
        const node = element('button', `hep-session-button${quiet ? ' is-quiet' : secondary ? ' is-secondary' : ''}`, label);
        node.type = 'button';
        if (dataName) node.setAttribute(dataName, '');
        node.addEventListener('click', action);
        return node;
    };
    const focusInBody = target => {
        target.focus({ preventScroll: true });
        const bounds = focusBody.getBoundingClientRect();
        const rect = target.getBoundingClientRect();
        // Leave room for the focus outline and fractional scroll rounding.
        const inset = Math.min(8, Math.max(0, (focusBody.clientHeight - rect.height) / 2));
        if (rect.top < bounds.top + inset || rect.bottom > bounds.bottom - inset) {
            focusBody.scrollTop += rect.top - bounds.top - inset;
        }
    };
    const focusHeading = heading => {
        heading.tabIndex = -1;
        if (focusBody.contains(heading)) focusInBody(heading);
        else {
            heading.focus({ preventScroll: true });
            heading.scrollIntoView({ block: 'start', behavior: 'instant' });
        }
    };
    const ICON_PATHS = {
        close: ['M6 6l12 12', 'M18 6L6 18'],
        back: ['M15 5l-7 7 7 7'],
        check: ['M5 12.5l4.5 4.5L19 7.5'],
        settings: ['M4 7h9', 'M17 7h3', 'M4 17h3', 'M11 17h9', 'M15 5a2 2 0 1 1 0 4a2 2 0 1 1 0-4z', 'M9 15a2 2 0 1 1 0 4a2 2 0 1 1 0-4z']
    };
    const icon = name => {
        const namespace = 'http://www.w3.org/2000/svg';
        const graphic = document.createElementNS(namespace, 'svg');
        graphic.setAttribute('viewBox', '0 0 24 24');
        graphic.setAttribute('aria-hidden', 'true');
        graphic.setAttribute('focusable', 'false');
        ICON_PATHS[name].forEach(path => {
            const line = document.createElementNS(namespace, 'path');
            line.setAttribute('d', path);
            graphic.append(line);
        });
        return graphic;
    };
    const iconButton = (label, name, action, dataName) => {
        const node = element('button', 'hep-session-icon-button');
        node.type = 'button';
        node.setAttribute('aria-label', label);
        if (dataName) node.setAttribute(dataName, '');
        node.append(icon(name));
        node.addEventListener('click', action);
        return node;
    };
    const paragraph = (parent, text, className = '') => parent.append(element('p', className, text));
    const definitionList = pairs => {
        const list = element('dl', 'hep-session-prescription');
        pairs.forEach(([label, text]) => {
            const row = element('div');
            row.append(element('dt', '', label), element('dd', '', text));
            list.append(row);
        });
        return list;
    };

    const shell = element('div', 'hep-session-shell');
    const header = element('header', 'hep-session-header');
    const title = element('h2', '', 'Guided session');
    title.id = 'hep-session-title';
    header.append(title);
    root.setAttribute('aria-labelledby', title.id);
    const panel = element('div', 'hep-session-panel');

    const safety = element('details', 'hep-session-safety');
    safety.append(element('summary', '', 'Plan today’s session & check symptoms'));
    safety.append(element('h3', '', 'Which exercises should I do today?'));
    paragraph(safety, program.programIntro);
    const stageLink = element('a', '', 'When to move to the next stage');
    stageLink.href = '#progress';
    safety.append(stageLink, element('h3', '', 'Program fit and warning signs'));
    paragraph(safety, program.fitIntro);
    const safetyLink = element('a', '', 'Read the full program fit & safety guidance');
    safetyLink.href = '#fit';
    safety.append(safetyLink);
    paragraph(safety, program.responseIntro);
    const rules = element('div', 'hep-session-rules');
    [['Green light', program.green], ['Yellow light', program.yellow], ['Red light', program.red]].forEach(([label, text]) => {
        const rule = element('section');
        rule.append(element('h3', '', label), element('p', '', text));
        rules.append(rule);
    });
    safety.append(rules);

    const storage = element('div', 'hep-session-storage');
    const storageLabel = element('label', 'hep-session-check');
    const storageCheckbox = element('input');
    storageCheckbox.type = 'checkbox';
    storageCheckbox.setAttribute('data-hep-storage', '');
    storageCheckbox.checked = state.keep;
    storageCheckbox.disabled = !state.storageAvailable;
    storageLabel.append(storageCheckbox, element('span', '', 'Keep my progress on this device'));
    const storageHelp = element('p');
    storageHelp.id = 'hep-session-storage-help';
    const sharedDevice = element('p', '', 'Anyone using this browser may see saved entries.');
    sharedDevice.id = 'hep-session-shared-device';
    storageCheckbox.setAttribute('aria-describedby', storageHelp.id + ' ' + sharedDevice.id);
    storage.append(storageLabel, storageHelp, sharedDevice);
    const storageDetails = element('details', 'hep-session-options');
    storageDetails.append(element('summary', '', 'What gets saved?'));
    paragraph(storageDetails, DRAFT_PROGRESS_HELP);
    paragraph(storageDetails, 'Saved entries include the exercises you mark done or skipped. Entries stay in this browser. Clearing browser data can erase them. Printing a summary does not send it to your doctor.');
    const privacyLink = element('a', '', 'Privacy and device storage');
    privacyLink.href = '../privacy/#exercise-progress';
    storageDetails.append(privacyLink);
    storage.append(storageDetails);
    const status = element('p', 'hep-session-status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('aria-atomic', 'true');
    status.setAttribute('data-hep-status', '');

    // The active session opens as a modal view: full screen on a phone, with
    // the main actions fixed at the bottom so they never scroll out of reach.
    const dialog = element('dialog', 'hep-session-dialog');
    dialog.setAttribute('aria-labelledby', 'hep-focus-title');
    dialog.setAttribute('data-hep-focus', '');
    const focusFrame = element('div', 'hep-focus');
    const focusHead = element('div', 'hep-focus-head');
    const focusBody = element('div', 'hep-focus-body');
    const focusFoot = element('div', 'hep-focus-foot');
    const focusStatus = element('p', 'hep-focus-status');
    focusStatus.setAttribute('role', 'status');
    focusStatus.setAttribute('aria-live', 'polite');
    focusStatus.setAttribute('aria-atomic', 'true');
    focusFrame.append(focusHead, focusBody, focusFoot, focusStatus);
    dialog.append(focusFrame);
    shell.append(header, panel, safety, storage, status, dialog);
    root.replaceChildren(shell);

    function announce(message) {
        status.textContent = message;
        focusStatus.textContent = message;
    }
    function canClearProgress() {
        return Boolean(state.records.length || state.goal || state.keep || state.hasStoredData);
    }
    function updateClearButton() {
        const clear = root.querySelector('[data-hep-clear]');
        if (clear) clear.disabled = !canClearProgress();
    }
    function updateStorageHelp() {
        refreshEntryStatus();
        if (!state.storageAvailable) {
            storageHelp.textContent = `Browser storage is unavailable. ${UNSAVED_ENTRIES_HELP}`;
        } else if (state.keep) {
            storageHelp.textContent = 'Saving is on for this program in this browser. Up to 30 completed log entries and your activity goal are kept.';
        } else {
            storageHelp.textContent = `Saving is off. ${UNSAVED_ENTRIES_HELP}`;
        }
    }
    function decodeStoredProgress(raw) {
        return decodeProgress(raw, program.slug, program.exercises.length);
    }
    function readClearRevision() {
        const revision = window.localStorage.getItem(clearKey);
        return isStorageToken(revision) ? revision : undefined;
    }
    function turnSavingOff(message, hasStoredData = false) {
        state.keep = false;
        state.hasStoredData = hasStoredData;
        state.generation = undefined;
        storageCheckbox.checked = false;
        updateStorageHelp();
        updateClearButton();
        announce(message);
    }
    function clearProgressInMemory(revision, hasStoredData = false, moveFocus = false) {
        // A later opt-in covers new sessions. The retained draft, even when
        // paused or back on an exercise, needs its own explicit Save session.
        state.requireExplicitSave = state.started;
        const hadEntry = Boolean(state.savedId);
        state.savedId = null;
        state.records = [];
        state.goal = '';
        state.draftGoal = null;
        state.pendingResponses.clear();
        state.goalChanged = false;
        state.historyNeedsRefresh = false;
        state.keep = false;
        state.hasStoredData = hasStoredData;
        state.generation = undefined;
        state.clearRevision = revision;
        storageCheckbox.checked = false;
        updateStorageHelp();
        closeSummaryPreview();
        resetSummaryPrint();
        // Remove references to the cleared log without rebuilding an active
        // exercise, which would interrupt its timer or draft fields.
        root.querySelector('[data-hep-previous-sets]')?.remove();
        const activeGoal = root.querySelector('#hep-session-goal');
        if (activeGoal) activeGoal.value = '';
        if (hadEntry && state.view === 'finish') renderFinish(true);
        if (state.view === 'history') renderHistory(moveFocus || panel.contains(document.activeElement));
    }
    function observeProgressClear(revision) {
        if (revision === state.clearRevision) return false;
        if (revision === undefined) {
            state.clearRevision = undefined;
            return false;
        }
        clearRemoteProgress(revision);
        return true;
    }
    function clearRemoteProgress(revision) {
        clearProgressInMemory(revision);
        announce('Progress cleared for this program in another tab. Device saving is off.');
    }
    function persistProgress({ explicitOptIn = false, newEntry = null } = {}) {
        if (!state.keep) return true;
        try {
            if (observeProgressClear(readClearRevision())) return false;
            const raw = window.localStorage.getItem(key);
            const decoded = decodeStoredProgress(raw);
            const stored = decoded?.clearRevision === state.clearRevision ? decoded : null;
            // A missing or replaced consent must never be recreated by a stale
            // session save or response edit. Only a fresh checkbox opt-in can
            // start saving again after removal in another tab.
            if (!explicitOptIn && (raw === null || !stored || stored.generation !== state.generation)) {
                turnSavingOff(`Device saving changed in another tab. Saving is now off here. ${UNSAVED_ENTRIES_HELP}`, raw !== null);
                return false;
            }
            if (explicitOptIn) state.generation = stored?.generation || newRecordId();
            // A tab opened before opt-in may never have seen the saved goal.
            // Only a deliberate goal edit (including clearing it) replaces it.
            if (stored && !state.goalChanged) {
                state.goal = stored.goal;
                if (newEntry) newEntry.goal = stored.goal;
            }
            state.records = mergeProgressRecords(state.records, stored?.records || [], state.pendingResponses);
            const nextStore = {
                version: SESSION_STORAGE_VERSION,
                slug: program.slug,
                goal: state.goal,
                records: state.records.slice(0, MAX_RECORDS).map(record => storedSessionRecord(record, program.workoutOptions))
            };
            if (state.generation !== undefined) nextStore.generation = state.generation;
            if (state.clearRevision !== undefined) nextStore.clearRevision = state.clearRevision;
            const serialized = JSON.stringify(nextStore);
            if (serialized !== raw) {
                window.localStorage.setItem(key, serialized);
                // A clear can land in another tab between the read and write.
                // Its revision makes this write ineligible for restoration.
                if (observeProgressClear(readClearRevision())) {
                    if (window.localStorage.getItem(key) === serialized) window.localStorage.removeItem(key);
                    return false;
                }
            }
            state.hasStoredData = true;
            state.pendingResponses.clear();
            state.goalChanged = false;
            updateClearButton();
            return true;
        } catch {
            state.keep = false;
            state.storageAvailable = false;
            storageCheckbox.checked = false;
            storageCheckbox.disabled = true;
            updateStorageHelp();
            updateClearButton();
            announce(`Progress could not be saved on this device. ${UNSAVED_ENTRIES_HELP} Previously saved entries may still exist in this browser.`);
            return false;
        }
    }
    storageCheckbox.addEventListener('change', () => {
        if (storageCheckbox.checked) {
            state.keep = true;
            if (persistProgress({ explicitOptIn: true })) announce(`Saving is on for completed log entries in this browser. ${DRAFT_PROGRESS_HELP}`);
            refreshHistoryFromStorage();
        } else {
            state.keep = false;
            try {
                if (observeProgressClear(readClearRevision())) return;
                window.localStorage.removeItem(key);
                state.hasStoredData = false;
                state.generation = undefined;
                announce(`Saved progress was removed from this browser. Your current entries are now unsaved. ${UNSAVED_ENTRIES_HELP}`);
            } catch {
                announce(`Saving is off, but this browser could not remove previously saved progress. ${UNSAVED_ENTRIES_HELP}`);
            }
        }
        updateStorageHelp();
        updateClearButton();
    });

    function refreshHistoryFromStorage() {
        if (state.view !== 'history') return;
        const active = document.activeElement;
        if (panel.contains(active) && active.matches('input, textarea, select, button')) {
            state.historyNeedsRefresh = true;
            // Refresh other responses without closing an active dropdown or
            // replacing a focused input. New entries appear when focus leaves.
            panel.querySelectorAll('[data-hep-entry]').forEach(entry => {
                const record = state.records.find(item => item.id === entry.dataset.hepEntry);
                const select = entry.querySelector('[data-hep-next-response]');
                if (record && select && select !== active) select.value = record.response;
            });
        } else {
            state.historyNeedsRefresh = false;
            renderHistory(false);
        }
    }
    panel.addEventListener('focusout', () => {
        window.setTimeout(() => {
            if (state.historyNeedsRefresh && state.view === 'history' && !panel.contains(document.activeElement)) {
                state.historyNeedsRefresh = false;
                renderHistory(false);
            }
        }, 0);
    });
    // The scoped revision contains no entries or goal. A channel can still
    // notify open tabs when the browser refuses the revision write.
    let clearChannel;
    try {
        if (typeof window.BroadcastChannel === 'function') {
            clearChannel = new window.BroadcastChannel(clearKey);
            clearChannel.addEventListener('message', event => {
                if (event.data === 'clear') clearRemoteProgress(state.clearRevision);
            });
        }
    } catch { /* Browser policy can block cross-tab communication. */ }

    window.addEventListener('storage', event => {
        if (event.key !== key && event.key !== clearKey && event.key !== null) return;
        let revision = event.key === clearKey && isStorageToken(event.newValue) ? event.newValue : state.clearRevision;
        try { revision = readClearRevision(); } catch { /* Use the event when storage cannot be read. */ }
        if (observeProgressClear(revision) || event.key === clearKey) return;
        if (!state.keep) {
            state.hasStoredData = event.newValue !== null;
            updateClearButton();
            return;
        }
        if (event.newValue === null) {
            const removed = decodeStoredProgress(event.oldValue);
            if (removed && (removed.generation !== state.generation || removed.clearRevision !== state.clearRevision)) return;
            // If a stale write raced with deletion, discard that old consent
            // generation too. A fresh opt-in has a different generation.
            try {
                const current = decodeStoredProgress(window.localStorage.getItem(key));
                if (current && current.generation === state.generation && current.clearRevision === state.clearRevision) {
                    window.localStorage.removeItem(key);
                }
            } catch { /* Keep the memory log usable when storage is blocked. */ }
            turnSavingOff(`Saved progress was removed in another tab. Saving is now off here. ${UNSAVED_ENTRIES_HELP}`);
            return;
        }
        const stored = decodeStoredProgress(event.newValue);
        if (stored && stored.clearRevision !== state.clearRevision) return;
        if (!stored || stored.generation !== state.generation) {
            turnSavingOff(`Device saving changed in another tab. Saving is now off here. ${UNSAVED_ENTRIES_HELP}`, true);
            return;
        }
        const merged = mergeProgressRecords(state.records, stored.records, state.pendingResponses);
        state.records = merged;
        if (!state.goalChanged) state.goal = stored.goal;
        if (!state.savedId && state.draftGoal === null) {
            const goalInput = focusBody.querySelector('#hep-session-goal');
            if (goalInput) goalInput.value = state.goal;
        }
        // A simultaneous addition may have been absent from the other tab's
        // snapshot. Re-read the scoped key before reconciling either record.
        if (JSON.stringify(merged) !== JSON.stringify(stored.records) && !persistProgress()) return;
        refreshHistoryFromStorage();
        updateClearButton();
        announce('Progress updated from another tab in this browser.');
    });

    function panelHeading(text) {
        const heading = element('h3', '', text);
        panel.append(heading);
        return heading;
    }
    // The inline panel shows the start point, a paused session, or the log.
    // Fit and symptom guidance sits with the start point; device saving
    // controls sit with the log, so neither repeats inside the session.
    function showInlineSections() {
        safety.hidden = state.view !== 'welcome';
        storage.hidden = state.view !== 'history';
    }
    function resetPanel() {
        panel.replaceChildren();
    }
    function clearFocus() {
        state.exerciseTimer?.cleanup();
        state.exerciseTimer = null;
        focusHead.replaceChildren();
        focusBody.replaceChildren();
        focusFoot.replaceChildren();
        focusBody.scrollTop = 0;
    }
    function openFocus() {
        document.documentElement.classList.add('hep-focus-open');
        if (dialog.open) return;
        if (typeof dialog.showModal === 'function') {
            try {
                dialog.showModal();
                return;
            } catch { /* Fall back to the open attribute below. */ }
        }
        dialog.setAttribute('open', '');
    }
    function hideFocus() {
        if (typeof dialog.close === 'function' && dialog.open) dialog.close();
        else if (dialog.hasAttribute('open')) {
            dialog.removeAttribute('open');
            handleFocusClosed();
        }
    }
    let historyTarget = null;
    // Closing with the X button or Escape pauses the session so it can be
    // resumed from the page. Finishing changes the view before closing.
    function handleFocusClosed() {
        document.documentElement.classList.remove('hep-focus-open');
        if (!['intro', 'exercise', 'finish'].includes(state.view)) return;
        const pausedView = state.view;
        // Keep the exercise and its exact remaining time together in the closed dialog.
        state.exerciseTimer?.pause();
        if (!state.exerciseTimer?.active) clearFocus();
        if (state.started && pausedView !== 'intro') state.resumeView = pausedView;
        const targetId = state.afterClose;
        const target = historyTarget || (targetId ? document.getElementById(targetId) : null);
        historyTarget = null;
        state.afterClose = '';
        renderWelcome(!target);
        if (target) {
            // A normal fragment change lets the browser's Back button return here.
            if (targetId && window.location.hash !== `#${targetId}`) window.location.hash = targetId;
            else target.scrollIntoView({ block: 'start', behavior: 'instant' });
            const heading = target.matches('h1, h2, h3') ? target : target.querySelector('h2, h3');
            if (heading) {
                heading.tabIndex = -1;
                heading.focus({ preventScroll: true });
            }
        }
        if (state.started) announce('Session paused. Choose Return to session to continue where you left off.');
    }
    dialog.addEventListener('close', handleFocusClosed);
    window.addEventListener('hashchange', () => {
        closeSummaryPreview();
        if (!dialog.hasAttribute('open') || window.location.hash === '#guided-session') return;
        // Back can restore an earlier section while the session is still covering it.
        historyTarget = document.querySelector(':target') || document.getElementById('page-title');
        hideFocus();
    });
    window.addEventListener('pagehide', () => {
        stopActiveTimer();
        closeSummaryPreview();
        resetSummaryPrint();
    });
    window.addEventListener('pageshow', event => {
        if (event.persisted) {
            try { observeProgressClear(readClearRevision()); } catch { /* Keep the active session usable. */ }
        }
        if (event.persisted && state.view === 'exercise') renderExercise(false);
    });
    function counts() {
        return {
            completed: state.steps.filter(step => step === 'done').length,
            skipped: state.steps.filter(step => step === 'skipped').length
        };
    }
    // A link inside the session view closes it first, then shows that part
    // of the page, so the session can be resumed afterward.
    function pageLink(text, id) {
        const link = element('a', 'hep-session-page-link', text);
        link.href = `#${id}`;
        link.addEventListener('click', event => {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            state.afterClose = id;
            hideFocus();
        });
        return link;
    }
    function closeButton() {
        return iconButton('Close session', 'close', hideFocus, 'data-hep-close');
    }
    function focusHeadingElement(text) {
        const heading = element('h3', '', text);
        heading.id = 'hep-focus-title';
        return heading;
    }
    function startSession(order) {
        // Keep every saved set, timer and load indexed by its original program position.
        state.order = order;
        state.steps = program.exercises.map((_, index) => order.includes(index) ? null : 'not-planned');
        state.setCounts = perExercise(0);
        state.loads = perExercise('');
        state.shown = perExercise('');
        state.variants = perExercise('starting');
        state.index = order[0];
        state.started = true;
        state.savedId = null;
        state.requireExplicitSave = false;
        state.settingsOpen = false;
        state.date = localDateString();
        state.initialDate = state.date;
        state.draftGoal = null;
        state.notes = '';
        state.response = 'not-checked';
        refreshEntryStatus();
        renderExercise(true);
        announce('Session started. Follow the instructions for each exercise due today.');
    }
    function renderWelcome(moveFocus = false) {
        state.view = 'welcome';
        resetPanel();
        showInlineSections();
        if (state.started) {
            const heading = panelHeading('Session in progress');
            if (hasPendingEntryEdits()) {
                paragraph(panel, 'Your entry has unsaved changes. Return to the session to finish editing. Starting over discards your changes.');
            } else if (state.resumeView === 'finish') {
                const unmarked = state.steps.filter(step => step === null).length;
                paragraph(panel, unmarked ? unmarkedMessage(unmarked) : 'Every exercise is marked. Return to save or finish this session.');
            } else {
                paragraph(panel, `Exercise ${state.order.indexOf(state.index) + 1} of ${state.order.length}: ${program.exercises[state.index].name}`);
            }
            const actions = element('div', 'hep-session-actions');
            actions.append(button('Return to session', returnToSession, 'data-hep-resume'),
                button('Start over', renderIntro, 'data-hep-restart', true),
                button('Progress log', () => renderHistory(true), 'data-hep-log', false, true));
            panel.append(actions);
            if (moveFocus) focusHeading(heading);
            return;
        }
        const heading = panelHeading('Your next session');
        paragraph(panel, `${exerciseCount} exercises available. Choose the ones due today.`);
        const actions = element('div', 'hep-session-actions');
        actions.append(button('Start session', renderIntro, 'data-hep-start'), button('Progress log', () => renderHistory(true), 'data-hep-log', false, true));
        panel.append(actions, definitionList([['How often', program.frequency], ['Equipment', program.equipment]]));
        if (document.getElementById('video')) {
            const video = element('a', 'hep-session-video-link', 'Watch the exercise video');
            video.href = '#video';
            panel.append(video);
        }
        const goals = element('details', 'hep-session-options');
        goals.append(element('summary', '', 'Program goal and checkpoint'),
            definitionList([['Program goal', program.goal], ['Checkpoint', program.checkpoint]]));
        panel.append(goals);
        if (moveFocus) focusHeading(heading);
    }
    // First screen of the session view: what today's session involves.
    function renderIntro() {
        state.view = 'intro';
        clearFocus();
        openFocus();
        focusHead.append(closeButton(), element('p', 'hep-focus-label', 'Guided session'));
        const heading = focusHeadingElement(document.getElementById('page-title')?.textContent.trim() || program.title);
        focusBody.append(heading, definitionList([['How often', program.frequency], ['Equipment', program.equipment]]));
        focusBody.append(element('h4', '', 'Which exercises are due today?'));
        paragraph(focusBody, program.programIntro, 'hep-plan-instructions');
        if (firstStage) {
            const cue = element('p', 'hep-first-stage');
            cue.append(element('strong', '', 'Where to start'), document.createTextNode(firstStage));
            focusBody.append(cue);
        }
        const choicesHeading = element('h4', '', 'Available exercises');
        focusBody.append(stopSigns(), choicesHeading);
        paragraph(focusBody, 'Check only the exercises in your plan for today. Leave the boxes empty to review all options one at a time.', 'hep-session-entry-meta');
        const plan = element('ul', 'hep-session-plan');
        plan.setAttribute('aria-label', 'Choose exercises for today');
        const checked = () => boxes.flatMap((box, index) => box.checked ? [index] : []);
        const jump = button('Choose exercises', () => focusHeading(choicesHeading), 'data-hep-choose');
        const begin = button('Review all', () => {
            const selected = checked();
            startSession(selected.length ? selected : boxes.map((_, index) => index));
        }, 'data-hep-begin', true);
        const boxes = program.exercises.map((exercise, index) => {
            const row = element('li');
            const label = element('label');
            const box = element('input');
            box.type = 'checkbox';
            const text = element('span');
            const name = element('span', 'hep-choice-name', exercise.name);
            name.id = `hep-choice-${index}`;
            box.setAttribute('aria-labelledby', name.id);
            text.append(name);
            const hint = program.sessionHints?.[exercise.name];
            if (hint) {
                const note = element('small', '', hint);
                note.id = `hep-choice-hint-${index}`;
                box.setAttribute('aria-describedby', note.id);
                text.append(note);
            }
            box.addEventListener('change', () => {
                const size = checked().length;
                jump.hidden = size > 0;
                begin.classList.toggle('is-secondary', !size);
                begin.textContent = size ? `Begin ${size} ${size === 1 ? 'exercise' : 'exercises'}` : 'Review all';
                announce(begin.textContent);
            });
            label.append(box, text);
            row.append(label);
            plan.append(row);
            return box;
        });
        focusBody.append(plan);
        focusFoot.append(jump, begin);
        focusHeading(heading);
    }
    function stopSigns() {
        const details = element('details', 'hep-session-detail hep-session-stop');
        details.setAttribute('data-hep-stop-signs', '');
        details.append(element('summary', '', 'Stop signs'), element('p', '', program.red), pageLink('Read the full program fit & safety guidance', 'fit'));
        return details;
    }
    function settingsPanel(onChange) {
        const settings = element('div', 'hep-session-settings');
        settings.id = 'hep-session-settings';
        const label = element('label', 'hep-session-check');
        const input = element('input');
        input.type = 'checkbox';
        input.checked = state.recordLoad;
        input.setAttribute('data-hep-record-load', '');
        label.append(input, element('span', '', 'Record weight or band'));
        const help = element('p', 'hep-session-entry-meta', 'Adds one optional box to exercises that use resistance, saved with the session if you save it.');
        input.addEventListener('change', () => {
            state.recordLoad = input.checked;
            onChange();
            input.focus({ preventScroll: true });
            announce(state.recordLoad ? 'Weight or band boxes are on.' : 'Weight or band boxes are off.');
        });
        settings.append(label, help);
        return settings;
    }
    function setTracker({ minimum, maximum }) {
        const index = state.index;
        const group = element('div', 'hep-session-sets');
        group.setAttribute('role', 'group');
        const optional = maximum === minimum ? ''
            : maximum - minimum === 1 ? ` Set ${maximum} is optional.` : ` Sets ${minimum + 1} to ${maximum} are optional.`;
        const label = element('p', 'hep-session-sets-label', `${setTapInstruction(program.exercises[index].dose)}${optional}`);
        label.id = 'hep-sets-label';
        group.setAttribute('aria-labelledby', label.id);
        const row = element('div', 'hep-session-set-row');
        const circles = [];
        const update = () => {
            circles.forEach((circle, position) => {
                const done = position < state.setCounts[index];
                circle.setAttribute('aria-pressed', String(done));
                circle.replaceChildren(done ? icon('check') : document.createTextNode(String(position + 1)));
            });
        };
        for (let number = 1; number <= maximum; number += 1) {
            const circle = element('button', `hep-session-set${number > minimum ? ' is-optional' : ''}`);
            circle.type = 'button';
            circle.setAttribute('data-hep-set-count', String(number));
            circle.setAttribute('aria-label', `Set ${number}${number > minimum ? ' (optional)' : ''}`);
            circle.addEventListener('click', () => {
                state.setCounts[index] = state.setCounts[index] >= number ? number - 1 : number;
                update();
                const total = state.setCounts[index];
                announce(`${total} ${total === 1 ? 'set' : 'sets'} marked.`);
            });
            circles.push(circle);
            row.append(circle);
        }
        update();
        group.append(label, row);
        return group;
    }
    function sessionsByDate() {
        // Validated dates are YYYY-MM-DD. A stable sort keeps the entry order
        // on the same day without changing which 30 additions are retained.
        return [...state.records].sort((a, b) => b.date.localeCompare(a.date));
    }
    function loadField() {
        const index = state.index;
        const wrapper = element('div', 'hep-session-field hep-session-load');
        const label = element('label', '', 'Weight or band (optional)');
        const input = element('input');
        input.type = 'text';
        input.id = `hep-load-${index}`;
        input.maxLength = 60;
        input.autocomplete = 'off';
        input.placeholder = 'For example: 10 lb or light blue band';
        input.value = state.loads[index];
        input.setAttribute('data-hep-load', '');
        label.htmlFor = input.id;
        input.addEventListener('input', () => { state.loads[index] = input.value; });
        wrapper.append(label, input);
        const last = sessionsByDate().find(record => record.workout?.[index]?.sets.some(hasRecordedSetDetails));
        if (last) {
            const entry = last.workout[index];
            const previous = element('p', 'hep-session-entry-meta', `Last recorded ${displayDate(last.date)}: ${describeSet(entry.sets.find(hasRecordedSetDetails), entry.measure, entry.label)}`);
            previous.setAttribute('data-hep-previous-sets', '');
            wrapper.append(previous);
        }
        return wrapper;
    }
    function doseControls(card, exercise, index) {
        const guided = index !== undefined;
        const presets = program.timerOptions?.[exercise.name] || [];
        const options = doseOptions(exercise, presets, guided);
        const initial = guided ? state.variants[index] : 'starting';
        if (Object.keys(options).length === 1) {
            if (options.starting.range) card.append(setTracker(options.starting.range));
            if (presets.length) {
                const timer = mountExerciseTimer(card, presets);
                if (guided) state.exerciseTimer = timer;
            }
            return null;
        }
        const label = element('label', 'hep-dose-choice', guided ? 'Track' : 'Timer for');
        const select = element('select');
        select.setAttribute('data-hep-dose-option', '');
        const names = { starting: 'Starting dose', easier: 'Easier option', harder: 'Harder option' };
        if (!guided && !options.starting.timers.length) names.starting = 'No starting timer';
        if (options.easier?.timers.some(timer => timer.replacesSets)) names.easier = 'Easier timed holds';
        for (const kind of Object.keys(options)) {
            const option = element('option', '', names[kind]);
            option.value = kind;
            select.append(option);
        }
        label.append(select);
        const status = element('div');
        status.setAttribute('role', 'status');
        const cue = element('p', 'hep-dose-cue');
        const warning = element('p', 'hep-dose-warning');
        status.append(warning, cue);
        const tools = element('div', 'hep-dose-tools');
        tools.addEventListener('click', () => { warning.textContent = ''; });
        card.append(label, status, tools);
        let timer, selected;
        function choose(kind) {
            warning.textContent = '';
            if (selected === kind) return;
            const { range, timers } = options[kind];
            if (timer?.active || (guided && state.setCounts[index] > (range?.maximum || 0))) {
                select.value = selected;
                warning.textContent = timer?.active ? 'Finish or cancel the timer before switching options.'
                    : 'Unmark extra sets before switching options.';
                return;
            }
            selected = select.value = kind;
            if (guided) {
                state.variants[index] = kind;
                card.querySelector('.hep-session-prescription dt').textContent = kind === 'starting' ? 'How much' : 'Starting dose';
                const how = card.querySelector(':scope > h4');
                if (how) how.textContent = kind === 'starting' ? 'How to do it' : 'How to do the starting exercise';
            }
            cue.textContent = kind === 'starting' ? '' : exercise[kind];
            timer?.cleanup();
            tools.replaceChildren();
            if (range) tools.append(setTracker(range));
            if (presets.length) timer = mountExerciseTimer(tools, timers);
            if (guided) state.exerciseTimer = timer;
        }
        choose(initial);
        select.addEventListener('change', () => choose(select.value));
        return { options, use(kind) { choose(kind); focusInBody(select); } };
    }
    function modifiers(exercise, tracker) {
        const index = state.index;
        const wrapper = element('div', 'hep-session-modifiers');
        const toggles = element('div', 'hep-session-modifier-buttons');
        const box = element('div', 'hep-session-modifier');
        box.id = 'hep-session-modifier';
        const kinds = [['easier', 'Make it easier', 'Easier option'], ['harder', 'Make it harder', 'Harder option']];
        const show = () => {
            const kind = state.shown[index];
            toggles.querySelectorAll('button').forEach(toggle => {
                toggle.setAttribute('aria-expanded', String(toggle.dataset.kind === kind));
            });
            box.hidden = !kind;
            box.className = `hep-session-modifier${kind ? ` is-${kind}` : ''}`;
            box.replaceChildren();
            if (!kind) return;
            box.append(element('h4', '', kinds.find(([name]) => name === kind)[2]), element('p', '', exercise[kind]));
            if (tracker?.options[kind]) {
                box.append(button('Use this option', () => tracker.use(kind), 'data-hep-use-option', true));
            }
            if (kind === 'harder') box.append(pageLink('When to move to the next stage', 'progress'));
        };
        kinds.forEach(([kind, label]) => {
            const toggle = button(label, () => {
                state.shown[index] = state.shown[index] === kind ? '' : kind;
                show();
            }, `data-hep-${kind}`, true);
            toggle.dataset.kind = kind;
            toggle.setAttribute('aria-controls', box.id);
            toggles.append(toggle);
        });
        show();
        wrapper.append(toggles, box);
        return wrapper;
    }
    function renderExercise(moveFocus = false) {
        state.view = 'exercise';
        clearFocus();
        openFocus();
        const exercise = program.exercises[state.index];
        const { completed, skipped } = counts();
        const markedCount = completed + skipped;
        const current = state.order.indexOf(state.index);
        const total = state.order.length;
        const finishNext = current === total - 1 ||
            (markedCount === total - 1 && state.steps[state.index] === null);
        const progressGroup = element('div', 'hep-session-progress');
        const position = element('p', '', `Exercise ${current + 1} of ${total}`);
        position.id = 'hep-exercise-position';
        const progress = element('progress');
        progress.max = total;
        progress.value = markedCount;
        progress.setAttribute('aria-label', 'Exercises marked done or skipped');
        progress.setAttribute('aria-valuetext', `${markedCount} of ${total} exercises marked`);
        progressGroup.append(position, progress);
        focusHead.append(closeButton(), progressGroup);
        const card = element('article', 'hep-session-exercise');
        card.setAttribute('data-hep-exercise', '');
        const heading = focusHeadingElement(exercise.name);
        heading.setAttribute('data-hep-exercise-title', '');
        heading.setAttribute('aria-describedby', position.id);
        const prescription = definitionList([['How much', exercise.dose], ['How often', exercise.frequency]]);
        card.append(heading, prescription);
        if (current === 0 && program.strengthStartIndex !== undefined && state.index < program.strengthStartIndex) {
            // The first impact drill requires clearance. Put this choice before its running dose.
            const startingCue = element('p', 'hep-first-stage');
            startingCue.append(element('strong', '', 'Where to start'), document.createTextNode(firstStage || program.programIntro));
            prescription.before(startingCue);
            const strength = state.order.find(index => index >= program.strengthStartIndex);
            if (strength !== undefined) prescription.before(button('Go to strength exercises', () => {
                state.index = strength;
                renderExercise(true);
            }, 'data-hep-strength-start', true));
        }
        const tracker = doseControls(card, exercise, state.index);
        const howHeading = element('h4', '', state.variants[state.index] === 'starting' ? 'How to do it' : 'How to do the starting exercise');
        card.append(howHeading, element('p', '', exercise.how), modifiers(exercise, tracker));
        if (state.order.some(index => program.workoutOptions?.[index].resistance)) {
            const showLoad = () => {
                card.querySelector('.hep-session-load')?.remove();
                if (state.recordLoad && program.workoutOptions[state.index].resistance) howHeading.before(loadField());
            };
            showLoad();
            const options = settingsPanel(showLoad);
            options.hidden = !state.settingsOpen;
            const settings = iconButton('Session settings', 'settings', () => {
                state.settingsOpen = !state.settingsOpen;
                options.hidden = !state.settingsOpen;
                if (state.settingsOpen) focusBody.scrollTop = 0;
                settings.setAttribute('aria-expanded', String(state.settingsOpen));
                settings.focus({ preventScroll: true });
            }, 'data-hep-settings');
            settings.setAttribute('aria-expanded', String(state.settingsOpen));
            settings.setAttribute('aria-controls', options.id);
            focusHead.append(settings);
            focusBody.append(options);
        }
        if (state.steps[state.index]) paragraph(card, `Previously marked ${state.steps[state.index] === 'done' ? 'done' : 'skipped'}. You can change this with the buttons below.`, 'hep-session-entry-meta');
        if (current === 0) paragraph(card, 'Skip an exercise if it is for another day or a later stage, or if your clinician told you to leave it out.', 'hep-session-entry-meta');
        card.append(stopSigns());
        focusBody.append(card);
        const advance = choice => {
            state.steps[state.index] = choice;
            if (finishNext) {
                if (state.savedId) saveExerciseCorrections();
                renderFinish(true);
            } else {
                state.index = state.order[current + 1];
                renderExercise(true);
            }
        };
        const previous = iconButton('Previous exercise', 'back', () => {
            state.index = state.order[current - 1];
            renderExercise(true);
        }, 'data-hep-back');
        previous.disabled = current === 0;
        focusFoot.append(previous,
            button(finishNext ? 'Skip & finish' : 'Skip', () => advance('skipped'), 'data-hep-skip', true),
            button(finishNext ? 'Done & finish' : 'Done', () => advance('done'), 'data-hep-done'));
        if (moveFocus) focusHeading(heading);
    }

    function responseSelect(labelText, id, value) {
        const wrapper = element('div', 'hep-session-field');
        const label = element('label', '', labelText);
        label.htmlFor = id;
        const select = element('select');
        select.id = id;
        NEXT_MORNING_RESPONSES.forEach(response => {
            const option = element('option', '', response.label);
            option.value = response.value;
            select.append(option);
        });
        select.value = value;
        wrapper.append(label, select);
        return { wrapper, select };
    }
    function textField(labelText, id, type, value, maximum, update) {
        const wrapper = element('div', 'hep-session-field');
        const label = element('label', '', labelText);
        label.htmlFor = id;
        const input = element(type === 'textarea' ? 'textarea' : 'input');
        if (type !== 'textarea') input.type = type;
        else input.rows = 3;
        input.id = id;
        input.value = value;
        if (maximum) input.maxLength = maximum;
        input.addEventListener('input', () => update(input.value));
        wrapper.append(label, input);
        return { wrapper, input };
    }
    // Weight or band entries reuse the existing recorded-set format, so older
    // workout logs and new entries display and print the same way.
    function sessionWorkout() {
        if (!state.recordLoad || !program.workoutOptions) return null;
        const loads = state.steps.map((step, index) => step === 'done' && program.workoutOptions[index].resistance
            ? state.loads[index].trim().slice(0, 60) : '');
        if (!loads.some(Boolean)) return null;
        return state.steps.map((step, index) => ({
            status: step, measure: program.workoutOptions[index].measure, label: program.workoutOptions[index].label,
            sets: loads[index] ? [{ amount: null, holdSeconds: null, load: null, unit: 'other', resistance: loads[index], note: '' }] : []
        }));
    }
    function exerciseResults() {
        const setCounts = state.steps.map((step, index) => step === 'done' ? state.setCounts[index] : 0);
        return {
            ...counts(), outcomes: [...state.steps],
            setCounts: setCounts.some(Boolean) ? setCounts : undefined,
            workout: sessionWorkout() || undefined
        };
    }
    function saveExerciseCorrections() {
        const index = state.records.findIndex(record => record.id === state.savedId);
        if (index < 0) return;
        const updated = createSessionRecord({
            ...state.records[index], ...exerciseResults(), ...editStamps(state.records[index], 'entry')
        }, exerciseCount);
        if (!updated) return;
        state.records[index] = updated;
        persistProgress();
    }
    function entryFields(open) {
        const details = element('details', 'hep-session-options hep-session-log-details');
        details.open = open;
        details.append(element('summary', '', 'Add a note or change the date'));
        const dateField = textField('Session date', 'hep-session-date', 'date', state.date, null, value => { state.date = value; });
        dateField.input.required = true;
        dateField.input.min = '1000-01-01';
        dateField.input.max = '9999-12-31';
        const savedGoal = () => state.records.find(record => record.id === state.savedId)?.goal;
        const goalField = textField('Activity goal (optional)', 'hep-session-goal', 'text', state.draftGoal ?? savedGoal() ?? state.goal, 140, value => {
            state.draftGoal = value === (savedGoal() ?? state.goal) ? null : value;
        });
        goalField.input.placeholder = 'For example: walk to the park comfortably';
        const notesField = textField('Notes (optional)', 'hep-session-notes', 'textarea', state.notes, 200, value => { state.notes = value; });
        notesField.input.placeholder = 'How it felt, what you changed, or anything to discuss at follow-up';
        details.append(dateField.wrapper, goalField.wrapper, notesField.wrapper);
        return { details, dateInput: dateField.input };
    }
    function commitDraftGoal() {
        if (state.draftGoal === null) return;
        state.goal = state.draftGoal;
        state.goalChanged = true;
        state.draftGoal = null;
    }
    function saveSession(optIn, dateInput, focusTarget = 'saved') {
        const now = Date.now();
        const record = createSessionRecord({
            ...exerciseResults(), id: newRecordId(), date: state.date, response: state.response,
            notes: state.notes, goal: state.draftGoal ?? state.goal, createdAt: now, updatedAt: now
        }, exerciseCount);
        if (!record) {
            announce('Check the session date and field lengths before saving.');
            if (dateInput) {
                dateInput.closest('details').open = true;
                dateInput.focus();
            }
            return false;
        }
        if (optIn) {
            state.keep = true;
            storageCheckbox.checked = true;
        }
        state.records = [record, ...state.records].slice(0, MAX_RECORDS);
        commitDraftGoal();
        state.savedId = record.id;
        const saved = persistProgress({ explicitOptIn: optIn, newEntry: record });
        updateStorageHelp();
        updateClearButton();
        renderFinish(false);
        if (focusTarget === 'heading') focusHeading(focusBody.querySelector('#hep-focus-title'));
        else if (focusTarget === 'saved') {
            const message = focusBody.querySelector('[data-hep-saved]');
            if (message) focusInBody(message);
        }
        if (saved) announce(optIn ? 'Session saved on this device. Later sessions will save automatically.' : 'Session saved to your progress log on this device.');
        return true;
    }
    function hasPendingEntryEdits() {
        if (!state.started) return false;
        const current = state.records.find(record => record.id === state.savedId);
        if (current) return state.date !== current.date || state.notes !== current.notes || state.draftGoal !== null;
        return state.date !== state.initialDate || Boolean(state.notes) || state.draftGoal !== null
            || (state.recordLoad && state.loads.some(load => load.trim()));
    }
    function warnBeforeLeaving(event) {
        event.preventDefault();
        event.returnValue = true;
    }
    function refreshEntryStatus() {
        if (hasPendingEntryEdits()) window.addEventListener('beforeunload', warnBeforeLeaving);
        else window.removeEventListener('beforeunload', warnBeforeLeaving);
        const saved = focusBody.querySelector('[data-hep-saved]');
        if (!saved) return;
        const message = savedEntryMessage();
        if (saved.textContent !== message) saved.textContent = message;
    }
    function updateSavedEntry(dateInput) {
        const current = state.records.find(record => record.id === state.savedId);
        if (!current) return false;
        const updated = createSessionRecord({
            ...current, date: state.date, notes: state.notes, goal: state.draftGoal ?? current.goal, ...editStamps(current, 'entry')
        }, exerciseCount);
        if (!updated) {
            announce('Check the session date and field lengths before updating this entry.');
            dateInput.closest('details').open = true;
            dateInput.focus();
            dateInput.reportValidity();
            return false;
        }
        Object.assign(current, updated);
        commitDraftGoal();
        const saved = persistProgress();
        refreshEntryStatus();
        if (saved) announce(state.keep ? 'Entry updated and saved in this browser.' : `Entry updated. Device saving is off. ${UNSAVED_ENTRIES_HELP}`);
        else {
            const message = focusBody.querySelector('[data-hep-saved]');
            if (message) focusInBody(message);
        }
        return saved;
    }
    function savedEntryMessage() {
        if (hasPendingEntryEdits()) {
            return state.keep ? 'Unsaved changes. Choose Update entry, Done or View progress log to save them.'
                : 'Saving is off. Choose Update entry, Done or View progress log to keep your changes for this visit.';
        }
        if (state.keep) return 'Saved to your progress log on this device.';
        const reason = state.storageAvailable ? '' : 'This browser could not save the entry on this device. ';
        return `${reason}Added to your progress log for this visit. ${UNSAVED_ENTRIES_HELP}`;
    }
    function saveSection() {
        const section = element('section', 'hep-session-save');
        section.setAttribute('data-hep-save-panel', '');
        if (state.savedId && state.records.some(record => record.id === state.savedId)) {
            const saved = element('p', 'hep-session-saved', savedEntryMessage());
            saved.tabIndex = -1;
            saved.setAttribute('data-hep-saved', '');
            const fields = entryFields(false);
            fields.details.addEventListener('input', () => {
                const previous = saved.textContent;
                refreshEntryStatus();
                if (saved.textContent !== previous) announce(saved.textContent);
            });
            const update = button('Update entry', () => updateSavedEntry(fields.dateInput), 'data-hep-update-entry', true);
            fields.details.append(update);
            const log = button('View progress log', () => endSession(true), 'data-hep-log', false, true);
            section.append(saved, fields.details, log);
            return section;
        }
        if (!state.storageAvailable) {
            paragraph(section, `This browser is blocking storage, so this session can’t be saved here. ${UNSAVED_ENTRIES_HELP}`);
            return section;
        }
        const heading = element('h4', '', 'Save this session on this device?');
        heading.id = 'hep-save-heading';
        const help = element('p', '', state.keep
            ? 'Choose Save session to add this entry to your log. Later sessions will save automatically.'
            : SAVE_PROMPT_HELP);
        const form = element('form', 'hep-session-form');
        form.setAttribute('data-hep-review', '');
        form.setAttribute('aria-labelledby', heading.id);
        const fields = entryFields(Boolean(state.notes) || state.draftGoal !== null || state.date !== state.initialDate);
        fields.details.addEventListener('input', refreshEntryStatus);
        const actions = element('div', 'hep-session-actions');
        const save = element('button', 'hep-session-button', 'Save session');
        save.type = 'submit';
        save.setAttribute('data-hep-save', '');
        actions.append(save);
        form.append(fields.details, actions);
        form.addEventListener('invalid', () => { fields.details.open = true; }, true);
        form.addEventListener('submit', event => {
            event.preventDefault();
            saveSession(!state.keep, fields.dateInput);
        });
        section.append(heading, help, form);
        return section;
    }
    function unmarkedMessage(count) {
        return count === 1 ? 'One exercise is still unmarked.' : `${count} exercises are still unmarked.`;
    }
    function renderFinish(moveFocus = false) {
        state.view = 'finish';
        clearFocus();
        openFocus();
        focusHead.append(closeButton(), element('p', 'hep-focus-label', 'Guided session'));
        const totals = counts();
        const unmarked = state.order.length - totals.completed - totals.skipped;
        const heading = focusHeadingElement(unmarked ? 'Almost done' : 'Session complete');
        const summary = element('p', 'hep-session-entry-summary');
        const completed = element('span', '', `${totals.completed} done`);
        completed.setAttribute('data-hep-completed-count', '');
        const skipped = element('span', '', `${totals.skipped} skipped`);
        skipped.setAttribute('data-hep-skipped-count', '');
        summary.append(completed, document.createTextNode(' · '), skipped);
        focusBody.append(heading, summary);
        const previous = iconButton('Previous exercise', 'back', () => renderExercise(true), 'data-hep-back');
        if (unmarked) {
            paragraph(focusBody, unmarkedMessage(unmarked));
            const actions = element('div', 'hep-session-actions');
            actions.append(button(`Mark ${unmarked} as skipped`, () => {
                state.steps = state.steps.map(step => step === null ? 'skipped' : step);
                renderFinish(true);
            }, 'data-hep-skip-unmarked'), button('Return to unmarked exercises', () => {
                state.index = state.steps.indexOf(null);
                renderExercise(true);
            }, 'data-hep-return-unmarked', true));
            focusBody.append(actions);
            focusFoot.append(previous, button('End without saving', () => endSession(false), 'data-hep-finish', true));
            if (moveFocus) focusHeading(heading);
            return;
        }
        // Once saving is on, later sessions are added without asking again.
        if (state.keep && state.storageAvailable && !state.savedId && !state.requireExplicitSave
            && saveSession(false, null, moveFocus ? 'heading' : 'none')) return;
        const checkIn = element('section', 'hep-session-check-in');
        checkIn.append(element('h4', '', 'Check in tomorrow morning'), element('p', '', program.responseIntro));
        const rules = element('div', 'hep-session-rules');
        [['Green light', program.green], ['Yellow light', program.yellow], ['Red light', program.red]].forEach(([label, text]) => {
            const rule = element('section');
            rule.append(element('h5', '', label), element('p', '', text));
            rules.append(rule);
        });
        checkIn.append(rules);
        focusBody.append(saveSection(), checkIn);
        focusFoot.append(previous, state.savedId
            ? button('Done', () => endSession(false), 'data-hep-finish-done')
            : button('Finish without saving', () => endSession(false), 'data-hep-finish', true));
        refreshEntryStatus();
        if (moveFocus) focusHeading(heading);
    }
    function showDiscardConfirmation() {
        // Choosing Keep editing must never trigger a save on the way back.
        state.requireExplicitSave = true;
        const heading = focusHeadingElement('Discard this session?');
        const actions = element('div', 'hep-session-actions');
        actions.append(button('Keep editing', () => renderFinish(true), 'data-hep-cancel-discard'),
            button('Discard session', () => endSession(false, true), 'data-hep-confirm-discard', true));
        focusBody.replaceChildren(heading);
        paragraph(focusBody, 'You will lose the details you entered. Nothing will be added to your progress log.');
        focusBody.append(actions);
        focusFoot.replaceChildren();
        focusHeading(heading);
    }
    function endSession(showLog, discard = false) {
        if (!discard && hasPendingEntryEdits()) {
            if (!state.savedId) return showDiscardConfirmation();
            if (!updateSavedEntry(focusBody.querySelector('#hep-session-date'))) return;
        }
        const saved = Boolean(state.savedId);
        state.started = false;
        state.savedId = null;
        state.notes = '';
        state.draftGoal = null;
        state.loads = perExercise('');
        refreshEntryStatus();
        state.view = showLog ? 'history' : 'welcome';
        hideFocus();
        clearFocus();
        document.documentElement.classList.remove('hep-focus-open');
        if (showLog) renderHistory(true);
        else renderWelcome(true);
        announce(saved ? (state.keep ? 'Session finished and saved on this device.' : 'Session finished. It is in your progress log until you leave this page.') : 'Session finished without a log entry.');
    }

    function returnToSession() {
        if (!state.started) { renderIntro(); return; }
        // A suspended tab can resume before its storage event arrives.
        try { observeProgressClear(readClearRevision()); } catch { /* Keep the active session usable. */ }
        if (state.resumeView === 'finish') renderFinish(true);
        else if (state.exerciseTimer?.active) {
            state.view = 'exercise';
            openFocus();
            focusHeading(focusBody.querySelector('[data-hep-exercise-title]'));
        } else renderExercise(true);
    }
    function describeSetCounts(record) {
        if (!record.setCounts) return '';
        return record.setCounts.map((count, index) => count ? `${program.exercises[index].name} ${count}` : '')
            .filter(Boolean).join(' · ');
    }
    function describeOutcomes(record) {
        return ['done', 'skipped'].flatMap(status => {
            const names = program.exercises.filter((_, index) => record.outcomes[index] === status)
                .map(exercise => exercise.name);
            return names.length ? [`${status === 'done' ? 'Done' : 'Skipped'}: ${names.join(', ')}`] : [];
        });
    }
    function renderHistory(moveFocus = false) {
        state.view = 'history';
        resetPanel();
        showInlineSections();
        const heading = panelHeading('Progress log');
        paragraph(panel, 'A record of your sessions and next-morning responses to bring to follow-up. Keep using your program’s dose, frequency, and symptom rules.');
        const actions = element('div', 'hep-session-actions');
        actions.append(button(state.started ? 'Return to session' : 'Start session', state.started ? returnToSession : renderIntro, state.started ? 'data-hep-resume' : 'data-hep-start'));
        const printButton = button('Preview & print summary', previewSummary, 'data-hep-preview-summary', true);
        printButton.setAttribute('aria-haspopup', 'dialog');
        printButton.disabled = state.records.length === 0;
        actions.append(printButton);
        const clearButton = button('Clear progress', () => showClearConfirmation(clearButton), 'data-hep-clear', false, true);
        clearButton.disabled = !canClearProgress();
        actions.append(clearButton);
        panel.append(actions);
        const history = element('div', 'hep-session-history');
        history.setAttribute('data-hep-history', '');
        if (state.records.length === 0) {
            paragraph(history, 'No entries yet. At the end of a session you can save it here.', 'hep-session-empty');
        } else {
            paragraph(history, `${state.records.length} ${state.records.length === 1 ? 'entry' : 'entries'} · The summary includes up to 6 recent entries and the latest recorded set details.`);
            sessionsByDate().forEach((record, index) => {
                const entry = element('article', 'hep-session-entry');
                entry.setAttribute('data-hep-entry', record.id);
                const entryHeading = element('h4', '', displayDate(record.date));
                entry.append(entryHeading);
                paragraph(entry, `${record.completed} done · ${record.skipped} skipped`, 'hep-session-entry-meta');
                if (record.goal) paragraph(entry, `Activity goal: ${record.goal}`);
                if (record.notes) paragraph(entry, `Notes: ${record.notes}`);
                if (record.setCounts) paragraph(entry, `Sets: ${describeSetCounts(record)}`, 'hep-session-entry-meta');
                if (record.workout) appendWorkoutDetails(entry, record.workout, program.exercises);
                else if (record.outcomes) {
                    const details = element('details', 'hep-workout-record');
                    details.append(element('summary', '', 'Exercises done and skipped'));
                    for (const line of describeOutcomes(record)) paragraph(details, line);
                    entry.append(details);
                }
                const response = responseSelect(`Next-morning response for ${displayDate(record.date)}`, `hep-response-${index}`, record.response);
                response.select.setAttribute('data-hep-next-response', '');
                response.select.addEventListener('change', () => {
                    if (!RESPONSE_VALUES.has(response.select.value)) return;
                    const current = state.records.find(item => item.id === record.id);
                    if (!current) return;
                    current.response = response.select.value;
                    Object.assign(current, editStamps(current, 'response'));
                    state.pendingResponses.add(current.id);
                    if (persistProgress()) announce(state.keep ? 'Next-morning response updated and saved in this browser.' : `Next-morning response updated. Device saving is off. ${UNSAVED_ENTRIES_HELP}`);
                });
                entry.append(response.wrapper);
                history.append(entry);
            });
        }
        panel.append(history);
        if (moveFocus) focusHeading(heading);
    }
    function showClearConfirmation(trigger) {
        if (panel.querySelector('[data-hep-clear-confirmation]')) return;
        const confirmation = element('div', 'hep-session-inline-confirm');
        confirmation.setAttribute('data-hep-clear-confirmation', '');
        const heading = element('h4', '', 'Clear this program’s progress?');
        paragraph(confirmation, 'This removes all entries and the activity goal for this program from this browser and its open tabs.');
        const actions = element('div', 'hep-session-actions');
        const confirm = button('Yes, clear progress', () => {
            const revision = newRecordId();
            let revisionStored = false;
            let removed = false;
            try {
                window.localStorage.removeItem(key);
                removed = true;
            } catch { /* Keep clearing available so the visitor can retry. */ }
            try {
                window.localStorage.setItem(clearKey, revision);
                revisionStored = true;
            } catch { /* Notify other tabs through the channel below. */ }
            let notified = revisionStored;
            if (!notified && clearChannel) {
                try {
                    clearChannel.postMessage('clear');
                    notified = true;
                } catch { /* This tab can still clear its own entries. */ }
            }
            clearProgressInMemory(revisionStored ? revision : state.clearRevision, !removed, true);
            if (!removed) announce('Progress cleared from this tab. Browser storage is unavailable, so previously saved entries could not be removed.');
            else if (!notified) announce('Progress cleared from this tab and browser storage. Other open tabs could not be notified.');
            else announce('Progress cleared for this program. Device saving is off.');
        }, 'data-hep-confirm-clear');
        const cancel = button('Cancel', () => {
            confirmation.remove();
            trigger.focus();
            announce('Progress was kept.');
        }, 'data-hep-cancel-clear', true);
        actions.append(confirm, cancel);
        confirmation.prepend(heading);
        confirmation.append(actions);
        trigger.parentElement.after(confirmation);
        cancel.focus();
    }

    // Use a separate dialog so a paused exercise and its timer stay intact.
    let preview = null;
    function closeSummaryPreview() {
        if (!preview) return;
        preview.close?.();
        preview.remove();
        preview = null;
        document.documentElement.classList.remove('hep-focus-open');
        panel.querySelector('[data-hep-preview-summary]')?.focus({ preventScroll: true });
    }
    function previewSummary() {
        if (state.printing || preview || !state.records.length) return;
        const sessions = sessionsByDate();
        const entries = sessions.slice(0, 6);
        const goal = state.goal;
        const workout = sessions.find(record => record.workout?.some(entry => entry.sets.some(hasRecordedSetDetails)));
        preview = element('dialog', 'hep-session-dialog hep-summary-preview');
        preview.setAttribute('aria-labelledby', 'hep-preview-title');
        const frame = element('div', 'hep-focus');
        const body = element('div', 'hep-focus-body');
        const heading = element('h3', '', 'Print preview');
        heading.id = 'hep-preview-title';
        heading.tabIndex = -1;
        body.append(heading);
        paragraph(body, 'Review the details below before you print or save a PDF. Nothing is sent to your doctor.');
        if (workout && !entries.includes(workout)) {
            paragraph(body, `The summary also includes set details from ${displayDate(workout.date)}, a workout outside the latest 6 entries.`, 'hep-first-stage');
        }
        let report = buildSummary(entries, goal, workout, false);
        if (entries.some(record => record.outcomes)) {
            const label = element('label', 'hep-session-check');
            const input = element('input');
            input.type = 'checkbox';
            input.setAttribute('data-hep-print-names', '');
            input.addEventListener('change', () => {
                const next = buildSummary(entries, goal, workout, input.checked);
                report.replaceWith(next);
                report = next;
            });
            label.append(input, element('span', '', 'Include lists of exercises done and skipped when available'));
            body.append(label);
            if (workout || entries.some(record => record.setCounts)) {
                paragraph(body, 'Set counts and workout details always include exercise names.', 'hep-session-entry-meta');
            }
        }
        body.append(report);
        const actions = element('div', 'hep-focus-foot');
        actions.append(button('Back to log', closeSummaryPreview, 'data-hep-preview-back', true),
            button('Print or save PDF', () => {
                closeSummaryPreview();
                printSummary(report);
            }, 'data-hep-print-summary'));
        frame.append(body, actions);
        preview.append(frame);
        preview.addEventListener('close', event => {
            if (event.target === preview) closeSummaryPreview();
        });
        shell.append(preview);
        document.documentElement.classList.add('hep-focus-open');
        if (typeof preview.showModal === 'function') preview.showModal();
        else {
            preview.setAttribute('open', '');
            preview.addEventListener('keydown', event => {
                if (event.key === 'Escape') closeSummaryPreview();
            });
        }
        heading.focus();
    }
    function resetSummaryPrint() {
        if (!state.printing && !state.printout) return;
        if (state.printTimer !== null) window.clearTimeout(state.printTimer);
        state.printTimer = null;
        state.printing = false;
        state.printout?.remove();
        state.printout = null;
        document.body.classList.remove('hep-summary-printing');
        root.querySelectorAll('[data-hep-preview-summary]').forEach(node => {
            node.disabled = state.records.length === 0;
            node.removeAttribute('aria-busy');
            if (document.activeElement === document.body) node.focus({ preventScroll: true });
        });
    }
    function buildSummary(entries, goal, latestWorkout, includeNames) {
        const report = element('article', 'hep-summary-printout');
        report.setAttribute('aria-label', 'Patient-recorded exercise follow-up summary');
        report.append(element('h1', '', 'Exercise follow-up summary'));
        paragraph(report, 'Patient-recorded', 'hep-summary-meta');
        report.append(element('h2', '', program.title));
        const entryCount = entries.length;
        paragraph(report, `Prepared ${displayDate(localDateString())} · Latest ${entryCount} ${entryCount === 1 ? 'entry' : 'entries'}`, 'hep-summary-meta');
        if (goal) paragraph(report, `Current activity goal: ${goal}`, 'hep-summary-goal');
        const table = element('table', 'hep-summary-table');
        const caption = element('caption', '', 'Patient-recorded sessions and next-morning responses');
        const head = element('thead');
        const headRow = element('tr');
        const labels = ['Date', 'Done', 'Skipped', 'Next-morning response', 'Notes / activity goal'];
        labels.forEach(label => {
            const cell = element('th', '', label);
            cell.scope = 'col';
            headRow.append(cell);
        });
        head.append(headRow);
        const body = element('tbody');
        entries.forEach(record => {
            const row = element('tr');
            const dateCell = element('th', '', displayDate(record.date));
            dateCell.scope = 'row';
            const notesCell = element('td');
            if (record.notes) paragraph(notesCell, record.notes);
            if (record.goal) paragraph(notesCell, `Goal: ${record.goal}`);
            if (record.setCounts) paragraph(notesCell, `Sets: ${describeSetCounts(record)}`);
            if (record.outcomes && includeNames) {
                for (const line of describeOutcomes(record)) paragraph(notesCell, line);
            }
            if (!notesCell.childElementCount) notesCell.textContent = 'None';
            row.append(dateCell, element('td', '', String(record.completed)), element('td', '', String(record.skipped)), element('td', '', responseLabel(record.response)), notesCell);
            Array.from(row.cells).forEach((cell, index) => { cell.dataset.label = labels[index]; });
            body.append(row);
        });
        table.append(caption, head, body);
        report.append(table);
        if (latestWorkout) {
            paragraph(report, `Set details · Most recent workout with recorded sets: ${displayDate(latestWorkout.date)}`, 'hep-summary-meta hep-summary-workout-date');
            appendWorkoutDetails(report, latestWorkout.workout, program.exercises, true);
        }
        paragraph(report, 'These entries are patient-recorded and have not been reviewed by a clinician. Use the original program’s dose, frequency, and symptom rules.');
        paragraph(report, `Program: ${program.canonical}`, 'hep-summary-meta');
        paragraph(report, 'Printing or saving this summary does not send it to your doctor. Bring it to follow-up if helpful.', 'hep-summary-meta');
        return report;
    }
    function printSummary(report) {
        if (state.printing || state.records.length === 0) return;
        if (typeof window.print !== 'function') {
            announce('Printing is unavailable in this browser. Your entries remain in the progress log.');
            return;
        }
        // Move the reviewed report intact, even if another tab has since edited the log.
        state.printout = report;
        document.body.append(state.printout);
        document.body.classList.add('hep-summary-printing');
        state.printing = true;
        root.querySelectorAll('[data-hep-preview-summary]').forEach(node => {
            node.disabled = true;
            node.setAttribute('aria-busy', 'true');
        });
        announce('Print dialog opened. Choose a printer or Save as PDF. The summary is not sent to your doctor.');
        try {
            window.print();
            // Native print usually blocks until the dialog closes. This fallback
            // also restores browsers that omit afterprint after cancellation.
            if (state.printing && !window.matchMedia?.('print').matches) {
                state.printTimer = window.setTimeout(() => {
                    state.printTimer = null;
                    if (!window.matchMedia?.('print').matches) resetSummaryPrint();
                }, 1000);
            }
        } catch {
            resetSummaryPrint();
            announce('The print dialog could not open. Your entries remain in the progress log.');
        }
    }
    function cancelPrintFallback() {
        if (state.printTimer !== null) window.clearTimeout(state.printTimer);
        state.printTimer = null;
    }
    window.addEventListener('beforeprint', () => { if (state.printing) cancelPrintFallback(); });
    window.addEventListener('afterprint', resetSummaryPrint);
    const printMedia = typeof window.matchMedia === 'function' ? window.matchMedia('print') : null;
    const handlePrintMedia = event => {
        if (event.matches) cancelPrintFallback();
        else resetSummaryPrint();
    };
    if (typeof printMedia?.addEventListener === 'function') printMedia.addEventListener('change', handlePrintMedia);
    else if (typeof printMedia?.addListener === 'function') printMedia.addListener(handlePrintMedia);

    updateStorageHelp();
    renderWelcome();
    root.hidden = false;
    document.querySelectorAll('[data-hep-launch]').forEach(link => {
        link.hidden = false;
        link.addEventListener('click', event => {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            // Keep the link's normal fragment navigation and focus an available
            // control after the browser has moved to this inline workbench.
            window.setTimeout(() => {
                if (link.hasAttribute('data-hep-launch-start')) {
                    returnToSession();
                    return;
                }
                const control = root.querySelector('[data-hep-start], [data-hep-resume]');
                if (control) control.focus({ preventScroll: true });
                else focusHeading(panel.querySelector('h3') || title);
            }, 0);
        });
    });
    document.querySelectorAll('[data-hep-card-timer]').forEach(card => {
        const exercise = program.exercises.find(item => item.name === card.dataset.hepCardTimer);
        if (exercise) doseControls(card, exercise);
    });
    if (restorationMessage) announce(restorationMessage);
}

export function initGuidedSession() {
    const root = document.querySelector('[data-hep-session]');
    const source = document.getElementById('hep-session-data');
    if (!root || !source || root.dataset.hepSessionReady === 'true') return false;
    let program;
    try { program = validateProgramData(JSON.parse(source.textContent)); } catch { return false; }
    if (!program) return false;
    initializeProgramShortcut(program.slug);
    try {
        initializeGuidedSession(root, program);
        root.dataset.hepSessionReady = 'true';
        return true;
    } catch {
        root.hidden = true;
        document.querySelectorAll('[data-hep-launch]').forEach(link => { link.hidden = true; });
        return false;
    }
}

if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initGuidedSession, { once: true });
    else initGuidedSession();
}
