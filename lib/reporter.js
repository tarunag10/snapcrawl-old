'use strict';

const fs = require('fs');
const path = require('path');

function captureReport(config, captures, mode) {
  const lines = [];
  lines.push(`# ${config.projectName || 'snapcrawl'} Capture Report`);
  lines.push('');
  lines.push(`Mode: ${mode}`);
  lines.push('');
  lines.push('## Files Generated');
  for (const c of captures) {
    lines.push(`- \`${c.file}\` (${c.size})`);
  }
  lines.push('');
  lines.push('## Capture Sequence');
  captures.forEach((c, i) => {
    lines.push(`${i + 1}. ${c.name}`);
  });
  lines.push('');
  return lines.join('\n');
}

function workflowReport(config, crawlResult, outputMp4Path, startedAt, endedAt, rootHref) {
  const lines = [];
  lines.push(`# ${config.projectName || 'snapcrawl'} Workflow Report`);
  lines.push('');
  lines.push(`- Started: ${startedAt.toISOString()}`);
  lines.push(`- Finished: ${endedAt.toISOString()}`);
  lines.push(`- Base URL: ${rootHref}`);
  lines.push(`- Pages visited: ${crawlResult.visited.length}`);
  lines.push(`- Smart interactions: ${crawlResult.actionLog.length}`);
  lines.push(`- MP4 output: \`${outputMp4Path}\``);
  lines.push('');
  lines.push('## Visited Pages');
  crawlResult.visited.forEach((item, idx) => {
    lines.push(`${idx + 1}. ${item.url}`);
  });
  lines.push('');
  lines.push('## Interaction Highlights');
  if (crawlResult.actionLog.length === 0) {
    lines.push('- No clickable candidates were safely executed on this run.');
  } else {
    for (const entry of crawlResult.actionLog.slice(0, 80)) {
      const label = entry.label ? ` :: ${entry.label}` : '';
      const nav = entry.navigated ? ' (navigated away)' : '';
      lines.push(`- [${entry.page}]${label}${nav}`);
    }
  }
  lines.push('');
  return lines.join('\n');
}

function writeArtifacts(artifactsDir, reportContent, crawlData) {
  fs.mkdirSync(artifactsDir, { recursive: true });
  fs.writeFileSync(path.join(artifactsDir, 'REPORT.md'), reportContent, 'utf8');
  if (crawlData) {
    fs.writeFileSync(path.join(artifactsDir, 'crawl.json'), JSON.stringify(crawlData, null, 2), 'utf8');
  }
}

module.exports = { captureReport, workflowReport, writeArtifacts };
