---
name: toojibee-ui
description: Apply the Toojibee owner's established Persian app UI preferences when changing its widgets, friends, forms, menus, workspace capsules or request reliability. Use only for the Toojibee project.
---

# Toojibee UI preferences

Read `docs/CHANGES.md` first. Use the existing source capsules in Finance,
Habit Tracker and Calendar as visual references; inspect their current CSS
instead of copying an old screenshot. Later explicit user corrections override
these preferences. This skill does not authorize publishing or API changes.

- Design Persian content from the right: avatar and identity together, labels
  right-aligned, opposing actions on the other side. Isolate IDs, dates and
  monetary number/unit order instead of mirroring their characters.
- Favor floating capsule frames using the current theme's soft surface, subtle
  border and XL/full radius. Avoid black outer bands, nested decorative boxes,
  and empty minimum heights. Match source widgets to their in-app counterparts.
- Profile is the first swipeable desk by default; the toolbar avatar quickly
  returns along the pager. Retain the former overlay through Settings. Normal
  widgets default to no extra frame, with a small muted source-desk title and
  disclosure arrow. Persist each disclosure; hiding titles or enabling frames
  restores visible contents. Offer frames in the editor and respect Save/Cancel;
  existing Finance capsules never receive a second frame. In edit mode show a
  temporary frame/title and quiet edge targets. Whole-surface hold lifts
  a widget, edge drag snaps its size, and a fixed Save capsule becomes a muted
  Delete drop zone during movement. Scroll near viewport edges while dragging;
  stop on release/cancel/navigation/account change. Preserve source records and
  provide keyboard equivalents and Undo for removing a display widget.
- Frame titles sit in a clean gap along the upper edge. Mask just the stroke
  under the title with the adjacent surfaces; a transparent label must not let
  the border cross the letters. Keep secondary labels muted.
- Keep lists contiguous with faint divider lines. Group related summaries into
  compact rows; use the shared height tokens so Finance and Habit reports agree.
- Share sits by a section title/edit icon, not as a repeated labeled button at
  the bottom. Close, edit, settings and movement actions are icon-only with
  accessible names and usable touch targets. Date/repeat/reminder form pills
  show icon on the right and a short title on the left in Persian, without
  redundant explanatory text.
- One-button chooser menus overlay content and stay attached to their trigger;
  never add layout padding to push following content away. Their items share
  capsule dimensions and a quick stagger rising from the trigger. Respect
  reduced motion and use the same timing for equivalent controls.
- Scrolling over a widget must scroll its list or continue into the page at
  its edge. Do not trap vertical gestures with overscroll containment. Reserve
  pointer capture and `touch-action:none` for explicit drag handles. Cancel a
  press-and-hold action as soon as the user begins scrolling.
- Selection is visible as a checked circle, with an animated contextual action.
  Keep tap, hold, scrolling and keyboard interaction distinct. A destructive
  swipe uses the existing six-second Undo; do not reveal another Delete button.
- Use only existing local icons, fonts and semantic theme tokens. Verify actual
  touch/wheel behavior, clean title gaps and readable content in fa/en, light/
  dark, all palettes affected, at 360px and 1280px. Preserve sensitive-data masks.

Record future confirmed design corrections here, scoped to this app. Do not
turn one-off geometry feedback into a universal numeric rule for unrelated UI.

Use the approved appearance redesign: near-white light canvases and near-black
dark canvases across all eight palettes. Use accent colors for state and actions,
faint dividers for lists, and one thin frame for summary capsules. Avoid colored
layers around capsules and wrapping the toolbar pill in another surface. Keep
the desk heading and toolbar still during normal scrolling. Calendar-only resize
gestures move the heading with the calendar, and Profile remains an animated pane.

Owner correction,2026-12-18: occasion reminders are singular. Use the task
reminder's two top Alarm/Notification buttons, with no nested editor frame or
native delivery select. Keep the chosen clock on the occasion action, never
append it to the notification body. Calendar marks use a small bookmark,
not a star. The compact calendar title grows and moves into the expanded
heading while the grid unfolds; two-row mode must not keep the compact title
pinned. Desk navigation, including Profile return, needs a deliberate eased
start and stop rather than a quick flick. Create depth through distinct canvas,
card and overlay surfaces as well as shadows; same-color outlined cards alone
were rejected as too flat. Preserve the palette and contrast in both themes.

Finance transaction rows use the same hold menu as tasks, including right-click,
keyboard access and six-second Undo. Cancel holds on scrolling. Deletion reverses
account balances and linked payment state through the private durable queue and
both APIs; it must never be only a hidden row or leak into general sync data.

Use a transparent compact calendar label with an outline gap instead of an
opaque strip over day circles. Keep workspace dots/title above the scrolling
pane. Habit goal fields may have a short muted explanation when requested.

Friends use a single net balance capsule (confirmed remaining receivables minus
debts), with creditor/debtor/settled labels and a neutral masked label. Group
splits belong beside the other bottom creation actions, with their composer
above the dock. A long selection hold must stay selected on finger release,
and selection must not move the row under the finger.

Selection replaces the People/Groups tab row without shifting peer rows. Keep
workspace and calendar surroundings on the prior surface-solid canvas, with
only the calendar capsule sticky during whole-page overflow. Navigation dots
are small and close together. Desk edit/share use thin outline icons with no
hover fill. Compact the widget layout after deletion, animate into the Delete
target, and keep the Save dock comparable to the toolbar size.

Widget editing supports all four edges without thick decorative side bars. New
ordinary widgets are 2×1, circular charts 1×1; a small Habit widget keeps only its
ring. Preserve explicit saved sizes. The + picker is an anchored translucent
dark shelf with search and horizontally scrolling visual previews/names. Keep
Save borderless and animate Undo entry with its original countdown deadline.

Task/Habit personalization has four explicit priority levels with readable
semantic color/on-color pairs. Events use their own selected color on the
physical right edge. Offer eight local filled vector stickers next to the title.
Calendar activity indicators default to one inward ring per scheduled task,
or event; habits have no calendar marks. Keep the prior dot/color/section/overlay styles selectable.
Every small section label can collapse its contents with reduced-motion-safe
animation. Use previous theme-aware app logos without an added cream backing.
Profile keeps pager animation without a calendar, dot or chooser entry. Keep
workspace headings outside vertical pane scrolling; calendar resizing may move
them. Management shows two cards per row without the active-desks heading.
Finance display may use rial or toman without converting stored ledger values;
unit text is small, muted and slightly below the amount baseline. Installments
use less-rounded cards and circular paid-progress by default. Public price
widgets retain source/time/stale state; weather location is explicit opt-in,
city-scale and never part of synced preferences.

For submit locks, duplicate-safe operations, search debounce, reference caching
and empty API values, read [interaction and data requirements](references/interaction-and-data.md).
Keep later owner prompts that establish reusable behavior in that reference;
keep one-off visual corrections scoped in this file.

For loading, caching, pagination, query/render budgets, optional diagnostics and
infrastructure decisions, read [performance requirements](references/performance.md).

For keyboard/zoom, readable targets, empty states, friendly errors and preserving
preferences, read [UI robustness requirements](references/usability.md).

For alignment, metadata, palette shades/shadows, focus, motion, viewport units and
code typography, read [visual-quality requirements](references/visual-quality.md).

For privacy/terms, storage consent, minors, verified business details, deletion,
licenses and accessibility, read [privacy and accessibility requirements](references/privacy-and-accessibility.md).

Management cards must remain separated in RTL: border-box sizing, wider grid
gutters and enough height for descriptions and switches. Show small muted
equivalent dates below calendar headings, controlled in Calendar Settings.

Owner review11–20,2026-12-18: task/habit rows and children have only a faint
bottom separator. Occasion source labels are secondary. Finance dates match
ordinary input fields, use the internal picker and default today. Transaction
Edit/Delete share one horizontal capsule. Merge debt/receivable summaries into
one signed net status beside the installment summary. Installment square cards
stand independently, with the same donut treatment as habit summaries.

Owner review21–30: keep title inputs free of a rectangular focus frame; retain
the focus underline. Date controls show their label until explicitly picked,
even when the internal default is today. Use a single folded-sticker trigger,
an anchored animated popup whose tip meets that trigger, and no duplicate
sticker strip in customization. Customization is a capsule. Reveal Add child
and the next plus with a soft downward entrance only on visibility changes;
typing further characters must not restart it. Respect reduced motion.
