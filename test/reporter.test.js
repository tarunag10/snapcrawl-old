'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { captureReport, workflowReport, writeArtifacts } = require('../lib/reporter');

test('captureReport lists generated files and capture sequence', () => {
  const report = captureReport(
    { projectName: 'demo' },
    [
      { name: 'Home', file: 'home.png', size: '12KB' },
      { name: 'About', file: 'about.png', size: '9KB' },
    ],
    'screenshots'
  );
  assert.match(report, /^# demo Capture Report/);
  assert.match(report, /Mode: screenshots/);
  assert.match(report, /- `home\.png` \(12KB\)/);
  assert.match(report, /1\. Home/);
  assert.match(report, /2\. About/);
});

test('workflowReport reports crawl counts and visited pages', () => {
  const startedAt = new Date('2026-01-01T00:00:00.000Z');
  const endedAt = new Date('2026-01-01T00:01:00.000Z');
  const report = workflowReport(
    { projectName: 'demo' },
    {
      visited: [
        { url: 'https://example.com/', depth: 0 },
        { url: 'https://example.com/about', depth: 1 },
      ],
      actionLog: [{ label: 'Learn more', page: 'https://example.com/', navigated: true }],
    },
    'output/demo.mp4',
    startedAt,
    endedAt,
    'https://example.com/'
  );
  assert.match(report, /^# demo Workflow Report/);
  assert.match(report, /Pages visited: 2/);
  assert.match(report, /Smart interactions: 1/);
  assert.match(report, /1\. https:\/\/example\.com\//);
  assert.match(report, /2\. https:\/\/example\.com\/about/);
  assert.match(report, /- \[https:\/\/example\.com\/\] :: Learn more \(navigated away\)/);
});

test('workflowReport notes when no interactions were executed', () => {
  const report = workflowReport(
    { projectName: 'demo' },
    { visited: [{ url: 'https://example.com/', depth: 0 }], actionLog: [] },
    'out.mp4',
    new Date('2026-01-01T00:00:00.000Z'),
    new Date('2026-01-01T00:00:01.000Z'),
    'https://example.com/'
  );
  assert.match(report, /No clickable candidates were safely executed on this run\./);
});

test('writeArtifacts writes REPORT.md and optional crawl.json', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snapcrawl-report-'));
  try {
    const artifactsDir = path.join(dir, 'artifacts');
    const crawlData = { visited: [{ url: 'https://example.com/' }], actionLog: [] };

    writeArtifacts(artifactsDir, '# report', crawlData);

    assert.equal(fs.readFileSync(path.join(artifactsDir, 'REPORT.md'), 'utf8'), '# report');
    assert.deepEqual(
      JSON.parse(fs.readFileSync(path.join(artifactsDir, 'crawl.json'), 'utf8')),
      crawlData
    );

    writeArtifacts(path.join(dir, 'no-crawl'), '# only report', null);
    assert.equal(fs.existsSync(path.join(dir, 'no-crawl', 'crawl.json')), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
