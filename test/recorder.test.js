'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { looksRisky, smartInteract } = require('../lib/recorder');

test('looksRisky detects risky action labels', () => {
  assert.equal(looksRisky('Delete account'), true);
  assert.equal(looksRisky('Buy now'), true);
  assert.equal(looksRisky('Log out'), true);
  assert.equal(looksRisky('Sign out'), true);
  assert.equal(looksRisky('unsubscribe'), true);
});

test('looksRisky returns false for safe labels and empty input', () => {
  assert.equal(looksRisky('Learn more'), false);
  assert.equal(looksRisky('View details'), false);
  assert.equal(looksRisky(''), false);
  assert.equal(looksRisky(null), false);
  assert.equal(looksRisky(undefined), false);
});

test('looksRisky normalises case and surrounding whitespace', () => {
  assert.equal(looksRisky('  DELETE  '), true);
  assert.equal(looksRisky('  Delete   Account  '), true);
  assert.equal(looksRisky('  Learn More  '), false);
});

function fakePage(labels, clicks) {
  return {
    $$: async (selector) => {
      if (selector !== 'a:visible, button:visible, [role="button"]:visible') return [];
      return labels.map((label) => ({
        evaluate: async () => label,
        click: async () => {
          clicks.push(label);
        },
      }));
    },
    url: () => 'https://example.com/',
    goBack: async () => {},
  };
}

const FAST_WORKFLOW = {
  includeHoverSweep: false,
  scrollPerPage: false,
  actionPauseMs: 0,
  perPagePauseMs: 0,
  interactionLimitPerPage: 6,
  allowRiskyActions: false,
};

test('smartInteract avoids risky labels by default', async () => {
  const clicks = [];
  const page = fakePage(['Delete account', 'Learn more', 'Buy now'], clicks);
  const actions = await smartInteract(page, { workflow: FAST_WORKFLOW }, 'https://example.com/');

  assert.deepEqual(clicks, ['Learn more']);
  assert.equal(actions.length, 1);
  assert.deepEqual(actions[0], {
    label: 'Learn more',
    page: 'https://example.com/',
    navigated: false,
  });
});

test('smartInteract clicks risky labels when allowRiskyActions is true', async () => {
  const clicks = [];
  const page = fakePage(['Delete account', 'Learn more'], clicks);
  const actions = await smartInteract(
    page,
    { workflow: { ...FAST_WORKFLOW, allowRiskyActions: true } },
    'https://example.com/'
  );

  assert.deepEqual(clicks, ['Delete account', 'Learn more']);
  assert.equal(actions.length, 2);
});

test('smartInteract respects interactionLimitPerPage', async () => {
  const clicks = [];
  const page = fakePage(['One', 'Two', 'Three'], clicks);
  await smartInteract(
    page,
    { workflow: { ...FAST_WORKFLOW, interactionLimitPerPage: 2, allowRiskyActions: true } },
    'https://example.com/'
  );
  assert.equal(clicks.length, 2);
});
