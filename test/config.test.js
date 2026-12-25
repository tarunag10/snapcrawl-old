'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { DEFAULT_CONFIG, deepMerge, loadConfig, validateConfig } = require('../lib/config');

function withTempConfig(contents, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snapcrawl-config-'));
  const file = path.join(dir, 'snapcrawl.config.json');
  fs.writeFileSync(file, JSON.stringify(contents), 'utf8');
  try {
    return fn(file);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('deepMerge merges nested objects without disturbing sibling defaults', () => {
  const merged = deepMerge(DEFAULT_CONFIG, { crawl: { maxPages: 5, maxDepth: 2 } });
  assert.equal(merged.crawl.maxPages, 5);
  assert.equal(merged.crawl.maxDepth, 2);
  assert.equal(merged.crawl.sameOrigin, true);
  assert.deepEqual(merged.crawl.excludePatterns, DEFAULT_CONFIG.crawl.excludePatterns);
  assert.equal(merged.crawl.maxPages, 5);
  assert.equal(DEFAULT_CONFIG.crawl.maxPages, 35);
});

test('deepMerge replaces arrays wholesale', () => {
  const base = { items: [1, 2, 3], keep: true };
  const merged = deepMerge(base, { items: [9] });
  assert.deepEqual(merged.items, [9]);
  assert.equal(merged.keep, true);
  assert.deepEqual(base.items, [1, 2, 3]);
});

test('deepMerge keeps base when patch value is undefined', () => {
  assert.deepEqual(deepMerge({ a: 1, b: 2 }, { a: undefined }), { a: 1, b: 2 });
  assert.deepEqual(deepMerge({ a: [1, 2] }, { a: undefined }), { a: [1, 2] });
});

test('deepMerge handles null bases and null patches', () => {
  assert.deepEqual(deepMerge(null, { a: 1 }), { a: 1 });
  assert.equal(deepMerge(null, undefined), null);
  assert.deepEqual(deepMerge({ a: null, b: { c: 1 } }, { a: { d: 2 } }), { a: { d: 2 }, b: { c: 1 } });
});

test('loadConfig throws when config file is missing', () => {
  const missing = path.join(os.tmpdir(), 'snapcrawl-does-not-exist-12345.json');
  assert.throws(() => loadConfig(missing), /Config file not found/);
});

test('loadConfig reads a config file and merges over defaults', () => {
  withTempConfig({ baseUrl: 'https://config.example', crawl: { maxPages: 7 }, headless: false }, (file) => {
    const config = loadConfig(file);
    assert.equal(config.baseUrl, 'https://config.example');
    assert.equal(config.crawl.maxPages, 7);
    assert.equal(config.headless, false);
    assert.equal(config.crawl.maxDepth, 4);
    assert.equal(config.workflow.allowRiskyActions, false);
  });
});

test('loadConfig applies CLI overrides with precedence over file values', () => {
  withTempConfig(
    {
      baseUrl: 'https://file.example',
      outputDir: 'from-file',
      headless: true,
      recording: { keepRawVideo: false },
    },
    (file) => {
      const config = loadConfig(file, {
        url: 'https://cli.example',
        output: 'from-cli',
        headful: true,
        keepRawVideo: true,
      });
      assert.equal(config.baseUrl, 'https://cli.example');
      assert.equal(config.outputDir, 'from-cli');
      assert.equal(config.headless, false);
      assert.equal(config.recording.keepRawVideo, true);
    }
  );
});

test('loadConfig applies viewport presets and ignores unknown values', () => {
  const all = loadConfig(undefined, { viewport: 'all' });
  assert.deepEqual(all.crawl.viewports.map((v) => v.name), ['desktop', 'mobile', 'tablet']);

  const mobile = loadConfig(undefined, { viewport: 'mobile' });
  assert.equal(mobile.crawl.viewports.length, 1);
  assert.deepEqual(mobile.crawl.viewports[0], {
    name: 'mobile',
    width: 430,
    height: 932,
    fullPage: false,
  });

  const tablet = loadConfig(undefined, { viewport: 'tablet' });
  assert.equal(tablet.crawl.viewports[0].width, 768);
  assert.equal(tablet.crawl.viewports[0].height, 1024);

  const invalid = loadConfig(undefined, { viewport: 'watch' });
  assert.deepEqual(invalid.crawl.viewports, DEFAULT_CONFIG.crawl.viewports);
});

test('validateConfig requires baseUrl and accepts a non-empty URL', () => {
  assert.throws(() => validateConfig({ baseUrl: '' }), /baseUrl is required/);
  assert.throws(() => validateConfig({}), /baseUrl is required/);
  assert.doesNotThrow(() => validateConfig({ baseUrl: 'https://example.com' }));
});
