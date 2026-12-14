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
