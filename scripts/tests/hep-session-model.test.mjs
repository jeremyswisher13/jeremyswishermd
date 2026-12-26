import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  GUIDED_PROGRAM_SLUGS, MAX_RECORDS, SESSION_STORAGE_VERSION, createSessionRecord, doseSetRange, isValidSessionDate,
  localDateString, mergeProgressRecords, progressStorageKey, storedSessionRecord, validateProgramData, validateProgressStore,
} from '../../hep-session.js';

const programs = JSON.parse(readFileSync(new URL('../hep-programs.json', import.meta.url), 'utf8'));
const slug = 'knee-osteoarthritis-exercises';
const program = programs.find(item => item.slug === slug);
const exerciseCount = program.exercises.length;
const validProgram = { ...program, canonical: `https://jeremyswishermd.com/${slug}/` };
const validRecord = {
  id: 'session-2026-oct-07', date: '2026-10-07', completed: 4, skipped: 1,
  response: 'not-checked', notes: '', goal: '',
};
const makeStore = (records = [validRecord]) => ({ version: SESSION_STORAGE_VERSION, slug, goal: '', records });

test('concurrent progress merges retain both additions and the newest edited response without mutating either input', () => {
  const shared = { ...validRecord, createdAt: 10, updatedAt: 10 };
  const local = [{ ...shared, response: 'baseline', updatedAt: 30 }, { ...validRecord, id: 'local', createdAt: 20, updatedAt: 20 }];
  const stored = [{ ...shared, response: 'more-symptomatic', updatedAt: 40 }, { ...validRecord, id: 'peer', createdAt: 25, updatedAt: 25 }];
  const original = JSON.stringify({ local, stored });
  const merged = mergeProgressRecords(local, stored);
  assert.deepEqual(merged.map(record => record.id), ['peer', 'local', shared.id]);
  assert.equal(merged.at(-1).response, 'more-symptomatic');
  assert.equal(JSON.stringify({ local, stored }), original);
  const edited = mergeProgressRecords(local, stored, new Set([shared.id]));
  assert.equal(edited.at(-1).response, 'baseline');
  assert.ok(edited.at(-1).updatedAt > stored[0].updatedAt);
});

test('simultaneous response edits converge and merged history retains only the newest thirty additions', () => {
  const left = [{ ...validRecord, response: 'baseline', createdAt: 10, updatedAt: 30 }];
  const right = [{ ...validRecord, response: 'more-symptomatic', createdAt: 10, updatedAt: 30 }];
  assert.deepEqual(mergeProgressRecords(left, right), mergeProgressRecords(right, left));
  const older = Array.from({ length: 30 }, (_, index) => ({ ...validRecord, id: `old-${index}`, createdAt: index + 1, updatedAt: index + 1 }));
  const newer = [{ ...validRecord, id: 'new', createdAt: 40, updatedAt: 40 }];
  const merged = mergeProgressRecords(newer, older);
  assert.equal(merged.length, MAX_RECORDS);
  assert.equal(merged[0].id, 'new');
  assert.ok(!merged.some(record => record.id === 'old-0'));
});

test('a pending response never copies the older note or exercise decisions over the saved entry', () => {
  const stored = { ...validRecord, notes: 'Evening walk', goal: 'Walk to the park', completed: 5, skipped: 0, updatedAt: 20 };
  for (const updatedAt of [10, 30]) {
    const response = { ...validRecord, response: 'baseline', updatedAt };
    const [merged] = mergeProgressRecords([response], [stored], new Set([response.id]));
    assert.equal(merged.notes, stored.notes);
    assert.equal(merged.goal, stored.goal);
    assert.equal(merged.completed, 5);
    assert.equal(merged.response, 'baseline');
    assert.equal(merged.entryUpdatedAt, 20);
    assert.equal(merged.responseUpdatedAt, Math.max(updatedAt, 21));
  }
});

test('overlapping response and entry writes converge after storage events in either direction', () => {
  const entry = { ...validRecord, notes: 'Revised note', updatedAt: 20, entryUpdatedAt: 20, responseUpdatedAt: 1 };
  for (const updatedAt of [10, 20, 30]) {
    const response = { ...validRecord, response: 'baseline', updatedAt, entryUpdatedAt: 1, responseUpdatedAt: updatedAt };
    const [merged] = mergeProgressRecords([response], [entry]);
    assert.deepEqual(merged, {
      ...entry, response: 'baseline', updatedAt: Math.max(20, updatedAt), responseUpdatedAt: updatedAt,
    });
    assert.deepEqual(mergeProgressRecords([entry], [response]), [merged]);
    const roundTrip = validateProgressStore(makeStore([merged]), slug, exerciseCount);
    assert.deepEqual(roundTrip.records, [merged]);
    assert.deepEqual(mergeProgressRecords([entry], roundTrip.records), [merged]);
    assert.deepEqual(mergeProgressRecords([response], roundTrip.records), [merged]);
  }
});

test('program validation preserves the published clinical prescription and rejects incomplete or unsupported programs', () => {
  const validated = validateProgramData(validProgram);
  assert.deepEqual(validated.exercises, program.exercises);
  for (const field of ['fitIntro', 'programIntro', 'frequency', 'equipment', 'checkpoint', 'goal', 'responseIntro', 'green', 'yellow', 'red']) {
    assert.equal(validated[field], program[field]);
  }
  assert.equal(validateProgramData({ ...validProgram, slug: 'unsupported-exercise-program' }), null);
  assert.equal(validateProgramData({ ...validProgram, exercises: [{ ...program.exercises[0], dose: '' }] }), null);
  assert.equal(validateProgramData({ ...validProgram, exercises: [] }), null);
  assert.equal(validateProgramData({ ...validProgram, frequency: null }), null);
});

test('all 33 maintained programs preserve their prescriptions and use isolated valid progress stores', () => {
  assert.equal(programs.length, 33);
  assert.deepEqual(new Set(GUIDED_PROGRAM_SLUGS), new Set(programs.map(item => item.slug)));
  const keys = new Set();
  for (const maintained of programs) {
    assert.equal(maintained.guidedSession, true, maintained.slug);
    const validated = validateProgramData({ ...maintained, canonical: `https://jeremyswishermd.com/${maintained.slug}/` });
    assert.ok(validated, maintained.slug);
    assert.deepEqual(validated.exercises, maintained.exercises);
    const store = { version: SESSION_STORAGE_VERSION, slug: maintained.slug, goal: '', records: [] };
    assert.deepEqual(validateProgressStore(store, maintained.slug, maintained.exercises.length), store);
    assert.equal(validateProgressStore(store, 'unsupported-exercise-program', maintained.exercises.length), null);
    keys.add(progressStorageKey(maintained.slug));
  }
  assert.equal(keys.size, programs.length);
});

test('program data rejects unsafe canonical URLs and malformed exercise instructions', () => {
  for (const canonical of [
    'javascript:alert(1)', 'data:text/html,hello', 'http://jeremyswishermd.com/',
    'https://name:secret@jeremyswishermd.com/', 'https://jeremyswishermd.com/?private=note',
    'https://jeremyswishermd.com/#private-note', 'not a URL',
  ]) assert.equal(validateProgramData({ ...validProgram, canonical }), null, canonical);
  for (const value of [null, [], 'unsafe', { ...program.exercises[0], easier: { html: 'value' } }]) {
    assert.equal(validateProgramData({ ...validProgram, exercises: [value] }), null);
  }
});

test('session dates reject impossible dates and local defaults retain the calendar date near midnight', () => {
  for (const value of ['2024-02-29', '2026-10-07', '2026-12-31']) assert.equal(isValidSessionDate(value), true, value);
  for (const value of ['2026-02-29', '2026-02-31', '2026-04-31', '2026-13-01', '2026-00-07', '2026-10-00', '2026-1-7', '10/07/2026', '2026-10-07T00:00:00Z', null]) {
    assert.equal(isValidSessionDate(value), false, String(value));
  }
  assert.equal(localDateString(new Date(2026, 9, 7, 23, 59, 59)), '2026-10-07');
  assert.equal(localDateString(new Date(2026, 9, 8, 0, 0, 1)), '2026-10-08');
  assert.equal(localDateString(new Date('invalid')), '');
});

test('records require one done or skipped decision per exercise with nonnegative whole counts', () => {
  assert.deepEqual(createSessionRecord(validRecord, exerciseCount), validRecord);
  assert.ok(createSessionRecord({ ...validRecord, completed: 0, skipped: exerciseCount }, exerciseCount));
  assert.ok(createSessionRecord({ ...validRecord, completed: exerciseCount, skipped: 0 }, exerciseCount));
  for (const changes of [
    { completed: 0, skipped: 0 }, { completed: exerciseCount, skipped: 1 },
    { completed: -1, skipped: exerciseCount + 1 }, { completed: 1.5, skipped: 3.5 },
    { completed: '4' }, { skipped: null }, { date: '2026-02-31' }, { id: '<img>' },
  ]) assert.equal(createSessionRecord({ ...validRecord, ...changes }, exerciseCount), null, JSON.stringify(changes));
  for (const count of [0, -1, 1.5, 25]) assert.equal(createSessionRecord(validRecord, count), null);
});

test('record response and text validation accepts plain notes and enforces bounded personal fields', () => {
  const note = '<img src=x onerror="alert(1)"> remains plain text';
  assert.equal(createSessionRecord({ ...validRecord, notes: note }, exerciseCount).notes, note);
  assert.ok(createSessionRecord({ ...validRecord, notes: 'n'.repeat(200), goal: 'g'.repeat(140) }, exerciseCount));
  for (const response of ['not-checked', 'baseline', 'more-symptomatic', 'not-sure']) {
    assert.equal(createSessionRecord({ ...validRecord, response }, exerciseCount).response, response);
  }
  for (const changes of [
    { response: 'clearance-to-progress' }, { notes: 'n'.repeat(201) },
    { goal: 'g'.repeat(141) }, { notes: null }, { goal: [] },
  ]) assert.equal(createSessionRecord({ ...validRecord, ...changes }, exerciseCount), null);
});

test('progress restoration is scoped to its program and rejects incompatible or duplicate records', () => {
  assert.equal(progressStorageKey(slug), `swishermd:hep-progress:v1:${slug}`);
  assert.notEqual(progressStorageKey(slug), progressStorageKey('rotator-cuff-pain-exercises'));
  assert.deepEqual(validateProgressStore(makeStore(), slug, exerciseCount), makeStore());
  for (const changes of [
    { version: 0 }, { version: 999 }, { slug: 'rotator-cuff-pain-exercises' },
    { records: {} }, { goal: 'g'.repeat(141) }, { records: [validRecord, validRecord] },
    { records: [{ ...validRecord, completed: 100 }] },
  ]) assert.equal(validateProgressStore({ ...makeStore(), ...changes }, slug, exerciseCount), null, JSON.stringify(changes));
  for (const raw of [null, [], true, 'not-json']) assert.equal(validateProgressStore(raw, slug, exerciseCount), null);
});

test('restoration retains the newest thirty entries without mutating the saved input', () => {
  const records = Array.from({ length: MAX_RECORDS + 5 }, (_, index) => ({ ...validRecord, id: `session-${index}`, notes: `Entry ${index}` }));
  const stored = makeStore(records);
  const original = structuredClone(stored);
  const validated = validateProgressStore(stored, slug, exerciseCount);
  assert.equal(validated.records.length, 30);
  assert.equal(validated.records[0].id, 'session-0');
  assert.equal(validated.records.at(-1).id, 'session-29');
  assert.deepEqual(stored, original);
  validated.records[0].notes = 'Changed in memory';
  assert.equal(stored.records[0].notes, 'Entry 0');
});

test('restored records and programs retain only supported fields', () => {
  const record = createSessionRecord({ ...validRecord, html: '<script>bad()</script>', destination: 'https://example.com' }, exerciseCount);
  assert.deepEqual(record, validRecord);
  const restored = validateProgressStore({ ...makeStore(), unrelated: 'other program data' }, slug, exerciseCount);
  assert.deepEqual(restored, makeStore());
  const validated = validateProgramData({ ...validProgram, unexpected: 'untrusted', exercises: program.exercises.map(exercise => ({ ...exercise, html: '<script>bad()</script>' })) });
  assert.equal(Object.hasOwn(validated, 'unexpected'), false);
  assert.deepEqual(validated.exercises, program.exercises);
});

test('set circles follow the written set range and never invent sets for holds or timed doses', () => {
  assert.deepEqual(doseSetRange('1 to 3 sets of 5 to 10 repetitions'), { minimum: 1, maximum: 3 });
  assert.deepEqual(doseSetRange('3 sets of 15 slow repetitions'), { minimum: 3, maximum: 3 });
  assert.deepEqual(doseSetRange('2 or 3 sets of 8 per side'), { minimum: 2, maximum: 3 });
  for (const dose of ['Start with 5 to 10 minutes', '4 holds of 20 to 30 seconds', '3 rounds of 30 to 60 seconds per side',
    '10 repetitions with a 10-second hold', '0 sets', '2 to 12 sets', '', null]) {
    assert.equal(doseSetRange(dose), null, String(dose));
  }
  // Every written dose either yields a usable range or no circles at all.
  for (const item of programs) {
    for (const exercise of item.exercises) {
      const range = doseSetRange(exercise.dose);
      if (range) assert.ok(range.minimum >= 1 && range.maximum <= 8 && range.minimum <= range.maximum, exercise.dose);
    }
  }
});

test('records keep tapped set counts only as whole numbers for every exercise', () => {
  const setCounts = [3, 2, 0, 1, 0];
  assert.deepEqual(createSessionRecord({ ...validRecord, setCounts }, exerciseCount).setCounts, setCounts);
  const restored = createSessionRecord({ ...validRecord, setCounts }, exerciseCount);
  assert.notEqual(restored.setCounts, setCounts);
  for (const changes of [
    { setCounts: [3, 2, 0] }, { setCounts: [3, 2, 0, 1, 9] }, { setCounts: [3, 2, 0, 1, -1] },
    { setCounts: [3, 2, 0, 1, 1.5] }, { setCounts: '3,2,0,1,0' },
  ]) assert.equal(createSessionRecord({ ...validRecord, ...changes }, exerciseCount), null, JSON.stringify(changes));
  assert.equal(createSessionRecord(validRecord, exerciseCount).setCounts, undefined);
});

test('a single set tracker only appears when it can describe the written dose', () => {
  for (const name of ['Loaded straight-knee and bent-knee calf pair', 'Hip hinge and carry progression']) {
    const exercise = programs.flatMap(program => program.exercises).find(exercise => exercise.name === name);
    assert.equal(doseSetRange(exercise.dose), null, exercise.dose);
  }
  const splitSquat = programs.find(program => program.slug === 'iliotibial-band-syndrome-exercises')
    .exercises.find(exercise => exercise.name === 'Supported split squat');
  assert.equal(doseSetRange(splitSquat.dose), null, splitSquat.dose);
  for (const dose of ['2 sets of 8 repetitions with a 5-second hold', 'Start with 2 sets of 4 to 6 repetitions, resting about 1 minute between sets']) {
    assert.deepEqual(doseSetRange(dose), { minimum: 2, maximum: 2 });
  }
});


test('only a consistent per-exercise log can omit exercises from the totals', () => {
  const subset = { ...validRecord, completed: 1, skipped: 1, outcomes: ['done', 'skipped', 'not-planned', 'not-planned', 'not-planned'] };
  assert.deepEqual(createSessionRecord(subset, 5), subset);
  assert.notEqual(createSessionRecord(subset, 5).outcomes, subset.outcomes);
  for (const fields of [{ completed: 2 }, { skipped: 0 }, { outcomes: undefined }, { outcomes: ['done','skipped'] },
    { outcomes: ['done', 'skipped', 'bad', 'not-planned', 'not-planned'] },
    { completed: 0, skipped: 0, outcomes: Array(5).fill('not-planned') }]) {
    assert.equal(createSessionRecord({ ...subset, ...fields }, 5), null);
  }
  assert.deepEqual(createSessionRecord(validRecord, 5), validRecord);
});

test('partial sessions survive the previous v1 reader and writer alongside older entries', () => {
  const opts = JSON.parse(readFileSync(new URL('../hep-workout-options.json', import.meta.url), 'utf8'));
  for (const { slug: name, exercises } of programs) {
    const outcomes = exercises.map((_, i) => i === 0 ? 'done' : i === 2 ? 'skipped' : 'not-planned');
    const chosen = { ...validRecord, id: 'partial', goal: 'Return to walking', notes: 'Short walk', completed: 1, skipped: 1, outcomes };
    const older = { ...validRecord, completed: exercises.length - 1 };
    const saved = storedSessionRecord(chosen, opts[name]);
    assert.equal(saved.completed + saved.skipped, exercises.length);
    assert.equal(saved.outcomes, undefined);
    assert.ok(saved.workout.every(row => ['done', 'skipped'].includes(row.status) && !row.sets.length));
    assert.deepEqual(createSessionRecord(saved, exercises.length), saved);
    const rewrite = JSON.parse(JSON.stringify({ ...makeStore([saved, older]), slug: name }));
    rewrite.records[0].response = 'baseline';
    const result = validateProgressStore(rewrite, name, exercises.length);
    assert.deepEqual(result.records, [{ ...chosen, response: 'baseline' }, older]);
    assert.deepEqual(storedSessionRecord(result.records[0], opts[name]), rewrite.records[0]);
    assert.equal(chosen.skipped, 1);
  }
});

test('a selected workout keeps recorded sets separate from skipped and unassigned movements after storage', () => {
  const outcomes = ['not-planned', 'skipped', 'done', 'not-planned', 'not-planned'];
  const set = { amount: null, holdSeconds: null, load: null, unit: 'other', resistance: 'Blue band', note: '' };
  const workout = outcomes.map(status => ({ status, measure: 'reps', label: 'Reps', sets: status === 'done' ? [set] : [] }));
  const entry = { ...validRecord, completed: 1, skipped: 1, outcomes, workout, setCounts: [0, 0, 1, 0, 0] };
  const saved = storedSessionRecord(entry);
  assert.deepEqual(saved.workout.map(row => row.status), ['skipped', 'skipped', 'done', 'skipped', 'skipped']);
  const [restored] = validateProgressStore(makeStore([saved]), slug, 5).records;
  assert.deepEqual(restored.outcomes, outcomes);
  assert.deepEqual(restored.workout.map(row => row.status), outcomes);
  assert.deepEqual(restored.workout[2], workout[2]);
  assert.deepEqual(restored.setCounts, entry.setCounts);
  assert.equal(restored.skipped, 1);
  assert.deepEqual(storedSessionRecord(restored), saved);
  saved.workout[0].sets.push(set);
  assert.equal(validateProgressStore(makeStore([saved]), slug, 5), null);
});

test('logs saved before a program gained exercises stay readable and never gain skips', () => {
  const name = 'insertional-achilles-tendinopathy-exercises';
  const count = programs.find(item => item.slug === name).exercises.length;
  assert.equal(count, 6);
  const opts = JSON.parse(readFileSync(new URL('../hep-workout-options.json', import.meta.url), 'utf8'))[name];
  const load = { amount: null, holdSeconds: null, load: null, unit: 'other', resistance: '10 lb backpack', note: '' };
  const row = (status, sets = []) => ({ status, measure: 'reps', label: 'Reps', sets });
  const earlier = [
    { ...validRecord, id: 'totals', completed: 3, skipped: 1 },
    { ...validRecord, id: 'totals-with-sets', completed: 3, skipped: 1, setCounts: [2, 0, 1, 0] },
    { ...validRecord, id: 'weights-only', completed: 2, skipped: 2, workout: [row('done', [load]), row('skipped'), row('done'), row('skipped')] },
    { ...validRecord, id: 'exercise-list', completed: 1, skipped: 1, setCounts: [2, 0, 0, 0], outcomes: ['done', 'skipped', 'not-planned', 'not-planned'] },
    storedSessionRecord({ ...validRecord, id: 'partial', completed: 1, skipped: 1, outcomes: ['done', 'not-planned', 'skipped', 'not-planned'] }, opts.slice(0, 4)),
  ];
  const store = { ...makeStore(earlier), slug: name };
  const original = structuredClone(store);
  const { records } = validateProgressStore(store, name, count);
  assert.deepEqual(store, original);
  assert.deepEqual(records.slice(0, 2), earlier.slice(0, 2));
  assert.deepEqual(records.map(record => [record.completed, record.skipped]), [[3, 1], [3, 1], [2, 2], [1, 1], [1, 1]]);
  assert.deepEqual(records[2].outcomes, ['done', 'skipped', 'done', 'skipped', 'not-planned', 'not-planned']);
  assert.deepEqual(records[2].workout[0].sets, [load]);
  assert.deepEqual(records[3].outcomes, ['done', 'skipped', ...Array(4).fill('not-planned')]);
  assert.deepEqual(records[3].setCounts, [2, 0, 0, 0, 0, 0]);
  assert.deepEqual(records[4].outcomes, ['done', 'not-planned', 'skipped', ...Array(3).fill('not-planned')]);
  // Saving the converted log again, as a next-morning response does, must not change it.
  const saved = JSON.parse(JSON.stringify({ ...store, records: records.map(record => storedSessionRecord(record, opts)) }));
  assert.deepEqual(validateProgressStore(saved, name, count).records, records);
  // Other totals and other programs are still rejected.
  for (const [completed, skipped] of [[0, 0], [3, 0], [4, 1], [6, 1]]) {
    assert.equal(validateProgressStore({ ...store, records: [{ ...validRecord, completed, skipped }] }, name, count), null);
  }
  assert.equal(validateProgressStore(makeStore([{ ...validRecord, completed: 3, skipped: 1 }]), slug, exerciseCount), null);
});
