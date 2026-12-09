(() => {
  // src/utils/date.js
  var { DateTime } = luxon;
  var ZONE = "America/Detroit";
  function todayStr() {
    return DateTime.now().setZone(ZONE).toISODate();
  }
  function todayIso() {
    return DateTime.now().setZone(ZONE).toISODate();
  }
  function hhmmNow() {
    const d = DateTime.now().setZone(ZONE);
    return `${String(d.hour).padStart(2, "0")}:${String(d.minute).padStart(2, "0")}`;
  }
  function dowIndex(dateStr) {
    return DateTime.fromFormat(dateStr, "yyyy-MM-dd", { zone: ZONE }).weekday % 7;
  }
  function startOfWeekMonday(dt) {
    const w = dt.weekday;
    const shift = (w + 6) % 7;
    return dt.startOf("day").minus({ days: shift });
  }
  function endOfWeekSunday2(dt) {
    return startOfWeekMonday(dt).plus({ days: 6 }).endOf("day");
  }
  function dateInRangeISO(iso, fromIso, toIso) {
    try {
      if (!iso || !fromIso || !toIso) return false;
      const d = DateTime.fromISO(iso, { zone: ZONE }).startOf("day");
      const a = DateTime.fromISO(fromIso, { zone: ZONE }).startOf("day");
      const b = DateTime.fromISO(toIso, { zone: ZONE }).endOf("day");
      return d >= a && d <= b;
    } catch (_) {
      return false;
    }
  }
  function normalizeRanges(ranges) {
    try {
      const parse = (iso) => DateTime.fromISO(iso, { zone: ZONE }).startOf("day");
      const items = (ranges || []).map((r) => ({ from: r.from, to: r.to })).filter((r) => r.from && r.to).map((r) => ({ a: parse(r.from), b: DateTime.fromISO(r.to, { zone: ZONE }).endOf("day") })).sort((x, y) => x.a.toMillis() - y.a.toMillis());
      const merged = [];
      for (const it of items) {
        if (!merged.length) {
          merged.push({ ...it });
          continue;
        }
        const last = merged[merged.length - 1];
        if (it.a <= last.b.plus({ days: 0 })) {
          if (it.b > last.b) last.b = it.b;
        } else {
          merged.push({ ...it });
        }
      }
      return merged.map((x) => ({ from: x.a.toISODate(), to: x.b.toISODate() }));
    } catch (_) {
      return ranges || [];
    }
  }
  function diffHours(dateIso, t1, t2) {
    if (!t1 || !t2) return null;
    const a = DateTime.fromISO(`${dateIso}T${t1}`, { zone: ZONE });
    const b = DateTime.fromISO(`${dateIso}T${t2}`, { zone: ZONE });
    let h = (b.toMillis() - a.toMillis()) / 36e5;
    if (h < 0) h += 24;
    return Math.round(h * 100) / 100;
  }
  function moonPhaseEmoji(dateStr) {
    const d = DateTime.fromISO(dateStr, { zone: ZONE });
    const lp = 25514428e-1;
    const newMoon = DateTime.fromISO("2000-01-06T18:14:00Z").toSeconds();
    const phase = ((d.toSeconds() - newMoon) % lp + lp) % lp / lp;
    if (phase < 0.03 || phase > 0.97) return "\u{1F311}";
    if (phase < 0.25) return "\u{1F312}";
    if (phase < 0.27) return "\u{1F313}";
    if (phase < 0.48) return "\u{1F314}";
    if (phase < 0.52) return "\u{1F315}";
    if (phase < 0.75) return "\u{1F316}";
    if (phase < 0.77) return "\u{1F317}";
    return "\u{1F318}";
  }

  // src/utils/timeNormalization.js
  function normalizeHoursValue(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    if (Math.abs(n) > 24) return n / 60;
    return n;
  }
  function normalizeTotalHoursRecord(row, routeHours, officeHours) {
    var _a5;
    const stored = normalizeHoursValue((_a5 = row == null ? void 0 : row.hours) != null ? _a5 : row == null ? void 0 : row.totalHours);
    const combined = (Number(routeHours) || 0) + (Number(officeHours) || 0);
    if (!Number.isFinite(stored) || stored <= 0) return combined;
    if (combined > 0) {
      const suspiciouslyHigh = stored - combined >= 2 && stored > combined * 1.5;
      if (suspiciouslyHigh) return combined;
    }
    return stored;
  }
  function adjustedRouteHoursFromRow(row, adjustmentMinutes = 0) {
    var _a5;
    const baseHours = normalizeHoursValue((_a5 = row == null ? void 0 : row.route_minutes) != null ? _a5 : row == null ? void 0 : row.routeMinutes);
    const adjustmentHours = (Number(adjustmentMinutes) || 0) / 60;
    return Math.max(0, +(baseHours - adjustmentHours).toFixed(2));
  }
  function adjustedRouteMinutesFromRow(row, adjustmentMinutes = 0) {
    const hours = adjustedRouteHoursFromRow(row, adjustmentMinutes);
    return Number.isFinite(hours) ? hours * 60 : 0;
  }

  // src/utils/diagnostics.js
  var DIAGNOSTIC_TAG_CATALOG = [
    { key: "parcels", label: "Parcels", aliases: ["parcel", "pkgs", "packages", "volume"] },
    { key: "letters", label: "Letters", aliases: ["mail", "letters heavy", "letters light"] },
    { key: "flats", label: "Flats", aliases: ["flat", "flats time"] },
    { key: "weather", label: "Weather", aliases: ["rain", "snow", "wind", "storm", "heat", "cold"] },
    { key: "traffic", label: "Traffic", aliases: ["jam", "congestion"] },
    { key: "detour", label: "Detour", aliases: ["reroute", "detoured"] },
    { key: "road_closure", label: "Road closure", aliases: ["road", "closure", "construction"] },
    { key: "boxholders", label: "Boxholders", aliases: ["box holder", "boxholder", "box"] },
    { key: "high_saturation", label: "High DPS saturation", aliases: ["high saturation", "high dps saturation", "dps high", "every box", "saturated"] },
    { key: "low_saturation", label: "Low DPS saturation", aliases: ["low saturation", "dps low", "frequent skips", "sparse dps"] },
    { key: "second_trip", label: "Second trip", aliases: ["second-trip", "2nd trip", "extra trip"] },
    { key: "load", label: "Load/Setup", aliases: ["load time", "setup", "vehicle load"] },
    { key: "break", label: "Break", aliases: ["lunch", "rest"] },
    { key: "vehicle_issue", label: "Vehicle issue", aliases: ["vehicle", "truck", "maintenance", "gas", "fuel"] },
    { key: "misc", label: "Misc", aliases: ["other", "miscellaneous", "unknown"] }
  ];
  var CATALOG_BY_KEY = new Map(DIAGNOSTIC_TAG_CATALOG.map((item) => [item.key, item]));
  function tagLabelForKey(key) {
    const item = CATALOG_BY_KEY.get(String(key || "").trim());
    return (item == null ? void 0 : item.label) || "Misc";
  }
  function canonicalizeTagReason(rawReason) {
    const reason = String(rawReason || "").replace(/\s+/g, " ").trim();
    if (!reason) return { key: "misc", reason: "misc" };
    const normalized = reason.toLowerCase().replace(/[_-]+/g, " ");
    for (const item of DIAGNOSTIC_TAG_CATALOG) {
      if (normalized === item.key.replace(/_/g, " ")) return { key: item.key, reason: item.key };
      const aliases = item.aliases || [];
      if (aliases.some((alias) => normalized.includes(String(alias).toLowerCase()))) {
        return { key: item.key, reason: item.key };
      }
    }
    return { key: "misc", reason };
  }
  function normalizeTagEntries(entries, options = {}) {
    const notedAt = options.notedAt || (/* @__PURE__ */ new Date()).toISOString();
    const aggregated = /* @__PURE__ */ new Map();
    (entries || []).forEach((entry) => {
      if (!entry) return;
      const rawReason = entry.reason || entry.key || "";
      const canonical = canonicalizeTagReason(rawReason);
      const key = canonical.key || "misc";
      const reason = key === "misc" ? String(rawReason || "").trim() || "misc" : key;
      const minutesVal = entry.minutes != null && entry.minutes !== "" ? Number(entry.minutes) : null;
      const minutes = Number.isFinite(minutesVal) ? minutesVal : null;
      const mapKey = `${key}:${reason.toLowerCase()}`;
      const existing = aggregated.get(mapKey) || { key, reason, minutes: 0, hasMinutes: false, notedAt };
      if (minutes != null) {
        existing.minutes += minutes;
        existing.hasMinutes = true;
      }
      aggregated.set(mapKey, existing);
    });
    return Array.from(aggregated.values()).map((item) => ({
      key: item.key,
      reason: item.reason,
      minutes: item.hasMinutes ? item.minutes : null,
      notedAt: item.notedAt
    }));
  }
  function parseDismissReasonInput(raw) {
    if (!raw) return [];
    let working = String(raw).replace(/[;\n]+/g, ",").replace(/\s*,\s*/g, ",").trim();
    if (!working) return [];
    const parsed = [];
    working = working.replace(/([^,]+?)\s*([+\-]\s*\d+(?:\.\d+)?)/g, (_, reasonPart, minutesPart) => {
      const reason = String(reasonPart || "").trim();
      const minutes = Number(String(minutesPart || "").replace(/\s+/g, ""));
      if (reason && Number.isFinite(minutes)) parsed.push({ reason, minutes });
      return " ";
    });
    working = working.replace(/([^,]+?)\s*:\s*([^,+\s]+)/g, (_, left, right) => {
      const reason = `${String(left || "").trim()}:${String(right || "").trim()}`;
      if (reason && reason !== ":") parsed.push({ reason, minutes: null });
      return " ";
    });
    working.split(",").map((segment) => segment.trim()).filter(Boolean).forEach((segment) => {
      if (/^[+\-]?\d+(?:\.\d+)?$/.test(segment)) return;
      parsed.push({ reason: segment, minutes: null });
    });
    return normalizeTagEntries(parsed);
  }

  // src/utils/diagnosticsStorage.js
  var TAG_HISTORY_KEY = "routeStats.tagHistory";
  function loadTagHistory() {
    try {
      const raw = localStorage.getItem(TAG_HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
    } catch (_) {
      return [];
    }
  }
  function readTagHistoryForIso(iso) {
    if (!iso) return [];
    const history = loadTagHistory();
    const entry = history.find((item) => item && (item.iso === iso || item.date === iso));
    return Array.isArray(entry == null ? void 0 : entry.tags) ? entry.tags.filter(Boolean) : [];
  }
  function saveTagHistory(history) {
    try {
      localStorage.setItem(TAG_HISTORY_KEY, JSON.stringify(history || []));
      return true;
    } catch (_) {
      return false;
    }
  }
  function mergeTagListsStable(primary = [], incoming = []) {
    const byReason = /* @__PURE__ */ new Map();
    const upsert = (tag, preferIncoming = false) => {
      if (!tag) return;
      const key = String(tag.key || "").trim() || "misc";
      const reason = String(tag.reason || key).trim() || key;
      const mapKey = `${key}:${reason.toLowerCase()}`;
      if (!byReason.has(mapKey) || preferIncoming) {
        byReason.set(mapKey, {
          key,
          reason,
          minutes: tag.minutes != null && Number.isFinite(Number(tag.minutes)) ? Number(tag.minutes) : null,
          notedAt: tag.notedAt || (/* @__PURE__ */ new Date()).toISOString()
        });
      }
    };
    (primary || []).forEach((tag) => upsert(tag, false));
    (incoming || []).forEach((tag) => upsert(tag, true));
    return Array.from(byReason.values());
  }
  function upsertTagHistoryEntry(iso, tags) {
    if (!iso) return [];
    const normalizedTags = normalizeTagEntries(tags || []);
    if (!normalizedTags.length) return loadTagHistory();
    const history = loadTagHistory();
    const existing = history.find((item) => item && item.iso === iso);
    if (existing) {
      existing.tags = mergeTagListsStable(existing.tags || [], normalizedTags);
    } else {
      history.push({ iso, tags: [...normalizedTags] });
    }
    history.sort((a, b) => String(a.iso).localeCompare(String(b.iso)));
    saveTagHistory(history);
    return history;
  }
  function normalizeTagHistory(seedFromDismissed = []) {
    try {
      const history = loadTagHistory();
      const byIso = /* @__PURE__ */ new Map();
      history.forEach((item) => {
        const iso = (item == null ? void 0 : item.iso) || (item == null ? void 0 : item.date) || null;
        if (!iso) return;
        const tags = normalizeTagEntries(item.tags || []);
        if (!tags.length) return;
        byIso.set(iso, { iso, tags });
      });
      (seedFromDismissed || []).forEach((item) => {
        const iso = (item == null ? void 0 : item.iso) || null;
        if (!iso) return;
        const current = byIso.get(iso);
        const mergedTags = mergeTagListsStable((current == null ? void 0 : current.tags) || [], normalizeTagEntries(item.tags || []));
        if (!mergedTags.length) return;
        byIso.set(iso, { iso, tags: mergedTags });
      });
      const normalized = Array.from(byIso.values()).sort((a, b) => String(a.iso).localeCompare(String(b.iso)));
      const before = JSON.stringify(history);
      const after = JSON.stringify(normalized);
      if (before !== after) {
        saveTagHistory(normalized);
        return true;
      }
      return false;
    } catch (_) {
      return false;
    }
  }
  function saveDismissedResidualWithTags({ iso, tags, loadDismissedResiduals: loadDismissedResiduals2, saveDismissedResiduals: saveDismissedResiduals2 }) {
    if (!iso || typeof loadDismissedResiduals2 !== "function" || typeof saveDismissedResiduals2 !== "function") return null;
    const normalizedTags = normalizeTagEntries(tags || []);
    if (!normalizedTags.length) return null;
    const dismissed = loadDismissedResiduals2().filter((item) => item && item.iso !== iso);
    const entry = {
      iso,
      tags: normalizedTags,
      notedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    upsertTagHistoryEntry(iso, normalizedTags);
    dismissed.push(entry);
    const wroteDismissed = saveDismissedResiduals2(dismissed);
    if (wroteDismissed === false) return null;
    const persisted = loadDismissedResiduals2();
    const verified = persisted.some((item) => (item == null ? void 0 : item.iso) === iso && (item.tags || []).length);
    return verified ? entry : null;
  }

  // src/utils/storage.js
  var FLAG_KEY = "routeStats.flags.v1";
  var EVAL_KEY = "routeStats.uspsEval.v1";
  var EVAL_PROFILES_KEY = "routeStats.uspsEvalProfiles.v1";
  var ACTIVE_EVAL_ID_KEY = "routeStats.uspsEval.activeId.v1";
  var VACAY_KEY = "routeStats.vacation.v1";
  var PEAK_SEASON_KEY = "routeStats.peakSeason.v1";
  var BASELINE_KEY = "routeStats.baseline.v1";
  var MODEL_SCOPE_KEY = "routeStats.modelScope";
  var RESIDUAL_WEIGHT_PREF_KEY = "routeStats.residual.downweightHoliday";
  var RESIDUAL_DISMISS_KEY = "routeStats.diagnostics.dismissed";
  var OPENAI_KEY_STORAGE = "routeStats.ai.openaiKey";
  var AI_LAST_SUMMARY_KEY = "routeStats.ai.lastSummary";
  var AI_SUMMARY_COLLAPSED_KEY = "routeStats.ai.summaryCollapsed";
  var TOKEN_USAGE_STORAGE = "routeStats.ai.tokenUsage";
  var AI_BASE_PROMPT_KEY = "routeStats.ai.basePrompt";
  var BADGE_REVEAL_KEY = "routeStats.badges.revealed.v1";
  var BADGE_REVEAL_SEEDED_KEY = "routeStats.badges.revealedSeeded.v1";
  var DEFAULT_FLAGS = {
    weekdayTicks: true,
    progressivePills: false,
    monthlyGlance: true,
    holidayAdjustments: true,
    trendPills: false,
    sameRangeTotals: true,
    quickFilter: true,
    headlineDigest: false,
    smartSummary: true,
    insightStrip: false,
    mixViz: true,
    baselineCompare: true,
    quickEntry: false,
    uspsEval: true,
    dayCompare: true,
    sleepDrink: false
  };
  var DEFAULT_EVAL_PROFILE = {
    profileId: "eval-default",
    label: "Default Evaluation",
    routeId: "R1",
    evalCode: "44K",
    boxes: 670,
    stops: null,
    hoursPerDay: 9.4,
    officeHoursPerDay: 2,
    annualSalary: 68e3,
    evalDaysPerYear: 260,
    effectiveFrom: null,
    effectiveTo: null
  };
  var EMPTY_VACATION = { ranges: [] };
  var evalProfileCounter = 0;
  function generateEvalProfileId() {
    evalProfileCounter = (evalProfileCounter + 1) % Number.MAX_SAFE_INTEGER;
    return `eval-${Date.now().toString(36)}-${evalProfileCounter.toString(36)}`;
  }
  function getStored(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      if (raw == null) return fallback;
      return JSON.parse(raw);
    } catch (_) {
      return fallback;
    }
  }
  function setStored(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {
    }
  }
  var YEARLY_THRESHOLDS = {
    parcelTitan: { key: "parcels", threshold: 1e4, label: "Parcel Pounder" },
    letterLegend: { key: "letters", threshold: 1e5, label: "Mercury Magic" },
    hourHero: { key: "hours", threshold: 2e3, label: "Your Ass Must be a Dragon!" }
  };
  var CUMULATIVE_THRESHOLDS = {
    lifetimeParcels10k: { key: "parcels", threshold: 1e4, label: "Parcel Pounder" },
    lifetimeParcels20k: { key: "parcels", threshold: 2e4, label: "Box Crusher" },
    lifetimeParcels30k: { key: "parcels", threshold: 3e4, label: "Scanster" },
    lifetimeParcels40k: { key: "parcels", threshold: 4e4, label: "Route Mule" },
    lifetimeParcels50k: { key: "parcels", threshold: 5e4, label: "Keeper of the Last Mile" },
    lifetimeLetters100k: { key: "letters", threshold: 1e5, label: "Mercury Magic" },
    lifetimeLetters200k: { key: "letters", threshold: 2e5, label: "Mail Master" },
    lifetimeLetters300k: { key: "letters", threshold: 3e5, label: "Envelope Emperor" },
    lifetimeLetters400k: { key: "letters", threshold: 4e5, label: "Keeper of the Post" },
    lifetimeLetters500k: { key: "letters", threshold: 5e5, label: "Patron of the Mailstream" },
    lifetimeHourDragon: { key: "hours", threshold: 5e3, label: "Lifetime Dragon Hours" }
  };
  function buildBadgeStorageKey(badge) {
    var _a5;
    if (!badge || !badge.id) return null;
    const scope = badge.scope === "lifetime" ? "lifetime" : (_a5 = badge.year) != null ? _a5 : "yearly";
    return `${badge.id}:${scope}`;
  }
  function loadRevealedBadgeKeys() {
    const value = getStored(BADGE_REVEAL_KEY, []);
    return Array.isArray(value) ? value.filter(Boolean) : [];
  }
  function saveRevealedBadgeKeys(keys) {
    const uniq = [...new Set((Array.isArray(keys) ? keys : []).filter(Boolean))];
    setStored(BADGE_REVEAL_KEY, uniq);
  }
  function ensureBadgeRevealSeeded(badges) {
    if (getStored(BADGE_REVEAL_SEEDED_KEY, false)) return loadRevealedBadgeKeys();
    const current = Array.isArray(badges) ? badges : getStored("routeStats.badges", []) || [];
    const seededKeys = current.map(buildBadgeStorageKey).filter(Boolean);
    saveRevealedBadgeKeys(seededKeys);
    setStored(BADGE_REVEAL_SEEDED_KEY, true);
    return seededKeys;
  }
  function updateYearlyTotals(dayData, options = {}) {
    if (!dayData) return;
    const iso = dayData.date || dayData.work_date;
    if (!iso) return;
    const excludeRow = typeof options.excludeRow === "function" ? options.excludeRow : null;
    if (excludeRow && excludeRow(dayData)) return;
    const year = new Date(iso).getFullYear();
    const totals = getStored("routeStats.yearlyTotals", {}) || {};
    if (!totals[year]) {
      totals[year] = { parcels: 0, letters: 0, hours: 0 };
    }
    totals[year].parcels += dayData.parcels || 0;
    totals[year].letters += dayData.letters || 0;
    totals[year].hours += dayData.hours || 0;
    setStored("routeStats.yearlyTotals", totals);
    checkYearlyMilestones(year, totals[year]);
  }
  function checkYearlyMilestones(year, stats) {
    const badges = getStored("routeStats.badges", []) || [];
    Object.entries(YEARLY_THRESHOLDS).forEach(([id, { key, threshold, label }]) => {
      const unlocked = badges.find((b) => b.id === id && b.year === year);
      if (!unlocked && (stats[key] || 0) >= threshold) {
        badges.push({
          id,
          year,
          label,
          unlockedAt: (/* @__PURE__ */ new Date()).toISOString(),
          message: `\u{1F3C5} ${label} \u2014 ${threshold.toLocaleString()} ${key} delivered in ${year}!`
        });
      }
    });
    setStored("routeStats.badges", badges);
  }
  function recomputeYearlyStats(rows, options = {}) {
    try {
      if (!Array.isArray(rows) || !rows.length) return;
      const excludeRow = typeof options.excludeRow === "function" ? options.excludeRow : null;
      const totals = {};
      (rows || []).forEach((row) => {
        if (!row) return;
        if (excludeRow && excludeRow(row)) return;
        const iso = row.work_date || row.date;
        if (!iso) return;
        const dt = new Date(iso);
        if (Number.isNaN(dt.getTime())) return;
        const year = dt.getFullYear();
        if (!totals[year]) {
          totals[year] = { parcels: 0, letters: 0, hours: 0 };
        }
        totals[year].parcels += Number(row.parcels) || 0;
        totals[year].letters += Number(row.letters) || 0;
        totals[year].hours += Number(row.hours) || 0;
      });
      const existing = getStored("routeStats.badges", []) || [];
      const existingMap = new Map(existing.map((b) => [buildBadgeStorageKey(b), b]));
      const nextBadges = [];
      Object.entries(totals).forEach(([yearKey, stats]) => {
        const year = Number(yearKey);
        Object.entries(YEARLY_THRESHOLDS).forEach(([id, { key, threshold, label }]) => {
          if ((stats[key] || 0) >= threshold) {
            const hash = `${id}:${year}`;
            const prev = existingMap.get(hash);
            nextBadges.push({
              id,
              scope: "yearly",
              year,
              label,
              unlockedAt: (prev == null ? void 0 : prev.unlockedAt) || (/* @__PURE__ */ new Date()).toISOString(),
              message: (prev == null ? void 0 : prev.message) || `\u{1F3C5} ${label} \u2014 ${threshold.toLocaleString()} ${key} delivered in ${year}!`
            });
          }
        });
      });
      const workedRows = (rows || []).filter((row) => row && row.status !== "off" && !(excludeRow && excludeRow(row)));
      const lifetimeTotals = {
        parcels: workedRows.reduce((t, row) => t + (Number(row.parcels) || 0), 0),
        letters: workedRows.reduce((t, row) => t + (Number(row.letters) || 0), 0),
        hours: workedRows.reduce((t, row) => t + (Number(row.hours) || 0), 0)
      };
      Object.entries(CUMULATIVE_THRESHOLDS).forEach(([id, { key, threshold, label }]) => {
        if ((lifetimeTotals[key] || 0) >= threshold) {
          const hash = `${id}:lifetime`;
          const prev = existingMap.get(hash);
          nextBadges.push({
            id,
            scope: "lifetime",
            label,
            unlockedAt: (prev == null ? void 0 : prev.unlockedAt) || (/* @__PURE__ */ new Date()).toISOString(),
            message: (prev == null ? void 0 : prev.message) || `\u{1F3C5} ${label} \u2014 ${threshold.toLocaleString()} lifetime ${key}!`
          });
        }
      });
      setStored("routeStats.yearlyTotals", totals);
      setStored("routeStats.badges", nextBadges);
    } catch (_) {
    }
  }
  function toNumberOrNull(value) {
    if (value === "" || value === null || value === void 0) return null;
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  }
  function normalizeDateValue(value) {
    if (value === "" || value === null || value === void 0) return null;
    try {
      const iso = String(value).trim();
      if (!iso) return null;
      const dt = DateTime.fromISO(iso, { zone: ZONE });
      if (!dt.isValid) return null;
      return dt.toISODate();
    } catch (_) {
      return null;
    }
  }
  function sanitizeEvalProfile(input, fallback) {
    var _a5, _b, _c;
    const base = { ...DEFAULT_EVAL_PROFILE, ...fallback || {} };
    const merged = { ...base, ...input || {} };
    const providedId = typeof merged.profileId === "string" && merged.profileId.trim() ? merged.profileId.trim() : typeof merged.id === "string" && merged.id.trim() ? merged.id.trim() : null;
    const profileId = providedId || generateEvalProfileId();
    const routeId = typeof merged.routeId === "string" && merged.routeId.trim() ? merged.routeId.trim() : base.routeId;
    const evalCode2 = typeof merged.evalCode === "string" && merged.evalCode.trim() ? merged.evalCode.trim() : base.evalCode;
    const labelSource = typeof merged.label === "string" && merged.label.trim() ? merged.label.trim() : typeof merged.name === "string" && merged.name.trim() ? merged.name.trim() : null;
    const fallbackLabelPieces = [routeId, evalCode2].filter(Boolean);
    const label = labelSource || (fallbackLabelPieces.length ? fallbackLabelPieces.join(" ") : "Evaluation");
    return {
      profileId,
      label,
      routeId,
      evalCode: evalCode2,
      boxes: toNumberOrNull(merged.boxes),
      stops: toNumberOrNull(merged.stops),
      hoursPerDay: toNumberOrNull(merged.hoursPerDay),
      officeHoursPerDay: toNumberOrNull(merged.officeHoursPerDay),
      annualSalary: toNumberOrNull(merged.annualSalary),
      evalDaysPerYear: toNumberOrNull((_a5 = merged.evalDaysPerYear) != null ? _a5 : merged.workDaysPerYear),
      effectiveFrom: normalizeDateValue((_b = merged.effectiveFrom) != null ? _b : merged.from),
      effectiveTo: normalizeDateValue((_c = merged.effectiveTo) != null ? _c : merged.to)
    };
  }
  function sanitizeEvalProfileList(list) {
    if (!Array.isArray(list) || !list.length) {
      return [sanitizeEvalProfile(DEFAULT_EVAL_PROFILE)];
    }
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    for (const item of list) {
      const sanitized = sanitizeEvalProfile(item);
      if (seen.has(sanitized.profileId)) continue;
      seen.add(sanitized.profileId);
      out.push(sanitized);
    }
    if (!out.length) out.push(sanitizeEvalProfile(DEFAULT_EVAL_PROFILE));
    return out;
  }
  function legacyEvalPayload(profile) {
    if (!profile) return {};
    const {
      routeId,
      evalCode: evalCode2,
      boxes,
      stops,
      hoursPerDay,
      officeHoursPerDay,
      annualSalary,
      evalDaysPerYear,
      effectiveFrom,
      effectiveTo,
      profileId,
      label
    } = profile;
    return {
      routeId,
      evalCode: evalCode2,
      boxes,
      stops,
      hoursPerDay,
      officeHoursPerDay,
      annualSalary,
      evalDaysPerYear,
      effectiveFrom,
      effectiveTo,
      profileId,
      label
    };
  }
  function loadFlags() {
    try {
      return Object.assign({}, DEFAULT_FLAGS, JSON.parse(localStorage.getItem(FLAG_KEY) || "{}"));
    } catch (_) {
      return { ...DEFAULT_FLAGS };
    }
  }
  function saveFlags(flags) {
    localStorage.setItem(FLAG_KEY, JSON.stringify(flags));
  }
  function loadEvalProfiles() {
    try {
      const raw = localStorage.getItem(EVAL_PROFILES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const list = sanitizeEvalProfileList(parsed);
        if (list.length) {
          return list.map((p) => ({ ...p }));
        }
      }
    } catch (_) {
    }
    try {
      const legacyRaw = localStorage.getItem(EVAL_KEY);
      if (legacyRaw) {
        const legacyParsed = JSON.parse(legacyRaw);
        return sanitizeEvalProfileList([legacyParsed]).map((p) => ({ ...p }));
      }
    } catch (_) {
    }
    return sanitizeEvalProfileList([DEFAULT_EVAL_PROFILE]).map((p) => ({ ...p }));
  }
  function saveEvalProfiles(profiles) {
    try {
      const sanitized = sanitizeEvalProfileList(profiles);
      localStorage.setItem(EVAL_PROFILES_KEY, JSON.stringify(sanitized));
    } catch (_) {
    }
  }
  function getActiveEvalId() {
    try {
      const raw = localStorage.getItem(ACTIVE_EVAL_ID_KEY);
      if (typeof raw === "string") {
        const trimmed = raw.trim();
        return trimmed ? trimmed : null;
      }
      return null;
    } catch (_) {
      return null;
    }
  }
  function setActiveEvalId(id) {
    try {
      if (!id) {
        localStorage.removeItem(ACTIVE_EVAL_ID_KEY);
      } else {
        localStorage.setItem(ACTIVE_EVAL_ID_KEY, id);
      }
    } catch (_) {
    }
  }
  function loadEval() {
    try {
      const profiles = loadEvalProfiles();
      let activeId = getActiveEvalId();
      let active = profiles.find((p) => p.profileId === activeId);
      if (!active) {
        active = profiles[0] || sanitizeEvalProfile(DEFAULT_EVAL_PROFILE);
        if (active) setActiveEvalId(active.profileId);
      }
      return active ? { ...active } : { ...sanitizeEvalProfile(DEFAULT_EVAL_PROFILE) };
    } catch (_) {
      return { ...sanitizeEvalProfile(DEFAULT_EVAL_PROFILE) };
    }
  }
  function saveEval(cfg) {
    try {
      const sanitized = sanitizeEvalProfile(cfg);
      const profiles = loadEvalProfiles();
      const idx = profiles.findIndex((p) => p.profileId === sanitized.profileId);
      if (idx >= 0) profiles[idx] = sanitized;
      else profiles.push(sanitized);
      saveEvalProfiles(profiles);
      setActiveEvalId(sanitized.profileId);
      localStorage.setItem(EVAL_KEY, JSON.stringify(legacyEvalPayload(sanitized)));
    } catch (_) {
      try {
        localStorage.setItem(EVAL_KEY, JSON.stringify(cfg || {}));
      } catch (__) {
      }
    }
  }
  function deleteEvalProfile(profileId) {
    var _a5;
    if (!profileId) return loadEvalProfiles();
    try {
      let profiles = loadEvalProfiles().filter((p) => p.profileId !== profileId);
      if (!profiles.length) {
        profiles = [sanitizeEvalProfile(DEFAULT_EVAL_PROFILE)];
      }
      saveEvalProfiles(profiles);
      const activeId = getActiveEvalId();
      if (activeId === profileId) {
        const nextActive = ((_a5 = profiles[0]) == null ? void 0 : _a5.profileId) || null;
        if (nextActive) {
          setActiveEvalId(nextActive);
          localStorage.setItem(EVAL_KEY, JSON.stringify(legacyEvalPayload(profiles[0])));
        } else {
          setActiveEvalId(null);
          localStorage.removeItem(EVAL_KEY);
        }
      }
      return profiles.map((p) => ({ ...p }));
    } catch (_) {
      return loadEvalProfiles();
    }
  }
  function createEvalProfile(partial = {}) {
    return sanitizeEvalProfile({ ...DEFAULT_EVAL_PROFILE, profileId: null, ...partial || {} });
  }
  function loadVacation() {
    try {
      const v = JSON.parse(localStorage.getItem(VACAY_KEY) || "{}");
      const ranges = Array.isArray(v == null ? void 0 : v.ranges) ? v.ranges : [];
      return { ranges: ranges.filter((r) => (r == null ? void 0 : r.from) && (r == null ? void 0 : r.to)) };
    } catch (_) {
      return { ...EMPTY_VACATION };
    }
  }
  function saveVacation(cfg) {
    try {
      localStorage.setItem(VACAY_KEY, JSON.stringify({ ranges: cfg.ranges || [] }));
      clearWeeklyBaselines();
    } catch (_) {
    }
  }
  function loadPeakSeason() {
    const fallback = { from: "", to: "", excludeFromModel: false };
    try {
      const stored = getStored(PEAK_SEASON_KEY, fallback) || fallback;
      return {
        from: stored.from || "",
        to: stored.to || "",
        excludeFromModel: !!stored.excludeFromModel
      };
    } catch (_) {
      return { ...fallback };
    }
  }
  function savePeakSeason(cfg) {
    try {
      setStored(PEAK_SEASON_KEY, {
        from: (cfg == null ? void 0 : cfg.from) || "",
        to: (cfg == null ? void 0 : cfg.to) || "",
        excludeFromModel: !!(cfg == null ? void 0 : cfg.excludeFromModel)
      });
    } catch (_) {
    }
  }
  function clearWeeklyBaselines() {
    try {
      localStorage.removeItem(BASELINE_KEY);
    } catch (_) {
    }
  }
  function ensureWeeklyBaselines(rows) {
    try {
      const now = DateTime.now().setZone(ZONE);
      const weekStartIso = startOfWeekMonday(now).toISODate();
      const savedRaw = localStorage.getItem(BASELINE_KEY);
      if (savedRaw) {
        const saved = JSON.parse(savedRaw);
        if (saved && saved.weekStart === weekStartIso) return saved;
      }
      const startLast = startOfWeekMonday(now.minus({ weeks: 1 }));
      const endLast = endOfWeekSunday2(now.minus({ weeks: 1 }));
      const startPrev = startOfWeekMonday(now.minus({ weeks: 2 }));
      const endPrev = endOfWeekSunday2(now.minus({ weeks: 2 }));
      const inRange = (r, from, to) => {
        const d = DateTime.fromISO(r.work_date, { zone: ZONE });
        return d >= from && d <= to;
      };
      const worked = (rows || []).filter((r) => (r == null ? void 0 : r.status) !== "off");
      const W1 = worked.filter((r) => inRange(r, startLast, endLast));
      const W2 = worked.filter((r) => inRange(r, startPrev, endPrev));
      const byW = (arr, fn) => {
        const out = Array.from({ length: 7 }, () => []);
        arr.forEach((r) => {
          const d = DateTime.fromISO(r.work_date, { zone: ZONE });
          const idx = (d.weekday + 6) % 7;
          out[idx].push(fn(r) || 0);
        });
        return out;
      };
      const pW1 = byW(W1, (r) => +r.parcels || 0);
      const pW2 = byW(W2, (r) => +r.parcels || 0);
      const lW1 = byW(W1, (r) => +r.letters || 0);
      const lW2 = byW(W2, (r) => +r.letters || 0);
      const mean3 = (arr) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
      const parcels2 = Array.from({ length: 7 }, (_, i) => mean3([...pW1[i] || [], ...pW2[i] || []]));
      const letters2 = Array.from({ length: 7 }, (_, i) => mean3([...lW1[i] || [], ...lW2[i] || []]));
      const snap = { weekStart: weekStartIso, parcels: parcels2, letters: letters2 };
      localStorage.setItem(BASELINE_KEY, JSON.stringify(snap));
      return snap;
    } catch (_) {
      return null;
    }
  }
  function getWeeklyBaselines() {
    try {
      return JSON.parse(localStorage.getItem(BASELINE_KEY) || "null");
    } catch (_) {
      return null;
    }
  }
  function computeAnchorBaselines(rows, weeks = 8) {
    try {
      const now = DateTime.now().setZone(ZONE);
      const worked = (rows || []).filter((r) => (r == null ? void 0 : r.status) !== "off");
      const weeksArr = [];
      for (let w = 1; w <= weeks; w++) {
        const s = startOfWeekMonday(now.minus({ weeks: w }));
        const e = endOfWeekSunday2(now.minus({ weeks: w }));
        weeksArr.push({ s, e });
      }
      const perW = (fn) => {
        const arrs = Array.from({ length: 7 }, () => []);
        for (const wk of weeksArr) {
          const set = worked.filter((r) => {
            const d = DateTime.fromISO(r.work_date, { zone: ZONE });
            return d >= wk.s && d <= wk.e;
          });
          const tmp = Array.from({ length: 7 }, () => 0);
          set.forEach((r) => {
            const d = DateTime.fromISO(r.work_date, { zone: ZONE });
            const idx = (d.weekday + 6) % 7;
            tmp[idx] += fn(r) || 0;
          });
          for (let i = 0; i < 7; i++) arrs[i].push(tmp[i]);
        }
        const med = arrs.map((a) => {
          const b = [...a].sort((x, y) => x - y);
          const n = b.length;
          if (!n) return null;
          const mid = Math.floor(n / 2);
          return n % 2 ? b[mid] : (b[mid - 1] + b[mid]) / 2;
        });
        return med;
      };
      return {
        parcels: perW((r) => +r.parcels || 0),
        letters: perW((r) => +r.letters || 0)
      };
    } catch (_) {
      return null;
    }
  }
  function getModelScope() {
    try {
      const v = localStorage.getItem(MODEL_SCOPE_KEY);
      return v === "all" || v === "rolling" ? v : "rolling";
    } catch (_) {
      return "rolling";
    }
  }
  function setModelScope(v) {
    try {
      localStorage.setItem(MODEL_SCOPE_KEY, v);
    } catch (_) {
    }
  }
  function loadDismissedResiduals(parseDismissReasonInput2) {
    try {
      const raw = localStorage.getItem(RESIDUAL_DISMISS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      const dismissedList = Array.isArray(parsed) ? parsed : [];
      const dismissedEntries = dismissedList.map((item) => {
        if (!item || typeof item !== "object") return null;
        const iso = item.iso || item.date || null;
        if (!iso) return null;
        let sourceTags = [];
        if (Array.isArray(item.tags)) {
          sourceTags = item.tags;
        } else if (item.reason) {
          if (typeof parseDismissReasonInput2 === "function") {
            const parsedReasonTags = parseDismissReasonInput2(item.reason) || [];
            if (parsedReasonTags.length) {
              sourceTags = parsedReasonTags.map((tag) => ({
                reason: tag.reason,
                minutes: tag.minutes,
                notedAt: item.notedAt
              }));
            } else {
              sourceTags = [{ reason: item.reason, minutes: item.minutes, notedAt: item.notedAt }];
            }
          } else {
            sourceTags = [{ reason: item.reason, minutes: item.minutes, notedAt: item.notedAt }];
          }
        }
        const tags = sourceTags.flatMap((tag) => {
          if (!tag) return null;
          const reason = String(tag.reason || "").trim();
          const minutes = tag.minutes != null && tag.minutes !== "" ? Number(tag.minutes) : null;
          const notedAt = tag.notedAt || item.notedAt || (/* @__PURE__ */ new Date()).toISOString();
          if (!reason) return [];
          if (typeof parseDismissReasonInput2 === "function") {
            const parsed2 = parseDismissReasonInput2(
              Number.isFinite(minutes) ? `${reason}${minutes >= 0 ? "+" : ""}${minutes}` : reason
            ) || [];
            if (parsed2.length) {
              return parsed2.map((p) => ({
                key: p.key || null,
                reason: String(p.reason || "").trim(),
                minutes: p.minutes != null && Number.isFinite(Number(p.minutes)) ? Number(p.minutes) : null,
                notedAt
              })).filter((p) => p.reason);
            }
          }
          return [{
            key: tag.key || null,
            reason,
            minutes: Number.isFinite(minutes) ? minutes : null,
            notedAt
          }];
        }).filter(Boolean);
        return tags.length ? { iso, tags } : null;
      }).filter(Boolean);
      const tagHistoryEntries = loadTagHistory().map((item) => {
        const iso = (item == null ? void 0 : item.iso) || (item == null ? void 0 : item.date) || null;
        const tags = Array.isArray(item == null ? void 0 : item.tags) ? item.tags.filter(Boolean) : [];
        if (!iso || !tags.length) return null;
        return { iso, tags };
      }).filter(Boolean);
      if (!tagHistoryEntries.length) return dismissedEntries;
      const merged = /* @__PURE__ */ new Map();
      const mergeTags = (existing = [], incoming = []) => {
        const byKey = /* @__PURE__ */ new Map();
        const normalizeTagIdentity = (tag) => {
          const fallback = canonicalizeTagReason((tag == null ? void 0 : tag.reason) || (tag == null ? void 0 : tag.key) || "");
          const key = String((tag == null ? void 0 : tag.key) || fallback.key || "").trim() || "misc";
          const reason = String((tag == null ? void 0 : tag.reason) || (key === "misc" ? fallback.reason : key) || "").trim() || key;
          const minutes = (tag == null ? void 0 : tag.minutes) != null && Number.isFinite(Number(tag.minutes)) ? Number(tag.minutes) : null;
          const notedAt = (tag == null ? void 0 : tag.notedAt) || (/* @__PURE__ */ new Date()).toISOString();
          return { key, reason, minutes, notedAt, mapKey: `${key}:${reason.toLowerCase()}` };
        };
        existing.forEach((tag) => {
          if (!tag) return;
          const normalized = normalizeTagIdentity(tag);
          byKey.set(normalized.mapKey, {
            key: normalized.key,
            reason: normalized.reason,
            minutes: normalized.minutes,
            notedAt: normalized.notedAt
          });
        });
        incoming.forEach((tag) => {
          if (!tag) return;
          const normalized = normalizeTagIdentity(tag);
          if (byKey.has(normalized.mapKey)) return;
          byKey.set(normalized.mapKey, {
            key: normalized.key,
            reason: normalized.reason,
            minutes: normalized.minutes,
            notedAt: normalized.notedAt
          });
        });
        return Array.from(byKey.values());
      };
      dismissedEntries.forEach((item) => {
        merged.set(item.iso, { iso: item.iso, tags: mergeTags([], item.tags || []) });
      });
      tagHistoryEntries.forEach((item) => {
        const current = merged.get(item.iso);
        merged.set(item.iso, {
          iso: item.iso,
          tags: mergeTags((current == null ? void 0 : current.tags) || [], item.tags || [])
        });
      });
      return Array.from(merged.values()).filter((item) => (item == null ? void 0 : item.iso) && (item.tags || []).length);
    } catch (_) {
      return [];
    }
  }
  function saveDismissedResiduals(list) {
    try {
      localStorage.setItem(RESIDUAL_DISMISS_KEY, JSON.stringify(list || []));
      return true;
    } catch (_) {
      return false;
    }
  }
  function getOpenAiKey() {
    try {
      const val = localStorage.getItem(OPENAI_KEY_STORAGE);
      if (!val) return null;
      const trimmed = val.trim();
      return trimmed ? trimmed : null;
    } catch (_) {
      return null;
    }
  }
  function setOpenAiKey(val) {
    try {
      if (val && val.trim()) localStorage.setItem(OPENAI_KEY_STORAGE, val.trim());
      else localStorage.removeItem(OPENAI_KEY_STORAGE);
    } catch (_) {
    }
  }
  function getAiBasePrompt(defaultPrompt) {
    try {
      const val = localStorage.getItem(AI_BASE_PROMPT_KEY);
      if (!val) return defaultPrompt;
      const trimmed = val.trim();
      return trimmed ? trimmed : defaultPrompt;
    } catch (_) {
      return defaultPrompt;
    }
  }
  function setAiBasePrompt(val) {
    try {
      if (val && val.trim()) localStorage.setItem(AI_BASE_PROMPT_KEY, val.trim());
      else localStorage.removeItem(AI_BASE_PROMPT_KEY);
    } catch (_) {
    }
  }
  function tokenUsageDefaults(now) {
    return {
      today: 0,
      week: 0,
      month: 0,
      monthlyLimit: null,
      todayDate: now.toISODate(),
      weekStart: startOfWeekMonday(now).toISODate(),
      monthKey: now.toFormat("yyyy-MM"),
      updatedAt: null
    };
  }
  function normalizeTokenUsageSource(source, now) {
    const base = tokenUsageDefaults(now);
    if (!source || typeof source !== "object") return { ...base };
    const out = { ...base };
    if (source.today !== void 0 && source.today !== null && source.today !== "") {
      const val = Number(source.today);
      out.today = Number.isFinite(val) ? val : out.today;
    }
    if (source.week !== void 0 && source.week !== null && source.week !== "") {
      const val = Number(source.week);
      out.week = Number.isFinite(val) ? val : out.week;
    }
    if (source.month !== void 0 && source.month !== null && source.month !== "") {
      const val = Number(source.month);
      out.month = Number.isFinite(val) ? val : out.month;
    }
    if (source.monthlyLimit !== void 0 && source.monthlyLimit !== null && source.monthlyLimit !== "") {
      const val = Number(source.monthlyLimit);
      out.monthlyLimit = Number.isFinite(val) ? val : out.monthlyLimit;
    } else if (source.monthlyLimit === null) {
      out.monthlyLimit = null;
    }
    if (typeof source.todayDate === "string" && source.todayDate.trim()) {
      out.todayDate = source.todayDate;
    }
    if (typeof source.weekStart === "string" && source.weekStart.trim()) {
      out.weekStart = source.weekStart;
    }
    if (typeof source.monthKey === "string" && source.monthKey.trim()) {
      out.monthKey = source.monthKey;
    }
    if (source.updatedAt !== void 0 && source.updatedAt !== null) {
      if (typeof source.updatedAt === "string" && source.updatedAt.trim()) {
        const stamp = Date.parse(source.updatedAt);
        if (!Number.isNaN(stamp)) {
          out.updatedAt = new Date(stamp).toISOString();
        }
      } else {
        out.updatedAt = null;
      }
    }
    return out;
  }
  function tokenUsageTimestamp(usage) {
    if (!usage || typeof usage !== "object") return 0;
    const stamp = Date.parse(usage.updatedAt || "");
    return Number.isNaN(stamp) ? 0 : stamp;
  }
  function loadTokenUsage() {
    try {
      const raw = localStorage.getItem(TOKEN_USAGE_STORAGE);
      const now = DateTime.now().setZone(ZONE);
      const today = now.toISODate();
      const weekStart = startOfWeekMonday(now).toISODate();
      const monthKey = now.toFormat("yyyy-MM");
      let usage;
      let changed = false;
      if (raw) {
        usage = normalizeTokenUsageSource(JSON.parse(raw) || {}, now);
      } else {
        usage = normalizeTokenUsageSource(null, now);
        changed = true;
      }
      if (usage.todayDate !== today) {
        usage.today = 0;
        usage.todayDate = today;
        changed = true;
      }
      if (usage.weekStart !== weekStart) {
        usage.week = 0;
        usage.weekStart = weekStart;
        changed = true;
      }
      if (usage.monthKey !== monthKey) {
        usage.month = 0;
        usage.monthKey = monthKey;
        changed = true;
      }
      if (!usage.updatedAt) {
        usage.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
        changed = true;
      }
      if (changed) {
        localStorage.setItem(TOKEN_USAGE_STORAGE, JSON.stringify(usage));
      }
      return usage;
    } catch (_) {
      const now = DateTime.now().setZone(ZONE);
      const usage = normalizeTokenUsageSource(null, now);
      usage.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
      try {
        localStorage.setItem(TOKEN_USAGE_STORAGE, JSON.stringify(usage));
      } catch (__) {
      }
      return usage;
    }
  }
  function saveTokenUsage(obj, options = {}) {
    const { preserveTimestamp = false } = options || {};
    try {
      const now = DateTime.now().setZone(ZONE);
      const usage = normalizeTokenUsageSource(obj || {}, now);
      if (!preserveTimestamp || !usage.updatedAt) {
        usage.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
      }
      localStorage.setItem(TOKEN_USAGE_STORAGE, JSON.stringify(usage));
      return usage;
    } catch (_) {
      return null;
    }
  }
  function mergeTokenUsage(localUsage, incomingUsage) {
    const now = DateTime.now().setZone(ZONE);
    const local = normalizeTokenUsageSource(localUsage || {}, now);
    const incoming = normalizeTokenUsageSource(incomingUsage || {}, now);
    const hasIncoming = incomingUsage && typeof incomingUsage === "object";
    const hasLocal = localUsage && typeof localUsage === "object";
    if (!hasIncoming && hasLocal) return { merged: local, source: "local" };
    if (hasIncoming && !hasLocal) return { merged: incoming, source: "incoming" };
    if (!hasIncoming && !hasLocal) return { merged: local, source: "local" };
    const localStamp = tokenUsageTimestamp(local);
    const incomingStamp = tokenUsageTimestamp(incoming);
    if (incomingStamp > localStamp) return { merged: incoming, source: "incoming" };
    if (incomingStamp < localStamp) return { merged: local, source: "local" };
    const localScore = (local.month || 0) + (local.week || 0) + (local.today || 0);
    const incomingScore = (incoming.month || 0) + (incoming.week || 0) + (incoming.today || 0);
    if (incomingScore > localScore) return { merged: incoming, source: "incoming" };
    if (incomingScore < localScore) return { merged: local, source: "local" };
    return { merged: incoming, source: "incoming" };
  }

  // src/services/supabaseClient.js
  var SUPABASE_URL = "https://ouwkdtiixkaydrtfdhnh.supabase.co";
  var SUPABASE_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im91d2tkdGlpeGtheWRydGZkaG5oIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTUwMDc0NDksImV4cCI6MjA3MDU4MzQ0OX0.KI-dYG5_A8jvPEHSog3wlnLbIGYIHQR_4ztXHL2SzIg";
  var SUPABASE_REQUEST_TIMEOUT_MS = 15e3;
  function fetchWithTimeout(input, init = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), SUPABASE_REQUEST_TIMEOUT_MS);
    const externalSignal = init.signal;
    const abortFromCaller = () => controller.abort();
    if (externalSignal) externalSignal.addEventListener("abort", abortFromCaller, { once: true });
    return fetch(input, { ...init, signal: controller.signal }).finally(() => {
      clearTimeout(timeout);
      if (externalSignal) externalSignal.removeEventListener("abort", abortFromCaller);
    });
  }
  function createSupabaseClient() {
    return supabase.createClient(SUPABASE_URL, SUPABASE_ANON, {
      auth: { persistSession: true },
      global: { fetch: fetchWithTimeout }
    });
  }
  async function handleAuthCallback(sb2) {
    try {
      const url = new URL(window.location.href);
      const hasHashToken = url.hash.includes("access_token=") || url.hash.includes("refresh_token=");
      const code = url.searchParams.get("code");
      let out = null;
      if (hasHashToken) {
        const { data, error } = await sb2.auth.exchangeCodeForSession(url.hash);
        if (error) throw error;
        out = data;
      } else if (code) {
        const { data, error } = await sb2.auth.exchangeCodeForSession(code);
        if (error) throw error;
        out = data;
      } else {
        const { data, error } = await sb2.auth.getSession();
        if (error) console.warn("[Auth] getSession warning:", error.message);
        out = data;
      }
      if (hasHashToken || code) {
        window.history.replaceState({}, document.title, url.origin + url.pathname);
      }
      console.log("[Auth] session ready", (out == null ? void 0 : out.session) ? "(signed in)" : "(no session)");
      return (out == null ? void 0 : out.session) || null;
    } catch (err) {
      console.warn("Auth callback error \u2013", err);
      return null;
    }
  }

  // src/modules/forecast.js
  var STEADY_MESSAGE = "Steady outlook based on recent trends.";
  var FORECAST_BADGE_STORAGE_KEYS = ["forecastBadgeData_v2", "routeStats.forecastBadgeData_v2"];
  var FORECAST_PRIMARY_STORAGE = FORECAST_BADGE_STORAGE_KEYS[FORECAST_BADGE_STORAGE_KEYS.length - 1];
  var FORECAST_SNAPSHOT_TABLE = "forecast_snapshots";
  var WEEKDAY_PLURALS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
  var METRIC_CONFIGS = [
    { key: "totalTime", label: "route time", aliases: ["total_time", "totalMinutes", "total_minutes", "total"] },
    { key: "officeTime", label: "office time", aliases: ["office_time", "officeMinutes", "office_minutes", "office"] },
    { key: "endTime", label: "end time", aliases: ["end_time", "endMinutes", "end_minutes", "end"] }
  ];
  function getTodayISO() {
    try {
      return (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
    } catch (_) {
      return todayIso ? todayIso() : "";
    }
  }
  function loadTagHistory2() {
    try {
      const raw = localStorage.getItem("routeStats.tagHistory");
      const history = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(history)) return [];
      const normalized = history.filter(Boolean).map((entry) => {
        if (!entry || !entry.iso) return null;
        const tags = normalizeTagEntries(entry.tags || []);
        return tags.length ? { iso: entry.iso, tags } : null;
      }).filter(Boolean);
      try {
        localStorage.setItem("routeStats.tagHistory", JSON.stringify(normalized));
      } catch (_) {
      }
      return normalized;
    } catch (_) {
      return [];
    }
  }
  function loadDailyData() {
    try {
      const raw = localStorage.getItem("routeStats.dailyData");
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") return parsed;
      return null;
    } catch (_) {
      return null;
    }
  }
  function readForecastBadgeDataRaw() {
    try {
      const keys = [
        "forecastBadgeData_v2",
        "routeStats.forecastBadgeData_v2"
      ];
      for (const key of keys) {
        const raw = localStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            return parsed;
          }
        }
      }
    } catch (err) {
      console.error("[Forecast] read raw error:", err);
    }
    return [];
  }
  function setForecastBadgeData(list) {
    if (typeof localStorage === "undefined") return;
    try {
      const json = JSON.stringify(list || []);
      localStorage.setItem(FORECAST_PRIMARY_STORAGE, json);
      const legacyKey = FORECAST_BADGE_STORAGE_KEYS[0];
      if (legacyKey && legacyKey !== FORECAST_PRIMARY_STORAGE) {
        localStorage.setItem(legacyKey, json);
      }
    } catch (_) {
    }
  }
  function normalizeDurationMinutes(value, options = {}) {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) return null;
    const hourLikeThreshold = Number.isFinite(Number(options.hourLikeThreshold)) ? Number(options.hourLikeThreshold) : 24;
    if (numericValue > 0 && numericValue <= hourLikeThreshold) return Math.round(numericValue * 60);
    return Math.round(numericValue);
  }
  function normalizeSnapshot(snapshot) {
    var _a5, _b, _c, _d, _e, _f, _g, _h, _i;
    if (!snapshot || typeof snapshot !== "object") return null;
    const isoSource = snapshot.iso || snapshot.date || snapshot.work_date || snapshot.workDate;
    const iso = typeof isoSource === "string" && isoSource ? isoSource : null;
    if (!iso) return null;
    const dt = new Date(iso);
    const weekdayCandidate = Number(snapshot.weekday);
    const weekday = Number.isFinite(weekdayCandidate) ? weekdayCandidate : Number.isNaN(dt.getTime()) ? null : dt.getDay();
    const totalTime = (_e = normalizeDurationMinutes(
      (_d = (_c = (_b = (_a5 = snapshot.totalTime) != null ? _a5 : snapshot.total_time) != null ? _b : snapshot.total_minutes) != null ? _c : snapshot.totalMinutes) != null ? _d : snapshot.total,
      { hourLikeThreshold: 16 }
    )) != null ? _e : Number.isFinite(snapshot.hours) ? Math.round(Number(snapshot.hours) * 60) : null;
    const officeTime = (_i = normalizeDurationMinutes(
      (_h = (_g = (_f = snapshot.officeTime) != null ? _f : snapshot.office_time) != null ? _g : snapshot.office_minutes) != null ? _h : snapshot.officeMinutes,
      { hourLikeThreshold: 12 }
    )) != null ? _i : Number.isFinite(snapshot.office_hours) ? Math.round(Number(snapshot.office_hours) * 60) : null;
    const endTime = snapshot.endTime || snapshot.end_time || snapshot.return_time || null;
    let tags = [];
    if (Array.isArray(snapshot.tags)) {
      tags = normalizeTagEntries(snapshot.tags.filter(Boolean));
    } else if (Array.isArray(snapshot.tagHistory)) {
      tags = normalizeTagEntries(snapshot.tagHistory.filter(Boolean));
    }
    return {
      iso,
      weekday: weekday != null ? weekday : null,
      totalTime,
      officeTime,
      endTime,
      tags,
      user_id: snapshot.user_id || snapshot.userId || null
    };
  }
  function loadForecastBadgeData() {
    const rawList = readForecastBadgeDataRaw();
    if (!rawList.length) return [];
    const byIso = /* @__PURE__ */ new Map();
    rawList.forEach((item) => {
      const normalized = normalizeSnapshot(item);
      if (!normalized || !normalized.iso) return;
      byIso.set(normalized.iso, normalized);
    });
    return Array.from(byIso.values()).sort((a, b) => a.iso.localeCompare(b.iso));
  }
  async function saveForecastSnapshot(snapshot, options = {}) {
    try {
      const normalized = normalizeSnapshot(snapshot);
      if (!normalized || !normalized.iso) return null;
      const existing = loadForecastBadgeData().filter((item) => item.iso !== normalized.iso);
      existing.push(normalized);
      existing.sort((a, b) => a.iso.localeCompare(b.iso));
      setForecastBadgeData(existing);
      const supabaseClient = options.supabaseClient;
      if (supabaseClient && normalized.user_id) {
        try {
          await supabaseClient.from(FORECAST_SNAPSHOT_TABLE).upsert({
            user_id: normalized.user_id,
            iso: normalized.iso,
            weekday: normalized.weekday,
            total_time: normalized.totalTime,
            office_time: normalized.officeTime,
            end_time: normalized.endTime,
            tags: normalized.tags
          }, { onConflict: "user_id,iso" });
        } catch (err) {
          if (!options.silent) console.warn("[Forecast] snapshot remote save failed", err);
        }
      }
      return normalized;
    } catch (err) {
      if (!options.silent) console.warn("[Forecast] snapshot save failed", err);
      return null;
    }
  }
  async function syncForecastSnapshotsFromSupabase(supabaseClient, userId, options = {}) {
    if (!supabaseClient || !userId) return loadForecastBadgeData();
    try {
      const { data, error } = await supabaseClient.from(FORECAST_SNAPSHOT_TABLE).select("iso, weekday, total_time, office_time, end_time, tags").eq("user_id", userId).order("iso", { ascending: true });
      if (error) throw error;
      const normalized = (data || []).map((item) => normalizeSnapshot({ ...item, user_id: userId })).filter(Boolean);
      setForecastBadgeData(normalized);
      return normalized;
    } catch (err) {
      if (!options.silent) console.warn("[Forecast] snapshot sync failed", err);
      throw err;
    }
  }
  function normalizeDow(value) {
    if (!Number.isFinite(value)) return null;
    const mod = value % 7;
    return mod < 0 ? mod + 7 : mod;
  }
  if (typeof window !== "undefined") {
    window.normalizeDow = normalizeDow;
  }
  if (typeof globalThis !== "undefined") {
    globalThis.normalizeDow = normalizeDow;
  }
  function extractDow(entry) {
    if (!entry) return null;
    const candidates = [
      entry.weekday,
      entry.weekDay,
      entry.dow,
      entry.day,
      entry.dayIndex,
      entry.day_of_week,
      entry.dayOfWeek
    ];
    for (const candidate of candidates) {
      const dow = normalizeDow(typeof candidate === "string" ? Number(candidate) : candidate);
      if (Number.isFinite(dow)) return dow;
    }
    const iso = entry.iso || entry.date || entry.work_date || entry.workDate || entry.observed_at || entry.observedAt;
    if (iso) {
      if (typeof iso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
        const [year, month, day] = iso.split("-").map(Number);
        return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
      }
      const parsed = Date.parse(iso);
      if (!Number.isNaN(parsed)) {
        return new Date(parsed).getDay();
      }
    }
    return null;
  }
  if (typeof window !== "undefined") {
    window.extractDow = extractDow;
  }
  if (typeof globalThis !== "undefined") {
    globalThis.extractDow = extractDow;
  }
  function entryTimestamp(entry, index = 0) {
    if (!entry || typeof entry !== "object") return index;
    const iso = entry.iso || entry.date || entry.work_date || entry.workDate || entry.observed_at || entry.observedAt;
    if (iso) {
      const parsed = Date.parse(iso);
      if (!Number.isNaN(parsed)) return parsed;
    }
    const numericCandidates = [
      entry.timestamp,
      entry.ts,
      entry.created_at,
      entry.updated_at,
      entry.createdAt,
      entry.updatedAt
    ];
    for (const candidate of numericCandidates) {
      const num = Number(candidate);
      if (Number.isFinite(num)) return num;
    }
    return index;
  }
  if (typeof window !== "undefined") {
    window.entryTimestamp = entryTimestamp;
  }
  if (typeof globalThis !== "undefined") {
    globalThis.entryTimestamp = entryTimestamp;
  }
  function getMetricValue(entry, config) {
    const keys = [config.key, ...config.aliases || []];
    for (const key of keys) {
      if (key == null) continue;
      const directVal = Number(entry[key]);
      if (Number.isFinite(directVal)) return directVal;
      if (typeof key === "string") {
        const lower = key.toLowerCase();
        if (lower !== key) {
          const lowerVal = Number(entry[lower]);
          if (Number.isFinite(lowerVal)) return lowerVal;
        }
      }
    }
    return null;
  }
  function averageMetric(entries, config) {
    if (!entries || !entries.length) return null;
    let sum = 0;
    let count = 0;
    entries.forEach((entry) => {
      const val = getMetricValue(entry, config);
      if (Number.isFinite(val)) {
        sum += val;
        count += 1;
      }
    });
    if (!count) return null;
    return sum / count;
  }
  if (typeof window !== "undefined") {
    window.averageMetric = averageMetric;
  }
  if (typeof globalThis !== "undefined") {
    globalThis.averageMetric = averageMetric;
  }
  function classifyDelta(delta) {
    if (!Number.isFinite(delta)) return "steady";
    if (delta > 15) return "uptick";
    if (delta < -15) return "dip";
    if (Math.abs(delta) <= 5) return "steady";
    return delta >= 0 ? "uptick" : "dip";
  }
  if (typeof window !== "undefined") {
    window.classifyDelta = classifyDelta;
  }
  if (typeof globalThis !== "undefined") {
    globalThis.classifyDelta = classifyDelta;
  }
  function capitalize(label) {
    if (!label || typeof label !== "string") return "";
    return label.charAt(0).toUpperCase() + label.slice(1);
  }
  function formatWeekdayPlural(dow) {
    if (!Number.isFinite(dow)) return "days";
    return WEEKDAY_PLURALS[dow] || "days";
  }
  function buildTrendForecast(dowRaw) {
    const loader = typeof window !== "undefined" && typeof window.loadForecastBadgeData === "function" ? window.loadForecastBadgeData : loadForecastBadgeData;
    const badgeData = loader();
    return buildTrendForecastCore(dowRaw, badgeData);
  }
  function collectTrendValues(entries, config) {
    if (!Array.isArray(entries) || !entries.length) return [];
    const values = [];
    entries.forEach((entry) => {
      const val = getMetricValue(entry, config);
      if (!Number.isFinite(val)) return;
      if (val <= 0) return;
      values.push(val);
    });
    return values;
  }
  function averageValues(values) {
    if (!Array.isArray(values) || !values.length) return null;
    const total = values.reduce((sum, val) => sum + val, 0);
    return total / values.length;
  }
  function buildTrendForecastCore(targetDow, badgeData) {
    const logger = typeof window !== "undefined" && typeof window.logToScreen === "function" ? window.logToScreen : null;
    if (logger) {
      logger(`Forecast Engine: Received ${(badgeData == null ? void 0 : badgeData.length) || 0} total snapshots.`);
    }
    const dataList = Array.isArray(badgeData) ? badgeData : [];
    if (!dataList.length) {
      if (logger) logger("Forecast Engine: Aborting. dataList is empty.");
      return null;
    }
    const normalizedTarget = normalizeDow(typeof targetDow === "number" ? targetDow : new Date(Date.now() + 864e5).getDay());
    if (normalizedTarget == null) return null;
    const matching = dataList.map((entry, index) => ({
      entry,
      dow: extractDow(entry),
      ts: entryTimestamp(entry, index)
    })).filter((item) => item.dow === normalizedTarget).sort((a, b) => a.ts - b.ts).map((item) => item.entry);
    if (logger) logger(`Forecast Engine: Found ${matching.length} matching snapshots for target DOW.`);
    if (matching.length < 6) {
      if (logger) logger("Forecast Engine: Aborting trend forecast, need at least 6 matching snapshots.");
      return null;
    }
    const recent = matching.slice(-3);
    const prior = matching.slice(-6, -3);
    const deltas = METRIC_CONFIGS.map((config) => {
      const recentValues = collectTrendValues(recent, config);
      const priorValues = collectTrendValues(prior, config);
      if (recentValues.length < 2 || priorValues.length < 2) return null;
      const recentAvg = averageValues(recentValues);
      const priorAvg = averageValues(priorValues);
      if (!Number.isFinite(recentAvg) || !Number.isFinite(priorAvg) || priorAvg === 0) return null;
      return { config, delta: (recentAvg - priorAvg) / priorAvg * 100 };
    }).filter(Boolean);
    if (!deltas.length) return null;
    const routeDelta = deltas.find((entry) => entry.config.key === "totalTime");
    deltas.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
    const focus = routeDelta && classifyDelta(routeDelta.delta) !== "steady" ? routeDelta : deltas[0];
    const classification = classifyDelta(focus.delta);
    if (classification === "steady") {
      return "Steady pace, no major shifts detected.";
    }
    const direction = focus.delta >= 0 ? "increase" : "decrease";
    const percentShift = `${Math.abs(Math.round(focus.delta))}%`;
    const weekdayPlural = formatWeekdayPlural(normalizedTarget);
    const metricLabel = capitalize(focus.config.label || "route time");
    return `Forecast Insight: Expect a modest ${direction} in route time. ${metricLabel} has shifted ${percentShift} compared to recent ${weekdayPlural}.`;
  }
  if (typeof window !== "undefined") {
    window.buildTrendForecast = buildTrendForecast;
  }
  if (typeof globalThis !== "undefined") {
    globalThis.buildTrendForecast = buildTrendForecast;
  }
  if (typeof window !== "undefined") {
    window.buildTrendForecast = buildTrendForecast;
  }
  if (typeof globalThis !== "undefined") {
    globalThis.buildTrendForecast = buildTrendForecast;
  }
  function deriveTagHistoryFromSnapshots(snapshots) {
    if (!Array.isArray(snapshots)) return [];
    return snapshots.map((snap) => {
      if (!snap || !snap.iso) return null;
      const tags = Array.isArray(snap.tags) ? snap.tags.filter(Boolean) : [];
      if (!tags.length) return null;
      return { iso: snap.iso, tags };
    }).filter(Boolean);
  }
  if (typeof window !== "undefined") {
    window.flattenTagStrings = flattenTagStrings;
    window.averageMetric = averageMetric;
    window.classifyDelta = classifyDelta;
    window.extractDow = extractDow;
    window.entryTimestamp = entryTimestamp;
    window.normalizeDow = normalizeDow;
  }
  if (typeof globalThis !== "undefined") {
    globalThis.flattenTagStrings = flattenTagStrings;
    globalThis.averageMetric = averageMetric;
    globalThis.classifyDelta = classifyDelta;
    globalThis.extractDow = extractDow;
    globalThis.entryTimestamp = entryTimestamp;
    globalThis.normalizeDow = normalizeDow;
  }
  function flattenTagStrings(history, targetDow) {
    if (!Array.isArray(history)) return [];
    const entriesForDay = history.filter((entry) => {
      if (!entry) return false;
      return extractDow(entry) === targetDow;
    }).sort((a, b) => {
      const aDate = new Date(a.iso || a.date || 0).getTime();
      const bDate = new Date(b.iso || b.date || 0).getTime();
      return aDate - bDate;
    });
    const aggregateByType = /* @__PURE__ */ new Map();
    entriesForDay.forEach((entry) => {
      if (!entry || !Array.isArray(entry.tags)) return;
      entry.tags.forEach((tag) => {
        if (!tag) return;
        const key = tag.key || canonicalizeTagReason(tag.reason).key;
        if (!key) return;
        const minutesNum = Number(tag.minutes);
        const existing = aggregateByType.get(key) || {
          key,
          reason: tag.reason || key,
          totalMinutes: 0,
          count: 0
        };
        if (Number.isFinite(minutesNum)) {
          existing.totalMinutes += minutesNum;
          existing.count += 1;
        }
        aggregateByType.set(key, existing);
      });
    });
    return Array.from(aggregateByType.values()).map((entry) => ({
      key: entry.key,
      reason: entry.reason,
      minutes: entry.count ? Math.round(entry.totalMinutes / entry.count) : 0
    }));
  }
  if (typeof window !== "undefined") {
    window.flattenTagStrings = flattenTagStrings;
  }
  if (typeof globalThis !== "undefined") {
    globalThis.flattenTagStrings = flattenTagStrings;
  }
  function generateForecastFromDailyData(dailyData) {
    if (!dailyData || typeof dailyData !== "object") return null;
    const summaries = [];
    const flats = Number(dailyData.flats);
    const parcels2 = Number(dailyData.parcels);
    const letters2 = Number(dailyData.letters);
    if (Number.isFinite(flats) && flats > 125) summaries.push("heavier flats today");
    if (Number.isFinite(parcels2) && parcels2 > 85) summaries.push("higher parcel volume");
    if (Number.isFinite(letters2) && letters2 > 400) summaries.push("letter load above average");
    if (!summaries.length) return null;
    return `Expect a longer day due to ${summaries.join(" and ")}.`;
  }
  function generateForecastText(tagHistory, targetDow) {
    const MAX_TAG_EFFECT_MINUTES = 180;
    const allTags = Array.isArray(tagHistory) ? flattenTagStrings(tagHistory, targetDow) : [];
    let dominantTag = null;
    const summaries = [];
    allTags.forEach((entry) => {
      const type = String(entry.key || canonicalizeTagReason(entry.reason).key || "misc").toLowerCase();
      const rawMinutes = Number(entry.minutes) || 0;
      const minutes = Math.max(-MAX_TAG_EFFECT_MINUTES, Math.min(MAX_TAG_EFFECT_MINUTES, rawMinutes));
      if (!dominantTag || Math.abs(minutes) > Math.abs(dominantTag.minutes)) {
        dominantTag = { type, minutes };
      }
      const labelMap = {
        break: "planned break",
        flats: "flats volume",
        parcels: "parcel load",
        letters: "letter count",
        second_trip: "second trip",
        detour: "route detour",
        load: "loading time",
        weather: "weather",
        traffic: "traffic",
        road_closure: "road closure",
        boxholders: "boxholders",
        vehicle_issue: "vehicle issue",
        misc: "misc factors"
      };
      const label = labelMap[type] || type;
      if (minutes > 0) summaries.push(`${label} increase (+${minutes} min)`);
      else if (minutes < 0) summaries.push(`${label} decrease (${Math.abs(minutes)} min)`);
    });
    if (dominantTag && Math.abs(dominantTag.minutes) >= 20) {
      const polarity = dominantTag.minutes > 0 ? "longer" : "shorter";
      const absMin = Math.abs(dominantTag.minutes);
      const cause = dominantTag.type;
      return `\u{1F4EC} Tomorrow\u2019s trend: Expect about ${absMin} minutes ${polarity} than usual due to ${cause} change.`;
    }
    const trendForecast = buildTrendForecast(targetDow);
    if (trendForecast) {
      return trendForecast;
    }
    return STEADY_MESSAGE;
  }
  if (typeof window !== "undefined") {
    window.generateForecastText_modern = generateForecastText;
  }
  function computeForecastText(options = {}) {
    const badgeSnapshots = loadForecastBadgeData();
    const derivedHistory = deriveTagHistoryFromSnapshots(badgeSnapshots);
    const history = Array.isArray(options.tagHistory) ? options.tagHistory : derivedHistory.length ? derivedHistory : loadTagHistory2();
    const targetDow = typeof options.targetDow === "number" ? options.targetDow : null;
    const fallbackDow = new Date(Date.now() + 864e5).getDay();
    const weekday = targetDow != null ? targetDow : fallbackDow;
    const tagText = generateForecastText(history, weekday);
    if (tagText && tagText !== STEADY_MESSAGE) return tagText;
    const dailyData = options.dailyData || loadDailyData();
    const fallback = generateForecastFromDailyData(dailyData);
    if (fallback) return fallback;
    return tagText || STEADY_MESSAGE;
  }
  function storeForecastSnapshot(dateString = getTodayISO(), forecastText) {
    if (!forecastText || !dateString) return;
    try {
      const existing = JSON.parse(localStorage.getItem("forecastSnapshots") || "{}");
      existing[dateString] = forecastText;
      localStorage.setItem("forecastSnapshots", JSON.stringify(existing));
      localStorage.setItem("routeStats.latestForecast_v2", JSON.stringify({
        iso: dateString,
        text: forecastText,
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      }));
    } catch (_) {
    }
  }
  function loadLatestForecastMessage() {
    try {
      const raw = localStorage.getItem("routeStats.latestForecast_v2");
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      if (!parsed.text || !parsed.iso) return null;
      return parsed;
    } catch (_) {
      return null;
    }
  }
  if (typeof window !== "undefined") {
    window.generateForecastText = (tagHistory) => {
      const fallbackDow = new Date(Date.now() + 864e5).getDay();
      return generateForecastText(tagHistory || loadTagHistory2(), fallbackDow);
    };
    window.loadForecastBadgeData = loadForecastBadgeData;
    window.buildTrendForecast = (dow) => {
      const loader = window.loadForecastBadgeData || loadForecastBadgeData;
      const data = loader();
      return buildTrendForecastCore(dow, data);
    };
    window.generateForecastText_modern = generateForecastText;
    window.computeForecastText = (options = {}) => computeForecastText(options);
    window.saveForecastSnapshot = saveForecastSnapshot;
    window.syncForecastSnapshotsFromSupabase = syncForecastSnapshotsFromSupabase;
    window.__debugForecast = {
      buildTrendForecast: window.buildTrendForecast,
      generateForecastText,
      computeForecastText,
      loadForecastBadgeData: window.loadForecastBadgeData,
      saveForecastSnapshot,
      syncForecastSnapshotsFromSupabase
    };
  }
  if (typeof globalThis !== "undefined") {
    globalThis.computeForecastText = computeForecastText;
    globalThis.generateForecastText = generateForecastText;
    globalThis.loadForecastBadgeData = loadForecastBadgeData;
    globalThis.saveForecastSnapshot = saveForecastSnapshot;
    globalThis.syncForecastSnapshotsFromSupabase = syncForecastSnapshotsFromSupabase;
    globalThis.buildTrendForecast = buildTrendForecast;
  }
  if (typeof window !== "undefined") {
    window.buildTrendForecast = buildTrendForecast;
    window.loadForecastBadgeData = loadForecastBadgeData;
  }

  // src/modules/forecastSurface.js
  function buildForecastRenderPlan({ now, latestForecastMessage, computeForecastText: computeForecastText2 }) {
    const hour = now.hour;
    if (hour >= 20) {
      const targetDate = now.plus({ days: 1 });
      const targetDow = targetDate.weekday === 7 ? 0 : targetDate.weekday;
      if (targetDow === 0) {
        return {
          title: "\u{1F324} Tomorrow\u2019s Forecast",
          message: "Enjoy your day off \u2764\uFE0F",
          shouldSyncBeforeRender: true,
          shouldPersistRemote: false,
          iso: targetDate.toISODate(),
          targetDow
        };
      }
      const forecastText = computeForecastText2({ targetDow }) || "Forecast unavailable";
      return {
        title: "\u{1F324} Tomorrow\u2019s Forecast",
        message: forecastText,
        shouldSyncBeforeRender: true,
        shouldPersistRemote: true,
        iso: targetDate.toISODate(),
        targetDow
      };
    }
    if (hour < 8) {
      const todayIso2 = now.toISODate();
      if ((latestForecastMessage == null ? void 0 : latestForecastMessage.iso) === todayIso2 && (latestForecastMessage == null ? void 0 : latestForecastMessage.text)) {
        return {
          title: "\u{1F324} Tomorrow\u2019s Forecast",
          message: latestForecastMessage.text,
          shouldSyncBeforeRender: false,
          shouldPersistRemote: false,
          iso: todayIso2,
          targetDow: now.weekday === 7 ? 0 : now.weekday
        };
      }
      const todayDow = now.weekday === 7 ? 0 : now.weekday;
      const forecastText = computeForecastText2({ targetDow: todayDow }) || "Forecast unavailable";
      return {
        title: "\u{1F324} Tomorrow\u2019s Forecast",
        message: forecastText,
        shouldSyncBeforeRender: false,
        shouldPersistRemote: true,
        iso: todayIso2,
        targetDow: todayDow
      };
    }
    return {
      title: "\u2764",
      message: "Stay safe out there my Stallion.",
      shouldSyncBeforeRender: false,
      shouldPersistRemote: false,
      iso: null,
      targetDow: null
    };
  }
  function buildForecastSnapshotFromPayload(payload, { userId = null, tags = [] } = {}) {
    if (!payload || !payload.work_date) return null;
    if (payload.status === "off") return null;
    const iso = payload.work_date;
    const dt = DateTime.fromISO(iso, { zone: ZONE });
    const weekday = dt.isValid ? dt.weekday % 7 : new Date(iso).getDay();
    const hours = Number(payload.hours);
    const officeHours = Number(payload.office_minutes);
    return {
      iso,
      weekday,
      totalTime: Number.isFinite(hours) ? Math.round(hours * 60) : null,
      officeTime: Number.isFinite(officeHours) ? Math.round(officeHours * 60) : null,
      endTime: payload.end_time || payload.return_time || null,
      tags,
      user_id: userId || null
    };
  }

  // src/modules/predictionRecord.js
  function mean(values) {
    if (!Array.isArray(values) || !values.length) return null;
    const total = values.reduce((sum, value) => sum + value, 0);
    return total / values.length;
  }
  function parseHours(value) {
    const num = normalizeHoursValue(value);
    return Number.isFinite(num) && num > 0 ? num : null;
  }
  function scoreRowCompleteness(row) {
    if (!row || row.status === "off") return -1;
    let score = 0;
    if (row == null ? void 0 : row.end_time) score += 3;
    if (row == null ? void 0 : row.return_time) score += 2;
    if (Number(row == null ? void 0 : row.hours) > 0) score += 4;
    if (Number(row == null ? void 0 : row.route_minutes) > 0) score += 2;
    if (Number(row == null ? void 0 : row.office_minutes) > 0) score += 1;
    return score;
  }
  function selectBestRow(rows) {
    if (!Array.isArray(rows) || !rows.length) return null;
    return rows.reduce((best, row) => scoreRowCompleteness(row) > scoreRowCompleteness(best) ? row : best, null);
  }
  function parseDateTimeForIso(iso, timeString) {
    if (!(iso && timeString)) return null;
    const value = String(timeString).trim();
    if (!value) return null;
    const dt = DateTime.fromISO(`${iso}T${value}`, { zone: ZONE });
    return dt.isValid ? dt : null;
  }
  function predictedEndDateTime(iso, hours, { startHour = 8.5, startTime = null } = {}) {
    if (!(iso && Number.isFinite(hours) && hours > 0)) return null;
    const parsedStart = parseDateTimeForIso(iso, startTime);
    const wholeHour = Math.trunc(startHour);
    const minutePart = Math.round((startHour - wholeHour) * 60);
    const base = parsedStart || DateTime.fromISO(iso, { zone: ZONE }).set({ hour: wholeHour, minute: minutePart, second: 0, millisecond: 0 });
    return base.plus({ hours });
  }
  function timeStringToClock(iso, timeString) {
    const dt = parseDateTimeForIso(iso, timeString);
    return dt ? dt.toFormat("h:mm a") : timeString ? String(timeString).trim() || null : null;
  }
  function clockDeltaMinutes(predictedDt, actualDt) {
    if (!(predictedDt && actualDt)) return null;
    return Math.round(actualDt.diff(predictedDt, "minutes").minutes);
  }
  function buildPredictionRecord(rows, options = {}) {
    var _a5;
    const now = options.now || DateTime.now().setZone(ZONE);
    const todayIso2 = options.todayIso || now.toISODate();
    const todayDow = (_a5 = options.todayDow) != null ? _a5 : now.weekday % 7;
    const startHour = Number.isFinite(options.startHour) ? options.startHour : 8.5;
    const sourceRows = Array.isArray(rows) ? rows.filter((row) => row && row.status !== "off") : [];
    const todayCandidates = sourceRows.filter((row) => row.work_date === todayIso2);
    const todayRow = selectBestRow(todayCandidates);
    const historicalRows = sourceRows.filter((row) => row.work_date !== todayIso2);
    const sameDowRows = historicalRows.filter((row) => dowIndex(row.work_date) === todayDow);
    const predictedTotalHours = mean(sameDowRows.map((row) => parseHours(row.hours)).filter(Boolean));
    const predictedOfficeHours = mean(sameDowRows.map((row) => parseHours(row.office_minutes)).filter(Boolean));
    const predictedRouteHours = mean(sameDowRows.map((row) => parseHours(row.route_minutes)).filter(Boolean));
    const predictedStartTime = (todayRow == null ? void 0 : todayRow.start_time) || options.startTime || null;
    const predictedEndDt = predictedEndDateTime(todayIso2, predictedTotalHours, { startHour, startTime: predictedStartTime });
    const predictedEndTime = predictedEndDt ? predictedEndDt.toFormat("h:mm a") : null;
    const actualTotalHours = parseHours(todayRow == null ? void 0 : todayRow.hours);
    const actualOfficeHours = parseHours(todayRow == null ? void 0 : todayRow.office_minutes);
    const actualRouteHours = parseHours(todayRow == null ? void 0 : todayRow.route_minutes);
    const actualEndDt = parseDateTimeForIso(todayIso2, (todayRow == null ? void 0 : todayRow.end_time) || (todayRow == null ? void 0 : todayRow.return_time) || null);
    const actualEndTime = actualEndDt ? actualEndDt.toFormat("h:mm a") : timeStringToClock(todayIso2, (todayRow == null ? void 0 : todayRow.end_time) || (todayRow == null ? void 0 : todayRow.return_time) || null);
    const deltaHours = predictedTotalHours != null && actualTotalHours != null ? actualTotalHours - predictedTotalHours : null;
    const deltaEndMinutes = clockDeltaMinutes(predictedEndDt, actualEndDt);
    return {
      iso: todayIso2,
      weekday: todayDow,
      source: {
        type: sameDowRows.length ? "weekday_average" : "no_weekday_history",
        sampleSize: sameDowRows.length
      },
      predicted: {
        totalHours: predictedTotalHours,
        officeHours: predictedOfficeHours,
        routeHours: predictedRouteHours,
        startTime: predictedStartTime,
        endTime: predictedEndTime
      },
      actual: {
        totalHours: actualTotalHours,
        officeHours: actualOfficeHours,
        routeHours: actualRouteHours,
        endTime: actualEndTime
      },
      delta: {
        totalHours: deltaHours,
        totalMinutes: Number.isFinite(deltaHours) ? Math.round(deltaHours * 60) : null,
        endMinutes: deltaEndMinutes,
        hitMiss: deltaHours == null ? null : Math.abs(deltaHours * 60) <= 15 ? "hit" : "miss"
      },
      row: todayRow
    };
  }

  // src/modules/preShiftRouteForecast.js
  var PRE_SHIFT_ROUTE_FORECAST_STORAGE_KEY = "routeStats.preShiftRouteForecasts.v1";
  function mean2(values) {
    if (!Array.isArray(values) || !values.length) return null;
    return values.reduce((total, value) => total + value, 0) / values.length;
  }
  function isValidModel(model) {
    return !!(model && Number.isFinite(model.a) && Number.isFinite(model.bp) && Number.isFinite(model.bl));
  }
  function buildPreShiftRouteForecast(rows, { targetIso, model, now = DateTime.now().setZone(ZONE) } = {}) {
    const target = DateTime.fromISO(targetIso || "", { zone: ZONE });
    if (!target.isValid || !isValidModel(model)) return null;
    const expectedDow = dowIndex(target.toISODate());
    const historicalRows = (rows || []).filter((row) => row && row.status !== "off" && row.work_date !== target.toISODate() && dowIndex(row.work_date) === expectedDow && (Number(row.parcels) > 0 || Number(row.letters) > 0));
    const expectedParcels = mean2(historicalRows.map((row) => Number(row.parcels) || 0));
    const expectedLetters = mean2(historicalRows.map((row) => Number(row.letters) || 0));
    if (!Number.isFinite(expectedParcels) || !Number.isFinite(expectedLetters)) return null;
    const predictedMinutes = Math.round(model.a + model.bp * expectedParcels + model.bl * expectedLetters);
    if (!Number.isFinite(predictedMinutes) || predictedMinutes <= 0) return null;
    return {
      iso: target.toISODate(),
      weekday: expectedDow,
      forecastedAt: now.toISO(),
      expectedParcels,
      expectedLetters,
      predictedMinutes,
      sampleSize: historicalRows.length,
      modelR2: Number.isFinite(model.r2) ? model.r2 : null,
      modelSampleSize: Number.isFinite(model.n) ? model.n : null
    };
  }
  function loadPreShiftRouteForecasts(storage = globalThis.localStorage) {
    try {
      const parsed = JSON.parse((storage == null ? void 0 : storage.getItem(PRE_SHIFT_ROUTE_FORECAST_STORAGE_KEY)) || "[]");
      return Array.isArray(parsed) ? parsed.filter((entry) => entry == null ? void 0 : entry.iso) : [];
    } catch (_err) {
      return [];
    }
  }
  function savePreShiftRouteForecast(snapshot, storage = globalThis.localStorage) {
    if (!(snapshot == null ? void 0 : snapshot.iso) || !Number.isFinite(snapshot.predictedMinutes)) return null;
    const existing = loadPreShiftRouteForecasts(storage);
    const prior = existing.find((entry) => entry.iso === snapshot.iso);
    if (prior) return prior;
    const next = [...existing, snapshot].sort((a, b) => String(a.iso).localeCompare(String(b.iso)));
    try {
      storage == null ? void 0 : storage.setItem(PRE_SHIFT_ROUTE_FORECAST_STORAGE_KEY, JSON.stringify(next));
    } catch (_err) {
    }
    return snapshot;
  }
  function scorePreShiftRouteForecast(iso, actualRouteMinutes, storage = globalThis.localStorage) {
    const actualMinutes = Math.round(Number(actualRouteMinutes));
    if (!iso || !Number.isFinite(actualMinutes) || actualMinutes <= 0) return null;
    const existing = loadPreShiftRouteForecasts(storage);
    const prior = existing.find((entry) => entry.iso === iso);
    if (!prior || !Number.isFinite(prior.predictedMinutes)) return null;
    const residualMinutes = actualMinutes - prior.predictedMinutes;
    const scored = {
      ...prior,
      actualRouteMinutes: actualMinutes,
      residualMinutes,
      hit: Math.abs(residualMinutes) <= 15
    };
    const next = existing.map((entry) => entry.iso === iso ? scored : entry);
    try {
      storage == null ? void 0 : storage.setItem(PRE_SHIFT_ROUTE_FORECAST_STORAGE_KEY, JSON.stringify(next));
    } catch (_err) {
    }
    return scored;
  }

  // src/modules/weeklyComparisons.js
  var WEEKLY_COMPARISON_MODES = {
    calendar_same_range: {
      key: "calendar_same_range",
      label: "Calendar same-range",
      description: "Mon..today compared with the same weekday span from last calendar week."
    },
    matched_workday_count: {
      key: "matched_workday_count",
      label: "Matched workday count",
      description: "Current worked days compared with the same count of worked days from the reference week."
    },
    baseline_array: {
      key: "baseline_array",
      label: "Baseline array",
      description: "Current daily totals compared against stored weekday baseline averages."
    }
  };
  function getWeeklyComparisonMode(modeKey) {
    return WEEKLY_COMPARISON_MODES[modeKey] || WEEKLY_COMPARISON_MODES.calendar_same_range;
  }
  function buildWeeklyComparisonPacket(modeKey, payload = {}) {
    const mode = getWeeklyComparisonMode(modeKey);
    const currentTotal = Number(payload.currentTotal);
    const referenceTotal = Number(payload.referenceTotal);
    const deltaPct = Number.isFinite(currentTotal) && Number.isFinite(referenceTotal) && referenceTotal !== 0 ? (currentTotal - referenceTotal) / referenceTotal * 100 : null;
    return {
      mode: mode.key,
      label: mode.label,
      description: mode.description,
      currentTotal: Number.isFinite(currentTotal) ? currentTotal : null,
      referenceTotal: Number.isFinite(referenceTotal) ? referenceTotal : null,
      deltaPct,
      currentDays: Number.isFinite(payload.currentDays) ? payload.currentDays : null,
      referenceDays: Number.isFinite(payload.referenceDays) ? payload.referenceDays : null,
      usedDays: Number.isFinite(payload.usedDays) ? payload.usedDays : null
    };
  }
  function formatWeeklyComparisonSummary(packet, {
    currentLabel = "This week",
    referenceLabel = "Reference",
    valueFormatter = (value) => String(value != null ? value : "\u2014"),
    dayUnit = "day(s)"
  } = {}) {
    if (!packet) return "";
    const parts = [
      `${currentLabel}: ${packet.currentTotal == null ? "\u2014" : valueFormatter(packet.currentTotal)}`
    ];
    if (packet.currentDays != null) parts[0] += ` over ${packet.currentDays} ${dayUnit}`;
    let reference = `${referenceLabel}: ${packet.referenceTotal == null ? "\u2014" : valueFormatter(packet.referenceTotal)}`;
    if (packet.referenceDays != null) reference += ` over ${packet.referenceDays} ${dayUnit}`;
    parts.push(reference);
    return `${packet.label} \xB7 ${parts.join(". ")}`;
  }

  // src/modules/evaluationPay.js
  function getEvaluationPayAllocation(profile) {
    const annualPay = Number(profile == null ? void 0 : profile.annualSalary);
    if (!Number.isFinite(annualPay) || annualPay <= 0) return null;
    return { annualPay, calendarMonths: 6, payShare: 0.5, evaluationPay: annualPay / 2 };
  }
  function getEffectiveEvaluationHourly(profile, loggedHours) {
    const allocation = getEvaluationPayAllocation(profile);
    const hours = Number(loggedHours);
    if (!allocation || !Number.isFinite(hours) || hours <= 0) return null;
    return allocation.evaluationPay / hours;
  }

  // src/modules/userSettingsSync.js
  var USER_SETTINGS_TABLE = "user_settings";
  var USER_SETTINGS_SELECT = "eval_profiles, active_eval_id, vacation_ranges, extra_trip, ai_token_usage, diagnostics_dismissed";
  function mergeDismissedResiduals(localList = [], remoteList = []) {
    const byIso = /* @__PURE__ */ new Map();
    const mergeOne = (item) => {
      const iso = (item == null ? void 0 : item.iso) || (item == null ? void 0 : item.date) || null;
      if (!iso) return;
      const incomingTags = Array.isArray(item.tags) ? item.tags.filter(Boolean) : item.reason ? [{ reason: item.reason, minutes: item.minutes, notedAt: item.notedAt }] : [];
      const current = byIso.get(iso) || { iso, tags: [] };
      const seen = new Set(current.tags.map((tag) => `${(tag == null ? void 0 : tag.key) || ""}:${String((tag == null ? void 0 : tag.reason) || "").toLowerCase()}`));
      incomingTags.forEach((tag) => {
        const key = `${(tag == null ? void 0 : tag.key) || ""}:${String((tag == null ? void 0 : tag.reason) || "").toLowerCase()}`;
        if (!key || seen.has(key)) return;
        seen.add(key);
        current.tags.push(tag);
      });
      byIso.set(iso, current);
    };
    (localList || []).forEach(mergeOne);
    (remoteList || []).forEach(mergeOne);
    return Array.from(byIso.values()).sort((a, b) => String(a.iso).localeCompare(String(b.iso)));
  }
  function buildUserSettingsPayload({
    evalProfiles = [],
    activeEvalId = null,
    vacationRanges = [],
    extraTripEma = null,
    tokenUsage = null,
    dismissedList = []
  } = {}) {
    return {
      eval_profiles: evalProfiles,
      active_eval_id: activeEvalId || null,
      vacation_ranges: vacationRanges,
      extra_trip: Number.isFinite(extraTripEma) ? { ema: extraTripEma } : null,
      ai_token_usage: tokenUsage || null,
      diagnostics_dismissed: dismissedList || []
    };
  }
  function applyRemoteUserSettingsData(data, deps = {}) {
    var _a5, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k;
    let pushTokenUsageAfterSync = false;
    let pushDiagnosticsAfterSync = false;
    if (!data || typeof data !== "object") {
      return { pushTokenUsageAfterSync: true, pushDiagnosticsAfterSync: false };
    }
    if (Array.isArray(data.eval_profiles)) {
      (_a5 = deps.saveEvalProfiles) == null ? void 0 : _a5.call(deps, data.eval_profiles);
      if (data.active_eval_id) (_b = deps.setActiveEvalId) == null ? void 0 : _b.call(deps, data.active_eval_id);
      (_c = deps.syncEvalGlobals) == null ? void 0 : _c.call(deps);
    }
    if (Array.isArray(data.vacation_ranges)) {
      const sanitized = data.vacation_ranges.filter((r) => (r == null ? void 0 : r.from) && (r == null ? void 0 : r.to)).map((r) => ({ from: r.from, to: r.to }));
      const normalized = deps.normalizeRanges ? deps.normalizeRanges(sanitized) : sanitized;
      (_d = deps.applyVacationRanges) == null ? void 0 : _d.call(deps, normalized);
    }
    if (data.extra_trip && typeof data.extra_trip === "object") {
      const emaVal = parseFloat(data.extra_trip.ema);
      if (Number.isFinite(emaVal)) (_e = deps.setExtraTripEma) == null ? void 0 : _e.call(deps, emaVal);
    }
    if (data.ai_token_usage && typeof data.ai_token_usage === "object") {
      const localUsage = (_f = deps.loadTokenUsage) == null ? void 0 : _f.call(deps);
      const merged = ((_g = deps.mergeTokenUsage) == null ? void 0 : _g.call(deps, localUsage, data.ai_token_usage)) || { merged: data.ai_token_usage, source: "incoming" };
      if (merged.source === "incoming") {
        (_h = deps.saveTokenUsage) == null ? void 0 : _h.call(deps, merged.merged, { preserveTimestamp: true });
      } else {
        (_i = deps.saveTokenUsage) == null ? void 0 : _i.call(deps, merged.merged);
        pushTokenUsageAfterSync = true;
      }
    } else {
      pushTokenUsageAfterSync = true;
    }
    if (Array.isArray(data.diagnostics_dismissed)) {
      const local = ((_j = deps.loadDismissedResiduals) == null ? void 0 : _j.call(deps)) || [];
      const merged = mergeDismissedResiduals(local, data.diagnostics_dismissed);
      (_k = deps.saveDismissedResiduals) == null ? void 0 : _k.call(deps, merged);
      pushDiagnosticsAfterSync = JSON.stringify(merged) !== JSON.stringify(data.diagnostics_dismissed);
    }
    return { pushTokenUsageAfterSync, pushDiagnosticsAfterSync };
  }

  // src/modules/volumeModel.js
  function fitVolumeTimeModel(rows, options = {}) {
    const weightFn = typeof options.weightFn === "function" ? options.weightFn : null;
    const minutesForRow = typeof options.minutesForRow === "function" ? options.minutesForRow : (row) => Number(row == null ? void 0 : row.route_minutes) || 0;
    const prepared = (rows || []).filter((row) => row && row.status !== "off").map((row) => {
      const parcels2 = +row.parcels || 0;
      const letters2 = +row.letters || 0;
      const minutes = minutesForRow(row);
      const rawWeight = weightFn ? Number(weightFn(row)) : 1;
      const weight = Number.isFinite(rawWeight) && rawWeight > 0 ? rawWeight : 0;
      return { row, parcels: parcels2, letters: letters2, minutes, weight };
    }).filter((entry) => entry.weight > 0);
    if (!prepared.length) return null;
    const sumW = prepared.reduce((t, e) => t + e.weight, 0);
    if (!(sumW > 0)) return null;
    const mp = prepared.reduce((t, e) => t + e.weight * e.parcels, 0) / sumW;
    const ml = prepared.reduce((t, e) => t + e.weight * e.letters, 0) / sumW;
    const my = prepared.reduce((t, e) => t + e.weight * e.minutes, 0) / sumW;
    let Cpp = 0;
    let Cll = 0;
    let Cpl = 0;
    let Cpy = 0;
    let Cly = 0;
    let SST = 0;
    let SSR = 0;
    for (const e of prepared) {
      const p = e.parcels - mp;
      const l = e.letters - ml;
      const y = e.minutes - my;
      const w = e.weight;
      Cpp += w * p * p;
      Cll += w * l * l;
      Cpl += w * p * l;
      Cpy += w * p * y;
      Cly += w * l * y;
      SST += w * y * y;
    }
    const det = Cpp * Cll - Cpl * Cpl;
    if (!isFinite(det) || Math.abs(det) < 1e-6) return null;
    const bp = (Cpy * Cll - Cpl * Cly) / det;
    const bl = (Cpp * Cly - Cpl * Cpy) / det;
    const a = my - bp * mp - bl * ml;
    const residuals = [];
    for (const e of prepared) {
      const yhat = a + bp * e.parcels + bl * e.letters;
      const resid = e.minutes - yhat;
      residuals.push({
        iso: e.row.work_date,
        parcels: e.parcels,
        letters: e.letters,
        routeMin: e.minutes,
        predMin: yhat,
        residMin: resid,
        weight: e.weight,
        row: e.row
      });
      SSR += e.weight * resid * resid;
    }
    const r2 = SST > 0 ? 1 - SSR / SST : 0;
    const downweighted = prepared.filter((e) => e.weight < 0.999).length;
    return {
      a,
      bp,
      bl,
      r2,
      n: prepared.length,
      residuals,
      weighting: {
        enabled: !!weightFn,
        sumWeights: sumW,
        averageWeight: sumW / prepared.length,
        downweighted
      }
    };
  }
  function learnedLetterWeightFromModel(model) {
    if (!model || !isFinite(model.bp) || Math.abs(model.bp) < 1e-6) return null;
    const w = model.bl / model.bp;
    return isFinite(w) && w >= 0 && w <= 1.5 ? w : null;
  }

  // src/features/diagnostics.js
  function createDiagnostics({
    getFlags,
    filterRowsForView: filterRowsForView2,
    rowsForModelScope: rowsForModelScope2,
    getResidualWeighting: getResidualWeighting2,
    setHolidayDownweightEnabled: setHolidayDownweightEnabled2,
    isHolidayDownweightEnabled: isHolidayDownweightEnabled2,
    loadDismissedResiduals: loadDismissedResiduals2,
    saveDismissedResiduals: saveDismissedResiduals2,
    parseDismissReasonInput: parseDismissReasonInput2,
    rebuildAll: rebuildAll2,
    updateAiSummaryAvailability: updateAiSummaryAvailability2,
    inferBoxholderLabel: inferBoxholderLabel2,
    hasTag: hasTag2,
    summarizeHolidayCatchups: summarizeHolidayCatchups2,
    getCurrentLetterWeight,
    setCurrentLetterWeight,
    combinedVolume: combinedVolume2,
    routeAdjustedMinutes: routeAdjustedMinutes2,
    colorForDelta: colorForDelta2,
    onDismissedChange,
    saveDismissedResidualWithTags: saveDismissedResidualWithTags2
  }) {
    const ACTIVE_RESIDUAL_WINDOW_DAYS = 14;
    const ACTIVE_RESIDUAL_LIMIT = 10;
    const ACTIVE_RESIDUAL_MINUTES = 15;
    if (typeof getFlags !== "function") throw new Error("createDiagnostics: getFlags is required");
    if (typeof filterRowsForView2 !== "function") throw new Error("createDiagnostics: filterRowsForView is required");
    if (typeof rowsForModelScope2 !== "function") throw new Error("createDiagnostics: rowsForModelScope is required");
    if (typeof getResidualWeighting2 !== "function") throw new Error("createDiagnostics: getResidualWeighting is required");
    if (typeof loadDismissedResiduals2 !== "function") throw new Error("createDiagnostics: loadDismissedResiduals is required");
    if (typeof saveDismissedResiduals2 !== "function") throw new Error("createDiagnostics: saveDismissedResiduals is required");
    if (typeof parseDismissReasonInput2 !== "function") throw new Error("createDiagnostics: parseDismissReasonInput is required");
    if (typeof rebuildAll2 !== "function") throw new Error("createDiagnostics: rebuildAll is required");
    if (typeof inferBoxholderLabel2 !== "function") throw new Error("createDiagnostics: inferBoxholderLabel is required");
    if (typeof hasTag2 !== "function") throw new Error("createDiagnostics: hasTag is required");
    if (typeof summarizeHolidayCatchups2 !== "function") throw new Error("createDiagnostics: summarizeHolidayCatchups is required");
    if (typeof getCurrentLetterWeight !== "function") throw new Error("createDiagnostics: getCurrentLetterWeight is required");
    if (typeof setCurrentLetterWeight !== "function") throw new Error("createDiagnostics: setCurrentLetterWeight is required");
    if (typeof combinedVolume2 !== "function") throw new Error("createDiagnostics: combinedVolume is required");
    if (typeof routeAdjustedMinutes2 !== "function") throw new Error("createDiagnostics: routeAdjustedMinutes is required");
    if (typeof colorForDelta2 !== "function") throw new Error("createDiagnostics: colorForDelta is required");
    const notifyDismissedChange = typeof onDismissedChange === "function" ? onDismissedChange : () => {
    };
    const persistDismissedResidualWithTags = typeof saveDismissedResidualWithTags2 === "function" ? saveDismissedResidualWithTags2 : () => null;
    let residModelCache = null;
    let latestDiagnosticsContext = null;
    let routeModelHistoryChart = null;
    const __testApi = {};
    const DAY_COMPARE_STORE = {
      subject: "routeStats.dayCompare.subject",
      mode: "routeStats.dayCompare.mode",
      manual: "routeStats.dayCompare.manual"
    };
    function escapeHtml(str = "") {
      return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }
    function minutesDelta(actualMinutes, expectedMinutes) {
      if (actualMinutes == null || expectedMinutes == null) return 0;
      return actualMinutes - expectedMinutes;
    }
    function formatMinutesDelta(deltaMinutes, zScore) {
      const isZeroish = Math.abs(deltaMinutes) < 0.5;
      let cls = "delta zero";
      let text = "0";
      if (!isZeroish) {
        const sign = deltaMinutes > 0 ? "+" : "\u2212";
        cls = `delta ${deltaMinutes > 0 ? "pos" : "neg"}`;
        text = `${sign}${Math.round(Math.abs(deltaMinutes))}m`;
      }
      if (typeof zScore === "number" && Math.abs(zScore) >= 1.5) {
        cls += " outlier";
      }
      return `<span class="${cls}">${text}</span>`;
    }
    function buildDismissedMap(list) {
      const map = /* @__PURE__ */ new Map();
      (list || []).forEach((item) => {
        if (item && item.iso) map.set(item.iso, item);
      });
      return map;
    }
    function collectWorkedDays(rows, limit = 365) {
      const all = filterRowsForView2(rows || []).filter((r) => r && r.status !== "off" && r.work_date);
      const byDate = /* @__PURE__ */ new Map();
      all.forEach((row) => {
        const key = row.work_date;
        const prev = byDate.get(key);
        if (!prev) {
          byDate.set(key, row);
          return;
        }
        byDate.set(key, choosePreferredDayRow(prev, row));
      });
      const sorted = [...byDate.values()].sort((a, b) => a.work_date < b.work_date ? 1 : -1);
      return limit && sorted.length > limit ? sorted.slice(0, limit) : sorted;
    }
    function choosePreferredDayRow(a, b) {
      const updatedA = Date.parse((a == null ? void 0 : a.updated_at) || (a == null ? void 0 : a.created_at) || "");
      const updatedB = Date.parse((b == null ? void 0 : b.updated_at) || (b == null ? void 0 : b.created_at) || "");
      if (Number.isFinite(updatedA) && Number.isFinite(updatedB) && updatedA !== updatedB) {
        return updatedA > updatedB ? a : b;
      }
      const score = (row) => {
        var _a5, _b, _c;
        const routeHours = normalizeHours((_a5 = row == null ? void 0 : row.route_minutes) != null ? _a5 : row == null ? void 0 : row.routeMinutes);
        const officeHours = normalizeHours((_b = row == null ? void 0 : row.office_minutes) != null ? _b : row == null ? void 0 : row.officeMinutes);
        const combined = routeHours + officeHours;
        const total = normalizeHours((_c = row == null ? void 0 : row.hours) != null ? _c : row == null ? void 0 : row.totalHours);
        if (!combined || !total) return 0;
        const ratio = total > combined ? total / combined : combined / total;
        return ratio <= 1.35 ? 2 : 1;
      };
      const scoreA = score(a);
      const scoreB = score(b);
      if (scoreA !== scoreB) return scoreA > scoreB ? a : b;
      return b;
    }
    function buildDayCompareContext(rows, limit = 365) {
      const worked = collectWorkedDays(rows, limit);
      const byDate = /* @__PURE__ */ new Map();
      worked.forEach((r) => byDate.set(r.work_date, r));
      return { worked, byDate };
    }
    function getSubjectMetrics(context, iso) {
      if (!context) return null;
      const row = iso && context.byDate.get(iso) || context.worked[0];
      return row ? dayMetricsFromRow(row, { source: "subject", label: row.work_date }) : null;
    }
    function getLastSameWeekdayMetrics(context, iso) {
      if (!context || !iso) return null;
      const targetDow = dowIndex(iso);
      for (const row of context.worked) {
        if (row.work_date === iso) continue;
        if (row.work_date < iso && dowIndex(row.work_date) === targetDow) {
          const label = `Last ${WEEKDAY_NAMES[targetDow]} (${row.work_date})`;
          return dayMetricsFromRow(row, { source: "lastSameWeekday", label });
        }
      }
      return null;
    }
    function getWeekdayBaselineMetrics(context, iso) {
      if (!context || !iso) return null;
      const targetDow = dowIndex(iso);
      const candidates = context.worked.filter((r) => r.work_date !== iso && dowIndex(r.work_date) === targetDow);
      if (!candidates.length) return null;
      const label = `Typical ${WEEKDAY_NAMES[targetDow]}`;
      return aggregateDayMetrics(candidates, { source: "weekdayAverage", type: "average", dow: targetDow, label });
    }
    function getCustomReferenceMetrics(context, iso) {
      if (!context || !iso) return null;
      const row = context.byDate.get(iso);
      return row ? dayMetricsFromRow(row, { source: "manualReference", label: row.work_date }) : null;
    }
    function dayMetricsFromRow(row, meta) {
      var _a5, _b;
      if (!row) return null;
      const parcels2 = +row.parcels || 0;
      const letters2 = +row.letters || 0;
      const volume = combinedVolume2(parcels2, letters2);
      const routeHours = normalizeHours((_a5 = row.route_minutes) != null ? _a5 : row.routeMinutes);
      const officeHours = normalizeHours((_b = row.office_minutes) != null ? _b : row.officeMinutes);
      const totalHours = normalizeTotalHours(row, routeHours, officeHours);
      const miles2 = Number(row.miles) || 0;
      const efficiencyMinutes = volume > 0 ? routeHours * 60 / volume : null;
      return {
        ...meta,
        workDate: row.work_date,
        totalHours,
        routeHours,
        officeHours,
        parcels: parcels2,
        letters: letters2,
        volume,
        miles: miles2,
        mood: row.mood || null,
        notes: row.notes || null,
        weather: inferWeather(row),
        reason: inferReason(row),
        efficiencyMinutes
      };
    }
    function aggregateDayMetrics(rows, meta) {
      const valid = rows.filter(Boolean);
      if (!valid.length) return null;
      const totals = valid.reduce((acc, row) => {
        var _a5, _b;
        const routeHours = normalizeHours((_a5 = row.route_minutes) != null ? _a5 : row.routeMinutes);
        const officeHours = normalizeHours((_b = row.office_minutes) != null ? _b : row.officeMinutes);
        acc.totalHours += normalizeTotalHours(row, routeHours, officeHours);
        acc.routeHours += routeHours;
        acc.officeHours += officeHours;
        acc.parcels += +row.parcels || 0;
        acc.letters += +row.letters || 0;
        acc.miles += +row.miles || 0;
        return acc;
      }, { totalHours: 0, routeHours: 0, officeHours: 0, parcels: 0, letters: 0, miles: 0 });
      const volume = combinedVolume2(totals.parcels, totals.letters) / valid.length;
      const efficiencyMinutes = volume > 0 ? totals.routeHours * 60 / valid.length / volume : null;
      return {
        ...meta,
        count: valid.length,
        totalHours: totals.totalHours / valid.length,
        routeHours: totals.routeHours / valid.length,
        officeHours: totals.officeHours / valid.length,
        parcels: totals.parcels / valid.length,
        letters: totals.letters / valid.length,
        miles: totals.miles / valid.length,
        volume,
        efficiencyMinutes,
        raw: { rows: valid, totals }
      };
    }
    __testApi.dayMetricsFromRow = dayMetricsFromRow;
    __testApi.aggregateDayMetrics = aggregateDayMetrics;
    function computeDeltaDetails(subject, reference) {
      var _a5, _b, _c, _d, _e;
      if (!subject || !reference) return { rows: [], highlights: [], reasoning: "" };
      const metricDefs = [
        { key: "totalHours", label: "Total hours", decimals: 2, suffix: "h" },
        { key: "routeHours", label: "Route hours", decimals: 2, suffix: "h" },
        { key: "officeHours", label: "Office hours", decimals: 2, suffix: "h" },
        { key: "parcels", label: "Parcels", decimals: 0 },
        { key: "letters", label: "Letters", decimals: 0 },
        { key: "volume", label: "Volume (parcels + w\xD7letters)", decimals: 2 },
        { key: "miles", label: "Miles", decimals: 1, suffix: "mi" },
        { key: "efficiencyMinutes", label: "Route minutes per volume", decimals: 1, suffix: "m/vol", invert: true }
      ];
      const rowsOut = [];
      const highlights = [];
      for (const def of metricDefs) {
        const subjVal = subject[def.key];
        const refVal = reference[def.key];
        const delta = subjVal != null && refVal != null ? subjVal - refVal : null;
        const pct = refVal != null && refVal !== 0 && delta != null ? delta / refVal * 100 : null;
        const colorDelta = def.invert && pct != null ? -pct : pct;
        const displayDelta = delta == null ? "\u2014" : formatNumber2(delta, { decimals: (_a5 = def.decimals) != null ? _a5 : 2, suffix: def.suffix || "" });
        const pctTxt = pct == null || !Number.isFinite(pct) ? "" : ` (${pct >= 0 ? "+" : ""}${Math.round(pct)}%)`;
        const deltaText = delta == null ? "\u2014" : `${displayDelta}${pctTxt}`;
        const subjectText = formatNumber2(subjVal, { decimals: (_b = def.decimals) != null ? _b : 2, suffix: def.suffix || "" });
        const referenceText = formatNumber2(refVal, { decimals: (_c = def.decimals) != null ? _c : 2, suffix: def.suffix || "" });
        const color = colorForDelta2(colorDelta != null ? colorDelta : 0).fg;
        rowsOut.push({
          key: def.key,
          label: def.label,
          subjectText,
          referenceText,
          deltaText,
          color,
          delta,
          pct,
          score: Math.abs((_d = pct != null ? pct : delta) != null ? _d : 0)
        });
        if (delta != null) {
          highlights.push({ key: def.key, label: def.label, deltaText, color, score: Math.abs((_e = pct != null ? pct : delta) != null ? _e : 0) });
        }
      }
      highlights.sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
      const reasoningBits = [];
      if (subject.reason) reasoningBits.push(`Subject reason: ${subject.reason}`);
      if (reference.reason) reasoningBits.push(`Reference reason: ${reference.reason}`);
      const reasoning = reasoningBits.join(" \xB7 ");
      return { rows: rowsOut, highlights, reasoning };
    }
    __testApi.deltaDetails = computeDeltaDetails;
    function inferWeather(row) {
      const raw = String(row.weather_json || "");
      const parts = raw.split("\xB7").map((s) => s.trim()).filter(Boolean);
      return parts.filter((p) => !/^Reason:/i.test(p)).join(" \xB7 ");
    }
    function inferReason(row) {
      const raw = String(row.weather_json || "");
      const match = raw.match(/Reason:\s*([^·]+)/i);
      return match ? match[1].trim() : null;
    }
    const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    function summarizeEntry(row, model, stats, dismissedMap) {
      const iso = row.work_date;
      const dtObj = DateTime.fromISO(iso, { zone: ZONE });
      const weekday = dtObj.toFormat("ccc");
      const monthDay = dtObj.toFormat("LLL dd");
      const isHolidayCatchup = hasTag2(row, "holiday_catchup");
      const dt = `${weekday} ${monthDay}`;
      const dtHtml = isHolidayCatchup ? `<span class="diag-day-amber" title="Holiday catch-up day">${escapeHtml(dt)}</span>` : escapeHtml(dt);
      const actualMinutes = routeAdjustedMinutes2(row);
      const expectedMinutes = model ? model.a + model.bp * (+row.parcels || 0) + model.bl * (+row.letters || 0) : null;
      const deltaMinutes = minutesDelta(actualMinutes, expectedMinutes);
      const zScore = stats.std > 0 ? (deltaMinutes - stats.mean) / stats.std : null;
      const deltaHtml = formatMinutesDelta(deltaMinutes, zScore);
      const parcels2 = +row.parcels || 0;
      const letters2 = +row.letters || 0;
      const boxholders2 = escapeHtml(inferBoxholderLabel2(row));
      const weatherRaw = String(row.weather_json || "");
      const weatherPieces = weatherRaw.split("\xB7").map((s) => s.trim()).filter(Boolean);
      const weatherDisplayParts = weatherPieces.filter((p) => !/^Reason:/i.test(p) && !/^SecondTrip:/i.test(p) && !/^Box:/i.test(p) && !/^Break:/i.test(p)).map((p) => p.replace(/partly\s+cloudy/i, "PC"));
      const weatherSnippet = weatherRaw.replace(/Reason:\s*[^·]+/ig, "").trim();
      const weatherShort = weatherDisplayParts.length ? weatherDisplayParts.slice(0, 2).join(" \xB7 ") : "\u2014";
      const weather2 = escapeHtml(weatherShort);
      const weatherCell = weather2;
      const rawNotes = (row.notes || "").trim();
      const notePlainFull = rawNotes.replace(/\s+/g, " ").trim();
      const noteFullEncoded = encodeURIComponent(notePlainFull);
      const notesHtml = notePlainFull ? `<button class="ghost diag-note" data-note-full="${noteFullEncoded}">Read full</button>` : "\u2014";
      return {
        iso,
        dt,
        dtHtml,
        parcels: parcels2,
        letters: letters2,
        expectedMinutes,
        actualMinutes,
        deltaHtml,
        boxholders: boxholders2,
        weatherCell,
        notesHtml,
        weatherSnippet,
        notesPlain: notePlainFull
      };
    }
    function fitVolumeTimeModel3(rows, opts) {
      return fitVolumeTimeModel(rows, {
        weightFn: opts == null ? void 0 : opts.weightFn,
        minutesForRow: routeAdjustedMinutes2
      });
    }
    function learnedLetterWeight(model) {
      return learnedLetterWeightFromModel(model);
    }
    function computeResidualForRow(row, model) {
      if (!model) return null;
      const y = routeAdjustedMinutes2(row);
      const p = +row.parcels || 0;
      const l = +row.letters || 0;
      const yhat = model.a + model.bp * p + model.bl * l;
      return y - yhat;
    }
    function getResidualModel2(rows) {
      if (residModelCache) return residModelCache;
      const worked = (rows || []).filter((r) => r && r.status !== "off" && (+r.parcels || 0) + (+r.letters || 0) > 0).sort((a, b) => a.work_date < b.work_date ? -1 : 1);
      const scoped = rowsForModelScope2(worked);
      const weightCfg = getResidualWeighting2();
      residModelCache = fitVolumeTimeModel3(scoped, weightCfg.fn ? { weightFn: weightCfg.fn } : void 0);
      return residModelCache;
    }
    function renderModelStrip(model) {
      const el = document.getElementById("liveModelStrip");
      if (!el) return;
      if (!model) {
        el.style.display = "none";
        return;
      }
      const bp = document.getElementById("lm-bp");
      const bl = document.getElementById("lm-bl");
      const wv = document.getElementById("lm-w");
      const r2 = document.getElementById("lm-r2");
      const weight = model.bp && isFinite(model.bp) ? model.bl / model.bp : NaN;
      if (bp) bp.textContent = model.bp.toFixed(2);
      if (bl) bl.textContent = model.bl.toFixed(3);
      if (wv) wv.textContent = isFinite(weight) ? weight.toFixed(2) : "\u2014";
      if (r2) r2.textContent = `${(Math.max(0, Math.min(1, model.r2)) * 100).toFixed(0)}%`;
      el.style.display = "flex";
    }
    function buildRouteModelHistory(model) {
      const card = document.getElementById("routeModelHistoryCard");
      const metricsEl = document.getElementById("routeModelHistoryMetrics");
      const chartCanvas = document.getElementById("routeModelHistoryChart");
      const noteEl = document.getElementById("routeModelHistoryNote");
      const infoBtn = document.getElementById("routeModelHistoryInfoBtn");
      const infoEl = document.getElementById("routeModelHistoryInfo");
      const diagnosticsBtn = document.getElementById("routeModelHistoryDiagnosticsBtn");
      if (!card || !metricsEl || !chartCanvas || !noteEl) return;
      if (infoBtn && infoEl) {
        infoBtn.onclick = () => {
          const isOpen = infoEl.style.display !== "none";
          infoEl.style.display = isOpen ? "none" : "";
          infoBtn.setAttribute("aria-expanded", String(!isOpen));
        };
      }
      if (diagnosticsBtn) {
        diagnosticsBtn.onclick = () => {
          var _a5;
          const toggle = document.getElementById("toggleDiagDetails");
          const diagnosticsCard = document.getElementById("diagnosticsCard");
          if (toggle && toggle.getAttribute("aria-expanded") !== "true") toggle.click();
          (_a5 = diagnosticsCard == null ? void 0 : diagnosticsCard.scrollIntoView) == null ? void 0 : _a5.call(diagnosticsCard, { behavior: "smooth", block: "start" });
        };
      }
      if (routeModelHistoryChart && typeof routeModelHistoryChart.destroy === "function") {
        try {
          routeModelHistoryChart.destroy();
        } catch (_) {
        }
        routeModelHistoryChart = null;
      }
      if (!model || !Array.isArray(model.residuals) || !model.residuals.length) {
        card.style.display = "none";
        return;
      }
      const recent = [...model.residuals].filter((item) => item && Number.isFinite(item.residMin) && item.iso).sort((a, b) => String(a.iso).localeCompare(String(b.iso))).slice(-30);
      if (!recent.length) {
        card.style.display = "none";
        return;
      }
      const hitMinutes = 15;
      const absoluteResiduals = recent.map((item) => Math.abs(item.residMin)).sort((a, b) => a - b);
      const medianAbsolute = absoluteResiduals.length % 2 ? absoluteResiduals[(absoluteResiduals.length - 1) / 2] : (absoluteResiduals[absoluteResiduals.length / 2 - 1] + absoluteResiduals[absoluteResiduals.length / 2]) / 2;
      const hits = recent.filter((item) => Math.abs(item.residMin) <= hitMinutes).length;
      const hitRate = Math.round(hits / recent.length * 100);
      const averageBias = recent.reduce((sum, item) => sum + item.residMin, 0) / recent.length;
      const latest = recent[recent.length - 1];
      const r2Pct = Math.round(Math.max(0, Math.min(1, model.r2 || 0)) * 100);
      const biasText = Math.abs(averageBias) < 0.5 ? "Near zero" : `${averageBias > 0 ? "+" : ""}${Math.round(averageBias)}m`;
      const biasNote = Math.abs(averageBias) < 0.5 ? "No consistent direction" : averageBias > 0 ? "Routes tend longer than predicted" : "Routes tend faster than predicted";
      metricsEl.innerHTML = [
        { label: "Recent hit rate", value: `${hitRate}%`, meta: `${hits}/${recent.length} within \xB1${hitMinutes}m` },
        { label: "Median miss", value: `${Math.round(medianAbsolute)}m`, meta: "Typical absolute route error" },
        { label: "Recent bias", value: biasText, meta: biasNote },
        { label: "Model confidence", value: `${r2Pct}%`, meta: `R\xB2 on ${model.n} worked days` }
      ].map((item) => `<div class="stat" style="padding:10px"><small>${item.label}</small><span class="statValue" style="font-size:1.35rem">${item.value}</span><small class="muted">${item.meta}</small></div>`).join("");
      const latestDate = DateTime.fromISO(latest.iso, { zone: ZONE });
      const latestLabel = latestDate.isValid ? latestDate.toFormat("ccc, LLL d") : latest.iso;
      noteEl.textContent = `Latest result: ${latestLabel} \xB7 Actual ${(latest.routeMin / 60).toFixed(2)}h vs ${(latest.predMin / 60).toFixed(2)}h predicted \xB7 ${latest.residMin >= 0 ? "+" : ""}${Math.round(latest.residMin)}m.`;
      card.style.display = "block";
      if (typeof Chart === "undefined") return;
      routeModelHistoryChart = new Chart(chartCanvas, {
        type: "bar",
        data: {
          labels: recent.map((item) => {
            const dt = DateTime.fromISO(item.iso, { zone: ZONE });
            return dt.isValid ? dt.toFormat("LLL d") : item.iso;
          }),
          datasets: [{
            label: "Actual minus predicted route time",
            data: recent.map((item) => Math.round(item.residMin)),
            backgroundColor: recent.map((item) => item.residMin > hitMinutes ? "rgba(239, 68, 68, 0.65)" : item.residMin < -hitMinutes ? "rgba(34, 197, 94, 0.65)" : "rgba(148, 163, 184, 0.55)"),
            borderRadius: 3,
            borderSkipped: false
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: "nearest", intersect: false },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                title: (items) => {
                  var _a5;
                  const item = recent[(_a5 = items == null ? void 0 : items[0]) == null ? void 0 : _a5.dataIndex];
                  return (item == null ? void 0 : item.iso) || "Route result";
                },
                label: (ctx) => {
                  const item = recent[ctx.dataIndex];
                  if (!item) return "No result";
                  return [
                    `Actual ${(item.routeMin / 60).toFixed(2)}h \xB7 Predicted ${(item.predMin / 60).toFixed(2)}h`,
                    `Residual ${item.residMin >= 0 ? "+" : ""}${Math.round(item.residMin)}m`
                  ];
                }
              }
            }
          },
          scales: {
            x: { ticks: { color: "#94a3b8", maxRotation: 0, autoSkip: true, maxTicksLimit: 8 }, grid: { display: false } },
            y: {
              ticks: { color: "#94a3b8", callback: (value) => `${value}m` },
              grid: { color: "rgba(148, 163, 184, 0.12)" }
            }
          }
        }
      });
    }
    function buildDiagnostics2(rows) {
      var _a5, _b, _c, _d, _e;
      const filteredRows = filterRowsForView2(rows || []);
      const card = document.getElementById("diagnosticsCard");
      if (!card) return;
      card.style.display = "block";
      residModelCache = null;
      const worked = filteredRows.filter((r) => r && r.status !== "off" && (+r.parcels || 0) + (+r.letters || 0) > 0).sort((a, b) => a.work_date < b.work_date ? -1 : 1);
      const scoped = rowsForModelScope2(worked);
      const weightCfg = getResidualWeighting2();
      const model = fitVolumeTimeModel3(scoped, weightCfg.fn ? { weightFn: weightCfg.fn } : void 0);
      renderModelStrip(model);
      buildRouteModelHistory(model);
      const badge = document.getElementById("diagModelBadge");
      const summaryEl = document.getElementById("diagSummary");
      const weightBtn = document.getElementById("diagHolidayWeightBtn");
      const weightNote = document.getElementById("diagWeightNote");
      const manageDismissBtn = document.getElementById("diagManageDismissed");
      const tbody = document.getElementById("diagTableBody");
      const toggleBtn = document.getElementById("toggleDiagDetails");
      const details = document.getElementById("diagDetails");
      if (weightBtn) {
        if (!weightBtn.dataset.bound) {
          weightBtn.addEventListener("click", () => {
            const next = !(isHolidayDownweightEnabled2 == null ? void 0 : isHolidayDownweightEnabled2());
            setHolidayDownweightEnabled2 == null ? void 0 : setHolidayDownweightEnabled2(next);
            residModelCache = null;
            rebuildAll2();
          });
          weightBtn.dataset.bound = "1";
        }
        const enabled = !!weightCfg.enabled;
        weightBtn.classList.toggle("active", enabled);
        weightBtn.textContent = enabled ? "Downweight holiday catch-up \xB7 ON" : "Downweight holiday catch-up \xB7 OFF";
      }
      if (manageDismissBtn && !manageDismissBtn.dataset.bound) {
        manageDismissBtn.addEventListener("click", () => {
          const list = loadDismissedResiduals2();
          if (!list.length) {
            window.alert("No dismissed residuals yet.");
            return;
          }
          const lines = list.map((item) => {
            const tagSummary = (item.tags || []).map((tag) => {
              const label = tagLabelForKey(tag.key || tag.reason);
              return tag.minutes != null ? `${label} ${tag.minutes}m` : label;
            }).join(", ");
            return `${item.iso}${tagSummary ? ` \xB7 ${tagSummary}` : ""}`;
          }).join("\n");
          const input = window.prompt(`Dismissed residuals:
${lines}

Enter a date (yyyy-mm-dd) to reinstate, or leave blank to keep all:`, "");
          if (!input) return;
          const trimmed = input.trim();
          if (!trimmed) return;
          const updated = list.filter((item) => item.iso !== trimmed);
          if (updated.length === list.length) {
            window.alert(`No dismissed entry found for ${trimmed}.`);
            return;
          }
          saveDismissedResiduals2(updated);
          notifyDismissedChange();
          rebuildAll2();
        });
        manageDismissBtn.dataset.bound = "1";
      }
      if (!model) {
        renderModelStrip(null);
        if (badge) badge.textContent = "Insufficient data";
        if (summaryEl) summaryEl.textContent = "Need more worked days with parcels/letters to estimate impact.";
        if (tbody) tbody.innerHTML = "";
        return;
      }
      const dismissedList = loadDismissedResiduals2();
      const dismissedMap = buildDismissedMap(dismissedList);
      const weight = learnedLetterWeight(model);
      if (weight != null) {
        const current = getCurrentLetterWeight();
        const smoothed = +(0.7 * current + 0.3 * weight).toFixed(4);
        setCurrentLetterWeight(smoothed);
      }
      if (badge) {
        const wTxt = weight != null ? weight.toFixed(2) : "\u2014";
        badge.innerHTML = `<small class="modelMetric">bp</small> <span>${model.bp.toFixed(2)}</span> \xB7 <small class="modelMetric">bl</small> <span>${model.bl.toFixed(3)}</span> \xB7 <small class="modelMetric">w</small> <span>${wTxt}</span>`;
      }
      const catchupSummary = summarizeHolidayCatchups2(filteredRows);
      let summaryTextForContext = "";
      if (summaryEl) {
        const pct = Math.round(Math.max(0, Math.min(1, model.r2)) * 100);
        let summaryText = `Fit on ${model.n} days \xB7 R\xB2 ${pct}% \xB7 Predicts route minutes from parcels & letters.`;
        if (catchupSummary.count) {
          const extraHours = catchupSummary.addedMinutes ? (catchupSummary.addedMinutes / 60).toFixed(1) : null;
          const ratioTxt = catchupSummary.avgRouteRatio ? `${catchupSummary.avgRouteRatio.toFixed(2)}\xD7 route` : null;
          const parts = [`${catchupSummary.count} holiday catch-up day${catchupSummary.count === 1 ? "" : "s"}`];
          if (extraHours && extraHours !== "0.0") parts.push(`${extraHours}h extra`);
          if (ratioTxt) parts.push(ratioTxt);
          summaryText += ` \xB7 ${parts.join(" \u2022 ")}`;
        }
        if (weightCfg.enabled) {
          const avgW = (_a5 = model.weighting) == null ? void 0 : _a5.averageWeight;
          const avgTxt = avgW ? ` (~${avgW.toFixed(2)}\xD7 weight)` : "";
          summaryText += ` \xB7 Holiday downweight ON${avgTxt}`;
        }
        if (dismissedList.length) {
          summaryText += ` \xB7 ${dismissedList.length} dismissed`;
        }
        summaryEl.textContent = summaryText;
        summaryTextForContext = summaryText;
      }
      if (weightNote) {
        if (!model) {
          weightNote.textContent = weightCfg.enabled ? "Need more data to apply weights." : "Weights off (full impact).";
        } else if (!weightCfg.enabled) {
          weightNote.textContent = "Weights off (full impact).";
        } else if (model.weighting) {
          const dw = model.weighting.downweighted || 0;
          const avg = model.weighting.averageWeight || 1;
          weightNote.textContent = dw ? `${dw} day${dw === 1 ? "" : "s"} at ~${avg.toFixed(2)}\xD7 weight` : "No holiday catch-up days in range.";
        } else {
          weightNote.textContent = "Weights off (full impact).";
        }
      }
      if (toggleBtn && details && !toggleBtn.dataset.bound) {
        const labelPill = toggleBtn.querySelector(".pill[aria-hidden]");
        const setLabel = () => {
          if (!labelPill) return;
          const expanded = toggleBtn.getAttribute("aria-expanded") === "true";
          labelPill.textContent = expanded ? "Hide" : "Details";
        };
        toggleBtn.dataset.bound = "1";
        toggleBtn.addEventListener("click", () => {
          const show = details.style.display === "none" || !details.style.display;
          details.style.display = show ? "block" : "none";
          toggleBtn.setAttribute("aria-expanded", show ? "true" : "false");
          setLabel();
        });
        toggleBtn.setAttribute("aria-expanded", "false");
        setLabel();
      }
      if (tbody) {
        const residuals = model.residuals || [];
        const stats = (() => {
          const pool = residuals.filter((r) => !dismissedMap.has(r.iso));
          if (!pool.length) return { mean: 0, std: 0 };
          const mean3 = pool.reduce((acc, r) => acc + r.residMin, 0) / pool.length;
          if (pool.length < 2) return { mean: mean3, std: 0 };
          const variance = pool.reduce((acc, r) => {
            const diff = r.residMin - mean3;
            return acc + diff * diff;
          }, 0) / (pool.length - 1);
          return { mean: mean3, std: Math.sqrt(Math.max(variance, 0)) };
        })();
        const visibleResiduals = residuals.filter((r) => !dismissedMap.has(r.iso));
        const cutoff = DateTime.now().setZone(ZONE).startOf("day").minus({ days: ACTIVE_RESIDUAL_WINDOW_DAYS - 1 });
        const recentResiduals = visibleResiduals.filter((r) => {
          try {
            const dt = DateTime.fromISO(r.iso, { zone: ZONE }).startOf("day");
            return dt >= cutoff && Math.abs(Number(r.residMin) || 0) > ACTIVE_RESIDUAL_MINUTES;
          } catch (_) {
            return false;
          }
        });
        const top = [...recentResiduals].sort((a, b) => b.iso.localeCompare(a.iso)).slice(0, ACTIVE_RESIDUAL_LIMIT);
        const topContext = [];
        tbody.innerHTML = top.map((d) => {
          var _a6;
          const rowSummary = summarizeEntry(d.row, model, stats, dismissedMap);
          topContext.push({
            iso: d.iso,
            deltaMinutes: Math.round(d.residMin),
            parcels: Math.round(d.parcels || 0),
            letters: Math.round(d.letters || 0),
            expectedMinutes: d.predMin,
            actualMinutes: d.routeMin,
            boxholders: inferBoxholderLabel2(d.row),
            weather: rowSummary.weatherSnippet,
            notes: rowSummary.notesPlain,
            tags: Array.isArray((_a6 = d.row) == null ? void 0 : _a6._tags) ? d.row._tags : []
          });
          return `<tr>
          <td class="text-left">${rowSummary.dtHtml || escapeHtml(rowSummary.dt)}</td>
          <td>${rowSummary.parcels}</td>
          <td>${rowSummary.letters}</td>
          <td>${(d.predMin / 60).toFixed(2)}</td>
          <td>${(d.routeMin / 60).toFixed(2)}</td>
          <td>${rowSummary.deltaHtml}</td>
          <td class="text-left">${rowSummary.boxholders}</td>
          <td class="text-left weather-cell">${rowSummary.weatherCell}</td>
          <td class="notes-cell">${rowSummary.notesHtml}</td>
          <td><button class="ghost diag-dismiss" data-dismiss-iso="${d.iso}">Tag route residual</button></td>
        </tr>`;
        }).join("");
        latestDiagnosticsContext = {
          generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
          residuals: topContext,
          dismissed: dismissedList,
          summaryText: summaryTextForContext,
          queue: {
            kind: "recent_unresolved",
            windowDays: ACTIVE_RESIDUAL_WINDOW_DAYS,
            minResidualMinutes: ACTIVE_RESIDUAL_MINUTES,
            visible: top.length,
            totalRecent: recentResiduals.length
          },
          stats: { mean: stats.mean, std: stats.std },
          catchupSummary,
          weight: {
            enabled: weightCfg.enabled,
            averageWeight: (_c = (_b = model.weighting) == null ? void 0 : _b.averageWeight) != null ? _c : null,
            downweighted: (_e = (_d = model.weighting) == null ? void 0 : _d.downweighted) != null ? _e : 0
          }
        };
        updateAiSummaryAvailability2 == null ? void 0 : updateAiSummaryAvailability2();
        tbody.onclick = async (event) => {
          var _a6, _b2, _c2, _d2;
          const dismissBtn = (_b2 = (_a6 = event.target) == null ? void 0 : _a6.closest) == null ? void 0 : _b2.call(_a6, ".diag-dismiss");
          if (dismissBtn) {
            const iso = dismissBtn.dataset.dismissIso;
            if (!iso) return;
            const ok = await triggerTagDismissForIso2(rows, iso, { residuals, model });
            if (!ok) return;
            return;
          }
          const noteBtn = (_d2 = (_c2 = event.target) == null ? void 0 : _c2.closest) == null ? void 0 : _d2.call(_c2, ".diag-note");
          if (noteBtn) {
            const note = noteBtn.dataset.noteFull ? decodeURIComponent(noteBtn.dataset.noteFull) : "";
            if (!note) {
              window.alert("No notes recorded for this day.");
            } else {
              window.alert(note);
            }
          }
        };
      }
    }
    async function triggerTagDismissForIso2(rows, iso, context = {}) {
      var _a5;
      if (!iso) return false;
      const filteredRows = filterRowsForView2(rows || []);
      const model = context.model || getResidualModel2(filteredRows);
      if (!model) {
        window.alert("Diagnostics model is not available yet.");
        return false;
      }
      const residuals = Array.isArray(context.residuals) && context.residuals.length ? context.residuals : model.residuals || [];
      const residual = residuals.find((r) => r.iso === iso) || null;
      const row = (residual == null ? void 0 : residual.row) || filteredRows.find((r) => (r == null ? void 0 : r.work_date) === iso && (r == null ? void 0 : r.status) !== "off") || null;
      if (!row) {
        window.alert(`No worked entry found for ${iso}.`);
        return false;
      }
      const deltaMinutes = residual ? Math.round(residual.residMin) : Math.round(computeResidualForRow(row, model) || 0);
      const parcels2 = residual ? Math.round(residual.parcels) : Math.round(+row.parcels || 0);
      const letters2 = residual ? Math.round(residual.letters) : Math.round(+row.letters || 0);
      const defaultReason = (() => {
        var _a6, _b;
        const saturation = (_b = (_a6 = String(row.weather_json || "").match(/Saturation:\s*(high|low)/i)) == null ? void 0 : _a6[1]) == null ? void 0 : _b.toLowerCase();
        if (saturation === "high") return [{ key: "high_saturation", reason: "high_saturation", minutes: null }];
        if (saturation === "low") return [{ key: "low_saturation", reason: "low_saturation", minutes: null }];
        if (parcels2 != null && parcels2 > 0 && letters2 != null && letters2 === 0) return [{ key: "parcels", reason: "parcels", minutes: null }];
        if (letters2 != null && letters2 > parcels2) return [{ key: "letters", reason: "letters", minutes: null }];
        return [];
      })();
      const hintParts = [];
      if (Number.isFinite(deltaMinutes)) hintParts.push(`Residual: ${deltaMinutes}m`);
      if (parcels2 != null) hintParts.push(`Parcels: ${parcels2}`);
      if (letters2 != null) hintParts.push(`Letters: ${letters2}`);
      const tagResult = await showTagDismissDialog({
        title: `Tag route residual ${iso}`,
        hint: hintParts.join(" \xB7 "),
        defaults: defaultReason
      });
      if (!tagResult) return false;
      const tags = normalizeTagEntries(tagResult.tags || [], { notedAt: (/* @__PURE__ */ new Date()).toISOString() });
      if (!tags.length) {
        window.alert("No reason provided; dismissal cancelled.");
        return false;
      }
      const saved = persistDismissedResidualWithTags({ iso, tags });
      if (!saved) {
        window.alert("The route tag could not be saved. The residual is still open so you can retry.");
        return false;
      }
      (_a5 = window.renderTomorrowForecast) == null ? void 0 : _a5.call(window);
      notifyDismissedChange();
      rebuildAll2();
      return true;
    }
    function showTagDismissDialog({ title, hint, defaults }) {
      const normalizedDefaults = normalizeTagEntries(defaults || []);
      const selectedDefaults = new Map(normalizedDefaults.map((t) => [t.key || t.reason, t]));
      const dialog = document.createElement("dialog");
      dialog.style.maxWidth = "560px";
      dialog.style.width = "calc(100vw - 32px)";
      dialog.innerHTML = `
      <form method="dialog" style="display:flex;flex-direction:column;gap:10px">
        <h4 style="margin:0">${escapeHtml(title || "Tag route residual")}</h4>
        <small class="muted">${escapeHtml(hint || "Select one or more reasons and optional +/- minutes.")}</small>
        <div style="display:grid;gap:8px;max-height:52vh;overflow:auto;padding:4px 2px">
          ${DIAGNOSTIC_TAG_CATALOG.map((tag) => {
        const def = selectedDefaults.get(tag.key) || null;
        const minutes = def && def.minutes != null ? String(def.minutes) : "";
        return `
              <label class="pill" style="display:grid;grid-template-columns:auto 1fr minmax(96px,110px);align-items:center;gap:8px;padding:8px 10px">
                <input type="checkbox" data-tag-key="${tag.key}" ${def ? "checked" : ""}>
                <span>${escapeHtml(tag.label)}</span>
                <input type="number" step="1" data-minutes-for="${tag.key}" value="${escapeHtml(minutes)}" placeholder="min +/-">
              </label>
            `;
      }).join("")}
        </div>
        <label style="display:grid;gap:6px">
          <small class="muted">Optional note for Misc</small>
          <input type="text" id="diagDismissMiscNote" placeholder="e.g., scanner issue">
        </label>
        <div class="row" style="justify-content:flex-end">
          <button value="cancel" class="ghost" type="button" id="diagDismissCancel">Cancel</button>
          <button value="ok" class="btn" type="button" id="diagDismissSave">Save Route Residual Tag</button>
        </div>
      </form>
    `;
      document.body.appendChild(dialog);
      const checkboxNodes = Array.from(dialog.querySelectorAll('input[type="checkbox"][data-tag-key]'));
      const saveBtn = dialog.querySelector("#diagDismissSave");
      const cancelBtn = dialog.querySelector("#diagDismissCancel");
      let result = null;
      const collect = () => {
        const tags = checkboxNodes.filter((node) => node.checked).map((node) => {
          var _a5;
          const key = node.dataset.tagKey;
          const minInput = dialog.querySelector(`input[data-minutes-for="${key}"]`);
          const rawMinutes = ((minInput == null ? void 0 : minInput.value) || "").trim();
          const minutes = rawMinutes !== "" ? Number(rawMinutes) : null;
          const reason = key === "misc" ? (((_a5 = dialog.querySelector("#diagDismissMiscNote")) == null ? void 0 : _a5.value) || "").trim() || "misc" : key;
          return {
            key,
            reason,
            minutes: Number.isFinite(minutes) ? minutes : null
          };
        });
        return { tags };
      };
      const closeDialog = () => {
        try {
          dialog.close();
        } catch (_) {
        }
        dialog.remove();
      };
      return new Promise((resolve) => {
        cancelBtn == null ? void 0 : cancelBtn.addEventListener("click", () => {
          result = null;
          closeDialog();
          resolve(null);
        });
        saveBtn == null ? void 0 : saveBtn.addEventListener("click", () => {
          const payload = collect();
          result = payload.tags.length ? payload : null;
          if (!result) {
            window.alert("Select at least one tag to dismiss this route residual.");
            return;
          }
          closeDialog();
          resolve(result);
        });
        dialog.addEventListener("cancel", (event) => {
          event.preventDefault();
          result = null;
          closeDialog();
          resolve(null);
        });
        try {
          dialog.showModal();
        } catch (_) {
          const fallback = window.prompt('Enter reason tags like "parcels+15, weather-10, flats":', "");
          closeDialog();
          if (fallback == null) {
            resolve(null);
            return;
          }
          const parsed = parseDismissReasonInput2(fallback);
          resolve(parsed.length ? { tags: parsed } : null);
        }
      });
    }
    function formatNumber2(val, opts) {
      var _a5;
      const decimals = (_a5 = opts == null ? void 0 : opts.decimals) != null ? _a5 : 2;
      const suffix = (opts == null ? void 0 : opts.suffix) || "";
      const n = val == null ? null : Number(val);
      if (n == null || !Number.isFinite(n)) return "\u2014";
      return `${n.toFixed(decimals)}${suffix}`;
    }
    const normalizeHours = normalizeHoursValue;
    const normalizeTotalHours = normalizeTotalHoursRecord;
    function buildDayCompare2(rows) {
      var _a5;
      const flags = getFlags();
      const filteredRows = filterRowsForView2(rows || []);
      const card = document.getElementById("dayCompareCard");
      const dailyMovers = document.getElementById("dcDailyMovers");
      if (!card) {
        if (dailyMovers) dailyMovers.style.display = "none";
        return;
      }
      if (!flags || !flags.dayCompare) {
        card.style.display = "none";
        if (dailyMovers) dailyMovers.style.display = "none";
        return;
      }
      card.style.display = "block";
      const subjectSelect = document.getElementById("dcSubjectSelect");
      const referenceSelect = document.getElementById("dcReferenceMode");
      const manualPicker = document.getElementById("dcManualPicker");
      const manualSelect = document.getElementById("dcManualSelect");
      const emptyState = document.getElementById("dcEmpty");
      const compareState = document.getElementById("dcCompare");
      const subjectLabel = document.getElementById("dcSubjectLabel");
      const referenceLabel = document.getElementById("dcReferenceLabel");
      const subjectPills = document.getElementById("dcSubjectPills");
      const referencePills = document.getElementById("dcReferencePills");
      const subjectNotes = document.getElementById("dcSubjectNotes");
      const referenceNotes = document.getElementById("dcReferenceNotes");
      const highlightsRow = document.getElementById("dcHighlights");
      const reasoningEl = document.getElementById("dcReasoning");
      const tableBody = document.getElementById("dcTableBody");
      const toggleBtn = document.getElementById("dcToggleRef");
      if (!subjectSelect || !referenceSelect || !manualSelect || !emptyState || !compareState || !tableBody) return;
      const context = buildDayCompareContext(filteredRows, 365);
      const worked = context.worked;
      if (!worked.length) {
        emptyState.textContent = "No worked days yet. Add an entry to compare.";
        emptyState.style.display = "block";
        compareState.style.display = "none";
        if (toggleBtn) toggleBtn.style.display = "none";
        if (dailyMovers) dailyMovers.style.display = "none";
        return;
      }
      const storedSubject = localStorage.getItem(DAY_COMPARE_STORE.subject);
      let storedMode = localStorage.getItem(DAY_COMPARE_STORE.mode) || "last";
      const storedManualInitial = localStorage.getItem(DAY_COMPARE_STORE.manual);
      function formatOption(row) {
        try {
          const dt = DateTime.fromISO(row.work_date, { zone: ZONE });
          const weekday = dt.toFormat("ccc");
          const label = dt.toFormat("LLL dd");
          const total = Number(row.hours || row.totalHours || 0).toFixed(2);
          const moon = moonPhaseEmoji(row.work_date);
          return `${row.work_date} \xB7 ${weekday} ${label} \xB7 ${total}h ${moon}`;
        } catch (_) {
          return row.work_date;
        }
      }
      subjectSelect.innerHTML = worked.map((row) => `<option value="${row.work_date}">${formatOption(row)}</option>`).join("");
      subjectSelect.value = storedSubject && subjectSelect.querySelector(`option[value="${storedSubject}"]`) ? storedSubject : ((_a5 = worked[0]) == null ? void 0 : _a5.work_date) || "";
      const manualOption = referenceSelect.querySelector('option[value="manual"]');
      const manualAvailable = worked.length > 1;
      if (manualOption) {
        manualOption.disabled = !manualAvailable;
        if (!manualAvailable && storedMode === "manual") storedMode = "last";
      }
      referenceSelect.value = storedMode;
      function subjectIso() {
        var _a6;
        return subjectSelect.value || ((_a6 = worked[0]) == null ? void 0 : _a6.work_date);
      }
      function modeLabel(mode) {
        if (mode === "last") return "Last weekday";
        if (mode === "baseline") return "Baseline avg";
        if (mode === "manual") return "Picked day";
        return mode;
      }
      function populateManualOptions() {
        const current = subjectIso();
        const altRows = worked.filter((r) => r.work_date !== current);
        manualSelect.innerHTML = altRows.map((row) => `<option value="${row.work_date}">${formatOption(row)}</option>`).join("");
        if (!altRows.length) {
          manualSelect.value = "";
          return;
        }
        const latestStored = localStorage.getItem(DAY_COMPARE_STORE.manual) || storedManualInitial;
        manualSelect.value = latestStored && manualSelect.querySelector(`option[value="${latestStored}"]`) ? latestStored : altRows[0].work_date;
      }
      populateManualOptions();
      if (manualPicker) manualPicker.style.display = referenceSelect.value === "manual" ? "block" : "none";
      function summarizeExtras(metric) {
        if (!metric) return "";
        const parts = [];
        if (metric.mood) parts.push(`Mood: ${metric.mood}`);
        if (metric.weather) parts.push(`Weather: ${metric.weather}`);
        if (metric.reason) parts.push(`Reason: ${metric.reason}`);
        if (metric.notes) parts.push(`Notes: ${metric.notes}`);
        return parts.join(" \u2022 ");
      }
      function pillHtml(label, value) {
        return `<span class="pill"><small>${label}</small> <b>${value}</b></span>`;
      }
      function render() {
        const subjectMetrics = getSubjectMetrics(context, subjectIso());
        let referenceMetrics;
        const mode = referenceSelect.value;
        if (mode === "last") referenceMetrics = getLastSameWeekdayMetrics(context, subjectIso());
        else if (mode === "baseline") referenceMetrics = getWeekdayBaselineMetrics(context, subjectIso());
        else if (mode === "manual") referenceMetrics = getCustomReferenceMetrics(context, manualSelect.value);
        else referenceMetrics = null;
        if (!subjectMetrics || !referenceMetrics) {
          emptyState.textContent = "Need more comparison data. Add more worked days.";
          emptyState.style.display = "block";
          compareState.style.display = "none";
          if (dailyMovers) dailyMovers.style.display = "none";
          return;
        }
        emptyState.style.display = "none";
        compareState.style.display = "block";
        if (dailyMovers) dailyMovers.style.display = "block";
        subjectLabel.textContent = subjectMetrics.label || subjectMetrics.workDate;
        referenceLabel.textContent = referenceMetrics.label || referenceMetrics.workDate;
        const { rows: tableRows, highlights, reasoning } = computeDeltaDetails(subjectMetrics, referenceMetrics);
        subjectPills.innerHTML = [
          pillHtml("Total", formatNumber2(subjectMetrics.totalHours, { decimals: 2, suffix: "h" })),
          pillHtml("Route", formatNumber2(subjectMetrics.routeHours, { decimals: 2, suffix: "h" })),
          pillHtml("Office", formatNumber2(subjectMetrics.officeHours, { decimals: 2, suffix: "h" })),
          pillHtml("Volume", formatNumber2(subjectMetrics.volume, { decimals: 2 })),
          pillHtml("Eff.", formatNumber2(subjectMetrics.efficiencyMinutes, { decimals: 1, suffix: "m/vol" }))
        ].join(" ");
        referencePills.innerHTML = [
          pillHtml("Total", formatNumber2(referenceMetrics.totalHours, { decimals: 2, suffix: "h" })),
          pillHtml("Route", formatNumber2(referenceMetrics.routeHours, { decimals: 2, suffix: "h" })),
          pillHtml("Office", formatNumber2(referenceMetrics.officeHours, { decimals: 2, suffix: "h" })),
          pillHtml("Volume", formatNumber2(referenceMetrics.volume, { decimals: 2 })),
          pillHtml("Eff.", formatNumber2(referenceMetrics.efficiencyMinutes, { decimals: 1, suffix: "m/vol" }))
        ].join(" ");
        subjectNotes.textContent = summarizeExtras(subjectMetrics) || "\u2014";
        referenceNotes.textContent = summarizeExtras(referenceMetrics) || "\u2014";
        tableBody.innerHTML = tableRows.map((row) => {
          const color = row.color || "var(--muted)";
          return `<tr>
            <td style="padding:6px 4px">${row.label}</td>
            <td style="padding:6px 4px;text-align:right">${row.subjectText}</td>
            <td style="padding:6px 4px;text-align:right">${row.referenceText}</td>
            <td style="padding:6px 4px;text-align:right;color:${color}">${row.deltaText}</td>
          </tr>`;
        }).join("");
        if (dailyMovers) {
          if (tableRows.length) {
            const moverKeys = ["totalHours", "routeHours", "officeHours"];
            const moverLabels = {
              totalHours: "Total",
              routeHours: "Route",
              officeHours: "Office"
            };
            dailyMovers.innerHTML = moverKeys.map((key) => {
              const row = tableRows.find((r) => r.key === key);
              const text = row ? row.deltaText : "\u2014";
              const color = row ? row.color || "var(--muted)" : "var(--muted)";
              return `<span class="pill" style="border-color:var(--border);color:${color}"><small>${moverLabels[key]}</small> <b>${text}</b></span>`;
            }).join(" ");
            dailyMovers.style.display = "flex";
          } else {
            dailyMovers.style.display = "none";
            dailyMovers.innerHTML = "";
          }
        }
        const candidateHighlights = highlights.length ? highlights : tableRows.map((row) => ({ label: row.label, deltaText: row.deltaText, color: row.color || "var(--muted)" }));
        highlightsRow.innerHTML = candidateHighlights.slice(0, 3).map((h) => `<span class="pill" style="border-color:var(--border);color:${h.color || "var(--muted)"}"><small>${h.label}</small> <b>${h.deltaText}</b></span>`).join(" ") || '<span class="pill"><small>\u0394</small> <b style="color:var(--muted)">Similar</b></span>';
        reasoningEl.textContent = reasoning || "";
        localStorage.setItem(DAY_COMPARE_STORE.subject, subjectIso());
        localStorage.setItem(DAY_COMPARE_STORE.mode, mode);
        if (mode === "manual" && manualSelect.value) {
          localStorage.setItem(DAY_COMPARE_STORE.manual, manualSelect.value);
        }
      }
      subjectSelect.addEventListener("change", () => {
        populateManualOptions();
        render();
      });
      referenceSelect.addEventListener("change", () => {
        if (manualPicker) manualPicker.style.display = referenceSelect.value === "manual" ? "block" : "none";
        render();
      });
      manualSelect.addEventListener("change", render);
      if (toggleBtn) {
        const available = ["last", "baseline", ...worked.length > 1 ? ["manual"] : []];
        toggleBtn.style.display = available.length > 1 ? "" : "none";
        toggleBtn.onclick = () => {
          const current = referenceSelect.value;
          const idx = available.indexOf(current);
          const next = available[(idx + 1) % available.length];
          referenceSelect.value = next;
          referenceSelect.dispatchEvent(new Event("change"));
        };
      }
      render();
    }
    function buildVolumeLeaderboard2(rows) {
      const flags = getFlags();
      const panel = document.getElementById("volumeLeaderboard");
      const body = document.getElementById("volumeLeaderboardBody");
      const note = document.getElementById("volumeLeaderboardNote");
      if (!panel || !body) return;
      if (!flags || !flags.mixViz) {
        panel.style.display = "none";
        return;
      }
      const worked = filterRowsForView2(rows || []).filter((r) => r && r.status !== "off" && (+r.parcels || 0) + (+r.letters || 0) > 0);
      if (!worked.length) {
        body.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:8px;color:var(--muted)">No worked days yet.</td></tr>';
        if (note) note.textContent = "\u2014";
        return;
      }
      const weight = getCurrentLetterWeight();
      const volumes = worked.map((r) => ({
        date: r.work_date,
        parcels: +r.parcels || 0,
        letters: +r.letters || 0,
        volume: combinedVolume2(r.parcels, r.letters, weight)
      }));
      const asc = [...volumes].sort((a, b) => a.volume - b.volume);
      const percentileByDate = /* @__PURE__ */ new Map();
      asc.forEach((item, idx) => {
        const pct = Math.round((idx + 1) / asc.length * 100);
        percentileByDate.set(item.date, pct);
      });
      const top = [...volumes].sort((a, b) => b.volume - a.volume).slice(0, Math.min(10, volumes.length));
      body.innerHTML = top.map((item) => {
        const dt = DateTime.fromISO(item.date, { zone: ZONE });
        const pct = percentileByDate.get(item.date);
        const pctText = pct != null ? `${pct}%` : "\u2014";
        return `<tr>
        <td>${dt.toFormat("ccc LLL dd")}</td>
        <td>${item.parcels}</td>
        <td>${item.letters}</td>
        <td>${item.volume.toFixed(1)}</td>
        <td>${pctText}</td>
      </tr>`;
      }).join("");
      if (note) note.textContent = `Combined volume = parcels + ${(weight || 0).toFixed(2)}\xD7letters`;
    }
    return {
      buildDiagnostics: buildDiagnostics2,
      buildDayCompare: buildDayCompare2,
      buildVolumeLeaderboard: buildVolumeLeaderboard2,
      triggerTagDismissForIso: triggerTagDismissForIso2,
      fitVolumeTimeModel: fitVolumeTimeModel3,
      getResidualModel: getResidualModel2,
      getLatestDiagnosticsContext: () => latestDiagnosticsContext,
      resetDiagnosticsCache: () => {
        residModelCache = null;
      },
      __test: __testApi
    };
  }

  // src/features/aiSummary.js
  function loadLastSummary() {
    try {
      const raw = localStorage.getItem(AI_LAST_SUMMARY_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) {
      return null;
    }
  }
  function saveLastSummary(summary) {
    try {
      if (summary) {
        localStorage.setItem(AI_LAST_SUMMARY_KEY, JSON.stringify(summary));
      } else {
        localStorage.removeItem(AI_LAST_SUMMARY_KEY);
      }
      return true;
    } catch (err) {
      console.error("[AI summary] failed to persist", err);
      return false;
    }
  }
  function isCollapsed() {
    try {
      return localStorage.getItem(AI_SUMMARY_COLLAPSED_KEY) === "1";
    } catch (_) {
      return false;
    }
  }
  function saveCollapsed(flag) {
    try {
      localStorage.setItem(AI_SUMMARY_COLLAPSED_KEY, flag ? "1" : "0");
    } catch (_) {
    }
  }
  function createAiSummary({
    elements,
    supabaseClient,
    getCurrentUserId,
    getDiagnosticsContext,
    defaultPrompt,
    onTokenUsageChange
  }) {
    const {
      card,
      button,
      toggleButton,
      hint,
      status,
      output,
      content,
      tokenUsageCard: tokenUsageCard2,
      tokenTodayEl: tokenTodayEl2,
      tokenWeekEl: tokenWeekEl2,
      tokenMonthEl: tokenMonthEl2,
      tokenLimitEl: tokenLimitEl2,
      tokenBarFill: tokenBarFill2,
      tokenBarNote: tokenBarNote2,
      tokenTodayInput: tokenTodayInput2,
      tokenWeekInput: tokenWeekInput2,
      tokenMonthInput: tokenMonthInput2,
      tokenLimitInput: tokenLimitInput2
    } = elements;
    const promptFallback = defaultPrompt || "Provide an upbeat summary.";
    function applyCollapsed(force) {
      const collapsed = typeof force === "boolean" ? force : isCollapsed();
      if (content) content.style.display = collapsed ? "none" : "block";
      if (toggleButton) toggleButton.textContent = collapsed ? "Expand" : "Collapse";
    }
    function setCollapsed(flag) {
      saveCollapsed(flag);
      applyCollapsed(flag);
    }
    function toggleCollapsed() {
      setCollapsed(!isCollapsed());
    }
    function updateTokenUsageCard(usage) {
      if (!usage || !tokenUsageCard2) return;
      const today = usage.today || 0;
      const week = usage.week || 0;
      const month = usage.month || 0;
      const limit = usage.monthlyLimit;
      if (tokenTodayEl2) tokenTodayEl2.textContent = today;
      if (tokenWeekEl2) tokenWeekEl2.textContent = week;
      if (tokenMonthEl2) tokenMonthEl2.textContent = month;
      if (tokenLimitEl2) tokenLimitEl2.textContent = limit != null ? limit : "\u2014";
      if (tokenBarFill2) {
        let percent = 0;
        if (limit && limit > 0) {
          percent = Math.min(month / limit * 100, 100);
        }
        tokenBarFill2.style.width = `${percent}%`;
        let color = "var(--brand)";
        if (percent > 90) color = "#ff4d4d";
        else if (percent > 60) color = "#ffcc00";
        tokenBarFill2.style.background = color;
      }
      if (tokenBarNote2) {
        tokenBarNote2.textContent = "Token totals update automatically after each AI summary.";
      }
      tokenUsageCard2.style.display = "block";
    }
    function populateTokenInputs(usage) {
      if (!usage) return;
      if (tokenTodayInput2) tokenTodayInput2.value = usage.today;
      if (tokenWeekInput2) tokenWeekInput2.value = usage.week;
      if (tokenMonthInput2) tokenMonthInput2.value = usage.month;
      if (tokenLimitInput2) tokenLimitInput2.value = usage.monthlyLimit != null ? usage.monthlyLimit : "";
    }
    function readTokenInputs() {
      const usage = loadTokenUsage();
      if (tokenTodayInput2) usage.today = Number(tokenTodayInput2.value) || 0;
      if (tokenWeekInput2) usage.week = Number(tokenWeekInput2.value) || 0;
      if (tokenMonthInput2) usage.month = Number(tokenMonthInput2.value) || 0;
      if (tokenLimitInput2) {
        const val = tokenLimitInput2.value;
        usage.monthlyLimit = val !== "" ? Number(val) : null;
      }
      saveTokenUsage(usage);
      updateTokenUsageCard(usage);
      if (typeof onTokenUsageChange === "function") {
        onTokenUsageChange(usage);
      }
    }
    function addTokenUsage(deltaTokens) {
      if (!(deltaTokens > 0)) return;
      const usage = loadTokenUsage();
      usage.today += deltaTokens;
      usage.week += deltaTokens;
      usage.month += deltaTokens;
      saveTokenUsage(usage);
      updateTokenUsageCard(usage);
      populateTokenInputs(usage);
      if (typeof onTokenUsageChange === "function") {
        onTokenUsageChange(usage);
      }
    }
    async function fetchAiSummaryFromSupabase() {
      const userId = getCurrentUserId();
      if (!userId || !supabaseClient) return null;
      try {
        const today = todayIso();
        const { data, error } = await supabaseClient.from("daily_reports").select("report,timestamp").eq("user_id", userId).eq("date", today).maybeSingle();
        if (error && error.code !== "PGRST116") {
          console.warn("[AI summary] load error", error.message);
          return null;
        }
        if (!data || !data.report) return null;
        let parsed;
        try {
          parsed = typeof data.report === "string" ? JSON.parse(data.report) : data.report;
        } catch (_) {
          parsed = { text: data.report };
        }
        if (!parsed || !parsed.text) return null;
        if (!parsed.timestamp && data.timestamp) {
          parsed.timestamp = data.timestamp;
        }
        saveLastSummary(parsed);
        return parsed;
      } catch (err) {
        console.warn("[AI summary] load exception", err);
        return null;
      }
    }
    async function saveAiSummaryToSupabase(summary) {
      const userId = getCurrentUserId();
      if (!userId || !supabaseClient) return false;
      try {
        const payload = {
          user_id: userId,
          date: todayIso(),
          report: JSON.stringify(summary || {})
        };
        const { error } = await supabaseClient.from("daily_reports").upsert(payload, { onConflict: ["user_id", "date"] });
        if (error) {
          console.warn("[AI summary] save error", error.message);
          return false;
        }
        return true;
      } catch (err) {
        console.warn("[AI summary] save exception", err);
        return false;
      }
    }
    function updateAvailability() {
      if (!card || !button || !hint) return;
      card.style.display = "block";
      const key = getOpenAiKey();
      button.disabled = !key;
      hint.textContent = key ? "AI summary uses OpenAI when you click the button. Data stays local until then." : "Set your OpenAI API key in Settings \u2192 AI Summary to enable.";
      applyCollapsed();
    }
    function renderLastSummary() {
      if (!output || !status) return;
      const saved = loadLastSummary();
      if (saved && saved.text) {
        output.textContent = saved.text;
        const stamp = saved.timestamp ? new Date(saved.timestamp) : null;
        status.textContent = stamp ? `Last updated ${stamp.toLocaleString()}` : "Last summary loaded.";
        return;
      }
      output.textContent = "";
      status.textContent = "No AI summary yet.";
      const userId = getCurrentUserId();
      if (!userId) return;
      fetchAiSummaryFromSupabase().then((remote) => {
        if (remote && remote.text) {
          output.textContent = remote.text;
          const stamp = remote.timestamp ? new Date(remote.timestamp) : null;
          status.textContent = stamp ? `Last updated ${stamp.toLocaleString()}` : "Loaded from cloud.";
        }
      });
    }
    function buildPrompt(ctx) {
      const lines = [];
      lines.push("You are helping a USPS route analyst interpret daily metrics.");
      if (ctx.summaryText) {
        lines.push(`Summary: ${ctx.summaryText}`);
      }
      if (ctx.catchupSummary && ctx.catchupSummary.count) {
        const c = ctx.catchupSummary;
        const extra = c.addedMinutes ? `${(c.addedMinutes / 60).toFixed(2)} extra hours tagged` : "";
        const ratio = c.avgRouteRatio ? `avg route ratio ${c.avgRouteRatio.toFixed(2)}\xD7` : "";
        const parts = [extra, ratio].filter(Boolean).join(" \xB7 ");
        lines.push(`Holiday catch-up context: ${c.count} day(s)${parts ? ` ${parts}` : ""}`);
      }
      if (ctx.weight && ctx.weight.enabled) {
        lines.push(`Holiday downweight applied: average weight ${(ctx.weight.averageWeight || 1).toFixed(2)}, ${ctx.weight.downweighted || 0} day(s) affected.`);
      }
      const residuals = ctx.residuals || [];
      if (residuals.length) {
        lines.push("Top residual days (actual - predicted route minutes):");
        residuals.forEach((r, idx) => {
          const tags = r.tags && r.tags.length ? ` tags: ${r.tags.join(", ")}` : "";
          const weather2 = r.weather ? ` weather: ${r.weather}` : "";
          const notes2 = r.notes ? ` notes: ${r.notes}` : "";
          lines.push(`${idx + 1}. ${r.iso}: ${r.deltaMinutes >= 0 ? "+" : ""}${r.deltaMinutes}m; parcels ${r.parcels}; letters ${r.letters}; boxholders ${r.boxholders || "\u2014"}${tags}${weather2}${notes2}`);
        });
      }
      const dismissed = ctx.dismissed || [];
      if (dismissed.length) {
        const list = dismissed.map((item) => {
          const tags = (item.tags || []).map((tag) => tag.minutes != null ? `${tag.reason} ${tag.minutes}m` : tag.reason).join(", ");
          return `${item.iso}${tags ? ": " + tags : ""}`;
        }).join("; ");
        lines.push(`Dismissed (already reviewed): ${list}`);
      }
      lines.push("Provide 3 concise bullet points: 1) root causes or contributing factors, 2) suggested actions or notes for tomorrow, 3) notable trends or items to watch. Keep it short and focused.");
      return lines.join("\n");
    }
    async function generateSummary() {
      var _a5, _b, _c, _d;
      if (!button) return;
      const key = getOpenAiKey();
      if (!key) {
        if (status) status.textContent = "Set your OpenAI API key in Settings first.";
        updateAvailability();
        return;
      }
      const ctx = typeof getDiagnosticsContext === "function" ? getDiagnosticsContext() : null;
      if (!ctx || !(ctx.residuals || []).length) {
        if (status) status.textContent = "Run diagnostics first so residuals are available.";
        return;
      }
      const prompt2 = buildPrompt(ctx);
      setCollapsed(false);
      button.disabled = true;
      if (status) status.textContent = "Generating summary\u2026";
      if (output) output.textContent = "";
      try {
        const response = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${key}`
          },
          body: JSON.stringify({
            model: "gpt-4o-mini",
            temperature: 0.4,
            messages: [
              { role: "system", content: getAiBasePrompt(promptFallback) },
              { role: "user", content: prompt2 }
            ]
          })
        });
        if (!response.ok) {
          const text2 = await response.text();
          throw new Error(text2 || `HTTP ${response.status}`);
        }
        const data = await response.json();
        let text = "";
        const content2 = (_c = (_b = (_a5 = data == null ? void 0 : data.choices) == null ? void 0 : _a5[0]) == null ? void 0 : _b.message) == null ? void 0 : _c.content;
        if (typeof content2 === "string") {
          text = content2;
        } else if (Array.isArray(content2)) {
          text = content2.map((part) => typeof part === "string" ? part : (part == null ? void 0 : part.text) || "").join("");
        } else if (content2 && typeof content2 === "object" && "text" in content2) {
          text = content2.text;
        }
        text = (text || "").trim() || "(No summary returned)";
        if (output) output.textContent = text;
        const stamp = (/* @__PURE__ */ new Date()).toISOString();
        if (status) status.textContent = `Updated ${new Date(stamp).toLocaleTimeString()}`;
        const summaryPayload = { text, timestamp: stamp, prompt: prompt2 };
        const persisted = saveLastSummary(summaryPayload);
        await saveAiSummaryToSupabase(summaryPayload);
        if (persisted) renderLastSummary();
        const tokensUsed = (_d = data == null ? void 0 : data.usage) == null ? void 0 : _d.total_tokens;
        if (Number.isFinite(tokensUsed) && tokensUsed > 0) {
          addTokenUsage(tokensUsed);
        }
        setCollapsed(false);
      } catch (err) {
        console.error("[AI summary] error", err);
        if (status) status.textContent = `AI summary failed: ${err.message || err}`;
      } finally {
        button.disabled = false;
      }
    }
    return {
      updateAvailability,
      renderLastSummary,
      generateSummary,
      populateTokenInputs,
      readTokenInputs,
      setCollapsed,
      toggleCollapsed,
      addTokenUsage,
      applyCollapsed,
      fetchAiSummaryFromSupabase,
      updateTokenUsageCard
    };
  }

  // src/features/charts.js
  function createCharts({
    getFlags,
    filterRowsForView: filterRowsForView2,
    vacGlyph: vacGlyph2,
    routeAdjustedHours: routeAdjustedHours2,
    boxholderAdjMinutes: boxholderAdjMinutes2,
    getLastNonEmptyWeek: getLastNonEmptyWeek2,
    buildDayCompare: buildDayCompare2
  }) {
    let dowChart;
    let parcelsChart;
    let lettersChart;
    let latestRowsForCharts = [];
    const TREND_RANGE_KEY = "routeStats.trendChart.range";
    const TREND_RANGE_OPTIONS = [
      { key: "8w", label: "8w", days: 56 },
      { key: "12w", label: "12w", days: 84 },
      { key: "24w", label: "24w", days: 168 },
      { key: "all", label: "All", days: null }
    ];
    let trendRangeKey = loadTrendRangeKey();
    function destroyCharts() {
      [dowChart, parcelsChart, lettersChart].forEach((c) => {
        if (c && typeof c.destroy === "function") {
          try {
            c.destroy();
          } catch (_) {
          }
        }
      });
      dowChart = parcelsChart = lettersChart = null;
    }
    function hasMeaningfulWorkedData2(row) {
      if (!row || row.status === "off") return false;
      if (normalizeHoursValue(row.hours) > 0) return true;
      if (normalizeHoursValue(row.office_minutes) > 0) return true;
      if (routeAdjustedHours2(row) > 0) return true;
      if ((+row.parcels || 0) > 0) return true;
      if ((+row.letters || 0) > 0) return true;
      return false;
    }
    function loadTrendRangeKey() {
      try {
        const raw = localStorage.getItem(TREND_RANGE_KEY);
        if (TREND_RANGE_OPTIONS.some((opt) => opt.key === raw)) return raw;
      } catch (_) {
      }
      return "8w";
    }
    function saveTrendRangeKey(nextKey) {
      trendRangeKey = TREND_RANGE_OPTIONS.some((opt) => opt.key === nextKey) ? nextKey : "8w";
      try {
        localStorage.setItem(TREND_RANGE_KEY, trendRangeKey);
      } catch (_) {
      }
    }
    function getTrendRangeDays() {
      const opt = TREND_RANGE_OPTIONS.find((item) => item.key === trendRangeKey);
      return opt ? opt.days : 56;
    }
    function updateTrendRangeControlState() {
      const controls = document.querySelectorAll(".trend-range-controls");
      controls.forEach((control) => {
        const buttons = control.querySelectorAll("button[data-trend-range]");
        buttons.forEach((btn) => {
          const isActive = btn.dataset.trendRange === trendRangeKey;
          btn.classList.toggle("active", isActive);
          btn.setAttribute("aria-pressed", isActive ? "true" : "false");
        });
      });
    }
    function ensureTrendRangeControls() {
      const parentIds = ["parcelsOverTimeCard", "lettersOverTimeCard"];
      parentIds.forEach((cardId) => {
        const card = document.getElementById(cardId);
        if (!card) return;
        const heading = card.querySelector("h3");
        const canvas = card.querySelector("canvas");
        if (!heading || !canvas) return;
        let control = card.querySelector(".trend-range-controls");
        if (!control) {
          control = document.createElement("div");
          control.className = "row trend-range-controls";
          control.style.margin = "0 0 8px 0";
          control.style.gap = "6px";
          control.style.alignItems = "center";
          const label = document.createElement("small");
          label.className = "muted";
          label.textContent = "Range";
          control.appendChild(label);
          TREND_RANGE_OPTIONS.forEach((opt) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "ghost";
            btn.textContent = opt.label;
            btn.dataset.trendRange = opt.key;
            btn.style.padding = "4px 8px";
            btn.style.fontSize = "12px";
            control.appendChild(btn);
          });
          control.addEventListener("click", (event) => {
            var _a5, _b;
            const btn = (_b = (_a5 = event.target) == null ? void 0 : _a5.closest) == null ? void 0 : _b.call(_a5, "button[data-trend-range]");
            if (!btn) return;
            const next = btn.dataset.trendRange;
            if (!next || next === trendRangeKey) return;
            saveTrendRangeKey(next);
            updateTrendRangeControlState();
            buildCharts2(latestRowsForCharts);
          });
          canvas.insertAdjacentElement("beforebegin", control);
        }
      });
      updateTrendRangeControlState();
    }
    function applyTrendRange(sortedWorkedRows) {
      var _a5;
      const rows = Array.isArray(sortedWorkedRows) ? sortedWorkedRows : [];
      if (!rows.length) return rows;
      const days = getTrendRangeDays();
      if (!Number.isFinite(days) || days <= 0) return rows;
      const lastIso = (_a5 = rows[rows.length - 1]) == null ? void 0 : _a5.work_date;
      if (!lastIso) return rows;
      const cutoff = DateTime.fromISO(lastIso, { zone: ZONE }).minus({ days: Math.max(0, days - 1) });
      if (!(cutoff == null ? void 0 : cutoff.isValid)) return rows;
      return rows.filter((row) => {
        const iso = row == null ? void 0 : row.work_date;
        if (!iso) return false;
        const dt = DateTime.fromISO(iso, { zone: ZONE });
        return dt.isValid && dt >= cutoff;
      });
    }
    function enableChartTap(chart, canvas) {
      if (!chart || !canvas) return;
      const handler = (ev) => {
        try {
          const rect = canvas.getBoundingClientRect();
          const touch = ev.touches && ev.touches[0];
          const cx = touch ? touch.clientX : ev.clientX;
          const cy = touch ? touch.clientY : ev.clientY;
          const x = cx - rect.left;
          const y = cy - rect.top;
          const points = chart.getElementsAtEventForMode(ev, "nearest", { intersect: false }, true);
          if (points && points.length) {
            const active = [{ datasetIndex: points[0].datasetIndex, index: points[0].index }];
            if (chart.setActiveElements) chart.setActiveElements(active);
            if (chart.tooltip && chart.tooltip.setActiveElements) chart.tooltip.setActiveElements(active, { x, y });
            chart.update();
          }
        } catch (_) {
        }
      };
      ["click", "touchstart", "pointerdown"].forEach((type) => {
        canvas.addEventListener(type, handler, { passive: true });
      });
    }
    function buildCharts2(rows) {
      latestRowsForCharts = Array.isArray(rows) ? [...rows] : [];
      ensureTrendRangeControls();
      rows = filterRowsForView2(rows || []);
      if (!window.Chart) {
        console.warn("Chart.js missing \u2014 skipping charts");
        return;
      }
      destroyCharts();
      const workRows = rows.filter((r) => r.status !== "off");
      const byDow = Array.from({ length: 7 }, () => ({ h: 0, c: 0 }));
      for (const r of workRows) {
        const h = Number(r.hours || 0);
        if (h > 0) {
          const d = dowIndex(r.work_date);
          byDow[d].h += h;
          byDow[d].c++;
        }
      }
      const dowLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
      const order = [1, 2, 3, 4, 5, 6, 0];
      const perDow = byDow.map((x) => x.c ? +(x.h / x.c).toFixed(2) : 0);
      const dowData = order.map((i) => perDow[i]);
      dowChart = new Chart(document.getElementById("dowChart"), {
        type: "bar",
        data: { labels: dowLabels, datasets: [{ label: "Avg Total Hours", data: dowData }] },
        options: { responsive: true, plugins: { legend: { display: false } } }
      });
      const sortedWorkAll = [...workRows].sort((a, b) => a.work_date.localeCompare(b.work_date));
      const sortedWork = applyTrendRange(sortedWorkAll);
      const labels = sortedWork.map((r) => r.work_date);
      const parcelsCanvas = document.getElementById("parcelsChart");
      parcelsChart = new Chart(parcelsCanvas, {
        type: "line",
        data: {
          labels,
          datasets: [{ label: "Parcels", data: sortedWork.map((r) => +r.parcels || 0), pointRadius: 3, pointHoverRadius: 8, pointHitRadius: 16 }]
        },
        options: {
          responsive: true,
          interaction: { mode: "nearest", intersect: false },
          events: ["mousemove", "mouseout", "click", "touchstart", "touchmove", "touchend"],
          animation: { duration: 0 },
          plugins: {
            legend: { display: false },
            tooltip: {
              animation: { duration: 0 },
              callbacks: {
                title: (items) => {
                  var _a5;
                  const iso = (_a5 = items == null ? void 0 : items[0]) == null ? void 0 : _a5.label;
                  if (!iso) return "";
                  const d = DateTime.fromISO(iso, { zone: ZONE });
                  return d.toFormat("cccc \u2022 MMM d, yyyy") + (vacGlyph2 ? vacGlyph2(iso) : "");
                }
              }
            }
          },
          scales: {
            x: {
              ticks: {
                maxRotation: 0,
                autoSkip: true,
                maxTicksLimit: 8,
                callback: function(value) {
                  const iso = this.getLabelForValue(value);
                  const d = DateTime.fromISO(iso, { zone: ZONE });
                  return [d.toFormat("ccc"), d.toFormat("M/d")];
                }
              }
            }
          }
        }
      });
      const lettersCanvas = document.getElementById("lettersChart");
      lettersChart = new Chart(lettersCanvas, {
        type: "line",
        data: {
          labels,
          datasets: [{ label: "Letters", data: sortedWork.map((r) => +r.letters || 0), pointRadius: 3, pointHoverRadius: 8, pointHitRadius: 16 }]
        },
        options: {
          responsive: true,
          interaction: { mode: "nearest", intersect: false },
          events: ["mousemove", "mouseout", "click", "touchstart", "touchmove", "touchend"],
          animation: { duration: 0 },
          plugins: {
            legend: { display: false },
            tooltip: {
              animation: { duration: 0 },
              callbacks: {
                title: (items) => {
                  var _a5;
                  const iso = (_a5 = items == null ? void 0 : items[0]) == null ? void 0 : _a5.label;
                  if (!iso) return "";
                  const d = DateTime.fromISO(iso, { zone: ZONE });
                  return d.toFormat("cccc \u2022 MMM d, yyyy") + (vacGlyph2 ? vacGlyph2(iso) : "");
                }
              }
            }
          },
          scales: {
            x: {
              ticks: {
                maxRotation: 0,
                autoSkip: true,
                maxTicksLimit: 8,
                callback: function(value) {
                  const iso = this.getLabelForValue(value);
                  const d = DateTime.fromISO(iso, { zone: ZONE });
                  return [d.toFormat("ccc"), d.toFormat("M/d")];
                }
              }
            }
          }
        }
      });
      enableChartTap(parcelsChart, parcelsCanvas);
      enableChartTap(lettersChart, lettersCanvas);
    }
    function buildMonthlyGlance2(rows) {
      rows = filterRowsForView2(rows || []);
      const today = DateTime.now().setZone(ZONE);
      const weekStart0 = startOfWeekMonday(today);
      const weekEnd0 = endOfWeekSunday2(today);
      const weekStart1 = startOfWeekMonday(today.minus({ weeks: 1 }));
      const weekEnd1 = endOfWeekSunday2(today.minus({ weeks: 1 }));
      const weekStart2 = startOfWeekMonday(today.minus({ weeks: 2 }));
      const weekEnd2 = endOfWeekSunday2(today.minus({ weeks: 2 }));
      const weekStart3 = startOfWeekMonday(today.minus({ weeks: 3 }));
      const weekEnd3 = endOfWeekSunday2(today.minus({ weeks: 3 }));
      const inRange = (r, from, to) => {
        const d = DateTime.fromISO(r.work_date, { zone: ZONE });
        return d >= from && d <= to;
      };
      const worked = rows.filter((r) => r.status !== "off");
      const totals = (from, to) => {
        const arr = worked.filter((r) => inRange(r, from, to));
        const h = arr.reduce((t, r) => t + normalizeHoursValue(r.hours), 0);
        const p = arr.reduce((t, r) => t + (+r.parcels || 0), 0);
        const l = arr.reduce((t, r) => t + (+r.letters || 0), 0);
        return { h, p, l };
      };
      const W3 = totals(weekStart3, weekEnd3);
      const W2 = totals(weekStart2, weekEnd2);
      const W1 = totals(weekStart1, weekEnd1);
      const W0 = totals(weekStart0, weekEnd0);
      const fmtH = (n) => (n || 0).toFixed(1);
      const labels = [weekEnd3, weekEnd2, weekEnd1, weekEnd0].map((d) => d.toFormat("LLL dd"));
      const hoursDiv = document.getElementById("mgHours");
      const parcelsDiv = document.getElementById("mgParcels");
      const lettersDiv = document.getElementById("mgLetters");
      if (!hoursDiv || !parcelsDiv || !lettersDiv) return;
      hoursDiv.textContent = `W4 ${fmtH(W3.h)} \u2022 W3 ${fmtH(W2.h)} \u2022 W2 ${fmtH(W1.h)} \u2022 W1 ${fmtH(W0.h)}`;
      parcelsDiv.textContent = `W4 ${W3.p} \u2022 W3 ${W2.p} \u2022 W2 ${W1.p} \u2022 W1 ${W0.p}`;
      lettersDiv.textContent = `W4 ${W3.l} \u2022 W3 ${W2.l} \u2022 W2 ${W1.l} \u2022 W1 ${W0.l}`;
      if (window.Chart) {
        try {
          const renderSpark = (target, dataArr, color, metricName, starts2, ends2) => {
            const headerText = (target.textContent || "").trim();
            target.innerHTML = "";
            const nums = (dataArr || []).filter((v) => v != null && isFinite(v));
            const avg = nums.length ? nums.reduce((a, b) => a + Number(b), 0) / nums.length : null;
            const headerEl = document.createElement("div");
            if (headerText) {
              headerEl.className = "sparkline-title";
              headerEl.textContent = headerText;
            }
            const fmtAvg = (v) => {
              if (v == null) return "\u2014";
              return metricName === "Hours" ? (Math.round(v * 10) / 10).toFixed(1) + "h" : String(Math.round(v));
            };
            const wrap = document.createElement("div");
            wrap.style.display = "flex";
            wrap.style.flexDirection = "column";
            wrap.style.width = "100%";
            if (headerText) {
              wrap.appendChild(headerEl);
            }
            const avgEl = document.createElement("span");
            avgEl.className = "pill";
            avgEl.style.fontSize = "11px";
            avgEl.style.padding = "2px 6px";
            avgEl.style.alignSelf = "flex-start";
            avgEl.style.marginBottom = "4px";
            avgEl.innerHTML = `<small>Avg</small> <b>${fmtAvg(avg)}</b>`;
            wrap.appendChild(avgEl);
            const canvas = document.createElement("canvas");
            canvas.className = "sparkline";
            try {
              canvas.height = 56;
            } catch (_) {
            }
            canvas.style.height = "56px";
            canvas.style.maxHeight = "56px";
            canvas.style.width = "100%";
            canvas.style.cursor = "pointer";
            wrap.appendChild(canvas);
            const lbl = document.createElement("div");
            lbl.className = "sparkline-labels";
            lbl.textContent = labels.join(" \u2022 ");
            wrap.appendChild(lbl);
            const summary = document.createElement("div");
            summary.className = "sparkline-summary";
            summary.textContent = "Click a dot for details";
            wrap.appendChild(summary);
            target.appendChild(wrap);
            const ctx = canvas.getContext("2d");
            const finiteVals = (dataArr || []).filter((v) => Number.isFinite(v));
            const yScaleOptions = { display: false };
            if (finiteVals.length) {
              const min = Math.min(...finiteVals);
              const max = Math.max(...finiteVals);
              const padBase = (max - min) * 0.1;
              const padFallback = Math.max(Math.abs(min), Math.abs(max), 1) * 0.1;
              const pad = padBase || padFallback;
              yScaleOptions.suggestedMin = min - pad;
              yScaleOptions.suggestedMax = max + pad;
            }
            const chart = new Chart(ctx, {
              type: "line",
              data: { labels, datasets: [{
                label: metricName,
                data: dataArr,
                borderColor: color,
                backgroundColor: color,
                tension: 0.25,
                fill: false,
                borderWidth: 1,
                pointRadius: 3,
                pointHoverRadius: 6,
                pointHitRadius: 14
              }] },
              options: {
                responsive: true,
                maintainAspectRatio: false,
                layout: { padding: { top: 14, right: 24, bottom: 12, left: 24 } },
                interaction: { mode: "nearest", intersect: false },
                scales: { x: { display: false }, y: yScaleOptions },
                plugins: { legend: { display: false }, tooltip: {
                  enabled: true,
                  callbacks: {
                    title: (items) => {
                      try {
                        return fmtRange(items[0].dataIndex);
                      } catch (_) {
                        return "";
                      }
                    },
                    label: (item) => {
                      const v = item.parsed.y;
                      if (metricName === "Hours") return `Hours: ${(+v).toFixed(1)}h`;
                      return `${metricName}: ${Math.round(+v)}`;
                    }
                  }
                } }
              },
              plugins: []
            });
            const fmtVal = (v) => {
              if (v == null) return "\u2014";
              if (metricName === "Hours") return (Math.round(v * 10) / 10).toFixed(1) + "h";
              return String(Math.round(v));
            };
            const fmtRange = (i) => {
              try {
                const s = starts2[i];
                const e = ends2[i];
                if (s && e && s.toFormat && e.toFormat) {
                  return `${s.toFormat("LLL dd")} \u2013 ${e.toFormat("LLL dd")}`;
                }
              } catch (_) {
              }
              return labels[i] || "";
            };
            canvas.addEventListener("click", (evt) => {
              try {
                const points = chart.getElementsAtEventForMode(evt, "nearest", { intersect: true }, false);
                if (!points || !points.length) return;
                const idx = points[0].index;
                summary.textContent = `${metricName}: ${fmtVal(dataArr[idx])} \xB7 ${fmtRange(idx)}`;
              } catch (_) {
              }
            });
            canvas.tabIndex = 0;
            canvas.addEventListener("keydown", (e) => {
              var _a5;
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              const cur = (labels.indexOf((_a5 = (summary.textContent || "").split("\xB7").pop()) == null ? void 0 : _a5.trim()) + 1) % dataArr.length;
              summary.textContent = `${metricName}: ${fmtVal(dataArr[cur])} \xB7 ${fmtRange(cur)}`;
            });
          };
          const starts = [weekStart3, weekStart2, weekStart1, weekStart0];
          const ends = [weekEnd3, weekEnd2, weekEnd1, weekEnd0];
          const docStyle = getComputedStyle(document.documentElement);
          renderSpark(hoursDiv, [W3.h, W2.h, W1.h, W0.h].map((n) => +(n || 0).toFixed(1)), docStyle.getPropertyValue("--good").trim() || "#7CE38B", "Hours", starts, ends);
          renderSpark(parcelsDiv, [W3.p, W2.p, W1.p, W0.p], docStyle.getPropertyValue("--brand").trim() || "#2b7fff", "Parcels", starts, ends);
          renderSpark(lettersDiv, [W3.l, W2.l, W1.l, W0.l], docStyle.getPropertyValue("--warn").trim() || "#FFD27A", "Letters", starts, ends);
        } catch (e) {
          console.warn("Monthly Glance charts failed; showing text fallback", e);
        }
      } else if (!window.__chartLoadAttempted) {
        window.__chartLoadAttempted = true;
        try {
          const script = document.createElement("script");
          script.src = "vendor/chart.umd.js";
          script.async = true;
          script.onload = () => {
            try {
              if (window.Chart) {
                if (!window.Chart._baselineCleanupRegistered) {
                  try {
                    window.Chart.register(baselineStrokeCleanupPlugin);
                    window.Chart._baselineCleanupRegistered = true;
                  } catch (_) {
                  }
                }
                try {
                  buildMonthlyGlance2(rows);
                } catch (_) {
                }
                try {
                  buildCharts2(rows);
                } catch (_) {
                }
                try {
                  buildMixViz2(rows);
                } catch (_) {
                }
                try {
                  buildOfficeCompare2(rows);
                } catch (_) {
                }
                if (typeof buildDayCompare2 === "function") {
                  try {
                    buildDayCompare2(rows);
                  } catch (_) {
                  }
                }
                try {
                  buildQuickFilter2(rows);
                } catch (_) {
                }
              }
            } catch (_) {
            }
          };
          script.onerror = () => console.warn("Failed to load vendor/chart.umd.js; keeping text fallback");
          document.head.appendChild(script);
        } catch (e) {
          console.warn("Error injecting Chart.js script", e);
        }
      }
    }
    function mixSum(arr, fn) {
      let sum = 0;
      for (const item of arr) sum += +fn(item) || 0;
      return sum;
    }
    function mixRouteAdjustedMinutes(row) {
      try {
        if (typeof routeAdjustedHours2 === "function") {
          const hours = routeAdjustedHours2(row);
          if (isFinite(hours)) return hours * 60;
        }
      } catch (_) {
      }
      return Math.max(0, normalizeHoursValue(row.route_minutes) * 60);
    }
    function mixLoadLetterWeightFallback() {
      const DEF = 0.33;
      try {
        const stored = parseFloat(localStorage.getItem("routeStats.letterWeight"));
        if (isFinite(stored) && stored > 0) return stored;
      } catch (_) {
      }
      return DEF;
    }
    function mixComputeLetterWeight(rows) {
      const cleanRows = (rows || []).filter((r) => r && r.status !== "off");
      const n = cleanRows.length;
      if (!n) return mixLoadLetterWeightFallback();
      const Sy = mixSum(cleanRows, (r) => mixRouteAdjustedMinutes(r));
      const Sp = mixSum(cleanRows, (r) => +r.parcels || 0);
      const Sl = mixSum(cleanRows, (r) => +r.letters || 0);
      const Spp = mixSum(cleanRows, (r) => {
        const v = +r.parcels || 0;
        return v * v;
      });
      const Sll = mixSum(cleanRows, (r) => {
        const v = +r.letters || 0;
        return v * v;
      });
      const Spl = mixSum(cleanRows, (r) => {
        const p = +r.parcels || 0, l = +r.letters || 0;
        return p * l;
      });
      const Spy = mixSum(cleanRows, (r) => {
        const p = +r.parcels || 0;
        return p * mixRouteAdjustedMinutes(r);
      });
      const Sly = mixSum(cleanRows, (r) => {
        const l = +r.letters || 0;
        return l * mixRouteAdjustedMinutes(r);
      });
      const mp = Sp / n, ml = Sl / n, my = Sy / n;
      let Cpp = 0, Cll = 0, Cpl = 0, Cpy = 0, Cly = 0;
      for (const r of cleanRows) {
        const p = (+r.parcels || 0) - mp;
        const l = (+r.letters || 0) - ml;
        const y = mixRouteAdjustedMinutes(r) - my;
        Cpp += p * p;
        Cll += l * l;
        Cpl += p * l;
        Cpy += p * y;
        Cly += l * y;
      }
      const det = Cpp * Cll - Cpl * Cpl;
      if (!isFinite(det) || Math.abs(det) < 1e-6) {
        return mixLoadLetterWeightFallback();
      }
      const bp = (Cpy * Cll - Cpl * Cly) / det;
      const bl = (Cpp * Cly - Cpl * Cpy) / det;
      let w = isFinite(bp) && Math.abs(bp) > 1e-6 ? bl / bp : null;
      if (!isFinite(w) || w < 0) w = 0;
      if (w > 1.5) w = 1.5;
      const prev = mixLoadLetterWeightFallback();
      const alpha = 0.3;
      const smoothed = prev != null && isFinite(prev) ? alpha * w + (1 - alpha) * prev : w;
      try {
        localStorage.setItem("routeStats.letterWeight", String(smoothed));
      } catch (_) {
      }
      return smoothed;
    }
    function mixGetLetterWeight(rows) {
      return mixLoadLetterWeightFallback();
    }
    function mixCombinedVolume(p, l, w) {
      const weight = w == null ? mixLoadLetterWeightFallback() : w;
      const pp = +p || 0;
      const ll = +l || 0;
      return +(pp + weight * ll).toFixed(2);
    }
    function createSeparatedSeries(displaySeries, actualSeries, labels, opts = {}) {
      const seriesList = Array.isArray(displaySeries) ? displaySeries : [];
      const actualList = Array.isArray(actualSeries) ? actualSeries : [];
      const { separationPct = 0.12, minSeparation = 6 } = opts || {};
      const count = seriesList.length;
      if (!count) return [];
      const values = [];
      seriesList.forEach((series) => {
        (series || []).forEach((val) => {
          if (Number.isFinite(val)) values.push(val);
        });
      });
      let min = values.length ? Math.min(...values) : 0;
      let max = values.length ? Math.max(...values) : 0;
      let range = max - min;
      if (!Number.isFinite(range) || range === 0) {
        const magnitude = values.length ? Math.max(Math.abs(min), Math.abs(max), 1) : 1;
        range = magnitude;
      }
      let separation = range * separationPct;
      if (!Number.isFinite(separation) || separation === 0) {
        separation = minSeparation;
      } else {
        const magnitude = values.length ? Math.max(Math.abs(min), Math.abs(max), 1) : 1;
        separation = Math.max(separation, magnitude * separationPct, minSeparation);
      }
      const offsetBase = (count - 1) / 2;
      return seriesList.map((series, idx) => {
        const offset = count > 1 ? separation * (idx - offsetBase) : 0;
        const actual = actualList[idx] || [];
        const data = (series || []).map((value, i) => {
          const actualVal = Array.isArray(actual) ? actual[i] : null;
          if (!Number.isFinite(value)) {
            return { x: labels ? labels[i] : i, y: null, actual: actualVal != null ? actualVal : null };
          }
          return { x: labels ? labels[i] : i, y: value + offset, actual: actualVal != null ? actualVal : null };
        });
        return { data, offset };
      });
    }
    const baselineStrokeCleanupPlugin = {
      id: "baselineStrokeCleanup",
      beforeDatasetDraw(chart, args) {
        var _a5;
        const dataset = (_a5 = chart.data.datasets) == null ? void 0 : _a5[args.index];
        if (!dataset) return;
        const label = dataset.label || "";
        if (!/baseline/i.test(label)) return;
        const ctx = chart.ctx;
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
      }
    };
    if (typeof window !== "undefined" && window.Chart && !window.Chart._baselineCleanupRegistered) {
      try {
        window.Chart.register(baselineStrokeCleanupPlugin);
        window.Chart._baselineCleanupRegistered = true;
      } catch (_) {
      }
    }
    function buildMixViz2(rows) {
      var _a5, _b, _c, _d;
      rows = filterRowsForView2(rows || []);
      const flags = getFlags();
      const card = document.getElementById("mixVizCard");
      if (!card) return;
      const baselineCard = document.getElementById("baselineVizCard");
      if (!flags.mixViz) {
        card.style.display = "none";
        if (baselineCard) baselineCard.style.display = "none";
        return;
      }
      card.style.display = "block";
      if (baselineCard) baselineCard.style.display = "block";
      const letterW = mixGetLetterWeight(rows);
      const docStyle = getComputedStyle(document.documentElement);
      const brand = docStyle.getPropertyValue("--brand").trim() || "#2b7fff";
      const warnColor = docStyle.getPropertyValue("--warn").trim() || "#FFD27A";
      const goodColor = docStyle.getPropertyValue("--good").trim() || "#7CE38B";
      const text = document.getElementById("mixText");
      const eff = document.getElementById("mixEff");
      const hoursSummary = document.getElementById("mixHours");
      const overlay = document.getElementById("weekOverlay");
      const culprits = document.getElementById("mixCulprits");
      const details = document.getElementById("mixCompareDetails");
      const baselineDriftNote = document.getElementById("baselineDriftNote");
      const btn = document.getElementById("mixCompareBtn");
      const now = DateTime.now().setZone(ZONE);
      const todayIso2 = now.toISODate();
      const hasTodayWorkedRow = rows.some((r) => r && r.work_date === todayIso2 && hasMeaningfulWorkedData2(r));
      const startThis = startOfWeekMonday(now);
      const endThis = hasTodayWorkedRow ? now.endOf("day") : now.minus({ days: 1 }).endOf("day");
      const completedDayIdx = hasTodayWorkedRow ? (now.weekday + 6) % 7 : (now.weekday + 6) % 7 - 1;
      const inRange = (r, from, to) => {
        const d2 = DateTime.fromISO(r.work_date, { zone: ZONE });
        return d2 >= from && d2 <= to;
      };
      const worked = rows.filter((r) => r.status !== "off");
      const baseWeek = getLastNonEmptyWeek2(worked, now, { excludeVacation: true });
      const startLast = baseWeek.start;
      const endLastFull = baseWeek.end;
      const lastEndSame = completedDayIdx >= 0 ? DateTime.min(endLastFull, baseWeek.start.plus({ days: completedDayIdx }).endOf("day")) : baseWeek.start.minus({ seconds: 1 });
      const W0 = worked.filter((r) => inRange(r, startThis, endThis));
      const W1 = baseWeek.rows.filter((r) => inRange(r, startLast, lastEndSame));
      const sum = (arr, fn) => arr.reduce((t, x) => t + (fn(x) || 0), 0);
      const sumNumbers = (arr) => arr.reduce((t, n) => t + (Number(n) || 0), 0);
      const computeRange = (values, fallbackPad = 10) => {
        const finite = (values || []).filter((v) => Number.isFinite(v));
        if (!finite.length) return { min: -fallbackPad, max: fallbackPad };
        let min = Math.min(...finite);
        let max = Math.max(...finite);
        if (min === max) {
          const magnitude = Math.max(Math.abs(min), fallbackPad);
          return { min: min - magnitude * 0.1, max: max + magnitude * 0.1 };
        }
        let minY;
        let maxY;
        if (min < 0) {
          minY = min * 1.1;
        } else if (min === 0) {
          const pad = Math.max(Math.abs(max) * 0.1, fallbackPad);
          minY = min - pad;
        } else {
          minY = min * 0.9;
        }
        if (max > 0) {
          maxY = max * 1.1;
        } else if (max === 0) {
          const pad = Math.max(Math.abs(min) * 0.1, fallbackPad);
          maxY = max + pad;
        } else {
          maxY = max * 0.9;
        }
        if (!Number.isFinite(minY) || !Number.isFinite(maxY) || minY === maxY) {
          const magnitude = Math.max(Math.abs(min), Math.abs(max), fallbackPad);
          return { min: min - magnitude * 0.1, max: max + magnitude * 0.1 };
        }
        return { min: Math.min(minY, maxY), max: Math.max(minY, maxY) };
      };
      const pickRowsByDayCount = (rows2, dayCount) => {
        if (!Number.isFinite(dayCount) || dayCount <= 0) return [...rows2];
        const sorted = [...rows2].sort((a, b) => (a.work_date || "").localeCompare(b.work_date || ""));
        const seen = /* @__PURE__ */ new Set();
        const out = [];
        for (const row of sorted) {
          const day = row.work_date;
          const isNewDay = !seen.has(day);
          if (isNewDay && seen.size >= dayCount) break;
          out.push(row);
          if (isNewDay) seen.add(day);
        }
        return out;
      };
      const uniqueDayCount = (arr) => {
        const seen = /* @__PURE__ */ new Set();
        arr.forEach((r) => {
          if (r == null ? void 0 : r.work_date) seen.add(r.work_date);
        });
        return seen.size;
      };
      const thisWeekDayCount = uniqueDayCount(W0);
      const W0Compare = pickRowsByDayCount(W0, thisWeekDayCount);
      const W1Compare = pickRowsByDayCount(W1, thisWeekDayCount);
      const p0 = sum(W0Compare, (r) => +r.parcels || 0), p1 = sum(W1Compare, (r) => +r.parcels || 0);
      const l0 = sum(W0Compare, (r) => +r.letters || 0), l1 = sum(W1Compare, (r) => +r.letters || 0);
      const ln0 = +(letterW * l0).toFixed(1);
      const ln1 = +(letterW * l1).toFixed(1);
      const thisWeekData = {
        days: W0Compare.map((r) => r.work_date),
        routeHours: W0Compare.map((r) => routeAdjustedHours2(r)),
        parcels: W0Compare.map((r) => +r.parcels || 0),
        letters: W0Compare.map((r) => +r.letters || 0)
      };
      const lastWeekData = {
        days: W1Compare.map((r) => r.work_date),
        routeHours: W1Compare.map((r) => routeAdjustedHours2(r)),
        parcels: W1Compare.map((r) => +r.parcels || 0),
        letters: W1Compare.map((r) => +r.letters || 0)
      };
      const totalRouteHoursThis = sumNumbers(thisWeekData.routeHours);
      const totalRouteHoursLast = sumNumbers(lastWeekData.routeHours);
      const totalVolumeThis = mixCombinedVolume(sumNumbers(thisWeekData.parcels), sumNumbers(thisWeekData.letters), letterW);
      const totalVolumeLast = mixCombinedVolume(sumNumbers(lastWeekData.parcels), sumNumbers(lastWeekData.letters), letterW);
      const efficiencyMinutesCurrent = totalVolumeThis > 0 ? totalRouteHoursThis / totalVolumeThis * 60 : null;
      const efficiencyMinutesPrev = totalVolumeLast > 0 ? totalRouteHoursLast / totalVolumeLast * 60 : null;
      let rm0 = totalRouteHoursThis;
      let rm1 = totalRouteHoursLast;
      try {
        if (text) {
          const thisColor = (warnColor || "#f97316").trim() || "#f97316";
          const lastColor = (brand || "#2b7fff").trim() || "#2b7fff";
          const thisVacLabel = thisWeekData.days.some((iso) => vacGlyph2 && vacGlyph2(iso)) ? " (Vacation)" : "";
          const lastVacLabel = lastWeekData.days.some((iso) => vacGlyph2 && vacGlyph2(iso)) ? " (Vacation)" : "";
          text.innerHTML = `<span style="color:${thisColor};font-weight:600">This week volume${thisVacLabel}</span>: ${totalVolumeThis.toFixed(2)} \u2022 <span style="color:${lastColor};font-weight:600">Last week volume${lastVacLabel}</span>: ${totalVolumeLast.toFixed(2)}`;
        }
        const wBadge = document.getElementById("mixWeight");
        if (wBadge) {
          wBadge.style.display = "inline-flex";
          wBadge.innerHTML = `<small class="modelMetric">Letter w</small> <span>${(Math.round(letterW * 100) / 100).toFixed(2)}</span>`;
        }
        const vol0 = mixCombinedVolume(p0, l0, letterW);
        const vol1 = mixCombinedVolume(p1, l1, letterW);
        rm0 = sum(W0Compare, (r) => routeAdjustedHours2(r));
        rm1 = sum(W1Compare, (r) => routeAdjustedHours2(r));
        const idx0 = vol0 > 0 && rm0 > 0 ? rm0 / vol0 : null;
        const idx1 = vol1 > 0 && rm1 > 0 ? rm1 / vol1 : null;
        let deltaStr = "\u2014";
        let deltaStyle = "";
        if (idx0 != null && idx1 != null && idx1 > 0) {
          const imp = (idx1 - idx0) / idx1 * 100;
          const s = Math.round(imp);
          const fg = imp >= 0 ? "var(--good)" : "var(--bad)";
          deltaStr = `${s >= 0 ? "\u2191" : "\u2193"} ${Math.abs(s)}%`;
          deltaStyle = `color:${fg}`;
        }
        if (eff) {
          const a = efficiencyMinutesCurrent == null ? "\u2014" : efficiencyMinutesCurrent.toFixed(2);
          const b = efficiencyMinutesPrev == null ? "\u2014" : efficiencyMinutesPrev.toFixed(2);
          const effColor = (goodColor || "#7CE38B").trim() || "#7CE38B";
          eff.innerHTML = `<span style="color:${effColor};font-weight:600">Efficiency</span> (min/vol): ${a} vs ${b} <span style="${deltaStyle}">${deltaStr}</span><br><span class="muted">Parcels ${p0} vs ${p1} \u2022 Letters ${l0} vs ${l1} \u2022 Route hours ${totalRouteHoursThis.toFixed(2)} vs ${totalRouteHoursLast.toFixed(2)}</span>`;
        }
        try {
          if (culprits) {
            const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
            const routeByDow = (arr) => {
              const totals = Array.from({ length: 7 }, () => 0);
              const counts = Array.from({ length: 7 }, () => 0);
              arr.forEach((r) => {
                const d2 = DateTime.fromISO(r.work_date, { zone: ZONE });
                const idx = (d2.weekday + 6) % 7;
                totals[idx] += mixRouteAdjustedMinutes(r);
                counts[idx] += 1;
              });
              return {
                totals: totals.map((n) => +(Math.round(n * 100) / 100).toFixed(2)),
                counts
              };
            };
            const thisBy = routeByDow(W0);
            const lastBy = routeByDow(W1);
            const out = [];
            thisBy.totals.forEach((val, idx) => {
              if (!thisBy.counts[idx]) return;
              const prev = lastBy.totals[idx] || 0;
              if (prev <= 0) return;
              const diff = Math.round((val - prev) / prev * 100);
              if (Math.abs(diff) >= 10) {
                const fg = diff >= 0 ? "var(--good)" : "var(--bad)";
                out.push(`${days[idx]} route time <span style="color:${fg};font-weight:600">${diff >= 0 ? "\u2191" : "\u2193"}${Math.abs(diff)}%</span>`);
              }
            });
            const routeColor = (goodColor || "#7CE38B").trim() || "#7CE38B";
            const prefix = `<span style="color:${routeColor};font-weight:600">Weekday anomalies</span>`;
            culprits.innerHTML = out.length ? `${prefix}: ${out.join(" \u2022 ")}` : `${prefix}: \u2014`;
          }
        } catch (_) {
        }
      } catch (_) {
      }
      const d = (a, b) => b > 0 ? Math.round((a - b) / b * 100) : null;
      const hoursThisWeek = sum(W0Compare, (r) => normalizeHoursValue(r.hours));
      const hoursLastWeek = sum(W1Compare, (r) => normalizeHoursValue(r.hours));
      const dH = d(hoursThisWeek, hoursLastWeek);
      let dP, dLx, lineLabelP = "Parcels", lineLabelL = "Letters";
      let resP = { used: 0 };
      let resL = { used: 0 };
      const baselines = ensureWeeklyBaselines(rows) || getWeeklyBaselines();
      const anchor = computeAnchorBaselines(rows, 8);
      const nowDayIdx = completedDayIdx;
      let comparisonPacketP = buildWeeklyComparisonPacket("matched_workday_count", {
        currentTotal: p0,
        referenceTotal: p1,
        currentDays: thisWeekDayCount,
        referenceDays: uniqueDayCount(W1Compare),
        usedDays: thisWeekDayCount
      });
      let comparisonPacketL = buildWeeklyComparisonPacket("matched_workday_count", {
        currentTotal: l0,
        referenceTotal: l1,
        currentDays: thisWeekDayCount,
        referenceDays: uniqueDayCount(W1Compare),
        usedDays: thisWeekDayCount
      });
      let detailMode = getWeeklyComparisonMode("matched_workday_count");
      let hoursDetailLabel = "Hours (vs last week)";
      let hoursDetailContext = `(${hoursThisWeek.toFixed(1)}h vs ${hoursLastWeek.toFixed(1)}h)`;
      if (flags.baselineCompare) {
        const mins = 5;
        const byW = (arr, fn) => {
          const out = Array.from({ length: 7 }, () => 0);
          arr.forEach((r) => {
            const d2 = DateTime.fromISO(r.work_date, { zone: ZONE });
            const idx = (d2.weekday + 6) % 7;
            out[idx] += fn(r) || 0;
          });
          return out;
        };
        const alignedDelta = (curArr, baseArr, upto, min) => {
          let curSum = 0, baseSum = 0, used = 0;
          for (let i = 0; i <= upto; i++) {
            const base = baseArr ? baseArr[i] : null;
            if (base != null && base >= min) {
              curSum += curArr[i] || 0;
              baseSum += base;
              used++;
            }
          }
          if (!used || baseSum <= 0) return { delta: null, used: 0, current: curSum, baseline: baseSum };
          let delta = Math.round((curSum - baseSum) / baseSum * 100);
          if (delta > 100) delta = 100;
          if (delta < -100) delta = -100;
          return { delta, used, current: curSum, baseline: baseSum };
        };
        const pThisW = byW(W0, (r) => +r.parcels || 0);
        const lThisW = byW(W0, (r) => +r.letters || 0);
        const bp = baselines ? baselines.parcels : null;
        const bl = baselines ? baselines.letters : null;
        resP = alignedDelta(pThisW, bp, nowDayIdx, mins);
        resL = alignedDelta(lThisW, bl, nowDayIdx, mins);
        dP = resP.delta;
        dLx = resL.delta;
        lineLabelP = "Parcels (vs baseline)";
        lineLabelL = "Letters (vs baseline)";
        detailMode = getWeeklyComparisonMode("baseline_array");
        hoursDetailLabel = "Hours (vs last week)";
        comparisonPacketP = buildWeeklyComparisonPacket("baseline_array", {
          currentTotal: resP.current,
          referenceTotal: resP.baseline,
          usedDays: resP.used
        });
        comparisonPacketL = buildWeeklyComparisonPacket("baseline_array", {
          currentTotal: resL.current,
          referenceTotal: resL.baseline,
          usedDays: resL.used
        });
      } else {
        dP = d(p0, p1);
        dLx = d(l0, l1);
      }
      const expectationStroke = "rgba(255,140,0,0.85)";
      const expectationFill = "rgba(255,140,0,0.22)";
      const dEff = p0 + ln0 > 0 && p1 + ln1 > 0 ? Math.round((rm1 / (p1 + ln1) - rm0 / (p0 + ln0)) / (rm1 / (p1 + ln1)) * 100) : null;
      const arrow = (v) => {
        if (v == null || !Number.isFinite(v)) return "\u2014";
        const abs = Math.abs(v);
        const decimals = abs > 0 && abs < 1 ? 1 : 0;
        const value = abs.toFixed(decimals);
        return v >= 0 ? `\u2191 ${value}%` : `\u2193 ${value}%`;
      };
      const color = (v) => v == null ? "var(--text)" : v >= 0 ? "var(--good)" : "var(--bad)";
      if (hoursSummary) {
        const hoursDeltaText = dH == null ? "\u2014" : arrow(dH);
        const hoursDeltaColor = dH == null ? "var(--muted)" : color(dH);
        hoursSummary.innerHTML = `<span style="font-weight:600">Hours</span>: ${hoursThisWeek.toFixed(1)}h vs ${hoursLastWeek.toFixed(1)}h <span style="color:${hoursDeltaColor};font-weight:600">${hoursDeltaText}</span>`;
      }
      const line = (label, v, ctx, colorOverride) => {
        const labelHtml = colorOverride ? `<span style="color:${colorOverride};font-weight:600">${label}</span>` : label;
        return `<div style="font-size:15px;line-height:1.45;margin-top:4px">${labelHtml}: <span style="color:${color(v)};font-weight:600">${arrow(v)}</span> ${ctx || ""}</div>`;
      };
      if (details) {
        const usedP = resP && resP.used ? `, ${resP.used} day(s) used` : "";
        const usedL = resL && resL.used ? `, ${resL.used} day(s) used` : "";
        const parcelsColor = (brand || "#2b7fff").trim() || "#2b7fff";
        const lettersColor = (warnColor || "#f97316").trim() || "#f97316";
        const parcelsContext = flags.baselineCompare ? `(${Math.round((_a5 = resP == null ? void 0 : resP.current) != null ? _a5 : p0)} vs ${Math.round((_b = resP == null ? void 0 : resP.baseline) != null ? _b : p1)}${usedP})` : `(${p0} vs ${p1}${usedP})`;
        const lettersContext = flags.baselineCompare ? `(${Math.round((_c = resL == null ? void 0 : resL.current) != null ? _c : l0)} vs ${Math.round((_d = resL == null ? void 0 : resL.baseline) != null ? _d : l1)}${usedL})` : `(${l0} vs ${l1}${usedL})`;
        details.innerHTML = [
          `<div style="margin-bottom:6px"><strong style="font-size:15px">${detailMode.label}</strong></div>`,
          `<div style="margin-bottom:6px"><span style="font-size:15px;color:var(--muted);line-height:1.45">${detailMode.description}</span></div>`,
          line(lineLabelP, dP, parcelsContext, parcelsColor),
          line(lineLabelL, dLx, lettersContext, lettersColor)
        ].join("");
        details.style.display = "block";
        if (btn) btn.setAttribute("aria-expanded", "true");
        if (btn) btn.title = detailMode.description;
      }
      try {
        if (overlay && window.Chart && overlay.getContext) {
          const ctx = overlay.getContext("2d");
          if (overlay._chart) {
            try {
              overlay._chart.destroy();
            } catch (_) {
            }
          }
          const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
          const warn = warnColor;
          const volByDow = (arr) => {
            const a = Array.from({ length: 7 }, () => 0);
            arr.forEach((r) => {
              const d2 = DateTime.fromISO(r.work_date, { zone: ZONE });
              const idx = (d2.weekday + 6) % 7;
              a[idx] += mixCombinedVolume(+r.parcels || 0, +r.letters || 0, letterW);
            });
            return a.map((n) => +(Math.round(n * 10) / 10).toFixed(1));
          };
          const routeByDow = (arr) => {
            const a = Array.from({ length: 7 }, () => 0);
            arr.forEach((r) => {
              const d2 = DateTime.fromISO(r.work_date, { zone: ZONE });
              const idx = (d2.weekday + 6) % 7;
              a[idx] += routeAdjustedHours2(r);
            });
            return a.map((n) => +(Math.round(n * 100) / 100).toFixed(2));
          };
          const thisBy = volByDow(W0);
          const W1full = baseWeek.rows;
          const lastBy = volByDow(W1full);
          const thisRoute = routeByDow(W0);
          const lastRoute = routeByDow(W1full);
          const dayIdxToday = completedDayIdx;
          const isoForPoint = (datasetIndex, idx) => {
            try {
              if (datasetIndex === 0) return startLast.plus({ days: idx }).toISODate();
              if (datasetIndex === 1) return startThis.plus({ days: idx }).toISODate();
            } catch (_) {
            }
            return null;
          };
          const thisMasked = thisBy.map((v, i) => i <= dayIdxToday ? v : null);
          const lastMasked = lastBy.map((v, i) => i <= dayIdxToday ? v : null);
          const separatedWeekly = createSeparatedSeries(
            [lastMasked, thisMasked],
            [lastBy, thisBy],
            days,
            { separationPct: 0.08, minSeparation: 3 }
          );
          const lastSeparated = separatedWeekly[0] || { data: [], offset: 0 };
          const thisSeparated = separatedWeekly[1] || { data: [], offset: 0 };
          const combinedVolumeRange = computeRange([
            ...lastSeparated.data.map((pt) => Number.isFinite(pt == null ? void 0 : pt.y) ? pt.y : null),
            ...thisSeparated.data.map((pt) => Number.isFinite(pt == null ? void 0 : pt.y) ? pt.y : null)
          ], 5);
          const thisPointColors = days.map((_, idx) => {
            const iso = startThis.plus({ days: idx }).toISODate();
            return vacGlyph2 && vacGlyph2(iso) ? "rgba(255,99,132,0.9)" : warn;
          });
          const thisPointRadius = days.map((_, idx) => {
            if (idx > dayIdxToday || thisMasked[idx] == null) return 0;
            const iso = startThis.plus({ days: idx }).toISODate();
            return vacGlyph2 && vacGlyph2(iso) ? 6 : 3;
          });
          const thisHoverRadius = thisPointRadius.map((r) => r ? r + 2 : 0);
          const lastPointColors = days.map((_, idx) => {
            const iso = startLast.plus({ days: idx }).toISODate();
            return vacGlyph2 && vacGlyph2(iso) ? "rgba(165,155,255,0.9)" : brand;
          });
          const lastPointRadius = days.map((_, idx) => {
            const iso = startLast.plus({ days: idx }).toISODate();
            const highlight = vacGlyph2 && vacGlyph2(iso);
            if (highlight) return 6;
            return idx < thisWeekDayCount ? 3 : 2;
          });
          const lastHoverRadius = lastPointRadius.map((r) => r ? r + 2 : 0);
          const styleMap = {
            "Vol this": { color: "rgba(255,215,0,0.9)", width: 2.5 },
            "Vol last": { color: "rgba(43,127,255,0.85)", width: 2.1 }
          };
          overlay._chart = new Chart(ctx, {
            type: "line",
            data: { labels: days, datasets: [
              { label: "Last week volume", data: lastSeparated.data, borderColor: styleMap["Vol last"].color, backgroundColor: "rgba(43,127,255,0.10)", tension: 0.25, pointRadius: lastPointRadius, pointHoverRadius: lastHoverRadius, pointBorderColor: lastPointColors, pointBackgroundColor: lastPointColors, borderWidth: styleMap["Vol last"].width, spanGaps: true, yAxisID: "yVol", fill: false, parsing: { yAxisKey: "y" } },
              { label: "This week volume", data: thisSeparated.data, borderColor: styleMap["Vol this"].color, backgroundColor: "rgba(255,215,0,0.12)", tension: 0.25, pointRadius: thisPointRadius, pointHoverRadius: thisHoverRadius, pointBorderColor: thisPointColors, pointBackgroundColor: thisPointColors, borderWidth: styleMap["Vol this"].width, spanGaps: true, yAxisID: "yVol", fill: false, parsing: { yAxisKey: "y" } }
            ] },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              layout: { padding: { top: 12, right: 16, bottom: 10, left: 16 } },
              interaction: { mode: "nearest", intersect: false },
              plugins: { legend: { display: false }, tooltip: {
                callbacks: {
                  title: (items) => {
                    if (!items || !items.length) return "";
                    const item = items[0];
                    const iso = isoForPoint(item.datasetIndex, item.dataIndex);
                    if (iso) {
                      const dt = DateTime.fromISO(iso, { zone: ZONE });
                      return dt.toFormat("ccc \u2022 MMM d, yyyy") + (vacGlyph2 ? vacGlyph2(iso) : "");
                    }
                    const lbl = item.label || "";
                    return lbl + (vacGlyph2 ? vacGlyph2(lbl) : "");
                  },
                  label: (item) => {
                    var _a6;
                    const idx = item.dataIndex;
                    const datasetLabel = ((_a6 = item.dataset) == null ? void 0 : _a6.label) || "";
                    const volThis = thisBy[idx];
                    const volLast = lastBy[idx];
                    const routeThis = thisRoute[idx];
                    const routePrev = lastRoute[idx];
                    const formatVol = (prefix, value, routeHours) => {
                      if (!Number.isFinite(value)) return `${prefix} volume: \u2014`;
                      const lines = [`${prefix} volume: ${value.toLocaleString(void 0, { maximumFractionDigits: 1 })}`];
                      if (Number.isFinite(routeHours)) lines.push(`Route hours: ${routeHours.toFixed(2)} h`);
                      return lines;
                    };
                    if (datasetLabel === "This week volume") {
                      return formatVol("This week", volThis, routeThis);
                    }
                    if (datasetLabel === "Last week volume") {
                      return formatVol("Last week", volLast, routePrev);
                    }
                    return "";
                  }
                }
              } },
              scales: {
                x: { display: true, grid: { display: false } },
                yVol: { type: "linear", display: false, suggestedMin: combinedVolumeRange.min, suggestedMax: combinedVolumeRange.max }
              }
            }
          });
        }
      } catch (_) {
      }
      (function buildMixDrift() {
        const driftCanvas = document.getElementById("mixDrift");
        const driftText = document.getElementById("mixDriftText");
        const driftNote = document.getElementById("baselineDriftNote");
        if (!driftCanvas && !driftText) return;
        const destroyDrift = () => {
          if (driftCanvas && driftCanvas._chart) {
            try {
              driftCanvas._chart.destroy();
            } catch (_) {
            }
            driftCanvas._chart = null;
          }
        };
        const labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
        const currentVolumeByDay = Array.from({ length: 7 }, () => null);
        const currentRowsByDay = Array.from({ length: 7 }, () => 0);
        W0.forEach((r) => {
          const d2 = DateTime.fromISO(r.work_date, { zone: ZONE });
          const idx = (d2.weekday + 6) % 7;
          const current = currentVolumeByDay[idx] || 0;
          currentVolumeByDay[idx] = +(current + mixCombinedVolume(+r.parcels || 0, +r.letters || 0, letterW)).toFixed(1);
          currentRowsByDay[idx] += 1;
        });
        const baselineParcels = (baselines == null ? void 0 : baselines.parcels) || null;
        const baselineLetters = (baselines == null ? void 0 : baselines.letters) || null;
        const baselineVolumeByDay = baselineParcels && baselineLetters ? baselineParcels.map((p, idx) => Number.isFinite(p) || Number.isFinite(baselineLetters[idx]) ? +mixCombinedVolume(Number.isFinite(p) ? p : 0, Number.isFinite(baselineLetters[idx]) ? baselineLetters[idx] : 0, letterW).toFixed(1) : null) : null;
        const activeBaseline = baselineVolumeByDay || Array.from({ length: 7 }, () => null);
        const baselineRange = computeRange([
          ...currentVolumeByDay.filter(Number.isFinite),
          ...activeBaseline.filter(Number.isFinite)
        ], 5);
        if (!window.Chart || !driftCanvas || !driftCanvas.getContext || !activeBaseline.some(Number.isFinite)) {
          destroyDrift();
          if (driftText) driftText.innerHTML = '<span class="muted">Need weekday baseline history to show this view.</span>';
          if (driftNote) driftNote.innerHTML = '<span class="muted">Baseline drift: \u2014</span>';
          return;
        }
        destroyDrift();
        const driftCtx = driftCanvas.getContext("2d");
        driftCanvas._chart = new Chart(driftCtx, {
          type: "bar",
          data: {
            labels,
            datasets: [
              { label: "Current volume", data: currentVolumeByDay.map((value, idx) => idx <= nowDayIdx ? value : null), backgroundColor: "rgba(255,215,0,0.70)", borderColor: "rgba(255,215,0,0.95)", borderWidth: 1.2, borderRadius: 6, maxBarThickness: 24 },
              { label: "Weekday baseline", data: activeBaseline, backgroundColor: "rgba(168,85,247,0.34)", borderColor: "rgba(168,85,247,0.95)", borderWidth: 1.2, borderRadius: 6, maxBarThickness: 24 }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  title: (items) => {
                    var _a6;
                    return ((_a6 = items == null ? void 0 : items[0]) == null ? void 0 : _a6.label) || "";
                  },
                  label: (item) => {
                    var _a6;
                    const idx = item.dataIndex;
                    const label = ((_a6 = item.dataset) == null ? void 0 : _a6.label) || "";
                    const value = item.raw;
                    if (!Number.isFinite(value)) return `${label}: \u2014`;
                    if (label === "Current volume") return `Current volume: ${value.toLocaleString(void 0, { maximumFractionDigits: 1 })}`;
                    if (label === "Weekday baseline") return `Weekday baseline: ${value.toLocaleString(void 0, { maximumFractionDigits: 1 })}`;
                    return "";
                  }
                }
              }
            },
            scales: {
              x: { display: true, grid: { display: false } },
              y: { type: "linear", display: false, suggestedMin: baselineRange.min, suggestedMax: baselineRange.max }
            }
          }
        });
        if (driftText) {
          const usedDays = currentRowsByDay.filter((n) => n > 0).length;
          const currentTotal = currentVolumeByDay.reduce((sum2, n) => sum2 + (Number.isFinite(n) ? n : 0), 0);
          const baselineTotal = activeBaseline.reduce((sum2, n, idx) => sum2 + (idx <= nowDayIdx && Number.isFinite(n) ? n : 0), 0);
          driftText.innerHTML = `<span style="color:rgba(255,215,0,0.95);font-weight:600">Current volume</span>: ${currentTotal.toFixed(1)} \u2022 <span style="color:rgba(168,85,247,0.95);font-weight:600">Weekday baseline</span>: ${baselineTotal.toFixed(1)}${usedDays ? ` \u2022 ${usedDays} day(s) used` : ""}`;
        }
        if (driftNote) {
          const combineBaseline = (arrP, arrL) => {
            if (!arrP || !arrL) return null;
            return arrP.reduce((sum2, p, idx) => sum2 + (Number.isFinite(p) || Number.isFinite(arrL[idx]) ? mixCombinedVolume(Number.isFinite(p) ? p : 0, Number.isFinite(arrL[idx]) ? arrL[idx] : 0, letterW) : 0), 0);
          };
          const activeBaselineTotal = combineBaseline(baselines == null ? void 0 : baselines.parcels, baselines == null ? void 0 : baselines.letters);
          const anchorBaselineTotal = combineBaseline(anchor == null ? void 0 : anchor.parcels, anchor == null ? void 0 : anchor.letters);
          const driftPct = Number.isFinite(activeBaselineTotal) && Number.isFinite(anchorBaselineTotal) && anchorBaselineTotal > 0 ? Math.round((activeBaselineTotal - anchorBaselineTotal) / anchorBaselineTotal * 100) : null;
          const driftTextVal = driftPct == null ? "stable" : driftPct >= 0 ? `+${driftPct}%` : `${driftPct}%`;
          const driftColor = driftPct == null ? "var(--muted)" : driftPct >= 0 ? "var(--warn)" : "var(--good)";
          driftNote.innerHTML = `<span style="color:${driftColor};font-weight:600">Stored baseline drift</span>: ${driftTextVal}${driftPct == null ? "" : " vs prior anchor weeks"}`;
        }
      })();
      if (btn) {
        btn.onclick = () => {
          try {
            const body = document.querySelector("#mixCompareDetails");
            if (!body) return;
            const expanded = body.style.display !== "block";
            body.style.display = expanded ? "block" : "none";
            btn.setAttribute("aria-expanded", expanded ? "true" : "false");
          } catch (_) {
          }
        };
      }
    }
    function buildOfficeCompare2(rows) {
      rows = filterRowsForView2(rows || []);
      try {
        const card = document.getElementById("officeCompareCard");
        if (!card) return;
        const overlay = document.getElementById("officeOverlay");
        const summary = document.getElementById("officeSummary");
        const now = DateTime.now().setZone(ZONE);
        const worked = (rows || []).filter((r) => r.status !== "off");
        const todayIso2 = now.toISODate();
        const hasTodayWorkedRow = worked.some((r) => r && r.work_date === todayIso2 && hasMeaningfulWorkedData2(r));
        const startThis = startOfWeekMonday(now);
        const endThis = hasTodayWorkedRow ? now.endOf("day") : now.minus({ days: 1 }).endOf("day");
        const completedDayIdx = hasTodayWorkedRow ? (now.weekday + 6) % 7 : (now.weekday + 6) % 7 - 1;
        const inRange = (r, from, to) => {
          const d = DateTime.fromISO(r.work_date, { zone: ZONE });
          return d >= from && d <= to;
        };
        const baseWeek = getLastNonEmptyWeek2(worked, now, { excludeVacation: true });
        const startLast = baseWeek.start;
        const endLast = baseWeek.end;
        const lastEndSame = completedDayIdx >= 0 ? DateTime.min(endLast, baseWeek.start.plus({ days: completedDayIdx }).endOf("day")) : baseWeek.start.minus({ seconds: 1 });
        const W0 = worked.filter((r) => inRange(r, startThis, endThis));
        const sum = (arr, fn) => arr.reduce((t, x) => t + (fn(x) || 0), 0);
        const offByDow = (arr) => {
          const a = Array.from({ length: 7 }, () => 0);
          arr.forEach((r) => {
            const d = DateTime.fromISO(r.work_date, { zone: ZONE });
            const idx = (d.weekday + 6) % 7;
            a[idx] += normalizeHoursValue(r.office_minutes);
          });
          return a.map((n) => +(Math.round(n * 100) / 100).toFixed(2));
        };
        const thisBy = offByDow(W0);
        const W1 = baseWeek.rows;
        const lastBy = offByDow(W1);
        const dayIdxToday = completedDayIdx;
        const thisMasked = thisBy.map((v, i) => i <= dayIdxToday ? v : null);
        const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
        const off0 = sum(W0, (r) => normalizeHoursValue(r.office_minutes));
        const off1same = sum(W1.filter((r) => inRange(r, startLast, lastEndSame)), (r) => normalizeHoursValue(r.office_minutes));
        const dPct = off1same > 0 ? Math.round((off0 - off1same) / off1same * 100) : null;
        if (summary) summary.textContent = `Office (so far): ${off0.toFixed(2)}h vs ${off1same.toFixed(2)}h (${dPct == null ? "\u2014" : dPct >= 0 ? "\u2191 " + dPct + "%" : "\u2193 " + Math.abs(dPct) + "%"})`;
        card.style.display = "block";
        if (overlay && window.Chart && overlay.getContext) {
          const ctx = overlay.getContext("2d");
          if (overlay._chart) {
            try {
              overlay._chart.destroy();
            } catch (_) {
            }
          }
          const brand = getComputedStyle(document.documentElement).getPropertyValue("--brand").trim() || "#2b7fff";
          const warn = getComputedStyle(document.documentElement).getPropertyValue("--warn").trim() || "#FFD27A";
          const isoForPoint = (datasetIndex, idx) => {
            try {
              if (datasetIndex === 0) return startLast.plus({ days: idx }).toISODate();
              if (datasetIndex === 1) return startThis.plus({ days: idx }).toISODate();
            } catch (_) {
            }
            return null;
          };
          overlay._chart = new Chart(ctx, {
            type: "line",
            data: { labels: days, datasets: [
              { label: "Last week", data: lastBy, borderColor: brand, backgroundColor: "transparent", tension: 0.25, pointRadius: 3, pointHoverRadius: 6, pointHitRadius: 14, borderWidth: 2, spanGaps: true },
              { label: "This week", data: thisMasked, borderColor: warn, backgroundColor: "transparent", tension: 0.25, pointRadius: 3, pointHoverRadius: 6, pointHitRadius: 14, borderWidth: 2, spanGaps: true }
            ] },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              layout: { padding: { top: 12, right: 16, bottom: 10, left: 16 } },
              interaction: { mode: "nearest", intersect: false },
              plugins: { legend: { display: false }, tooltip: {
                callbacks: {
                  title: (items) => {
                    if (!items || !items.length) return "";
                    const item = items[0];
                    const iso = isoForPoint(item.datasetIndex, item.dataIndex);
                    if (iso) {
                      const dt = DateTime.fromISO(iso, { zone: ZONE });
                      return dt.toFormat("ccc \u2022 MMM d, yyyy") + (vacGlyph2 ? vacGlyph2(iso) : "");
                    }
                    const lbl = item.label || "";
                    return lbl + (vacGlyph2 ? vacGlyph2(lbl) : "");
                  },
                  label: (item) => {
                    const i = item.dataIndex;
                    const lw = lastBy[i];
                    const tw = thisBy[i];
                    const hasTw = i <= dayIdxToday && tw != null;
                    return hasTw ? `This: ${tw}h (Last: ${lw}h)` : `Last: ${lw}h`;
                  }
                }
              } },
              scales: { x: { display: true, grid: { display: false } }, y: { display: false } }
            }
          });
        }
      } catch (_) {
      }
    }
    function buildQuickFilter2(rows) {
      rows = filterRowsForView2(rows || []);
      const flags = getFlags();
      const card = document.getElementById("quickFilterCard");
      if (!card) return;
      card.style.display = flags.quickFilter ? "block" : "none";
      if (!flags.quickFilter) return;
      const sel = document.getElementById("qfSelect");
      const stats = document.getElementById("qfStats");
      const spark = document.getElementById("qfSpark");
      const text = document.getElementById("qfText");
      const cbAll = document.getElementById("qfAllMetrics");
      const cbP = document.getElementById("qfShowParcels");
      const cbL = document.getElementById("qfShowLetters");
      const cbH = document.getElementById("qfShowHours");
      const selN = document.getElementById("qfLastN");
      const cbRuler = document.getElementById("qfShowRuler");
      const normBadge = document.getElementById("qfNormBadge");
      if (!stats || !spark || !text) return;
      const dayVal = sel && sel.value || "all";
      const worked = (rows || []).filter((r) => r.status !== "off");
      const filtered = worked.filter((r) => dayVal === "all" ? true : DateTime.fromISO(r.work_date, { zone: ZONE }).weekday % 7 == +dayVal);
      const count = filtered.length;
      const sum = (arr, fn) => arr.reduce((t, x) => t + (fn(x) || 0), 0);
      const avg = (arr, fn) => arr.length ? sum(arr, fn) / arr.length : null;
      const avgH = avg(filtered, (r) => normalizeHoursValue(r.hours));
      const avgP = avg(filtered, (r) => +r.parcels || 0);
      const avgL = avg(filtered, (r) => +r.letters || 0);
      const avgR = avg(filtered, (r) => normalizeHoursValue(r.route_minutes));
      const pill = (label, val, fmt) => `<span class="pill"><small>${label}:</small> <b>${fmt(val)}</b></span>`;
      const nf = (v) => v == null ? "\u2014" : typeof v === "number" ? (Math.round(v * 100) / 100).toString() : String(v);
      stats.innerHTML = [
        pill("Days", count, nf),
        pill("Avg hours", avgH, (v) => v == null ? "\u2014" : (Math.round(v * 100) / 100).toFixed(2)),
        pill("Avg parcels", avgP, (v) => v == null ? "\u2014" : Math.round(v)),
        pill("Avg letters", avgL, (v) => v == null ? "\u2014" : Math.round(v)),
        pill("Avg route h", avgR, (v) => v == null ? "\u2014" : Number(v).toFixed(2))
      ].join("");
      const available = filtered.length;
      const lastCount = selN && +selN.value || +(localStorage.getItem("routeStats.qf.lastN") || 12) || 12;
      if (selN) selN.value = String(lastCount);
      if (selN && selN.options) {
        try {
          Array.from(selN.options).forEach((o) => {
            o.disabled = +o.value > available;
          });
        } catch (_) {
        }
      }
      const lastN = filtered.slice().sort((a, b) => a.work_date < b.work_date ? -1 : 1).slice(-lastCount);
      const labels = lastN.map((r) => DateTime.fromISO(r.work_date, { zone: ZONE }).toFormat("LLL d"));
      try {
        if (cbRuler && typeof buildQuickFilter2._rulerInit === "undefined") {
          const pref = localStorage.getItem("routeStats.qf.ruler");
          if (pref != null) cbRuler.checked = pref === "1";
          buildQuickFilter2._rulerInit = true;
        }
      } catch (_) {
      }
      const availableMetrics = filtered.reduce((map, r) => {
        const iso = r.work_date;
        map.set(iso, {
          parcels: +r.parcels || 0,
          letters: +r.letters || 0,
          hours: normalizeHoursValue(r.hours)
        });
        return map;
      }, /* @__PURE__ */ new Map());
      const serP = lastN.map((r) => {
        var _a5, _b;
        return (_b = (_a5 = availableMetrics.get(r.work_date)) == null ? void 0 : _a5.parcels) != null ? _b : null;
      });
      const serL = lastN.map((r) => {
        var _a5, _b;
        return (_b = (_a5 = availableMetrics.get(r.work_date)) == null ? void 0 : _a5.letters) != null ? _b : null;
      });
      const serH = lastN.map((r) => {
        var _a5, _b;
        return (_b = (_a5 = availableMetrics.get(r.work_date)) == null ? void 0 : _a5.hours) != null ? _b : null;
      });
      const showP = !!(cbP ? cbP.checked : true);
      const showL = !!(cbL ? cbL.checked : true);
      const showH = !!(cbH ? cbH.checked : true);
      const brand = getComputedStyle(document.documentElement).getPropertyValue("--brand").trim() || "#2b7fff";
      const warn = getComputedStyle(document.documentElement).getPropertyValue("--warn").trim() || "#FFD27A";
      const good = getComputedStyle(document.documentElement).getPropertyValue("--good").trim() || "#2E7D32";
      const needNormalize = [showP, showL, showH].filter(Boolean).length > 1;
      const norm = (arr) => {
        const vals = arr || [];
        let min = Infinity, max = -Infinity;
        for (const v of vals) {
          if (v == null) continue;
          if (v < min) min = v;
          if (v > max) max = v;
        }
        if (!isFinite(min) || !isFinite(max)) return vals.map((_) => null);
        if (max === min) return vals.map((_) => 50);
        return vals.map((v) => v == null ? null : Math.round((v - min) / (max - min) * 100));
      };
      const datasetConfigs = [];
      if (showP) datasetConfigs.push({ label: "Parcels", color: brand, raw: serP, display: needNormalize ? norm(serP) : serP });
      if (showL) datasetConfigs.push({ label: "Letters", color: warn, raw: serL, display: needNormalize ? norm(serL) : serL });
      if (showH) datasetConfigs.push({ label: "Hours", color: good, raw: serH, display: needNormalize ? norm(serH) : serH });
      const separatedQuick = datasetConfigs.length ? createSeparatedSeries(
        datasetConfigs.map((cfg) => cfg.display),
        datasetConfigs.map((cfg) => cfg.raw),
        labels,
        { separationPct: 0.12, minSeparation: 6 }
      ) : [];
      const chartDatasets = datasetConfigs.map((cfg, idx) => {
        const separated = separatedQuick[idx] || { data: [], offset: 0 };
        return {
          label: cfg.label,
          data: separated.data,
          borderColor: cfg.color,
          backgroundColor: "transparent",
          tension: 0.25,
          pointRadius: 2,
          borderWidth: 2,
          spanGaps: true,
          fill: false,
          parsing: { yAxisKey: "y" }
        };
      });
      const summary = [];
      const fmtNum = (n) => (Math.round(n * 10) / 10).toFixed(1);
      if (showP) summary.push(`P: ${serP.slice(-labels.length).map(fmtNum).join(", ")}`);
      if (showL) summary.push(`L: ${serL.slice(-labels.length).map(fmtNum).join(", ")}`);
      if (showH) summary.push(`H: ${serH.slice(-labels.length).map(fmtNum).join(", ")}`);
      const showing = labels.length;
      const note = needNormalize ? " (normalized)" : "";
      if (normBadge) normBadge.style.display = needNormalize ? "inline-flex" : "none";
      const coverage = `Showing ${showing} of ${lastCount} requested${available ? `, available ${available}` : ""}`;
      text.textContent = chartDatasets.length ? `${summary.join(" \u2022 ")} \u2014 ${coverage}${note}` : "\u2014";
      const daysBadge = document.getElementById("qfDaysBadge");
      if (daysBadge) {
        daysBadge.style.display = "inline-flex";
        daysBadge.innerHTML = `<small>Days</small> <b>${count}</b>`;
      }
      if (window.Chart && spark.getContext) {
        try {
          const ctx = spark.getContext("2d");
          if (spark._chart) {
            try {
              spark._chart.destroy();
            } catch (_) {
            }
          }
          try {
            spark.height = 64;
          } catch (_) {
          }
          const wantRuler = (cbRuler ? !!cbRuler.checked : false) && needNormalize;
          const yVals = [];
          chartDatasets.forEach((ds) => {
            (ds.data || []).forEach((pt) => {
              const val = pt && typeof pt.y === "number" ? pt.y : null;
              if (Number.isFinite(val)) yVals.push(val);
            });
          });
          const yMin = yVals.length ? Math.min(...yVals) : 0;
          const yMax = yVals.length ? Math.max(...yVals) : 0;
          const yPad = yVals.length ? Math.max((yMax - yMin) * 0.1, 6) : 10;
          spark._chart = new Chart(ctx, {
            type: "line",
            data: { labels, datasets: chartDatasets },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              layout: { padding: { top: 8, right: 6, bottom: 6, left: 6 } },
              interaction: { mode: "nearest", intersect: false },
              plugins: { legend: { display: false }, tooltip: { enabled: true, callbacks: { label: (ctx2) => {
                var _a5, _b;
                const label = ((_a5 = ctx2.dataset) == null ? void 0 : _a5.label) || "";
                const actual = (_b = ctx2.raw) == null ? void 0 : _b.actual;
                if (!Number.isFinite(+actual)) return `${label}: \u2014`;
                if (label === "Hours") return `${label}: ${(+actual).toFixed(2)}h`;
                return `${label}: ${Math.round(+actual)}`;
              } } } },
              scales: {
                x: { display: false, grid: { display: false } },
                y: {
                  display: wantRuler,
                  ticks: { display: false, stepSize: 50 },
                  grid: { display: wantRuler, color: "rgba(255,255,255,0.08)" },
                  suggestedMin: needNormalize ? 0 : yMin - yPad,
                  suggestedMax: needNormalize ? 100 : yMax + yPad
                }
              }
            }
          });
        } catch (_) {
        }
      }
      const handler = () => buildQuickFilter2(rows);
      sel == null ? void 0 : sel.removeEventListener("change", buildQuickFilter2._handlerSel || (() => {
      }));
      cbP == null ? void 0 : cbP.removeEventListener("change", buildQuickFilter2._handlerP || (() => {
      }));
      cbL == null ? void 0 : cbL.removeEventListener("change", buildQuickFilter2._handlerL || (() => {
      }));
      cbH == null ? void 0 : cbH.removeEventListener("change", buildQuickFilter2._handlerH || (() => {
      }));
      selN == null ? void 0 : selN.removeEventListener("change", buildQuickFilter2._handlerN || (() => {
      }));
      cbAll == null ? void 0 : cbAll.removeEventListener("change", buildQuickFilter2._handlerAll || (() => {
      }));
      cbRuler == null ? void 0 : cbRuler.removeEventListener("change", buildQuickFilter2._handlerRuler || (() => {
      }));
      buildQuickFilter2._handlerSel = () => {
        handler();
      };
      buildQuickFilter2._handlerP = handler;
      buildQuickFilter2._handlerL = handler;
      buildQuickFilter2._handlerH = handler;
      buildQuickFilter2._handlerN = (e) => {
        try {
          localStorage.setItem("routeStats.qf.lastN", String(e.target.value));
        } catch (_) {
        }
        handler();
      };
      buildQuickFilter2._handlerAll = () => {
        const on = !!(cbAll == null ? void 0 : cbAll.checked);
        if (cbP) cbP.checked = on;
        if (cbL) cbL.checked = on;
        if (cbH) cbH.checked = on;
        handler();
      };
      buildQuickFilter2._handlerRuler = (e) => {
        try {
          localStorage.setItem("routeStats.qf.ruler", e.target.checked ? "1" : "0");
        } catch (_) {
        }
        handler();
      };
      sel == null ? void 0 : sel.addEventListener("change", buildQuickFilter2._handlerSel);
      cbP == null ? void 0 : cbP.addEventListener("change", handler);
      cbL == null ? void 0 : cbL.addEventListener("change", handler);
      cbH == null ? void 0 : cbH.addEventListener("change", handler);
      selN == null ? void 0 : selN.addEventListener("change", buildQuickFilter2._handlerN);
      cbAll == null ? void 0 : cbAll.addEventListener("change", buildQuickFilter2._handlerAll);
      cbRuler == null ? void 0 : cbRuler.addEventListener("change", buildQuickFilter2._handlerRuler);
    }
    return {
      buildCharts: buildCharts2,
      buildMonthlyGlance: buildMonthlyGlance2,
      buildMixViz: buildMixViz2,
      buildOfficeCompare: buildOfficeCompare2,
      buildQuickFilter: buildQuickFilter2
    };
  }

  // src/features/summaries.js
  function preDepartureOfficeHours(row) {
    var _a5;
    const clockHours = diffHours(row.work_date, row.start_time || row.office_start, row.depart_time);
    if (Number.isFinite(clockHours)) return clockHours;
    return normalizeHoursValue((_a5 = row.office_minutes) != null ? _a5 : row.officeMinutes);
  }
  function formatOfficeDuration(hours) {
    const minutes = Math.round(hours * 60);
    return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  }
  function createSummariesFeature({
    getFlags,
    filterRowsForView: filterRowsForView2,
    routeAdjustedHours: routeAdjustedHours2,
    computeLetterWeight: computeLetterWeight2,
    getCurrentLetterWeight,
    colorForDelta: colorForDelta2,
    buildPredictionRecord: buildPredictionRecord2,
    getResidualModel: getResidualModel2,
    combinedVolume: combinedVolume2,
    loadDismissedResiduals: loadDismissedResiduals2,
    revealMilestoneBadge: revealMilestoneBadge2
  }) {
    if (typeof getFlags !== "function") throw new Error("createSummariesFeature: getFlags is required");
    if (typeof filterRowsForView2 !== "function") throw new Error("createSummariesFeature: filterRowsForView is required");
    if (typeof routeAdjustedHours2 !== "function") throw new Error("createSummariesFeature: routeAdjustedHours is required");
    if (typeof computeLetterWeight2 !== "function") throw new Error("createSummariesFeature: computeLetterWeight is required");
    if (typeof getCurrentLetterWeight !== "function") throw new Error("createSummariesFeature: getCurrentLetterWeight is required");
    if (typeof colorForDelta2 !== "function") throw new Error("createSummariesFeature: colorForDelta is required");
    if (typeof buildPredictionRecord2 !== "function") throw new Error("createSummariesFeature: buildPredictionRecord is required");
    if (typeof getResidualModel2 !== "function") throw new Error("createSummariesFeature: getResidualModel is required");
    if (typeof combinedVolume2 !== "function") throw new Error("createSummariesFeature: combinedVolume is required");
    if (typeof loadDismissedResiduals2 !== "function") throw new Error("createSummariesFeature: loadDismissedResiduals is required");
    if (typeof revealMilestoneBadge2 !== "function") throw new Error("createSummariesFeature: revealMilestoneBadge is required");
    function hasMeaningfulWorkedData2(row) {
      if (!row || row.status === "off") return false;
      if (normalizeHoursValue(row.hours) > 0) return true;
      if (normalizeHoursValue(row.office_minutes) > 0) return true;
      if (routeAdjustedHours2(row) > 0) return true;
      if ((+row.parcels || 0) > 0) return true;
      if ((+row.letters || 0) > 0) return true;
      return false;
    }
    function nthWeekdayOfMonth(year, month, weekday, ordinal) {
      let dt = DateTime.fromObject({ year, month, day: 1 }, { zone: ZONE });
      while (dt.weekday % 7 !== weekday) dt = dt.plus({ days: 1 });
      return dt.plus({ weeks: ordinal - 1 }).startOf("day");
    }
    function lastWeekdayOfMonth(year, month, weekday) {
      let dt = DateTime.fromObject({ year, month, day: 1 }, { zone: ZONE }).endOf("month").startOf("day");
      while (dt.weekday % 7 !== weekday) dt = dt.minus({ days: 1 });
      return dt;
    }
    function observedDate(dt) {
      if (!(dt == null ? void 0 : dt.isValid)) return dt;
      if (dt.weekday === 6) return dt.minus({ days: 1 }).startOf("day");
      if (dt.weekday === 7) return dt.plus({ days: 1 }).startOf("day");
      return dt.startOf("day");
    }
    function buildUspsHolidaySchedule(year) {
      const fixedHoliday = (month, day, label) => ({
        label,
        actual: DateTime.fromObject({ year, month, day }, { zone: ZONE }).startOf("day")
      });
      const dynamic = [
        { label: "New Year's Day", actual: DateTime.fromObject({ year, month: 1, day: 1 }, { zone: ZONE }).startOf("day") },
        { label: "Martin Luther King Jr. Day", actual: nthWeekdayOfMonth(year, 1, 1, 3) },
        { label: "Presidents Day", actual: nthWeekdayOfMonth(year, 2, 1, 3) },
        { label: "Memorial Day", actual: lastWeekdayOfMonth(year, 5, 1) },
        { label: "Juneteenth", actual: DateTime.fromObject({ year, month: 6, day: 19 }, { zone: ZONE }).startOf("day") },
        { label: "Independence Day", actual: DateTime.fromObject({ year, month: 7, day: 4 }, { zone: ZONE }).startOf("day") },
        { label: "Labor Day", actual: nthWeekdayOfMonth(year, 9, 1, 1) },
        { label: "Columbus Day", actual: nthWeekdayOfMonth(year, 10, 1, 2) },
        { label: "Veterans Day", actual: DateTime.fromObject({ year, month: 11, day: 11 }, { zone: ZONE }).startOf("day") },
        { label: "Thanksgiving", actual: nthWeekdayOfMonth(year, 11, 4, 4) },
        { label: "Christmas Day", actual: DateTime.fromObject({ year, month: 12, day: 25 }, { zone: ZONE }).startOf("day") }
      ];
      return dynamic.map((item) => ({
        ...item,
        observed: observedDate(item.actual)
      }));
    }
    function firstWorkedDayAfter(rows, iso, limitDays = 7) {
      if (!iso) return null;
      const start2 = DateTime.fromISO(iso, { zone: ZONE }).startOf("day");
      for (let offset = 1; offset <= limitDays; offset += 1) {
        const targetIso = start2.plus({ days: offset }).toISODate();
        const row = (rows || []).find((r) => (r == null ? void 0 : r.work_date) === targetIso && hasMeaningfulWorkedData2(r));
        if (row) return row;
      }
      return null;
    }
    function inferHolidayAlert(scopedRows, now) {
      var _a5;
      const schedule = buildUspsHolidaySchedule(now.year);
      const upcoming = schedule.find((holiday2) => {
        const daysUntil = Math.round(holiday2.observed.diff(now.startOf("day"), "days").days);
        return daysUntil >= 0 && daysUntil <= 7;
      });
      if (!upcoming) return null;
      const previousYearMatch = buildUspsHolidaySchedule(now.year - 1).find((h) => h.label === upcoming.label) || null;
      if (!previousYearMatch) return null;
      const priorPostHolidayRow = firstWorkedDayAfter(scopedRows, previousYearMatch.observed.toISODate(), 7);
      if (!priorPostHolidayRow) return null;
      const noteParts = [];
      const reasonMatch = String(priorPostHolidayRow.weather_json || "").match(/Reason:\s*([^·]+)/i);
      const noteText = (priorPostHolidayRow.notes || "").trim();
      if (reasonMatch == null ? void 0 : reasonMatch[1]) noteParts.push(reasonMatch[1].trim());
      if (noteText) noteParts.push(noteText);
      return {
        label: upcoming.label,
        observedIso: upcoming.observed.toISODate(),
        targetWorkdayIso: ((_a5 = firstWorkedDayAfter(scopedRows, upcoming.observed.toISODate(), 7)) == null ? void 0 : _a5.work_date) || upcoming.observed.plus({ days: 1 }).toISODate(),
        priorRow: priorPostHolidayRow,
        daysUntil: Math.round(upcoming.observed.diff(now.startOf("day"), "days").days),
        note: noteParts.join(" \xB7 ")
      };
    }
    function getActiveWorkdayContext(rows, now = DateTime.now().setZone(ZONE)) {
      const worked = (rows || []).filter((r) => r && r.status !== "off");
      const todayIso2 = now.toISODate();
      const hasTodayWorkedRow = worked.some((r) => r.work_date === todayIso2 && hasMeaningfulWorkedData2(r));
      const activeDay = hasTodayWorkedRow ? now : now.minus({ days: 1 });
      return {
        worked,
        todayIso: todayIso2,
        hasTodayWorkedRow,
        activeDay,
        activeEnd: activeDay.endOf("day")
      };
    }
    function getLetterWeightForSummary2(rows) {
      return getCurrentLetterWeight();
    }
    function getWeekComparisonContext(rows, now = DateTime.now().setZone(ZONE)) {
      const { worked, activeDay, activeEnd } = getActiveWorkdayContext(rows, now);
      const inRange = (r, from, to) => {
        const d = DateTime.fromISO(r.work_date, { zone: ZONE });
        return d >= from && d <= to;
      };
      const uniqueWorkedDays = (weekRows) => new Set((weekRows || []).map((r) => r.work_date)).size;
      const startThis = startOfWeekMonday(activeDay);
      const endThis = activeEnd;
      const startLast = startOfWeekMonday(activeDay.minus({ weeks: 1 }));
      const lastEndSame = startLast.plus({ days: activeDay.weekday - 1 }).endOf("day");
      const lastFullWeekEnd = startLast.plus({ days: 6 }).endOf("day");
      const thisWeek = worked.filter((r) => inRange(r, startThis, endThis));
      const priorSameRangeWeek = worked.filter((r) => inRange(r, startLast, lastEndSame));
      const priorFullWeek = worked.filter((r) => inRange(r, startLast, lastFullWeekEnd));
      const priorWorkedDays = uniqueWorkedDays(priorFullWeek);
      let referenceLabel = "vs last week same range";
      let usedFallbackReference = false;
      let referenceSameRangeRows = priorSameRangeWeek;
      if (priorWorkedDays < 4) {
        for (let weeksBack = 2; weeksBack <= 12; weeksBack += 1) {
          const candidateStart = startOfWeekMonday(now.minus({ weeks: weeksBack }));
          const candidateEnd = candidateStart.plus({ days: 6 }).endOf("day");
          const candidateFullWeek = worked.filter((r) => inRange(r, candidateStart, candidateEnd));
          if (uniqueWorkedDays(candidateFullWeek) >= 4) {
            referenceLabel = "vs most recent full worked week";
            usedFallbackReference = true;
            referenceSameRangeRows = worked.filter(
              (r) => inRange(r, candidateStart, candidateStart.plus({ days: activeDay.weekday - 1 }).endOf("day"))
            );
            break;
          }
        }
      }
      return {
        worked,
        activeDay,
        activeEnd,
        thisWeek,
        referenceSameRangeRows,
        referenceLabel,
        usedFallbackReference,
        referenceNote: usedFallbackReference ? "Last week was a partial reference." : ""
      };
    }
    function getCalendarWeekComparisonContext(rows, now = DateTime.now().setZone(ZONE)) {
      const { worked, activeDay, hasTodayWorkedRow } = getActiveWorkdayContext(rows, now);
      const inRange = (r, from, to) => {
        const d = DateTime.fromISO(r.work_date, { zone: ZONE });
        return d >= from && d <= to;
      };
      const uniqueWorkedDays = (weekRows) => new Set((weekRows || []).map((r) => r.work_date)).size;
      const weekStart = startOfWeekMonday(now);
      const completedDayIndex = hasTodayWorkedRow ? now.weekday : now.weekday - 1;
      const weekEnd = hasTodayWorkedRow ? now.endOf("day") : now.minus({ days: 1 }).endOf("day");
      const startLast = startOfWeekMonday(now.minus({ weeks: 1 }));
      const lastEndSame = completedDayIndex > 0 ? startLast.plus({ days: completedDayIndex - 1 }).endOf("day") : startLast.minus({ seconds: 1 });
      const lastFullWeekEnd = startLast.plus({ days: 6 }).endOf("day");
      const thisWeek = worked.filter((r) => inRange(r, weekStart, weekEnd));
      const priorSameRangeWeek = completedDayIndex > 0 ? worked.filter((r) => inRange(r, startLast, lastEndSame)) : [];
      const priorFullWeek = worked.filter((r) => inRange(r, startLast, lastFullWeekEnd));
      const priorWorkedDays = uniqueWorkedDays(priorFullWeek);
      let referenceLabel = "vs last week same range";
      let usedFallbackReference = false;
      let referenceSameRangeRows = priorSameRangeWeek;
      if (completedDayIndex > 0 && priorWorkedDays < 4) {
        for (let weeksBack = 2; weeksBack <= 12; weeksBack += 1) {
          const candidateStart = startOfWeekMonday(now.minus({ weeks: weeksBack }));
          const candidateEnd = candidateStart.plus({ days: 6 }).endOf("day");
          const candidateFullWeek = worked.filter((r) => inRange(r, candidateStart, candidateEnd));
          if (uniqueWorkedDays(candidateFullWeek) >= 4) {
            referenceLabel = "vs most recent full worked week";
            usedFallbackReference = true;
            referenceSameRangeRows = worked.filter(
              (r) => inRange(r, candidateStart, candidateStart.plus({ days: completedDayIndex - 1 }).endOf("day"))
            );
            break;
          }
        }
      }
      return {
        worked,
        activeDay,
        hasTodayWorkedRow,
        thisWeek,
        referenceSameRangeRows,
        referenceLabel,
        usedFallbackReference,
        referenceNote: usedFallbackReference ? "Last week was a partial reference." : ""
      };
    }
    function buildInsightStrip2(rows) {
      var _a5, _b, _c;
      const card = document.getElementById("insightStripCard");
      const el = document.getElementById("insightStrip");
      if (!card || !el) return;
      try {
        const flags = getFlags();
        const activePortal = (() => {
          try {
            return localStorage.getItem("routeStats.portal.active") || "home";
          } catch (_) {
            return "home";
          }
        })();
        const forceInsightStrip = activePortal === "today";
        if (!(flags == null ? void 0 : flags.insightStrip) && !forceInsightStrip) {
          card.style.display = "none";
          return;
        }
        const scoped = filterRowsForView2(rows || []);
        const now = DateTime.now().setZone(ZONE);
        const { worked, todayIso: todayIso2, activeDay, activeEnd } = getActiveWorkdayContext(scoped, now);
        const prediction = buildPredictionRecord2(worked, { now });
        const todayRow = (prediction == null ? void 0 : prediction.row) || null;
        const model = getResidualModel2(worked);
        const hasModel = !!(model && Number.isFinite(model.a) && Number.isFinite(model.bp) && Number.isFinite(model.bl));
        const residualEntry = hasModel ? (model.residuals || []).find((r) => (r == null ? void 0 : r.iso) === todayIso2) || null : null;
        const letterW = getLetterWeightForSummary2(scoped);
        const vols = worked.map((r) => combinedVolume2(+r.parcels || 0, +r.letters || 0, letterW)).filter((v) => Number.isFinite(v) && v > 0);
        const todayVolume = todayRow ? combinedVolume2(+todayRow.parcels || 0, +todayRow.letters || 0, letterW) : null;
        const volumePercentile = (() => {
          if (!(vols.length && Number.isFinite(todayVolume) && todayVolume > 0)) return null;
          const sorted = [...vols].sort((a, b) => a - b);
          let idx = sorted.findIndex((n) => todayVolume <= n);
          if (idx < 0) idx = sorted.length - 1;
          return Math.round((idx + 1) / sorted.length * 100);
        })();
        const volumeScore = volumePercentile == null ? null : Math.max(1, Math.min(10, Math.round(volumePercentile / 100 * 10)));
        const workdayCard = {
          kicker: "Workday forecast",
          headline: ((_a5 = prediction == null ? void 0 : prediction.predicted) == null ? void 0 : _a5.endTime) || "Pending",
          support: ((_b = prediction == null ? void 0 : prediction.predicted) == null ? void 0 : _b.totalHours) != null ? `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][now.weekday % 7]} avg ${prediction.predicted.totalHours.toFixed(2)}h` : "Need more history",
          cue: ((_c = prediction == null ? void 0 : prediction.predicted) == null ? void 0 : _c.totalHours) != null ? `<div style="height:6px;background:rgba(255,255,255,0.06);border-radius:999px;overflow:hidden"><div style="height:100%;width:${Math.max(10, Math.min(100, Math.round(prediction.predicted.totalHours / 10 * 100)))}%;background:linear-gradient(90deg,var(--brand),var(--good))"></div></div>` : `<div class="muted" style="font-size:12px">Expected end uses the workday estimate layer.</div>`
        };
        const routePredHours = residualEntry ? residualEntry.predMin / 60 : todayRow && hasModel && (+todayRow.parcels || 0) + (+todayRow.letters || 0) > 0 ? (model.a + model.bp * (+todayRow.parcels || 0) + model.bl * (+todayRow.letters || 0)) / 60 : null;
        const routeR2 = hasModel ? Math.round(Math.max(0, Math.min(1, model.r2 || 0)) * 100) : null;
        const routeCard = {
          kicker: "Route model",
          headline: Number.isFinite(routePredHours) ? `${routePredHours.toFixed(2)}h` : "Pending",
          support: Number.isFinite(routeR2) ? `Expected Route Time \xB7 R\xB2 ${routeR2}%` : "Expected Route Time pending",
          cue: Number.isFinite(routeR2) ? `<div style="display:flex;align-items:center;gap:8px"><span class="muted" style="font-size:12px">confidence</span><div style="flex:1;height:6px;background:rgba(255,255,255,0.06);border-radius:999px;overflow:hidden"><div style="height:100%;width:${Math.max(0, Math.min(100, routeR2))}%;background:linear-gradient(90deg,var(--warn),var(--good))"></div></div></div>` : `<div class="muted" style="font-size:12px">Add parcels and letters to activate the route model card.</div>`
        };
        let volumeHeadline = "Pending";
        let volumeSupport = "No current-day volume logged yet";
        let volumeCue = `<div class="muted" style="font-size:12px">Volume Driver activates after today\u2019s entry exists.</div>`;
        if (Number.isFinite(todayVolume) && todayVolume > 0) {
          const { fg } = colorForDelta2((volumePercentile || 50) - 50);
          volumeHeadline = `${todayVolume.toFixed(1)} vol`;
          volumeSupport = volumeScore != null ? `${volumeScore}/10 \xB7 ${volumePercentile}th percentile` : "Today volume";
          volumeCue = `<div style="display:flex;align-items:center;gap:8px"><span style="font-size:12px;color:${fg};font-weight:700">${volumeScore != null ? `${volumeScore}/10` : "\u2014"}</span><div style="flex:1;height:8px;background:rgba(255,255,255,0.06);border-radius:999px;overflow:hidden"><div style="height:100%;width:${Math.max(0, Math.min(100, volumePercentile || 0))}%;background:linear-gradient(90deg,var(--good),var(--brand))"></div></div></div>`;
        }
        const volumeCard = {
          kicker: "Volume level",
          headline: volumeHeadline,
          support: volumeSupport,
          cue: volumeCue
        };
        const postHolidayAlert = inferHolidayAlert(scoped, now);
        const postHolidayCard = postHolidayAlert ? {
          kicker: "Post Holiday Alert",
          headline: postHolidayAlert.label,
          support: `Prior catch-up: ${postHolidayAlert.priorRow.work_date}`,
          topAligned: true,
          cue: `
              <div style="display:grid;gap:4px;font-size:12px">
                <div class="muted">Parcels <strong style="color:var(--text)">${Math.round(+postHolidayAlert.priorRow.parcels || 0)}</strong></div>
                <div class="muted">Letters <strong style="color:var(--text)">${Math.round(+postHolidayAlert.priorRow.letters || 0)}</strong></div>
                <div class="muted">Office <strong style="color:var(--text)">${normalizeHoursValue(postHolidayAlert.priorRow.office_minutes).toFixed(1)}h</strong></div>
                <div class="muted">Total <strong style="color:var(--text)">${normalizeHoursValue(postHolidayAlert.priorRow.hours).toFixed(1)}h</strong></div>
                <div class="muted" style="margin-top:4px">
                  ${postHolidayAlert.note || "What to expect based on the same post-holiday day last year."}
                </div>
              </div>`
        } : null;
        const dismissedSet = new Set((loadDismissedResiduals2() || []).map((item) => item == null ? void 0 : item.iso).filter(Boolean));
        const unresolvedResidual = residualEntry && !dismissedSet.has(todayIso2) && Math.abs(Number(residualEntry.residMin) || 0) > 15 ? Math.round(residualEntry.residMin) : null;
        const latestUnrevealedBadge = (() => {
          const badges = (getStored("routeStats.badges", []) || []).filter((badge) => badge && badge.id && badge.unlockedAt).sort((a, b) => String(b.unlockedAt).localeCompare(String(a.unlockedAt)));
          const revealedBadgeKeys = new Set(ensureBadgeRevealSeeded(badges));
          return badges.find((badge) => !revealedBadgeKeys.has(buildBadgeStorageKey(badge))) || null;
        })();
        const sameDow = worked.filter((r) => r.work_date !== todayIso2 && dowIndex(r.work_date) === now.weekday % 7);
        const average = (arr, fn) => {
          const values = arr.map(fn).filter((val) => Number.isFinite(val) && val > 0);
          return values.length ? values.reduce((sum2, val) => sum2 + val, 0) / values.length : null;
        };
        const officeTodayH = todayRow ? normalizeHoursValue(todayRow.office_minutes) : null;
        const officeAvgH = average(sameDow, (r) => normalizeHoursValue(r.office_minutes));
        const officeDeltaH = officeTodayH != null && officeAvgH != null ? officeTodayH - officeAvgH : null;
        const officeDeltaPct = officeDeltaH != null && officeAvgH && officeAvgH > 0 ? Math.round(officeDeltaH / officeAvgH * 100) : null;
        const officeElevated = officeDeltaH != null && officeDeltaPct != null && officeDeltaH >= 0.4 && officeDeltaPct >= 10;
        const { thisWeek, referenceSameRangeRows: lastWeek, referenceLabel, referenceNote } = getCalendarWeekComparisonContext(scoped, now);
        const inRange = (r, from, to) => {
          const d = DateTime.fromISO(r.work_date, { zone: ZONE });
          return d >= from && d <= to;
        };
        const sum = (arr, fn) => arr.reduce((t, x) => t + (fn(x) || 0), 0);
        const recordDefs = [
          { id: "mostParcels", label: "Most parcels ever", type: "max", value: (r) => Number(r == null ? void 0 : r.parcels) || 0, format: (v) => `${Math.round(v).toLocaleString()} parcels` },
          { id: "leastParcels", label: "Least parcels ever", type: "min", value: (r) => Number(r == null ? void 0 : r.parcels) || 0, valid: (v) => Number.isFinite(v) && v >= 0, format: (v) => `${Math.round(v).toLocaleString()} parcels` },
          { id: "mostLetters", label: "Most letters ever", type: "max", value: (r) => Number(r == null ? void 0 : r.letters) || 0, format: (v) => `${Math.round(v).toLocaleString()} letters` },
          { id: "leastLetters", label: "Least letters ever", type: "min", value: (r) => Number(r == null ? void 0 : r.letters) || 0, valid: (v) => Number.isFinite(v) && v >= 0, format: (v) => `${Math.round(v).toLocaleString()} letters` },
          { id: "highestVolume", label: "Heaviest volume ever", type: "max", value: (r) => combinedVolume2(Number(r == null ? void 0 : r.parcels) || 0, Number(r == null ? void 0 : r.letters) || 0, letterW), format: (v) => `${v.toFixed(1)} vol` },
          { id: "lowestVolume", label: "Lightest volume ever", type: "min", value: (r) => combinedVolume2(Number(r == null ? void 0 : r.parcels) || 0, Number(r == null ? void 0 : r.letters) || 0, letterW), valid: (v) => Number.isFinite(v) && v >= 0, format: (v) => `${v.toFixed(1)} vol` },
          { id: "quickestRoute", label: "Quickest route time", type: "min", value: (r) => routeAdjustedHours2(r), valid: (v) => Number.isFinite(v) && v > 0, format: (v) => `${v.toFixed(2)}h` }
        ];
        const activeRow = todayRow;
        const newRecord = (() => {
          if (!activeRow) return null;
          for (const def of recordDefs) {
            const todayValue = def.value(activeRow);
            const isValidToday = typeof def.valid === "function" ? def.valid(todayValue) : Number.isFinite(todayValue);
            if (!isValidToday) continue;
            const history = worked.filter((r) => r.work_date !== todayIso2);
            let best = null;
            for (const row of history) {
              const value = def.value(row);
              const isValid = typeof def.valid === "function" ? def.valid(value) : Number.isFinite(value);
              if (!isValid) continue;
              if (best == null) {
                best = value;
                continue;
              }
              if (def.type === "min") best = Math.min(best, value);
              else best = Math.max(best, value);
            }
            if (best == null) continue;
            const isRecord = def.type === "min" ? todayValue < best : todayValue > best;
            if (!isRecord) continue;
            const delta = def.type === "min" ? best - todayValue : todayValue - best;
            return {
              id: def.id,
              label: def.label,
              headline: def.format(todayValue),
              support: best != null ? `Previous best ${def.format(best)}` : "New record",
              delta
            };
          }
          return null;
        })();
        const totalThisWeek = sum(thisWeek, (r) => normalizeHoursValue(r.hours));
        const totalLastWeek = sum(lastWeek, (r) => normalizeHoursValue(r.hours));
        const weekDeltaPct = totalLastWeek > 0 ? Math.round((totalThisWeek - totalLastWeek) / totalLastWeek * 100) : null;
        const weekHeavy = weekDeltaPct != null && Math.abs(weekDeltaPct) >= 10;
        let rotatingCard;
        if (latestUnrevealedBadge) {
          rotatingCard = {
            kicker: "New unlock!",
            headline: "Milestone reached",
            support: "Click to reveal",
            action: "reveal-badge",
            actionMeta: buildBadgeStorageKey(latestUnrevealedBadge),
            cue: `<div style="display:flex;align-items:center;gap:8px"><span style="font-size:12px;color:var(--good);font-weight:700">new reward</span><div style="flex:1;height:8px;background:rgba(255,255,255,0.06);border-radius:999px;overflow:hidden"><div style="height:100%;width:100%;background:linear-gradient(90deg,var(--warn),var(--good))"></div></div></div>`
          };
        } else if (newRecord) {
          rotatingCard = {
            kicker: "New record",
            headline: newRecord.headline,
            support: newRecord.label,
            cue: `<div style="display:flex;align-items:center;gap:8px"><span style="font-size:12px;color:var(--warn);font-weight:700">${newRecord.support}</span><div style="flex:1;height:8px;background:rgba(255,255,255,0.06);border-radius:999px;overflow:hidden"><div style="height:100%;width:100%;background:linear-gradient(90deg,var(--brand),var(--warn))"></div></div></div>`
          };
        } else if (unresolvedResidual != null) {
          const isOver = unresolvedResidual > 0;
          rotatingCard = {
            kicker: "Action needed",
            headline: `${isOver ? "+" : ""}${unresolvedResidual}m`,
            support: "Route residual needs review",
            cue: `<div style="display:flex;align-items:center;gap:8px"><span style="font-size:12px;color:var(${isOver ? "--bad" : "--good"});font-weight:700">${isOver ? "Longer than predicted" : "Faster than predicted"}</span><div style="flex:1;height:8px;background:rgba(255,255,255,0.06);border-radius:999px;overflow:hidden"><div style="height:100%;width:${Math.max(15, Math.min(100, Math.abs(unresolvedResidual)))}%;background:linear-gradient(90deg,var(--warn),var(--bad))"></div></div></div>`
          };
        } else if (officeElevated) {
          rotatingCard = {
            kicker: "Office time elevated",
            headline: `+${officeDeltaH.toFixed(1)}h`,
            support: `+${officeDeltaPct}% vs same weekday`,
            cue: `<div style="display:flex;align-items:center;gap:8px"><span class="muted" style="font-size:12px">office</span><div style="flex:1;height:8px;background:rgba(255,255,255,0.06);border-radius:999px;overflow:hidden"><div style="height:100%;width:${Math.max(15, Math.min(100, officeDeltaPct))}%;background:linear-gradient(90deg,var(--warn),var(--brand))"></div></div></div>`
          };
        } else if (weekHeavy) {
          const weekIsHeavy = weekDeltaPct > 0;
          rotatingCard = {
            kicker: `Week running ${weekIsHeavy ? "heavy" : "light"}`,
            headline: `${weekIsHeavy ? "+" : ""}${weekDeltaPct}%`,
            support: referenceNote ? `${referenceLabel} \xB7 ${referenceNote}` : referenceLabel,
            cue: `<div style="display:flex;align-items:center;gap:8px"><span style="font-size:12px;color:${weekIsHeavy ? "var(--warn)" : "var(--good)"};font-weight:700">${weekIsHeavy ? "Above recent pace" : "Below recent pace"}</span><div style="flex:1;height:8px;background:rgba(255,255,255,0.06);border-radius:999px;overflow:hidden"><div style="height:100%;width:${Math.max(15, Math.min(100, Math.abs(weekDeltaPct)))}%;background:linear-gradient(90deg,${weekIsHeavy ? "var(--warn),var(--bad)" : "var(--good),var(--brand)"})"></div></div></div>`
          };
        } else {
          rotatingCard = {
            kicker: "Day status",
            headline: "Near normal",
            support: "No major exceptions detected",
            cue: `<div class="muted" style="font-size:12px">Stable day. Forecast, route model, and weekly load are all within normal bounds.</div>`
          };
        }
        const aggregateMetrics = (rowsSet) => {
          const valid = (rowsSet || []).filter((r) => r && r.status !== "off");
          if (!valid.length) return null;
          const totalHours = sum(valid, (r) => normalizeHoursValue(r.hours));
          const routeHours = sum(valid, (r) => routeAdjustedHours2(r));
          const officeHours = sum(valid, preDepartureOfficeHours);
          const parcels2 = sum(valid, (r) => +r.parcels || 0);
          const letters2 = sum(valid, (r) => +r.letters || 0);
          const volume = combinedVolume2(parcels2, letters2, letterW);
          return { totalHours, routeHours, officeHours, volume };
        };
        const metricDiff = (current, previous) => {
          if (!(current && previous)) return { text: "Need more history", bars: `<div class="muted" style="font-size:12px">No matching last-year history yet.</div>`, top: null };
          const defs = [
            { key: "totalHours", label: "total hours", fmt: (v) => `${v.toFixed(1)}h` },
            { key: "routeHours", label: "route", fmt: (v) => `${v.toFixed(1)}h` },
            { key: "officeHours", label: "office", fmt: formatOfficeDuration },
            { key: "volume", label: "volume", fmt: (v) => `${v.toFixed(1)} vol` }
          ];
          const ranked = defs.map((def) => {
            const a = current[def.key];
            const b = previous[def.key];
            const pct = Number.isFinite(a) && Number.isFinite(b) && b > 0 ? Math.round((a - b) / b * 100) : null;
            return { ...def, current: a, previous: b, pct, score: Math.abs(pct != null ? pct : 0) };
          }).sort((a, b) => b.score - a.score);
          const top = ranked[0];
          if (!top || top.pct == null) return { text: "Need more history", bars: `<div class="muted" style="font-size:12px">No matching last-year history yet.</div>`, top: null };
          const relation = top.pct > 0 ? "heavier" : top.pct < 0 ? "lighter" : "similar";
          const maxVal = Math.max(top.current || 0, top.previous || 0, 1);
          const currentW = Math.max(8, Math.round((top.current || 0) / maxVal * 100));
          const previousW = Math.max(8, Math.round((top.previous || 0) / maxVal * 100));
          return {
            text: `${relation} on ${top.label} (${top.pct >= 0 ? "+" : ""}${top.pct}%)`,
            top,
            bars: `
            <div style="display:grid;gap:6px">
              <div style="display:grid;grid-template-columns:44px 1fr auto;gap:8px;align-items:center">
                <span class="muted" style="font-size:12px">Now</span>
                <div style="height:8px;background:rgba(255,255,255,0.06);border-radius:999px;overflow:hidden"><div style="height:100%;width:${currentW}%;background:linear-gradient(90deg,var(--brand),var(--good))"></div></div>
                <span style="font-size:12px">${top.fmt(top.current)}</span>
              </div>
              <div style="display:grid;grid-template-columns:44px 1fr auto;gap:8px;align-items:center">
                <span class="muted" style="font-size:12px">2025</span>
                <div style="height:8px;background:rgba(255,255,255,0.06);border-radius:999px;overflow:hidden"><div style="height:100%;width:${previousW}%;background:linear-gradient(90deg,rgba(255,255,255,0.25),rgba(255,255,255,0.5))"></div></div>
                <span style="font-size:12px">${top.fmt(top.previous)}</span>
              </div>
            </div>`
          };
        };
        const lyAnchor = now.minus({ years: 1 });
        const startThisYearWeek = startOfWeekMonday(now);
        const startLastYearWeek = startOfWeekMonday(lyAnchor);
        const endLastYearSame = startLastYearWeek.plus({ days: now.weekday - 1 }).endOf("day");
        const sameWeekLastYearRows = worked.filter((r) => inRange(r, startLastYearWeek, endLastYearSame));
        const lastYearSameWeekdayRow = sameWeekLastYearRows.find((r) => dowIndex(r.work_date) === now.weekday % 7) || null;
        const currentTodayMetrics = todayRow ? aggregateMetrics([todayRow]) : null;
        const lastYearTodayMetrics = lastYearSameWeekdayRow ? aggregateMetrics([lastYearSameWeekdayRow]) : null;
        const lastYearWeekRows = worked.filter((r) => inRange(r, startLastYearWeek, endLastYearSame));
        const currentWeekMetrics = aggregateMetrics(thisWeek);
        const lastYearWeekMetrics = aggregateMetrics(lastYearWeekRows);
        const todayEcho = metricDiff(currentTodayMetrics, lastYearTodayMetrics);
        const weekEcho = metricDiff(currentWeekMetrics, lastYearWeekMetrics);
        const isStrongHistoricalCallback = (echo) => {
          const top = echo == null ? void 0 : echo.top;
          if (!top || top.pct == null) return false;
          if (Math.abs(top.pct) >= 15) return true;
          const hourKeys = /* @__PURE__ */ new Set(["totalHours", "routeHours", "officeHours"]);
          if (hourKeys.has(top.key) && Number.isFinite(top.current) && Number.isFinite(top.previous)) {
            return Math.abs(top.current - top.previous) >= 0.5;
          }
          return false;
        };
        const historicalTrigger = isStrongHistoricalCallback(todayEcho) ? { scope: "Today", echo: todayEcho } : isStrongHistoricalCallback(weekEcho) ? { scope: "Week", echo: weekEcho } : null;
        const lastYearEchoCard = {
          kicker: "Last Year Echo",
          headline: "Today + Week",
          support: "Quick callback to last year",
          cue: `
          <div style="display:grid;gap:10px">
            <div>
              <div style="font-size:12px;font-weight:700;margin-bottom:4px">Today</div>
              <div class="muted" style="font-size:12px;margin-bottom:6px">${todayEcho.text}</div>
              ${todayEcho.bars}
            </div>
            <div>
              <div style="font-size:12px;font-weight:700;margin-bottom:4px">Week</div>
              <div class="muted" style="font-size:12px;margin-bottom:6px">${weekEcho.text}</div>
              ${weekEcho.bars}
            </div>
          </div>`
        };
        if (!latestUnrevealedBadge && !newRecord && unresolvedResidual == null && historicalTrigger) {
          const top = historicalTrigger.echo.top;
          rotatingCard = {
            kicker: "Last Year Echo",
            headline: `${historicalTrigger.scope} ${top.pct >= 0 ? "+" : ""}${top.pct}%`,
            support: `${historicalTrigger.scope} is ${top.pct >= 0 ? "heavier" : "lighter"} on ${top.label}`,
            cue: `
            <div style="display:grid;gap:6px">
              <div style="display:grid;grid-template-columns:44px 1fr auto;gap:8px;align-items:center">
                <span class="muted" style="font-size:12px">Now</span>
                <div style="height:8px;background:rgba(255,255,255,0.06);border-radius:999px;overflow:hidden"><div style="height:100%;width:${Math.max(8, Math.round((top.current || 0) / Math.max(top.current || 0, top.previous || 0, 1) * 100))}%;background:linear-gradient(90deg,var(--brand),var(--good))"></div></div>
                <span style="font-size:12px">${top.fmt(top.current)}</span>
              </div>
              <div style="display:grid;grid-template-columns:44px 1fr auto;gap:8px;align-items:center">
                <span class="muted" style="font-size:12px">2025</span>
                <div style="height:8px;background:rgba(255,255,255,0.06);border-radius:999px;overflow:hidden"><div style="height:100%;width:${Math.max(8, Math.round((top.previous || 0) / Math.max(top.current || 0, top.previous || 0, 1) * 100))}%;background:linear-gradient(90deg,rgba(255,255,255,0.25),rgba(255,255,255,0.5))"></div></div>
                <span style="font-size:12px">${top.fmt(top.previous)}</span>
              </div>
            </div>`
          };
        }
        const cards = [workdayCard, routeCard, volumeCard, rotatingCard, postHolidayCard, lastYearEchoCard].filter(Boolean);
        el.innerHTML = cards.map((cardDef) => `
        <div class="stat" style="min-height:132px;justify-content:${cardDef.topAligned ? "flex-start" : "space-between"}${cardDef.action ? ";cursor:pointer" : ""}"${cardDef.action ? ` data-insight-action="${cardDef.action}" data-insight-meta="${cardDef.actionMeta || ""}"` : ""}>
          <div>
            <small>${cardDef.kicker}</small>
            <div class="statValue statValue--lg" style="margin-top:4px">${cardDef.headline}</div>
            <small class="muted" style="display:block;margin-top:6px">${cardDef.support}</small>
          </div>
          <div style="margin-top:12px">${cardDef.cue}</div>
        </div>
      `).join("");
        el.querySelectorAll('[data-insight-action="reveal-badge"]').forEach((node) => {
          node.addEventListener("click", () => {
            const key = node.getAttribute("data-insight-meta") || "";
            if (!key) return;
            const nextKeys = [.../* @__PURE__ */ new Set([...loadRevealedBadgeKeys(), key])];
            saveRevealedBadgeKeys(nextKeys);
            revealMilestoneBadge2(key);
            buildInsightStrip2(rows);
          }, { once: true });
        });
        card.style.display = "block";
      } catch (_err) {
        card.style.display = "none";
      }
    }
    function buildSmartSummary2(rows) {
      const el = document.getElementById("smartSummary");
      if (!el) return;
      try {
        const flags = getFlags();
        if (!(flags == null ? void 0 : flags.smartSummary)) {
          el.style.display = "none";
          return;
        }
        const scoped = filterRowsForView2(rows || []);
        const now = DateTime.now().setZone(ZONE);
        const { thisWeek: W0, referenceSameRangeRows: W1, referenceLabel, referenceNote } = getWeekComparisonContext(scoped, now);
        const daysThisWeek = [...new Set(W0.map((r) => r.work_date))].length;
        if (!daysThisWeek) {
          el.textContent = "No worked days yet \u2014 0 day(s) this week.";
          el.style.display = "block";
          return;
        }
        const sum = (arr, fn) => arr.reduce((t, x) => t + (fn(x) || 0), 0);
        const h0 = sum(W0, (r) => normalizeHoursValue(r.hours));
        const h1 = sum(W1, (r) => normalizeHoursValue(r.hours));
        const p0 = sum(W0, (r) => +r.parcels || 0);
        const p1 = sum(W1, (r) => +r.parcels || 0);
        const l0 = sum(W0, (r) => +r.letters || 0);
        const l1 = sum(W1, (r) => +r.letters || 0);
        const letterW = getLetterWeightForSummary2(scoped);
        const volume = (p, l) => p + letterW * l;
        const v0 = volume(p0, l0);
        const v1 = volume(p1, l1);
        const rm0 = sum(W0, (r) => routeAdjustedHours2(r));
        const rm1 = sum(W1, (r) => routeAdjustedHours2(r));
        const idx = (hours, vol) => hours > 0 && vol > 0 ? hours / vol : null;
        const i0 = idx(rm0, v0);
        const i1 = idx(rm1, v1);
        const pct = (a, b) => b > 0 ? Math.round((a - b) / b * 100) : null;
        const dh = pct(h0, h1);
        const dv = pct(v0, v1);
        const di = i0 != null && i1 != null && i1 > 0 ? Math.round((i1 - i0) / i1 * 100) : null;
        const movers = [];
        if (dh != null && Math.abs(dh) >= 5) movers.push({ k: "Hours", v: dh });
        if (dv != null && Math.abs(dv) >= 5) movers.push({ k: "Volume", v: dv });
        if (di != null && Math.abs(di) >= 5) movers.push({ k: "Efficiency", v: di });
        movers.sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
        const top = movers.slice(0, 2).map((it) => `${it.k} ${it.v >= 0 ? `\u2191 ${it.v}%` : `\u2193 ${Math.abs(it.v)}%`}`);
        const line = top.length ? top.join(" \u2022 ") : "Similar to last week";
        el.textContent = `${line} \u2014 ${daysThisWeek} day(s) this week (${referenceLabel.replace("vs ", "")})${referenceNote ? ` ${referenceNote}` : ""}`;
        el.style.display = "block";
      } catch (_err) {
      }
    }
    function buildTrendingFactors2(rows) {
      const el = document.getElementById("trendFactors");
      if (!el) return;
      try {
        const scoped = filterRowsForView2(rows || []);
        const now = DateTime.now().setZone(ZONE);
        const { thisWeek, referenceSameRangeRows: lastWeek, referenceLabel, referenceNote } = getWeekComparisonContext(scoped, now);
        if (!thisWeek.length) {
          el.style.display = "none";
          el.innerHTML = "";
          return;
        }
        const sum = (arr, fn) => arr.reduce((t, x) => t + (fn(x) || 0), 0);
        const office0 = sum(thisWeek, (r) => normalizeHoursValue(r.office_minutes));
        const office1 = sum(lastWeek, (r) => normalizeHoursValue(r.office_minutes));
        const route0 = sum(thisWeek, (r) => routeAdjustedHours2(r));
        const route1 = sum(lastWeek, (r) => routeAdjustedHours2(r));
        const vol = (arr) => sum(arr, (r) => (+r.parcels || 0) + 0.33 * (+r.letters || 0));
        const vol0 = vol(thisWeek);
        const vol1 = vol(lastWeek);
        const pct = (a, b) => b > 0 ? Math.round((a - b) / b * 100) : null;
        const items = [];
        const pushIf = (label, delta) => {
          if (delta != null && Math.abs(delta) >= 5) items.push({ label, delta });
        };
        pushIf("Office", pct(office0, office1));
        pushIf("Route", pct(route0, route1));
        pushIf("Volume", pct(vol0, vol1));
        items.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
        const top = items.slice(0, 2);
        if (!top.length) {
          el.style.display = "none";
          el.innerHTML = "";
          return;
        }
        const pills = top.map((it) => {
          const { fg } = colorForDelta2(it.delta || 0);
          const direction = it.delta >= 0 ? `\u2191 ${it.delta}%` : `\u2193 ${Math.abs(it.delta)}%`;
          return `<span class="pill"><small>${it.label}</small> <b style="color:${fg}">${direction}</b></span>`;
        }).join(" ");
        el.style.display = "block";
        el.innerHTML = `<small title="${referenceLabel}">Weekly Movers</small><div class="pill-row">${pills}</div><div class="muted" style="margin-top:4px;font-size:12px">${referenceLabel}</div>${referenceNote ? `<div class="muted" style="font-size:12px">${referenceNote}</div>` : ""}`;
      } catch (_err) {
      }
    }
    function buildHeavinessToday2(rows) {
      const el = document.getElementById("todayHeaviness");
      if (!el) return;
      try {
        const scoped = filterRowsForView2(rows || []);
        const now = DateTime.now().setZone(ZONE);
        const dow = now.weekday % 7;
        const worked = scoped.filter((r) => r.status !== "off");
        const todayIso2 = now.toISODate();
        const todayRow = worked.find((r) => r.work_date === todayIso2);
        if (!todayRow) {
          el.style.display = "none";
          return;
        }
        const offTodayH = normalizeHoursValue(todayRow.office_minutes);
        const rteTodayH = routeAdjustedHours2(todayRow);
        const totTodayH = normalizeHoursValue(todayRow.hours) || offTodayH + rteTodayH;
        const sameDow = worked.filter((r) => r.work_date !== todayIso2 && dowIndex(r.work_date) === dow);
        const avg = (arr, fn) => {
          const values = arr.map(fn).filter((val) => val > 0);
          return values.length ? values.reduce((sum, val) => sum + val, 0) / values.length : null;
        };
        const offAvgH = avg(sameDow, (r) => normalizeHoursValue(r.office_minutes));
        const rteAvgH = avg(sameDow, (r) => routeAdjustedHours2(r));
        const totAvgH = avg(sameDow, (r) => normalizeHoursValue(r.hours));
        if (offAvgH == null && rteAvgH == null && totAvgH == null) {
          el.style.display = "none";
          return;
        }
        const dOff = offAvgH == null ? null : offTodayH - offAvgH;
        const dRte = rteAvgH == null ? null : rteTodayH - rteAvgH;
        const dTot = totAvgH == null ? null : totTodayH - totAvgH;
        const baseTot = totAvgH && totAvgH > 0 ? totAvgH : (offAvgH || 0) + (rteAvgH || 0) || null;
        const pct = (delta) => delta == null || !baseTot ? null : Math.round(delta / baseTot * 100);
        const pill = (label, delta) => {
          const p = pct(delta);
          const deltaText = delta == null ? "\u2014" : `${delta >= 0 ? "+" : ""}${(Math.round(delta * 10) / 10).toFixed(1)}h`;
          const pctText = p == null ? "" : ` (${p >= 0 ? "+" : ""}${p}%)`;
          const { fg } = colorForDelta2(p || 0);
          return `<span class="pill"><small>${label}</small> <b style="color:${fg}">${deltaText}${pctText}</b></span>`;
        };
        el.style.display = "block";
        const pills = [pill("Office", dOff), pill("Route", dRte), pill("Total", dTot)].join(" ");
        el.innerHTML = `<small title="Compared to your same-weekday average, not yesterday.">Heaviness (today)</small><div class="pill-row">${pills}</div><div class="muted" style="margin-top:4px;font-size:12px">vs same-weekday average</div>`;
      } catch (_err) {
      }
    }
    function buildWeekHeaviness2(rows) {
      const el = document.getElementById("weekHeaviness");
      if (!el) return;
      try {
        const scoped = filterRowsForView2(rows || []);
        const now = DateTime.now().setZone(ZONE);
        const { thisWeek, referenceSameRangeRows: lastWeek, referenceLabel, referenceNote } = getCalendarWeekComparisonContext(scoped, now);
        if (!thisWeek.length || !lastWeek.length) {
          el.style.display = "none";
          return;
        }
        const sum = (arr, fn) => arr.reduce((t, x) => t + (fn(x) || 0), 0);
        const off0 = sum(thisWeek, (r) => normalizeHoursValue(r.office_minutes));
        const off1 = sum(lastWeek, (r) => normalizeHoursValue(r.office_minutes));
        const rte0 = sum(thisWeek, (r) => routeAdjustedHours2(r));
        const rte1 = sum(lastWeek, (r) => routeAdjustedHours2(r));
        const tot0 = sum(thisWeek, (r) => normalizeHoursValue(r.hours));
        const tot1 = sum(lastWeek, (r) => normalizeHoursValue(r.hours));
        const dOff = off0 - off1;
        const dRte = rte0 - rte1;
        const dTot = tot0 - tot1;
        const baseTot = tot1 > 0 ? tot1 : null;
        const pct = (delta) => baseTot && delta != null ? Math.round(delta / baseTot * 100) : null;
        const pill = (label, delta) => {
          const p = pct(delta);
          const deltaText = delta == null ? "\u2014" : `${delta >= 0 ? "+" : ""}${(Math.round(delta * 10) / 10).toFixed(1)}h`;
          const pctText = p == null ? "" : ` (${p >= 0 ? "+" : ""}${p}%)`;
          const { fg } = colorForDelta2(p || 0);
          return `<span class="pill"><small>${label}</small> <b style="color:${fg}">${deltaText}${pctText}</b></span>`;
        };
        el.style.display = "block";
        const pills = [pill("Office", dOff), pill("Route", dRte), pill("Total", dTot)].join(" ");
        el.innerHTML = `<small title="${referenceLabel}">Heaviness (week)</small><div class="pill-row">${pills}</div><div class="muted" style="margin-top:4px;font-size:12px">${referenceLabel}</div>${referenceNote ? `<div class="muted" style="font-size:12px">${referenceNote}</div>` : ""}`;
      } catch (_err) {
      }
    }
    function buildHeadlineDigest2(rows) {
      const el = document.getElementById("headlineDigest");
      if (!el) return;
      try {
        const flags = getFlags();
        if (!(flags == null ? void 0 : flags.headlineDigest)) {
          el.style.display = "none";
          return;
        }
        const now = DateTime.now().setZone(ZONE);
        const isWednesday = now.weekday === 3;
        const isEvening = now.hour >= 17;
        if (!(isWednesday && isEvening)) {
          el.style.display = "none";
          return;
        }
        const scoped = filterRowsForView2(rows || []).filter((r) => r && r.status !== "off");
        if (!scoped.length) {
          el.style.display = "none";
          el.textContent = "\u2014";
          return;
        }
        const { worked: activeWorked, activeEnd } = getActiveWorkdayContext(scoped, now);
        const startThis = startOfWeekMonday(now);
        const endToday = activeEnd;
        const lastStart = startOfWeekMonday(now.minus({ weeks: 1 }));
        const lastEnd = endOfWeekSunday(now.minus({ weeks: 1 }));
        const priorStart = startOfWeekMonday(now.minus({ weeks: 2 }));
        const priorEnd = endOfWeekSunday(now.minus({ weeks: 2 }));
        const inRange = (row, from, to) => {
          const d = DateTime.fromISO(row.work_date, { zone: ZONE });
          return d >= from && d <= to;
        };
        const worked = activeWorked.filter((r) => inRange(r, priorStart, endToday));
        const thisWeek = worked.filter((r) => inRange(r, startThis, endToday));
        const lastWeek = worked.filter((r) => inRange(r, lastStart, lastEnd));
        const priorWeek = worked.filter((r) => inRange(r, priorStart, priorEnd));
        const daysWorked = (arr) => arr.filter((row) => normalizeHoursValue(row.hours) > 0).length;
        const sumHours = (arr) => arr.reduce((total, row) => total + normalizeHoursValue(row.hours), 0);
        const avg = (total, days) => days ? total / days : null;
        const pct = (current, baseline) => current == null || baseline == null || baseline === 0 ? null : (current - baseline) / baseline * 100;
        const thisDays = daysWorked(thisWeek);
        const lastDays = daysWorked(lastWeek);
        const priorDays = daysWorked(priorWeek);
        const carryDelta = pct(avg(sumHours(lastWeek), lastDays), avg(sumHours(priorWeek), priorDays));
        const targetDelta = pct(avg(sumHours(thisWeek), thisDays), avg(sumHours(lastWeek), lastDays));
        const progress = Math.min(1, thisDays / 5);
        const blended = carryDelta == null && targetDelta == null ? null : carryDelta == null ? targetDelta : targetDelta == null ? carryDelta : carryDelta * (1 - progress) + targetDelta * progress;
        const rounded = blended == null ? null : Math.round(blended);
        let message;
        if (rounded == null || Math.abs(rounded) <= 5) message = "Similar to last week \u2014 average days.";
        else if (rounded > 15) message = "Much more intense than last week. Deep breath.";
        else if (rounded > 5) message = "A bit heavier than last week.";
        else if (rounded < -15) message = "Much lighter than last week.";
        else message = "A bit lighter than last week.";
        el.textContent = message;
        el.style.display = "block";
        el.removeAttribute("title");
      } catch (_err) {
        el.style.display = "none";
      }
    }
    return {
      getLetterWeightForSummary: getLetterWeightForSummary2,
      buildInsightStrip: buildInsightStrip2,
      buildSmartSummary: buildSmartSummary2,
      buildTrendingFactors: buildTrendingFactors2,
      buildHeavinessToday: buildHeavinessToday2,
      buildWeekHeaviness: buildWeekHeaviness2,
      buildHeadlineDigest: buildHeadlineDigest2
    };
  }

  // src/app.js
  window.__sb = createSupabaseClient();
  (function() {
    function ready(fn) {
      if (document.readyState !== "loading") fn();
      else document.addEventListener("DOMContentLoaded", fn);
    }
    ready(function() {
      var missingCore = [];
      if (!window.luxon) missingCore.push("Luxon");
      if (!window.supabase) missingCore.push("Supabase");
      if (missingCore.length) {
        var div = document.createElement("div");
        div.style.cssText = "position:fixed;left:0;right:0;bottom:0;background:#c62828;color:#fff;padding:10px 14px;z-index:99999;font:14px/1.4 system-ui";
        div.textContent = "Missing libraries: " + missingCore.join(", ") + '. Run "Fetch Vendor Libraries.command" to download local copies, then reload.';
        document.body.appendChild(div);
      }
      if (!window.Chart) {
        console.warn("Chart.js missing \u2014 charts disabled. Everything else should work.");
      }
    });
  })();
  (function() {
    window.addEventListener("error", function(e) {
      try {
        var div = document.createElement("div");
        div.style.cssText = "position:fixed;left:0;right:0;top:0;background:#b00020;color:#fff;padding:10px 14px;z-index:100000;font:13px/1.4 system-ui";
        var loc = "";
        if (e && (e.filename || e.lineno)) {
          loc = " (" + (e.filename || "inline") + ":" + (e.lineno || "?") + ":" + (e.colno || "?") + ")";
        }
        div.textContent = "JavaScript error: " + (e && e.message ? e.message : "unknown") + loc;
        document.body.appendChild(div);
        console.error("[RouteStats] error", e);
      } catch (_) {
      }
    }, true);
  })();
  console.log("[RouteStats] boot start");
  var EVAL_PROFILES = loadEvalProfiles();
  var USPS_EVAL = loadEval();
  var VACATION = loadVacation();
  var PEAK_SEASON = loadPeakSeason();
  if (VACATION && Array.isArray(VACATION.ranges)) {
    const normalized = normalizeRanges(VACATION.ranges);
    if (normalized.length !== VACATION.ranges.length || normalized.some((r, i) => {
      var _a5, _b;
      return r.from !== ((_a5 = VACATION.ranges[i]) == null ? void 0 : _a5.from) || r.to !== ((_b = VACATION.ranges[i]) == null ? void 0 : _b.to);
    })) {
      VACATION = { ranges: normalized };
      saveVacation(VACATION);
    }
  }
  var DEFAULT_AI_BASE_PROMPT = "You are an upbeat, encouraging USPS route analyst. Be concise but creative, celebrate wins, suggest actionable next steps, and call out emerging or fading trends as new tags appear.";
  var SECOND_TRIP_EMA_KEY = "routeStats.secondTrip.ema";
  var THEME_STORAGE_KEY = "routeStats.theme";
  var showMilestoneHistory = false;
  var CURRENT_THEME = "polish";
  function normalizeTheme(value) {
    return value === "classic" || value === "night" || value === "polish" ? value : "polish";
  }
  function loadThemePreference() {
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY);
      return normalizeTheme(stored);
    } catch (_) {
      return "polish";
    }
  }
  function applyThemePreference(theme) {
    const root = document.documentElement;
    const next = normalizeTheme(theme);
    if (!root) return;
    root.setAttribute("data-theme", next);
    CURRENT_THEME = next;
  }
  function persistThemePreference(theme) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch (_) {
    }
  }
  applyThemePreference(loadThemePreference());
  function addVacationRange(fromIso, toIso) {
    if (!fromIso || !toIso) return;
    const next = { ranges: [...(VACATION == null ? void 0 : VACATION.ranges) || [], { from: fromIso, to: toIso }] };
    next.ranges = normalizeRanges(next.ranges);
    VACATION = next;
    saveVacation(VACATION);
    scheduleUserSettingsSave();
  }
  function removeVacationRange(index) {
    const ranges = Array.isArray(VACATION == null ? void 0 : VACATION.ranges) ? [...VACATION.ranges] : [];
    if (index < 0 || index >= ranges.length) return;
    ranges.splice(index, 1);
    VACATION = { ranges: normalizeRanges(ranges) };
    saveVacation(VACATION);
    scheduleUserSettingsSave();
  }
  function listVacationRanges() {
    const cfg = VACATION || loadVacation();
    return Array.isArray(cfg == null ? void 0 : cfg.ranges) ? cfg.ranges : [];
  }
  function renderVacationRanges() {
    const container = document.getElementById("vacRanges");
    if (!container) return;
    const ranges = listVacationRanges();
    if (!ranges.length) {
      container.innerHTML = '<small class="muted">No vacation ranges saved.</small>';
      return;
    }
    const rows = ranges.map((r, idx) => {
      try {
        const from = DateTime.fromISO(r.from, { zone: ZONE });
        const to = DateTime.fromISO(r.to, { zone: ZONE });
        const days = Math.max(1, Math.round(to.endOf("day").diff(from.startOf("day"), "days").days + 1));
        const label = `${from.toFormat("LLL dd, yyyy")} \u2192 ${to.toFormat("LLL dd, yyyy")}`;
        return `<div class="vac-range-item"><div><strong>${label}</strong><br><small>${days} day${days === 1 ? "" : "s"}</small></div><button class="btn vac-remove" type="button" data-index="${idx}">Remove</button></div>`;
      } catch (_) {
        return `<div class="vac-range-item"><div><strong>${r.from} \u2192 ${r.to}</strong></div><button class="btn vac-remove" type="button" data-index="${idx}">Remove</button></div>`;
      }
    }).join("");
    container.innerHTML = rows;
  }
  function isVacationDate(iso) {
    try {
      const cfg = VACATION || loadVacation();
      if (!cfg || !Array.isArray(cfg.ranges)) return false;
      return cfg.ranges.some((r) => dateInRangeISO(iso, r.from, r.to));
    } catch (_) {
      return false;
    }
  }
  function filterRowsForView(rows) {
    try {
      const cfg = VACATION || loadVacation();
      if (!cfg || !Array.isArray(cfg.ranges) || !cfg.ranges.length) return rows || [];
      return (rows || []).filter((r) => !isVacationDate(r.work_date));
    } catch (_) {
      return rows || [];
    }
  }
  function isPeakSeasonDate(iso) {
    try {
      const cfg = PEAK_SEASON || loadPeakSeason();
      if (!cfg || !cfg.from || !cfg.to) return false;
      return dateInRangeISO(iso, cfg.from, cfg.to);
    } catch (_) {
      return false;
    }
  }
  function syncEvalGlobals() {
    EVAL_PROFILES = loadEvalProfiles();
    USPS_EVAL = loadEval();
  }
  var userSettingsSynced = false;
  var suppressSettingsSave = false;
  var pendingSettingsPayload = null;
  var settingsSaveTimer = null;
  function collectUserSettingsPayload() {
    const evalProfiles = (EVAL_PROFILES || []).map((profile) => {
      var _a5, _b, _c, _d, _e, _f, _g, _h;
      return {
        profileId: profile.profileId,
        label: profile.label,
        routeId: profile.routeId,
        evalCode: profile.evalCode,
        boxes: (_a5 = profile.boxes) != null ? _a5 : null,
        stops: (_b = profile.stops) != null ? _b : null,
        hoursPerDay: (_c = profile.hoursPerDay) != null ? _c : null,
        officeHoursPerDay: (_d = profile.officeHoursPerDay) != null ? _d : null,
        annualSalary: (_e = profile.annualSalary) != null ? _e : null,
        evalDaysPerYear: (_f = profile.evalDaysPerYear) != null ? _f : null,
        effectiveFrom: (_g = profile.effectiveFrom) != null ? _g : null,
        effectiveTo: (_h = profile.effectiveTo) != null ? _h : null
      };
    });
    return buildUserSettingsPayload({
      evalProfiles,
      activeEvalId: (USPS_EVAL == null ? void 0 : USPS_EVAL.profileId) || getActiveEvalId(),
      vacationRanges: listVacationRanges().map((r) => ({ from: r.from, to: r.to })),
      extraTripEma: readStoredEma(),
      tokenUsage: loadTokenUsage(),
      dismissedList: loadDismissedResiduals(parseDismissReasonInput)
    });
  }
  function normalizeDiagnosticsTagData() {
    let changed = false;
    let dismissed = [];
    try {
      dismissed = loadDismissedResiduals(parseDismissReasonInput);
      const beforeRaw = localStorage.getItem("routeStats.diagnostics.dismissed") || "[]";
      const afterRaw = JSON.stringify(dismissed || []);
      if (beforeRaw !== afterRaw) {
        saveDismissedResiduals(dismissed);
        changed = true;
      }
    } catch (_) {
    }
    if (normalizeTagHistory(dismissed)) changed = true;
    return changed;
  }
  async function upsertUserSettingsRemote(payload) {
    if (!CURRENT_USER_ID) return;
    try {
      const { error } = await sb.from(USER_SETTINGS_TABLE).upsert({
        user_id: CURRENT_USER_ID,
        eval_profiles: payload.eval_profiles || [],
        active_eval_id: payload.active_eval_id || null,
        vacation_ranges: payload.vacation_ranges || [],
        extra_trip: payload.extra_trip || null,
        diagnostics_dismissed: payload.diagnostics_dismissed || [],
        ai_token_usage: payload.ai_token_usage || null,
        updated_at: (/* @__PURE__ */ new Date()).toISOString()
      });
      if (error) console.warn("[Settings] upsert failed", error);
    } catch (err) {
      console.warn("[Settings] upsert error", err);
    }
  }
  function scheduleUserSettingsSave() {
    if (suppressSettingsSave) return;
    if (!CURRENT_USER_ID) return;
    pendingSettingsPayload = collectUserSettingsPayload();
    if (settingsSaveTimer) clearTimeout(settingsSaveTimer);
    settingsSaveTimer = setTimeout(() => {
      const payload = pendingSettingsPayload;
      pendingSettingsPayload = null;
      if (!payload) return;
      upsertUserSettingsRemote(payload);
    }, 800);
  }
  function saveDismissedResidualsNow() {
    scheduleUserSettingsSave();
    if (!CURRENT_USER_ID || suppressSettingsSave) return;
    void upsertUserSettingsRemote(collectUserSettingsPayload());
  }
  async function syncUserSettingsFromRemote() {
    if (!CURRENT_USER_ID) return;
    let pushTokenUsageAfterSync = false;
    let pushDiagnosticsAfterSync = false;
    try {
      const { data, error } = await sb.from(USER_SETTINGS_TABLE).select(USER_SETTINGS_SELECT).eq("user_id", CURRENT_USER_ID).maybeSingle();
      if (error && error.code !== "PGRST116") {
        console.warn("[Settings] load failed", error);
        return;
      }
      suppressSettingsSave = true;
      try {
        if (data) {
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
              try {
                localStorage.setItem(SECOND_TRIP_EMA_KEY, String(emaVal));
              } catch (_) {
              }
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
      if (secondTripEmaInput) {
        secondTripEmaInput.value = readStoredEma();
        updateSecondTripSummary();
      }
      try {
        const latestUsage = loadTokenUsage();
        aiSummary.populateTokenInputs(latestUsage);
        aiSummary.updateTokenUsageCard(latestUsage);
      } catch (_) {
      }
      try {
        resetDiagnosticsCache == null ? void 0 : resetDiagnosticsCache();
        buildDiagnostics(filterRowsForView(allRows || []));
      } catch (_) {
      }
      buildEvalCompare(allRows || []);
    } catch (err) {
      suppressSettingsSave = false;
      console.warn("[Settings] sync error", err);
    }
  }
  async function ensureUserSettingsSync() {
    if (!CURRENT_USER_ID) return;
    if (userSettingsSynced) return;
    userSettingsSynced = true;
    await syncUserSettingsFromRemote();
  }
  normalizeDiagnosticsTagData();
  function getEvalProfileById(profileId) {
    if (!profileId) return null;
    return (EVAL_PROFILES || []).find((p) => p.profileId === profileId) || null;
  }
  function getEvalProfileDisplayName(profile) {
    if (!profile) return "Evaluation";
    if (profile.label) return profile.label;
    const parts = [profile.routeId, profile.evalCode].filter(Boolean);
    return parts.length ? parts.join(" ") : "Evaluation";
  }
  function getEvalHeaderLabel(profile) {
    if (!profile) return "Evaluation";
    const base = getEvalProfileDisplayName(profile);
    const code = String(profile.evalCode || "").trim();
    if (!code) return base;
    const hasCode = base.toLowerCase().includes(code.toLowerCase());
    return hasCode ? base : `${base} ${code}`;
  }
  function getEvalVolumeShapeLabel(profile) {
    if (!profile) return "Evaluation";
    const base = getEvalHeaderLabel(profile);
    const { from, to } = getProfileRange(profile);
    if (!(from == null ? void 0 : from.isValid) || !(to == null ? void 0 : to.isValid)) return base;
    let displayTo = to;
    if (to.day === 1 && to.hour === 23 && to.minute === 59) {
      displayTo = to.minus({ days: 1 });
    }
    const monthSpan = `${from.toFormat("LLL")}-${displayTo.toFormat("LLL")}`;
    return `${base} (${monthSpan})`;
  }
  function applyEvalProfileToInputs(profileId) {
    const profile = getEvalProfileById(profileId) || USPS_EVAL || EVAL_PROFILES && EVAL_PROFILES[0] || null;
    if (!profile) return;
    if (evalProfileSelect && profile.profileId) evalProfileSelect.value = profile.profileId;
    if (evalProfileLabelInput) evalProfileLabelInput.value = profile.label || "";
    if (evalRouteId) evalRouteId.value = profile.routeId || "";
    if (evalCode) evalCode.value = profile.evalCode || "";
    if (evalBoxesIn) evalBoxesIn.value = profile.boxes != null ? profile.boxes : "";
    if (evalStopsIn) evalStopsIn.value = profile.stops != null ? profile.stops : "";
    if (evalHoursIn) evalHoursIn.value = profile.hoursPerDay != null ? profile.hoursPerDay : "";
    if (evalOfficeHoursIn) evalOfficeHoursIn.value = profile.officeHoursPerDay != null ? profile.officeHoursPerDay : "";
    if (evalSalaryIn) evalSalaryIn.value = profile.annualSalary != null ? profile.annualSalary : "";
    if (evalWorkDaysYearIn) evalWorkDaysYearIn.value = profile.evalDaysPerYear != null ? profile.evalDaysPerYear : "";
    if (evalEffectiveFromInput) evalEffectiveFromInput.value = profile.effectiveFrom || "";
    if (evalEffectiveToInput) evalEffectiveToInput.value = profile.effectiveTo || "";
  }
  function populateEvalProfileSelectUI(selectedId) {
    var _a5;
    if (!evalProfileSelect) return;
    syncEvalGlobals();
    evalProfileSelect.innerHTML = "";
    (EVAL_PROFILES || []).forEach((profile) => {
      const opt = document.createElement("option");
      opt.value = profile.profileId;
      opt.textContent = getEvalProfileDisplayName(profile);
      evalProfileSelect.appendChild(opt);
    });
    const fallbackId = (USPS_EVAL == null ? void 0 : USPS_EVAL.profileId) || EVAL_PROFILES && ((_a5 = EVAL_PROFILES[0]) == null ? void 0 : _a5.profileId) || null;
    const targetId = selectedId && getEvalProfileById(selectedId) ? selectedId : fallbackId;
    if (targetId) evalProfileSelect.value = targetId;
    applyEvalProfileToInputs(targetId);
    if (evalProfileDeleteBtn) {
      evalProfileDeleteBtn.disabled = ((EVAL_PROFILES == null ? void 0 : EVAL_PROFILES.length) || 0) <= 1;
    }
  }
  function readNumberInput(el) {
    if (!el) return null;
    const raw = el.value;
    if (raw === "" || raw == null) return null;
    const num = Number(raw);
    return Number.isFinite(num) ? num : null;
  }
  function collectEvalFormValues(profileId) {
    const base = getEvalProfileById(profileId) || USPS_EVAL || {};
    const routeIdVal = ((evalRouteId == null ? void 0 : evalRouteId.value) || "").trim();
    const evalCodeVal = ((evalCode == null ? void 0 : evalCode.value) || "").trim();
    const labelVal = ((evalProfileLabelInput == null ? void 0 : evalProfileLabelInput.value) || "").trim();
    const label = labelVal || getEvalProfileDisplayName({ ...base, routeId: routeIdVal, evalCode: evalCodeVal });
    return {
      ...base,
      profileId: base.profileId || profileId || null,
      label,
      routeId: routeIdVal || base.routeId || "R1",
      evalCode: evalCodeVal || base.evalCode || "",
      boxes: readNumberInput(evalBoxesIn),
      stops: readNumberInput(evalStopsIn),
      hoursPerDay: readNumberInput(evalHoursIn),
      officeHoursPerDay: readNumberInput(evalOfficeHoursIn),
      annualSalary: readNumberInput(evalSalaryIn),
      evalDaysPerYear: readNumberInput(evalWorkDaysYearIn),
      effectiveFrom: ((evalEffectiveFromInput == null ? void 0 : evalEffectiveFromInput.value) || "").trim() || null,
      effectiveTo: ((evalEffectiveToInput == null ? void 0 : evalEffectiveToInput.value) || "").trim() || null
    };
  }
  function rowsForEvaluationRange(rows, profile) {
    if (!profile) return [];
    let from = null;
    let to = null;
    try {
      if (profile.effectiveFrom) {
        const dt = DateTime.fromISO(profile.effectiveFrom, { zone: ZONE });
        if (dt.isValid) from = dt.startOf("day");
      }
      if (profile.effectiveTo) {
        const dt = DateTime.fromISO(profile.effectiveTo, { zone: ZONE });
        if (dt.isValid) to = dt.endOf("day");
      }
    } catch (_) {
    }
    return (rows || []).filter((r) => {
      if (!r || !r.work_date) return false;
      try {
        const d = DateTime.fromISO(r.work_date, { zone: ZONE });
        if (!d.isValid) return false;
        if (from && d < from) return false;
        if (to && d > to) return false;
        return true;
      } catch (_) {
        return false;
      }
    });
  }
  function formatNumber(value, digits = 0) {
    const num = Number(value || 0);
    if (!Number.isFinite(num)) return "0";
    return num.toLocaleString(void 0, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }
  function formatSigned(value, digits = 0) {
    const num = Number(value || 0);
    const prefix = num > 0 ? "+" : "";
    return `${prefix}${formatNumber(num, digits)}`;
  }
  function formatMoney(value, digits = 2) {
    const num = Number(value);
    if (!Number.isFinite(num)) return "\u2014";
    return `$${num.toLocaleString(void 0, { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
  }
  function formatMaybe(value, digits = 1, suffix = "") {
    const num = Number(value);
    if (!Number.isFinite(num)) return "\u2014";
    return `${formatNumber(num, digits)}${suffix}`;
  }
  function formatSignedMaybe(value, digits = 1, suffix = "") {
    const num = Number(value);
    if (!Number.isFinite(num)) return "\u2014";
    const prefix = num > 0 ? "+" : "";
    return `${prefix}${formatNumber(num, digits)}${suffix}`;
  }
  function parseFlatsFromWeatherValue(weather2) {
    if (!weather2) return 0;
    try {
      const text = String(weather2);
      const flatsMatch = text.match(/\bFlats:\s*([0-9.]+)/i);
      if (flatsMatch && Number.isFinite(Number(flatsMatch[1]))) return Number(flatsMatch[1]);
      const boxMatch = text.match(/\bBox:\s*([0-9.]+)/i);
      if (boxMatch && Number.isFinite(Number(boxMatch[1]))) return Number(boxMatch[1]);
      return 0;
    } catch (_) {
      return 0;
    }
  }
  function getFlatCount(row) {
    var _a5, _b;
    const direct = Number((_b = (_a5 = row == null ? void 0 : row.flats) != null ? _a5 : row == null ? void 0 : row.flat_count) != null ? _b : row == null ? void 0 : row.flatCount);
    if (Number.isFinite(direct)) return direct;
    return parseFlatsFromWeatherValue(row == null ? void 0 : row.weather_json);
  }
  function getProfileRange(profile) {
    if (!profile) return { from: null, to: null };
    let from = null;
    let to = null;
    try {
      if (profile.effectiveFrom) {
        const dt = DateTime.fromISO(profile.effectiveFrom, { zone: ZONE });
        if (dt.isValid) from = dt.startOf("day");
      }
      if (profile.effectiveTo) {
        const dt = DateTime.fromISO(profile.effectiveTo, { zone: ZONE });
        if (dt.isValid) to = dt.endOf("day");
      }
    } catch (_) {
    }
    return { from, to };
  }
  function profileIncludesDay(profile, day) {
    const { from, to } = getProfileRange(profile);
    if (from && day < from) return false;
    if (to && day > to) return false;
    return true;
  }
  function findActiveEvalProfileId() {
    const profiles = EVAL_PROFILES || [];
    if (!profiles.length) return null;
    const now = DateTime.now().setZone(ZONE).startOf("day");
    const activeCandidates = profiles.filter((profile) => profileIncludesDay(profile, now)).sort((a, b) => {
      const aFrom = getProfileRange(a).from;
      const bFrom = getProfileRange(b).from;
      const aTs = aFrom && aFrom.isValid ? aFrom.toMillis() : -Infinity;
      const bTs = bFrom && bFrom.isValid ? bFrom.toMillis() : -Infinity;
      return bTs - aTs;
    });
    if (activeCandidates.length) return activeCandidates[0].profileId;
    const pastCandidates = profiles.map((profile) => ({ profile, range: getProfileRange(profile) })).filter(({ range }) => {
      if (range.to && range.to.isValid) return range.to < now;
      if (range.from && range.from.isValid) return range.from < now;
      return false;
    }).sort((a, b) => {
      var _a5, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l;
      const aTs = (_f = (_e = (_b = (_a5 = a.range.to) == null ? void 0 : _a5.toMillis) == null ? void 0 : _b.call(_a5)) != null ? _e : (_d = (_c = a.range.from) == null ? void 0 : _c.toMillis) == null ? void 0 : _d.call(_c)) != null ? _f : -Infinity;
      const bTs = (_l = (_k = (_h = (_g = b.range.to) == null ? void 0 : _g.toMillis) == null ? void 0 : _h.call(_g)) != null ? _k : (_j = (_i = b.range.from) == null ? void 0 : _i.toMillis) == null ? void 0 : _j.call(_i)) != null ? _l : -Infinity;
      return bTs - aTs;
    });
    if (pastCandidates.length) return pastCandidates[0].profile.profileId;
    const stored = getActiveEvalId();
    if (stored && getEvalProfileById(stored)) return stored;
    return profiles[0].profileId;
  }
  function getEvalProfileSortValue(profile) {
    var _a5, _b, _c, _d, _e, _f;
    const range = getProfileRange(profile);
    return (_f = (_e = (_b = (_a5 = range.from) == null ? void 0 : _a5.toMillis) == null ? void 0 : _b.call(_a5)) != null ? _e : (_d = (_c = range.to) == null ? void 0 : _c.toMillis) == null ? void 0 : _d.call(_c)) != null ? _f : -Infinity;
  }
  function getOrderedEvalProfiles() {
    return [...EVAL_PROFILES || []].sort((a, b) => getEvalProfileSortValue(a) - getEvalProfileSortValue(b));
  }
  function getPreviousEvalProfile(activeId) {
    const ordered = getOrderedEvalProfiles();
    const idx = ordered.findIndex((p) => p.profileId === activeId);
    if (idx <= 0) return null;
    return ordered[idx - 1] || null;
  }
  function getPriorEvalProfiles(activeProfile) {
    if (!activeProfile) return [];
    const ordered = getOrderedEvalProfiles();
    const activeIdx = ordered.findIndex((p) => p.profileId === activeProfile.profileId);
    if (activeIdx <= 0) return ordered.filter((p) => p.profileId !== activeProfile.profileId);
    return ordered.slice(0, activeIdx);
  }
  function selectWorkedRows(rows) {
    return (rows || []).filter((row) => row && row.status !== "off" && row.work_date);
  }
  function computeWindowMetrics(profile, rows, options = {}) {
    var _a5, _b;
    const threshold = 0.1;
    const worked = rowsForEvaluationRange(selectWorkedRows(rows), profile).sort((a, b) => String(a.work_date).localeCompare(String(b.work_date)));
    const wantsLast14 = !!options.last14;
    const baselineFallback = !!options.baselineFallbackToWindow;
    let sampleMode = "window";
    let selected = worked;
    if (wantsLast14) {
      if (baselineFallback && worked.length < 14) {
        sampleMode = "windowFallback";
      } else {
        selected = worked.slice(-14);
        sampleMode = worked.length >= 14 ? "last14" : "last14Partial";
      }
    }
    const days = selected.length;
    const evalHoursPerDay = Number(profile == null ? void 0 : profile.hoursPerDay);
    let totals = { parcels: 0, letters: 0, flats: 0, volume: 0, hours: 0, officeTime: 0, miles: 0 };
    let deltaSum = 0;
    let deltaCount = 0;
    let overEvalDays = 0;
    let underEvalDays = 0;
    selected.forEach((row) => {
      var _a6;
      const parcels2 = Number(row == null ? void 0 : row.parcels) || 0;
      const letters2 = Number(row == null ? void 0 : row.letters) || 0;
      const flats = getFlatCount(row);
      const hours = normalizeHoursValue(row == null ? void 0 : row.hours);
      const officeTime = normalizeHoursValue((_a6 = row == null ? void 0 : row.office_minutes) != null ? _a6 : row == null ? void 0 : row.officeMinutes);
      const miles2 = Number(row == null ? void 0 : row.miles) || 0;
      const volume = parcels2 + letters2 + flats;
      totals.parcels += parcels2;
      totals.letters += letters2;
      totals.flats += flats;
      totals.volume += volume;
      totals.hours += hours;
      totals.officeTime += officeTime;
      totals.miles += miles2;
      if (Number.isFinite(evalHoursPerDay)) {
        const delta = hours - evalHoursPerDay;
        deltaSum += delta;
        deltaCount += 1;
        if (delta > threshold) overEvalDays += 1;
        if (delta < -threshold) underEvalDays += 1;
      }
    });
    const avg = (value) => days > 0 ? value / days : null;
    const avgDeltaHoursPerDay = deltaCount > 0 ? deltaSum / deltaCount : null;
    const evaluationPayAllocation = getEvaluationPayAllocation(profile);
    const evaluationHours = worked.reduce((sum, row) => sum + normalizeHoursValue(row == null ? void 0 : row.hours), 0);
    const evaluationPay = (_a5 = evaluationPayAllocation == null ? void 0 : evaluationPayAllocation.evaluationPay) != null ? _a5 : null;
    const effectiveHourly = getEffectiveEvaluationHourly(profile, evaluationHours);
    const volumePerHour = totals.hours > 0 ? totals.volume / totals.hours : null;
    const parcelsPerHour = totals.hours > 0 ? totals.parcels / totals.hours : null;
    const volumePerEvalHour = Number.isFinite(evalHoursPerDay) && evalHoursPerDay > 0 ? avg(totals.volume) / evalHoursPerDay : null;
    const deltaPer1000Volume = avg(totals.volume) > 0 && Number.isFinite(avgDeltaHoursPerDay) ? avgDeltaHoursPerDay / avg(totals.volume) * 1e3 : null;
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
      evaluationPayMonths: (_b = evaluationPayAllocation == null ? void 0 : evaluationPayAllocation.calendarMonths) != null ? _b : null,
      effectiveHourly,
      density: {
        volumePerHour,
        parcelsPerHour,
        volumePerEvalHour,
        deltaPer1000Volume
      }
    };
  }
  function metricClassByDelta(delta, meaning = "neutral") {
    const n = Number(delta);
    if (!Number.isFinite(n)) return "eval-neutral";
    if (meaning === "overUnder") {
      if (Math.abs(n) <= 0.1) return "eval-neutral";
      return n > 0 ? "eval-bad" : "eval-good";
    }
    if (meaning === "efficiencyGoodUp") {
      if (Math.abs(n) <= 1e-4) return "eval-neutral";
      return n > 0 ? "eval-good" : "eval-bad";
    }
    if (meaning === "loadGoodDown") {
      if (Math.abs(n) <= 1e-4) return "eval-neutral";
      return n > 0 ? "eval-bad" : "eval-good";
    }
    return "eval-neutral";
  }
  function computeDelta(active, baseline) {
    const a = Number(active);
    const b = Number(baseline);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return { value: null, pct: null };
    const value = a - b;
    const pct = Math.abs(b) > 1e-6 ? value / b * 100 : null;
    return { value, pct };
  }
  function makeComparisonRow(group, label, baseline, active, options = {}) {
    var _a5;
    const { value, pct } = computeDelta(active, baseline);
    return {
      group,
      label,
      baseline,
      active,
      delta: value,
      pct,
      digits: (_a5 = options.digits) != null ? _a5 : 2,
      suffix: options.suffix || "",
      meaning: options.meaning || "neutral"
    };
  }
  function buildComparisonSummary(activeMetrics, baselineMetrics) {
    var _a5, _b, _c, _d;
    if (!activeMetrics || !baselineMetrics) return null;
    const rows = [
      makeComparisonRow("time", "Avg hours/day", baselineMetrics.averages.hoursPerDay, activeMetrics.averages.hoursPerDay, { digits: 2, suffix: "h", meaning: "loadGoodDown" }),
      makeComparisonRow("time", "Total hours", baselineMetrics.totals.hours, activeMetrics.totals.hours, { digits: 1, suffix: "h", meaning: "loadGoodDown" }),
      makeComparisonRow("time", "Avg delta vs eval/day", baselineMetrics.avgDeltaHoursPerDay, activeMetrics.avgDeltaHoursPerDay, { digits: 2, suffix: "h", meaning: "overUnder" }),
      makeComparisonRow("workload", "Avg parcels/day", baselineMetrics.averages.parcelsPerDay, activeMetrics.averages.parcelsPerDay, { digits: 1, meaning: "loadGoodDown" }),
      makeComparisonRow("workload", "Avg letters/day", baselineMetrics.averages.lettersPerDay, activeMetrics.averages.lettersPerDay, { digits: 1, meaning: "loadGoodDown" }),
      makeComparisonRow("workload", "Avg flats/day", baselineMetrics.averages.flatsPerDay, activeMetrics.averages.flatsPerDay, { digits: 1, meaning: "loadGoodDown" }),
      makeComparisonRow("workload", "Avg volume/day", baselineMetrics.averages.volumePerDay, activeMetrics.averages.volumePerDay, { digits: 1, meaning: "loadGoodDown" }),
      makeComparisonRow("workload", "Office time/day", baselineMetrics.averages.officeTimePerDay, activeMetrics.averages.officeTimePerDay, { digits: 2, suffix: "h", meaning: "loadGoodDown" }),
      makeComparisonRow("workload", "Miles/day", baselineMetrics.averages.milesPerDay, activeMetrics.averages.milesPerDay, { digits: 1, meaning: "loadGoodDown" }),
      makeComparisonRow("efficiency", "Volume/hour", baselineMetrics.density.volumePerHour, activeMetrics.density.volumePerHour, { digits: 2, meaning: "efficiencyGoodUp" }),
      makeComparisonRow("efficiency", "Parcels/hour", baselineMetrics.density.parcelsPerHour, activeMetrics.density.parcelsPerHour, { digits: 2, meaning: "efficiencyGoodUp" }),
      makeComparisonRow("efficiency", "Volume/eval hour", baselineMetrics.density.volumePerEvalHour, activeMetrics.density.volumePerEvalHour, { digits: 2, meaning: "efficiencyGoodUp" }),
      makeComparisonRow("efficiency", "Delta hours per 1000 volume", baselineMetrics.density.deltaPer1000Volume, activeMetrics.density.deltaPer1000Volume, { digits: 2, suffix: "h", meaning: "overUnder" }),
      makeComparisonRow("pay", "Eval annual pay", (_a5 = baselineMetrics.profile) == null ? void 0 : _a5.annualSalary, (_b = activeMetrics.profile) == null ? void 0 : _b.annualSalary, { digits: 0, meaning: "efficiencyGoodUp" }),
      makeComparisonRow("pay", "Eval route hours/day", baselineMetrics.evalHoursPerDay, activeMetrics.evalHoursPerDay, { digits: 2, suffix: "h", meaning: "neutral" }),
      makeComparisonRow("pay", "Effective $/hour", baselineMetrics.effectiveHourly, activeMetrics.effectiveHourly, { digits: 2, meaning: "efficiencyGoodUp" })
    ];
    const topDelta = rows.find((row) => row.label === "Avg delta vs eval/day") || null;
    const hrsDelta = rows.find((row) => row.label === "Avg hours/day");
    const volDelta = rows.find((row) => row.label === "Avg volume/day");
    const effDelta = rows.find((row) => row.label === "Volume/hour");
    const deltaDir = ((_c = topDelta == null ? void 0 : topDelta.delta) != null ? _c : 0) < -0.1 ? "improving" : ((_d = topDelta == null ? void 0 : topDelta.delta) != null ? _d : 0) > 0.1 ? "worsening" : "steady";
    const narrative = [
      `Time per day is ${formatSignedMaybe(hrsDelta == null ? void 0 : hrsDelta.delta, 2, "h")} and workload per day is ${formatSignedMaybe(volDelta == null ? void 0 : volDelta.delta, 1)} vs baseline.`,
      `Efficiency (volume/hour) shifted ${formatSignedMaybe(effDelta == null ? void 0 : effDelta.delta, 2)} and over/under evaluation is ${deltaDir} (${formatSignedMaybe(topDelta == null ? void 0 : topDelta.delta, 2, "h/day")}).`,
      `Effective $/hour moved ${formatSignedMaybe((rows.find((r) => r.label === "Effective $/hour") || {}).delta, 2)} (${formatMoney(baselineMetrics.effectiveHourly)} \u2192 ${formatMoney(activeMetrics.effectiveHourly)}).`
    ].join(" ");
    return { rows, narrative, topDelta };
  }
  function buildEvalNarrative(summary) {
    if (!summary) return "No comparison data available.";
    return summary.narrative;
  }
  var evalVolumeShowLastYear = false;
  function buildEvalVolumeShape(rows) {
    var _a5;
    const card = document.getElementById("evalVolumeShapeCard");
    const canvas = document.getElementById("evalVolumeShapeChart");
    const textEl = document.getElementById("evalVolumeShapeText");
    const infoBtn = document.getElementById("evalVolumeShapeInfoBtn");
    const infoEl = document.getElementById("evalVolumeShapeInfo");
    const yearBtn = document.getElementById("evalVolumeShapeYearBtn");
    if (!card || !canvas || !textEl) return;
    if (infoBtn && infoEl) {
      infoBtn.onclick = () => {
        const isOpen = infoEl.style.display !== "none";
        infoEl.style.display = isOpen ? "none" : "";
        infoBtn.setAttribute("aria-expanded", String(!isOpen));
      };
    }
    const destroyChart = () => {
      if (evalVolumeShapeChart && typeof evalVolumeShapeChart.destroy === "function") {
        try {
          evalVolumeShapeChart.destroy();
        } catch (_) {
        }
      }
      evalVolumeShapeChart = null;
    };
    const profiles = getOrderedEvalProfiles();
    if (!Array.isArray(profiles) || profiles.length < 2) {
      card.style.display = "none";
      destroyChart();
      return;
    }
    const activeId = findActiveEvalProfileId() || (USPS_EVAL == null ? void 0 : USPS_EVAL.profileId) || ((_a5 = profiles[profiles.length - 1]) == null ? void 0 : _a5.profileId) || null;
    const activeProfile = getEvalProfileById(activeId) || profiles[profiles.length - 1] || null;
    const priorProfile = activeProfile ? getPreviousEvalProfile(activeProfile.profileId) : null;
    if (!activeProfile || !priorProfile) {
      card.style.display = "none";
      destroyChart();
      return;
    }
    const workedRows = selectWorkedRows(rows || []);
    const weight = CURRENT_LETTER_WEIGHT || 0.33;
    const buildWeeklySeries = (profile) => {
      const { from } = getProfileRange(profile);
      if (!from || !from.isValid) return [];
      const scoped = rowsForEvaluationRange(workedRows, profile).sort((a, b) => String(a.work_date).localeCompare(String(b.work_date)));
      const buckets = /* @__PURE__ */ new Map();
      scoped.forEach((row) => {
        const dt = DateTime.fromISO(row.work_date, { zone: ZONE });
        if (!dt.isValid) return;
        const weekIndex = Math.floor(dt.startOf("day").diff(from.startOf("day"), "days").days / 7) + 1;
        if (weekIndex < 1) return;
        const bucket = buckets.get(weekIndex) || { volume: 0, count: 0 };
        bucket.volume += combinedVolume(+row.parcels || 0, +row.letters || 0, weight);
        bucket.count += 1;
        buckets.set(weekIndex, bucket);
      });
      return Array.from(buckets.entries()).sort((a, b) => a[0] - b[0]).map(([weekIndex, bucket]) => {
        const weekStart = from.startOf("day").plus({ days: (weekIndex - 1) * 7 });
        const weekEnd = weekStart.plus({ days: 6 });
        return {
          weekIndex,
          weekStart: weekStart.toISODate(),
          weekEnd: weekEnd.toISODate(),
          avgVolume: bucket.count ? bucket.volume / bucket.count : null,
          totalVolume: bucket.volume,
          workedDays: bucket.count
        };
      }).filter((point) => Number.isFinite(point.avgVolume));
    };
    const currentSeries = buildWeeklySeries(activeProfile);
    const priorSeries = buildWeeklySeries(priorProfile);
    const activeStart = getProfileRange(activeProfile).from;
    const yearProfile = profiles.find((profile) => {
      const start2 = getProfileRange(profile).from;
      return (start2 == null ? void 0 : start2.isValid) && (activeStart == null ? void 0 : activeStart.isValid) && start2.year === activeStart.year - 1 && start2.month === activeStart.month && (!activeProfile.routeId || profile.routeId === activeProfile.routeId);
    });
    const yearSeries = yearProfile ? buildWeeklySeries(yearProfile) : [];
    if (yearBtn) {
      yearBtn.disabled = !yearSeries.length;
      yearBtn.textContent = !yearSeries.length ? "Last year unavailable" : evalVolumeShowLastYear ? "Hide last year" : "Show last year";
      yearBtn.setAttribute("aria-pressed", String(evalVolumeShowLastYear && !!yearSeries.length));
      yearBtn.title = yearSeries.length ? `Overlay ${getEvalVolumeShapeLabel(yearProfile)}` : "No worked history for the matching evaluation term last year.";
      yearBtn.onclick = () => {
        evalVolumeShowLastYear = !evalVolumeShowLastYear;
        buildEvalVolumeShape(rows);
      };
    }
    const currentByWeek = new Map(currentSeries.map((point) => [point.weekIndex, point]));
    const priorByWeek = new Map(priorSeries.map((point) => [point.weekIndex, point]));
    const currentLastWeek = currentSeries.length ? currentSeries[currentSeries.length - 1].weekIndex : 0;
    const priorLastWeek = priorSeries.length ? priorSeries[priorSeries.length - 1].weekIndex : 0;
    const compareThroughWeek = Math.min(currentLastWeek, priorLastWeek);
    if (!compareThroughWeek) {
      card.style.display = "";
      destroyChart();
      textEl.textContent = "Waiting for worked days in both the current and prior evaluations.";
      return;
    }
    const labels = Array.from({ length: compareThroughWeek }, (_, idx) => `W${idx + 1}`);
    const currentPoints = labels.map((_, idx) => currentByWeek.get(idx + 1) || null);
    const priorPoints = labels.map((_, idx) => priorByWeek.get(idx + 1) || null);
    const yearByWeek = new Map(yearSeries.map((point) => [point.weekIndex, point]));
    const yearPoints = labels.map((_, idx) => yearByWeek.get(idx + 1) || null);
    const formatEvalWeekRange = (point) => {
      const start2 = DateTime.fromISO((point == null ? void 0 : point.weekStart) || "", { zone: ZONE });
      const end2 = DateTime.fromISO((point == null ? void 0 : point.weekEnd) || "", { zone: ZONE });
      if (!start2.isValid || !end2.isValid) return "Date range unavailable";
      return `${start2.toFormat("LLL d")} - ${end2.toFormat("LLL d, yyyy")}`;
    };
    const matchedWeeks = currentPoints.map((currentPoint, idx) => ({
      currentPoint,
      priorPoint: priorPoints[idx]
    })).filter(({ currentPoint, priorPoint }) => currentPoint && priorPoint);
    if (!matchedWeeks.length) {
      textEl.textContent = "Need matching worked weeks in both evaluations.";
    }
    const currentTotalVolume = matchedWeeks.reduce((sum, { currentPoint }) => sum + (currentPoint.totalVolume || 0), 0);
    const currentWorkedDays = matchedWeeks.reduce((sum, { currentPoint }) => sum + (currentPoint.workedDays || 0), 0);
    const priorTotalVolume = matchedWeeks.reduce((sum, { priorPoint }) => sum + (priorPoint.totalVolume || 0), 0);
    const priorWorkedDays = matchedWeeks.reduce((sum, { priorPoint }) => sum + (priorPoint.workedDays || 0), 0);
    const currentAvg = currentWorkedDays ? currentTotalVolume / currentWorkedDays : null;
    const priorAvg = priorWorkedDays ? priorTotalVolume / priorWorkedDays : null;
    const pctDelta = priorAvg > 0 ? (currentAvg - priorAvg) / priorAvg * 100 : null;
    const roundedPct = pctDelta == null ? null : Math.round(pctDelta);
    if (roundedPct == null) {
      textEl.textContent = "Need more evaluation history.";
    } else if (Math.abs(roundedPct) < 1) {
      textEl.textContent = `Current eval is tracking near prior eval cumulatively through week ${compareThroughWeek}.`;
    } else {
      textEl.textContent = `Current eval is ${roundedPct > 0 ? "heavier" : "lighter"} by ${Math.abs(roundedPct)}% cumulatively through week ${compareThroughWeek}.`;
    }
    textEl.textContent += ` Default: ${getEvalVolumeShapeLabel(activeProfile)} vs previous evaluation ${getEvalVolumeShapeLabel(priorProfile)}.`;
    card.style.display = "";
    if (typeof Chart === "undefined") {
      destroyChart();
      return;
    }
    destroyChart();
    evalVolumeShapeChart = new Chart(canvas, {
      type: "line",
      data: {
        labels,
        datasets: [
          ...evalVolumeShowLastYear && yearSeries.length ? [{
            label: `Last year: ${getEvalVolumeShapeLabel(yearProfile)}`,
            data: yearPoints.map((point) => point ? +point.avgVolume.toFixed(1) : null),
            borderColor: "#fbbf24",
            backgroundColor: "rgba(251,191,36,0.15)",
            borderDash: [6, 4],
            pointRadius: 3,
            pointHoverRadius: 5,
            pointHitRadius: 14,
            borderWidth: 2,
            tension: 0.28,
            spanGaps: false,
            evalSeries: "year"
          }] : [],
          {
            evalSeries: "prior",
            label: getEvalVolumeShapeLabel(priorProfile),
            data: priorPoints.map((point) => point ? +point.avgVolume.toFixed(1) : null),
            borderColor: "rgba(255,255,255,0.45)",
            backgroundColor: "rgba(255,255,255,0.18)",
            pointRadius: 3,
            pointHoverRadius: 5,
            pointHitRadius: 14,
            borderWidth: 2,
            tension: 0.28,
            spanGaps: false
          },
          {
            evalSeries: "current",
            label: getEvalVolumeShapeLabel(activeProfile),
            data: currentPoints.map((point) => point ? +point.avgVolume.toFixed(1) : null),
            borderColor: "#7ab8ff",
            backgroundColor: "rgba(122,184,255,0.22)",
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
          mode: "nearest",
          axis: "x",
          intersect: false
        },
        plugins: {
          legend: {
            display: true,
            labels: { boxWidth: 10, boxHeight: 10, color: "#cbd5e1" }
          },
          tooltip: {
            callbacks: {
              title: (items) => {
                const first = items == null ? void 0 : items[0];
                return (first == null ? void 0 : first.label) ? `Evaluation Week ${String(first.label).replace(/^W/, "")}` : "Evaluation week";
              },
              label: (ctx) => {
                if (ctx.raw == null) return `${ctx.dataset.label}: no worked days logged`;
                const val = Number(ctx.raw);
                if (!Number.isFinite(val)) return `${ctx.dataset.label}: \u2014`;
                const points = ctx.dataset.evalSeries === "year" ? yearPoints : ctx.dataset.evalSeries === "prior" ? priorPoints : currentPoints;
                const point = points[ctx.dataIndex];
                const range = formatEvalWeekRange(point);
                const days = (point == null ? void 0 : point.workedDays) || 0;
                return [
                  `${ctx.dataset.label}: ${val.toFixed(1)} vol/day`,
                  `${range} \xB7 ${days} worked day(s)`
                ];
              }
            }
          }
        },
        scales: {
          x: {
            ticks: { color: "#94a3b8", maxRotation: 0, autoSkip: true, maxTicksLimit: 8 },
            grid: { display: false }
          },
          y: {
            ticks: {
              color: "#94a3b8",
              callback: (value) => `${value}`
            },
            grid: { color: "rgba(148, 163, 184, 0.12)" }
          }
        }
      }
    });
  }
  function computeEvaluationProgress(profile) {
    if (!profile) return { hasActiveWindow: false };
    const today = DateTime.now().setZone(ZONE).startOf("day");
    const { from, to } = getProfileRange(profile);
    if (!from || !to || !from.isValid || !to.isValid) return { hasActiveWindow: false };
    const hasActiveWindow = today >= from && today <= to;
    if (!hasActiveWindow) {
      return { hasActiveWindow: false, start: from, end: to };
    }
    const totalDays = Math.max(1, Math.floor(to.diff(from, "days").days) + 1);
    const elapsedDays = Math.max(0, Math.floor(today.diff(from, "days").days) + 1);
    const remainingDays = Math.max(0, totalDays - elapsedDays);
    const progressPct = elapsedDays / totalDays * 100;
    return { hasActiveWindow: true, start: from, end: to, totalDays, elapsedDays, remainingDays, progressPct, today };
  }
  function computeTwoWeekBlock(progress) {
    if (!(progress == null ? void 0 : progress.hasActiveWindow) || !progress.start || !progress.today) return null;
    const daysFromStart = Math.max(0, Math.floor(progress.today.diff(progress.start, "days").days));
    const blockNumber = Math.floor(daysFromStart / 14) + 1;
    const blockStart = progress.start.plus({ days: (blockNumber - 1) * 14 }).startOf("day");
    const theoreticalEnd = blockStart.plus({ days: 13 }).endOf("day");
    const blockEnd = theoreticalEnd > progress.end ? progress.end : theoreticalEnd;
    const daysRemaining = Math.max(0, Math.floor(blockEnd.diff(progress.today, "days").days));
    const nextCheck = blockEnd < progress.end ? blockEnd.plus({ days: 1 }).startOf("day") : null;
    return { blockNumber, blockStart, blockEnd, daysRemaining, nextCheck };
  }
  function renderEvalTrendList(container, profiles, rows, options = {}) {
    if (!container) return;
    const ordered = [...profiles || []].sort((a, b) => getEvalProfileSortValue(a) - getEvalProfileSortValue(b)).slice(-6);
    if (!ordered.length) {
      container.innerHTML = '<li><span>No evaluation history yet.</span><span class="num eval-neutral">\u2014</span></li>';
      return;
    }
    const items = ordered.map((profile) => {
      const metrics = computeWindowMetrics(profile, rows, { last14: !!options.last14, baselineFallbackToWindow: false });
      const label = getEvalProfileDisplayName(profile);
      const delta = formatSignedMaybe(metrics.avgDeltaHoursPerDay, 2, "h/day");
      const eff = formatMoney(metrics.effectiveHourly);
      return `<li><span>${label}</span><span class="num ${metricClassByDelta(metrics.avgDeltaHoursPerDay, "overUnder")}">${delta} \u2022 ${eff}</span></li>`;
    });
    container.innerHTML = items.join("");
  }
  function renderEvalList(container, items) {
    if (!container) return;
    container.innerHTML = items.map((item) => `
      <li>
        <span>${item.label}</span>
        <span class="num ${item.cls || "eval-neutral"}">${item.value}</span>
      </li>
    `).join("");
  }
  var FLAGS = loadFlags();
  var evalCompareState = {
    activeId: null,
    compareEnabled: false,
    compareId: null,
    last14: false
  };
  var evalVolumeShapeChart = null;
  var parserChart = null;
  var sleepTrendChart = null;
  var sleepWeekdayChart = null;
  var drinkWeekdayChart = null;
  var $ = (id) => document.getElementById(id);
  var dConn = $("dConn");
  var dAuth = $("dAuth");
  var dWrite = $("dWrite");
  function updateModelScopeBadge() {
    const el = document.getElementById("modelScopeBadge");
    if (!el) return;
    const scope = getModelScope();
    const isRolling = scope !== "all";
    el.classList.toggle("all", !isRolling);
    el.innerHTML = `<span class="dot" aria-hidden="true"></span>${isRolling ? "Rolling \xB7 120d" : "All-time"}`;
  }
  function rowsForModelScope(allRows2) {
    const rows = Array.isArray(allRows2) ? allRows2 : [];
    const scope = getModelScope();
    const cutoff = DateTime.now().setZone(ZONE).minus({ days: 120 }).startOf("day");
    const base = scope !== "rolling" ? rows : rows.filter((r) => {
      try {
        if (!r || !r.work_date) return false;
        const d = DateTime.fromISO(r.work_date, { zone: ZONE });
        return d >= cutoff;
      } catch (_) {
        return false;
      }
    });
    if (!(PEAK_SEASON == null ? void 0 : PEAK_SEASON.excludeFromModel) || !PEAK_SEASON.from || !PEAK_SEASON.to) return base;
    return base.filter((r) => !isPeakSeasonDate(r.work_date));
  }
  (function initModelScopeUI() {
    const el = document.getElementById("modelScope");
    if (!el) return;
    el.value = getModelScope();
    el.addEventListener("change", () => {
      setModelScope(el.value);
      updateModelScopeBadge();
      rebuildAll();
    });
  })();
  (function() {
    const d = DateTime.now().setZone(ZONE);
    const el = document.getElementById("headerDate");
    if (el) el.textContent = d.toFormat("MMM d, yyyy");
    const ver = document.getElementById("verTag");
    if (ver) ver.textContent = "v" + d.toFormat("yyyy-MM-dd");
    updateModelScopeBadge();
  })();
  function renderUspsEvalTag() {
    try {
      const tag = document.getElementById("uspsEvalTag");
      if (!tag) return;
      if (!FLAGS.uspsEval) {
        tag.style.display = "none";
        return;
      }
      const cfg = USPS_EVAL || loadEval();
      $("evalRouteLabel").textContent = cfg.routeId || "\u2014";
      $("evalEvalCode").textContent = cfg.evalCode || "\u2014";
      $("evalBoxes").textContent = (cfg.boxes != null ? cfg.boxes : "\u2014") + " boxes";
      $("evalSalary").textContent = (cfg.annualSalary != null ? "$" + Number(cfg.annualSalary).toLocaleString() : "\u2014") + "/yr";
      const hp = cfg.hoursPerDay != null ? cfg.hoursPerDay : "\u2014";
      const oh = cfg.officeHoursPerDay != null ? cfg.officeHoursPerDay : "\u2014";
      $("evalHours").textContent = `${hp}h (${oh} office)`;
      tag.style.display = "block";
      tag.onclick = () => {
        var _a5;
        return (_a5 = document.getElementById("btnSettings")) == null ? void 0 : _a5.click();
      };
    } catch (_) {
    }
  }
  async function renderTomorrowForecast() {
    try {
      const container = document.querySelector("#forecastBadgeContainer") || document.body;
      const showMessage = ({ title = "\u{1F324} Tomorrow\u2019s Forecast", msg = "", routeForecast = null } = {}) => {
        if (!container) return;
        const existingBadges = container.querySelectorAll(".forecast-badge");
        existingBadges.forEach((node) => node.remove());
        const forecastBadge = document.createElement("div");
        forecastBadge.className = "forecast-badge";
        const titleEl = document.createElement("h3");
        titleEl.textContent = title;
        const bodyEl = document.createElement("p");
        bodyEl.textContent = msg;
        forecastBadge.appendChild(titleEl);
        forecastBadge.appendChild(bodyEl);
        if (routeForecast) {
          const routeEl = document.createElement("p");
          routeEl.className = "muted";
          routeEl.style.marginTop = "8px";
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
      if (plan.shouldSyncBeforeRender && CURRENT_USER_ID) {
        try {
          await syncForecastSnapshotsFromSupabase(sb, CURRENT_USER_ID, { silent: true });
        } catch (err) {
          console.warn("renderTomorrowForecast: snapshot sync failed, using local cache", err);
        }
      }
      if (plan.iso && plan.message !== "Forecast unavailable") {
        storeForecastSnapshot(plan.iso, plan.message);
      }
      if (plan.shouldPersistRemote && CURRENT_USER_ID && plan.iso && plan.targetDow != null) {
        try {
          await saveForecastSnapshot({
            iso: plan.iso,
            weekday: plan.targetDow,
            totalTime: null,
            officeTime: null,
            endTime: null,
            tags: readTagHistoryForIso(plan.iso),
            user_id: CURRENT_USER_ID
          }, { supabaseClient: sb, silent: true });
        } catch (err) {
          console.warn("saveForecastSnapshot (remote) failed", err);
        }
      }
      showMessage({ title: plan.title, msg: plan.message, routeForecast: getPreShiftRouteForecast(plan.iso, now) });
    } catch (err) {
      console.warn("renderTomorrowForecast failed", err);
    }
  }
  window.renderTomorrowForecast = renderTomorrowForecast;
  function getPreShiftRouteForecast(targetIso, now = DateTime.now().setZone(ZONE)) {
    try {
      const target = DateTime.fromISO(targetIso || "", { zone: ZONE });
      if (!target.isValid || target.weekday > 5) return null;
      const targetHasEntry = (allRows || []).some((row) => (row == null ? void 0 : row.work_date) === targetIso && row.status !== "off" && hasMeaningfulWorkedData(row, targetIso));
      if (targetHasEntry) return null;
      const existing = loadPreShiftRouteForecasts().find((snapshot) => (snapshot == null ? void 0 : snapshot.iso) === targetIso) || null;
      if (existing) return existing;
      if (!(now.hour >= 20 || now.hour < 8)) return null;
      const model = getResidualModel((allRows || []).filter((row) => row && row.status !== "off"));
      const forecast = buildPreShiftRouteForecast(allRows || [], { targetIso, model, now });
      return forecast ? savePreShiftRouteForecast(forecast) : null;
    } catch (_err) {
      return null;
    }
  }
  renderUspsEvalTag();
  renderVacationRanges();
  (async () => {
    var _a5;
    const session = await authReadyPromise;
    CURRENT_USER_ID = ((_a5 = session == null ? void 0 : session.user) == null ? void 0 : _a5.id) || null;
    if (window.__sb && CURRENT_USER_ID) {
      try {
        await syncForecastSnapshotsFromSupabase(window.__sb, CURRENT_USER_ID, { silent: true });
      } catch (e) {
        console.warn("[Forecast] Snapshot sync failed:", e);
      }
    }
    renderTomorrowForecast();
  })();
  function getLastNonEmptyWeek(rows, now, { excludeVacation = true } = {}) {
    const worked = (rows || []).filter((r) => normalizeHoursValue(r.hours) > 0);
    const weeksToScan = 12;
    const inRange = (r, from, to) => {
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      return d >= from && d <= to;
    };
    for (let w = 1; w <= weeksToScan; w++) {
      const start2 = startOfWeekMonday(now.minus({ weeks: w }));
      const end2 = endOfWeekSunday2(now.minus({ weeks: w }));
      const bucket = worked.filter((r) => inRange(r, start2, end2) && (!excludeVacation || !isVacationDate(r.work_date)));
      if (bucket.length) return { start: start2, end: end2, rows: bucket };
    }
    const fallbackStart = startOfWeekMonday(now.minus({ weeks: 1 }));
    const fallbackEnd = endOfWeekSunday2(now.minus({ weeks: 1 }));
    return {
      start: fallbackStart,
      end: fallbackEnd,
      rows: worked.filter((r) => inRange(r, fallbackStart, fallbackEnd))
    };
  }
  function vacMark(iso) {
    return iso && isVacationDate(iso) ? '<sup class="vac-mark" title="Vacation day">v</sup>' : "";
  }
  function vacGlyph(iso) {
    return iso && isVacationDate(iso) ? " (Vacation)" : "";
  }
  function isHolidayMarked(row) {
    if (!row) return false;
    const text = String(row.weather_json || "");
    return /\bHoliday\b/i.test(text);
  }
  function ensurePostHolidayTags(rows) {
    if (!Array.isArray(rows)) return rows;
    try {
      const holidayOff = new Set(
        rows.filter((r) => r && r.status === "off" && isHolidayMarked(r)).map((r) => r.work_date).filter(Boolean)
      );
      const sorted = [...rows].filter((r) => r && r.work_date).sort((a, b) => a.work_date.localeCompare(b.work_date));
      const history = Array.from({ length: 7 }, () => ({ count: 0, parcels: 0, letters: 0, routeMinutes: 0 }));
      sorted.forEach((r) => {
        try {
          if (!r || r.status === "off") return;
          const dt = DateTime.fromISO(r.work_date, { zone: ZONE });
          if (!dt.isValid) return;
          const dow = dt.weekday % 7;
          const hist = history[dow];
          const baselineParcels = hist.count ? hist.parcels / hist.count : null;
          const baselineLetters = hist.count ? hist.letters / hist.count : null;
          const baselineRoute = hist.count ? hist.routeMinutes / hist.count : null;
          const parcels2 = +r.parcels || 0;
          const letters2 = +r.letters || 0;
          const routeMinutes = routeAdjustedMinutes(r);
          const prevIso = dt.minus({ days: 1 }).toISODate();
          const followsHoliday = prevIso && holidayOff.has(prevIso);
          let flagged = false;
          let context = null;
          if (followsHoliday) {
            const ratio = (a, b) => b && b > 0 ? a / b : null;
            const ratioParcels = ratio(parcels2, baselineParcels);
            const ratioLetters = ratio(letters2, baselineLetters);
            const ratioRoute = ratio(routeMinutes, baselineRoute);
            const overParcels = ratioParcels != null && ratioParcels >= 1.25;
            const overLetters = ratioLetters != null && ratioLetters >= 1.25;
            const overRoute = ratioRoute != null && ratioRoute >= 1.15;
            flagged = overParcels || overLetters || overRoute;
            if (flagged) {
              context = {
                baselineParcels,
                baselineLetters,
                baselineRouteMinutes: baselineRoute,
                parcels: parcels2,
                letters: letters2,
                routeMinutes,
                ratioParcels,
                ratioLetters,
                ratioRoute,
                prevHoliday: prevIso,
                sampleSize: hist.count
              };
            }
          }
          if (flagged) {
            if (!Array.isArray(r._tags)) r._tags = [];
            if (!r._tags.includes("post_holiday")) r._tags.push("post_holiday");
            if (!r._tags.includes("holiday_catchup")) r._tags.push("holiday_catchup");
            r._holidayCatchup = context;
            r._weightHints = Object.assign({}, r._weightHints, { holidayCatchup: { recommended: 0.65 } });
            const base = String(r.weather_json || "").trim();
            if (!/Reason:\s*Post-Holiday/i.test(base)) {
              r.weather_json = base ? `${base} \xB7 Reason: Post-Holiday` : "Reason: Post-Holiday";
            }
          }
          if (parcels2 > 0 || letters2 > 0 || routeMinutes > 0) {
            hist.count += 1;
            hist.parcels += parcels2;
            hist.letters += letters2;
            hist.routeMinutes += routeMinutes;
          }
        } catch (_) {
        }
      });
    } catch (_) {
    }
    return rows;
  }
  function hasTag(row, tag) {
    return !!(row && Array.isArray(row._tags) && row._tags.includes(tag));
  }
  function summarizeHolidayCatchups(rows) {
    const stats = { count: 0, addedMinutes: 0, avgRouteRatio: null };
    const ratios = [];
    (rows || []).forEach((row) => {
      if (!hasTag(row, "holiday_catchup")) return;
      stats.count++;
      const ctx = (row == null ? void 0 : row._holidayCatchup) || {};
      if (ctx.routeMinutes != null && ctx.baselineRouteMinutes != null) {
        const delta = Math.max(0, ctx.routeMinutes - ctx.baselineRouteMinutes);
        stats.addedMinutes += delta;
      }
      if (ctx.ratioRoute != null && isFinite(ctx.ratioRoute)) ratios.push(ctx.ratioRoute);
    });
    if (ratios.length) {
      const total = ratios.reduce((sum, val) => sum + val, 0);
      stats.avgRouteRatio = total / ratios.length;
    }
    return stats;
  }
  function isHolidayDownweightEnabled() {
    try {
      return localStorage.getItem(RESIDUAL_WEIGHT_PREF_KEY) === "1";
    } catch (_) {
      return false;
    }
  }
  function setHolidayDownweightEnabled(on) {
    try {
      localStorage.setItem(RESIDUAL_WEIGHT_PREF_KEY, on ? "1" : "0");
    } catch (_) {
    }
  }
  function getResidualWeighting() {
    const enabled = isHolidayDownweightEnabled();
    if (!enabled) return { enabled: false, fn: null };
    const fn = (row) => {
      var _a5, _b;
      if (!row) return 1;
      if (!hasTag(row, "holiday_catchup")) return 1;
      const hint = (_b = (_a5 = row._weightHints) == null ? void 0 : _a5.holidayCatchup) == null ? void 0 : _b.recommended;
      if (Number.isFinite(hint) && hint > 0 && hint <= 1) return hint;
      return 0.65;
    };
    return { enabled: true, fn };
  }
  var aiSummary = null;
  function updateAiSummaryAvailability() {
    try {
      aiSummary == null ? void 0 : aiSummary.updateAvailability();
    } catch (_) {
    }
  }
  var diagnosticsFeature = createDiagnostics({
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
      try {
        localStorage.setItem("routeStats.letterWeight", String(CURRENT_LETTER_WEIGHT));
      } catch (_) {
      }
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
  var {
    buildDiagnostics,
    buildDayCompare,
    buildVolumeLeaderboard,
    triggerTagDismissForIso,
    fitVolumeTimeModel: fitVolumeTimeModel2,
    getResidualModel,
    getLatestDiagnosticsContext,
    resetDiagnosticsCache
  } = diagnosticsFeature;
  var chartsFeature = createCharts({
    getFlags: () => FLAGS,
    filterRowsForView,
    vacGlyph,
    routeAdjustedHours,
    boxholderAdjMinutes,
    getLastNonEmptyWeek,
    buildDayCompare
  });
  var {
    buildCharts,
    buildMonthlyGlance,
    buildMixViz,
    buildOfficeCompare,
    buildQuickFilter
  } = chartsFeature;
  var sb = createSupabaseClient();
  try {
    window.__sbClient = sb;
  } catch (_) {
  }
  var authReadyPromise = handleAuthCallback(sb);
  authReadyPromise.then((session) => {
    if (session == null ? void 0 : session.user) {
      CURRENT_USER_ID = session.user.id;
      dAuth.textContent = "Session";
      ensureUserSettingsSync();
    }
  }).catch(() => {
  });
  (async () => {
    const isRecoveryLink = /type=recovery/i.test(window.location.hash);
    if (!isRecoveryLink) return;
    const session = await authReadyPromise;
    if (!session) return;
    try {
      const p1 = prompt("Enter a new password (6+ characters)");
      if (p1 && p1.length >= 6) {
        const { error: uerr } = await sb.auth.updateUser({ password: p1 });
        if (uerr) alert("Update failed: " + uerr.message);
        else alert("Password updated. You can now sign in normally.");
      } else {
        alert("Password must be at least 6 characters.");
      }
    } catch (e) {
      console.warn("Auth callback error", e);
    }
  })();
  (async () => {
    try {
      await fetch(SUPABASE_URL, { mode: "no-cors" });
      dConn.textContent = "Connected";
    } catch (e) {
      dConn.textContent = "Error";
    }
  })();
  (async function ensureSession() {
    const { data: { session } } = await sb.auth.getSession();
    const hasSession = !!session;
    if (!hasSession) {
      dAuth.textContent = "No session";
      return;
    }
    const { data: { user } } = await sb.auth.getUser();
    dAuth.textContent = user ? "Session" : "No session";
    if (user) {
      CURRENT_USER_ID = user.id;
      ensureUserSettingsSync();
    }
  })();
  var linkBtn = $("linkBtn");
  var linkDlg = $("linkDlg");
  var sendLink = $("sendLink");
  var email = $("email");
  linkBtn.addEventListener("click", () => linkDlg.showModal());
  sendLink.addEventListener("click", async (e) => {
    e.preventDefault();
    const redirectTo = location.origin + location.pathname;
    const { error } = await sb.auth.signInWithOtp({ email: email.value, options: { emailRedirectTo: redirectTo } });
    if (error) alert(error.message);
    else {
      alert("Check your email for the magic link.");
      linkDlg.close();
    }
  });
  $("signOut").addEventListener("click", () => sb.auth.signOut().then(() => location.reload()));
  var signInBtn = $("signInBtn");
  var pwDlg = $("pwDlg");
  var loginEmail = $("loginEmail");
  var loginPass = $("loginPass");
  var doLogin = $("doLogin");
  var doSignup = $("doSignup");
  var authMsg = $("authMsg");
  signInBtn == null ? void 0 : signInBtn.addEventListener("click", () => {
    authMsg.textContent = "";
    loginEmail.value = loginEmail.value || "";
    loginPass.value = "";
    pwDlg.showModal();
  });
  doLogin == null ? void 0 : doLogin.addEventListener("click", async (e) => {
    e.preventDefault();
    authMsg.textContent = "Signing in\u2026";
    const { error } = await sb.auth.signInWithPassword({
      email: (loginEmail.value || "").trim(),
      password: loginPass.value || ""
    });
    if (error) {
      if (/Email not confirmed/i.test(error.message)) authMsg.textContent = "Email not confirmed. Use reset link or check your inbox.";
      else if (/Invalid login credentials/i.test(error.message)) authMsg.textContent = "Invalid email or password. Try Reset or Create Account.";
      else authMsg.textContent = "Error: " + error.message;
      return;
    }
    authMsg.textContent = "Signed in!";
    pwDlg.close();
    const rows = await fetchEntries();
    allRows = rows;
    rebuildAll();
  });
  doSignup == null ? void 0 : doSignup.addEventListener("click", async () => {
    authMsg.textContent = "Creating account\u2026";
    const { error } = await sb.auth.signUp({
      email: (loginEmail.value || "").trim(),
      password: loginPass.value || ""
    });
    authMsg.textContent = error ? "Error: " + error.message : "Account created. If email confirmation is on, check your inbox, then Sign In.";
  });
  var setPwBtn = $("setPwBtn");
  var setPwDlg = $("setPwDlg");
  var newPass = $("newPass");
  var newPass2 = $("newPass2");
  var setPwMsg = $("setPwMsg");
  var doSetPw = $("doSetPw");
  setPwBtn == null ? void 0 : setPwBtn.addEventListener("click", () => {
    setPwMsg.textContent = "";
    newPass.value = "";
    newPass2.value = "";
    setPwDlg.showModal();
  });
  doSetPw == null ? void 0 : doSetPw.addEventListener("click", async (e) => {
    e.preventDefault();
    const p1 = newPass.value || "";
    const p2 = newPass2.value || "";
    if (p1.length < 6) {
      setPwMsg.textContent = "Password must be at least 6 characters.";
      return;
    }
    if (p1 !== p2) {
      setPwMsg.textContent = "Passwords do not match.";
      return;
    }
    setPwMsg.textContent = "Updating\u2026";
    const { error } = await sb.auth.updateUser({ password: p1 });
    if (error) {
      setPwMsg.textContent = "Error: " + error.message;
      return;
    }
    setPwMsg.textContent = "Password set! You can now sign in anywhere.";
    setTimeout(() => setPwDlg.close(), 600);
  });
  var settingsDlg = document.getElementById("settingsDlg");
  var btnSettings = document.getElementById("btnSettings");
  var modelScopeSelect = document.getElementById("modelScope");
  var themeSelect = document.getElementById("themeSelect");
  var flagWeekdayTicks = document.getElementById("flagWeekdayTicks");
  var flagProgressivePills = document.getElementById("flagProgressivePills");
  var flagMonthlyGlance = document.getElementById("flagMonthlyGlance");
  var flagHolidayAdjust = document.getElementById("flagHolidayAdjust");
  var flagTrendPills = document.getElementById("flagTrendPills");
  var flagSameRangeTotals = document.getElementById("flagSameRangeTotals");
  var flagHeadlineDigest = document.getElementById("flagHeadlineDigest");
  var flagMixViz = document.getElementById("flagMixViz");
  var flagInsightStrip = document.getElementById("flagInsightStrip");
  var flagBaselineCompare = document.getElementById("flagBaselineCompare");
  var flagQuickEntry = document.getElementById("flagQuickEntry");
  var flagSmartSummary = document.getElementById("flagSmartSummary");
  var flagDayCompare = document.getElementById("flagDayCompare");
  var flagUspsEval = document.getElementById("flagUspsEval");
  var flagSleepDrink = document.getElementById("flagSleepDrink");
  var settingsEmaRate = document.getElementById("settingsEmaRate");
  if (themeSelect) {
    themeSelect.value = CURRENT_THEME;
  }
  var evalRouteId = document.getElementById("evalRouteId");
  var evalCode = document.getElementById("evalCode");
  var evalBoxesIn = document.getElementById("evalBoxesIn");
  var evalStopsIn = document.getElementById("evalStopsIn");
  var evalHoursIn = document.getElementById("evalHoursIn");
  var evalOfficeHoursIn = document.getElementById("evalOfficeHoursIn");
  var evalSalaryIn = document.getElementById("evalSalaryIn");
  var evalWorkDaysYearIn = document.getElementById("evalWorkDaysYearIn");
  var evalProfileSelect = document.getElementById("evalProfileSelect");
  var evalProfileAddBtn = document.getElementById("evalProfileAdd");
  var evalProfileDeleteBtn = document.getElementById("evalProfileDelete");
  var evalProfileLabelInput = document.getElementById("evalProfileLabel");
  var evalEffectiveFromInput = document.getElementById("evalEffectiveFrom");
  var evalEffectiveToInput = document.getElementById("evalEffectiveTo");
  var vacFrom = document.getElementById("vacFrom");
  var vacTo = document.getElementById("vacTo");
  var vacAdd = document.getElementById("vacAdd");
  var vacRangesEl = document.getElementById("vacRanges");
  var peakFrom = document.getElementById("peakFrom");
  var peakTo = document.getElementById("peakTo");
  var peakExclude = document.getElementById("peakExclude");
  var peakClear = document.getElementById("peakClear");
  var saveSettings = document.getElementById("saveSettings");
  var settingsOpenAiKey = document.getElementById("settingsOpenAiKey");
  var clearOpenAiKeyBtn = document.getElementById("clearOpenAiKey");
  var aiSummaryCard = document.getElementById("aiSummaryCard");
  var aiSummaryBtn = document.getElementById("generateAiSummary");
  var toggleAiSummaryBtn = document.getElementById("toggleAiSummary");
  var aiSummaryHint = document.getElementById("aiSummaryHint");
  var aiSummaryStatus = document.getElementById("aiSummaryStatus");
  var aiSummaryOutput = document.getElementById("aiSummaryOutput");
  var aiSummaryContent = document.getElementById("aiSummaryContent");
  var tokenUsageCard = document.getElementById("tokenUsageCard");
  var tokenTodayEl = document.getElementById("token-today");
  var tokenWeekEl = document.getElementById("token-week");
  var tokenMonthEl = document.getElementById("token-month");
  var tokenLimitEl = document.getElementById("token-limit");
  var tokenBarFill = document.getElementById("token-bar-fill");
  var tokenBarNote = document.getElementById("token-bar-note");
  var tokenTodayInput = document.getElementById("tokenUsageToday");
  var tokenWeekInput = document.getElementById("tokenUsageWeek");
  var tokenMonthInput = document.getElementById("tokenUsageMonth");
  var tokenLimitInput = document.getElementById("tokenUsageLimit");
  var aiPromptTextarea = document.getElementById("aiSummaryBasePrompt");
  var evalCompareCard = document.getElementById("evalCompareCard");
  var evalWindowPrimary = document.getElementById("evalWindowPrimary");
  var evalWindowRecent14 = document.getElementById("evalWindowRecent14");
  var evalCompareToggle = document.getElementById("evalCompareToggle");
  var evalCompareControls = document.getElementById("evalCompareControls");
  var evalWindowCompare = document.getElementById("evalWindowCompare");
  var evalCompareClose = document.getElementById("evalCompareClose");
  var evalCompareSummary = document.getElementById("evalCompareSummary");
  var evalSingleDashboard = document.getElementById("evalSingleDashboard");
  var evalPrimaryDelta = document.getElementById("evalPrimaryDelta");
  var evalPrimaryMeta = document.getElementById("evalPrimaryMeta");
  var evalSingleGrid = document.getElementById("evalSingleGrid");
  var evalCompareDashboard = document.getElementById("evalCompareDashboard");
  var evalComparePrimaryDelta = document.getElementById("evalComparePrimaryDelta");
  var evalComparePrimaryMeta = document.getElementById("evalComparePrimaryMeta");
  var evalPaneA = document.getElementById("evalPaneA");
  var evalPaneB = document.getElementById("evalPaneB");
  var evalPaneDelta = document.getElementById("evalPaneDelta");
  var evalCompareNarrative = document.getElementById("evalCompareNarrative");
  var evalTrendList = document.getElementById("evalTrendList");
  var yearlySummaryCard = document.getElementById("yearlySummaryCard");
  var yearlySummaryYear = document.getElementById("yearlySummaryYear");
  var yearlySummaryIncludePeak = document.getElementById("yearlySummaryIncludePeak");
  var yearlySummaryStats = document.getElementById("yearlySummaryStats");
  var parserCard = document.getElementById("parserCard");
  var parserGranularity = document.getElementById("parserGranularity");
  var parserCount = document.getElementById("parserCount");
  var parserView = document.getElementById("parserView");
  var parserIncludePeak = document.getElementById("parserIncludePeak");
  var parserShowParcels = document.getElementById("parserShowParcels");
  var parserShowLetters = document.getElementById("parserShowLetters");
  var parserShowHours = document.getElementById("parserShowHours");
  var parserShowEfficiency = document.getElementById("parserShowEfficiency");
  var parserNote = document.getElementById("parserNote");
  var parserChartCanvas = document.getElementById("parserChart");
  var sleepDrinkCard = document.getElementById("sleepDrinkCard");
  var sleepDrinkNote = document.getElementById("sleepDrinkNote");
  var drinkWeekBadge = document.getElementById("drinkWeekBadge");
  var drinkWeekMeta = document.getElementById("drinkWeekMeta");
  var sleepWeekBadge = document.getElementById("sleepWeekBadge");
  var sleepWeekMeta = document.getElementById("sleepWeekMeta");
  var sleepRecentBadge = document.getElementById("sleepRecentBadge");
  var sleepRecentMeta = document.getElementById("sleepRecentMeta");
  var sleepTrendCanvas = document.getElementById("sleepTrendChart");
  var sleepWeekdayCanvas = document.getElementById("sleepWeekdayChart");
  var drinkWeekdayCanvas = document.getElementById("drinkWeekdayChart");
  var CURRENT_USER_ID = null;
  (async () => {
    var _a5;
    try {
      const { data } = await sb.auth.getUser();
      CURRENT_USER_ID = ((_a5 = data == null ? void 0 : data.user) == null ? void 0 : _a5.id) || null;
    } catch (_) {
      CURRENT_USER_ID = null;
    }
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
  btnSettings == null ? void 0 : btnSettings.addEventListener("click", () => {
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
    try {
      populateEvalProfileSelectUI(USPS_EVAL == null ? void 0 : USPS_EVAL.profileId);
    } catch (_) {
    }
    try {
      const v = VACATION || loadVacation();
      const last = (v.ranges || [])[(v.ranges || []).length - 1];
      if (vacFrom) vacFrom.value = (last == null ? void 0 : last.from) || "";
      if (vacTo) vacTo.value = (last == null ? void 0 : last.to) || "";
    } catch (_) {
    }
    try {
      const p = PEAK_SEASON || loadPeakSeason();
      if (peakFrom) peakFrom.value = (p == null ? void 0 : p.from) || "";
      if (peakTo) peakTo.value = (p == null ? void 0 : p.to) || "";
      if (peakExclude) peakExclude.checked = !!(p == null ? void 0 : p.excludeFromModel);
    } catch (_) {
    }
    try {
      if (settingsEmaRate) {
        const stored = localStorage.getItem(SECOND_TRIP_EMA_KEY);
        settingsEmaRate.value = stored != null ? stored : (secondTripEmaInput == null ? void 0 : secondTripEmaInput.value) || "";
      }
    } catch (_) {
    }
    if (settingsOpenAiKey) {
      settingsOpenAiKey.value = getOpenAiKey() || "";
    }
    if (aiPromptTextarea) {
      aiPromptTextarea.value = getAiBasePrompt(DEFAULT_AI_BASE_PROMPT);
      aiPromptTextarea.placeholder = DEFAULT_AI_BASE_PROMPT;
    }
    aiSummary.populateTokenInputs(loadTokenUsage());
    renderVacationRanges();
    settingsDlg.showModal();
  });
  peakClear == null ? void 0 : peakClear.addEventListener("click", () => {
    if (peakFrom) peakFrom.value = "";
    if (peakTo) peakTo.value = "";
    if (peakExclude) peakExclude.checked = false;
    PEAK_SEASON = { from: "", to: "", excludeFromModel: false };
    savePeakSeason(PEAK_SEASON);
    updateModelScopeBadge();
  });
  evalProfileSelect == null ? void 0 : evalProfileSelect.addEventListener("change", () => {
    const nextId = evalProfileSelect.value;
    applyEvalProfileToInputs(nextId);
    if (evalProfileDeleteBtn) {
      evalProfileDeleteBtn.disabled = ((EVAL_PROFILES == null ? void 0 : EVAL_PROFILES.length) || 0) <= 1;
    }
  });
  evalProfileAddBtn == null ? void 0 : evalProfileAddBtn.addEventListener("click", () => {
    var _a5, _b, _c, _d, _e, _f;
    try {
      const base = getEvalProfileById(evalProfileSelect == null ? void 0 : evalProfileSelect.value) || USPS_EVAL || {};
      const newProfile = createEvalProfile({
        label: `Evaluation ${((EVAL_PROFILES == null ? void 0 : EVAL_PROFILES.length) || 0) + 1}`,
        routeId: base.routeId || "R1",
        evalCode: base.evalCode || "",
        boxes: (_a5 = base.boxes) != null ? _a5 : null,
        stops: (_b = base.stops) != null ? _b : null,
        hoursPerDay: (_c = base.hoursPerDay) != null ? _c : null,
        officeHoursPerDay: (_d = base.officeHoursPerDay) != null ? _d : null,
        annualSalary: (_e = base.annualSalary) != null ? _e : null,
        evalDaysPerYear: (_f = base.evalDaysPerYear) != null ? _f : null,
        effectiveFrom: null,
        effectiveTo: null
      });
      saveEval(newProfile);
      syncEvalGlobals();
      populateEvalProfileSelectUI(newProfile.profileId);
      applyEvalProfileToInputs(newProfile.profileId);
      buildEvalCompare(allRows || []);
      scheduleUserSettingsSave();
    } catch (_) {
    }
  });
  evalProfileDeleteBtn == null ? void 0 : evalProfileDeleteBtn.addEventListener("click", () => {
    var _a5;
    const id = evalProfileSelect == null ? void 0 : evalProfileSelect.value;
    if (!id) return;
    if (((EVAL_PROFILES == null ? void 0 : EVAL_PROFILES.length) || 0) <= 1) {
      alert("At least one evaluation profile is required.");
      return;
    }
    if (!confirm("Delete this evaluation profile? You can recreate it later if needed.")) return;
    deleteEvalProfile(id);
    syncEvalGlobals();
    const fallbackId = (USPS_EVAL == null ? void 0 : USPS_EVAL.profileId) || EVAL_PROFILES && ((_a5 = EVAL_PROFILES[0]) == null ? void 0 : _a5.profileId) || null;
    populateEvalProfileSelectUI(fallbackId);
    applyEvalProfileToInputs(fallbackId);
    buildEvalCompare(allRows || []);
    scheduleUserSettingsSave();
  });
  saveSettings == null ? void 0 : saveSettings.addEventListener("click", (e) => {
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
    try {
      const selectedId = (evalProfileSelect == null ? void 0 : evalProfileSelect.value) || (USPS_EVAL == null ? void 0 : USPS_EVAL.profileId) || null;
      const updated = collectEvalFormValues(selectedId);
      saveEval(updated);
      syncEvalGlobals();
      USPS_EVAL = getEvalProfileById(updated.profileId) || updated;
      populateEvalProfileSelectUI(USPS_EVAL == null ? void 0 : USPS_EVAL.profileId);
      if (!evalCompareState.activeId || evalCompareState.activeId === selectedId) {
        evalCompareState.activeId = (USPS_EVAL == null ? void 0 : USPS_EVAL.profileId) || selectedId || evalCompareState.activeId;
      }
    } catch (_) {
    }
    try {
      const f = vacFrom == null ? void 0 : vacFrom.value;
      const t = vacTo == null ? void 0 : vacTo.value;
      if (f && t) addVacationRange(f, t);
      if (vacFrom) vacFrom.value = "";
      if (vacTo) vacTo.value = "";
    } catch (_) {
    }
    try {
      const from = (peakFrom == null ? void 0 : peakFrom.value) || "";
      const to = (peakTo == null ? void 0 : peakTo.value) || "";
      const exclude = !!(peakExclude == null ? void 0 : peakExclude.checked);
      PEAK_SEASON = { from, to, excludeFromModel: exclude };
      savePeakSeason(PEAK_SEASON);
      updateModelScopeBadge();
    } catch (_) {
    }
    try {
      if (settingsEmaRate) {
        const val = settingsEmaRate.value;
        if (val !== "") {
          const parsed = parseFloat(val);
          if (isFinite(parsed) && parsed >= 0) {
            localStorage.setItem(SECOND_TRIP_EMA_KEY, String(parsed));
            if (secondTripEmaInput) {
              secondTripEmaInput.value = parsed;
            }
            try {
              updateSecondTripSummary();
            } catch (_) {
            }
          }
        }
        updateSecondTripSummary();
      }
    } catch (_) {
    }
    try {
      if (settingsOpenAiKey) {
        const val = settingsOpenAiKey.value || "";
        setOpenAiKey(val);
      }
    } catch (_) {
    }
    try {
      if (aiPromptTextarea) {
        setAiBasePrompt(aiPromptTextarea.value || "");
      }
    } catch (_) {
    }
    if (themeSelect) {
      const chosenTheme = normalizeTheme(themeSelect.value);
      if (chosenTheme !== CURRENT_THEME) {
        applyThemePreference(chosenTheme);
      }
      persistThemePreference(chosenTheme);
    }
    try {
      aiSummary.readTokenInputs();
    } catch (_) {
    }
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
  evalWindowPrimary == null ? void 0 : evalWindowPrimary.addEventListener("change", () => {
    var _a5;
    const next = evalWindowPrimary.value;
    if (next) evalCompareState.activeId = next;
    const activeProfile = getEvalProfileById(evalCompareState.activeId);
    const priorProfiles = getPriorEvalProfiles(activeProfile);
    if (!priorProfiles.find((p) => p.profileId === evalCompareState.compareId)) {
      const previous = getPreviousEvalProfile(evalCompareState.activeId);
      evalCompareState.compareId = (previous == null ? void 0 : previous.profileId) || ((_a5 = priorProfiles[priorProfiles.length - 1]) == null ? void 0 : _a5.profileId) || null;
    }
    buildEvalCompare(allRows || []);
  });
  evalWindowRecent14 == null ? void 0 : evalWindowRecent14.addEventListener("change", () => {
    evalCompareState.last14 = !!evalWindowRecent14.checked;
    buildEvalCompare(allRows || []);
  });
  evalCompareToggle == null ? void 0 : evalCompareToggle.addEventListener("click", () => {
    var _a5;
    const activeProfile = getEvalProfileById(evalCompareState.activeId);
    const priorProfiles = getPriorEvalProfiles(activeProfile);
    evalCompareState.compareEnabled = priorProfiles.length > 0;
    if (!evalCompareState.compareId || !priorProfiles.find((p) => p.profileId === evalCompareState.compareId)) {
      const previous = getPreviousEvalProfile(evalCompareState.activeId);
      evalCompareState.compareId = (previous == null ? void 0 : previous.profileId) || ((_a5 = priorProfiles[priorProfiles.length - 1]) == null ? void 0 : _a5.profileId) || null;
    }
    buildEvalCompare(allRows || []);
  });
  evalCompareClose == null ? void 0 : evalCompareClose.addEventListener("click", () => {
    evalCompareState.compareEnabled = false;
    buildEvalCompare(allRows || []);
  });
  evalWindowCompare == null ? void 0 : evalWindowCompare.addEventListener("change", () => {
    if (evalWindowCompare.value) evalCompareState.compareId = evalWindowCompare.value;
    evalCompareState.compareEnabled = true;
    buildEvalCompare(allRows || []);
  });
  clearOpenAiKeyBtn == null ? void 0 : clearOpenAiKeyBtn.addEventListener("click", () => {
    if (settingsOpenAiKey) settingsOpenAiKey.value = "";
    setOpenAiKey("");
    aiSummary.updateAvailability();
    if (aiSummaryStatus) aiSummaryStatus.textContent = "OpenAI key cleared.";
  });
  aiSummaryBtn == null ? void 0 : aiSummaryBtn.addEventListener("click", aiSummary.generateSummary);
  toggleAiSummaryBtn == null ? void 0 : toggleAiSummaryBtn.addEventListener("click", () => {
    aiSummary.toggleCollapsed();
  });
  aiSummary.updateAvailability();
  aiSummary.renderLastSummary();
  var initialTokenUsage = loadTokenUsage();
  aiSummary.updateTokenUsageCard(initialTokenUsage);
  aiSummary.populateTokenInputs(initialTokenUsage);
  vacAdd == null ? void 0 : vacAdd.addEventListener("click", () => {
    try {
      const f = vacFrom == null ? void 0 : vacFrom.value;
      const t = vacTo == null ? void 0 : vacTo.value;
      if (f && t) {
        addVacationRange(f, t);
        if (vacFrom) vacFrom.value = "";
        if (vacTo) vacTo.value = "";
        renderVacationRanges();
        rebuildAll();
      }
    } catch (_) {
    }
  });
  vacRangesEl == null ? void 0 : vacRangesEl.addEventListener("click", (event) => {
    const target = event.target;
    if (!target || !target.matches("button.vac-remove[data-index]")) return;
    const idx = parseInt(target.getAttribute("data-index") || "", 10);
    if (!Number.isNaN(idx)) {
      removeVacationRange(idx);
      renderVacationRanges();
      rebuildAll();
    }
  });
  var _a;
  (_a = document.getElementById("forceRefreshBtn")) == null ? void 0 : _a.addEventListener("click", async (e) => {
    var _a5;
    e.preventDefault();
    try {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      } catch (_) {
      }
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        try {
          await (reg == null ? void 0 : reg.update());
        } catch (_) {
        }
        try {
          (_a5 = reg == null ? void 0 : reg.waiting) == null ? void 0 : _a5.postMessage({ type: "SKIP_WAITING" });
        } catch (_) {
        }
      }
    } finally {
      setTimeout(() => location.reload(), 200);
    }
  });
  function applyTrendPillsVisibility() {
    const ids = ["tileAdvHours", "tileAdvParcels", "tileAdvLetters"];
    const show = !!(FLAGS && FLAGS.trendPills);
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.style.display = show ? "" : "none";
    });
    const row = document.getElementById("trendPillsRow");
    if (row) row.style.display = show ? "grid" : "none";
  }
  function applyRecentEntriesAutoCollapse() {
    try {
      let setCollapsed = function(c) {
        body.style.display = c ? "none" : "";
        try {
          localStorage.setItem(KEY, c ? "1" : "0");
        } catch (_) {
        }
      };
      const sec = document.getElementById("recentEntriesCard");
      if (!sec) return;
      const headerEl = sec.firstElementChild;
      if (!headerEl) return;
      const KEY = "routeStats.collapse.recentEntriesCard";
      const collapseBody = sec.querySelector(":scope > .__collapseBody");
      if (collapseBody) return;
      let body = sec.querySelector(":scope > .__rcBody");
      if (!body) {
        body = document.createElement("div");
        body.className = "__rcBody";
        const toMove = [];
        for (let i = 1; i < sec.children.length; i++) {
          toMove.push(sec.children[i]);
        }
        toMove.forEach((ch) => body.appendChild(ch));
        sec.appendChild(body);
      }
      const saved = localStorage.getItem(KEY);
      const initial = saved == null ? true : saved === "1";
      setCollapsed(initial);
      const toggle = () => setCollapsed(body.style.display !== "none" ? true : false);
      headerEl.style.cursor = "pointer";
      headerEl.addEventListener("click", (e) => {
        if (e.target.closest("button,a,input,select,textarea")) return;
        toggle();
      });
      headerEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggle();
        }
      });
    } catch (_) {
    }
  }
  sb.auth.onAuthStateChange((_evt, session) => {
    var _a5;
    const authed = !!session;
    CURRENT_USER_ID = authed ? ((_a5 = session == null ? void 0 : session.user) == null ? void 0 : _a5.id) || null : null;
    const signOutBtn = $("signOut");
    if (signOutBtn) signOutBtn.style.display = authed ? "inline-block" : "none";
    dAuth.textContent = authed ? "Session" : "No session";
    if (authed) {
      aiSummary.renderLastSummary();
      ensureUserSettingsSync();
    } else {
      userSettingsSynced = false;
      pendingSettingsPayload = null;
      if (settingsSaveTimer) {
        clearTimeout(settingsSaveTimer);
        settingsSaveTimer = null;
      }
    }
  });
  sb.auth.getSession().then(({ data }) => {
    var _a5;
    const session = (data == null ? void 0 : data.session) || null;
    CURRENT_USER_ID = ((_a5 = session == null ? void 0 : session.user) == null ? void 0 : _a5.id) || null;
    if (CURRENT_USER_ID) {
      aiSummary.renderLastSummary();
      ensureUserSettingsSync();
    } else {
      userSettingsSynced = false;
    }
  }).catch(() => {
  });
  function routeEndTime() {
    return $("returnTime").value || $("end").value || "";
  }
  var date = $("date");
  var route = $("route");
  var start = $("start");
  var end = $("end");
  var departTime = $("departTime");
  var returnTime = $("returnTime");
  var parcels = $("parcels");
  var misdeliveryInput = $("misdeliveryCount");
  var parcelHelperInput = $("parcelHelper");
  var flatsMinutesInput = $("flatsMinutes");
  var letters = $("letters");
  var miles = $("miles");
  var mood = $("mood");
  var notes = $("notes");
  var sleepInput = $("sleepHours");
  var drinkInput = $("drinkFlag");
  var secondTripMilesInput = $("secondTripMiles");
  var secondTripTimeInput = $("secondTripTime");
  var secondTripEmaInput = $("secondTripEma");
  var breakMinutesInput = $("breakMinutes");
  var secondTripPaidEl = $("secondTripPaid");
  var secondTripActualEl = $("secondTripActual");
  var secondTripReimburseEl = $("secondTripReimburse");
  var secondTripEmaRateEl = $("secondTripEmaRate");
  function readStoredEma() {
    try {
      const saved = parseFloat(localStorage.getItem(SECOND_TRIP_EMA_KEY));
      if (isFinite(saved) && saved >= 0) return saved;
    } catch (_) {
    }
    return 0.98;
  }
  try {
    if (secondTripEmaInput) {
      secondTripEmaInput.value = readStoredEma();
    }
  } catch (_) {
  }
  setSecondTripInputs(null);
  if (breakMinutesInput) breakMinutesInput.value = "0";
  if (parcelHelperInput) parcelHelperInput.value = "0";
  if (misdeliveryInput) misdeliveryInput.value = "0";
  if (flatsMinutesInput) flatsMinutesInput.value = "";
  var weather = $("weather");
  var temp = $("temp");
  var boxholders = $("boxholders");
  var dpsSaturation = $("dpsSaturation");
  var holiday = $("holiday");
  var offDay = $("offDay");
  var officeH = $("officeH");
  var routeH = $("routeH");
  var totalH = $("totalH");
  var expEnd = $("expEnd");
  var expMeta = $("expMeta");
  var routeExpectedEl = $("routeExpected");
  var routeExpectedMeta = $("routeExpectedMeta");
  var routeExpectedInfoBtn = $("routeExpectedInfoBtn");
  var routeExpectedInfo = $("routeExpectedInfo");
  var routeHitMissEl = $("routeHitMiss");
  var routeHitMissMeta = $("routeHitMissMeta");
  var routeHitMissTile = (routeHitMissEl == null ? void 0 : routeHitMissEl.closest(".stat")) || null;
  var badgeVolume = $("badgeVolume");
  var badgeRouteEff = $("badgeRouteEff");
  var badgeOverall = $("badgeOverall");
  var dConnEl = $("dConn");
  var dAuthEl = $("dAuth");
  var dWriteEl = $("dWrite");
  badgeVolume.title = "Volume = parcels + w\xD7letters (learned from data, rank vs recent, 0\u201310)";
  badgeRouteEff.title = "Route Efficiency = today\u2019s street hours vs typical for this weekday (0\u201310)";
  if (routeExpectedInfoBtn && routeExpectedInfo) {
    routeExpectedInfoBtn.onclick = () => {
      const isOpen = routeExpectedInfo.style.display !== "none";
      routeExpectedInfo.style.display = isOpen ? "none" : "block";
      routeExpectedInfoBtn.setAttribute("aria-expanded", String(!isOpen));
    };
  }
  badgeOverall.title = "Overall = total hours vs expected (weekday avg)";
  date.value = todayStr();
  route.value = "R1";
  function computeBreakdown() {
    const trip = getSecondTripInputs();
    const extraHours = trip.actualMinutes ? trip.actualMinutes / 60 : 0;
    const extraPaidMinutes = trip.miles ? trip.miles * 2 : 0;
    const breakMinutesVal = parseFloat((breakMinutesInput == null ? void 0 : breakMinutesInput.value) || "0");
    const breakHours = Number.isFinite(breakMinutesVal) && breakMinutesVal > 0 ? breakMinutesVal / 60 : 0;
    if (offDay.checked) {
      officeH.textContent = "0.00";
      routeH.textContent = "0.00";
      totalH.textContent = "0.00";
      return 0;
    }
    const d = date.value;
    const s = start.value || "08:30";
    const off = diffHours(d, s, departTime.value);
    let rte = diffHours(d, departTime.value, routeEndTime());
    if (rte == null && routeEndTime()) {
      const span = diffHours(d, s, routeEndTime());
      if (span != null && off != null) rte = Math.max(0, +(span - off).toFixed(2));
    }
    const officeDisplay = (off != null ? off : 0) + extraHours;
    const routeDisplay = rte != null ? Math.max(0, rte - breakHours) : null;
    const tot = Math.max(0, (off != null ? off : 0) + (rte != null ? rte : 0) + extraHours - breakHours);
    officeH.textContent = off != null || extraHours ? officeDisplay.toFixed(2) : "\u2014";
    routeH.textContent = routeDisplay != null ? routeDisplay.toFixed(2) : "\u2014";
    totalH.textContent = off != null || rte != null || extraHours || breakHours ? tot.toFixed(2) : "\u2014";
    const diag = $("diag");
    if (diag) {
      const extraTxt = extraHours ? ` \xB7 <b>Extra:</b> ${trip.actualMinutes.toFixed(0)}m (${extraPaidMinutes.toFixed(0)}m paid)` : "";
      const breakTxt = breakHours ? ` \xB7 <b>Break:</b> ${breakMinutesVal.toFixed(0)}m` : "";
      diag.innerHTML = `ROUTE STATS \xB7 Supabase: <b id="dConn">${dConn.textContent}</b> \xB7 Auth: <b id="dAuth">${dAuth.textContent}</b> \xB7 Write: <b id="dWrite">${dWrite.textContent}</b> \xB7 <b>Off:</b> ${off != null ? off : "\u2014"}h \xB7 <b>Route:</b> ${rte != null ? rte : "\u2014"}h \xB7 <b>Total:</b> ${tot.toFixed(2)}h${extraTxt}`;
      if (breakTxt) diag.innerHTML += breakTxt;
    }
    return tot;
  }
  function parseBoxholdersValue(v) {
    if (v == null || v === "") return 0;
    const raw = String(v).trim().toLowerCase();
    if (!raw) return 0;
    if (/none/.test(raw)) return 0;
    if (/light/.test(raw)) return 1;
    if (/medium/.test(raw)) return 2;
    if (/heavy/.test(raw)) return 3;
    const normalized = raw.replace(/×/g, "x").replace(/\s+/g, "");
    if (/^(x?1|1x)$/.test(normalized)) return 1;
    if (/^(x?2|2x)$/.test(normalized)) return 2;
    if (/^(x?3|3x)$/.test(normalized)) return 3;
    const asNum = Number(raw);
    if (Number.isFinite(asNum) && asNum > 0) {
      const rounded = Math.round(asNum);
      if (rounded >= 1 && rounded <= 3) return rounded;
    }
    return 0;
  }
  function boxholderAdjMinutes(valOrRow) {
    const v = valOrRow && typeof valOrRow === "object" ? valOrRow.boxholders : valOrRow;
    const n = parseBoxholdersValue(v);
    return n === 1 ? 30 : n === 2 ? 45 : n >= 3 ? 60 : 0;
  }
  function routeAdjustedHours(row) {
    const adjBox = boxholderAdjMinutes(row);
    const adjBreak = parseBreakMinutesFromRow(row);
    return adjustedRouteHoursFromRow(row, adjBox + adjBreak);
  }
  function formatBoxholderLabel(val) {
    if (val == null || val === "") return "\u2014";
    const parsed = parseBoxholdersValue(val);
    if (parsed > 0) return `${parsed}x`;
    const raw = String(val).trim().toLowerCase();
    if (/light/.test(raw)) return "1x";
    if (/medium/.test(raw)) return "2x";
    if (/heavy/.test(raw)) return "3x";
    return raw ? raw : "\u2014";
  }
  function inferBoxholderLabel(row) {
    if (!row) return "\u2014";
    const direct = formatBoxholderLabel(row.boxholders);
    if (direct !== "\u2014") return direct;
    const weatherStr = row.weather_json ? String(row.weather_json) : "";
    if (weatherStr) {
      const weatherMatch = weatherStr.match(/Box:\s*([^·]+)/i);
      if (weatherMatch) {
        const normalizedWeather = formatBoxholderLabel(weatherMatch[1].trim());
        if (normalizedWeather !== "\u2014") return normalizedWeather;
      }
    }
    const textSources = [row.reason, row.notes, weatherStr].filter(Boolean).map((v) => String(v).toLowerCase());
    if (!textSources.length) return "\u2014";
    const combined = textSources.join(" ");
    if (!/box/.test(combined)) return "\u2014";
    const match = combined.match(/box(?:holder)?[^a-z0-9]*(light|medium|heavy|x\s*\d|\d\s*x|\d+x)/i);
    if (!match) return "\u2014";
    const token = match[1] ? match[1] : match[0];
    return formatBoxholderLabel(token.replace(/\s+/g, ""));
  }
  function safeNumber(val) {
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
  }
  var CURRENT_LETTER_WEIGHT = 0.33;
  function routeAdjustedMinutes(row) {
    const adjBox = boxholderAdjMinutes(row);
    const adjBreak = parseBreakMinutesFromRow(row);
    return adjustedRouteMinutesFromRow(row, adjBox + adjBreak);
  }
  function computeLetterWeight(sampleRows) {
    const model = fitVolumeTimeModel(sampleRows, {
      minutesForRow: routeAdjustedMinutes
    });
    return learnedLetterWeightFromModel(model);
  }
  function updateCurrentLetterWeight(allRows2) {
    try {
      const worked = (allRows2 || []).filter((r) => r && r.status !== "off" && (+r.parcels || 0) + (+r.letters || 0) > 0).sort((a, b) => a.work_date < b.work_date ? -1 : 1);
      const scoped = rowsForModelScope(worked);
      const w = computeLetterWeight(scoped);
      if (w != null) CURRENT_LETTER_WEIGHT = +(0.7 * CURRENT_LETTER_WEIGHT + 0.3 * w).toFixed(4);
      try {
        localStorage.setItem("routeStats.letterWeight", String(CURRENT_LETTER_WEIGHT));
      } catch (_) {
      }
    } catch (_) {
    }
  }
  (function loadSavedLetterWeight() {
    try {
      const v = parseFloat(localStorage.getItem("routeStats.letterWeight"));
      if (isFinite(v) && v > 0) CURRENT_LETTER_WEIGHT = v;
    } catch (_) {
    }
  })();
  function combinedVolume(p, l, w) {
    const W = w == null ? CURRENT_LETTER_WEIGHT : w;
    return safeNumber(p) + W * safeNumber(l);
  }
  function colorForDelta(pct) {
    if (pct == null) return { fg: "var(--muted)", bg: "transparent", bc: "var(--border)" };
    if (!FLAGS || !FLAGS.progressivePills) {
      return { fg: pct >= 0 ? "var(--good)" : "var(--bad)", bg: "transparent", bc: "transparent" };
    }
    const clamp = Math.max(-60, Math.min(60, pct));
    const t = Math.abs(clamp) / 60;
    const green = ["#A8E6A3", "#4CAF50", "#087F23"];
    const red = ["#F7A6A6", "#F44336", "#B71C1C"];
    const step = t < 0.17 ? 0 : t < 0.42 ? 1 : 2;
    const fg = clamp >= 0 ? green[step] : red[step];
    return { fg, bg: "transparent", bc: "transparent" };
  }
  var {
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
  function setNow(el) {
    el.value = hhmmNow();
    computeBreakdown();
  }
  $("btnStartNow").addEventListener("click", () => {
    if (!start.value) setNow(start);
  });
  $("btnStreetNow").addEventListener("click", () => setNow(departTime));
  $("btnClockNow").addEventListener("click", () => {
    setNow(end);
    if (!returnTime.value) {
      returnTime.value = end.value;
    }
  });
  $("btnStartNow2").addEventListener("click", () => setNow(start));
  $("btnStreetNow2").addEventListener("click", () => setNow(departTime));
  $("btnReturnNow").addEventListener("click", () => setNow(returnTime));
  $("btnClockNow2").addEventListener("click", () => {
    setNow(end);
    if (!returnTime.value) {
      returnTime.value = end.value;
    }
  });
  offDay.addEventListener("change", () => {
    if (offDay.checked) {
      end.value = hhmmNow();
      parcels.value = letters.value = miles.value = 0;
      if (misdeliveryInput) misdeliveryInput.value = "0";
      if (flatsMinutesInput) flatsMinutesInput.value = "";
      mood.value = "\u{1F6D1} off";
      computeBreakdown();
    }
  });
  [date, start, departTime, returnTime, end, parcels, misdeliveryInput, letters, miles, offDay, weather, temp, boxholders, dpsSaturation, flatsMinutesInput].forEach((el) => el == null ? void 0 : el.addEventListener("input", computeBreakdown));
  secondTripMilesInput == null ? void 0 : secondTripMilesInput.addEventListener("input", updateSecondTripSummary);
  secondTripTimeInput == null ? void 0 : secondTripTimeInput.addEventListener("input", updateSecondTripSummary);
  secondTripEmaInput == null ? void 0 : secondTripEmaInput.addEventListener("input", updateSecondTripSummary);
  document.addEventListener("keydown", (e) => {
    var _a5, _b, _c;
    const mod = e.metaKey || e.ctrlKey;
    if (!mod) return;
    const k = e.key.toLowerCase();
    if (k === "s") {
      e.preventDefault();
      (_a5 = $("save")) == null ? void 0 : _a5.click();
    } else if (k === "d") {
      e.preventDefault();
      (_b = $("btnEditLast")) == null ? void 0 : _b.click();
    } else if (e.key === "Backspace") {
      e.preventDefault();
      (_c = $("btnDeleteDay")) == null ? void 0 : _c.click();
    }
  });
  function weatherString() {
    const parts = [];
    if (weather == null ? void 0 : weather.value) parts.push(weather.value);
    if (temp == null ? void 0 : temp.value) parts.push(`${temp.value}\xB0F`);
    if (boxholders == null ? void 0 : boxholders.value) parts.push(`Box: ${boxholders.value}`);
    if (dpsSaturation == null ? void 0 : dpsSaturation.value) parts.push(`Saturation:${dpsSaturation.value}`);
    if (holiday == null ? void 0 : holiday.checked) parts.push("Holiday");
    if (reasonTag == null ? void 0 : reasonTag.value) parts.push(`Reason: ${reasonTag.value}`);
    const breakVal = parseFloat((breakMinutesInput == null ? void 0 : breakMinutesInput.value) || "0");
    if (Number.isFinite(breakVal) && breakVal > 0) parts.push(`Break:${breakVal}`);
    const st = getSecondTripPayload();
    if (st) {
      parts.push(`SecondTrip:${JSON.stringify(st)}`);
    }
    const helperParcels = readHelperParcelsInput();
    if (helperParcels > 0) {
      parts.push(`HelperParcels:${helperParcels}`);
    }
    const misdeliveryCount = readMisdeliveryInput();
    if (misdeliveryCount > 0) {
      parts.push(`Misdelivery:${misdeliveryCount}`);
    }
    const flatsMinutes = readFlatsMinutesInput();
    if (flatsMinutes != null) {
      parts.push(`FlatsTime:${flatsMinutes}`);
    }
    const sleepValRaw = sleepInput == null ? void 0 : sleepInput.value;
    const sleepVal = sleepValRaw === "" || sleepValRaw == null ? null : Number(sleepValRaw);
    if (sleepVal != null && Number.isFinite(sleepVal) && sleepVal >= 0) {
      parts.push(`Sleep:${sleepVal}`);
    }
    const drinkVal = (drinkInput == null ? void 0 : drinkInput.value) || "";
    if (drinkVal) {
      parts.push(`Drink:${drinkVal}`);
    }
    return parts.length ? parts.join(" \xB7 ") : null;
  }
  function collectPayload(userId) {
    const d = date.value;
    const s = start.value || "08:30";
    const offRaw = diffHours(d, s, departTime.value);
    let rteRaw = diffHours(d, departTime.value, routeEndTime());
    if (rteRaw == null && routeEndTime()) {
      const span = diffHours(d, s, routeEndTime());
      if (span != null && offRaw != null) rteRaw = Math.max(0, +(span - offRaw).toFixed(2));
    }
    const trip = getSecondTripInputs();
    const extraHours = trip.actualMinutes ? trip.actualMinutes / 60 : 0;
    const breakMinutesVal = parseFloat((breakMinutesInput == null ? void 0 : breakMinutesInput.value) || "0");
    const breakHours = Number.isFinite(breakMinutesVal) && breakMinutesVal > 0 ? breakMinutesVal / 60 : 0;
    const off = offDay.checked ? 0 : offRaw;
    const rte = offDay.checked ? 0 : rteRaw;
    const tot = offDay.checked ? 0 : Math.max(0, (off != null ? off : 0) + (rte != null ? rte : 0) + extraHours - breakHours);
    const officeForStore = offDay.checked ? 0 : offRaw != null ? +(offRaw + extraHours).toFixed(2) : extraHours ? +extraHours.toFixed(2) : null;
    return {
      user_id: userId,
      work_date: d,
      route: "R1",
      start_time: offDay.checked ? null : s || null,
      end_time: offDay.checked ? null : end.value || null,
      hours: offDay.checked ? 0 : tot || null,
      parcels: offDay.checked ? 0 : +parcels.value || 0,
      letters: offDay.checked ? 0 : +letters.value || 0,
      miles: offDay.checked ? 0 : +miles.value || 0,
      mood: offDay.checked ? "\u{1F6D1} off" : mood.value || null,
      notes: notes.value || null,
      status: offDay.checked ? "off" : "worked",
      office_start: s || null,
      depart_time: departTime.value || null,
      return_time: returnTime.value || null,
      office_minutes: offDay.checked ? 0 : officeForStore,
      route_minutes: offDay.checked ? 0 : rteRaw != null ? +rteRaw.toFixed(2) : null,
      weather_json: weatherString()
    };
  }
  function fillForm(r) {
    start.value = r.start_time || "08:30";
    end.value = r.end_time || "";
    departTime.value = r.depart_time || "";
    returnTime.value = r.return_time || "";
    parcels.value = r.parcels || 0;
    letters.value = r.letters || 0;
    miles.value = r.miles || 0;
    mood.value = r.mood || "";
    notes.value = r.notes || "";
    offDay.checked = r.status === "off";
    const raw = r.weather_json || "";
    if (!raw) {
      if (temp) temp.value = "";
      if (boxholders) boxholders.value = "";
      if (dpsSaturation) dpsSaturation.value = "";
      if (holiday) holiday.checked = false;
      weather.value = "";
      const reasonTag2 = document.getElementById("reasonTag");
      if (reasonTag2) reasonTag2.value = "";
      setSecondTripInputs(null);
      if (breakMinutesInput) breakMinutesInput.value = "0";
      if (parcelHelperInput) parcelHelperInput.value = "0";
      if (misdeliveryInput) misdeliveryInput.value = String(Number((r == null ? void 0 : r.misdelivery_count) || 0) || 0);
      if (flatsMinutesInput) {
        const flatsMinutes = Number.isFinite(Number(r == null ? void 0 : r.flats_minutes)) ? Math.max(0, Math.round(Number(r.flats_minutes))) : parseFlatsMinutesFromWeatherString((r == null ? void 0 : r.weather_json) || "");
        flatsMinutesInput.value = flatsMinutes == null ? "" : String(flatsMinutes);
      }
      if (sleepInput) sleepInput.value = "";
      if (drinkInput) drinkInput.value = "";
    } else {
      const parts = String(raw).split("\xB7").map((s) => s.trim());
      let w = "", t = "", b = "", saturation = "";
      let hol = false;
      let rsn = "";
      let stData = null;
      let brk = null;
      let helperParcels = "";
      let misdeliveryVal = "";
      let flatsMinutesVal = "";
      let sleepVal = "";
      let drinkVal = "";
      for (const p of parts) {
        if (/°F$/.test(p)) t = p.replace("\xB0F", "").trim();
        else if (/^Box:/i.test(p)) b = p.split(":").slice(1).join(":").trim();
        else if (/^Saturation:/i.test(p)) saturation = p.split(":").slice(1).join(":").trim().toLowerCase();
        else if (/^Reason:/i.test(p)) rsn = p.split(":").slice(1).join(":").trim();
        else if (/^SecondTrip:/i.test(p)) {
          try {
            stData = JSON.parse(p.split(":").slice(1).join(":"));
          } catch (_) {
            stData = null;
          }
        } else if (/^Break:/i.test(p)) {
          const val = parseFloat(p.split(":").slice(1).join(":"));
          brk = Number.isFinite(val) && val >= 0 ? val : null;
        } else if (/^HelperParcels:/i.test(p)) {
          helperParcels = p.split(":").slice(1).join(":").trim();
        } else if (/^Misdelivery:/i.test(p)) {
          misdeliveryVal = p.split(":").slice(1).join(":").trim();
        } else if (/^FlatsTime:/i.test(p)) {
          flatsMinutesVal = p.split(":").slice(1).join(":").trim();
        } else if (/^Sleep:/i.test(p)) {
          sleepVal = p.split(":").slice(1).join(":").trim();
        } else if (/^Drink:/i.test(p)) {
          drinkVal = p.split(":").slice(1).join(":").trim();
        } else if (/^Holiday$/i.test(p)) hol = true;
        else w = p;
      }
      weather.value = w || "";
      if (temp) temp.value = t || "";
      if (boxholders) boxholders.value = b || "";
      if (dpsSaturation) dpsSaturation.value = /^(high|low)$/.test(saturation) ? saturation : "";
      if (holiday) holiday.checked = !!hol;
      const reasonTag2 = document.getElementById("reasonTag");
      if (reasonTag2) reasonTag2.value = rsn || "";
      setSecondTripInputs(stData);
      if (breakMinutesInput) breakMinutesInput.value = brk != null ? String(brk) : "0";
      if (parcelHelperInput) parcelHelperInput.value = helperParcels || "0";
      if (misdeliveryInput) {
        const parsed = parseFloat(misdeliveryVal);
        if (Number.isFinite(parsed) && parsed >= 0) misdeliveryInput.value = String(Math.round(parsed));
        else misdeliveryInput.value = String(Number((r == null ? void 0 : r.misdelivery_count) || 0) || 0);
      }
      if (flatsMinutesInput) {
        const parsed = parseFloat(flatsMinutesVal);
        if (Number.isFinite(parsed) && parsed >= 0) flatsMinutesInput.value = String(Math.round(parsed));
        else {
          const fromRow = Number(r == null ? void 0 : r.flats_minutes);
          flatsMinutesInput.value = Number.isFinite(fromRow) && fromRow >= 0 ? String(Math.round(fromRow)) : "";
        }
      }
      if (sleepInput) sleepInput.value = sleepVal || "";
      if (drinkInput) drinkInput.value = drinkVal || "";
    }
    try {
      computeBreakdown();
    } catch (_) {
    }
  }
  var editingKey = null;
  var lastDeleted = null;
  var btnUndoDelete = $("btnUndoDelete");
  function showUndo(show) {
    if (!btnUndoDelete) return;
    btnUndoDelete.style.display = show ? "inline-block" : "none";
  }
  var searchBox = $("searchBox");
  var allRows = [];
  function applySearch(rows) {
    const q = (searchBox.value || "").trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => {
      const fields = [r.work_date, r.status, r.mood, r.weather_json, r.notes, String(r.parcels || ""), String(r.letters || ""), String(r.miles || ""), String(r.misdelivery_count || ""), String(r.flats_minutes || "")];
      return fields.some((v) => String(v || "").toLowerCase().includes(q));
    });
  }
  function getSecondTripInputs() {
    if (!secondTripMilesInput) return { miles: 0, actualMinutes: 0, ema: 0.98 };
    const miles2 = parseFloat(secondTripMilesInput.value || "");
    const actual = parseInt(secondTripTimeInput.value || "");
    const emaRaw = secondTripEmaInput ? parseFloat(secondTripEmaInput.value || "") : NaN;
    const ema = isFinite(emaRaw) && emaRaw >= 0 ? emaRaw : readStoredEma();
    if (secondTripEmaInput && (!isFinite(emaRaw) || emaRaw < 0)) {
      secondTripEmaInput.value = ema;
    }
    return {
      miles: isFinite(miles2) && miles2 >= 0 ? miles2 : 0,
      actualMinutes: isFinite(actual) && actual >= 0 ? actual : 0,
      ema
    };
  }
  function getSecondTripPayload() {
    const { miles: miles2, actualMinutes, ema } = getSecondTripInputs();
    if (!(miles2 > 0 || actualMinutes > 0)) return null;
    return {
      m: +miles2.toFixed(2),
      t: actualMinutes,
      e: +ema.toFixed(2)
    };
  }
  function readHelperParcelsInput() {
    if (!parcelHelperInput) return 0;
    const val = parseFloat(parcelHelperInput.value || "");
    if (!Number.isFinite(val) || val <= 0) return 0;
    return val;
  }
  function readMisdeliveryInput() {
    if (!misdeliveryInput) return 0;
    const val = parseFloat(misdeliveryInput.value || "");
    if (!Number.isFinite(val) || val <= 0) return 0;
    return Math.max(0, Math.round(val));
  }
  function readFlatsMinutesInput() {
    var _a5;
    if (!flatsMinutesInput) return null;
    const raw = String((_a5 = flatsMinutesInput.value) != null ? _a5 : "").trim();
    if (raw === "") return null;
    const val = parseFloat(raw);
    if (!Number.isFinite(val) || val < 0) return null;
    return Math.max(0, Math.round(val));
  }
  function updateSecondTripSummary() {
    if (!secondTripMilesInput) return;
    const { miles: miles2, actualMinutes, ema } = getSecondTripInputs();
    const paidMinutes = miles2 * 2;
    const gas = miles2 * ema;
    if (secondTripPaidEl) secondTripPaidEl.textContent = paidMinutes.toFixed(0);
    if (secondTripActualEl) secondTripActualEl.textContent = actualMinutes.toFixed(0);
    if (secondTripReimburseEl) secondTripReimburseEl.textContent = gas.toFixed(2);
    if (secondTripEmaRateEl) secondTripEmaRateEl.textContent = ema.toFixed(2);
    try {
      if (ema > 0) localStorage.setItem(SECOND_TRIP_EMA_KEY, String(ema));
    } catch (_) {
    }
    scheduleUserSettingsSave();
    try {
      computeBreakdown();
    } catch (_) {
    }
  }
  function setSecondTripInputs(data) {
    if (!secondTripMilesInput) return;
    const obj = data || { m: "", t: "", e: readStoredEma() };
    secondTripMilesInput.value = obj.m != null && obj.m !== "" ? obj.m : "";
    secondTripTimeInput.value = obj.t != null && obj.t !== "" ? obj.t : "";
    if (secondTripEmaInput) {
      const emaVal = obj.e != null && obj.e !== "" ? obj.e : readStoredEma();
      secondTripEmaInput.value = emaVal;
    }
    updateSecondTripSummary();
  }
  function parseSecondTripFromRow(row) {
    if (!row || !row.weather_json) return null;
    const part = row.weather_json.split("\xB7").map((s) => s.trim()).find((p) => /^SecondTrip:/i.test(p));
    if (!part) return null;
    try {
      return JSON.parse(part.split(":").slice(1).join(":"));
    } catch (_) {
      return null;
    }
  }
  function parseBreakMinutesFromRow(row) {
    if (!row || !row.weather_json) return 0;
    try {
      const part = row.weather_json.split("\xB7").map((s) => s.trim()).find((p) => /^Break:/i.test(p));
      if (!part) return 0;
      const val = parseFloat(part.split(":").slice(1).join(":"));
      return Number.isFinite(val) && val > 0 ? val : 0;
    } catch (_) {
      return 0;
    }
  }
  function parseHelperParcelsFromWeatherString(weatherStr) {
    if (!weatherStr) return 0;
    try {
      const part = String(weatherStr).split("\xB7").map((s) => s.trim()).find((p) => /^HelperParcels:/i.test(p));
      if (!part) return 0;
      const raw = part.split(":").slice(1).join(":").trim();
      const val = parseFloat(raw);
      return Number.isFinite(val) && val > 0 ? val : 0;
    } catch (_) {
      return 0;
    }
  }
  function parseMisdeliveryFromWeatherString(weatherStr) {
    if (!weatherStr) return 0;
    try {
      const part = String(weatherStr).split("\xB7").map((s) => s.trim()).find((p) => /^Misdelivery:/i.test(p));
      if (!part) return 0;
      const raw = part.split(":").slice(1).join(":").trim();
      const val = parseFloat(raw);
      if (!Number.isFinite(val) || val <= 0) return 0;
      return Math.max(0, Math.round(val));
    } catch (_) {
      return 0;
    }
  }
  function parseFlatsMinutesFromWeatherString(weatherStr) {
    if (!weatherStr) return null;
    try {
      const part = String(weatherStr).split("\xB7").map((s) => s.trim()).find((p) => /^FlatsTime:/i.test(p));
      if (!part) return null;
      const raw = part.split(":").slice(1).join(":").trim();
      const val = parseFloat(raw);
      if (!Number.isFinite(val) || val < 0) return null;
      return Math.max(0, Math.round(val));
    } catch (_) {
      return null;
    }
  }
  function parseSleepFromWeatherString(weatherStr) {
    if (!weatherStr) return null;
    try {
      const part = String(weatherStr).split("\xB7").map((s) => s.trim()).find((p) => /^Sleep:/i.test(p));
      if (!part) return null;
      const raw = part.split(":").slice(1).join(":").trim();
      const val = parseFloat(raw);
      return Number.isFinite(val) ? val : null;
    } catch (_) {
      return null;
    }
  }
  function parseDrinkFromWeatherString(weatherStr) {
    if (!weatherStr) return null;
    try {
      const part = String(weatherStr).split("\xB7").map((s) => s.trim()).find((p) => /^Drink:/i.test(p));
      if (!part) return null;
      const raw = part.split(":").slice(1).join(":").trim().toUpperCase();
      if (raw === "D" || raw === "ND") return raw;
      return null;
    } catch (_) {
      return null;
    }
  }
  var PORTAL_STATE_KEY = "routeStats.portal.active";
  var PORTAL_DAY_COMPARE_STORE = {
    subject: "routeStats.dayCompare.subject",
    mode: "routeStats.dayCompare.mode"
  };
  var PORTAL_SECTION_MAP = {
    home: ["portalHeroCard", "homeSurfaceCard"],
    today: ["portalHeroCard", "insightStripCard", "snapshotCard", "dayCompareCard", "addEntryCard"],
    forecast: ["portalHeroCard", "snapshotCard", "dowCard", "parcelsOverTimeCard", "lettersOverTimeCard"],
    week: ["portalHeroCard", "snapshotCard", "weeklyCompareWrap", "officeCompareCard", "evalCompareCard"],
    "route-model": ["portalHeroCard", "snapshotCard", "diagnosticsCard", "evalCompareCard"],
    history: ["portalHeroCard", "dayCompareCard", "quickFilterCard", "dowCard", "parcelsOverTimeCard", "lettersOverTimeCard"],
    milestones: ["portalHeroCard", "milestoneCard", "yearlySummaryCard"],
    tools: ["portalHeroCard", "addEntryCard", "dayCompareCard", "parserCard", "sleepDrinkCard", "diagnosticsCard", "quickFilterCard", "evalCompareCard", "yearlySummaryCard"]
  };
  var PORTAL_COPY = {
    home: {
      kicker: "Home",
      title: "What matters right now",
      summary: "A time-aware overview that highlights the next useful action or insight before you dig into a portal."
    },
    today: {
      kicker: "Today",
      title: "Current day detail",
      summary: "Practical day view with expected end, route expectation, current daily context, and quick compare access."
    },
    forecast: {
      kicker: "Forecast",
      title: "Expectation and heads-up",
      summary: "Use this view to understand what the next day should feel like and what factors may push it heavier or lighter."
    },
    week: {
      kicker: "This Week",
      title: "Weekly trend and comparison",
      summary: "Week-to-date pace, volume shape, weekly movers, and baseline context belong here."
    },
    "route-model": {
      kicker: "Route Model",
      title: "Route expectation vs actual",
      summary: "Model confidence, expected route time, actual route result, and diagnostics all live in this portal."
    },
    history: {
      kicker: "History",
      title: "Context and comparison",
      summary: "Curated historical callbacks and direct compare tools help the user understand how a day fits prior patterns."
    },
    milestones: {
      kicker: "Milestones",
      title: "Progress, records, and unlocks",
      summary: "Surface achievement, progress toward the next unlock, and notable records without crowding the daily work view."
    },
    tools: {
      kicker: "Tools",
      title: "Deep analysis and utilities",
      summary: "Advanced views stay available here without dominating the primary experience."
    }
  };
  function getStoredPortal() {
    try {
      const raw = localStorage.getItem(PORTAL_STATE_KEY);
      return PORTAL_SECTION_MAP[raw] ? raw : "home";
    } catch (_) {
      return "home";
    }
  }
  function saveStoredPortal(id) {
    try {
      localStorage.setItem(PORTAL_STATE_KEY, id);
    } catch (_) {
    }
  }
  function getForecastPortalState(now = DateTime.now().setZone(ZONE)) {
    var _a5, _b;
    const workedRows = (allRows || []).filter((r) => r && r.status !== "off");
    const targetDay = (() => {
      if (now.weekday === 7) return now.plus({ days: 1 });
      if (now.weekday === 6 && now.hour >= 20) return now.plus({ days: 2 });
      return now.hour >= 20 ? now.plus({ days: 1 }) : now;
    })();
    const targetDow = targetDay.weekday % 7;
    const letterWeight = CURRENT_LETTER_WEIGHT || 0.33;
    const sameDowRows = workedRows.filter((r) => r && r.work_date && dowIndex(r.work_date) === targetDow).filter((r) => r.work_date !== targetDay.toISODate());
    const avgValue = (rows, fn) => {
      const values = (rows || []).map(fn).filter((v) => Number.isFinite(v) && v > 0);
      return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;
    };
    const avgHours = avgValue(sameDowRows, (r) => normalizeHoursValue(r.hours));
    const avgParcels = avgValue(sameDowRows, (r) => +r.parcels || 0);
    const avgLetters = avgValue(sameDowRows, (r) => +r.letters || 0);
    const avgOffice = avgValue(sameDowRows, (r) => normalizeHoursValue(r.office_minutes));
    const avgVolume = avgParcels != null || avgLetters != null ? combinedVolume(avgParcels || 0, avgLetters || 0, letterWeight) : null;
    const prediction = buildPredictionRecord(workedRows, { now: targetDay });
    const expectedRoute = (_b = (_a5 = prediction == null ? void 0 : prediction.predicted) == null ? void 0 : _a5.routeHours) != null ? _b : null;
    return {
      targetDay,
      avgHours,
      avgParcels,
      avgLetters,
      avgOffice,
      avgVolume,
      prediction,
      expectedRoute,
      focusLabel: now.hour >= 20 || now.weekday === 7 ? `Upcoming workday \xB7 ${targetDay.toFormat("cccc")}` : `Today outlook \xB7 ${targetDay.toFormat("cccc")}`
    };
  }
  function getPortalContextChips(portalId) {
    var _a5, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _A, _B, _C, _D, _E, _F, _G, _H, _I, _J;
    const chips = [];
    const pushChip = (label, value, attrs = "") => {
      if (!value || value === "\u2014") return;
      const attrText = attrs ? ` ${attrs}` : "";
      chips.push(`<div class="context-chip"${attrText}><small>${label}</small><strong>${value}</strong></div>`);
    };
    const expEnd2 = (_b = (_a5 = document.getElementById("expEnd")) == null ? void 0 : _a5.textContent) == null ? void 0 : _b.trim();
    const expMeta2 = (_d = (_c = document.getElementById("expMeta")) == null ? void 0 : _c.textContent) == null ? void 0 : _d.trim();
    const routeExpected = (_f = (_e = document.getElementById("routeExpected")) == null ? void 0 : _e.textContent) == null ? void 0 : _f.trim();
    const routeExpectedMeta2 = (_h = (_g = document.getElementById("routeExpectedMeta")) == null ? void 0 : _g.textContent) == null ? void 0 : _h.trim();
    const forecastExpectedEnd = (_j = (_i = document.getElementById("forecastExpectedEnd")) == null ? void 0 : _i.textContent) == null ? void 0 : _j.trim();
    const forecastExpectedEndMeta = (_l = (_k = document.getElementById("forecastExpectedEndMeta")) == null ? void 0 : _k.textContent) == null ? void 0 : _l.trim();
    const forecastExpectedRoute = (_n = (_m = document.getElementById("forecastExpectedRoute")) == null ? void 0 : _m.textContent) == null ? void 0 : _n.trim();
    const forecastAvgHours = (_p = (_o = document.getElementById("forecastAvgHours")) == null ? void 0 : _o.textContent) == null ? void 0 : _p.trim();
    const forecastAvgVolume = (_r = (_q = document.getElementById("forecastAvgVolume")) == null ? void 0 : _q.textContent) == null ? void 0 : _r.trim();
    const routeActual = (_t = (_s = document.getElementById("routeHitMiss")) == null ? void 0 : _s.textContent) == null ? void 0 : _t.trim();
    const routeActualMeta = (_v = (_u = document.getElementById("routeHitMissMeta")) == null ? void 0 : _u.textContent) == null ? void 0 : _v.trim();
    const volumeToday = ((_x = (_w = document.getElementById("badgeVolumeToday")) == null ? void 0 : _w.textContent) == null ? void 0 : _x.trim()) || ((_z = (_y = document.getElementById("badgeVolume")) == null ? void 0 : _y.textContent) == null ? void 0 : _z.trim());
    const trendFactors = (_B = (_A = document.getElementById("trendFactors")) == null ? void 0 : _A.textContent) == null ? void 0 : _B.trim();
    const weekHeaviness = (_D = (_C = document.getElementById("weekHeaviness")) == null ? void 0 : _C.textContent) == null ? void 0 : _D.trim();
    const smartSummary = (_F = (_E = document.getElementById("smartSummary")) == null ? void 0 : _E.textContent) == null ? void 0 : _F.trim();
    const headlineDigest = (_H = (_G = document.getElementById("headlineDigest")) == null ? void 0 : _G.textContent) == null ? void 0 : _H.trim();
    switch (portalId) {
      case "home":
        if (getHomePortalState().mode === "review") {
          pushChip("Expected End", expEnd2 && expMeta2 ? `${expEnd2} \xB7 ${expMeta2}` : expEnd2);
          pushChip("Expected Route", routeExpected && routeExpectedMeta2 ? `${routeExpected} \xB7 ${routeExpectedMeta2}` : routeExpected);
          pushChip("Actual Route", routeActual && routeActualMeta ? `${routeActual} \xB7 ${routeActualMeta}` : routeActual);
        } else {
          pushChip("Expected End", expEnd2 && expMeta2 ? `${expEnd2} \xB7 ${expMeta2}` : expEnd2);
          pushChip("Expected Route", routeExpected && routeExpectedMeta2 ? `${routeExpected} \xB7 ${routeExpectedMeta2}` : routeExpected);
        }
        break;
      case "today":
        {
          const nowLocal = DateTime.now().setZone(ZONE);
          const todayIsoLocal = nowLocal.toISODate();
          const workedRows = (allRows || []).filter((r) => r && r.status !== "off");
          const todayRow = workedRows.find((r) => hasMeaningfulWorkedData(r, todayIsoLocal)) || null;
          const compareSourceRows = workedRows.filter((r) => hasMeaningfulWorkedData(r));
          const canCompareToday = compareSourceRows.length > 0;
          const canOpenDiagnostics = !!todayRow && (+todayRow.parcels || 0) + (+todayRow.letters || 0) > 0;
          pushChip("Entry", todayRow ? "Logged" : "Needs entry", 'data-portal-jump="today" data-portal-scroll="addEntryCard"');
          pushChip(
            "Compare",
            canCompareToday ? "Ready" : "Need worked day",
            canCompareToday ? 'data-portal-jump="today" data-portal-scroll="dayCompareCard" data-portal-preload-compare="today"' : ""
          );
          pushChip(
            "Diagnostics",
            canOpenDiagnostics ? "Available" : "After route result",
            canOpenDiagnostics ? 'data-portal-jump="route-model" data-portal-scroll="diagnosticsCard"' : ""
          );
          pushChip("Week", "Context", 'data-portal-jump="week"');
        }
        break;
      case "forecast":
        pushChip("Expected End", forecastExpectedEnd && forecastExpectedEndMeta ? `${forecastExpectedEnd} \xB7 ${forecastExpectedEndMeta}` : forecastExpectedEnd);
        pushChip("Expected Route", forecastExpectedRoute);
        pushChip("Avg Hours", forecastAvgHours);
        pushChip("Avg Volume", forecastAvgVolume);
        break;
      case "week":
        pushChip("Summary", smartSummary);
        pushChip("Movers", trendFactors);
        pushChip("Heaviness", weekHeaviness);
        break;
      case "route-model":
        pushChip("Expected Route", routeExpected);
        pushChip("Actual Route", routeActual && routeActualMeta ? `${routeActual} \xB7 ${routeActualMeta}` : routeActual);
        break;
      case "history":
        pushChip("Historical note", headlineDigest);
        pushChip("Week context", smartSummary);
        break;
      case "milestones":
        pushChip("Latest unlock", (_J = (_I = document.querySelector("#milestoneBadges strong")) == null ? void 0 : _I.textContent) == null ? void 0 : _J.trim());
        break;
      case "tools":
        pushChip("Tools", "Compare, diagnostics, parser");
        break;
    }
    return chips;
  }
  function preloadDayCompareFromToday() {
    try {
      const nowLocal = DateTime.now().setZone(ZONE);
      const todayIsoLocal = nowLocal.toISODate();
      const workedRows = (allRows || []).filter((r) => r && r.status !== "off" && r.work_date).sort((a, b) => String(b.work_date).localeCompare(String(a.work_date)));
      const todayRow = workedRows.find((r) => hasMeaningfulWorkedData(r, todayIsoLocal)) || null;
      const fallbackRow = workedRows.find((r) => hasMeaningfulWorkedData(r)) || null;
      const targetIso = (todayRow == null ? void 0 : todayRow.work_date) || (fallbackRow == null ? void 0 : fallbackRow.work_date) || null;
      if (!targetIso) return;
      localStorage.setItem(PORTAL_DAY_COMPARE_STORE.subject, targetIso);
      localStorage.setItem(PORTAL_DAY_COMPARE_STORE.mode, "last");
    } catch (_) {
    }
  }
  function bindPortalActionNodes(root) {
    if (!root) return;
    root.querySelectorAll("[data-portal-jump]").forEach((node) => {
      if (node.dataset.portalBoundJump === "1") return;
      node.dataset.portalBoundJump = "1";
      node.style.cursor = "pointer";
      node.addEventListener("click", () => {
        const shouldPreloadCompare = node.getAttribute("data-portal-preload-compare") === "today";
        if (shouldPreloadCompare) preloadDayCompareFromToday();
        const targetPortal = node.getAttribute("data-portal-jump") || "home";
        const scrollId = node.getAttribute("data-portal-scroll");
        setActivePortal(targetPortal);
        if (shouldPreloadCompare) {
          try {
            buildDayCompare(allRows || []);
          } catch (_) {
          }
        }
        if (scrollId) {
          requestAnimationFrame(() => {
            const targetNode = document.getElementById(scrollId);
            if (targetNode) targetNode.scrollIntoView({ behavior: "smooth", block: "start" });
          });
        }
      });
    });
    root.querySelectorAll("[data-portal-scroll]:not([data-portal-jump])").forEach((node) => {
      if (node.dataset.portalBoundScroll === "1") return;
      node.dataset.portalBoundScroll = "1";
      node.style.cursor = "pointer";
      node.addEventListener("click", () => {
        const id = node.getAttribute("data-portal-scroll");
        const targetNode = id ? document.getElementById(id) : null;
        if (targetNode) targetNode.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }
  function getHomePortalState() {
    const now = DateTime.now().setZone(ZONE);
    const todayIsoLocal = now.toISODate();
    const workedRows = (allRows || []).filter((r) => r && r.status !== "off");
    const todayRow = workedRows.find((r) => hasMeaningfulWorkedData(r, todayIsoLocal)) || null;
    const mode = todayRow ? "review" : now.hour >= 20 ? "evening-preview" : "pre-entry";
    return { now, todayIso: todayIsoLocal, todayRow, mode };
  }
  function getPortalHeroModel(portalId) {
    if (portalId === "home") {
      const { now, mode } = getHomePortalState();
      return {
        kicker: mode === "review" ? "Home \xB7 Review" : mode === "evening-preview" ? "Home \xB7 Tomorrow" : "Home \xB7 Today",
        title: mode === "review" ? `Review \u2014 ${now.toFormat("cccc, LLL d")}` : mode === "evening-preview" ? `Tomorrow \u2014 ${now.plus({ days: 1 }).toFormat("cccc, LLL d")}` : `Today \u2014 ${now.toFormat("cccc, LLL d")}`,
        summary: mode === "review" ? "Home should surface the strongest review insight first, then offer the right next step into the day, model, or milestones." : mode === "evening-preview" ? "Home should point forward lightly, while Forecast remains the dedicated portal for the full tomorrow outlook." : "Home should orient the user to the day with a concise expectation view and a clear continuation into Forecast or Today."
      };
    }
    return PORTAL_COPY[portalId] || PORTAL_COPY.home;
  }
  function renderForecastPortalSurface() {
    var _a5, _b, _c, _d;
    const focusLabel = document.getElementById("forecastFocusLabel");
    const expectedEnd = document.getElementById("forecastExpectedEnd");
    const expectedEndMeta = document.getElementById("forecastExpectedEndMeta");
    const expectedRoute = document.getElementById("forecastExpectedRoute");
    const expectedRouteMeta = document.getElementById("forecastExpectedRouteMeta");
    const avgHours = document.getElementById("forecastAvgHours");
    const avgParcels = document.getElementById("forecastAvgParcels");
    const avgLetters = document.getElementById("forecastAvgLetters");
    const avgOffice = document.getElementById("forecastAvgOffice");
    const avgVolume = document.getElementById("forecastAvgVolume");
    if (!focusLabel || !expectedEnd || !expectedEndMeta || !expectedRoute || !expectedRouteMeta) return;
    const state = getForecastPortalState();
    const targetLabel = state.targetDay.toFormat("cccc");
    focusLabel.textContent = state.focusLabel;
    expectedEnd.textContent = ((_b = (_a5 = state.prediction) == null ? void 0 : _a5.predicted) == null ? void 0 : _b.endTime) || "\u2014";
    expectedEndMeta.textContent = ((_d = (_c = state.prediction) == null ? void 0 : _c.predicted) == null ? void 0 : _d.totalHours) != null ? `${targetLabel} avg ${state.prediction.predicted.totalHours.toFixed(2)}h` : "Need more history";
    expectedRoute.textContent = Number.isFinite(state.expectedRoute) ? `${state.expectedRoute.toFixed(2)}h` : "\u2014";
    expectedRouteMeta.textContent = Number.isFinite(state.expectedRoute) ? `${targetLabel} route average` : "Need more route history";
    if (avgHours) avgHours.textContent = state.avgHours != null ? `${state.avgHours.toFixed(1)}h` : "\u2014";
    if (avgParcels) avgParcels.textContent = state.avgParcels != null ? `${Math.round(state.avgParcels)}` : "\u2014";
    if (avgLetters) avgLetters.textContent = state.avgLetters != null ? `${Math.round(state.avgLetters)}` : "\u2014";
    if (avgOffice) avgOffice.textContent = state.avgOffice != null ? `${state.avgOffice.toFixed(1)}h` : "\u2014";
    if (avgVolume) avgVolume.textContent = state.avgVolume != null ? `${state.avgVolume.toFixed(1)} vol` : "\u2014";
  }
  function updateSnapshotPortalSections(portalId) {
    const todaySection = document.getElementById("snapshotTodaySection");
    const forecastSection = document.getElementById("snapshotForecastSection");
    const weekSection = document.getElementById("snapshotWeekSection");
    const snapshotCard = document.getElementById("snapshotCard");
    if (!snapshotCard || !todaySection || !forecastSection || !weekSection) return;
    const showTodaySection = portalId === "today" || portalId === "route-model";
    const showForecastSection = portalId === "forecast";
    const showWeekSection = portalId === "week";
    todaySection.style.display = showTodaySection ? "" : "none";
    forecastSection.style.display = showForecastSection ? "" : "none";
    weekSection.style.display = showWeekSection ? "" : "none";
    snapshotCard.style.display = showTodaySection || showForecastSection || showWeekSection ? "" : "none";
  }
  function renderHomePortalSurface() {
    var _a5, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r;
    const card = document.getElementById("homeSurfaceCard");
    const title = document.getElementById("homeSurfaceTitle");
    const note = document.getElementById("homeSurfaceNote");
    const stats = document.getElementById("homeQuickStats");
    const actions = document.getElementById("homeSurfaceActions");
    const alertCard = document.getElementById("homeAlertCard");
    const insightCard = document.getElementById("insightStripCard");
    if (!card || !title || !note || !stats || !actions || !alertCard) return;
    const activePortal = getStoredPortal();
    if (activePortal !== "home") {
      card.style.display = "none";
      return;
    }
    const { now, todayRow, mode } = getHomePortalState();
    const expEnd2 = ((_b = (_a5 = document.getElementById("expEnd")) == null ? void 0 : _a5.textContent) == null ? void 0 : _b.trim()) || "\u2014";
    const expMeta2 = ((_d = (_c = document.getElementById("expMeta")) == null ? void 0 : _c.textContent) == null ? void 0 : _d.trim()) || "\u2014";
    const routeExpected = ((_f = (_e = document.getElementById("routeExpected")) == null ? void 0 : _e.textContent) == null ? void 0 : _f.trim()) || "\u2014";
    const routeExpectedMeta2 = ((_h = (_g = document.getElementById("routeExpectedMeta")) == null ? void 0 : _g.textContent) == null ? void 0 : _h.trim()) || "\u2014";
    const routeActual = ((_j = (_i = document.getElementById("routeHitMiss")) == null ? void 0 : _i.textContent) == null ? void 0 : _j.trim()) || "\u2014";
    const routeActualMeta = ((_l = (_k = document.getElementById("routeHitMissMeta")) == null ? void 0 : _k.textContent) == null ? void 0 : _l.trim()) || "\u2014";
    const volumeToday = ((_n = (_m = document.getElementById("badgeVolumeToday")) == null ? void 0 : _m.textContent) == null ? void 0 : _n.trim()) || "\u2014";
    const forecastNote = ((_p = (_o = document.getElementById("forecastBadgeContainer")) == null ? void 0 : _o.textContent) == null ? void 0 : _p.trim()) || "";
    const totalHours = todayRow ? `${normalizeHoursValue(todayRow.hours).toFixed(2)}h` : "\u2014";
    const totalParcels = todayRow ? `${Math.round(+todayRow.parcels || 0)}` : "\u2014";
    const totalLetters = todayRow ? `${Math.round(+todayRow.letters || 0)}` : "\u2014";
    const workedRows = (allRows || []).filter((r) => r && r.status !== "off");
    const targetDow = mode === "evening-preview" ? now.plus({ days: 1 }).weekday % 7 : now.weekday % 7;
    const sameDowRows = workedRows.filter((r) => !todayRow || r.work_date !== todayRow.work_date).filter((r) => dowIndex(r.work_date) === targetDow);
    const avgValue = (arr, fn) => {
      const values = arr.map(fn).filter((v) => Number.isFinite(v) && v > 0);
      return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;
    };
    const avgHours = avgValue(sameDowRows, (r) => normalizeHoursValue(r.hours));
    const avgParcels = avgValue(sameDowRows, (r) => +r.parcels || 0);
    const avgLetters = avgValue(sameDowRows, (r) => +r.letters || 0);
    const avgRoute = avgValue(sameDowRows, (r) => routeAdjustedHours(r));
    const expectedVolume = avgParcels != null || avgLetters != null ? combinedVolume(avgParcels || 0, avgLetters || 0, CURRENT_LETTER_WEIGHT || 0.33) : null;
    const avgDowLabel = mode === "evening-preview" ? now.plus({ days: 1 }).toFormat("cccc") : now.toFormat("cccc");
    const statCard = (label, value, meta = "") => `
    <div class="home-quick-stat">
      <small>${label}</small>
      <strong>${value || "\u2014"}</strong>
      ${meta ? `<small>${meta}</small>` : ""}
    </div>
  `;
    const setHomeAlert = (kicker, headline, support) => {
      alertCard.style.display = "block";
      alertCard.innerHTML = `
      <small>${kicker}</small>
      <div class="statValue statValue--lg" style="margin-top:4px">${headline}</div>
      <small class="muted" style="display:block;margin-top:6px">${support}</small>
    `;
    };
    const actionButton = (label, attrs) => `<button class="ghost" type="button" ${attrs}>${label}</button>`;
    let statMarkup = "";
    let actionMarkup = "";
    alertCard.style.display = "none";
    alertCard.innerHTML = "";
    if (mode === "review") {
      title.textContent = "Today Review";
      note.textContent = "Use Home as the quick read of the finished day. Let Today carry the fuller operational detail.";
      statMarkup = [
        statCard("Total Hours", totalHours),
        statCard("Parcels", totalParcels),
        statCard("Letters", totalLetters),
        statCard("Day Volume", volumeToday)
      ].join("");
      const hasUnlock = /milestone reached|new unlock/i.test(((_r = (_q = document.getElementById("insightStrip")) == null ? void 0 : _q.textContent) == null ? void 0 : _r.trim()) || "");
      const routeNeedsReview = /miss/i.test(routeActualMeta);
      if (hasUnlock) {
        setHomeAlert("New unlock!", "Milestone reached", "See unlocks to reveal the latest reward.");
      } else if (routeNeedsReview) {
        setHomeAlert("Action needed", routeActualMeta, "Review the route model result from today.");
      }
      actionMarkup = [
        actionButton("Review today's details", 'data-portal-jump="today"'),
        routeNeedsReview ? actionButton("Review route model", 'data-portal-jump="route-model"') : "",
        actionButton("See unlocks", 'data-portal-jump="milestones"')
      ].join("");
      if (insightCard) insightCard.style.display = "none";
    } else if (mode === "evening-preview") {
      title.textContent = `Tomorrow Preview \xB7 ${now.plus({ days: 1 }).toFormat("cccc")}`;
      note.textContent = forecastNote || "A light evening preview belongs on Home. Forecast remains the place for the fuller day-ahead explanation.";
      statMarkup = [
        statCard(`${avgDowLabel} Avg Hours`, avgHours != null ? `${avgHours.toFixed(1)}h` : "\u2014"),
        statCard(`${avgDowLabel} Avg Parcels`, avgParcels != null ? `${Math.round(avgParcels)}` : "\u2014"),
        statCard(`${avgDowLabel} Avg Letters`, avgLetters != null ? `${Math.round(avgLetters)}` : "\u2014"),
        statCard(`${avgDowLabel} Avg Volume`, expectedVolume != null ? `${expectedVolume.toFixed(1)} vol` : "\u2014")
      ].join("");
      actionMarkup = [
        actionButton("Add entry", 'data-portal-jump="today" data-portal-scroll="addEntryCard"'),
        actionButton("See tomorrow's forecast", 'data-portal-jump="forecast"'),
        actionButton("View weekly trend", 'data-portal-jump="week"')
      ].join("");
      if (insightCard) insightCard.style.display = "none";
    } else {
      title.textContent = `Today Outlook \xB7 ${now.toFormat("cccc")}`;
      note.textContent = "Home should orient the user to the current day without duplicating the full Today portal.";
      statMarkup = [
        statCard(`${avgDowLabel} Avg Hours`, avgHours != null ? `${avgHours.toFixed(1)}h` : "\u2014"),
        statCard(`${avgDowLabel} Avg Parcels`, avgParcels != null ? `${Math.round(avgParcels)}` : "\u2014"),
        statCard(`${avgDowLabel} Avg Letters`, avgLetters != null ? `${Math.round(avgLetters)}` : "\u2014"),
        statCard(`${avgDowLabel} Avg Volume`, expectedVolume != null ? `${expectedVolume.toFixed(1)} vol` : "\u2014")
      ].join("");
      actionMarkup = [
        actionButton("Add entry", 'data-portal-jump="today" data-portal-scroll="addEntryCard"'),
        actionButton("See today's forecast", 'data-portal-jump="forecast"'),
        actionButton("Open today's detail", 'data-portal-jump="today"')
      ].join("");
      if (insightCard) insightCard.style.display = "none";
    }
    stats.innerHTML = statMarkup;
    actions.innerHTML = actionMarkup;
    bindPortalActionNodes(actions);
    card.style.display = "block";
  }
  function updatePortalShell() {
    try {
      const portalId = getStoredPortal();
      const hero = getPortalHeroModel(portalId);
      renderForecastPortalSurface();
      const heroKicker = document.getElementById("portalHeroKicker");
      const heroTitle = document.getElementById("portalHeroTitle");
      const heroSummary = document.getElementById("portalHeroSummary");
      const heroContext = document.getElementById("portalHeroContext");
      const heroActions = document.getElementById("portalHeroActions");
      if (heroKicker) heroKicker.textContent = hero.kicker || "";
      if (heroTitle) heroTitle.textContent = hero.title || "";
      if (heroSummary) heroSummary.textContent = hero.summary || "";
      if (heroContext) {
        heroContext.innerHTML = getPortalContextChips(portalId).join("");
        bindPortalActionNodes(heroContext);
      }
      updateSnapshotPortalSections(portalId);
      if (heroActions) {
        const actionsByPortal = {
          home: [
            { label: "Open Today", portal: "today" },
            { label: "Open Forecast", portal: "forecast" },
            { label: "Open This Week", portal: "week" }
          ],
          today: [],
          forecast: [
            { label: "Open Today", portal: "today" },
            { label: "Open History", portal: "history" }
          ],
          week: [
            { label: "Open Weekly Compare", scroll: "mixVizCard" },
            { label: "Open Baseline View", scroll: "baselineVizCard" }
          ],
          "route-model": [
            { label: "Open Diagnostics", scroll: "diagnosticsCard" },
            { label: "Open Today", portal: "today" }
          ],
          history: [
            { label: "Open Day Compare", scroll: "dayCompareCard" },
            { label: "Open Filters", scroll: "quickFilterCard" }
          ],
          milestones: [
            { label: "Open Milestones", scroll: "milestoneCard" },
            { label: "Open Yearly Summary", scroll: "yearlySummaryCard" }
          ],
          tools: [
            { label: "Jump to Entry", scroll: "addEntryCard" },
            { label: "Open Diagnostics", scroll: "diagnosticsCard" }
          ]
        };
        const actions = actionsByPortal[portalId] || [];
        heroActions.innerHTML = actions.map((action) => {
          if (action.portal) return `<button class="ghost" type="button" data-portal-jump="${action.portal}">${action.label}</button>`;
          if (action.scroll) return `<button class="ghost" type="button" data-portal-scroll="${action.scroll}">${action.label}</button>`;
          return "";
        }).join("");
        bindPortalActionNodes(heroActions);
      }
      renderHomePortalSurface();
      try {
        buildInsightStrip(allRows || []);
      } catch (_) {
      }
    } catch (_) {
    }
  }
  function setActivePortal(portalId) {
    const valid = PORTAL_SECTION_MAP[portalId] ? portalId : "home";
    saveStoredPortal(valid);
    const allowed = new Set(PORTAL_SECTION_MAP[valid] || []);
    const portalMain = document.getElementById("portalMain");
    const controlledNodes = portalMain ? Array.from(portalMain.children).filter((node) => node && node.id) : Object.values(PORTAL_SECTION_MAP).flat().map((id) => document.getElementById(id)).filter(Boolean);
    controlledNodes.forEach((node) => {
      if (!(node == null ? void 0 : node.id)) return;
      if (node.id === "portalHeroCard") {
        node.hidden = false;
        node.dataset.portalHidden = "false";
        return;
      }
      const isAllowed = allowed.has(node.id);
      node.hidden = !isAllowed;
      node.dataset.portalHidden = isAllowed ? "false" : "true";
    });
    document.querySelectorAll("[data-portal-target]").forEach((btn) => {
      const active = btn.getAttribute("data-portal-target") === valid;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-current", active ? "page" : "false");
    });
    updatePortalShell();
  }
  function initPortalShell() {
    try {
      document.querySelectorAll("[data-portal-target]").forEach((btn) => {
        btn.addEventListener("click", () => setActivePortal(btn.getAttribute("data-portal-target") || "home"));
      });
      setActivePortal(getStoredPortal());
    } catch (_) {
    }
  }
  async function persistForecastSnapshot(payload, userId) {
    try {
      const snapshot = buildForecastSnapshotFromPayload(payload, {
        userId,
        tags: readTagHistoryForIso(payload == null ? void 0 : payload.work_date)
      });
      if (!snapshot) return;
      await saveForecastSnapshot(snapshot, { supabaseClient: sb, silent: true });
    } catch (err) {
      console.warn("[Forecast] unable to save snapshot", err);
    }
  }
  function getHourlyRateFromEval() {
    try {
      const cfg = USPS_EVAL || loadEval();
      if (!cfg || cfg.annualSalary == null || cfg.hoursPerDay == null) return null;
      const weeklyPay = cfg.annualSalary / 52;
      const hoursPerWeek = Math.max(0, (cfg.hoursPerDay || 0) * 5);
      if (!hoursPerWeek) return null;
      return weeklyPay / hoursPerWeek;
    } catch (_) {
      return null;
    }
  }
  function rebuildAll() {
    const rows = allRows || [];
    const rawRows = rows;
    const normalRows = rows.filter((r) => r && r.status !== "off");
    window.__rawRows = rawRows;
    window.allRows = rows;
    window.__holidayCatchupStats = summarizeHolidayCatchups(rawRows);
    recomputeYearlyStats(rawRows, { excludeRow: (row) => isVacationDate((row == null ? void 0 : row.work_date) || (row == null ? void 0 : row.date)) });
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
  async function loadByDate() {
    editingKey = null;
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return;
    const d = date.value;
    if (!d) return;
    const { data, error } = await sb.from("entries").select("*").eq("user_id", user.id).eq("work_date", d).limit(1).maybeSingle();
    if (error && error.code !== "PGRST116") {
      console.error(error);
      return;
    }
    const saveBtn = $("save");
    saveBtn.classList.remove("ghost");
    if (data) {
      editingKey = { user_id: user.id, work_date: d };
      fillForm(data);
      saveBtn.textContent = "Update";
    } else {
      saveBtn.textContent = "Save";
    }
  }
  date.addEventListener("change", loadByDate);
  (function replaceSave() {
    const btn = $("save");
    const clone = btn.cloneNode(true);
    btn.parentNode.replaceChild(clone, btn);
    clone.addEventListener("click", async () => {
      const idleLabel = clone.textContent;
      clone.disabled = true;
      clone.textContent = "Saving\u2026";
      clone.classList.add("saving");
      try {
        const { data: { user } } = await sb.auth.getUser();
        if (!user) throw new Error("No session. Try Link devices or refresh.");
        const helperParcels = readHelperParcelsInput();
        const payload = collectPayload(user.id);
        const { data: existing, error: findErr } = await sb.from("entries").select("work_date", { count: "exact", head: false }).eq("user_id", user.id).eq("work_date", payload.work_date);
        if (findErr) throw findErr;
        const exists = Array.isArray(existing) && existing.length > 0;
        if (exists) {
          const { error: delErr } = await sb.from("entries").delete().eq("user_id", user.id).eq("work_date", payload.work_date);
          if (delErr) throw delErr;
          const { error: insErr } = await sb.from("entries").insert(payload);
          if (insErr) throw insErr;
        } else {
          const { error: insErr } = await sb.from("entries").insert(payload);
          if (insErr) throw insErr;
        }
        dWrite.textContent = "OK";
        updateYearlyTotals(
          { ...payload, date: payload.work_date, parcels: (payload.parcels || 0) + helperParcels },
          { excludeRow: (row) => isVacationDate((row == null ? void 0 : row.work_date) || (row == null ? void 0 : row.date)) }
        );
        renderYearlyBadges();
        void persistForecastSnapshot(payload, user.id);
        const rows = await fetchEntries();
        if (Array.isArray(rows)) allRows = rows;
        rebuildAll();
        renderTomorrowForecast();
        editingKey = { user_id: user.id, work_date: date.value };
        clone.textContent = "Update";
        clone.classList.add("savedFlash");
        clone.classList.remove("ghost");
        setTimeout(() => clone.classList.remove("savedFlash"), 700);
      } catch (error) {
        console.error("Unable to save entry:", error);
        dWrite.textContent = "Failed";
        alert(`Entry was not saved: ${(error == null ? void 0 : error.message) || "network request timed out"}`);
        clone.textContent = idleLabel;
      } finally {
        clone.disabled = false;
        clone.classList.remove("saving");
      }
    });
  })();
  var _a2;
  (_a2 = $("btnEditLast")) == null ? void 0 : _a2.addEventListener("click", async () => {
    const rows = await fetchEntries();
    if (!rows.length) {
      alert("No entries yet.");
      return;
    }
    const latest = rows[0];
    $("date").value = latest.work_date;
    await loadByDate();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  var _a3;
  (_a3 = $("btnDeleteDay")) == null ? void 0 : _a3.addEventListener("click", async () => {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) {
      alert("No session. Try Link devices.");
      return;
    }
    const d = $("date").value;
    if (!d) {
      alert("Pick a date first.");
      return;
    }
    const { data: rowToDelete, error: fetchErr } = await sb.from("entries").select("*").eq("user_id", user.id).eq("work_date", d).maybeSingle();
    if (fetchErr && fetchErr.code !== "PGRST116") {
      alert(fetchErr.message);
      return;
    }
    if (!rowToDelete) {
      alert("No entry exists for this date.");
      return;
    }
    if (!confirm(`Delete your entry for ${d}? This cannot be undone (unless you press Undo).`)) return;
    const { error } = await sb.from("entries").delete().eq("user_id", user.id).eq("work_date", d);
    if (error) {
      alert(error.message);
      return;
    }
    lastDeleted = rowToDelete;
    showUndo(true);
    $("notes").value = "";
    parcels.value = 0;
    if (parcelHelperInput) parcelHelperInput.value = "0";
    if (misdeliveryInput) misdeliveryInput.value = "0";
    if (flatsMinutesInput) flatsMinutesInput.value = "";
    letters.value = 0;
    miles.value = 53;
    offDay.checked = false;
    start.value = "08:30";
    end.value = "";
    departTime.value = "";
    returnTime.value = "";
    mood.value = "";
    weather.value = "";
    if (temp) temp.value = "";
    if (boxholders) boxholders.value = "";
    if (dpsSaturation) dpsSaturation.value = "";
    if (sleepInput) sleepInput.value = "";
    if (drinkInput) drinkInput.value = "";
    computeBreakdown();
    const rows = await fetchEntries();
    allRows = rows;
    rebuildAll();
    alert(`Deleted ${d}. You can Undo now.`);
  });
  btnUndoDelete == null ? void 0 : btnUndoDelete.addEventListener("click", async () => {
    if (!lastDeleted) {
      showUndo(false);
      return;
    }
    dWrite.textContent = "\u2014";
    const { error } = await sb.from("entries").insert(lastDeleted);
    if (error) {
      alert("Undo failed: " + error.message);
      return;
    }
    const rows = await fetchEntries();
    allRows = rows;
    rebuildAll();
    alert(`Restored ${lastDeleted.work_date}.`);
    $("date").value = lastDeleted.work_date;
    await loadByDate();
    lastDeleted = null;
    showUndo(false);
  });
  async function fetchEntries() {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return [];
    const { data, error } = await sb.from("entries").select("*").eq("user_id", user.id).order("work_date", { ascending: false }).limit(365);
    if (error) {
      console.error(error);
      return null;
    }
    return applyHelperParcels(ensurePostHolidayTags(dedupeEntriesByDate(data || [])));
  }
  function dedupeEntriesByDate(rows) {
    const byDate = /* @__PURE__ */ new Map();
    const scoreRow = (row) => {
      let score = 0;
      if ((row == null ? void 0 : row.status) === "worked") score += 2;
      if (row == null ? void 0 : row.start_time) score += 1;
      if (row == null ? void 0 : row.depart_time) score += 1;
      if (row == null ? void 0 : row.end_time) score += 1;
      if (row == null ? void 0 : row.return_time) score += 1;
      if (Number(row == null ? void 0 : row.hours) > 0) score += 2;
      if (Number(row == null ? void 0 : row.parcels) > 0) score += 1;
      if (Number(row == null ? void 0 : row.letters) > 0) score += 1;
      return score;
    };
    const rowStamp = (row) => {
      const t = Date.parse((row == null ? void 0 : row.updated_at) || (row == null ? void 0 : row.created_at) || "");
      return Number.isFinite(t) ? t : 0;
    };
    for (const row of rows || []) {
      const key = row == null ? void 0 : row.work_date;
      if (!key) continue;
      const prev = byDate.get(key);
      if (!prev) {
        byDate.set(key, row);
        continue;
      }
      const prevStamp = rowStamp(prev);
      const nextStamp = rowStamp(row);
      if (nextStamp !== prevStamp) {
        byDate.set(key, nextStamp > prevStamp ? row : prev);
        continue;
      }
      byDate.set(key, scoreRow(row) >= scoreRow(prev) ? row : prev);
    }
    return [...byDate.values()].sort((a, b) => a.work_date < b.work_date ? 1 : -1);
  }
  function applyHelperParcels(rows) {
    return (rows || []).map((row) => {
      const helper = parseHelperParcelsFromWeatherString(row.weather_json || "");
      const misdelivery = Number.isFinite(Number(row == null ? void 0 : row.misdelivery_count)) ? Math.max(0, Math.round(Number(row.misdelivery_count))) : parseMisdeliveryFromWeatherString(row.weather_json || "");
      const flatsMinutes = Number.isFinite(Number(row == null ? void 0 : row.flats_minutes)) ? Math.max(0, Math.round(Number(row.flats_minutes))) : parseFlatsMinutesFromWeatherString(row.weather_json || "");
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
  function classifyRow(total, avg) {
    if (total == null || avg == null) return "";
    const diff = (total - avg) / avg;
    if (diff <= -0.15) return "light";
    if (diff >= 0.15) return "heavy";
    return "typical";
  }
  function renderTable(rows) {
    rows = rows || [];
    const tbody = document.querySelector("#tbl tbody");
    tbody.innerHTML = "";
    resetDiagnosticsCache();
    const model = getResidualModel(rows);
    const byDow = Array.from({ length: 7 }, () => []);
    rows.forEach((r) => {
      if (r.status === "off") return;
      const h = normalizeHoursValue(r.hours);
      const d = dowIndex(r.work_date);
      if (h > 0) byDow[d].push(h);
    });
    const avgByDow = byDow.map((list) => list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
    for (const r of rows) {
      const tot = normalizeHoursValue(r.hours) || null;
      const offH = r.office_minutes != null ? normalizeHoursValue(r.office_minutes).toFixed(2) : "";
      const rteH = r.route_minutes != null ? normalizeHoursValue(r.route_minutes).toFixed(2) : "";
      const dObj = DateTime.fromISO(r.work_date, { zone: ZONE });
      const dowShort = dObj.toFormat("ccc").charAt(0);
      const moon = moonPhaseEmoji(r.work_date);
      const d = dowIndex(r.work_date);
      const avg = avgByDow[d];
      const cls = classifyRow(tot, avg);
      const tr = document.createElement("tr");
      tr.classList.add("rowLink");
      if (cls) tr.classList.add(cls);
      tr.dataset.date = r.work_date;
      tr.tabIndex = 0;
      tr.innerHTML = `<td>${r.work_date}${vacMark(r.work_date)} (${dowShort}) ${moon}</td><td>R1</td><td>${r.status || "worked"}</td>
        <td class="right">${offH}</td><td class="right">${rteH}</td><td class="right">${tot != null ? tot.toFixed(2) : ""}</td>
        <td class="right">${r.parcels || 0}</td><td class="right">${r.letters || 0}</td><td class="right">${r.miles || 0}</td>
        <td>${r.weather_json || ""}</td><td></td>`;
      tbody.appendChild(tr);
    }
  }
  function revealMilestoneBadge(key) {
    const milestoneCard = document.getElementById("milestoneCard");
    if (!milestoneCard || !key) return;
    const body = milestoneCard.querySelector(":scope > .__collapseBody");
    if (body) body.style.display = "";
    try {
      localStorage.setItem("routeStats.collapse.milestoneCard", "0");
    } catch (_err) {
    }
    renderYearlyBadges();
    window.requestAnimationFrame(() => {
      const target = document.querySelector(`[data-badge-key="${key}"]`) || milestoneCard;
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      const previousOutline = target.style.outline;
      const previousOffset = target.style.outlineOffset;
      target.style.outline = "2px solid var(--good)";
      target.style.outlineOffset = "4px";
      window.setTimeout(() => {
        target.style.outline = previousOutline;
        target.style.outlineOffset = previousOffset;
      }, 2600);
    });
  }
  function renderYearlyBadges() {
    const container = document.getElementById("milestoneBadges");
    const toggleBtn = document.getElementById("milestoneHistoryToggle");
    const historyContainer = document.getElementById("milestoneHistory");
    if (!container) return;
    try {
      const year = (/* @__PURE__ */ new Date()).getFullYear();
      const badges = getStored("routeStats.badges", []) || [];
      const totals = getStored("routeStats.yearlyTotals", {}) || {};
      const yearlyThresholds = Object.entries(YEARLY_THRESHOLDS || {});
      const cumulativeThresholds = Object.entries(CUMULATIVE_THRESHOLDS || {});
      if (!yearlyThresholds.length) {
        container.innerHTML = '<p class="muted">Milestones coming soon.</p>';
        return;
      }
      const workedRows = (allRows || []).filter((r) => r && r.status !== "off" && !isVacationDate(r.work_date || r.date));
      const yearRows = workedRows.filter((r) => {
        const iso = r.work_date || r.date;
        return iso && new Date(iso).getFullYear() === year;
      });
      const sumMetric = (rows, key) => {
        if (key === "hours") return rows.reduce((t, r) => t + normalizeHoursValue(r.hours), 0);
        return rows.reduce((t, r) => t + (Number(r == null ? void 0 : r[key]) || 0), 0);
      };
      const currentYearTotals = {
        parcels: sumMetric(yearRows, "parcels"),
        letters: sumMetric(yearRows, "letters"),
        hours: sumMetric(yearRows, "hours")
      };
      const lifetimeTotals = {
        parcels: sumMetric(workedRows, "parcels"),
        letters: sumMetric(workedRows, "letters"),
        hours: sumMetric(workedRows, "hours")
      };
      const currentWeight = CURRENT_LETTER_WEIGHT || 0.33;
      const recordDefs = [
        { id: "mostParcels", label: "Most parcels ever", type: "max", value: (r) => Number(r == null ? void 0 : r.parcels) || 0, format: (v) => `${Math.round(v).toLocaleString()} parcels` },
        { id: "leastParcels", label: "Least parcels ever", type: "min", value: (r) => Number(r == null ? void 0 : r.parcels) || 0, format: (v) => `${Math.round(v).toLocaleString()} parcels` },
        { id: "mostLetters", label: "Most letters ever", type: "max", value: (r) => Number(r == null ? void 0 : r.letters) || 0, format: (v) => `${Math.round(v).toLocaleString()} letters` },
        { id: "leastLetters", label: "Least letters ever", type: "min", value: (r) => Number(r == null ? void 0 : r.letters) || 0, format: (v) => `${Math.round(v).toLocaleString()} letters` },
        { id: "highestVolume", label: "Heaviest volume ever", type: "max", value: (r) => combinedVolume(Number(r == null ? void 0 : r.parcels) || 0, Number(r == null ? void 0 : r.letters) || 0, currentWeight), format: (v) => `${v.toFixed(1)} vol` },
        { id: "lowestVolume", label: "Lightest volume ever", type: "min", value: (r) => combinedVolume(Number(r == null ? void 0 : r.parcels) || 0, Number(r == null ? void 0 : r.letters) || 0, currentWeight), format: (v) => `${v.toFixed(1)} vol` },
        { id: "quickestRoute", label: "Quickest route time", type: "min", value: (r) => routeAdjustedHours(r), valid: (v) => Number.isFinite(v) && v > 0, format: (v) => `${v.toFixed(2)}h` }
      ];
      const computeRecord = (def) => {
        let best = null;
        for (const row of workedRows) {
          const value = def.value(row);
          const isValid = typeof def.valid === "function" ? def.valid(value) : Number.isFinite(value);
          if (!isValid) continue;
          if (!best) {
            best = { row, value };
            continue;
          }
          const beats = def.type === "min" ? value < best.value : value > best.value;
          if (beats) best = { row, value };
        }
        return best;
      };
      const records = recordDefs.map((def) => ({ def, best: computeRecord(def) })).filter((entry) => entry.best);
      const section = (title, body) => `
        <div style="margin-top:12px">
          <div style="font-weight:700;margin-bottom:8px">${title}</div>
          <div class="badge-history-grid">${body}</div>
        </div>
      `;
      const yearlyMarkup = yearlyThresholds.map(([id, { label, key, threshold }]) => {
        const unlocked = badges.find((b) => b && b.id === id && b.year === year);
        const progressVal = Number((currentYearTotals == null ? void 0 : currentYearTotals[key]) || 0);
        const progress = Number.isFinite(progressVal) ? progressVal : 0;
        const status = unlocked ? "unlocked" : "locked";
        const metricTitle = key.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
        const progressDisplay = key === "hours" ? progress.toFixed(1) : Math.max(0, progress).toLocaleString();
        const remaining = Math.max(0, threshold - progress);
        const unlockUnit = key === "hours" ? `${remaining.toFixed(2)} hours to unlock in ${year}` : `${Math.round(remaining).toLocaleString()} ${metricTitle.toLowerCase()} to unlock in ${year}`;
        if (unlocked) {
          return `<div class="badge-history-item achieved" data-badge-key="${buildBadgeStorageKey({ id, year, scope: "yearly" }) || ""}">
  <div class="badge-history-name">${label}</div>
  <div class="badge-history-note">${unlocked.message}</div>
</div>`;
        }
        return `<div class="badge-card ${status}" data-badge-key="${buildBadgeStorageKey({ id, year, scope: "yearly" }) || ""}">
  <div class="badge-count">
    ${progressDisplay}
    <small>${metricTitle}</small>
  </div>
  <div class="badge-info"><h4>${label}</h4><p>${unlockUnit}</p></div>
</div>`;
      }).join("");
      const cumulativeMarkup = cumulativeThresholds.map(([id, { label, key, threshold }]) => {
        const unlocked = badges.find((b) => b && b.id === id && b.scope === "lifetime");
        const progressVal = Number((lifetimeTotals == null ? void 0 : lifetimeTotals[key]) || 0);
        const progress = Number.isFinite(progressVal) ? progressVal : 0;
        const metricTitle = key.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
        const progressDisplay = key === "hours" ? progress.toFixed(1) : Math.max(0, progress).toLocaleString();
        if (!unlocked && progress < threshold) return "";
        const thresholdLabel = key === "hours" ? `${threshold.toLocaleString()} lifetime hours!` : `${threshold.toLocaleString()} lifetime ${metricTitle.toLowerCase()}!`;
        return `<div class="badge-history-item achieved" data-badge-key="${buildBadgeStorageKey({ id, scope: "lifetime" }) || ""}">
  <div class="badge-history-name">${label}</div>
  <div class="badge-history-note">\u{1F3C5} ${thresholdLabel}</div>
</div>`;
      }).filter(Boolean).join("");
      const recordsMarkup = records.map(({ def, best }) => {
        var _a5, _b;
        const iso = ((_a5 = best.row) == null ? void 0 : _a5.work_date) || ((_b = best.row) == null ? void 0 : _b.date) || "\u2014";
        return `<div class="badge-history-item achieved">
  <span class="badge-history-value">${def.format(best.value)}</span>
  <small>${def.label}</small>
  <div class="badge-history-note">${iso}</div>
</div>`;
      }).join("");
      container.innerHTML = [
        section(`${year} milestones`, yearlyMarkup || '<p class="muted">No yearly milestones defined.</p>'),
        section("Lifetime milestones (cumulative)", cumulativeMarkup || '<p class="muted">Future cumulative unlocks stay hidden until earned.</p>'),
        section("All-time records", recordsMarkup || '<p class="muted">No records yet.</p>')
      ].join("");
      const historyYears = Object.keys(totals).map((y) => Number(y)).filter((y) => y && y !== year).sort((a, b) => b - a);
      if (toggleBtn) {
        toggleBtn.style.display = historyYears.length ? "" : "none";
        toggleBtn.textContent = showMilestoneHistory ? "Hide previous years" : "Show previous years";
        toggleBtn.onclick = () => {
          showMilestoneHistory = !showMilestoneHistory;
          renderYearlyBadges();
        };
      }
      if (historyContainer) {
        if (!showMilestoneHistory || !historyYears.length) {
          historyContainer.style.display = "none";
          historyContainer.innerHTML = "";
        } else {
          const historyMarkup = historyYears.map((y) => {
            const stats = totals[y] || { parcels: 0, letters: 0, hours: 0 };
            const entries = Object.entries(YEARLY_THRESHOLDS).map(([id, { label, key, threshold }]) => {
              const value = Number(stats[key]) || 0;
              const unlocked = badges.find((b) => b && b.id === id && b.year === y);
              const metricTitle = key.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
              const remaining = Math.max(0, (threshold || 0) - value);
              const statusCls = unlocked ? "achieved" : "";
              const note = unlocked ? unlocked.message : threshold ? key === "hours" ? `${remaining.toFixed(2)} hours to unlock in ${y}` : `${Math.round(remaining).toLocaleString()} ${metricTitle.toLowerCase()} to unlock in ${y}` : "";
              const labelBlock = unlocked ? `<div class="badge-history-note">${note}</div>` : note ? `<div class="badge-history-note">${note}</div>` : "";
              return `<div class="badge-history-item ${statusCls}">
  <span class="badge-history-value">${Math.max(0, value).toLocaleString()}</span>
  <small>${metricTitle}</small>
  ${unlocked ? `<div class="badge-history-name">${label}</div>` : ""}
  ${labelBlock}
</div>`;
            }).join("");
            return `<div class="badge-history-year">
  <h5>${y}</h5>
  <div class="badge-history-grid">${entries}</div>
</div>`;
          }).join("");
          historyContainer.innerHTML = historyMarkup;
          historyContainer.style.display = "";
        }
      }
    } catch (err) {
      console.warn("renderYearlyBadges error", err);
      container.innerHTML = '<p class="muted">Unable to load milestones.</p>';
      if (historyContainer) historyContainer.style.display = "none";
      if (toggleBtn) toggleBtn.style.display = "none";
    }
  }
  var VERSION_TAG = (function() {
    try {
      return "v" + DateTime.now().setZone(ZONE).toFormat("yyyy-MM-dd");
    } catch (_) {
      return "v-current";
    }
  })();
  function toCsv(rows) {
    const headers = ["work_date", "route", "status", "start_time", "depart_time", "return_time", "end_time", "hours", "office_minutes", "route_minutes", "parcels", "letters", "miles", "misdelivery_count", "flats_minutes", "mood", "notes", "weather_json", "created_at"];
    const lines = [headers.join(",")];
    for (const r of rows) {
      const vals = headers.map((h) => {
        let v;
        if (h === "route") v = "R1";
        else if (h === "misdelivery_count") {
          const fromRow = Number(r == null ? void 0 : r.misdelivery_count);
          v = Number.isFinite(fromRow) ? Math.max(0, Math.round(fromRow)) : parseMisdeliveryFromWeatherString((r == null ? void 0 : r.weather_json) || "");
        } else if (h === "flats_minutes") {
          const fromRow = Number(r == null ? void 0 : r.flats_minutes);
          const parsed = Number.isFinite(fromRow) && fromRow >= 0 ? Math.round(fromRow) : parseFlatsMinutesFromWeatherString((r == null ? void 0 : r.weather_json) || "");
          v = parsed == null ? "" : parsed;
        } else v = r[h];
        if (v == null) return "";
        const s = String(v).replace(/"/g, '""');
        return /[",\n]/.test(s) ? '"' + s + '"' : s;
      });
      lines.push(vals.join(","));
    }
    return lines.join("\n");
  }
  $("exportCsv").addEventListener("click", async () => {
    const rows = allRows.length ? allRows : await fetchEntries();
    const blob = new Blob([toCsv(rows)], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `route-stats-all_${VERSION_TAG}.csv`;
    a.click();
  });
  $("exportCsvFiltered").addEventListener("click", async () => {
    const rows = applySearch(allRows.length ? allRows : await fetchEntries());
    const blob = new Blob([toCsv(rows)], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `route-stats-filtered_${VERSION_TAG}.csv`;
    a.click();
  });
  var showUidBtn = $("showUid");
  showUidBtn == null ? void 0 : showUidBtn.addEventListener("click", async () => {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) {
      alert("No session. Use Link devices.");
      return;
    }
    alert(`Current user id (account key):
${user.id}

Entries are filtered by this id.`);
  });
  var importFile = $("importFile");
  var _a4;
  (_a4 = $("importCsv")) == null ? void 0 : _a4.addEventListener("click", () => importFile.click());
  importFile == null ? void 0 : importFile.addEventListener("change", async () => {
    var _a5;
    const file = (_a5 = importFile.files) == null ? void 0 : _a5[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) {
      alert("CSV is empty");
      return;
    }
    const headers = lines[0].split(",").map((h) => h.trim().replace(/^"|"$/g, ""));
    const idx = (n) => headers.indexOf(n);
    const splitCsv = (row) => row.split(/,(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)/);
    const unq = (v) => /^".*"$/.test(v) ? v.slice(1, -1).replace(/""/g, '"') : v;
    const { data: { user } } = await sb.auth.getUser();
    if (!user) {
      alert("No session. Use Link devices.");
      return;
    }
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = splitCsv(lines[i]);
      const get = (name) => {
        var _a6;
        return unq((_a6 = cols[idx(name)]) != null ? _a6 : "");
      };
      const misRaw = +(get("misdelivery_count") || 0);
      const misCount = Number.isFinite(misRaw) && misRaw > 0 ? Math.round(misRaw) : 0;
      const flatsRaw = +(get("flats_minutes") || 0);
      const flatsMinutes = Number.isFinite(flatsRaw) && flatsRaw >= 0 ? Math.round(flatsRaw) : null;
      let weatherJson = get("weather_json") || null;
      if (misCount > 0 && !/Misdelivery:/i.test(String(weatherJson || ""))) weatherJson = weatherJson ? `${weatherJson} \xB7 Misdelivery:${misCount}` : `Misdelivery:${misCount}`;
      if (flatsMinutes != null && !/FlatsTime:/i.test(String(weatherJson || ""))) weatherJson = weatherJson ? `${weatherJson} \xB7 FlatsTime:${flatsMinutes}` : `FlatsTime:${flatsMinutes}`;
      const r = { user_id: user.id, work_date: get("work_date"), route: "R1", status: get("status") || "worked", start_time: get("start_time") || null, depart_time: get("depart_time") || null, return_time: get("return_time") || null, end_time: get("end_time") || null, hours: +(get("hours") || 0) || null, office_minutes: get("office_minutes") || null, route_minutes: get("route_minutes") || null, parcels: +(get("parcels") || 0) || 0, letters: +(get("letters") || 0) || 0, miles: +(get("miles") || 0) || 0, mood: get("mood") || null, notes: get("notes") || null, weather_json: weatherJson };
      if (r.work_date) rows.push(r);
    }
    if (!rows.length) {
      alert("No rows detected");
      return;
    }
    const chunk = 200;
    for (let i = 0; i < rows.length; i += chunk) {
      const slice = rows.slice(i, i + chunk);
      const { error } = await sb.from("entries").insert(slice);
      if (error) {
        alert("Import failed: " + error.message);
        return;
      }
    }
    const fresh = await fetchEntries();
    allRows = fresh;
    rebuildAll();
    alert(`Imported ${rows.length} rows into this account.`);
  });
  function getActiveWeekContext(workRows, now = DateTime.now().setZone(ZONE)) {
    const todayIso2 = now.toISODate();
    const hasTodayWorkedRow = (workRows || []).some((r) => hasMeaningfulWorkedData(r, todayIso2));
    const activeDay = hasTodayWorkedRow ? now : now.minus({ days: 1 });
    const weekStart = startOfWeekMonday(activeDay);
    const activeDayIndex = activeDay < weekStart ? -1 : (activeDay.weekday + 6) % 7;
    return {
      todayIso: todayIso2,
      hasTodayWorkedRow,
      activeDay,
      activeEnd: activeDay.endOf("day"),
      activeDayIndex
    };
  }
  function hasMeaningfulWorkedData(row, iso = null) {
    if (!row || row.status === "off") return false;
    if (iso && row.work_date !== iso) return false;
    if (normalizeHoursValue(row.hours) > 0) return true;
    if (normalizeHoursValue(row.office_minutes) > 0) return true;
    if (routeAdjustedHours(row) > 0) return true;
    if ((+row.parcels || 0) > 0) return true;
    if ((+row.letters || 0) > 0) return true;
    return false;
  }
  function buildSnapshot(rows) {
    var _a5, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t, _u, _v;
    rows = filterRowsForView(rows || []);
    const today = DateTime.now().setZone(ZONE);
    const dow = today.weekday % 7;
    const workRows = rows.filter((r) => r.status !== "off");
    const { activeDay, activeEnd, activeDayIndex } = getActiveWeekContext(workRows, today);
    const hasTodayWorkedRow = workRows.some((r) => hasMeaningfulWorkedData(r, today.toISODate()));
    const prediction = buildPredictionRecord(workRows, { now: today });
    const predictedTotalHours = (_b = (_a5 = prediction == null ? void 0 : prediction.predicted) == null ? void 0 : _a5.totalHours) != null ? _b : null;
    const todayRow = (prediction == null ? void 0 : prediction.row) || null;
    const dismissedResiduals = loadDismissedResiduals(parseDismissReasonInput);
    const dismissedSet = new Set((dismissedResiduals || []).map((item) => item == null ? void 0 : item.iso).filter(Boolean));
    expEnd.textContent = ((_c = prediction == null ? void 0 : prediction.predicted) == null ? void 0 : _c.endTime) || "\u2014";
    expMeta.textContent = `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dow]} avg ${predictedTotalHours ? predictedTotalHours.toFixed(2) + "h" : "\u2014"}`;
    if (routeExpectedEl && routeExpectedMeta && routeHitMissEl && routeHitMissMeta) {
      const model = getResidualModel(workRows);
      const hasModel = !!(model && Number.isFinite(model.a) && Number.isFinite(model.bp) && Number.isFinite(model.bl));
      const routeResidualEntry = hasModel && (prediction == null ? void 0 : prediction.iso) ? (model.residuals || []).find((r) => (r == null ? void 0 : r.iso) === prediction.iso) || null : null;
      const routeModelPredictedMinutes = routeResidualEntry ? Math.round(routeResidualEntry.predMin) : hasModel && todayRow ? (() => {
        const parcels2 = +todayRow.parcels || 0;
        const letters2 = +todayRow.letters || 0;
        if (parcels2 <= 0 && letters2 <= 0) return null;
        return Math.round(model.a + model.bp * parcels2 + model.bl * letters2);
      })() : null;
      const predictedRouteHours = Number.isFinite(routeModelPredictedMinutes) ? routeModelPredictedMinutes / 60 : (_e = (_d = prediction == null ? void 0 : prediction.predicted) == null ? void 0 : _d.routeHours) != null ? _e : null;
      const predictedRouteMin = Number.isFinite(predictedRouteHours) ? Math.round(predictedRouteHours * 60) : null;
      const actualRouteMin = routeResidualEntry ? Math.round(routeResidualEntry.routeMin) : todayRow ? routeAdjustedMinutes(todayRow) : null;
      if (Number.isFinite(actualRouteMin) && actualRouteMin > 0) {
        scorePreShiftRouteForecast(prediction == null ? void 0 : prediction.iso, actualRouteMin);
      }
      const routeResidualMin = Number.isFinite(predictedRouteMin) && Number.isFinite(actualRouteMin) ? Math.round(actualRouteMin - predictedRouteMin) : null;
      const routeHitMiss = routeResidualMin == null ? null : Math.abs(routeResidualMin) <= 15 ? "Hit" : "Miss";
      routeExpectedEl.textContent = Number.isFinite(predictedRouteMin) ? `${(predictedRouteMin / 60).toFixed(2)}h` : "\u2014";
      routeExpectedMeta.textContent = hasModel && Number.isFinite(routeModelPredictedMinutes) ? `Route model \xB7 R\xB2 ${(Math.max(0, Math.min(1, model.r2 || 0)) * 100).toFixed(0)}%` : Number.isFinite(predictedRouteMin) ? "Weekday avg fallback" : "Route model pending";
      if (!Number.isFinite(actualRouteMin) || routeResidualMin == null) {
        routeHitMissEl.textContent = "\u2014";
        routeHitMissMeta.textContent = "No route result logged";
      } else {
        const deltaClass = routeHitMiss === "Hit" ? "eval-good" : "eval-bad";
        const deltaPrefix = routeResidualMin > 0 ? "+" : "";
        routeHitMissEl.textContent = `${(actualRouteMin / 60).toFixed(2)}h`;
        routeHitMissMeta.innerHTML = `<span class="${deltaClass}">${routeHitMiss || "\u0394"} ${deltaPrefix}${routeResidualMin}m</span> \xB7 Pred ${(predictedRouteMin / 60).toFixed(2)}h`;
      }
      routeHitMissEl.title = Number.isFinite(routeResidualMin) ? `Route residual ${routeResidualMin > 0 ? "+" : ""}${routeResidualMin}m (actual minus predicted)` : "No route result logged yet";
    }
    if (routeHitMissTile) {
      const iso = (prediction == null ? void 0 : prediction.iso) || null;
      const routeModel = getResidualModel(workRows);
      const isDismissedRoute = !!(iso && dismissedSet.has(iso));
      const canTagRoute = !!(iso && todayRow && routeModel && Number.isFinite(routeAdjustedMinutes(todayRow)) && !isDismissedRoute);
      routeHitMissTile.style.cursor = canTagRoute ? "pointer" : "";
      routeHitMissTile.title = canTagRoute ? "Click for Tag route residual, Open Diagnostics, or Read full notes" : isDismissedRoute ? "Already tagged/dismissed. Reinstate from Manage dismissed to tag this route residual again." : "No route-model result available yet";
      if (routeHitMissMeta && canTagRoute) {
        routeHitMissMeta.innerHTML += ` <span class="muted">\xB7 Click to tag route residual</span>`;
      }
      routeHitMissTile.onclick = async (event) => {
        var _a6;
        if (!canTagRoute || !iso) return;
        if (event.target.closest("button,a,input,select,textarea")) return;
        const noteText = ((todayRow == null ? void 0 : todayRow.notes) || "").trim();
        const choice = window.prompt(
          `Route model result for ${iso}

Choose action:
1 = Tag route residual
2 = Open Diagnostics
3 = Read full`,
          "1"
        );
        if (!choice) return;
        const normalized = choice.trim().toLowerCase();
        if (normalized === "1" || normalized === "tag" || normalized === "dismiss") {
          await triggerTagDismissForIso(allRows || rows || [], iso);
          return;
        }
        if (normalized === "2" || normalized === "diag" || normalized === "diagnostics") {
          try {
            (_a6 = document.getElementById("diagnosticsCard")) == null ? void 0 : _a6.scrollIntoView({ behavior: "smooth", block: "start" });
          } catch (_) {
          }
          return;
        }
        if (normalized === "3" || normalized === "read" || normalized === "notes") {
          window.alert(noteText || "No notes recorded for this day.");
        }
      };
    }
    (function enableTileHelp() {
      try {
        const pairs = [
          { id: "badgeVolume", help: "helpVolume" },
          { id: "badgeRouteEff", help: "helpRouteEff" },
          { id: "badgeOverall", help: "helpOverall" }
        ];
        pairs.forEach((p) => {
          const badge = document.getElementById(p.id);
          const help = document.getElementById(p.help);
          const tile = badge == null ? void 0 : badge.closest(".stat");
          if (!badge || !help || !tile) return;
          if (tile.dataset.helpReady) return;
          tile.dataset.helpReady = "1";
          tile.style.cursor = "pointer";
          tile.setAttribute("tabindex", "0");
          const toggle = () => {
            help.style.display = help.style.display === "none" || !help.style.display ? "block" : "none";
          };
          tile.addEventListener("click", (e) => {
            if (e.target.closest("button,a,input,select,textarea")) return;
            toggle();
          });
          tile.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              toggle();
            }
          });
        });
      } catch (_) {
      }
    })();
    const letterW = CURRENT_LETTER_WEIGHT || 0.33;
    const volMetric = (r) => combinedVolume(r.parcels || 0, r.letters || 0, letterW);
    const vols = workRows.map(volMetric);
    const v = todayRow ? volMetric(todayRow) : null;
    const rank = (arr, x) => {
      const s = [...arr].sort((a, b) => a - b);
      let idx = s.findIndex((n) => x <= n);
      if (idx < 0) idx = s.length - 1;
      return (idx + 1) / s.length;
    };
    const volScore10 = vols.length ? Math.round(rank(vols, v) * 10) : null;
    const badgeVolumeToday = document.getElementById("badgeVolumeToday");
    if (volScore10 == null) badgeVolume.textContent = "\u2014";
    else badgeVolume.textContent = `${volScore10}/10`;
    if (badgeVolumeToday) {
      if (Number.isFinite(v) && v > 0) {
        badgeVolumeToday.style.display = "inline";
        badgeVolumeToday.textContent = `vol today: ${v.toFixed(1)}`;
      } else {
        badgeVolumeToday.style.display = "none";
        badgeVolumeToday.textContent = "\u2014";
      }
    }
    try {
      if (vols.length && Number.isFinite(v) && v > 0) {
        const s = [...vols].sort((a, b) => a - b);
        const min = s[0], max = s[s.length - 1];
        const mid = Math.floor(s.length / 2);
        const med = s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
        const pct2 = Math.round(rank(vols, v) * 100);
        const volTip = `Volume today: ${v.toFixed(1)} (parcels + ${letterW.toFixed(2)}\xD7letters)
Score: ${volScore10}/10 \u2248 ${pct2}th percentile of ${vols.length} worked day(s)
Range: min ${min.toFixed(1)} \u2022 median ${med.toFixed(1)} \u2022 max ${max.toFixed(1)}`;
        badgeVolume.title = volTip;
        try {
          const tile = badgeVolume.closest(".stat");
          if (tile) tile.title = volTip;
        } catch (_) {
        }
        const hv = document.getElementById("helpVolume");
        if (hv) hv.textContent = `Rank (all-time): ${volScore10}/10 (~${pct2}th percentile). Today ${v.toFixed(1)}; min ${min.toFixed(1)}, median ${med.toFixed(1)}, max ${max.toFixed(1)}.`;
      } else {
        badgeVolume.title = "No current-day volume logged yet";
        try {
          const tile = badgeVolume.closest(".stat");
          if (tile) tile.title = "No current-day volume logged yet";
        } catch (_) {
        }
        const hv = document.getElementById("helpVolume");
        if (hv) hv.textContent = "No current-day volume logged yet.";
      }
    } catch (_) {
    }
    const rhs = workRows.filter((r) => dowIndex(r.work_date) === dow).map((r) => routeAdjustedHours(r)).filter((n) => n > 0);
    const rteAvg = rhs.length ? rhs.reduce((a, b) => a + b, 0) / rhs.length : null;
    const todayRoute = workRows[0] ? routeAdjustedHours(workRows[0]) : null;
    const rteScore = rteAvg && todayRoute != null && rteAvg > 0 ? Math.max(0, Math.min(10, Math.round((1 - (todayRoute - rteAvg) / Math.max(1, rteAvg)) * 10))) : 0;
    badgeRouteEff.textContent = `${rteScore}/10`;
    try {
      const deltaPct = rteAvg && todayRoute != null && rteAvg > 0 ? Math.round((todayRoute - rteAvg) / rteAvg * 100) : null;
      const adjNote = `adjusted \u2212${boxholderAdjMinutes(workRows[0]) || 0}m (\u2248${(boxholderAdjMinutes(workRows[0]) || 0) / 60}h) for boxholders`;
      badgeRouteEff.title = `Route minutes (adjusted): ${todayRoute != null ? Math.round(todayRoute) : "\u2014"} vs weekday avg ${rteAvg != null ? Math.round(rteAvg) : "\u2014"}
\u0394 vs avg: ${deltaPct == null ? "\u2014" : deltaPct >= 0 ? "+" + deltaPct : "\u2212" + Math.abs(deltaPct)}%
Score: ${rteScore}/10 (higher is better)
Note: ${adjNote}`;
      const hr = document.getElementById("helpRouteEff");
      if (hr) {
        hr.innerHTML = `Adjusted route min vs weekday avg.<br>Today ${todayRoute != null ? Math.round(todayRoute) : "\u2014"} vs avg ${rteAvg != null ? Math.round(rteAvg) : "\u2014"}. Score ${rteScore}/10.
          <br><button id="linkRouteEffDetails" class="ghost btn-compact" type="button">Open Weekly Compare</button>`;
        setTimeout(() => {
          const btn = document.getElementById("linkRouteEffDetails");
          if (btn) {
            btn.onclick = (e) => {
              var _a6;
              e.preventDefault();
              try {
                (_a6 = document.getElementById("mixVizCard")) == null ? void 0 : _a6.scrollIntoView({ behavior: "smooth", block: "start" });
              } catch (_) {
              }
            };
          }
        }, 0);
      }
    } catch (_) {
    }
    const totToday = (_g = (_f = prediction == null ? void 0 : prediction.actual) == null ? void 0 : _f.totalHours) != null ? _g : 0;
    const exp = predictedTotalHours || 0;
    const overallScore = exp > 0 ? Math.max(0, Math.min(10, Math.round((1 - (totToday - exp) / Math.max(1, exp)) * 10))) : 0;
    badgeOverall.textContent = `${overallScore}/10`;
    try {
      const deltaPctTot = exp > 0 ? Math.round((totToday - exp) / exp * 100) : null;
      badgeOverall.title = `Total hours: ${totToday.toFixed(2)} vs expected ${exp ? exp.toFixed(2) : "\u2014"} (weekday avg)
\u0394 vs expected: ${deltaPctTot == null ? "\u2014" : deltaPctTot >= 0 ? "+" + deltaPctTot : "\u2212" + Math.abs(deltaPctTot)}%
Score: ${overallScore}/10 (higher is better)`;
      const ho = document.getElementById("helpOverall");
      if (ho) ho.textContent = `Total hours vs weekday expected. Today ${totToday.toFixed(2)}h vs exp ${exp ? exp.toFixed(2) + "h" : "\u2014"}. Score ${overallScore}/10.`;
    } catch (_) {
    }
    const tripRaw = todayRow ? parseSecondTripFromRow(todayRow) : null;
    const evalHourly = getHourlyRateFromEval();
    let extraTrip = null;
    if (tripRaw) {
      const miles2 = Math.max(0, +tripRaw.m || 0);
      const actual = Math.max(0, +tripRaw.t || 0);
      const emaRaw = tripRaw.e != null && tripRaw.e !== "" ? +tripRaw.e : NaN;
      const emaVal = Number.isFinite(emaRaw) && emaRaw >= 0 ? emaRaw : readStoredEma();
      if (miles2 > 0 || actual > 0) {
        const paidMinutes = miles2 * 2;
        const gas = miles2 * emaVal;
        const timePay = evalHourly != null ? paidMinutes / 60 * evalHourly : null;
        const payout = gas + (timePay || 0);
        extraTrip = {
          miles: miles2,
          actual,
          ema: emaVal,
          paidMinutes,
          gas,
          timePay,
          payout
        };
      }
    }
    try {
      const tile = document.getElementById("extraTripTodayTile");
      const valEl = document.getElementById("extraTripTodayVal");
      const metaEl = document.getElementById("extraTripTodayMeta");
      if (tile && valEl && metaEl) {
        if (!extraTrip) {
          tile.style.display = "none";
        } else {
          tile.style.display = "";
          valEl.textContent = `$${extraTrip.payout.toFixed(2)}`;
          const metaParts = [];
          metaParts.push(`${extraTrip.miles.toFixed(1)} mi`);
          metaParts.push(`Paid ${extraTrip.paidMinutes.toFixed(0)}m`);
          if (extraTrip.actual > 0) metaParts.push(`Actual ${extraTrip.actual.toFixed(0)}m`);
          metaParts.push(`Gas $${extraTrip.gas.toFixed(2)}`);
          if (extraTrip.timePay != null) metaParts.push(`Time $${extraTrip.timePay.toFixed(2)}`);
          metaEl.textContent = metaParts.join(" \xB7 ");
          tile.title = `Miles ${extraTrip.miles.toFixed(2)} \xB7 Paid ${extraTrip.paidMinutes.toFixed(0)}m \xB7 Actual ${extraTrip.actual.toFixed(0)}m \xB7 EMA $${extraTrip.ema.toFixed(2)}/mi`;
        }
      }
    } catch (_) {
    }
    try {
      const tile = document.getElementById("todayHourlyTile");
      const valEl = document.getElementById("todayHourlyRate");
      const metaEl = document.getElementById("todayHourlyMeta");
      if (tile && valEl && metaEl) {
        if (evalHourly == null || !(totToday > 0)) {
          tile.style.display = "none";
        } else {
          const basePay = evalHourly * totToday;
          const extraPay = extraTrip ? extraTrip.payout : 0;
          const runRate = (basePay + extraPay) / Math.max(totToday, 0.01);
          tile.style.display = "";
          valEl.textContent = `$${runRate.toFixed(2)}`;
          const metaParts = [`Base $${basePay.toFixed(2)}`];
          if (extraPay > 0) {
            metaParts.push(`Extra $${extraPay.toFixed(2)}`);
          }
          metaParts.push(`${totToday.toFixed(2)}h`);
          metaEl.textContent = metaParts.join(" \xB7 ");
          const lines = [`Base pay (est.): $${basePay.toFixed(2)} for ${totToday.toFixed(2)}h (@ $${evalHourly.toFixed(2)}/h)`];
          if (extraTrip) {
            const timeLine = extraTrip.timePay != null ? `Time $${extraTrip.timePay.toFixed(2)}` : null;
            const extras = [`Gas $${extraTrip.gas.toFixed(2)}`];
            if (timeLine) extras.push(timeLine);
            lines.push(`Extra trip payout: $${extraTrip.payout.toFixed(2)} (${extras.join(" + ")})`);
          }
          tile.title = lines.join("\n");
        }
      }
    } catch (_) {
    }
    const calendarWeekStart = startOfWeekMonday(today);
    const calendarWeekEnd = hasTodayWorkedRow ? today.endOf("day") : today.minus({ days: 1 }).endOf("day");
    const weekStart = calendarWeekStart;
    const weekEnd = calendarWeekEnd;
    const prevWeekStart = startOfWeekMonday(today.minus({ weeks: 1 }));
    const prevWeekEnd = endOfWeekSunday2(today.minus({ weeks: 1 }));
    const priorWeekStart = startOfWeekMonday(today.minus({ weeks: 2 }));
    const priorWeekEnd = endOfWeekSunday2(today.minus({ weeks: 2 }));
    const inRange = (r, from, to) => {
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      return d >= from && d <= to;
    };
    const sum = (arr, fn) => arr.reduce((t, x) => t + (fn(x) || 0), 0);
    const thisW = workRows.filter((r) => inRange(r, weekStart, weekEnd));
    const lastW = workRows.filter((r) => inRange(r, prevWeekStart, prevWeekEnd));
    const priorW = workRows.filter((r) => inRange(r, priorWeekStart, priorWeekEnd));
    const daysWorked = (arr) => arr.filter((r) => normalizeHoursValue(r.hours) > 0).length;
    const dThis = daysWorked(thisW), dLast = daysWorked(lastW), dPrior = daysWorked(priorW);
    const hThis = sum(thisW, (r) => normalizeHoursValue(r.hours)), pThis = sum(thisW, (r) => +r.parcels || 0), lThis = sum(thisW, (r) => +r.letters || 0);
    const hLast = sum(lastW, (r) => normalizeHoursValue(r.hours)), pLast = sum(lastW, (r) => +r.parcels || 0), lLast = sum(lastW, (r) => +r.letters || 0);
    const calendarMode = getWeeklyComparisonMode("calendar_same_range");
    const weekHoursPacket = buildWeeklyComparisonPacket("calendar_same_range", {
      currentTotal: hThis,
      referenceTotal: hLast,
      currentDays: dThis,
      referenceDays: dLast
    });
    const weekParcelsPacket = buildWeeklyComparisonPacket("calendar_same_range", {
      currentTotal: pThis,
      referenceTotal: pLast,
      currentDays: dThis,
      referenceDays: dLast
    });
    const weekLettersPacket = buildWeeklyComparisonPacket("calendar_same_range", {
      currentTotal: lThis,
      referenceTotal: lLast,
      currentDays: dThis,
      referenceDays: dLast
    });
    $("wkHours").textContent = `${(hThis || 0).toFixed(2)} / ${(hLast || 0).toFixed(2)}`;
    $("wkParcels").textContent = `${pThis || 0} / ${pLast || 0}`;
    $("wkLetters").textContent = `${lThis || 0} / ${lLast || 0}`;
    try {
      const tileHours = document.getElementById("tileWkHours");
      const tileParcels = document.getElementById("tileWkParcels");
      const tileLetters = document.getElementById("tileWkLetters");
      const hoursSummary = formatWeeklyComparisonSummary(weekHoursPacket, { currentLabel: "This week", referenceLabel: "Last week", valueFormatter: (n) => `${n.toFixed(2)}h` });
      const parcelsSummary = formatWeeklyComparisonSummary(weekParcelsPacket, { currentLabel: "This week", referenceLabel: "Last week", valueFormatter: (n) => `${Math.round(n)}` });
      const lettersSummary = formatWeeklyComparisonSummary(weekLettersPacket, { currentLabel: "This week", referenceLabel: "Last week", valueFormatter: (n) => `${Math.round(n)}` });
      if (tileHours) tileHours.title = `${calendarMode.description}
${hoursSummary}`;
      if (tileParcels) tileParcels.title = `${calendarMode.description}
${parcelsSummary}`;
      if (tileLetters) tileLetters.title = `${calendarMode.description}
${lettersSummary}`;
    } catch (_) {
    }
    const avgOrNull = (tot, days) => days ? tot / days : null;
    const pct = (a, b) => a == null || b == null || b === 0 ? null : (a - b) / b * 100;
    const hCarry = pct(avgOrNull(hLast, dLast), avgOrNull(sum(priorW, (r) => normalizeHoursValue(r.hours)), dPrior));
    const pCarry = pct(avgOrNull(pLast, dLast), avgOrNull(sum(priorW, (r) => +r.parcels || 0), dPrior));
    const lCarry = pct(avgOrNull(lLast, dLast), avgOrNull(sum(priorW, (r) => +r.letters || 0), dPrior));
    const dayIndexToday = hasTodayWorkedRow ? (today.weekday + 6) % 7 : (today.weekday + 6) % 7 - 1;
    const toWeekArray = (from, to) => {
      const out = Array.from({ length: 7 }, () => ({ h: 0, p: 0, l: 0 }));
      const inRange2 = (r) => {
        const d = DateTime.fromISO(r.work_date, { zone: ZONE });
        return d >= from && d <= to;
      };
      workRows.filter(inRange2).forEach((r) => {
        const d = DateTime.fromISO(r.work_date, { zone: ZONE });
        const idx = (d.weekday + 6) % 7;
        const h = normalizeHoursValue(r.hours);
        const p = +r.parcels || 0;
        const l = +r.letters || 0;
        out[idx].h += h;
        out[idx].p += p;
        out[idx].l += l;
      });
      return out;
    };
    const thisWeek = toWeekArray(weekStart, weekEnd);
    const lastWeek = toWeekArray(prevWeekStart, prevWeekEnd);
    const holidayAdjEnabled = !!(FLAGS && FLAGS.holidayAdjustments);
    const carryNext = /* @__PURE__ */ new Set();
    if (holidayAdjEnabled) {
      try {
        const inWeek = (r) => {
          const d = DateTime.fromISO(r.work_date, { zone: ZONE });
          return d >= weekStart && d <= weekEnd;
        };
        const isHolidayMarked2 = (r) => /(^|\\b)Holiday(\\b|$)/i.test(String(r.weather_json || ""));
        rows.filter((r) => r.status === "off" && inWeek(r) && isHolidayMarked2(r)).forEach((r) => {
          const d = DateTime.fromISO(r.work_date, { zone: ZONE });
          const idx = (d.weekday + 6) % 7;
          if (idx < 6) carryNext.add(idx + 1);
        });
      } catch (_) {
      }
    }
    const offIdxThisWeek = new Set(rows.filter((r) => r.status === "off" && inRange(r, weekStart, weekEnd)).map((r) => (DateTime.fromISO(r.work_date, { zone: ZONE }).weekday + 6) % 7));
    const normalizedTotals = (key) => {
      var _a6, _b2, _c2, _d2;
      let curTotal = 0;
      let baseTotal = 0;
      for (let i = 0; i <= dayIndexToday && i < 7; i++) {
        if (offIdxThisWeek.has(i)) continue;
        const curVal = ((_a6 = thisWeek[i]) == null ? void 0 : _a6[key]) || 0;
        let baseVal = ((_b2 = lastWeek[i]) == null ? void 0 : _b2[key]) || 0;
        if (holidayAdjEnabled && carryNext && carryNext.has(i)) {
          baseVal = (((_c2 = lastWeek[i - 1]) == null ? void 0 : _c2[key]) || 0) + (((_d2 = lastWeek[i]) == null ? void 0 : _d2[key]) || 0);
        }
        curTotal += curVal || 0;
        baseTotal += baseVal || 0;
      }
      return { cur: curTotal, base: baseTotal };
    };
    const normHours = normalizedTotals("h");
    const normParcels = normalizedTotals("p");
    const normLetters = normalizedTotals("l");
    const hTarget = pct(normHours.cur, normHours.base);
    const pTarget = pct(normParcels.cur, normParcels.base);
    const lTarget = pct(normLetters.cur, normLetters.base);
    const dh = hTarget;
    const dp = pTarget;
    const dl = lTarget;
    const fmt = (p) => {
      if (p == null) return "\u2014";
      const rounded = Math.round(p);
      return rounded >= 0 ? `\u2191 ${rounded}%` : `\u2193 ${Math.abs(rounded)}%`;
    };
    const setPill = (el, delta) => {
      el.textContent = fmt(delta);
      el.className = "pill";
      const { fg } = colorForDelta(delta || 0);
      el.style.color = fg || "var(--text)";
      el.style.background = "transparent";
      el.style.borderColor = "transparent";
    };
    setPill($("wkHoursDelta"), dh);
    setPill($("wkParcelsDelta"), dp);
    setPill($("wkLettersDelta"), dl);
    const extraMilesEl = document.getElementById("extraMilesWeekVal");
    const extraTimeEl = document.getElementById("extraTimeWeekVal");
    const extraPayoutEl = document.getElementById("extraPayoutWeekVal");
    const extraTiles = [document.getElementById("extraMilesWeek"), document.getElementById("extraTimeWeek"), document.getElementById("extraPayoutWeek")];
    const tripsThisWeek = (rows || []).map((r) => ({ row: r, data: parseSecondTripFromRow(r) })).filter((entry) => entry.data && inRange(entry.row, weekStart, weekEnd));
    if (!tripsThisWeek.length) {
      extraTiles.forEach((el) => {
        if (el) el.style.display = "";
      });
      if (extraMilesEl) extraMilesEl.textContent = "0 mi";
      if (extraTimeEl) {
        extraTimeEl.textContent = "0 min";
        extraTimeEl.title = "No extra trips logged yet";
      }
      if (extraPayoutEl) {
        extraPayoutEl.textContent = "$0.00";
        extraPayoutEl.title = "No extra trips logged yet";
      }
    } else {
      const totalMiles = tripsThisWeek.reduce((sum2, entry) => sum2 + (+entry.data.m || 0), 0);
      const totalActual = tripsThisWeek.reduce((sum2, entry) => sum2 + (+entry.data.t || 0), 0);
      const totalPaid = tripsThisWeek.reduce((sum2, entry) => sum2 + (+entry.data.m || 0) * 2, 0);
      const totalGas = tripsThisWeek.reduce((sum2, entry) => {
        var _a6;
        const miles2 = +entry.data.m || 0;
        const emaRaw = (_a6 = entry.data) == null ? void 0 : _a6.e;
        const ema = Number.isFinite(+emaRaw) && +emaRaw >= 0 ? +emaRaw : readStoredEma();
        return sum2 + miles2 * ema;
      }, 0);
      const hourlyRate = getHourlyRateFromEval();
      const timeComp = hourlyRate != null ? totalPaid / 60 * hourlyRate : null;
      const payout = (timeComp != null ? timeComp : 0) + totalGas;
      if (extraTiles[0]) extraTiles[0].style.display = "";
      if (extraTiles[1]) extraTiles[1].style.display = "";
      if (extraTiles[2]) extraTiles[2].style.display = "";
      if (extraMilesEl) extraMilesEl.textContent = `${totalMiles.toFixed(1)} mi`;
      if (extraTimeEl) {
        const paidNote = totalPaid.toFixed(0);
        extraTimeEl.textContent = `${totalActual.toFixed(0)} min`;
        extraTimeEl.title = `Actual minutes: ${totalActual.toFixed(0)} \xB7 Paid minutes: ${paidNote}`;
      }
      if (extraPayoutEl) {
        extraPayoutEl.textContent = `$${payout.toFixed(2)}`;
        extraPayoutEl.title = timeComp != null ? `Gas: $${totalGas.toFixed(2)} \xB7 Time pay: $${timeComp.toFixed(2)}` : `Gas: $${totalGas.toFixed(2)} \xB7 Add salary in Settings to include paid time`;
      }
    }
    const dailyDeltas = (key) => {
      var _a6, _b2;
      const arr = [];
      for (let i = 0; i <= dayIndexToday && i < 7; i++) {
        const cur = offIdxThisWeek.has(i) ? null : thisWeek[i][key];
        let base = lastWeek[i][key];
        if (holidayAdjEnabled && carryNext.has(i)) {
          base = (((_a6 = lastWeek[i - 1]) == null ? void 0 : _a6[key]) || 0) + (((_b2 = lastWeek[i]) == null ? void 0 : _b2[key]) || 0);
        }
        arr.push(cur == null ? null : pct(cur || 0, base || 0));
      }
      return arr;
    };
    const dH = dailyDeltas("h");
    const dP = dailyDeltas("p");
    const dL = dailyDeltas("l");
    const weightedAvg = (arr) => {
      let s = 0, wsum = 0;
      for (let i = 0; i < arr.length; i++) {
        const v2 = arr[i];
        if (v2 == null || !isFinite(v2)) continue;
        const w = i + 1;
        s += v2 * w;
        wsum += w;
      }
      return wsum ? s / wsum : null;
    };
    const cumulative = (arr) => {
      let s = 0, seen = false;
      for (const v2 of arr) {
        if (v2 == null || !isFinite(v2)) continue;
        s += v2;
        seen = true;
      }
      return seen ? s : null;
    };
    const advH = weightedAvg(dH);
    const advP = weightedAvg(dP);
    const advL = weightedAvg(dL);
    const cumH = cumulative(dH);
    const cumP = cumulative(dP);
    const cumL = cumulative(dL);
    function sameCountDelta(key) {
      var _a6, _b2;
      const cur = [];
      for (let i = 0; i <= dayIndexToday && i < 7; i++) {
        const v2 = ((_a6 = thisWeek[i]) == null ? void 0 : _a6[key]) || 0;
        if (v2 > 0) cur.push(v2);
      }
      const N = cur.length;
      const prior = [];
      for (let i = 0; i < 7; i++) {
        const v2 = ((_b2 = lastWeek[i]) == null ? void 0 : _b2[key]) || 0;
        if (v2 > 0) prior.push(v2);
      }
      const M = prior.length;
      if (!N || !M) return { delta: null, n: N, m: M, avgThis: null, avgLast: null };
      const nUse = Math.min(N, M);
      const sumArr = (a) => a.reduce((t, x) => t + (+x || 0), 0);
      const avgThis = sumArr(cur) / N;
      const avgLast = sumArr(prior.slice(0, nUse)) / nUse;
      const delta = pct(avgThis, avgLast);
      return { delta, n: N, m: M, avgThis, avgLast };
    }
    const scH = sameCountDelta("h");
    const scP = sameCountDelta("p");
    const scL = sameCountDelta("l");
    const pick = (sc, w, c) => sc != null ? sc : w != null ? w : c;
    setPill($("advHoursTrend"), pick(scH.delta, advH, cumH));
    setPill($("advParcelsTrend"), pick(scP.delta, advP, cumP));
    setPill($("advLettersTrend"), pick(scL.delta, advL, cumL));
    try {
      const panelBody = document.getElementById("wkHoursDetailsBody");
      if (panelBody) {
        const dNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
        const rowsHtml = [];
        let tThis = 0, tLast = 0;
        for (let i = 0; i < 7; i++) {
          const cur = i <= dayIndexToday ? offIdxThisWeek.has(i) ? null : ((_h = thisWeek[i]) == null ? void 0 : _h.h) || 0 : null;
          let base = ((_i = lastWeek[i]) == null ? void 0 : _i.h) || 0;
          if (cur != null) tThis += cur;
          if (i <= dayIndexToday) tLast += base;
          const delta = cur == null || base === 0 ? null : (cur - base) / base * 100;
          const curTxt = cur == null ? "Off" : cur.toFixed(2);
          const baseTxt = base === 0 ? "Off" : base.toFixed(2);
          const { fg } = colorForDelta(delta || 0);
          const deltaTxt = delta == null ? "\u2014" : delta >= 0 ? `\u2191 ${Math.round(delta)}%` : `\u2193 ${Math.abs(Math.round(delta))}%`;
          rowsHtml.push(`<tr><td>${dNames[i]}</td><td class="right">${curTxt}</td><td class="right">${baseTxt}</td><td class="right" style="color:${fg};white-space:nowrap">${deltaTxt}</td></tr>`);
        }
        const totalDelta = tLast === 0 ? null : (tThis - tLast) / tLast * 100;
        const { fg: totFg } = colorForDelta(totalDelta || 0);
        const totalRow = `<tr><th>Total</th><th class="right">${tThis.toFixed(2)}</th><th class="right">${tLast.toFixed(2)}</th><th class="right" style="color:${totFg}">${totalDelta == null ? "\u2014" : totalDelta >= 0 ? `\u2191 ${Math.round(totalDelta)}%` : `\u2193 ${Math.abs(Math.round(totalDelta))}%`}</th></tr>`;
        const summaryHtml = `<small><span style="color:var(--muted)">${calendarMode.label}:</span> <span style="color:var(--warn)">${formatWeeklyComparisonSummary(weekHoursPacket, { currentLabel: "This week", referenceLabel: "Last week", valueFormatter: (n) => `${n.toFixed(2)}h` })}</span></small>`;
        panelBody.innerHTML = `
          <div style="padding:8px 10px;border-bottom:1px solid var(--border)">${summaryHtml}</div>
          <table style="width:100%;border-collapse:collapse">
            <thead>
              <tr><th>Day</th><th class="right">This week</th><th class="right">Last week</th><th class="right">\u0394%</th></tr>
            </thead>
            <tbody>
              ${rowsHtml.join("")}
            </tbody>
            <tfoot>
              ${totalRow}
            </tfoot>
          </table>
        `;
      }
    } catch (e) {
      console.warn("Failed to populate weekly hours details", e);
    }
    try {
      const panelBody = document.getElementById("wkParcelsDetailsBody");
      if (panelBody) {
        const dNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
        const rowsHtml = [];
        let tThis = 0, tLast = 0;
        for (let i = 0; i < 7; i++) {
          const cur = i <= dayIndexToday ? offIdxThisWeek.has(i) ? null : ((_j = thisWeek[i]) == null ? void 0 : _j.p) || 0 : null;
          let base = ((_k = lastWeek[i]) == null ? void 0 : _k.p) || 0;
          if (cur != null) tThis += cur;
          if (i <= dayIndexToday) tLast += base;
          const delta = cur == null || base === 0 ? null : (cur - base) / base * 100;
          const curTxt = cur == null ? "\u2014" : String(cur);
          const baseTxt = String(base);
          const { fg } = colorForDelta(delta || 0);
          const deltaTxt = delta == null ? "\u2014" : delta >= 0 ? `\u2191 ${Math.round(delta)}%` : `\u2193 ${Math.abs(Math.round(delta))}%`;
          rowsHtml.push(`<tr><td>${dNames[i]}</td><td class="right">${curTxt}</td><td class="right">${baseTxt}</td><td class="right" style="color:${fg};white-space:nowrap">${deltaTxt}</td></tr>`);
        }
        const totalDelta = tLast === 0 ? null : (tThis - tLast) / tLast * 100;
        const { fg: totFg } = colorForDelta(totalDelta || 0);
        const totalRow = `<tr><th style="color:var(--brand)">Total (this week vs last)</th><th class="right">${tThis}</th><th class="right">${tLast}</th><th class="right" style="color:${totFg}">${totalDelta == null ? "\u2014" : totalDelta >= 0 ? `\u2191 ${Math.round(totalDelta)}%` : `\u2193 ${Math.abs(Math.round(totalDelta))}%`}</th></tr>`;
        const summaryHtml = `<small><span style="color:var(--muted)">${calendarMode.label}:</span> <span style="color:var(--warn)">${formatWeeklyComparisonSummary(weekParcelsPacket, { currentLabel: "This week", referenceLabel: "Last week", valueFormatter: (n) => `${Math.round(n)} parcels` })}</span></small>`;
        panelBody.innerHTML = `
          <div style="padding:8px 10px;border-bottom:1px solid var(--border)">${summaryHtml}</div>
          <table style="width:100%;border-collapse:collapse">
            <thead><tr><th>Day</th><th class="right">This week</th><th class="right">Last week</th><th class="right">\u0394%</th></tr></thead>
            <tbody>${rowsHtml.join("")}</tbody>
            <tfoot>${totalRow}</tfoot>
          </table>`;
      }
    } catch (e) {
      console.warn("Failed to populate weekly parcels details", e);
    }
    try {
      const panelBody = document.getElementById("wkLettersDetailsBody");
      if (panelBody) {
        const dNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
        const rowsHtml = [];
        let tThis = 0, tLast = 0;
        for (let i = 0; i < 7; i++) {
          const cur = i <= dayIndexToday ? offIdxThisWeek.has(i) ? null : ((_l = thisWeek[i]) == null ? void 0 : _l.l) || 0 : null;
          let base = ((_m = lastWeek[i]) == null ? void 0 : _m.l) || 0;
          if (cur != null) tThis += cur;
          if (i <= dayIndexToday) tLast += base;
          const delta = cur == null || base === 0 ? null : (cur - base) / base * 100;
          const curTxt = cur == null ? "\u2014" : String(cur);
          const baseTxt = String(base);
          const { fg } = colorForDelta(delta || 0);
          const deltaTxt = delta == null ? "\u2014" : delta >= 0 ? `\u2191 ${Math.round(delta)}%` : `\u2193 ${Math.abs(Math.round(delta))}%`;
          rowsHtml.push(`<tr><td>${dNames[i]}</td><td class="right">${curTxt}</td><td class="right">${baseTxt}</td><td class="right" style="color:${fg};white-space:nowrap">${deltaTxt}</td></tr>`);
        }
        const totalDelta = tLast === 0 ? null : (tThis - tLast) / tLast * 100;
        const { fg: totFg } = colorForDelta(totalDelta || 0);
        const totalRow = `<tr><th style="color:var(--brand)">Total (this week vs last)</th><th class="right">${tThis}</th><th class="right">${tLast}</th><th class="right" style="color:${totFg}">${totalDelta == null ? "\u2014" : totalDelta >= 0 ? `\u2191 ${Math.round(totalDelta)}%` : `\u2193 ${Math.abs(Math.round(totalDelta))}%`}</th></tr>`;
        const summaryHtml = `<small><span style="color:var(--muted)">${calendarMode.label}:</span> <span style="color:var(--warn)">${formatWeeklyComparisonSummary(weekLettersPacket, { currentLabel: "This week", referenceLabel: "Last week", valueFormatter: (n) => `${Math.round(n)} letters` })}</span></small>`;
        panelBody.innerHTML = `
          <div style="padding:8px 10px;border-bottom:1px solid var(--border)">${summaryHtml}</div>
          <table style="width:100%;border-collapse:collapse">
            <thead><tr><th>Day</th><th class="right">This week</th><th class="right">Last week</th><th class="right">\u0394%</th></tr></thead>
            <tbody>${rowsHtml.join("")}</tbody>
            <tfoot>${totalRow}</tfoot>
          </table>`;
      }
    } catch (e) {
      console.warn("Failed to populate weekly letters details", e);
    }
    const renderTrendPanel = (bodyId, dailyArr, weightedVal, cumulativeVal, key, sc) => {
      var _a6, _b2, _c2, _d2;
      const body = document.getElementById(bodyId);
      if (!body) return;
      const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
      const rows2 = [];
      for (let i = 0; i <= dayIndexToday && i < 7; i++) {
        const v2 = dailyArr[i];
        const cur = offIdxThisWeek.has(i) ? null : ((_a6 = thisWeek[i]) == null ? void 0 : _a6[key]) || 0;
        let base = ((_b2 = lastWeek[i]) == null ? void 0 : _b2[key]) || 0;
        let adjMark = "";
        if (holidayAdjEnabled && carryNext && carryNext.has(i)) {
          base = (((_c2 = lastWeek[i - 1]) == null ? void 0 : _c2[key]) || 0) + (((_d2 = lastWeek[i]) == null ? void 0 : _d2[key]) || 0);
          adjMark = " (adj)";
        }
        const pctTxt = v2 == null || !isFinite(v2) ? "\u2014" : v2 >= 0 ? `\u2191 ${Math.round(v2)}%` : `\u2193 ${Math.abs(Math.round(v2))}%`;
        const { fg } = colorForDelta(v2 || 0);
        const fmt2 = key === "h" ? (n) => n.toFixed(2) : (n) => String(n);
        const curTxt = i <= dayIndexToday ? cur == null ? key === "h" ? "Off" : "\u2014" : fmt2(cur) : "\u2014";
        const baseTxt = key === "h" ? base === 0 ? "Off" : fmt2(base) : fmt2(base);
        rows2.push(`<tr><td>${days[i]}${adjMark}</td><td class="right">${curTxt}</td><td class="right">${baseTxt}</td><td class="right" style="color:${fg};white-space:nowrap">${pctTxt}</td></tr>`);
      }
      const pickUsed = sc && sc.delta != null && isFinite(sc.delta) ? `Weekly Avg (N=${sc.n}${sc.m && sc.m !== sc.n ? `, last N=${Math.min(sc.n, sc.m)}` : ""})` : weightedVal != null && isFinite(weightedVal) ? "Weighted" : "Cumulative";
      const wTxt = weightedVal == null || !isFinite(weightedVal) ? "\u2014" : `${weightedVal >= 0 ? "\u2191" : "\u2193"} ${Math.abs(Math.round(weightedVal))}%`;
      const cTxt = cumulativeVal == null || !isFinite(cumulativeVal) ? "\u2014" : `${cumulativeVal >= 0 ? "\u2191" : "\u2193"} ${Math.abs(Math.round(cumulativeVal))}%`;
      const sTxt = !sc || sc.delta == null || !isFinite(sc.delta) ? "\u2014" : `${sc.delta >= 0 ? "\u2191" : "\u2193"} ${Math.abs(Math.round(sc.delta))}%`;
      const { fg: sFg } = colorForDelta(sc && sc.delta || 0);
      const { fg: wFg } = colorForDelta(weightedVal || 0);
      const { fg: cFg } = colorForDelta(cumulativeVal || 0);
      body.innerHTML = `
        <table style="width:100%;border-collapse:collapse">
          <thead><tr><th>Day</th><th class="right">This week</th><th class="right">Baseline</th><th class="right">\u0394%</th></tr></thead>
          <tbody>${rows2.join("")}</tbody>
          <tfoot>
            <tr><th colspan="3" class="right">Weekly Avg \u0394% ${sc ? `<small class=\\"muted\\">(N=${sc.n}${sc.m && sc.m !== sc.n ? `, last N=${Math.min(sc.n, sc.m)}` : ""})</small>` : ""}</th><th class="right" style="color:${sFg}">${sTxt}</th></tr>
            <tr><th colspan="3" class="right">Weighted avg \u0394%</th><th class="right" style="color:${wFg}">${wTxt}</th></tr>
            <tr><th colspan="3" class="right">Cumulative \u0394%</th><th class="right" style="color:${cFg}">${cTxt}</th></tr>
            <tr><th colspan="4" class="right"><small class="muted">Using: ${pickUsed}</small></th></tr>
          </tfoot>
        </table>`;
    };
    try {
      renderTrendPanel("advHoursDetailsBody", dH, advH, cumH, "h", scH);
      renderTrendPanel("advParcelsDetailsBody", dP, advP, cumP, "p", scP);
      renderTrendPanel("advLettersDetailsBody", dL, advL, cumL, "l", scL);
    } catch (e) {
      console.warn("Failed to populate trend panels", e);
    }
    const todayIso2 = today.toISODate();
    const todaysRow = workRows.find((r) => r.work_date === todayIso2);
    const sameDow = workRows.filter((r) => r.work_date !== todayIso2 && dowIndex(r.work_date) === dow);
    const lastSame = sameDow.length ? sameDow[0] : null;
    const baseParcels = lastSame ? +lastSame.parcels || 0 : null;
    const baseLetters = lastSame ? +lastSame.letters || 0 : null;
    const todayParcels = todaysRow ? +todaysRow.parcels || 0 : null;
    const todayLetters = todaysRow ? +todaysRow.letters || 0 : null;
    const dayPct = (val, base) => val == null || !base ? null : (val - base) / base * 100;
    const tdp = dayPct(todayParcels, baseParcels), tdl = dayPct(todayLetters, baseLetters);
    const wkNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    (_p = (_o = (_n = document.querySelector("#todayParcelsDelta")) == null ? void 0 : _n.closest(".stat")) == null ? void 0 : _o.querySelector("small.muted")) == null ? void 0 : _p.replaceChildren(document.createTextNode(`vs last ${wkNames[dow]} (worked)`));
    (_s = (_r = (_q = document.querySelector("#todayLettersDelta")) == null ? void 0 : _q.closest(".stat")) == null ? void 0 : _r.querySelector("small.muted")) == null ? void 0 : _s.replaceChildren(document.createTextNode(`vs last ${wkNames[dow]} (worked)`));
    (_v = (_u = (_t = document.querySelector("#todayOfficeDelta")) == null ? void 0 : _t.closest(".stat")) == null ? void 0 : _u.querySelector("small.muted")) == null ? void 0 : _v.replaceChildren(document.createTextNode(`vs last ${wkNames[dow]} (worked)`));
    const baseOffice = lastSame ? +lastSame.office_minutes || 0 : null;
    const todayOffice = todaysRow ? +todaysRow.office_minutes || 0 : null;
    const fmtTiny = (p) => p == null ? "\u2014" : p >= 0 ? `\u2191 ${p.toFixed(0)}%` : `\u2193 ${Math.abs(p).toFixed(0)}%`;
    const tdo = dayPct(todayOffice, baseOffice);
    $("todayParcelsDelta").textContent = fmtTiny(tdp);
    $("todayLettersDelta").textContent = fmtTiny(tdl);
    $("todayOfficeDelta").textContent = fmtTiny(tdo);
    (() => {
      const tp = document.getElementById("todayParcelsDelta");
      const tl = document.getElementById("todayLettersDelta");
      const to = document.getElementById("todayOfficeDelta");
      const { fg: fgP } = colorForDelta(tdp);
      const { fg: fgL } = colorForDelta(tdl);
      const { fg: fgO } = colorForDelta(tdo);
      if (tp) {
        tp.className = "pill statDelta";
        tp.style.color = fgP;
        tp.style.background = "transparent";
        tp.style.borderColor = "transparent";
      }
      if (tl) {
        tl.className = "pill statDelta";
        tl.style.color = fgL;
        tl.style.background = "transparent";
        tl.style.borderColor = "transparent";
      }
      if (to) {
        to.className = "pill statDelta";
        to.style.color = fgO;
        to.style.background = "transparent";
        to.style.borderColor = "transparent";
      }
    })();
  }
  function buildEvalCompare(rows) {
    var _a5, _b, _c, _d;
    try {
      if (!evalCompareCard) return;
      syncEvalGlobals();
      const profiles = EVAL_PROFILES || [];
      const enabled = profiles.length >= 1;
      evalCompareCard.style.display = enabled ? "" : "none";
      if (!enabled) {
        if (evalCompareSummary) evalCompareSummary.textContent = "Add evaluation profiles in Settings.";
        return;
      }
      const activeByDateId = findActiveEvalProfileId();
      if (!evalCompareState.activeId || !getEvalProfileById(evalCompareState.activeId)) {
        evalCompareState.activeId = activeByDateId || (USPS_EVAL == null ? void 0 : USPS_EVAL.profileId) || profiles[0].profileId;
      }
      setActiveEvalId(evalCompareState.activeId);
      const activeProfile = getEvalProfileById(evalCompareState.activeId);
      const priorProfiles = getPriorEvalProfiles(activeProfile);
      const previousProfile = getPreviousEvalProfile(evalCompareState.activeId);
      if (!evalCompareState.compareId || evalCompareState.compareId === evalCompareState.activeId || !getEvalProfileById(evalCompareState.compareId) || !priorProfiles.find((p) => p.profileId === evalCompareState.compareId)) {
        evalCompareState.compareId = (previousProfile == null ? void 0 : previousProfile.profileId) || ((_a5 = priorProfiles[priorProfiles.length - 1]) == null ? void 0 : _a5.profileId) || null;
      }
      if (evalWindowPrimary) {
        evalWindowPrimary.innerHTML = profiles.map((profile) => `<option value="${profile.profileId}">${getEvalProfileDisplayName(profile)}</option>`).join("");
        if (evalCompareState.activeId) evalWindowPrimary.value = evalCompareState.activeId;
      }
      if (evalWindowCompare) {
        evalWindowCompare.innerHTML = priorProfiles.map((profile) => `<option value="${profile.profileId}">${getEvalProfileDisplayName(profile)}</option>`).join("");
        if (evalCompareState.compareId && evalWindowCompare.querySelector(`option[value="${evalCompareState.compareId}"]`)) {
          evalWindowCompare.value = evalCompareState.compareId;
        }
      }
      if (evalWindowRecent14) evalWindowRecent14.checked = !!evalCompareState.last14;
      if (!activeProfile) {
        if (evalCompareSummary) evalCompareSummary.textContent = "Select an evaluation window to view details.";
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
      const modeLabel = evalCompareState.last14 ? "Last 14 worked days" : "Full evaluation window";
      const activeLabel = getEvalHeaderLabel(activeProfile);
      const activeDays = activeMetrics.workedDays;
      if (evalCompareSummary) {
        const baselineMode = (compareMetrics == null ? void 0 : compareMetrics.sampleMode) === "windowFallback" ? " \u2022 Baseline uses full-window average (fewer than 14 worked days)" : "";
        evalCompareSummary.textContent = `${activeLabel} \u2022 ${modeLabel} \u2022 ${activeDays} worked day(s)${baselineMode}`;
      }
      const deltaText = Number.isFinite(activeMetrics.avgDeltaHoursPerDay) ? `${formatSigned(activeMetrics.avgDeltaHoursPerDay, 2)} hrs ${activeMetrics.avgDeltaHoursPerDay >= 0 ? "over" : "under"} evaluation` : "No eval hours/day set";
      if (evalPrimaryDelta) {
        evalPrimaryDelta.textContent = deltaText;
        evalPrimaryDelta.className = `value ${metricClassByDelta(activeMetrics.avgDeltaHoursPerDay, "overUnder")}`;
      }
      if (evalPrimaryMeta) {
        const progress = computeEvaluationProgress(activeProfile);
        const block = computeTwoWeekBlock(progress);
        const progressText = progress.hasActiveWindow ? `Evaluation progress: ${formatNumber(progress.progressPct, 1)}% (${progress.elapsedDays}/${progress.totalDays} days, ${progress.remainingDays} remaining)` : "Evaluation progress: No active eval window";
        const blockText = block ? `2-week check: Block ${block.blockNumber} (${block.blockStart.toFormat("LLL d")} - ${block.blockEnd.toFormat("LLL d")}), ${block.daysRemaining} day(s) left${block.nextCheck ? ` \u2022 Next check around ${block.nextCheck.toFormat("LLL d")}` : ""}` : "2-week check: No active eval window";
        evalPrimaryMeta.innerHTML = `
          <span>Over-eval days: <b>${activeMetrics.overEvalDays}</b></span>
          <span>Under-eval days: <b>${activeMetrics.underEvalDays}</b></span>
          <span>Days logged: <b>${activeMetrics.workedDays}</b></span>
          <span>${progressText}</span>
          <span>${blockText}</span>
        `;
      }
      if (evalSingleGrid) {
        const avgHoursCls = metricClassByDelta(((_b = activeMetrics.averages.hoursPerDay) != null ? _b : 0) - ((_c = activeMetrics.evalHoursPerDay) != null ? _c : 0), "overUnder");
        evalSingleGrid.innerHTML = [
          { k: "Avg hours/worked day", v: formatMaybe(activeMetrics.averages.hoursPerDay, 2, "h"), cls: avgHoursCls },
          { k: "Evaluated hours/day", v: formatMaybe(activeMetrics.evalHoursPerDay, 2, "h"), cls: "eval-neutral" },
          { k: "Effective $/hour", v: formatMoney(activeMetrics.effectiveHourly), cls: "eval-neutral" },
          { k: "Avg volume/day", v: formatMaybe(activeMetrics.averages.volumePerDay, 1), cls: "eval-neutral" },
          { k: "Avg parcels/day", v: formatMaybe(activeMetrics.averages.parcelsPerDay, 1), cls: "eval-neutral" },
          { k: "Avg letters/day", v: formatMaybe(activeMetrics.averages.lettersPerDay, 1), cls: "eval-neutral" },
          { k: "Avg flats/day", v: formatMaybe(activeMetrics.averages.flatsPerDay, 1), cls: "eval-neutral" },
          { k: "Total hours", v: formatMaybe(activeMetrics.totals.hours, 1, "h"), cls: "eval-neutral" },
          { k: "Days logged", v: formatNumber(activeMetrics.workedDays, 0), cls: "eval-neutral" },
          { k: "Evaluation pay", v: formatMoney(activeMetrics.evaluationPay, 0), cls: "eval-neutral" },
          { k: "Volume/hour", v: formatMaybe(activeMetrics.density.volumePerHour, 2), cls: "eval-neutral" },
          { k: "Parcels/hour", v: formatMaybe(activeMetrics.density.parcelsPerHour, 2), cls: "eval-neutral" },
          { k: "Avg delta/day", v: formatSignedMaybe(activeMetrics.avgDeltaHoursPerDay, 2, "h"), cls: metricClassByDelta(activeMetrics.avgDeltaHoursPerDay, "overUnder") }
        ].map((item) => `<div class="eval-box"><span class="k">${item.k}</span><span class="v ${item.cls}">${item.v}</span></div>`).join("");
      }
      const canCompare = !!compareProfile && priorProfiles.length > 0;
      if (evalCompareToggle) evalCompareToggle.style.display = priorProfiles.length > 0 ? "" : "none";
      if (evalCompareControls) evalCompareControls.style.display = evalCompareState.compareEnabled && canCompare ? "" : "none";
      if (evalSingleDashboard) evalSingleDashboard.style.display = evalCompareState.compareEnabled && canCompare ? "none" : "";
      if (evalCompareDashboard) evalCompareDashboard.style.display = evalCompareState.compareEnabled && canCompare ? "" : "none";
      if (evalCompareState.compareEnabled && canCompare && compareMetrics) {
        const comparison = buildComparisonSummary(activeMetrics, compareMetrics);
        const topDelta = (_d = comparison == null ? void 0 : comparison.topDelta) == null ? void 0 : _d.delta;
        if (evalComparePrimaryDelta) {
          evalComparePrimaryDelta.textContent = `${formatSignedMaybe(topDelta, 2, " hrs/day")}`;
          evalComparePrimaryDelta.className = `value ${metricClassByDelta(topDelta, "overUnder")}`;
        }
        if (evalComparePrimaryMeta) {
          evalComparePrimaryMeta.innerHTML = `<span>${activeLabel} minus ${getEvalHeaderLabel(compareProfile)} (Active - Baseline)</span>`;
        }
        const paneItems = (metrics) => {
          var _a6;
          return [
            { label: "Days logged", value: formatNumber(metrics.workedDays, 0) },
            { label: "Total volume", value: formatNumber(metrics.totals.volume, 0) },
            { label: "Total hours", value: formatMaybe(metrics.totals.hours, 1, "h") },
            { label: "Avg volume/day", value: formatMaybe(metrics.averages.volumePerDay, 1) },
            { label: "Avg hours/day", value: formatMaybe(metrics.averages.hoursPerDay, 2, "h") },
            { label: "Avg delta/day", value: formatSignedMaybe(metrics.avgDeltaHoursPerDay, 2, "h"), cls: metricClassByDelta(metrics.avgDeltaHoursPerDay, "overUnder") },
            { label: "Effective $/hour", value: formatMoney(metrics.effectiveHourly) },
            { label: "Annual pay", value: formatMoney((_a6 = metrics.profile) == null ? void 0 : _a6.annualSalary, 0) }
          ];
        };
        renderEvalList(evalPaneA, paneItems(compareMetrics));
        renderEvalList(evalPaneB, paneItems(activeMetrics));
        const orderedGroups = ["time", "workload", "efficiency", "pay"];
        const deltaRows = orderedGroups.flatMap((group) => {
          const groupRows = ((comparison == null ? void 0 : comparison.rows) || []).filter((row) => row.group === group);
          return groupRows.map((row) => {
            const deltaText2 = formatSignedMaybe(row.delta, row.digits, row.suffix);
            const pctText = row.pct == null ? "" : ` (${formatSignedMaybe(row.pct, 1, "%")})`;
            return {
              label: `${row.label}`,
              value: `${deltaText2}${pctText}`,
              cls: metricClassByDelta(row.delta, row.meaning)
            };
          });
        });
        renderEvalList(evalPaneDelta, deltaRows);
        if (evalCompareNarrative) {
          evalCompareNarrative.textContent = buildEvalNarrative(comparison);
        }
        renderEvalTrendList(evalTrendList, profiles, scopedRows, { last14: !!evalCompareState.last14 });
      } else {
        renderEvalTrendList(evalTrendList, profiles, scopedRows, { last14: !!evalCompareState.last14 });
      }
    } catch (err) {
      console.warn("buildEvalCompare error", err);
      if (evalCompareSummary) evalCompareSummary.textContent = "Unable to render evaluation comparison.";
    }
  }
  function getCssVar(name, fallback) {
    try {
      const raw = getComputedStyle(document.documentElement).getPropertyValue(name);
      return (raw == null ? void 0 : raw.trim()) || fallback;
    } catch (_) {
      return fallback;
    }
  }
  function getBaseParcels(row) {
    const base = (row == null ? void 0 : row.parcels_base) != null ? Number(row.parcels_base) : Number(row == null ? void 0 : row.parcels);
    return Number.isFinite(base) ? base : 0;
  }
  function combinedVolumeBase(row, weight) {
    return combinedVolume(getBaseParcels(row), Number((row == null ? void 0 : row.letters) || 0), weight);
  }
  function filterRowsForParser(rows, includePeak) {
    const filtered = filterRowsForView(rows || []);
    if (includePeak || !(PEAK_SEASON == null ? void 0 : PEAK_SEASON.from) || !(PEAK_SEASON == null ? void 0 : PEAK_SEASON.to)) return filtered;
    return filtered.filter((r) => !isPeakSeasonDate(r.work_date));
  }
  function getAvailableYears(rows) {
    const years = /* @__PURE__ */ new Set();
    (rows || []).forEach((r) => {
      if (!(r == null ? void 0 : r.work_date)) return;
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      if (d.isValid) years.add(d.year);
    });
    return Array.from(years).sort((a, b) => b - a);
  }
  function buildPeriods(granularity, count, rows) {
    const now = DateTime.now().setZone(ZONE);
    const periods = [];
    const asCount = count === "all" ? null : Number(count || 0);
    const minDate = (rows || []).reduce((min, r) => {
      if (!(r == null ? void 0 : r.work_date)) return min;
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      if (!d.isValid) return min;
      return !min || d < min ? d : min;
    }, null) || now;
    if (granularity === "year") {
      const startYear = asCount ? now.year - (asCount - 1) : minDate.year;
      for (let y = startYear; y <= now.year; y += 1) {
        const from = DateTime.fromObject({ year: y, month: 1, day: 1 }, { zone: ZONE }).startOf("day");
        const to = from.endOf("year");
        periods.push({ label: String(y), from, to });
      }
      return periods;
    }
    if (granularity === "week") {
      const start3 = asCount ? startOfWeekMonday(now.minus({ weeks: asCount - 1 })) : startOfWeekMonday(minDate);
      for (let cur = start3; cur <= startOfWeekMonday(now); cur = cur.plus({ weeks: 1 })) {
        const from = startOfWeekMonday(cur);
        const to = endOfWeekSunday2(cur);
        const label = from.toFormat("LLL d");
        periods.push({ label, from, to });
      }
      return periods;
    }
    const spanAcrossYears = minDate.year !== now.year;
    const start2 = asCount ? now.startOf("month").minus({ months: asCount - 1 }) : minDate.startOf("month");
    for (let cur = start2; cur <= now.startOf("month"); cur = cur.plus({ months: 1 })) {
      const from = cur.startOf("month");
      const to = cur.endOf("month");
      const label = spanAcrossYears ? cur.toFormat("MMM yy") : cur.toFormat("MMM");
      periods.push({ label, from, to });
    }
    return periods;
  }
  function buildYearlySummary(rows) {
    if (!yearlySummaryCard || !yearlySummaryStats || !yearlySummaryYear) return;
    const now = DateTime.now().setZone(ZONE);
    const peakConfigured = !!((PEAK_SEASON == null ? void 0 : PEAK_SEASON.from) && (PEAK_SEASON == null ? void 0 : PEAK_SEASON.to));
    if (yearlySummaryIncludePeak) {
      yearlySummaryIncludePeak.disabled = !peakConfigured;
      if (!peakConfigured) yearlySummaryIncludePeak.checked = false;
    }
    const includePeak = !!(yearlySummaryIncludePeak == null ? void 0 : yearlySummaryIncludePeak.checked);
    const filtered = filterRowsForParser(rows, includePeak).filter((r) => r.status !== "off" && !isVacationDate(r.work_date || r.date));
    const years = getAvailableYears(filtered);
    if (!years.length) {
      yearlySummaryStats.textContent = "No data yet.";
      return;
    }
    const current = Number(yearlySummaryYear.value) || years[0];
    if (yearlySummaryYear.options.length !== years.length || !yearlySummaryYear.value) {
      yearlySummaryYear.innerHTML = years.map((y) => `<option value="${y}">${y}</option>`).join("");
      yearlySummaryYear.value = String(current);
    }
    const yearRows = filtered.filter((r) => {
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      return d.isValid && d.year === current;
    });
    const salary = (USPS_EVAL == null ? void 0 : USPS_EVAL.annualSalary) != null ? Number(USPS_EVAL.annualSalary) : null;
    const totals = {
      parcels: yearRows.reduce((t, r) => t + (Number(r.parcels) || 0), 0),
      letters: yearRows.reduce((t, r) => t + (Number(r.letters) || 0), 0),
      hours: yearRows.reduce((t, r) => t + normalizeHoursValue(r.hours), 0),
      misdeliveries: yearRows.reduce((t, r) => t + (Number(r.misdelivery_count) || 0), 0)
    };
    const misdeliveryRate = totals.parcels > 0 ? totals.misdeliveries / totals.parcels * 100 : null;
    const monthsWithData = Math.max(0, new Set(yearRows.map((r) => {
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      return d.isValid ? d.month : null;
    }).filter(Boolean)).size);
    const proratedSalary = salary && monthsWithData > 0 ? salary / 12 * monthsWithData : null;
    const hourlyRate = proratedSalary && totals.hours > 0 ? proratedSalary / totals.hours : null;
    const byMonth = Array.from({ length: 12 }, (_, idx) => ({
      idx,
      label: DateTime.fromObject({ year: current, month: idx + 1, day: 1 }, { zone: ZONE }).toFormat("MMM"),
      parcels: 0,
      letters: 0,
      hours: 0,
      officeHours: 0,
      routeHours: 0,
      volumeBase: 0
    }));
    const letterW = CURRENT_LETTER_WEIGHT || 0.33;
    yearRows.forEach((r) => {
      var _a5;
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      if (!d.isValid) return;
      const bucket = byMonth[d.month - 1];
      bucket.parcels += Number(r.parcels) || 0;
      bucket.letters += Number(r.letters) || 0;
      bucket.hours += normalizeHoursValue(r.hours);
      bucket.officeHours += normalizeHoursValue((_a5 = r.office_minutes) != null ? _a5 : r.officeMinutes);
      bucket.routeHours += routeAdjustedHours(r);
      bucket.volumeBase += combinedVolumeBase(r, letterW);
    });
    const activeMonths = byMonth.filter((m) => m.parcels + m.letters + m.hours > 0);
    const currentMonthIdx = current === now.year ? now.month - 1 : null;
    const completedMonths = activeMonths.filter((m) => m.idx !== currentMonthIdx);
    const monthPool = completedMonths.length ? completedMonths : activeMonths;
    const monthVolume = (m) => m.parcels;
    const heaviest = monthPool.reduce((max, m) => monthVolume(m) > (max ? monthVolume(max) : -1) ? m : max, null);
    const lightest = monthPool.reduce((min, m) => monthVolume(m) < (min ? monthVolume(min) : Infinity) ? m : min, null);
    const efficient = monthPool.reduce((best, m) => {
      const eff = m.volumeBase > 0 ? m.routeHours / m.volumeBase : null;
      if (eff == null) return best;
      if (!best) return { ...m, eff };
      return eff < best.eff ? { ...m, eff } : best;
    }, null);
    const workedDays = yearRows.filter((r) => normalizeHoursValue(r.hours) > 0).length;
    const weekKeys = new Set(yearRows.map((r) => {
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      return d.isValid ? startOfWeekMonday(d).toISODate() : null;
    }).filter(Boolean));
    const weeksWithData = weekKeys.size || 0;
    const totalOfficeHours = byMonth.reduce((t, m) => t + m.officeHours, 0);
    const totalRouteHours = byMonth.reduce((t, m) => t + m.routeHours, 0);
    const avgWeeklyHours = weeksWithData > 0 ? totals.hours / weeksWithData : null;
    const avgOfficeHours = workedDays > 0 ? totalOfficeHours / workedDays : null;
    const avgRouteHours = workedDays > 0 ? totalRouteHours / workedDays : null;
    const blocks = [
      { label: "Total parcels", value: totals.parcels.toLocaleString() },
      { label: "Misdeliveries", value: totals.misdeliveries.toLocaleString() },
      { label: "Misdelivery rate", value: misdeliveryRate != null ? `${misdeliveryRate.toFixed(2)}%` : "\u2014" },
      { label: "Total letters", value: totals.letters.toLocaleString() },
      { label: "Total hours", value: totals.hours.toFixed(1) },
      { label: "Hourly rate (prorated)", value: hourlyRate ? `$${hourlyRate.toFixed(2)}` : "\u2014" },
      { label: "Heaviest month (parcels)", value: heaviest ? `${heaviest.label} (${monthVolume(heaviest).toLocaleString()})` : "\u2014" },
      { label: "Lightest month (parcels)", value: lightest ? `${lightest.label} (${monthVolume(lightest).toLocaleString()})` : "\u2014" },
      { label: "Avg weekly hours", value: avgWeeklyHours != null ? avgWeeklyHours.toFixed(1) : "\u2014" },
      { label: "Avg office time (per day)", value: avgOfficeHours != null ? avgOfficeHours.toFixed(2) : "\u2014" },
      { label: "Avg route time (per day)", value: avgRouteHours != null ? avgRouteHours.toFixed(2) : "\u2014" },
      { label: "Most efficient", value: efficient ? `${efficient.label}` : "\u2014" }
    ];
    yearlySummaryStats.innerHTML = blocks.map((b) => `<span class="pill"><small>${b.label}</small> <b>${b.value}</b></span>`).join("");
    const note = document.getElementById("yearlySummaryNote");
    if (note) {
      note.textContent = "Hourly rate uses salary paid \xF7 logged hours, so vacations/holidays can raise the rate.";
    }
  }
  function buildParserChart(rows) {
    if (!parserCard || !parserGranularity || !parserCount || !parserChartCanvas) return;
    const peakConfigured = !!((PEAK_SEASON == null ? void 0 : PEAK_SEASON.from) && (PEAK_SEASON == null ? void 0 : PEAK_SEASON.to));
    if (parserIncludePeak) {
      parserIncludePeak.disabled = !peakConfigured;
      if (!peakConfigured) parserIncludePeak.checked = false;
    }
    const includePeak = !!(parserIncludePeak == null ? void 0 : parserIncludePeak.checked);
    const filtered = filterRowsForParser(rows, includePeak).filter((r) => r.status !== "off");
    const granularity = parserGranularity.value || "month";
    const count = parserCount.value || "12";
    const periods = buildPeriods(granularity, count, filtered);
    const letterW = CURRENT_LETTER_WEIGHT || 0.33;
    const series = periods.map((period) => {
      const inPeriod = filtered.filter((r) => dateInRangeISO(r.work_date, period.from.toISODate(), period.to.toISODate()));
      const parcels2 = inPeriod.reduce((t, r) => t + (Number(r.parcels) || 0), 0);
      const letters2 = inPeriod.reduce((t, r) => t + (Number(r.letters) || 0), 0);
      const hours = inPeriod.reduce((t, r) => t + normalizeHoursValue(r.hours), 0);
      const routeHours = inPeriod.reduce((t, r) => t + routeAdjustedHours(r), 0);
      const volumeBase = inPeriod.reduce((t, r) => t + combinedVolumeBase(r, letterW), 0);
      const efficiency = routeHours > 0 && volumeBase > 0 ? volumeBase / routeHours : 0;
      return { label: period.label, parcels: parcels2, letters: letters2, hours, efficiency };
    });
    const labels = series.map((s) => s.label);
    const parcelsRaw = series.map((s) => s.parcels);
    const lettersRaw = series.map((s) => s.letters);
    const hoursRaw = series.map((s) => s.hours);
    const effRaw = series.map((s) => s.efficiency);
    const zScore = (values) => {
      const valid = values.filter((v) => Number.isFinite(v));
      const mean3 = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : 0;
      const variance = valid.length ? valid.reduce((a, b) => a + Math.pow(b - mean3, 2), 0) / valid.length : 0;
      const std = variance > 0 ? Math.sqrt(variance) : 0;
      const z = values.map((v) => std > 0 && Number.isFinite(v) ? (v - mean3) / std : 0);
      return { z, mean: mean3, std };
    };
    const view = (parserView == null ? void 0 : parserView.value) || "relationship";
    if (view === "efficiency") {
      [parserShowParcels, parserShowLetters, parserShowHours].forEach((el) => {
        if (!el) return;
        el.checked = false;
        el.disabled = true;
      });
      if (parserShowEfficiency) {
        parserShowEfficiency.checked = true;
        parserShowEfficiency.disabled = false;
      }
    } else {
      [parserShowParcels, parserShowLetters, parserShowHours, parserShowEfficiency].forEach((el) => {
        if (el) el.disabled = false;
      });
    }
    if (parserNote) {
      parserNote.textContent = view === "efficiency" ? "Efficiency view: z-score of volume per route hour. Helper parcels excluded from efficiency." : "Relationship view: z-score per metric (mean 0, std 1). Helper parcels excluded from efficiency.";
    }
    if (!window.Chart) {
      if (parserNote) parserNote.textContent = "Chart.js missing \u2014 unable to render parser view.";
      return;
    }
    if (parserChart && typeof parserChart.destroy === "function") {
      try {
        parserChart.destroy();
      } catch (_) {
      }
    }
    const metrics = [];
    if (view === "efficiency") {
      metrics.push({
        label: "Efficiency",
        color: getCssVar("--rs-eff", "#22c55e"),
        raw: effRaw
      });
    } else {
      if ((parserShowParcels == null ? void 0 : parserShowParcels.checked) !== false) {
        metrics.push({ label: "Parcels", color: getCssVar("--rs-parcels", "#2b7fff"), raw: parcelsRaw });
      }
      if ((parserShowLetters == null ? void 0 : parserShowLetters.checked) !== false) {
        metrics.push({ label: "Letters", color: getCssVar("--rs-letters", "#f5c542"), raw: lettersRaw });
      }
      if ((parserShowHours == null ? void 0 : parserShowHours.checked) !== false) {
        metrics.push({ label: "Hours", color: getCssVar("--rs-hours", "#f59e0b"), raw: hoursRaw });
      }
      if ((parserShowEfficiency == null ? void 0 : parserShowEfficiency.checked) !== false) {
        metrics.push({ label: "Efficiency", color: getCssVar("--rs-eff", "#22c55e"), raw: effRaw });
      }
    }
    if (!metrics.length) {
      if (parserNote) parserNote.textContent = "Select at least one metric.";
      return;
    }
    metrics.forEach((metric) => {
      const stats = zScore(metric.raw);
      metric.z = stats.z;
    });
    const allZ = metrics.flatMap((m) => m.z || []).filter((v) => Number.isFinite(v));
    const minZ = allZ.length ? Math.min(...allZ) : -2;
    const maxZ = allZ.length ? Math.max(...allZ) : 2;
    const pad = 0.5;
    let yMin = Math.floor(minZ - pad);
    let yMax = Math.ceil(maxZ + pad);
    if (!Number.isFinite(yMin) || !Number.isFinite(yMax) || yMax <= yMin) {
      yMin = -2;
      yMax = 2;
    }
    yMin = Math.max(-4, yMin);
    yMax = Math.min(4, yMax);
    if (yMax <= yMin) {
      yMin = -2;
      yMax = 2;
    }
    const baselineColor = "rgba(154,160,170,0.6)";
    const datasets = metrics.map((metric) => ({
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
      label: "Baseline",
      data: labels.map(() => 0),
      borderColor: baselineColor,
      borderDash: [4, 4],
      pointRadius: 0,
      pointHoverRadius: 0,
      borderWidth: 1,
      fill: false,
      _baseline: true
    });
    parserChart = new Chart(parserChartCanvas, {
      type: "line",
      data: {
        labels,
        datasets
      },
      options: {
        responsive: true,
        plugins: {
          legend: {
            display: true,
            labels: {
              filter: (item, data) => {
                var _a5, _b;
                return !((_b = (_a5 = data == null ? void 0 : data.datasets) == null ? void 0 : _a5[item.datasetIndex]) == null ? void 0 : _b._baseline);
              }
            }
          },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const dataset = ctx.dataset;
                const raw = Array.isArray(dataset._raw) ? dataset._raw[ctx.dataIndex] : null;
                if (raw == null) return null;
                const val = typeof raw === "number" ? raw : Number(raw);
                if (!Number.isFinite(val)) return `${dataset.label}: \u2014`;
                const z = Array.isArray(dataset._z) ? dataset._z[ctx.dataIndex] : null;
                const zTxt = Number.isFinite(z) ? ` (z ${z.toFixed(2)})` : "";
                return `${dataset.label}: ${val.toFixed(1)}${zTxt}`;
              }
            }
          }
        },
        scales: {
          y: { beginAtZero: false, min: yMin, max: yMax, ticks: { stepSize: 1 } }
        }
      }
    });
  }
  function initParserControls() {
    if (parserCard == null ? void 0 : parserCard.dataset.ready) return;
    if (parserCard) parserCard.dataset.ready = "1";
    const rerender = () => {
      buildYearlySummary(allRows || []);
      buildParserChart(allRows || []);
    };
    [parserGranularity, parserCount, parserView, parserIncludePeak, parserShowParcels, parserShowLetters, parserShowHours, parserShowEfficiency, yearlySummaryYear, yearlySummaryIncludePeak].forEach((el) => {
      el == null ? void 0 : el.addEventListener("change", rerender);
    });
  }
  function buildSleepDrinkChart(rows) {
    if (!sleepDrinkCard || !drinkWeekBadge) return;
    if (!FLAGS.sleepDrink) {
      sleepDrinkCard.style.display = "none";
      if (sleepTrendChart && typeof sleepTrendChart.destroy === "function") {
        try {
          sleepTrendChart.destroy();
        } catch (_) {
        }
      }
      if (sleepWeekdayChart && typeof sleepWeekdayChart.destroy === "function") {
        try {
          sleepWeekdayChart.destroy();
        } catch (_) {
        }
      }
      if (drinkWeekdayChart && typeof drinkWeekdayChart.destroy === "function") {
        try {
          drinkWeekdayChart.destroy();
        } catch (_) {
        }
      }
      sleepTrendChart = null;
      sleepWeekdayChart = null;
      drinkWeekdayChart = null;
      return;
    }
    sleepDrinkCard.style.display = "";
    const list = (rows || []).map((r) => {
      const sleep = parseSleepFromWeatherString(r.weather_json || "");
      const drink = parseDrinkFromWeatherString(r.weather_json || "");
      return { work_date: r.work_date, sleep, drink };
    }).filter((r) => r.work_date);
    const now = DateTime.now().setZone(ZONE);
    const start2 = startOfWeekMonday(now);
    const end2 = endOfWeekSunday2(now);
    const weekDrinkDays = /* @__PURE__ */ new Set();
    list.forEach((r) => {
      if (r.drink !== "D") return;
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      if (!d.isValid) return;
      if (d >= start2 && d <= end2) weekDrinkDays.add(r.work_date);
    });
    const weekCount = weekDrinkDays.size;
    const weekSleepValues = list.filter((r) => {
      if (r.sleep == null || !Number.isFinite(r.sleep)) return false;
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      return d.isValid && d >= start2 && d <= end2;
    }).map((r) => Number(r.sleep));
    const weekSleepAvg = weekSleepValues.length ? weekSleepValues.reduce((sum, v) => sum + v, 0) / weekSleepValues.length : null;
    const sleepLogged = list.filter((r) => r.sleep != null && Number.isFinite(r.sleep)).sort((a, b) => String(a.work_date).localeCompare(String(b.work_date)));
    const recentSleep = sleepLogged.slice(-14).map((r) => Number(r.sleep));
    const recentSleepAvg = recentSleep.length ? recentSleep.reduce((sum, v) => sum + v, 0) / recentSleep.length : null;
    const weeksWithData = /* @__PURE__ */ new Set();
    const drinkDaysAll = /* @__PURE__ */ new Set();
    list.forEach((r) => {
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      if (!d.isValid) return;
      const wk = startOfWeekMonday(d).toISODate();
      if (wk) weeksWithData.add(wk);
      if (r.drink === "D") drinkDaysAll.add(r.work_date);
    });
    const avg = weeksWithData.size > 0 ? drinkDaysAll.size / weeksWithData.size : null;
    drinkWeekBadge.textContent = `${weekCount}/7`;
    if (drinkWeekMeta) drinkWeekMeta.textContent = "Drink days (this week)";
    if (sleepWeekBadge) {
      sleepWeekBadge.textContent = weekSleepAvg != null ? `${weekSleepAvg.toFixed(1)}h` : "\u2014";
      sleepWeekBadge.title = weekSleepAvg != null ? `Average sleep this week: ${weekSleepAvg.toFixed(1)} hours` : "No sleep values logged this week";
    }
    if (sleepWeekMeta) sleepWeekMeta.textContent = "Avg sleep (this week)";
    if (sleepRecentBadge) {
      sleepRecentBadge.textContent = recentSleepAvg != null ? `${recentSleepAvg.toFixed(1)}h` : "\u2014";
      sleepRecentBadge.title = recentSleepAvg != null ? `Average across last ${recentSleep.length} logged sleep entries` : "No sleep values logged yet";
    }
    if (sleepRecentMeta) sleepRecentMeta.textContent = "Avg sleep (last 14 logged)";
    if (sleepDrinkNote) {
      const drinkText = avg != null ? `Drink avg: ${avg.toFixed(1)} days/week` : "Drink avg: \u2014";
      const sleepText = recentSleep.length ? `Sleep logs: ${recentSleep.length} recent values` : "Sleep logs: none yet";
      sleepDrinkNote.textContent = `${drinkText} \xB7 ${sleepText}`;
    }
    drinkWeekBadge.title = avg != null ? `Avg = ${avg.toFixed(1)} days per week` : "";
    if (typeof Chart === "undefined") {
      if (sleepDrinkNote) {
        sleepDrinkNote.textContent += " \xB7 Chart.js missing";
      }
      return;
    }
    if (sleepTrendChart && typeof sleepTrendChart.destroy === "function") {
      try {
        sleepTrendChart.destroy();
      } catch (_) {
      }
      sleepTrendChart = null;
    }
    if (sleepWeekdayChart && typeof sleepWeekdayChart.destroy === "function") {
      try {
        sleepWeekdayChart.destroy();
      } catch (_) {
      }
      sleepWeekdayChart = null;
    }
    if (drinkWeekdayChart && typeof drinkWeekdayChart.destroy === "function") {
      try {
        drinkWeekdayChart.destroy();
      } catch (_) {
      }
      drinkWeekdayChart = null;
    }
    const cutoff = now.minus({ days: 56 }).startOf("day");
    const trendRows = sleepLogged.map((r) => {
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      return { date: d, sleep: Number(r.sleep) };
    }).filter((r) => r.date.isValid && r.date >= cutoff).sort((a, b) => a.date.toMillis() - b.date.toMillis());
    const trendLabels = trendRows.map((r) => r.date.toFormat("LLL d"));
    const trendValues = trendRows.map((r) => r.sleep);
    const targetValues = trendRows.map(() => 7);
    if (sleepTrendCanvas) {
      sleepTrendChart = new Chart(sleepTrendCanvas, {
        type: "line",
        data: {
          labels: trendLabels,
          datasets: [
            {
              label: "Sleep (h)",
              data: trendValues,
              borderColor: "#4ea8de",
              backgroundColor: "rgba(78,168,222,0.2)",
              tension: 0.28,
              fill: false,
              pointRadius: 2,
              pointHoverRadius: 3
            },
            {
              label: "Target 7h",
              data: targetValues,
              borderColor: "rgba(245,199,89,0.9)",
              borderDash: [4, 4],
              pointRadius: 0,
              tension: 0,
              fill: false
            }
          ]
        },
        options: {
          responsive: true,
          plugins: {
            legend: { display: true },
            tooltip: {
              callbacks: {
                label: (ctx) => {
                  const val = Number(ctx.raw);
                  if (!Number.isFinite(val)) return `${ctx.dataset.label}: \u2014`;
                  return `${ctx.dataset.label}: ${val.toFixed(1)}h`;
                }
              }
            }
          },
          scales: {
            y: {
              beginAtZero: false,
              min: 2,
              max: 10,
              ticks: {
                callback: (v) => `${v}h`
              }
            }
          }
        }
      });
    }
    const weekdaySlots = Array.from({ length: 7 }, () => ({ sum: 0, count: 0 }));
    const weekdayCutoff = now.minus({ days: 120 }).startOf("day");
    sleepLogged.forEach((r) => {
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      if (!d.isValid || d < weekdayCutoff) return;
      const idx = (d.weekday + 6) % 7;
      weekdaySlots[idx].sum += Number(r.sleep);
      weekdaySlots[idx].count += 1;
    });
    const weekdayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const weekdayData = weekdaySlots.map((slot) => slot.count ? +(slot.sum / slot.count).toFixed(2) : null);
    const drinkWeekdaySlots = Array.from({ length: 7 }, () => ({ drinks: 0, total: 0 }));
    list.forEach((r) => {
      const d = DateTime.fromISO(r.work_date, { zone: ZONE });
      if (!d.isValid || d < weekdayCutoff) return;
      const idx = (d.weekday + 6) % 7;
      drinkWeekdaySlots[idx].total += 1;
      if (r.drink === "D") drinkWeekdaySlots[idx].drinks += 1;
    });
    const drinkWeekdayRate = drinkWeekdaySlots.map((slot) => {
      if (!slot.total) return null;
      return +(slot.drinks / slot.total * 100).toFixed(1);
    });
    if (sleepWeekdayCanvas) {
      sleepWeekdayChart = new Chart(sleepWeekdayCanvas, {
        type: "bar",
        data: {
          labels: weekdayLabels,
          datasets: [{
            label: "Avg sleep (h)",
            data: weekdayData,
            backgroundColor: "rgba(111,207,151,0.55)",
            borderColor: "rgba(111,207,151,0.9)",
            borderWidth: 1
          }]
        },
        options: {
          responsive: true,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => {
                  const val = Number(ctx.raw);
                  if (!Number.isFinite(val)) return "No data";
                  return `Avg: ${val.toFixed(2)}h`;
                }
              }
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              suggestedMax: 10,
              ticks: { callback: (v) => `${v}h` }
            }
          }
        }
      });
    }
    if (drinkWeekdayCanvas) {
      drinkWeekdayChart = new Chart(drinkWeekdayCanvas, {
        type: "bar",
        data: {
          labels: weekdayLabels,
          datasets: [{
            label: "Drink day rate (%)",
            data: drinkWeekdayRate,
            backgroundColor: "rgba(245,199,89,0.45)",
            borderColor: "rgba(245,199,89,0.9)",
            borderWidth: 1
          }]
        },
        options: {
          responsive: true,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => {
                  const val = Number(ctx.raw);
                  if (!Number.isFinite(val)) return "No data";
                  return `${val.toFixed(1)}% drink days`;
                }
              }
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              min: 0,
              max: 100,
              ticks: { callback: (v) => `${v}%` }
            }
          }
        }
      });
    }
  }
  try {
    sb.channel("entries-feed").on("postgres_changes", { event: "*", schema: "public", table: "entries" }, async () => {
      const rows = await fetchEntries();
      allRows = rows;
      rebuildAll();
    }).subscribe();
  } catch (e) {
    console.warn("Realtime not enabled:", (e == null ? void 0 : e.message) || e);
  }
  $("fab").addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    $("departTime").focus();
  });
  $("searchBox").addEventListener("input", () => {
    renderTable(applySearch(allRows));
  });
  (function enableRowNavigation() {
    const tbody = document.querySelector("#tbl tbody");
    if (!tbody) return;
    function activate(e) {
      const tr = e.target.closest("tr.rowLink");
      if (!tr) return;
      $("date").value = tr.dataset.date;
      loadByDate();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    tbody.addEventListener("click", activate);
    tbody.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        if (e.target.closest("tr.rowLink")) {
          e.preventDefault();
          activate(e);
        }
      }
    });
  })();
  function applySectionCollapse() {
    const targets = [
      { id: "addEntryCard" },
      { id: "dowCard" },
      { id: "parcelsOverTimeCard" },
      { id: "lettersOverTimeCard" },
      { id: "monthlyGlanceCard" },
      { id: "yearlySummaryCard" },
      { id: "parserCard" },
      { id: "sleepDrinkCard" },
      { id: "evalCompareCard" },
      { id: "quickFilterCard" },
      { id: "milestoneCard" },
      { id: "dayCompareCard" },
      { id: "recentEntriesCard" }
    ];
    const storeKey = (id) => `routeStats.collapse.${id}`;
    const bodyFor = (id) => document.querySelector(`#${id} > .__collapseBody`);
    function setSectionCollapsed(id, collapsed) {
      const body = bodyFor(id);
      if (body) body.style.display = collapsed ? "none" : "";
      try {
        localStorage.setItem(storeKey(id), collapsed ? "1" : "0");
      } catch (_) {
      }
      if (id === "addEntryCard") updateQuickEntryVisibility(collapsed);
    }
    for (const t of targets) {
      const sec = document.getElementById(t.id);
      if (!sec) continue;
      const headerEl = sec.firstElementChild;
      if (!headerEl) continue;
      let body = sec.querySelector(":scope > .__collapseBody");
      if (!body) {
        body = document.createElement("div");
        body.className = "__collapseBody";
        const toMove = [];
        for (let i = 1; i < sec.children.length; i++) toMove.push(sec.children[i]);
        toMove.forEach((node) => body.appendChild(node));
        sec.appendChild(body);
      }
      if (!headerEl.dataset.collapseBound) {
        const headerToggle = (ev) => {
          const trg = ev.target;
          if (trg.closest && (trg.closest("#quickEntryBar") || trg.closest("button") || trg.closest("input") || trg.closest("a"))) return;
          const currentBody = bodyFor(t.id);
          const expanded = currentBody && currentBody.style.display !== "none";
          setSectionCollapsed(t.id, expanded);
        };
        headerEl.style.cursor = "pointer";
        headerEl.title = "Click to expand/collapse";
        headerEl.addEventListener("click", headerToggle);
        headerEl.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            headerToggle(e);
          }
        });
        headerEl.dataset.collapseBound = "1";
      }
      if (t.id === "addEntryCard") ensureQuickEntryControls(headerEl);
      const saved = localStorage.getItem(storeKey(t.id));
      if (saved == null) {
        setSectionCollapsed(t.id, t.id === "recentEntriesCard");
      } else {
        setSectionCollapsed(t.id, saved === "1");
      }
    }
  }
  function ensureQuickEntryControls(headerEl) {
    if (!FLAGS.quickEntry) return;
    let bar = document.getElementById("quickEntryBar");
    if (!bar) {
      bar = document.createElement("span");
      bar.id = "quickEntryBar";
      bar.style.cssText = "float:right; display:none; gap:8px; align-items:center; font-size:12px";
      bar.className = "row";
      const hitBtn = document.createElement("button");
      hitBtn.id = "quickHitBtn";
      hitBtn.className = "ghost btn-compact";
      hitBtn.type = "button";
      hitBtn.textContent = "Hit Street (now)";
      const retBtn = document.createElement("button");
      retBtn.id = "quickReturnBtn";
      retBtn.className = "ghost btn-compact";
      retBtn.type = "button";
      retBtn.textContent = "Return (now)";
      bar.appendChild(hitBtn);
      bar.appendChild(retBtn);
      try {
        headerEl.appendChild(bar);
      } catch (_) {
      }
      hitBtn.onclick = () => {
        try {
          $("departTime").value = hhmmNow();
          computeBreakdown();
        } catch (_) {
        }
      };
      retBtn.onclick = () => {
        try {
          $("returnTime").value = hhmmNow();
          computeBreakdown();
        } catch (_) {
        }
      };
    }
    updateQuickEntryVisibility(localStorage.getItem("routeStats.collapse.addEntryCard") === "1");
  }
  function updateQuickEntryVisibility(isCollapsed2) {
    const bar = document.getElementById("quickEntryBar");
    if (!bar) {
      return;
    }
    const show = !!FLAGS.quickEntry && !!isCollapsed2;
    bar.style.display = show ? "inline-flex" : "none";
  }
  (function bindVolumeLeaderboard() {
    const openBtn = document.getElementById("openVolumeLeaderboard");
    const closeBtn = document.getElementById("closeVolumeLeaderboard");
    const panel = document.getElementById("volumeLeaderboard");
    const showPanel = () => {
      if (!panel) return;
      buildVolumeLeaderboard(window.__rawRows || allRows || []);
      panel.style.display = "block";
      panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
    };
    openBtn == null ? void 0 : openBtn.addEventListener("click", showPanel);
    openBtn == null ? void 0 : openBtn.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        showPanel();
      }
    });
    closeBtn == null ? void 0 : closeBtn.addEventListener("click", () => {
      if (panel) panel.style.display = "none";
    });
  })();
  (function enableWeeklyPanels() {
    const panels = ["wkHoursDetails", "wkParcelsDetails", "wkLettersDetails", "advHoursDetails", "advParcelsDetails", "advLettersDetails"];
    function hideOthers(except) {
      panels.forEach((id) => {
        if (id !== except) {
          const el = document.getElementById(id);
          if (el) el.style.display = "none";
        }
      });
    }
    function enable(tileId, panelId, closeId) {
      const tile = document.getElementById(tileId);
      const panel = document.getElementById(panelId);
      const close = document.getElementById(closeId);
      const toggle = () => {
        if (!panel) return;
        const show = panel.style.display === "none";
        if (show) {
          hideOthers(panelId);
          panel.style.display = "block";
          panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
        } else {
          panel.style.display = "none";
        }
      };
      tile == null ? void 0 : tile.addEventListener("click", toggle);
      tile == null ? void 0 : tile.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggle();
        }
      });
      close == null ? void 0 : close.addEventListener("click", () => {
        if (panel) panel.style.display = "none";
      });
    }
    enable("tileWkHours", "wkHoursDetails", "closeWkHoursDetails");
    enable("tileWkParcels", "wkParcelsDetails", "closeWkParcelsDetails");
    enable("tileWkLetters", "wkLettersDetails", "closeWkLettersDetails");
    enable("tileAdvHours", "advHoursDetails", "closeAdvHoursDetails");
    enable("tileAdvParcels", "advParcelsDetails", "closeAdvParcelsDetails");
    enable("tileAdvLetters", "advLettersDetails", "closeAdvLettersDetails");
  })();
  (async () => {
    $("date").value = todayStr();
    await loadByDate();
    const sessionFromCallback = await authReadyPromise.catch(() => null);
    const session = sessionFromCallback || await sb.auth.getSession().then((r) => r.data.session).catch(() => null);
    let rows = [];
    if (session) {
      try {
        rows = await fetchEntries();
      } catch (err) {
        console.warn("Initial fetchEntries failed:", err);
        rows = [];
      }
    }
    allRows = rows;
    window.allRows = rows;
    rebuildAll();
    renderTomorrowForecast();
    computeBreakdown();
    initPortalShell();
    applyTrendPillsVisibility();
    applySectionCollapse();
    applyRecentEntriesAutoCollapse();
  })();
  console.log("Route Stats loaded \u2014", VERSION_TAG);
  window.__sb.auth.getUser().then(async ({ data, error }) => {
    if (error || !(data == null ? void 0 : data.user)) {
      console.warn("[Auth] No valid session found \u2014 refreshing...");
      await window.__sb.auth.refreshSession();
    } else {
      console.log("[Auth] Valid session:", data.user.id);
    }
  });
  window.showDiagnostics = function() {
    try {
      if (typeof fitVolumeTimeModel2 !== "function") {
        console.log("Model not loaded");
        return;
      }
      const rows = rowsForModelScope((window.allRows || []).filter((r) => r && r.status !== "off" && (+r.parcels || 0) + (+r.letters || 0) > 0).sort((a, b) => a.work_date < b.work_date ? -1 : 1));
      const m = fitVolumeTimeModel2(rows);
      if (!m) {
        console.log("Not enough data for diagnostics");
        return;
      }
      console.table(m.residuals.map((d) => ({
        date: d.iso,
        parcels: d.parcels,
        letters: d.letters,
        routeH: (d.routeMin / 60).toFixed(2),
        predH: (d.predMin / 60).toFixed(2),
        residMin: +d.residMin.toFixed(0)
      })).sort((a, b) => Math.abs(b.residMin) - Math.abs(a.residMin)).slice(0, 5));
      console.log("bp=", m.bp.toFixed(2), "bl=", m.bl.toFixed(3), "w=", (m.bl / m.bp).toFixed(2), "R^2=", (Math.max(0, Math.min(1, m.r2)) * 100).toFixed(0) + "%");
      return m;
    } catch (err) {
      console.warn("showDiagnostics error", err);
      return null;
    }
  };
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function() {
      navigator.serviceWorker.register("sw.js").catch(function(err) {
        console.error("Service worker registration failed:", err);
      });
    });
  }
  function buildUspsTiles(rows) {
    try {
      rows = filterRowsForView(rows || []);
      const routeTile = document.getElementById("tileUspsRouteEff");
      const hourlyTile = document.getElementById("tileUspsHourly");
      if (!routeTile || !hourlyTile) return;
      const show = !!(FLAGS && FLAGS.uspsEval);
      routeTile.style.display = show ? "" : "none";
      hourlyTile.style.display = show ? "" : "none";
      if (!show) return;
      const cfg = USPS_EVAL || loadEval();
      try {
        const now = DateTime.now().setZone(ZONE);
        const start2 = startOfWeekMonday(now);
        const hasTodayWorkedRow = (rows || []).some((r) => hasMeaningfulWorkedData(r, now.toISODate()));
        const end2 = hasTodayWorkedRow ? now.endOf("day") : now.minus({ days: 1 }).endOf("day");
        const inRange = (r) => {
          const d = DateTime.fromISO(r.work_date, { zone: ZONE });
          return d >= start2 && d <= end2;
        };
        const worked = (rows || []).filter((r) => r.status !== "off" && inRange(r) && hasMeaningfulWorkedData(r));
        const days = Array.from(new Set(worked.map((r) => r.work_date))).length;
        const valEl = document.getElementById("uspsRouteEffVal");
        if (!days || cfg.hoursPerDay == null) {
          valEl.textContent = "\u2014";
          valEl.style.color = "";
        } else {
          const expHoursTotal = Math.max(0, cfg.hoursPerDay) * days;
          const hoursTotal = worked.reduce((t, r) => t + normalizeHoursValue(r.hours), 0);
          const progress = expHoursTotal > 0 ? hoursTotal / expHoursTotal * 100 : null;
          if (progress == null || !isFinite(progress)) {
            valEl.textContent = "\u2014";
            valEl.style.color = "";
          } else {
            const s = Math.round(progress);
            valEl.textContent = `${s}%`;
            valEl.style.color = "";
            valEl.title = `${(Math.round(hoursTotal * 100) / 100).toFixed(2)}h of ${(Math.round(expHoursTotal * 100) / 100).toFixed(2)}h eval over ${days} day(s)`;
          }
        }
      } catch (_) {
      }
      try {
        const now = DateTime.now().setZone(ZONE);
        const weeksBack = 4;
        const ranges = [];
        for (let w = 1; w <= weeksBack; w++) {
          ranges.push({ s: startOfWeekMonday(now.minus({ weeks: w })), e: endOfWeekSunday2(now.minus({ weeks: w })) });
        }
        const val = document.getElementById("uspsHourlyRateVal");
        if (!cfg || cfg.annualSalary == null) {
          val.textContent = "\u2014";
          val.style.color = "";
        } else {
          const weeklyPay = cfg.annualSalary / 52;
          let totalHours = 0, usedWeeks = 0;
          for (const rg of ranges) {
            const wk = (rows || []).filter((r) => r.status !== "off" && (() => {
              const d = DateTime.fromISO(r.work_date, { zone: ZONE });
              return d >= rg.s && d <= rg.e;
            })());
            const h = wk.reduce((t, r) => t + normalizeHoursValue(r.hours), 0);
            if (h > 0) {
              totalHours += h;
              usedWeeks++;
            }
          }
          if (!usedWeeks || totalHours <= 0) {
            val.textContent = "\u2014";
            val.style.color = "";
          } else {
            const rate = usedWeeks * weeklyPay / totalHours;
            val.textContent = `$${(Math.round(rate * 100) / 100).toFixed(2)}`;
            val.title = `${usedWeeks}wk avg: ${totalHours.toFixed(2)}h total`;
            val.style.color = "";
          }
        }
      } catch (_) {
      }
    } catch (_) {
    }
  }
})();
