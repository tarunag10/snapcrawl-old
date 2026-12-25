'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { runStep, runSteps } = require('../lib/steps');

function recordingPage() {
  const calls = [];
  const record = (name) => async (...args) => {
    calls.push({ name, args });
  };
  return {
    calls,
    goto: record('goto'),
    fill: record('fill'),
    click: record('click'),
    press: record('press'),
    check: record('check'),
    uncheck: record('uncheck'),
    waitForTimeout: record('waitForTimeout'),
    waitForSelector: record('waitForSelector'),
    evaluate: record('evaluate'),
  };
}

test('runSteps ignores non-array input', async () => {
  const page = recordingPage();
  await runSteps(page, null);
  await runSteps(page, 'nope');
  assert.equal(page.calls.length, 0);
});

test('runStep ignores null or non-object steps', async () => {
  const page = recordingPage();
  await runStep(page, null);
  await runStep(page, 'goto');
  assert.equal(page.calls.length, 0);
});

test('runStep dispatches supported action types with defaults', async () => {
  const page = recordingPage();

  await runStep(page, { type: 'goto', url: 'https://example.com/' });
  await runStep(page, { type: 'fill', selector: '#email', value: 'a@b.com' });
  await runStep(page, { type: 'fill', selector: '#name' });
  await runStep(page, { type: 'click', selector: '#go' });
  await runStep(page, { type: 'press', selector: '#email' });
  await runStep(page, { type: 'check', selector: '#agree' });
  await runStep(page, { type: 'check', selector: '#agree', value: false });
  await runStep(page, { type: 'wait' });
  await runStep(page, { type: 'waitForSelector', selector: '#ready' });
  await runStep(page, { type: 'scroll' });

  assert.deepEqual(page.calls.slice(0, 9), [
    { name: 'goto', args: ['https://example.com/', { waitUntil: 'domcontentloaded' }] },
    { name: 'fill', args: ['#email', 'a@b.com'] },
    { name: 'fill', args: ['#name', ''] },
    { name: 'click', args: ['#go'] },
    { name: 'press', args: ['#email', 'Enter'] },
    { name: 'check', args: ['#agree'] },
    { name: 'uncheck', args: ['#agree'] },
    { name: 'waitForTimeout', args: [300] },
    { name: 'waitForSelector', args: ['#ready', { timeout: 15000 }] },
  ]);
  assert.equal(page.calls[9].name, 'evaluate');
  assert.equal(typeof page.calls[9].args[0], 'function');
  assert.deepEqual(page.calls[9].args[1], { sx: 0, sy: 0 });
});

test('runStep throws on unsupported step types with the type in the message', async () => {
  const page = recordingPage();
  await assert.rejects(() => runStep(page, { type: 'teleport' }), /Unsupported setup step type: teleport/);
});

test('runSteps executes steps in order', async () => {
  const page = recordingPage();
  await runSteps(page, [
    { type: 'goto', url: 'https://example.com/' },
    { type: 'click', selector: '#start' },
  ]);
  assert.deepEqual(page.calls.map((c) => c.name), ['goto', 'click']);
});
