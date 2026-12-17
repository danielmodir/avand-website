# Interaction and API contract

Owner-approved requirements, 2026-12-14. Applies to the web app and its Android
WebView assets; API changes are implemented in PHP and Django, not yet deployed
to the main host. Marketing contact/order/payment features are not invented.

## Shared client policy

Account deletion (owner decision, 2026-12-15) has no grace period. Django
`POST /auth/account/deletion` returns `200 {deleted:true,deletion_pending:false}`
after immediate cleanup, or `202 {deleted:false,deletion_pending:true}` if access
is blocked but cleanup needs retry. No `purge_on` date is returned. Signing in
cannot cancel a pending purge. The UI distinguishes pending cleanup from success;
its legacy date handling remains for older deployed APIs. PHP retains its
existing immediate-delete response. Backup and recipient copies are outside the
live-account deletion result; their retention is not claimed to be immediate.

`demo/js/services/request-policy.js` loads before both API clients. Identical
in-flight requests share one promise, scoped to backend, owner and session.
This prevents parallel duplicate requests, not later intentional operations.
401 retry stays inside the same operation. Queued private sends and received private responses reject after an owner switch. Multipart uploads and raw response
streams keep their existing separate paths; a Response body cannot be consumed
twice. Sensitive popup submission also locks its control synchronously;
Profile save has an owner-scoped logical guard and ignores completion after an
account switch. Existing Finance/auth/group/friend form guards remain in place.
A local save may complete before remote sync: the existing offline queue and
stable record IDs are retained, with no false server-success promise.

## Durable server duplicate safety

| Operation | Existing/new protection |
|---|---|
| Group creation | Names use the shared 60-character limit. New optional `clientId`, 1–80 ASCII alphanumeric/underscore/hyphen characters. New UI retains it in the current draft on network failure. Owner-scoped unique key plus original normalized payload hash; replay is 200 with the same created ID, different payload is 409 `idempotency_conflict`. First creation is 201. Legacy clients without ID remain compatible. |
| Friend activity and debt proposal | Existing connection/sender/client ID uniqueness, payload comparison and transaction; confirmed debts are recorded once. |
| Group split proposal/acceptance | Existing stable client ID, payload conflict and locked approval/ledger transaction. |
| Account creation / money transactions / installment payments | Existing client/request IDs and payload-bound financial transaction guards; retain these, including offline queue IDs. |
| Planning and settings | Existing record UUIDs, upserts and version checks; retries preserve their original record ID. |
| Sign-up / refresh | Existing unique account identity and shared token-refresh operation. |

Group replay does not rename/recreate an edited group. `clientId` is not a
permanent tombstone after a group is deleted. Do not replay old group creation
IDs after deliberate deletion. PHP schema41 adds nullable group creation ID/hash
and uniqueness; Django social0010 mirrors it. Neither migration changes balances.

## Search

Friend search and username availability use the shared 350 ms delay. Friend
search ignores composition input and stale responses; replies are checked against
the authenticated owner. Explicit Search/Enter runs immediately. Toolbar search
is local and remains immediate. Search/people responses are not reference-cached.

## Public references

Calendar API years and official Hijri-month starts use a 24-hour public cache.
Self-hosted occasion rules, Hijri starts and occasion descriptions use URL plus
asset version and the same expiry. Concurrent loaders are shared, fresh entries
survive reload, and storage failure falls back to bounded memory caching.
Expired entries are fetched again. The obsolete unversioned occasion preload is
removed. No private API response enters this cache; existing owner-scoped offline
stores and sensitive-data protections remain separate.

## Empty values and JSON

- Missing/undefined object field: omitted from JSON. In PATCH, leave unchanged.
- `null`: no value / clear a nullable date, time or relation where its route allows it.
- `""`: optional text explicitly empty, or legacy local form state. Never substitute
  it for a nullable transport date. Required strings remain server-validated.
- `false` and `0`: meaningful values, never removed by truthiness conversion.
- Undefined array entries and non-finite numbers: reject before sending JSON.
- Friend-activity creation: absent/blank optional `date` becomes `null` in both
  clients. Both APIs return `date:null` when unset. Servers continue accepting
  legacy blank dates on input. Local/offline documents retain their existing schema.

A different route's optional field follows its serializer contract; do not
recursively rewrite arbitrary nested strings or personal sync documents.

## Verification

Node policy tests exercise coalescing, owner isolation, rejection recovery,
expiry/reload cache behavior, storage failure, personal-data cache exclusion,
empty-value semantics and synchronous action locks. Browser cases exercise
actual typing, IME input, stale responses, repeated task-submit clicks and
calendar reloads. Django tests replay group creates, conflict on changed payload,
isolate owners and preserve subsequent group edits; existing financial/debt tests
cover their durable IDs. PHP has a matching SQLite endpoint test.
# Performance additions — 2026-12-15

Both API adapters apply a deadline to complete JSON response consumption: GET
15 seconds, mutations 30 seconds, file/multipart operations 60 seconds. Refresh
has its own 15-second deadline. Private Django photo Blob consumption is inside
the deadline and retains the owner check. A timeout has `request_timeout` and
`unknownResult: true`; it must not trigger a new financial operation ID. Existing
pending operations reconcile/retry under the original durable key.

`GET /finance/state` accepts `limit` (1–100, default 100) and `before_id`. Ordering
is `occurred_at DESC, id DESC`; the anchor must belong to the caller. Metadata:
`transaction_page: {limit, has_more, next_before_id}`. Balances always aggregate
the whole owner ledger, independently of page size. Invalid input returns 400,
missing/foreign anchors 404. PHP and Django share this contract. The UI starts
with at most 100 ledger rows and exposes an explicit Load more action.

Django private API responses default to `Cache-Control: no-store`; public calendar
responses retain their explicit one-hour cache. Gzip preserves both CORS and
encoding Vary headers. PHP already uses no-store for private JSON responses.

Optional performance diagnostics reuse the PHP opt-in anonymous statistics path.
Only fixed LCP-candidate/render-duration bucket names are transmitted; no content,
URLs or identifiers. The module is fetched from the app origin only after consent.
This does not constitute a complete Core Web Vitals or distributed-tracing system.

## Personalization and public widgets (2026-12-15.7)

Tasks and habits accept `priority` (integer 1–4, default4). Tasks, habits and
events accept `sticker` (`""`, `cake`, `book`, `star`, `heart`, `gift`, `work`,
`music`, `leaf`; default empty). Omitted fields on an update preserve their
values. Events retain their existing optional HEX `color`. Django planning0016
adds the five columns; core0014 admits `classic-1` and `classic-2`. PHP preserves
these additive fields in its existing JSON document and validates their types;
group JSON writes apply the same decoration checks. No PHP schema bump is needed.

Boolean display preferences (camelCase on PHP/client, snake_case on Django):
`calendarItemRings`, `calendarSecondaryDates`, `itemPriorityColors`,
`eventRightBorder`, `collapsibleSections`, `profileAsDesk`, `installmentRing`,
`financeInRial`, `widgetFrames`, `widgetSourceTitles`. The two false defaults are
`financeInRial` and `widgetFrames`; all others default true. Rial conversion is
presentation only; financial inputs/ledger still explicitly use integer toman.
The display widget document keeps schemaVersion1, allows thirteen unique types,
and admits the boolean widget setting `collapsed`. W12 (public markets) allows
S/M; W13 (weather) allows only S. No coordinates belong in the synced document.

Public, unauthenticated server routes used by `live-widgets.js`:

| Route | Response |
|---|---|
| `GET /public/market` | `{items:[{id,price_toman,updated_at,stale}],source,source_url,stale}`; ids USD=`usd`, EUR=`eur`, silver999/g=`silver-999`, gold18K/g=`gold-18k` |
| `GET /public/weather?lat=…&lon=…` | `{temperature,code,updated_at,source,source_url,stale}`; Celsius and WMO weather code |

Both implementations call only fixed HTTPS providers from the server. Market
cache: ten minutes; city-scale weather cache: fifteen minutes; bounded cache of
128 public keys and at most one-day fallback, explicitly flagged stale. Data
keeps provider timestamps. Invalid coordinates return400; unavailable providers
return503. Weather HTTP responses use `no-store`; market may cache for60s.
Open-Meteo commercial access requires the server-only `OPEN_METEO_API_KEY`
environment value, or PHP config `open_meteo_api_key`. Never send it to the client.
The loopback-only preview server may use the noncommercial weather endpoint.

Location is acquired only on explicit user action, rounded to0.1° before the
request, held only for that page/account, and cleared when the owner changes.
Late geolocation/network completions are ignored after an account switch.
The Android visible WebView requests foreground coarse permission for the
trusted app origin only; hidden PhoneActions views keep geolocation disabled.
Production access logs should redact weather query strings; the preview already
does. No private finance/account data enters either public route or its cache.
## Owner corrections, 2026-12-18

`POST /finance/transactions/update` (PHP and Django) accepts `request_id`,
`amount_toman`, `note`, `occurred_at` and `expected` containing the prior amount,
note and timestamp. Under the owner wallet lock, an already-applied result is
successful; a different prior snapshot returns409. Normal income/expense amount
edits update their ledger entry atomically and enforce account/wallet limits.
Linked installment/debt/recurring payments allow metadata edits while preserving
their amount and payment relations. Creation payload hashes stay unchanged for
delayed retries. Both clients use the private Finance queue's `transactionUpdate`.

Planning0017 adds habit/event `photos` arrays (maximum three validated attachment
data URLs). Task attachments retain the existing authenticated private file API.
Planning uploads accept re-encoded images, PDF and Office containers; documents
are served with attachment disposition, no-store and nosniff. The frontend keeps
original filenames in encoded data-URL name parameters, supports removal and
waits for selected files to finish reading before submission. No third-party
storage or runtime requests were introduced.
