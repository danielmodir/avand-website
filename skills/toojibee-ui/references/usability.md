# Owner's UI robustness requirements (2026-12-15)

Use the established Toojibee themes and compact capsule system. Avoid arbitrary
purple gradients, excessive padding and decorative emoji substitutions; preserve
intentional user-selected palettes and existing local icons.

- Text input must stay visible above the phone keyboard in sheets and forms.
  Observe the visual viewport as well as window resizing, and keep scrollable
  form bodies flexible. Never disable pinch zoom or counteract it with a layout
  resize. Android adjustResize is helpful but does not prove iOS keyboard behavior.
- Keep finger targets usable (44px for primary form/icon actions) without making
  the decorative icon itself large. Invisible hit areas must not overlap adjacent
  actions. Labels and editable text must remain readable and grow with text size;
  allow controls to wrap rather than clip at 200%. Preserve compact normal layout.
- Use localized structural skeletons only during real loading. Keep empty states
  distinct from loading and give new users an obvious next action. Do not restore
  nested empty Habit sections or verbose hints the owner explicitly removed.
- Submit locks and backend idempotency remain mandatory for sensitive actions.
  Reference caching is public-only; retain owner/session separation for private data.
- Unknown server error messages, stack traces and password-validator internals
  never become UI copy. Map allowlisted codes to local text, use a clear fallback,
  show errors near the relevant form and preserve the draft for correction.
- Existing tap/selection feedback should remain consistent, short and restrained;
  respect reduced motion. Do not add a different motion style to every feature.
- Preserve preferences, explicit false/zero values, future valid fields and saved
  widget layouts through reloads and upgrades. Merge defaults rather than resetting
  user state. Flush pending offline saves on pagehide/background only after restore;
  never write another account's server-backed session into offline local data.
  Keep the startup preference copy aligned when editors change prefs directly.
- Verify Persian/English, light/dark, 360/1280 widths, 200% text, empty/new-user
  flow, immediate background/reload, error injection and keyboard geometry. Label
  a simulated visual-viewport test honestly; physical-device verification is separate.

For each checklist, record actual fixes, already-covered behavior and any remaining
limits. This policy does not authorize resetting profiles, adding sample personal
records to a real account, changing the brand, or deploying the main host.
