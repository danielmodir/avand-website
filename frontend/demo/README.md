# /demo/ — app prototype

## Appearance redesign (2026-12-18.5)

Eight palettes use independently chosen light and dark colors, shared by the
workspace, controls, chooser and Android status bar. Desk scrolling stays inside
the active pane. Calendar size responds to its own controls and gestures on
adjacent chrome. `tests/theme-layout-motion-ui.cjs` exercises the actual rendered
app, including opening and closing motion and fixed chrome at both breakpoints.

## Owner form review21–30 (2026-12-18.6)

Date pills distinguish an implicit default from an explicit selection. Sticker
choices live in their anchored popup; customization and add-child controls use
eased entrance motion, disabled for reduced motion. Title focus keeps its
underline. form-review.css owns the scoped overrides; no API/native change.

## Owner review items11–20 (2026-12-18.4)

Finance has two summaries: net approved debt/receivable balance and installments.
Installment cards remain independently visible and reuse the habit donut.
Date controls match regular fields, use the internal calendar and default today.
The existing debt visibility preference controls the combined summary; legacy
receivable preferences remain readable. No API/schema/native changes.

## Owner visual corrections (2026-12-18.3)

Calendar title/grid movement and slower desk paging are measured in browser
tests. Occasion reminders use one unframed form with two delivery buttons;
Save replaces the single plan and legacy extra plans do not schedule duplicates.
Clock text belongs only on the occasion button. Calendar marks are bookmarks.
Canvas/cards/overlays have distinct palette-derived surfaces. No API/native
change. Review scope and evidence: `docs/qa/owner-feedback-2026-12-18.fa.md`.

## Complete owner correction list (2026-12-18.2)

The owner superseded the ten-at-a-time limit with the full correction list.
Finance transaction editing uses `/finance/transactions/update` in both clients
and APIs, an expected snapshot and the sealed pending queue. Linked payment
amounts remain governed by their original payment records. Three independently
hidden Finance capsules retain all source data; completed installments leave
the active list without deleting their payment history. Dates use the app picker.
PDF/Office uploads join images; task files use the private file service and
habit/event attachments use validated owner-scoped JSON (Planning0017).
Group planning is unavailable from the app; stored groups and split history
are preserved. No main-host/API deployment or APK release is included.

## Owner update batch 1 (2026-12-18.1)

Items 1–10 in `docs/updates-2026-12-18.fa.md`: header/calendar motion and
elevation, Settings logout, occasion calendar stars and editable reminders.
`occasion-details.js` owns the reminder dialog; `workspace.js` supplies its
rows, `events.js` saves plans and refreshes the existing schedules. Optional
`delivery` defaults to notification for old records. Clocks appear on the
occasion reminder button and notification body. No new APK/native/schema.

## Transaction menu (2026-12-17.1)

Finance transaction rows use the task hold/context menu with six-second Undo.
`FinanceDesk.removeTransaction` reverses balances and payment projections,
then persists an owner-scoped `transactionDelete` in the sealed retry queue.
Both API clients use POST `/finance/transactions/delete` with `request_id`.
Main-host deployment is paused; the old live API cannot acknowledge this queue
operation until the matching PHP code is deployed. Local demo wallets work.

## Personalization (2026-12-15.12 / Android1.5.1)

Main-host release includes compact-calendar title overflow and profile-menu
navigation fixes. Android1.5.1/code17 embeds the same verified app-file hashes.

Profile is the first animated pane, without calendar or navigation dot; `profileAsDesk:false` restores
the previous overlay. The same widget document is rendered once. W12 (market
carousel, S/M) and W13 (opt-in city weather, S) extend the library to thirteen;
native launcher widgets remain W01–W11. `personalization.js` and its CSS own
record stickers/priorities, per-task/event calendar rings and reversible display
preferences. `live-widgets.js` calls only own-origin public server routes and
never stores location in preferences. Django core0014/planning0016 and PHP JSON
validation support the new fields. See `docs/qa/personalization-2026-12-15.fa.md`
and the API interaction contract. Loopback preview with public-data proxies:
`python deploy/preview-demo.py 8743`. No host/APK release was performed.

Calendar Settings can hide equivalent dates below both the title and day numbers.
Management cards keep two columns, separate gutters and a128px minimum height.

## Google and PWA (2026-12-15.4)

Web/PWA sessions now persist across closes; temporary refresh failures retain the
session and supported browsers serialize rotation across tabs. Google login uses
the existing server redirect flow, with short-lived verifier recovery. The
read-only primary Google Calendar overlay lives in `js/core/google-calendar.js`;
never add it to personal `state.events`, sync documents or backups. `itemsForDate`,
search and event widgets project it separately. `sw.js` prepares the first-install
offline shell; bump its shell version alongside index/include asset versions.
Provider configuration, cron, private data handling and physical-iPhone limits:
`docs/GOOGLE-INTEGRATION.md`. No real Google integration or host release was run.

## Visual quality (2026-12-15.3)

The app's sharing metadata is generic and static; keep noindex and never inject
private record/profile values. refinements.css shares form gutters and preserves
keyboard focus on compound searches. themes.js derives shadow ink from the active
palette. vh/svh/dvh fallbacks preserve dynamic input viewport behavior. Code-only
system monospace is an explicit exception to the Baloo interface font, with no
font download. See `docs/qa/design-quality-2026-12-15.fa.md` and the linked skill.

## UI robustness (2026-12-15.2)

`initInputViewport` in util.js follows focused text fields and visual-viewport
keyboard changes while allowing pinch zoom. Form sizing/reflow lives in
refinements.css. local-store.js flushes initialized offline state on suspension
and keeps its startup preference copy aligned with direct widget edits. Unknown
auth/group/wallet errors map to safe local text. Coverage and remaining device
limits: `docs/qa/usability-2026-12-15.fa.md`; reusable owner requirements live in
`skills/toojibee-ui/references/usability.md`.

## Performance (2026-12-15)

Finance state uses bounded date/ID cursor pages and batched ledger entries on
both APIs. The UI initially renders 100 history rows and offers Load more.
Request deadlines include response parsing; keep existing durable write IDs
after a timeout. Background render requests coalesce and date filtering is
memoized only for the active render pass. Optional `js/core/performance.js` is
loaded separately after statistics consent, included in the OTA manifest, and
never added to the initial bundle. See `docs/qa/performance-2026-12-15.fa.md`.

## Request policy (2026-12-14)

`js/services/request-policy.js` loads before both API clients. It shares pending
requests by owner/session, caches only public calendar references, and defines
transport JSON/empty-date semantics. See `docs/API-INTERACTION-CONTRACT.md` for
route coverage and durable backend operation IDs; do not cache private GETs or
replace backend transactions with a frontend button lock.

## Profile widgets (2026-12-11)

The full widget system inside Profile uses `js/core/dashboard-model.js`,
`dashboard-adapters.js` and `components/dashboard/dashboard.js/.css`. It stores
display preferences only in `settings.prefs.mainDashboard`; source records stay
in their existing modules. Source Settings switches and the dashboard library
share the same eleven-type registry. There is no separate dashboard workspace.
Existing documents/layouts are retained; legacy profile choices migrate once.
See `docs/main-dashboard/README.md` for the
architecture, sync rules, size matrix, data decisions and tests, and
`docs/main-dashboard/REPORT.fa.md` for the Persian handoff and release status.

Plain HTML/CSS/JS, no build step. `index.html` is only a shell: it links
the stylesheets, holds `<div data-include="...">` placeholders and loads
the scripts in order.

```
demo/
  index.html            shell (head, placeholders, script tags)
  manifest.json
  css/                  shared layers, loaded first
    base.css            fonts, theme variables, reset, .device
    layout.css          pager / pages
    shared.css          section titles, empty hints, toast, misc
    forms.css           fields, switches, selects
    buttons.css         generic buttons
  js/
    core/               no UI of their own
      icons.js  dates.js  i18n.js  calendars.js  occasions.js
      state.js  render.js  util.js  events.js  include.js
    services/api.js     client for the Django API (backend/), same Cloud interface
    config.js           apiBase; empty = offline demo without sign-in
    app.js              entry point: start() loads partials, wires listeners, boots
  components/           one folder per UI piece: .html partial / .css / .js
    banner/  toolbar/  workspace/  calendar/  items/  day-sheet/
    popup/  menu/  period/  auth/  groups/ (group planning desk; data in js/core/groups.js)
```

## Rules

- Scripts are classic (non-module) and share one global scope, so order
  in `index.html` matters only for code that runs at load time. Anything
  that touches component markup belongs inside `start()` in `js/app.js`,
  which runs after `loadComponents()` has injected every partial.
- Static markup goes in `components/<name>/<name>.html`; markup rendered
  from state stays in that component's `.js` file.
- Component CSS loads after `css/`, so a component rule wins a tie with a
  generic one.
- `url()` paths in CSS are relative to the CSS file, not to `index.html`.
- Cache busting: every `<link>`/`<script>` in `index.html` carries
  `?v=<version>` and `js/core/include.js` has the same `ASSET_VERSION`
  for the partials. Bump it (one find-and-replace across both files) with
  each change, or phones keep the old files for up to 10 minutes after a
  GitHub Pages deploy.
- Public occasion reminders are opt-in plans in `settings.prefs.occasionReminders`.
  `js/core/occasions.js` gives each calendar rule a stable key and emits
  slots from its current date; `js/core/notify.js` feeds the same slots to
  browser, push and Android schedules. Django stores the plans in the
  existing settings JSON; PHP keeps them in the synced document.
- Events can carry optional `location` and `meetingUrl` text from the
  existing popup. The Django adapter maps them to `location` and
  `meeting_url`; PHP sync keeps the additive event fields as JSON.
- The Habit Tracker pane is rendered in `components/workspace/workspace.js`.
  It reuses `state.habits`, `habitRow()` and the existing detail editor;
  Planning no longer renders habit rows or includes them in its progress card.
  `js/core/habit-goals.js` calculates period goals, streaks and success rates
  from those daily logs in the selected calendar and week-start setting.
- The Finance pane is rendered by `js/core/finance.js` inside the existing
  workspace. `js/core/finance-vault.js` stores only AES-GCM ciphertext in a
  separate per-user key. New web wallets keep a generated unlock secret with the sealed payload and open without a password. Legacy password wallets are retained as per-user archive entries before a fresh password-free wallet opens, while the Android
  bridge uses Keystore. Pending account and transaction writes are sealed
  before sending to `/finance/*` and use idempotency keys on retry. The
  general `local-store.js` and `/sync` document do not contain finance data.
- Finance categories and budgets use the same encrypted queue. Budget periods
  are calculated from expenses, with optional unused rollover; the Android
  bridge offers bank SMS drafts only after opt-in and explicit confirmation.
- The University pane uses `js/core/university.js` and `university-gpa.js`.
  Academic dossiers, terms, course attempts and links are stored separately
  per owner for offline use and synced through `/university/*` when available.
  Class/exam/assignment links point to existing events or tasks.
- Partials are fetched at runtime, so open the demo over HTTP
  (`npx http-server frontend`), not from `file://`.

## Application themes (2026-11-16)

The six replacement palettes and their twelve schemes are centralized in
`js/core/themes.js`, loaded synchronously in the head before first paint.
Theme palette and light/dark/system appearance are independent; settings
previews and accessible component states live in `css/themes.css`. Shared
spacing/radius tokens come from `../assets/css/tokens.css`. No old palette
stylesheet or accent override should be reintroduced. See
`../../docs/theme-system/README.md` for storage migration, contrast and tests.

## Desk refinements (2026-12-04)

Finance keeps account editing/archiving and entry forms in its wallet capsule; archived ledgers are retained. The API account PATCH and occasion countdown preference support must be deployed with the PHP host. Habit reports use recorded completions and shared scheduling helpers. Occasion descriptions load once on first detail view from the local `assets/data/occasion-descriptions.json`; citations are navigation links, never background third-party fetches. See `docs/occasion-description-sources.md` for source limitations.
