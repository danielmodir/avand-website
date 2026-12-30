# Toojibee — change log and code map

Read this file first instead of re-reading the whole codebase. Every change
request adds one entry at the top of the log below (newest first) and, if it
adds a new file or layer, updates the map.

## Where each request has to land

A request names what it is for; decide which surfaces it touches:

| Surface | Lives in | Notes |
|---|---|---|
| Marketing site | frontend/index.html, frontend/fa/, frontend/en/, frontend/assets/ | MVP claims only (CLAUDE.md "Product claims"); zero external requests |
| Web app | frontend/demo/ | components/<name>/ (html+css+js), js/core/, js/services/ |
| Android app | android/ | WebView of frontend/demo + Kotlin in app/src/main/java/ir/toojibee/app/; gets demo files over the air (demo/app-files.json), so most app changes are web-app changes |
| Live API (PHP) | backend-php/ → public_html/api/ | lib/*.php per module; schema migrations in lib/bootstrap.php (`if ($v < N)`) |
| PHP admin panel | backend-php/panel/panel.html | PHP serves the Persian panel through panel.php; the interface uses the site's shared design tokens and existing admin API |
| Django API | backend/apps/<module>/ | not deployed; kept in step with PHP (models, migrations, serializers, tests) |
| API clients | frontend/demo/js/services/api-php.js (live), api.js (Django) | both need the same mapping |
| Next-version management | docs/next-version/ | audit, 113-row master checklist, implementation plan, decisions, test report and API/data inventory; phased development approved by owner |
| Content production | output/toojibee-content-1.5.7.zip | Persian screenshots, catalog, gallery and training/video brief for the published site, web app and Android release |

Checklist per feature: UI (fa + en strings in js/core/i18n.js, both themes,
360/1280 px) → PHP endpoint + migration → Django model + migration + test →
both API clients → offline behavior (no apiBase) → Android if it needs native
code → bump demo asset version (`?v=` in frontend/demo/index.html) → commit,
push to a review branch. Deployment is a separate step requiring the owner's
explicit instruction after review (owner, 2026-11-15). Do not push to master
during review: pages.yml automatically publishes GitHub Pages on that branch.
Packaging, when authorized: deploy/build-site-zip.ps1; Android: deploy/build-android.ps1.

## Admin overview referral totals

- Show all questionnaire referral choices, including zero totals and unanswered accounts, on the PHP admin overview. Count current accounts under the existing statistics permission, using aggregate counts.

## Registration referral and centered lighting — assets 2026-12-21.40

- Show the self-reported registration referral in the admin user list and detail. PHP uses the personal-data permission, Django uses the user-settings view permission, and both reuse the existing questionnaire answer.
- Center the shared raised-surface lighting above the UI. Match the two side borders, soften the top highlight, and cast shallower shadows straight down on cards, panels and controls.
- Published the web app, Android file update and PHP admin files to `toojibee.ir` through cPanel. Verified the live shell and health endpoint, all 51 manifest hashes, and the unchanged signed 1.5.8 APK. Compared the manifest bundled in that APK against the live manifest and verified all four changed files at the URLs the installed updater uses. No runtime check on a phone was performed.

## Settings and registration flow — assets 2026-12-21.39

- Group Settings into app preferences, account and data, tools and connections, and support. Give Appearance and Notifications their own pages.
- Start the questionnaire when a signed-in account is ready. Derive unanswered questions from account fields and preferences, retain partial answers on skip, and offer the remaining questions at the next sign-in. Start the introductory tour immediately after the questionnaire when it has not already been seen.

## Item details status toggles — assets 2026-12-21.38

- Replace status labels with accessible check and cross buttons styled like the onboarding choices. Local personal items can clear a selected status by pressing it again.

## Item details border weight — assets 2026-12-21.37

- Make the bottom edge of task and habit detail panels and metadata pills thicker than the top edge.

## Task and habit details — assets 2026-12-21.36

- Center the title, put Close on the right and authorized Delete on the left, and replace the share row with a link icon. Group date, repeat, and reminder into compact pills.
- Show subtasks and habit steps with live completion rings and the existing completion controls. Habit step ticks use the date shown in the details panel.

## Rounded calendar overlap — assets 2026-12-21.35

- Let mobile desk content scroll behind the pinned calendar through its outer gutters and rounded corners. Keep the opaque surface on the capsule itself and retain the desk's initial spacing and drag scroll boundary.

## Priority accents and quieter frames — assets 2026-12-21.34

- Replace task and habit priority tints with one thin line along the bottom of the card, including expanded checklists. Soften frame edges, use the bottom toolbar treatment on its menu choices, and keep widget frames flat.

## Mobile workspace scroll — assets 2026-12-21.33

- Keep only the calendar capsule pinned on mobile. Let the active workspace's title, share action, and navigation dots scroll away with its content. Preserve each workspace's scroll position when switching and keep keyboard access to the header.

## App surface depth — assets 2026-12-21.32

- Derive directional edges, subtle inset highlights and three shadow levels from the active light or dark palette. Apply them to calendar frames, workspace cards, form controls and dialogs, preserving the calendar title gap, selection borders and frameless dashboard widget wrappers.

## PHP admin notice filter layout — 2026-12-29.3

- Organize notice recipient filters into quick choices, common fields, and expandable sections for registration and presence, account details, and AI connection. Applied filters can be removed individually or cleared together. The recipient count appears above the filters.
- Add combinable presets for online users, recent real activity, the last seven registration days, Android, and unverified email. Validate date and age ranges before preview or send. The existing active-account delivery scope and personal-data permissions apply to all selections.

## PHP admin notice audience and account sorting — 2026-12-29.2

- Choose notice recipient filters in the Send Message form. Count eligible active accounts using the same scope as delivery and check the audience again before confirmation. Account details can still open a draft addressed to one user.
- Sort the filtered account list on the PHP server by signup date, last presence, or username, in either direction. Keep the sort across result pages and place missing presence dates and usernames last.
- Changes are limited to the PHP admin panel and its existing users and notices endpoints. No schema or public app asset version change.
- Published the panel redesign, recipient filters and account sorting from `f86d117` to `toojibee.ir` through cPanel. The three previous files are backed up outside the web root. The live PHP files match the release, the health endpoint returned OK, and the protected panel loaded the updated template. Signed-in production checks are pending admin authentication.

## PHP admin panel redesign — 2026-12-29

- Group the eleven admin sections in a desktop sidebar and a collapsible mobile menu. Surface account activity and permission-filtered shortcuts in the overview, and refresh the sign-in, invitation, and setup screens.
- Use the shared Toojibee light and dark themes with a panel-specific theme preference. Checked all sections and access screens at 360 and 1280 px in both themes, using local sample data and the production content security policy.

## First account setup after signup — app assets 2026-12-21.31

- Read questionnaire and tutorial completion from the signed-in account. Keep those flags and answers out of generic device preferences and the offline preferences imported into a new account. Existing server completions remain valid.
- Finish signed-in boot with the auth dialog closed so a new account can show the questions and then the tutorial. Regression coverage exercises email confirmation and the Google return on the PHP client, including offline data import and repeat visits.
- Release through the primary site's Android web-file manifest and web/PWA assets. The installed Android 1.5.8 package receives this change without a new APK.
- Published the four-file OTA package to `toojibee.ir`. Verified the public web shell, service worker, Android manifest, bundle hash, and existing signed APK.

## Android 1.5.8 / version code 24 and primary site package

- Build the signed APK with web assets 2026-12-21.30 and update both language download pages. APK SHA-256 is `e1f448f1c669a1b37c655091b07e5b0aa0cead6ddd41efd52d6e30b1d972ef24`.
- Package the web app, OTA manifest, download links, APK and PHP runtime changes for the primary site. The release package excludes configuration, databases and existing user uploads.
- Published to `toojibee.ir` through cPanel. Verified both public download pages, the downloaded APK against the signed build, the public web shell and OTA bundle hashes, and the PHP health endpoint.

## Notice delivery, automatic shell checks and item editing — app assets 2026-12-21.30

- Admin notices choose popup on opening, Messages inbox and Web Push independently. PHP schema 47 and Django notifications migration 0004 preserve legacy popup/inbox delivery. Direct links from a notification read only that recipient's message, including messages sent without an inbox entry.
- Web/PWA checks for a new shell in the background without reloading open forms. Android keeps the primary site's existing manifest-based update flow. Its idle refresh also checks open editors and dialogs in the next native build.
- During personal task and habit reordering, neighboring rows move aside inside the category. Task and habit forms put category and priority side by side, and recurrence uses a single-choice group. Item date ranges support typing an end date inline after picking the start in the calendar. The main calendar keeps drag selection.
- Verification covers Chromium at 360/1280 px, 290 Node tests, the Django notification suite, and the PHP delivery and push-queue handlers on a local SQLite database. Android Kotlin compiled. Transport to a subscribed production browser and installation on an Android device require release testing.

## GitHub Pages demo release — app assets 2026-12-21.29

- Use the Pages preview workflow to publish the reviewed task and habit UI from `98c9447`. This workflow uploads `frontend/`.

## Task and habit menus, category actions and dragging — app assets 2026-12-21.29

- Task and habit form dropdowns span the form, with compact options and a transparent save area. New category names are entered inside the dropdown and saved with the item.
- Custom categories offer cancel, remove the category while keeping its items, or remove the category with its items. The operation applies to private items on all dates.
- Hold a task or habit row to lift and drag it without a separate handle. The workspace scrolls during a drag only near the edge. Tasks are slightly shorter, and selection and focus feedback use the component's existing edge.

## Solar Linear app icons — app assets 2026-12-21.28

- The web app uses local Solar Linear SVGs from the shared registry in `frontend/demo/js/core/icons.js`. Static partials use the same registry through `include.js`. Android receives the interface icons through its existing web asset update path. The native home-screen widgets also use Solar Linear for arrows, check, close, add, and star when built into an APK.
- The matching Solar Bold SVG bodies are saved in `docs/solar-bold-icons.json` for future use. The app lists 480 Design and the CC BY 4.0 license in About.

## Habit calendar progress arcs — app assets 2026-12-21.27

- Habit date cells draw only the completed portion of the progress ring, with a slightly thinner stroke. Dates with no completions have no visible ring.

## Admin analytics and account activity — PHP schema 46

- The PHP admin has an account-activity dashboard with daily charts, coverage and definitions for each metric. Anonymous opt-in counts and their CSV export remain aggregate and separate.
- The user list and detail card distinguish account status, online presence and observed changes. A real-active account has an accepted task, habit or event change within 30 UTC calendar days. Counts before coverage are not inferred from sign-ins or saved documents.
- Schema 46 adds per-account daily counts for first-party personal and shared planning writes, with 90 days of retention, deletion with the account and no record text, finance, cycle or anonymous-event data. Account-level breakdowns require both user and statistics permissions. Android and the public frontend do not require new assets.

## Calendar range styling and habit-ring contrast — app assets 2026-12-21.25

- The main calendar and item date pickers share solid endpoint circles and softer circles for the days between. The main calendar previews the same styling while a range is dragged.
- The daily habit completion rings use a thicker stroke and a more visible track.

## Compact form menus, calendar gestures and rate slides — app assets 2026-12-21.24

- Task and habit menus use compact themed pills with opening and closing motion. The existing native values still drive form changes.
- The main calendar has no range-control row. Hold on a day and drag to select a range, or tap a day to return to a single date.
- Exchange-rate slides follow the swipe direction while their navigation dots stay in place. Reduced-motion mode switches rates without a slide.

## Calendar indicators by workspace — app assets 2026-12-21.23

- The calendar shows task rings and selected task ranges in Planning, birthday and bookmark icons in Occasions, and daily completion rings in Habits. The habit ring measures completed habits against scheduled habits for the day.
- Cycle colors appear only in the cycle workspace. The previous all-workspaces choice behaves like the cycle-only choice. The hidden and discreet options remain effective.

## Calendar drag ranges and category menus — app assets 2026-12-21.22

- The main calendar selects workspace date ranges by dragging between day cells. Manual date entry stays available in item forms.
- Personal task and habit forms have a category menu with a new-category action at the bottom. Creating a category selects it immediately while keeping the form open.

## Registration, workspace organization and dashboard widgets — app assets 2026-12-21.21

- Gate the tutorial until the signed-in profile questionnaire is completed or skipped. Open the questionnaire after account activation and postpone welcome overlays until the guide is done.
- A new unscheduled personal one-off task stays on the current day until marked done or skipped and then appears on its resolution date. Existing scheduled tasks retain their dates. Django planning migration 0018 adds the carry-over flag and uses the occurrence log for the resolution date.
- The date picker accepts manual dates in the active calendar, including Persian and Arabic digits. A range selected on the main calendar shows daily task, event, habit and occasion sections in their desks and filters dated finance ledger entries. Ranges page every 14 days.
- Create personal categories in the task and habit desks. Saved ordering comes from each item's sort order. Long-press drag reorders or offers a confirmation before category reassignment. Shared rows stay outside the personal drop targets.
- The dashboard editor shows faint dotted grid lines. Tasks and habits use their workspace checkboxes in fixed tiles from two to four rows and columns. Habit reports progress from a ring to a short summary to the weekly view as width increases. The exchange-rate tile rotates through quotes with symbols, swipe gestures and page dots.

## Shared schedules, bounded repeats, and account purge — app assets 2026-12-21.20

- Friend and group threads display dated and undated records together, prioritize today's work and upcoming deadlines, and show selected dates. Direct shared habits use the normal habit card and support daily completion from their details.
- Task, event and habit repeats respect the selected date range. The app calendar and reminders use the same occurrence bounds as the PHP and Django planning integrations.
- Account deletion clears local private caches, group contributions, and linked shared debts. Django removes identifying auth records, queued mail, and completed purge records. Posted transactions in another account stay with that account.
- Web app and backend changes only. Android can receive the web assets through its existing update mechanism after a release.

## Content production — published website and Android 1.5.7

- Assemble a Persian screenshot archive with both themes for the production website and web app, a test-account dataset, and a Persian guide and index for tutorials and video scripts.
- Verify and install the signed Android 1.5.7 APK (code 23). Capture its startup screen. The Android emulator left the loading layer over the app and rendered the placed launcher widget blank. Native reminder, alarm, sharing, offline and signed-in captures remain incomplete.
- This is a local content package. There is no app, site, API, database or release version change.

## Latest change — Android 1.5.7 / version code 23

- Bundle app assets 2026-12-21.19 in the signed APK and update both download pages. SHA-256 54cca51522a56023ffd8bfe07e0721dacb74a3509283984d8395e85de3685a14.

## Previous change — Shared item visibility and dashboard Back / assets 2026-12-21.19

- Add a per-item workspace visibility toggle for direct friend items and group items the viewer cannot delete. Keep hidden items accessible in their friend or group screen for restoring. Visibility belongs to the current account on the current device and does not change shared data.
- Register dashboard editing and the widget library in the app's Back stack, including the reset confirmation. Back cancels editing like the close button and leaves the session open. Android uses the same WebView history.

## Previous change — Setup order, spotlight guide and app analytics / assets 2026-12-21.18

- Ask for gender, birth date, referral source and desired features in that order. Keep the four full-screen steps and optional answers.
- Use one three-step spotlight guide for workspace controls and search. Reuse the saved completion flag and keep replay available in Settings.
- Expand the existing first-party PHP analytics in `backend-php/lib/stats.php` with anonymous opt-in counts for onboarding and feature use. Store daily UTC totals in the private data directory for a 90-day reporting window. The admin panel offers 7-, 30- and 90-day reports and CSV export under `stats.view`. No schema or Android-native change.

## Previous change — Full-screen setup questionnaire / assets 2026-12-21.17

- Give the first-entry questionnaire the full viewport. Animate the questions, choices and progress between steps, with right-to-left motion for Persian and support for reduced motion.

## Previous change — Installment details / assets 2026-12-21.16

- Open installment details from active, monthly and archived plans. Show due dates, actual recorded payment dates, the balance and the plan actions in one panel. Removing a plan stops future payments and reminders while preserving posted transactions, with Undo available.

## Previous change — Setup referral choices / assets 2026-12-21.15

- Show a prompt on the referral button until a source is chosen. The menu lists only referral sources, and the step can still be left blank.

## Previous change — Birth date and setup buttons / assets 2026-12-21.14

- Ask for birth date through the in-app calendar and save it to Profile. Gender uses two single-select buttons. Desk choices use the same style and allow multiple selections.

## Previous change — Themed setup choices / assets 2026-12-21.13

- Use the app's dropdown inside the setup dialog, with a neutral border and an underlined keyboard focus indicator. Place Next first in the reading direction and Skip at the opposite end.

## Previous change — One question per setup step / assets 2026-12-21.12

- Split the optional first-entry questionnaire into four screens. Back preserves entered answers, age validation runs on its own screen, and the final button saves the answers together.

## Previous change — Android 1.5.6 / version code 22

- Build the signed APK with app assets 2026-12-21.11 and update the bilingual download links. SHA-256 366cb4d6b231887833115f2594e86bba5b0ac1465f8fd9eb9cc27f04c4f427c0.

## Previous change — Bounded widget previews and first-entry questions / assets 2026-12-21.11

- Unframed widgets show their own names. Fixed grid tiles render compact content with no nested scrolling, and longer lists or finance details open their source desk. Habit and task reports keep their progress rings in compact tiles.
- A skippable first-entry form stores discovery source, reported age, gender and desk choices on the account or locally offline. Age is shown in Profile, gender follows the existing profile rule, and selected desks are enabled without changing source records. Data uses existing private profile and preferences APIs. Existing opt-in analytics is unchanged.

## Previous change — Android 1.5.5 / version code 21 / assets 2026-12-21.10

- WebFiles checks the manifest on every foreground entry with ETag and a single in-flight download. MainActivity applies ready files on idle entry or download completion, deferring during link returns and user interaction. No hourly check or ten-minute resume gate.
- Signed direct download at /download/toojibee-1.5.5.apk bundles the Google return fix for immediate use. Existing installations need this APK for the new native check schedule.

## Previous change — Android Google return / assets 2026-12-21.10

- Handle a Google App Link delivered as a fragment change to a running WebView. Exchange the code once and reload the authenticated session. Unlock the Google button on browser cancellation. Cold starts still use the standard boot flow.
- Release only the login fix over the deployed .8 app. Align text asset line endings with Android manifest hashes.

## Previous change — Contextual tutorials and bilingual landing page / assets 2026-12-21.9

- Replace first-run tutorials with a short introduction and independent guides for desks, forms and supporting sections. Each versioned guide appears once per account or guest device. Settings → Tutorials replays any guide. These guides do not change enabled features or touch user records.
- Rebuild the Persian and English landing pages with app screenshots from fictional local demo data, reduced-motion support, product explanations, team contact, and separate web and Android calls to action. All landing assets are local.

## Previous change — Optional Google email hint / assets 2026-12-21.8

- Use the email entered in the active sign-in or registration form to suggest a Google session. A one-minute cookie scoped to the start endpoint and keyed by the challenge keeps email out of the local request URL. Blank fields and usernames retain normal selection. Only verified Google claims determine the account.
- Main host patch targets the deployed .6 bundle plus this change. Unrelated review changes are excluded.

## Previous change — Installment actions, group roles and widget dimensions / assets 2026-12-21.7

- The widget editor emphasizes the drag hint and snaps to the requested dimensions on a four-column grid. Old layouts normalize to each widget's allowed dimensions, including when a widget has no content.
- Task and habit details expose completion and removal. An unpaid installment plan can be rescheduled, any visible plan can be renamed, and a fully paid plan can be removed from the archive with Undo. Removing a plan preserves its ledger payments. Deployment needs PHP schema 45 or the Django finance migration 0012.
- Owners assign admins, editors who manage their own items, and readers who can tick items. New group splits create both sides of each share at once. Existing pending shares keep their original decision flow.

## Previous change — Google sign-in round trips

- Allow Google to reuse a signed-in account when eligible instead of forcing the chooser on each login. PHP and Django retain the existing scopes, consent, PKCE, state and nonce checks. PHP-only host patch, no schema or asset change.

## Previous change — Compact widget library controls and Pages release

- Prepare the reviewed four-column frontend from `6b4d02a` with smaller widget-library controls from `7a277c9`. Reduce the visible button to 40 px and keep its 48 px hit area.
- The Pages workflow can select an ancestor commit when dispatched from the approved release branch. The frontend and PHP releases remain separate.

## Previous change — Google account linking and login progress / assets 2026-12-21.6

- PHP and Django link an existing verified email only for verified Gmail or hosted Google identities without a conflicting Google subject. Keep the original account and password. Other existing addresses still require password sign-in.
- PHP reuses public signing certificates in the private data directory up to the provider lifetime or one hour, refreshing on unknown signing keys. No user tokens are cached. Test with backend-php/tests/google-login.php and GoogleRedirectFlowTests.
- Login and signup show an accessible circular progress indicator on the selected action, including Google. Reduced motion keeps a static ring. No schema change.

## Previous change — Four-column widgets and monthly installments / assets 2026-12-21.5

- Use four grid columns on every display with square unit cells. Wallet and net balance span one row by four columns, while new cycle widgets start at two by two. Keep supported saved sizes and clamp legacy positions to the new grid without dropping widgets.
- Keep each widget’s grid footprint when its data is empty. Center summary widgets within their cells and use compact text styles for narrow cards. Validate full-width placements in both backend preferences APIs.
- List unpaid installments due in the selected calendar month, and show a home icon on workspace navigation while keeping the navigation hidden on Profile.
- Publish the PHP layout validator before the corresponding frontend bundle so the live API accepts the new widths on the first widget save.

## Previous change — Stable scrolling, startup skeleton and widget editor / assets 2026-12-21.4

- Compare render templates instead of rebuilding pages after gesture and style changes. Update changed workspace panes independently where the shell is unchanged, and restore vertical scroll and the widget shelf’s horizontal scroll on content updates.
- Show a localized, reduced-motion-aware page skeleton from the first paint. Reuse mounted content when calendar overlays, sheets, and group pages have no logical change.
- Enlarge the profile avatar, move the edit control to the name and place theme and settings actions on the right. Make editor controls unframed and leave space above widget cards for the frame option.
- Give each library entry a lightweight WebP preview and a circular plus/remove toggle. Include the previews in the Android offline files manifest.

## Previous change — Habit checklist corners / assets 2026-12-21.3

- Keep the standard habit card corner radius with a closed or expanded subhabit checklist. Preserve the connected surface and the existing reveal animation.

## Previous change — Android 1.5.4 / version code 20 / assets 2026-12-21.2

- Package the reviewed workspace and alarm changes in a release APK signed with the existing Android certificate. Update both download pages and retain the prior APK.
- Ship the changed web files and Android update manifest in a frontend-only package for the primary site.

## Previous change — Shared items, occasions, installments and alarms / assets 2026-12-21.2

- Remove the main dashboard dot. Reopen the occasions desk when enabled and keep the bundled occasions usable if Hijri month-start data is unavailable. Use a round, icon-only bookmark button.
- Use the task checklist reveal and connected capsule styling for subhabits. Give shared tasks, habits and events independent collapsible workspace sections with source names. Friend and group menus store a per-account, per-device visibility preference without modifying shared records.
- Give the installment capsule the same dimensions and amount style as net balance, without a chevron. Show two cards at a time in a horizontal strip when there are more and center the larger reminder glyph.
- End native alarm playback when its notification is dismissed, open the active alarm controls when the app returns to the foreground, and dismiss from the app's foreground with a volume key. After two minutes without action, snooze once for the existing ten-minute interval. Apply the same automatic snooze rule to the foreground web alarm.

## Previous change — Google sign-in startup / assets 2026-12-21.1

- Start the one-time exchange alongside component loading. Guests prefetch provider availability once and reuse positive results for one minute. Failed or disabled checks retry on reopening the dialog. No credentials or session checks are cached by this change.

## Previous change — Android 1.5.3 / version code 19 / assets 2026-12-20.11

- Remove automatic bank SMS capture, the `RECEIVE_SMS` permission, the broadcast receiver and the native bridge. Confirmed finance records and manual entry retain their existing paths.
- Use the existing release signing certificate and include the smaller themed launcher icon with the current web build. Update both download pages and keep prior APK URLs available.
- Add a home icon for the main dashboard in desktop navigation, a divider below the profile identity and a cycle legend dot that uses the same red as the chart.

## Previous change — Google signup button / assets 2026-12-20.10

- Give the signup view its own localized Google signup button. Show its availability from the backend and refresh that status when the authentication dialog reopens.

## Previous change — GitHub Pages release / assets 2026-12-20.8

- Trigger the GitHub Pages workflow on the reviewed release branch for the frontend from commit `ee287e4`.

## Previous change — workspace gestures, launcher icons and social controls / assets 2026-12-20.8

- Fix workspace calendar pulls and native text selection on app controls. Ship smaller mask-safe PWA art and adaptive Android launcher resources for light/dark and supported system tinting.
- Resize widgets from the grabbed edge, keep the current scroll position across edits, and reuse the toolbar position for the save action. Confirm restores and animate the bin lid on drop.
- Keep friend and group work and balances in their pages and pause messaging UI. Remove the dedicated group workspace and use the standard finance dialog treatment for direct and group splits.
- Use a circular installment reminder control with delivery-specific motion. Apply the same bell and clock motion to reminder buttons and preserve reduced-motion support.

## Previous change — wider authentication buttons / assets 2026-12-20.7

- Size the Sign in and Create account buttons to one third of the form width, with a minimum width for the English label.

## Previous change — password visibility control / assets 2026-12-20.5

- Center the password visibility control vertically in the input. Show it when the input contains text and animate between a closed eye for a masked password and an open eye for a visible password.

## Previous change — authentication field focus / assets 2026-12-20.4

- Highlight the existing field border on focus in the authentication form. Keep validation messages visible below invalid fields.

## Previous change — group planning restored / assets 2026-12-20.3

- Restore the Group Planning desk, its management and default-desk settings, its profile shortcut and sharing.
- Restore ordinary and supergroup creation, shared or individual completion, task assignment in connected supergroups, habit challenges and dated group items in search.
- Reuse existing group membership, messaging and split-bill records and APIs. Personal desks still exclude group items.

## Previous change — matching authentication buttons / assets 2026-12-20.2

- Center the Create account button and give it the same compact dimensions as Sign in.

## Previous change — sign-in and signup forms / assets 2026-12-20.1

- Style authentication controls as capsules and center the compact sign-in button. The app accepts either a username or an email address for password sign-in.
- Signup asks for username, email, password and password confirmation. Confirmation is checked in the form. Gender and birth date are optional in both registration APIs, with no minimum age check on registration.
- PHP and Django support the original email sign-in payload and the new username payload. Both keep email verification available for existing and new accounts. The schema already supports unset profile details.

## Previous change - workspace reliability, event cards and widget editing / assets 2026-12-18.29

- Correct the desktop day sheet's stale swipe binding, retry transient static component loads and defer calendar geometry writes out of ResizeObserver delivery.
- Remove item overflow buttons and expand personal events in their cards. Event edit and undoable delete are in the inline actions.
- Use the existing editor popup for group items and for the title and date supported by direct friend activities. Existing group membership rules and friend records still apply.
- The widget library opens in the page flow with no automatic search focus. Draft controls read Close, Add and Reset from the right. Save occupies the toolbar and cards animate their new bounds. While dragging, nearby widgets preview their new positions.
- Income and expense receipts support three photos stored in the account's finance vault on this device. The installment capsule uses the wallet amount treatment.

## Previous change — Android 1.5.2 distribution

- Publish the existing signed 1.5.2 APK (version code 18) under `frontend/download/` and update both language download pages with its SHA-256. Keep the 1.5.1 file available for existing links.
- Record the published version in Android's build metadata. The APK embeds web assets 2026-12-17.1 and updates them from the live manifest when connected.

## Previous change — installment cards, due-date gestures and startup recovery / assets 2026-12-18.28

- Match the installment summary to the net balance capsule. Center financial form submit buttons and put transaction edit and delete side by side. Transaction delete uses the shared timed undo before applying a correction to the ledger.
- Show paid/total inside the installment chart and the next due date at the bottom. Installment settings offer notification or alarm, time, optional lead days and text. Rules stay in the current device’s finance vault and use the app reminder scheduler. Paid or archived installments no longer schedule new reminders.
- Single-date picker swipes change months using the main calendar’s RTL/LTR direction. Range drag, date selection and calendar limits retain their existing behavior.
- PHP client can start with the current account’s last saved copy during a temporary server failure and still requires sign-in for expired sessions. The live bundle includes the period chart token.

## Previous change — group messaging, social and item gestures / assets 2026-12-18.27

- Friends and groups share horizontal navigation and long-press selection. The selection header exposes removal and the bottom action opens group creation.
- Group threads send messages through the membership-scoped `/groups/<id>/messages` feed, with retry-safe message IDs. The offline preview stores its messages on the current device. Owners can edit the shared group photo, and members retain their own group color.
- A friend split can name either participant as the debtor. The recipient still approves the proposal before it appears in either ledger.
- Task, habit and event cards expose their action menu by hold or by the left-side overflow button. Task and habit cards only complete with a left swipe.
- Public occasions fall back to the bundled calendars when the API fails or is incomplete. All three are enabled by default. The profile editor uses a square image, and only the cycle chart uses the stronger red.
- PHP message route in `backend-php/lib/group-messages.php`, photo/message schema 44 in `lib/bootstrap.php`. Django equivalents are `backend/apps/social/group_messages.py` and social migration 0011. Android receives the web bundle changes through the normal update manifest.

## Previous change — reliable market and weather capsules / assets 2026-12-18.25

- Style market and weather as simple themed capsules. Start with USD and
  switch rates on demand. Public widgets work independently of source desks.
- Retry public data requests and use newer valid same-origin data. Pages
  refreshes the quote snapshot at deployment and includes hourly Tehran
  forecasts for the next 48 hours. Current-hour values are selected in the
  client and stale readings are marked. The offline app caches the snapshot.
- Use MET Norway weather as the own-origin backend fallback when a paid
  provider key is unavailable. Send rounded coordinates after explicit
  location permission. Forecast symbols are simplified into app conditions.
  [MET Norway licensing and attribution](https://api.met.no/doc/TermsOfService).

## Previous change — net balance capsule / assets 2026-12-18.24

- Combine debts and receivables in one capsule in Finance and Profile.
  Subtract outstanding confirmed debts from receivables to show creditor,
  debtor or settled. Keep the underlying debt breakdown and privacy mask.
- Keep installments in the second Finance capsule. A single setting
  controls the net capsule, with previously hidden pairs staying hidden.

## Previous change — compact calendar on return from Profile / assets 2026-12-18.23

- Show only the month and year in equivalent calendar headings.
- Reset the mobile home calendar to one week while Profile hides it, so it
  is already compact when returning to the other workspaces.

## Previous change — finance desk and editor controls / assets 2026-12-18.22

- Use the app calendar for debt and installment due dates. Add independently
  configurable debt, receivable and installment capsules to the Finance desk.
- Show active installment plans in square cards with progress rings. Archive
  completed plans and keep their payments in the ledger.
- Allow edits and deletion of manual income and expenses from transaction
  details. Update account balances atomically and retain correction history
  in PHP schema 43 and Django's existing correction table. Linked payments
  keep their source record.
- Keep the title underline, give priority its own row, and switch between
  counter and timer using the reminder control style.

## Previous change — app logo size / assets 2026-12-18.21

- Increase the shared header logo from 28 to 32 CSS pixels. Keep the banner
  dimensions.

## Previous change — larger app header logo / assets 2026-12-18.20

- Increase the shared app header mark from 24 to 28 CSS pixels.

## Previous change — fit the expanded mobile calendar / assets 2026-12-18.19

- Remove the outer calendar scroll container. Fit month rows to short
  viewports so the full grid and its drag handle remain within the frame.
- Preserve direct calendar gestures and scrolling within its date menus.

## Previous change — compact calendar border and workspace motion / assets 2026-12-18.18

- Place the compact calendar title on the capsule outline. Cut the outline
  behind the month and year without a background patch.
- Keep the calendar and workspace header stationary above the regular
  mobile desks. Profile and the other desks use the same horizontal pager
  and keep their own vertical position throughout the swipe.

## Previous change — shared task checklist priority tint / assets 2026-12-18.17

- Paint the priority tint once on the parent task capsule, including when
  its checklist is expanded. Keep step rows transparent and retain their
  separators. Use an outline to identify the selected step.

## Previous change — synchronized calendar header resize / assets 2026-12-18.16

- Move and fade the secondary dates, weekdays and navigation arrows together
  with the calendar grid and month/year title. The motion follows the finger
  and uses a shared easing curve when it settles.
- Keep the home calendar frame and row metrics stable across densities so
  releasing a drag cannot leave a sudden empty area or shift the day row.

## Previous change — remove overlapping UI surfaces / assets 2026-12-18.15

- Put calendar headings and desk summary labels inside their own frames so
  an overlay cannot cover text or icons. Keep the calendar heading motion
  and standard outlines.
- Remove redundant workspace and toolbar surfaces. Only the visible dock
  controls intercept pointer events in the floating toolbar area.
- Keep the finance add control in a compact action container and allow
  chooser labels to wrap when space is limited. Keep the chooser clear of
  floating navigation buttons.

## Previous change — Profile transitions and editor controls / assets 2026-12-18.14

- Keep the calendar and desk header attached to the regular desks during
  transitions to and from Profile. Center the Profile photo, name and ID.
- Keep desk Share close to the title in a fixed column.
- Align the sticker trigger with the title field and show a slashed circle
  for clearing a sticker. Align the floating label to the start.
- Replace the form's customization disclosure with a slim priority capsule.
  Keep event colors alongside the existing event controls. Remove the habit
  target editor and give new habits the daily default. Keep saved targets.

## Previous change — calendar, initial widgets and task occurrences / assets 2026-12-18.13

- Restore the mobile month and year controls and anchor their lists below
  the corresponding labels. Keep the existing drag-driven calendar heading.
- Initialize the recommended Profile widgets without the first-run questions.
  Keep saved layouts and the manually opened tutorial.
- Use the Period desk's wheel and current-day marker on the Profile widget.
  Keep the existing cycle visibility restrictions.
- Refresh a same-origin snapshot of NerkhAra market prices and MET Norway's
  Tehran weather for each Pages deployment. The widgets show when the data
  applies and identify aged values. The configured app can still request
  data from its own public routes. See the [weather source terms](https://api.met.no/doc/TermsOfService).
- Allow future task marks. Same-name pending task occurrences prevent another
  addition on that day, including overlapping planned repeats. After marking
  the earlier occurrence, same-day copies use numbered titles.

## Previous change — priority halo inside cards / assets 2026-12-18.12

- Priority is a soft tint inside the background of task, habit and event
  cards, including the expanded task capsule. Checkbox colors and normal
  elevation continue to follow the selected theme.

## Previous change — search and priority styling / assets 2026-12-18.11

- Remove the rectangular focus frame around Search. Keyboard focus remains
  visible on the rounded search capsule.
- Rebalance common headings, labels, list rows, and toolbar icons without
  reducing input text sizing or the size of their touch targets.
- Priority casts a tinted shadow on task, habit and event cards, and no
  longer overrides checkbox colors. Event customization can edit priority
  independently of event color. PHP sync retains it in the existing document.
  Django planning migration 0017 adds the event field with the normal default.

## Previous change — task steps, sticker menu and files / assets 2026-12-18.10

- The task editor shows Add step after a title is entered, then shows + only
  when the last step has text. Newly available controls enter from above.
  The sticker trigger sits to the right of the title and opens an anchored,
  themed picker. Both animations respect reduced motion.
- Tasks and subtasks accept images, PDF and Office attachments through the
  description control. Documents display their names and open as downloads.
  The offline demo saves them with the task and reports storage failures.
- PHP uses its existing private settings/sync document. Django validates
  planning uploads and streams documents as private downloads through the
  existing task attachment relation. GitHub Pages serves the shared demo.

## Previous change — workspace controls and form labels / assets 2026-12-18.9

- Retire the group planning workspace, management card, tour, and shared
  item forms. Friends keeps group memberships, invite links, and split
  bills through the existing APIs. Historical planning records
  stay in the API and raw cache, outside the active app views and schedules.
- Give each workspace a fixed Share column to the left of its title.
- The task and event date controls show the picked date or the inclusive
  day count for a range. Configured reminders show their actual clock time.
  The personalization controls expand inside a capsule using theme tokens.
- Shared demo assets. No changes to the deployment of the main host or APK.

## Previous change — occasions and task steps / assets 2026-12-18.8

- The calendar shows an animated bookmark beside marked occasions. Expanded
  occasions show their category and calendar under the title.
- The occasion reminder dialog uses the shared time picker plus delivery and
  lead controls. Save replaces the active plan, and its time becomes the
  action label. Legacy preferences schedule the first valid enabled plan.
  The Django settings API preserves the optional delivery field and vends
  legacy records as written. PHP uses its existing settings document.
- Task steps open inside the parent capsule with a thin divider between rows.
  This release targets GitHub Pages and the shared demo assets.

## Previous change — first five workspace changes / assets 2026-12-18.7

- Remove the app banner border and shadow and the full-screen calendar entry
  buttons. The ordinary month calendar remains available.
- The mobile calendar heading grows and moves with the drag from one to two
  weeks. Equivalent dates descend and fade in during the same gesture.
- Workspaces track horizontal swipes and ease into the destination in both
  directions, including the return to the main workspace.
- Settings now holds the signed-in account's press-and-hold logout control.
  Android package remains 1.5.1/code 17. These shared demo files were tested
  locally in fa/en and light/dark at 360/1280 px, with no external requests.

## Previous change - rollback to Android 1.5.1 / assets 2026-12-15.12

- Restored the repository to release commit `1ef64bd` at the owner's request.
  This removes the subsequent Android 1.5.2 release candidate and the
  December 18 owner review changes from the current branch.
- Preview runs locally from the 1.5.1 release files with the backend disabled.

## Latest release — Android1.5.1 / assets2026-12-15.12

Owner authorized main-host publication. Signed release APK code17 includes both
intervening debug fixes below. Uploaded and extracted the website/PHP package
through the authenticated cPanel File Manager into public_html; preserved
api/config.php, private home files and existing uploaded records. Download pages
now link to download/toojibee-1.5.1.apk. Final archive uses0644 file modes.

Verified280 Node tests,12 bundled-browser viewport/language/theme cases, matching
release signing certificate, downloaded live APK SHA-256, live OTA manifest and
PHP health200. APK SHA-256:
e34f76e8946395cf19df65dcd69dd661e7e3388a0ce4ca6d5cd9ca46cf1f2485.
No physical-device installation/permission QA was performed. Automatic approval
review rejected optional whole-host archiving and moving installer ZIPs outside
public_html; neither action executed. The two source-only release ZIPs remain
in public_html; neither contains api/config.php or private server secrets.

## Previous fix — 2026-12-15.11

Profile desk Settings/Edit buttons: menu-nav now opens the menu panel as well as selecting its destination. Shared web/Android JS; events asset and shell cache bumped. No API changes.

## Previous fix — 2026-12-15.10

Compact home calendar: keep overflow visible so the floating title and outline are not clipped by the expanded-calendar scroll container. Web/Android shared CSS only; personalization stylesheet and service-worker cache bumped.

## Code map

- Publication authorized by owner on2026-12-15: publish frontend assets2026-12-15.9 from the current development branch using the existing `[pages-preview]` GitHub Pages trigger. This publishes only `frontend/`; PHP/Django and Android packaging are separate releases. Source commit24a1574 passed280 Node tests and12 browser display cases.
- Pages release follow-up: two runs uploaded the artifact but the old deploy action could not discover it. Update official upload-pages-artifact/deploy-pages actions to their releasedv5 versions and retry the authorized publication.
- Separate artifact upload and deployment into dependent jobs, following the official Pages action layout, so deployment starts after artifact upload job finalization.

- Personalization: `demo/js/core/personalization.js`, `css/personalization.css`; public W12/W13 renderers in `live-widgets.js`. Public routes: PHP `public-widgets.php` / Django `calendar_data/public_widget_views.py`; local public-data preview: `deploy/preview-demo.py`; source contracts and 19-point coverage: `docs/qa/personalization-2026-12-15.fa.md`.

- Google/PWA integration: `demo/js/core/google-calendar.js` supplies an owner-bound, read-only primary-calendar overlay via `itemsForDate`, search and event widgets, outside personal sync/backups. PHP `lib/google-calendar.php` / schema42 and Django `core/google_calendar.py` / core0013 encrypt credentials/snapshots and expose matching integration endpoints; `google-calendar-cron.php` and `sync_google_calendars` run server refreshes. Shared API session policy persists web/PWA sign-in, coordinates cross-tab refresh and retains sessions on transient failure. `sw.js` precaches the first-install shell and versioned partials; bump its shell version with app assets. Setup, scope, verification and iOS/device limits: `docs/GOOGLE-INTEGRATION.md`.

- Legal/privacy intake (pending owner facts): `docs/qa/legal-privacy-intake-2026-12-15.fa.md` tracks all 20 items. Blank three-page/27-field PDF generators: `deploy/make-legal-intake.cjs` + `deploy/finish-legal-intake.py`; final local artifact under `output/pdf/` (never commit returned forms). Six public policy/contact sources remove the obsolete email and mark unresolved legal facts. stats.js skips first-use tracking markers until opt-in. Reusable owner decisions: `skills/toojibee-ui/references/privacy-and-accessibility.md`.

- Visual quality: generic noindex app OG/Twitter metadata plus complete root/marketing image alt tags; shared form gutters/intrinsic button sizing/focus capsules in refinements.css. Palette-derived shadows in themes.js, viewport fallbacks in base.css, and local code/checksum typography plus stable chooser height in site.css/tokens.css. Coverage: `tests/design-quality.test.js`, `tests/design-quality-ui.cjs`, `docs/qa/design-quality-2026-12-15.fa.md`; owner policy: `skills/toojibee-ui/references/visual-quality.md`.

- UI robustness: `initInputViewport` in util.js keeps focused fields in the visual viewport without constraining pinch zoom; refinements.css owns readable/rem form text and form targets. local-store.js flushes initialized offline state on suspension and aligns preference copies. Auth/group/Finance UI errors use local allowlisted copy. Android AppWeb/MainActivity map system text size and refresh on resume/configuration. Coverage: `tests/usability-policy.test.js`, `tests/usability-ui.cjs`, `docs/qa/usability-2026-12-15.fa.md`; reusable owner policy: `skills/toojibee-ui/references/usability.md`.

- Performance: Finance date/ID cursor paging and batched reads in both APIs; request-policy deadlines cover response bodies. Background render coalescing/render-pass date cache; consent-gated lazy `demo/js/core/performance.js` and shared skeleton. Coverage/evidence: `docs/qa/performance-2026-12-15.fa.md`, `tests/performance-*.cjs`, `backend/apps/common/test_performance.py`, `backend/apps/finance/test_performance.py`, PHP finance-pagination regression. Reusable requirements: `skills/toojibee-ui/references/performance.md`.

- Real-user failure scenarios: `tests/real-user-scenarios-ui.cjs`, `backend/apps/core/test_real_user_scenarios.py`, the Finance queue regression in `tests/finance-summary.test.js`, and `docs/qa/real-user-scenarios-2026-12-14.fa.md` plus timezone/load JSON evidence. Loopback-only load harness: `tests/real-user-load.cjs`, `tests/run-load-server.py`, isolated `config.settings.load_test` (never deploy). PHP Unicode/alias endpoint regression: `backend-php/tests/profile-editable.php`.

- Request reliability: `demo/js/services/request-policy.js` coalesces in-flight requests for both API clients, serializes explicit empty-value semantics, and caches public calendar references only. UI submit/Profile guards and existing form locks complement durable group creation IDs (PHP schema41 / Django social0010) and existing financial/social IDs. Contract/coverage: `docs/API-INTERACTION-CONTRACT.md`; reusable owner requirements: `skills/toojibee-ui/references/interaction-and-data.md`.

- Student/group-expense scenario audit: `tests/student-life-scenarios.cjs`, Django `GroupTests.test_student_homework_each_and_project_shared_scenarios`, and `docs/qa/student-life-scenarios-2026-12-14.fa.md` plus the JSON evidence. Test-only; no runtime/UI/API or asset-version change.

- Group split bills: `demo/js/core/group-splits.js`, group thread UI, PHP `lib/group-splits.php` schema40 and Django `social/group_splits.py` migration0009. Confirmed shares reuse the durable bilateral debt ledger; proposals never move account balances. Owner-confirmed UI preferences: `skills/toojibee-ui/SKILL.md` (also installed locally for discovery).

- Alarm delivery: `demo/js/core/alarm.js` and `demo/css/alarm.css` own the foreground web screen; `android/.../AlarmDelivery.kt` owns phone tone/full-screen/snooze with `Reminders.kt` scheduling. Planning0015 stores the delivery mode.

- Persian UI/motion: `demo/css/refinements.css` scopes content direction and
  shared controls without changing scroll-pager coordinates. `js/core/checklists.js`
  owns subhabit ticks and parent fractions; `finance-installments.js` owns exact
  monthly schedules. Installment API: PHP `lib/finance-installments.php`, Django
  `apps/finance/installments.py`; plans/payments stay in the sealed Finance cache.
  Native completion feedback is `MainActivity.Bridge.haptic`.

- Profile widgets (no independent dashboard desk): `frontend/demo/js/core/dashboard-model.js` (W01–W13 registry,
  display-only document and collision-free responsive layouts), `dashboard-adapters.js`
  (live source projections), `components/dashboard/dashboard.js/.css` (onboarding,
  library, editing, privacy and pointer/keyboard controls). Source Settings switches
  use the same registry through `profile-dashboard.js`, which embeds the complete
  system below Profile details and migrates legacy selections once. Saved layouts
  and existing JSON preference keys remain compatible. PHP/Django dashboard
  preference validators and both API adapters preserve owner-scoped offline edits
  and merge independent layouts. Audit, data decisions and Persian report:
  `docs/main-dashboard/README.md` and `docs/main-dashboard/REPORT.fa.md`.
  Finance and habit widgets reuse their source capsule classes/renderers. Native
  Android W01–W11 launcher providers consume the same privacy-filtered adapter
  snapshots through `js/core/android.js` and `Widgets.kt`; midnight expires stale
  snapshots until the app refreshes. The original four launcher providers remain.

- Occasion additions: `deploy/occasion-cultural-additions.json` is the sourced
  authoring input for `deploy/expand-occasions.py`; generated local frontend and
  Django fallback datasets contain 803 rules and 797 description keys. Calendar
  and Occasions Settings share category controls; search uses localized aliases,
  workspace labels and actual record navigation through `js/core/search.js`.

- Web app core (frontend/demo/js/core/): state.js (app state), render.js,
  events.js, i18n.js (all strings), dates.js / calendars.js (Jalali, Hijri,
  Gregorian), occasions.js (calendar rules and reminder plans), groups.js, trackers.js (habit counter/timer),
  habit-goals.js (period goals, calendar periods and streaks), habit-summary.js (live daily/weekly reports),
  occasion-details.js (sourced descriptions, reminder/countdown actions), desk-settings.js (per-desk view preferences), finance.js
  (wallet capsule, account edit/archive, entry forms and sealed pending queue), finance-budgets.js (offline budget
  periods), finance-vault.js (AES-GCM cache), university.js and
  university-gpa.js (academic desk and offline transcript),
  notify.js (reminders/push), android.js (bridge to Kotlin), local-store.js,
  example-storage.js / example-data.js (opt-in isolated example sandbox), search.js, profile-dashboard.js (unified synced Profile widgets plus legacy local extras), include.js (loads component partials), compat.js (old WebViews).
- App themes: frontend/demo/js/core/themes.js (8 palettes × 2 appearances,
  semantic tokens and pre-paint storage); css/themes.css (states/selector);
  docs/theme-system/ (color audit and verification); tests/themes.test.js and
  tests/theme-ui.cjs. Old palette CSS and accent picker removed.
- Web app components: app-error, articles, auth, banner, birthday, calendar,
  contact, date-picker, day-sheet, groups, items, menu, notices, period,
  popup, toolbar, tour, workspace, finance, university. The workspace includes
  separate Habit Tracker, Finance and University panes.
- Bilateral debt approval: `js/core/friend-activities.js`, menu thread and Finance entry form;
  PHP `lib/friend-activities.php` + finance ledger; Django `social/activities.py`,
  `AcceptedDebt` outbox and `finance/peer_debts.py` replay consumer. Both API clients
  preserve `debtStatus`, immutable `debtDirection` and PATCH `decision` directly.
- PHP lib: auth, sync (the user's synced document), finance (private ledger
  and budgets), university (academic records), social, groups, push,
  notices, calendar, dates, content, articles, page (SEO page builder), mail,
  support, admin*, bootstrap (config, DB, schema).
- Django apps: core, calendar_data, planning, period, social,
  notifications, finance, university (+ common).
- Android Kotlin: MainActivity, AppWeb, FinanceCrypto (Keystore vault), BankSms
  (opt-in private drafts), WebFiles (offline/OTA files),
  Reminders, PhoneActions, Widgets.
- Deploy scripts (deploy/): build-site-zip.ps1, build-android.ps1,
  make-keystore.ps1, make-logo.js, render-logo.js, make-desk-shots.js,
  webp.js, make-quotes.py, webp.py, css-compat.js.
- Next-version work: docs/next-version/README.md links the audit, central
  checklist, dependencies, decisions, baseline tests and source-derived
  API/model inventory. This is the management source for the new update.
- Browser-comment reconciliation: docs/browser-comments-audit-2026-12-06.md maps the conversation’s selected-element requests to current implementation and fixes.
- Comprehensive implementation audit snapshot:
  docs/MISSION_AUDIT_2026-11-26.md covers the current source baseline, updated
  finance and university foundations, test evidence/limits, remaining work,
  priorities and the stale Pages release. It is an audit snapshot, not a new
  product/API specification.

## Current versions

Update these with every change.

- PHP admin panel UI: 2026-12-29.3 (local template; production remains on 2026-12-29.2).

- Workspace CSS: 2026-12-15.12 (personalization layer).

- Workspace and menu scripts: 2026-12-15.12.

- Demo asset version: 2026-12-15.12 for demo assets and HTML partials.
- Logo cache version: tj9 (rounded Tj road mark, transparent background)
- PHP schema: v42
- Django latest migrations: core 0014, planning 0016, social 0010,
  notifications 0003, calendar_data 0003, period 0001, finance 0011,
  university 0001
- Marketing CSS and shared tokens cache version: 2026-12-15.1
- Android release: 1.5.1 (versionCode17; signed with the existing release key; APK published on the main host).

## Log (newest first)

### 2026-12-15 — Management card spacing and secondary calendar heading, assets2026-12-15.9

- Narrow management cards using grid gutters; increase minimum height to128px and override Persian aspect-ratio rules with border-box sizing to prevent overlap.
- Display small muted equivalent dates below the calendar title in regular and expanded calendars. Existing secondary-dates preference now appears in Calendar Settings, governs title/day dates, and respects enabled systems. Compact one-row calendar retains its small title.
- Verification: isolated browser matrix at360/471/1280px, fa/en and light/dark checks card separation, height, secondary dates and settings toggle. Frontend-only; existing synced preference reused, no schema/API/native changes.

### 2026-12-15 — Browser feedback and restored app logo, assets2026-12-15.8

- Restore previous theme-aware app logos without the added cream backing. Classic palettes reuse default brand assets.
- Profile remains an animated internal pane without a calendar, navigation dot or chooser entry. Preserve real desk indices. Keep the title row above scrolling pane content while allowing calendar expansion to move it; shrink dashboard action icons.
- Management uses two cards per row without the redundant active-desks heading. Habits no longer contribute calendar rings; tasks and events still do.
- Validation: 280 Node tests and isolated browser checks across fa/en, light/dark and mobile/desktop. No API, database or native change; no deployment.

### 2026-12-15 — Complete personalization transport and verification, assets2026-12-15.7

- Complete PHP/Django public market/weather endpoints, thirteen-widget validation and persisted boolean disclosures; Django core0014/planning0016 add Classic choices and per-record decoration. Both API clients retain stickers/priorities, including child tasks; personal/group writes validate them and share links preserve them. PHP stays schema42 because these fields live in its JSON document. Document the complete contract in docs/API-INTERACTION-CONTRACT.md.
- Refine saved frame titles and source-capsule exclusions, animated section/widget disclosure, Save/Cancel frame drafts, exact integer rial presentation and the compact market carousel. Preserve former item-kind colors when priority display is disabled. Guard public fetch deadlines and late weather callbacks across owner changes; never sync coordinates.
- Android source1.7.4/code15 adds trusted-origin foreground coarse-location permission for the visible weather UI; hidden views stay disabled. `:app:compileDebugKotlin --offline` passed. No APK packaging, installation, OTA or production deployment.
- Validation: 280 Node tests; 68 Django planning/calendar/group/dashboard tests; no migration drift; eight real Chromium language/theme/360-1280px cases, now including persistent 1×1 disclosure, frame Cancel/Save and compact market/dot controls, without page errors/external browser requests. Market provider response verified through the own-origin loopback proxy. Real local weather upstream returned503; mocked weather/denial/rounding/account-switch tests pass. Production Open-Meteo needs a server-only commercial key. PHP runtime/lint/integration and physical Android permission behavior were not verified in this environment. Evidence/limits: docs/qa/personalization-checks-2026-12-15.json and docs/qa/personalization-2026-12-15.fa.md. No remote push or live release.

### 2026-12-15 — Personalization demo, approved 19-point request (frontend step)

- Add Classic 1 (navy/orange) and Classic 2 (olive/cream/orange), each light/dark, alongside the existing six palettes; keep all sixteen token configurations readable. Canonical in-app logo, eight local vector stickers, four task/habit priorities and event right-edge colors. Every scheduled task/habit/event gets its own inward calendar ring; secondary dates retain enabled calendar rules.
- Profile becomes the first swipeable desk, with a fast toolbar return and the former overlay available through Settings. Repair Management card sizing, add persistent widget disclosure and optional frames, correct Habit 1×1 to a ring, expose widget settings, add rial/toman presentation and installment rings. General Settings retain previous display modes.
- Register W12 market carousel (five-second rotation, swipe, keyboard, pause) and W13 city-scale opt-in weather (1×1). Fixed-provider server-only projections in calendar_data/public_widgets.py; loopback deploy/preview-demo.py serves the source plus same-origin public data. NerkhAra market response verified, including old silver timestamps. Commercial weather credentials and production endpoint integration remain separate; no deployment/APK.
- Verify tests/personalization-ui.cjs: eight fa/en, light/dark, 360/1280 cases; actual three-type create/save, sticker/priority/color persistence, exact ring counts, both Classic selections and widget-frame Save, no page errors or external browser requests. Existing unit fixtures updated for the thirteen-type registry and Profile preference. Detail and limits: docs/qa/personalization-2026-12-15.fa.md. Source preview opened on port8742; opening the enhanced port8743 tab was blocked by the browser tool's usage-limit approval failure, so its URL was provided for manual viewing.

### 2026-12-15 — Returned business/privacy intake review

- Reviewed the privately returned Word form without copying it or the preparer's name into the repository. Recorded the authorized public channels and unresolved decisions in `docs/qa/legal-privacy-intake-2026-12-15.fa.md` and the reusable privacy reference.
- Updated six fa/en contact/privacy/terms pages with authorized support email/Telegram links and external deletion-request routing. Added the current no-sale status; removed the contradicted no-marketing and no-external-service assertions.
- Owner subsequently confirmed natural-person partners (names remain private) and approved immediate deletion. Django now blocks access then purges immediately, with retryable pending failures and no login cancellation; PHP already deletes immediately. API result `deleted`/`deletion_pending`, UI feedback and tests align. No age threshold, marketing sending or main-host deployment changes. Demo cache version 2026-12-15.5; 9 focused and all 67 core tests pass, plus 24 static-page language/theme/viewport checks.


### 2026-12-15 — Editable Word intake form

- Added `deploy/make-legal-intake-docx.py`, generating the Word edition of the existing business/privacy intake at `output/docx/toojibee-business-privacy-intake.docx`.
- Preserves the same 27 blank questions across three A4 pages, with native editable content controls and Persian text; no operator details or policy decisions are prefilled. Product versions and deployment are unchanged.


- 2026-12-15 — Prepare the authorized primary-host release from a74cb1e, then defer upload/configuration at the owner’s direction while host access is unavailable. Build dist/toojibee-site.zip with the existing offline-cached packaging tools: 293 entries, 2,365,010 bytes, SHA256 e63071c8e25e8204cc01dde314e18f36965f9455f900399b0eafe00ddef4cb29. Verify app assets2026-12-15.4, bundled syntax, PHP/calendar/cron/PWA files, inline partials and exclusion of tests/private config. Run the existing browser scenarios against the packaged bundle: eight language/theme/viewport cases, safe read-only events, reconnect, new-tab sign-in and authenticated/first-install offline restart all pass, with no JS errors or external requests. Preserve artifact/UI evidence in docs/qa/google-host-package-2026-12-15.json and google-host-package-ui-2026-12-15.json; add owner-facing steps in docs/GOOGLE-CLOUD-SETUP.fa.md using current Google docs. Existing i18n duplicate-key build warnings remain; no new runtime change, version bump, production upload, DB migration, Google credentials, consent setting or cron activation.

- 2026-12-15 — Implement the approved Google/PWA plan, assets2026-12-15.4. Persist web/PWA sessions and migrate the active tab; coordinate supported-browser token rotation across tabs, retain sessions on temporary network/server failure and clear old-owner views on cross-tab logout/account change. Preserve short-lived OAuth verifier across process restart, prevent duplicate Google-login redirects, reset restored Back-navigation buttons and explain existing-password-account conflicts. Use the existing server-side Google registration/login flow and document the missing deployment configuration. Add separate consent for read-only primary Google Calendar, a 30-day-past/365-day-future window, stable expanded-instance IDs, all-day exclusive-end and Tehran-time mapping, complete paginated replacement with bounded size, encrypted owner-bound credentials/snapshots, reconnect/disconnect and guarded late completion. Overlay events in calendar/planning/search/widgets without writing them to personal sync/backups; import no Google reminders. PHP42 and Django core0013 provide matching routes and CLI cron jobs. PWA gets stable manifest identity, PNG Apple icon and first-install precaching of source/bundled references and versioned partials; private APIs remain excluded. Validation: 275 Node tests; 64 Django core tests plus the final 7 focused calendar cases; PHP8.4.15 SQLite/schema/encryption/paging/manual-sync checks and lint; Chromium language/theme/viewport, closed-tab session, authenticated-offline restart and first-install offline checks are recorded in docs/GOOGLE-INTEGRATION.md and the browser JSON. Google Cloud keys/consent verification, actual provider traffic, production MySQL/cron/deployment and physical iPhone OAuth/BFCache behavior remain unverified; separate Safari/PWA storage transfer is not guaranteed. No production deployment or APK release.

- 2026-12-15 — Begin the 20-point legal/privacy/accessibility audit and produce the owner-requested Persian intake PDF, 3 pages/27 blank interactive fields, with canonical-field/widget validation and visual review. Owner confirms old contact email is obsolete and age9 was a writing-ability choice, not a legal policy; do not invent replacement identity/contact or a new age threshold. Remove obsolete public email from six source pages, label policies under review, correct the absence-of-deletion/date-edit claims and the contradictory no-IP-storage claim. Guard optional first-use tracking markers before statistics consent (5 targeted tests pass). Record all 20 outcomes and blocked decisions; save reusable privacy/minors/license/accessibility guidance. Final terms/privacy/refund/storage consent, verified business details and guardian policy await the completed intake; no legal compliance claim. Preserve concurrent Google Calendar edits, no schema/API/APK/main-host deployment, and no new app asset version/release at this intake stage.

- 2026-12-15 — Audit the 17 visual-quality rules, app assets2026-12-15.3 and marketing/shared-token CSS2026-12-15.1. Add generic app sharing metadata while retaining noindex; complete root Twitter copy and image alt metadata without exposing private state. Align form gutters, size option pills intrinsically, preserve large-text wrapping and restore explicit keyboard focus on search capsules/inputs. Derive shadow ink from the selected palette without changing brand anchors; retain contrast and semantic colors. Add svh chooser height and vh/svh/dvh app fallbacks. Use a code-only local monospace/zero-feature exception to the one-brand-font rule, wrap checksums, and correct the download paragraph inheriting an unintended three-column grid. Quote hanging is progressive only; existing group fades/intentional horizontal shelves and flat app surfaces remain. Record all 17 outcomes and reusable rules in the skill. Verify 256 Node tests, source/packaged 360/1280 fa/en light/dark focus/alignment/overflow/code behavior and a sampled real menu click under 4x CPU throttle (~59fps, not a device-wide guarantee); preserve raw timing report. Recheck packaged large-text/keyboard/preference regressions. No API/schema/native APK/main-host deployment.

- 2026-12-15 — Audit the 15 common UI robustness problems, web assets2026-12-15.2, Android source1.7.3/code14. Remove viewport zoom lock; add focused-field VisualViewport handling with pinch-zoom escape and flexible scrolling form bodies. Use rem form text, readable labels/errors, wrapping option pills and 44px key form targets without changing brand palettes or compact capsules. Add a short first-task hint and skeleton for loading occasions. Replace raw unknown auth/group/wallet errors with localized safe copy. Flush initialized offline saves on background/pagehide, merge restored valid preferences and preserve false/zero, and align secondary startup preferences after direct layout edits. Preserve existing reference caching, duplicate-safe operations and shared motion; save all reusable rules in the project skill. Native WebView now allows zoom and maps an Android SP body reference to textZoom, refreshed on resume/configuration; compiled offline only, no APK distribution. Verification: 254 Node tests; source and packaged 360/1280 fa/en light/dark forms at 100/200% root text, simulated keyboard viewport, immediate preference/layout reload and existing request policy checks. Physical-device keyboard/font behavior remains unverified. No main-host/API/DB change.

- 2026-12-15 — Audit all 31 performance requests, assets2026-12-15.1. Batch financial ledger reads (50 transactions: Django 54 to at most 5 queries; PHP first page 5), add owner-scoped date/ID cursor pages and progressive history DOM (1000 to 100 initial rows). Preserve full-ledger balances and durable write IDs. Add complete-response API deadlines, accessible reduced-motion skeletons, background render coalescing and render-pass date filtering. Load own-server aggregate diagnostics only after existing statistics consent, with no identity/content/URL; default off. Add Django gzip/private no-store while preserving public cache and Vary; prepare optional Apache Brotli fallback. Lazy-decode dynamic thumbnails, parallelize independent Django boot reads and omit inactive fonts from staged packages. Preserve vanilla/offline/zero-third-party runtime rules. Report all 31 items individually, including unconfigured infrastructure and remaining large initial bundle; do not claim production speed/capacity from local measurements. Save reusable policy in project/installed skill. Verified 250 Node, 93 Django, PHP paging/lint and packaged browser mobile/language/theme/privacy/reliability checks; slow-network raw before/after evidence retained. No main-host/API deployment, schema migration or new APK.

- 2026-12-14 — Audit/apply ten real-user failure scenarios, assets2026-12-14.9. Fix image conversion retaining undecodable originals: browser-supported photos become standard images; unsupported HEIC/HEIF and corrupt files show localized errors, and stale photo callbacks cannot attach to another form/account. Preserve Unicode/apostrophes/plus and Apple email aliases under the existing case-insensitive identity policy, verified through API, PHP handler and actual browser HTML output. Fix Django email worker treating zero accepted messages as SENT; it now retries, retaining the one-time payload until successful local delivery. Test reset email/code/token/password/new login, reuse prevention and session revocation with local mail only. Preserve stable payment IDs through a simulated lost acknowledgement in the real Finance queue and backend ledger; duplicate clicks/retries debit once. Return/show Django's actual scheduled deletion date instead of claiming immediate purge; keep existing PHP immediate versus Django grace policy. Expose existing MySQL connection lifetime as DB_CONN_MAX_AGE without changing its 60s default. Run four-zone/DST browser checks and a bounded 10,000-GET/32-concurrent local workload: baseline 96 connection refusals, preserved; explicit test-server queue128 yields 10,000 HTTP200/zero errors, p95~120ms. This is not a 10,000-simultaneous-user or production-MySQL capacity claim. Add reusable scenario guidance to the existing installed/project skill, retain delivery/relay/retention/deployment limitations in the full QA report. No real payment/email to users, no main-host/API deployment, and no DB migration. Verification: 240 Node tests, 89 Django core/finance/notification tests, PHP profile/alias handler checks, actual four-zone browser scenarios and preserved baseline/tuned load reports.

- 2026-12-14 — Apply the owner's interaction/data requirements, assets2026-12-14.8. Both API adapters share pending request coalescing by backend/owner/session; raw response streams and multipart retain separate handling. Popup submit locks immediately, Profile save guards logical owner operations and ignores out-of-account completion. Friend and username server search share 350ms debounce; composition and stale/out-of-account replies are suppressed. Public calendar API/file/description loads share in-flight work and a versioned 24h persistent cache with memory fallback; remove the extra unversioned preload found by reload testing. Private responses are never reference-cached. Shared JSON serialization preserves false/zero/text semantics and rejects non-finite numbers/undefined array entries; friend activity dates normalize to null on both API surfaces while legacy local documents remain compatible. Group creation retains a stable draft clientId; PHP41 and social0010 add original-payload hashes/owner-scoped uniqueness so retries return the same group and changed-payload reuse conflicts. Existing debt/split/financial idempotency is preserved. Save reusable guidance in the project skill reference and the API contract document. Verification: 239 Node tests (including both real API adapters through token refresh), source/bundled browser debounce/IME/stale-reply/duplicate-click/cache-reload checks, 35 Django group/debt/finance cases, and PHP SQLite group/debt replay tests plus lint. Main host/API deployment remains deferred; test frontend only.

- 2026-12-14 — Widget launcher refinement, assets2026-12-14.7: ordinary new widgets default to 2×1 cells, task/habit/period ring widgets to 1×1; explicit saved sizes remain intact. PHP/Django display validators now also accept square W11. Small Habit widgets retain only their accessible live donut. All four physical edges resize; remove decorative side grips, keep native scrolling and keyboard equivalents. The borderless toolbar-sized Save dock offers animated six-second Undo with a depleting circular stroke, preserving the original deadline across renders. Add opens an animated dark translucent shelf below +, with search, horizontally scrolling live privacy-filtered previews and names. Preview controls are inert and duplicate IDs stripped. Remove only the Period cycle/log outer card decoration; keep its inner controls and sensitive-data protections. Also animate the existing item Undo bar entrance. Verification: 232 Node regressions, five Django preference tests, actual Chrome pointer/touch launcher suite and new shelf/edge/preview cases at 360/1280px in fa/en and light/dark; no external runtime requests or page errors. Main host/API and APK publication remain deferred.

- 2026-12-14 — Audit the owner’s six student/group-expense scenarios against assets2026-12-14.6. Isolated browser test records 10M income, persisted personal/class reminders, selected dinner participants, real group-recipient approval clicks, opposed debts and three different payers. Separate authenticated two-user Django test verifies each-person homework and shared project marks/reminder payloads. Found gaps: offline each/shared selector hidden, forced payer participation/minimum two equal consumers prevents single-consumer soda/dessert, group bills require a separate wallet expense, pairwise net lacks one-step reconciliation and the group has no simplified settlement plan. Reference cases verify a 210K pairwise net and an exactly two-payment multi-payer plan. Browser errors/external requests: none. Phone delivery and deployed cross-device sync not tested. Full Persian report and machine evidence: `docs/qa/student-life-scenarios-2026-12-14.fa.md`. No product changes or deployment in this audit; current versions stay unchanged.

- 2026-12-14 — Direct horizontal widget resizing, assets2026-12-14.6: recheck the requested restored canvas, light/close dots, capsule-only sticky behavior, thin hover-free edit/share, compact Save dock, removal animation and gap compaction from14.5. Fix the remaining edge gesture: horizontal shrinking goes directly from L to single-column S rather than first changing only height to M; horizontal expansion does not turn M into taller L. Vertical dragging changes height within supported sizes. Lock the gesture axis after initial travel to prevent diagonal jitter. Tests use a real 72px touch shrink from tall to half-width and repeated horizontal growth that preserves height; the launcher suite and 12 visual correction cases pass in fa/en, light/dark and mobile/desktop. No page errors or external runtime requests. No preferences/API/schema change.

- 2026-12-14 — Correct Friends/group flow, assets2026-12-14.5: group split creation joins task/habit/event in the bottom dock, with its composer directly above and existing proposals in thread history; remove upper Planning/Splits tabs and separate New split action. A friend has one net balance capsule: approved remaining receivables minus debts, with creditor/debtor/settled labels and original obligation details retained. Pending/rejected/disputed entries, unrelated people and hidden values remain excluded. Long holds suppress release clicks for the full gesture, scroll/movement cancels early holds, selection does not move rows, and Back clears selection or the split composer before leaving. Groups-tab compose opens group creation; selected members survive return from creation. Also restore the pre-transparency workspace/calendar canvas; compact/lighten navigation dots; use thin hover-free edit/share icons; keep only the calendar capsule sticky during whole-page overflow. Management cards use about 40% of the former square height with a readable small-screen floor. Widget removal compacts explicit layouts without materializing inherited overrides, flies the removed display card into the compact toolbar-sized Save/Delete dock and preserves Undo. List widgets W01–W09 support horizontal one-column sizes (W09 remains S/M); PHP/Django display validators match. W10/W11 retain their wider minimum. No ledger rewrite, schema migration or native change; shared web UI reaches Android packaging. API deployment remains deferred. Verification: 231 Node tests, 5 Django dashboard tests, 48 social theme/layout cases with real-touch selection and two-account approval, 12 visual correction cases and the touch/keyboard launcher suite including horizontal shrinking. The social and visual correction suites also pass against both the minified package and public GitHub Pages preview. Pages run49314411552 succeeded for b594190 after a fresh dispatch avoided transient/duplicate artifact metadata on the original run. Responsive visual verification waits for the existing resize debounce before manipulating test-only overflow. No browser errors or external runtime requests.

- 2026-12-14 — Habit overview balance, assets2026-12-14.4: enlarge the progress ring to nearly the capsule content height; add completed/remaining counts and a compact seven-day trend in the collapsed overview. Reuse real report data in both the Habit desk and Profile W08, keep expanded reports collapsed by default, future/empty values honest and reduced-motion behavior intact. No data/API/native change. Verified 13 focused Node tests and 8 fa/en × light/dark × 360/1280 browser cases for empty/partial/complete values, ring size, expansion, Profile parity and reduced motion; no page errors or external runtime requests.

- 2026-12-14 — Launcher-style Profile editor, assets2026-12-14.3: normal widgets have no wrapper/header; edit mode uses temporary outlines, whole-card hold, supported-size edge resizing, fixed Save/Delete dock, Undo, edge autoscroll and keyboard equivalents. Cancel/navigation/owner changes clear gestures. Debt/receivable capsules have eye actions; in-app cycle widget has no individual hide control while native privacy and discreet/app lock remain intact. Workspace dots and fixed RTL caption sit outside pane scrolling. Compact calendar title uses an outline notch without covering day circles; outer calendar is transparent. Personal events match occasion cards. Habit goal has short localized help. Isolated opt-in example fixtures cover all active desks, groups and Profile, preserve edits and roll unchanged sample dates. Counter/timer and checklist samples remain independently usable. See `docs/widget-editor-2026-12-14.md` for validation/release details. Main host/API deployment remains deferred.

- 2026-12-14 — Friends/group split and capsule update, assets2026-12-14.2: move Profile sharing beside the My desk pencil and swap Settings/Edit positions. Friends can be multi-selected with hold/context menu; circle checks and a morphing New group action reuse the existing member picker. Movement cancels hold/navigation. Each friend shows only their ID-matched approved remaining debts/receivables plus a capsule of shared tasks/habits/events. Respect masks, owner changes and pending/rejected decisions. Faint list/divider borders; no outer creation-dock frame. Search placeholder becomes the requested short Persian text. Choosers share capsule dimensions and quick bottom-up stagger; Finance options now overlay without layout padding, escape pane clipping, fit the viewport and track their trigger during scrolling. Compact Finance rows and matching Habit overview use shared height tokens. Group bills split integer tomans exactly including payer, require recipient decisions and materialize paired obligations idempotently; offline examples stay pending. Both clients, PHP40 and Django social0009 are in step, with real member IDs separated from display TJ codes. Design skill created/validated/installed. Verification and item map: `docs/social-capsules-2026-12-14.md`. Main host/API deployment remains deferred; GitHub Pages test only.


- 2026-12-14 — Profile widget capsule theme and scroll handoff, assets2026-12-14.1: bring the remaining W01–W07/W11 frames onto the existing source capsule background, two-pixel border and XL radius, with muted titles cleanly masking the frame. Remove the oversized minimum height in view mode; source finance/habit capsules and stored layout documents remain intact. Change inner widget bodies from overscroll containment to native chaining: Profile now scrolls when a list fits, and after a genuinely overflowing list reaches its edge. Drag capture remains limited to explicit edit handles. Reproduced the old wheel trap with equal client/scroll heights. Verified real touch and wheel scrolling, nested-edge handoff, editor scrolling and 48 theme/language/width combinations (six palettes, light/dark, fa/en,360/1280px); no page errors or external requests. Regression: `tests/widget-theme-scroll-ui.cjs`. Frontend/WebView CSS only; no API/schema/native launcher change. Publish to the authorized GitHub Pages test surface only.


- 2026-12-13 — Interaction/payment/alarm update, assets2026-12-13.1, Android1.7.0/code11: delete swipes queue six-second Undo directly; task/subhabit disclosures retain mounted children, stable scoped IDs, left chevron, smooth height and three-row scrolling. Form options now show right-side icons in Persian and short titles without hints; occasion actions retain compact icon/title pills. New installment forms accept each-payment amount, retain old exact schedules, compact cards and remove trash. Outgoing funds are checked before offline mutation and atomically under PHP/Django locks after retry lookup; installment expenses display as installment payments. Notification/Alarm mode round-trips through offline/PHP JSON and Django planning0015. New `js/core/alarm.js`/`css/alarm.css` provides a foreground browser fallback; `AlarmDelivery.kt` provides owner-scoped default phone alarm sound, bounded foreground playback, OS-governed full-screen display, dismiss/snooze/open and explicit special-access settings. No main-host/API deployment. Verification and artifact details: `docs/interaction-alarm-update-2026-12-12.md`.


- 2026-12-12 — Final responsive correction, assets2026-12-12.2: clear mobile chooser bottom/right coordinates when crossing to desktop; add source occasion/installment RTL direction. Real browser now checks the actual workspace chooser alignment at both breakpoints, in addition to the Finance menu and all eight language/theme/width cases.

- 2026-12-12 — Local Android debug package built successfully with final web version2026-12-12.2 and native version1.6.1/code10. Verified all36 embedded app-file SHA-256 prefixes and APK metadata. Artifact: dist/toojibee-1.6.1-debug.apk; SHA-256 3b28e44f6395bd254fc718a56327cbd9923432b9bfe6c76028e935bcd64c42e7. Restarted a stalled shell-profile build without profiles and used a fresh Gradle process after a generated-directory failure; build succeeded. No device install, release signing or primary-host publication.

- 2026-12-12 — Persian content/form RTL update, assets 2026-12-12.2: mirror Profile identity/actions, reduce panel top spacing, rename heading to My desk and remove its subtitle. Retain the pager coordinate system and isolate IDs/numbers. Profile Save now handles synchronous client failures through its promise chain and returns to Profile on success. Close icons are transparent. Larger form option pills put icons physically left of text, with short hints enabled by default and a synced Settings switch. Animate only inserted checklist rows; thin themed scrollbars retain the three-row viewport. Personal subhabits (ten max) store date-specific ticks, animate parent progress and feed source/Profile habit summaries. Task subtask fractions also feed the task report without inflating completed counts. Django planning0014 adds the bounded JSON field; both clients and PHP sync preserve/validate it.

- 2026-12-12 — Unify switch motion across rerenders (including keyboard focus), capsule expansion and anchored single-button menus; honor reduced motion. Finance choices remain attached during pane scrolling. Occasion details expand within their source card with circular icon actions and accessible labels; hide desk list count badges. All desk captions offer sharing; day cards include user events, finance sharing respects masking and period sharing respects discreet mode. Period logging moves to the former tips position. Synced cycle-calendar preference supports off/active-desk/always, with discreet mode taking precedence. Touch feedback defaults on with a synced opt-out: completion transitions, including counter/timer and subtask completion, use the guarded native foreground bridge or browser fallback; a personal daily-habit milestone is emitted once per day. Android source1.6.1/code10; physical vibration still requires device testing.

- 2026-12-12 — Add private monthly installment plans, exact integer remainder distribution and short-month clamping. Creating a plan does not move money; explicit payment chooses an account, posts one expense and retains paid/remaining progress on reload. Sealed offline storage/pending queue, owner checks, stable payment identities, archive with six-second Undo and search integration. PHP schema39 adds owner-scoped plans/payments and endpoints; Django finance0011 mirrors them. Preserve the Card client_id model field/constraint already introduced by migration0010 rather than generating destructive removals. Sample sandbox adds two plans and subhabit examples without touching normal user storage. Validation: 205 Node tests; 58 Django finance/planning/preferences tests; Chromium360/1280px × fa/en × light/dark, Profile Save, keyboard switch, actual subhabit ticks/summary, period modes, capsule height animation, anchored menus and no JS errors/external runtime requests. Dedicated browser installment creation/payment/reload verifies one expense and no movement on creation. PHP runtime unavailable; PHP integration not executed. Main-host/API deployment remains deferred; GitHub Pages test preview only.

- 2026-12-11 — Complete the combined selected-element requests, assets 2026-12-11.8. Occasion reminder/countdown/star actions stay on one horizontally scrollable row; star is icon-only, with accessible labels and reduced-motion-safe feedback. Personal task stars become gray pushpin status icons; long press, right-click or keyboard context menu offers Pin/Unpin. Subtasks support ten entries with scrolling after three rows in editor and task details; PHP/Django ordinary and MCP writes enforce the same limit without truncating saved rows.

- 2026-12-11 — Compact Profile heading/action spacing, remove visible Hide tags, and reuse the real Habit/Finance/debt capsules in Profile widgets, including scoped animated disclosures and the shared money-visibility eye. Guard detached/zero-width pager callbacks against NaN selection on Profile rerenders. Rich isolated sample mode supplies all eleven widget types, Period, tasks/subtasks, habits/history, events, accounts/entries, friends/groups and shared activities without touching normal storage. Shared-habit projections now supply daily recurrence/goal fields for live reporting. Android exposes eleven matching launcher widget types (fifteen providers including legacy widgets), with owner/lock/privacy gates, midnight expiry, deep links and safe refresh. Built dist/toojibee-1.6.0-debug.apk locally, SHA-256 5230a17683920b2b5ad61ef82901e8e91491219e516f06e68e0bd07f1d0ae5ac; all 36 embedded hashes and final web version verified. No APK installation or primary-host deployment.

- 2026-12-11 — Add eighteen sourced international/traditional Iranian occasion rules (803 total; 797 descriptions), English aliases and shared Iranian/International/Ancient/Religious switches in Calendar and Occasions Settings. Traditional name-day dates are explicitly qualified, and foreign cultural days are not Iranian public holidays. Move day sharing to a caption-colored icon left of the Occasions desk title. Search all workspaces, including shared activity, normalize digits, show type/source on the left and navigate to the actual record; preserve privacy gates and exclude pending deletes. Category preferences round-trip in PHP/Django; no schema migration. Validation for this combined release: 194 Node tests, 26 Django tests, Chromium at 360/1280px in fa/en and light/dark, real touch long press, ten-subtask save/scroll, keyboard controls, capsule disclosure/eye, search navigation, PNG share download, sample reload idempotence; no JS errors or external runtime requests. Native compile/package passed. PHP runtime and real launcher/device testing remain unavailable; PHP harness included but not executed. Publish GitHub Pages test only, per owner instruction.

- 2026-12-11 — Widget directional move controls show only arrows with transparent backgrounds and no borders, preserving accessible direction names and saved layout movement. Task/Habit/Event form options now use native pill buttons with visible localized Date/Repeat/Reminder/Counter and timer text and decorative icons. Pills wrap on narrow screens, retain configured-state accent and keyboard focus; subtask repeat exclusion unchanged. Assets 2026-12-11.7. Twenty-five focused habit/profile tests pass. Browser verifies all 24 form/language/theme/360-1280px combinations, calendar keyboard activation, repeat/reminder/tracker navigation, all three record saves, pill geometry/no overflow, arrow move/save and no JS errors/external requests. Frontend only.

- 2026-12-11 — Widget editor Settings and Remove controls now use existing gear/trash SVG icons only, with no border/background. Preserve localized accessible names/tooltips, settings expanded state, 44px targets, keyboard focus and draft/save behavior. Assets 2026-12-11.6. Seven profile-widget tests pass; browser verifies icon-only transparent controls and working settings/remove/save at 360/1280px in fa/en and light/dark, without JS errors or external requests. Frontend only.

- 2026-12-11 — Profile polish per selected-element comments: replace widget Edit text button with the existing pencil icon, retaining localized accessible label/title and editing behavior. Remove explicit Open source workspace buttons from widget empty/error/restricted/masked states. Profile actions are now Theme, Edit profile, Settings top-to-bottom, with transparent backgrounds and no outline borders. Center SVGs in one grid cell and select the actually visible SVG for the theme reveal origin, including opacity/visibility checks. Keep reduced-motion behavior. Assets 2026-12-11.5. Twelve focused widget/theme tests pass; real browser verifies eight fa/en, light/dark, 360/1280px combinations, icon edit/cancel, no source buttons, exact reveal origin even on an off-center click, reduced motion, no JS errors or external requests. Frontend only; no API/schema/native changes.

- 2026-12-11 — Keep Friends overview People and Groups in separate sliding tabs, including inactive-pane focus exclusion. Add recipient-approved bilateral split expenses: new Finance debt/receivable forms choose an accepted Toojibee friend, send pending requests and never immediately affect obligations. Thread shows direction/status and recipient-only Approve/Decline controls. Accepted standard splits create sender receivable and recipient debt; reverse-direction debt requests swap the sides. PHP v38 performs approval and both private ledger inserts in one transaction; Django social 0007/0008 uses a durable accepted-debt outbox and atomic finance projection with retry/read repair. Reserve peer- client IDs, reject sender/outsider decisions, preserve idempotency and never move money on approval. Offline demo mirrors owner-scoped requests and projects only accepted obligations. Assets 2026-12-11.4. Validation: 185 Node tests, 24 Django social/finance tests and real browser forms/approval plus separate tabs at 360/1280 px in fa/en and light/dark; no JS errors or external requests. PHP runtime unavailable: integration harness authored but not executed. Pages preview only; PHP deployment and real two-device validation remain pending per owner instruction.

- 2026-12-11 — Publish Profile-only widget integration b1dfeb0; Pages run 48688909785 succeeded. Verify the public URL through the actual profile avatar: no standalone dashboard workspace, one integrated profile widget system, eleven-type library, add/save/reload and eight 360/1280px fa/en light/dark combinations. All module responses 200; no JS errors or external runtime requests. Evidence: docs/main-dashboard/profile-verification.json. Complete PROFILE-MERGE.fa.md with the verified link; no further product-code changes.

- 2026-12-11 — Owner correction: merge the full eleven-widget system into the existing Profile section under user details; remove the independent dashboard desk, its chooser/Management entry and visible Main Dashboard wording. Keep library, editing, privacy, source Settings switches, shared/device layouts and existing synced preferences. Import explicit old profile selections once without overwriting a configured or intentionally empty widget document; preserve legacy group/university extras. Old dashboard startup choice now opens Profile, with Profile selectable as a start screen. Adapt grid columns to the actual profile panel width and exclude widget editing from panel swipe-to-close. Seven focused migration/navigation tests and 183 total Node tests passed; 72 theme/language/viewport UI combinations and real mouse/touch/privacy/offline interactions passed. Frontend-only; no schema or API changes. Current integration note: docs/main-dashboard/PROFILE-MERGE.fa.md.

- 2026-12-11 — Restore separate People/Groups tabs on Friends overview per latest correction, preserving Add friend tabs and contiguous rows. Supersedes earlier request to limit these tabs to Add friend only. Assets 2026-12-11.3.

- 2026-12-11 — Add explicit ?examples=1 sandbox (never enabled on production API host). Namespace sample storage before app boot; seed 3 tasks with subtasks/range/time examples, 3 habits (counter/timer/check plus history), 3 events (meeting/birthday/countdown), 2 groups, 3 demo friends/accounts, 2 incomes/expenses/debts/receivables each and 2 illustrative period logs. Use existing finance mutations, await wallet readiness; notifications off. Visible Sample demo/return link, one-time seeding and no mixing with normal records. Browser confirms counts, reload idempotency, unchanged normal storage and no external requests/errors. Example storage isolation/production guard tests pass. Assets 2026-12-11.3.

- 2026-12-11 — Remove the blank off-screen day-details sheet from mobile entirely. Closed desktop sheets are hidden/inert/aria-hidden from initial HTML and rendering, so their controls cannot receive focus and scroll a ghost panel into view. Reset stale mobile daySheetOpen state. Desktop intentional day details remain functional. Assets 2026-12-11.3.

- 2026-12-11 — Publish and verify Main Dashboard implementation d611f1b on the existing Pages review branch. Actions run 48686062435 succeeded; public demo opened with HTTP 200 and all new modules 200. On the public URL, verify workspace chooser, suggested onboarding, 11-type library, add/save/reload and eight 360/1280px fa/en light/dark combinations with no JS errors, failed asset responses or external requests. API remains disabled on Pages and demo remains noindex. Save reproducible live check and evidence in tests/dashboard-live.cjs and docs/main-dashboard/live-verification.json; complete the Persian report. Primary PHP host, Android APK/OTA and real two-device production sync remain separate/unverified.

- 2026-12-11 — Refine debt/receivable capsules: shift frame titles left, use 1px borders and a slimmer 64px collapsed height. Native keyboard-accessible disclosure arrows reveal per-person grouped outstanding balances; exclude settled/pending/disputed entries, keep eye masking. Nine finance tests pass; browser verifies real local records, grouped amounts, keyboard expansion and mobile/desktop light/dark geometry. Assets 2026-12-11.3; stage only this feature, retaining unrelated pending dashboard changes.

- 2026-12-11 — Add independent Main Dashboard with exactly eleven source-backed widget types, searchable categorized library and individual source-Settings switches. Preserve profile summaries, existing desks/forms and native widgets. Add optional desk enable/default selection, suggested/custom/empty onboarding, S/M/L matrix, shared/mobile/tablet/desktop collision-free layouts, mouse/touch handles, keyboard buttons, draft persistence, Save/Cancel and confirmed Reset. Reuse source recurrence/goals/finance ledger/cycle engine; add true occasion-star timestamps, live reports, owner/lock/privacy gates and hidden opt-in financial/cycle cards. Add bounded PHP/Django JSON preference validation, object mappings, owner-scoped durable offline pending preferences and base-aware conflict merge; settings-only PHP sync never resurrects stale source records. No API contract or database migration. Validation: 173 Node tests, 143 Django tests, 72 fa/en/palette/appearance/viewport combinations and real mouse/touch/privacy/offline browser interactions passed. PHP runtime, real Android and production two-device sync unverified. Detailed audit/report in docs/main-dashboard/. Main-host and native releases remain separate from the requested Pages demo.

- 2026-12-10 — Correct frame-label treatment after owner clarification: mask the frame beneath wallet/debt/habit titles with matching outer/inner surfaces and breathing room; restore matching-surface calendar label notch. Titles remain on the frame without a line crossing the text or a contrasting label box. Assets 2026-12-11.2; CSS-only, preserve in-progress dashboard code.

- 2026-12-10 — Put summary titles on their frames with transparent label backgrounds (wallet/debts/habits/calendar). Move per-workspace widget visibility controls into workspace Settings as persistent switches; use current account-local profile widget storage, with integration hooks for the pending synced MainDashboard module. Remove pending inline source-add action locally. Demo assets 2026-12-10.5.

- 2026-12-10 — Slim shared Habit/wallet footprint to 72px. Place wallet/debt/receivable titles on capsule borders with matching surface behind text. Financial entry chooser opens below its button with top-origin motion and a scrollable viewport-limited menu, preserving existing options. Demo assets 2026-12-10.4.

- 2026-12-10 — Center Add account in wallet drawer. Add equal half-width debt/receivable capsules with the wallet summary height, totaling authoritative remaining approved balances (no disputed/pending records and no change to wallet assets). Show dated income/expense/debt/receivable ledger rows below, newest first; existing eye masking applies and rows open existing record details. Eight Finance tests pass including totals, status exclusions, order and masking. Frontend-only; retain unrelated dashboard work unstaged. Demo assets 2026-12-10.3.

- 2026-12-10 — Match collapsed Habit and Finance summary footprints using a shared 96px token; enlarge wallet capsule, reduce habit donut/typography. Habit outline is white until all scheduled habits are actually done, then theme orange. Animate donut fill and weekly bars with reduced-motion support. Keep other in-progress dashboard/API changes out of this release. Demo assets 2026-12-10.2.

- 2026-12-10 — Publish pending browser-comment corrections first (71c361f). Add Main dashboard below profile details with configurable workspace widgets, move-up ordering, account-scoped device-local selection, task completion, daily/weekly habit ring, occasions, unlocked/masked account summaries and available group/period desk counts. Widget titles open their workspace. Never fetch private finance data just for dashboard. Demo assets 2026-12-10.1; no API/schema changes. Native APK and primary-host deployment remain deferred.

- 2026-12-06 — Reconcile the full conversation and browser-selected elements against the shipped UI; record outcomes and superseded requests in docs/browser-comments-audit-2026-12-06.md. Fix duplicated People/Groups tabs on Friends overview: show people and group avatar rows in one visible list, retain tabs only inside Add friend. Align RTL group avatars with friend avatars, flatten search-result rows and suppress inherited card hover elevation. Restore the successful-days goal input for newly created habits with a weekly goal (no period/delivery selectors); retain existing habits’ goal semantics. Fix page/calendar wheel resize mismatch: same scroll direction, deliberate accumulated travel, one density step and 650ms inertia lockout; damp grid drag and replace workspace mouse threshold-snap with live resize. Align mobile-calendar behavior with the actual 960px layout breakpoint. Make every available workspace searchable by name in addition to typed record results. Confirm header/status-bar color match through computed styles rather than changing already-correct theme aliases. Demo assets 2026-12-06.1. Verification: 136 Node tests; actual wheel/drag, target3 habit save, Friends/group rows and Add friend tabs; 360/800/1280px in fa/en and light/dark, no browser errors. Frontend-only; primary-host deployment remains deferred, publish test version on GitHub Pages.

- 2026-12-05 — Complete the pending UI batch (demo assets 2026-12-05.2): default-collapsed animated habit details; compact header marks; higher Add friend header, pill group-name input, transparent search icon and invite-copy outside search; friend-style group list/thread with Back and existing permission-aware actions. Move profile utilities to Settings, remove ready-made-plan entry, and add vertical Settings/theme/edit circles. Search across local tasks/subtasks, habits, events, occasions, groups/friends and unlocked owner-scoped finance records, with left-side type labels and masked finance amounts; rebuild open results on privacy/session changes to clear stale private data. Add separate persistent settings for every available desk; order occasions, tasks, habits then remaining desks. Countdown limit defaults to 5 (1–7), nearest selected events/occasions within 7 days only. Use slim toolbar-width 6-second Undo with animated ring; restore inline desk create buttons even with expanded calendar. Match finance chooser pills to desk chooser; remove occasion empty-state border. Allow DOB/name edits while keeping saved gender immutable; authenticated email changes require owner/target-bound verification code, expiry/throttles and uniqueness recheck (PHP schema37). Expand calendar to 785 sourced rules, moving-date metadata and lazy bilingual description chunks; Django calendar migration0003 and bundled import source; static web app continues offline with zero external requests. Verification: 130 Node tests, 138 Django tests, mobile/desktop fa/en light/dark browser checks passed. PHP runtime unavailable; PHP harness and native APK not run. Owner explicitly deferred primary-host publication: GitHub Pages test release only.

- 2026-12-05 — Remove the background circle from the restored rounded Tj road logo, retain theme contrast, regenerate image assets and bump logo cache to tj9. Restore the original profile-circle size and spacing inside the toolbar. Fix financial menu clipping by placing its choices outside the scrolling desk. Refresh two older habit fixtures for the separated summary and target-only goal field, and freeze the habit-summary test clock so future-date checks stay deterministic. Verification: 41 focused Node tests and 23 Django API tests passed.

- 2026-12-04 — Refine Finance capsule: matches mobile calendar width, full-width animated account drawer, subtle inset separators, masked balance eye toggle persisted on-device, spendable total excludes savings and combined total is muted. Keep three-field account creation; support formatted money input, account top-up on row click, three-dot edit/add-balance/soft-delete with five-second Undo. Use owner-scoped PATCH account endpoints in PHP/Django and ordered offline updates; retain ledger on archive. Financial-entry chevron opens Debt/Receivable/Income/Expense forms, with save-failure rollback. Add real habit day/week donut and named current/best streak, refreshed on checkbox/counter/timer changes. Occasion titles open two-line sourced descriptions with More and reminder/countdown toggles; share becomes circular icon. Lazy local bilingual description data covers all 238 rows (231 names), with source links and caveats in docs/occasion-description-sources.md. Countdown preferences round-trip through PHP/Django; JSON preference defaults changed, no database migration. Restore rounded Tj-road badge and circles across generated SVG/PNG/ICO/Android icons, retaining all palette variants; logo cache tj8. Inherit app font in inputs, attach profile circle to toolbar edge, and keep the active desk's create action above the workspace button when the mobile calendar expands. Demo assets 2026-12-05.1. Browser checks passed at 360/1280 px in fa/en and light/dark, including financial entries/edit/archive/Undo, grouped inputs, live habit summary, occasion source/reminder/countdown and all four floating create actions; no JS errors or external runtime requests. Focused Node and Django suites passed. PHP runtime unavailable; PHP lint/harness and native APK build were not run. GitHub Pages publishes the frontend; PHP endpoint changes still require normal host deployment.


- 2026-12-04 — Simplify the Finance desk to wallet balance, account list/selection and add-account popup only, per owner request. Remove category/budget/debt/savings/recurrence/SMS/transaction sections and savings details on account rows from the desk view; retain stored records and sync logic. Match the toolbar profile circle to the workspace-menu circle on mobile and desktop while keeping the pill size. Demo assets: 2026-12-04.4. Browser verification passed at 360/1280 px in fa/en and light/dark: wallet-only desk, account creation/selection, equal profile/workspace circle sizes, working profile button, no horizontal overflow, external requests or JS errors.


- 2026-12-04 — Remove the right-side branch connector from wallet account rows. Use a simple theme-accent plus without a filled background for Add account, retaining its 44px touch target and popup behavior. Demo assets: 2026-12-04.3. Browser checks passed at 360/1280 px in fa/en and light/dark: connector absent, transparent background, 44px touch target, no horizontal overflow; plus opens the account dialog without JS errors.


- 2026-12-04 — Place all desk add buttons on the right in both languages. Present wallet accounts and their add button as a connected, inset child list under the balance card, matching the subtask hierarchy; account creation remains a dialog. Simplify Add friend to one capsule with an invite-copy action; remove the invite card and empty-search hint. Accept a pasted first-party invite link only on explicit search submission through the existing invite flow. Verification: 360/1280 px, fa/en, light/dark; right-side add buttons, no horizontal overflow, no external requests or JS errors. Account-save failure/retry creates one account, and Back closes the dialog. Search focus has no square outline; invite typing does not accept until submission.

- 2026-12-04 — Add People/Groups tabs inside Add friend: search first with invitation details below, stale searches discarded, circular friend selection and group creation through existing API or local demo storage. Finance summary is right-aligned with an account picker and a plus-triggered account dialog. Legacy password wallets are archived intact before a fresh password-free wallet opens, per owner approval. Browser checks passed for friend search, local group creation and reload, add-friend alignment, account creation dialog and account selection. Four vault tests passed, including intact legacy archive and archive-write failure protection. Workspace-settings scope awaits the owner's answer. Android emulator validation blocked by incompatible kernel image; no connected physical device.

- 2026-12-04 — Pin friend-thread actions to the panel bottom using flex layout. Slimmer pill buttons retain touch targets and thin outlines; compose form appears above the action row. Match add-friend button to avatar diameter and column. Remove New group buttons from group panes.

- 2026-12-03 — Add a three-dot menu opposite the friend-thread name with Copy unique ID, Remove friend and Block. Reuse themed dropdown and existing connection operations; return to Friends after a successful remove/block.

- 2026-12-03 — Replace task, habit, subtask and event delete confirmations with a five-second Undo snackbar. Hide pending items without modifying synced records; delete only on expiry, and cancel pending deletes on Undo. Account switches do not execute another account's deletion. Local logic checks passed for undo, delayed deletion, batch undo and account isolation; 21 focused existing tests passed after updating older fixtures to the current desk layout. Header/meta/Android-bridge color logic passed all 12 palette/appearance combinations, and friend-thread rendering checks passed. Browser checks passed for friend rows, the three-dot menu, five thread actions, Undo and five-second final deletion. Native-device validation remains pending.

- 2026-12-03 — Friends list places the avatar to the left of the username in both languages (menu CSS .9).

- 2026-12-03 — Friends tabs keep the underline aligned with the selected pane in both languages and retain outgoing content during slides (menu CSS .8).

- 2026-12-03 — Simplify friend thread: remove empty-history hint and friendship-management block. Compact theme-colored action row scrolls horizontally; Message, Task, Habit, Event and Split expense open their forms directly.

- 2026-12-03 — System-bar theme now follows the app header surface before first paint and on theme changes; the existing Android bridge receives the same color and contrast-based icon style. Add standalone iOS metadata (platform-controlled bar styling). Friends rows are joined with thin separators, username without @ beside the avatar, unique ID underneath; remove overview count heading and match the Friends toolbar icon.

- 2026-12-03 — Friends overview on mobile uses a 16px top inset. Menu CSS and render script .4.

- 2026-12-03 — Friends menu .3 uses sliding text tabs, a bottom-right add-person action and no empty people prompt.

- 2026-12-03 — Complete chat UI follow-ups: Period desk can be hidden even for shared cycles, compact calendar title animates into place, repeated date picks animate from the circle's current position, and calendar-only view preserves its rounded frame. Header wheel gestures also control calendar density. Align asset and partial versions; respect reduced motion. Fixed desktop panel origin when offsetParent is null. Browser checks passed at 360/1280 in fa/en and light/dark, followed by desktop/mobile navigation, shared Period switching, rapid date selection and calendar-only view checks. Core backend suite: 34 passed.

- 2026-12-03 — Offline demo boot (app.js 2026-12-03.1) shows four sample friends with stable IDs for local activity threads.

- 2026-12-02 — Align the task-add plus button to the right edge of the To-do list workspace.

- 2026-12-02 — Friends now has people and group tabs, an add flow and bilateral threads. `js/core/friend-activities.js` projects shared tasks, daily habits and events onto the desks/calendar and expenses into the wallet. Both API clients use `/social/friend-activities/` (PHP `lib/friend-activities.php`, Django `apps/social/activities.py`). Messages notify the recipient. The offline demo saves its own activities on this device.

- 2026-12-02 — Temporarily disable the University desk in navigation, desk management and main-desk selection. Restore with UNIVERSITY_DESK_AVAILABLE in workspace.js. Existing records and preferences are preserved.

- 2026-12-02 — Daily planner cards reveal a named-confirmation delete action on right swipe, share confirmation with the item menu, show a larger subtask count control, and announce recorded or unset checkbox status in both languages.

- 2026-12-02 — Remove the entire All habits section and its progress-calendar panel from Habit Tracker. Keep only the selected day's habits and the add action; hide an empty daily section.

- 2026-12-02 — Remove the Progress calendar button from All habits cards in the Habit Tracker workspace.

- 2026-12-02 — Remove weekend underlines from day numbers and weekday headings in calendar views; retain existing holiday/weekend colors and accessible labels.

- 2026-12-02 — Calendar height follows workspace pull gestures with damped movement, then settles to the nearest size on release; cancellation restores the starting size. Increase settle animation to 650ms for softer wheel and touch transitions.

- 2026-12-02 — Rename the Planning workspace to To-do list / فهرست کارها across workspace titles, Management, settings, onboarding and related references. Internal identifiers remain compatible with saved preferences.

- 2026-12-02 — Replace separate habit Counter/Timer icons with one picker: choose the tool, then configure it; option back returns to the picker. Add a description field to habit creation/editing persisted locally, in the PHP sync document, and in Django via planning migration 0013 and API mapping.

- 2026-12-02 — Remove habit goal-period selector and delivery/quiet-hours controls from the habit form. Existing saved goal and reminder rules survive editing; new habits retain their defaults.

- 2026-12-02 — Move calendar settings entry from Settings into a Calendar card alongside workspace cards in Management. Calendar has no enable switch. Back navigation returns to Management; existing calendar preferences and handlers are reused.

- 2026-12-02 — Add matching plus actions for Habits and Occasions (habit/event forms). Hide empty habit groups. Remove password setup from Finance: generated web unlock secret is stored with sealed local data; legacy wallets migrate after successful password unlock without discarding records. Android retains Keystore access.

- 2026-12-02 — Make workspace calendar gestures bidirectional: upward touch/mouse drag or downward mouse-wheel collapses it, including on empty panes; downward pull at the top expands it.

- 2026-12-02 — Restore Planning plus button to its original position and filled primary styling. Keep the plus glyph centered inside a 44px circle, without visible text.

- 2026-12-02 — Blend popup submit footer with form background by removing its fill and divider. Use a compact centered submit button with a 44px touch height and the localized Add label for new items.

- 2026-12-02 — Expand home calendar when pulling down from any workspace pane at its top, including reaching the top mid-gesture. Use touchmove because native scrolling cancels pointermove; retain mouse-wheel and mouse-drag behavior.

- 2026-12-02 — Add an icon-only plus button centered inside Planning, including empty days. Reuse the task form and selected calendar date, with 48px touch target, keyboard focus and fa/en labels.

- 2026-12-01 — Add muted active workspace caption below calendar; update on swipe. Reduce mobile toolbar height by 7% to 48.36px. Friends back closes to workspace (including browser/Android back chain). Keep calendar corner radius fixed at 32px throughout expansion, preserving the original endpoints without radius morphing. Workspace caption is right-aligned.

- 2026-12-01 — Restore original mobile toolbar size: 52px pill, 40px avatar, 44px circular buttons, 46px workspace picker. Raise picker list to clear the larger button.

- 2026-12-01 — Profile, Management and Friends panels grow upward from the clicked toolbar icon. Set transform origin from button position, including switching open panels. Respect reduced motion.

- 2026-12-01 — Center an outlined V chevron in the workspace picker. Give mobile toolbar buttons equal width and height so hover backgrounds are circular.

- 2026-12-01 — Replace add FAB with rotating triangle and workspace list, pinned bottom-right on mobile. Friends remains inside toolbar pill. Align HTML partial loader/cache versions with demo assets so updated toolbar markup reaches browsers.

- 2026-12-01 — Mobile toolbar at 80% of original height, with a Friends shortcut. Add switches for Planning, Habits, Finance and University desks using saved preferences (Django preference defaults aligned). Remove workspace title/navigation row while preserving swipe navigation. Owner authorized publication of these updates in chat.

- 2026-12-01 — Reduce compact calendar selection diameter 10% from its current size, from 45.38592px to 40.847328px.

- 2026-12-01 — Increase compact calendar selection diameter 20% from its current size, from 37.8216px to 45.38592px.

- 2026-12-01 — Reduce compact calendar selection diameter another 20%, from 47.277px to 37.8216px.

- 2026-12-01 — Reduce compact calendar selection diameter by 10%, from 52.53px to 47.277px.

- 2026-12-01 — Increase compact capsule outer height by 30% (48.1px to 62.53px), retaining 3px clearance around the selection circle.

- 2026-12-01 — Thicken mobile calendar outline to 2px. Compact selection has 3px vertical clearance, a subtle inner highlight and soft shadow.

- 2026-12-01 — Remove mobile workspace top divider/shadow to join the calendar surface. Reduce logo banner height by 20% via mobile and desktop aspect ratios.

- 2026-12-01 — Match mobile calendar surroundings to workspace surface. Increase compact row 5% to 44.1px with a 42.1px selection circle (1px vertical inset). Animate selection travel between dates, respecting reduced motion.

- 2026-12-01 — Increase compact calendar row and selection circle from 40px to 42px (+5%).

- 2026-12-01 — Fixed conflicting mobile calendar CSS and cache versions. Compact selection now fills the row height and month/year sit on the upper outline. Removed planning day-summary card, its renderer, update hooks and settings control.

- 2026-12-01 — Home calendar: floating capsule in every density, compact title overlaid on the pill, selected date circle aligned to capsule edge. Mobile toolbar height increased by another 10%.

- 2026-12-01 — Home calendar: keep compact, two-row and four-row views pill-shaped, with selected-day circle flush to the pill edge.

- 2026-12-01 — Home calendar capsules: transparent compact card, muted month labels, hide expand control, and rounded expanded mobile card.

- 2026-12-01 — Increase mobile toolbar height by 10% to 35.2px.

- 2026-12-01 — Compact home calendar: inset sticky capsule with grouped date labels and a selection circle sized for the one-week row.

- 2026-12-01 — Mobile toolbar: reduce its height to 32px and align it and its search field just above the bottom safe area.

- 2026-12-01 — Home calendar: invisible resize grip and a shorter mobile one-week strip with animated month and year at the upper right.

- 2026-12-01 — Marketing sitemap: list previous and next Jalali years in both languages, compute rollover in Tehran and omit unverified daily modification dates on evergreen tools and month pages. PHP lint and isolated sitemap generation checked. Production deployment pending.

- 2026-11-30 — Marketing guide SEO (fa/en): updated titles, descriptions, WebPage metadata and guide sections on planning tasks and tracking recurring habits. Added links to the existing public today and calendar tools. Local Chrome checks passed for both languages at 360/1280 in light/dark. Production serves older logo/CSS markup, so the two-file deployment archive applies the copy changes to the live HTML. Production upload and Search Console measurement pending.

- 2026-11-30 — phase-two continuation checkpoint. Added debt/receivable
  creation, partial settlement history, private friend selection, savings
  reservations and transfers, and recurring receipt/payment confirmation.
  Recurrences are connected to both API clients, the encrypted offline vault
  and reminder routing. Remote refresh waits for pending local writes and
  checks the active owner. University adds direct planning item selection,
  creation from a course, weekly activity display and transcript summaries.
  Added finance-savings.js and finance-recurrences.js, PHP debt/savings/
  recurrence modules and finance migrations 0007–0010.
  Follow-up verification: Node 69/69 and Django 115/115 pass; Django
  `makemigrations --check` reports pending finance migration drift for
  `Card.client_id` / `finance_card_client_once`. Local browser smoke on
  asset 2026-11-30.1 has no horizontal overflow at 360/1280 and no external
  requests. Changes are committed as `398d02d` locally but not published.
  Push was rejected by automatic review because it would export the full
  commit, including backend finance/university code; see audit report.
  Remaining: full ledger reports, historical corrections and card UI/API
  parity, file import, academic per-session exception editing, private PDF,
  end-to-end verification, real Android SMS checks and release APK.
  Pages publishing is enabled for this review branch only when the commit
  message includes [pages-preview]. Deployment status must be checked after push.


- 2026-11-30 — published audit/demo smoke and favicon follow-up — Pages run
  45953752194 successfully published `d7df561` (product source `6939d1e`);
  browser opened `/demo/` but exposed a root-host favicon 404. The project-
  relative icon fix and asset bump were later included in local HEAD `398d02d`
  at `2026-11-30.1`; this commit is not pushed/deployed. Node remains 69/69.
  The current public release therefore still has the old favicon path. Production
  PHP/API/database and `master` were not changed.

- 2026-11-27 — comprehensive Toojibee audit and demo status — added
  docs/MISSION_AUDIT_2026-11-26.md based on review HEAD 6939d1e. Re-ran Node
  69/69, Django 115/115 and Android SMS parser check (JDK 20); the local demo
  loaded without third-party resources or horizontal overflow at 360/1280.
  Public Pages/demo and the domain demo return HTTP 200 but still serve asset
  2026-11-22.6 (recorded deployment ff1de50), so the reviewed branch is not
  live. PHP CLI and authenticated GitHub workflow dispatch were unavailable;
  the separate migration-drift check stalled in this environment and was
  stopped without a result (the earlier 2026-11-26 result remains recorded);
  no production data, API, deployment configuration or product code changed.
  Full live auth, PHP, sync/device and production checks remain unverified.

- 2026-11-26 — budget/SMS/university integration — added the encrypted
  offline budget queue and period preview, Android SMS draft review with
  explicit consent and confirmation, and a university desk for dossiers,
  terms, course attempts, per-dossier GPA rules, transfer/resource/activity
  links and planning visibility. Academic records have a separate per-owner
  offline cache and idempotent API queue. PHP 8.2 lint and SQLite HTTP smoke
  for budgets and university pass; Django 115/115, Node 69/69 and migration
  drift checks pass. Browser finance/university flows at 360/1280 px in fa/en
  and light/dark pass without external requests. Android native code compiled
  in the earlier checkpoint, but no real-device SMS test or APK release was
  possible. Debt, savings, recurring dues, full reports, richer university
  schedule/attachments and end-to-end live sync still need work.

- 2026-11-26 — finance budgets, bank SMS and university foundations —
  checkpointed additive PHP schema v31–v32, Django finance 0006 and
  university 0001, finance budget logic/API, Android bank SMS parser/bridge,
  and university API work on the review branch. Node budget/vault tests 4/4
  and git diff check passed. Django run stalled before reporting results;
  PHP, Android build/device and browser verification were not completed.
  This is a work-in-progress source checkpoint, not a release.

- 2026-11-25 — finance categories — added seeded income and expense
  categories, private custom parent/child categories, and category links on
  transactions. PHP schema v30 and Django finance 0005 add per-owner client
  IDs for offline idempotence. Both API clients and the encrypted queue sync
  parents before children and transactions. PHP SQLite HTTP smoke, PHP lint,
  Django 107/107, Node 66/66, migration drift check, and browser checks at
  360/1280 px in fa/en and light/dark pass; no external requests. The other
  phase-two finance and university features remain open.

- 2026-11-25 — finance web desk and verification — added the private wallet
  pane for creating accounts and manually posting opening balances, income,
  expenses and transfers. A separate encrypted cache and pending queue keep
  finance out of the general local store and `/sync`. Web uses a local
  passphrase with PBKDF2/AES-GCM; Android source uses Keystore AES-GCM and
  is bumped to 1.4.2 (7). PHP 8.2 lint and SQLite HTTP smoke (balance,
  idempotent retry, cross-owner 404 and amount limits), Node 66/66,
  Django 106/106 (finance 8/8 and migration drift clear),
  Android Kotlin compilation and browser fa/en × light/dark × 360/1280
  pass; no overflow or external requests. Finance 0004 adds one wallet lock
  row per user so account totals remain exact within the supported integer
  range. Budget, debt, savings, SMS and
  university work remain. No production deploy or APK release.

- 2026-11-25 — finance foundation (PHP, Django, API clients, Android source)
  — added private account and ledger endpoints with additive PHP schema v29
  and Django finance migrations 0002–0003. Added an encrypted local vault
  module and Android Keystore bridge; the vault is not yet loaded by the app,
  and no finance UI or live deployment is included. Focused Node 1/1 and
  Django finance 7/7 pass; migration drift check reports no changes. PHP CLI
  and Android build/device verification remain open. Committed to the review
  branch as work in progress.

- 2026-11-23 — review and release preparation — reconciled accumulated
  web, API, Android-source and documentation changes for team review. Added
  core 0012 for the previously unrecorded EmailOutbox template choice,
  refreshed the marketing CSS cache version and corrected doubled logo URL
  separators. Local checks: Node 64/64, Django 103/103, browser 12/12
  marketing/app cases and 48/48 theme cases without page errors, external
  requests or overflow; release ZIP built (255 files). GitHub Pages serves
  frontend only; the PHP and Django APIs and a new APK are not deployed by
  that workflow. PHP CLI, live OAuth and Android device checks remain open.
  Review source pushed to `codex/phase2-development-2026-11-22`; GitHub
  Pages workflow run 45069902360 published commit `ff1de50` at
  https://danielmodir.github.io/avand-website/ . The live site passed the
  same 12-case browser smoke check. `master` remains unchanged.

- 2026-11-22 — Django finance foundation — a separate `finance` database,
  owner-scoped account/card/category/transaction/ledger-entry tables, initial
  migration, integer-toman atomic posting service and user purge handler.
  An idempotent request key and owner validation prevent duplicate posting
  and cross-user account use. Transfers produce two opposite entries, so
  wallet total remains unchanged. Five finance domain tests and the full
  Django suite (103/103) pass; Node 64/64 and finance migration check pass. The PHP
  schema/API, web and Android desks, encrypted offline queue, SMS path and
  university package are still unimplemented. No deploy or release.

- 2026-11-22 — docs — the owner selected Toman as the financial base unit,
  per-dossier GPA rules and direct APK distribution, and approved the
  additive financial ledger design plus encrypted offline storage.
  `docs/phase2/IMPLEMENTATION_DESIGN.md` records the proposed contracts,
  SMS permission constraints and academic data links. No finance or
  university runtime code, schema or deployment in this entry.

- 2026-11-22 — web app and Django planning — phase-two Habit Tracker work.
  Planning and its progress card now omit habits; a separate pane reuses
  the existing records, daily controls and details. Period goals (daily,
  weekly, monthly), streak and success-rate calculations, and a selectable
  daily/weekly/monthly progress calendar are added without rewriting
  completion history. Django planning 0013 stores optional goal JSON;
  the Django client maps it, PHP sync already retains additive habit JSON,
  and offline storage retains the same object. Asset version 2026-11-22.6.
  Node 64/64, Django 98/98 and browser 360/1280 × fa/en × light/dark pass;
  no external browser requests or horizontal overflow. Core EmailOutbox
  migration drift predates this change; PHP CLI, Android device and live
  backend not tested. Financial and university desks remain open. No deploy.

- 2026-11-22 — web app, PHP event document, Django planning — events now
  keep an optional manual location and an http(s) meeting link. Both appear
  in the existing event editor and details popup; the same event record is
  used in both desks. The PHP sync document retains the additive fields.
  Django planning 0011 adds two fields and the Django client maps them.
  Asset version 2026-11-22.3. Node 53/53, Django 96/96, planning migration
  check and eight browser cases passed; no external browser requests. Map
  search/coordinates and a live API/Android check remain open. No deployment.

- 2026-11-22 — Django planning — event meeting links now reject non-web
  schemes such as ftp, matching the editor's http(s) rule. The focused API
  tests pass 2/2, including both invalid schemes. No schema change.

- 2026-11-22 — web app and PHP API — connected the existing one-use Google
  OAuth flow to the live PHP router and client. Provider availability comes
  from server configuration; the PHP client reuses the Django client's
  verifier and redirect handling. Additive PHP schema v28 creates the
  Google subject mapping without changing existing accounts. Demo asset
  version 2026-11-22.2. Node 53/53, focused client 1/1; PHP CLI, provider
  credentials, live redirect and Android handoff remain unverified. No deploy.

- 2026-11-18 — web app, PHP document settings, Django settings/calendar API —
  optional per-occasion reminders now use the existing browser, push and
  Android notification schedules. Each plan selects a time and 0–56 days
  before, with multiple editable, toggleable reminders; none are on by
  default. Stable calendar-rule keys survive a changed Gregorian date for
  an official Hijri month. PHP sync retains the settings object; Django
  validates it in existing JSON preferences and exposes rule month/day,
  so no schema migration is needed. Asset version 2026-11-18.2. Node 51/51,
  Django 94/94, browser 8/8 matrix and add/toggle/delete pass; no external
  browser requests. Category/country templates, live delivery and a real
  Android device remain open, so NV-03-04 is In Progress. No deployment.

- 2026-11-18 — Django API web client — Google sign-in now sends a
  per-tab SHA-256 challenge and exchanges the redirect code with its
  one-time verifier. The browser clears the verifier on callback and shows
  an existing localized error if crypto or storage is unavailable. No
  server, schema, PHP or Android native change. Demo asset version
  2026-11-18.1. Focused Node 2/2 and full Node 48/48 pass. Live Google
  credentials and redirect on a deployed host remain unverified. No deployment.

- 2026-11-17 — web app, Django planning, PHP document compatibility —
  one event now has independent default-on visibility in Planning and
  Occasions (same record, reminder and recurrence). The existing event form
  has two choices; Django planning 0010 adds boolean fields and the Django
  client maps them. PHP sync already retains additive event JSON, so no PHP
  schema change. Demo asset version 2026-11-17.2. Node 46/46, Django
  91/91, and eight browser cases pass; no external requests in the browser
  run. The current worktree has a separate Google redirect test correction;
  the web client's Google flow still needs a fix. Core EmailOutbox migration
  drift, PHP CLI, actual Android
  WebView and live database remain unverified. No deployment.

- 2026-11-17 — web app — date picker now rejects an end time without a
  start time while preserving same-day order and overnight ranges. Added
  focused Node regressions (3/3). Demo asset version 2026-11-17.1.
  No backend or schema change; live deployment and device checks pending.

- 2026-11-16 — web app, PHP validation, Django planning — custom reminder
  windows for one task/habit/event (owner decision): minute/hour interval,
  aligned end inclusive, overnight occurrence identity, DST gap handling,
  activation cutoff at activity save, editing/removal without duplicating
  activities. Legacy hourly reminders unchanged. PHP JSON needs no migration;
  Django planning 0009 adds nullable reminder_window_end and constraints.
  Verification: Node 40/40, related Django 24/24; source and bundled
  reminder UI 8/8 each (360/1280, fa/en, light/dark), no external requests.
  Details and remaining native timezone/400-slot queue limits:
  docs/next-version/REMINDER_WINDOWS.md. PHP CLI and actual phone unavailable;
  no live DB migration or deployment. Feature remains In Progress.

- 2026-11-16 — web app packaging — central spacing/radius tokens are
  loaded explicitly in the source page and embedded in the release CSS,
  fixing an ignored component @import after concatenation. Preserve early
  head scripts separately from DOM-dependent body JS and include them in
  Android offline hashes. Local ZIP build succeeds; bundled app boots and
  timeline padding/radius pass 8 viewport/language/theme browser cases,
  with no page errors or external requests. No publication or APK build.

- 2026-11-16 — web app, Django preferences — selectable weekend days in
  Calendar settings (seven boolean preferences, existing storage/API mapping).
  Month, week, expanded calendar and date picker use red text, double underline
  and accessible labels. Week start and scheduling unchanged; default empty
  selection preserves prior behavior. No schema migration. Node 2/2, Django
  API 2/2 and eight browser matrix cases including reload persistence pass.
  Native Android widgets retain existing behavior pending native integration.

- 2026-11-16 — marketing site, web app, Android assets — removed the circular
  field around the owner's new logo. The vector generator now writes a
  transparent mark for site icons plus separate splash/banner colors for all
  twelve app appearances; favicon, PWA and Android launcher images were
  regenerated. Marketing headers switch transparent marks with light/dark,
  app logo URLs use tj7, and the app asset version is 2026-11-16.6. The
  circular loader rings were removed; 28 baked marketing screenshots were
  recaptured from the current app. The Android OTA manifest lists both sets
  of app marks. Native source version remains 1.4.1 (6). Preview source was
  pushed to `codex/logo-preview-2026-11-16` on GitHub and a public,
  noindex test copy published at
  https://toojibee-logo-review-20261116.outermodel4.chatgpt.site.
  The production domain and `master` were not changed.

- 2026-11-16 — web app — ordinary events can be created/edited in the past
  (popup.js, events.js); tasks retain their prior rule. The picker retains
  older stored dates. Existing PHP document sync and Django Event API already
  support past dates; no schema/API change. Five Node regressions, two Django
  API tests and eight browser cases pass, including no stale event reminders.
  Custom interval = one activity with multiple reminders (owner); occasion
  notifications require the user to choose their time (owner). No deployment.

- 2026-11-16 — web app, Android WebView, Django settings — replaced old
  Toojibee/Classic/accent/period skins with six owner-specified palettes and
  twelve light/dark schemes (themes.js, themes.css). Independent System
  appearance, synchronous pre-paint migration/storage, Android bars, localized
  dual-preview settings cards and accessible semantic states. Shared sizing
  tokens remain in assets/css/tokens.css. Django palette IDs expanded/migrated
  (core 0011_six_theme_palettes); API client saves System; PHP settings already
  accept the document. Five color/state tests and seven targeted Django settings tests pass.
  Full Node suite passed 28 tests before a concurrent historical-event test
  was added; latest run 28/29 (new test VM lacks navigator; unrelated). Chromium: 48 selector combinations
  (12 × fa/en × 360/1280), System/reload/toolbar behavior, twelve dialog/day-sheet
  states; no page errors or external requests. See docs/theme-system/README.md
  and token-audit.json. Broader core Django tests retain an unrelated Google
  redirect test failure. Android physical-device check and production
  deployment not performed. Asset version 2026-11-16.4; existing concurrent
  work preserved and changes left uncommitted for review.

- 2026-11-16 — web app (Android WebView too) — main desk/day calendar/day
  sheet share an hourly task + event timeline (items.js/css, i18n.js). Explicit
  start times sort chronologically; untimed pin/done/collapse behavior and
  habits retained. No API/DB/native widget change. Five timeline Node tests,
  including 10,000 items; browser 360/1280 × fa/en × light/dark, completion,
  shared status, event details/deletion; no external requests. Owner approved
  phased work; no host deployment. Unrelated working changes excluded.

Format: `date — surfaces — what changed (key files)`.

- 2026-11-16 — marketing site, web app, Android assets — replaced the old
  Tj-road drawing with the owner's new flat, shadow-free mark from the supplied
  image. `deploy/make-logo.js` generates the site SVGs and twelve app badges
  from the current six light/dark palette tokens; `deploy/render-logo.js`
  renders PNG, ICO, social preview and launcher files. The app banner and
  splash follow the selected palette, including Android offline file updates
  (`themes.js`, `include.js`, `build-site-zip.ps1`). All icon URLs use tj6;
  demo asset version is 2026-11-16.2. The 28 marketing screenshots containing
  the old mark were recaptured (`make-desk-shots.js`) and encoded with the
  package-free `deploy/webp.js`. Android monochrome notification mark
  updated; Android source version is 1.4.1 (6), pending a new APK build.
  No API or database change.

- 2026-11-16 — repository instructions — synchronized `AGENTS.md` with the
  full contents of `CLAUDE.md`, so Codex and Claude Code follow the same
  project rules. No runtime or version change.

- 2026-11-15 — docs only — next-version initial audit and management system
  (docs/next-version/): 111 traceable rows, 15-section product mapping,
  PHP/Django/API/database/Android inventory, dependency plan, 22 open product
  decisions and evidence-backed risks. Baseline: 14 Node tests and 76 Django
  tests pass; migration drift check passes. Core migration number corrected
  to the existing 0009_mcp_key; no new migration or runtime version change.
  No feature implementation or host deployment. Development requires owner
  coordination; local changes go to a GitHub review branch first, and the
  production host remains untouched until an explicit later instruction.

- 2026-10-27 — web app, Django — prayer times off by default (owner): pref
  prayerShow false (util.js DEFAULT_PREFS, Django prayer_show False); turned
  on in Settings of the Occasions desk. The «به روش مؤسسه‌ی ژئوفیزیک…» note under
  the prayer settings removed too (owner).

- 2026-10-27 — web app — the «این روز رو بفرست» (text) button removed from the
  Occasions desk at the owner's request; the picture card «عکس این روز» stays
  (workspace.js renderOccasionsPane; shareDay() kept, unused).

- 2026-10-27 — PHP API, admin panel — Users tab switch «ثبت‌نام بدون کد تأیید ایمیل»
  (owner's request): lib/auth.php tj_auth_settings() reads
  data/auth-settings.json; on = register returns a session at once (email
  marked verified) and login confirms an unverified account after a correct
  password. GET/PUT /admin/auth-settings (users.view / users.manage, audit
  log). The app already handled tokens from register (auth.js). Django: not
  done (not deployed; still always sends the code).

- 2026-10-27 — web app (Android) — «تنظیمات عمومی» didn't open in the app: the
  page read Notification.permission, and the WebView has no Notification
  object (notifySupported() is true there because of the bridge). New
  notifyPermission() in notify.js (bridge first, then a real Notification),
  used by menu.js and popup.js (the reminder hint was wrong in the app too).

- 2026-10-27 — the owner's earlier list (web app, Django) — event icons (cake for
  birthdays / «تولد», book for «کلاس»; cake on the day: birthday.js
  eventIconHtml, birthdayMarkHtml); event card menu on long press / right
  click (edit, share a copy, delete with confirm) instead of the trash button
  (items.js openEventMenu); a colour per event (form eventColorRow, eventColor
  checked #RRGGBB; Settings colours now tasks + habits only; Django Event.color
  0008); share a copy link #add=… for any item (items.js shareItemLink /
  takeItemFromLink, data in the link); main desk (pref mainDesk, deskKeys puts
  it first); group tour no longer half off screen (tour.js: vertical scroll
  inside desks only, waits for the slide); duplicate task names: confirm, then
  #2, #3.

- 2026-10-27 — Phase 3.12 + wrap-up — accent colours unlocked by friends
  (css/palette-accents.css, util.js ACCENTS/currentAccent, Settings > General
  accentRowHtml, pref accent). 3.11 already done (33 articles live). Android
  1.4.0 (5): prayer line on the date widget, saveFile, shareImage +
  ShareFiles provider. Tests: node --test tests/*.test.js (14) + Django.

- 2026-10-27 — Phase 3.9–3.10 (web app) — quick start (js/core/onboarding.js):
  3 steps (picks → first item → widget/install), skippable, resumable
  (localStorage toojibee-onboard-v1), replaces the auto general tour; part
  tours no longer auto-start (maybeFeatureTour returns), all still in Profile
  → Tutorials (+ a Quick start row). PWA: sw.js offline shell (network first,
  copy when offline; never /api/, other sites or inside the Android app),
  registered at boot on https (app.js); install offer only after something
  was made (maybeOfferInstall), 'not now' remembered. Next: 3.11 articles.

- 2026-10-27 — Phase 3.8 (web app, Django client) — Profile → Ready-made
  plans (menu sub 'templates', js/core/templates.js): weekly study plan,
  Ramadan (official Hijri table), 30-day challenge, added as ordinary items;
  focus timer 25/5. Habits may have endDate (habitOccursOnDate; api.js maps
  end_date; kept on edit). Exam countdown = 3.3 presets. Next: 3.9 onboarding.

- 2026-10-27 — Phase 3.7 (web app) — friendly challenges: a group habit's
  data.challenge {days 7|21|30, start} (js/core/challenge.js; no backend
  change, group item data is free JSON). Form field in groupFieldHtml;
  habitOccursOnDate stops after challengeEnd; details (groupDoneHtml) show
  each member's progress, a nudge (share sheet text) and at the end a share
  card (kind 'challenge'). Next: 3.8 student pack.

- 2026-10-27 — Phase 3.6 (web app, Android) — share cards: js/core/share-card.js
  (canvas 1080px in the current palette/theme: habit streak, countdown/
  birthday, the day + occasions, my day summary). Buttons: item details
  (habit, event with kind), Occasions desk, Profile. Android: bridge
  shareImage(name, base64) + ShareFiles.kt content provider (no library,
  cacheDir/share, read-only grant), APK 1.4+; else Web Share files or .png.
  Next: 3.7 challenges.

- 2026-10-27 — Phase 3.5 (web app, Android) — Settings → Backup & transfer
  (menu sub 'settings-backup'): js/core/backup.js buildIcs/parseIcs/
  parseBackup/planImport, preview + dedupe, period only in the JSON backup
  when ticked (warned). saveTextFile(): browser download, or the new Android
  bridge saveFile(name, mime, text) (ACTION_CREATE_DOCUMENT, APK 1.4+; old
  APKs share text under 10k chars). Period export uses it too.
  tests/backup.test.js. Next: 3.6 share cards.

- 2026-10-27 — Phase 3.4 (web app) — Profile → Date tools (menu sub
  'date-tools'): js/core/date-tools.js convertDate (any of the 3 calendars,
  round-trip checked), dateSpan (days + y/m/d), age with days to the next
  birthday; tests/date-tools.test.js runs calendars.js in node:vm. Next: 3.5
  import/export.

- 2026-10-27 — Phase 3.3 (web app, Django, both clients) — event.kind
  '' | 'birthday' (yearly, past date allowed) | 'countdown' (presets
  Konkur/Exam/Nowruz): popup.js eventKindRow/applyEventKind; items.js
  eventDaysLeft/eventBadgeHtml/countdownsHtml (Occasions desk); date widget
  occ line gets the next countdowns (android.js); reminder 09:00 by default.
  Django planning 0008_event_kind. Next: 3.4 date tools.

- 2026-10-27 — Phase 3.1–3.2 (web app, Django pref, Android widget layout) —
  prayer times: js/core/prayer.js (offline, Tehran Geophysics angles, 36
  cities), prayerBlockHtml in workspace.js (Occasions desk + day sheet),
  adhan slots in notify.js, settings under Occasions, widget line `pray`
  (needs APK 1.4), tests/prayer-times.test.js. Day sheet shows every
  calendar's date. Next: 3.3 birthdays/countdowns (not started).

- 2026-10-27 — growth spec Phase 2 (web app, Android 1.3.0, PHP, Django,
  privacy pages, panel) — details per task in REPORT.md, user-facing text
  in CHANGELOG.md. Map: backups off (AndroidManifest, res/xml/*_rules);
  bridge trusts only the app's page + argument checks (AppWeb.kt,
  MainActivity.kt); app lock (MainActivity askUnlock, bridge setLock /
  lockOn); period privacy section (period.js renderPeriodSettings,
  appLockOn/exportPeriodData/deleteAllPeriodData; localOnly in
  api-php.js / api.js; discreet texts in notify.js / android.js); invite
  approval (pref inviteApprove; social.php
  tj_social_invite_needs_approval; Django services.invite_needs_approval);
  sync dot (Cloud.syncPending, header dot); forgetItemReminders
  (notify.js) + reminder health/test (menu.js reminderHealthHtml,
  Reminders.kt health/test/cancelItem); content-visibility on desks, lite
  mode without card shadows, esbuild --minify in build-site-zip.ps1;
  opt-in usage counts (js/core/stats.js, lib/stats.php, POST /stats,
  GET /admin/stats, panel Visits tab, pref statsOptIn); accessibility
  (render.js labelControls, buttons.css 44px tap areas, --primary-text
  token, #9A4F00 on light Toojibee). Zoom (2.3) skipped by the owner.
- 2026-10-26 — web app — Profile's "Connect to AI" greyed out, last, with
  a "coming soon" badge; FEATURES.aiConnect = true brings it back
  (menu.js, features.js).

- 2026-10-26 — admin panel (panel/panel.html only) — fixes found by
  opening every tab with a local mock of /api/v1/admin (example data,
  not committed): tabs wrap instead of cutting off the last ones; app
  versions showed «ناعدد» (fa() on "1.2.0") — now ver(), Latin digits;
  dates without seconds and kept on one line in the users list; the
  online dot stays beside its label; the visits legend pairs each color
  with its label; server load joined with " / " (a "·" beside Persian
  digits read as another zero); image/cover file fields are Persian
  buttons (.file-pick, filePick()) instead of the browser's English
  "Choose File"; the Hijri calendar shows the solar date beside each
  date field; article form fields aligned (short slug label); user
  handles/emails in detail views isolated (<bdi>); the users tab closes
  a previously opened user.

- 2026-10-26 — admin panel (PHP), Django admin, api.js — mobile and app
  users: each sign-in's device comes from its session's browser string
  (the app's WebView adds "ToojibeeAndroid/<version>"; no schema change).
  Dashboard card "موبایل و اپ": users in the last 30 days from the Android
  app / a phone's browser / a computer, online now with the app, users per
  app version (lib/admin.php tj_admin_device_overview). Users list: device
  column (+ «+ اپ») and a device filter, also for messages to a group
  (lib/admin_users.php TJ_SQL_APP/PHONE, tj_device_of,
  tj_admin_user_devices); user page: last device, app version, each
  device labelled. Visits: APK downloads in 30 days and per version, one
  per person per day (lib/admin_visits.php). Django: api.js deviceMeta
  signs in as platform "android" inside the app; UserAdmin device column
  and DeviceFilter (core/admin.py, test AdminDeviceTests).

- 2026-10-26.6 — web app, Android 1.2.0, Django (one preference) —
  * Smoother: occasions indexed once and kept per day (occasions.js
    occasionsIndex/occDayCache: same 713 results over 3 years, a month
    change ~12 → ~7 ms on a PC); no backdrop blur on any phone or in the
    app (index.html data-lite: Android app, pointer:coarse); the calendar
    drag draws once per frame (calendar-gestures.js attachHomeCalDrag).
  * Widgets (Widgets.kt): the period widget is offered only when the
    account has the period desk (widgetData periodDesk → component
    enabled/disabled; a placed one stays); preview pictures in the widget
    list (res/drawable-nodpi/widget_preview_*.webp from
    deploy/make-widget-previews.js + webp-widgets.py, android:previewImage);
    the calendar widget shows 1, 2 or 4 weeks by its height, the month when
    tall (widgetData weeks, weeksView; arrows move by its weeks); the
    planning widget is drawn like the app's desk (widgetData plan: events,
    tasks pinned-first/done-last, habits; section headings with counts;
    round/square boxes, ✓/✗, struck-through titles, time under the title,
    star; as many rows as fit, "+N" for the rest). Old `desk` data kept
    for APK 1.1.0.
  * Always-there notification (Ongoing.kt, channel "today", low/silent):
    today's date, what's left (tasks · habits · events) and the other
    calendars/occasions; redrawn with the widgets, at midnight and on boot.
    Settings → General "Date in the notifications" (app only; pref
    ongoingNotification, Django PREFERENCE_DEFAULTS ongoing_notification).

- 2026-10-26.5 — web app (so Android too), PHP, Django — 
  * Time picker (js/core/dropdown.js enhanceTime): every minute, hour and
    minute columns loop. A one-time task's "at a time" reminder (input
    data-base/data-span, popup.js reminderSpans) lists hours from now only,
    on past midnight up to 7 days (day labels); a later day is saved as
    notification.date and stretches the task to a range up to that day, so
    it isn't overdue first. notify.js fires it only on that day. Django
    Task.reminder_date (planning 0008 + check constraint + test); PHP keeps
    it in the synced document.
  * Browser sign-in lasts until the tab/browser closes: session in
    sessionStorage (api.js sessionStore(), also used by api-php.js; an old
    localStorage session moves over once; account cache cleared when
    signed out that way). Android app keeps localStorage.
    assets/js/buttons.js reads both.
  * Email confirmation is back: register returns {verify_required, email}
    and emails a code; login of an unconfirmed account → 403
    email_not_verified + a code (old accounts too, once). POST
    /auth/email/code → tokens, /auth/email/code/resend. PHP lib/auth.php +
    v1/index.php, Django services/accounts.py + views/urls + tests (test
    helper signs up through the code). auth.js verify-code view with a
    spam-folder note. PHP mail gets Date/Message-ID headers (SPF, DKIM,
    DMARC already in DNS).
  * Classic palette, day mode: white header, navy logo
    (assets/icons/logo-navy.svg from deploy/make-logo.js; theme.css).
  * Planning is always the first desk for an account (workspace.js
    deskKeys); its on/off switch and the settings rows for calendar dots,
    events and habits in the day plan were removed (always on).
  * Photos picked in the app become WebP (util.js imageToWebp: 1280 px,
    avatar 512 px). Site images were already WebP; only icons stay PNG.

- 2026-10-26.4 — web app, Android 1.1.0, download pages — speed: render()
  rebuilds only pages whose HTML changed (render.js setPageHtml), no blur on
  weak phones (html[data-lite], theme.css), splash + WebView pre-raster;
  reminder buttons «انجام شد» / «بعداً یادم بنداز» with ticks applied while
  the app is closed (PhoneActions.kt: hidden page as a JobService;
  applyPhoneActions in android.js; api-php.js syncNow); four home-screen
  widgets: date, month, planning desk (tickable), period ring (Widgets.kt,
  widgetData in android.js). No PHP/Django change (ticks go through the
  synced document as usual).
- 2026-10-25 — docs — this file started.
- Uncommitted in the working copy at that time (not written by this entry):
  backend-php/mcp.php and .htaccess (MCP probe, another session).
- 2026-10-26.3 — web app, PHP, Django — habit counter and timer
  (trackers.js; Habit.tracker + HabitLog.value, planning 0005).
- Android 1.0.0 — signed APK on the download page.
- 2026-10-26.2 — web app, PHP v23, Django social 0003 — group admins, group
  tiles and page, in-app confirm.
- 2026-10-26.1 — web app, PHP v22, Django social 0002 — group planning desk
  (groups.js, components/groups/, lib/groups.php, apps/social/groups.py).
- Android app added (android/).
- PHP v20–v21 — article slugs and titles.
- 2026-10-25.2 — web app, Django — repeating reminders before tasks/events.
- 2026-10-24.3 — panel, PHP v18–v19, Django Notice — admin permissions,
  user filters, messages to users.
- Older history: `git log`.
