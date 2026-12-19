# Profile launcher editor — 2026-12-14.3

This test release implements the latest eight browser annotations and seven widget-editor requests. Main host/API deployment remains deferred.

## Behavior

- Workspace dots sit beside the caption; the caption stays outside the scrolling desk pane. Persian title starts at the right. The area outside the calendar capsule is transparent. A notch in the compact outline replaces the opaque title strip, so day circles are not covered.
- Personal event cards use the occasion card surface, title typography and spacing, retaining event details/context actions.
- Weekly/monthly habit goals have brief localized help. Sample data is opt-in (`?examples=1`), isolated from personal storage and API accounts. It covers the active desks, Profile, Friends, group work/splits and installments. Unchanged fictional dates roll forward; edits and financial history are preserved. Fresh counter/timer examples have no competing checklist; walking has partial checklist progress.
- Normal Profile widgets have no decorative outer header/frame. Source capsules remain visible. Editing adds temporary frames/titles and side grips; a 420 ms whole-widget hold lifts the card, and moving before hold cancels to ordinary scroll.
- Supported sizes snap through the existing responsive layout model. A fixed Save dock becomes a gray Delete target during movement. Edge autoscroll stops on release/cancel/navigation/owner change. Delete removes only the display widget, with six-second Undo. Source data stays intact.
- Keyboard: Space lift/drop, arrows move, Shift+arrows resize, Delete remove, Escape cancel. Content is inert only during editing to avoid accidental source actions.
- W10 debt/receivable capsules have eye actions. W11 has no per-widget hide control in Profile. App lock/discreet mode and saved native launcher privacy still apply; no silent sensitive native reveal.

## Verification

- Node: 229/229 passing, including isolated examples and preference/privacy regressions.
- Launcher browser suite: actual touch/mouse hold, reorder, edge resize, scrolling, Delete/Undo, fixed dock, save/reload, cancellation, autoscroll stop and owner cleanup. Eight fa/en × light/dark × 360/1280 cases, RTL left grip and native cycle privacy.
- Widget theme/scroll suite: 48 language/palette/mode/viewport cases, real touch and wheel scrolling, overflow handoff and edit-mode scrolling. No page errors or external runtime requests.
- RTL regression: eight language/theme/viewport cases, profile save, form pills, subhabit progress, period calendar modes, share content, reduced motion and chooser anchoring. No page errors or external requests.
- Workspace browser suite: dots, fixed caption, calendar outline/transparency, event/occasion appearance, goal help and populated fixtures.

The same launcher and workspace browser suites also pass against the minified site/Android web bundle. Packaging/publication checks are recorded below after the final build. Native drag/launcher widgets require physical-device validation; browser automation covers the in-app editor.

## Test package

Android debug 1.7.2/code13 built offline; all 36 embedded manifest file hashes verified. Asset/partial version is 2026-12-14.3. APK SHA-256: `361aa54c3ed422d65026527370da0e4ba932d281dca884e5cc59903c89f5aedd`. Not installed or added to marketing downloads. GitHub Pages test publication uses the approved preview branch. Main host/API remains deferred.
