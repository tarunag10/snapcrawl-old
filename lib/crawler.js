'use strict';

const path = require('path');

function compilePatterns(patterns) {
  if (!Array.isArray(patterns)) return [];
  return patterns
    .filter(Boolean)
    .map((p) => {
      try { return new RegExp(p); } catch { return null; }
    })
    .filter(Boolean);
}

function matchesFilters(urlValue, includePatterns, excludePatterns) {
  if (includePatterns.length > 0 && !includePatterns.some((r) => r.test(urlValue))) {
    return false;
  }
  if (excludePatterns.some((r) => r.test(urlValue))) {
    return false;
  }
  return true;
}

const NON_HTML_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'pdf', 'zip',
  'css', 'js', 'mjs', 'json', 'xml', 'txt', 'woff', 'woff2', 'ttf',
  'eot', 'mp4', 'mp3', 'wav', 'avi', 'mov', 'webm', 'ogg',
]);

function isLikelyHtml(urlObj) {
  const ext = urlObj.pathname.toLowerCase().match(/\.([a-z0-9]+)$/);
  if (ext && NON_HTML_EXTENSIONS.has(ext[1])) return false;
  return true;
}

function resolveUrl(baseUrl, cwd) {
  if (!baseUrl) return '';
  const expanded = String(baseUrl).replace(/\$\{cwd\}/g, cwd);
  if (expanded.startsWith('http://') || expanded.startsWith('https://') || expanded.startsWith('file://')) {
    return expanded;
  }
  return `file://${path.resolve(cwd, expanded).replace(/ /g, '%20')}`;
}

function normalizeUrl(href, currentUrl, rootUrl, options) {
  if (!href || href.startsWith('#')) return null;
  if (href.startsWith('javascript:') || href.startsWith('mailto:') || href.startsWith('tel:')) return null;

  let candidate;
  try {
    candidate = new URL(href, currentUrl);
  } catch {
    return null;
  }

  if (!['http:', 'https:', 'file:'].includes(candidate.protocol)) return null;

  if (options.sameOrigin) {
    if (candidate.protocol === 'file:' && rootUrl.protocol === 'file:') {
      const rootDir = path.dirname(decodeURIComponent(rootUrl.pathname));
      const candidatePath = decodeURIComponent(candidate.pathname);
      if (!candidatePath.startsWith(rootDir)) return null;
    } else if (candidate.origin !== rootUrl.origin) {
      return null;
    }
  }

  if (!isLikelyHtml(candidate)) return null;

  candidate.hash = '';
  if (!options.includeQuery) candidate.search = '';

  const hrefToCheck = candidate.href;
  if (!matchesFilters(hrefToCheck, options.includePatterns, options.excludePatterns)) return null;

  return hrefToCheck;
}

async function collectPageLinks(page) {
  return page.$$eval('a[href]', (anchors) => anchors.map((a) => a.getAttribute('href')).filter(Boolean));
}

function sanitizeSegment(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function slugForUrl(inputUrl) {
  try {
    const url = new URL(inputUrl);
    const joined = [url.pathname, url.search].filter(Boolean).join('-');
    return sanitizeSegment(joined) || 'home';
  } catch {
    return sanitizeSegment(inputUrl) || 'home';
  }
}

async function crawlSite(page, config, rootHref) {
  const crawl = config.crawl || {};
  const maxPages = Math.max(1, Number(crawl.maxPages || 35));
  const maxDepth = Math.max(0, Number(crawl.maxDepth || 4));
  const sameOrigin = crawl.sameOrigin !== false;
  const includeQuery = Boolean(crawl.includeQuery);
  const waitAfterLoadMs = Number(crawl.waitAfterLoadMs || 500);

  const includePatterns = compilePatterns(crawl.includePatterns);
  const excludePatterns = compilePatterns(crawl.excludePatterns);

  await page.goto(rootHref, { waitUntil: config.waitUntil || 'domcontentloaded' });
  if (waitAfterLoadMs > 0) await page.waitForTimeout(waitAfterLoadMs);

  const rootUrl = new URL(page.url());
  const visited = new Set();
  const results = [];
  const queue = [{ url: page.url(), depth: 0 }];
  visited.add(page.url());

  while (queue.length > 0 && results.length < maxPages) {
    const current = queue.shift();

    if (current.url !== page.url()) {
      try {
        await page.goto(current.url, { waitUntil: config.waitUntil || 'domcontentloaded' });
        if (waitAfterLoadMs > 0) await page.waitForTimeout(waitAfterLoadMs);
      } catch {
        continue;
      }
    }

    results.push({ url: current.url, depth: current.depth });

    if (current.depth >= maxDepth) continue;

    const hrefs = await collectPageLinks(page);
    for (const href of hrefs) {
      const normalized = normalizeUrl(href, current.url, rootUrl, {
        sameOrigin,
        includeQuery,
        includePatterns,
        excludePatterns,
      });
      if (normalized && !visited.has(normalized)) {
        visited.add(normalized);
        queue.push({ url: normalized, depth: current.depth + 1 });
      }
    }
  }

  return results;
}

module.exports = {
  compilePatterns,
  matchesFilters,
  isLikelyHtml,
  resolveUrl,
  normalizeUrl,
  collectPageLinks,
  sanitizeSegment,
  slugForUrl,
  crawlSite,
};
