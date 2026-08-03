// The reading plan lives in bible.html and nowhere else. Rather than keep a
// second copy in sync, load that file and run its script to get the same
// LISTS / getReading / dayNumber the page itself uses.

import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const HTML_PATH = path.join(HERE, '..', 'bible.html');

export function loadPlan(htmlPath = HTML_PATH) {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const start = html.indexOf('<script>');
  const end = html.indexOf('</script>', start);
  if (start < 0 || end < 0) throw new Error('no <script> block in ' + htmlPath);
  const js = html.slice(start + '<script>'.length, end);

  // bible.html wires up event handlers and renders on load; a stub element is
  // enough to let it run headlessly.
  const stub = { style: {}, textContent: '', innerHTML: '', set onclick(_) {}, get onclick() {} };
  const sandbox = { document: { getElementById: () => stub } };
  vm.runInContext(js, vm.createContext(sandbox));

  if (!Array.isArray(sandbox.LISTS)) throw new Error('LISTS not found -- did bible.html change shape?');
  return sandbox;
}

// "Today" in a named timezone. dayNumber() only reads the local date parts, so
// building a Date from those parts is timezone-safe regardless of where this
// runs -- which matters because the runner is on UTC and the listener isn't.
export function dateIn(timeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(now).split('-').map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

export function readingsFor(plan, date) {
  const day = plan.dayNumber(date);
  return {
    day,
    date,
    readings: plan.LISTS.map((list) => {
      const r = plan.getReading(list, day);
      return { list: list.name, ...r.seg, position: r.position, total: r.total, percent: r.percent };
    })
  };
}
