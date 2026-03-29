'use strict';

const fs = require('fs');
const path = require('path');
const { loadConfig, validateConfig } = require('./config');
const { launchBrowser, closeBrowser } = require('./browser');
const { resolveUrl, crawlSite, slugForUrl } = require('./crawler');
const { runSteps } = require('./steps');
const { captureReport, writeArtifacts } = require('./reporter');
const log = require('./logger');

async function capturePageScreenshots(page, url, viewports, outputDir, waitUntil, waitAfterLoadMs) {
  const captures = [];

  for (const vp of viewports) {
    await page.setViewportSize({ width: Number(vp.width), height: Number(vp.height) });
    await page.goto(url, { waitUntil });
    if (waitAfterLoadMs > 0) await page.waitForTimeout(waitAfterLoadMs);

    const slug = slugForUrl(url);
    const filename = `${slug}-${vp.name}.png`;
    const outPath = path.join(outputDir, filename);

    await page.screenshot({ path: outPath, fullPage: Boolean(vp.fullPage) });

    captures.push({
      mode: 'crawl',
      name: `${url} (${vp.name})`,
      file: filename,
      size: `${vp.width}x${vp.height}`,
      url,
    });

    log.debug(`Screenshot: ${filename}`);
  }

  return captures;
}

async function run(url, opts = {}) {
  const config = loadConfig(opts.config, { url, output: opts.output, headful: opts.headful, viewport: opts.viewport });
  validateConfig(config);

  if (opts.verbose) log.setVerbose(true);

  const cwd = process.cwd();
  const outputDir = path.resolve(cwd, config.outputDir);
  const artifactsDir = path.join(outputDir, 'artifacts');
  fs.mkdirSync(outputDir, { recursive: true });
  fs.mkdirSync(artifactsDir, { recursive: true });

  const spin = log.spinner(`Capturing screenshots of ${config.baseUrl}`);

  const { browser, context, page } = await launchBrowser(config);

  try {
    const rootHref = resolveUrl(config.baseUrl, cwd);

    await page.goto(rootHref, { waitUntil: config.waitUntil || 'domcontentloaded' });
    await runSteps(page, config.setupSteps);

    spin.text = 'Crawling site...';
    const crawled = await crawlSite(page, config, rootHref);
    spin.text = `Found ${crawled.length} pages. Capturing screenshots...`;

    const crawlConfig = config.crawl || {};
    const viewports = Array.isArray(crawlConfig.viewports) && crawlConfig.viewports.length > 0
      ? crawlConfig.viewports.map((v, i) => ({
          name: v.name || `view-${i + 1}`,
          width: Number(v.width || 1440),
          height: Number(v.height || 900),
          fullPage: Boolean(v.fullPage),
        }))
      : [{ name: 'desktop', width: 1440, height: 900, fullPage: true }];

    const allCaptures = [];
    for (const entry of crawled) {
      const captures = await capturePageScreenshots(
        page, entry.url, viewports, outputDir,
        config.waitUntil || 'domcontentloaded',
        Number(crawlConfig.waitAfterLoadMs || 500),
      );
      allCaptures.push(...captures);
    }

    const report = captureReport(config, allCaptures, 'crawl');
    writeArtifacts(artifactsDir, report, { pages: crawled, captures: allCaptures });

    spin.succeed(`Captured ${allCaptures.length} screenshots from ${crawled.length} pages`);
    log.success(`Output: ${outputDir}`);
  } catch (err) {
    spin.fail('Capture failed');
    log.error(err.message);
    process.exitCode = 1;
  } finally {
    await closeBrowser({ browser, context, page });
  }
}

module.exports = { run };
