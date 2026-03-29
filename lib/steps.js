'use strict';

async function runStep(page, step) {
  if (!step || typeof step !== 'object') return;

  if (step.type === 'goto' && step.url) {
    await page.goto(step.url, { waitUntil: step.waitUntil || 'domcontentloaded' });
    return;
  }

  if (step.type === 'fill') {
    await page.fill(step.selector, String(step.value ?? ''));
    return;
  }

  if (step.type === 'click') {
    await page.click(step.selector);
    return;
  }

  if (step.type === 'press') {
    await page.press(step.selector, step.key || 'Enter');
    return;
  }

  if (step.type === 'check') {
    if (step.value === false) {
      await page.uncheck(step.selector);
    } else {
      await page.check(step.selector);
    }
    return;
  }

  if (step.type === 'wait') {
    await page.waitForTimeout(Number(step.ms || 300));
    return;
  }

  if (step.type === 'waitForSelector') {
    await page.waitForSelector(step.selector, { timeout: Number(step.timeoutMs || 15000) });
    return;
  }

  if (step.type === 'evaluate') {
    await page.evaluate(step.script);
    return;
  }

  if (step.type === 'call') {
    await page.evaluate(({ fn, args }) => {
      if (typeof window[fn] !== 'function') throw new Error(`Function not found: ${fn}`);
      window[fn](...(args || []));
    }, step);
    return;
  }

  if (step.type === 'setById') {
    await page.evaluate((s) => {
      const el = document.getElementById(s.id);
      if (!el) throw new Error(`Element not found by id: ${s.id}`);
      if (el.type === 'checkbox') {
        el.checked = Boolean(s.value);
      } else {
        el.value = String(s.value || '');
      }
      if (s.triggerFn) {
        if (typeof window[s.triggerFn] !== 'function') throw new Error(`Trigger function not found: ${s.triggerFn}`);
        window[s.triggerFn](el);
      } else if (s.dispatchEvent) {
        el.dispatchEvent(new Event(s.dispatchEvent, { bubbles: true }));
      }
    }, step);
    return;
  }

  if (step.type === 'scroll') {
    const x = Number(step.x || 0);
    const y = Number(step.y || 0);
    await page.evaluate(({ sx, sy }) => window.scrollTo(sx, sy), { sx: x, sy: y });
    return;
  }

  throw new Error(`Unsupported setup step type: ${step.type}`);
}

async function runSteps(page, steps) {
  if (!Array.isArray(steps)) return;
  for (const step of steps) {
    await runStep(page, step);
  }
}

module.exports = { runStep, runSteps };
