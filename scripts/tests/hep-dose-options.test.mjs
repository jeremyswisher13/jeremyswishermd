import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { doseOptions, doseSetRange, setTapInstruction, validateProgramData } from '../../hep-session.js';
import { prescribedTimerOptions } from '../hep-timer-presets.mjs';

const programs = JSON.parse(readFileSync(new URL('../hep-programs.json', import.meta.url)));
const bySlug = slug => programs.find(p => p.slug === slug + '-exercises');
function options(program, name) {
  return doseOptions(program.exercises.find(e => e.name === name), prescribedTimerOptions(program)[name]);
}

test('timers match exact source cues and variants survive validation without changing the starting dose', () => {
  for (const program of programs) {
    const timerOptions = prescribedTimerOptions(program);
    const data = validateProgramData({ ...program, canonical: 'https://jeremyswishermd.com/', timerOptions });
    assert.deepEqual(data.timerOptions, timerOptions, program.slug);
    for (const exercise of data.exercises) {
      const presets = timerOptions[exercise.name] || [];
      const choices = doseOptions(exercise, presets);
      assert.deepEqual(choices.starting.range, doseSetRange(exercise.dose));
      assert.deepEqual(choices.starting.timers, presets.filter(preset => !preset.variant));
      for (const { timers } of Object.values(choices)) {
        assert.equal(new Set(timers.map(timer => timer.label)).size, timers.length);
      }
    }
  }
  const elbow = structuredClone(bySlug('lateral-elbow-tendinopathy'));
  elbow.exercises[0].easier = 'Use lighter effort.';
  assert.throws(() => prescribedTimerOptions(elbow), /Review timer.*easier/);
});

test('easier and harder options retain shared rest timers and distinguish holds from sets', () => {
  for (const [side, motion] of [['medial', 'flexion'], ['lateral', 'extension']]) {
    const elbow = bySlug(side + '-elbow-tendinopathy');
    const wrist = options(elbow, 'Isometric wrist ' + motion);
    for (const [kind, seconds] of [['starting', 30], ['easier', 20], ['harder', 45]]) {
      assert.deepEqual(wrist[kind].timers.map(timer => timer.seconds), [seconds, 60]);
      assert.equal(wrist[kind].range, null);
    }
    assert.equal(options(elbow, 'Slow wrist ' + motion).easier.range.maximum, 2);
    assert.equal(options(elbow, 'Controlled grip').easier.timers[0].seconds, 3);
  }
  const eversion = options(bySlug('peroneal-tendinopathy'), 'Banded ankle eversion');
  assert.equal(eversion.starting.range.maximum, 3);
  assert.equal(eversion.easier.range, null);
  assert.deepEqual(eversion.easier.timers.map(timer => timer.seconds), [20, 30]);
  const seated = options(bySlug('insertional-achilles-tendinopathy'), 'Slow seated calf raise');
  assert.equal(seated.easier.range.maximum, 1);
  assert.equal(seated.easier.timers[0].seconds, 60);
  assert.equal(options(bySlug('meniscus-tear-rehabilitation'), 'Seated knee extension').harder, undefined);
  assert.equal(options(bySlug('knee-osteoarthritis'), 'Walking or cycling base').harder, undefined);
});

test('guided holds use the prescribed seconds, including both ends of the ankle balance range', () => {
  for (const [slug, name, seconds] of [
    ['calf-strain', 'Two-leg heel raise', [5]],
    ['chronic-ankle-instability', 'Supported single-leg balance', [10, 20]],
    ['adductor-related-groin-pain', 'Bent-knee ball squeeze', [5]],
    ['osgood-schlatter', 'Thigh press into a towel', [10]],
    ['shoulder-osteoarthritis', 'Outward shoulder press', [10]],
    ['shoulder-osteoarthritis', 'Inward shoulder press', [10]],
  ]) {
    assert.deepEqual(options(bySlug(slug), name).starting.timers.map(timer => timer.seconds), seconds, name);
  }
});

test('all one-sided and directional set prescriptions explain what one tap counts', () => {
  const doses = programs.flatMap(p => p.exercises.map(e => e.dose)).filter(doseSetRange);
  const sides = doses.filter(dose => /\bside\b/.test(dose));
  const directions = doses.filter(dose => /\bdirection\b/.test(dose));
  assert.ok(sides.length >= 23 && directions.length >= 5);
  for (const dose of sides) assert.match(setTapInstruction(dose), /both sides/);
  for (const dose of directions) assert.match(setTapInstruction(dose), /both directions|all selected directions/);
});
