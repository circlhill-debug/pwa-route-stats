# NEXT

Read `AGENTS.md` first for production/prototype branch boundaries.

Tracking note:
- `NEXT.md` is the source-of-truth tracker for `main` app work.
- `MOBILE_FOCUS_NEXT.md` is the source-of-truth tracker for Focus Mode mobile branch work.
- Process rule: after any commit that changes behavior in either track, update the corresponding tracker in the same commit (or immediate follow-up).
- Continuity rule: also update the tracker whenever the task list, audit depth, or recommended next resume point changes, even if no code was committed yet.
- Branch rule: `main` stays production-only. Mobile Focus work must stay off `main` until explicitly finished and merged.
- Sync rule: production fixes land on `main` first, then get merged or cherry-picked into `dev/mobile-focus-integrated` when that branch resumes.

Milestone tag: v2.0.4-phase3-qf

Snapshot note (Oct 25, 2025): modular baseline captured after diagnostics + AI summary extraction (`refactor/modularize-ui` branch — "v2025-10-25_modular-baseline").

Scope: Phase 3 — Quick Filter and weekly compares are in place; Mix Compare removed by design. Focus on correctness, clarity, and small UX polish.

Current production guardrail
- Keep legacy and unfinished Focus Mode UI out of `main`.
- Mobile branch work belongs on `dev/mobile-focus-integrated` until intentionally shipped.

Route-model forecast baseline (Sep 10, 2026)
- `main` now has the first pre-shift route-model forecast foundation.
  - Reuses the existing Diagnostics volume-to-time coefficients; no second model or duplicated math.
  - Uses prior same-weekday average parcels and letters as the input estimate.
  - Runs only for standard workdays in the evening-before or early-morning forecast windows.
  - Preserves the first forecast per target date in local storage (`routeStats.preShiftRouteForecasts.v1`) so later entry data cannot rewrite it.
  - Scores the preserved estimate after an actual route result: residual, ±15m hit, median absolute miss, and average bias are available in storage helpers.
  - The initial result appears in the existing forecast badge as `Route model guess`.
- Deliberate v1 boundaries:
  - No tag, holiday, or Last Year Echo modifiers yet. Measure the plain volume model first.
  - Local persistence only. Add a dedicated Supabase snapshot schema before presenting cross-device historical scores.
- Next validation:
  - Observe several saved pre-shift forecasts and compare them with actual route results.
  - Then add a compact scorecard only after enough observations exist to make its hit rate meaningful.
  - Consider carefully evidenced contextual modifiers afterward, beginning with post-holiday history.

Saturation observation baseline (Sep 17, 2026)
- Add Entry has an optional `DPS Saturation` field: High or Low.
- High saturation means near-every-box DPS coverage; Low means frequent skips. Neither is a boxholder and neither changes recorded or adjusted route time.
- Conditions are stored structurally in `weather_json` and preselect the matching Diagnostics residual tag when a day is reviewed.
- Do not fit saturation into the route equation yet. Collect enough labeled days first, then test whether a high/low categorical term improves held-out route forecasts.

Diagnostics dismissal sync safeguard (Oct 6, 2026)
- `diagnostics_dismissed` remote settings data must merge with local tagged residuals; it must never replace them wholesale.
- Residual tags now trigger an immediate settings upsert as well as the normal debounced save.
- This protects Manage Dismissed across refreshes and stale remote settings records. Regression coverage: `tests/userSettingsSync.test.js`.
- Route tags now verify that their dismissed record can be read back before the UI hides the residual. A failed write leaves the residual open and reports the failure instead of creating a false-success dismissal.

Entry-save reliability safeguard (Oct 8, 2026)
- All Supabase client calls time out after 15 seconds rather than leaving the UI blocked for minutes.
- Add Entry now immediately shows `Saving...`, reports a clear failure, and re-enables the form after any failed request.
- A successful entry write is no longer made dependent on optional forecast syncing or a follow-up history refresh; a failed refresh preserves the visible dashboard.

---

Audit Track

Done
- Forecast hardening
  - `9651008` `Harden forecast normalization and add coverage`
  - Deterministic forecast wording
  - Hour/minute normalization fix
  - Weekday parsing hardening
  - Route-time trend priority fix
  - Tag aggregation improvement
  - Forecast coverage added

- Production cleanup for branch discipline
  - `7a4c5c8` `Remove legacy focus shell from production main`
  - `074b00a` `Restore section header collapse behavior`
  - Removed legacy focus shell from `main`
  - Restored normal section header collapse
  - Locked production/mobile branch rules

- Diagnostics storage isolation
  - `0f3bd42` `Isolate diagnostics tag storage helpers`
  - Removed direct diagnostics tag-history writes from UI code
  - Added dedicated diagnostics storage helper
  - Added diagnostics storage coverage

- App-state risk reduction around diagnostics/forecast boundaries
  - `6238050` `Reduce app.js user-settings sync coupling`
  - `8ebbfc1` `Extract forecast surface helpers from app state`
  - `873a8ef` `Share volume-time model across diagnostics and summaries`
  - `7a24700` `Refresh diagnostics after reinstating dismissed date`
  - `994fca0` `Add shared daily prediction record`
  - `2d95718` `Add actual end snapshot tile`
  - `ed9f6ea` `Add actual tile actions and align weekly compare details`
  - `ef1180b` `Align expected-end fallback and actual hit-miss logic`
  - `e36fb4b` `Separate route model tiles from workday forecast`
  - `fa47de8` `Expand state persistence and sync coverage`
  - Prediction vs actual path now has a shared daily record
  - Workday forecast and route-model forecast are now separated in the Today snapshot
  - `Expected End` uses `8:30 AM` fallback and real `start_time` when present
  - Route-model tagging now belongs to the route result tile, not the workday estimate tile
  - State persistence and sync coverage expanded

- Last Year Echo office time (Dec 8, 2026)
  - Today and Week compare start-to-departure time when clocks are available. Older entries without clocks use the stored office duration.
  - Entry totals can include second trips. The Echo office comparison now reads the office clock interval and displays hours and minutes.
  - Regression coverage renders the insight strip with an 8:30 AM start, 10:13 AM departure, and a stored 2.30h office value.

- Weekly comparison audit, sub-pass 1
  - `ab4f34c` `Clarify weekly comparison modes and improve detail readability`
  - Named weekly comparison modes introduced:
    - `calendar_same_range`
    - `matched_workday_count`
    - `baseline_array`
  - Weekly Compare details no longer mix percent source and displayed totals
  - Weekly Compare readability/labels improved
  - Item 1 remains in progress; deeper math unification is still open

Next
- Route / office / total normalization audit
  - `1fa659a` `Centralize time normalization across core modules`
  - Shared normalization helpers introduced in `src/utils/timeNormalization.js`
  - Core consumers now routed through shared rules:
    - `src/app.js`
    - `src/features/diagnostics.js`
    - `src/features/summaries.js`
    - `src/features/charts.js`
    - `src/modules/predictionRecord.js`
  - Raw `hours` / `office_minutes` / `route_minutes` grep across `app.js`, `features`, and `modules` is now clean
  - Item 2 is in progress; next step is judgment review of whether any display-only or edge-case paths still need `normalizeTotalHoursRecord(...)` instead of plain hour normalization

- Weekly comparison math audit, sub-pass 2
  - Continue only after item above if needed
  - Decide whether more weekly surfaces should consume shared comparison packets
  - Verify no remaining weekly modules mix:
    - different reference windows
    - different day-count rules
    - different percentage denominators

- Expected vs actual data-path audit, sub-pass 2
  - Verify all snapshot prediction/actual displays use the same normalized fields
  - Confirm no remaining duplicate local calculations for expected/actual summary values
  - Follow-up:
    - route result tile workflow now needs language cleanup so users can distinguish:
      - workday estimate
      - route model
      - diagnostics residual

Later
- Split `src/features/charts.js` into smaller chart families
- Split `src/utils/storage.js` by domain
- Reduce direct DOM/UI complexity in diagnostics/day compare
- Consider broader app-state structure cleanup only after the higher-risk fixes above
- Flats / office-time modeling review
  - Add average flats time/day reporting metric
  - Audit where `flats_minutes` is currently ignored
  - Review whether flats should affect office-time expectation and total-day prediction
  - Review whether office-time averages/trends should become part of the predictive layer

Immediate Tasks
- Percentages correctness
  - Standardize W1 (Mon..today) vs W2 (last same range) across: Snapshot details, any summary lines that mention W1/W2, and labels. DONE (Mix section labels use W1=current, W2=last; percent math consistent)
  - Verify math on Hours/Parcels/Letters week compare; ensure no mixing baseline vs raw in the same line. DONE
- Baseline compare details
  - Weekday alignment + min baseline guard (≥5 units); surface “days used”. DONE (shows “x day(s) used” and guards by weekday baseline >= 5)
  - Keep optional baseline mode; ensure it never crashes UI when off. DONE (graceful branches and text fallback)
- Quick Filter polish
  - Add a tiny “Normalized” badge near the legend when 2+ metrics selected. DONE (qfNormBadge)
  - Add an “All metrics” quick toggle button. DONE (qfAllMetrics)
  - Optional: show a faint 0/50/100 ruler line only when normalized. DONE (qfShowRuler, persisted)

Quality/Reliability
- Keep headers/text visible before charts; charts use text fallbacks.
- Maintain service worker cache bumps on user‑visible changes.
  - Bumped to rs-pwa-v2025-10-25-11

---

Phase 4 — Summary + UX (target: v2.0.5-phase4-summary)

Scope (initial)
- Smart Summary v1 (rule-based), under headline; 1–2 sentences, always degrades to text. Flag: `headlineDigest` or separate `smartSummary`.
  - Implemented: `smartSummary` flag, text-only summary with Hours/Volume/Efficiency vs last same range; renders any day.
- Collapsible Dashboard (experimental) behind `collapsedUi` — scaffolding merged; add polish (styles, accessibility attributes) and global Expand/Collapse control (added; test and refine).
  - Focus Mode: header toggle collapses all non-snapshot sections; persists; includes aria attributes.
  - Replace global Collapse All with Focus Mode (resolved button conflict). Focus Mode OFF now expands all sections.
- Quick polish
  - Quick Entry buttons compact style.
  - Quick Filter: Days badge next to legend; sparkline taller with padding.
  - DOW header copy: “Average Hours by Weekday”.
  - Monthly Glance card always visible; chart optional.
- Quick Entry (experimental): compact Hit Street/Return buttons when Add Entry is collapsed (no stopwatch), behind `quickEntry` flag.
- W labels: keep W1..Wn with most recent as W1 across views.

Out of scope (consider later in Phase 4/5)
- Optional AI summary provider behind a separate flag; rule-based remains default.
- Composition view (stacked W1 vs W-1); Volatility (z-scores) toggle.

Ship plan
- Merge to main behind flags; bump SW cache; tag `v2.0.5-phase4-summary`.
- Verify Force Refresh path and Settings toggles.

Nice‑to‑have (post‑Phase 3)
- Volatility view (z‑scores) behind a toggle.
- Composition view (W1/W2 100% stacked, text fallback).
- Holiday-aware baselines: smarter post-holiday handling (seasonal profiles, residual annotations, trend dampening).
- Tagging/season labels (e.g., Peak Season) with filters for historical comparisons.

How to verify
- Quick Filter: Mondays → toggle metrics → lines render with normalization note and coverage text.
- Monthly Glance: colors match (Parcels blue, Letters yellow, Hours green); clicking a point shows week summary.
- No ReferenceErrors in banner after toggling Settings and reloading.

Current resume point
- Depth-first audit workflow is now preferred:
  - audit the whole site at one depth
  - then move to the next depth across the whole site
- Next resume step:
  - continue terminology cleanup:
    - workday forecast vs route model vs diagnostics residual
  - then decide whether to:
    - implement the first optional insight-card section
    - or continue deeper expected/actual edge-case review

---

Current production state (Jun 2, 2026)

What shipped recently
- Intelligence layer phase 1 is live on `main`
  - optional top insight strip
  - stable anchor cards:
    - `Workday forecast`
    - `Route model`
    - `Volume level`
  - rotating card 4 precedence:
    1. `New unlock!`
    2. `New record`
    3. `Action needed`
    4. `Strong historical callback`
    5. `Office time elevated`
    6. `Week running heavy/light`
    7. `Day status`
- Milestone/gamification foundation is live
  - yearly milestones
  - lifetime parcel ladder
  - lifetime letters ladder
  - all-time records
  - reveal flow from card 4 into Milestones
- Weekly compare redesign phase 1 is live
  - `Weekly Compare` is now volume-focused
  - `Baseline View` is now separate
  - old mixed dotted-line baseline view removed
  - volume metric source unified across:
    - Today Volume tile
    - Today insight strip volume card
    - Weekly Compare
    - Baseline View
- Forecast/week handling hardening is live
  - no workday forecast without same-weekday history
  - week views stop at yesterday until today has a worked row
  - weekday anomalies skip inactive current-week days
  - vacation ranges now exclude yearly/lifetime totals and milestones

Product direction now
- The app is moving from:
  - a long report of tiles and numbers
- toward:
  - a smaller narrative dashboard with drill-down tools underneath
- Data and raw metrics should increasingly move under the hood.
- User-facing default experience should increasingly emphasize:
  - summary cards
  - simple graphics
  - clear action paths
  - progressive disclosure into tools like:
    - Day Compare
    - Diagnostics
    - Milestones
    - Yearly Summary

Recommended next focus for a semi-professional demo
1. Treat current math/data scaffolding as sufficiently mature for demo-oriented UX work.
2. Prioritize user-facing orchestration over adding more raw metrics.
3. Build clearer click-through flows between insight cards and deep tools.
4. Continue reducing visible tile clutter by promoting:
  - insights
  - simpler visual summaries
  - obvious drilldowns
5. Do not expand predictive/model complexity until the experience layer is cleaner.

Immediate next resume point
- Focus on professional-demo UX:
  1. connect intelligence cards to the right drilldowns
  2. identify which raw tiles can be demoted or hidden by default
  3. refine section hierarchy so the page reads as:
     - Today
     - This Week
     - Model / Exceptions
     - History / Milestones
     - Tools
- Weekly Compare redesign phase 2 can continue later, but the bigger product win now is:
  - putting more of the data under the hood
  - elevating the narrative layer

---

Portal UX strategy (locked direction)

Core philosophy
- The app should increasingly behave like a smaller, smarter dashboard rather than a long page of raw tiles.
- Default user experience should be:
  - contextual
  - mode-aware
  - narrative first
  - drilldown second
- The app should feel more intelligent by surfacing the next relevant thing to look at, then offering the right continuation action.
- Raw metric density should move under the hood over time.
- The visible layer should become:
  - fewer surfaces
  - stronger summaries
  - clearer action paths
  - cleaner portal structure

Professional-demo direction
- Portal prototype work is the right next step for demo-readiness.
- Build and validate one portal at a time instead of trying to redesign the whole app at once.
- The order of work should be:
  1. lock portal purpose
  2. lock first-screen content
  3. lock when that content changes
  4. lock contextual continuation actions
  5. wire the portal
  6. validate it in use
- Do not try to finalize visual style, full graphic language, or all card content up front.
- Information architecture comes first; graphic refinement comes later.

Portal-surface rule
- Each portal should show only its curated section set.
- Selecting a portal should not reveal the entire legacy page underneath.
- Hidden sections should stay hidden unless explicitly opened by a drilldown action.
- The portal shell is intended to become the primary UX, not just a header over the old site.

Contextual action rule
- Avoid generic utility labels where possible:
  - avoid blunt actions like `Open Today` as the end-state language
- Prefer contextual continuation actions tied to the user’s current view:
  - `Review today's route result`
  - `See tomorrow's forecast`
  - `View weekly trend`
  - `See unlocks`
- Under the hood, these still route into the proper portal/tool.
- The app should feel like it is guiding the user through the next useful step, not presenting a flat menu.

Portal build approach
- Build one portal at a time.
- Validate each portal as its own usable surface before moving to the next.
- Current preferred sequence:
  1. `Home`
  2. `Today`
  3. `Forecast`
  4. `This Week`
  5. `Route Model`
  6. `History`
  7. `Milestones`
  8. `Tools`

Home portal (currently locked direction)
- `Home` should be the living front door of the app.
- `Home` should be mode-aware and switch by state/time, not stay fixed.
- Important rule:
  - entry state overrides the 8 PM forecast rule
  - if the user enters today's numbers after 8 PM, `Home` should stay in review mode rather than immediately switching to tomorrow mode

Home mode rules
- Review mode:
  - if today has a completed entry
  - show:
    - Home review hero
    - compact quick-stats strip
    - `Today Insights`
    - contextual continuation actions
- Pre-entry / daytime mode:
  - if today has no completed entry and it is before 8 PM
  - show:
    - Home hero
    - compact expectation strip
    - short orientation note
    - contextual continuation action into Forecast or Today
- Evening preview mode:
  - if today has no completed entry and it is after 8 PM
  - show:
    - Home hero
    - tomorrow-facing expectation strip
    - short heads-up line
    - contextual continuation action into Forecast

Home content rule
- `Home` should stay lighter than `Today`.
- It should not try to repeat full daily detail.
- `Home` should summarize and orient; `Today` should operationalize.
- `Tomorrow / Forecast` content should primarily live under the `Forecast` portal, not be duplicated heavily on `Home`.

Home review-mode quick stats
- Current preferred quick stats:
  - total hours
  - total parcels
  - total letters
  - expected route
  - actual route
  - volume
- These should sit above `Today Insights`.
- `Today Insights` remains the narrative/alert layer below the quick stats.

Home alert rule
- `Home` should surface notable alerts, but lightly.
- Milestone/unlock events should be surfaced through `Today Insights` / rotating-card logic rather than duplicated in a separate Home block.
- Route-model misses that need attention should also surface on `Home`, but as alerts only:
  - `Home` notifies
  - `Today` contextualizes
  - `Route Model` / `Diagnostics` resolves

Model-history note
- Historical route-model performance explanation is desirable later:
  - hit/miss rate over time
  - residual patterns
  - confidence / fit over time
  - tagging impact
- That belongs in the `Route Model` portal later, not in the first Home pass.

Visual direction note
- Graphic refinement is intentionally deferred.
- Later, the portal UX should move toward a more polished professional-demo skin inspired by earlier dashboard references discussed from Dribbble.
- Goal for the later visual pass:
  - stronger graphics
  - clearer instrument-style summary cards
  - more intentional hierarchy
  - richer motion and polish
- That is a later pass after portal structure and drilldown behavior are stable.

Prototype philosophy refinement — November 14, 2026
- David reaffirmed the existing portal strategy above; resume from it rather than replacing it with a new navigation scheme.
- Serve both audiences through the same experience:
  - carriers tracking basics need intuitive, pertinent information at a glance
  - analytical users need clear paths into comparisons, exact numbers, and supporting history
- Present meaningful results first: parcel load, route efficiency, trends, expected finish, and actual outcomes. Keep coefficients, residuals, model weights, and other calculation details in the deeper tools.
- Preserve the app's analytical depth while replacing the endless page of instruments with focused, inviting surfaces.
- Progressive disclosure: a summary or visual indicator opens the relevant explanation and comparison; supporting records and diagnostics are available deeper.
- Give charts a clear user question and label comparisons precisely. Distinguish workload from performance: a heavier load or longer day does not by itself mean worse efficiency.
- Communicate uncertainty where it changes interpretation, such as an early estimate or insufficient comparable history.
- Today's suggested three-destination scheme (Today / Trends / Explore) was exploratory, not an approved replacement for the saved portal map. Keep Home / Today / Forecast / This Week / Route Model / History / Milestones / Tools as the working architecture.
- Illustrative briefing copy and card examples discussed today are design ideas, not finalized content or implemented behavior.

Next session handoff — November 15, 2026
1. Stay on `ux-portal-prototype`; read `AGENTS.md` and this strategy before editing.
2. Inspect the current prototype against the saved Home requirements; verify what is already implemented before treating the older resume checklist as outstanding.
3. Shape Home as a concise daily briefing: one clear lead insight, a small set of relevant indicators, and an obvious entry/review action.
4. Verify daytime, completed-entry review, and evening-preview states, including the rule that a completed entry overrides the evening switch.
5. Establish the summary-to-detail path for load, efficiency, and weekly trends using existing tools.
6. Validate Home as a focused surface distinct from Today before expanding the redesign. Refine the visual treatment after the information flow works.
- No UI implementation requested for tonight; this update preserves direction for the next session.
- Weekly breakdown correction is already pushed: `main` fix `940be28` (branch guidance follow-up `99d56bd`), prototype fix/guidance `c037435`. All 69 tests and both branch builds passed; live deployment has not been independently verified.

Current portal prototype resume point
- The shell now behaves like a true portal surface.
- Next implementation step:
  - wire `Home` as the first fully shaped portal
- For `Home`, the next concrete tasks are:
  1. implement mode-aware content swapping
  2. implement compact review-mode quick stats
  3. keep `Today Insights` as the review-mode narrative layer
  4. replace generic actions with contextual continuation actions
  5. validate whether `Home` feels distinct from `Today`

---

Intent Map (Apr 28, 2026)

Purpose of this note
- Preserve the meaning of each major surface so future work does not blur:
  - diagnostics route model
  - workday prediction layer
  - summaries/insights heuristic layer

1. Diagnostics route model
- Primary purpose:
  - explain route-model misses
  - identify residual days where actual route behavior differed from predicted route behavior
- This is the layer associated with:
  - `bp`
  - `bl`
  - `w`
  - `R²`
- Diagnostics outliers are:
  - route/workload model residual anomalies
  - not general weekly anomalies
- Tagging belongs conceptually to this layer:
  - user explains why the route/model expectation missed
  - tags are observational for now, not direct learning inputs
- `Day Compare` is the supporting context tool for this layer:
  - diagnostics flags the anomaly
  - day compare explains what was different about the day

2. Workday prediction layer
- Primary purpose:
  - give the user a practical workday forecast
  - show expected end time, actual end, and overall workday comparison
- This layer currently powers:
  - `Expected End (today)`
  - `Actual`
  - `Overall`
- Important rule:
  - `Expected End` is a clock-out estimate
  - `Actual` / hit-miss compares predicted worked hours vs actual worked hours
  - `Overall` remains total-hours based
- Default fallback start time:
  - `8:30 AM`
  - unless the user entered a different `start_time`
- Lunch/break handling:
  - total worked hours should exclude break/lunch
  - clock-out estimate may later include lunch explicitly as a presentation layer if desired
- Note:
  - this is not the same thing as the diagnostics route model

3. Summaries / insights heuristic layer
- Primary purpose:
  - make the app feel alive
  - surface descriptive trends and what stands out
- This family includes:
  - `Smart Summary`
  - `Weekly Movers`
  - `Heaviness (today)`
  - `Heaviness (week)`
  - `Headline Digest`
- This layer is:
  - descriptive / heuristic
  - not “the model”
- It is allowed to mix:
  - office
  - route
  - total
  - volume
  - and later flats / parcels / letters as additional first-class signals
- Intended windows:
  - `Heaviness (today)` uses a normalized comparison to same-weekday average
  - `Heaviness (week)` gives current-week vs prior-week feel
  - `Weekly Movers` can surface office-time movement even though office time is not part of the diagnostics route model

4. Weekly comparison surfaces
- `Week & USPS`
  - practical operational compare
  - “how is this week compared to last week?”
  - `Hours` here means total worked hours
- `Weekly Compare`
  - mixed analytical summary
  - top block stays practical week-vs-last-week
  - `Efficiency (min/vol)` is route-time based
  - `Outliers` here means weekday comparison anomalies
  - not diagnostics model misses
  - `Details` may use baseline-style comparison if clearly labeled

5. Day Compare
- Broad full-day context surface
- Allowed to show together:
  - route time
  - office time
  - total hours
  - parcels
  - letters
  - miles
  - flats / misdelivery when present
- It is not constrained to route-only model logic
- It exists to help the user understand why a flagged day differed

Open follow-up ideas (not immediate audit fixes)
- Add a distinct `Expected Route` or route-model tile near `Expected End`
  - so the user can see route-model expectation without opening diagnostics
- Improve terminology so users can distinguish:
  - route-model miss
  - workday miss
  - weekly anomaly
  at a glance

Recent workflow updates
- Diagnostics default queue now prioritizes:
  - unresolved residuals
  - last 14 days
  - newest first
  - max 10 visible
- Tagged/dismissed route outliers no longer keep prompting `Click to tag`
- Re-tagging now correctly requires reinstating through `Manage dismissed`

Insight layer direction
- Phase 1 uses a top-of-app insight strip behind a settings flag
- The first three cards are stable anchor cards:
  - `Workday forecast`
  - `Route model`
  - `Volume level`
- Card 4 is now the rotating significance slot
- Current card 4 precedence:
  - `New unlock!`
  - `New record`
  - `Action needed`
  - `Strong historical callback`
  - `Office time elevated`
  - `Week running heavy/light`
  - `Day status`
- Historical callback trigger threshold:
  - about `>= 15%`
  - or `>= 0.5h` for time-based comparisons
- Record trigger family now includes:
  - most / least parcels
  - most / least letters
  - heaviest / lightest volume
  - quickest route time
- If the strip proves useful, it may gradually replace some of the noisier small tiles so the cards become the primary narrative display layer and the raw metrics move further under the hood

Milestone follow-ups
- Keep milestone progression slightly mysterious: show progress to next unlock without over-explaining every future reward
- Lifetime parcel ladder is now defined at:
  - `10k` `Parcel Pounder`
  - `20k` `Box Crusher`
  - `30k` `Scanster`
  - `40k` `Route Mule`
  - `50k` `Keeper of the Last Mile`
- Lifetime letters ladder is now defined at:
  - `100k` `Mercury Magic`
  - `200k` `Mail Master`
  - `300k` `Envelope Emperor`
  - `400k` `Keeper of the Post`
  - `500k` `Patron of the Mailstream`
- Card 4 can now temporarily yield to a `New unlock` milestone event
  - click reveals/highlights the unlocked milestone in `Milestone Engine`
- Existing historical badges are now seeded as revealed once so they do not keep surfacing as new
- Next milestone step:
  - decide whether yearly milestones should also participate in the same reveal flow or stay quieter than lifetime parcel ladder unlocks

Professional-demo UX strategy
- Shift emphasis from raw metrics to guided story + drilldown paths
- Preserve the data/model foundation, but move more of it under the hood
- The user-facing layer should become:
  - more selective
  - more clickable
  - more clearly organized by purpose

Primary user journeys
1. Pre-shift / preview
- Goal:
  - “How heavy does today look, and when will I likely be done?”
- Default surfaced items:
  - `Expected End`
  - `Expected Route Time`
  - `Expected Volume` (to add)
  - `Forecast`
- Tone:
  - planning-oriented
  - lighter on diagnostics

2. Post-shift / review
- Goal:
  - “How did the day actually go, and what stands out?”
- Default surfaced items:
  - actual vs expected
  - route residual / action prompt
  - weekly context
  - anomaly / tagging path
  - milestones / historical callbacks
- Tone:
  - explanation-oriented
  - tool-connected

Portal / homepage direction
- Consider a portal-style homepage with fewer, stronger surface areas
- Candidate top-level portal areas:
  - `Today`
  - `Forecast`
  - `This Week`
  - `Route Model`
  - `History`
  - `Milestones`
  - `Tools`
- Each portal/card should expose 1-2 live stats and open a deeper layer on click

Interconnectivity direction
- Every important displayed metric should answer:
  - “What can I click to understand this better?”
- Desired drilldown paths:
  - `Expected Volume` -> same-weekday / day-level volume history
  - `Week running heavy/light` -> `Weekly Compare`
  - `Route residual` -> `Diagnostics`
  - `Parcels (week)` -> day-by-day parcel compare
  - `Last Year Echo` -> historical compare
  - `Forecast` trend note -> relevant supporting tool/view

What likely moves under the hood
- Isolated raw percentage tiles
- Duplicate metric summaries
- Small standalone stats that do not lead anywhere
- Dense detail blocks that repeat what charts already show

What likely stays primary
- Preview cards
- Insight strip
- Weekly Compare
- Route model / action card
- Milestones
- Historical callbacks

Next UX checklist
- [ ] Define homepage information architecture for pre-shift vs post-shift states
- [ ] Define the final portal/card families for the top-level surface
- [ ] Add `Expected Volume` to the preview/planning layer
- [ ] Map click targets for every insight-strip card
- [ ] Map click targets for Weekly Compare, Baseline View, Last Year Echo, and Forecast
- [ ] Decide which existing raw tiles remain primary vs secondary
- [ ] Define which tools should open inline, expand in place, or scroll to section

Portal map - first draft

1. `Today`
- Question:
  - What does today look like, or how did today go?
- Pre-shift surface:
  - `Expected End`
  - `Expected Route Time`
  - `Expected Volume`
- Post-shift surface:
  - actual route/workday outcome
  - route residual status
  - day-shape summary
- Click target:
  - `Day Compare`
- Can absorb:
  - top-row raw tiles over time

2. `Forecast`
- Question:
  - What should I expect today/tomorrow?
- Pre-shift surface:
  - sentence forecast
  - heads-up change note
  - confidence cue if useful
- Post-shift surface:
  - forecast vs actual outcome
- Click target:
  - forecast detail / factor breakdown
- Can absorb:
  - isolated prediction explanation text

3. `This Week`
- Question:
  - How is this week trending?
- Pre-shift surface:
  - week-to-date volume
  - pace vs reference
- Post-shift surface:
  - `Weekly Compare`
  - `Heaviness (week)`
  - `Weekly Movers`
- Click target:
  - `Weekly Compare` / `Baseline View`
- Can absorb:
  - scattered week summary lines

4. `Route Model`
- Question:
  - What did the route model expect, and was it right?
- Pre-shift surface:
  - expected route time
  - route model confidence
- Post-shift surface:
  - actual route time
  - route residual
  - tag-needed status
- Click target:
  - `Diagnostics`
- Can absorb:
  - separate route-model status tiles

5. `History`
- Question:
  - How does this compare to prior periods?
- Pre-shift surface:
  - same-weekday norms
  - relevant year-over-year callback when available
- Post-shift surface:
  - `Last Year Echo`
  - historical compare hooks
- Click target:
  - history compare view / `Day Compare`
- Can absorb:
  - passive historical callouts

6. `Milestones`
- Question:
  - What progress or achievements matter?
- Pre-shift surface:
  - active unlock progress
  - one current progress badge
- Post-shift surface:
  - new unlocks
  - records
  - streaks later
- Click target:
  - `Milestone Engine`
- Can absorb:
  - standalone badge blocks

7. `Tools`
- Question:
  - What deeper analysis tools are available?
- Surface:
  - `Day Compare`
  - `Diagnostics`
  - parser
  - yearly summary
  - sleep/drink
  - future advanced utilities
- Click target:
  - direct tool open
- Recommendation:
  - keep secondary, not a hero portal on the homepage

Portal decisions to make
- [ ] Confirm the six primary homepage portals:
  - `Today`
  - `Forecast`
  - `This Week`
  - `Route Model`
  - `History`
  - `Milestones`
- [ ] Keep `Tools` secondary rather than top-level hero
- [ ] Decide whether homepage is:
  - portal icon grid
  - dashboard card grid
  - hybrid of icon portals + live cards

Next real design decision
- Now that the six portals are locked, decide:

1. Homepage layout
- Candidate directions:
  - card grid
  - hybrid grid
  - tabbed top row plus cards
  - icon portal board

2. What is visible by default under those portals
- Candidate layers:
  - hero row
  - secondary row
  - advanced tools hidden below

3. What each portal opens
- Candidate behaviors:
  - inline expand
  - scroll to section
  - dedicated subpage/panel

Homepage layout decision checklist
- [ ] Choose one homepage layout direction to prototype first:
  - portal-first
  - dashboard-first
  - hybrid
- [ ] Decide whether the homepage should prioritize icons, text cards, or a mixed card system
- [ ] Decide whether the top row should be a hero strip, tab row, or portal row
- [ ] Decide which portals belong in the hero row vs secondary row
- [ ] Decide where advanced tools live by default

Portal open-behavior checklist
- [ ] Decide which portals should scroll to an existing section
- [ ] Decide which portals should preload a tool with context
- [ ] Decide which portals should eventually become dedicated subpages/panels

## Weekly calendar breakdown fix (November 14, 2026)

- Hours, parcels, and letters breakdowns now show actual last-calendar-week daily values. Holiday carry remains in trend metrics and no longer duplicates the prior day in calendar totals.
- Regression covers a Wednesday holiday followed by Thursday with no prior-week parcels: last-week total remains 346, not 436.
- Validation: 69 tests pass; production and prototype bundles rebuilt.
- Production fixes may go to both `main` and `ux-portal-prototype`; prototype changes must never flow into `main`. See `AGENTS.md`.

## Evaluation volume comparison — November 27, 2026

- Default comparison is current vs previous evaluation, now explicit in help text.
- Show last year adds the matching seasonal evaluation for the same route; disabled without worked history.
- Summary stays current vs previous; overlay preserves calendar-week gaps and date tooltips.
- Production fix 4895c21 applied independently to prototype; no prototype changes sent to main.
- Validation: 70 tests pass and bundles rebuilt.
