# Interaction, payment and alarm update

The owner's latest request replaces the previous form hints/circular occasion
actions. Keep the existing identity and source data.

- A committed delete swipe queues the existing six-second Undo directly. A short
  or cancelled gesture does nothing; completion swipe and group permissions stay.
- Personal task/habit children use the same mounted, animated disclosure, with
  an accessible left chevron and a three-row scroll area. Form options show icon
  on the right in Persian and title only. Occasion actions show compact titles.
- New installment forms accept one payment amount; derive the total safely.
  Existing principals/remainders stay unchanged. Outgoing funds checks happen
  before local mutation and under the backend wallet lock, after retry lookup.
  Installment expenses have a distinct display label while remaining expenses.
- Reminder delivery is notification by default, optionally alarm. Django migration
  adds this field to each personal planning kind; PHP document sync preserves it.
  Android receives the mode in its scheduled slots; Web Push retains its normal
  notification fallback. The web foreground overlay offers dismiss/snooze/open,
  accessible focus, bounded generated sound and reduced-motion-safe logo rings.
- Native alarms use the phone default alarm sound, private notification, a bounded
  foreground service, OS-governed full-screen intent and a separate branded screen.
  Old/missed alarms do not unexpectedly ring on catch-up; owner changes clear them.

Platform sources reviewed: [Android14 behavior](https://developer.android.com/about/versions/14/behavior-changes-14),
[full-screen access](https://source.android.com/docs/core/permissions/fsi-limits),
[foreground-service types](https://developer.android.com/about/versions/14/changes/fgs-types-required),
[default tones](https://developer.android.com/reference/android/media/RingtoneManager).
Full-screen presentation is subject to device permissions; a browser cannot use
the phone's default alarm sound or guarantee alarms while closed. No third-party
runtime dependency or request is added. Real phone/audio/lock-screen checks remain
separate from Kotlin compilation and browser tests.

## Verification (2026-12-13)

- 215 Node unit checks passed, including zero/insufficient local funds, exact
  installment schedules, stable disclosure IDs and Android alarm bridge guards.
- 55 Django planning/finance tests passed with SQLite, including reminder-mode
  validation/round-trip and atomic funds/idempotency checks.
- Local Chrome: 16 checklist combinations and eight RTL/theme/width cases passed
  at 360/1280px in fa/en and light/dark. Mouse/touch committed swipes go directly
  to Undo; short/cancelled swipes stay harmless; three-row lists remain mounted.
- Browser alarm checks passed: preview logo, title, focus trap/restoration,
  reduced motion, dismiss, notification-disable cleanup, saved/reloaded delivery
  and scheduled alarm slots. No page errors or external requests were observed.
- Installment browser check passed: each-payment1000 ×3, creation does not move
  funds, first payment1000, single ledger entry and progress after reload.

PHP runtime is unavailable locally; changed PHP files require server-side lint
and integration verification before a future API deployment. The main host and
API have not been deployed. Phone audio, lock screen and battery-policy behavior
require a real Android device; compilation does not establish those outcomes.

The final Android debug build passed (`assembleDebug --offline`), including the
last editor/occasion row fixes. Verified all36 embedded SHA-256 prefixes,
packaged alarm boot and local browser preview. Artifact:
`dist/toojibee-1.7.0-debug.apk`, SHA-256
`5bc602531bdb65c65d19ee4305286b91a6f31ea46200207227df8d278f5c675d`.
Task pin/context-menu/long-press, ten-child save and occasion actions also passed
the eight-case browser matrix. Fixed a preserved Add button whose hidden
attribute was overridden by display CSS; its ten-child cap now hides visibly.
