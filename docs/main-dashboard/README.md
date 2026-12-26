# Main Dashboard — architecture and source audit

## Current update (2026-12-15.7)

Profile and its existing widget document now occupy the first swipeable desk.
`profileAsDesk:false` restores the former overlay; there is still only one
Profile/widget system. A toolbar avatar press moves quickly to the first desk.
Frame choice is edited as a draft and respects Save/Cancel. Without frames,
quiet source titles have persistent disclosure arrows; source Finance capsules
never receive a second frame. The library now has thirteen types: W12 public
currency/metals (S/M, Finance) and W13 opt-in weather (S, Occasions). The display
schema remains1 and widget `settings.collapsed` is a boolean; coordinates are
never stored in it. Native launcher providers remain W01–W11. The sections below
describe earlier integration stages; this paragraph supersedes their hosting,
frame/header and registry-count statements.

## Current product surface (owner correction, 2026-12-11)

The widget system now lives only under the existing **Profile** details, titled
My desk / میزکار من. There is no separate dashboard workspace, Management
card or chooser entry. `renderProfileDashboard()` embeds the full widget system.
All eleven types, library, per-source switches, layouts, editing and privacy
controls remain available. The old `mainDashboard` JSON key is retained for
backward-compatible sync; it is an internal storage name, not a product surface.
See [current Persian integration note](PROFILE-MERGE.fa.md).

Existing unified documents and device layouts are reused unchanged. If only an
explicit old account-local profile selection exists, supported entries migrate
once (occasions→W01, tasks→W06, habits→W08, finance→W09, period→W11). Explicitly
empty unified selections stay empty. Legacy group/university profile extras
remain available separately. No source records are moved or duplicated.
Legacy `mainDesk:dashboard` and new `mainDesk:profile` both open Profile on startup;
other default desks retain their behavior. The grid adapts to the profile panel's
actual content width while preserving separate device layout preferences.

The independent-workspace discussion below records the original implementation;
this section supersedes it for the hosting surface and navigation.

Audit completed: 2026-12-11. This implements the approved Main Dashboard/widget brief.
See [Persian implementation report](REPORT.fa.md) for user instructions, widget
coverage, validation and release status. Existing profile summaries are retained.

## Launcher-style editor (2026-12-14)

Normal Profile widgets have no extra frame/header; source capsules remain. Edit mode shows temporary titles, frames and quiet edge targets. Hold anywhere on a widget to lift it, drag to reorder, or resize at an edge to supported S/M/L sizes. The fixed Save capsule becomes a muted Delete target during movement. Edge autoscroll stops on release, cancellation, navigation or owner change. Removing a widget changes display preferences only and offers Undo. Space lifts/drops, arrows move, Shift+arrows resize, Delete removes and Escape cancels. Source content is inert only during editing, so ordinary scrolling remains available. W10 has eye actions; W11 has no in-app per-widget hide action, while discreet/app lock and native launcher privacy remain enforced.

## Follow-up corrections (2026-12-14.5)

Removal densely packs the remaining explicit device layouts in visible order; inherited empty overrides stay empty and Undo restores the prior document. The display widget flies into the bottom Delete target. Save/Delete uses the horizontal dimensions of the toolbar (also when the desktop toolbar is vertical). W01–W08 now support S/M/L; W09 S/M; W10–W11 M/L. The PHP and Django display validators accept the same size matrix. S renders list text and Habit summaries within a single column. No source records are removed or resized.

## Existing architecture and integration

| Area | Existing source | Integration |
|---|---|---|
| Frontend | `frontend/demo/index.html`, classic scripts and HTML partials | New `components/dashboard/dashboard.js/.css`; no package, SDK or build dependency |
| PHP backend | `backend-php/lib/sync.php`, versioned account JSON | Additive bounded `dashboard-preferences.php` validation; existing GET/PUT `/sync` |
| Django backend | `backend/apps/core/models.py`, `serializers.py` | Existing JSON preferences and versioned settings endpoint; no migration |
| State | `js/core/state.js`, `util.js`, `render.js` | Only display preferences in `state.settings.prefs.mainDashboard` |
| Workspace navigation | `components/workspace/workspace.js`, `deskKeys()` | Separate `mainDashboardDesktop`, existing pager/chooser, optional enable switch |
| Default workspace | Existing `mainDesk` preference (backend supported it; current UI lacked selection) | Restore selector; `dashboard` maps to the new desk; existing desk values retained |
| Local/offline | `local-store.js`, `toojibee-prefs`, PHP owner cache | Existing offline save; separate owner-scoped pending display preferences for authenticated offline edits |
| Preference sync | `js/services/api.js`, `api-php.js` | Object mappings, durable retries, base-aware merge on version conflict |
| APIs | Django settings; PHP `/sync` | Same contracts; additive preference fields only |
| Themes | `js/core/themes.js`, shared design tokens | All six palettes × light/dark; semantic colors and existing cycle colors |
| Translation | `js/core/i18n.js` | Central fa/en strings; scoped RTL/LTR; existing digit/calendar helpers |
| Calendar/date logic | `dates.js`, `calendars.js`, `occasions.js`, habit period bounds | Reuse existing recurrence, timezone/day refresh, official Hijri dates and chosen calendar |
| Android | `android/`, WebView and OTA `WebFiles.kt` | Same frontend, no native bridge or APK change; device validation still required |
| Existing native widgets | `Widgets.kt`, `js/core/android.js` | Remain separate and unchanged; this dashboard is an in-app desk |
| GitHub Pages | `.github/workflows/pages.yml` publishes `frontend/` | Review branch + `[pages-preview]`; static config leaves API disabled |

## Files and responsibilities

- `js/core/dashboard-model.js`: immutable display document, type registry,
  sanitization, collision packing, size restrictions and device overrides.
- `js/core/dashboard-adapters.js`: read-only projections for W01–W11; existing
  source details navigation, live access checks; never stores source records.
- `components/dashboard/dashboard.js`: inline onboarding/library/settings,
  draft save/cancel/reset, pointer handles, keyboard buttons and privacy UI.
- `components/dashboard/dashboard.css`: semantic theme styles and responsive grid.
- `js/core/profile-dashboard.js`: retains existing profile summaries; source
  Settings switches use the new registry for supported types, legacy groups use
  the existing profile system.
- `js/core/occasion-details.js`: additive star/unstar action and true timestamps.
- `js/core/finance.js`: read-only owner-gated `dashboardSnapshot` and
  `dashboardAccounts`; never fetches or unlocks in these functions.

## Stored display document

`mainDashboard` contains exactly `schemaVersion:1`, `onboardingCompleted`,
`widgets:[{id,type,settings}]`, `layouts:{shared,mobile,tablet,desktop}` and
`updatedAt`. Layout rows contain `{id,x,y,w,h}`. Presence in `widgets` means active;
source-desk disablement leaves the widget configuration intact and shows an
unavailable state. Types are unique and IDs are stable (`W01` … `W11` by default).

Only `period`, `range`, `accountId`, `hidden` and `details` may be widget settings.
Financial amounts, titles of private source records, cycle dates and record
payloads cannot enter this document. Backend validation rejects extra keys.
Account metadata is read in memory only for the explicit account selector.

S=1×1, M=2×1, L=2×2. Shared/desktop use six logical columns, tablet four,
mobile two. Mobile is below 600px, tablet below 960px. The shared editor uses the
current device width; a device override materializes only when that device is
edited. Empty override arrays inherit shared. Normal rendering never writes
adapted coordinates. Remove cleans all four layouts; adding preserves existing
positions. Collision repair uses bounded first-free packing. Visual and keyboard
reading order follows grid rows and logical columns.

Editing is a draft with immediate owner-scoped draft persistence. Save commits
to the existing settings path; Cancel discards the draft, never source records.
Reset requires a native confirmation. Layout migration has one normalization
entry point; future schema changes must extend that entry point and both server
validators before changing the schema version.

## Sync and conflict rules

- Existing authenticated owner identity scopes pending caches and queued writes.
- Pending display keys survive sign-out for the same account, never another one.
- Three-way merge compares the loaded base, local changes and server document.
  Independent device layouts and widget additions survive. A removal relative to
  the base wins over an unchanged or concurrently edited old widget.
- Concurrent changes to the same widget/layout field favor the local change;
  this is the documented deterministic tie rule, not a CRDT.
- PHP settings-only sync first reads the latest source document so a stale
  dashboard edit cannot resurrect a server-deleted task/habit/event. Existing
  source-edit conflict semantics remain in place.
- Django authenticated cold boot still requires its existing account API reads.
  Pending dashboard edits persist offline and retry when connectivity returns.
- Star data is separate source preference `occasionStars`, not a widget copy:
  `{ruleKey:{title,starredAt}}`. Legacy title strings retain no fabricated date.

## Data decisions

- Important occasions: source order of enabled calendar rules, capped at two.
  Source has no importance ranking; no fabricated score or manual pin was added.
- Countdown/star next-occurrence lookup scans at most 400 days. Source calendar
  caches are reused. Unknown/future-unverified occurrences may be absent.
- Stars sort by true timestamp descending; legacy entries use stable rule-key
  order after timestamped entries. They never get fake historical timestamps.
- Event ranges: today, tomorrow, next 7/30 days, or upcoming (bounded 400 days),
  using existing recurrence, desk visibility and live group membership.
- Task previews use source timeline/pin/completion ordering, at most three.
  Reports count each recurring occurrence once and a non-recurring multi-day
  task once; subtasks are not counted as separate parent obligations.
- Habit previews use actual counter/minute values. Reports compute each valid
  native day/week/month goal once, normalize its progress to 0–100%, then average
  goals equally. Partial tracker progress contributes a fraction of a successful
  day; unlike units are never added together. Future/no-obligation goals are
  excluded. Existing source success/streak definitions are unchanged.
- Balance uses authoritative spendable account balances, excluding savings from
  the aggregate; an explicitly selected savings account may be shown separately.
  Archived accounts are excluded. Transfers are already represented by source
  balances. Unknown balance is an error, not zero.
- Debt/receivable use authoritative positive `remaining_toman`, separately;
  settled, disputed, pending/rejected/cancelled obligations are excluded. No
  unconfirmed peer activity is added to the owner's ledger.
- Cycle uses only the person's own authorized source cycle and existing length,
  phase and segments; no fixed 28-day assumption, no shared-cycle duplication.
  Incomplete setup is empty; discreet/unavailable access is protected.
- Sensitive widgets are never suggested by onboarding and begin visually
  hidden. Widget reveal cannot override the wallet's global mask or lock.

## Tests and operational boundaries

Node suites: `node --test --test-isolation=none tests/*.test.js`.
Browser: `node tests/dashboard-ui.cjs` and
`node tests/dashboard-interactions.cjs`, with local static `frontend/` on :8765.
Published static demo: `node tests/dashboard-live.cjs`; evidence is saved in
`live-verification.json` (8 viewport/language/appearance combinations, HTTP 200,
no JS errors or external runtime requests). Implementation commit: `d611f1b`.
Existing installed Playwright is a test-only tool, not a frontend dependency.
`PLAYWRIGHT_MODULE` can override its local path.
Django: `python manage.py test apps --settings=config.settings.test`.
PHP harness: `php backend-php/tests/dashboard-preferences.php` (requires PHP).

No marketing claims or native home-screen widgets were changed. The deployed
PHP host and native APK/OTA are separate releases. Static Pages cannot prove
real multi-device production sync or native Android behavior.

## Four-edge editor and preview shelf (2026-12-14.7)

New circular W06/W08/W11 widgets use S (1×1); other types use M (2×1). Explicit saved placements retain their size. W11 now supports S/M/L on client and both preference validators. Small Habit widgets show only the live accessible donut. Edit cells are square relative to the actual profile column width. Left/right edges change width or height by gesture axis; top/bottom edges change height, including inward shrink from either side. The frame has no decorative grip bars. The fixed borderless Save dock retains its original six-second Undo deadline across renders and draws a depleting circle. The anchored dark translucent + shelf has search and horizontally scrolling live, inert, privacy-filtered widget previews with names; no preview IDs are duplicated.
