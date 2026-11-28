import {
  DateTime,
  ZONE,
  todayStr,
  todayIso,
  hhmmNow,
  dowIndex,
  startOfWeekMonday,
  endOfWeekSunday,
  dateInRangeISO,
  diffHours,
  moonPhaseEmoji,
  normalizeRanges
} from './utils/date.js';
import {
  normalizeHoursValue,
  normalizeTotalHoursRecord,
  adjustedRouteHoursFromRow,
  adjustedRouteMinutesFromRow
} from './utils/timeNormalization.js';

import {
  RESIDUAL_WEIGHT_PREF_KEY,
  loadFlags,
  saveFlags,
  loadEval,
  saveEval,
  saveEvalProfiles,
  setActiveEvalId,
  getActiveEvalId,
  loadEvalProfiles,
  deleteEvalProfile,
  createEvalProfile,
  loadVacation,
  saveVacation,
  loadPeakSeason,
  savePeakSeason,
  ensureWeeklyBaselines,
  getWeeklyBaselines,
  computeAnchorBaselines,
  getModelScope,
  setModelScope,
  loadDismissedResiduals,
  saveDismissedResiduals,
  getOpenAiKey,
  setOpenAiKey,
  getAiBasePrompt,
  setAiBasePrompt,
  loadTokenUsage,
  saveTokenUsage,
  getStored,
  buildBadgeStorageKey,
  updateYearlyTotals,
  YEARLY_THRESHOLDS,
  CUMULATIVE_THRESHOLDS,
  recomputeYearlyStats,
  mergeTokenUsage
} from './utils/storage.js';

import {
  SUPABASE_URL,
  createSupabaseClient,
  handleAuthCallback
} from './services/supabaseClient.js';
import { computeForecastText, storeForecastSnapshot, saveForecastSnapshot, syncForecastSnapshotsFromSupabase, loadLatestForecastMessage } from './modules/forecast.js';
import { buildForecastRenderPlan, buildForecastSnapshotFromPayload } from './modules/forecastSurface.js';
import { buildPredictionRecord } from './modules/predictionRecord.js';
import { buildPreShiftRouteForecast, loadPreShiftRouteForecasts, savePreShiftRouteForecast, scorePreShiftRouteForecast } from './modules/preShiftRouteForecast.js';
import { buildWeeklyComparisonPacket, getWeeklyComparisonMode, formatWeeklyComparisonSummary } from './modules/weeklyComparisons.js';
import { getEffectiveEvaluationHourly, getEvaluationPayAllocation } from './modules/evaluationPay.js';
import { USER_SETTINGS_SELECT, USER_SETTINGS_TABLE, applyRemoteUserSettingsData, buildUserSettingsPayload } from './modules/userSettingsSync.js';
import { fitVolumeTimeModel as fitSharedVolumeTimeModel, learnedLetterWeightFromModel } from './modules/volumeModel.js';

import { createDiagnostics } from './features/diagnostics.js';
import { createAiSummary } from './features/aiSummary.js';
import { createCharts } from './features/charts.js';
import { createSummariesFeature } from './features/summaries.js';
import { parseDismissReasonInput } from './utils/diagnostics.js';
import { normalizeTagHistory, readTagHistoryForIso, saveDismissedResidualWithTags } from './utils/diagnosticsStorage.js';
import './modules/forecast.js';

// Expose Supabase client globally for debugging
window.__sb = createSupabaseClient();

// If libs failed to load, show a clear banner with next step
  (function(){
    function ready(fn){ if(document.readyState!=='loading') fn(); else document.addEventListener('DOMContentLoaded', fn); }
    ready(function(){
      var missingCore=[]; if(!window.luxon) missingCore.push('Luxon'); if(!window.supabase) missingCore.push('Supabase');
      if(missingCore.length){
        var div=document.createElement('div');
        div.style.cssText='position:fixed;left:0;right:0;bottom:0;background:#c62828;color:#fff;padding:10px 14px;z-index:99999;font:14px/1.4 system-ui';
        div.textContent='Missing libraries: '+missingCore.join(', ')+'. Run "Fetch Vendor Libraries.command" to download local copies, then reload.';
        document.body.appendChild(div);
      }
      if(!window.Chart){
        console.warn('Chart.js missing — charts disabled. Everything else should work.');
      }
    });
  })();

// Global error handler to surface issues in the UI
  (function(){
    window.addEventListener('error', function(e){
      try{
        var div=document.createElement('div');
        div.style.cssText='position:fixed;left:0;right:0;top:0;background:#b00020;color:#fff;padding:10px 14px;z-index:100000;font:13px/1.4 system-ui';
        var loc = '';
        if (e && (e.filename || e.lineno)) {
          loc = ' (' + (e.filename||'inline') + ':' + (e.lineno||'?') + ':' + (e.colno||'?') + ')';
        }
        div.textContent='JavaScript error: ' + (e && e.message ? e.message : 'unknown') + loc;
        document.body.appendChild(div);
        console.error('[RouteStats] error', e);
      }catch(_){ /* ignore */ }
    }, true);
  })();

// ==== SUPABASE CONFIG ====
  console.log('[RouteStats] boot start');
  let EVAL_PROFILES = loadEvalProfiles();
  let USPS_EVAL = loadEval();

  // Vacation Mode config
  let VACATION = loadVacation();
  let PEAK_SEASON = loadPeakSeason();
  if (VACATION && Array.isArray(VACATION.ranges)){
    const normalized = normalizeRanges(VACATION.ranges);
    if (normalized.length !== VACATION.ranges.length || normalized.some((r,i)=> r.from!==VACATION.ranges[i]?.from || r.to!==VACATION.ranges[i]?.to)){
      VACATION = { ranges: normalized };
      saveVacation(VACATION);
    }
  }

  const DEFAULT_AI_BASE_PROMPT = 'You are an upbeat, encouraging USPS route analyst. Be concise but creative, celebrate wins, suggest actionable next steps, and call out emerging or fading trends as new tags appear.';
  const SECOND_TRIP_EMA_KEY = 'routeStats.secondTrip.ema';
  const THEME_STORAGE_KEY = 'routeStats.theme';
  let showMilestoneHistory = false;
  let CURRENT_THEME = 'polish';

  function normalizeTheme(value){
    return (value === 'classic' || value === 'night' || value === 'polish') ? value : 'polish';
  }

  function loadThemePreference(){
    try{
      const stored = localStorage.getItem(THEME_STORAGE_KEY);
      return normalizeTheme(stored);
    }catch(_){
      return 'polish';
    }
  }
  function applyThemePreference(theme){
    const root = document.documentElement;
    const next = normalizeTheme(theme);
    if (!root) return;
    root.setAttribute('data-theme', next);
    CURRENT_THEME = next;
  }
  function persistThemePreference(theme){
    try{
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    }catch(_){ }
  }
  applyThemePreference(loadThemePreference());

  function addVacationRange(fromIso, toIso){
    if (!fromIso || !toIso) return;
    const next = { ranges: [...(VACATION?.ranges || []), { from: fromIso, to: toIso }] };
    next.ranges = normalizeRanges(next.ranges);
    VACATION = next;
    saveVacation(VACATION);
    scheduleUserSettingsSave();
  }

  function removeVacationRange(index){
    const ranges = Array.isArray(VACATION?.ranges) ? [...VACATION.ranges] : [];
    if (index < 0 || index >= ranges.length) return;
    ranges.splice(index, 1);
    VACATION = { ranges: normalizeRanges(ranges) };
    saveVacation(VACATION);
    scheduleUserSettingsSave();
  }

  function listVacationRanges(){
    const cfg = VACATION || loadVacation();
    return Array.isArray(cfg?.ranges) ? cfg.ranges : [];
  }

  function renderVacationRanges(){
    const container = document.getElementById('vacRanges');
    if (!container) return;
    const ranges = listVacationRanges();
    if (!ranges.length){
      container.innerHTML = '<small class="muted">No vacation ranges saved.</small>';
      return;
    }
    const rows = ranges.map((r, idx)=>{
      try{
        const from = DateTime.fromISO(r.from, { zone: ZONE });
        const to   = DateTime.fromISO(r.to,   { zone: ZONE });
        const days = Math.max(1, Math.round(to.endOf('day').diff(from.startOf('day'), 'days').days + 1));
        const label = `${from.toFormat('LLL dd, yyyy')} → ${to.toFormat('LLL dd, yyyy')}`;
        return `<div class="vac-range-item"><div><strong>${label}</strong><br><small>${days} day${days===1?'':'s'}</small></div><button class="btn vac-remove" type="button" data-index="${idx}">Remove</button></div>`;
      }catch(_){
        return `<div class="vac-range-item"><div><strong>${r.from} → ${r.to}</strong></div><button class="btn vac-remove" type="button" data-index="${idx}">Remove</button></div>`;
      }
    }).join('');
    container.innerHTML = rows;
  }

  function isVacationDate(iso){
    try{
      const cfg = VACATION || loadVacation();
      if (!cfg || !Array.isArray(cfg.ranges)) return false;
      return cfg.ranges.some(r=> dateInRangeISO(iso, r.from, r.to));
    }catch(_){ return false; }
  }
  function filterRowsForView(rows){
    try{
      const cfg = VACATION || loadVacation();
      if (!cfg || !Array.isArray(cfg.ranges) || !cfg.ranges.length) return rows||[];
      return (rows||[]).filter(r=> !isVacationDate(r.work_date));
    }catch(_){ return rows||[]; }
  }

  function isPeakSeasonDate(iso){
    try{
      const cfg = PEAK_SEASON || loadPeakSeason();
      if (!cfg || !cfg.from || !cfg.to) return false;
      return dateInRangeISO(iso, cfg.from, cfg.to);
    }catch(_){
      return false;
    }
  }

  function syncEvalGlobals(){
    EVAL_PROFILES = loadEvalProfiles();
    USPS_EVAL = loadEval();
  }

  let userSettingsSynced = false;
  let suppressSettingsSave = false;
  let pendingSettingsPayload = null;
  let settingsSaveTimer = null;

  function collectUserSettingsPayload(){
    const evalProfiles = (EVAL_PROFILES || []).map(profile => ({
      profileId: profile.profileId,
      label: profile.label,
      routeId: profile.routeId,
      evalCode: profile.evalCode,
      boxes: profile.boxes ?? null,
      stops: profile.stops ?? null,
      hoursPerDay: profile.hoursPerDay ?? null,
      officeHoursPerDay: profile.officeHoursPerDay ?? null,
      annualSalary: profile.annualSalary ?? null,
      evalDaysPerYear: profile.evalDaysPerYear ?? null,
      effectiveFrom: profile.effectiveFrom ?? null,
      effectiveTo: profile.effectiveTo ?? null
    }));
    return buildUserSettingsPayload({
      evalProfiles,
      activeEvalId: USPS_EVAL?.profileId || getActiveEvalId(),
      vacationRanges: listVacationRanges().map(r => ({ from: r.from, to: r.to })),
      extraTripEma: readStoredEma(),
      tokenUsage: loadTokenUsage(),
      dismissedList: loadDismissedResiduals(parseDismissReasonInput)
    });
  }

  function normalizeDiagnosticsTagData(){
    let changed = false;
    let dismissed = [];
    try{
      dismissed = loadDismissedResiduals(parseDismissReasonInput);
      const beforeRaw = localStorage.getItem('routeStats.diagnostics.dismissed') || '[]';
      const afterRaw = JSON.stringify(dismissed || []);
      if (beforeRaw !== afterRaw){
        saveDismissedResiduals(dismissed);
        changed = true;
      }
    }catch(_){ }
    if (normalizeTagHistory(dismissed)) changed = true;
    return changed;
  }

  async function upsertUserSettingsRemote(payload){
    if (!CURRENT_USER_ID) return;
    try{
      const { error } = await sb.from(USER_SETTINGS_TABLE).upsert({
        user_id: CURRENT_USER_ID,
        eval_profiles: payload.eval_profiles || [],
        active_eval_id: payload.active_eval_id || null,
        vacation_ranges: payload.vacation_ranges || [],
        extra_trip: payload.extra_trip || null,
        diagnostics_dismissed: payload.diagnostics_dismissed || [],
        ai_token_usage: payload.ai_token_usage || null,
        updated_at: new Date().toISOString()
      });
      if (error) console.warn('[Settings] upsert failed', error);
    }catch(err){
      console.warn('[Settings] upsert error', err);
    }
  }

  function scheduleUserSettingsSave(){
    if (suppressSettingsSave) return;
    if (!CURRENT_USER_ID) return;
    pendingSettingsPayload = collectUserSettingsPayload();
    if (settingsSaveTimer) clearTimeout(settingsSaveTimer);
    settingsSaveTimer = setTimeout(()=>{
      const payload = pendingSettingsPayload;
      pendingSettingsPayload = null;
      if (!payload) return;
      upsertUserSettingsRemote(payload);
    }, 800);
  }

  function saveDismissedResidualsNow(){
    scheduleUserSettingsSave();
    if (!CURRENT_USER_ID || suppressSettingsSave) return;
    void upsertUserSettingsRemote(collectUserSettingsPayload());
  }

  async function syncUserSettingsFromRemote(){
    if (!CURRENT_USER_ID) return;
    let pushTokenUsageAfterSync = false;
    let pushDiagnosticsAfterSync = false;
    try{
      const { data, error } = await sb
        .from(USER_SETTINGS_TABLE)
        .select(USER_SETTINGS_SELECT)
        .eq('user_id', CURRENT_USER_ID)
        .maybeSingle();
      if (error && error.code !== 'PGRST116'){
        console.warn('[Settings] load failed', error);
        return;
      }
      suppressSettingsSave = true;
      try{
        if (data){
          ({ pushTokenUsageAfterSync, pushDiagnosticsAfterSync } = applyRemoteUserSettingsData(data, {
            saveEvalProfiles,
            setActiveEvalId,
            syncEvalGlobals,
            normalizeRanges,
            applyVacationRanges: (ranges) => {
              VACATION = { ranges };
              saveVacation(VACATION);
            },
            setExtraTripEma: (emaVal) => {
              try{ localStorage.setItem(SECOND_TRIP_EMA_KEY, String(emaVal)); }catch(_){}
            },
            loadTokenUsage,
            mergeTokenUsage,
            saveTokenUsage,
            loadDismissedResiduals: () => loadDismissedResiduals(parseDismissReasonInput),
            saveDismissedResiduals
          }));
        } else {
          await upsertUserSettingsRemote(collectUserSettingsPayload());
        }
      } finally {
        suppressSettingsSave = false;
      }
      if (pushTokenUsageAfterSync || pushDiagnosticsAfterSync) scheduleUserSettingsSave();
      if (normalizeDiagnosticsTagData()) scheduleUserSettingsSave();
      renderVacationRanges();
      renderUspsEvalTag();
      if (secondTripEmaInput){
        secondTripEmaInput.value = readStoredEma();
        updateSecondTripSummary();
      }
      try{
        const latestUsage = loadTokenUsage();
        aiSummary.populateTokenInputs(latestUsage);
        aiSummary.updateTokenUsageCard(latestUsage);
      }catch(_){ }
      try{
        resetDiagnosticsCache?.();
        buildDiagnostics(filterRowsForView(allRows || []));
      }catch(_){ }
      buildEvalCompare(allRows || []);
    }catch(err){
      suppressSettingsSave = false;
      console.warn('[Settings] sync error', err);
    }
  }

  async function ensureUserSettingsSync(){
    if (!CURRENT_USER_ID) return;
    if (userSettingsSynced) return;
    userSettingsSynced = true;
    await syncUserSettingsFromRemote();
  }
  normalizeDiagnosticsTagData();

  function getEvalProfileById(profileId){
    if (!profileId) return null;
    return (EVAL_PROFILES || []).find(p => p.profileId === profileId) || null;
  }

  function getEvalProfileDisplayName(profile){
    if (!profile) return 'Evaluation';
    if (profile.label) return profile.label;
    const parts = [profile.routeId, profile.evalCode].filter(Boolean);
    return parts.length ? parts.join(' ') : 'Evaluation';
  }

  function getEvalHeaderLabel(profile){
    if (!profile) return 'Evaluation';
    const base = getEvalProfileDisplayName(profile);
    const code = String(profile.evalCode || '').trim();
    if (!code) return base;
    const hasCode = base.toLowerCase().includes(code.toLowerCase());
    return hasCode ? base : `${base} ${code}`;
  }

  function getEvalVolumeShapeLabel(profile){
    if (!profile) return 'Evaluation';
    const base = getEvalHeaderLabel(profile);
    const { from, to } = getProfileRange(profile);
    if (!from?.isValid || !to?.isValid) return base;
    let displayTo = to;
    if (to.day === 1 && to.hour === 23 && to.minute === 59){
      displayTo = to.minus({ days: 1 });
    }
    const monthSpan = `${from.toFormat('LLL')}-${displayTo.toFormat('LLL')}`;
    return `${base} (${monthSpan})`;
  }

  function applyEvalProfileToInputs(profileId){
    const profile = getEvalProfileById(profileId) || USPS_EVAL || (EVAL_PROFILES && EVAL_PROFILES[0]) || null;
    if (!profile) return;
    if (evalProfileSelect && profile.profileId) evalProfileSelect.value = profile.profileId;
    if (evalProfileLabelInput) evalProfileLabelInput.value = profile.label || '';
    if (evalRouteId) evalRouteId.value = profile.routeId || '';
    if (evalCode) evalCode.value = profile.evalCode || '';
    if (evalBoxesIn) evalBoxesIn.value = profile.boxes != null ? profile.boxes : '';
    if (evalStopsIn) evalStopsIn.value = profile.stops != null ? profile.stops : '';
    if (evalHoursIn) evalHoursIn.value = profile.hoursPerDay != null ? profile.hoursPerDay : '';
    if (evalOfficeHoursIn) evalOfficeHoursIn.value = profile.officeHoursPerDay != null ? profile.officeHoursPerDay : '';
    if (evalSalaryIn) evalSalaryIn.value = profile.annualSalary != null ? profile.annualSalary : '';
    if (evalWorkDaysYearIn) evalWorkDaysYearIn.value = profile.evalDaysPerYear != null ? profile.evalDaysPerYear : '';
    if (evalEffectiveFromInput) evalEffectiveFromInput.value = profile.effectiveFrom || '';
    if (evalEffectiveToInput) evalEffectiveToInput.value = profile.effectiveTo || '';
  }

  function populateEvalProfileSelectUI(selectedId){
    if (!evalProfileSelect) return;
    syncEvalGlobals();
    evalProfileSelect.innerHTML = '';
    (EVAL_PROFILES || []).forEach(profile=>{
      const opt = document.createElement('option');
      opt.value = profile.profileId;
      opt.textContent = getEvalProfileDisplayName(profile);
      evalProfileSelect.appendChild(opt);
    });
    const fallbackId = USPS_EVAL?.profileId || (EVAL_PROFILES && EVAL_PROFILES[0]?.profileId) || null;
    const targetId = (selectedId && getEvalProfileById(selectedId)) ? selectedId : fallbackId;
    if (targetId) evalProfileSelect.value = targetId;
    applyEvalProfileToInputs(targetId);
    if (evalProfileDeleteBtn){
      evalProfileDeleteBtn.disabled = (EVAL_PROFILES?.length || 0) <= 1;
    }
  }

  function readNumberInput(el){
    if (!el) return null;
    const raw = el.value;
    if (raw === '' || raw == null) return null;
    const num = Number(raw);
    return Number.isFinite(num) ? num : null;
  }

  function collectEvalFormValues(profileId){
    const base = getEvalProfileById(profileId) || USPS_EVAL || {};
    const routeIdVal = (evalRouteId?.value || '').trim();
    const evalCodeVal = (evalCode?.value || '').trim();
    const labelVal = (evalProfileLabelInput?.value || '').trim();
    const label = labelVal || getEvalProfileDisplayName({ ...base, routeId: routeIdVal, evalCode: evalCodeVal });
    return {
      ...base,
      profileId: base.profileId || profileId || null,
      label,
      routeId: routeIdVal || base.routeId || 'R1',
      evalCode: evalCodeVal || base.evalCode || '',
      boxes: readNumberInput(evalBoxesIn),
      stops: readNumberInput(evalStopsIn),
      hoursPerDay: readNumberInput(evalHoursIn),
      officeHoursPerDay: readNumberInput(evalOfficeHoursIn),
      annualSalary: readNumberInput(evalSalaryIn),
      evalDaysPerYear: readNumberInput(evalWorkDaysYearIn),
      effectiveFrom: (evalEffectiveFromInput?.value || '').trim() || null,
      effectiveTo: (evalEffectiveToInput?.value || '').trim() || null
    };
  }

  function rowsForEvaluationRange(rows, profile){
    if (!profile) return [];
    let from = null;
    let to = null;
    try{
      if (profile.effectiveFrom){
        const dt = DateTime.fromISO(profile.effectiveFrom, { zone: ZONE });
        if (dt.isValid) from = dt.startOf('day');
      }
      if (profile.effectiveTo){
        const dt = DateTime.fromISO(profile.effectiveTo, { zone: ZONE });
        if (dt.isValid) to = dt.endOf('day');
      }
    }catch(_){ /* ignore parse errors */ }
    return (rows||[]).filter(r=>{
      if (!r || !r.work_date) return false;
      try{
        const d = DateTime.fromISO(r.work_date, { zone: ZONE });
        if (!d.isValid) return false;
        if (from && d < from) return false;
        if (to && d > to) return false;
        return true;
      }catch(_){ return false; }
    });
  }

  function formatNumber(value, digits=0){
    const num = Number(value || 0);
    if (!Number.isFinite(num)) return '0';
    return num.toLocaleString(undefined, { minimumFractionDigits:digits, maximumFractionDigits:digits });
  }

  function formatSigned(value, digits=0){
    const num = Number(value || 0);
    const prefix = num > 0 ? '+' : '';
    return `${prefix}${formatNumber(num, digits)}`;
  }

  function formatMoney(value, digits=2){
    const num = Number(value);
    if (!Number.isFinite(num)) return '—';
    return `$${num.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
  }

  function formatMaybe(value, digits=1, suffix=''){
    const num = Number(value);
    if (!Number.isFinite(num)) return '—';
    return `${formatNumber(num, digits)}${suffix}`;
  }

  function formatSignedMaybe(value, digits=1, suffix=''){
    const num = Number(value);
    if (!Number.isFinite(num)) return '—';
    const prefix = num > 0 ? '+' : '';
    return `${prefix}${formatNumber(num, digits)}${suffix}`;
  }

  function parseFlatsFromWeatherValue(weather){
    if (!weather) return 0;
    try{
      const text = String(weather);
      const flatsMatch = text.match(/\bFlats:\s*([0-9.]+)/i);
      if (flatsMatch && Number.isFinite(Number(flatsMatch[1]))) return Number(flatsMatch[1]);
      const boxMatch = text.match(/\bBox:\s*([0-9.]+)/i);
      if (boxMatch && Number.isFinite(Number(boxMatch[1]))) return Number(boxMatch[1]);
      return 0;
    }catch(_){
      return 0;
    }
  }

  function getFlatCount(row){
    const direct = Number(row?.flats ?? row?.flat_count ?? row?.flatCount);
    if (Number.isFinite(direct)) return direct;
    return parseFlatsFromWeatherValue(row?.weather_json);
  }

  function getProfileRange(profile){
    if (!profile) return { from: null, to: null };
    let from = null;
    let to = null;
    try{
      if (profile.effectiveFrom){
        const dt = DateTime.fromISO(profile.effectiveFrom, { zone: ZONE });
        if (dt.isValid) from = dt.startOf('day');
      }
      if (profile.effectiveTo){
        const dt = DateTime.fromISO(profile.effectiveTo, { zone: ZONE });
        if (dt.isValid) to = dt.endOf('day');
      }
    }catch(_){ /* ignore */ }
    return { from, to };
  }

  function profileIncludesDay(profile, day){
    const { from, to } = getProfileRange(profile);
    if (from && day < from) return false;
    if (to && day > to) return false;
    return true;
  }

  function findActiveEvalProfileId(){
    const profiles = EVAL_PROFILES || [];
    if (!profiles.length) return null;
    const now = DateTime.now().setZone(ZONE).startOf('day');
    const activeCandidates = profiles
      .filter(profile => profileIncludesDay(profile, now))
      .sort((a, b) => {
        const aFrom = getProfileRange(a).from;
        const bFrom = getProfileRange(b).from;
        const aTs = aFrom && aFrom.isValid ? aFrom.toMillis() : -Infinity;
        const bTs = bFrom && bFrom.isValid ? bFrom.toMillis() : -Infinity;
        return bTs - aTs;
      });
    if (activeCandidates.length) return activeCandidates[0].profileId;

    const pastCandidates = profiles
      .map(profile => ({ profile, range: getProfileRange(profile) }))
      .filter(({ range }) => {
        if (range.to && range.to.isValid) return range.to < now;
        if (range.from && range.from.isValid) return range.from < now;
        return false;
      })
      .sort((a, b) => {
        const aTs = a.range.to?.toMillis?.() ?? a.range.from?.toMillis?.() ?? -Infinity;
        const bTs = b.range.to?.toMillis?.() ?? b.range.from?.toMillis?.() ?? -Infinity;
        return bTs - aTs;
      });
    if (pastCandidates.length) return pastCandidates[0].profile.profileId;

    const stored = getActiveEvalId();
    if (stored && getEvalProfileById(stored)) return stored;
    return profiles[0].profileId;
  }

  function getEvalProfileSortValue(profile){
    const range = getProfileRange(profile);
    return range.from?.toMillis?.() ?? range.to?.toMillis?.() ?? -Infinity;
  }

  function getOrderedEvalProfiles(){
    return [...(EVAL_PROFILES || [])].sort((a, b) => getEvalProfileSortValue(a) - getEvalProfileSortValue(b));
  }

  function getPreviousEvalProfile(activeId){
    const ordered = getOrderedEvalProfiles();
    const idx = ordered.findIndex(p => p.profileId === activeId);
    if (idx <= 0) return null;
    return ordered[idx - 1] || null;
  }

  function getPriorEvalProfiles(activeProfile){
    if (!activeProfile) return [];
    const ordered = getOrderedEvalProfiles();
    const activeIdx = ordered.findIndex(p => p.profileId === activeProfile.profileId);
    if (activeIdx <= 0) return ordered.filter(p => p.profileId !== activeProfile.profileId);
    return ordered.slice(0, activeIdx);
  }

  function selectWorkedRows(rows){
    return (rows || []).filter(row => row && row.status !== 'off' && row.work_date);
  }

  function computeWindowMetrics(profile, rows, options = {}){
    const threshold = 0.1;
    const worked = rowsForEvaluationRange(selectWorkedRows(rows), profile)
      .sort((a, b) => String(a.work_date).localeCompare(String(b.work_date)));
    const wantsLast14 = !!options.last14;
    const baselineFallback = !!options.baselineFallbackToWindow;
    let sampleMode = 'window';
    let selected = worked;
    if (wantsLast14){
      if (baselineFallback && worked.length < 14){
        sampleMode = 'windowFallback';
      } else {
        selected = worked.slice(-14);
        sampleMode = worked.length >= 14 ? 'last14' : 'last14Partial';
      }
    }
    const days = selected.length;
    const evalHoursPerDay = Number(profile?.hoursPerDay);
    let totals = { parcels:0, letters:0, flats:0, volume:0, hours:0, officeTime:0, miles:0 };
    let deltaSum = 0;
    let deltaCount = 0;
    let overEvalDays = 0;
    let underEvalDays = 0;

    selected.forEach((row) => {
      const parcels = Number(row?.parcels) || 0;
      const letters = Number(row?.letters) || 0;
      const flats = getFlatCount(row);
      const hours = normalizeHoursValue(row?.hours);
      const officeTime = normalizeHoursValue(row?.office_minutes ?? row?.officeMinutes);
      const miles = Number(row?.miles) || 0;
      const volume = parcels + letters + flats;
      totals.parcels += parcels;
      totals.letters += letters;
      totals.flats += flats;
      totals.volume += volume;
      totals.hours += hours;
      totals.officeTime += officeTime;
      totals.miles += miles;
      if (Number.isFinite(evalHoursPerDay)){
        const delta = hours - evalHoursPerDay;
        deltaSum += delta;
        deltaCount += 1;
        if (delta > threshold) overEvalDays += 1;
        if (delta < -threshold) underEvalDays += 1;
      }
    });

    const avg = (value) => (days > 0 ? value / days : null);
    const avgDeltaHoursPerDay = deltaCount > 0 ? deltaSum / deltaCount : null;
    const evaluationPayAllocation = getEvaluationPayAllocation(profile);
    const evaluationHours = worked.reduce((sum, row) => sum + normalizeHoursValue(row?.hours), 0);
    const evaluationPay = evaluationPayAllocation?.evaluationPay ?? null;
    // Paid time off receives calendar pay but never adds to logged work hours.
    const effectiveHourly = getEffectiveEvaluationHourly(profile, evaluationHours);
    const volumePerHour = (totals.hours > 0) ? (totals.volume / totals.hours) : null;
    const parcelsPerHour = (totals.hours > 0) ? (totals.parcels / totals.hours) : null;
    const volumePerEvalHour = Number.isFinite(evalHoursPerDay) && evalHoursPerDay > 0 ? ((avg(totals.volume)) / evalHoursPerDay) : null;
    const deltaPer1000Volume = (avg(totals.volume) > 0 && Number.isFinite(avgDeltaHoursPerDay))
      ? (avgDeltaHoursPerDay / avg(totals.volume)) * 1000
      : null;

    return {
      profile,
      rows: selected,
      allRowsInWindow: worked,
      sampleMode,
      workedDays: days,
      totals,
      averages: {
        parcelsPerDay: avg(totals.parcels),
        lettersPerDay: avg(totals.letters),
        flatsPerDay: avg(totals.flats),
        volumePerDay: avg(totals.volume),
        hoursPerDay: avg(totals.hours),
        officeTimePerDay: avg(totals.officeTime),
        milesPerDay: avg(totals.miles)
      },
      evalHoursPerDay: Number.isFinite(evalHoursPerDay) ? evalHoursPerDay : null,
      avgDeltaHoursPerDay,
      overEvalDays,
      underEvalDays,
      evaluationPay,
      evaluationHours,
      evaluationPayMonths: evaluationPayAllocation?.calendarMonths ?? null,
      effectiveHourly,
      density: {
        volumePerHour,
        parcelsPerHour,
        volumePerEvalHour,
        deltaPer1000Volume
      }
    };
  }

  function metricClassByDelta(delta, meaning = 'neutral'){
    const n = Number(delta);
    if (!Number.isFinite(n)) return 'eval-neutral';
    if (meaning === 'overUnder'){
      if (Math.abs(n) <= 0.1) return 'eval-neutral';
      return n > 0 ? 'eval-bad' : 'eval-good';
    }
    if (meaning === 'efficiencyGoodUp'){
      if (Math.abs(n) <= 0.0001) return 'eval-neutral';
      return n > 0 ? 'eval-good' : 'eval-bad';
    }
    if (meaning === 'loadGoodDown'){
      if (Math.abs(n) <= 0.0001) return 'eval-neutral';
      return n > 0 ? 'eval-bad' : 'eval-good';
    }
    return 'eval-neutral';
  }

  function computeDelta(active, baseline){
    const a = Number(active);
    const b = Number(baseline);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return { value:null, pct:null };
    const value = a - b;
    const pct = Math.abs(b) > 0.000001 ? (value / b) * 100 : null;
    return { value, pct };
  }

  function makeComparisonRow(group, label, baseline, active, options = {}){
    const { value, pct } = computeDelta(active, baseline);
    return {
      group,
      label,
      baseline,
      active,
      delta: value,
      pct,
      digits: options.digits ?? 2,
      suffix: options.suffix || '',
      meaning: options.meaning || 'neutral'
    };
  }

  function buildComparisonSummary(activeMetrics, baselineMetrics){
    if (!activeMetrics || !baselineMetrics) return null;
    const rows = [
      makeComparisonRow('time', 'Avg hours/day', baselineMetrics.averages.hoursPerDay, activeMetrics.averages.hoursPerDay, { digits:2, suffix:'h', meaning:'loadGoodDown' }),
      makeComparisonRow('time', 'Total hours', baselineMetrics.totals.hours, activeMetrics.totals.hours, { digits:1, suffix:'h', meaning:'loadGoodDown' }),
      makeComparisonRow('time', 'Avg delta vs eval/day', baselineMetrics.avgDeltaHoursPerDay, activeMetrics.avgDeltaHoursPerDay, { digits:2, suffix:'h', meaning:'overUnder' }),
      makeComparisonRow('workload', 'Avg parcels/day', baselineMetrics.averages.parcelsPerDay, activeMetrics.averages.parcelsPerDay, { digits:1, meaning:'loadGoodDown' }),
      makeComparisonRow('workload', 'Avg letters/day', baselineMetrics.averages.lettersPerDay, activeMetrics.averages.lettersPerDay, { digits:1, meaning:'loadGoodDown' }),
      makeComparisonRow('workload', 'Avg flats/day', baselineMetrics.averages.flatsPerDay, activeMetrics.averages.flatsPerDay, { digits:1, meaning:'loadGoodDown' }),
      makeComparisonRow('workload', 'Avg volume/day', baselineMetrics.averages.volumePerDay, activeMetrics.averages.volumePerDay, { digits:1, meaning:'loadGoodDown' }),
      makeComparisonRow('workload', 'Office time/day', baselineMetrics.averages.officeTimePerDay, activeMetrics.averages.officeTimePerDay, { digits:2, suffix:'h', meaning:'loadGoodDown' }),
      makeComparisonRow('workload', 'Miles/day', baselineMetrics.averages.milesPerDay, activeMetrics.averages.milesPerDay, { digits:1, meaning:'loadGoodDown' }),
      makeComparisonRow('efficiency', 'Volume/hour', baselineMetrics.density.volumePerHour, activeMetrics.density.volumePerHour, { digits:2, meaning:'efficiencyGoodUp' }),
      makeComparisonRow('efficiency', 'Parcels/hour', baselineMetrics.density.parcelsPerHour, activeMetrics.density.parcelsPerHour, { digits:2, meaning:'efficiencyGoodUp' }),
      makeComparisonRow('efficiency', 'Volume/eval hour', baselineMetrics.density.volumePerEvalHour, activeMetrics.density.volumePerEvalHour, { digits:2, meaning:'efficiencyGoodUp' }),
      makeComparisonRow('efficiency', 'Delta hours per 1000 volume', baselineMetrics.density.deltaPer1000Volume, activeMetrics.density.deltaPer1000Volume, { digits:2, suffix:'h', meaning:'overUnder' }),
      makeComparisonRow('pay', 'Eval annual pay', baselineMetrics.profile?.annualSalary, activeMetrics.profile?.annualSalary, { digits:0, meaning:'efficiencyGoodUp' }),
      makeComparisonRow('pay', 'Eval route hours/day', baselineMetrics.evalHoursPerDay, activeMetrics.evalHoursPerDay, { digits:2, suffix:'h', meaning:'neutral' }),
      makeComparisonRow('pay', 'Effective $/hour', baselineMetrics.effectiveHourly, activeMetrics.effectiveHourly, { digits:2, meaning:'efficiencyGoodUp' })
    ];
    const topDelta = rows.find(row => row.label === 'Avg delta vs eval/day') || null;
    const hrsDelta = rows.find(row => row.label === 'Avg hours/day');
    const volDelta = rows.find(row => row.label === 'Avg volume/day');
    const effDelta = rows.find(row => row.label === 'Volume/hour');
    const deltaDir = (topDelta?.delta ?? 0) < -0.1 ? 'improving' : ((topDelta?.delta ?? 0) > 0.1 ? 'worsening' : 'steady');
    const narrative = [
      `Time per day is ${formatSignedMaybe(hrsDelta?.delta, 2, 'h')} and workload per day is ${formatSignedMaybe(volDelta?.delta, 1)} vs baseline.`,
      `Efficiency (volume/hour) shifted ${formatSignedMaybe(effDelta?.delta, 2)} and over/under evaluation is ${deltaDir} (${formatSignedMaybe(topDelta?.delta, 2, 'h/day')}).`,
      `Effective $/hour moved ${formatSignedMaybe((rows.find(r => r.label === 'Effective $/hour') || {}).delta, 2)} (${formatMoney(baselineMetrics.effectiveHourly)} → ${formatMoney(activeMetrics.effectiveHourly)}).`
    ].join(' ');
    return { rows, narrative, topDelta };
  }

  function buildEvalNarrative(summary){
    if (!summary) return 'No comparison data available.';
    return summary.narrative;
  }

  let evalVolumeShowLastYear = false;

  function buildEvalVolumeShape(rows){
    const card = document.getElementById('evalVolumeShapeCard');
    const canvas = document.getElementById('evalVolumeShapeChart');
    const textEl = document.getElementById('evalVolumeShapeText');
    const infoBtn = document.getElementById('evalVolumeShapeInfoBtn');
    const infoEl = document.getElementById('evalVolumeShapeInfo');
    const yearBtn = document.getElementById('evalVolumeShapeYearBtn');
    if (!card || !canvas || !textEl) return;
    if (infoBtn && infoEl){
      infoBtn.onclick = () => {
        const isOpen = infoEl.style.display !== 'none';
        infoEl.style.display = isOpen ? 'none' : '';
        infoBtn.setAttribute('aria-expanded', String(!isOpen));
      };
    }

    const destroyChart = () => {
      if (evalVolumeShapeChart && typeof evalVolumeShapeChart.destroy === 'function'){
        try { evalVolumeShapeChart.destroy(); } catch (_) { }
      }
      evalVolumeShapeChart = null;
    };

    const profiles = getOrderedEvalProfiles();
    if (!Array.isArray(profiles) || profiles.length < 2){
      card.style.display = 'none';
      destroyChart();
      return;
    }

    const activeId = findActiveEvalProfileId() || USPS_EVAL?.profileId || profiles[profiles.length - 1]?.profileId || null;
    const activeProfile = getEvalProfileById(activeId) || profiles[profiles.length - 1] || null;
    const priorProfile = activeProfile ? getPreviousEvalProfile(activeProfile.profileId) : null;
    if (!activeProfile || !priorProfile){
      card.style.display = 'none';
      destroyChart();
      return;
    }

    const workedRows = selectWorkedRows(rows || []);
    const weight = CURRENT_LETTER_WEIGHT || 0.33;
    const buildWeeklySeries = (profile) => {
      const { from } = getProfileRange(profile);
      if (!from || !from.isValid) return [];
      const scoped = rowsForEvaluationRange(workedRows, profile)
        .sort((a, b) => String(a.work_date).localeCompare(String(b.work_date)));
      const buckets = new Map();
      scoped.forEach((row) => {
        const dt = DateTime.fromISO(row.work_date, { zone: ZONE });
        if (!dt.isValid) return;
        const weekIndex = Math.floor(dt.startOf('day').diff(from.startOf('day'), 'days').days / 7) + 1;
        if (weekIndex < 1) return;
        const bucket = buckets.get(weekIndex) || { volume: 0, count: 0 };
        bucket.volume += combinedVolume(+row.parcels || 0, +row.letters || 0, weight);
        bucket.count += 1;
        buckets.set(weekIndex, bucket);
      });
      return Array.from(buckets.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([weekIndex, bucket]) => {
          const weekStart = from.startOf('day').plus({ days: (weekIndex - 1) * 7 });
          const weekEnd = weekStart.plus({ days: 6 });
          return {
            weekIndex,
            weekStart: weekStart.toISODate(),
            weekEnd: weekEnd.toISODate(),
            avgVolume: bucket.count ? bucket.volume / bucket.count : null,
            totalVolume: bucket.volume,
            workedDays: bucket.count
          };
        })
        .filter(point => Number.isFinite(point.avgVolume));
    };

    const currentSeries = buildWeeklySeries(activeProfile);
    const priorSeries = buildWeeklySeries(priorProfile);
    const activeStart = getProfileRange(activeProfile).from;
    const yearProfile = profiles.find(profile => {
      const start = getProfileRange(profile).from;
      return start?.isValid && activeStart?.isValid
        && start.year === activeStart.year - 1 && start.month === activeStart.month
        && (!activeProfile.routeId || profile.routeId === activeProfile.routeId);
    });
    const yearSeries = yearProfile ? buildWeeklySeries(yearProfile) : [];
    if (yearBtn){
      yearBtn.disabled = !yearSeries.length;
      yearBtn.textContent = !yearSeries.length ? 'Last year unavailable' : (evalVolumeShowLastYear ? 'Hide last year' : 'Show last year');
      yearBtn.setAttribute('aria-pressed', String(evalVolumeShowLastYear && !!yearSeries.length));
      yearBtn.title = yearSeries.length ? `Overlay ${getEvalVolumeShapeLabel(yearProfile)}` : 'No worked history for the matching evaluation term last year.';
      yearBtn.onclick = () => {
        evalVolumeShowLastYear = !evalVolumeShowLastYear;
        buildEvalVolumeShape(rows);
      };
    }

    const currentByWeek = new Map(currentSeries.map(point => [point.weekIndex, point]));
    const priorByWeek = new Map(priorSeries.map(point => [point.weekIndex, point]));
    const currentLastWeek = currentSeries.length ? currentSeries[currentSeries.length - 1].weekIndex : 0;
    const priorLastWeek = priorSeries.length ? priorSeries[priorSeries.length - 1].weekIndex : 0;
    // Retain calendar-week positions. An off or vacation week is a gap, not a zero-volume week.
    const compareThroughWeek = Math.min(currentLastWeek, priorLastWeek);
    if (!compareThroughWeek){
      card.style.display = '';
      destroyChart();
      textEl.textContent = 'Waiting for worked days in both the current and prior evaluations.';
      return;
    }

    const labels = Array.from({ length: compareThroughWeek }, (_, idx) => `W${idx + 1}`);
    const currentPoints = labels.map((_, idx) => currentByWeek.get(idx + 1) || null);
    const priorPoints = labels.map((_, idx) => priorByWeek.get(idx + 1) || null);
    const yearByWeek = new Map(yearSeries.map(point => [point.weekIndex, point]));
    const yearPoints = labels.map((_, idx) => yearByWeek.get(idx + 1) || null);
    const formatEvalWeekRange = (point) => {
      const start = DateTime.fromISO(point?.weekStart || '', { zone: ZONE });
      const end = DateTime.fromISO(point?.weekEnd || '', { zone: ZONE });
      if (!start.isValid || !end.isValid) return 'Date range unavailable';
      return `${start.toFormat('LLL d')} - ${end.toFormat('LLL d, yyyy')}`;
    };
    // Compare only like-for-like calendar weeks with worked data in both evaluations.
    const matchedWeeks = currentPoints.map((currentPoint, idx) => ({
      currentPoint,
      priorPoint: priorPoints[idx]
    })).filter(({ currentPoint, priorPoint }) => currentPoint && priorPoint);
    if (!matchedWeeks.length){
      textEl.textContent = 'Need matching worked weeks in both evaluations.';
    }
    const currentTotalVolume = matchedWeeks.reduce((sum, { currentPoint }) => sum + (currentPoint.totalVolume || 0), 0);
    const currentWorkedDays = matchedWeeks.reduce((sum, { currentPoint }) => sum + (currentPoint.workedDays || 0), 0);
    const priorTotalVolume = matchedWeeks.reduce((sum, { priorPoint }) => sum + (priorPoint.totalVolume || 0), 0);
    const priorWorkedDays = matchedWeeks.reduce((sum, { priorPoint }) => sum + (priorPoint.workedDays || 0), 0);
    const currentAvg = currentWorkedDays ? currentTotalVolume / currentWorkedDays : null;
    const priorAvg = priorWorkedDays ? priorTotalVolume / priorWorkedDays : null;
    const pctDelta = priorAvg > 0 ? ((currentAvg - priorAvg) / priorAvg) * 100 : null;
    const roundedPct = pctDelta == null ? null : Math.round(pctDelta);

    if (roundedPct == null){
      textEl.textContent = 'Need more evaluation history.';
    } else if (Math.abs(roundedPct) < 1){
      textEl.textContent = `Current eval is tracking near prior eval cumulatively through week ${compareThroughWeek}.`;
    } else {
      textEl.textContent = `Current eval is ${roundedPct > 0 ? 'heavier' : 'lighter'} by ${Math.abs(roundedPct)}% cumulatively through week ${compareThroughWeek}.`;
    }

    textEl.textContent += ` Default: ${getEvalVolumeShapeLabel(activeProfile)} vs previous evaluation ${getEvalVolumeShapeLabel(priorProfile)}.`;
    card.style.display = '';
    if (typeof Chart === 'undefined'){
      destroyChart();
      return;
    }
    destroyChart();

    evalVolumeShapeChart = new Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: [
          ...(evalVolumeShowLastYear && yearSeries.length ? [{
            label: `Last year: ${getEvalVolumeShapeLabel(yearProfile)}`,
            data: yearPoints.map(point => point ? +point.avgVolume.toFixed(1) : null),
            borderColor: '#fbbf24', backgroundColor: 'rgba(251,191,36,0.15)',
            borderDash: [6, 4], pointRadius: 3, pointHoverRadius: 5, pointHitRadius: 14,
            borderWidth: 2, tension: 0.28, spanGaps: false, evalSeries: 'year'
          }] : []),
          {
            evalSeries: 'prior',
            label: getEvalVolumeShapeLabel(priorProfile),
            data: priorPoints.map(point => point ? +point.avgVolume.toFixed(1) : null),
            borderColor: 'rgba(255,255,255,0.45)',
            backgroundColor: 'rgba(255,255,255,0.18)',
            pointRadius: 3,
            pointHoverRadius: 5,
            pointHitRadius: 14,
            borderWidth: 2,
            tension: 0.28,
            spanGaps: false
          },
          {
            evalSeries: 'current',
            label: getEvalVolumeShapeLabel(activeProfile),
            data: currentPoints.map(point => point ? +point.avgVolume.toFixed(1) : null),
            borderColor: '#7ab8ff',
            backgroundColor: 'rgba(122,184,255,0.22)',
            pointRadius: 3,
            pointHoverRadius: 5,
            pointHitRadius: 14,
            borderWidth: 2,
            tension: 0.28,
            spanGaps: false
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: 'nearest',
          axis: 'x',
          intersect: false
        },
        plugins: {
          legend: {
            display: true,
            labels: { boxWidth: 10, boxHeight: 10, color: '#cbd5e1' }
          },
          tooltip: {
            callbacks: {
              title: (items) => {
                const first = items?.[0];
                return first?.label ? `Evaluation Week ${String(first.label).replace(/^W/, '')}` : 'Evaluation week';
              },
              label: (ctx) => {
                if (ctx.raw == null) return `${ctx.dataset.label}: no worked days logged`;
                const val = Number(ctx.raw);
                if (!Number.isFinite(val)) return `${ctx.dataset.label}: —`;
                const points = ctx.dataset.evalSeries === 'year' ? yearPoints : (ctx.dataset.evalSeries === 'prior' ? priorPoints : currentPoints);
                const point = points[ctx.dataIndex];
                const range = formatEvalWeekRange(point);
                const days = point?.workedDays || 0;
                return [
                  `${ctx.dataset.label}: ${val.toFixed(1)} vol/day`,
                  `${range} · ${days} worked day(s)`
                ];
              }
            }
          }
        },
        scales: {
          x: {
            ticks: { color: '#94a3b8', maxRotation: 0, autoSkip: true, maxTicksLimit: 8 },
            grid: { display: false }
          },
          y: {
            ticks: {
              color: '#94a3b8',
              callback: (value) => `${value}`
            },
            grid: { color: 'rgba(148, 163, 184, 0.12)' }
          }
        }
      }
    });
  }

  function computeEvaluationProgress(profile){
    if (!profile) return { hasActiveWindow:false };
    const today = DateTime.now().setZone(ZONE).startOf('day');
    const { from, to } = getProfileRange(profile);
    if (!from || !to || !from.isValid || !to.isValid) return { hasActiveWindow:false };
    const hasActiveWindow = today >= from && today <= to;
    if (!hasActiveWindow){
      return { hasActiveWindow:false, start:from, end:to };
    }
    const totalDays = Math.max(1, Math.floor(to.diff(from, 'days').days) + 1);
    const elapsedDays = Math.max(0, Math.floor(today.diff(from, 'days').days) + 1);
    const remainingDays = Math.max(0, totalDays - elapsedDays);
    const progressPct = (elapsedDays / totalDays) * 100;
    return { hasActiveWindow:true, start:from, end:to, totalDays, elapsedDays, remainingDays, progressPct, today };
  }

  function computeTwoWeekBlock(progress){
    if (!progress?.hasActiveWindow || !progress.start || !progress.today) return null;
    const daysFromStart = Math.max(0, Math.floor(progress.today.diff(progress.start, 'days').days));
    const blockNumber = Math.floor(daysFromStart / 14) + 1;
    const blockStart = progress.start.plus({ days: (blockNumber - 1) * 14 }).startOf('day');
    const theoreticalEnd = blockStart.plus({ days: 13 }).endOf('day');
    const blockEnd = theoreticalEnd > progress.end ? progress.end : theoreticalEnd;
    const daysRemaining = Math.max(0, Math.floor(blockEnd.diff(progress.today, 'days').days));
    const nextCheck = blockEnd < progress.end ? blockEnd.plus({ days: 1 }).startOf('day') : null;
    return { blockNumber, blockStart, blockEnd, daysRemaining, nextCheck };
  }

  function renderEvalTrendList(container, profiles, rows, options = {}){
    if (!container) return;
    const ordered = [...(profiles || [])]
      .sort((a, b) => getEvalProfileSortValue(a) - getEvalProfileSortValue(b))
      .slice(-6);
    if (!ordered.length){
      container.innerHTML = '<li><span>No evaluation history yet.</span><span class="num eval-neutral">—</span></li>';
      return;
    }
    const items = ordered.map((profile) => {
      const metrics = computeWindowMetrics(profile, rows, { last14: !!options.last14, baselineFallbackToWindow: false });
      const label = getEvalProfileDisplayName(profile);
      const delta = formatSignedMaybe(metrics.avgDeltaHoursPerDay, 2, 'h/day');
      const eff = formatMoney(metrics.effectiveHourly);
      return `<li><span>${label}</span><span class="num ${metricClassByDelta(metrics.avgDeltaHoursPerDay, 'overUnder')}">${delta} • ${eff}</span></li>`;
    });
    container.innerHTML = items.join('');
  }

  function renderEvalList(container, items){
    if (!container) return;
    container.innerHTML = items.map((item) => `
      <li>
        <span>${item.label}</span>
        <span class="num ${item.cls || 'eval-neutral'}">${item.value}</span>
      </li>
    `).join('');
  }

  // === Feature Flags (localStorage) ===
  let FLAGS = loadFlags();
  let evalCompareState = {
    activeId: null,
    compareEnabled: false,
    compareId: null,
    last14: false
  };
  let evalVolumeShapeChart = null;

  // === Feature Flags (localStorage) ===
  let parserChart = null;
  let sleepTrendChart = null;
  let sleepWeekdayChart = null;
  let drinkWeekdayChart = null;

  // === Helpers ===
  const $ = id => document.getElementById(id);
  const dConn=$('dConn'), dAuth=$('dAuth'), dWrite=$('dWrite');

  function updateModelScopeBadge(){
    const el = document.getElementById('modelScopeBadge');
    if (!el) return;
    const scope = getModelScope();
    const isRolling = scope !== 'all';
    el.classList.toggle('all', !isRolling);
    el.innerHTML = `<span class="dot" aria-hidden="true"></span>${isRolling ? 'Rolling · 120d' : 'All-time'}`;
  }

  function rowsForModelScope(allRows){
    const rows = Array.isArray(allRows) ? allRows : [];
    const scope = getModelScope();
    const cutoff = DateTime.now().setZone(ZONE).minus({ days:120 }).startOf('day');
    const base = scope !== 'rolling'
      ? rows
      : rows.filter(r=>{
          try{
            if (!r || !r.work_date) return false;
            const d = DateTime.fromISO(r.work_date, { zone: ZONE });
            return d >= cutoff;
          }catch(_){ return false; }
        });
    if (!PEAK_SEASON?.excludeFromModel || !PEAK_SEASON.from || !PEAK_SEASON.to) return base;
    return base.filter(r => !isPeakSeasonDate(r.work_date));
  }
  (function initModelScopeUI(){
    const el = document.getElementById('modelScope');
    if (!el) return;
    el.value = getModelScope();
    el.addEventListener('change', ()=>{
      setModelScope(el.value);
      updateModelScopeBadge();
      rebuildAll();
    });
  })();

  // NEW: set live header date + version tag
  (function(){
    const d = DateTime.now().setZone(ZONE);
    const el = document.getElementById('headerDate');
    if (el) el.textContent = d.toFormat('MMM d, yyyy');
    const ver = document.getElementById('verTag');
    if (ver) ver.textContent = 'v' + d.toFormat('yyyy-MM-dd');
    updateModelScopeBadge();
  })();

  function renderUspsEvalTag(){
    try{
      const tag = document.getElementById('uspsEvalTag'); if (!tag) return;
      if (!FLAGS.uspsEval){ tag.style.display='none'; return; }
      const cfg = USPS_EVAL || loadEval();
      $('evalRouteLabel').textContent = cfg.routeId || '—';
      $('evalEvalCode').textContent = cfg.evalCode || '—';
      $('evalBoxes').textContent = (cfg.boxes!=null? cfg.boxes : '—') + ' boxes';
      $('evalSalary').textContent = (cfg.annualSalary!=null? ('$'+Number(cfg.annualSalary).toLocaleString()) : '—') + '/yr';
      const hp = (cfg.hoursPerDay!=null? cfg.hoursPerDay : '—');
      const oh = (cfg.officeHoursPerDay!=null? cfg.officeHoursPerDay : '—');
      $('evalHours').textContent = `${hp}h (${oh} office)`;
      tag.style.display='block';
      tag.onclick = ()=> document.getElementById('btnSettings')?.click();
    }catch(_){ /* ignore */ }
  }

  async function renderTomorrowForecast(){
    try{
      const container = document.querySelector('#forecastBadgeContainer') || document.body;
      const showMessage = ({ title = '🌤 Tomorrow’s Forecast', msg = '', routeForecast = null } = {}) => {
        if (!container) return;
        const existingBadges = container.querySelectorAll('.forecast-badge');
        existingBadges.forEach(node => node.remove());
        const forecastBadge = document.createElement('div');
        forecastBadge.className = 'forecast-badge';
        const titleEl = document.createElement('h3');
        titleEl.textContent = title;
        const bodyEl = document.createElement('p');
        bodyEl.textContent = msg;
        forecastBadge.appendChild(titleEl);
        forecastBadge.appendChild(bodyEl);
        if (routeForecast) {
          const routeEl = document.createElement('p');
          routeEl.className = 'muted';
          routeEl.style.marginTop = '8px';
          routeEl.textContent = `Route model guess: ${(routeForecast.predictedMinutes / 60).toFixed(2)}h from typical ${Math.round(routeForecast.expectedParcels)} parcels and ${Math.round(routeForecast.expectedLetters).toLocaleString()} letters.`;
          forecastBadge.appendChild(routeEl);
        }
        container.appendChild(forecastBadge);
      };

      const now = DateTime.now().setZone(ZONE);
      const plan = buildForecastRenderPlan({
        now,
        latestForecastMessage: loadLatestForecastMessage(),
        computeForecastText
      });

      if (plan.shouldSyncBeforeRender && CURRENT_USER_ID){
        try {
          await syncForecastSnapshotsFromSupabase(sb, CURRENT_USER_ID, { silent: true });
        } catch (err) {
          console.warn('renderTomorrowForecast: snapshot sync failed, using local cache', err);
        }
      }

      if (plan.iso && plan.message !== 'Forecast unavailable') {
        storeForecastSnapshot(plan.iso, plan.message);
      }

      if (plan.shouldPersistRemote && CURRENT_USER_ID && plan.iso && plan.targetDow != null){
        try{
          await saveForecastSnapshot({
            iso: plan.iso,
            weekday: plan.targetDow,
            totalTime: null,
            officeTime: null,
            endTime: null,
            tags: readTagHistoryForIso(plan.iso),
            user_id: CURRENT_USER_ID
          }, { supabaseClient: sb, silent: true });
        }catch(err){ console.warn('saveForecastSnapshot (remote) failed', err); }
      }

      showMessage({ title: plan.title, msg: plan.message, routeForecast: getPreShiftRouteForecast(plan.iso, now) });
    }catch(err){
      console.warn('renderTomorrowForecast failed', err);
    }
  }
  window.renderTomorrowForecast = renderTomorrowForecast;

  function getPreShiftRouteForecast(targetIso, now = DateTime.now().setZone(ZONE)){
    try {
      const target = DateTime.fromISO(targetIso || '', { zone: ZONE });
      // The carrier workflow only needs a forecast for standard workdays.
      if (!target.isValid || target.weekday > 5) return null;
      const targetHasEntry = (allRows || []).some(row => (
        row?.work_date === targetIso && row.status !== 'off' && hasMeaningfulWorkedData(row, targetIso)
      ));
      if (targetHasEntry) return null;

      const existing = loadPreShiftRouteForecasts().find(snapshot => snapshot?.iso === targetIso) || null;
      if (existing) return existing;

      // Save only during the actual forecast windows: evening before or early morning.
      if (!(now.hour >= 20 || now.hour < 8)) return null;
      const model = getResidualModel((allRows || []).filter(row => row && row.status !== 'off'));
      const forecast = buildPreShiftRouteForecast(allRows || [], { targetIso, model, now });
      return forecast ? savePreShiftRouteForecast(forecast) : null;
    } catch (_err) {
      return null;
    }
  }
  // initial render
  renderUspsEvalTag();
  renderVacationRanges();
  
  // === NEW: Sync forecast snapshots from Supabase before rendering ===
  (async () => {
    const session = await authReadyPromise;
    CURRENT_USER_ID = session?.user?.id || null;
  
    if (window.__sb && CURRENT_USER_ID) {
      try {
        await syncForecastSnapshotsFromSupabase(window.__sb, CURRENT_USER_ID, { silent: true });
      } catch (e) {
        console.warn("[Forecast] Snapshot sync failed:", e);
      }
    }
    // Now that sync is complete, render the forecast
    renderTomorrowForecast();
  })();

  function getLastNonEmptyWeek(rows, now, { excludeVacation = true } = {}){
    const worked = (rows || []).filter(r => normalizeHoursValue(r.hours) > 0);
    const weeksToScan = 12;
    const inRange = (r, from, to) => {
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      return d >= from && d <= to;
    };
    for (let w = 1; w <= weeksToScan; w++){
      const start = startOfWeekMonday(now.minus({ weeks: w }));
      const end   = endOfWeekSunday(now.minus({ weeks: w }));
      const bucket = worked.filter(r => inRange(r, start, end) && (!excludeVacation || !isVacationDate(r.work_date)));
      if (bucket.length) return { start, end, rows: bucket };
    }
    const fallbackStart = startOfWeekMonday(now.minus({ weeks: 1 }));
    const fallbackEnd   = endOfWeekSunday(now.minus({ weeks: 1 }));
    return {
      start: fallbackStart,
      end: fallbackEnd,
      rows: worked.filter(r => inRange(r, fallbackStart, fallbackEnd))
    };
  }

  function vacMark(iso){
    return (iso && isVacationDate(iso)) ? '<sup class="vac-mark" title="Vacation day">v</sup>' : '';
  }

  function vacGlyph(iso){
    return (iso && isVacationDate(iso)) ? ' (Vacation)' : '';
  }

  function isHolidayMarked(row){
    if (!row) return false;
    const text = String(row.weather_json || '');
    return /\bHoliday\b/i.test(text);
  }

  function ensurePostHolidayTags(rows){
    if (!Array.isArray(rows)) return rows;
    try{
      const holidayOff = new Set(
        rows
          .filter(r => r && r.status === 'off' && isHolidayMarked(r))
          .map(r => r.work_date)
          .filter(Boolean)
      );

      const sorted = [...rows].filter(r => r && r.work_date).sort((a,b)=> a.work_date.localeCompare(b.work_date));
      const history = Array.from({ length: 7 }, () => ({ count:0, parcels:0, letters:0, routeMinutes:0 }));

      sorted.forEach(r => {
        try{
          if (!r || r.status === 'off') return;
          const dt = DateTime.fromISO(r.work_date, { zone: ZONE });
          if (!dt.isValid) return;
          const dow = dt.weekday % 7;
          const hist = history[dow];
          const baselineParcels = hist.count ? hist.parcels / hist.count : null;
          const baselineLetters = hist.count ? hist.letters / hist.count : null;
          const baselineRoute = hist.count ? hist.routeMinutes / hist.count : null;

          const parcels = +r.parcels || 0;
          const letters = +r.letters || 0;
          const routeMinutes = routeAdjustedMinutes(r);

          const prevIso = dt.minus({ days: 1 }).toISODate();
          const followsHoliday = prevIso && holidayOff.has(prevIso);
          let flagged = false;
          let context = null;

          if (followsHoliday){
            const ratio = (a,b)=> (b && b > 0) ? (a / b) : null;
            const ratioParcels = ratio(parcels, baselineParcels);
            const ratioLetters = ratio(letters, baselineLetters);
            const ratioRoute   = ratio(routeMinutes, baselineRoute);
            const overParcels = ratioParcels != null && ratioParcels >= 1.25;
            const overLetters = ratioLetters != null && ratioLetters >= 1.25;
            const overRoute   = ratioRoute != null && ratioRoute >= 1.15;
            flagged = overParcels || overLetters || overRoute;

            if (flagged){
              context = {
                baselineParcels,
                baselineLetters,
                baselineRouteMinutes: baselineRoute,
                parcels,
                letters,
                routeMinutes,
                ratioParcels,
                ratioLetters,
                ratioRoute,
                prevHoliday: prevIso,
                sampleSize: hist.count
              };
            }
          }

          if (flagged){
            if (!Array.isArray(r._tags)) r._tags = [];
            if (!r._tags.includes('post_holiday')) r._tags.push('post_holiday');
            if (!r._tags.includes('holiday_catchup')) r._tags.push('holiday_catchup');
            r._holidayCatchup = context;
            r._weightHints = Object.assign({}, r._weightHints, { holidayCatchup: { recommended: 0.65 }});
            const base = String(r.weather_json || '').trim();
            if (!/Reason:\s*Post-Holiday/i.test(base)){
              r.weather_json = base ? `${base} · Reason: Post-Holiday` : 'Reason: Post-Holiday';
            }
          }

          if (parcels > 0 || letters > 0 || routeMinutes > 0){
            hist.count += 1;
            hist.parcels += parcels;
            hist.letters += letters;
            hist.routeMinutes += routeMinutes;
          }
        }catch(_){ /* ignore per-row errors */ }
      });
    }catch(_){ /* ignore */ }
    return rows;
  }

  function hasTag(row, tag){
    return !!(row && Array.isArray(row._tags) && row._tags.includes(tag));
  }

  function summarizeHolidayCatchups(rows){
    const stats = { count:0, addedMinutes:0, avgRouteRatio:null };
    const ratios = [];
    (rows||[]).forEach(row => {
      if (!hasTag(row, 'holiday_catchup')) return;
      stats.count++;
      const ctx = row?._holidayCatchup || {};
      if (ctx.routeMinutes!=null && ctx.baselineRouteMinutes!=null){
        const delta = Math.max(0, ctx.routeMinutes - ctx.baselineRouteMinutes);
        stats.addedMinutes += delta;
      }
      if (ctx.ratioRoute!=null && isFinite(ctx.ratioRoute)) ratios.push(ctx.ratioRoute);
    });
    if (ratios.length){
      const total = ratios.reduce((sum,val)=> sum + val, 0);
      stats.avgRouteRatio = total / ratios.length;
    }
    return stats;
  }

  function isHolidayDownweightEnabled(){
    try{ return localStorage.getItem(RESIDUAL_WEIGHT_PREF_KEY) === '1'; }catch(_){ return false; }
  }

  function setHolidayDownweightEnabled(on){
    try{ localStorage.setItem(RESIDUAL_WEIGHT_PREF_KEY, on ? '1' : '0'); }catch(_){ }
  }

  function getResidualWeighting(){
    const enabled = isHolidayDownweightEnabled();
    if (!enabled) return { enabled:false, fn:null };
    const fn = (row)=>{
      if (!row) return 1;
      if (!hasTag(row, 'holiday_catchup')) return 1;
      const hint = row._weightHints?.holidayCatchup?.recommended;
      if (Number.isFinite(hint) && hint > 0 && hint <= 1) return hint;
      return 0.65;
    };
    return { enabled:true, fn };
  }

  let aiSummary = null;
  function updateAiSummaryAvailability(){
    try{ aiSummary?.updateAvailability(); }catch(_){ /* noop */ }
  }

  const diagnosticsFeature = createDiagnostics({
    getFlags: () => FLAGS,
    filterRowsForView,
    rowsForModelScope,
    getResidualWeighting,
    setHolidayDownweightEnabled,
    isHolidayDownweightEnabled,
    loadDismissedResiduals: () => loadDismissedResiduals(parseDismissReasonInput),
    saveDismissedResiduals,
    parseDismissReasonInput,
    rebuildAll,
    updateAiSummaryAvailability,
    inferBoxholderLabel,
    hasTag,
    summarizeHolidayCatchups,
    getCurrentLetterWeight: () => CURRENT_LETTER_WEIGHT,
    setCurrentLetterWeight: (value) => {
      CURRENT_LETTER_WEIGHT = value;
      try{ localStorage.setItem('routeStats.letterWeight', String(CURRENT_LETTER_WEIGHT)); }catch(_){ }
    },
    combinedVolume,
    routeAdjustedMinutes,
    colorForDelta,
    onDismissedChange: saveDismissedResidualsNow,
    saveDismissedResidualWithTags: ({ iso, tags }) => saveDismissedResidualWithTags({
      iso,
      tags,
      loadDismissedResiduals: () => loadDismissedResiduals(parseDismissReasonInput),
      saveDismissedResiduals
    })
  });

  const {
    buildDiagnostics,
    buildDayCompare,
    buildVolumeLeaderboard,
    triggerTagDismissForIso,
    fitVolumeTimeModel,
    getResidualModel,
    getLatestDiagnosticsContext,
    resetDiagnosticsCache
  } = diagnosticsFeature;

  const chartsFeature = createCharts({
    getFlags: () => FLAGS,
    filterRowsForView,
    vacGlyph,
    routeAdjustedHours,
    boxholderAdjMinutes,
    getLastNonEmptyWeek,
    buildDayCompare
  });

  const {
    buildCharts,
    buildMonthlyGlance,
    buildMixViz,
    buildOfficeCompare,
    buildQuickFilter
  } = chartsFeature;

// Supabase
const sb = createSupabaseClient();
try{ window.__sbClient = sb; }catch(_){ }

const authReadyPromise = handleAuthCallback(sb);

  authReadyPromise.then(session=>{
    if (session?.user){
      CURRENT_USER_ID = session.user.id;
      dAuth.textContent = 'Session';
      ensureUserSettingsSync();
    }
  }).catch(()=>{});

  // === Handle auth callbacks (incl. password recovery links) ===
  (async () => {
    const isRecoveryLink = /type=recovery/i.test(window.location.hash);
    if (!isRecoveryLink) return;
    const session = await authReadyPromise;
    if (!session) return;
    try {
      const p1 = prompt('Enter a new password (6+ characters)');
      if (p1 && p1.length >= 6) {
        const { error: uerr } = await sb.auth.updateUser({ password: p1 });
        if (uerr) alert('Update failed: ' + uerr.message);
        else alert('Password updated. You can now sign in normally.');
      } else {
        alert('Password must be at least 6 characters.');
      }
    } catch (e) {
      console.warn('Auth callback error', e);
    }
  })();

  // Connectivity + session bootstrap
  (async ()=>{ try{ await fetch(SUPABASE_URL,{mode:'no-cors'}); dConn.textContent='Connected'; }catch{ dConn.textContent='Error'; }})();
  (async function ensureSession(){
    const { data:{ session } } = await sb.auth.getSession();
    const hasSession = !!session;
    if (!hasSession){
      dAuth.textContent = 'No session';
      return;
    }
    const { data:{ user } } = await sb.auth.getUser();
    dAuth.textContent = user? 'Session' : 'No session';
    if (user){
      CURRENT_USER_ID = user.id;
      ensureUserSettingsSync();
    }
  })();

  // Magic link
  const linkBtn=$('linkBtn'), linkDlg=$('linkDlg'), sendLink=$('sendLink'), email=$('email');
  linkBtn.addEventListener('click', ()=> linkDlg.showModal());
  sendLink.addEventListener('click', async (e)=>{
    e.preventDefault();
    const redirectTo = location.origin + location.pathname;
    const { error } = await sb.auth.signInWithOtp({ email: email.value, options:{ emailRedirectTo: redirectTo } });
    if (error) alert(error.message); else { alert('Check your email for the magic link.'); linkDlg.close(); }
  });
  $('signOut').addEventListener('click', ()=> sb.auth.signOut().then(()=>location.reload()));

  // === Email + Password auth ===
  const signInBtn = $('signInBtn');
  const pwDlg     = $('pwDlg');
  const loginEmail= $('loginEmail');
  const loginPass = $('loginPass');
  const doLogin   = $('doLogin');
  const doSignup  = $('doSignup');
  const authMsg   = $('authMsg');

  signInBtn?.addEventListener('click', ()=> {
    authMsg.textContent = '';
    loginEmail.value = loginEmail.value || '';
    loginPass.value = '';
    pwDlg.showModal();
  });

  doLogin?.addEventListener('click', async (e)=>{
    e.preventDefault();
    authMsg.textContent = 'Signing in…';
    const { error } = await sb.auth.signInWithPassword({
      email: (loginEmail.value||'').trim(),
      password: loginPass.value||''
    });
    if (error) {
      if (/Email not confirmed/i.test(error.message)) authMsg.textContent = 'Email not confirmed. Use reset link or check your inbox.';
      else if (/Invalid login credentials/i.test(error.message)) authMsg.textContent = 'Invalid email or password. Try Reset or Create Account.';
      else authMsg.textContent = 'Error: ' + error.message;
      return;
    }
    authMsg.textContent = 'Signed in!';
    pwDlg.close();
    const rows = await fetchEntries();
    allRows = rows;
    rebuildAll();
  });

  doSignup?.addEventListener('click', async ()=>{
    authMsg.textContent = 'Creating account…';
    const { error } = await sb.auth.signUp({
      email: (loginEmail.value||'').trim(),
      password: loginPass.value||''
    });
    authMsg.textContent = error
      ? ('Error: ' + error.message)
      : 'Account created. If email confirmation is on, check your inbox, then Sign In.';
  });

  // === Set password for the CURRENT logged-in user ===
  const setPwBtn = $('setPwBtn');
  const setPwDlg = $('setPwDlg');
  const newPass  = $('newPass');
  const newPass2 = $('newPass2');
  const setPwMsg = $('setPwMsg');
  const doSetPw  = $('doSetPw');

  setPwBtn?.addEventListener('click', ()=> {
    setPwMsg.textContent = '';
    newPass.value = '';
    newPass2.value = '';
    setPwDlg.showModal();
  });

  doSetPw?.addEventListener('click', async (e)=>{
    e.preventDefault();
    const p1 = newPass.value || '';
    const p2 = newPass2.value || '';
    if (p1.length < 6) { setPwMsg.textContent = 'Password must be at least 6 characters.'; return; }
    if (p1 !== p2)     { setPwMsg.textContent = 'Passwords do not match.'; return; }
    setPwMsg.textContent = 'Updating…';
    const { error } = await sb.auth.updateUser({ password: p1 });
    if (error) { setPwMsg.textContent = 'Error: ' + error.message; return; }
    setPwMsg.textContent = 'Password set! You can now sign in anywhere.';
    setTimeout(()=> setPwDlg.close(), 600);
  });

  // === Settings dialog (Feature Flags) ===
  const settingsDlg = document.getElementById('settingsDlg');
  const btnSettings = document.getElementById('btnSettings');
  const modelScopeSelect = document.getElementById('modelScope');
  const themeSelect = document.getElementById('themeSelect');
  const flagWeekdayTicks = document.getElementById('flagWeekdayTicks');
  const flagProgressivePills = document.getElementById('flagProgressivePills');
  const flagMonthlyGlance = document.getElementById('flagMonthlyGlance');
  const flagHolidayAdjust = document.getElementById('flagHolidayAdjust');
  const flagTrendPills = document.getElementById('flagTrendPills');
  const flagSameRangeTotals = document.getElementById('flagSameRangeTotals');
  const flagHeadlineDigest = document.getElementById('flagHeadlineDigest');
  const flagMixViz = document.getElementById('flagMixViz');
  const flagInsightStrip = document.getElementById('flagInsightStrip');
  const flagBaselineCompare = document.getElementById('flagBaselineCompare');
  const flagQuickEntry = document.getElementById('flagQuickEntry');
  const flagSmartSummary = document.getElementById('flagSmartSummary');
  const flagDayCompare = document.getElementById('flagDayCompare');
  const flagUspsEval = document.getElementById('flagUspsEval');
  const flagSleepDrink = document.getElementById('flagSleepDrink');
  const settingsEmaRate = document.getElementById('settingsEmaRate');
  if (themeSelect){
    themeSelect.value = CURRENT_THEME;
  }
  // USPS Eval inputs
  const evalRouteId = document.getElementById('evalRouteId');
  const evalCode    = document.getElementById('evalCode');
  const evalBoxesIn = document.getElementById('evalBoxesIn');
  const evalStopsIn = document.getElementById('evalStopsIn');
  const evalHoursIn = document.getElementById('evalHoursIn');
  const evalOfficeHoursIn = document.getElementById('evalOfficeHoursIn');
  const evalSalaryIn = document.getElementById('evalSalaryIn');
  const evalWorkDaysYearIn = document.getElementById('evalWorkDaysYearIn');
  const evalProfileSelect = document.getElementById('evalProfileSelect');
  const evalProfileAddBtn = document.getElementById('evalProfileAdd');
  const evalProfileDeleteBtn = document.getElementById('evalProfileDelete');
  const evalProfileLabelInput = document.getElementById('evalProfileLabel');
  const evalEffectiveFromInput = document.getElementById('evalEffectiveFrom');
  const evalEffectiveToInput = document.getElementById('evalEffectiveTo');
  // Vacation mode inputs
  const vacFrom    = document.getElementById('vacFrom');
  const vacTo      = document.getElementById('vacTo');
  const vacAdd     = document.getElementById('vacAdd');
  const vacRangesEl= document.getElementById('vacRanges');
  const peakFrom = document.getElementById('peakFrom');
  const peakTo = document.getElementById('peakTo');
  const peakExclude = document.getElementById('peakExclude');
  const peakClear = document.getElementById('peakClear');
  const saveSettings = document.getElementById('saveSettings');
const settingsOpenAiKey = document.getElementById('settingsOpenAiKey');
const clearOpenAiKeyBtn = document.getElementById('clearOpenAiKey');

const aiSummaryCard = document.getElementById('aiSummaryCard');
const aiSummaryBtn = document.getElementById('generateAiSummary');
const toggleAiSummaryBtn = document.getElementById('toggleAiSummary');
const aiSummaryHint = document.getElementById('aiSummaryHint');
const aiSummaryStatus = document.getElementById('aiSummaryStatus');
const aiSummaryOutput = document.getElementById('aiSummaryOutput');
const aiSummaryContent = document.getElementById('aiSummaryContent');
const tokenUsageCard = document.getElementById('tokenUsageCard');
const tokenTodayEl = document.getElementById('token-today');
const tokenWeekEl = document.getElementById('token-week');
const tokenMonthEl = document.getElementById('token-month');
const tokenLimitEl = document.getElementById('token-limit');
const tokenBarFill = document.getElementById('token-bar-fill');
const tokenBarNote = document.getElementById('token-bar-note');
const tokenTodayInput = document.getElementById('tokenUsageToday');
const tokenWeekInput = document.getElementById('tokenUsageWeek');
const tokenMonthInput = document.getElementById('tokenUsageMonth');
const tokenLimitInput = document.getElementById('tokenUsageLimit');
const aiPromptTextarea = document.getElementById('aiSummaryBasePrompt');
const evalCompareCard = document.getElementById('evalCompareCard');
const evalWindowPrimary = document.getElementById('evalWindowPrimary');
const evalWindowRecent14 = document.getElementById('evalWindowRecent14');
const evalCompareToggle = document.getElementById('evalCompareToggle');
const evalCompareControls = document.getElementById('evalCompareControls');
const evalWindowCompare = document.getElementById('evalWindowCompare');
const evalCompareClose = document.getElementById('evalCompareClose');
const evalCompareSummary = document.getElementById('evalCompareSummary');
const evalSingleDashboard = document.getElementById('evalSingleDashboard');
const evalPrimaryDelta = document.getElementById('evalPrimaryDelta');
const evalPrimaryMeta = document.getElementById('evalPrimaryMeta');
const evalSingleGrid = document.getElementById('evalSingleGrid');
const evalCompareDashboard = document.getElementById('evalCompareDashboard');
const evalComparePrimaryDelta = document.getElementById('evalComparePrimaryDelta');
const evalComparePrimaryMeta = document.getElementById('evalComparePrimaryMeta');
const evalPaneA = document.getElementById('evalPaneA');
const evalPaneB = document.getElementById('evalPaneB');
const evalPaneDelta = document.getElementById('evalPaneDelta');
const evalCompareNarrative = document.getElementById('evalCompareNarrative');
const evalTrendList = document.getElementById('evalTrendList');
const yearlySummaryCard = document.getElementById('yearlySummaryCard');
const yearlySummaryYear = document.getElementById('yearlySummaryYear');
const yearlySummaryIncludePeak = document.getElementById('yearlySummaryIncludePeak');
const yearlySummaryStats = document.getElementById('yearlySummaryStats');
const parserCard = document.getElementById('parserCard');
const parserGranularity = document.getElementById('parserGranularity');
const parserCount = document.getElementById('parserCount');
const parserView = document.getElementById('parserView');
const parserIncludePeak = document.getElementById('parserIncludePeak');
const parserShowParcels = document.getElementById('parserShowParcels');
const parserShowLetters = document.getElementById('parserShowLetters');
const parserShowHours = document.getElementById('parserShowHours');
const parserShowEfficiency = document.getElementById('parserShowEfficiency');
const parserNote = document.getElementById('parserNote');
const parserChartCanvas = document.getElementById('parserChart');
const sleepDrinkCard = document.getElementById('sleepDrinkCard');
const sleepDrinkNote = document.getElementById('sleepDrinkNote');
const drinkWeekBadge = document.getElementById('drinkWeekBadge');
const drinkWeekMeta = document.getElementById('drinkWeekMeta');
const sleepWeekBadge = document.getElementById('sleepWeekBadge');
const sleepWeekMeta = document.getElementById('sleepWeekMeta');
const sleepRecentBadge = document.getElementById('sleepRecentBadge');
const sleepRecentMeta = document.getElementById('sleepRecentMeta');
const sleepTrendCanvas = document.getElementById('sleepTrendChart');
const sleepWeekdayCanvas = document.getElementById('sleepWeekdayChart');
const drinkWeekdayCanvas = document.getElementById('drinkWeekdayChart');
let CURRENT_USER_ID = null;
(async () => {
  try{
    const { data } = await sb.auth.getUser();
    CURRENT_USER_ID = data?.user?.id || null;
  }catch(_){ CURRENT_USER_ID = null; }
})();

aiSummary = createAiSummary({
  elements: {
    card: aiSummaryCard,
    button: aiSummaryBtn,
    toggleButton: toggleAiSummaryBtn,
    hint: aiSummaryHint,
    status: aiSummaryStatus,
    output: aiSummaryOutput,
    content: aiSummaryContent,
    tokenUsageCard,
    tokenTodayEl,
    tokenWeekEl,
    tokenMonthEl,
    tokenLimitEl,
    tokenBarFill,
    tokenBarNote,
    tokenTodayInput,
    tokenWeekInput,
    tokenMonthInput,
    tokenLimitInput
  },
  supabaseClient: sb,
  getCurrentUserId: () => CURRENT_USER_ID,
  getDiagnosticsContext: getLatestDiagnosticsContext,
  defaultPrompt: DEFAULT_AI_BASE_PROMPT,
  onTokenUsageChange: scheduleUserSettingsSave
});

  btnSettings?.addEventListener('click', ()=>{
    // populate from FLAGS
    flagWeekdayTicks.checked = !!FLAGS.weekdayTicks;
    flagProgressivePills.checked = !!FLAGS.progressivePills;
    if (modelScopeSelect) modelScopeSelect.value = getModelScope();
    if (flagMonthlyGlance) flagMonthlyGlance.checked = !!FLAGS.monthlyGlance;
    if (flagHolidayAdjust) flagHolidayAdjust.checked = !!FLAGS.holidayAdjustments;
    if (flagTrendPills) flagTrendPills.checked = !!FLAGS.trendPills;
    if (flagSameRangeTotals) flagSameRangeTotals.checked = !!FLAGS.sameRangeTotals;
    if (flagHeadlineDigest) flagHeadlineDigest.checked = !!FLAGS.headlineDigest;
    if (flagMixViz) flagMixViz.checked = !!FLAGS.mixViz;
    if (flagInsightStrip) flagInsightStrip.checked = !!FLAGS.insightStrip;
    if (flagBaselineCompare) flagBaselineCompare.checked = !!FLAGS.baselineCompare;
    if (flagQuickEntry) flagQuickEntry.checked = !!FLAGS.quickEntry;
    if (flagSmartSummary) flagSmartSummary.checked = !!FLAGS.smartSummary;
    if (flagDayCompare) flagDayCompare.checked = !!FLAGS.dayCompare;
    if (flagUspsEval) flagUspsEval.checked = !!FLAGS.uspsEval;
    if (flagSleepDrink) flagSleepDrink.checked = !!FLAGS.sleepDrink;
    if (themeSelect) themeSelect.value = CURRENT_THEME;
    // populate USPS eval fields
    try{
      populateEvalProfileSelectUI(USPS_EVAL?.profileId);
    }catch(_){ }
    // populate Vacation Mode
    try{
      const v = VACATION || loadVacation();
      const last = (v.ranges||[])[(v.ranges||[]).length-1];
      if (vacFrom) vacFrom.value = last?.from || '';
      if (vacTo)   vacTo.value   = last?.to   || '';
    }catch(_){ }
    try{
      const p = PEAK_SEASON || loadPeakSeason();
      if (peakFrom) peakFrom.value = p?.from || '';
      if (peakTo) peakTo.value = p?.to || '';
      if (peakExclude) peakExclude.checked = !!p?.excludeFromModel;
    }catch(_){ }
    try{
      if (settingsEmaRate){
        const stored = localStorage.getItem(SECOND_TRIP_EMA_KEY);
        settingsEmaRate.value = stored != null ? stored : (secondTripEmaInput?.value || '');
      }
    }catch(_){ }
    if (settingsOpenAiKey){
      settingsOpenAiKey.value = getOpenAiKey() || '';
    }
    if (aiPromptTextarea){
      aiPromptTextarea.value = getAiBasePrompt(DEFAULT_AI_BASE_PROMPT);
      aiPromptTextarea.placeholder = DEFAULT_AI_BASE_PROMPT;
    }
    aiSummary.populateTokenInputs(loadTokenUsage());
    renderVacationRanges();
    settingsDlg.showModal();
  });

  peakClear?.addEventListener('click', ()=>{
    if (peakFrom) peakFrom.value = '';
    if (peakTo) peakTo.value = '';
    if (peakExclude) peakExclude.checked = false;
    PEAK_SEASON = { from: '', to: '', excludeFromModel: false };
    savePeakSeason(PEAK_SEASON);
    updateModelScopeBadge();
  });

  evalProfileSelect?.addEventListener('change', ()=>{
    const nextId = evalProfileSelect.value;
    applyEvalProfileToInputs(nextId);
    if (evalProfileDeleteBtn){
      evalProfileDeleteBtn.disabled = (EVAL_PROFILES?.length || 0) <= 1;
    }
  });

  evalProfileAddBtn?.addEventListener('click', ()=>{
    try{
      const base = getEvalProfileById(evalProfileSelect?.value) || USPS_EVAL || {};
      const newProfile = createEvalProfile({
        label: `Evaluation ${(EVAL_PROFILES?.length || 0) + 1}`,
        routeId: base.routeId || 'R1',
        evalCode: base.evalCode || '',
        boxes: base.boxes ?? null,
        stops: base.stops ?? null,
        hoursPerDay: base.hoursPerDay ?? null,
        officeHoursPerDay: base.officeHoursPerDay ?? null,
        annualSalary: base.annualSalary ?? null,
        evalDaysPerYear: base.evalDaysPerYear ?? null,
        effectiveFrom: null,
        effectiveTo: null
      });
      saveEval(newProfile);
      syncEvalGlobals();
      populateEvalProfileSelectUI(newProfile.profileId);
      applyEvalProfileToInputs(newProfile.profileId);
      buildEvalCompare(allRows || []);
      scheduleUserSettingsSave();
    }catch(_){ }
  });

  evalProfileDeleteBtn?.addEventListener('click', ()=>{
    const id = evalProfileSelect?.value;
    if (!id) return;
    if ((EVAL_PROFILES?.length || 0) <= 1){
      alert('At least one evaluation profile is required.');
      return;
    }
    if (!confirm('Delete this evaluation profile? You can recreate it later if needed.')) return;
    deleteEvalProfile(id);
    syncEvalGlobals();
    const fallbackId = USPS_EVAL?.profileId || (EVAL_PROFILES && EVAL_PROFILES[0]?.profileId) || null;
    populateEvalProfileSelectUI(fallbackId);
    applyEvalProfileToInputs(fallbackId);
    buildEvalCompare(allRows || []);
    scheduleUserSettingsSave();
  });

  saveSettings?.addEventListener('click', (e)=>{
    e.preventDefault();
    if (modelScopeSelect) setModelScope(modelScopeSelect.value);
    updateModelScopeBadge();
    FLAGS.weekdayTicks = !!flagWeekdayTicks.checked;
    FLAGS.progressivePills = !!flagProgressivePills.checked;
    if (flagMonthlyGlance) FLAGS.monthlyGlance = !!flagMonthlyGlance.checked;
    if (flagHolidayAdjust) FLAGS.holidayAdjustments = !!flagHolidayAdjust.checked;
    if (flagTrendPills) FLAGS.trendPills = !!flagTrendPills.checked;
    if (flagSameRangeTotals) FLAGS.sameRangeTotals = !!flagSameRangeTotals.checked;
    if (flagHeadlineDigest) FLAGS.headlineDigest = !!flagHeadlineDigest.checked;
    if (flagMixViz) FLAGS.mixViz = !!flagMixViz.checked;
    if (flagInsightStrip) FLAGS.insightStrip = !!flagInsightStrip.checked;
    if (flagBaselineCompare) FLAGS.baselineCompare = !!flagBaselineCompare.checked;
    if (flagQuickEntry) FLAGS.quickEntry = !!flagQuickEntry.checked;
    if (flagSmartSummary) FLAGS.smartSummary = !!flagSmartSummary.checked;
    if (flagDayCompare) FLAGS.dayCompare = !!flagDayCompare.checked;
    if (flagUspsEval) FLAGS.uspsEval = !!flagUspsEval.checked;
    if (flagSleepDrink) FLAGS.sleepDrink = !!flagSleepDrink.checked;
    // read USPS eval fields
    try{
      const selectedId = evalProfileSelect?.value || USPS_EVAL?.profileId || null;
      const updated = collectEvalFormValues(selectedId);
      saveEval(updated);
      syncEvalGlobals();
      USPS_EVAL = getEvalProfileById(updated.profileId) || updated;
      populateEvalProfileSelectUI(USPS_EVAL?.profileId);
      if (!evalCompareState.activeId || evalCompareState.activeId === selectedId){
        evalCompareState.activeId = USPS_EVAL?.profileId || selectedId || evalCompareState.activeId;
      }
    }catch(_){ }
    // read Vacation Mode
    try{
      const f = vacFrom?.value;
      const t = vacTo?.value;
      if (f && t) addVacationRange(f, t);
      if (vacFrom) vacFrom.value = '';
      if (vacTo)   vacTo.value   = '';
    }catch(_){ }
    try{
      const from = peakFrom?.value || '';
      const to = peakTo?.value || '';
      const exclude = !!peakExclude?.checked;
      PEAK_SEASON = { from, to, excludeFromModel: exclude };
      savePeakSeason(PEAK_SEASON);
      updateModelScopeBadge();
    }catch(_){ }
    try{
      if (settingsEmaRate){
        const val = settingsEmaRate.value;
        if (val !== ''){
          const parsed = parseFloat(val);
          if (isFinite(parsed) && parsed >= 0){
            localStorage.setItem(SECOND_TRIP_EMA_KEY, String(parsed));
            if (secondTripEmaInput){ secondTripEmaInput.value = parsed; }
            try{ updateSecondTripSummary(); }catch(_){ }
          }
        }
        updateSecondTripSummary();
      }
    }catch(_){ }
    try{
      if (settingsOpenAiKey){
        const val = settingsOpenAiKey.value || '';
        setOpenAiKey(val);
      }
    }catch(_){ }
    try{
      if (aiPromptTextarea){
        setAiBasePrompt(aiPromptTextarea.value || '');
      }
    }catch(_){ }
    if (themeSelect){
      const chosenTheme = normalizeTheme(themeSelect.value);
      if (chosenTheme !== CURRENT_THEME){
        applyThemePreference(chosenTheme);
      }
      persistThemePreference(chosenTheme);
    }
    try{ aiSummary.readTokenInputs(); }catch(_){ }
    saveFlags(FLAGS);
    settingsDlg.close();
    renderVacationRanges();
    rebuildAll();
    renderUspsEvalTag();
    scheduleUserSettingsSave();

    applyTrendPillsVisibility();
    applyRecentEntriesAutoCollapse();
    aiSummary.updateAvailability();
    aiSummary.renderLastSummary();
  });

  evalWindowPrimary?.addEventListener('change', ()=>{
    const next = evalWindowPrimary.value;
    if (next) evalCompareState.activeId = next;
    const activeProfile = getEvalProfileById(evalCompareState.activeId);
    const priorProfiles = getPriorEvalProfiles(activeProfile);
    if (!priorProfiles.find(p => p.profileId === evalCompareState.compareId)){
      const previous = getPreviousEvalProfile(evalCompareState.activeId);
      evalCompareState.compareId = previous?.profileId || priorProfiles[priorProfiles.length - 1]?.profileId || null;
    }
    buildEvalCompare(allRows || []);
  });

  evalWindowRecent14?.addEventListener('change', ()=>{
    evalCompareState.last14 = !!evalWindowRecent14.checked;
    buildEvalCompare(allRows || []);
  });

  evalCompareToggle?.addEventListener('click', ()=>{
    const activeProfile = getEvalProfileById(evalCompareState.activeId);
    const priorProfiles = getPriorEvalProfiles(activeProfile);
    evalCompareState.compareEnabled = priorProfiles.length > 0;
    if (!evalCompareState.compareId || !priorProfiles.find(p => p.profileId === evalCompareState.compareId)){
      const previous = getPreviousEvalProfile(evalCompareState.activeId);
      evalCompareState.compareId = previous?.profileId || priorProfiles[priorProfiles.length - 1]?.profileId || null;
    }
    buildEvalCompare(allRows || []);
  });

  evalCompareClose?.addEventListener('click', ()=>{
    evalCompareState.compareEnabled = false;
    buildEvalCompare(allRows || []);
  });

  evalWindowCompare?.addEventListener('change', ()=>{
    if (evalWindowCompare.value) evalCompareState.compareId = evalWindowCompare.value;
    evalCompareState.compareEnabled = true;
    buildEvalCompare(allRows || []);
  });

  clearOpenAiKeyBtn?.addEventListener('click', ()=>{
    if (settingsOpenAiKey) settingsOpenAiKey.value = '';
    setOpenAiKey('');
    aiSummary.updateAvailability();
    if (aiSummaryStatus) aiSummaryStatus.textContent = 'OpenAI key cleared.';
  });

  aiSummaryBtn?.addEventListener('click', aiSummary.generateSummary);
  toggleAiSummaryBtn?.addEventListener('click', ()=>{
    aiSummary.toggleCollapsed();
  });
  aiSummary.updateAvailability();
  aiSummary.renderLastSummary();
  const initialTokenUsage = loadTokenUsage();
  aiSummary.updateTokenUsageCard(initialTokenUsage);
  aiSummary.populateTokenInputs(initialTokenUsage);

  vacAdd?.addEventListener('click', ()=>{
    try{
      const f = vacFrom?.value;
      const t = vacTo?.value;
      if (f && t){
        addVacationRange(f, t);
        if (vacFrom) vacFrom.value = '';
        if (vacTo)   vacTo.value   = '';
        renderVacationRanges();
        rebuildAll();
      }
    }catch(_){ }
  });

  vacRangesEl?.addEventListener('click', (event)=>{
    const target = event.target;
    if (!target || !target.matches('button.vac-remove[data-index]')) return;
    const idx = parseInt(target.getAttribute('data-index') || '', 10);
    if (!Number.isNaN(idx)){
      removeVacationRange(idx);
      renderVacationRanges();
      rebuildAll();
    }
  });

  // Force Refresh: update SW, clear caches, reload
  document.getElementById('forceRefreshBtn')?.addEventListener('click', async (e)=>{
    e.preventDefault();
    try{
      try{ const keys = await caches.keys(); await Promise.all(keys.map(k => caches.delete(k))); }catch(_){ }
      if ('serviceWorker' in navigator){
        const reg = await navigator.serviceWorker.getRegistration();
        try{ await reg?.update(); }catch(_){ }
        try{ reg?.waiting?.postMessage({ type:'SKIP_WAITING' }); }catch(_){ }
      }
    } finally {
      setTimeout(()=> location.reload(), 200);
    }
  });

  function applyTrendPillsVisibility(){
    const ids = ['tileAdvHours','tileAdvParcels','tileAdvLetters'];
    const show = !!(FLAGS && FLAGS.trendPills);
    ids.forEach(id=>{ const el = document.getElementById(id); if (el) el.style.display = show ? '' : 'none'; });
    const row = document.getElementById('trendPillsRow');
    if (row) row.style.display = show ? 'grid' : 'none';
  }

  // Always collapse Recent Entries by default; header click toggles open/close (independent of Collapsed UI flag)
  function applyRecentEntriesAutoCollapse(){
    try{
      const sec = document.getElementById('recentEntriesCard'); if (!sec) return;
      const headerEl = sec.firstElementChild; if (!headerEl) return;
      const KEY = 'routeStats.collapse.recentEntriesCard';
      const collapseBody = sec.querySelector(':scope > .__collapseBody');
      if (collapseBody) return;
      // Lightweight independent collapse for Recent Entries
      let body = sec.querySelector(':scope > .__rcBody');
      if (!body){
        body = document.createElement('div');
        body.className = '__rcBody';
        const toMove=[]; for(let i=1;i<sec.children.length;i++){ toMove.push(sec.children[i]); }
        toMove.forEach(ch=> body.appendChild(ch));
        sec.appendChild(body);
      }
      function setCollapsed(c){ body.style.display = c ? 'none' : ''; try{ localStorage.setItem(KEY, c?'1':'0'); }catch(_){ } }
      const saved = localStorage.getItem(KEY);
      const initial = (saved==null) ? true : (saved==='1');
      setCollapsed(initial);
      const toggle = ()=> setCollapsed(body.style.display!=='none'? true : false);
      headerEl.style.cursor='pointer';
      headerEl.addEventListener('click', (e)=>{ if (e.target.closest('button,a,input,select,textarea')) return; toggle(); });
      headerEl.addEventListener('keydown', (e)=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); toggle(); } });
    }catch(_){ /* ignore */ }
  }

  sb.auth.onAuthStateChange((_evt, session) => {
    const authed = !!session;
    CURRENT_USER_ID = authed ? session?.user?.id || null : null;
    const signOutBtn = $('signOut');
    if (signOutBtn) signOutBtn.style.display = authed ? 'inline-block' : 'none';
    dAuth.textContent = authed ? 'Session' : 'No session';
    if (authed){
      aiSummary.renderLastSummary();
      ensureUserSettingsSync();
    } else {
      userSettingsSynced = false;
      pendingSettingsPayload = null;
      if (settingsSaveTimer){
        clearTimeout(settingsSaveTimer);
        settingsSaveTimer = null;
      }
    }
  });

  sb.auth.getSession().then(({ data })=>{
    const session = data?.session || null;
    CURRENT_USER_ID = session?.user?.id || null;
    if (CURRENT_USER_ID){
      aiSummary.renderLastSummary();
      ensureUserSettingsSync();
    } else {
      userSettingsSynced = false;
    }
  }).catch(()=>{});

  // ====== APP LOGIC (unchanged beyond tiny UX tweaks) ======

  function routeEndTime(){ return ($('returnTime').value || $('end').value || ''); }

const date=$('date'), route=$('route'), start=$('start'), end=$('end'), departTime=$('departTime'), returnTime=$('returnTime');
const parcels=$('parcels'), misdeliveryInput=$('misdeliveryCount'), parcelHelperInput=$('parcelHelper'), flatsMinutesInput=$('flatsMinutes'), letters=$('letters'), miles=$('miles'), mood=$('mood'), notes=$('notes');
const sleepInput=$('sleepHours'), drinkInput=$('drinkFlag');
const secondTripMilesInput=$('secondTripMiles'), secondTripTimeInput=$('secondTripTime'), secondTripEmaInput=$('secondTripEma');
const breakMinutesInput=$('breakMinutes');
const secondTripPaidEl=$('secondTripPaid'), secondTripActualEl=$('secondTripActual'), secondTripReimburseEl=$('secondTripReimburse'), secondTripEmaRateEl=$('secondTripEmaRate');

function readStoredEma(){
  try{
    const saved = parseFloat(localStorage.getItem(SECOND_TRIP_EMA_KEY));
    if (isFinite(saved) && saved >= 0) return saved;
  }catch(_){ }
  return 0.98;
}

try{
  if (secondTripEmaInput){
    secondTripEmaInput.value = readStoredEma();
  }
}catch(_){ }
setSecondTripInputs(null);
if (breakMinutesInput) breakMinutesInput.value = '0';
if (parcelHelperInput) parcelHelperInput.value = '0';
if (misdeliveryInput) misdeliveryInput.value = '0';
if (flatsMinutesInput) flatsMinutesInput.value = '';
  const weather=$('weather'), temp=$('temp'), boxholders=$('boxholders'), dpsSaturation=$('dpsSaturation'), holiday=$('holiday');
  const offDay=$('offDay');
  const officeH=$('officeH'), routeH=$('routeH'), totalH=$('totalH');
  const expEnd=$('expEnd'), expMeta=$('expMeta');
  const routeExpectedEl=$('routeExpected'), routeExpectedMeta=$('routeExpectedMeta');
  const routeExpectedInfoBtn=$('routeExpectedInfoBtn'), routeExpectedInfo=$('routeExpectedInfo');
  const routeHitMissEl=$('routeHitMiss'), routeHitMissMeta=$('routeHitMissMeta');
  const routeHitMissTile=routeHitMissEl?.closest('.stat') || null;
  const badgeVolume=$('badgeVolume'), badgeRouteEff=$('badgeRouteEff'), badgeOverall=$('badgeOverall');
  const dConnEl=$('dConn'), dAuthEl=$('dAuth'), dWriteEl=$('dWrite');

  badgeVolume.title   = 'Volume = parcels + w×letters (learned from data, rank vs recent, 0–10)';
  badgeRouteEff.title = 'Route Efficiency = today’s street hours vs typical for this weekday (0–10)';
  if (routeExpectedInfoBtn && routeExpectedInfo){
    routeExpectedInfoBtn.onclick = () => {
      const isOpen = routeExpectedInfo.style.display !== 'none';
      routeExpectedInfo.style.display = isOpen ? 'none' : 'block';
      routeExpectedInfoBtn.setAttribute('aria-expanded', String(!isOpen));
    };
  }
  badgeOverall.title  = 'Overall = total hours vs expected (weekday avg)';

  date.value = todayStr();
  route.value = 'R1';

  function computeBreakdown(){
    const trip = getSecondTripInputs();
    const extraHours = trip.actualMinutes ? (trip.actualMinutes / 60) : 0;
    const extraPaidMinutes = trip.miles ? (trip.miles * 2) : 0;
    const breakMinutesVal = parseFloat(breakMinutesInput?.value || '0');
    const breakHours = (Number.isFinite(breakMinutesVal) && breakMinutesVal > 0) ? (breakMinutesVal / 60) : 0;
    if (offDay.checked){
      officeH.textContent='0.00';
      routeH.textContent='0.00';
      totalH.textContent='0.00';
      return 0;
    }
    const d=date.value; const s=start.value||'08:30';
    const off=diffHours(d, s, departTime.value);
    let rte  = diffHours(d, departTime.value, routeEndTime());
    if (rte==null && routeEndTime()){
      const span = diffHours(d, s, routeEndTime());
      if (span!=null && off!=null) rte = Math.max(0, +(span - off).toFixed(2));
    }
    const officeDisplay = (off!=null? off : 0) + extraHours;
    const routeDisplay = rte!=null ? Math.max(0, rte - breakHours) : null;
    const tot = Math.max(0, (off??0) + (rte??0) + extraHours - breakHours);
    officeH.textContent = (off!=null || extraHours) ? officeDisplay.toFixed(2) : '—';
    routeH.textContent  = routeDisplay!=null? routeDisplay.toFixed(2) : '—';
    totalH.textContent  = (off!=null||rte!=null||extraHours||breakHours) ? tot.toFixed(2) : '—';
    const diag=$('diag');
    if (diag){
      const extraTxt = extraHours ? ` · <b>Extra:</b> ${trip.actualMinutes.toFixed(0)}m (${extraPaidMinutes.toFixed(0)}m paid)` : '';
      const breakTxt = breakHours ? ` · <b>Break:</b> ${breakMinutesVal.toFixed(0)}m` : '';
      diag.innerHTML = `ROUTE STATS · Supabase: <b id="dConn">${dConn.textContent}</b> · Auth: <b id="dAuth">${dAuth.textContent}</b> · Write: <b id="dWrite">${dWrite.textContent}</b> · <b>Off:</b> ${off ?? '—'}h · <b>Route:</b> ${rte ?? '—'}h · <b>Total:</b> ${tot.toFixed(2)}h${extraTxt}`;
      if (breakTxt) diag.innerHTML += breakTxt;
    }
    return tot;
  }

  // Boxholder adjustment helpers (does not change stored times; used for efficiency metrics only)
  function parseBoxholdersValue(v){
    if (v == null || v === '') return 0;
    const raw = String(v).trim().toLowerCase();
    if (!raw) return 0;
    if (/none/.test(raw)) return 0;
    if (/light/.test(raw)) return 1;
    if (/medium/.test(raw)) return 2;
    if (/heavy/.test(raw)) return 3;
    const normalized = raw.replace(/×/g,'x').replace(/\s+/g,'');
    if (/^(x?1|1x)$/.test(normalized)) return 1;
    if (/^(x?2|2x)$/.test(normalized)) return 2;
    if (/^(x?3|3x)$/.test(normalized)) return 3;
    const asNum = Number(raw);
    if (Number.isFinite(asNum) && asNum > 0){
      const rounded = Math.round(asNum);
      if (rounded >= 1 && rounded <= 3) return rounded;
    }
    return 0;
  }
  function boxholderAdjMinutes(valOrRow){
    const v = (valOrRow && typeof valOrRow==='object') ? valOrRow.boxholders : valOrRow;
    const n = parseBoxholdersValue(v);
    // Defaults: x1=+30min, x2=+45min (second adds +15), x3=+60min
    return n===1?30 : n===2?45 : n>=3?60 : 0;
  }
  // Consistent: route_minutes are stored in HOURS; adjust by subtracting boxholder minutes converted to hours
  function routeAdjustedHours(row){
    const adjBox = boxholderAdjMinutes(row);
    const adjBreak = parseBreakMinutesFromRow(row);
    return adjustedRouteHoursFromRow(row, adjBox + adjBreak);
  }

  function formatBoxholderLabel(val){
    if (val == null || val === '') return '—';
    const parsed = parseBoxholdersValue(val);
    if (parsed > 0) return `${parsed}x`;
    const raw = String(val).trim().toLowerCase();
    if (/light/.test(raw)) return '1x';
    if (/medium/.test(raw)) return '2x';
    if (/heavy/.test(raw)) return '3x';
    return raw ? raw : '—';
  }

  function inferBoxholderLabel(row){
    if (!row) return '—';
    const direct = formatBoxholderLabel(row.boxholders);
    if (direct !== '—') return direct;
    const weatherStr = row.weather_json ? String(row.weather_json) : '';
    if (weatherStr){
      const weatherMatch = weatherStr.match(/Box:\s*([^·]+)/i);
      if (weatherMatch){
        const normalizedWeather = formatBoxholderLabel(weatherMatch[1].trim());
        if (normalizedWeather !== '—') return normalizedWeather;
      }
    }
    const textSources = [row.reason, row.notes, weatherStr]
      .filter(Boolean)
      .map(v=> String(v).toLowerCase());
    if (!textSources.length) return '—';
    const combined = textSources.join(' ');
    if (!/box/.test(combined)) return '—';
    const match = combined.match(/box(?:holder)?[^a-z0-9]*(light|medium|heavy|x\s*\d|\d\s*x|\d+x)/i);
    if (!match) return '—';
    const token = match[1] ? match[1] : match[0];
    return formatBoxholderLabel(token.replace(/\s+/g,''));
  }

  function roundVal(val, decimals=2){
    const n = Number(val);
    if (!Number.isFinite(n)) return null;
    const factor = Math.pow(10, decimals);
    return Math.round(n * factor) / factor;
  }

  function safeNumber(val){
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
  }

  // === Learned letter weight (OLS) ===
  let CURRENT_LETTER_WEIGHT = 0.33; // default; updated from data

  function __sum(arr, fn){ let s=0; for (const x of arr) s += +fn(x) || 0; return s; }
  function routeAdjustedMinutes(row){
    const adjBox = boxholderAdjMinutes(row);
    const adjBreak = parseBreakMinutesFromRow(row);
    return adjustedRouteMinutesFromRow(row, adjBox + adjBreak);
  }
  function computeLetterWeight(sampleRows){
    const model = fitSharedVolumeTimeModel(sampleRows, {
      minutesForRow: routeAdjustedMinutes
    });
    return learnedLetterWeightFromModel(model);
  }
  function updateCurrentLetterWeight(allRows){
    try{
      const worked = (allRows||[]).filter(r=> r && r.status !== 'off' && ((+r.parcels||0)+(+r.letters||0) > 0))
                                   .sort((a,b)=> a.work_date < b.work_date ? -1 : 1);
      const scoped = rowsForModelScope(worked);
      const w = computeLetterWeight(scoped);
      if (w!=null) CURRENT_LETTER_WEIGHT = +(0.7*CURRENT_LETTER_WEIGHT + 0.3*w).toFixed(4);
      try{ localStorage.setItem('routeStats.letterWeight', String(CURRENT_LETTER_WEIGHT)); }catch(_){ }
    }catch(_){ /* keep default */ }
  }
  (function loadSavedLetterWeight(){
    try{ const v = parseFloat(localStorage.getItem('routeStats.letterWeight')); if (isFinite(v) && v>0) CURRENT_LETTER_WEIGHT = v; }catch(_){ }
  })();

  function combinedVolume(p, l, w){
    const W = (w==null) ? CURRENT_LETTER_WEIGHT : w; return safeNumber(p) + W * safeNumber(l);
  }

  function computeVolume(parcels, letters){
    // All volume uses the current learned weight
    return combinedVolume(parcels, letters);
  }

  function extractReasonTag(weatherStr){
    if (!weatherStr) return null;
    const match = /Reason:\s*([^·]+)/i.exec(String(weatherStr));
    return match ? match[1].trim() : null;
  }

  function colorForDelta(pct){
    if (pct == null) return { fg:'var(--muted)', bg:'transparent', bc:'var(--border)' };
    if (!FLAGS || !FLAGS.progressivePills) {
      return { fg: pct >= 0 ? 'var(--good)' : 'var(--bad)', bg:'transparent', bc:'transparent' };
    }
    const clamp = Math.max(-60, Math.min(60, pct));
    const t = Math.abs(clamp)/60;
    const green = ['#A8E6A3','#4CAF50','#087F23'];
    const red   = ['#F7A6A6','#F44336','#B71C1C'];
    const step = (t < 0.17) ? 0 : (t < 0.42 ? 1 : 2);
    const fg = clamp >= 0 ? green[step] : red[step];
    return { fg, bg:'transparent', bc:'transparent' };
  }

  const {
    getLetterWeightForSummary,
    buildInsightStrip,
    buildSmartSummary,
    buildTrendingFactors,
    buildHeavinessToday,
    buildWeekHeaviness,
    buildHeadlineDigest
  } = createSummariesFeature({
    getFlags: () => FLAGS,
    filterRowsForView,
    routeAdjustedHours,
    computeLetterWeight,
    getCurrentLetterWeight: () => CURRENT_LETTER_WEIGHT,
    colorForDelta,
    buildPredictionRecord,
    getResidualModel,
    combinedVolume,
    loadDismissedResiduals: () => loadDismissedResiduals(parseDismissReasonInput),
    revealMilestoneBadge
  });

  // === Diagnostics model & outliers ===
  function setNow(el){ el.value=hhmmNow(); computeBreakdown(); }
  $('btnStartNow').addEventListener('click',()=>{ if(!start.value) setNow(start); });
  $('btnStreetNow').addEventListener('click',()=> setNow(departTime));
  $('btnClockNow').addEventListener('click',()=>{ setNow(end); if(!returnTime.value){ returnTime.value = end.value; } });
  $('btnStartNow2').addEventListener('click',()=> setNow(start));
  $('btnStreetNow2').addEventListener('click',()=> setNow(departTime));
  $('btnReturnNow').addEventListener('click',()=> setNow(returnTime));
  $('btnClockNow2').addEventListener('click',()=>{ setNow(end); if(!returnTime.value){ returnTime.value = end.value; } });

  offDay.addEventListener('change', ()=>{ if(offDay.checked){ end.value=hhmmNow(); parcels.value=letters.value=miles.value=0; if(misdeliveryInput) misdeliveryInput.value='0'; if(flatsMinutesInput) flatsMinutesInput.value=''; mood.value='🛑 off'; computeBreakdown(); }});
;[date,start,departTime,returnTime,end,parcels,misdeliveryInput,letters,miles,offDay,weather,temp,boxholders,dpsSaturation,flatsMinutesInput].forEach(el=> el?.addEventListener('input', computeBreakdown));
secondTripMilesInput?.addEventListener('input', updateSecondTripSummary);
secondTripTimeInput?.addEventListener('input', updateSecondTripSummary);
secondTripEmaInput?.addEventListener('input', updateSecondTripSummary);

  document.addEventListener('keydown', (e)=>{
    const mod = e.metaKey || e.ctrlKey; if(!mod) return; const k = e.key.toLowerCase();
    if(k==='s'){ e.preventDefault(); $('save')?.click(); }
    else if(k==='d'){ e.preventDefault(); $('btnEditLast')?.click(); }
    else if(e.key==='Backspace'){ e.preventDefault(); $('btnDeleteDay')?.click(); }
  });

  function weatherString(){
    const parts=[]; if(weather?.value) parts.push(weather.value); if(temp?.value) parts.push(`${temp.value}°F`); if(boxholders?.value) parts.push(`Box: ${boxholders.value}`); if(dpsSaturation?.value) parts.push(`Saturation:${dpsSaturation.value}`); if (holiday?.checked) parts.push('Holiday'); if (reasonTag?.value) parts.push(`Reason: ${reasonTag.value}`);
    const breakVal = parseFloat(breakMinutesInput?.value || '0'); if (Number.isFinite(breakVal) && breakVal > 0) parts.push(`Break:${breakVal}`);
    const st = getSecondTripPayload();
    if (st){ parts.push(`SecondTrip:${JSON.stringify(st)}`); }
    const helperParcels = readHelperParcelsInput();
    if (helperParcels > 0){
      parts.push(`HelperParcels:${helperParcels}`);
    }
    const misdeliveryCount = readMisdeliveryInput();
    if (misdeliveryCount > 0){
      parts.push(`Misdelivery:${misdeliveryCount}`);
    }
    const flatsMinutes = readFlatsMinutesInput();
    if (flatsMinutes != null){
      parts.push(`FlatsTime:${flatsMinutes}`);
    }
    const sleepValRaw = sleepInput?.value;
    const sleepVal = sleepValRaw === '' || sleepValRaw == null ? null : Number(sleepValRaw);
    if (sleepVal != null && Number.isFinite(sleepVal) && sleepVal >= 0){
      parts.push(`Sleep:${sleepVal}`);
    }
    const drinkVal = drinkInput?.value || '';
    if (drinkVal){
      parts.push(`Drink:${drinkVal}`);
    }
    return parts.length? parts.join(' · ') : null;
  }

  function collectPayload(userId){
    const d=date.value; const s=start.value||'08:30';
    const offRaw = diffHours(d, s, departTime.value);
    let rteRaw   = diffHours(d, departTime.value, routeEndTime());
    if (rteRaw==null && routeEndTime()){
      const span = diffHours(d, s, routeEndTime());
      if (span!=null && offRaw!=null) rteRaw = Math.max(0, +(span - offRaw).toFixed(2));
    }
    const trip = getSecondTripInputs();
    const extraHours = trip.actualMinutes ? (trip.actualMinutes / 60) : 0;
    const breakMinutesVal = parseFloat(breakMinutesInput?.value || '0');
    const breakHours = (Number.isFinite(breakMinutesVal) && breakMinutesVal>0) ? (breakMinutesVal / 60) : 0;
    const off = offDay.checked ? 0 : offRaw;
    const rte = offDay.checked ? 0 : rteRaw;
    const tot = offDay.checked ? 0 : Math.max(0, ((off??0)+(rte??0)+extraHours - breakHours));
    const officeForStore = offDay.checked ? 0 : (offRaw!=null ? +(offRaw + extraHours).toFixed(2) : (extraHours ? +extraHours.toFixed(2) : null));
    return {
      user_id:userId,
      work_date:d,
      route:'R1',
      start_time:   offDay.checked ? null : (s||null),
      end_time:     offDay.checked ? null : (end.value || null),
      hours:        offDay.checked ? 0 : (tot||null),
      parcels:      offDay.checked ? 0 : (+parcels.value||0),
      letters:      offDay.checked ? 0 : (+letters.value||0),
      miles:        offDay.checked ? 0 : (+miles.value||0),
      mood:         offDay.checked ? '🛑 off' : (mood.value||null),
      notes:        notes.value||null,
      status:       offDay.checked ? 'off' : 'worked',
      office_start: s||null,
      depart_time:  departTime.value||null,
      return_time:  returnTime.value||null,
      office_minutes: offDay.checked ? 0 : officeForStore,
      route_minutes:  offDay.checked ? 0 : (rteRaw!=null? +rteRaw.toFixed(2): null),
      weather_json: weatherString()
    };
  }

  function fillForm(r){
    start.value       = r.start_time || '08:30';
    end.value         = r.end_time   || '';
    departTime.value  = r.depart_time || '';
    returnTime.value  = r.return_time || '';
    parcels.value     = r.parcels || 0;
    letters.value     = r.letters || 0;
    miles.value       = r.miles   || 0;
    mood.value        = r.mood    || '';
    notes.value       = r.notes   || '';
    offDay.checked    = (r.status === 'off');

    const raw = r.weather_json || '';
    if (!raw){
      if(temp) temp.value='';
      if(boxholders) boxholders.value='';
      if(dpsSaturation) dpsSaturation.value='';
      if(holiday) holiday.checked=false;
      weather.value='';
      const reasonTag = document.getElementById('reasonTag'); if (reasonTag) reasonTag.value = '';
      setSecondTripInputs(null);
      if (breakMinutesInput) breakMinutesInput.value = '0';
      if (parcelHelperInput) parcelHelperInput.value = '0';
      if (misdeliveryInput) misdeliveryInput.value = String(Number(r?.misdelivery_count || 0) || 0);
      if (flatsMinutesInput) {
        const flatsMinutes = Number.isFinite(Number(r?.flats_minutes))
          ? Math.max(0, Math.round(Number(r.flats_minutes)))
          : parseFlatsMinutesFromWeatherString(r?.weather_json || '');
        flatsMinutesInput.value = flatsMinutes == null ? '' : String(flatsMinutes);
      }
      if (sleepInput) sleepInput.value = '';
      if (drinkInput) drinkInput.value = '';
    } else {
      const parts = String(raw).split('·').map(s=>s.trim());
      let w='', t='', b='', saturation=''; let hol=false; let rsn=''; let stData=null; let brk=null; let helperParcels=''; let misdeliveryVal=''; let flatsMinutesVal=''; let sleepVal=''; let drinkVal='';
      for (const p of parts){
        if (/°F$/.test(p)) t = p.replace('°F','').trim();
        else if (/^Box:/i.test(p)) b = p.split(':').slice(1).join(':').trim();
        else if (/^Saturation:/i.test(p)) saturation = p.split(':').slice(1).join(':').trim().toLowerCase();
        else if (/^Reason:/i.test(p)) rsn = p.split(':').slice(1).join(':').trim();
        else if (/^SecondTrip:/i.test(p)) {
          try{ stData = JSON.parse(p.split(':').slice(1).join(':')); }catch(_){ stData=null; }
        }
        else if (/^Break:/i.test(p)){
          const val = parseFloat(p.split(':').slice(1).join(':'));
          brk = Number.isFinite(val) && val>=0 ? val : null;
        }
        else if (/^HelperParcels:/i.test(p)){
          helperParcels = p.split(':').slice(1).join(':').trim();
        }
        else if (/^Misdelivery:/i.test(p)){
          misdeliveryVal = p.split(':').slice(1).join(':').trim();
        }
        else if (/^FlatsTime:/i.test(p)){
          flatsMinutesVal = p.split(':').slice(1).join(':').trim();
        }
        else if (/^Sleep:/i.test(p)){
          sleepVal = p.split(':').slice(1).join(':').trim();
        }
        else if (/^Drink:/i.test(p)){
          drinkVal = p.split(':').slice(1).join(':').trim();
        }
        else if (/^Holiday$/i.test(p)) hol = true;
        else w = p;
      }
      weather.value = w || '';
      if (temp) temp.value = t || '';
      if (boxholders) boxholders.value = b || '';
      if (dpsSaturation) dpsSaturation.value = /^(high|low)$/.test(saturation) ? saturation : '';
      if (holiday) holiday.checked = !!hol;
      const reasonTag = document.getElementById('reasonTag'); if (reasonTag) reasonTag.value = rsn || '';
      setSecondTripInputs(stData);
      if (breakMinutesInput) breakMinutesInput.value = brk!=null ? String(brk) : '0';
      if (parcelHelperInput) parcelHelperInput.value = helperParcels || '0';
      if (misdeliveryInput){
        const parsed = parseFloat(misdeliveryVal);
        if (Number.isFinite(parsed) && parsed >= 0) misdeliveryInput.value = String(Math.round(parsed));
        else misdeliveryInput.value = String(Number(r?.misdelivery_count || 0) || 0);
      }
      if (flatsMinutesInput){
        const parsed = parseFloat(flatsMinutesVal);
        if (Number.isFinite(parsed) && parsed >= 0) flatsMinutesInput.value = String(Math.round(parsed));
        else {
          const fromRow = Number(r?.flats_minutes);
          flatsMinutesInput.value = Number.isFinite(fromRow) && fromRow >= 0 ? String(Math.round(fromRow)) : '';
        }
      }
      if (sleepInput) sleepInput.value = sleepVal || '';
      if (drinkInput) drinkInput.value = drinkVal || '';
    }
    try { computeBreakdown(); } catch(_){}
  }

  let editingKey = null; let lastDeleted = null; const btnUndoDelete = $('btnUndoDelete');
  function showUndo(show){ if(!btnUndoDelete) return; btnUndoDelete.style.display = show ? 'inline-block' : 'none'; }

const searchBox = $('searchBox'); let allRows = [];
function applySearch(rows){
    const q = (searchBox.value||'').trim().toLowerCase(); if(!q) return rows;
    return rows.filter(r=>{
      const fields=[ r.work_date, r.status, r.mood, r.weather_json, r.notes, String(r.parcels||''), String(r.letters||''), String(r.miles||''), String(r.misdelivery_count||''), String(r.flats_minutes||'') ];
      return fields.some(v=> String(v||'').toLowerCase().includes(q));
    });
  }

function getSecondTripInputs(){
  if (!secondTripMilesInput) return { miles:0, actualMinutes:0, ema:0.98 };
  const miles = parseFloat(secondTripMilesInput.value || '');
  const actual = parseInt(secondTripTimeInput.value || '');
  const emaRaw = secondTripEmaInput ? parseFloat(secondTripEmaInput.value || '') : NaN;
  const ema = isFinite(emaRaw) && emaRaw >= 0 ? emaRaw : readStoredEma();
  if (secondTripEmaInput && (!isFinite(emaRaw) || emaRaw < 0)) {
    secondTripEmaInput.value = ema;
  }
  return {
    miles: isFinite(miles) && miles >= 0 ? miles : 0,
    actualMinutes: isFinite(actual) && actual >= 0 ? actual : 0,
    ema
  };
}

function getSecondTripPayload(){
  const { miles, actualMinutes, ema } = getSecondTripInputs();
  if (!(miles > 0 || actualMinutes > 0)) return null;
  return {
    m: +miles.toFixed(2),
    t: actualMinutes,
    e: +ema.toFixed(2)
  };
}

function readHelperParcelsInput(){
  if (!parcelHelperInput) return 0;
  const val = parseFloat(parcelHelperInput.value || '');
  if (!Number.isFinite(val) || val <= 0) return 0;
  return val;
}

function readMisdeliveryInput(){
  if (!misdeliveryInput) return 0;
  const val = parseFloat(misdeliveryInput.value || '');
  if (!Number.isFinite(val) || val <= 0) return 0;
  return Math.max(0, Math.round(val));
}

function readFlatsMinutesInput(){
  if (!flatsMinutesInput) return null;
  const raw = String(flatsMinutesInput.value ?? '').trim();
  if (raw === '') return null;
  const val = parseFloat(raw);
  if (!Number.isFinite(val) || val < 0) return null;
  return Math.max(0, Math.round(val));
}

function updateSecondTripSummary(){
  if (!secondTripMilesInput) return;
  const { miles, actualMinutes, ema } = getSecondTripInputs();
  const paidMinutes = miles * 2;
  const gas = miles * ema;
  if (secondTripPaidEl) secondTripPaidEl.textContent = paidMinutes.toFixed(0);
  if (secondTripActualEl) secondTripActualEl.textContent = actualMinutes.toFixed(0);
  if (secondTripReimburseEl) secondTripReimburseEl.textContent = gas.toFixed(2);
  if (secondTripEmaRateEl) secondTripEmaRateEl.textContent = ema.toFixed(2);
  // Persist user EMA preference
  try{ if (ema>0) localStorage.setItem(SECOND_TRIP_EMA_KEY, String(ema)); }catch(_){ }
  scheduleUserSettingsSave();
  try{ computeBreakdown(); }catch(_){ }
}

function setSecondTripInputs(data){
  if (!secondTripMilesInput) return;
  const obj = data || { m:'', t:'', e:readStoredEma() };
  secondTripMilesInput.value = obj.m!=null && obj.m!=='' ? obj.m : '';
  secondTripTimeInput.value  = obj.t!=null && obj.t!=='' ? obj.t : '';
  if (secondTripEmaInput){
    const emaVal = obj.e!=null && obj.e!=='' ? obj.e : readStoredEma();
    secondTripEmaInput.value = emaVal;
  }
  updateSecondTripSummary();
}

function parseSecondTripFromRow(row){
  if (!row || !row.weather_json) return null;
  const part = row.weather_json.split('·').map(s=> s.trim()).find(p => /^SecondTrip:/i.test(p));
  if (!part) return null;
  try{ return JSON.parse(part.split(':').slice(1).join(':')); }catch(_){ return null; }
}

function parseBreakMinutesFromRow(row){
  if (!row || !row.weather_json) return 0;
  try{
    const part = row.weather_json.split('·').map(s=> s.trim()).find(p => /^Break:/i.test(p));
    if (!part) return 0;
    const val = parseFloat(part.split(':').slice(1).join(':'));
    return Number.isFinite(val) && val > 0 ? val : 0;
  }catch(_){ return 0; }
}

function parseHelperParcelsFromWeatherString(weatherStr){
  if (!weatherStr) return 0;
  try{
    const part = String(weatherStr).split('·').map(s => s.trim()).find(p => /^HelperParcels:/i.test(p));
    if (!part) return 0;
    const raw = part.split(':').slice(1).join(':').trim();
    const val = parseFloat(raw);
    return Number.isFinite(val) && val > 0 ? val : 0;
  }catch(_){
    return 0;
  }
}

function parseMisdeliveryFromWeatherString(weatherStr){
  if (!weatherStr) return 0;
  try{
    const part = String(weatherStr).split('·').map(s => s.trim()).find(p => /^Misdelivery:/i.test(p));
    if (!part) return 0;
    const raw = part.split(':').slice(1).join(':').trim();
    const val = parseFloat(raw);
    if (!Number.isFinite(val) || val <= 0) return 0;
    return Math.max(0, Math.round(val));
  }catch(_){
    return 0;
  }
}

function parseFlatsMinutesFromWeatherString(weatherStr){
  if (!weatherStr) return null;
  try{
    const part = String(weatherStr).split('·').map(s => s.trim()).find(p => /^FlatsTime:/i.test(p));
    if (!part) return null;
    const raw = part.split(':').slice(1).join(':').trim();
    const val = parseFloat(raw);
    if (!Number.isFinite(val) || val < 0) return null;
    return Math.max(0, Math.round(val));
  }catch(_){
    return null;
  }
}

function parseSleepFromWeatherString(weatherStr){
  if (!weatherStr) return null;
  try{
    const part = String(weatherStr).split('·').map(s => s.trim()).find(p => /^Sleep:/i.test(p));
    if (!part) return null;
    const raw = part.split(':').slice(1).join(':').trim();
    const val = parseFloat(raw);
    return Number.isFinite(val) ? val : null;
  }catch(_){
    return null;
  }
}

function parseDrinkFromWeatherString(weatherStr){
  if (!weatherStr) return null;
  try{
    const part = String(weatherStr).split('·').map(s => s.trim()).find(p => /^Drink:/i.test(p));
    if (!part) return null;
    const raw = part.split(':').slice(1).join(':').trim().toUpperCase();
    if (raw === 'D' || raw === 'ND') return raw;
    return null;
  }catch(_){
    return null;
  }
}

const PORTAL_STATE_KEY = 'routeStats.portal.active';
const PORTAL_DAY_COMPARE_STORE = {
  subject: 'routeStats.dayCompare.subject',
  mode: 'routeStats.dayCompare.mode'
};
const PORTAL_SECTION_MAP = {
  home: ['portalHeroCard', 'homeSurfaceCard'],
  today: ['portalHeroCard', 'insightStripCard', 'snapshotCard', 'dayCompareCard', 'addEntryCard'],
  forecast: ['portalHeroCard', 'snapshotCard', 'dowCard', 'parcelsOverTimeCard', 'lettersOverTimeCard'],
  week: ['portalHeroCard', 'snapshotCard', 'weeklyCompareWrap', 'officeCompareCard', 'evalCompareCard'],
  'route-model': ['portalHeroCard', 'snapshotCard', 'diagnosticsCard', 'evalCompareCard'],
  history: ['portalHeroCard', 'dayCompareCard', 'quickFilterCard', 'dowCard', 'parcelsOverTimeCard', 'lettersOverTimeCard'],
  milestones: ['portalHeroCard', 'milestoneCard', 'yearlySummaryCard'],
  tools: ['portalHeroCard', 'addEntryCard', 'dayCompareCard', 'parserCard', 'sleepDrinkCard', 'diagnosticsCard', 'quickFilterCard', 'evalCompareCard', 'yearlySummaryCard']
};
const PORTAL_COPY = {
  home: {
    kicker: 'Home',
    title: 'What matters right now',
    summary: 'A time-aware overview that highlights the next useful action or insight before you dig into a portal.'
  },
  today: {
    kicker: 'Today',
    title: 'Current day detail',
    summary: 'Practical day view with expected end, route expectation, current daily context, and quick compare access.'
  },
  forecast: {
    kicker: 'Forecast',
    title: 'Expectation and heads-up',
    summary: 'Use this view to understand what the next day should feel like and what factors may push it heavier or lighter.'
  },
  week: {
    kicker: 'This Week',
    title: 'Weekly trend and comparison',
    summary: 'Week-to-date pace, volume shape, weekly movers, and baseline context belong here.'
  },
  'route-model': {
    kicker: 'Route Model',
    title: 'Route expectation vs actual',
    summary: 'Model confidence, expected route time, actual route result, and diagnostics all live in this portal.'
  },
  history: {
    kicker: 'History',
    title: 'Context and comparison',
    summary: 'Curated historical callbacks and direct compare tools help the user understand how a day fits prior patterns.'
  },
  milestones: {
    kicker: 'Milestones',
    title: 'Progress, records, and unlocks',
    summary: 'Surface achievement, progress toward the next unlock, and notable records without crowding the daily work view.'
  },
  tools: {
    kicker: 'Tools',
    title: 'Deep analysis and utilities',
    summary: 'Advanced views stay available here without dominating the primary experience.'
  }
};

function getStoredPortal(){
  try{
    const raw = localStorage.getItem(PORTAL_STATE_KEY);
    return PORTAL_SECTION_MAP[raw] ? raw : 'home';
  }catch(_){
    return 'home';
  }
}

function saveStoredPortal(id){
  try{ localStorage.setItem(PORTAL_STATE_KEY, id); }catch(_){ }
}

function getForecastPortalState(now = DateTime.now().setZone(ZONE)){
  const workedRows = (allRows || []).filter(r => r && r.status !== 'off');
  const targetDay = (() => {
    if (now.weekday === 7) return now.plus({ days: 1 });
    if (now.weekday === 6 && now.hour >= 20) return now.plus({ days: 2 });
    return now.hour >= 20 ? now.plus({ days: 1 }) : now;
  })();
  const targetDow = targetDay.weekday % 7;
  const letterWeight = CURRENT_LETTER_WEIGHT || 0.33;
  const sameDowRows = workedRows
    .filter(r => r && r.work_date && dowIndex(r.work_date) === targetDow)
    .filter(r => r.work_date !== targetDay.toISODate());
  const avgValue = (rows, fn) => {
    const values = (rows || []).map(fn).filter(v => Number.isFinite(v) && v > 0);
    return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;
  };
  const avgHours = avgValue(sameDowRows, r => normalizeHoursValue(r.hours));
  const avgParcels = avgValue(sameDowRows, r => +r.parcels || 0);
  const avgLetters = avgValue(sameDowRows, r => +r.letters || 0);
  const avgOffice = avgValue(sameDowRows, r => normalizeHoursValue(r.office_minutes));
  const avgVolume = (avgParcels != null || avgLetters != null)
    ? combinedVolume(avgParcels || 0, avgLetters || 0, letterWeight)
    : null;
  const prediction = buildPredictionRecord(workedRows, { now: targetDay });
  const expectedRoute = prediction?.predicted?.routeHours ?? null;
  return {
    targetDay,
    avgHours,
    avgParcels,
    avgLetters,
    avgOffice,
    avgVolume,
    prediction,
    expectedRoute,
    focusLabel: now.hour >= 20 || now.weekday === 7 ? `Upcoming workday · ${targetDay.toFormat('cccc')}` : `Today outlook · ${targetDay.toFormat('cccc')}`
  };
}

function getPortalContextChips(portalId){
  const chips = [];
  const pushChip = (label, value, attrs = '')=>{
    if (!value || value === '—') return;
    const attrText = attrs ? ` ${attrs}` : '';
    chips.push(`<div class="context-chip"${attrText}><small>${label}</small><strong>${value}</strong></div>`);
  };
  const expEnd = document.getElementById('expEnd')?.textContent?.trim();
  const expMeta = document.getElementById('expMeta')?.textContent?.trim();
  const routeExpected = document.getElementById('routeExpected')?.textContent?.trim();
  const routeExpectedMeta = document.getElementById('routeExpectedMeta')?.textContent?.trim();
  const forecastExpectedEnd = document.getElementById('forecastExpectedEnd')?.textContent?.trim();
  const forecastExpectedEndMeta = document.getElementById('forecastExpectedEndMeta')?.textContent?.trim();
  const forecastExpectedRoute = document.getElementById('forecastExpectedRoute')?.textContent?.trim();
  const forecastAvgHours = document.getElementById('forecastAvgHours')?.textContent?.trim();
  const forecastAvgVolume = document.getElementById('forecastAvgVolume')?.textContent?.trim();
  const routeActual = document.getElementById('routeHitMiss')?.textContent?.trim();
  const routeActualMeta = document.getElementById('routeHitMissMeta')?.textContent?.trim();
  const volumeToday = document.getElementById('badgeVolumeToday')?.textContent?.trim() || document.getElementById('badgeVolume')?.textContent?.trim();
  const trendFactors = document.getElementById('trendFactors')?.textContent?.trim();
  const weekHeaviness = document.getElementById('weekHeaviness')?.textContent?.trim();
  const smartSummary = document.getElementById('smartSummary')?.textContent?.trim();
  const headlineDigest = document.getElementById('headlineDigest')?.textContent?.trim();

  switch (portalId) {
    case 'home':
      if (getHomePortalState().mode === 'review') {
        pushChip('Expected End', expEnd && expMeta ? `${expEnd} · ${expMeta}` : expEnd);
        pushChip('Expected Route', routeExpected && routeExpectedMeta ? `${routeExpected} · ${routeExpectedMeta}` : routeExpected);
        pushChip('Actual Route', routeActual && routeActualMeta ? `${routeActual} · ${routeActualMeta}` : routeActual);
      } else {
        pushChip('Expected End', expEnd && expMeta ? `${expEnd} · ${expMeta}` : expEnd);
        pushChip('Expected Route', routeExpected && routeExpectedMeta ? `${routeExpected} · ${routeExpectedMeta}` : routeExpected);
      }
      break;
    case 'today':
      {
        const nowLocal = DateTime.now().setZone(ZONE);
        const todayIsoLocal = nowLocal.toISODate();
        const workedRows = (allRows || []).filter(r => r && r.status !== 'off');
        const todayRow = workedRows.find(r => hasMeaningfulWorkedData(r, todayIsoLocal)) || null;
        const compareSourceRows = workedRows.filter(r => hasMeaningfulWorkedData(r));
        const canCompareToday = compareSourceRows.length > 0;
        const canOpenDiagnostics = !!todayRow && ((+todayRow.parcels || 0) + (+todayRow.letters || 0) > 0);
        pushChip('Entry', todayRow ? 'Logged' : 'Needs entry', 'data-portal-jump="today" data-portal-scroll="addEntryCard"');
        pushChip(
          'Compare',
          canCompareToday ? 'Ready' : 'Need worked day',
          canCompareToday ? 'data-portal-jump="today" data-portal-scroll="dayCompareCard" data-portal-preload-compare="today"' : ''
        );
        pushChip(
          'Diagnostics',
          canOpenDiagnostics ? 'Available' : 'After route result',
          canOpenDiagnostics ? 'data-portal-jump="route-model" data-portal-scroll="diagnosticsCard"' : ''
        );
        pushChip('Week', 'Context', 'data-portal-jump="week"');
      }
      break;
    case 'forecast':
      pushChip('Expected End', forecastExpectedEnd && forecastExpectedEndMeta ? `${forecastExpectedEnd} · ${forecastExpectedEndMeta}` : forecastExpectedEnd);
      pushChip('Expected Route', forecastExpectedRoute);
      pushChip('Avg Hours', forecastAvgHours);
      pushChip('Avg Volume', forecastAvgVolume);
      break;
    case 'week':
      pushChip('Summary', smartSummary);
      pushChip('Movers', trendFactors);
      pushChip('Heaviness', weekHeaviness);
      break;
    case 'route-model':
      pushChip('Expected Route', routeExpected);
      pushChip('Actual Route', routeActual && routeActualMeta ? `${routeActual} · ${routeActualMeta}` : routeActual);
      break;
    case 'history':
      pushChip('Historical note', headlineDigest);
      pushChip('Week context', smartSummary);
      break;
    case 'milestones':
      pushChip('Latest unlock', document.querySelector('#milestoneBadges strong')?.textContent?.trim());
      break;
    case 'tools':
      pushChip('Tools', 'Compare, diagnostics, parser');
      break;
  }
  return chips;
}

function preloadDayCompareFromToday(){
  try{
    const nowLocal = DateTime.now().setZone(ZONE);
    const todayIsoLocal = nowLocal.toISODate();
    const workedRows = (allRows || [])
      .filter(r => r && r.status !== 'off' && r.work_date)
      .sort((a, b) => String(b.work_date).localeCompare(String(a.work_date)));
    const todayRow = workedRows.find(r => hasMeaningfulWorkedData(r, todayIsoLocal)) || null;
    const fallbackRow = workedRows.find(r => hasMeaningfulWorkedData(r)) || null;
    const targetIso = todayRow?.work_date || fallbackRow?.work_date || null;
    if (!targetIso) return;
    localStorage.setItem(PORTAL_DAY_COMPARE_STORE.subject, targetIso);
    localStorage.setItem(PORTAL_DAY_COMPARE_STORE.mode, 'last');
  }catch(_){ }
}

function bindPortalActionNodes(root){
  if (!root) return;
  root.querySelectorAll('[data-portal-jump]').forEach(node => {
    if (node.dataset.portalBoundJump === '1') return;
    node.dataset.portalBoundJump = '1';
    node.style.cursor = 'pointer';
    node.addEventListener('click', () => {
      const shouldPreloadCompare = node.getAttribute('data-portal-preload-compare') === 'today';
      if (shouldPreloadCompare) preloadDayCompareFromToday();
      const targetPortal = node.getAttribute('data-portal-jump') || 'home';
      const scrollId = node.getAttribute('data-portal-scroll');
      setActivePortal(targetPortal);
      if (shouldPreloadCompare) {
        try{ buildDayCompare(allRows || []); }catch(_){ }
      }
      if (scrollId) {
        requestAnimationFrame(() => {
          const targetNode = document.getElementById(scrollId);
          if (targetNode) targetNode.scrollIntoView({ behavior:'smooth', block:'start' });
        });
      }
    });
  });
  root.querySelectorAll('[data-portal-scroll]:not([data-portal-jump])').forEach(node => {
    if (node.dataset.portalBoundScroll === '1') return;
    node.dataset.portalBoundScroll = '1';
    node.style.cursor = 'pointer';
    node.addEventListener('click', () => {
      const id = node.getAttribute('data-portal-scroll');
      const targetNode = id ? document.getElementById(id) : null;
      if (targetNode) targetNode.scrollIntoView({ behavior:'smooth', block:'start' });
    });
  });
}

function getHomePortalState(){
  const now = DateTime.now().setZone(ZONE);
  const todayIsoLocal = now.toISODate();
  const workedRows = (allRows || []).filter(r => r && r.status !== 'off');
  const todayRow = workedRows.find(r => hasMeaningfulWorkedData(r, todayIsoLocal)) || null;
  const mode = todayRow ? 'review' : (now.hour >= 20 ? 'evening-preview' : 'pre-entry');
  return { now, todayIso: todayIsoLocal, todayRow, mode };
}

function getPortalHeroModel(portalId){
  if (portalId === 'home') {
    const { now, mode } = getHomePortalState();
    return {
      kicker: mode === 'review' ? 'Home · Review' : (mode === 'evening-preview' ? 'Home · Tomorrow' : 'Home · Today'),
      title: mode === 'review'
        ? `Review — ${now.toFormat('cccc, LLL d')}`
        : (mode === 'evening-preview'
            ? `Tomorrow — ${now.plus({ days: 1 }).toFormat('cccc, LLL d')}`
            : `Today — ${now.toFormat('cccc, LLL d')}`),
      summary: mode === 'review'
        ? 'Home should surface the strongest review insight first, then offer the right next step into the day, model, or milestones.'
        : (mode === 'evening-preview'
            ? 'Home should point forward lightly, while Forecast remains the dedicated portal for the full tomorrow outlook.'
            : 'Home should orient the user to the day with a concise expectation view and a clear continuation into Forecast or Today.')
    };
  }
  return PORTAL_COPY[portalId] || PORTAL_COPY.home;
}

function renderForecastPortalSurface(){
  const focusLabel = document.getElementById('forecastFocusLabel');
  const expectedEnd = document.getElementById('forecastExpectedEnd');
  const expectedEndMeta = document.getElementById('forecastExpectedEndMeta');
  const expectedRoute = document.getElementById('forecastExpectedRoute');
  const expectedRouteMeta = document.getElementById('forecastExpectedRouteMeta');
  const avgHours = document.getElementById('forecastAvgHours');
  const avgParcels = document.getElementById('forecastAvgParcels');
  const avgLetters = document.getElementById('forecastAvgLetters');
  const avgOffice = document.getElementById('forecastAvgOffice');
  const avgVolume = document.getElementById('forecastAvgVolume');
  if (!focusLabel || !expectedEnd || !expectedEndMeta || !expectedRoute || !expectedRouteMeta) return;

  const state = getForecastPortalState();
  const targetLabel = state.targetDay.toFormat('cccc');
  focusLabel.textContent = state.focusLabel;
  expectedEnd.textContent = state.prediction?.predicted?.endTime || '—';
  expectedEndMeta.textContent = state.prediction?.predicted?.totalHours != null
    ? `${targetLabel} avg ${state.prediction.predicted.totalHours.toFixed(2)}h`
    : 'Need more history';
  expectedRoute.textContent = Number.isFinite(state.expectedRoute) ? `${state.expectedRoute.toFixed(2)}h` : '—';
  expectedRouteMeta.textContent = Number.isFinite(state.expectedRoute)
    ? `${targetLabel} route average`
    : 'Need more route history';
  if (avgHours) avgHours.textContent = state.avgHours != null ? `${state.avgHours.toFixed(1)}h` : '—';
  if (avgParcels) avgParcels.textContent = state.avgParcels != null ? `${Math.round(state.avgParcels)}` : '—';
  if (avgLetters) avgLetters.textContent = state.avgLetters != null ? `${Math.round(state.avgLetters)}` : '—';
  if (avgOffice) avgOffice.textContent = state.avgOffice != null ? `${state.avgOffice.toFixed(1)}h` : '—';
  if (avgVolume) avgVolume.textContent = state.avgVolume != null ? `${state.avgVolume.toFixed(1)} vol` : '—';
}

function updateSnapshotPortalSections(portalId){
  const todaySection = document.getElementById('snapshotTodaySection');
  const forecastSection = document.getElementById('snapshotForecastSection');
  const weekSection = document.getElementById('snapshotWeekSection');
  const snapshotCard = document.getElementById('snapshotCard');
  if (!snapshotCard || !todaySection || !forecastSection || !weekSection) return;

  const showTodaySection = portalId === 'today' || portalId === 'route-model';
  const showForecastSection = portalId === 'forecast';
  const showWeekSection = portalId === 'week';

  todaySection.style.display = showTodaySection ? '' : 'none';
  forecastSection.style.display = showForecastSection ? '' : 'none';
  weekSection.style.display = showWeekSection ? '' : 'none';
  snapshotCard.style.display = (showTodaySection || showForecastSection || showWeekSection) ? '' : 'none';
}

function renderHomePortalSurface(){
  const card = document.getElementById('homeSurfaceCard');
  const title = document.getElementById('homeSurfaceTitle');
  const note = document.getElementById('homeSurfaceNote');
  const stats = document.getElementById('homeQuickStats');
  const actions = document.getElementById('homeSurfaceActions');
  const alertCard = document.getElementById('homeAlertCard');
  const insightCard = document.getElementById('insightStripCard');
  if (!card || !title || !note || !stats || !actions || !alertCard) return;

  const activePortal = getStoredPortal();
  if (activePortal !== 'home') {
    card.style.display = 'none';
    return;
  }

  const { now, todayRow, mode } = getHomePortalState();
  const expEnd = document.getElementById('expEnd')?.textContent?.trim() || '—';
  const expMeta = document.getElementById('expMeta')?.textContent?.trim() || '—';
  const routeExpected = document.getElementById('routeExpected')?.textContent?.trim() || '—';
  const routeExpectedMeta = document.getElementById('routeExpectedMeta')?.textContent?.trim() || '—';
  const routeActual = document.getElementById('routeHitMiss')?.textContent?.trim() || '—';
  const routeActualMeta = document.getElementById('routeHitMissMeta')?.textContent?.trim() || '—';
  const volumeToday = document.getElementById('badgeVolumeToday')?.textContent?.trim() || '—';
  const forecastNote = document.getElementById('forecastBadgeContainer')?.textContent?.trim() || '';
  const totalHours = todayRow ? `${normalizeHoursValue(todayRow.hours).toFixed(2)}h` : '—';
  const totalParcels = todayRow ? `${Math.round(+todayRow.parcels || 0)}` : '—';
  const totalLetters = todayRow ? `${Math.round(+todayRow.letters || 0)}` : '—';
  const workedRows = (allRows || []).filter(r => r && r.status !== 'off');
  const targetDow = mode === 'evening-preview' ? (now.plus({ days: 1 }).weekday % 7) : (now.weekday % 7);
  const sameDowRows = workedRows.filter(r => !todayRow || r.work_date !== todayRow.work_date).filter(r => dowIndex(r.work_date) === targetDow);
  const avgValue = (arr, fn) => {
    const values = arr.map(fn).filter(v => Number.isFinite(v) && v > 0);
    return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;
  };
  const avgHours = avgValue(sameDowRows, r => normalizeHoursValue(r.hours));
  const avgParcels = avgValue(sameDowRows, r => +r.parcels || 0);
  const avgLetters = avgValue(sameDowRows, r => +r.letters || 0);
  const avgRoute = avgValue(sameDowRows, r => routeAdjustedHours(r));
  const expectedVolume = (avgParcels != null || avgLetters != null)
    ? combinedVolume(avgParcels || 0, avgLetters || 0, CURRENT_LETTER_WEIGHT || 0.33)
    : null;
  const avgDowLabel = mode === 'evening-preview' ? now.plus({ days: 1 }).toFormat('cccc') : now.toFormat('cccc');

  const statCard = (label, value, meta = '') => `
    <div class="home-quick-stat">
      <small>${label}</small>
      <strong>${value || '—'}</strong>
      ${meta ? `<small>${meta}</small>` : ''}
    </div>
  `;
  const setHomeAlert = (kicker, headline, support) => {
    alertCard.style.display = 'block';
    alertCard.innerHTML = `
      <small>${kicker}</small>
      <div class="statValue statValue--lg" style="margin-top:4px">${headline}</div>
      <small class="muted" style="display:block;margin-top:6px">${support}</small>
    `;
  };

  const actionButton = (label, attrs) => `<button class="ghost" type="button" ${attrs}>${label}</button>`;

  let statMarkup = '';
  let actionMarkup = '';
  alertCard.style.display = 'none';
  alertCard.innerHTML = '';
  if (mode === 'review') {
    title.textContent = 'Today Review';
    note.textContent = 'Use Home as the quick read of the finished day. Let Today carry the fuller operational detail.';
    statMarkup = [
      statCard('Total Hours', totalHours),
      statCard('Parcels', totalParcels),
      statCard('Letters', totalLetters),
      statCard('Day Volume', volumeToday)
    ].join('');
    const hasUnlock = /milestone reached|new unlock/i.test(document.getElementById('insightStrip')?.textContent?.trim() || '');
    const routeNeedsReview = /miss/i.test(routeActualMeta);
    if (hasUnlock) {
      setHomeAlert('New unlock!', 'Milestone reached', 'See unlocks to reveal the latest reward.');
    } else if (routeNeedsReview) {
      setHomeAlert('Action needed', routeActualMeta, 'Review the route model result from today.');
    }
    actionMarkup = [
      actionButton("Review today's details", 'data-portal-jump="today"'),
      routeNeedsReview ? actionButton('Review route model', 'data-portal-jump="route-model"') : '',
      actionButton('See unlocks', 'data-portal-jump="milestones"')
    ].join('');
    if (insightCard) insightCard.style.display = 'none';
  } else if (mode === 'evening-preview') {
    title.textContent = `Tomorrow Preview · ${now.plus({ days: 1 }).toFormat('cccc')}`;
    note.textContent = forecastNote || 'A light evening preview belongs on Home. Forecast remains the place for the fuller day-ahead explanation.';
    statMarkup = [
      statCard(`${avgDowLabel} Avg Hours`, avgHours != null ? `${avgHours.toFixed(1)}h` : '—'),
      statCard(`${avgDowLabel} Avg Parcels`, avgParcels != null ? `${Math.round(avgParcels)}` : '—'),
      statCard(`${avgDowLabel} Avg Letters`, avgLetters != null ? `${Math.round(avgLetters)}` : '—'),
      statCard(`${avgDowLabel} Avg Volume`, expectedVolume != null ? `${expectedVolume.toFixed(1)} vol` : '—')
    ].join('');
    actionMarkup = [
      actionButton('Add entry', 'data-portal-jump="today" data-portal-scroll="addEntryCard"'),
      actionButton("See tomorrow's forecast", 'data-portal-jump="forecast"'),
      actionButton('View weekly trend', 'data-portal-jump="week"')
    ].join('');
    if (insightCard) insightCard.style.display = 'none';
  } else {
    title.textContent = `Today Outlook · ${now.toFormat('cccc')}`;
    note.textContent = 'Home should orient the user to the current day without duplicating the full Today portal.';
    statMarkup = [
      statCard(`${avgDowLabel} Avg Hours`, avgHours != null ? `${avgHours.toFixed(1)}h` : '—'),
      statCard(`${avgDowLabel} Avg Parcels`, avgParcels != null ? `${Math.round(avgParcels)}` : '—'),
      statCard(`${avgDowLabel} Avg Letters`, avgLetters != null ? `${Math.round(avgLetters)}` : '—'),
      statCard(`${avgDowLabel} Avg Volume`, expectedVolume != null ? `${expectedVolume.toFixed(1)} vol` : '—')
    ].join('');
    actionMarkup = [
      actionButton('Add entry', 'data-portal-jump="today" data-portal-scroll="addEntryCard"'),
      actionButton("See today's forecast", 'data-portal-jump="forecast"'),
      actionButton("Open today's detail", 'data-portal-jump="today"')
    ].join('');
    if (insightCard) insightCard.style.display = 'none';
  }

  stats.innerHTML = statMarkup;
  actions.innerHTML = actionMarkup;
  bindPortalActionNodes(actions);
  card.style.display = 'block';
}

function updatePortalShell(){
  try{
    const portalId = getStoredPortal();
    const hero = getPortalHeroModel(portalId);
    renderForecastPortalSurface();
    const heroKicker = document.getElementById('portalHeroKicker');
    const heroTitle = document.getElementById('portalHeroTitle');
    const heroSummary = document.getElementById('portalHeroSummary');
    const heroContext = document.getElementById('portalHeroContext');
    const heroActions = document.getElementById('portalHeroActions');
    if (heroKicker) heroKicker.textContent = hero.kicker || '';
    if (heroTitle) heroTitle.textContent = hero.title || '';
    if (heroSummary) heroSummary.textContent = hero.summary || '';
    if (heroContext) {
      heroContext.innerHTML = getPortalContextChips(portalId).join('');
      bindPortalActionNodes(heroContext);
    }
    updateSnapshotPortalSections(portalId);
    if (heroActions) {
      const actionsByPortal = {
        home: [
          { label:'Open Today', portal:'today' },
          { label:'Open Forecast', portal:'forecast' },
          { label:'Open This Week', portal:'week' }
        ],
        today: [],
        forecast: [
          { label:'Open Today', portal:'today' },
          { label:'Open History', portal:'history' }
        ],
        week: [
          { label:'Open Weekly Compare', scroll:'mixVizCard' },
          { label:'Open Baseline View', scroll:'baselineVizCard' }
        ],
        'route-model': [
          { label:'Open Diagnostics', scroll:'diagnosticsCard' },
          { label:'Open Today', portal:'today' }
        ],
        history: [
          { label:'Open Day Compare', scroll:'dayCompareCard' },
          { label:'Open Filters', scroll:'quickFilterCard' }
        ],
        milestones: [
          { label:'Open Milestones', scroll:'milestoneCard' },
          { label:'Open Yearly Summary', scroll:'yearlySummaryCard' }
        ],
        tools: [
          { label:'Jump to Entry', scroll:'addEntryCard' },
          { label:'Open Diagnostics', scroll:'diagnosticsCard' }
        ]
      };
      const actions = actionsByPortal[portalId] || [];
      heroActions.innerHTML = actions.map(action => {
        if (action.portal) return `<button class="ghost" type="button" data-portal-jump="${action.portal}">${action.label}</button>`;
        if (action.scroll) return `<button class="ghost" type="button" data-portal-scroll="${action.scroll}">${action.label}</button>`;
        return '';
      }).join('');
      bindPortalActionNodes(heroActions);
    }
    renderHomePortalSurface();
    try{ buildInsightStrip(allRows || []); }catch(_){ }
  }catch(_){ }
}

function setActivePortal(portalId){
  const valid = PORTAL_SECTION_MAP[portalId] ? portalId : 'home';
  saveStoredPortal(valid);
  const allowed = new Set(PORTAL_SECTION_MAP[valid] || []);
  const portalMain = document.getElementById('portalMain');
  const controlledNodes = portalMain
    ? Array.from(portalMain.children).filter(node => node && node.id)
    : Object.values(PORTAL_SECTION_MAP)
        .flat()
        .map((id) => document.getElementById(id))
        .filter(Boolean);
  controlledNodes.forEach((node) => {
    if (!node?.id) return;
    if (node.id === 'portalHeroCard') {
      node.hidden = false;
      node.dataset.portalHidden = 'false';
      return;
    }
    const isAllowed = allowed.has(node.id);
    node.hidden = !isAllowed;
    node.dataset.portalHidden = isAllowed ? 'false' : 'true';
  });
  document.querySelectorAll('[data-portal-target]').forEach(btn => {
    const active = btn.getAttribute('data-portal-target') === valid;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-current', active ? 'page' : 'false');
  });
  updatePortalShell();
}

function initPortalShell(){
  try{
    document.querySelectorAll('[data-portal-target]').forEach(btn => {
      btn.addEventListener('click', () => setActivePortal(btn.getAttribute('data-portal-target') || 'home'));
    });
    setActivePortal(getStoredPortal());
  }catch(_){ }
}

async function persistForecastSnapshot(payload, userId){
  try{
    const snapshot = buildForecastSnapshotFromPayload(payload, {
      userId,
      tags: readTagHistoryForIso(payload?.work_date)
    });
    if (!snapshot) return;
    await saveForecastSnapshot(snapshot, { supabaseClient: sb, silent: true });
  }catch(err){
    console.warn('[Forecast] unable to save snapshot', err);
  }
}

function getHourlyRateFromEval(){
  try{
    const cfg = USPS_EVAL || loadEval();
    if (!cfg || cfg.annualSalary==null || cfg.hoursPerDay==null) return null;
    const weeklyPay = cfg.annualSalary / 52;
    const hoursPerWeek = Math.max(0, (cfg.hoursPerDay||0) * 5);
    if (!hoursPerWeek) return null;
    return weeklyPay / hoursPerWeek;
  }catch(_){ return null; }
}


  function rebuildAll(){
    const rows = allRows || [];
    const rawRows = rows;
    const normalRows = rows.filter(r => r && r.status !== 'off');

    window.__rawRows = rawRows;
    window.allRows = rows;
    window.__holidayCatchupStats = summarizeHolidayCatchups(rawRows);
    recomputeYearlyStats(rawRows, { excludeRow: (row) => isVacationDate(row?.work_date || row?.date) });
    updateCurrentLetterWeight(normalRows);
    renderTable(applySearch(rawRows));
    buildCharts(rawRows);
    buildSnapshot(rawRows);
    buildInsightStrip(rawRows);
    buildMonthlyGlance(rawRows);
    buildQuickFilter(rawRows);
    buildMixViz(rawRows);
    buildEvalVolumeShape(rawRows);
    buildHeadlineDigest(rawRows);
    buildSmartSummary(rawRows);
    buildTrendingFactors(rawRows);
    buildOfficeCompare(rawRows);
    buildDayCompare(rawRows);
    buildHeavinessToday(rawRows);
    buildWeekHeaviness(rawRows);
    buildUspsTiles(rawRows);
    buildEvalCompare(rawRows);
    buildDiagnostics(normalRows);
    buildVolumeLeaderboard(rawRows);
    renderYearlyBadges();
    initParserControls();
    buildYearlySummary(rawRows);
    buildParserChart(rawRows);
    buildSleepDrinkChart(rawRows);
    updatePortalShell();
  }

  async function loadByDate(){
    editingKey = null; const { data:{ user } } = await sb.auth.getUser(); if(!user) return; const d=date.value; if(!d) return;
    const { data, error } = await sb.from('entries').select('*').eq('user_id', user.id).eq('work_date', d).limit(1).maybeSingle();
    if (error && error.code !== 'PGRST116') { console.error(error); return; }
    const saveBtn=$('save'); saveBtn.classList.remove('ghost');
    if (data) { editingKey = { user_id:user.id, work_date:d }; fillForm(data); saveBtn.textContent='Update'; }
    else { saveBtn.textContent='Save'; }
  }
  date.addEventListener('change', loadByDate);

  (function replaceSave(){
    const btn=$('save'); const clone=btn.cloneNode(true); btn.parentNode.replaceChild(clone,btn);
    clone.addEventListener('click', async ()=>{
      const idleLabel = clone.textContent;
      clone.disabled = true;
      clone.textContent = 'Saving…';
      clone.classList.add('saving');
      try{
        const { data:{ user } } = await sb.auth.getUser();
        if (!user) throw new Error('No session. Try Link devices or refresh.');
        const helperParcels = readHelperParcelsInput();
        const payload = collectPayload(user.id);
        // Guard against duplicates: replace all rows for this user/date with a single fresh payload
        const { data: existing, error: findErr } = await sb
          .from('entries').select('work_date', { count: 'exact', head: false })
          .eq('user_id', user.id).eq('work_date', payload.work_date);
        if (findErr) throw findErr;
        const exists = Array.isArray(existing) && existing.length > 0;
        if (exists){
          const { error: delErr } = await sb.from('entries').delete().eq('user_id', user.id).eq('work_date', payload.work_date);
          if (delErr) throw delErr;
          const { error: insErr } = await sb.from('entries').insert(payload);
          if (insErr) throw insErr;
        } else {
          const { error: insErr } = await sb.from('entries').insert(payload);
          if (insErr) throw insErr;
        }
        dWrite.textContent = 'OK';
        updateYearlyTotals(
          { ...payload, date: payload.work_date, parcels: (payload.parcels || 0) + helperParcels },
          { excludeRow: (row) => isVacationDate(row?.work_date || row?.date) }
        );
        renderYearlyBadges();
        // The entry is already saved. Do not make completion depend on this optional sync.
        void persistForecastSnapshot(payload, user.id);
        const rows = await fetchEntries();
        // The write succeeded even if the follow-up read is temporarily down.
        // Keep the dashboard intact instead of replacing it with an empty state.
        if (Array.isArray(rows)) allRows = rows;
        rebuildAll();
        renderTomorrowForecast();
        editingKey = { user_id:user.id, work_date:date.value };
        clone.textContent = 'Update';
        clone.classList.add('savedFlash');
        clone.classList.remove('ghost');
        setTimeout(()=> clone.classList.remove('savedFlash'), 700);
      }catch(error){
        console.error('Unable to save entry:', error);
        dWrite.textContent = 'Failed';
        alert(`Entry was not saved: ${error?.message || 'network request timed out'}`);
        clone.textContent = idleLabel;
      }finally{
        clone.disabled = false;
        clone.classList.remove('saving');
      }
    });
  })();

  $('btnEditLast')?.addEventListener('click', async ()=>{
    const rows = await fetchEntries(); if(!rows.length){ alert('No entries yet.'); return; }
    const latest = rows[0]; $('date').value = latest.work_date; await loadByDate(); window.scrollTo({ top:0, behavior:'smooth' });
  });

  $('btnDeleteDay')?.addEventListener('click', async ()=>{
    const { data:{ user } } = await sb.auth.getUser(); if(!user){ alert('No session. Try Link devices.'); return; }
    const d = $('date').value; if(!d){ alert('Pick a date first.'); return; }
    const { data: rowToDelete, error: fetchErr } = await sb.from('entries').select('*').eq('user_id',user.id).eq('work_date',d).maybeSingle();
    if(fetchErr && fetchErr.code!=='PGRST116'){ alert(fetchErr.message); return; }
    if(!rowToDelete){ alert('No entry exists for this date.'); return; }
    if(!confirm(`Delete your entry for ${d}? This cannot be undone (unless you press Undo).`)) return;
    const { error } = await sb.from('entries').delete().eq('user_id',user.id).eq('work_date',d); if(error){ alert(error.message); return; }
    lastDeleted = rowToDelete; showUndo(true);
    $('notes').value=''; parcels.value=0; if(parcelHelperInput) parcelHelperInput.value='0'; if(misdeliveryInput) misdeliveryInput.value='0'; if(flatsMinutesInput) flatsMinutesInput.value=''; letters.value=0; miles.value=53; offDay.checked=false; start.value='08:30'; end.value=''; departTime.value=''; returnTime.value=''; mood.value=''; weather.value=''; if(temp) temp.value=''; if(boxholders) boxholders.value=''; if(dpsSaturation) dpsSaturation.value=''; if(sleepInput) sleepInput.value=''; if(drinkInput) drinkInput.value=''; computeBreakdown();
    const rows = await fetchEntries();
    allRows = rows;
    rebuildAll();
    alert(`Deleted ${d}. You can Undo now.`);
  });

  btnUndoDelete?.addEventListener('click', async ()=>{
    if(!lastDeleted){ showUndo(false); return; }
    dWrite.textContent='—'; const { error } = await sb.from('entries').insert(lastDeleted);
    if(error){ alert('Undo failed: '+error.message); return; }
    const rows = await fetchEntries();
    allRows = rows;
    rebuildAll();
    alert(`Restored ${lastDeleted.work_date}.`); $('date').value = lastDeleted.work_date; await loadByDate(); lastDeleted=null; showUndo(false);
  });

  async function fetchEntries(){
    const { data:{ user } } = await sb.auth.getUser(); if(!user) return [];
    const { data, error } = await sb.from('entries').select('*').eq('user_id',user.id).order('work_date',{ascending:false}).limit(365);
    if(error){ console.error(error); return null; }
    return applyHelperParcels(ensurePostHolidayTags(dedupeEntriesByDate(data || [])));
  }

  function dedupeEntriesByDate(rows){
    const byDate = new Map();
    const scoreRow = (row) => {
      let score = 0;
      if (row?.status === 'worked') score += 2;
      if (row?.start_time) score += 1;
      if (row?.depart_time) score += 1;
      if (row?.end_time) score += 1;
      if (row?.return_time) score += 1;
      if (Number(row?.hours) > 0) score += 2;
      if (Number(row?.parcels) > 0) score += 1;
      if (Number(row?.letters) > 0) score += 1;
      return score;
    };
    const rowStamp = (row) => {
      const t = Date.parse(row?.updated_at || row?.created_at || '');
      return Number.isFinite(t) ? t : 0;
    };
    for (const row of rows || []){
      const key = row?.work_date;
      if (!key) continue;
      const prev = byDate.get(key);
      if (!prev){
        byDate.set(key, row);
        continue;
      }
      const prevStamp = rowStamp(prev);
      const nextStamp = rowStamp(row);
      if (nextStamp !== prevStamp){
        byDate.set(key, nextStamp > prevStamp ? row : prev);
        continue;
      }
      byDate.set(key, scoreRow(row) >= scoreRow(prev) ? row : prev);
    }
    return [...byDate.values()].sort((a,b)=> a.work_date < b.work_date ? 1 : -1);
  }

  function applyHelperParcels(rows){
    return (rows || []).map(row=>{
      const helper = parseHelperParcelsFromWeatherString(row.weather_json || '');
      const misdelivery = Number.isFinite(Number(row?.misdelivery_count))
        ? Math.max(0, Math.round(Number(row.misdelivery_count)))
        : parseMisdeliveryFromWeatherString(row.weather_json || '');
      const flatsMinutes = Number.isFinite(Number(row?.flats_minutes))
        ? Math.max(0, Math.round(Number(row.flats_minutes)))
        : parseFlatsMinutesFromWeatherString(row.weather_json || '');
      const base = Number(row.parcels) || 0;
      return {
        ...row,
        misdelivery_count: misdelivery,
        flats_minutes: flatsMinutes,
        parcels_helper: helper,
        parcels_base: base,
        parcels: base + helper
      };
    });
  }

  function classifyRow(total, avg){ if(total==null||avg==null) return ''; const diff=(total-avg)/avg; if(diff<=-0.15) return 'light'; if(diff>=0.15) return 'heavy'; return 'typical'; }

  function renderTable(rows){
    rows = rows || [];
    const tbody=document.querySelector('#tbl tbody'); tbody.innerHTML='';
    resetDiagnosticsCache();
    const model = getResidualModel(rows);
    const byDow=Array.from({length:7},()=>[]);
    rows.forEach(r=>{ if(r.status==='off') return; const h=normalizeHoursValue(r.hours); const d=dowIndex(r.work_date); if(h>0) byDow[d].push(h); });
    const avgByDow=byDow.map(list=> list.length? (list.reduce((a,b)=>a+b,0)/list.length) : null);

    for(const r of rows){
      const tot=normalizeHoursValue(r.hours)||null;
      const offH=(r.office_minutes!=null)? normalizeHoursValue(r.office_minutes).toFixed(2):'';
      const rteH=(r.route_minutes!=null)? normalizeHoursValue(r.route_minutes).toFixed(2):'';

      // NEW: weekday shorthand + moon phase
      const dObj = DateTime.fromISO(r.work_date, { zone: ZONE });
      const dowShort = dObj.toFormat('ccc').charAt(0); // M, T, W, T, F, S, S
      const moon = moonPhaseEmoji(r.work_date);

      const d=dowIndex(r.work_date);
      const avg=avgByDow[d];
      const cls=classifyRow(tot,avg);

      const tr=document.createElement('tr');
      tr.classList.add('rowLink');
      if(cls) tr.classList.add(cls);
      tr.dataset.date=r.work_date;
      tr.tabIndex=0;

      tr.innerHTML = `<td>${r.work_date}${vacMark(r.work_date)} (${dowShort}) ${moon}</td><td>R1</td><td>${r.status||'worked'}</td>
        <td class="right">${offH}</td><td class="right">${rteH}</td><td class="right">${tot!=null? tot.toFixed(2):''}</td>
        <td class="right">${r.parcels||0}</td><td class="right">${r.letters||0}</td><td class="right">${r.miles||0}</td>
        <td>${r.weather_json||''}</td><td></td>`;
      tbody.appendChild(tr);
  }
}

  function revealMilestoneBadge(key){
    const milestoneCard = document.getElementById('milestoneCard');
    if (!milestoneCard || !key) return;

    // The general collapse utility wraps the section body after initial render.
    const body = milestoneCard.querySelector(':scope > .__collapseBody');
    if (body) body.style.display = '';
    try { localStorage.setItem('routeStats.collapse.milestoneCard', '0'); } catch (_err) { }

    renderYearlyBadges();
    window.requestAnimationFrame(() => {
      const target = document.querySelector(`[data-badge-key="${key}"]`) || milestoneCard;
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const previousOutline = target.style.outline;
      const previousOffset = target.style.outlineOffset;
      target.style.outline = '2px solid var(--good)';
      target.style.outlineOffset = '4px';
      window.setTimeout(() => {
        target.style.outline = previousOutline;
        target.style.outlineOffset = previousOffset;
      }, 2600);
    });
  }

  function renderYearlyBadges(){
    const container = document.getElementById('milestoneBadges');
    const toggleBtn = document.getElementById('milestoneHistoryToggle');
    const historyContainer = document.getElementById('milestoneHistory');
    if (!container) return;
    try{
      const year = new Date().getFullYear();
      const badges = getStored('routeStats.badges', []) || [];
      const totals = getStored('routeStats.yearlyTotals', {}) || {};
      const yearlyThresholds = Object.entries(YEARLY_THRESHOLDS || {});
      const cumulativeThresholds = Object.entries(CUMULATIVE_THRESHOLDS || {});
      if (!yearlyThresholds.length){
        container.innerHTML = '<p class="muted">Milestones coming soon.</p>';
        return;
      }
      const workedRows = (allRows || []).filter(r => r && r.status !== 'off' && !isVacationDate(r.work_date || r.date));
      const yearRows = workedRows.filter(r => {
        const iso = r.work_date || r.date;
        return iso && new Date(iso).getFullYear() === year;
      });
      const sumMetric = (rows, key) => {
        if (key === 'hours') return rows.reduce((t, r) => t + normalizeHoursValue(r.hours), 0);
        return rows.reduce((t, r) => t + (Number(r?.[key]) || 0), 0);
      };
      const currentYearTotals = {
        parcels: sumMetric(yearRows, 'parcels'),
        letters: sumMetric(yearRows, 'letters'),
        hours: sumMetric(yearRows, 'hours')
      };
      const lifetimeTotals = {
        parcels: sumMetric(workedRows, 'parcels'),
        letters: sumMetric(workedRows, 'letters'),
        hours: sumMetric(workedRows, 'hours')
      };
      const currentWeight = CURRENT_LETTER_WEIGHT || 0.33;
      const recordDefs = [
        { id:'mostParcels', label:'Most parcels ever', type:'max', value:(r)=> Number(r?.parcels) || 0, format:(v)=> `${Math.round(v).toLocaleString()} parcels` },
        { id:'leastParcels', label:'Least parcels ever', type:'min', value:(r)=> Number(r?.parcels) || 0, format:(v)=> `${Math.round(v).toLocaleString()} parcels` },
        { id:'mostLetters', label:'Most letters ever', type:'max', value:(r)=> Number(r?.letters) || 0, format:(v)=> `${Math.round(v).toLocaleString()} letters` },
        { id:'leastLetters', label:'Least letters ever', type:'min', value:(r)=> Number(r?.letters) || 0, format:(v)=> `${Math.round(v).toLocaleString()} letters` },
        { id:'highestVolume', label:'Heaviest volume ever', type:'max', value:(r)=> combinedVolume(Number(r?.parcels)||0, Number(r?.letters)||0, currentWeight), format:(v)=> `${v.toFixed(1)} vol` },
        { id:'lowestVolume', label:'Lightest volume ever', type:'min', value:(r)=> combinedVolume(Number(r?.parcels)||0, Number(r?.letters)||0, currentWeight), format:(v)=> `${v.toFixed(1)} vol` },
        { id:'quickestRoute', label:'Quickest route time', type:'min', value:(r)=> routeAdjustedHours(r), valid:(v)=> Number.isFinite(v) && v > 0, format:(v)=> `${v.toFixed(2)}h` }
      ];
      const computeRecord = (def) => {
        let best = null;
        for (const row of workedRows){
          const value = def.value(row);
          const isValid = typeof def.valid === 'function' ? def.valid(value) : Number.isFinite(value);
          if (!isValid) continue;
          if (!best){
            best = { row, value };
            continue;
          }
          const beats = def.type === 'min' ? value < best.value : value > best.value;
          if (beats) best = { row, value };
        }
        return best;
      };
      const records = recordDefs
        .map(def => ({ def, best: computeRecord(def) }))
        .filter(entry => entry.best);
      const section = (title, body) => `
        <div style="margin-top:12px">
          <div style="font-weight:700;margin-bottom:8px">${title}</div>
          <div class="badge-history-grid">${body}</div>
        </div>
      `;

      const yearlyMarkup = yearlyThresholds.map(([id, { label, key, threshold }])=>{
        const unlocked = badges.find(b => b && b.id === id && b.year === year);
        const progressVal = Number(currentYearTotals?.[key] || 0);
        const progress = Number.isFinite(progressVal) ? progressVal : 0;
        const status = unlocked ? 'unlocked' : 'locked';
        const metricTitle = key.replace(/_/g, ' ').replace(/\b\w/g, ch => ch.toUpperCase());
        const progressDisplay = key === 'hours' ? progress.toFixed(1) : Math.max(0, progress).toLocaleString();
        const remaining = Math.max(0, threshold - progress);
        const unlockUnit = key === 'hours'
          ? `${remaining.toFixed(2)} hours to unlock in ${year}`
          : `${Math.round(remaining).toLocaleString()} ${metricTitle.toLowerCase()} to unlock in ${year}`;
        if (unlocked) {
          return `<div class="badge-history-item achieved" data-badge-key="${buildBadgeStorageKey({ id, year, scope: 'yearly' }) || ''}">
  <div class="badge-history-name">${label}</div>
  <div class="badge-history-note">${unlocked.message}</div>
</div>`;
        }
        return `<div class="badge-card ${status}" data-badge-key="${buildBadgeStorageKey({ id, year, scope: 'yearly' }) || ''}">
  <div class="badge-count">
    ${progressDisplay}
    <small>${metricTitle}</small>
  </div>
  <div class="badge-info"><h4>${label}</h4><p>${unlockUnit}</p></div>
</div>`;
      }).join('');

      const cumulativeMarkup = cumulativeThresholds.map(([id, { label, key, threshold }])=>{
        const unlocked = badges.find(b => b && b.id === id && b.scope === 'lifetime');
        const progressVal = Number(lifetimeTotals?.[key] || 0);
        const progress = Number.isFinite(progressVal) ? progressVal : 0;
        const metricTitle = key.replace(/_/g, ' ').replace(/\b\w/g, ch => ch.toUpperCase());
        const progressDisplay = key === 'hours' ? progress.toFixed(1) : Math.max(0, progress).toLocaleString();
        if (!unlocked && progress < threshold) return '';
        const thresholdLabel = key === 'hours'
          ? `${threshold.toLocaleString()} lifetime hours!`
          : `${threshold.toLocaleString()} lifetime ${metricTitle.toLowerCase()}!`;
        return `<div class="badge-history-item achieved" data-badge-key="${buildBadgeStorageKey({ id, scope: 'lifetime' }) || ''}">
  <div class="badge-history-name">${label}</div>
  <div class="badge-history-note">🏅 ${thresholdLabel}</div>
</div>`;
      }).filter(Boolean).join('');

      const recordsMarkup = records.map(({ def, best }) => {
        const iso = best.row?.work_date || best.row?.date || '—';
        return `<div class="badge-history-item achieved">
  <span class="badge-history-value">${def.format(best.value)}</span>
  <small>${def.label}</small>
  <div class="badge-history-note">${iso}</div>
</div>`;
      }).join('');

      container.innerHTML = [
        section(`${year} milestones`, yearlyMarkup || '<p class="muted">No yearly milestones defined.</p>'),
        section('Lifetime milestones (cumulative)', cumulativeMarkup || '<p class="muted">Future cumulative unlocks stay hidden until earned.</p>'),
        section('All-time records', recordsMarkup || '<p class="muted">No records yet.</p>')
      ].join('');

      const historyYears = Object.keys(totals)
        .map(y => Number(y))
        .filter(y => y && y !== year)
        .sort((a,b) => b - a);

      if (toggleBtn){
        toggleBtn.style.display = historyYears.length ? '' : 'none';
        toggleBtn.textContent = showMilestoneHistory ? 'Hide previous years' : 'Show previous years';
        toggleBtn.onclick = ()=>{
          showMilestoneHistory = !showMilestoneHistory;
          renderYearlyBadges();
        };
      }

      if (historyContainer){
        if (!showMilestoneHistory || !historyYears.length){
          historyContainer.style.display = 'none';
          historyContainer.innerHTML = '';
        } else {
          const historyMarkup = historyYears.map(y => {
            const stats = totals[y] || { parcels:0, letters:0, hours:0 };
            const entries = Object.entries(YEARLY_THRESHOLDS).map(([id, { label, key, threshold }]) => {
              const value = Number(stats[key]) || 0;
              const unlocked = badges.find(b => b && b.id === id && b.year === y);
              const metricTitle = key.replace(/_/g, ' ').replace(/\b\w/g, ch => ch.toUpperCase());
              const remaining = Math.max(0, (threshold || 0) - value);
              const statusCls = unlocked ? 'achieved' : '';
              const note = unlocked
                ? unlocked.message
                : (threshold
                    ? (key === 'hours'
                        ? `${remaining.toFixed(2)} hours to unlock in ${y}`
                        : `${Math.round(remaining).toLocaleString()} ${metricTitle.toLowerCase()} to unlock in ${y}`)
                    : '');
              const labelBlock = unlocked ? `<div class="badge-history-note">${note}</div>` : (note ? `<div class="badge-history-note">${note}</div>` : '');
              return `<div class="badge-history-item ${statusCls}">
  <span class="badge-history-value">${Math.max(0, value).toLocaleString()}</span>
  <small>${metricTitle}</small>
  ${unlocked ? `<div class="badge-history-name">${label}</div>` : ''}
  ${labelBlock}
</div>`;
            }).join('');
            return `<div class="badge-history-year">
  <h5>${y}</h5>
  <div class="badge-history-grid">${entries}</div>
</div>`;
          }).join('');
          historyContainer.innerHTML = historyMarkup;
          historyContainer.style.display = '';
        }
      }
    }catch(err){
      console.warn('renderYearlyBadges error', err);
      container.innerHTML = '<p class="muted">Unable to load milestones.</p>';
      if (historyContainer) historyContainer.style.display = 'none';
      if (toggleBtn) toggleBtn.style.display = 'none';
    }
  }

  // Dynamic version tag with today's date (for exports)
  const VERSION_TAG = (function(){ try{ return 'v' + DateTime.now().setZone(ZONE).toFormat('yyyy-MM-dd'); }catch(_){ return 'v-current'; } })();
  function toCsv(rows){
    const headers=['work_date','route','status','start_time','depart_time','return_time','end_time','hours','office_minutes','route_minutes','parcels','letters','miles','misdelivery_count','flats_minutes','mood','notes','weather_json','created_at'];
    const lines=[headers.join(',')];
    for(const r of rows){
      const vals=headers.map(h=>{
        let v;
        if(h==='route') v='R1';
        else if (h === 'misdelivery_count') {
          const fromRow = Number(r?.misdelivery_count);
          v = Number.isFinite(fromRow) ? Math.max(0, Math.round(fromRow)) : parseMisdeliveryFromWeatherString(r?.weather_json || '');
        } else if (h === 'flats_minutes') {
          const fromRow = Number(r?.flats_minutes);
          const parsed = Number.isFinite(fromRow) && fromRow >= 0 ? Math.round(fromRow) : parseFlatsMinutesFromWeatherString(r?.weather_json || '');
          v = (parsed == null ? '' : parsed);
        } else v=r[h];
        if(v==null) return '';
        const s=String(v).replace(/"/g,'""');
        return /[",\n]/.test(s)? '"'+s+'"': s;
      });
      lines.push(vals.join(','));
    }
    return lines.join('\n');
  }

  $('exportCsv').addEventListener('click', async ()=>{ const rows = allRows.length? allRows : await fetchEntries(); const blob=new Blob([toCsv(rows)],{type:'text/csv'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=`route-stats-all_${VERSION_TAG}.csv`; a.click(); });
  $('exportCsvFiltered').addEventListener('click', async ()=>{ const rows = applySearch(allRows.length? allRows : await fetchEntries()); const blob=new Blob([toCsv(rows)],{type:'text/csv'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=`route-stats-filtered_${VERSION_TAG}.csv`; a.click(); });

  const showUidBtn=$('showUid');
  showUidBtn?.addEventListener('click', async ()=>{ const { data:{ user } } = await sb.auth.getUser(); if(!user){ alert('No session. Use Link devices.'); return; } alert(`Current user id (account key):\n${user.id}\n\nEntries are filtered by this id.`); });

  const importFile=$('importFile'); $('importCsv')?.addEventListener('click', ()=> importFile.click());
  importFile?.addEventListener('change', async ()=>{
    const file=importFile.files?.[0]; if(!file) return; const text=await file.text();
    const lines=text.split(/\r?\n/).filter(Boolean); if(lines.length<2){ alert('CSV is empty'); return; }
    const headers=lines[0].split(',').map(h=> h.trim().replace(/^"|"$/g,'')); const idx=(n)=> headers.indexOf(n);
    const splitCsv=(row)=> row.split(/,(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)/); const unq=(v)=> (/^".*"$/.test(v)? v.slice(1,-1).replace(/""/g,'"') : v);
    const { data:{ user } } = await sb.auth.getUser(); if(!user){ alert('No session. Use Link devices.'); return; }
    const rows=[]; for(let i=1;i<lines.length;i++){ const cols=splitCsv(lines[i]); const get=(name)=> unq(cols[idx(name)] ?? ''); const misRaw = +(get('misdelivery_count')||0); const misCount = Number.isFinite(misRaw) && misRaw > 0 ? Math.round(misRaw) : 0; const flatsRaw = +(get('flats_minutes')||0); const flatsMinutes = Number.isFinite(flatsRaw) && flatsRaw >= 0 ? Math.round(flatsRaw) : null; let weatherJson = get('weather_json')||null; if (misCount > 0 && !/Misdelivery:/i.test(String(weatherJson||''))) weatherJson = weatherJson ? `${weatherJson} · Misdelivery:${misCount}` : `Misdelivery:${misCount}`; if (flatsMinutes != null && !/FlatsTime:/i.test(String(weatherJson||''))) weatherJson = weatherJson ? `${weatherJson} · FlatsTime:${flatsMinutes}` : `FlatsTime:${flatsMinutes}`; const r={ user_id:user.id, work_date:get('work_date'), route:'R1', status:get('status')||'worked', start_time:get('start_time')||null, depart_time:get('depart_time')||null, return_time:get('return_time')||null, end_time:get('end_time')||null, hours:+(get('hours')||0)||null, office_minutes:get('office_minutes')||null, route_minutes:get('route_minutes')||null, parcels:+(get('parcels')||0)||0, letters:+(get('letters')||0)||0, miles:+(get('miles')||0)||0, mood:get('mood')||null, notes:get('notes')||null, weather_json:weatherJson }; if(r.work_date) rows.push(r); }
    if(!rows.length){ alert('No rows detected'); return; }
    const chunk=200; for(let i=0;i<rows.length;i+=chunk){ const slice=rows.slice(i,i+chunk); const { error } = await sb.from('entries').insert(slice); if(error){ alert('Import failed: '+error.message); return; } }
    const fresh = await fetchEntries();
    allRows = fresh;
    rebuildAll();
    alert(`Imported ${rows.length} rows into this account.`);
  });

  function getActiveWeekContext(workRows, now = DateTime.now().setZone(ZONE)) {
    const todayIso = now.toISODate();
    const hasTodayWorkedRow = (workRows || []).some(r => hasMeaningfulWorkedData(r, todayIso));
    const activeDay = hasTodayWorkedRow ? now : now.minus({ days: 1 });
    const weekStart = startOfWeekMonday(activeDay);
    const activeDayIndex = activeDay < weekStart ? -1 : (activeDay.weekday + 6) % 7;
    return {
      todayIso,
      hasTodayWorkedRow,
      activeDay,
      activeEnd: activeDay.endOf('day'),
      activeDayIndex
    };
  }

  function hasMeaningfulWorkedData(row, iso = null) {
    if (!row || row.status === 'off') return false;
    if (iso && row.work_date !== iso) return false;
    if (normalizeHoursValue(row.hours) > 0) return true;
    if (normalizeHoursValue(row.office_minutes) > 0) return true;
    if (routeAdjustedHours(row) > 0) return true;
    if ((+row.parcels || 0) > 0) return true;
    if ((+row.letters || 0) > 0) return true;
    return false;
  }

  function buildSnapshot(rows){
    rows = filterRowsForView(rows||[]);
    const today=DateTime.now().setZone(ZONE);
    const dow=today.weekday%7; // 0=Sun
    const workRows=rows.filter(r=>r.status!=='off');
    const { activeDay, activeEnd, activeDayIndex } = getActiveWeekContext(workRows, today);
    const hasTodayWorkedRow = workRows.some(r => hasMeaningfulWorkedData(r, today.toISODate()));
    const prediction = buildPredictionRecord(workRows, { now: today });
    const predictedTotalHours = prediction?.predicted?.totalHours ?? null;
    const todayRow = prediction?.row || null;
    const dismissedResiduals = loadDismissedResiduals(parseDismissReasonInput);
    const dismissedSet = new Set((dismissedResiduals || []).map(item => item?.iso).filter(Boolean));
    expEnd.textContent = prediction?.predicted?.endTime || '—';
    expMeta.textContent = `${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][dow]} avg ${predictedTotalHours ? predictedTotalHours.toFixed(2)+'h':'—'}`;
    if (routeExpectedEl && routeExpectedMeta && routeHitMissEl && routeHitMissMeta) {
      const model = getResidualModel(workRows);
      const hasModel = !!(model && Number.isFinite(model.a) && Number.isFinite(model.bp) && Number.isFinite(model.bl));
      const routeResidualEntry = hasModel && prediction?.iso
        ? (model.residuals || []).find(r => r?.iso === prediction.iso) || null
        : null;
      const routeModelPredictedMinutes = routeResidualEntry
        ? Math.round(routeResidualEntry.predMin)
        : ((hasModel && todayRow)
            ? (() => {
                const parcels = +todayRow.parcels || 0;
                const letters = +todayRow.letters || 0;
                if (parcels <= 0 && letters <= 0) return null;
                return Math.round(model.a + model.bp * parcels + model.bl * letters);
              })()
            : null);
      const predictedRouteHours = Number.isFinite(routeModelPredictedMinutes)
        ? (routeModelPredictedMinutes / 60)
        : (prediction?.predicted?.routeHours ?? null);
      const predictedRouteMin = Number.isFinite(predictedRouteHours) ? Math.round(predictedRouteHours * 60) : null;
      const actualRouteMin = routeResidualEntry
        ? Math.round(routeResidualEntry.routeMin)
        : (todayRow ? routeAdjustedMinutes(todayRow) : null);
      if (Number.isFinite(actualRouteMin) && actualRouteMin > 0) {
        scorePreShiftRouteForecast(prediction?.iso, actualRouteMin);
      }
      const routeResidualMin = (Number.isFinite(predictedRouteMin) && Number.isFinite(actualRouteMin))
        ? Math.round(actualRouteMin - predictedRouteMin)
        : null;
      const routeHitMiss = routeResidualMin == null ? null : (Math.abs(routeResidualMin) <= 15 ? 'Hit' : 'Miss');
      routeExpectedEl.textContent = Number.isFinite(predictedRouteMin) ? `${(predictedRouteMin / 60).toFixed(2)}h` : '—';
      routeExpectedMeta.textContent = hasModel && Number.isFinite(routeModelPredictedMinutes)
        ? `Route model · R² ${(Math.max(0, Math.min(1, model.r2 || 0)) * 100).toFixed(0)}%`
        : (Number.isFinite(predictedRouteMin) ? 'Weekday avg fallback' : 'Route model pending');

      if (!Number.isFinite(actualRouteMin) || routeResidualMin == null) {
        routeHitMissEl.textContent = '—';
        routeHitMissMeta.textContent = 'No route result logged';
      } else {
        const deltaClass = routeHitMiss === 'Hit' ? 'eval-good' : 'eval-bad';
        const deltaPrefix = routeResidualMin > 0 ? '+' : '';
        routeHitMissEl.textContent = `${(actualRouteMin / 60).toFixed(2)}h`;
        routeHitMissMeta.innerHTML = `<span class="${deltaClass}">${routeHitMiss || 'Δ'} ${deltaPrefix}${routeResidualMin}m</span> · Pred ${(predictedRouteMin / 60).toFixed(2)}h`;
      }
      routeHitMissEl.title = Number.isFinite(routeResidualMin)
        ? `Route residual ${routeResidualMin > 0 ? '+' : ''}${routeResidualMin}m (actual minus predicted)`
        : 'No route result logged yet';
    }
    if (routeHitMissTile) {
      const iso = prediction?.iso || null;
      const routeModel = getResidualModel(workRows);
      const isDismissedRoute = !!(iso && dismissedSet.has(iso));
      const canTagRoute = !!(iso && todayRow && routeModel && Number.isFinite(routeAdjustedMinutes(todayRow)) && !isDismissedRoute);
      routeHitMissTile.style.cursor = canTagRoute ? 'pointer' : '';
      routeHitMissTile.title = canTagRoute
        ? 'Click for Tag route residual, Open Diagnostics, or Read full notes'
        : (isDismissedRoute ? 'Already tagged/dismissed. Reinstate from Manage dismissed to tag this route residual again.' : 'No route-model result available yet');
      if (routeHitMissMeta && canTagRoute) {
        routeHitMissMeta.innerHTML += ` <span class="muted">· Click to tag route residual</span>`;
      }
      routeHitMissTile.onclick = async (event) => {
        if (!canTagRoute || !iso) return;
        if (event.target.closest('button,a,input,select,textarea')) return;
        const noteText = (todayRow?.notes || '').trim();
        const choice = window.prompt(
          `Route model result for ${iso}\n\nChoose action:\n1 = Tag route residual\n2 = Open Diagnostics\n3 = Read full`,
          '1'
        );
        if (!choice) return;
        const normalized = choice.trim().toLowerCase();
        if (normalized === '1' || normalized === 'tag' || normalized === 'dismiss') {
          await triggerTagDismissForIso(allRows || rows || [], iso);
          return;
        }
        if (normalized === '2' || normalized === 'diag' || normalized === 'diagnostics') {
          try{ document.getElementById('diagnosticsCard')?.scrollIntoView({ behavior:'smooth', block:'start' }); }catch(_){ }
          return;
        }
        if (normalized === '3' || normalized === 'read' || normalized === 'notes') {
          window.alert(noteText || 'No notes recorded for this day.');
        }
      };
    }
    // Enable click-to-toggle help on snapshot tiles (once)
    (function enableTileHelp(){
      try{
        const pairs = [
          { id:'badgeVolume', help:'helpVolume' },
          { id:'badgeRouteEff', help:'helpRouteEff' },
          { id:'badgeOverall', help:'helpOverall' },
        ];
        pairs.forEach(p => {
          const badge = document.getElementById(p.id);
          const help = document.getElementById(p.help);
          const tile = badge?.closest('.stat');
          if (!badge || !help || !tile) return;
          if (tile.dataset.helpReady) return; // attach once
          tile.dataset.helpReady = '1';
          tile.style.cursor = 'pointer';
          tile.setAttribute('tabindex','0');
          const toggle = ()=>{ help.style.display = (help.style.display==='none'||!help.style.display)? 'block':'none'; };
          tile.addEventListener('click', (e)=>{
            // ignore clicks on links/buttons inside
            if (e.target.closest('button,a,input,select,textarea')) return;
            toggle();
          });
          tile.addEventListener('keydown', (e)=>{ if (e.key==='Enter'||e.key===' '){ e.preventDefault(); toggle(); } });
        });
      }catch(_){ }
    })();

    // Badges (volume, route eff, overall) — align with leaderboard (all worked days, learned letter weight)
    const letterW = CURRENT_LETTER_WEIGHT || 0.33;
    const volMetric = (r)=> combinedVolume(r.parcels||0, r.letters||0, letterW);
    const vols = workRows.map(volMetric);
    const v = todayRow ? volMetric(todayRow) : null;
    const rank = (arr,x)=>{
      const s=[...arr].sort((a,b)=>a-b);
      let idx = s.findIndex(n=> x <= n);
      if (idx < 0) idx = s.length - 1;
      return (idx + 1) / s.length;
    };
    const volScore10 = vols.length? Math.round(rank(vols,v)*10) : null;
    const badgeVolumeToday = document.getElementById('badgeVolumeToday');
    if (volScore10==null) badgeVolume.textContent = '—'; else badgeVolume.textContent = `${volScore10}/10`;
    if (badgeVolumeToday){
      if (Number.isFinite(v) && v > 0){
        badgeVolumeToday.style.display = 'inline';
        badgeVolumeToday.textContent = `vol today: ${v.toFixed(1)}`;
      } else {
        badgeVolumeToday.style.display = 'none';
        badgeVolumeToday.textContent = '—';
      }
    }
    try{
    if (vols.length && Number.isFinite(v) && v > 0){
        const s=[...vols].sort((a,b)=>a-b); const min=s[0], max=s[s.length-1];
        const mid = Math.floor(s.length/2); const med = s.length%2? s[mid] : (s[mid-1]+s[mid])/2;
        const pct = Math.round(rank(vols,v)*100);
        const volTip = `Volume today: ${v.toFixed(1)} (parcels + ${letterW.toFixed(2)}×letters)\nScore: ${volScore10}/10 ≈ ${pct}th percentile of ${vols.length} worked day(s)\nRange: min ${min.toFixed(1)} • median ${med.toFixed(1)} • max ${max.toFixed(1)}`;
        badgeVolume.title = volTip;
        try{ const tile = badgeVolume.closest('.stat'); if (tile) tile.title = volTip; }catch(_){ }
        const hv = document.getElementById('helpVolume');
        if (hv) hv.textContent = `Rank (all-time): ${volScore10}/10 (~${pct}th percentile). Today ${v.toFixed(1)}; min ${min.toFixed(1)}, median ${med.toFixed(1)}, max ${max.toFixed(1)}.`;
      } else {
        badgeVolume.title = 'No current-day volume logged yet';
        try{ const tile = badgeVolume.closest('.stat'); if (tile) tile.title = 'No current-day volume logged yet'; }catch(_){ }
        const hv = document.getElementById('helpVolume');
        if (hv) hv.textContent = 'No current-day volume logged yet.';
      }
    }catch(_){ }
    const rhs = workRows
      .filter(r=> dowIndex(r.work_date)===dow)
      .map(r=> routeAdjustedHours(r))
      .filter(n=>n>0);
    const rteAvg = rhs.length? (rhs.reduce((a,b)=>a+b,0)/rhs.length) : null;
    const todayRoute = workRows[0]? routeAdjustedHours(workRows[0]) : null;
    const rteScore = (rteAvg && todayRoute!=null && rteAvg>0)? Math.max(0, Math.min(10, Math.round((1 - (todayRoute - rteAvg)/Math.max(1,rteAvg))*10))) : 0;
    badgeRouteEff.textContent = `${rteScore}/10`;
    try{
      const deltaPct = (rteAvg && todayRoute!=null && rteAvg>0)? Math.round(((todayRoute - rteAvg)/rteAvg)*100) : null;
      const adjNote = `adjusted −${boxholderAdjMinutes(workRows[0])||0}m (≈${(boxholderAdjMinutes(workRows[0])||0)/60}h) for boxholders`;
      badgeRouteEff.title = `Route minutes (adjusted): ${todayRoute!=null?Math.round(todayRoute):'—'} vs weekday avg ${rteAvg!=null?Math.round(rteAvg):'—'}\nΔ vs avg: ${deltaPct==null?'—':(deltaPct>=0?('+'+deltaPct):('−'+Math.abs(deltaPct)))}%\nScore: ${rteScore}/10 (higher is better)\nNote: ${adjNote}`;
      const hr = document.getElementById('helpRouteEff');
      if (hr){
        hr.innerHTML = `Adjusted route min vs weekday avg.<br>Today ${todayRoute!=null?Math.round(todayRoute):'—'} vs avg ${rteAvg!=null?Math.round(rteAvg):'—'}. Score ${rteScore}/10.
          <br><button id=\"linkRouteEffDetails\" class=\"ghost btn-compact\" type=\"button\">Open Weekly Compare</button>`;
        setTimeout(()=>{
          const btn = document.getElementById('linkRouteEffDetails');
          if (btn){ btn.onclick = (e)=>{ e.preventDefault(); try{ document.getElementById('mixVizCard')?.scrollIntoView({ behavior:'smooth', block:'start' }); }catch(_){ } }; }
        },0);
      }
    }catch(_){ }
    const totToday = prediction?.actual?.totalHours ?? 0; const exp = predictedTotalHours || 0; const overallScore = exp>0? Math.max(0, Math.min(10, Math.round((1 - (totToday - exp)/Math.max(1,exp))*10))) : 0; badgeOverall.textContent = `${overallScore}/10`;
    try{
      const deltaPctTot = exp>0? Math.round(((totToday - exp)/exp)*100) : null;
      badgeOverall.title = `Total hours: ${totToday.toFixed(2)} vs expected ${exp?exp.toFixed(2):'—'} (weekday avg)\nΔ vs expected: ${deltaPctTot==null?'—':(deltaPctTot>=0?('+'+deltaPctTot):('−'+Math.abs(deltaPctTot)))}%\nScore: ${overallScore}/10 (higher is better)`;
      const ho = document.getElementById('helpOverall');
      if (ho) ho.textContent = `Total hours vs weekday expected. Today ${totToday.toFixed(2)}h vs exp ${exp?exp.toFixed(2)+'h':'—'}. Score ${overallScore}/10.`;
    }catch(_){ }

    const tripRaw = todayRow ? parseSecondTripFromRow(todayRow) : null;
    const evalHourly = getHourlyRateFromEval();
    let extraTrip = null;
    if (tripRaw){
      const miles = Math.max(0, +tripRaw.m || 0);
      const actual = Math.max(0, +tripRaw.t || 0);
      const emaRaw = (tripRaw.e!=null && tripRaw.e!=='') ? +tripRaw.e : NaN;
      const emaVal = Number.isFinite(emaRaw) && emaRaw >= 0 ? emaRaw : readStoredEma();
      if ((miles > 0) || (actual > 0)){
        const paidMinutes = miles * 2;
        const gas = miles * emaVal;
        const timePay = evalHourly!=null ? (paidMinutes/60) * evalHourly : null;
        const payout = gas + (timePay || 0);
        extraTrip = {
          miles,
          actual,
          ema: emaVal,
          paidMinutes,
          gas,
          timePay,
          payout
        };
      }
    }

    try{
      const tile = document.getElementById('extraTripTodayTile');
      const valEl = document.getElementById('extraTripTodayVal');
      const metaEl = document.getElementById('extraTripTodayMeta');
      if (tile && valEl && metaEl){
        if (!extraTrip){
          tile.style.display = 'none';
        } else {
          tile.style.display = '';
          valEl.textContent = `$${extraTrip.payout.toFixed(2)}`;
          const metaParts = [];
          metaParts.push(`${extraTrip.miles.toFixed(1)} mi`);
          metaParts.push(`Paid ${extraTrip.paidMinutes.toFixed(0)}m`);
          if (extraTrip.actual > 0) metaParts.push(`Actual ${extraTrip.actual.toFixed(0)}m`);
          metaParts.push(`Gas $${extraTrip.gas.toFixed(2)}`);
          if (extraTrip.timePay != null) metaParts.push(`Time $${extraTrip.timePay.toFixed(2)}`);
          metaEl.textContent = metaParts.join(' · ');
          tile.title = `Miles ${extraTrip.miles.toFixed(2)} · Paid ${extraTrip.paidMinutes.toFixed(0)}m · Actual ${extraTrip.actual.toFixed(0)}m · EMA $${extraTrip.ema.toFixed(2)}/mi`;
        }
      }
    }catch(_){ }

    try{
      const tile = document.getElementById('todayHourlyTile');
      const valEl = document.getElementById('todayHourlyRate');
      const metaEl = document.getElementById('todayHourlyMeta');
      if (tile && valEl && metaEl){
        if (evalHourly == null || !(totToday > 0)){
          tile.style.display = 'none';
        } else {
          const basePay = evalHourly * totToday;
          const extraPay = extraTrip ? extraTrip.payout : 0;
          const runRate = (basePay + extraPay) / Math.max(totToday, 0.01);
          tile.style.display = '';
          valEl.textContent = `$${runRate.toFixed(2)}`;
          const metaParts = [`Base $${basePay.toFixed(2)}`];
          if (extraPay > 0){
            metaParts.push(`Extra $${extraPay.toFixed(2)}`);
          }
          metaParts.push(`${totToday.toFixed(2)}h`);
          metaEl.textContent = metaParts.join(' · ');
          const lines = [`Base pay (est.): $${basePay.toFixed(2)} for ${totToday.toFixed(2)}h (@ $${evalHourly.toFixed(2)}/h)`];
          if (extraTrip){
            const timeLine = extraTrip.timePay != null ? `Time $${extraTrip.timePay.toFixed(2)}` : null;
            const extras = [`Gas $${extraTrip.gas.toFixed(2)}`];
            if (timeLine) extras.push(timeLine);
            lines.push(`Extra trip payout: $${extraTrip.payout.toFixed(2)} (${extras.join(' + ')})`);
          }
          tile.title = lines.join('\n');
        }
      }
    }catch(_){ }

    // ===== Weekly tiles (Monday-based) =====
    const calendarWeekStart = startOfWeekMonday(today);
    const calendarWeekEnd = hasTodayWorkedRow
      ? today.endOf('day')
      : today.minus({ days: 1 }).endOf('day');
    const weekStart = calendarWeekStart;
    const weekEnd   = calendarWeekEnd;
    const prevWeekStart = startOfWeekMonday(today.minus({weeks:1}));
    const prevWeekEnd   = endOfWeekSunday(today.minus({weeks:1}));
    const priorWeekStart = startOfWeekMonday(today.minus({weeks:2}));
    const priorWeekEnd   = endOfWeekSunday(today.minus({weeks:2}));

    const inRange=(r,from,to)=>{ const d=DateTime.fromISO(r.work_date,{zone:ZONE}); return d>=from && d<=to; };
    const sum=(arr,fn)=>arr.reduce((t,x)=>t+(fn(x)||0),0);

    const thisW = workRows.filter(r=> inRange(r,weekStart,weekEnd));
    const lastW = workRows.filter(r=> inRange(r,prevWeekStart,prevWeekEnd));
    const priorW= workRows.filter(r=> inRange(r,priorWeekStart,priorWeekEnd));

    const daysWorked = arr=> arr.filter(r=> normalizeHoursValue(r.hours) > 0).length;
    const dThis = daysWorked(thisW), dLast = daysWorked(lastW), dPrior = daysWorked(priorW);

    const hThis=sum(thisW,r=>normalizeHoursValue(r.hours)), pThis=sum(thisW,r=>+r.parcels||0), lThis=sum(thisW,r=>+r.letters||0);
    const hLast=sum(lastW,r=>normalizeHoursValue(r.hours)), pLast=sum(lastW,r=>+r.parcels||0), lLast=sum(lastW,r=>+r.letters||0);
    const calendarMode = getWeeklyComparisonMode('calendar_same_range');
    const weekHoursPacket = buildWeeklyComparisonPacket('calendar_same_range', {
      currentTotal: hThis,
      referenceTotal: hLast,
      currentDays: dThis,
      referenceDays: dLast
    });
    const weekParcelsPacket = buildWeeklyComparisonPacket('calendar_same_range', {
      currentTotal: pThis,
      referenceTotal: pLast,
      currentDays: dThis,
      referenceDays: dLast
    });
    const weekLettersPacket = buildWeeklyComparisonPacket('calendar_same_range', {
      currentTotal: lThis,
      referenceTotal: lLast,
      currentDays: dThis,
      referenceDays: dLast
    });

    // Show live totals as "thisWeek / lastWeek"
    $('wkHours').textContent   = `${(hThis||0).toFixed(2)} / ${(hLast||0).toFixed(2)}`;
    $('wkParcels').textContent = `${pThis||0} / ${pLast||0}`;
    $('wkLetters').textContent = `${lThis||0} / ${lLast||0}`;
    try{
      const tileHours = document.getElementById('tileWkHours');
      const tileParcels = document.getElementById('tileWkParcels');
      const tileLetters = document.getElementById('tileWkLetters');
      const hoursSummary = formatWeeklyComparisonSummary(weekHoursPacket, { currentLabel:'This week', referenceLabel:'Last week', valueFormatter:(n)=>`${n.toFixed(2)}h` });
      const parcelsSummary = formatWeeklyComparisonSummary(weekParcelsPacket, { currentLabel:'This week', referenceLabel:'Last week', valueFormatter:(n)=>`${Math.round(n)}` });
      const lettersSummary = formatWeeklyComparisonSummary(weekLettersPacket, { currentLabel:'This week', referenceLabel:'Last week', valueFormatter:(n)=>`${Math.round(n)}` });
      if (tileHours) tileHours.title = `${calendarMode.description}\n${hoursSummary}`;
      if (tileParcels) tileParcels.title = `${calendarMode.description}\n${parcelsSummary}`;
      if (tileLetters) tileLetters.title = `${calendarMode.description}\n${lettersSummary}`;
    }catch(_){ }

    // Carry-forward percentage = last full week's % vs prior week (per-worked-day averages)
    const avgOrNull=(tot,days)=> days? tot/days : null;
    const pct=(a,b)=> (a==null||b==null||b===0)? null : ((a-b)/b)*100;

    const hCarry = pct(avgOrNull(hLast,dLast), avgOrNull(sum(priorW,r=>normalizeHoursValue(r.hours)), dPrior));
    const pCarry = pct(avgOrNull(pLast,dLast), avgOrNull(sum(priorW,r=>+r.parcels||0), dPrior));
    const lCarry = pct(avgOrNull(lLast,dLast), avgOrNull(sum(priorW,r=>+r.letters||0), dPrior));

    // ===== Advanced Weekly Metrics (Phase 1) =====
    // Day-by-day comparison Mon..today vs same weekday last week,
    // then compute weighted average and cumulative impact (percent).
    const dayIndexToday = hasTodayWorkedRow ? ((today.weekday + 6) % 7) : (((today.weekday + 6) % 7) - 1); // completed current-week days only

    // Build arrays for this week and last week by weekday index (Mon..Sun)
    const toWeekArray = (from, to) => {
      const out = Array.from({ length: 7 }, () => ({ h: 0, p: 0, l: 0 }));
      const inRange = (r) => {
        const d = DateTime.fromISO(r.work_date, { zone: ZONE });
        return d >= from && d <= to;
      };
      workRows.filter(inRange).forEach(r => {
        const d = DateTime.fromISO(r.work_date, { zone: ZONE });
        const idx = (d.weekday + 6) % 7; // Mon=0
        const h = normalizeHoursValue(r.hours);
        const p = +r.parcels || 0;
        const l = +r.letters || 0;
        out[idx].h += h; out[idx].p += p; out[idx].l += l;
      });
      return out;
    };
    const thisWeek = toWeekArray(weekStart, weekEnd);
    const lastWeek = toWeekArray(prevWeekStart, prevWeekEnd);

    // Holiday adjustment detection: if Monday of this week is an explicit off day,
    // treat Tuesday's baseline as (Mon+Tue of last week). Controlled by flag.
    const holidayAdjEnabled = !!(FLAGS && FLAGS.holidayAdjustments);
    // Detect holiday off-days within current week. If found, adjust the NEXT day's baseline
    const carryNext = new Set();
    if (holidayAdjEnabled) {
      try{
        const inWeek = (r)=>{ const d=DateTime.fromISO(r.work_date,{zone:ZONE}); return d>=weekStart && d<=weekEnd; };
        const isHolidayMarked = (r)=> /(^|\\b)Holiday(\\b|$)/i.test(String(r.weather_json||''));
        rows.filter(r=> r.status==='off' && inWeek(r) && isHolidayMarked(r)).forEach(r=>{
          const d=DateTime.fromISO(r.work_date,{zone:ZONE}); const idx=(d.weekday+6)%7; if (idx<6) carryNext.add(idx+1);
        });
      }catch(_){ /* ignore */ }
    }

    // Off-day detection for current week (so we don't show -100% on off days)
    const offIdxThisWeek = new Set(rows
      .filter(r => r.status === 'off' && inRange(r, weekStart, weekEnd))
      .map(r => (DateTime.fromISO(r.work_date, { zone: ZONE }).weekday + 6) % 7));

    const normalizedTotals = (key)=>{
      let curTotal = 0;
      let baseTotal = 0;
      for (let i = 0; i <= dayIndexToday && i < 7; i++){
        if (offIdxThisWeek.has(i)) continue; // skip days not worked this week
        const curVal = thisWeek[i]?.[key] || 0;
        let baseVal = lastWeek[i]?.[key] || 0;
        if (holidayAdjEnabled && carryNext && carryNext.has(i)){
          baseVal = (lastWeek[i-1]?.[key] || 0) + (lastWeek[i]?.[key] || 0);
        }
        curTotal += curVal || 0;
        baseTotal += baseVal || 0;
      }
      return { cur: curTotal, base: baseTotal };
    };

    const normHours = normalizedTotals('h');
    const normParcels = normalizedTotals('p');
    const normLetters = normalizedTotals('l');

    // Current-week target % vs last week, normalized by matched day counts
    const hTarget = pct(normHours.cur, normHours.base);
    const pTarget = pct(normParcels.cur, normParcels.base);
    const lTarget = pct(normLetters.cur, normLetters.base);

    // Weekly pills should reflect the live week-to-date comparison (no smoothing).
    const dh = hTarget;
    const dp = pTarget;
    const dl = lTarget;

    const fmt = p => {
      if (p == null) return '—';
      const rounded = Math.round(p);
      return rounded >= 0 ? `↑ ${rounded}%` : `↓ ${Math.abs(rounded)}%`;
    };

    const setPill=(el,delta)=>{
      el.textContent = fmt(delta);
      el.className = 'pill';
      const { fg } = colorForDelta(delta || 0);
      el.style.color = fg || 'var(--text)';
      el.style.background = 'transparent';
      el.style.borderColor = 'transparent';
    };
    setPill($('wkHoursDelta'),   dh);
    setPill($('wkParcelsDelta'), dp);
    setPill($('wkLettersDelta'), dl);

    // Extra trip weekly totals
    const extraMilesEl = document.getElementById('extraMilesWeekVal');
    const extraTimeEl = document.getElementById('extraTimeWeekVal');
    const extraPayoutEl = document.getElementById('extraPayoutWeekVal');
    const extraTiles = [document.getElementById('extraMilesWeek'), document.getElementById('extraTimeWeek'), document.getElementById('extraPayoutWeek')];
    const tripsThisWeek = (rows||[]).map(r=> ({ row:r, data: parseSecondTripFromRow(r) }))
      .filter(entry => entry.data && inRange(entry.row, weekStart, weekEnd));
    if (!tripsThisWeek.length){
      extraTiles.forEach(el=>{ if (el) el.style.display=''; });
      if (extraMilesEl) extraMilesEl.textContent = '0 mi';
      if (extraTimeEl){
        extraTimeEl.textContent = '0 min';
        extraTimeEl.title = 'No extra trips logged yet';
      }
      if (extraPayoutEl){
        extraPayoutEl.textContent = '$0.00';
        extraPayoutEl.title = 'No extra trips logged yet';
      }
    } else {
      const totalMiles = tripsThisWeek.reduce((sum, entry)=> sum + (+entry.data.m || 0), 0);
      const totalActual = tripsThisWeek.reduce((sum, entry)=> sum + (+entry.data.t || 0), 0);
      const totalPaid = tripsThisWeek.reduce((sum, entry)=> sum + ((+entry.data.m || 0) * 2), 0);
      const totalGas = tripsThisWeek.reduce((sum, entry)=>{
        const miles = +entry.data.m || 0;
        const emaRaw = entry.data?.e;
        const ema = Number.isFinite(+emaRaw) && +emaRaw >= 0 ? +emaRaw : readStoredEma();
        return sum + (miles * ema);
      }, 0);
      const hourlyRate = getHourlyRateFromEval();
      const timeComp = hourlyRate!=null ? (totalPaid/60) * hourlyRate : null;
      const payout = (timeComp!=null ? timeComp : 0) + totalGas;

      if (extraTiles[0]) extraTiles[0].style.display = '';
      if (extraTiles[1]) extraTiles[1].style.display = '';
      if (extraTiles[2]) extraTiles[2].style.display = '';

      if (extraMilesEl) extraMilesEl.textContent = `${totalMiles.toFixed(1)} mi`;
      if (extraTimeEl) {
        const paidNote = totalPaid.toFixed(0);
        extraTimeEl.textContent = `${totalActual.toFixed(0)} min`;
        extraTimeEl.title = `Actual minutes: ${totalActual.toFixed(0)} · Paid minutes: ${paidNote}`;
      }
      if (extraPayoutEl){
        extraPayoutEl.textContent = `$${payout.toFixed(2)}`;
        extraPayoutEl.title = timeComp!=null
          ? `Gas: $${totalGas.toFixed(2)} · Time pay: $${timeComp.toFixed(2)}`
          : `Gas: $${totalGas.toFixed(2)} · Add salary in Settings to include paid time`; 
      }
    }

    const dailyDeltas = (key) => {
      const arr = [];
      for (let i = 0; i <= dayIndexToday && i < 7; i++) {
        const cur = offIdxThisWeek.has(i) ? null : thisWeek[i][key];
        let base = lastWeek[i][key];
        if (holidayAdjEnabled && carryNext.has(i)) {
          // Baseline for day after a holiday off-day = last week (prev day + this day)
          base = ((lastWeek[i-1]?.[key] || 0) + (lastWeek[i]?.[key] || 0));
        }
        arr.push(cur == null ? null : pct(cur || 0, base || 0));
      }
      return arr; // may include nulls
    };
    const dH = dailyDeltas('h');
    const dP = dailyDeltas('p');
    const dL = dailyDeltas('l');

    const weightedAvg = (arr) => {
      let s = 0, wsum = 0;
      for (let i = 0; i < arr.length; i++) {
        const v = arr[i]; if (v == null || !isFinite(v)) continue;
        const w = i + 1; s += v * w; wsum += w;
      }
      return wsum ? (s / wsum) : null;
    };
    const cumulative = (arr) => {
      let s = 0, seen = false;
      for (const v of arr) { if (v == null || !isFinite(v)) continue; s += v; seen = true; }
      return seen ? s : null;
    };

    const advH = weightedAvg(dH);
    const advP = weightedAvg(dP);
    const advL = weightedAvg(dL);
    const cumH = cumulative(dH);
    const cumP = cumulative(dP);
    const cumL = cumulative(dL);

    // Same-Count Weekly Average: compare N worked days this week vs first N worked days last week
    function sameCountDelta(key){
      const cur = [];
      for (let i = 0; i <= dayIndexToday && i < 7; i++){
        const v = thisWeek[i]?.[key] || 0; if (v>0) cur.push(v);
      }
      const N = cur.length;
      const prior = [];
      for (let i = 0; i < 7; i++){
        const v = lastWeek[i]?.[key] || 0; if (v>0) prior.push(v);
      }
      const M = prior.length;
      if (!N || !M) return { delta:null, n:N, m:M, avgThis:null, avgLast:null };
      const nUse = Math.min(N, M);
      const sumArr = a => a.reduce((t,x)=>t+(+x||0),0);
      const avgThis = sumArr(cur) / N;
      const avgLast = sumArr(prior.slice(0, nUse)) / nUse;
      const delta = pct(avgThis, avgLast);
      return { delta, n:N, m:M, avgThis, avgLast };
    }
    const scH = sameCountDelta('h');
    const scP = sameCountDelta('p');
    const scL = sameCountDelta('l');

    // Display as combined cue: prefer weighted average; fallback to cumulative
    const pick = (sc, w, c) => (sc!=null ? sc : (w != null ? w : c));
    setPill($('advHoursTrend'),   pick(scH.delta, advH, cumH));
    setPill($('advParcelsTrend'), pick(scP.delta, advP, cumP));
    setPill($('advLettersTrend'), pick(scL.delta, advL, cumL));

    // ===== Populate Weekly Hours Details panel =====
    try {
      const panelBody = document.getElementById('wkHoursDetailsBody');
      if (panelBody) {
        // Use precomputed Mon..Sun buckets from Advanced Weekly Metrics
        
        const dNames = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
        const rowsHtml = [];
        let tThis = 0, tLast = 0;
        for (let i = 0; i < 7; i++) {
          const cur = (i <= dayIndexToday) ? (offIdxThisWeek.has(i) ? null : (thisWeek[i]?.h || 0)) : null; // only Mon..today for this week; off-day shows as null
          let base = lastWeek[i]?.h || 0;
          // Calendar breakdowns show recorded values; holiday carry belongs only in trend metrics.
          if (cur != null) tThis += cur;
          if (i <= dayIndexToday) tLast += base;
          const delta = (cur == null || base === 0) ? null : ((cur - base) / base) * 100;
          const curTxt = (cur == null) ? 'Off' : cur.toFixed(2);
          const baseTxt = (base === 0) ? 'Off' : base.toFixed(2);
          const { fg } = colorForDelta(delta || 0);
          const deltaTxt = (delta == null) ? '—' : (delta >= 0 ? `↑ ${Math.round(delta)}%` : `↓ ${Math.abs(Math.round(delta))}%`);
          rowsHtml.push(`<tr><td>${dNames[i]}</td><td class="right">${curTxt}</td><td class="right">${baseTxt}</td><td class="right" style="color:${fg};white-space:nowrap">${deltaTxt}</td></tr>`);
        }
        const totalDelta = (tLast === 0) ? null : ((tThis - tLast) / tLast) * 100;
        const { fg:totFg } = colorForDelta(totalDelta || 0);
        const totalRow = `<tr><th>Total</th><th class="right">${tThis.toFixed(2)}</th><th class="right">${tLast.toFixed(2)}</th><th class="right" style="color:${totFg}">${totalDelta==null?'—':(totalDelta>=0?`↑ ${Math.round(totalDelta)}%`:`↓ ${Math.abs(Math.round(totalDelta))}%`)}</th></tr>`;

        const summaryHtml = `<small><span style=\"color:var(--muted)\">${calendarMode.label}:</span> <span style=\"color:var(--warn)\">${formatWeeklyComparisonSummary(weekHoursPacket, { currentLabel:'This week', referenceLabel:'Last week', valueFormatter:(n)=>`${n.toFixed(2)}h` })}</span></small>`;

        panelBody.innerHTML = `
          <div style=\"padding:8px 10px;border-bottom:1px solid var(--border)\">${summaryHtml}</div>
          <table style="width:100%;border-collapse:collapse">
            <thead>
              <tr><th>Day</th><th class="right">This week</th><th class="right">Last week</th><th class="right">Δ%</th></tr>
            </thead>
            <tbody>
              ${rowsHtml.join('')}
            </tbody>
            <tfoot>
              ${totalRow}
            </tfoot>
          </table>
        `;
      }
    } catch (e) {
      console.warn('Failed to populate weekly hours details', e);
    }

    // ===== Populate Weekly Parcels Details panel =====
    try {
      const panelBody = document.getElementById('wkParcelsDetailsBody');
      if (panelBody) {
        const dNames = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
        const rowsHtml = [];
        let tThis = 0, tLast = 0;
        for (let i = 0; i < 7; i++) {
          const cur = (i <= dayIndexToday) ? (offIdxThisWeek.has(i) ? null : (thisWeek[i]?.p || 0)) : null;
          let base = lastWeek[i]?.p || 0;
          // Calendar breakdowns show recorded values; holiday carry belongs only in trend metrics.
          if (cur != null) tThis += cur;
          if (i <= dayIndexToday) tLast += base;
          const delta = (cur == null || base === 0) ? null : ((cur - base) / base) * 100;
          const curTxt = (cur == null) ? '—' : String(cur);
          const baseTxt = String(base); // show 0 explicitly
          const { fg } = colorForDelta(delta || 0);
          const deltaTxt = (delta == null) ? '—' : (delta >= 0 ? `↑ ${Math.round(delta)}%` : `↓ ${Math.abs(Math.round(delta))}%`);
          rowsHtml.push(`<tr><td>${dNames[i]}</td><td class="right">${curTxt}</td><td class="right">${baseTxt}</td><td class="right" style="color:${fg};white-space:nowrap">${deltaTxt}</td></tr>`);
        }
        const totalDelta = (tLast === 0) ? null : ((tThis - tLast) / tLast) * 100;
        const { fg:totFg } = colorForDelta(totalDelta || 0);
        const totalRow = `<tr><th style=\"color:var(--brand)\">Total (this week vs last)</th><th class=\"right\">${tThis}</th><th class=\"right\">${tLast}</th><th class=\"right\" style=\"color:${totFg}\">${totalDelta==null?'—':(totalDelta>=0?`↑ ${Math.round(totalDelta)}%`:`↓ ${Math.abs(Math.round(totalDelta))}%`)}</th></tr>`;
        const summaryHtml = `<small><span style=\"color:var(--muted)\">${calendarMode.label}:</span> <span style=\"color:var(--warn)\">${formatWeeklyComparisonSummary(weekParcelsPacket, { currentLabel:'This week', referenceLabel:'Last week', valueFormatter:(n)=>`${Math.round(n)} parcels` })}</span></small>`;
        panelBody.innerHTML = `
          <div style=\"padding:8px 10px;border-bottom:1px solid var(--border)\">${summaryHtml}</div>
          <table style=\"width:100%;border-collapse:collapse\">
            <thead><tr><th>Day</th><th class=\"right\">This week</th><th class=\"right\">Last week</th><th class=\"right\">Δ%</th></tr></thead>
            <tbody>${rowsHtml.join('')}</tbody>
            <tfoot>${totalRow}</tfoot>
          </table>`;
      }
    } catch (e) {
      console.warn('Failed to populate weekly parcels details', e);
    }

    // ===== Populate Weekly Letters Details panel =====
    try {
      const panelBody = document.getElementById('wkLettersDetailsBody');
      if (panelBody) {
        const dNames = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
        const rowsHtml = [];
        let tThis = 0, tLast = 0;
        for (let i = 0; i < 7; i++) {
          const cur = (i <= dayIndexToday) ? (offIdxThisWeek.has(i) ? null : (thisWeek[i]?.l || 0)) : null;
          let base = lastWeek[i]?.l || 0;
          // Calendar breakdowns show recorded values; holiday carry belongs only in trend metrics.
          if (cur != null) tThis += cur;
          if (i <= dayIndexToday) tLast += base;
          const delta = (cur == null || base === 0) ? null : ((cur - base) / base) * 100;
          const curTxt = (cur == null) ? '—' : String(cur);
          const baseTxt = String(base); // show 0 explicitly
          const { fg } = colorForDelta(delta || 0);
          const deltaTxt = (delta == null) ? '—' : (delta >= 0 ? `↑ ${Math.round(delta)}%` : `↓ ${Math.abs(Math.round(delta))}%`);
          rowsHtml.push(`<tr><td>${dNames[i]}</td><td class="right">${curTxt}</td><td class="right">${baseTxt}</td><td class="right" style="color:${fg};white-space:nowrap">${deltaTxt}</td></tr>`);
        }
        const totalDelta = (tLast === 0) ? null : ((tThis - tLast) / tLast) * 100;
        const { fg:totFg } = colorForDelta(totalDelta || 0);
        const totalRow = `<tr><th style=\"color:var(--brand)\">Total (this week vs last)</th><th class=\"right\">${tThis}</th><th class=\"right\">${tLast}</th><th class=\"right\" style=\"color:${totFg}\">${totalDelta==null?'—':(totalDelta>=0?`↑ ${Math.round(totalDelta)}%`:`↓ ${Math.abs(Math.round(totalDelta))}%`)}</th></tr>`;
        const summaryHtml = `<small><span style=\"color:var(--muted)\">${calendarMode.label}:</span> <span style=\"color:var(--warn)\">${formatWeeklyComparisonSummary(weekLettersPacket, { currentLabel:'This week', referenceLabel:'Last week', valueFormatter:(n)=>`${Math.round(n)} letters` })}</span></small>`;
        panelBody.innerHTML = `
          <div style=\"padding:8px 10px;border-bottom:1px solid var(--border)\">${summaryHtml}</div>
          <table style=\"width:100%;border-collapse:collapse\">
            <thead><tr><th>Day</th><th class=\"right\">This week</th><th class=\"right\">Last week</th><th class=\"right\">Δ%</th></tr></thead>
            <tbody>${rowsHtml.join('')}</tbody>
            <tfoot>${totalRow}</tfoot>
          </table>`;
      }
    } catch (e) {
      console.warn('Failed to populate weekly letters details', e);
    }

    // ===== Populate Advanced Weekly Trend panels (H/P/L) =====
    const renderTrendPanel = (bodyId, dailyArr, weightedVal, cumulativeVal, key, sc) => {
      const body = document.getElementById(bodyId);
      if (!body) return;
      const days = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
      const rows = [];
      for (let i = 0; i <= dayIndexToday && i < 7; i++) {
        const v = dailyArr[i];
        const cur = offIdxThisWeek.has(i) ? null : (thisWeek[i]?.[key] || 0);
        let base = lastWeek[i]?.[key] || 0;
        let adjMark = '';
        if (holidayAdjEnabled && carryNext && carryNext.has(i)) { base = (lastWeek[i-1]?.[key]||0) + (lastWeek[i]?.[key]||0); adjMark=' (adj)'; }
        const pctTxt = (v == null || !isFinite(v)) ? '—' : (v >= 0 ? `↑ ${Math.round(v)}%` : `↓ ${Math.abs(Math.round(v))}%`);
        const { fg } = colorForDelta(v || 0);
        const fmt = key === 'h' ? (n)=> n.toFixed(2) : (n)=> String(n);
        const curTxt = (i <= dayIndexToday) ? (cur==null ? (key==='h'?'Off':'—') : fmt(cur)) : '—';
        const baseTxt = (key === 'h') ? ((base === 0) ? 'Off' : fmt(base)) : fmt(base);
        rows.push(`<tr><td>${days[i]}${adjMark}</td><td class="right">${curTxt}</td><td class="right">${baseTxt}</td><td class="right" style="color:${fg};white-space:nowrap">${pctTxt}</td></tr>`);
      }
      const pickUsed = (sc && sc.delta != null && isFinite(sc.delta)) ? `Weekly Avg (N=${sc.n}${(sc.m&&sc.m!==sc.n)?`, last N=${Math.min(sc.n, sc.m)}`:''})` : ((weightedVal != null && isFinite(weightedVal)) ? 'Weighted' : 'Cumulative');
      const wTxt = (weightedVal == null || !isFinite(weightedVal)) ? '—' : `${weightedVal>=0?'↑':'↓'} ${Math.abs(Math.round(weightedVal))}%`;
      const cTxt = (cumulativeVal == null || !isFinite(cumulativeVal)) ? '—' : `${cumulativeVal>=0?'↑':'↓'} ${Math.abs(Math.round(cumulativeVal))}%`;
      const sTxt = (!sc || sc.delta == null || !isFinite(sc.delta)) ? '—' : `${sc.delta>=0?'↑':'↓'} ${Math.abs(Math.round(sc.delta))}%`;
      const { fg: sFg } = colorForDelta((sc && sc.delta) || 0);
      const { fg: wFg } = colorForDelta(weightedVal || 0);
      const { fg: cFg } = colorForDelta(cumulativeVal || 0);
      body.innerHTML = `
        <table style="width:100%;border-collapse:collapse">
          <thead><tr><th>Day</th><th class=\"right\">This week</th><th class=\"right\">Baseline</th><th class=\"right\">Δ%</th></tr></thead>
          <tbody>${rows.join('')}</tbody>
          <tfoot>
            <tr><th colspan=\"3\" class=\"right\">Weekly Avg Δ% ${sc ? `<small class=\\"muted\\">(N=${sc.n}${(sc.m&&sc.m!==sc.n)?`, last N=${Math.min(sc.n, sc.m)}`:''})</small>` : ''}</th><th class=\"right\" style=\"color:${sFg}\">${sTxt}</th></tr>
            <tr><th colspan=\"3\" class=\"right\">Weighted avg Δ%</th><th class=\"right\" style=\"color:${wFg}\">${wTxt}</th></tr>
            <tr><th colspan=\"3\" class=\"right\">Cumulative Δ%</th><th class=\"right\" style=\"color:${cFg}\">${cTxt}</th></tr>
            <tr><th colspan=\"4\" class=\"right\"><small class=\"muted\">Using: ${pickUsed}</small></th></tr>
          </tfoot>
        </table>`;
    };
    try {
      renderTrendPanel('advHoursDetailsBody', dH, advH, cumH, 'h', scH);
      renderTrendPanel('advParcelsDetailsBody', dP, advP, cumP, 'p', scP);
      renderTrendPanel('advLettersDetailsBody', dL, advL, cumL, 'l', scL);
    } catch (e) {
      console.warn('Failed to populate trend panels', e);
    }

    // Today vs same-weekday baseline (worked days only)
    const todayIso = today.toISODate();
    const todaysRow = workRows.find(r => r.work_date === todayIso);
    const sameDow = workRows.filter(r => r.work_date !== todayIso && (dowIndex(r.work_date) === dow));
    // Use last same-weekday (most recent prior) as baseline instead of multi-week average
    const lastSame = sameDow.length ? sameDow[0] : null;
    const baseParcels = lastSame ? (+lastSame.parcels||0) : null;
    const baseLetters = lastSame ? (+lastSame.letters||0) : null;
    const todayParcels = todaysRow? (+todaysRow.parcels||0): null;
    const todayLetters = todaysRow? (+todaysRow.letters||0): null;
    const dayPct=(val,base)=> (val==null || !base)? null : ((val-base)/base)*100;
    const tdp=dayPct(todayParcels, baseParcels), tdl=dayPct(todayLetters, baseLetters);
    const wkNames=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    document.querySelector('#todayParcelsDelta')?.closest('.stat')?.querySelector('small.muted')?.replaceChildren(document.createTextNode(`vs last ${wkNames[dow]} (worked)`));
    document.querySelector('#todayLettersDelta')?.closest('.stat')?.querySelector('small.muted')?.replaceChildren(document.createTextNode(`vs last ${wkNames[dow]} (worked)`));
    document.querySelector('#todayOfficeDelta')?.closest('.stat')?.querySelector('small.muted')?.replaceChildren(document.createTextNode(`vs last ${wkNames[dow]} (worked)`));
    const baseOffice = lastSame ? (+lastSame.office_minutes||0) : null;
    const todayOffice = todaysRow ? (+todaysRow.office_minutes||0) : null;
    const fmtTiny=p=> p==null? '—' : (p>=0? `↑ ${p.toFixed(0)}%` : `↓ ${Math.abs(p).toFixed(0)}%`);
    const tdo=dayPct(todayOffice, baseOffice);
    $('todayParcelsDelta').textContent = fmtTiny(tdp);
    $('todayLettersDelta').textContent = fmtTiny(tdl);
    $('todayOfficeDelta').textContent = fmtTiny(tdo);
    // Minimal color-only styling for today's deltas
    (() => {
      const tp = document.getElementById('todayParcelsDelta');
      const tl = document.getElementById('todayLettersDelta');
      const to = document.getElementById('todayOfficeDelta');
      const { fg:fgP } = colorForDelta(tdp);
      const { fg:fgL } = colorForDelta(tdl);
      const { fg:fgO } = colorForDelta(tdo);
      if (tp) { tp.className='pill statDelta'; tp.style.color=fgP; tp.style.background='transparent'; tp.style.borderColor='transparent'; }
      if (tl) { tl.className='pill statDelta'; tl.style.color=fgL; tl.style.background='transparent'; tl.style.borderColor='transparent'; }
      if (to) { to.className='pill statDelta'; to.style.color=fgO; to.style.background='transparent'; to.style.borderColor='transparent'; }
    })();
}

  function buildEvalCompare(rows){
    try{
      if (!evalCompareCard) return;
      syncEvalGlobals();
      const profiles = EVAL_PROFILES || [];
      const enabled = profiles.length >= 1;
      evalCompareCard.style.display = enabled ? '' : 'none';
      if (!enabled){
        if (evalCompareSummary) evalCompareSummary.textContent = 'Add evaluation profiles in Settings.';
        return;
      }
      const activeByDateId = findActiveEvalProfileId();
      if (!evalCompareState.activeId || !getEvalProfileById(evalCompareState.activeId)){
        evalCompareState.activeId = activeByDateId || USPS_EVAL?.profileId || profiles[0].profileId;
      }
      setActiveEvalId(evalCompareState.activeId);
      const activeProfile = getEvalProfileById(evalCompareState.activeId);
      const priorProfiles = getPriorEvalProfiles(activeProfile);
      const previousProfile = getPreviousEvalProfile(evalCompareState.activeId);
      if (
        !evalCompareState.compareId ||
        evalCompareState.compareId === evalCompareState.activeId ||
        !getEvalProfileById(evalCompareState.compareId) ||
        !priorProfiles.find(p => p.profileId === evalCompareState.compareId)
      ){
        evalCompareState.compareId = previousProfile?.profileId || priorProfiles[priorProfiles.length - 1]?.profileId || null;
      }

      if (evalWindowPrimary){
        evalWindowPrimary.innerHTML = profiles.map(profile => `<option value="${profile.profileId}">${getEvalProfileDisplayName(profile)}</option>`).join('');
        if (evalCompareState.activeId) evalWindowPrimary.value = evalCompareState.activeId;
      }
      if (evalWindowCompare){
        evalWindowCompare.innerHTML = priorProfiles
          .map(profile => `<option value="${profile.profileId}">${getEvalProfileDisplayName(profile)}</option>`)
          .join('');
        if (evalCompareState.compareId && evalWindowCompare.querySelector(`option[value="${evalCompareState.compareId}"]`)){
          evalWindowCompare.value = evalCompareState.compareId;
        }
      }
      if (evalWindowRecent14) evalWindowRecent14.checked = !!evalCompareState.last14;

      if (!activeProfile){
        if (evalCompareSummary) evalCompareSummary.textContent = 'Select an evaluation window to view details.';
        return;
      }

      const scopedRows = filterRowsForView(rows || []);
      const activeMetrics = computeWindowMetrics(activeProfile, scopedRows, {
        last14: !!evalCompareState.last14,
        baselineFallbackToWindow: false
      });
      const compareProfile = evalCompareState.compareEnabled ? getEvalProfileById(evalCompareState.compareId) : null;
      const compareMetrics = compareProfile ? computeWindowMetrics(compareProfile, scopedRows, {
        last14: !!evalCompareState.last14,
        baselineFallbackToWindow: true
      }) : null;

      const modeLabel = evalCompareState.last14 ? 'Last 14 worked days' : 'Full evaluation window';
      const activeLabel = getEvalHeaderLabel(activeProfile);
      const activeDays = activeMetrics.workedDays;
      if (evalCompareSummary){
        const baselineMode =
          compareMetrics?.sampleMode === 'windowFallback'
            ? ' • Baseline uses full-window average (fewer than 14 worked days)'
            : '';
        evalCompareSummary.textContent = `${activeLabel} • ${modeLabel} • ${activeDays} worked day(s)${baselineMode}`;
      }

      const deltaText = Number.isFinite(activeMetrics.avgDeltaHoursPerDay)
        ? `${formatSigned(activeMetrics.avgDeltaHoursPerDay, 2)} hrs ${activeMetrics.avgDeltaHoursPerDay >= 0 ? 'over' : 'under'} evaluation`
        : 'No eval hours/day set';
      if (evalPrimaryDelta){
        evalPrimaryDelta.textContent = deltaText;
        evalPrimaryDelta.className = `value ${metricClassByDelta(activeMetrics.avgDeltaHoursPerDay, 'overUnder')}`;
      }
      if (evalPrimaryMeta){
        const progress = computeEvaluationProgress(activeProfile);
        const block = computeTwoWeekBlock(progress);
        const progressText = progress.hasActiveWindow
          ? `Evaluation progress: ${formatNumber(progress.progressPct, 1)}% (${progress.elapsedDays}/${progress.totalDays} days, ${progress.remainingDays} remaining)`
          : 'Evaluation progress: No active eval window';
        const blockText = block
          ? `2-week check: Block ${block.blockNumber} (${block.blockStart.toFormat('LLL d')} - ${block.blockEnd.toFormat('LLL d')}), ${block.daysRemaining} day(s) left${block.nextCheck ? ` • Next check around ${block.nextCheck.toFormat('LLL d')}` : ''}`
          : '2-week check: No active eval window';
        evalPrimaryMeta.innerHTML = `
          <span>Over-eval days: <b>${activeMetrics.overEvalDays}</b></span>
          <span>Under-eval days: <b>${activeMetrics.underEvalDays}</b></span>
          <span>Days logged: <b>${activeMetrics.workedDays}</b></span>
          <span>${progressText}</span>
          <span>${blockText}</span>
        `;
      }

      if (evalSingleGrid){
        const avgHoursCls = metricClassByDelta((activeMetrics.averages.hoursPerDay ?? 0) - (activeMetrics.evalHoursPerDay ?? 0), 'overUnder');
        evalSingleGrid.innerHTML = [
          { k:'Avg hours/worked day', v: formatMaybe(activeMetrics.averages.hoursPerDay, 2, 'h'), cls: avgHoursCls },
          { k:'Evaluated hours/day', v: formatMaybe(activeMetrics.evalHoursPerDay, 2, 'h'), cls: 'eval-neutral' },
          { k:'Effective $/hour', v: formatMoney(activeMetrics.effectiveHourly), cls: 'eval-neutral' },
          { k:'Avg volume/day', v: formatMaybe(activeMetrics.averages.volumePerDay, 1), cls: 'eval-neutral' },
          { k:'Avg parcels/day', v: formatMaybe(activeMetrics.averages.parcelsPerDay, 1), cls: 'eval-neutral' },
          { k:'Avg letters/day', v: formatMaybe(activeMetrics.averages.lettersPerDay, 1), cls: 'eval-neutral' },
          { k:'Avg flats/day', v: formatMaybe(activeMetrics.averages.flatsPerDay, 1), cls: 'eval-neutral' },
          { k:'Total hours', v: formatMaybe(activeMetrics.totals.hours, 1, 'h'), cls: 'eval-neutral' },
          { k:'Days logged', v: formatNumber(activeMetrics.workedDays, 0), cls: 'eval-neutral' },
          { k:'Evaluation pay', v: formatMoney(activeMetrics.evaluationPay, 0), cls: 'eval-neutral' },
          { k:'Volume/hour', v: formatMaybe(activeMetrics.density.volumePerHour, 2), cls: 'eval-neutral' },
          { k:'Parcels/hour', v: formatMaybe(activeMetrics.density.parcelsPerHour, 2), cls: 'eval-neutral' },
          { k:'Avg delta/day', v: formatSignedMaybe(activeMetrics.avgDeltaHoursPerDay, 2, 'h'), cls: metricClassByDelta(activeMetrics.avgDeltaHoursPerDay, 'overUnder') }
        ].map(item => `<div class="eval-box"><span class="k">${item.k}</span><span class="v ${item.cls}">${item.v}</span></div>`).join('');
      }

      const canCompare = !!compareProfile && priorProfiles.length > 0;
      if (evalCompareToggle) evalCompareToggle.style.display = priorProfiles.length > 0 ? '' : 'none';
      if (evalCompareControls) evalCompareControls.style.display = evalCompareState.compareEnabled && canCompare ? '' : 'none';
      if (evalSingleDashboard) evalSingleDashboard.style.display = (evalCompareState.compareEnabled && canCompare) ? 'none' : '';
      if (evalCompareDashboard) evalCompareDashboard.style.display = (evalCompareState.compareEnabled && canCompare) ? '' : 'none';

      if (evalCompareState.compareEnabled && canCompare && compareMetrics){
        const comparison = buildComparisonSummary(activeMetrics, compareMetrics);
        const topDelta = comparison?.topDelta?.delta;
        if (evalComparePrimaryDelta){
          evalComparePrimaryDelta.textContent = `${formatSignedMaybe(topDelta, 2, ' hrs/day')}`;
          evalComparePrimaryDelta.className = `value ${metricClassByDelta(topDelta, 'overUnder')}`;
        }
        if (evalComparePrimaryMeta){
          evalComparePrimaryMeta.innerHTML = `<span>${activeLabel} minus ${getEvalHeaderLabel(compareProfile)} (Active - Baseline)</span>`;
        }

        const paneItems = (metrics) => ([
          { label: 'Days logged', value: formatNumber(metrics.workedDays, 0) },
          { label: 'Total volume', value: formatNumber(metrics.totals.volume, 0) },
          { label: 'Total hours', value: formatMaybe(metrics.totals.hours, 1, 'h') },
          { label: 'Avg volume/day', value: formatMaybe(metrics.averages.volumePerDay, 1) },
          { label: 'Avg hours/day', value: formatMaybe(metrics.averages.hoursPerDay, 2, 'h') },
          { label: 'Avg delta/day', value: formatSignedMaybe(metrics.avgDeltaHoursPerDay, 2, 'h'), cls: metricClassByDelta(metrics.avgDeltaHoursPerDay, 'overUnder') },
          { label: 'Effective $/hour', value: formatMoney(metrics.effectiveHourly) },
          { label: 'Annual pay', value: formatMoney(metrics.profile?.annualSalary, 0) }
        ]);
        renderEvalList(evalPaneA, paneItems(compareMetrics));
        renderEvalList(evalPaneB, paneItems(activeMetrics));

        const orderedGroups = ['time', 'workload', 'efficiency', 'pay'];
        const deltaRows = orderedGroups.flatMap((group) => {
          const groupRows = (comparison?.rows || []).filter(row => row.group === group);
          return groupRows.map((row) => {
            const deltaText = formatSignedMaybe(row.delta, row.digits, row.suffix);
            const pctText = row.pct == null ? '' : ` (${formatSignedMaybe(row.pct, 1, '%')})`;
            return {
              label: `${row.label}`,
              value: `${deltaText}${pctText}`,
              cls: metricClassByDelta(row.delta, row.meaning)
            };
          });
        });
        renderEvalList(evalPaneDelta, deltaRows);
        if (evalCompareNarrative){
          evalCompareNarrative.textContent = buildEvalNarrative(comparison);
        }
        renderEvalTrendList(evalTrendList, profiles, scopedRows, { last14: !!evalCompareState.last14 });
      } else {
        renderEvalTrendList(evalTrendList, profiles, scopedRows, { last14: !!evalCompareState.last14 });
      }
    }catch(err){
      console.warn('buildEvalCompare error', err);
      if (evalCompareSummary) evalCompareSummary.textContent = 'Unable to render evaluation comparison.';
    }
  }

  function getCssVar(name, fallback){
    try{
      const raw = getComputedStyle(document.documentElement).getPropertyValue(name);
      return raw?.trim() || fallback;
    }catch(_){
      return fallback;
    }
  }

  function getBaseParcels(row){
    const base = row?.parcels_base != null ? Number(row.parcels_base) : Number(row?.parcels);
    return Number.isFinite(base) ? base : 0;
  }

  function combinedVolumeBase(row, weight){
    return combinedVolume(getBaseParcels(row), Number(row?.letters||0), weight);
  }

  function filterRowsForParser(rows, includePeak){
    const filtered = filterRowsForView(rows || []);
    if (includePeak || !PEAK_SEASON?.from || !PEAK_SEASON?.to) return filtered;
    return filtered.filter(r=> !isPeakSeasonDate(r.work_date));
  }

  function getAvailableYears(rows){
    const years = new Set();
    (rows || []).forEach(r=>{
      if (!r?.work_date) return;
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      if (d.isValid) years.add(d.year);
    });
    return Array.from(years).sort((a,b)=> b-a);
  }

  function buildPeriods(granularity, count, rows){
    const now = DateTime.now().setZone(ZONE);
    const periods = [];
    const asCount = count === 'all' ? null : Number(count || 0);
    const minDate = (rows || []).reduce((min, r)=>{
      if (!r?.work_date) return min;
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      if (!d.isValid) return min;
      return (!min || d < min) ? d : min;
    }, null) || now;

    if (granularity === 'year'){
      const startYear = asCount ? now.year - (asCount - 1) : minDate.year;
      for (let y = startYear; y <= now.year; y += 1){
        const from = DateTime.fromObject({ year: y, month:1, day:1 }, { zone: ZONE }).startOf('day');
        const to = from.endOf('year');
        periods.push({ label: String(y), from, to });
      }
      return periods;
    }

    if (granularity === 'week'){
      const start = asCount ? startOfWeekMonday(now.minus({ weeks: asCount - 1 })) : startOfWeekMonday(minDate);
      for (let cur = start; cur <= startOfWeekMonday(now); cur = cur.plus({ weeks:1 })){
        const from = startOfWeekMonday(cur);
        const to = endOfWeekSunday(cur);
        const label = from.toFormat('LLL d');
        periods.push({ label, from, to });
      }
      return periods;
    }

    const spanAcrossYears = minDate.year !== now.year;
    const start = asCount ? now.startOf('month').minus({ months: asCount - 1 }) : minDate.startOf('month');
    for (let cur = start; cur <= now.startOf('month'); cur = cur.plus({ months:1 })){
      const from = cur.startOf('month');
      const to = cur.endOf('month');
      const label = spanAcrossYears ? cur.toFormat('MMM yy') : cur.toFormat('MMM');
      periods.push({ label, from, to });
    }
    return periods;
  }

  function buildYearlySummary(rows){
    if (!yearlySummaryCard || !yearlySummaryStats || !yearlySummaryYear) return;
    const now = DateTime.now().setZone(ZONE);
    const peakConfigured = !!(PEAK_SEASON?.from && PEAK_SEASON?.to);
    if (yearlySummaryIncludePeak){
      yearlySummaryIncludePeak.disabled = !peakConfigured;
      if (!peakConfigured) yearlySummaryIncludePeak.checked = false;
    }
    const includePeak = !!yearlySummaryIncludePeak?.checked;
    const filtered = filterRowsForParser(rows, includePeak).filter(r=> r.status !== 'off' && !isVacationDate(r.work_date || r.date));
    const years = getAvailableYears(filtered);
    if (!years.length){
      yearlySummaryStats.textContent = 'No data yet.';
      return;
    }
    const current = Number(yearlySummaryYear.value) || years[0];
    if (yearlySummaryYear.options.length !== years.length || !yearlySummaryYear.value){
      yearlySummaryYear.innerHTML = years.map(y=> `<option value="${y}">${y}</option>`).join('');
      yearlySummaryYear.value = String(current);
    }

    const yearRows = filtered.filter(r=>{
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      return d.isValid && d.year === current;
    });
    const salary = USPS_EVAL?.annualSalary != null ? Number(USPS_EVAL.annualSalary) : null;
    const totals = {
      parcels: yearRows.reduce((t,r)=> t + (Number(r.parcels)||0), 0),
      letters: yearRows.reduce((t,r)=> t + (Number(r.letters)||0), 0),
      hours: yearRows.reduce((t,r)=> t + normalizeHoursValue(r.hours), 0),
      misdeliveries: yearRows.reduce((t,r)=> t + (Number(r.misdelivery_count)||0), 0)
    };
    const misdeliveryRate = totals.parcels > 0 ? (totals.misdeliveries / totals.parcels) * 100 : null;
    const monthsWithData = Math.max(0, new Set(yearRows.map(r=>{
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      return d.isValid ? d.month : null;
    }).filter(Boolean)).size);
    const proratedSalary = (salary && monthsWithData > 0) ? ((salary / 12) * monthsWithData) : null;
    const hourlyRate = (proratedSalary && totals.hours > 0) ? (proratedSalary / totals.hours) : null;

    const byMonth = Array.from({ length:12 }, (_, idx)=>({
      idx,
      label: DateTime.fromObject({ year: current, month: idx + 1, day:1 }, { zone: ZONE }).toFormat('MMM'),
      parcels: 0,
      letters: 0,
      hours: 0,
      officeHours: 0,
      routeHours: 0,
      volumeBase: 0
    }));
    const letterW = CURRENT_LETTER_WEIGHT || 0.33;
    yearRows.forEach(r=>{
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      if (!d.isValid) return;
      const bucket = byMonth[d.month - 1];
      bucket.parcels += Number(r.parcels)||0;
      bucket.letters += Number(r.letters)||0;
      bucket.hours += normalizeHoursValue(r.hours);
      bucket.officeHours += normalizeHoursValue(r.office_minutes ?? r.officeMinutes);
      bucket.routeHours += routeAdjustedHours(r);
      bucket.volumeBase += combinedVolumeBase(r, letterW);
    });
    const activeMonths = byMonth.filter(m => (m.parcels + m.letters + m.hours) > 0);
    const currentMonthIdx = (current === now.year) ? (now.month - 1) : null;
    const completedMonths = activeMonths.filter(m => m.idx !== currentMonthIdx);
    const monthPool = completedMonths.length ? completedMonths : activeMonths;
    const monthVolume = (m)=> m.parcels;
    const heaviest = monthPool.reduce((max, m)=> (monthVolume(m) > (max ? monthVolume(max) : -1)) ? m : max, null);
    const lightest = monthPool.reduce((min, m)=> (monthVolume(m) < (min ? monthVolume(min) : Infinity)) ? m : min, null);
    const efficient = monthPool.reduce((best, m)=>{
      const eff = m.volumeBase > 0 ? (m.routeHours / m.volumeBase) : null;
      if (eff == null) return best;
      if (!best) return { ...m, eff };
      return eff < best.eff ? { ...m, eff } : best;
    }, null);

    const workedDays = yearRows.filter(r=> normalizeHoursValue(r.hours) > 0).length;
    const weekKeys = new Set(yearRows.map(r=>{
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      return d.isValid ? startOfWeekMonday(d).toISODate() : null;
    }).filter(Boolean));
    const weeksWithData = weekKeys.size || 0;
    const totalOfficeHours = byMonth.reduce((t,m)=> t + m.officeHours, 0);
    const totalRouteHours = byMonth.reduce((t,m)=> t + m.routeHours, 0);
    const avgWeeklyHours = weeksWithData > 0 ? (totals.hours / weeksWithData) : null;
    const avgOfficeHours = workedDays > 0 ? (totalOfficeHours / workedDays) : null;
    const avgRouteHours = workedDays > 0 ? (totalRouteHours / workedDays) : null;

    const blocks = [
      { label:'Total parcels', value: totals.parcels.toLocaleString() },
      { label:'Misdeliveries', value: totals.misdeliveries.toLocaleString() },
      { label:'Misdelivery rate', value: misdeliveryRate != null ? `${misdeliveryRate.toFixed(2)}%` : '—' },
      { label:'Total letters', value: totals.letters.toLocaleString() },
      { label:'Total hours', value: totals.hours.toFixed(1) },
      { label:'Hourly rate (prorated)', value: hourlyRate ? `$${hourlyRate.toFixed(2)}` : '—' },
      { label:'Heaviest month (parcels)', value: heaviest ? `${heaviest.label} (${monthVolume(heaviest).toLocaleString()})` : '—' },
      { label:'Lightest month (parcels)', value: lightest ? `${lightest.label} (${monthVolume(lightest).toLocaleString()})` : '—' },
      { label:'Avg weekly hours', value: avgWeeklyHours != null ? avgWeeklyHours.toFixed(1) : '—' },
      { label:'Avg office time (per day)', value: avgOfficeHours != null ? avgOfficeHours.toFixed(2) : '—' },
      { label:'Avg route time (per day)', value: avgRouteHours != null ? avgRouteHours.toFixed(2) : '—' },
      { label:'Most efficient', value: efficient ? `${efficient.label}` : '—' }
    ];
    yearlySummaryStats.innerHTML = blocks.map(b=> `<span class="pill"><small>${b.label}</small> <b>${b.value}</b></span>`).join('');
    const note = document.getElementById('yearlySummaryNote');
    if (note){
      note.textContent = 'Hourly rate uses salary paid ÷ logged hours, so vacations/holidays can raise the rate.';
    }
  }

  function buildParserChart(rows){
    if (!parserCard || !parserGranularity || !parserCount || !parserChartCanvas) return;
    const peakConfigured = !!(PEAK_SEASON?.from && PEAK_SEASON?.to);
    if (parserIncludePeak){
      parserIncludePeak.disabled = !peakConfigured;
      if (!peakConfigured) parserIncludePeak.checked = false;
    }
    const includePeak = !!parserIncludePeak?.checked;
    const filtered = filterRowsForParser(rows, includePeak).filter(r=> r.status !== 'off');
    const granularity = parserGranularity.value || 'month';
    const count = parserCount.value || '12';
    const periods = buildPeriods(granularity, count, filtered);
    const letterW = CURRENT_LETTER_WEIGHT || 0.33;

    const series = periods.map(period=>{
      const inPeriod = filtered.filter(r=> dateInRangeISO(r.work_date, period.from.toISODate(), period.to.toISODate()));
      const parcels = inPeriod.reduce((t,r)=> t + (Number(r.parcels)||0), 0);
      const letters = inPeriod.reduce((t,r)=> t + (Number(r.letters)||0), 0);
      const hours = inPeriod.reduce((t,r)=> t + normalizeHoursValue(r.hours), 0);
      const routeHours = inPeriod.reduce((t,r)=> t + routeAdjustedHours(r), 0);
      const volumeBase = inPeriod.reduce((t,r)=> t + combinedVolumeBase(r, letterW), 0);
      const efficiency = (routeHours > 0 && volumeBase > 0) ? (volumeBase / routeHours) : 0;
      return { label: period.label, parcels, letters, hours, efficiency };
    });

    const labels = series.map(s=> s.label);
    const parcelsRaw = series.map(s=> s.parcels);
    const lettersRaw = series.map(s=> s.letters);
    const hoursRaw = series.map(s=> s.hours);
    const effRaw = series.map(s=> s.efficiency);
    const zScore = (values)=>{
      const valid = values.filter(v => Number.isFinite(v));
      const mean = valid.length ? (valid.reduce((a,b)=> a + b, 0) / valid.length) : 0;
      const variance = valid.length ? (valid.reduce((a,b)=> a + Math.pow(b - mean, 2), 0) / valid.length) : 0;
      const std = variance > 0 ? Math.sqrt(variance) : 0;
      const z = values.map(v => (std > 0 && Number.isFinite(v)) ? (v - mean) / std : 0);
      return { z, mean, std };
    };

    const view = parserView?.value || 'relationship';
    if (view === 'efficiency'){
      [parserShowParcels, parserShowLetters, parserShowHours].forEach(el=>{
        if (!el) return;
        el.checked = false;
        el.disabled = true;
      });
      if (parserShowEfficiency){
        parserShowEfficiency.checked = true;
        parserShowEfficiency.disabled = false;
      }
    }else{
      [parserShowParcels, parserShowLetters, parserShowHours, parserShowEfficiency].forEach(el=>{
        if (el) el.disabled = false;
      });
    }

    if (parserNote){
      parserNote.textContent = view === 'efficiency'
        ? 'Efficiency view: z-score of volume per route hour. Helper parcels excluded from efficiency.'
        : 'Relationship view: z-score per metric (mean 0, std 1). Helper parcels excluded from efficiency.';
    }

    if (!window.Chart){
      if (parserNote) parserNote.textContent = 'Chart.js missing — unable to render parser view.';
      return;
    }
    if (parserChart && typeof parserChart.destroy === 'function'){
      try{ parserChart.destroy(); }catch(_){ }
    }
    const metrics = [];
    if (view === 'efficiency'){
      metrics.push({
        label: 'Efficiency',
        color: getCssVar('--rs-eff','#22c55e'),
        raw: effRaw
      });
    }else{
      if (parserShowParcels?.checked !== false){
        metrics.push({ label:'Parcels', color:getCssVar('--rs-parcels','#2b7fff'), raw: parcelsRaw });
      }
      if (parserShowLetters?.checked !== false){
        metrics.push({ label:'Letters', color:getCssVar('--rs-letters','#f5c542'), raw: lettersRaw });
      }
      if (parserShowHours?.checked !== false){
        metrics.push({ label:'Hours', color:getCssVar('--rs-hours','#f59e0b'), raw: hoursRaw });
      }
      if (parserShowEfficiency?.checked !== false){
        metrics.push({ label:'Efficiency', color:getCssVar('--rs-eff','#22c55e'), raw: effRaw });
      }
    }
    if (!metrics.length){
      if (parserNote) parserNote.textContent = 'Select at least one metric.';
      return;
    }
    metrics.forEach(metric=>{
      const stats = zScore(metric.raw);
      metric.z = stats.z;
    });
    const allZ = metrics.flatMap(m => m.z || []).filter(v => Number.isFinite(v));
    const minZ = allZ.length ? Math.min(...allZ) : -2;
    const maxZ = allZ.length ? Math.max(...allZ) : 2;
    const pad = 0.5;
    let yMin = Math.floor(minZ - pad);
    let yMax = Math.ceil(maxZ + pad);
    if (!Number.isFinite(yMin) || !Number.isFinite(yMax) || yMax <= yMin){
      yMin = -2;
      yMax = 2;
    }
    yMin = Math.max(-4, yMin);
    yMax = Math.min(4, yMax);
    if (yMax <= yMin){
      yMin = -2;
      yMax = 2;
    }
    const baselineColor = 'rgba(154,160,170,0.6)';
    const datasets = metrics.map(metric=> ({
      label: metric.label,
      data: metric.z,
      borderColor: metric.color,
      backgroundColor: metric.color,
      tension: 0.3,
      pointRadius: 3,
      pointHoverRadius: 4,
      fill: false,
      _raw: metric.raw,
      _z: metric.z
    }));
    datasets.push({
      label: 'Baseline',
      data: labels.map(()=> 0),
      borderColor: baselineColor,
      borderDash: [4,4],
      pointRadius: 0,
      pointHoverRadius: 0,
      borderWidth: 1,
      fill: false,
      _baseline: true
    });

    parserChart = new Chart(parserChartCanvas, {
      type:'line',
      data:{
        labels,
        datasets
      },
      options:{
        responsive:true,
        plugins:{
          legend:{
            display:true,
            labels:{
              filter:(item, data)=> !(data?.datasets?.[item.datasetIndex]?._baseline)
            }
          },
          tooltip:{
            callbacks:{
              label:(ctx)=>{
                const dataset = ctx.dataset;
                const raw = Array.isArray(dataset._raw) ? dataset._raw[ctx.dataIndex] : null;
                if (raw == null) return null;
                const val = typeof raw === 'number' ? raw : Number(raw);
                if (!Number.isFinite(val)) return `${dataset.label}: —`;
                const z = Array.isArray(dataset._z) ? dataset._z[ctx.dataIndex] : null;
                const zTxt = Number.isFinite(z) ? ` (z ${z.toFixed(2)})` : '';
                return `${dataset.label}: ${val.toFixed(1)}${zTxt}`;
              }
            }
          }
        },
        scales:{
          y:{ beginAtZero:false, min: yMin, max: yMax, ticks:{ stepSize:1 } }
        }
      }
    });
  }

  function initParserControls(){
    if (parserCard?.dataset.ready) return;
    if (parserCard) parserCard.dataset.ready = '1';
    const rerender = ()=>{ buildYearlySummary(allRows || []); buildParserChart(allRows || []); };
    [parserGranularity, parserCount, parserView, parserIncludePeak, parserShowParcels, parserShowLetters, parserShowHours, parserShowEfficiency, yearlySummaryYear, yearlySummaryIncludePeak].forEach(el=>{
      el?.addEventListener('change', rerender);
    });
  }

  function buildSleepDrinkChart(rows){
    if (!sleepDrinkCard || !drinkWeekBadge) return;
    if (!FLAGS.sleepDrink){
      sleepDrinkCard.style.display = 'none';
      if (sleepTrendChart && typeof sleepTrendChart.destroy === 'function'){
        try{ sleepTrendChart.destroy(); }catch(_){ }
      }
      if (sleepWeekdayChart && typeof sleepWeekdayChart.destroy === 'function'){
        try{ sleepWeekdayChart.destroy(); }catch(_){ }
      }
      if (drinkWeekdayChart && typeof drinkWeekdayChart.destroy === 'function'){
        try{ drinkWeekdayChart.destroy(); }catch(_){ }
      }
      sleepTrendChart = null;
      sleepWeekdayChart = null;
      drinkWeekdayChart = null;
      return;
    }
    sleepDrinkCard.style.display = '';
    const list = (rows || []).map(r=>{
      const sleep = parseSleepFromWeatherString(r.weather_json || '');
      const drink = parseDrinkFromWeatherString(r.weather_json || '');
      return { work_date: r.work_date, sleep, drink };
    }).filter(r=> r.work_date);

    const now = DateTime.now().setZone(ZONE);
    const start = startOfWeekMonday(now);
    const end = endOfWeekSunday(now);
    const weekDrinkDays = new Set();
    list.forEach(r=>{
      if (r.drink !== 'D') return;
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      if (!d.isValid) return;
      if (d >= start && d <= end) weekDrinkDays.add(r.work_date);
    });
    const weekCount = weekDrinkDays.size;
    const weekSleepValues = list
      .filter(r=>{
        if (r.sleep == null || !Number.isFinite(r.sleep)) return false;
        const d = DateTime.fromISO(r.work_date, { zone: ZONE });
        return d.isValid && d >= start && d <= end;
      })
      .map(r=> Number(r.sleep));
    const weekSleepAvg = weekSleepValues.length
      ? (weekSleepValues.reduce((sum, v)=> sum + v, 0) / weekSleepValues.length)
      : null;

    const sleepLogged = list
      .filter(r=> r.sleep != null && Number.isFinite(r.sleep))
      .sort((a,b)=> String(a.work_date).localeCompare(String(b.work_date)));
    const recentSleep = sleepLogged.slice(-14).map(r=> Number(r.sleep));
    const recentSleepAvg = recentSleep.length
      ? (recentSleep.reduce((sum, v)=> sum + v, 0) / recentSleep.length)
      : null;

    const weeksWithData = new Set();
    const drinkDaysAll = new Set();
    list.forEach(r=>{
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      if (!d.isValid) return;
      const wk = startOfWeekMonday(d).toISODate();
      if (wk) weeksWithData.add(wk);
      if (r.drink === 'D') drinkDaysAll.add(r.work_date);
    });
    const avg = weeksWithData.size > 0 ? (drinkDaysAll.size / weeksWithData.size) : null;

    drinkWeekBadge.textContent = `${weekCount}/7`;
    if (drinkWeekMeta) drinkWeekMeta.textContent = 'Drink days (this week)';
    if (sleepWeekBadge){
      sleepWeekBadge.textContent = weekSleepAvg != null ? `${weekSleepAvg.toFixed(1)}h` : '—';
      sleepWeekBadge.title = weekSleepAvg != null ? `Average sleep this week: ${weekSleepAvg.toFixed(1)} hours` : 'No sleep values logged this week';
    }
    if (sleepWeekMeta) sleepWeekMeta.textContent = 'Avg sleep (this week)';
    if (sleepRecentBadge){
      sleepRecentBadge.textContent = recentSleepAvg != null ? `${recentSleepAvg.toFixed(1)}h` : '—';
      sleepRecentBadge.title = recentSleepAvg != null ? `Average across last ${recentSleep.length} logged sleep entries` : 'No sleep values logged yet';
    }
    if (sleepRecentMeta) sleepRecentMeta.textContent = 'Avg sleep (last 14 logged)';
    if (sleepDrinkNote){
      const drinkText = avg != null ? `Drink avg: ${avg.toFixed(1)} days/week` : 'Drink avg: —';
      const sleepText = recentSleep.length ? `Sleep logs: ${recentSleep.length} recent values` : 'Sleep logs: none yet';
      sleepDrinkNote.textContent = `${drinkText} · ${sleepText}`;
    }
    drinkWeekBadge.title = avg != null ? `Avg = ${avg.toFixed(1)} days per week` : '';

    if (typeof Chart === 'undefined'){
      if (sleepDrinkNote){
        sleepDrinkNote.textContent += ' · Chart.js missing';
      }
      return;
    }

    if (sleepTrendChart && typeof sleepTrendChart.destroy === 'function'){
      try{ sleepTrendChart.destroy(); }catch(_){ }
      sleepTrendChart = null;
    }
    if (sleepWeekdayChart && typeof sleepWeekdayChart.destroy === 'function'){
      try{ sleepWeekdayChart.destroy(); }catch(_){ }
      sleepWeekdayChart = null;
    }
    if (drinkWeekdayChart && typeof drinkWeekdayChart.destroy === 'function'){
      try{ drinkWeekdayChart.destroy(); }catch(_){ }
      drinkWeekdayChart = null;
    }

    const cutoff = now.minus({ days:56 }).startOf('day');
    const trendRows = sleepLogged
      .map(r=>{
        const d = DateTime.fromISO(r.work_date, { zone: ZONE });
        return { date: d, sleep: Number(r.sleep) };
      })
      .filter(r=> r.date.isValid && r.date >= cutoff)
      .sort((a,b)=> a.date.toMillis() - b.date.toMillis());
    const trendLabels = trendRows.map(r=> r.date.toFormat('LLL d'));
    const trendValues = trendRows.map(r=> r.sleep);
    const targetValues = trendRows.map(()=> 7.0);

    if (sleepTrendCanvas){
      sleepTrendChart = new Chart(sleepTrendCanvas, {
        type:'line',
        data:{
          labels: trendLabels,
          datasets:[
            {
              label:'Sleep (h)',
              data: trendValues,
              borderColor: '#4ea8de',
              backgroundColor: 'rgba(78,168,222,0.2)',
              tension:0.28,
              fill:false,
              pointRadius:2,
              pointHoverRadius:3
            },
            {
              label:'Target 7h',
              data: targetValues,
              borderColor:'rgba(245,199,89,0.9)',
              borderDash:[4,4],
              pointRadius:0,
              tension:0,
              fill:false
            }
          ]
        },
        options:{
          responsive:true,
          plugins:{
            legend:{ display:true },
            tooltip:{
              callbacks:{
                label:(ctx)=>{
                  const val = Number(ctx.raw);
                  if (!Number.isFinite(val)) return `${ctx.dataset.label}: —`;
                  return `${ctx.dataset.label}: ${val.toFixed(1)}h`;
                }
              }
            }
          },
          scales:{
            y:{
              beginAtZero:false,
              min:2,
              max:10,
              ticks:{
                callback:(v)=> `${v}h`
              }
            }
          }
        }
      });
    }

    const weekdaySlots = Array.from({ length:7 }, ()=> ({ sum:0, count:0 }));
    const weekdayCutoff = now.minus({ days:120 }).startOf('day');
    sleepLogged.forEach(r=>{
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      if (!d.isValid || d < weekdayCutoff) return;
      const idx = (d.weekday + 6) % 7;
      weekdaySlots[idx].sum += Number(r.sleep);
      weekdaySlots[idx].count += 1;
    });
    const weekdayLabels = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
    const weekdayData = weekdaySlots.map(slot => slot.count ? +(slot.sum / slot.count).toFixed(2) : null);
    const drinkWeekdaySlots = Array.from({ length:7 }, ()=> ({ drinks:0, total:0 }));
    list.forEach(r=>{
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      if (!d.isValid || d < weekdayCutoff) return;
      const idx = (d.weekday + 6) % 7;
      drinkWeekdaySlots[idx].total += 1;
      if (r.drink === 'D') drinkWeekdaySlots[idx].drinks += 1;
    });
    const drinkWeekdayRate = drinkWeekdaySlots.map(slot=>{
      if (!slot.total) return null;
      return +((slot.drinks / slot.total) * 100).toFixed(1);
    });

    if (sleepWeekdayCanvas){
      sleepWeekdayChart = new Chart(sleepWeekdayCanvas, {
        type:'bar',
        data:{
          labels: weekdayLabels,
          datasets:[{
            label:'Avg sleep (h)',
            data: weekdayData,
            backgroundColor:'rgba(111,207,151,0.55)',
            borderColor:'rgba(111,207,151,0.9)',
            borderWidth:1
          }]
        },
        options:{
          responsive:true,
          plugins:{
            legend:{ display:false },
            tooltip:{
              callbacks:{
                label:(ctx)=>{
                  const val = Number(ctx.raw);
                  if (!Number.isFinite(val)) return 'No data';
                  return `Avg: ${val.toFixed(2)}h`;
                }
              }
            }
          },
          scales:{
            y:{
              beginAtZero:true,
              suggestedMax:10,
              ticks:{ callback:(v)=> `${v}h` }
            }
          }
        }
      });
    }

    if (drinkWeekdayCanvas){
      drinkWeekdayChart = new Chart(drinkWeekdayCanvas, {
        type:'bar',
        data:{
          labels: weekdayLabels,
          datasets:[{
            label:'Drink day rate (%)',
            data: drinkWeekdayRate,
            backgroundColor:'rgba(245,199,89,0.45)',
            borderColor:'rgba(245,199,89,0.9)',
            borderWidth:1
          }]
        },
        options:{
          responsive:true,
          plugins:{
            legend:{ display:false },
            tooltip:{
              callbacks:{
                label:(ctx)=>{
                  const val = Number(ctx.raw);
                  if (!Number.isFinite(val)) return 'No data';
                  return `${val.toFixed(1)}% drink days`;
                }
              }
            }
          },
          scales:{
            y:{
              beginAtZero:true,
              min:0,
              max:100,
              ticks:{ callback:(v)=> `${v}%` }
            }
          }
        }
      });
    }
  }

  try{
    sb.channel('entries-feed').on('postgres_changes',{event:'*',schema:'public',table:'entries'}, async ()=>{
      const rows = await fetchEntries();
      allRows = rows;
      rebuildAll();
    }).subscribe();
  }catch(e){ console.warn('Realtime not enabled:', e?.message||e); }

  $('fab').addEventListener('click',()=>{ window.scrollTo({ top:0, behavior:'smooth' }); $('departTime').focus(); });
  $('searchBox').addEventListener('input', ()=>{ renderTable(applySearch(allRows)); });

  (function enableRowNavigation(){
    const tbody=document.querySelector('#tbl tbody'); if(!tbody) return; function activate(e){ const tr=e.target.closest('tr.rowLink'); if(!tr) return; $('date').value=tr.dataset.date; loadByDate(); window.scrollTo({ top:0, behavior:'smooth' }); }
    tbody.addEventListener('click', activate);
    tbody.addEventListener('keydown', (e)=>{ if(e.key==='Enter' || e.key===' '){ if(e.target.closest('tr.rowLink')){ e.preventDefault(); activate(e); } } });
  })();

  function applySectionCollapse(){
    const targets = [
      { id:'addEntryCard' },
      { id:'dowCard' },
      { id:'parcelsOverTimeCard' },
      { id:'lettersOverTimeCard' },
      { id:'monthlyGlanceCard' },
      { id:'yearlySummaryCard' },
      { id:'parserCard' },
      { id:'sleepDrinkCard' },
      { id:'evalCompareCard' },
      { id:'quickFilterCard' },
      { id:'milestoneCard' },
      { id:'dayCompareCard' },
      { id:'recentEntriesCard' },
    ];
    const storeKey = (id)=> `routeStats.collapse.${id}`;
    const bodyFor = (id)=> document.querySelector(`#${id} > .__collapseBody`);

    function setSectionCollapsed(id, collapsed){
      const body = bodyFor(id);
      if (body) body.style.display = collapsed ? 'none' : '';
      try{ localStorage.setItem(storeKey(id), collapsed ? '1' : '0'); }catch(_){ }
      if (id === 'addEntryCard') updateQuickEntryVisibility(collapsed);
    }

    for (const t of targets){
      const sec = document.getElementById(t.id);
      if (!sec) continue;
      const headerEl = sec.firstElementChild;
      if (!headerEl) continue;
      let body = sec.querySelector(':scope > .__collapseBody');
      if (!body){
        body = document.createElement('div');
        body.className = '__collapseBody';
        const toMove = [];
        for (let i = 1; i < sec.children.length; i++) toMove.push(sec.children[i]);
        toMove.forEach((node) => body.appendChild(node));
        sec.appendChild(body);
      }
      if (!headerEl.dataset.collapseBound){
        const headerToggle = (ev)=>{
          const trg = ev.target;
          if (trg.closest && (trg.closest('#quickEntryBar') || trg.closest('button') || trg.closest('input') || trg.closest('a'))) return;
          const currentBody = bodyFor(t.id);
          const expanded = currentBody && currentBody.style.display !== 'none';
          setSectionCollapsed(t.id, expanded);
        };
        headerEl.style.cursor = 'pointer';
        headerEl.title = 'Click to expand/collapse';
        headerEl.addEventListener('click', headerToggle);
        headerEl.addEventListener('keydown', (e)=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); headerToggle(e); } });
        headerEl.dataset.collapseBound = '1';
      }
      if (t.id === 'addEntryCard') ensureQuickEntryControls(headerEl);
      const saved = localStorage.getItem(storeKey(t.id));
      if (saved == null){
        setSectionCollapsed(t.id, t.id === 'recentEntriesCard');
      } else {
        setSectionCollapsed(t.id, saved === '1');
      }
    }
  }

  // Quick Entry (experimental): show Hit Street / Return buttons when Add Entry is collapsed
  function ensureQuickEntryControls(headerEl){
    if (!FLAGS.quickEntry) return;
    let bar = document.getElementById('quickEntryBar');
    if (!bar){
      bar = document.createElement('span');
      bar.id = 'quickEntryBar';
      bar.style.cssText = 'float:right; display:none; gap:8px; align-items:center; font-size:12px';
      bar.className = 'row';
      const hitBtn = document.createElement('button'); hitBtn.id='quickHitBtn'; hitBtn.className='ghost btn-compact'; hitBtn.type='button'; hitBtn.textContent='Hit Street (now)';
      const retBtn = document.createElement('button'); retBtn.id='quickReturnBtn'; retBtn.className='ghost btn-compact'; retBtn.type='button'; retBtn.textContent='Return (now)';
      bar.appendChild(hitBtn); bar.appendChild(retBtn);
      try{ headerEl.appendChild(bar); }catch(_){ /* no-op */ }
      hitBtn.onclick = ()=>{ try{ $('departTime').value = hhmmNow(); computeBreakdown(); }catch(_){ } };
      retBtn.onclick = ()=>{ try{ $('returnTime').value = hhmmNow(); computeBreakdown(); }catch(_){ } };
    }
    updateQuickEntryVisibility(localStorage.getItem('routeStats.collapse.addEntryCard') === '1');
  }
  function updateQuickEntryVisibility(isCollapsed){
    const bar = document.getElementById('quickEntryBar');
    if (!bar){ return; }
    const show = !!FLAGS.quickEntry && !!isCollapsed;
    bar.style.display = show ? 'inline-flex' : 'none';
  }

  (function bindVolumeLeaderboard(){
    const openBtn = document.getElementById('openVolumeLeaderboard');
    const closeBtn = document.getElementById('closeVolumeLeaderboard');
    const panel = document.getElementById('volumeLeaderboard');
    const showPanel = ()=>{
      if (!panel) return;
      buildVolumeLeaderboard(window.__rawRows || allRows || []);
      panel.style.display = 'block';
      panel.scrollIntoView({ behavior:'smooth', block:'nearest' });
    };
    openBtn?.addEventListener('click', showPanel);
    openBtn?.addEventListener('keydown', (e)=>{ if(e.key==='Enter' || e.key===' '){ e.preventDefault(); showPanel(); } });
    closeBtn?.addEventListener('click', ()=>{ if(panel) panel.style.display='none'; });
  })();

  // Toggle Weekly details panels (hours, parcels, letters)
  (function enableWeeklyPanels(){
    const panels = ['wkHoursDetails','wkParcelsDetails','wkLettersDetails','advHoursDetails','advParcelsDetails','advLettersDetails'];
    function hideOthers(except){ panels.forEach(id => { if(id!==except){ const el=document.getElementById(id); if(el) el.style.display='none'; } }); }
    function enable(tileId, panelId, closeId){
      const tile=document.getElementById(tileId);
      const panel=document.getElementById(panelId);
      const close=document.getElementById(closeId);
      const toggle=()=>{
        if(!panel) return;
        const show = panel.style.display==='none';
        if(show){ hideOthers(panelId); panel.style.display='block'; panel.scrollIntoView({behavior:'smooth', block:'nearest'}); }
        else { panel.style.display='none'; }
      };
      tile?.addEventListener('click', toggle);
      tile?.addEventListener('keydown', (e)=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); toggle(); } });
      close?.addEventListener('click', ()=>{ if(panel) panel.style.display='none'; });
    }
    enable('tileWkHours','wkHoursDetails','closeWkHoursDetails');
    enable('tileWkParcels','wkParcelsDetails','closeWkParcelsDetails');
    enable('tileWkLetters','wkLettersDetails','closeWkLettersDetails');
    enable('tileAdvHours','advHoursDetails','closeAdvHoursDetails');
    enable('tileAdvParcels','advParcelsDetails','closeAdvParcelsDetails');
    enable('tileAdvLetters','advLettersDetails','closeAdvLettersDetails');
  })();

  (async()=>{
    $('date').value = todayStr();
    await loadByDate();

    const sessionFromCallback = await authReadyPromise.catch(()=>null);
    const session = sessionFromCallback || await sb.auth.getSession().then(r=> r.data.session).catch(()=>null);
    let rows = [];
    if (session) {
      try {
        rows = await fetchEntries();
      } catch (err) {
        console.warn('Initial fetchEntries failed:', err);
        rows = [];
      }
    }

    allRows = rows;
    window.allRows = rows;
    rebuildAll();
    // Entries are now available, so refresh the forecast with the route-model guess.
    renderTomorrowForecast();
    computeBreakdown();
    initPortalShell();
    applyTrendPillsVisibility();
    applySectionCollapse();
    applyRecentEntriesAutoCollapse();
  })();

  console.log('Route Stats loaded —', VERSION_TAG);
  // 🔒 Force Supabase authentication to verify or refresh on boot
  window.__sb.auth.getUser().then(async ({ data, error }) => {
    if (error || !data?.user) {
      console.warn("[Auth] No valid session found — refreshing...");
      await window.__sb.auth.refreshSession();
    } else {
      console.log("[Auth] Valid session:", data.user.id);
    }
  });

  // Developer helper: log diagnostics to the console on demand
  window.showDiagnostics = function(){
    try{
      if (typeof fitVolumeTimeModel !== 'function'){ console.log('Model not loaded'); return; }
      const rows = rowsForModelScope((window.allRows||[])
        .filter(r=> r && r.status!=='off' && ((+r.parcels||0)+(+r.letters||0)>0))
        .sort((a,b)=> a.work_date < b.work_date ? -1 : 1));
      const m = fitVolumeTimeModel(rows);
      if (!m){ console.log('Not enough data for diagnostics'); return; }
      console.table(m.residuals
        .map(d=>({
          date:d.iso,
          parcels:d.parcels,
          letters:d.letters,
          routeH:(d.routeMin/60).toFixed(2),
          predH:(d.predMin/60).toFixed(2),
          residMin:+d.residMin.toFixed(0)
        }))
        .sort((a,b)=> Math.abs(b.residMin) - Math.abs(a.residMin))
        .slice(0,5));
      console.log('bp=', m.bp.toFixed(2), 'bl=', m.bl.toFixed(3), 'w=', (m.bl/m.bp).toFixed(2), 'R^2=', (Math.max(0, Math.min(1, m.r2))*100).toFixed(0)+'%');
      return m;
    }catch(err){ console.warn('showDiagnostics error', err); return null; }
  };

if ('serviceWorker' in navigator) {
    window.addEventListener('load', function() {
      navigator.serviceWorker.register('sw.js').catch(function(err) {
        console.error('Service worker registration failed:', err);
      });
    });
  }


  // USPS tiles: Route Eff. vs eval, and Weekly $/h
  function buildUspsTiles(rows){
    try{
      rows = filterRowsForView(rows||[]);
      const routeTile = document.getElementById('tileUspsRouteEff');
      const hourlyTile= document.getElementById('tileUspsHourly');
      if (!routeTile || !hourlyTile) return;
      const show = !!(FLAGS && FLAGS.uspsEval);
      routeTile.style.display = show ? '' : 'none';
      hourlyTile.style.display= show ? '' : 'none';
      if (!show) return;
      const cfg = USPS_EVAL || loadEval();
      // Hours vs eval (this week, running total Mon..today) — includes office time
      try{
        const now = DateTime.now().setZone(ZONE);
        const start = startOfWeekMonday(now);
        const hasTodayWorkedRow = (rows || []).some(r => hasMeaningfulWorkedData(r, now.toISODate()));
        const end   = hasTodayWorkedRow ? now.endOf('day') : now.minus({ days: 1 }).endOf('day');
        const inRange=(r)=>{ const d=DateTime.fromISO(r.work_date,{zone:ZONE}); return d>=start && d<=end; };
        const worked = (rows||[]).filter(r=> r.status!=='off' && inRange(r) && hasMeaningfulWorkedData(r));
        const days = Array.from(new Set(worked.map(r=> r.work_date))).length;
        const valEl = document.getElementById('uspsRouteEffVal');
        if (!days || cfg.hoursPerDay==null){ valEl.textContent='—'; valEl.style.color=''; }
        else {
          const expHoursTotal = Math.max(0, cfg.hoursPerDay) * days;
          const hoursTotal = worked.reduce((t,r)=> t + normalizeHoursValue(r.hours), 0);
          const progress = (expHoursTotal>0) ? (hoursTotal / expHoursTotal) * 100 : null;
          if (progress==null || !isFinite(progress)) { valEl.textContent='—'; valEl.style.color=''; }
          else {
            const s = Math.round(progress);
            valEl.textContent = `${s}%`;
            valEl.style.color = '';
            valEl.title = `${(Math.round(hoursTotal*100)/100).toFixed(2)}h of ${(Math.round(expHoursTotal*100)/100).toFixed(2)}h eval over ${days} day(s)`;
          }
        }
      }catch(_){ /* ignore */ }
      // Weekly hourly rate — 4-week rolling average of $/h
      try{
        const now = DateTime.now().setZone(ZONE);
        const weeksBack = 4;
        const ranges = [];
        for (let w=1; w<=weeksBack; w++){
          ranges.push({ s: startOfWeekMonday(now.minus({weeks:w})), e: endOfWeekSunday(now.minus({weeks:w})) });
        }
        const val = document.getElementById('uspsHourlyRateVal');
        if (!cfg || cfg.annualSalary==null){ val.textContent='—'; val.style.color=''; }
        else {
          const weeklyPay = cfg.annualSalary / 52;
          let totalHours = 0, usedWeeks = 0;
          for (const rg of ranges){
            const wk = (rows||[]).filter(r=> r.status!=='off' && (()=>{ const d=DateTime.fromISO(r.work_date,{zone:ZONE}); return d>=rg.s && d<=rg.e; })());
            const h = wk.reduce((t,r)=> t + normalizeHoursValue(r.hours), 0);
            if (h > 0){ totalHours += h; usedWeeks++; }
          }
          if (!usedWeeks || totalHours<=0){
            val.textContent='—'; val.style.color='';
          } else {
            // Weighted average across weeks: (usedWeeks * weeklyPay) / totalHours
            const rate = (usedWeeks * weeklyPay) / totalHours;
            val.textContent = `$${(Math.round(rate*100)/100).toFixed(2)}`;
            val.title = `${usedWeeks}wk avg: ${totalHours.toFixed(2)}h total`;
            val.style.color='';
          }
        }
      }catch(_){ /* ignore */ }
    }catch(_){ /* ignore */ }
  }

  
