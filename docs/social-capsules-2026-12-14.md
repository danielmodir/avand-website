# Friends, group splits and capsule update — 2026-12-14

Release web assets: `2026-12-14.2`. Android test package: `1.7.1`, code12.
Only the GitHub Pages test deployment is authorized now; main host/API remain
deferred. PHP execution must be verified before a future API deployment.

## Requested UI changes

| Request | Result |
|---|---|
| Profile sharing | Icon beside the My desk pencil; removed the bottom labeled button |
| Profile actions | Theme, Settings, Edit in that order |
| Friends dock | Removed its outer border/background; compact capsule actions remain |
| Friends list | Subtle divider token; username/code beside avatar, selection on the opposite side |
| Search | Persian placeholder `جست وجو....`; search behavior unchanged |
| Workspace menu | Full-radius items, quick stagger from bottom, reduced-motion alternative |
| Finance menu | Matching items, overlay without flow padding, viewport-fit and scroll anchoring |
| Friend selection | Hold/right-click selects; tap toggles additional friends; animated New group action opens existing picker with selections |
| Friend summary | Approved remaining amounts matched by peer ID, never by display name; masked amounts and account boundaries retained |
| Shared work | Own capsule under that friend's balances, with tasks/habits/events and existing completion controls |
| Capsule sizes | Wallet and debt rows compacted with faint debt borders; Habit overview matches their combined row heights/gap |
| Reusable preferences | `skills/toojibee-ui/SKILL.md`, validated and installed in local Codex skills |

## Group bills

Every current member can propose an equal split including themselves, selecting
at least two and at most30 current members. Whole-toman shares use a deterministic
remainder so their sum is exact. Each non-payer share starts pending. Only that
recipient can accept or reject it; terminal decisions and client IDs are
idempotent. Acceptance uses the existing durable social approval/Finance ledger
path, producing payer receivable and recipient debt without an account transaction.
Accepted obligations survive group deletion; pending/rejected shares never count.

The local demo mirrors proposals into account-scoped storage for actual recipient
review; it does not silently accept for another user. Two pending bill examples
are seeded only in the opt-in isolated examples sandbox. Real APIs use member
UUID/public IDs, while account/storage guards use the profile's TJ display code.

API: `GET/POST /groups/{id}/splits`,
`PATCH /groups/{id}/splits/shares/{shareId}` with an accept/reject decision.
PHP schema40; Django social0009. No Finance schema change or account-balance write.

## Verification

- 222 Node unit tests passed, including real online member IDs, stale account
  responses, storage rollback, exact shares, consent/idempotency and peer summaries.
- 49 Django social/finance tests passed with SQLite, including ordinary-member
  proposals, outsider/left-member denial, rejection, retries, durable repair and
  surviving confirmed obligations after group deletion.
- Chrome social workflow: hold/cancel, multi-select, group create, pending split, recipient UI acceptance, opposite obligations after
  switching back to the payer, no balance mutation, friend/shared-work capsules, profile action order, search,
  overlay layout, stagger and matching summary heights.
- 48 social theme/language/width combinations and eight existing responsive UI
  cases passed at360/1280px in fa/en and light/dark. Reduced motion, page errors
  and external requests were checked. Visual review also caught/fixed a shrinking
  shared-work frame and clipped bill title.
- New skill passed the bundled `quick_validate.py` using the backend virtualenv.

PHP runtime is unavailable locally; PHP execution and the undeployed APIs are
not claimed as live-tested. Existing main-host configuration remains untouched.

Packaging now preserves app-specific desk/finance/habit summary tokens from
`assets/css/tokens.css`; the earlier spacing/radius-only filter dropped their
heights and the habit completion outline. This is verified against the actual
minified package, not just the individual source stylesheets. The exact
«ساخت گروه» action label is shared by the contextual action and its accessible name.

Final debug package built successfully with `assembleDebug --offline`:
`dist/toojibee-1.7.1-debug.apk`, SHA-256
`dbd005a4b7d7b4419ea435c96e754163f7e6df08326deeec02df5a4f6f5182f2`.
All36 embedded app-file hash prefixes were verified. The full social UI flow,
recipient approval/account switch and48 theme cases also passed against the
actual minified stage. No physical-device install or main-host/API deployment.
