'use strict';

const fs = require('fs');
const path = require('path');
const inquirer = require('inquirer');
const log = require('./logger');

async function run() {
  log.info('Creating snapcrawl config...\n');

  const answers = await inquirer.prompt([
    {
      type: 'input',
      name: 'baseUrl',
      message: 'What URL do you want to capture?',
      default: 'http://localhost:3000/',
      validate: (v) => (v.startsWith('http://') || v.startsWith('https://') ? true : 'Must be an http:// or https:// URL'),
    },
    {
      type: 'list',
      name: 'mode',
      message: 'What do you want to generate?',
      choices: [
        { name: 'Screenshots + Video (both)', value: 'both' },
        { name: 'Screenshots only', value: 'capture' },
        { name: 'Video recording only', value: 'record' },
      ],
    },
    {
      type: 'list',
      name: 'viewport',
      message: 'Which viewports for screenshots?',
      choices: [
        { name: 'Desktop only', value: 'desktop' },
        { name: 'Desktop + Mobile', value: 'desktop-mobile' },
        { name: 'Desktop + Mobile + Tablet', value: 'all' },
      ],
      when: (a) => a.mode !== 'record',
    },
    {
      type: 'confirm',
      name: 'needsLogin',
      message: 'Does your site require login?',
      default: false,
    },
    {
      type: 'input',
      name: 'loginUrl',
      message: 'Login page URL (or leave empty if same as base):',
      when: (a) => a.needsLogin,
    },
    {
      type: 'input',
      name: 'emailSelector',
      message: 'CSS selector for email/username field:',
      default: '#email',
      when: (a) => a.needsLogin,
    },
    {
      type: 'input',
      name: 'emailValue',
      message: 'Email/username value:',
      when: (a) => a.needsLogin,
    },
    {
      type: 'input',
      name: 'passwordSelector',
      message: 'CSS selector for password field:',
      default: '#password',
      when: (a) => a.needsLogin,
    },
    {
      type: 'password',
      name: 'passwordValue',
      message: 'Password value:',
      when: (a) => a.needsLogin,
    },
    {
      type: 'input',
      name: 'submitSelector',
      message: 'CSS selector for submit button:',
      default: 'button[type="submit"]',
      when: (a) => a.needsLogin,
    },
  ]);

  const viewportMap = {
    desktop: [{ name: 'desktop-full', width: 1440, height: 1800, fullPage: true }],
    'desktop-mobile': [
      { name: 'desktop-full', width: 1440, height: 1800, fullPage: true },
      { name: 'mobile', width: 430, height: 932, fullPage: false },
    ],
    all: [
      { name: 'desktop-full', width: 1440, height: 1800, fullPage: true },
      { name: 'mobile', width: 430, height: 932, fullPage: false },
      { name: 'tablet', width: 768, height: 1024, fullPage: false },
    ],
  };

  const setupSteps = [];
  if (answers.needsLogin) {
    if (answers.loginUrl) {
      setupSteps.push({ type: 'goto', url: answers.loginUrl });
    }
    setupSteps.push({ type: 'fill', selector: answers.emailSelector, value: answers.emailValue || '' });
    setupSteps.push({ type: 'fill', selector: answers.passwordSelector, value: answers.passwordValue || '' });
    setupSteps.push({ type: 'click', selector: answers.submitSelector });
    setupSteps.push({ type: 'wait', ms: 1500 });
  } else {
    setupSteps.push({ type: 'wait', ms: 400 });
  }

  const config = {
    projectName: 'snapcrawl',
    baseUrl: answers.baseUrl,
    outputDir: 'output/snapcrawl',
    browser: 'chromium',
    headless: true,
    waitUntil: 'domcontentloaded',
    viewport: { width: 1512, height: 982 },
    recording: { width: 1920, height: 1080, keepRawVideo: false },
    crawl: {
      enabled: answers.mode !== 'record',
      maxPages: 35,
      maxDepth: 4,
      sameOrigin: true,
      includeQuery: false,
      waitAfterLoadMs: 500,
      excludePatterns: ['/logout', '/signout', '/delete'],
      viewports: viewportMap[answers.viewport] || viewportMap.desktop,
    },
    workflow: {
      enabled: answers.mode !== 'capture',
      includeHoverSweep: true,
      scrollPerPage: true,
      scrollSteps: 4,
      perPagePauseMs: 500,
      actionPauseMs: 450,
      interactionLimitPerPage: 6,
      allowRiskyActions: false,
    },
    setupSteps,
  };

  const outPath = path.join(process.cwd(), 'snapcrawl.config.json');
  fs.writeFileSync(outPath, JSON.stringify(config, null, 2) + '\n', 'utf8');

  log.success(`Config written to ${outPath}`);
  log.info('Run: npx snapcrawl capture ' + answers.baseUrl);
  log.info('Or:  npx snapcrawl record ' + answers.baseUrl);
}

module.exports = { run };
