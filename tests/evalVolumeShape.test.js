import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { DateTime } from 'luxon';
import { expect, it } from 'vitest';

it('keeps previous evaluation by default and toggles matching last-year history with correct tooltips', () => {
  const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const code = source.slice(source.indexOf('  let evalVolumeShowLastYear'), source.indexOf('  function computeEvaluationProgress'));
  const profiles = [
    { profileId: 'fall25', routeId: 'R1', effectiveFrom: '2025-10-01' },
    { profileId: 'spring26', routeId: 'R1', effectiveFrom: '2026-04-01' },
    { profileId: 'fall26', routeId: 'R1', effectiveFrom: '2026-10-01' }
  ];
  const elements = Object.fromEntries(['evalVolumeShapeCard', 'evalVolumeShapeChart', 'evalVolumeShapeText', 'evalVolumeShapeInfoBtn', 'evalVolumeShapeInfo', 'evalVolumeShapeYearBtn'].map(id => [id, { style: {}, setAttribute() {} }]));
  let config;
  const context = vm.createContext({ DateTime, ZONE: 'America/Detroit', document: { getElementById: id => elements[id] },
    getOrderedEvalProfiles: () => profiles, findActiveEvalProfileId: () => 'fall26', USPS_EVAL: {},
    getEvalProfileById: id => profiles.find(p => p.profileId === id), getPreviousEvalProfile: () => profiles[1],
    selectWorkedRows: rows => rows, CURRENT_LETTER_WEIGHT: 0.1,
    getProfileRange: p => ({ from: DateTime.fromISO(p.effectiveFrom) }),
    rowsForEvaluationRange: (rows, p) => rows.filter(r => r.profileId === p.profileId),
    combinedVolume: p => p, getEvalVolumeShapeLabel: p => p.profileId, evalVolumeShapeChart: null,
    Chart: function(canvas, options) { config = options; this.destroy = () => {}; }
  });
  context.rows = profiles.map(p => ({ profileId: p.profileId, work_date: p.effectiveFrom, parcels: 100 }));
  vm.runInContext(code + '\nbuildEvalVolumeShape(rows);', context);
  expect(config.data.datasets.map(d => d.evalSeries)).toEqual(['prior', 'current']);
  elements.evalVolumeShapeYearBtn.onclick();
  expect(config.data.datasets.map(d => d.evalSeries)).toEqual(['year', 'prior', 'current']);
  expect(config.options.plugins.tooltip.callbacks.label({ raw: 100, dataset: config.data.datasets[0], dataIndex: 0 })[1]).toContain('2025');
  elements.evalVolumeShapeYearBtn.onclick();
  expect(config.data.datasets).toHaveLength(2);
  context.rows = context.rows.filter(r => r.profileId !== 'fall25');
  vm.runInContext('buildEvalVolumeShape(rows);', context);
  expect(elements.evalVolumeShapeYearBtn.disabled).toBe(true);
});
