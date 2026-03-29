'use strict';

const chalk = require('chalk');
const ora = require('ora');

let verbose = false;

function setVerbose(v) {
  verbose = v;
}

function info(msg) {
  console.log(chalk.blue('ℹ'), msg);
}

function success(msg) {
  console.log(chalk.green('✔'), msg);
}

function warn(msg) {
  console.log(chalk.yellow('⚠'), msg);
}

function error(msg) {
  console.error(chalk.red('✖'), msg);
}

function debug(msg) {
  if (verbose) console.log(chalk.gray('  →'), msg);
}

function spinner(msg) {
  return ora({ text: msg, color: 'cyan' }).start();
}

module.exports = { setVerbose, info, success, warn, error, debug, spinner };
