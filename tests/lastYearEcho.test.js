import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSummariesFeature } from '../src/features/summaries.js';
import { buildPredictionRecord } from '../src/modules/predictionRecord.js';

describe('Last Year Echo', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('compares pre-departure office time even when the stored value includes a second trip', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-08T21:00:00Z'));
    const card = { style: {} };
    const strip = { innerHTML: '', querySelectorAll: () => [] };
    vi.stubGlobal('document', {
      getElementById: (id) => ({ insightStripCard: card, insightStrip: strip }[id])
    });

    const { buildInsightStrip } = createSummariesFeature({
      getFlags: () => ({ insightStrip: true }),
      filterRowsForView: (rows) => rows,
      routeAdjustedHours: (row) => row.route_minutes,
      computeLetterWeight: () => 1,
      getCurrentLetterWeight: () => 1,
      colorForDelta: () => ({ fg: '' }),
      buildPredictionRecord,
      getResidualModel: () => null,
      combinedVolume: (parcels, letters) => parcels + letters,
      loadDismissedResiduals: () => [],
      revealMilestoneBadge: () => {}
    });

    const shift = { status: 'worked', route_minutes: 5, parcels: 100, letters: 200 };
    buildInsightStrip([
      { ...shift, work_date: '2026-12-08', start_time: '08:30:00', depart_time: '10:13:00', office_minutes: 2.30, hours: 7.30 },
      { ...shift, work_date: '2025-12-09', office_minutes: 1.31, hours: 6.31 }
    ]);

    expect(strip.innerHTML).toContain('Today +31%');
    expect(strip.innerHTML).toContain('1h 43m');
    expect(strip.innerHTML.match(/heavier on office \(\+31%\)/g)).toHaveLength(2);
    expect(strip.innerHTML).not.toContain('2.3h');
  });
});
