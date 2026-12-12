import assert from 'node:assert/strict';
import test from 'node:test';
import { mountExerciseTimer } from '../../hep-workout.js';

class NodeStub {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.attributes = new Map();
    this.handlers = new Map();
  }

  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name, value) { this.attributes.set(name, value); }
  addEventListener(name, handler) { this.handlers.set(name, handler); }
  reportValidity() { return true; }
  dispatch(name) { this.handlers.get(name)?.({ preventDefault() {} }); }

  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  querySelectorAll(selector) {
    const matches = node => selector.startsWith('[')
      ? node.attributes.has(selector.slice(1, -1)) : node.tag === selector;
    const nodes = [];
    const visit = node => {
      for (const child of node.children) {
        if (matches(child)) nodes.push(child);
        visit(child);
      }
    };
    visit(this);
    return nodes;
  }
}

function timerHarness(t) {
  let now = 100000;
  let nextId = 0;
  const timeouts = new Map();
  const announcements = [];
  const savedDocument = globalThis.document;
  const savedWindow = globalThis.window;
  const document = {
    createElement: tag => new NodeStub(tag),
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.document = document;
  globalThis.window = {
    setTimeout(callback) { const id = ++nextId; timeouts.set(id, callback); return id; },
    clearTimeout(id) { timeouts.delete(id); },
  };
  t.mock.method(Date, 'now', () => now);
  const parent = new NodeStub('article');
  const presets = [1, 5, 30].map(seconds => ({ label: `Hold ${seconds} sec`, seconds }));
  const mounted = mountExerciseTimer(parent, presets, message => announcements.push(message));
  t.after(() => {
    mounted.cleanup();
    if (savedDocument === undefined) delete globalThis.document;
    else globalThis.document = savedDocument;
    if (savedWindow === undefined) delete globalThis.window;
    else globalThis.window = savedWindow;
  });
  const timer = parent.querySelector('[data-hep-timer]');
  const control = name => timer.querySelector(`[data-hep-timer-${name}]`);
  return {
    control, announcements, timeouts,
    advanceWithoutTick(milliseconds) { now += milliseconds; },
    tick() { for (const callback of [...timeouts.values()]) callback(); },
    presets: () => timer.querySelectorAll('[data-hep-timer-preset]'),
    start(seconds) {
      timer.querySelectorAll('[data-hep-timer-preset]').find(button => button.textContent === `Hold ${seconds} sec`).dispatch('click');
    },
  };
}

test('pause immediately refreshes a countdown after a delayed callback and resume uses that remaining time', t => {
  const timer = timerHarness(t);
  timer.start(30);
  assert.equal(timer.control('clock').textContent, '00:30');
  timer.advanceWithoutTick(1050);
  timer.control('pause').dispatch('click');
  assert.equal(timer.control('clock').textContent, '00:29');
  assert.equal(timer.control('pause').textContent, 'Resume');
  assert.equal(timer.timeouts.size, 0);
  assert.ok(timer.presets().every(button => button.disabled));
  assert.equal(timer.announcements.at(-1), 'Timer paused.');
  timer.advanceWithoutTick(10000);
  timer.control('pause').dispatch('click');
  assert.equal(timer.control('clock').textContent, '00:29');
  assert.equal(timer.control('pause').textContent, 'Pause');
  timer.advanceWithoutTick(1000);
  timer.tick();
  assert.equal(timer.control('clock').textContent, '00:28');
});

test('pause after the deadline before a delayed callback finishes the timer and restores its controls', t => {
  const timer = timerHarness(t);
  timer.start(1);
  timer.advanceWithoutTick(1000);
  timer.control('pause').dispatch('click');
  assert.equal(timer.control('clock').textContent, '00:00');
  assert.equal(timer.timeouts.size, 0);
  assert.equal(timer.announcements.at(-1), 'Hold 1 sec timer finished.');
  for (const name of ['pause', 'cancel']) assert.equal(timer.control(name).disabled, true, name);
  assert.ok(timer.presets().every(button => !button.disabled));
  timer.start(5);
  assert.equal(timer.control('clock').textContent, '00:05');
  assert.equal(timer.timeouts.size, 1);
});

test('three pauses between ticks preserve exactly five seconds of active time', t => {
  const timer = timerHarness(t);
  timer.start(5);
  for (const displayed of ['00:05', '00:04', '00:03']) {
    timer.advanceWithoutTick(950);
    timer.control('pause').dispatch('click');
    assert.equal(timer.control('clock').textContent, displayed);
    timer.advanceWithoutTick(12345);
    timer.control('pause').dispatch('click');
  }
  timer.advanceWithoutTick(2149);
  timer.tick();
  assert.equal(timer.control('clock').textContent, '00:01');
  timer.advanceWithoutTick(1);
  timer.tick();
  assert.equal(timer.control('clock').textContent, '00:00');
  assert.equal(timer.announcements.at(-1), 'Hold 5 sec timer finished.');
  assert.equal(timer.timeouts.size, 0);
});
