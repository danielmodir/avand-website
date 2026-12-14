# Owner requirements: interactions and API data

Applies to Toojibee implementation and future design prompts. Keep additions
here as the owner supplies them; later explicit corrections supersede earlier
ones. Read the actual implementation map in `docs/CHANGES.md` first.

- Sensitive submit/save/send/financial actions lock synchronously until their
  operation resolves or fails. Guard the logical operation as well as the DOM
  button so re-rendering cannot bypass it. Restore usability after errors and
  isolate pending work by account. Offline success means a durable local save,
  not an unconfirmed claim of server acceptance.
- Backend duplicate safety is separate: use stable operation IDs, owner-scoped
  uniqueness, payload conflict detection and transactions. Retries reuse their
  ID; distinct intentional operations get distinct IDs. Never rely on button
  disabling alone or cache all POST responses as a substitute for atomic writes.
- Server search waits for a short typing pause (current shared delay 350 ms).
  Ignore IME composition and stale/out-of-account replies. Explicit Search or
  Enter may run immediately. Local search need not incur a network delay.
- Cache only suitable public reference data with explicit version/expiry and
  shared in-flight loads. Keep account/profile/finance/friends responses out of
  this cache. Preserve update invalidation and recovery when storage/network fails.
- Follow a documented field contract: omission leaves a PATCH field unchanged;
  null clears a nullable value; empty text clears an optional text value only
  where supported. Undefined is client-only, omitted in object JSON, and invalid
  in transport arrays. Do not blanket-convert empty strings: local form/legacy
  sync documents have their own schema. Reject non-finite numeric values.

Current transport implementation and endpoint coverage:
`docs/API-INTERACTION-CONTRACT.md`. Extend that contract and meaningful tests
when adding routes, rather than inventing a second transport helper.


## Real-user failure scenarios (owner, 2026-12-14)

Use these as regression scenarios when changing affected flows:

- Duplicate submit plus lost acknowledgement: replay the same durable operation
  ID and reconcile its recorded result; never generate a fresh payment ID just
  because the network failed. Test both the local queue and backend ledger.
- Email identity follows this app's existing case-insensitive policy. Preserve
  plus-tags, dots and relay aliases; do not strip/merge them to guess identity.
  Accept Apple aliases as addresses without claiming Sign in with Apple exists.
- Preserve apostrophes, Unicode and punctuation in names. Escape at HTML output
  and bind SQL parameters; do not alter people's names as a sanitization shortcut.
- iPhone photos: decode/convert where the browser supports the input, otherwise
  explain how to choose JPEG/PNG. Never save an undecodable HEIC or broken data
  URL as a successful image. Ignore stale photo callbacks after navigation/account changes.
- Password reset tests cover queued mail, actual local backend delivery, code
  exchange, expiry/reuse, password change, old-session revocation and new login.
  A provider returning zero deliveries is failure. Local tests do not establish
  SMTP inbox delivery, spam placement or Apple's relay sender configuration.
- Test date-only values and wall-clock reminders in multiple zones and across
  DST changes. Date-only values stay dates; instants carry a zone/UTC offset.
- Account/data deletion must stay discoverable. Show actual immediate versus
  scheduled deletion behavior; do not claim data is already purged when merely
  scheduled. Do not invent legal retention periods or remove another party's
  records without an agreed policy.
- Load tests are isolated and bounded. Record workload, concurrency, failures,
  latency, cache and database/server profile. Preserve failing baselines. Ten
  thousand total requests are not proof of ten thousand simultaneous users.
  Production capacity requires the actual deployment and database resources.

Evidence and open deployment checks: `docs/qa/real-user-scenarios-2026-12-14.fa.md`.
