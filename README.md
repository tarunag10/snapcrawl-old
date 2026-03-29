# snapcrawl

Auto-crawl any website. Get screenshots + demo videos. Zero-config visual capture for any web app.

## Quick Start

```bash
# Screenshots
npx snapcrawl capture https://your-site.com

# Video recording
npx snapcrawl record https://your-site.com

# Both
npx snapcrawl https://your-site.com
```

## Install

```bash
npm install -g snapcrawl
npx playwright install chromium
```

## Commands

### `snapcrawl capture <url>`

Crawl a website and capture multi-viewport screenshots.

```bash
snapcrawl capture https://example.com
snapcrawl capture https://example.com --viewport all
snapcrawl capture https://example.com --headful --verbose
```

### `snapcrawl record <url>`

Record a polished workflow video (MP4) with smart interactions — hover sweeps, smooth scrolling, and safe click exploration.

```bash
snapcrawl record https://example.com
snapcrawl record https://example.com --headful --keep-raw-video
```

### `snapcrawl init`

Interactive config generator.

```bash
snapcrawl init
```

### `snapcrawl <url>` (default)

Run both capture + record.

## Config File

Create `snapcrawl.config.json` (or run `snapcrawl init`):

```json
{
  "baseUrl": "http://localhost:3000/",
  "crawl": { "maxPages": 20, "maxDepth": 3 },
  "workflow": { "scrollPerPage": true, "allowRiskyActions": false },
  "setupSteps": [
    { "type": "fill", "selector": "#email", "value": "demo@example.com" },
    { "type": "fill", "selector": "#password", "value": "password" },
    { "type": "click", "selector": "button[type='submit']" },
    { "type": "wait", "ms": 1200 }
  ]
}
```

Use with: `snapcrawl capture https://example.com --config snapcrawl.config.json`

## Options

| Flag | Description |
|------|-------------|
| `-c, --config <path>` | Config file path |
| `-o, --output <dir>` | Output directory |
| `-v, --viewport <preset>` | `desktop`, `mobile`, `tablet`, `all` |
| `--headful` | Show browser window |
| `--keep-raw-video` | Keep raw WebM (record only) |
| `--verbose` | Detailed logging |

## Output

```
output/snapcrawl/
  home-desktop-full.png
  about-desktop-full.png
  home-mobile.png
  snapcrawl-1234567890.mp4
  artifacts/
    REPORT.md
    crawl.json
```

## Safety

By default, snapcrawl avoids clicking risky elements (delete, logout, payment, etc.). Set `"allowRiskyActions": true` in config to enable deep workflow traversal.

## License

MIT
