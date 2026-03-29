'use strict';

const { chromium, firefox, webkit } = require('playwright');

function getBrowserType(name) {
  if (name === 'firefox') return firefox;
  if (name === 'webkit') return webkit;
  return chromium;
}

async function launchBrowser(config, videoOptions) {
  const browserType = getBrowserType(config.browser || 'chromium');
  const browser = await browserType.launch({
    headless: config.headless !== false,
  });

  const contextOptions = {
    viewport: {
      width: Number(config.viewport.width || 1512),
      height: Number(config.viewport.height || 982),
    },
  };

  if (videoOptions) {
    contextOptions.recordVideo = {
      dir: videoOptions.dir,
      size: {
        width: Number(config.recording.width || 1920),
        height: Number(config.recording.height || 1080),
      },
    };
  }

  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();

  return { browser, context, page };
}

async function closeBrowser({ browser, context, page }) {
  if (page) await page.close().catch(() => {});
  if (context) await context.close().catch(() => {});
  if (browser) await browser.close().catch(() => {});
}

module.exports = { getBrowserType, launchBrowser, closeBrowser };
