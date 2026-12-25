'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');
const { loadConfig, validateConfig } = require('./config');
const { launchBrowser } = require('./browser');
const { resolveUrl, crawlSite } = require('./crawler');
const { runSteps } = require('./steps');
const { workflowReport, writeArtifacts } = require('./reporter');
const log = require('./logger');

let ffmpegStaticPath = null;
try {
  ffmpegStaticPath = require('ffmpeg-static');
} catch {
  ffmpegStaticPath = null;
}

const RISKY_WORDS = [
  'delete', 'remove', 'logout', 'log out', 'sign out', 'signout', 'destroy',
  'pay', 'purchase', 'buy', 'checkout', 'confirm', 'submit', 'publish',
  'transfer', 'send', 'upgrade', 'unsubscribe', 'cancel subscription',
  'reset', 'drop database', 'erase',
];

function looksRisky(label) {
  const normalized = String(label || '').toLowerCase();
  return RISKY_WORDS.some((word) => normalized.includes(word));
}

function sleep(ms) {
  if (!ms || ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function convertWebmToMp4(inputPath, outputPath) {
  const ffmpeg = ffmpegStaticPath || 'ffmpeg';
  const result = spawnSync(ffmpeg, [
    '-y', '-i', inputPath,
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '22',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    outputPath,
  ], { stdio: 'pipe', timeout: 120000 });

  if (result.status !== 0) {
    const stderr = result.stderr ? result.stderr.toString() : '';
    throw new Error(`FFmpeg conversion failed: ${stderr}`);
  }
}

async function smartInteract(page, config, pageUrl) {
  const wf = config.workflow || {};
  const actionPauseMs = Number(wf.actionPauseMs || 450);
  const perPagePauseMs = Number(wf.perPagePauseMs || 500);
  const interactionLimit = Number(wf.interactionLimitPerPage || 6);
  const allowRisky = Boolean(wf.allowRiskyActions);
  const visitedActions = [];

  // Hover sweep
  if (wf.includeHoverSweep !== false) {
    const hoverTargets = await page.$$('a, button, [role="button"], input[type="submit"]');
    const limit = Math.min(hoverTargets.length, interactionLimit);
    for (let i = 0; i < limit; i++) {
      try {
        await hoverTargets[i].hover({ timeout: 2000 });
        await sleep(200);
      } catch { /* continue */ }
    }
  }

  // Smooth scroll
  if (wf.scrollPerPage !== false) {
    const scrollSteps = Number(wf.scrollSteps || 4);
    for (let i = 1; i <= scrollSteps; i++) {
      await page.evaluate((step, total) => {
        const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
        window.scrollTo({ top: (maxScroll * step) / total, behavior: 'smooth' });
      }, i, scrollSteps);
      await sleep(perPagePauseMs);
    }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    await sleep(300);
  }

  // Click exploration
  const clickables = await page.$$('a:visible, button:visible, [role="button"]:visible');
  let clickCount = 0;

  for (const el of clickables) {
    if (clickCount >= interactionLimit) break;

    try {
      const label = await el.evaluate((e) => (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 80));
      if (!allowRisky && looksRisky(label)) continue;

      const beforeUrl = page.url();
      await el.click({ timeout: 3000 });
      await sleep(actionPauseMs);
      clickCount++;

      const changedUrl = page.url() !== beforeUrl;
      visitedActions.push({ label, page: pageUrl, navigated: changedUrl });

      if (changedUrl) {
        await page.goBack({ waitUntil: config.waitUntil || 'domcontentloaded' }).catch(() => null);
        await sleep(actionPauseMs);
      }
    } catch { /* continue */ }
  }

  return visitedActions;
}

async function run(url, opts = {}) {
  const config = loadConfig(opts.config, { url, output: opts.output, headful: opts.headful, keepRawVideo: opts.keepRawVideo });
  validateConfig(config);

  if (opts.verbose) log.setVerbose(true);

  const cwd = process.cwd();
  const outputDir = path.resolve(cwd, config.outputDir);
  const artifactsDir = path.join(outputDir, 'artifacts');
  fs.mkdirSync(outputDir, { recursive: true });
  fs.mkdirSync(artifactsDir, { recursive: true });

  const recordingDir = fs.mkdtempSync(path.join(os.tmpdir(), 'snapcrawl-'));
  const spin = log.spinner(`Recording workflow of ${config.baseUrl}`);
  const startedAt = new Date();

  const { browser, context, page } = await launchBrowser(config, { dir: recordingDir });

  try {
    const rootHref = resolveUrl(config.baseUrl, cwd);

    await page.goto(rootHref, { waitUntil: config.waitUntil || 'domcontentloaded' });
    await runSteps(page, config.setupSteps);

    spin.text = 'Crawling site...';
    const crawled = await crawlSite(page, config, rootHref);
    spin.text = `Visiting ${crawled.length} pages with smart interactions...`;

    const allActions = [];
    for (const entry of crawled) {
      try {
        await page.goto(entry.url, { waitUntil: config.waitUntil || 'domcontentloaded' });
        const wfConfig = config.workflow || {};
        const waitMs = Number(wfConfig.perPagePauseMs || 500);
        await sleep(waitMs);

        if (config.workflow && config.workflow.enabled !== false) {
          const actions = await smartInteract(page, config, entry.url);
          allActions.push(...actions);
        }
      } catch {
        continue;
      }
    }

    // Close page to finalize video
    spin.text = 'Finalizing video...';
    const videoPath = await page.video().path();
    await page.close();
    await context.close();

    // Convert to MP4
    const baseName = `${config.projectName || 'snapcrawl'}-${Date.now()}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const mp4Path = path.join(outputDir, `${baseName}.mp4`);
    convertWebmToMp4(videoPath, mp4Path);

    if (config.recording.keepRawVideo) {
      const rawTarget = path.join(outputDir, `${baseName}.webm`);
      fs.copyFileSync(videoPath, rawTarget);
    }

    const endedAt = new Date();
    const crawlResult = { visited: crawled, actionLog: allActions };

    const report = workflowReport(config, crawlResult, path.relative(cwd, mp4Path), startedAt, endedAt, rootHref);
    writeArtifacts(artifactsDir, report, crawlResult);

    spin.succeed(`Recorded ${crawled.length} pages → ${path.relative(cwd, mp4Path)}`);
    log.success(`Output: ${outputDir}`);

    await browser.close().catch(() => {});
  } catch (err) {
    spin.fail('Recording failed');
    log.error(err.message);
    process.exitCode = 1;
    await page.close().catch(() => {});
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  } finally {
    fs.rmSync(recordingDir, { recursive: true, force: true });
  }
}

module.exports = { run, looksRisky, smartInteract };
