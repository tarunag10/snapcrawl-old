'use strict';

const fs = require('fs');
const path = require('path');

const DEFAULT_CONFIG = {
  projectName: 'snapcrawl',
  baseUrl: '',
  outputDir: 'output/snapcrawl',
  browser: 'chromium',
  headless: true,
  waitUntil: 'domcontentloaded',
  viewport: { width: 1512, height: 982 },
  recording: { width: 1920, height: 1080, keepRawVideo: false },
  crawl: {
    enabled: true,
    maxPages: 35,
    maxDepth: 4,
    sameOrigin: true,
    includeQuery: false,
    waitAfterLoadMs: 500,
    includePatterns: [],
    excludePatterns: ['/logout', '/signout', '/sign-out', '/delete', '/remove', '/destroy'],
    viewports: [
      { name: 'desktop-full', width: 1440, height: 1800, fullPage: true },
      { name: 'social-1200x627', width: 1200, height: 627, fullPage: false },
      { name: 'mobile', width: 430, height: 932, fullPage: false },
    ],
  },
  workflow: {
    enabled: true,
    includeHoverSweep: true,
    scrollPerPage: true,
    scrollSteps: 4,
    perPagePauseMs: 500,
    actionPauseMs: 450,
    interactionLimitPerPage: 6,
    allowRiskyActions: false,
  },
  setupSteps: [],
};

function deepMerge(base, patch) {
  if (Array.isArray(base) || Array.isArray(patch)) {
    return patch !== undefined ? patch : base;
  }
  if (typeof base !== 'object' || base === null) {
    return patch !== undefined ? patch : base;
  }
  const out = { ...base };
  const keys = new Set([...Object.keys(base), ...Object.keys(patch || {})]);
  for (const key of keys) {
    const baseValue = base[key];
    const patchValue = (patch || {})[key];
    if (
      typeof baseValue === 'object' &&
      baseValue !== null &&
      !Array.isArray(baseValue) &&
      typeof patchValue === 'object' &&
      patchValue !== null &&
      !Array.isArray(patchValue)
    ) {
      out[key] = deepMerge(baseValue, patchValue);
    } else if (patchValue !== undefined) {
      out[key] = patchValue;
    }
  }
  return out;
}

function loadConfig(configPath, cliOverrides = {}) {
  let fileConfig = {};

  if (configPath) {
    const resolved = path.resolve(configPath);
    if (!fs.existsSync(resolved)) {
      throw new Error(`Config file not found: ${resolved}`);
    }
    fileConfig = JSON.parse(fs.readFileSync(resolved, 'utf8'));
  }

  const merged = deepMerge(DEFAULT_CONFIG, fileConfig);

  if (cliOverrides.url) merged.baseUrl = cliOverrides.url;
  if (cliOverrides.output) merged.outputDir = cliOverrides.output;
  if (cliOverrides.headful) merged.headless = false;
  if (cliOverrides.keepRawVideo) merged.recording.keepRawVideo = true;

  if (cliOverrides.viewport) {
    const presets = {
      desktop: [{ name: 'desktop', width: 1440, height: 900, fullPage: true }],
      mobile: [{ name: 'mobile', width: 430, height: 932, fullPage: false }],
      tablet: [{ name: 'tablet', width: 768, height: 1024, fullPage: false }],
      all: [
        { name: 'desktop', width: 1440, height: 900, fullPage: true },
        { name: 'mobile', width: 430, height: 932, fullPage: false },
        { name: 'tablet', width: 768, height: 1024, fullPage: false },
      ],
    };
    if (presets[cliOverrides.viewport]) {
      merged.crawl.viewports = presets[cliOverrides.viewport];
    }
  }

  return merged;
}

function validateConfig(config) {
  if (!config.baseUrl) {
    throw new Error('baseUrl is required. Provide a URL argument or set baseUrl in config.');
  }
}

module.exports = { DEFAULT_CONFIG, deepMerge, loadConfig, validateConfig };
