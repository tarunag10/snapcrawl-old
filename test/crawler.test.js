'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const {
  compilePatterns,
  matchesFilters,
  isLikelyHtml,
  resolveUrl,
  normalizeUrl,
  sanitizeSegment,
  slugForUrl,
} = require('../lib/crawler');

const ROOT = new URL('https://example.com/');
const BASE_OPTS = {
  sameOrigin: true,
  includeQuery: false,
  includePatterns: [],
  excludePatterns: [],
};

test('compilePatterns compiles valid regexes and skips invalid or empty entries', () => {
  const patterns = compilePatterns(['/blog', '[', null, '', '/docs/.*']);
  assert.equal(patterns.length, 2);
  assert.ok(patterns[0].test('/blog/post'));
  assert.ok(patterns[1].test('/docs/getting-started'));
  assert.deepEqual(compilePatterns('not-an-array'), []);
  assert.deepEqual(compilePatterns([]), []);
});

test('matchesFilters applies include and exclude rules with exclude winning', () => {
  const include = compilePatterns(['^https://example\\.com/blog']);
  const exclude = compilePatterns(['/logout', '/delete']);

  assert.equal(matchesFilters('https://example.com/blog/post', include, exclude), true);
  assert.equal(matchesFilters('https://example.com/about', include, exclude), false);
  assert.equal(matchesFilters('https://example.com/blog/delete', include, exclude), false);
  assert.equal(matchesFilters('https://example.com/logout', [], exclude), false);
  assert.equal(matchesFilters('https://example.com/anything', [], []), true);
});

test('normalizeUrl resolves relative links and drops fragments', () => {
  assert.equal(normalizeUrl('/about', 'https://example.com/', ROOT, BASE_OPTS), 'https://example.com/about');
  assert.equal(
    normalizeUrl('docs', 'https://example.com/guide/intro', ROOT, BASE_OPTS),
    'https://example.com/guide/docs'
  );
  assert.equal(
    normalizeUrl('/about#team', 'https://example.com/', ROOT, BASE_OPTS),
    'https://example.com/about'
  );
});

test('normalizeUrl returns null for empty, hash-only and non-http schemes', () => {
  assert.equal(normalizeUrl('', 'https://example.com/', ROOT, BASE_OPTS), null);
  assert.equal(normalizeUrl('#section', 'https://example.com/', ROOT, BASE_OPTS), null);
  assert.equal(normalizeUrl('javascript:void(0)', 'https://example.com/', ROOT, BASE_OPTS), null);
  assert.equal(normalizeUrl('mailto:hi@example.com', 'https://example.com/', ROOT, BASE_OPTS), null);
  assert.equal(normalizeUrl('tel:12345', 'https://example.com/', ROOT, BASE_OPTS), null);
});

test('normalizeUrl strips query strings unless includeQuery is true', () => {
  assert.equal(
    normalizeUrl('/search?q=cats', 'https://example.com/', ROOT, BASE_OPTS),
    'https://example.com/search'
  );
  assert.equal(
    normalizeUrl('/search?q=cats', 'https://example.com/', ROOT, { ...BASE_OPTS, includeQuery: true }),
    'https://example.com/search?q=cats'
  );
});

test('normalizeUrl honours sameOrigin and skips non-HTML assets', () => {
  assert.equal(normalizeUrl('https://other.com/page', 'https://example.com/', ROOT, BASE_OPTS), null);
  assert.equal(
    normalizeUrl('https://other.com/page', 'https://example.com/', ROOT, { ...BASE_OPTS, sameOrigin: false }),
    'https://other.com/page'
  );
  assert.equal(normalizeUrl('/logo.png', 'https://example.com/', ROOT, BASE_OPTS), null);
  assert.equal(normalizeUrl('/doc.PDF', 'https://example.com/', ROOT, BASE_OPTS), null);
  assert.equal(normalizeUrl('/app', 'https://example.com/', ROOT, BASE_OPTS), 'https://example.com/app');
});

test('normalizeUrl applies include and exclude patterns after normalising', () => {
  const opts = {
    ...BASE_OPTS,
    includePatterns: compilePatterns(['^https://example\\.com/app']),
    excludePatterns: compilePatterns(['/logout']),
  };
  assert.equal(normalizeUrl('/app/dashboard', 'https://example.com/', ROOT, opts), 'https://example.com/app/dashboard');
  assert.equal(normalizeUrl('/other', 'https://example.com/', ROOT, opts), null);
  assert.equal(normalizeUrl('/app/logout', 'https://example.com/', ROOT, opts), null);
});

test('normalizeUrl restricts file URLs to the root directory when sameOrigin', () => {
  const rootFile = new URL('file:///tmp/site/index.html');
  const opts = { ...BASE_OPTS };
  assert.equal(
    normalizeUrl('file:///tmp/site/about.html', 'file:///tmp/site/index.html', rootFile, opts),
    'file:///tmp/site/about.html'
  );
  assert.equal(
    normalizeUrl('file:///tmp/elsewhere/about.html', 'file:///tmp/site/index.html', rootFile, opts),
    null
  );
});

test('isLikelyHtml distinguishes pages from static assets', () => {
  assert.equal(isLikelyHtml(new URL('https://example.com/')), true);
  assert.equal(isLikelyHtml(new URL('https://example.com/page.html')), true);
  assert.equal(isLikelyHtml(new URL('https://example.com/style.css')), false);
  assert.equal(isLikelyHtml(new URL('https://example.com/video.mp4')), false);
});

test('resolveUrl preserves absolute URLs and resolves cwd-relative paths', () => {
  assert.equal(resolveUrl('https://example.com/x', '/tmp/project'), 'https://example.com/x');
  assert.equal(resolveUrl('${cwd}/index.html', '/tmp/project'), 'file:///tmp/project/index.html');
  assert.equal(
    resolveUrl('my site/index.html', '/tmp/project'),
    `file://${path.resolve('/tmp/project', 'my site/index.html').replace(/ /g, '%20')}`
  );
  assert.equal(resolveUrl('', '/tmp/project'), '');
});

test('sanitizeSegment lowercases, collapses separators, trims and truncates', () => {
  assert.equal(sanitizeSegment('/foo/bar/'), 'foo-bar');
  assert.equal(sanitizeSegment('--Foo__Bar--'), 'foo-bar');
  assert.equal(sanitizeSegment('Café déjà vu'), 'caf-d-j-vu');
  assert.equal(sanitizeSegment(null), '');
  assert.equal(sanitizeSegment('a'.repeat(200)).length, 80);
});

test('slugForUrl derives stable slugs from paths, queries and edge cases', () => {
  assert.equal(slugForUrl('https://example.com/foo/bar/'), 'foo-bar');
  assert.equal(slugForUrl('https://example.com/'), 'home');
  assert.equal(slugForUrl('https://example.com/path?x=1'), 'path-x-1');
  assert.equal(slugForUrl('https://example.com/' + 'a'.repeat(120)).length, 80);
  assert.equal(slugForUrl(''), 'home');
});
