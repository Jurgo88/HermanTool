# Rental Platform — Agent Instructions

## What this project is
Asset Lifecycle Management platform for a tool rental business in 
Slovakia. Pilot: ~200 assets, 1 owner + 1 employee, B2C, Slovak 
market. Architecture is designed multi-tenant in the model, 
single-tenant in operations.

## Source of truth
The architecture specification in `/docs/architecture/` is 
NORMATIVE. Read it before implementing anything non-trivial.

- Part 1 — domain, boundaries, Ubiquitous Language, principles P1–P8
- Part 2 — user types, workflows W1–W11, event catalogue
- Part 3 — functional (FR-XX) and non-functional (NFR-XX) requirements
- Part 4 — risks, technology decisions, ADR log (D-01…D-60)
- Part 5 — independent review findings (F1–F12)
- `docs/reviews/implementation-review-2026-08-04.md` — implementation
  review findings (IR-01…IR-13), reconciled in Part 4 §16.2
- `docs/design/interface-design-foundation.md` — presentation and
  interaction layer, decisions promoted to Part 4 §16.3 (D-43…D-53)
- Part 4 §16.4 — Rent Star catalog: PowerSource, UseArea, Accessory,
  S-02 detail + calendar, public identity, pilot import (D-54…D-60).
  Catalog data under review: `docs/catalog-source/pilot-catalog.csv`
- Part 4 §16.5 — launch questions answered: IdentityEvidence retention
  365 days, legitimate interest (D-61, resolves OQ #2)
- Part 4 §16.6 — client feedback 15 Nov 2026: CompatibleAssetType,
  statistics, AI recommendation, OnSitePayment, Delivery/Collection,
  hourly rental (D-62…D-67). Discussion in
  `docs/client-feedback/2026-11-15-poziadavky-klienta.md`
- Part 4 §16.7 — pickup reminder the day before the start (D-68,
  answers OQ #7 for FR-41); D-17 stands for NoShow
- Part 4 §16.8 — retention for the privacy notice: Customer records,
  Delivery address, ConditionReport photos 3 years after Settlement,
  marketing-consent record 3 years after withdrawal (D-69, OQ #27),
  backups 90 days (D-70, OQ #3), EU data location (D-71); a declared-lost
  Asset re-anchors its Customer's clock at the declaration (D-72)
- Part 4 §16.9 — the pilot launches without online payment: Reservations
  paid on site only (D-73); Stripe stays built behind
  NUXT_PUBLIC_ONLINE_PAYMENT_ENABLED, off by default, enforced server-side
- Part 4 §16.10 — Delivery and Collection as one service priced from the
  road distance via Mapy.com (one-way km × rate, max distance) (D-74,
  supersedes D-66's zone and "no maps provider"); NUXT_MAPY_API_KEY
- Part 4 §16.11 — the Customer picks a requested time for Delivery and
  Collection, 08:00–17:00 in 30-minute steps, confirmed by phone (D-75);
  `time_window` derived and kept until a contract step
- Part 4 §16.12 — hourly rental built (D-76): the D-33 holds counter by
  30-minute slots (48 per day), opening hours/buffer/minimum as Tenant
  settings, hourly rate per AssetType, 1-hour minimum, on site only;
  `asset_type_day_holds` mirrored by a trigger until a contract step
- Part 4 §16.13 — late return of an hourly Reservation (D-77): past the
  10-minute tolerance every started hour from the reserved end, at most the
  day rate per started late day; attested like an OnSitePayment, never from
  the deposit; Settlement refused until attested; same-day return to pool

- Part 4 §16.14 — catalog images uploaded by the Operator (D-78,
  supersedes D-56): `catalog_images` table, up to 8 per AssetType, position
  0 primary; browser fits 800×800 WebP (JPEG on Safari), presigned PUT to
  the `hermantool-catalog-images` bucket, HEAD-confirmed (D-40), served by
  `server/routes/catalog-img/`; `asset_types.image_file` no longer read
- Part 4 §16.15 — the admin opens on the day (D-79, amends D-63): `S-31`
  Dnes at `/admin`, read-only, composes existing views (today, Overdue,
  NoShow, Deliveries, job runs, tomorrow) via `GET /api/admin/today`;
  post-login stays the counter
- Part 4 §16.16 — phone confirmation of a delivery time (D-80, completes
  D-75): append-only `delivery_phone_confirmations`, no PIN, latest in force;
  an agreed time becomes the leg's time (`effectiveDeliveryTime`), the
  request stays; legs today/tomorrow without a call are counted
- Part 4 §16.17 — returning an Asset to the pool is PIN-confirmed (D-81,
  extends FR-36's PIN list and D-48)
- Part 4 §16.18 — optional CustomerProfile (D-82, amends D-14): e-mail-link
  sign-in through Supabase Auth (PKCE, Nitro only, `ht_customer_*` cookies),
  prefilled checkout, linked ReservationGroups, saved addresses, marketing
  choice; the per-group Customer record stays as D-14 has it; guest checkout
  stays; kept until the person deletes it
- Part 4 §16.19 — the on-site confirmation link confirms on open (D-83,
  amends D-65's S-26): the page POSTs on load (never the GET), an automated
  browser gets the button, a used link answers "already confirmed", one e-mail
- Part 4 §16.20 — an early return releases the rest of the Reservation
  (D-84, supersedes D-09): once the Asset is back in the pool (any day after
  Settlement), its holds are released from the next 30-minute slot; the
  release point is stored on the Reservation and every hold read/release
  derives from it; no refund (OQ #1 stays open)
- Part 4 §16.21 — three active on-site ReservationGroups per contact (D-85,
  amends D-65): `MAX_ACTIVE_ON_SITE_GROUPS_PER_CONTACT`; matching and
  "active" unchanged
- Part 4 §16.22 — production released on demand (D-86, amends D-30's
  trigger, builds R-03): Netlify deploys the `production` branch, not
  `main`; `release.yml` (run by hand) needs green CI, fast-forwards only,
  applies migrations first, then pushes `main` → `production`. Never commit
  to `production` directly.
- Part 4 §16.23 — an AssetType with an empty pool (no unit) is
  "Momentálne nedostupné" with the shop's contact, listed last on S-01,
  never a month of "obsadené" (D-87); `poolEmpty` is derived, whether-not-
  how-many (D-38)
- Part 4 §16.24 — Náradie (D-88): `/admin/naradie` is the AssetType and its
  units in one section (S-19 + S-20 merged; old URLs redirect); adding a tool
  asks for its unit count; W9 unchanged (registration never makes a unit
  rentable)
- Part 4 §16.25 — `S-32` Prehľad at `/admin` (D-89, amends D-79): greeting,
  tiles, „Treba vyriešiť“ (only what applies, incl. tools without units and
  units to label), „Dnešný plán“ ordered by the server; menu Prehľad ·
  Rezervácie · Náradie · Štatistiky, „▶ Pult“ apart
- Part 4 §16.26 — Rezervácie tabs (D-90): Dnes · Všetky (S-30) · Dovozy
  (S-29, `/admin/delivery` redirects) · Oneskorené · Neprevzaté, the last two
  from the same derived views as the counter
- Part 4 §16.27 — the admin follows the 16 Dec design (D-91): light chrome
  with the brand blue (`data-surface="admin"`), filled status pills
  (`StatusPill`; Overdue/NoShow filled on admin lists — exception to D-47),
  „Hromadne pridať kusy“ restored, one tool in four tabs
- Part 4 §16.28 — the admin reviewed on screen (D-92): one top bar (sidebar
  retired), no bare counts in the menu, `RowAction` for row actions, a
  „Súvisiace“ tab; a NoShow is resolved in a dialog — „Príde neskôr“ or
  „Zrušiť – neprišiel“ (cancel + release, only unpaid on-site groups),
  `no_show_resolutions`; narrows OQ #1
- Part 4 §16.29 — Náradie detail in two parts (D-93): Základné (name,
  prices, units) and Stránka na webe; every card saves only its own fields;
  „Pridať kusy“ from the list row; whole bordered tabs
- Part 4 §16.30 — trial ReservationGroups kept out of Štatistiky (D-94):
  „Nepočítať do štatistík“ on Rezervácie › Všetky, append-only
  `statistics_exclusions` (latest in force, reversible); the group itself
  untouched; range figures leave it out, "now" figures still count it
- Part 4 §16.31 — the rest of the admin reviewed on screen (D-95): rare row
  actions behind „⋯“ (`RowMenu`), Štatistiky/Stav systému/Nastavenia/Môj PIN
  brought in line, sentence-case form labels on the admin surface
- Part 4 §16.32 — hosting on Cloudflare Workers (D-96, supersedes the
  Netlify choice; amends D-31, D-39): `cloudflare_module` build, Worker
  secrets, request-scoped database client on Workers
  (server/plugins/database-request-scope.ts); D-86 release unchanged
- Part 4 §16.33 — the shop map is Google Maps, click-to-load (D-97, replaces
  #302's static image): nothing of Google's loads until „Zobraziť mapu“;
  the link opens Google Maps; distance pricing stays on Mapy.com (D-74)
- Part 4 §16.34 — cookie banner (D-98, supersedes D-42's "no banner"):
  „Prijať všetko“ / „Len nevyhnutné“ equal, categories in
  app/utils/consent.ts (Mapy now, analytics next with a CONSENT_VERSION
  bump), choice in localStorage `ht_consent`, „Nastavenia cookies“ in the
  footer; nothing optional loads before consent

## Precedence when instructions conflict
1. Part 4 §16.2 implementation-review decisions (D-38…D-42)
2. Part 4 §16.3 interface-design decisions (D-43…D-53) — for
   presentation/interaction questions only; never overrides an FR/NFR
3. Part 4 §16.4 catalog decisions (D-54…D-60) and §16.6–§16.7 client-feedback
   decisions (D-62…D-68) — scope additions; never relax an invariant
   (D-08, D-38, FR-20, FR-33). §16.6 explicitly supersedes A-01 (D-66),
   A-04 and D-12 (D-67), and D-09 for hourly Reservations only (D-67)
4. Part 4 §16 reconciliation decisions (D-10, D-33…D-37)
5. Part 3 FR/NFR requirements
6. Part 2 workflows and event catalogue
7. Part 1 Ubiquitous Language and boundaries

## Banned terms — NEVER use in code, tables, config, or naming
Booking, Order, Item, Product, Inventory, User, Check-out/Check-in, 
Role, Permission, Account, Cart, Session (as domain term), Fulfilled, 
Escalation, Case, Ticket. Also never: `name_sk`, `rentalGranularity`.
For catalog classification never `category` or `tag` (AssetTag is the
QR code); say PowerSource / UseArea. An add-on is an Accessory, never
an option, variant or extra (D-57).

Use instead: Reservation, AssetType, Asset, Operator, Customer, CustomerProfile, 
HandoverOut/HandoverIn, RentalAgreement, Possession, ReservationGroup,
PowerSource, UseArea, Accessory.

## Non-negotiable architecture rules
- No client → database writes. Domain logic lives in Nitro server 
  routes only (D-25). The browser never declares a state transition.
- Database access is server-side and direct-to-Postgres only — no 
  Supabase Data API/PostgREST, no client-side supabase-js (D-25, D-31, R-09).
- RLS is a secure-by-default second line of defence, never where 
  domain logic lives; the service-role key bypasses RLS entirely and 
  never reaches the client (D-31, P2).
- A ScanEvent is an intent; the domain resolves it to HandoverOut or 
  HandoverIn from the Asset's current state (P3, FR-17). No caller 
  declares the transition.
- Every aggregate root carries a Tenant identity; every query is 
  scoped by Tenant (P2, FR-33).
- Every Operator action records which Operator performed it (D-16, 
  FR-34).
- Reservation and Possession are separate clocks. Overdue and NoShow 
  are DERIVED, never stored (P1, FR-28).
- Availability capacity is the POOL — Assets that are Rentable, 
  InPossession or UnderInspection — never the count of Assets currently 
  in Rentable status (D-38). An Asset being out today must not reduce 
  capacity for any other day; its own Reservation's holds already did.
- A photograph counts as evidence only once its object is confirmed 
  stored. FR-20 counts confirmed ConditionReports only (D-40).
- No deduction without paired ConditionReports (P1 corollary, FR-20).
- Every monetary amount carries its currency (D-21).
- IdentityEvidence always carries a RetentionDeadline (P7, FR-12).

## Tech stack (Part 4)
- Frontend: Nuxt 4 (PWA both sides, no native, no offline)
- Backend: Nitro server routes only
- Node 26, pinned via .nvmrc/.node-version; migrate to the Active LTS 
  line at or after Node 26's October 2026 LTS promotion.
- DB + auth: Supabase — direct Postgres connection plus Auth. NOT 
  used: Data API/PostgREST (disabled), client-side supabase-js, 
  RLS-as-logic, Edge Functions (D-25, D-31).
- Storage: Cloudflare R2, EU jurisdiction (D-71): evidence (unbacked),
  conditions (backed), catalog-images (Operator-uploaded, served
  same-origin via /catalog-img/, D-78)
- Payments: Stripe, Tenant's own account, hosted checkout
- Email: Resend
- Error tracking: Sentry Developer, PII scrubbed in SDK
- Hosting: Cloudflare Workers (D-96, supersedes Netlify), production
  from the `production` branch via release.yml → deploy.yml (D-86).
  Domain: Websupport registrar, DNS on Cloudflare
- Migrations: files in repo, GitHub Actions, expand/contract only (D-30),
  applied on release to `production` (D-86)

## KNOWN GAPS — resolve when the relevant work is reached
These are deliberately deferred per the "resolve at build time" 
decision. When implementation touches one of these, STOP and flag it 
rather than inventing a default.

- **F1 — Terms acceptance. RESOLVED (D-35).** Mechanics are built: 
  ReservationGroup carries terms version + timestamp, and HandoverOut 
  refuses a group with no recorded acceptance. Still open is the terms 
  CONTENT and the pre-contractual information catalogue — legal, OQ #1.
- **F6 — Customer-record retention. RESOLVED (D-69, IR-07).** 3 years 
  after Settlement, legitimate interest; erasure built for the Customer
  record, ConditionReport photos, Delivery address and withdrawn
  marketing consent (#75, #262). Counsel still to confirm the basis in
  writing.
- **F8 — Shared counter phone. RESOLVED.** Per-Operator PIN 
  re-confirmation is built (server/utils/operator-pin.ts) and evidence 
  reads carry no-store. The PIN prompt UI shipped too (IR-12, 
  `<PinPrompt>` in app/pages/admin/counter/assets/[assetId].vue).
- **F10 — QR tag generation. RESOLVED.** Opaque tag codes from a 
  dedicated sequence, bulk registration, client-side QR rendering.
- **D-33 — concurrency mechanism. RESOLVED.** Atomic conditional UPSERT 
  with reap-on-contention, plus a concurrency proof test (OQ #23). Do 
  not replace it with SERIALIZABLE or advisory locks without an ADR.

## OPEN WORK from the 04 August 2026 implementation review
Full reasoning in docs/reviews/implementation-review-2026-08-04.md. 
Each has a GitHub issue; cite the IR number alongside the governing 
identifier in commits. Status below reconciled against the codebase 
on 2026-10-03 — most items closed since the review; IR-02 closed on 
2026-10-20 (D-61); IR-07 unblocked by D-69 (2026-11-30), built for
the Customer record on 2026-12-03 (#75) and for its dependents on
2026-12-04 (#262).

- **IR-01 (Critical) — RESOLVED** (`3886ed6`, #69). Pool count 
  (`getRentablePoolCount` in asset-registry/repository.ts) counts 
  rentable/in_possession/under_inspection per D-38.
- **IR-02 (Critical) — RESOLVED** (D-61, #70). RETENTION_WINDOW_DAYS 
  is 365 (identity-evidence.ts), on legitimate interest; counsel still 
  to confirm the basis in writing. The guard stays: setting it back to 
  `null` makes uploads refuse again.
- **IR-03 (High) — RESOLVED** (`32af3df`, #71). CI exists: 
  `.github/workflows/ci.yml` plus banned-term/boundary/date-arithmetic 
  checks (D-34).
- **IR-04 (High) — RESOLVED** (`922d41a`, #72). Nightly pg_dump + 
  conditions-bucket backup to R2 via `.github/workflows/nightly-backup.yml` 
  and scripts/backup-and-record.mjs (D-32).
- **IR-05 (High) — RESOLVED** (`3f68598`, #73). Sentry SDK and 
  server/utils/sentry-scrub.ts PII scrubbing landed in the same change 
  (D-29), wired via `beforeSend` in sentry.server.config.ts.
- **IR-06 (High) — RESOLVED** (`2dae2b1`, #74). Job-run ledger 
  (server/utils/job-run-ledger.ts, server/api/admin/job-runs.get.ts) 
  per D-41/FR-40.
- **IR-07 (High) — RESOLVED** (#75, #261, #262, D-69, D-72).
  `customers.retention_deadline` (NOT NULL; provisional at creation,
  re-anchored at Settlement or at a declaration of loss), daily
  `customer_erasure` job: deletes the ConditionReport photos from R2,
  blanks the Delivery address and dispatch addresses, anonymises the
  Customer row, and deletes marketing-consent records 3 years after
  withdrawal.
- **IR-08 (Medium) — RESOLVED** (`4e6e0c0`, #76). Public availability 
  HTTP surface shipped (server/api/public/asset-types/[id]/availability.get.ts, 
  server/api/public/reservation-quote.post.ts). Note: UI-025 (#147) is 
  a separate, still-open follow-up about batching this per-AssetType 
  shape across a browse grid.
- **IR-09 (Medium) — RESOLVED** (`5f2b3bd`, #77). Module-scoped DB 
  client reuse in server/utils/db.ts, `prepare:false` kept (D-39).
- **IR-10 (High) — RESOLVED** (`d66fff0`, #78). condition-report-confirmation.ts 
  requires every object key confirmed stored before a ConditionReport 
  counts as evidence (D-40).
- **IR-11 (Medium) — RESOLVED** (`7c587b2`, #79). payment-webhook-flow.ts 
  uses an atomic status-transition update instead of check-then-act.
- **IR-12 (Medium) — RESOLVED** (#80, plus #95, #97). Counter 
  (`8aac294`), checkout, and Customer self-service link (`09bdfbb`) 
  surfaces all shipped, PIN-gated via `<PinPrompt>`.
- **IR-13 (Low) — RESOLVED** (`f510458`). D-42 records that FR-38's 
  cookie banner is superseded by a cookie inventory; no banner was built.
  D-98 (23 Dec 2026) brings a banner back for the Google map and analytics.

## Launch-blocking open questions (do NOT invent defaults)
- Cancellation/refund policy (OQ #1) — leave cancel path unimplemented,
  except D-92's: an unpaid on-site NoShow cancelled by the Operator
- ~~IdentityEvidence retention window value + legal basis (OQ #2)~~ — 
  resolved by D-61: 365 days, legitimate interest
- ~~Backup retention horizon value (OQ #3)~~ — resolved by D-70: 90 days;
  the prune step in scripts/backup-and-record.mjs is not built yet
- Controller–processor agreement (OQ #4)
- ~~Customer-record retention period + basis (OQ #27)~~ — resolved by
  D-69: 3 years after Settlement, legitimate interest; erasure built
  (IR-07, #75, #262)
- Pilot day rates and deposits — imported values are provisional
  tiers (OQ #29, D-60); never treat them as the Tenant's price list
- Online-payment discount percentage (OQ #31, D-65) — the setting stays
  empty, and no discount applies, until the Tenant sets it; moot while
  online payment is switched off (D-73)
- ~~Delivery/Collection flat fee, per-km rate and zone (OQ #32, D-66)~~ —
  D-74: 1,50 €/km from Májová 103, Jacovce, flat fee optional, max
  distance a Tenant setting; the Mapy.com key is still to be created
- Hourly rates (OQ #33, D-67) — set per AssetType in admin; empty = day
  rental only. Opening hours decided by D-76 (Mon–Fri 7–17, Sat 8–12),
  editable in admin

## Working style
- Cite a governing identifier (FR-XX, D-XX, W-XX) in every commit 
  and PR. If you can't cite one, the change may be out of scope — ask.
- Expand/contract migrations only. Never destructive in one step.
- Never put business logic in RLS policies or Edge Functions.

## Coding conventions

### Language & tooling
- TypeScript everywhere, strict mode on. No plain JS files.
- Formatting and linting: Prettier + ESLint. The config is the 
  source of truth; do not hand-format against it.
- Package manager: pnpm and never mix.
- Node 26, pinned via .nvmrc (see Tech stack). Local, CI and the deploy
  build must match.
- pnpm managed via Corepack; version pinned in package.json 
  "packageManager" field.

### Naming
- Files: kebab-case (asset-registry.ts, not assetRegistry.ts).
- Types, interfaces, classes: PascalCase.
- Variables, functions: camelCase.
- Domain terms follow Part 1's Ubiquitous Language EXACTLY. An 
  AssetType is `AssetType`, never `assetKind` or `category`. The 
  banned-terms list in CLAUDE.md applies to every identifier.

### Structure
- One bounded context = one module directory (D-02). Contexts do 
  not import each other's internals — only their published 
  interfaces. Dependency direction follows Part 1's context map.
- Domain logic lives in Nitro server routes / server-side modules 
  only (D-25). Never in Vue components, never in client code.

### Errors & validation
- Validate all input at the server boundary. Zod for schema validation.
- Domain rule violations throw typed domain errors, not generic 
  Error. The HTTP layer translates them to responses.

### Testing
- Every domain invariant from Part 1/3 has a test. Specifically: 
  the D-08 overbooking invariant, the FR-20 paired-evidence rule, 
  and the FR-33 tenant scoping MUST have tests before their 
  feature is considered done.
- Use Vitest

### Commits & PRs
- Every commit cites a governing identifier (FR-XX, D-XX, W-XX) 
  and the issue number.
- Expand/contract migrations only (D-30). Never destructive in 
  one step.
- Conventional commit style: feat:, fix:, chore:, test:, docs:.
- Every PR description ends with a closing keyword linking its 
  issue: "Closes #N". This auto-closes the issue on merge to main 
  and links PR ↔ issue for traceability.

## Interface work
`docs/design/interface-design-foundation.md` governs presentation and
interaction (Part 4 §16.3, D-43…D-53). It is subordinate to Parts 1–5:
where it conflicts, they win.

- Never a raw colour, size, radius or font value in a component — tokens only.
- Never a user-facing string outside app/i18n/sk.ts (D-20), including
  error text. Server error TEXT is never displayed; map its code.
- Never format money, a day or a period in a component — app/utils/format.ts.
- Never compute a date in the UI. Availability & Reservation owns date
  arithmetic.
- Banned terms apply to component names, props, CSS classes and i18n keys.
- The browser never shows a state transition the server has not confirmed.
- Stored states and derived facts get different visual treatments and are
  never interchanged (FR-28).
- Cite a screen (S-xx) and a requirement in every UI commit.

Review checklist for any UI pull request: tokens only · no string
literals · formatting module used · error codes not text · four states
on every mutating control · attesting actions PIN-gated · irreversible
actions confirmed · keyboard and focus verified · contrast checked on
the surface it ships to · no new domain vocabulary.

## Implementation workflow (per issue)

When given an issue to implement:

1. Read the issue and the identifiers it cites. Read the relevant 
   parts of /docs/architecture/ before writing code.
2. If the issue touches a KNOWN GAP (see the list above), STOP and 
   flag it. Do not invent a default for a deferred decision.
3. Create a feature branch: feat/<short-name> or fix/<short-name>.
4. Propose the file structure / approach BEFORE writing files. 
   Wait for confirmation on anything non-trivial.
5. Implement, following the coding conventions.
6. Write tests for any domain invariant the issue touches.
7. Run lint, typecheck, and tests locally. Fix what breaks.
8. Commit with a conventional message citing the issue and 
   governing identifiers.
9. Open a PR summarising what changed and which identifiers govern it.

Never merge to main directly. Never skip the tests for the three 
critical invariants (D-08, FR-20, FR-33).