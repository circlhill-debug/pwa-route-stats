import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { expect, it } from 'vitest';
import { buildWeeklyComparisonPacket, formatWeeklyComparisonSummary } from '../src/modules/weeklyComparisons.js';

it('renders actual calendar counts without duplicating Wednesday into post-holiday Thursday', () => {
  const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const panels = source.slice(
    source.indexOf('    // ===== Populate Weekly Hours Details panel ====='),
    source.indexOf('    // ===== Populate Advanced Weekly Trend panels (H/P/L) =====')
  );
  const bodies = Object.fromEntries(['wkHoursDetailsBody', 'wkParcelsDetailsBody', 'wkLettersDetailsBody'].map(id => [id, {}]));
  const buckets = values => values.map(p => ({ p, l: p * 10, h: p / 20 }));
  const packet = buildWeeklyComparisonPacket('calendar_same_range', { currentTotal: 603, referenceTotal: 346 });
  vm.runInNewContext(panels, {
    document: { getElementById: id => bodies[id] },
    thisWeek: buckets([134, 101, 0, 196, 172, 0, 0]),
    lastWeek: buckets([116, 140, 90, 0, 0, 0, 0]),
    holidayAdjEnabled: true, carryNext: new Set([3]), offIdxThisWeek: new Set([2]), dayIndexToday: 4,
    colorForDelta: () => ({ fg: 'green' }), calendarMode: { label: 'Calendar same-range' },
    weekHoursPacket: packet, weekParcelsPacket: packet, weekLettersPacket: packet,
    formatWeeklyComparisonSummary,
    console: { warn: (...args) => { throw new Error(args.join(' ')); } }
  });
  const html = bodies.wkParcelsDetailsBody.innerHTML;
  expect(html).toMatch(/<td>Thu<\/td><td class="right">196<\/td><td class="right">0<\/td>/);
  expect(html).toContain('>346</th>');
  for (const body of Object.values(bodies)) {
    expect(body.innerHTML).toContain('>Last week</th>');
    expect(body.innerHTML).not.toContain('(adj)');
  }
});
