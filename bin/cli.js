#!/usr/bin/env node
'use strict';

const { program } = require('commander');
const pkg = require('../package.json');

program
  .name('snapcrawl')
  .description('Auto-crawl any website. Get screenshots + demo videos.')
  .version(pkg.version);

program
  .command('capture <url>')
  .description('Capture screenshots of a website')
  .option('-c, --config <path>', 'Config file path')
  .option('-o, --output <dir>', 'Output directory')
  .option('-v, --viewport <preset>', 'Viewport preset: desktop, mobile, tablet, all', 'desktop')
  .option('--headful', 'Show browser window')
  .option('--verbose', 'Detailed logging')
  .action(async (url, opts) => {
    try {
      await require('../lib/capturer').run(url, opts);
    } catch (err) {
      console.error(err.message);
      process.exitCode = 1;
    }
  });

program
  .command('record <url>')
  .description('Record a workflow video of a website')
  .option('-c, --config <path>', 'Config file path')
  .option('-o, --output <dir>', 'Output directory')
  .option('--headful', 'Show browser window')
  .option('--keep-raw-video', 'Keep raw WebM file')
  .option('--verbose', 'Detailed logging')
  .action(async (url, opts) => {
    try {
      await require('../lib/recorder').run(url, opts);
    } catch (err) {
      console.error(err.message);
      process.exitCode = 1;
    }
  });

program
  .command('init')
  .description('Interactively generate a snapcrawl config file')
  .action(async () => {
    try {
      await require('../lib/init').run();
    } catch (err) {
      console.error(err.message);
      process.exitCode = 1;
    }
  });

program
  .argument('[url]')
  .option('-c, --config <path>', 'Config file path')
  .option('-o, --output <dir>', 'Output directory')
  .option('-v, --viewport <preset>', 'Viewport preset: desktop, mobile, tablet, all', 'desktop')
  .option('--headful', 'Show browser window')
  .option('--verbose', 'Detailed logging')
  .action(async (url, opts) => {
    if (!url && !opts.config) {
      program.help();
      return;
    }
    try {
      const log = require('../lib/logger');
      log.info('Running capture + record...');
      await require('../lib/capturer').run(url, opts);
      await require('../lib/recorder').run(url, opts);
      log.success('Done!');
    } catch (err) {
      console.error(err.message);
      process.exitCode = 1;
    }
  });

program.parse();
