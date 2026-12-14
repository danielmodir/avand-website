# Performance requirements confirmed by the owner (2026-12-15)

Apply these to Toojibee and future changes in this project. Diagnose the actual
route, query and rendering cost first. Preserve the vanilla frontend, offline
operation, slow-network audience and zero third-party runtime requests.

- Reuse the interaction/data policy: immediate submit locks, durable backend
  idempotency, 350ms search debounce, owner-scoped in-flight deduplication and
  versioned public-reference caching. Never cache private responses as references.
- Time out complete response consumption, including JSON and private photo
  bodies. A timeout does not prove a write failed: reconcile/retry with its
  original operation ID, never create a second payment automatically.
- Show a localized accessible skeleton during real asynchronous loading. Respect
  reduced motion. Keep direct interactions responsive; coalesce background
  invalidations and memoize only within a render pass to avoid stale state.
- Bound large API reads and initial DOM size. Finance uses owner-scoped stable
  date/ID cursor pages; totals always cover the entire ledger. Batch related
  entries and select required columns. Test query counts, ties, isolation and
  page continuity. Progressive rendering is not full list virtualization.
- Prefer existing local SVG/WebP assets; lazy-load below-fold thumbnails and
  decode asynchronously. Do not lazy-load the logo/hero/LCP image. Ship only
  active licensed self-hosted fonts; preserve historical source assets.
- Split optional features when useful. Diagnostics loads lazily only after
  explicit consent and only for the existing own-server statistics service.
  Send coarse allowlisted numeric performance buckets, never URLs, element
  content, identity, financial or period data. Default off; opt-out clears samples.
- Keep public static caching and private no-store distinct. Enable compression
  only where the actual host supports it; preserve Vary: Origin/Accept-Encoding.
- CDN, Redis, queues, database pools/indexes, OpenTelemetry, load balancers and
  server placement require a measured need and real infrastructure. Do not add
  unused dependencies or external services merely to check a list. A persistent
  DB connection is not a pool; coarse browser metrics are not distributed tracing.
- Static marketing output already serves the SSG purpose; do not introduce a
  framework solely for SSR. AI streaming applies only if an actual chat UI exists.
- Verify slow mobile networking and CPU conditions, both languages/themes and
  packaged output. Record raw before/after evidence and variance. Local tests do
  not establish production capacity, host compression or physical-phone behavior.

Maintain a per-request checklist separating implemented, pre-existing,
conditional and inapplicable items. Retain unmet deployment dependencies honestly.
