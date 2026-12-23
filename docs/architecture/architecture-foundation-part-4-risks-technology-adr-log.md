# Architecture Foundation Specification
## Part 4 — Risks, Technology & Decision Log

| | |
|---|---|
| **Status** | Draft — authoritative for technology selection and risk |
| **Scope** | Sections 13–16 and the Open Questions appendix. Section 17 (Independent Review) is Part 5. Section 16.2 reconciles the 04 August 2026 implementation review (`docs/reviews/implementation-review-2026-08-04.md`, findings `IR-01`…`IR-13`). |
| **Depends on** | Parts 1, 2 and 3, all **frozen**. Their identifiers are referenced, never restated or renumbered. Section 16 reconciles Part 5's independent review; because Parts 1–3 are frozen, its corrections are expressed here as new decisions and flagged supersessions rather than as edits to those parts. |
| **Adds** | Decisions `D-24`…`D-32` (technology); in the §16 reconciliation pass, `D-10` and `D-33`…`D-37`; in the §16.2 implementation-review pass, `D-38`…`D-42`; in the §16.3 interface-design pass, `D-43`…`D-53`; in the §16.4 catalog pass, `D-54`…`D-60`; in §16.5, `D-61`; in the §16.6 client-feedback pass, `D-62`…`D-67`; in §16.7, `D-68`; in §16.8, `D-69`…`D-72`; in §16.9, `D-73`; in §16.10, `D-74`; in §16.11, `D-75`; in §16.12, `D-76`; in §16.13, `D-77`; in §16.14, `D-78`; in §16.15, `D-79`; in §16.16, `D-80`; in §16.17, `D-81`; in §16.18, `D-82`; in §16.19, `D-83`; in §16.20, `D-84`; in §16.21, `D-85`; in §16.22, `D-86`; in §16.23, `D-87`; in §16.24, `D-88`; in §16.25, `D-89`; in §16.26, `D-90`; in §16.27, `D-91`; in §16.28, `D-92`; in §16.29, `D-93`; in §16.30, `D-94`; in §16.31, `D-95`; in §16.32, `D-96`; in §16.33, `D-97`; in §16.34, `D-98`. Risks `R-01`…`R-17`. Ubiquitous Language: none before §16.4, which adds **PowerSource**, **UseArea** and **Accessory**; §16.18 adds **CustomerProfile**. |
| **Prices verified** | 18 July 2026, against vendor pricing pages. Every number below has a date on it because every number below will move. |

### Flags: two contradictions and two defects

Parts 1–3 are frozen, so these are raised rather than resolved.

**F-1 — NFR-03 cannot be satisfied as written at €0. `[contradiction]`** NFR-03 says 24-hour backup granularity, "whatever the provider's basic plan gives". Verified today: the Supabase Free plan gives **no automatic backups and no point-in-time recovery** — daily backups begin at Pro, $25/month. The basic plan gives nothing. NFR-03's *intent* is met by D-32 at €0 through a self-rolled nightly dump, but the sentence in Part 3 assumed a provider floor that does not exist. Read NFR-03 as satisfied by D-32, not by the provider.

**F-2 — Netlify Free's failure mode exceeds NFR-01's ceiling. `[contradiction]`** NFR-01 accepts "hours of downtime". The Netlify Free plan is a hard 300-credit monthly cap, and their own pricing page states that when a project reaches its limit it "enters a paused state until the start of the next billing cycle", and that if one project exceeds its limits **all projects on the account are paused**. That is not hours; it is up to a month, and the only remedy is a credit card. The €0 posture does not remove a cost — it converts it into an availability risk with a worse distribution. See R-03; the decision to accept it is yours, and it is cheap to reverse at €9.

**F-3 — D-10 was missing in Parts 1–3. `[defect in Part 1]`** Principle P4 in Part 1 §2 ends with "See D-10" and the identifier was not written in Parts 1–3. The decision it points at was already stated inline in P4 — append-only event history for Possession and condition, ordinary mutable state elsewhere, explicitly *not* event sourcing across the system — so reasoning was present while the ADR reference was broken. **Resolved in this revision:** D-10 is now written in §16 and marked accepted in §15. The ADR is hosted in Part 4 because Parts 1–3 are frozen.

**F-4 — The §15 decision log stopped at D-32. `[defect in Part 4]`** The reconciliation pass added `D-10` and `D-33`…`D-37` in §16 but never gave them rows in §15's table, so the document's own map omitted six accepted decisions — including D-33, which governs the system's hardest invariant. A log that silently omits a decision is worse than no log, because it is consulted as if complete. **Resolved in this revision:** §15 now carries every decision through D-41.

---

## 13. Risks and Unknowns

Seventeen risks. Each is specific to *this* system given Parts 1–3; none is here to pad the list. Where the honest answer is "accepted", it says so.

### R-01 — Cancellation and refund policy is still unwritten
**Severity: Critical · Category: legal**

Part 1 marks this launch-blocking and undecided; Part 3 records that FR-47 onward cannot be written until it exists. The pilot takes money from EU consumers before goods change hands, and whether the distance-contract withdrawal right applies to short-term equipment hire needs a lawyer, not an architect. It is Critical because it is not a feature you bolt on: it reaches into D-08 (a cancelled Reservation must release its RentalDays or the availability invariant rots silently), into D-13 (partial cancellation of a ReservationGroup is the seam the grouping exists to hold), and into D-16 (a refund is the first operation that moves money outward without a physical counterpart, which is D-16's own named trigger for roles). It also has a build-order consequence nobody has stated: **`ReservationCancelled` and `PaymentRefunded` are already in Part 2's event catalogue**, so the model has a hole with a name in it.
**Mitigation:** get the answer before the build reaches Payments, not before launch week. If the answer is late, build W1–W10 and leave the cancel path unimplemented rather than guessing — a wrong refund rule is worse than an absent one.

### R-02 — The IdentityEvidence retention window has no legal basis and no value
**Severity: Critical · Category: legal**

D-11 permits the fixed multi-year option only once "a specific statute or a lawyer names the period and the basis, in writing, and that reference is recorded in this document". Nobody has provided one. Part 3 makes it a launch gate. Until it exists, the pilot would be storing photographs of identity documents — the highest-severity data in the system — with an unnamed retention period and an unrecorded basis, which is precisely the posture D-11 was written to refuse. The failure is silent and only surfaces when someone asks.
**Mitigation:** name the number and the basis before the first real ID is uploaded. D-32 and D-27 both depend on it: the effective promise is the retention window *plus* the backup horizon (NFR-07), and neither the dump retention nor the R2 lifecycle rule can be configured until the window has a value.

### R-03 — Netlify Free's credit cap pauses the whole account
**Severity: High · Category: vendor**

Verified 18 July 2026: Free is 300 credits/month, hard-capped. Production deploys cost **15 credits each — about 20 per month if you spend credits on nothing else.** Bandwidth is 20 credits/GB, compute 10 credits/GB-hour, web requests 2 credits/10k, all from the same pool. A solo developer driving Claude Code against a production-only environment deploys far more than twenty times a month; the credits run out mid-month, the site pauses until the next billing cycle, and the Operator cannot hand over a drill. Netlify has also changed this pricing four times, most recently in April 2026 when bandwidth doubled from 10 to 20 credits/GB — so the €0 posture rests on a table that moved twice in the last year.
**Mitigation, and it is largely free:** production deploys include **unlimited deploy previews and branch deploys**, which do not cost credits. Test on branch deploys; batch production deploys. Serve every photograph from R2 (D-27) so image bandwidth never touches Netlify's meter. Accept that the remedy for exhaustion is €9/month, and treat that as a decision already half-made rather than an emergency. *Batching built by D-86 (16 Dec 2026): production deploys from the `production` branch, released on demand.*

### R-04 — No backups exist on the free stack
**Severity: High · Category: operational**

See F-1. Supabase Free has no automatic backups and no PITR. Firestore's free tier is no better: backup, restore, PITR and TTL deletes are all explicitly outside it. A dropped table or a bad migration on a production-only setup (R-05) is unrecoverable, and the data includes the rental and accounting history that D-11 says must survive.
**Mitigation:** D-32 — nightly `pg_dump` to R2 via GitHub Actions. This is not a workaround to be embarrassed about; it gives a *better* NFR-07 answer than Supabase Pro would, because you control the horizon exactly instead of inheriting a 7-day PITR window you cannot purge.

### R-05 — Production-only environments, and migrations are where it bites
**Severity: High · Category: operational**

Your no-staging decision is right for the application and wrong for nothing else — except the database, which is the one component where a mistake is not a redeploy away from fixed. A destructive migration against production with no backup (R-04) and no rehearsal is the single most plausible way this pilot loses data.
**Mitigation, free:** the Supabase Free plan allows **exactly 2 active projects** — so production plus a throwaway rehearsal target costs nothing, and that is the shape your "throwaway Supabase project" answer already described. Point Netlify branch deploys at it. Add the discipline that actually does the work: **expand/contract migrations only** — add, backfill, switch reads, drop in a later deploy. Never destructive in one step. This is not a staging environment and it is not pretending to be one; it is a rehearsal, and rehearsal is what migrations need.

### R-06 — The Tenant's personal data lives in the developer's account
**Severity: High · Category: legal, operational**

This falls directly out of "tenant owns payments, developer owns the rest", and it is not primarily a bus-factor point. The rental business is the **data controller** for its customers' identity documents; the developer, holding the Supabase and R2 accounts, is a **processor**. GDPR requires a controller–processor agreement between them, and requires that the controller can actually exercise control — including getting the data back and having it deleted. Right now the pilot owner's customers' passports would sit in a personal account belonging to someone who is not their counterparty, with nothing on paper.
**Mitigation:** a short written processor agreement between the developer and the Tenant, before the first ID upload. Name where data lives, the sub-processors (Supabase, Cloudflare, Resend, Sentry, Netlify), and the exit. This is cheap now and unpleasant later, which is D-01's own test applied to paperwork.

### R-07 — Solo developer bus factor
**Severity: High · Category: operational**

One person builds and operates this. If they stop, the Tenant has a business running on software nobody else can deploy, in accounts nobody else can open. The Stripe account being the Tenant's own (your answer) is genuinely load-bearing here — the money rail survives independently — but the data and the application do not.
**Mitigation, partial and honest:** D-32's nightly dump lands in R2 as plain SQL, which is restorable by any competent Postgres person without any Supabase knowledge. Keep the repository somewhere the Tenant can be granted access to. Beyond that: **accepted.** A two-person rental business cannot fund redundancy in its supplier, and pretending otherwise would be the same over-engineering P8 refuses, applied to people.

### R-08 — Cold starts versus the only latency requirement that matters
**Severity: Medium · Category: technical**

NFR-02 names exactly one performance requirement: scan-to-resolution at the counter must feel instant, because P3's thirty seconds are the reason the product exists. Nuxt server routes on Netlify run as serverless functions with cold starts, and the free plan caps synchronous execution at 10 seconds. The first scan of the morning will be the slow one, and the morning is when pickups happen.
**Mitigation:** keep the scan-resolution endpoint small and free of heavy imports so its cold start is short; the counter device is in continuous use during business hours, so functions stay warm after the first request. Measure it before launch rather than assuming. If it fails, the fix is not architecture — it is a warmed endpoint or a paid tier.

### R-09 — Vendor lock-in to Supabase
**Severity: Medium · Category: vendor**

Real but shallower than it looks, and shallow *by construction* rather than by luck. Postgres is portable and `pg_dump` is the exit. What is not portable is Supabase Auth (D-22's Operator identities), RLS policies, and Storage semantics. The reason this is Medium and not High is D-25: **domain logic lives in Nitro, not in the database.** No business rule lives in an RLS policy or an Edge Function, so migrating to any other Postgres means re-implementing authentication and re-pointing a connection string, not rewriting the domain.
**Mitigation:** D-25 is the mitigation. Keep it. The day someone puts the availability invariant in a Postgres trigger or an RLS policy, this risk becomes High and nobody will notice for a year.

### R-10 — Photograph volume breaks the free storage tier, not the database
**Severity: Medium · Category: technical**

Everyone watches the 500 MB database limit. The database is not the problem: 200 Assets, a few hundred rentals a year, and the rows are tiny. **The photographs are the problem.** FR-19 requires a ConditionReport with photographs at *both* ends of every rental. At a few hundred rentals a year, several photos per handover, a couple of megabytes each, the pilot generates multiple gigabytes a year against Supabase Free's **1 GB** of file storage and 5 GB of egress. The free tier fails within months, and it fails at the exact feature that makes deposit deductions defensible.
**Mitigation:** D-27 — photographs go to R2 (10 GB free, permanently, zero egress). Compress on upload; a ConditionReport photograph is evidence of a scratch, not a print.

### R-11 — The error tracker becomes an unmanaged copy of identity documents
**Severity: Medium · Category: legal**

NFR-08 named this trap; here is the concrete version. Sentry's **Advanced Data Scrubbing is a Business-plan feature at $80/month**. On the free Developer plan you get basic filters and the SDK's own hooks, which means server-side scrubbing is not something you can buy your way into at €0.
**Mitigation, and it is the better design anyway:** do not send it. Scrub in the SDK before transmission — no request bodies, and the ID-upload route excluded from instrumentation entirely. Vendor-side scrubbing is a promise that the data arrived and was then cleaned; SDK-side scrubbing means it never left. D-29.

### R-12 — Supabase Free pauses projects after 7 days of inactivity
**Severity: Low · Category: vendor**

A paused project is offline until manually resumed. A live rental business generates traffic, so production will not pause in normal operation — but a quiet week in January in a seasonal business is not impossible, and the rehearsal project (R-05) will pause constantly.
**Mitigation:** free and already present — D-32's nightly dump touches the database every day, which keeps it active. One mechanism, two jobs. For the rehearsal project, pausing is fine; resume it when you need it.

### R-13 — Third-country processing of EU personal data
**Severity: Medium · Category: legal, vendor**

Netlify, Sentry, Resend and Supabase are US-headquartered. The pilot processes EU consumers' identity documents. Region selection is not the whole answer — the corporate location matters for transfer mechanics — but it is most of the practical answer.
**Mitigation:** select EU regions everywhere they are offered (Supabase has EU regions; Sentry offers EU data residency; R2 supports jurisdictional restriction). Have DPAs on file — Supabase publishes one. Keep identity documents out of every system except R2, which is what D-27 and D-29 are for. This overlaps R-06's paperwork; do them together.

### R-14 — "Free tier" is a moving target
**Severity: Medium · Category: vendor**

Every number in Section 14 was verified on 18 July 2026 and several are recent: Netlify's credit rates doubled in April 2026, Resend's pricing doubled at one tier in 2024, Supabase's plan structure has moved. The architecture is not free; it is free *at today's prices*, and the whole stack is one pricing announcement away from a bill.
**Mitigation:** none available, and none warranted. **Accepted.** The exposure is bounded: the total cost of being wrong about all of it is roughly €35/month, which is smaller than one hour of the developer's time. Recording the verification date is the mitigation.

### R-15 — Chargeback horizon can outlive the current retention framing
**Severity: High · Category: legal, fraud**

Card-scheme dispute windows commonly run around 120 days and may be measured from service delivery context rather than only payment date. If retention policy is set shorter than this horizon, evidence needed for dispute defence can be erased while the cardholder can still charge back. In the worst case (stolen card used for a real pickup), the Tenant can lose both fee and asset while the strongest identity evidence has already rolled off. This risk is separate from cancellation policy and cannot be deferred behind R-01.
**Mitigation:** set the D-11 retention window with card-scheme dispute timelines in scope, not in isolation. Keep identity verification, contract acceptance record, and handover evidence available for the full dispute horizon plus documented backup horizon.

### R-16 — Per-request connection and authentication round trips on the scan path
**Severity: Medium · Category: technical**

Raised by IR-09. R-08 covers cold starts and stops there. Separately from cold start, the implemented request shape opens a fresh Postgres connection per dependency and makes a remote Supabase Auth call before any domain work begins, so a scan pays two TLS handshakes and one auth round trip against the one endpoint NFR-02 gives a latency budget. It also doubles the connections held per request against the pooler, which is the free-tier exhaustion cliff Part 5 Finding 4 named and R-08 does not cover.
**Mitigation:** D-39. The measurement task at OQ #22 is the go/no-go, and it should measure the request path as built rather than a cold start in isolation.

### R-17 — Photographic evidence is recorded without proof that it was stored
**Severity: High · Category: technical, legal**

Raised by IR-10. ConditionReport and IdentityEvidence rows name R2 object keys that nothing confirms exist, so FR-20's paired-evidence guard — the mechanism that makes a deposit deduction defensible rather than an assertion — can pass against two rows pointing at nothing. The failure is silent at capture time and surfaces only in the dispute the evidence existed for. R-10's storage-volume framing assumed the bytes arrive; this is the case where they do not.
**Mitigation:** D-40. Unconfirmed rows never count as evidence, and presigned uploads carry a content-length range so a leaked D-23 link cannot be used to fill the bucket either.

---

## 14. Initial Technology Evaluation

### 14.0 Already decided — feasibility and caveats only

Not re-recommended. Verified for feasibility, with the caveats that matter.

**Nuxt 4 on Netlify — feasible, zero-config, and genuinely well supported.** Netlify rewrote its Nuxt support for Nuxt 4 against the current Functions API; Nitro auto-detects the Netlify environment and the `netlify` preset is the default, so SSR, hybrid rendering via `routeRules`, and streaming work without configuration. **Caveats:** the `netlify-edge` preset is a different target with a history of Nitro incompatibilities and it is not needed here — do not opt into it. Server routes are serverless functions: 10-second synchronous timeout on Free, cold starts (R-08), no WebSockets. None of these bite the pilot, because NFR-12 already forbids the client-side state that WebSockets would serve and NFR-01 already accepts serverless behaviour.

**Netlify hosting — feasible, with R-03 as the price.** The credit model is the caveat and it is a large one; see R-03 and F-2. One thing worth checking before you plan around it: **if the Netlify account predates 4 September 2025 it is on legacy pricing** (100 GB bandwidth, 300 build minutes) and none of R-03 applies. Confirm which you have; it changes the risk from High to nothing.

**Websupport, DNS only — feasible and uninteresting**, which is the correct outcome for a registrar. Point the apex and `www` at Netlify, let Netlify issue and renew the certificate, and never think about it again. The only caveat is the boring one: registrar credentials are a recovery path for the whole domain, so they belong in the same care as production secrets (D-31), and the registrar account should not be the same identity as the DNS-editing automation, because there is no DNS-editing automation.

**Production-only environments — feasible for the app, sharp for the database.** See R-05. I am not adding a staging environment; I am naming the two free things that make its absence survivable — a second Supabase project as a rehearsal target, and expand/contract migrations — and recording that the risk lives entirely in schema changes, not in application deploys, because an application deploy is one click from rolled back and a dropped column is not.

### 14.1 Database, authentication → D-24

The question is not "which is more popular". It is: Part 1's domain is relational — Tenant, AssetType, Asset, Reservation, ReservationGroup, RentalAgreement, ConditionReport — with enforced foreign keys, a per-AssetType-per-day counting invariant (D-08), a paired-evidence invariant (FR-20), and a tenant invariant that must hold on every query (P2, FR-33).

| Candidate | Strengths | Weaknesses | Cost at pilot | 10-year risk |
|---|---|---|---|---|
| **Supabase** (Postgres) | Real foreign keys, constraints and transactions — the invariants of Part 1 are expressible *as* schema. RLS gives a second line for P2. Auth covers D-22 with revocable sessions. Postgres is the least exotic dependency in software. | Free tier: 500 MB DB, no backups, no PITR, pauses after 7 days idle, 2 projects. Auth and RLS are not portable. | **$0** (500 MB is ~1000× the pilot's row volume) | Supabase the company could fail; Postgres cannot. The dump restores anywhere. |
| **Firebase / Firestore** | Excellent client SDKs, generous ops quotas, mature. | Document store: **no foreign keys, no joins, no cross-collection constraints.** D-08's count, FR-20's pairing and P2's scoping would all move from the schema into application code and Security Rules — the invariants become conventions. Free tier excludes backup, restore, PITR **and TTL deletes** — the natural mechanism for D-11 erasure is behind billing. | $0, but the model fights the domain daily | Proprietary query semantics; no `pg_dump` equivalent. Exit is a rewrite. |
| **Firebase SQL Connect** (ex-Data Connect, Postgres on Cloud SQL) | Genuinely relational; Google's answer to exactly this critique. | **Not free.** The Cloud SQL trial is 90 days, after which the instance is archived and then deleted; permanent cost starts ~$9.37/month. On the free Spark plan it is capped near 8,300 operations/day. | **Fails the €0 constraint outright** | Fine technically; irrelevant here. |

**Trade-off.** Firestore is free forever and wrong for this domain; SQL Connect is right for this domain and not free; Supabase is both. That is unusually clean, and it is worth being explicit that the preference stated in the brief did not decide it — the domain did. A document store would force every invariant Part 1 spent six sections establishing to be re-implemented as application-layer convention, and P1's entire posture is that the record will be wrong often enough already without the database declining to help.

**Recommendation: Supabase.** → **D-24**

**Migration difficulty away: low for data, medium for auth.** The data is Postgres and leaves via `pg_dump` to any host. What does not travel is Supabase Auth and any RLS policy — which is why D-25 keeps the domain out of both.

### 14.2 Backend runtime and where the domain lives → D-25

| Candidate | Strengths | Weaknesses | Cost at pilot | 10-year risk |
|---|---|---|---|---|
| **Nitro server routes only** | One deployable, one language, one deploy — exactly D-02. Domain logic sits in ordinary TypeScript that is testable locally without a database. | Cold starts (R-08); 10s timeout on Free. | $0 (compute is a rounding error against 300 credits) | Nitro is portable across presets; moving off Netlify is a preset change. |
| **Supabase Edge Functions** | Close to the data; independent of Netlify's credit meter. | Deno, not Node — a second runtime, a second deploy, a second place to look. Splits the domain across two deployables, which is what D-02 refused. | $0 (500k invocations) | Deno-on-Supabase is a narrower ecosystem to be stranded in. |
| **A mix** | Each job in its "natural" home. | The worst option, and the tempting one. Two runtimes for one domain means the availability invariant can be enforced in two places and agreed in neither. | $0 | The mud ball D-02 exists to prevent, arrived by convenience. |
| **Direct client → Supabase (RLS as the boundary)** | Least code. The Supabase house style. | **Structurally violates FR-17 and P3.** If the browser writes to the database, the caller is declaring the transition, and the scan stops being an intent the domain resolves. D-08's invariant would live in RLS; D-25's whole point is that it must not. | $0 | Domain logic dissolved into policies. Unrecoverable without a rewrite. |

**Trade-off.** The only real contest is Nitro-only versus a mix, and the mix loses on D-02 rather than on anything technical. The client-direct option deserves naming because it is the default way people use Supabase and it is the one that would quietly destroy Part 1: FR-17 says no caller declares the transition, and a browser holding a service client *is* a caller declaring transitions. Scheduled work is the one genuine wrinkle — and it mostly evaporates on inspection. Pending expiry is still an explicit lifecycle transition in the domain and emits `ReservationExpired`; scheduler mechanics are an implementation concern, not a second domain semantics. What remains — W10's erasure, W6's reminders — is not latency-sensitive.

**Recommendation: Nitro server routes only. Supabase is a database with an auth service attached, not an application platform. Scheduling by GitHub Actions calling authenticated Nitro endpoints.** → **D-25**

**Migration difficulty away: low.** Nitro's preset system means another host is a build-target change.

### 14.3 Payment provider → D-26

The Tenant owns the merchant account (your answer), which removes the hardest question — no Connect, no platform account, no money touching the developer, no payment-facilitator posture. What remains is a straight gateway comparison.

| Candidate | Strengths | Weaknesses | Cost at pilot | 10-year risk |
|---|---|---|---|---|
| **Stripe** | ~1.5% + €0.25 for standard EEA consumer cards; **no monthly fee**. Hosted checkout keeps NFR-05's boundary clean. Clean refund API — W11 will need it. Documentation is exhaustive, and it is the integration Claude Code has seen a hundred thousand times. | US company (R-13). Premium/commercial EEA cards ~1.9%, non-EEA ~3.25%. | ~€1.15 on a €60 rental; **€0 fixed** | Pricing power; periodic repricing. Low switching cost though, because D-07 kept the domain free of provider vocabulary. |
| **ComGate** | Often the lowest headline card rate among SK/CZ gateways with public pricing. Local, SK/CZ methods. | **Monthly management fee** scaled to turnover — a fixed cost against near-zero volume is the wrong shape. Support in Czech. Thin SDK/docs ecosystem. | Monthly fee ≫ transaction savings at pilot volume | Small vendor; acquisition risk. |
| **GoPay** | 50+ methods, detailed public pricing, inline gateway. | Price scales *down* with turnover — i.e. worst at pilot volume. Support primarily Czech. | Poor at low volume | As above. |
| **TrustPay** | Slovak, NBS-licensed — the only candidate whose regulator is the Tenant's own. | Aimed at larger clients; integration requires building against their API; transaction fees among the higher on the market. | Poor | As above. |

**Trade-off.** The local gateways compete on percentage and lose on shape: a monthly management fee is a fixed cost, and the pilot's volume is the one thing guaranteed to be small. But the decisive argument is not price at all, and it is worth stating plainly because it is unusual and specific to this project. **The developer is one person using AI coding agents.** A Stripe integration is a thing those agents can write correctly from memory; a ComGate or TrustPay integration is a thing they will hallucinate, because the training data barely contains one. For this team, documentation ubiquity is a functional requirement, not a nicety. Against that, the honest cost of Stripe is that it is a US processor and the local ones are not.

**Recommendation: Stripe, on the Tenant's own account, with the provider-hosted payment page (NFR-05).** → **D-26**

**Migration difficulty away: low, and this is D-07's dividend.** Part 1 put an anti-corruption layer around Payments and modelled the deposit as an obligation rather than a mechanism, so no context outside Payments knows what a payment intent is. Swapping to ComGate is a Payments-internal change.

### 14.4 Object storage for photographs → D-27

Not a cost question, per your framing. It turns out to be a cost question anyway, and then stops being one — because at €0 Supabase Storage does not fit the data (R-10), so the comparison is decided before NFR-06 and NFR-07 are reached. They then agree with the answer.

| Candidate | Strengths | Weaknesses | Cost at pilot | 10-year risk |
|---|---|---|---|---|
| **Supabase Storage** | Same ecosystem, one login, one secret. RLS-integrated access control. | **1 GB free, 5 GB egress free** — R-10 blows this within months on ConditionReports alone. Shares a blast radius with the database: one leaked service key exposes the rows *and* the passports. Not covered by database backups anyway. | $0 until it isn't — then $25/mo | Coupled to Supabase's fate. |
| **Cloudflare R2** | **10 GB free permanently, zero egress, forever.** Separate account = separate blast radius (NFR-06). Object lifecycle rules give a **second line of defence for W10's silent failure**. S3-compatible, so the exit is a well-trodden path. EU jurisdiction available (R-13). | One more service, one more secret. Access control is the app's job — presigned URLs from Nitro, not RLS. | **$0**, with ~10× the headroom | Cloudflare is not going away, and S3 compatibility means the exit exists regardless. |

**Trade-off.** Part 3 told me not to add a service where one would do. One does not do: Supabase Storage's free tier is ten times too small for the photographs this product exists to capture, so "one service" was never on the table at €0. Given that R2 has to exist, its other properties are gifts rather than justifications — and one of them is worth more than the storage. **NFR-07 said erasure is not complete while a backup holds the bytes, and asked for a short, named horizon.** Photographs in R2, with no backup of the evidence bucket at all, means erasure is erasure: the ID photograph exists in exactly one place, and when W10 deletes it, it is gone. That is a cleaner answer to NFR-07 than Supabase Pro's 7-day PITR, which you cannot selectively purge.

**Recommendation: R2, two buckets.** `evidence` — IdentityEvidence, no public access ever, presigned short-lived write URLs for the Customer's D-23 link, presigned read URLs only for authenticated Operators (NFR-06), a lifecycle rule as a backstop, and **no backup**. `conditions` — ConditionReport photographs, low severity, retained with the rental record and **included in the backup**. Deliberately different rules for deliberately different data, which is the whole of D-06 expressed in buckets. → **D-27**

**Migration difficulty away: low.** S3-compatible API; the objects move with `rclone`.

### 14.5 Transactional email → D-28

| Candidate | Strengths | Weaknesses | Cost at pilot | 10-year risk |
|---|---|---|---|---|
| **Resend** | **3,000/month free** — the pilot's ~250/month sits at 8% of it. Sending pauses at the limit instead of billing you, which suits a €0 posture. Excellent docs and SDK. | Younger vendor; VC-backed and has repriced (one tier doubled in 2024); bounce handling weaker at bulk, which the pilot does not do. | **$0** | Repricing pressure; but email providers are commodities and the exit is a day's work. |
| **Postmark** | Best-in-class deliverability, and Part 1 says the return reminder is the highest-leverage lever the business has. Message streams; stable pricing for years. | **Free tier is 100/month** — unusable for production. $15/month to go live. | **Fails €0** | Owned by ActiveCampaign; stable. |
| **Supabase built-in** | Already there; no new service. | **Auth flows only** — magic links and password resets. Not for business notifications, rate-limited, and Supabase's own docs push you to custom SMTP. Using it for confirmations would put a return reminder in the same bucket as an auth email and cost you both. | $0 | Not a real candidate. |

**Trade-off.** Postmark is the better product for the one message that matters and it costs €15/month for a pilot sending 8% of a free tier. Resend's weaknesses — bulk bounce handling, youth — are aimed at a use case the pilot does not have; Part 1's Notification context is deliberately stupid, with no campaigns and no lists, which is exactly the shape Resend handles well.

**Recommendation: Resend.** → **D-28**. Revisit if return reminders land in spam, because at that point deliverability *is* the product and €15 is nothing.

**Migration difficulty away: trivial.** Notification is a generic context sending four named message kinds. It is an afternoon.

### 14.6 Error tracking → D-29

| Candidate | Strengths | Weaknesses | Cost at pilot | 10-year risk |
|---|---|---|---|---|
| **Sentry (Developer)** | 5,000 errors/month, 30-day retention, 1 user — enough for a two-Operator pilot. EU data residency available (R-13). SDK-level scrubbing hooks. **Sentry Crons** detects a scheduled job that did not run, which is exactly W10's silent failure. | **Advanced Data Scrubbing is Business, $80/month** (R-11). 1 user. Events are silently dropped once the quota is spent — a bad deploy can blind you for the rest of the month. | **$0** | Repricing; the free tier has held for years. |
| **Netlify built-in logs** | Already there, no new service, no PII leaving to a third party. | **24-hour function log retention on Free**, no grouping, no alerting, no stack-trace aggregation. It is a log tail, not error tracking. Does not satisfy NFR-14. | $0 | n/a |
| **Self-hosted Sentry / GlitchTip** | No third-country transfer; no quota. | Self-hosted Sentry needs Postgres, Redis, Kafka and ClickHouse — an operational estate several times larger than the product it watches, run by one person. Directly contradicts P8 and NFR-13. | Server cost + all the developer's time | You now maintain two systems. |

**Trade-off.** Netlify's logs are free and are not the capability NFR-14 asked for. Self-hosting solves R-13 and creates a bigger problem than the one it solves. Sentry's free tier is sufficient and its one relevant gap — server-side advanced scrubbing behind a $80 wall — is a gap you should not want to close by paying, because vendor-side scrubbing means the passport arrived and was then cleaned.

**Recommendation: Sentry Developer, with NFR-08 enforced in the SDK, not in the vendor.** → **D-29**. Concretely: `sendDefaultPii: false`, no request bodies, a `beforeSend` that drops events from the evidence-upload route entirely, and per-key rate limiting so one bad deploy cannot spend the month's quota in an hour. Use Sentry Crons on the W10 job as a second signal alongside FR-40 — belt and braces on the one failure that is silent by construction.

### 14.7 Schema migrations → D-30

**Candidates:** (a) Supabase CLI migration files applied from GitHub Actions on merge to `main`; (b) Supabase CLI applied manually from the developer's laptop; (c) SQL typed into the Supabase dashboard.

(c) is how most Supabase projects actually start and it is disqualified by NFR-13 before it is disqualified by anything else: a schema that exists only in a production database is not greppable, not reviewable, and not something a coding agent can reason about. (b) works and fails at exactly the wrong moment — the laptop is the only thing that knows what shipped, and there is no record of when. (a) costs a workflow file.

**Recommendation: (a).** Migrations are files in the repository, reviewed in the diff, applied by GitHub Actions on merge, rehearsed first against the second free Supabase project (R-05), and written expand/contract so that no single deploy is destructive. → **D-30**

**Migration difficulty away: none.** They are SQL files. That is the point.

### 14.8 Secrets → D-31

Not a comparison; a split, stated once so it is not improvised.

**Never in the repository, ever:** the Supabase service-role key, the R2 access key, the Stripe secret key and webhook signing secret, the Resend API key, the Sentry auth token, the Websupport registrar credentials. **Local:** `.env`, git-ignored, developer's machine only. **Production:** Netlify environment variables, scoped to the deploy context, with `NUXT_`-prefixed variables mapping into `runtimeConfig`. **Database-side:** Supabase project secrets, used by nothing in this design, because D-25 puts no logic in the database — an empty box is the correct state and worth noting so nobody fills it.

Two things that are not obvious. **The Stripe key is the Tenant's, not the developer's** (your ownership answer), which makes it the one secret whose compromise costs someone else money — treat its rotation as a two-party event. And **the service-role key bypasses RLS entirely**, so it is the single credential that renders D-24's second line of defence irrelevant; it exists only in Netlify's environment and never reaches a browser. Netlify's Smart secret detection, which would catch a leak of exactly this kind, is a **Personal-plan ($9) feature** — noted because it is the second time that €9 has bought something worth having (R-03 is the first).

**Recommendation: as split above.** → **D-31**

### 14.9 Backups at €0 → D-32

Forced by F-1. Not in your list of open topics, which is why it needs to be.

**Candidates:** (a) Supabase Pro at $25/month for daily backups with 7-day retention; (b) nightly `pg_dump` from a GitHub Actions scheduled workflow into R2; (c) accept no backups.

(c) is not available — the database holds the rental and accounting history that D-11 explicitly requires be retained when the evidence is erased, and R-05 makes loss plausible rather than theoretical. (a) satisfies NFR-03 exactly as written and costs €25/month against a hard €0 constraint, and it brings NFR-07 baggage: a 7-day PITR window containing data you have promised to erase, which you cannot selectively purge. (b) costs a workflow file and runs inside GitHub Actions' free minutes.

**Recommendation: (b).** Nightly `pg_dump` to R2, retained for a **named horizon** — the number NFR-07 asked for and which must be written down next to D-11's window, because their sum is the promise. → **D-32**

Three properties of (b) that make it better than a workaround. It gives a **more honest NFR-07 answer than the paid tier**, because you set the horizon and you can prove the rollover. It **keeps the Supabase project alive**, retiring R-12 for free. And it produces a plain SQL file in an account that can be handed to the Tenant, which is the only concrete mitigation R-06 and R-07 have. The `conditions` bucket is backed up on the same schedule; the `evidence` bucket is not, deliberately (D-27).

**Migration difficulty away: none.** It is `pg_dump`.

---

## 15. Architecture Decision Log

The map. Every decision from D-01, with its owning part and status. Reasoning is not repeated — the Part and Section column is where it lives.

| ID | Decision | Owning part | Status |
|---|---|---|---|
| D-01 | Multi-tenant *model*, single-tenant *operations*. Tenant identity on every aggregate from day one; no tenant management surface. | P1 §1 | accepted |
| D-02 | Contexts are modules in one deployable, not services. | P1 §2 | accepted |
| D-03 | Catalog is a separate context from Asset Registry. | P1 §4 | accepted |
| D-04 | Reservations bind to AssetType; the Asset instance is chosen at the counter. | P1 §4 | accepted |
| D-05 | Condition & Settlement merged into Handover & Possession for MVP. | P1 §4 | accepted — revisit when settlement stops being simultaneous with return |
| D-06 | Customer Identity & Compliance is its own context, not fields on Customer. | P1 §4 | accepted |
| D-07 | Deposit is a DepositObligation the platform records, not a Payment it processes. Verified against card holds. | P1 §6 | accepted |
| D-08 | Strict no-overbooking. No buffer. | P1 §6 | accepted |
| D-09 | The final RentalDay is consumed; the Asset rejoins the pool the next day. | P1 §6 | superseded by D-84 (and by D-67 for hourly Reservations) |
| **D-10** | **Append-only event history for Possession and condition; ordinary mutable state elsewhere; not system-wide event sourcing.** Written in §16 reconciliation due to frozen Parts 1–3. | P4 §16 (supersedes missing pointer from P1 §2) | accepted |
| D-11 | IdentityEvidence retained for Possession plus a dispute window, auto-erased; longer only with a named statute and basis in writing. | P1 §6 | accepted — **value launch-blocking (R-02)** |
| D-12 | No `rentalGranularity` property on AssetType. RentalPeriod owns its own arithmetic instead. | P1 §6 | accepted |
| D-13 | *n* Reservations plus a ReservationGroup. Never an Order. | P1 §4 | accepted |
| D-14 | Guest checkout; a Customer record belongs to exactly one ReservationGroup and is never deduplicated. | P2 §7 | accepted |
| D-15 | IdentityEvidence submitted after payment, required before HandoverOut; verification at the counter. | P2 §8 | accepted |
| D-16 | No Operator roles. Mandatory attribution instead. | P2 §7 | accepted — trigger is the third Operator |
| D-17 | Overdue notifies the Customer and surfaces to an Operator ranked by the Reservation it threatens. No automatic escalation, no automatic LostAsset. | P2 §8 | accepted |
| D-18 | Reservation states are Pending, Confirmed, Cancelled, Expired. No Fulfilled, ever. | P2 | accepted — expiry evaluated lazily per D-25 |
| D-19 | In-process domain events only. Integration events deferred until a second consumer exists. | P2 §9 | accepted |
| D-20 | UI strings externalised from day one; Catalog content single-valued Slovak. Never `name_sk`. | P3 §12 | accepted |
| D-21 | Currency lives on every monetary amount. EUR only in the pilot. | P3 §12 | accepted |
| D-22 | Operators authenticate individually. Authentication is not authorisation; no roles. | P3 | accepted |
| D-23 | Tokenised, expiring, single-purpose Customer link. View booking, submit ID. Never read evidence back. | P3 | accepted |
| **D-24** | **Supabase (Postgres) for database and auth. Not Firebase.** Cross-row aggregate invariants (D-08) are not assumed to be enforced by schema alone; see D-33 for enforcement mechanism. | P4 §14.1 | accepted |
| **D-25** | **Domain logic lives in Nitro server routes only. No client→database access, no logic in RLS or Edge Functions.** | P4 §14.2 | accepted |
| **D-26** | **Stripe, on the Tenant's own merchant account, provider-hosted payment page.** | P4 §14.3 | accepted |
| **D-27** | **Cloudflare R2, two buckets: `evidence` (unbacked, lifecycle backstop) and `conditions` (backed up).** | P4 §14.4 | accepted |
| **D-28** | **Resend for transactional email.** | P4 §14.5 | accepted |
| **D-29** | **Sentry Developer, with PII scrubbed in the SDK rather than by the vendor.** | P4 §14.6 | accepted |
| **D-30** | **Migrations are files in the repo, applied by GitHub Actions, rehearsed on a second free project, expand/contract only.** | P4 §14.7 | accepted — trigger amended by D-86 (applied on release to `production`) |
| **D-31** | **Secrets: `.env` local, Netlify env vars in production, nothing in the repo, service-role key never client-side.** | P4 §14.8 | accepted — production location amended by D-96 (Worker secrets in Cloudflare) |
| **D-32** | **Nightly `pg_dump` to R2 via GitHub Actions, with a named retention horizon. Satisfies NFR-03's intent at €0.** | P4 §14.9 | accepted — **horizon value open** |
| **D-33** | **Per-(AssetType, day) hold counter maintained in the same transaction as Reservation creation, enforcing D-08 under concurrency.** | P4 §16 | accepted — implemented; verified by OQ #23 |
| **D-34** | **Banned terms and dependency direction enforced in CI; the build fails on violation.** | P4 §16 | accepted — **not implemented (IR-03)** |
| **D-35** | **Terms acceptance recorded on ReservationGroup before payment, with version and timestamp.** | P4 §16 | accepted — mechanics implemented; terms content and pre-contractual catalogue open (OQ #1) |
| **D-36** | **Provisional RetentionDeadline at creation, re-anchored at Settlement; no evidence without an active deadline.** | P4 §16 | accepted — implemented; window set by D-61 |
| **D-37** | **Payment after Pending expiry re-acquires atomically; on failure, auto-refund and notify.** | P4 §16 | accepted — implemented |
| **D-38** | **Availability capacity is the size of the rentable pool, not the count of Assets currently in Rentable status.** | P4 §16.2 | accepted — supersedes the literal reading of D-08's "Rentable Assets" |
| **D-39** | **Reused database client and locally verified Operator sessions on the request path; remote verification retained for evidence access.** | P4 §16.2 | accepted — **token lifetime open (OQ #25)** |
| **D-40** | **A photograph counts as evidence only once its object is confirmed stored; presigned uploads are size-bounded.** | P4 §16.2 | accepted — **size value open (OQ #26)** |
| **D-41** | **Every internal scheduled endpoint records a job run; one ledger serves FR-40 and FR-44.** | P4 §16.2 | accepted |
| **D-42** | **FR-38's cookie banner is superseded: every cookie this platform sets is strictly necessary, so no consent banner is obligatory.** | P4 §16.2 | superseded by D-98 (23 Dec 2026) for the banner; the cookie inventory stays — supersedes FR-38; resolves OQ #28 |
| **D-43** | **Styling: design tokens and an owned component layer. No CSS framework, no UI kit.** | P4 §16.3 | accepted |
| **D-44** | **The banned-terms list extends to component names, props, CSS classes and i18n keys.** | P4 §16.3 | accepted |
| **D-45** | **Camera-first scanning at the counter, manual tag entry as the named fallback.** | P4 §16.3 | accepted — **UI-OQ-1 resolved: (b) and (c) both built, see below** |
| **D-46** | **The counter is a task stack, not a dashboard.** | P4 §16.3 | accepted |
| **D-47** | **Two clocks are visible in the interface, and derived facts look derived.** | P4 §16.3 | accepted |
| **D-48** | **PIN re-confirmation is per attestation, at the moment of attestation.** | P4 §16.3 | accepted |
| **D-49** | **A photograph shows its confirmation state, and a deduction is unreachable without one.** | P4 §16.3 | accepted |
| **D-50** | **Two error audiences, one translation table, no raw domain text.** | P4 §16.3 | accepted |
| **D-51** | **One formatting module. Money, dates and periods are never formatted in a component.** | P4 §16.3 | accepted |
| **D-52** | **Legally blocked copy occupies a marked slot that cannot ship silently.** | P4 §16.3 | accepted |
| **D-53** | **No third-party runtime assets in the browser. Fonts self-hosted.** | P4 §16.3 | accepted |
| **D-54** | **Catalog classification by PowerSource (at most one) and UseArea (any number), Operator-maintained; OR within, AND across.** | P4 §16.4 | accepted |
| **D-55** | **AssetType carries optional specifications, includedContents and handlingNotice as Catalog content; no domain rule reads them.** | P4 §16.4 | accepted |
| **D-56** | **Catalog images are static files shipped with the build, one per AssetType, chosen in the admin surface.** | P4 §16.4 | superseded by D-78 (trigger met: owner-managed photos); image rights open (OQ #30) |
| **D-57** | **An Accessory is its own AssetType linked to principal AssetTypes, reserved as its own Reservation in the principal's group and RentalPeriod.** | P4 §16.4 | accepted |
| **D-58** | **`S-02` un-deferred; the catalog is browsed without dates; availability is a server-derived month calendar (free / last / none) on `S-02`.** | P4 §16.4 | accepted — closes `UIF-04` |
| **D-59** | **Rent Star is the public surface's identity: blue tokens and a header gradient on the public surface only. Not per-Tenant branding.** | P4 §16.4 | accepted — resolves `UI-OQ-3` |
| **D-60** | **The pilot catalog is bootstrapped by one attributed, name-idempotent import from a reviewed CSV, at provisional tiered prices.** | P4 §16.4 | accepted — **prices provisional (OQ #29)** |
| **D-61** | **IdentityEvidence is kept 365 days, on the Tenant's legitimate interest (GDPR Art. 6(1)(f)), counted as D-36 counts it.** | P4 §16.5 | accepted — resolves OQ #2, IR-02 |
| **D-62** | **CompatibleAssetType: a symmetric, Operator-maintained suggestion link between standalone AssetTypes; added on the same RentalPeriod, never required at checkout.** | P4 §16.6 | accepted — D-57 unchanged |
| **D-63** | **Utilisation & Reporting opens as read-only statistics (`S-25`) over existing data: no aggregate, no stored derived facts, pool-based utilisation, attested money on its own line.** | P4 §16.6 | accepted |
| **D-64** | **AI tool recommendation on `S-01`: server-side, published ids only, visitor limits, monthly cap, 90-day question log as a bounded exception to Part 2.** | P4 §16.6 | accepted — processor agreement (OQ #4) |
| **D-65** | **OnSitePayment is a PIN-gated Operator attestation in Handover & Possession; HandoverOut refuses an unpaid group; one Tenant discount for paying online.** | P4 §16.6 | accepted — **discount value open (OQ #31)**; NoShow ban blocked on OQ #27; limit raised to 3 by D-85 |
| **D-66** | **Delivery and Collection: Operator-maintained DeliveryZone with a flat fee, outside it flat fee + Operator-entered km; no maps provider.** | P4 §16.6 | accepted — supersedes A-01; **fee values open (OQ #32)** |
| **D-67** | **Hourly rental inside one day and opening hours, with a buffer, a day-rate cap and a 10-minute return tolerance.** | P4 §16.6 | accepted in principle — supersedes A-04, D-12 (and D-09 for hourly); build after pilot launch; rates open (OQ #33) |
| **D-68** | **The pickup reminder is sent on the day before the RentalPeriod starts, for every ReservationGroup; the return and Overdue reminders are unchanged; D-17 stands (a NoShow releases nothing automatically).** | P4 §16.7 | accepted — answers OQ #7 for the pickup reminder |
| **D-69** | **Customer records, Delivery address and ConditionReport photos are kept 3 years after Settlement; the marketing-consent record 3 years after withdrawal. Basis: the Tenant's legitimate interest in defending claims (limitation, § 101 OZ).** | P4 §16.8 | accepted — resolves OQ #27 pending counsel; erasure built: Customer record (IR-07, #75), ConditionReport photos, Delivery address and withdrawn marketing consent (#262) |
| **D-70** | **Database backups are kept 90 days; a restore re-applies every erasure due since the dump.** | P4 §16.8 | accepted — resolves OQ #3; **prune step not yet built** |
| **D-71** | **Data stays in the EU wherever the provider offers it: Supabase eu-central-1, R2 buckets with EU jurisdiction, Sentry EU (Frankfurt). US processors rely on the EU–US Data Privacy Framework or SCCs.** | P4 §16.8 | accepted — R2 and Sentry not yet provisioned in production |
| **D-72** | **Declaring an Asset lost re-anchors its Customer's retention clock to 3 years after the declaration. ConditionReport photos and the Delivery address are erased with the Customer, on the Customer's deadline.** | P4 §16.8 | accepted — owner decision 4 Dec 2026; built (#262) |
| **D-73** | **The pilot launches without online payment: every Reservation is paid on site (D-65). Stripe stays built behind a switch, `NUXT_PUBLIC_ONLINE_PAYMENT_ENABLED`, off by default and enforced by the server.** | P4 §16.9 | accepted — owner decision 4 Dec 2026 |
| **D-74** | **Delivery and Collection are one service, priced from the road distance: (flat fee, if set) + one-way road km from the Tenant's origin × per-km rate, computed by Mapy.com at checkout. A Tenant-set maximum distance replaces the municipality zone. Beyond it, or when the price cannot be computed, the Customer asks to be called (D-66's outside-zone path, priced once per service).** | P4 §16.10 | accepted — owner decision 4 Dec 2026; supersedes D-66's zone pricing and "no maps provider"; built (#268) |
| **D-76** | **Hourly rental built: the D-33 holds counter at 30-minute slots (48 per day), opening hours Mon–Fri 7:00–17:00 and Sat 8:00–12:00 as the initial Tenant setting, a 1-hour minimum, on-site pickup and payment only.** | P4 §16.12 | accepted — owner decision 7 Dec 2026; builds D-67 before launch; foundation built (#287) |
| **D-77** | **The late return of an hourly Reservation: past the 10-minute tolerance, every started hour after the reserved end at the hourly rate, at most the day rate per started late day. The server computes it; the Operator attests it like an OnSitePayment; it is never taken from the deposit; Settlement is refused until it is attested. A settled hourly Asset rejoins the pool the same day.** | P4 §16.13 | accepted — owner decision 7 Dec 2026; built (#289) |
| **D-75** | **The Customer picks a requested time for Delivery and for Collection: 08:00–17:00 in 30-minute steps, the same list for both legs. The Operator confirms it by phone and may agree another. The half-day (`time_window`) is derived from the time and kept for older legs.** | P4 §16.11 | accepted — owner decision 6 Dec 2026; closes D-74's open delivery time; built (#282) |
| **D-78** | **Catalog images are uploaded by the Operator to a dedicated R2 bucket, several per AssetType (position 0 is primary), and served same-origin. The 44 shipped files migrate into it once.** | P4 §16.14 | accepted — owner decision 7 Dec 2026; supersedes D-56 |
| **D-79** | **`S-31` Dnes: a read-only overview of the Tenant's day (and a short look at tomorrow) at `/admin` is the admin's home; it composes existing views and links to where the work is done. Post-login stays the counter.** | P4 §16.15 | accepted — owner decision 11 Dec 2026; amends D-63 (brand link) |
| **D-80** | **The Operator's phone call confirming a Delivery/Collection time is recorded, append-only, no PIN; a different time agreed on the call becomes the leg's time while the Customer's request stays as asked; legs today and tomorrow without a call are counted.** | P4 §16.16 | accepted — owner decision 11 Dec 2026; completes D-75 |
| **D-81** | **Returning an Asset to the pool (D-09) is PIN-confirmed and attributed to the PIN's Operator; FR-36's list of PIN-gated attestations gains it.** | P4 §16.17 | accepted — owner decision 11 Dec 2026; extends FR-36 / D-48 |
| **D-82** | **A Customer may keep an optional CustomerProfile, signed in by an e-mail link through Supabase Auth: it prefills checkout, lists the person's ReservationGroups, keeps Delivery addresses and the marketing choice. The per-group Customer record stays as D-14 has it; guest checkout stays. Kept until the person deletes it (owner; counsel to confirm).** | P4 §16.18 | accepted — owner decision 11 Dec 2026; amends D-14 (no persistent identity), resolves #306 (option C) |
| **D-83** | **Opening the e-mailed on-site confirmation link confirms the ReservationGroup: S-26 POSTs on load in a browser, no second click. Still a POST from the page's script, never the GET of the link; an automated browser (`navigator.webdriver`) gets the button. A used link answers "already confirmed", at any age; only the request that marks the link sends the e-mail.** | P4 §16.19 | accepted — owner decision 14 Dec 2026; amends D-65's S-26 mechanics |
| **D-84** | **Once a returned Asset is back in the pool, its Reservation stops holding capacity from the next 30-minute slot to the end of its period: the rest of that day and every later day are released, at once and automatically. The paid period and the price do not change and nothing is refunded. Return to the pool no longer waits for the day after the period.** | P4 §16.20 | accepted — owner decision 14 Dec 2026; supersedes D-09 (and FR-05's "rejoins the pool the following day"); OQ #1 stays open |
| **D-85** | **D-65's limit is three active on-site ReservationGroups per contact, not one.** | P4 §16.21 | accepted — owner decision 14 Dec 2026; amends D-65 |
| **D-86** | **Production deploys from a `production` branch, moved to `main` only by a manual release that requires green CI, fast-forwards, and applies migrations before the code.** | P4 §16.22 | accepted — owner decision 16 Dec 2026; amends D-30's trigger; builds R-03's mitigation |
| **D-87** | **An AssetType whose pool is 0 is shown as "Momentálne nedostupné" with the shop's contact, listed last on S-01; never as a month of "taken" days. Derived, never stored.** | P4 §16.23 | accepted — owner decision 16 Dec 2026 |
| **D-88** | **One admin section, Náradie, for an AssetType and its units (S-19 + S-20); adding a tool ends with its unit count, registered right after; W9 unchanged.** | P4 §16.24 | accepted — owner decision 16 Dec 2026; bulk registration restored and look amended by D-91 |
| **D-89** | **`S-32` Prehľad replaces `S-31` Dnes at `/admin`: greeting, three tiles, "Treba vyriešiť" with only what applies, "Dnešný plán" in server order. Menu: Prehľad · Rezervácie · Náradie · Štatistiky, "▶ Pult" apart.** | P4 §16.25 | accepted — owner decision 16 Dec 2026; amends D-79 |
| **D-90** | **Rezervácie holds the tabs Dnes · Všetky · Dovozy · Oneskorené · Neprevzaté (S-30 + S-29 + the counter's Overdue/NoShow data); Dovoz leaves the menu; no second logic.** | P4 §16.26 | accepted — owner decision 16 Dec 2026 |
| **D-91** | **The admin follows the 16 December design: light bar and sidebar, the Rent Star blue, filled status pills (Overdue/NoShow filled on the admin's lists — an exception to D-47); Náradie as a table with Ceny/Filtre in the header and „Hromadne pridať kusy“ restored; one tool in four tabs.** | P4 §16.27 | accepted — owner decisions 16 Dec 2026; amends D-88, D-47 (admin lists) |
| **D-92** | **One top bar, no bare counts in the menu, light row actions, stripe-less tables, „Súvisiace“ tab; the Operator resolves a NoShow — „Príde neskôr“ (noted, stands) or „Zrušiť – neprišiel“ (cancelled and released, only for unpaid on-site groups), once, with a note.** | P4 §16.28 | accepted — owner decision 16 Dec 2026 (NoShow); narrows OQ #1 |
| **D-93** | **Náradie detail in two parts — Základné (name, prices, units) and Stránka na webe — each card saving only its own fields; pickers list the chosen and matches only; „Pridať kusy“ in the list row of a tool with no unit; whole bordered tabs; dialogs with a close button.** | P4 §16.29 | accepted — owner decisions 16 Dec 2026; amends D-88, D-91, D-92 |
| **D-94** | **The Operator can keep a ReservationGroup out of Štatistiky (the owner's trials on the production database) and put it back; nothing about the group changes; append-only `statistics_exclusions`, latest row in force; range figures leave it out, "now" figures still count it.** | P4 §16.30 | accepted — owner decision 16 Dec 2026 |
| **D-95** | **The rest of the admin reviewed on screen: rare row actions behind „⋯“ (`C-39 RowMenu`); Štatistiky with figures in the body face, three tiles a row, a framed range form, a segmented sort and right-aligned numbers; Stav systému worded and failing jobs first; Nastavenia ordered by use; Môj PIN aligned with the other pages; sentence-case form labels on the admin surface.** | P4 §16.31 | accepted — the interface's own judgment, which the owner left to it (16 Dec 2026) |
| **D-96** | **Hosting moves from Netlify to Cloudflare Workers: Nitro `cloudflare_module`, a request-scoped database client on Workers, configuration and secrets on the Worker; release on demand from `production` (D-86) unchanged.** | P4 §16.32 | accepted — owner decision 19 Dec 2026; supersedes §14.0's hosting choice and R-03's Netlify mitigation; amends D-31 (where production secrets live) and D-39 (on Workers) |
| **D-97** | **The shop map on the public surface is Google Maps, embedded click-to-load: nothing of Google's loads until the Visitor presses „Zobraziť mapu“; the link opens Google Maps. Distance pricing stays on Mapy.com (D-74).** | P4 §16.33 | accepted — owner decision 23 Dec 2026; replaces #302's same-origin Mapy.com static image; keeps D-42 (no banner) by loading the third party only on request |
| **D-98** | **A cookie banner on the public surface: „Prijať všetko“ and „Len nevyhnutné“ equally prominent, per-category settings, the choice kept in the browser (`ht_consent`) and changeable from the footer. Nothing optional loads before consent: the Google map (D-97) is the first category, analytics the next.** | P4 §16.34 | accepted — owner decision 23 Dec 2026; supersedes D-42's "no banner" (its inventory stays) |

### Long-term implications and migration difficulty — D-24 to D-32

Section 14 carries the candidates, the costs and the reasoning; repeating them here is how documents rot. What that section does not say is what each decision does to the *ten-year* shape of the system, and what it costs to reverse. That is this table's job.

| ID | Long-term implication | Migration difficulty if wrong |
|---|---|---|
| D-24 | The invariants of Part 1 live in the schema rather than in convention, which is what makes P1's "the record will be wrong" survivable — the database refuses the impossible even when the code forgets. Multi-tenancy (D-01) becomes an RLS policy plus a query predicate rather than a rewrite. | **Low for data** (`pg_dump` to any Postgres), **medium for auth** (Supabase Auth is not portable; D-22's two seats are re-created by hand, which at two rows is an afternoon). |
| D-25 | This is the decision that keeps D-02 true in practice and keeps R-09 at Medium. Contexts stay modules because there is one place they can live. The day a business rule enters an RLS policy, extraction becomes archaeology and nobody notices for a year. | **Low.** Nitro presets make the host a build target. Moving the domain later is not a migration; it is a deployment change. |
| D-26 | D-07 already made the deposit a domain obligation rather than a provider mechanism, so the card-hold extension (A-06) is a Payments-internal change whichever provider is in place. The Tenant owning the account means the money rail outlives the developer (R-07). | **Low**, and this is D-07's dividend — the anti-corruption layer means no context outside Payments knows what a payment intent is. |
| D-27 | The separation of `evidence` from `conditions` is D-06's boundary made physical: the highest-severity data has its own account, its own lifecycle, its own blast radius, and no backup. P7's promise becomes checkable rather than aspirational — you can point at one bucket and one rule. | **Low.** S3-compatible; `rclone` moves it. |
| D-28 | Notification stays commodity, which is what Part 1 wanted when it called the context deliberately stupid. No preference centre, no templates, nothing to migrate. | **Trivial.** Four named message kinds. |
| D-29 | Scrubbing in the SDK rather than at the vendor means NFR-08 holds regardless of which error tracker exists in five years, and regardless of what that vendor's free tier includes. The constraint travels with the code, not with the contract. | **Low.** The scrubbing hooks are the asset; the vendor is not. |
| D-30 | The schema becomes reviewable history rather than the current state of a production database — which is the single thing NFR-13 needs most, because an agent can read a migration and cannot read your memory of last Tuesday. | **None.** They are SQL files. |
| D-31 | The service-role key being the one credential that bypasses RLS makes it the system's real boundary; naming that now is what stops it appearing in a browser bundle in month eight. | **None.** |
| D-32 | The backup horizon becomes a privacy value, not an operations value — NFR-07's sum. Owning the mechanism rather than inheriting a PITR window is what makes D-11's promise provable. | **None.** It is `pg_dump`. |

---

## 16. Reconciliation with Part 5 (Independent Review)

Parts 1–3 are frozen, so findings from Part 5 are reconciled here through additive decisions and clarifications.

### D-10 — Event-history scope (written now)

Part 1 P4 referenced D-10 without text. The missing decision is now explicit: append-only event history is required for Possession, ConditionReport, and attestation facts where historical sequence is evidence; it is not required system-wide. Other contexts use ordinary mutable state.

Correction semantics are explicit: attestation facts carry both occurred-at and recorded-at timestamps, corrections append superseding facts, and derived conditions use occurred-at.

### D-33 — Enforcement mechanism for D-08 aggregate invariant

The D-08 invariant (active reservations per AssetType per day never exceed rentable count) is not enforced by simple schema constraints alone. MVP enforcement is a transactional per-type-per-day hold counter updated in the same transaction as Pending creation and release, with database checks against rentable capacity.

### D-34 — Terminology and boundary discipline enforced in CI

Banned terms and boundary direction are linted in CI. Build fails on banned identifiers and on dependency direction violations against the context map.

### D-35 — Contract acceptance and durable-medium record

Terms acceptance is mandatory before payment. ReservationGroup stores terms version and acceptance timestamp, and confirmation message includes durable-medium reference to accepted terms.

### D-36 — Retention edge rules for non-settled flows

IdentityEvidence gets a provisional deadline at creation. SettlementCompleted re-anchors the deadline. Non-settled paths keep finite retention; no evidence item exists without an active deadline.

### D-37 — Payment-received-after-expiry handling

When payment arrives after Pending expiry, the platform atomically attempts to re-acquire the same RentalDays. On success, confirm. On failure, auto-refund and notify.

### 16.1 AI implementation contract (Claude Code / Copilot / similar)

This section is normative for AI-generated implementation work.

**Precedence order when instructions appear to conflict**
1. Part 4 §16 reconciliation decisions (`D-10`, `D-33`…`D-37`).
2. Part 3 FR/NFR requirements.
3. Part 2 workflows and event catalogue.
4. Part 1 Ubiquitous Language and boundary definitions.

**Blocked work rule**
If an item is marked launch-blocking and unresolved in the Open Questions appendix, agents must not invent policy defaults. They may implement scaffolding, but must leave behaviour behind explicit feature flags or "not implemented" guards tied to the open-question ID.

**Database and boundary rule**
Client code must not write domain state directly to Supabase. Business invariants are enforced in server-side domain logic with explicit tests, and cross-row invariants (D-08) must use the D-33 mechanism.

**Traceability rule for generated changes**
Every non-trivial code change must cite at least one governing identifier in commit message or PR notes (for example `FR-29`, `D-33`, `NFR-08`). If no identifier can be cited, the change is out of scope.

## 16.2 Reconciliation with the implementation review (04 August 2026)

The codebase was reviewed against Parts 1–5 after milestone M4. The findings are in `docs/reviews/implementation-review-2026-08-04.md` as `IR-01`…`IR-13`; four of them require a decision rather than a task, and those four are written here. The rest are implementation work against decisions and requirements that already exist — IR-03 is D-34, IR-04 is D-32, IR-05 is D-29, IR-08 is FR-02, IR-11 is FR-10 mechanics — and are tracked as issues rather than as new ADRs, because a decision that already says what to do does not need restating in order to be done.

Parts 1–3 remain frozen. D-38 and D-42 are the only two of these that touch a frozen part's language, and both do so as a stated supersession — of a reading, for D-38; of the requirement itself, for D-42 — rather than as an edit to Parts 1–3.

### D-38 — Availability capacity is the rentable pool, not the current Rentable status count

**Raised by:** IR-01 (Critical).

**Considered:** (a) capacity is the number of Assets whose status is Rentable, which is the literal reading of D-08 and what is implemented; (b) capacity is the number of Assets *in the pool* — Rentable, InPossession and UnderInspection — excluding Unavailable and Retired; (c) capacity is projected per day from a forward model of each Asset's expected status.

**Trade-offs:** (a) conflates the two clocks Part 1 §3 calls the most important distinction in the domain. An Asset handed out today is InPossession for the duration of its Possession, while the Reservation that authorised the handover has *already* consumed a day in `asset_type_day_holds`. The same unit is subtracted twice, and it is subtracted from every future day rather than only from the days it is actually out. The direction of the error is quiet: availability is under-reported, and the pilot refuses bookings for days that are free. (c) is a projection engine — speculative structure of exactly the kind P8 refuses, and it would additionally require the system to predict a return date it has already declined to trust (P1). (b) costs one changed query and one changed sentence.

**Recommended: (b).** Capacity for an AssetType is the count of its Assets in Rentable, InPossession or UnderInspection status. Unavailable and Retired are excluded.

**Why:** `asset_type_day_holds` is already the per-day commercial ledger, and D-33 already makes it authoritative under concurrency. Capacity is the *physical* quantity that ledger is measured against, and pool membership is a durable fact about a unit rather than a statement about where it is standing this afternoon. Unavailable and Retired are excluded precisely because they *are* statements that the unit has left the pool. The consequence is one the specification already committed to elsewhere: an Overdue Asset does not reduce future capacity — the shortfall it threatens is surfaced by FR-29's ranking, exactly as Part 5 Finding 12 framed it and as `server/utils/overdue-noshow-views.ts` already computes. The current query silently contradicts that view.

**What this supersedes, precisely.** Not D-08, whose invariant is unchanged and whose strictness is unchanged. What is superseded is the literal reading of the phrase "Rentable Assets of that type" in D-08 and FR-03/FR-04, which Part 1 wrote before Handover & Possession existed to move Assets out of Rentable status; at that time the two readings were indistinguishable. Every occurrence of that phrase in Parts 1–3 is to be read as "Assets of that type in the rentable pool", as defined here.

**Obligation:** the D-08 test set that CLAUDE.md already makes mandatory gains one case — a HandoverOut does not change availability for any day outside the Reservation's own RentalPeriod.

**Left open:** an Asset marked Unavailable leaves the pool immediately and for all future days. Whether a damaged unit with a known return-to-service date should instead leave the pool only until that date is a real question and is deferred as OQ #24; the answer affects only Unavailable, never the handover path.

### D-39 — Connection reuse and session verification on the request path

**Raised by:** IR-09 (Medium), R-16.

**Considered:** (a) a Postgres client created and ended per dependency per request, with the Operator session verified by a remote Supabase Auth call on every request — what is implemented; (b) a module-scope client reused across invocations, one client per request shared by every dependency, and local verification of the access token's signature and expiry, with the remote call reserved for the refresh path; (c) an external connection pooler or proxy in front of Supavisor.

**Trade-offs:** (a) is simple and honest and its comments justify it by NFR-04's refusal of scaling apparatus, which is a fair reading of the wrong thing: postgres.js already owns a pool, so creating one per request does not avoid apparatus, it discards apparatus that already exists. The cost lands on the one endpoint the whole product is organised around — a scan pays an auth round trip plus two connection setups before any domain work starts (NFR-02, P3) — and it holds two pooler connections per request where one would do, which is Part 5 Finding 4's exhaustion cliff. (c) is apparatus NFR-04 genuinely does refuse, at a load that is a rounding error.

**Recommended: (b).**

**Why:** the latency requirement is not general; there is exactly one, and this is the path it names. Reuse costs nothing structural and removes both fixed costs from that path.

**The honest cost, stated so nobody discovers it later.** Local verification means a revoked session stays usable until its access token expires, so NFR-09's revocability becomes revocability *within a bounded lag* rather than immediately. That lag is the access token's lifetime and it must be a named value (OQ #25). Two carve-outs keep the trade acceptable: the refresh path always goes to Supabase Auth, so revocation is real at every refresh; and any route that hands out a presigned read URL for IdentityEvidence keeps the remote check, because NFR-06 is the requirement that bought individual authentication in the first place (D-22) and it is the one place where a lag is not affordable.

**What must not change:** `prepare: false` stays. It is required by Supavisor's transaction pooling (D-24, D-25 §14.2) and is unaffected by this decision; a reused client makes it *more* important, not less.

### D-40 — A photograph is evidence only once its object is confirmed stored

**Raised by:** IR-10 (High), R-17.

**Considered:** (a) record the ConditionReport or IdentityEvidence row when presigned URLs are issued and treat it as complete — what is implemented; (b) record the row unconfirmed, confirm the object's presence in a second step, and count only confirmed rows as evidence; (c) proxy uploads through Nitro so the server sees the bytes.

**Trade-offs:** (a) allows FR-20's paired-evidence check — "no deduction without both reports", the mechanism that makes a deduction defensible rather than a shouting match (P1 corollary, W8) — to pass against two rows naming objects that do not exist. That is worse than an absent check, because it manufactures confidence at the exact moment a dispute requires the opposite. (c) puts multi-megabyte bodies through a serverless function with a 10-second synchronous cap (R-08) and pays egress twice; it also breaks the reason R2 was chosen for photographs at all (D-27, R-10). (b) costs one column, one confirmation call and one sweep.

**Recommended: (b).** A photograph row is created unconfirmed. A confirmation step verifies the object exists before the row counts as evidence. FR-20 counts confirmed reports only. Unconfirmed rows older than the presigned URL's own lifetime are swept, and the sweep records its run under D-41.

**Why:** P1 says the system is a ledger of claims about the physical world. An object key is a claim that a photograph exists, and this is the one place where the claim is cheap to check against the world it describes — a single HEAD against a bucket the platform controls. Everywhere else in this system the physical world is genuinely unobservable and correction is the answer (P1, FR-24); here it is observable, and declining to look is the failure.

**Second, smaller obligation in the same place.** Presigned uploads currently constrain content type and not content length. The D-23 link is by design a bearer token that lands in an inbox (its risks are accepted there), and it grants an upload URL against a 10 GB free tier (R-10). Presigned uploads carry a content-length range; the value is OQ #26.

### D-41 — Scheduled jobs record their runs

**Raised by:** IR-06 (High).

**Considered:** (a) a bespoke last-run marker for the erasure job, which is the only job FR-40 names; (b) a job-run ledger written by every internal scheduled endpoint; (c) rely on GitHub Actions run history and Sentry Crons.

**Trade-offs:** (c) is not availability to the owner, which is what FR-40 asks for — it is availability to the developer, in two third-party consoles, one of which retains logs for a bounded period. It also fails R-07's test: the Tenant cannot see it. (a) satisfies the Must and leaves the sweep, the three reminder dispatchers and the D-32 backup with the same silent-failure shape and no answer. (b) costs one table.

**Recommended: (b).** Each internal scheduled endpoint writes a row: job name, started-at, finished-at, outcome, and a count of whatever it processed.

**Why:** NFR-14's argument for FR-40 was that W10's erasure is the only failure in the system that is silent by construction. That was true of the system as specified; as built there are now six scheduled jobs and the argument applies to all of them — a reminder dispatcher that stops running is silent in exactly the same way, and its consequence is the return reminder that Part 1 §4 calls the highest-leverage operational lever the business has. One ledger serves FR-40 (Must) and most of FR-44 (Should), and Sentry Crons (D-29) stays as the independent second signal rather than the only one.

**Boundary:** this is an operations record, not a domain event. It is not in Part 2's catalogue, nothing reacts to it, and it carries no Tenant-scoped domain meaning — it is platform housekeeping, in the same category as a log.

### D-42 — FR-38's cookie banner is superseded by an accurate cookie inventory

**Raised by:** IR-13 (Low), OQ #28.

**Considered:** (a) implement FR-38 as written — a banner declining non-essential cookies by default; (b) run the cookie inventory FR-38's own issue asked for once IR-05 (Sentry) and IR-12 (frontend) landed, and let the inventory's result decide whether a banner is the accurate obligation.

**Trade-offs:** (a) builds a UI surface, a consent-state cookie of its own, and a piece of user friction against cookies that, on inspection, need no consent in the first place — training Visitors to click through a banner that protects nothing is worse than not asking, because it teaches the same reflex for the day a banner *does* matter. (b) costs one audit.

**The inventory.** Every cookie this platform sets, found by grepping every `setCookie` call in `server/`: `ht_operator_at` / `ht_operator_rt` (`server/utils/operator-session.ts` — the Operator's own session, D-22) and `ht_checkout_group` (`server/utils/checkout-session.ts` — scopes the checkout → accept-terms → pay sequence to the browser that started it, D-14). (§16.18, D-82, adds `ht_customer_at` / `ht_customer_rt` and `ht_customer_pkce` for the optional CustomerProfile sign-in, same properties.) All three are httpOnly, first-party, and set only in service of an action the person in front of the browser explicitly took (logging in as an Operator; starting a checkout) — the ePrivacy Directive Article 5(3) "strictly necessary for the service explicitly requested" exemption, which is what FR-38 exists to satisfy compliance with in the first place. No analytics, no advertising, no third-party embed sets anything. Client-side code sets no cookie of its own (`app/` has no `document.cookie` or `useCookie` call).

**A second thing the inventory found, and where it does *not* belong.** `sentry.client.config.ts` (D-29/IR-05) shipped with Sentry's default client integrations, which include automatic browser-session tracking — a network beacon to Sentry on every page load and route change, for every Visitor, not only ones who error. Read directly against the installed SDK: this touches no cookie and no `localStorage`/`sessionStorage`, so it does not implicate FR-38 at all. It is real, though — it is a per-Visitor request to a third-party processor — and it belongs in OQ #4's controller-processor conversation, not this one. Disabled pending that conversation (issue #81), since NFR-04 already scoped Sentry to "error tracking only" and nobody had opted into session tracking specifically.

**Recommended: (b), with the answer now known.** No cookie this platform sets requires consent. FR-38 is superseded: no banner is built.

**Why:** a banner is the mechanism FR-38 named to satisfy the underlying legal obligation (consent for non-essential storage) — it was never the obligation itself. Where the underlying obligation doesn't bind, building its named mechanism anyway is cargo-culting a compliance UI onto a system that doesn't need one, at the direct cost Part 1 §4 warns against elsewhere in this spec: a control that exists for its own sake trains the person subject to it to stop reading it.

**What this supersedes, precisely.** FR-38 itself ("A cookie banner, declining non-essential by default"), not NFR-10 (the ePrivacy compliance obligation NFR-10 points at) — NFR-10 is satisfied *by* this inventory, not superseded by it. If a future cookie is ever added that is not strictly necessary (a real analytics tool, a marketing pixel), this decision no longer covers it and FR-38's obligation re-attaches to that specific addition.

**Obligation, replacing the banner:** the privacy notice (OQ #4's own paperwork) carries a maintained statement of exactly what is set and why — the three cookies named above, kept current as this inventory would need to be redone if a fourth is ever added.

**Left open:** OQ #4 (controller–processor agreement) is untouched by this decision — Sentry's per-Visitor session beacon, disabled here, is exactly the kind of processor relationship that conversation needs to cover once (if) it is re-enabled.

## 16.3 Interface Design Foundation reconciliation (12 August 2026)

`docs/design/interface-design-foundation.md` proposed the presentation and interaction layer as `UI-D-01`…`UI-D-11`, approved in full. Promoted here as `D-43`…`D-53`, in `UI-D-XX` order; each entry cites its own `UI-D-XX` for traceability back to the fuller reasoning, screen specs and component inventory in that document, which remains the governing reference for *how* these decisions are carried out (tokens, screens `S-01`…`S-24`, components `C-01`…`C-20`) — only the decisions themselves are ADR-log material. Deliberately adds no `FR`/`NFR`/`W`/`P`/`F`/`IR` identifiers: this pass specifies how existing requirements are presented, never what the product does.

### D-43 — Styling: design tokens and an owned component layer (`UI-D-01`)

**Considered:** (a) CSS custom properties in one global stylesheet plus a small owned component layer; (b) Tailwind; (c) a component kit — Nuxt UI, PrimeVue, Vuetify.

**Trade-offs:** (c) imports a vocabulary this project has spent five documents constraining — kits ship `Card`, `Item`, `Menu`, and their prop names will put `item` in templates the same week `CLAUDE.md` bans it — and it makes `D-34`'s mechanical enforcement fight the dependency instead of the developer. (b) is defensible — no runtime, easy to delete — but its cost is that consistency lives in habit rather than in one file. (a) costs about 300 lines of CSS and roughly twenty small components, the same amount of work either way, with every colour, size and radius in one greppable file.

**Recommended: (a).** Tokens as CSS custom properties in `app/assets/css/tokens.css`, a base layer in `base.css`, components in `app/components/`. Scoped styles per component, tokens only — a raw hex or px value in a component is a review failure, exactly as a Slovak literal is under `D-20`.

**Why:** it is the option whose enforcement is mechanical and whose vocabulary is ours.

**Obliges:** `tokens.css` is the single source of colour, spacing, type and radius; no third-party CSS or font CDN at runtime (`D-53`); components named from Part 1's Ubiquitous Language (`D-44`).

### D-44 — The banned-terms list extends to component names, props, CSS classes and i18n keys (`UI-D-02`)

**Considered:** (a) domain vocabulary applies to server code only; (b) it applies to everything the repository contains.

**Trade-offs:** (a) is how `Item`, `Order` and `Cart` re-enter through the back door — a `CartSummary.vue` teaches the next agent that a cart exists. `useReservationDraft.ts` already got this right, deliberately, and its own comment explains why.

**Recommended: (b).** Extend `D-34`'s CI grep to `app/**`, including component filenames, prop names, CSS class names and i18n keys. **Note on current state:** `id-denylist` already runs against `**/*.{js,ts,vue}`, so identifiers in `<script>` blocks in `app/` are already checked — the gap this closes is narrower than a first read suggests: CSS class-name strings and `sk.ts` object keys, neither of which `id-denylist` reaches today.

**Why:** the vocabulary is `NFR-13`'s main instrument. A vocabulary that stops at the server boundary has a hole where the UI lives.

### D-45 — Camera-first scanning at the counter, manual tag entry as the named fallback (`UI-D-03`)

**Considered:** (a) keep the typed tag-code field; (b) `BarcodeDetector` (native, no dependency) with the typed field retained as fallback; (c) a JS decoder library (`zxing`/`jsQR`) with the typed field as fallback.

**Trade-offs:** (a) is the current state and forfeits the product's reason to exist — `P3` and `NFR-02` name scan-to-resolution as the one latency requirement worth having, and the interface currently makes the Operator read an opaque code off a sticker and type it while holding a drill. (b) costs one API call and no dependency, resolves in tens of milliseconds, and is unavailable on some browsers (notably Safari). (c) works everywhere and costs a decoding library plus a camera pipeline.

**Recommended: (b), with (c) held in reserve, decided by the actual counter device (`UI-OQ-1`).** The typed field never goes away — it is the fallback for a damaged tag, a dead camera and a denied permission — but it stops being the primary path.

**Why:** `NFR-01` already accepts the counter cannot work without connectivity; it does not follow that it should also not work without typing. This is the single highest-value UI change in the reconciliation.

**Obliges:** a scan component owns camera permission, the no-camera state, the decode-failed state and the manual fallback in one place; a decoded tag code follows exactly the same path as a typed one (`POST /api/handover/scan`) — `FR-17`'s "the domain resolves the intent" is untouched.

**`UI-OQ-1` resolved (2026-08-12):** confirmed on a real device — `BarcodeDetector` is a Chromium-only API; no WebKit engine implements it, so it is absent from every browser on iOS (Apple requires all of them, including Chrome, to run on Safari's engine). Rather than a single device-dependent choice between (b) and (c), both are now built as tiers: native `BarcodeDetector` where it exists (hardware-backed, costs nothing), `jsQR` decoding the same video frame via canvas everywhere it doesn't, typed entry as the final fallback unchanged. See `app/components/ScanTarget.vue`.

### D-46 — The counter is a task stack, not a dashboard (`UI-D-04`)

**Considered:** (a) worklist and task panels on one scrolling screen (current shape); (b) a stack — worklist is home, a task takes the whole screen and returns.

**Trade-offs:** (a) shows more and is worse: during a handover the Operator has photos in flight and a customer waiting, and the surrounding worklist is an invitation to lose the task. (b) costs an explicit back affordance and a guard against abandoning in-flight uploads.

**Recommended: (b).** One task on screen, a visible step header naming the workflow and the Customer. Back is explicit and warns when uploads are incomplete or a PIN prompt is pending.

**Why:** `W4` and `W5` are strictly sequenced workflows and the interface should look like the workflow, not like an inventory of what is available.

### D-47 — Two clocks are visible in the interface, and derived facts look derived (`UI-D-05`)

**Considered:** (a) show a single status per row; (b) show the commercial expectation and the physical reality as two distinct rails, with derived facts rendered differently from stored states.

**Trade-offs:** (a) is what every rental UI does and is the exact failure `P1` names: a row that says "Overdue" as if that were a status trains everyone, including the next agent, to believe it is one. It is not — `FR-28` derives it, stores it and emits nothing.

**Recommended: (b).** Stored states (`Pending`, `Confirmed`, `Cancelled`, `Expired`; Asset statuses) render as solid chips. Derived facts (`Overdue`, `NoShow`, shortfall risk) render in a visually distinct hazard treatment never used for a stored state. Where both clocks are relevant, expected and actual are two labelled lines, never merged into one.

**Why:** this is the project's central architectural insight made visible, and the interface is where it would otherwise be silently reversed.

### D-48 — PIN re-confirmation is per attestation, at the moment of attestation (`UI-D-06`)

**Considered:** (a) PIN once on entering the counter surface; (b) PIN at the moment each attesting action is submitted; (c) PIN once per Customer interaction.

**Trade-offs:** (a) and (c) turn `F8`'s answer back into a session, which is the thing `NFR-06` is worried about when the phone is left on the counter. (b) costs one modal and one extra tap per attestation, on a workflow that has at most three.

**Recommended: (b).** A modal invoked by the submit action for `DepositTaken`, `DepositReturned`, ConditionReport and LostAsset declaration (`FR-36`). Never prefilled, never remembered, cleared on close, `autocomplete="off"`, `inputmode="numeric"`.

**Why:** the PIN's whole purpose is to bind *this attestation* to *this human* (`D-16`, `FR-34`). A PIN entered ten minutes ago attests to nothing.

### D-49 — A photograph shows its confirmation state, and a deduction is unreachable without one (`UI-D-07`)

**Considered:** (a) show the photo when the upload completes; (b) show each photo's own state through `D-40`'s sequence — requested → uploading → confirmed — with retry, and gate the settlement deduction path on confirmed pairs.

**Trade-offs:** (a) is the current behaviour and produces the exact failure `D-40` was written for: the Operator believes evidence exists, the row exists, the object does not, and the discovery happens during a dispute. (b) costs a per-file state machine in one component.

**Recommended: (b).** The Settlement screen shows the paired-evidence status for the RentalAgreement and disables the deduction path when `FR-20` would reject it, with the reason stated, never a silently dead control.

**Why:** `FR-20` is a domain rule the Operator experiences as a refusal at the worst possible moment. The interface should make the refusal predictable ten seconds earlier.

### D-50 — Two error audiences, one translation table, no raw domain text (`UI-D-08`)

**Considered:** (a) show `statusMessage` to Operators, friendly copy to Customers (current); (b) never show server-authored text to anyone; map error codes to Slovak strings in the catalogue.

**Trade-offs:** (a) is why an Operator can be shown `RetentionWindowNotConfiguredError` verbatim. It also drifts: the domain's error text is written for a log, and changing a log message becomes an unnoticed UI change. (b) requires server routes to return a stable code, the only server change this pass asks for.

**Recommended: (b).** Domain errors carry a stable code; `app/i18n/sk.ts` holds `errors.<code>` in two registers where they differ — Operator-facing (specific, actionable) and Customer-facing (plain, never technical). Unknown code → `common.somethingWentWrong`, and the code goes to Sentry, not to the screen.

**Why:** `D-20` says no user-facing string outside the catalogue. English domain-error text on a Slovak counter is a user-facing string outside the catalogue.

### D-51 — One formatting module: money, dates and periods are never formatted in a component (`UI-D-09`)

**Considered:** (a) per-page helpers (current — `toEuros` reimplemented in four files); (b) `app/utils/format.ts` with `formatMoney`, `formatDay`, `formatDayRange`, `formatDateTime`, all Slovak-locale, all currency-aware.

**Recommended: (b).** `formatMoney({amount, currency})` → `12,50 €` via `Intl.NumberFormat('sk-SK')`; days as `12. 8. 2026`; ranges as `12. – 14. 8. 2026`; timestamps in `Europe/Bratislava`, never raw ISO. Date *arithmetic* stays where Part 4 already puts it — the UI formats, it does not compute.

**Why:** `D-21` says every amount carries its currency; four private implementations are four places to forget it.

### D-52 — Legally blocked copy occupies a marked slot that cannot ship silently (`UI-D-10`)

**Considered:** (a) plausible placeholder text; (b) a visibly marked draft slot, plus a build-time guard.

**Trade-offs:** (a) is how a draft terms text reaches a real Customer. `checkout.vue` currently does this honestly — the notice says the wording is provisional — but honesty in a comment is not a mechanism.

**Recommended: (b).** Blocked copy (`OQ #1` terms and pre-contractual information, cancellation, `FR-38`/`D-42`/`IR-13` privacy text) lives in `sk.ts` under a `draft.` prefix with a visible in-page marker, and a CI check fails a production build while any `draft.` key is referenced.

**Why:** it is the cheapest possible closure of the one failure mode that is silent, the same argument `NFR-14` makes for `FR-40`.

### D-53 — No third-party runtime assets in the browser; fonts self-hosted (`UI-D-11`)

**Considered:** (a) Google Fonts / CDN; (b) self-hosted subset fonts, no third-party requests at all from the platform's own pages.

**Trade-offs:** (a) is one line and puts a third-party request — carrying an IP address and a referrer — on every page a Visitor loads, precisely the category of thing `FR-38`'s banner exists to ask about. (b) costs two `woff2` files and a `@font-face` block.

**Recommended: (b).** IBM Plex, subset to Latin Extended-A. Stripe is a redirect to a hosted page (`NFR-05`), not an embed, so it adds no third-party request to the platform's own pages.

**Why:** this is the fact that makes `D-42`'s conclusion architectural rather than incidental — if the browser makes no third-party request and sets nothing but a strictly necessary session cookie, there is no non-essential consent to collect.

## 16.4 Catalog presentation and the pilot catalog (1 October 2026)

The pilot Tenant supplied its catalog (48 AssetTypes, 52 Assets), product photographs and a set of public-surface mockups under its trading name, **Rent Star**. The mockups need things that FR-01 does not have: filters, photographs, structured technical parameters, optional add-ons offered on a tool's page, and a per-AssetType page with an availability calendar, which `S-02` had deferred. Each of these is new scope. It is recorded here as decisions rather than as new FRs, following the §16.2 and §16.3 convention, because Parts 1–3 are frozen. Each decision was put to the developer as a choice between options, and the chosen option is what is recorded.

Parts 1–3 remain frozen. This section adds three Ubiquitous Language terms (below), extends Catalog's content, and un-defers `S-02`. It touches no invariant: D-08, D-33, D-38, FR-20 and FR-33 are unchanged.

### Ubiquitous Language additions

| Term | Meaning | Owned by |
|---|---|---|
| **PowerSource** | How an AssetType is powered, as a Visitor filters by it: for example *Aku*, *Elektrina*, *Benzín*. An AssetType has at most one; a hand tool has none. Tenant-scoped, Operator-maintained, ordered. | Catalog |
| **UseArea** | A kind of job an AssetType is used for, as a Visitor filters by it: for example *Záhrada*, *Stavba*, *Čistenie*. An AssetType may have several or none. Tenant-scoped, Operator-maintained, ordered. | Catalog |
| **Accessory** | An AssetType offered only alongside one or more *principal* AssetTypes (a drill-bit set with a hammer drill, a microphone with a speaker). It is a full AssetType in every other respect: it has its own Assets, AssetTags, day rate, deposit and availability, and it is reserved as its own Reservation. | Catalog (the link); Availability & Reservation (the checkout rule) |

**Naming guard.** None of these is a *category*: CLAUDE.md already reserves the refusal of `category` for AssetType itself, and a generic "category" field is how the two dimensions of D-54 would collapse into one. None of them is a *tag* either, which is the sharper hazard: **AssetTag** is the physical QR code (P3), and a filter chip called a "tag" in code would make every grep for AssetTag ambiguous. None of them is an *option*, *variant* or *extra* on a Reservation (D-57).

### D-54 — Catalog classification: PowerSource and UseArea

**Considered:** (a) free-form labels on AssetType; (b) two typed dimensions, PowerSource (at most one per AssetType) and UseArea (any number), each a Tenant-scoped list the Operator maintains; (c) the same two dimensions as fixed enums in code.

**Trade-offs:** (a) has no filter semantics: "Aku" and "Záhrada" become peers, and selecting both returns petrol lawnmowers. (c) is the smallest build, but it makes a Catalog value a deploy. Part 3 §12 draws the line the other way: prices and deposits are business data, not configuration. What kinds of job the Tenant rents for is the same kind of fact. (b) costs two small tables, one join table and a section of `S-19`.

**Recommended: (b).** Filter semantics: OR within a dimension, AND across dimensions. Selecting *Aku* and *Záhrada* + *Stavba* returns battery-powered AssetTypes used in the garden or on a building site. Rules:
- Labels are single-valued Slovak Catalog content (D-20). Order is explicit.
- Writes carry Operator attribution (FR-34). Every read is Tenant-scoped (FR-33).
- Removing a PowerSource or UseArea that an AssetType still uses is refused, not cascaded. Unassigning it first is a deliberate act.
- Classification is presentation data for filtering. No domain rule reads it.

**Why:** it is the reading of the mockup that gives a filter the answer a Visitor means. Making the lists Operator-maintained keeps it on the business-data side of Part 3 §12(e).

### D-55 — AssetType presentation content

**Considered:** (a) keep a single `description` and put everything else in it; (b) add structured, optional Catalog content alongside `description`.

**Recommended: (b).** An AssetType additionally carries:
- **specifications**: an ordered list of label/value pairs, such as *Príkon: 1 800 W*.
- **includedContents**: what comes with the tool, such as *1× batéria, kotúč na rezanie*.
- **handlingNotice**: an operating caution the Customer must see before reserving, such as *POZOR! Tankujte DIESEL*.
- **image**: see D-56.

All of it is optional, single-valued Slovak Catalog content (D-20), and it is edited in `S-19` under FR-37.

**Boundary:** none of it is a domain rule. A handlingNotice is information shown to a Visitor. It is not a condition of HandoverOut, not something the Operator attests, and not part of the terms version D-35 records. Anything that ever needs to be accepted belongs in the terms, which remain OQ #1.

### D-56 — Catalog images are static files shipped with the build (pilot)

**Considered:** (a) images in `public/catalog/`, converted to one web format at a bounded size. The AssetType records a file name, and the Operator chooses it in `S-19` from the files that shipped. (b) Operator upload into a third R2 bucket, served through a same-origin route. (c) A public R2 bucket URL.

**Trade-offs:**
- (c) is a third-party request on every catalog page and is refused by D-53.
- (b) is the right end state. It costs a bucket, presigned upload, a serving route with caching, and D-40's confirmation step for an object that is not even evidence.
- (a) costs a developer commit when a photograph changes. At one photograph per AssetType and a catalog that changes a few times a year, that is cheap.

**Recommended: (a).** One image per AssetType. An AssetType without one renders a neutral placeholder, never a broken image.

**Trigger to revisit:** the owner needs to change photographs without the developer, or a second Tenant arrives. The latter makes images per-Tenant content, which static files cannot be.

**Left open:** the right to use manufacturer product photographs on a commercial site (OQ #30).

### D-57 — Accessory: an AssetType offered only alongside a principal AssetType

**Considered:**
- (a) Describe the add-on in includedContents and track nothing.
- (b) The Accessory is its own AssetType, linked to one or more principal AssetTypes. It is reserved as its own Reservation, in the same ReservationGroup and for the same RentalPeriod as its principal.
- (c) Options or variants on a Reservation: quantity-level sub-units of the principal.

**Trade-offs:**
- (c) is refused by name. It breaks D-13's "a Reservation claims one AssetType", and it is the quantity-level tracking A-07 declares a model change.
- (a) is right for things that always travel with the tool (a battery in the box). It is wrong for things the Customer may or may not take, the Tenant owns a countable number of, and the counter must see come back.
- (b) needs no new mechanism for availability, holds, handover or deposit. D-08, D-33 and D-38 apply to an Accessory exactly as to any AssetType, because it is one.

**Recommended: (b).**
- **Link:** the link is Catalog data (principal ↔ Accessory, many-to-many, Tenant-scoped, Operator-maintained). An AssetType that is linked as an Accessory to at least one principal is not listed on its own in `S-01`; it is offered on its principal's `S-02` page. It remains a published AssetType, because availability and checkout need it.
- **Checkout rule:** checkout refuses a ReservationGroup in which an Accessory Reservation has no Reservation for one of its principals in the same group, with the same RentalPeriod and at least the same quantity. This is a domain rule, so it lives in Availability & Reservation's checkout. It is never enforced by the browser alone (D-25).
- **Price and deposit:** the Accessory's day rate and deposit are its own (FR-01). Its DepositObligation adds to the group's like any other AssetType's.

**Consequence accepted with open eyes:** an Accessory's Assets go through the counter like every Asset. Each has its own AssetTag scan, its own HandoverOut and RentalAgreement (FR-22), and its own ConditionReports with photographs at both ends (FR-19). A drill-bit set therefore costs the Operator two scans and two sets of photographs per rental. That is the price of the Tenant being able to prove the set came back. If it turns out to be too expensive for some Accessory, the answer is to move that Accessory to includedContents, not to weaken FR-19.

### D-58 — `S-02` AssetType detail is un-deferred; the catalog is browsed without dates

**Considered, for `S-01`:** (a) keep the date range above the list and availability on every card, which is `UIF-04`'s fan-out multiplied by the catalog's real size of about 44 listed AssetTypes; (b) list without dates, filtered by D-54, and move availability to `S-02`.

**Recommended: (b).** `S-01` shows photograph, name, day rate and the filters. `S-02` (`/naradie/:assetTypeId`) shows:
- the D-55 content and D-56 image;
- day rate and deposit with equal weight (FR-02);
- an availability calendar;
- the Accessory checkboxes (D-57);
- the primary action, labelled **Rezervovať**, which adds to the Reservation draft.

FR-02 is met by `S-01` and `S-02` together: availability and DepositObligation are both visible without identifying the Visitor and without writing a record. `UIF-04` is closed by this decision rather than by a batched endpoint.

**The calendar:**
- The server returns one month at a time: every day with its weekday, whether it is selectable (not before today in `Europe/Bratislava`) and a derived availability level.
- There are three levels: **free**; **last** (exactly one unit free, where the pool holds more than one); **none**. They are computed from D-38's pool minus holds.
- The browser does no date arithmetic (D-51, §7.8). The month layout and the previous and next month keys come from the server.
- The levels are derived facts and get the derived treatment (D-47), never a state chip.
- A Visitor selects a RentalPeriod by choosing its first and last day. A range containing a *none* day cannot be selected.
- The calendar is advisory. D-33's conditional hold at checkout remains the only authority, and a race lost there is shown as the checkout error it already is.

**Terms acceptance stays where D-35 put it:** once per ReservationGroup, at checkout, before payment. The mockup's per-page checkbox is not built. `S-02` links to the terms.

### D-59 — Rent Star is the public surface's identity (resolves `UI-OQ-3`)

**Considered:** (a) keep §4 of the interface design foundation as the public identity; (b) Rent Star's blue palette and gradient header on the public surface only, with the admin and counter surfaces unchanged; (c) Rent Star everywhere.

**Trade-offs:** (c) spends the counter's contrast-first palette (§4, D-45's daylight scanning) and its "act here" signal yellow on a brand, on the one surface where colour is an instrument. (a) ignores the Tenant's own identity on the only surface its Customers see.

**Recommended: (b).**
- The public layout gets a `data-surface='public'` token override: the Rent Star blues, and a gradient allowed in the page header only.
- The design foundation's "no gradients" (§4.1) is superseded for that one element on that one surface.
- The name is a string in `sk.ts`. The wordmark is typeset in IBM Plex Sans Condensed until a vector logo is supplied.

**Not per-Tenant branding.** Part 3 §12(d) keeps that `[Future]` with the second Tenant as its trigger, and this decision does not build it. There is no Tenant branding table, setting or switch. The pilot's identity simply is the public surface's identity, exactly as §4 was before.

**Obligation:** NFR-11's contrast floor applies to the gradient. White text must clear 4.5:1 against the *lightest* point it overlaps, which rules out text over the mockup's pale end. The header text sits over the dark end, or the gradient is darkened until it passes.

### D-60 — The pilot catalog is bootstrapped by one import, at provisional prices

**Considered:** (a) the Operator types 48 AssetTypes and 52 Assets into `S-19` and `S-20`; (b) a one-shot server-side import from a reviewed CSV, using the existing Catalog operations and the existing FR-25 bulk registration.

**Recommended: (b).**
- **Source:** `docs/catalog-source/pilot-catalog.csv`, reviewed and corrected by the Tenant first.
- **Attribution:** every write is attributed to the owner's Operator identity (FR-34, D-16). There is no system actor.
- **Idempotence:** idempotent by AssetType name within the Tenant. An existing name is skipped, never updated. After the import, the admin surface is where the catalog changes.
- **Asset registration:** Assets are created through bulk registration with fresh AssetTags. They stay pending activation until tagged and marked Rentable (W9), so the pool, and with it availability, grows as tags go onto the physical tools, not at import time.

**Provisional prices, recorded as such:** the CSV carries no prices. At the Tenant's instruction, day rates are set by tier: 15 € for hand-held tools, 20 € for larger machines, 25 € for engine-driven and professional machines. Deposits are five times the day rate, and Accessories are 5 € per day with a 25 € deposit. Three rates come from the mockups (15, 15 and 25 €). All of them are editable in `S-19` (FR-37). **They are placeholders, not the Tenant's price list, and confirming them is launch-blocking (OQ #29).**

## 16.5 Launch questions answered (20 October 2026)

### D-61 — IdentityEvidence retention: 365 days, legitimate interest (resolves OQ #2, IR-02)

**Decided by the Tenant on 20 October 2026.**
- **Window:** `RETENTION_WINDOW_DAYS = 365`.
- **Counting:** D-36 counts it. A provisional deadline is set from creation. It is re-anchored to 365 days after Settlement, once the deposit is resolved. A rental that never settles (a NoShow, a rejected verification) keeps the provisional deadline. FR-16's scheduled erasure removes the object when the deadline passes.
- **Lawful basis:** the Tenant's legitimate interest (GDPR Art. 6(1)(f)) in being able to identify who rented a tool until claims over that rental are settled: an unreturned or damaged tool, a disputed deduction, a card dispute over the rental fee.
- **Dispute timelines:** one year after Settlement covers the usual 120-day card-scheme dispute window with room to spare (Part 5 Finding 5).

**What this does not settle:**
- The real promise to a Customer is the window plus the backup horizon. The evidence bucket is unbacked (D-32), but its database rows are backed up (OQ #3).
- The legitimate-interest balancing test, and whether Act No. 18/2018 Coll. permits copying an official document on this basis, are for the Tenant's counsel to confirm in writing (lawyer brief §3). If counsel requires consent instead, the upload flow must record it, and this decision is superseded.
- The privacy notice must state the window and the basis.

## 16.6 Client feedback decisions (15–18 November 2026)

On 15 November 2026 the pilot Tenant asked for seven changes. Each was discussed with the owner between 16 and 18 November and the agreed option is recorded here: `docs/client-feedback/2026-11-15-poziadavky-klienta.md` holds the discussion, and issues #210, #211, #214–#218 hold the build scope. As in §16.4, Parts 1–3 stay frozen. These are new decisions with explicit supersessions, not edits.

Three of them supersede an assumption or a decision of Part 1. D-66 supersedes **A-01**. D-67 supersedes **A-04** and **D-12**, and supersedes **D-09** for hourly Reservations only. None of them relaxes an invariant: D-08, D-33, D-38, FR-20 and FR-33 hold without exception in every decision below. Where a decision opens a `[Future]` subdomain of Part 1 §3, it opens it in the narrowest form named, and the rest stays `[Future]`.

**Not recorded as an ADR:** the optional marketing consent at checkout (#216). It adds no Ubiquitous Language term and no boundary. It reuses D-35's pattern (given yes/no, timestamp, text version), it is withdrawable by a tokenised link with no login (D-14 unchanged), and its retention is with the lawyer alongside OQ #27. The Tenant's Stripe live account (client item 4) is configuration of the existing Part 4 decision and needs no ADR either.

### Ubiquitous Language additions

| Term | Meaning | Owned by |
|---|---|---|
| **CompatibleAssetType** | A symmetric "compatible with" link between two AssetTypes that are each rentable on their own: a surface-cleaner attachment and the pressure washer it fits. It is a suggestion shown on `S-02`, never a requirement. UI copy: „Hodí sa k tomu“. Tenant-scoped, Operator-maintained. | Catalog (the link); Availability & Reservation (the joint-availability query) |
| **OnSitePayment** | The Operator's PIN-gated attestation that the rental fee of a ReservationGroup was received at the counter through the Tenant's own eKasa: amount with currency and method (cash, card terminal, QR). The platform never moves this money (P6). | Handover & Possession |
| **Delivery** | Taking a ReservationGroup's Assets to the Customer on the first day of its RentalPeriod. | Logistics & Delivery |
| **Collection** | Fetching them back from the Customer on the last day of its RentalPeriod. | Logistics & Delivery |
| **DeliveryZone** | The Operator-maintained list of municipalities inside which Delivery and Collection carry a flat fee. | Logistics & Delivery |

**Naming guard.** A CompatibleAssetType is not a *related product*, *option*, *variant*, *extra* or *upsell*, and never an Accessory (D-57 is unchanged). Delivery and Collection are never an *Order*, *Shipment* or *Fulfilment*, and a completed Delivery is never *Fulfilled*. OnSitePayment is not a Payment: Payments remains the context that confirms online money (D-07, D-26).

### D-62 — CompatibleAssetType: a symmetric suggestion link between standalone AssetTypes

**Considered:** (a) reuse D-57's Accessory link; (b) a separate, symmetric Catalog link that only suggests; (c) "others also rent…" derived from rental history.

**Trade-offs:** (a) would make the washer unlistable in `S-01` and make checkout refuse the attachment without it, which is exactly wrong: the Customer may own a washer. (c) is meaningless at pilot volume and is a Utilisation & Reporting feature, not a Catalog fact.

**Recommended: (b).**
- **Link:** one row per unordered pair, stored in canonical order so a pair exists once. No self-link. Both AssetTypes belong to the same Tenant (FR-33). Writes carry Operator attribution (FR-34) and are made in `S-19`.
- **Public read:** an AssetType's compatible AssetTypes are listed on its `S-02` page, published ones only, from either side of the link.
- **Adding:** „Pridať na rovnaký termín“ adds one more Reservation to the same draft, with the same RentalPeriod (D-13: the group carries no RentalPeriod of its own). It goes through the ordinary hold path, so D-08, D-33 and D-38 apply unchanged.
- **Unavailable:** when the compatible AssetType has no capacity for the chosen RentalPeriod, `S-02` says so and offers the nearest RentalPeriods of the same length in which **both** AssetTypes have capacity. The Customer may move the whole selection. Adding it on a different RentalPeriod is not offered. The search is date arithmetic and therefore lives in Availability & Reservation (D-12, superseded only for intra-day intervals by D-67).
- **Checkout:** never requires the compatible AssetType. This is the contrast with D-57 and is tested as such.

**Why:** it gives the Customer the suggestion the owner wants with no new invariant, because a CompatibleAssetType is an ordinary AssetType.

### D-63 — Utilisation & Reporting opens as read-only statistics, with no aggregate and no stored derived facts

**Considered:** (a) keep reporting `[Future]` and let the owner export raw tables; (b) read-only statistics computed on request from data the platform already holds; (c) a reporting store with nightly aggregates.

**Recommended: (b).** A new admin screen, **`S-25` Štatistiky**:
- **Overview:** revenue this month against last month; utilisation; Reservations this month; out now and Overdue now; deposits currently held.
- **Per AssetType, for a month, a year or a custom range:** rentals, rented days, utilisation, revenue, and **unmet demand**: the days on which the AssetType had no capacity left.
- **CSV export** for the accountant: UTF-8 with a byte-order mark for Excel, and money as an amount column plus a currency column (D-21).

Rules:
- **Utilisation** is rented days divided by available days. The denominator is the D-38 pool (Rentable, InPossession and UnderInspection) times the days in the range. It is never the count of Assets that are Rentable today.
- **Overdue and NoShow** are computed exactly as the counter computes them (FR-28) and get the derived treatment (D-47). Nothing is stored.
- **Revenue** is confirmed online Payments. Money the platform only attests (deposits, and OnSitePayment under D-65) is shown on its own line, never summed into confirmed revenue (P6). Sums never mix currencies.
- **Revenue per AssetType** splits a group's Payment in proportion to each line's day rate × days. The day rate is the one recorded on the Reservation at checkout, so a later rate change (OQ #29) does not re-split history. A Reservation created before it was recorded falls back to the current rate. It is never backfilled (decided 18 November 2026, #238).
- **Period arithmetic** is done by Availability & Reservation's RentalPeriod (D-12). The statistics module asks; it does not subtract dates.
- Every query is Tenant-scoped (FR-33). Nothing is written.

**Out of scope:** asset payback or ROI, which needs purchase prices and costs the platform does not hold; per-Customer history, which is a new processing purpose and waits for OQ #27.

**Why:** the owner's questions are all answerable from Reservations, RentalAgreements, Payments and DepositObligations. A store of aggregates would be a second copy of facts that P1 says are derived.

### D-64 — AI tool recommendation on `S-01`: a new processor and a deliberate, bounded Visitor record

**Considered:** (a) no recommendation; filters only (D-54); (b) a server-side call to a language model that returns at most three published AssetType ids, with visitor limits, a monthly spend cap and a 90-day question log.

**Recommended: (b).**
- **Scope:** the Visitor describes the job; the result is 1–3 AssetTypes with a one-sentence reason and an optional safety note. **No how-to instructions.** No availability in the result (D-58). Cards link to `S-02`.
- **Validation:** the server drops any id that is not a published AssetType of the Tenant. No match yields „S týmto vám poradíme osobne“ and the Tenant's contact.
- **Boundary:** the call is made from a Nitro route only. The API key never reaches the browser (D-25).
- **Processor:** Anthropic, added to the processor list (OQ #4). Model id is configuration; `claude-haiku-5-5` proposed, to be validated on about 30 sample Slovak questions before launch.
- **Limits:** per visitor 10 an hour and 30 a day, keyed by an HMAC of the IP under a daily-rotated secret that is discarded after 24 hours. No raw IP is stored. Input is at most 500 characters. A monthly cap per Tenant (default 10 €, editable) is checked **before** any call; every call records token usage and cost with currency (D-21).
- **Question log — an exception to Part 2's "a Visitor leaves no record":** question text with e-mail addresses and phone numbers stripped, recommended ids, timestamp and Tenant. No IP and no link to a Customer. Retained **90 days** on the Tenant's legitimate interest in improving its offer; purged by a scheduled job recorded in the job-run ledger (D-41, FR-40). It feeds a „Čo ľudia hľadali“ section of `S-25`.

**Why:** the recommendation is useful only if it is cheap, bounded and cannot invent a tool. The exception to Part 2 is stated here so that it is a decision, not a drift.

**As built (#214, 20 November 2026):**
- A context of its own, `tool-recommendation`, imports no other context. The composition root passes in the published catalog (Catalog) and the Tenant's time zone (Availability & Reservation). The provider is reached by plain HTTP from one gateway file, with no SDK dependency. The catalog is the cached system-prompt prefix; the answer is structured output, and the server still validates every id.
- The provider bills in US dollars, which `MonetaryAmount` (EUR only, D-21) does not carry. The usage ledger therefore records the cost in micro-dollars with its own `USD` currency tag. The cap check counts one dollar as one euro. No rate is invented, and while the dollar is weaker than the euro the cap trips early, never late (OQ #34).
- The visitor key's secret rotates at UTC midnight, so the hourly and daily windows both reset then. A refused attempt still counts towards the limit. Concurrent calls can overshoot the cap by one call's cost (a fraction of a cent).
- The model is still unvalidated: `scripts/evaluate-tool-recommendation.ts` runs the 30 sample questions against the paid API and has not been run. Until a key is set, S-01 shows only the filters.

### D-65 — OnSitePayment: an Operator attestation in Handover & Possession, with a discount for paying online

**Considered:** (a) online prepayment only, as built; (b) pay on site through the Tenant's eKasa, recorded as an attestation, with a surcharge for paying on site; (c) the same, with a percentage discount for paying online instead of a surcharge.

**Recommended: (c).** The Customer chooses at checkout (`S-03`): **online now** (Stripe, unchanged) or **on site** at pickup.
- **Attestation, not a Payment.** The Operator records an OnSitePayment, PIN-gated (D-16, D-48, F8): amount with currency (D-21) and method (cash, card terminal, QR), attributed (FR-34) and correctable under P1 by a new record, never an edit. It sits next to the deposit attestation (D-07) in Handover & Possession. Payments stays the context of confirmed online money.
- **HandoverOut guard.** HandoverOut refuses a ReservationGroup whose rental fee is neither confirmed online nor attested on site, by the same pattern as D-35's terms check.
- **Discount for paying online.** One Tenant setting: a percentage applied to the rental fee only, never to the deposit or to a Delivery fee (D-66). The server computes every amount; the browser shows what the server returned. **The value is not decided (OQ #31).** Until the Tenant sets it, the setting is empty and no discount applies. It is not a pricing engine: Pricing & Promotions stays `[Future]`.
- **Limit.** At most one active on-site ReservationGroup per contact, matched on normalised e-mail **or** normalised phone (+421…). There are no accounts (D-14).
- **Confirmation by e-mail.** An on-site ReservationGroup is confirmed only when the Customer follows a single-use, expiring link sent by e-mail (D-28); the token is stored hashed. Until then its Reservations are `pending` with `pending_expires_at`, exactly like an unpaid online checkout, so an unconfirmed group releases capacity by the existing expiry sweep (D-08, D-33, D-38 unchanged).
- **IdentityEvidence** on this path is captured by the Operator at the counter, D-15 option (c). Nothing is uploaded online.

**Blocked, and not built under this decision:**
- refusing on-site payment after a NoShow, which needs the contact kept after the rental ends (OQ #27, IR-07);
- cancellation or refund on either path (OQ #1);
- SMS verification, deferred until the pilot shows the limit is being circumvented.

**Why:** it lets Customers who will not pay a stranger online still rent, without the platform ever touching cash, and without a second money path to reconcile.

### D-66 — Delivery and Collection: a minimal Logistics & Delivery context (supersedes A-01)

**Considered:** (a) keep A-01: one pickup location, no delivery; (b) Delivery and Collection priced by an Operator-maintained zone with a flat fee, and outside it by kilometres the Operator enters after a phone call; (c) automatic distance pricing through a maps provider.

**Trade-offs:** (c) adds a processor that receives every Customer address, for a service the owner expects to be used rarely. (b) costs a municipality list and two money settings.

**Recommended: (b).** A-01 is superseded. Logistics & Delivery opens with only Delivery, Collection and DeliveryZone; depots stay `[Future]`.
- **Dependency direction:** downstream of Availability & Reservation. A Delivery or Collection belongs to one ReservationGroup and never holds capacity of its own.
- **Choice:** Delivery and Collection are independent (either, both or neither). Every AssetType may be delivered. Delivery happens on the RentalPeriod's first day and Collection on its last (D-09 unchanged). The Customer picks morning or afternoon; the exact time is agreed by phone. No daily capacity limit for now.
- **Inside the zone:** the Customer picks a municipality from the DeliveryZone and enters a street. The **flat fee** per Delivery and per Collection is priced at checkout and paid with the rental fee, online or on site. D-65's discount never applies to it.
- **Outside the zone:** the Customer ticks „Chcem dovoz mimo zóny — zavolajte mi“ and writes the place. The group completes as an ordinary pickup. After the call, the Operator records the Delivery or Collection with the kilometres; the server computes **flat fee + km × rate**. The fee is paid to the driver on site and attested exactly like an OnSitePayment (PIN, amount, method). The eKasa receipt in the field is the Tenant's responsibility; the platform issues none.
- **Settings:** the flat fee and the per-km rate are Tenant settings, money with currency (D-21). **Their values are not decided (OQ #32)**; until set, the zone offers no Delivery.
- **Fees are computed server-side only**; a client-sent fee is ignored (D-25).
- **Handover at the Customer:** the driver is an Operator with their own PIN and runs the normal HandoverOut and HandoverIn on the phone: IdentityEvidence, condition photographs, AssetTag scan, deposit. Collection photographs are taken at the Customer, so FR-19 and FR-20 pairing hold without exception.
- **No maps, no geocoding, no routing provider.** The address never leaves the platform. It is personal data whose retention is under OQ #27.

**Why:** it is the narrowest Delivery the owner asked for, and it adds no processor and no invariant.

### D-67 — Hourly rental inside one day and opening hours (supersedes A-04 and D-12; D-09 for hourly Reservations)

**Decided in principle; build after the pilot launches on days.** This answers OQ #13.

**Considered:** (a) keep day granularity; (b) intervals on a continuous timeline, across days; (c) intervals that never leave one day and never leave the Tenant's opening hours, with days remaining the backbone.

**Trade-offs:** (b) is an XL change: daylight-saving time, cross-midnight turnover and a rewrite of the day calendar. (c) keeps the day calendar and adds intervals inside a day.

**Recommended: (c).**
- **RentalPeriod** gains an intra-day form: one day, a start and an end, on 30-minute steps, inside that day's opening hours. It never crosses midnight or closing time; overnight is a day rental. RentalDay generalises to RentalUnit as D-12 foresaw. Date and time arithmetic stays in Availability & Reservation only.
- **Opening hours** are a weekly Tenant setting, editable in admin. The provisional schedule (Mon–Fri 7:00–17:00, Sat 8:00–12:00, Sun closed) is the client's statement and is confirmed in admin, not hard-coded.
- **Which AssetTypes:** those with an hourly rate set, money with currency (D-21). There is no granularity flag; `rentalGranularity` stays banned.
- **Price cap:** when the hours cost more than the day rate, the day rate is charged. **Deposit** equals the AssetType's day deposit.
- **Buffer:** 30 minutes between hourly Reservations on the same AssetType, as a Tenant setting. D-09 still governs day Reservations: a day return consumes the day.
- **Capacity** is still the D-38 pool. D-08 and D-33 extend to overlapping intervals including the buffer, with the concurrency proof test extended to intervals. An hourly Reservation never reduces capacity outside its own interval and buffer.
- **Late return:** charging runs from the reserved start. Return is late after the reserved end plus a **10-minute tolerance**; after that every started hour is added. The counter warning is a derived fact (FR-28, D-17), never a stored state. The surcharge is computed by the server and taken through an OnSitePayment (D-65). **It is never deducted from the deposit**: deductions stay damage-only with paired ConditionReports (FR-20). The tolerance applies to hourly rentals only; a day rental may come back any time on its last day until closing.

**Open:** hourly rates per AssetType (OQ #33) — provisional values are never the Tenant's price list (OQ #29).

**Why:** confining an interval to one day keeps the change inside one context, as D-12's discipline intended, and keeps the size at L rather than XL.

## 16.7 Pickup reminder timing (18 November 2026)

### D-68 — The pickup reminder goes out the day before the RentalPeriod starts (answers OQ #7 for FR-41)

**Decided by the Tenant on 18 November 2026,** as decision 7 of the on-site payment discussion (#215, client feedback §2). The second half of that decision, "a NoShow releases the remainder of the period", is **not** taken: see below.

**Considered:** (a) keep the pilot constant, a reminder on the morning of the start day (#36); (b) the day before, for every ReservationGroup; (c) the day before only for groups paid on site (D-65), where a Customer who forgets costs the Tenant a held unit and no money has changed hands.

**Trade-offs:** (a) reaches a Customer who has already planned the day, often too late to arrange transport or to say they will not come. (c) makes the schedule depend on the payment method, which Notification must not know about (D-28: Notification stays dumb), and a Customer who paid online forgets just as easily.

**Recommended: (b).**
- **Timing:** the scheduled run on day *D* reminds every Confirmed Reservation whose RentalPeriod starts on *D* + 1 and is not yet handed out. The lead is one constant, `PICKUP_REMINDER_LEAD_DAYS = 1`, in the composition root; the day arithmetic is Availability & Reservation's `addRentalDays` (D-12). It is still not a Customer preference (FR-41, A-08), and it stays a constant rather than a Tenant setting until a second Tenant needs another value (P3 §12(e)).
- **Late bookings get no reminder.** A Reservation confirmed after the run on the day before, or one starting the day it is booked, receives only its confirmation, sent minutes earlier. There is no catch-up send on the start day.
- **Unchanged:** the at-most-once guard per (kind, Reservation) (FR-32); the return reminder on the last day of the RentalPeriod; the single Overdue reminder (D-17). Both payment methods get the same email, which never names a price.
- **D-17 stands.** A NoShow is still a derived fact (FR-28) that releases nothing by itself. Releasing the rest of a NoShow's RentalPeriod would be the automatic timeout D-17 rejects, and for an online-paid group it is a cancellation whose money is undecided (OQ #1, W11). It needs its own ADR, written together with OQ #1.

**Cut-over:** on the day the change deploys, Reservations starting that day were already reminded by the old run if it ran first; if the deploy lands before the run, they get no reminder. This is a one-day gap at pilot scale, accepted rather than handled.

**Why:** the reminder is the Tenant's strongest lever against a no-show (P1 §4), and it only works if it arrives while the Customer can still act on it.

## 16.8 Retention periods and data location for the privacy notice (30 November 2026)

**Decided by the developer on 30 November 2026,** with the privacy notice (#247, S-07). The values are what `sk.draft.privacy` states; the notice stays in the `draft.` slot (D-52) until counsel confirms it in writing (lawyer brief §7). Parts 1–3 stay frozen.

### D-69 — Customer records and rental evidence: 3 years after Settlement (resolves OQ #27)

**Considered:** (a) keep everything as long as the accounting records (10 years); (b) the general limitation period, 3 years (§ 101 Občiansky zákonník), counted from Settlement; (c) 4 years (§ 397 Obchodný zákonník).

**Trade-offs:** (a) confuses the invoice, which the Accounting Act requires, with the contact data, which it does not; ten years of names and phone numbers is retention without a purpose. (c) fits business-to-business claims, and the pilot rents to consumers (Part 1 A-03, B2C only). (b) covers the claims a rental produces in both directions, including damage to the tool (§ 106 OZ), and nothing longer.

**Recommended: (b).**
- **Customer name, e-mail and phone, the Delivery address and ConditionReport photographs:** 3 years after Settlement. During the rental the basis is the contract (Art. 6(1)(b)); after it, the Tenant's legitimate interest in establishing or defending claims (Art. 6(1)(f)). ConditionReports are the evidence for exactly those claims, so they share the clock.
- **The marketing-consent record (#216):** sending stops on withdrawal; the record of the consent and its withdrawal is kept 3 years after withdrawal as proof the sends were lawful, and is used for nothing else.
- **Unchanged:** accounting records, 10 years (Art. 6(1)(c), Act No. 431/2002 Coll.); IdentityEvidence, 365 days (D-61).
- **Built (IR-07, #75, 3 December 2026):** every Customer carries a `retention_deadline`: provisional at creation (3 years after it), re-anchored at Settlement, never moved earlier, the same shape as D-36. The owner decided on 3 December 2026 that a Customer who never settles keeps the provisional deadline. A daily job (`customer_erasure`, 03:15 UTC) anonymises an expired Customer: name, e-mail and phone become empty and `erased_at` is set. The row stays, because rental and accounting records reference it. The job also blanks the address on that Customer's notification dispatches and revokes the self-service link. It skips a Customer who still holds an Asset (handed out, not handed in, not declared lost).
- **Built (#262, 4 December 2026):** the same daily job, per expired Customer and before the row: deletes the photographs of every ConditionReport on the Customer's RentalAgreements from R2 (the row, keys and confirmation stay as history, D-10; `photos_erased_at` records when) and blanks the Delivery address of the Customer's ReservationGroup (`address_erased_at`). A Customer who still holds an Asset keeps all of it. Then, on its own clock, it deletes the events and unsubscribe tokens of every marketing contact whose latest event is a withdrawal at least 3 years old; a contact who consented again is active and kept. `customers.retention_deadline` is NOT NULL since #261.
- **Still to do before the notice leaves the draft slot:** counsel's written confirmation (lawyer brief §7).

### D-72 — A declared-lost Asset re-anchors the Customer's clock (4 December 2026)

**Decided by the owner on 4 December 2026** (#262).

**Context:** D-69 counts from Settlement. A RentalAgreement whose Asset is declared lost (D-17) never settles, so its Customer kept the provisional deadline (creation + 3 years), while the Tenant's claim for the Asset's value starts only at the declaration.

**Decision:**
- `declareAssetLost` moves the Customer's `retention_deadline` to 3 years after `declared_lost_at`, never earlier than it already is (the same `greatest()` as Settlement). IdentityEvidence is not re-anchored: D-36 ties it to Settlement only, so for a lost Asset it keeps its provisional 365 days.
- A Customer belongs to exactly one ReservationGroup, so the Customer's deadline is also the deadline of that group's ConditionReport photographs and Delivery address. They are erased by the Customer's job, not by clocks of their own per RentalAgreement. The result is the same, with less machinery.

### D-70 — Backups: 90 days (resolves OQ #3)

**Considered:** 7, 30 and 90 days.

**Recommended: 90 days.** Long enough to recover from a fault noticed late, short enough to state as a promise: data erased in production is gone from backups within 90 days. With D-61 the real promise for IdentityEvidence rows is 365 days after Settlement plus up to 90 days (the photographs themselves are never backed up, D-27).
- **Restore rule:** after a restore, re-run every scheduled erasure before the system serves traffic, so data erased since the dump does not come back.
- **Not built yet:** `scripts/backup-and-record.mjs` still keeps every dump. The prune step lands with the production domain.

### D-71 — Data location

Supabase runs in `eu-central-1` (Frankfurt). The R2 buckets (evidence, conditions, backups) are created with EU jurisdiction and Sentry in its EU region when they are provisioned; neither is configured in production yet. Netlify, Resend, Stripe and Anthropic are US companies; the notice names the EU–US Data Privacy Framework where the processor is certified and the Commission's standard contractual clauses otherwise. Counsel confirms the wording and whether Stripe is a processor or an independent controller (OQ #4).

## 16.9 The pilot without online payment (4 December 2026)

### D-73 — Reservations only, paid on site

**Decided by the owner on 4 December 2026** (client notes: „Platobná brána vypustí sa zatiaľ").

**Decision:** the pilot launches with D-65's on-site payment as the only way to pay. The Customer reserves, confirms the group through the e-mailed link (S-26), and pays the rental fee at pickup, attested as an OnSitePayment. Online payment through the Tenant's Stripe account (D-26) stays built and tested, but is off.
- **Switch:** `NUXT_PUBLIC_ONLINE_PAYMENT_ENABLED` (runtime config `public.onlinePaymentEnabled`), `false` by default. Turning it on needs no code change, only the Tenant's live Stripe keys (#213).
- **The server decides (D-25):** while it is off, `POST /api/reservations/checkout` refuses `paymentMethod: 'online'` and `POST /api/payments/checkout-session` refuses to start a session, both with `OnlinePaymentDisabledError`. The S-02 online price is not computed. The browser only hides the choice and words the copy for paying on site.
- **Unchanged:** D-65's limit of one active on-site group per contact. Its message no longer says "pay online", it says "contact us". Whether the limit still fits a pilot where everyone pays on site is an open question for the owner.
- **Follows from it:** OQ #31 (the online discount) and #213 (the live Stripe account) wait until online payment is wanted. The terms (`sk.draft.terms`, art. 2 and 4) and the privacy notice still describe card payment through Stripe and must be reworded before counsel signs them off.

## 16.10 Delivery priced from the map (4 December 2026)

### D-74 — One service, priced from the road distance (supersedes parts of D-66)

**Decided by the owner on 4 December 2026** (#268), following the client's notes: the Customer fills in the address, and the price comes from the route on the map, starting from the shop in Jacovce.

**Considered:** (a) keep D-66: a municipality zone with a flat fee, km entered by the Operator after a call; (b) price every address automatically from the road distance through a maps provider.

**Trade-offs:** (b) adds a processor that receives every delivery address, which D-66 avoided. In exchange the Customer sees the price at once and the owner keeps no municipality list. Mapy.com (Seznam.cz, a.s., Czech Republic) keeps the processor in the EU (D-71) and has a free monthly allowance (250 000 credits; a quote uses three calls, 12 credits).

**Decision: (b).**
- **One service:** Delivery (first day) and Collection (last day) are ordered together, to one address. They cannot be split for now. The data model keeps two legs: the whole price sits on the Delivery leg and the Collection leg carries 0.
- **Price:** (flat fee, if set) + **one-way** road km × per-km rate. The km are rounded up to a whole km. The owner's values: origin **Májová 103, 956 21 Jacovce**, **1,50 €/km**, no flat fee. All are Tenant settings in S-29. It is paid with the rental fee and is never discounted (D-65).
- **Maximum distance:** a Tenant setting, empty meaning no limit. It replaces the DeliveryZone. The zone tables stay (expand/contract, D-30) but are no longer read by checkout.
- **When it cannot be priced** (no Mapy.com key, the address is not found as a street address, beyond the maximum, the provider is down): the Customer ticks „Zavolajte mi". The group completes as an ordinary pickup and the Operator prices the service once after the call. The fee is paid to the driver and attested, as in D-66.
- **The server prices (D-25):** the quote shows the price, the km and the address the map matched. Checkout prices afresh and never trusts the browser.
- **Provider terms:** Mapy.com forbids storing or caching API results (§4.6.2), so nothing is cached. The platform stores the Customer's own address and the km the price was computed from, as the record of the price. Confirm with Seznam if that reading is ever questioned.
- **Gateway:** `server/contexts/logistics-delivery/mapy-gateway.ts` is the one file that calls Mapy.com. The key `NUXT_MAPY_API_KEY` belongs to the Tenant's own Mapy.com project and travels in a header.
- **Privacy notice:** art. 6 and 11 of `sk.draft.privacy` name Mapy.com. Counsel confirms with the rest of the notice.
- ~~**Still open:** the delivery time. The client asked for a time, D-66 has morning or afternoon. Morning or afternoon stays until decided.~~ — decided by D-75 (§16.11).

## 16.12 Hourly rental, built (7 December 2026)

### D-76 — The holds counter by 30-minute slots; the owner's settings for hourly rental

**Decided by the owner on 7 December 2026** (#287): D-67 is built now, before launch, not after it. Initial opening hours Mon–Fri 7:00–17:00, Sat 8:00–12:00, Sunday closed (the client's statement in D-67, now confirmed); buffer 30 minutes (D-67); shortest hourly Reservation **1 hour**; **no Delivery or Collection** for an hourly Reservation, picked up and paid on site only. Hourly rates are set per AssetType in admin; none is invented (OQ #33 stays the Tenant's to fill).

**Considered for D-08 under intervals:** (a) keep the per-day counter and add a second, per-slot counter for hourly days, guarded by locking the day row; (b) one counter per 30-minute slot for every Reservation.

**Decision: (b).** It keeps D-33's mechanism exactly — the same atomic conditional UPSERT, per row — and only makes the row finer. (a) would add a lock-based mechanism beside D-33, which D-33 forbids without an ADR.
- **Slots:** `asset_type_slot_holds` (AssetType, RentalDay, slot 0–47). A day Reservation holds all 48 slots of each of its days (D-09 unchanged: a day return consumes the day). An intra-day one holds its slots from its start to its **hold end** = end + buffer, capped at midnight. The hold end is stored on the Reservation (`hold_end_minute`), so changing the buffer later never makes a release decrement other slots than the hold took.
- **All or nothing per day:** one statement increments every slot of a day with the per-row guard; when any slot is full, the ones it incremented are taken back before the reap-on-contention retry. The whole checkout stays one transaction. The OQ #23 concurrency proof is extended to overlapping intervals.
- **Read side:** a day's availability for a day rental is the pool less its busiest slot; the S-02 hourly picker lists start and end times with a free unit in every slot up to the end plus the buffer, as "HH:MM" from the server (D-51).
- **Data (D-30, expand):** `reservations.start_minute`, `end_minute`, `hold_end_minute` (null for day Reservations; a check keeps an intra-day one on one day, on 30-minute steps); `asset_types.hourly_rate_amount`/`_currency`; `tenant_settings.opening_hours`, `hourly_buffer_minutes`, `hourly_min_minutes`. `asset_type_day_holds` stays, mirrored into slots by a trigger during the deploy; a contract step drops both.
- **Price:** started hours × hourly rate, capped at the day rate (D-67); deposit = day deposit.
- **Still to build:** S-02 and S-03 for the Customer (#288, built #291), the counter: HandoverOut/HandoverIn of an hourly Reservation, the 10-minute tolerance and the late-return surcharge (#289, built — §16.13, D-77).

## 16.13 Late return of an hourly Reservation (7 December 2026)

### D-77 — The late-return surcharge, attested at the counter; Settlement waits for it

**Decided by the owner on 7 December 2026** (#289), building D-67's tolerance and surcharge.

- **Late (derived, FR-28):** the RentalAgreement's HandoverIn instant against the Reservation's reserved end, in the Tenant's zone (an end of 24:00 is the next midnight). Up to 10 minutes after the end is on time (D-67). Past that, **every started hour counted from the reserved end** is charged at the AssetType's hourly rate — 11:15 for an 11:00 end is one hour, 12:05 is two.
- **Cap (owner):** at most the **day rate for each started late day** — a late hourly return never costs more than renting by the day. Without an hourly rate (removed since), each started late day costs the day rate.
- **Nothing stored but the attestation:** the amount is recomputed by the server whenever it is asked for and never taken from the request. The Operator takes it through the Tenant's eKasa and attests method and amount, PIN-resolved (D-48, FR-34), in `late_return_surcharge_payments` — append-only, a correction supersedes the attestation in force with a reason (P1, D-10), one original per RentalAgreement enforced by a unique index. A separate table, like `delivery_fee_payments`, so D-65's one rental fee per ReservationGroup stays untouched.
- **Never from the deposit:** the deposit is for damage with paired ConditionReports (FR-20); the surcharge is a separate payment.
- **Settlement waits (owner):** completing Settlement (the deposit return) is refused with `LateReturnSurchargeNotSettledError` while a surcharge is due and not attested; S-10 disables the control and shows the surcharge panel.
- **Back to the pool the same day:** D-67 supersedes D-09 for hourly Reservations — the slot holds already keep the buffer after the reserved end, so a settled hourly Asset returns to Rentable at once and another hourly rental may follow the same day.
- **Counter views:** today's pickups and returns are ordered by time; an hourly Reservation is Overdue once its end plus the tolerance has passed (S-12 shows how late, in minutes and hours) and is not a NoShow before its start time. Day Reservations keep D-17.
- **Data (D-30, expand):** `late_return_surcharge_payments` (Tenant, RentalAgreement, amount with currency, method, Operator, `supersedes_id`, `correction_reason`), RLS on, no policies.

## 16.11 The requested delivery time (6 December 2026)

### D-75 — A requested time per leg, on 30-minute steps

**Decided by the owner on 6 December 2026** (#282): the Customer sets an exact time for Delivery and for Collection, in half-hour steps, and the choice is made more visible at checkout.

**Considered:** (a) keep morning or afternoon; (b) a binding time slot with daily capacity; (c) a requested time the Operator confirms by phone.

**Decision: (c).**
- **Times:** 08:00 to 17:00 in 30-minute steps (19 times), the same for Delivery (first RentalDay) and Collection (last RentalDay). The list is `DELIVERY_TIMES` in `server/contexts/logistics-delivery/delivery.ts` and reaches S-03 through `/api/public/delivery-zone`; the page computes no time. These are not the opening hours: OQ #33 stays open.
- **Requested, not binding:** the Customer reads „požadovaný čas", the confirmation e-mail says the driver confirms it by phone, and S-29 shows it as requested. No daily capacity, as in D-66.
- **The server decides (D-25):** a time outside the list is refused (`DeliveryTimeNotOfferedError`). A quote prices the address alone, so a time may still be missing there; a checkout refuses a leg without one (`DeliveryTimeRequiredError`), before anything is held.
- **Data (D-30, expand):** `deliveries.requested_time` ("HH:MM", null for legs recorded before D-75). `time_window` stays and is derived by the server (before 12:00 = morning), so older legs and any reader of the half-day keep working. A later contract step may drop it.
- **S-03:** Delivery and Collection become their own checkout step, a prominent tile with the terms, then the address and price, then the time per leg.

## 16.14 Operator-uploaded catalog images (7 December 2026)

### D-78 — Catalog images are uploaded by the Operator (supersedes D-56)

**Context:** D-56 shipped catalog images as static files under `public/catalog/`, changed only by a developer commit. Its trigger to revisit, "the owner needs to change photographs without the developer", is met.

**Considered:** D-56's own options (b) Operator upload into a third R2 bucket served same-origin, and (c) a public R2 bucket URL. Within (b): one image or a gallery per AssetType; image processing in the browser or on the server; keeping the shipped files alongside uploads or migrating them.

**Trade-offs:**
- (c) stays refused by D-53: a third-party request on every catalog page.
- A gallery costs a table, an order and a thumbnail strip on `S-02`. The owner asked for it.
- Server-side processing needs a native image library in the Netlify function and its CPU. The browser can produce the same output (fit into a white square, WebP), and the server only has to bound what it accepts.
- Keeping static files beside uploads leaves two ways to add an image forever.

**Decision:**
- A third R2 bucket, `hermantool-catalog-images`, separate from `evidence` and `conditions` (D-27). Object key `{tenantId}/{assetTypeId}/{catalogImageId}.webp` (or `.jpg`, below). Keys are never reused.
- **CatalogImage**: id, tenantId, assetTypeId, objectKey, position, status (`pending` | `confirmed`), byteSize, createdAt, createdBy. Position 0 is the primary image (the `S-01` card, the `S-02` main image). At most `MAX_CATALOG_IMAGES_PER_ASSET_TYPE` (8, placeholder) confirmed images per AssetType.
- Upload: the browser fits the photograph into 800×800 WebP on white, the same output as the former `pnpm catalog:images`. Where the browser cannot encode WebP (Safari's canvas), it sends JPEG; the object key's extension follows the type. It asks for a presigned PUT, uploads, and confirms. Confirmation does the one HEAD check (D-40): the object exists and is at most `MAX_CATALOG_IMAGE_BYTES` (1 MB, placeholder). Only `confirmed` images are listed or served.
- Serving: `GET /catalog-img/{objectKey}` streams the object from R2 with `Cache-Control: public, max-age=31536000, immutable`. No third-party request (D-53).
- Delete removes the row and the object. Reorder rewrites positions in one transaction.
- Pending images older than the upload URL lifetime are swept by the job-run mechanism, as for ConditionReport photographs.

**Migration:** a one-off script (`--dry-run` supported) uploads every file in `public/catalog/` as the AssetType's confirmed position-0 image. Then `public/catalog/`, the shipped-file manifest, `scripts/convert-catalog-images.ts` and the admin select are removed. `asset_type.image_file` stops being read, and is dropped in a later contract migration (D-30).

**Consequences:** one more bucket, a handful of routes and one sweep to operate. Images become per-Tenant content, which a second Tenant needs anyway.

**Left open:** OQ #30, the right to publish manufacturer product photographs, is unchanged by this decision.

## 16.15 The admin opens on the day (11 December 2026)

### D-79 — `S-31` Dnes: a read-only day overview is the admin's home (amends D-63)

**Decided by the owner on 11 December 2026** (#316), after the admin UX audit (#312–#315).

**Context:** the admin shell (`S-23`) had no home. `/admin` answered 404, the error page sent the Operator to the catalog, and the brand link landed on `S-25` Štatistiky (D-63) — a monthly report for the owner, not the day's work. What needs doing today was spread over `S-08` (counter worklist), the Overdue and NoShow views and `S-29` (Deliveries); the attention counts on the bar (#315) say only *that* work is waiting, not *what*.

**Considered:** (a) keep `S-25` as the landing and add a row of "today" tiles to it; (b) send the admin to `S-08`; (c) a dedicated read-only overview at `/admin`.

**Trade-offs:**
- (a) mixes a monthly report with a daily worklist; `S-25`'s figures are period-based and its tiles would need a second, day-based vocabulary.
- (b) `S-08` is the dark, single-task counter surface (P3, NFR-02) and must never grow into a dashboard (interface-design-foundation §2). It is right for acting, wrong for overseeing.
- (c) one more screen, but it composes existing server views only — nothing new is stored or derived.

**Decision: (c).**
- **Route and role:** `S-31` at `/admin` (index). The admin brand link and `error.vue`'s admin home point here. `S-25` stays in the bar; D-63 is amended only where `S-25` said "the admin brand link lands here".
- **Post-login and the installed app are unchanged (owner):** `OPERATOR_HOME` stays `/admin/counter` (`S-18`, NFR-12) — the counter phone opens on the counter.
- **Read-only:** nothing on `S-31` changes state. Every row links to the surface where the work is done (`S-08`, the Overdue and NoShow views, `S-13`, `S-29`, `S-21`). No PIN, no attestation, nothing to confirm.
- **Composition, not a new model:** one Tenant-scoped endpoint `GET /api/admin/today` (FR-33) composes the existing views — today's pickups and returns (FR-42), Overdue and NoShow (FR-28, D-17, D-77), the Delivery schedule (D-74, D-75), the job-run statuses (D-41) — with the same functions as the screens it links to and as the bar's counts (#315), so the three cannot disagree.
- **Tomorrow (owner):** tomorrow's pickups and legs, collapsed at the end, so tools can be prepared the day before. Same functions, the Tenant's next RentalDay.
- **Not shown (owner):** Pending Reservations still waiting for the Customer's confirmation — they wait on the Customer, not the Operator (as in #315).
- **Derived stays derived (P1, FR-28):** Overdue and NoShow are computed per request and rendered with `C-08`.
- **The day is the server's (D-51):** the page shows the days the lists were built for, as the server sent them, and computes no date.

**Consequences:** one route, one composing endpoint, one page.

**Left open:** none blocking. Cancelling a NoShow waits on OQ #1, as everywhere else.

## 16.16 The phone call that confirms a delivery time (11 December 2026)

### D-80 — Phone confirmation of a Delivery or Collection time (completes D-75)

**Decided by the owner on 11 December 2026** (#321).

**Context:** D-75 makes the Customer's time a request "confirmed by phone", but nothing recorded the call. `S-29` could not show which legs still needed one, the bar's counts (#315) could not count them, and a time changed on the call lived only in the Operator's head — while the reminder e-mails (D-68) kept repeating the original request.

**Considered:** (a) a flag on the Delivery; (b) overwrite `requested_time` with the agreed time; (c) an append-only confirmation record, the latest in force.

**Trade-offs:**
- (a) loses who called and when, and cannot carry a changed time.
- (b) loses what the Customer asked for, and P1/D-10 prefer an added fact over a rewritten one.
- (c) one table and a lateral join; history is kept and re-confirming is natural.

**Decision: (c).**
- **Record:** `delivery_phone_confirmations` (Tenant, Delivery, Operator, `confirmed_at`, `agreed_time`), append-only. Every call is a row; the latest is in force. `agreed_time` is null when the requested time stands.
- **The leg's time (owner):** the time agreed on the call, else the requested one (`effectiveDeliveryTime`). `deliveries.requested_time` stays the Customer's request as asked; `S-29` shows both when they differ. The schedule, `S-31` and the reminder e-mails use the agreed time.
- **No PIN (owner):** not money, not evidence. The server attributes the call to the signed-in Operator (FR-34, D-16). An agreed time must be one `DELIVERY_TIMES` offers (`DeliveryTimeNotOfferedError`).
- **What is counted (owner):** legs of confirmed groups dated **today or tomorrow** with no call (#315's Dovoz count; `S-31` marks them "nepotvrdené telefonicky"). Groups still waiting on the Customer are not counted.
- **Ordering:** `S-29` lists legs by the time they happen at; a leg recorded before D-75 sits at its half-day's start.
- **Data (D-30, expand):** the new table only, RLS on, no policies; a shape check like `requested_time`'s. No personal data — D-69's erasure is unaffected.

**Consequences:** one table, one route (`POST /api/admin/delivery/:id/phone-confirmation`), a few lines on `S-29` and `S-31`.

**Left open:** none.

## 16.17 PIN for returning an Asset to the pool (11 December 2026)

### D-81 — Return to the pool is PIN-confirmed (extends FR-36, D-48)

**Decided by the owner on 11 December 2026** (#243), revisiting the 18 November 2026 choice to ship "Vrátiť do dostupných" (#236) without a PIN.

**Context:** returning an Asset to the pool moves no money and creates no evidence, so FR-36 did not list it. But the counter phone is shared (F8): without a PIN the Asset history names whoever signed in that morning, not the person who inspected the Asset and put it back on offer — the one fact a later dispute about its condition turns on.

**Decision:**
- `POST /api/handover/rental-agreements/:id/return-to-pool` requires `pin`; the action is attributed to `verifyOperatorPin`'s Operator, exactly as the LostAsset declaration is (FR-34, D-16). A wrong PIN is `InvalidPinError` (401 with its code, D-50).
- `S-13` opens `<PinPrompt>` (D-48: at the moment of the action, never remembered) before the call.
- FR-36's list of PIN-gated attestations — DepositTaken, DepositReturned, ConditionReport, LostAsset declaration — gains the return to the pool. Part 3 is frozen; this entry records the extension.
- Nothing else changes: the server still refuses before X+1 and before Settlement (D-09, D-77 for hourly Reservations).

**Consequences:** one more PIN prompt on a low-frequency action.

## 16.18 Customer profiles (11 December 2026)

### D-82 — An optional CustomerProfile, signed in by an e-mail link (amends D-14)

**Decided by the owner on 11 December 2026**, choosing option C of #306 (`docs/client-feedback/2026-12-10-navrhy-rozhodnuti-zakaznik.md`).

**Context:** D-14 made checkout guest-only: a Customer record belongs to exactly one ReservationGroup and is never deduplicated, so a returning Customer types everything again and cannot see what they rented. The owner wants returning Customers to sign in, have their details filled in, see their Reservations, keep Delivery addresses and manage the marketing choice themselves.

**Considered:** (a) remember details on the device only (#306 A); (b) a link by e-mail for each visit (#306 B); (c) a persistent profile with sign-in (#306 C). For (c), sign-in by (c1) Supabase Auth or (c2) our own link through Resend.

**Decision: (c), signed in through Supabase Auth (c1), by an e-mail link first.**

- **Ubiquitous Language — CustomerProfile:** a person's own, optional, persistent record with this Tenant: name, phone, the e-mail they sign in with, Delivery addresses, the marketing choice. It is **not** a Customer. The **Customer** keeps D-14's meaning — the contact details captured for one ReservationGroup, as given at checkout, never deduplicated, erased on D-69's clock. A CustomerProfile prefills checkout and links the person's ReservationGroups; editing it never rewrites a past Customer. (Never "account" — banned term.)
- **Sign-in (D-25, D-31):** Supabase Auth's e-mail link with PKCE, driven from Nitro only — the browser never talks to Supabase Auth and never sees a token. `POST /api/customer/session/link` asks Supabase to e-mail the link (the PKCE verifier in a short-lived httpOnly cookie); the link lands on `/prihlasenie/overenie`, whose page posts the code to `POST /api/customer/session/verify`, which exchanges it and sets the Customer's own httpOnly cookies (`ht_customer_at` / `ht_customer_rt`), separate from the Operator's. The answer to "send me a link" never says whether the e-mail is known. Password and Google sign-in can be switched on later in Supabase Auth without a new sign-in design.
- **Separation from Operators:** a CustomerProfile is found by the auth identity in `customer_profiles`; `requireOperator` still requires an Operator seat, so a signed-in Customer reaches no admin route. Customer routes (`/api/customer/*`) require a CustomerProfile and are scoped to it and to the seeded Tenant (D-01, FR-33).
- **Linking ReservationGroups (owner):** a checkout while signed in sets `reservation_groups.customer_profile_id`. On the first sign-in, the person's earlier guest groups whose Customer has the same, now verified, e-mail and is not yet erased are linked too.
- **Contents (owner):** prefilled checkout; "Moje rezervácie" (the linked groups, read-only, as long as their Customer record exists); saved Delivery addresses (text, as D-74 takes them); the marketing choice, recorded in the existing consent log with source `profile` (#216 pattern: yes/no, timestamp, text version).
- **Keeping and deleting (owner):** a CustomerProfile is kept until the person deletes it ("Zmazať profil"): the profile, its addresses and the auth identity are deleted, the links on ReservationGroups are cleared; the per-group Customer records stay on D-69's clock (they evidence contracts). Withdrawal of marketing consent is recorded on deletion.
- **Data (D-30, expand):** `customer_profiles`, `customer_profile_addresses`, nullable `reservation_groups.customer_profile_id`, `profile` added to the consent log's allowed sources. RLS on, no policies.
- **Cookies (D-42 inventory):** `ht_customer_at`, `ht_customer_rt` (the Customer's own sign-in) and `ht_customer_pkce` (10 minutes, the sign-in in progress) — httpOnly, first-party, set only for an action the person asked for.

**For counsel (added to `docs/client-feedback/2026-12-10-kontrola-podmienok.md` part C):** a new purpose in the privacy notice and its legal basis (contract for the profile, consent for marketing); keeping a profile "until the person deletes it" against data minimisation (a reminder or deletion after long inactivity may be required); the three cookies in the inventory.

**Setup outside the code (Supabase Auth):** e-mail link sign-in enabled; custom SMTP through Resend; a Slovak e-mail template; `https://rentstar.sk/prihlasenie/overenie` (and the preview hosts) in the redirect allow-list.

**Consequences:** guest checkout is unchanged. A person can have several Customer records (one per group) and one CustomerProfile linking them.

## 16.19 The confirmation link confirms on open (14 December 2026)

### D-83 — Opening the on-site confirmation link confirms the ReservationGroup (amends D-65's S-26)

**Decided by the owner on 14 December 2026.**

**Context:** under D-65 (#215) the Customer follows the e-mailed link to `S-26` and then presses „Potvrdiť rezerváciu“. Opening the page changed nothing, so that a mail scanner prefetching the link confirmed nobody. The owner finds the second click redundant: the Customer already confirmed by clicking the link, as the e-mail tells them to.

**Considered:** (a) keep the button; (b) confirm on the GET of the link; (c) the page POSTs the confirmation on load.

**Trade-offs:** (b) confirms for every scanner that fetches the link, which is exactly what D-65 guarded against. (c) is confirmed only by something that runs the page's script: a plain prefetch still confirms nobody. Scanners that render pages with JavaScript (some corporate gateways, e.g. Microsoft Defender Safe Links) can still confirm; a headless browser that declares itself through `navigator.webdriver` is given the button instead. The residual risk: a Reservation made with someone else's corporate e-mail may be confirmed by that recipient's scanner, and then holds its days until it is a NoShow (D-17) instead of expiring as Pending. With on-site payment and the three-group limit per contact (D-65) the owner accepts it.

**Decision: (c).**

- `S-26` POSTs `POST /api/public/on-site-confirmation/:token` on mount; the page starts in its pending state so the button does not flash. The button stays as the retry after an error, and as the only path in an automated browser.
- **Idempotent link:** opening the link again is now routine. A link already used answers `{ confirmed: true, alreadyConfirmed: true }` and changes nothing, at any age — its use is the fact being reported, and it reveals no more than "confirmed". An unused link still expires (`ON_SITE_CONFIRMATION_TTL_HOURS`).
- **One e-mail:** two requests may race (a double load, a second tab). `confirmReservationGroup` is already idempotent; the link is marked used conditionally, and only the request that marked it sends the confirmation e-mail and issues the D-23 access link.
- The request e-mail already says the Customer confirms „kliknutím na tento odkaz“; it is unchanged.

**Consequences:** one click fewer for every on-site Reservation; a scanner that executes scripts can confirm on the Customer's behalf (accepted above).

## 16.20 An early return releases the rest of the Reservation (14 December 2026)

### D-84 — Released holds after an early return (supersedes D-09)

**Decided by the owner on 14 December 2026** (#343).

**Context:** under D-09 a day Reservation holds every slot of every day of its period (D-33, D-76), and its Asset rejoins the pool only on the day after the period. An Asset brought back early, or in the morning of the last day, therefore stays blocked in the calendar until the period has run out, although it is on the shelf, inspected and settled. The owner wants it offered again the same day, for example for an hourly rental.

**Considered:** (a) keep D-09; (b) release from the next day, the return day stays consumed for inspection; (c) release from the moment the Operator puts the Asset back in the pool, the rest of that day included. And for the money: no refund; a refund of the unused days; leave it open.

**Trade-offs:** D-09 kept the return day because the Asset comes back at an unknown hour and needs inspection. (c) keeps that reason intact: nothing is released at the return itself, only when the Operator, after Settlement, confirms with a PIN (D-81) that the Asset is back in the pool, i.e. inspected. (b) wastes the afternoon of an Asset that is ready. A refund is a cancellation and refund policy, which OQ #1 leaves open, and is not decided here.

**Decision: (c), with no refund, automatically.**

- **When:** returning the Asset to the pool is allowed as soon as Settlement is complete, whatever the day; `AssetNotYetReturnableError` is no longer raised. Right after it, the Reservation releases its holds.
- **From where:** the release point is the Tenant's today and the next 30-minute slot boundary at or after now (D-76's slots, Europe/Bratislava). Slots before it stay held; slots from it on that day and every later day of the period are released. A release past the period's last held slot releases nothing and records nothing.
- **Recorded, not only counted:** the Reservation keeps the release point (`holds_released_day`, `holds_released_minute`). Which slots a Reservation still holds is derived from its period, its hold end and this point, in one function. The display read (S-02 calendar, hourly picker, FR-03) and every later release (cancellation, expiry) use it, so no slot is ever given back twice and no other Reservation's hold is taken (D-08).
- **Atomic and once:** the point is written by a conditional update (`where holds_released_day is null and state = 'confirmed'`) in the same transaction that decrements exactly the freed slots (D-33). A retry, or a second request, releases nothing.
- **Fail-safe order:** the release runs after the Asset is Rentable and the return to the pool is recorded. If it fails, the calendar stays blocked; capacity is never released for an Asset that is not back.
- **Unchanged:** the Reservation's period, state, day rate and price (nothing is refunded, D-21); Overdue and NoShow (still derived from the period and the Possession clock, FR-28); D-38's pool; hourly Reservations keep D-77, and an early hourly return releases the rest of its hold the same way.

**Consequences:** an Asset is offered again as soon as it is ready. The commercial period and the held capacity can now differ, so reports of utilisation that read the period keep counting the paid days. The `asset_type_day_holds` mirror trigger only mirrors writes to that table and is unaffected.

## 16.21 Three on-site reservations per contact (14 December 2026)

### D-85 — Three active on-site ReservationGroups per contact (amends D-65)

**Context:** D-73 switched online payment off, so every ReservationGroup is paid on site and D-65's limit of one applies to every Customer. A Customer who reserved one tool for a later date cannot reserve another tool for a different date until the first is paid at the counter or its days have passed.

**Considered:** (a) keep one; (b) a fixed limit of three; (c) a Tenant setting; (d) no limit.

**Trade-offs:** (a) refuses ordinary repeat Customers. (d) lets one contact hold stock with reservations nobody intends to collect, with no online payment to deter it. (c) costs a migration and an admin field for a value the owner has no reason to change yet.

**Recommended: (b).** At most three active on-site ReservationGroups per contact (`MAX_ACTIVE_ON_SITE_GROUPS_PER_CONTACT`); matching (normalised e-mail or phone) and "active" (holds capacity, rental fee not yet attested) stay as D-65 defines them.

**Revisit when:** the owner wants a different number (→ (c)), or a signed-in CustomerProfile (D-82) should carry a higher limit than anonymous checkout.

## 16.22 Production released on demand (16 December 2026)

### D-86 — Production deploys from a `production` branch (amends D-30's trigger, builds R-03's mitigation)

**Context:** Netlify built production from `main`, so every merged PR was a production deploy — 19 between 1 and 16 December. On Netlify Free each costs 15 of 300 monthly credits (R-03); at that pace the credits run out mid-month and the site pauses. Deploy previews and branch deploys cost nothing.

**Considered:** (a) keep deploying every merge and pay €9/month when the credits run out; (b) a `production` branch moved to `main` by a manual release; (c) an `ignore` rule that skips builds when only docs or tests change; (d) a scheduled nightly release.

**Trade-offs:** (a) spends money on deploys nobody asked to see. (c) saves only the docs-only merges — most merges change code. (d) deploys at a time nobody is watching, and still deploys every day there was a merge. (b) costs one click per release and makes the release a visible event.

**Recommended: (b).**
- Netlify's production branch is `production`. `main` stays the integration branch: PRs, CI, merges, deploy previews. A merge to `main` deploys nothing.
- `production` only fast-forwards. Nothing is committed to it directly; a fix reaches it through a PR to `main` and a release.
- `.github/workflows/release.yml` (run by hand): refuses unless CI passed on `main`'s head and `production` is its ancestor; applies pending migrations; then pushes `main` to `production`, which Netlify builds once.
- D-30 is unchanged except for its trigger: migrations are applied when `production` moves, before the code (expand/contract), not on merge to `main`. `apply-migrations.yml` fires on a push to `production`; the release applies them itself because a push made by `GITHUB_TOKEN` starts no other workflow.

**Consequence:** scheduled jobs call the deployed API, so a job workflow merged to `main` before its endpoint is released fails until the release. Release both together.

**Revisit when:** the Tenant moves to a paid Netlify plan, or a rehearsal Supabase project exists (R-05) — then a release can rehearse migrations there first.

## 16.23 An AssetType with no unit is "currently unavailable" (16 December 2026)

### D-87 — An empty pool is shown as "Momentálne nedostupné", never as "taken" (S-01, S-02)

**Context:** 21 of the 71 imported AssetTypes have no Asset yet, so their D-38 pool is 0. The S-02 calendar measured every day against that pool and painted the whole month "obsadené". A Visitor read it as "everything is rented out" — a claim about demand that is false: there is nothing to rent at all.

**Considered:** (a) leave it; (b) unpublish AssetTypes without units; (c) keep them published and say "currently unavailable", with the shop's contact; (d) show the calendar with a note.

**Trade-offs:** (a) misinforms. (b) hides tools the Tenant wants to show and is lost the day a unit is registered, by someone who has to remember to republish. (d) still shows a month of "taken" next to a sentence saying otherwise.

**Recommended: (c).** Owner decision 16 Dec 2026.
- An AssetType whose pool (Rentable + InPossession + UnderInspection, D-38) is 0 carries `poolEmpty: true` on the public list, the S-02 detail, the month calendar and the per-period availability. It says whether a unit exists, never how many.
- S-02 shows "Momentálne nedostupné" and the shop's phone and e-mail in place of the calendar and the reservation controls. S-01 shows the same words as a derived badge and lists these AssetTypes after every one that can be rented, keeping the catalog order within each half.
- A pool of one or more that is fully reserved stays `none` — "obsadené" is true there.
- Nothing is stored: `poolEmpty` is derived on every read (FR-28), and checkout is unchanged — D-33's hold already refuses a pool of 0.
- `selectable` keeps its meaning, "not before today". A `none` day stays selectable because an hourly Reservation may still fit it (D-67, #288); the calendar already refuses `none` in day mode.

## 16.24 Náradie: the AssetType and its units in one section (16 December 2026)

### D-88 — One admin section, Náradie, for AssetTypes and their Assets; adding a tool ends with its unit count (S-19 + S-20)

**Context:** an AssetType was created in Katalóg (`S-19`, `/admin/catalog`) and its Assets registered in Kusy a štítky (`S-20`, `/admin/asset-registry`). Nothing on the first page said the second step existed. 21 of 71 imported AssetTypes had no unit, so a Visitor saw them as taken (D-87), and the Operator did not know where "the number of pieces" was changed.

**Considered:** (a) keep two sections and add a link between them; (b) one section with the tool and its units, the creation of a tool asking for its count; (c) let creating an AssetType register a unit automatically.

**Trade-offs:** (a) leaves the second step to be discovered. (c) breaks W9: a unit is registered, labelled, then confirmed — a unit nobody labelled would count in the pool. (b) changes the admin's information architecture, not the domain.

**Recommended: (b).** Owner decision 16 Dec 2026.
- **Náradie** (`/admin/naradie`) lists every AssetType with how its units stand — on rent, out (with a Customer or under inspection), waiting for a label, out of service — derived on every read from Asset Registry (`GET /api/admin/asset-type-units`), never stored. Filters with counts: all, rentable, without units (published and pool-empty, D-87), waiting for a label, hidden. A banner counts the published tools without a unit and filters to them. The price table and the PowerSource/UseArea lists stay as the section's other tabs.
- **One tool** (`/admin/naradie/[id]`): the `S-19` editor (its own sections: basics with price and deposit, classification, content, photographs), publish/hide, how it stands on the web, and **Kusy**: its units with tag code and state, adding by count, printing labels, confirming them stuck (`markAssetRentable`), reprinting one, cancelling one registered by mistake. W9 is unchanged: registration never makes a unit rentable.
- **Adding a tool** asks "Koľko kusov máte?" (default 1, at least 1). Once the AssetType is created, that many units are registered through Asset Registry's own route (two requests, two contexts, D-02 — no cross-context transaction), and the tool opens on Kusy with its labels ready to print. If the registration fails, the tool exists without units and opens on Kusy, whose empty state says so and offers the count again.
- `/admin/catalog` and `/admin/asset-registry` redirect (an old `?edit=` opens the tool, `?tab=labels` the list filtered to labels). In the UI the words are "Náradie" and "Kusy"; in code AssetType and Asset stay (Part 1).
- *Amended by D-91:* registering several tools from one list and the CSV import were dropped here and are restored by D-91 („Hromadne pridať kusy“).

## 16.25 Prehľad: the admin's home asks what needs doing (16 December 2026)

### D-89 — `S-32` Prehľad replaces `S-31` Dnes at `/admin`; the menu is Prehľad · Rezervácie · Náradie · Štatistiky with the counter set apart (amends D-79)

**Context:** `S-31` (D-79) listed the day block by block. It did not show what was wrong with the offer itself — 21 published tools without a unit (D-87), units never labelled (W9) — and the Operator had to read every block to learn whether anything needed them.

**Considered:** (a) add the Náradie items as more `S-31` blocks; (b) a home that leads with a short "Treba vyriešiť" list of only what applies, then the day as one plan; (c) a dashboard of figures.

**Trade-offs:** (a) lengthens a page whose problem is length. (c) shows numbers to interpret rather than things to do. (b) puts the decision first and keeps every row a link (read-only, as D-79 requires).

**Recommended: (b).** Owner decision 16 Dec 2026.
- **`S-32` Prehľad** at `/admin`: a greeting by the Tenant's hour (morning / day / evening, from the server) and the day; three tiles — pickups, returns, Delivery legs today — each opening where the work is done; **Treba vyriešiť**, only the items that apply, the silent failure first: a failing job (NFR-14), published tools with an empty pool (D-87, "Pridať kusy" → Náradie filtered), units waiting for a label (W9, "Tlačiť štítky"), each Overdue and NoShow (FR-28, derived, with the Customer's phone); "Všetko v poriadku ✓" when none; **Dnešný plán**, today's pickups, returns and legs in one table, day rentals first ("Počas dňa"), then by time — ordered by the server (D-51); **Zajtra**, collapsed, as in D-79.
- `GET /api/admin/today` gains `partOfDay`, `catalog` (pool-empty count with up to three names, units to label) and `plan`. Nothing is stored.
- **Menu** (`S-23`): Prehľad · Rezervácie · Náradie · Štatistiky; the counter entry stays a separate, highlighted "▶ Pult"; settings, status, PIN and logout stay behind the Operator's name (FR-34, D-16). The phone behaviour of #312 (sideways scroll, active link in view) is unchanged.
- D-79's other terms stand: read-only, the counter is still the post-login destination.

## 16.26 Rezervácie: one menu entry, five tabs (16 December 2026)

### D-90 — Rezervácie holds Dnes · Všetky · Dovozy · Oneskorené · Neprevzaté; Dovoz leaves the menu

**Context:** Delivery was its own menu entry (`S-29`, `/admin/delivery`), and Overdue and NoShow were reachable only through the counter (`/admin/counter/overdue`, `/admin/counter/no-shows`). Everything about Reservations was in three places.

**Considered:** (a) keep the entries and cross-link them; (b) one entry, Rezervácie, with tabs; (c) fold the lists into `S-32`.

**Trade-offs:** (a) keeps the menu long and the Operator guessing. (c) turns a read-only home into a workplace. (b) is a change of navigation only — the data and every rule stay where they are.

**Recommended: (b).** Owner decision 16 Dec 2026.
- `/admin/reservations` has tabs, kept in the URL (`?tab=`), with counts: **Dnes** (the plan of `S-32` with an action per row — Vydať / Prevziať → the counter, Detail → Dovozy), **Všetky** (the `S-30` list, its filter beside the tab in the URL; an older filter link without a tab opens here), **Dovozy** (`S-29` unchanged, PIN-gated as before), **Oneskorené** and **Neprevzaté** (derived, FR-28; worded and with `C-08` badges, the counts dashed red and orange, never colour alone).
- Dnes, Oneskorené and Neprevzaté read `GET /api/admin/today`, which composes the same views as the counter's lists — no second logic. The counter keeps its own Overdue and NoShow pages (`S-08`).
- `/admin/delivery` redirects to the Dovozy tab; Delivery work waiting is counted on Rezervácie in the menu. The menu is now Prehľad · Rezervácie · Náradie · Štatistiky (D-89).
- No cancel action anywhere (OQ #1); a NoShow releases nothing (D-17).

## 16.27 The admin looks as the design of 16 December (16 December 2026)

### D-91 — The admin surface follows the 16 December design: light chrome, the Rent Star blue, filled status pills; bulk registration stays (amends D-88, D-47 for the admin's lists)

**Context:** D-88 to D-90 were built on the existing admin pages and their styles, and the owner found they did not look like the design they were decided on: a dark bar and sidebar with the counter's yellow, the old Katalóg list, the editor's own section tabs, dashed outlines where the design has filled pills. D-88 had also dropped the registration of several tools at once and the CSV import, which the owner uses.

**Considered:** for the chrome, (a) keep the dark bar and yellow and restyle the pages only, or (b) follow the design throughout; for derived facts on the admin's lists, (c) keep D-47's dashed outline, or (d) fill them as the design does.

**Recommended: (b) and (d).** Owner decisions 16 Dec 2026.
- **Admin surface** (`data-surface="admin"`, tokens.css): a white bar and sidebar with a hairline; the active menu entry on a pale blue (`--ht-brand-tint`) in the brand blue; the signal re-points at the brand, so the main buttons, the focus ring and „▶ Pult“ are blue; page `#f6f8fb`, 8 px corners, flat cards. The counter (`S-08`) keeps its dark palette and yellow.
- **Status pills** (`C-35 StatusPill`, and the same washes on the Náradie list and the Kusy tab): a pale fill with its own ink, the words carrying the fact. On the admin's lists — Prehľad's Treba vyriešiť, Dnešný plán, the Rezervácie tables and tab counts — Overdue is filled red and NoShow filled orange (tab counts solid). This is the exception to D-47 the owner chose: there, no stored state stands beside the derived one. Everywhere else D-47 stands (StateChip for stored states, DerivedBadge for derived ones).
- **Náradie list**: as the design — a table of photo, name, price and unit pills (● na prenájom, ◐ vonku, čaká na štítok, mimo prevádzky, ⚠ Bez kusov – na webe nedostupné, Skryté na webe), filter pills with counts, search with its icon, the orange banner. The price table and the PowerSource/UseArea lists open from „Ceny všetkých“ and „Filtre katalógu“ in the header instead of tabs.
- **Hromadne pridať kusy** (`C-34`) returns beside „+ Pridať náradie“: several tools with their counts, or CSV rows, in one request; the list then filters to the units waiting for a label. This replaces D-88's "dropped with S-20" line.
- **One tool**: tabs Základné (name, description, classification, content), Cena a záloha, Fotky and Kusy (n). They show one S-19 editor a part at a time, so one save keeps every tab's edits; a failed check opens the tab with the field. Kusy shows each unit with a QR mark, its code and a pill.

## 16.28 The admin, reviewed on screen; a NoShow can be resolved (16 December 2026)

### D-92 — One top bar, no bare counts in the menu, light row actions; the Operator resolves a NoShow (narrows OQ #1)

**Context:** D-91's screens were reviewed on rendered screenshots for the first time, at 1440 px and on a phone. The sidebar held four groups of one link each; the counter and Rezervácie carried numbers in dashed circles that said nothing on their own; the search field was white on white; row buttons spelled telephone numbers in condensed capitals; the „Všetky“ list nested cards in cards; a phone overflowed sideways. And a NoShow could only be looked at: the owner asked to resolve one with a button and a note, and have it leave the list.

**Recommended (owner decision 16 Dec 2026 for the NoShow; the rest is the interface's own judgment, which the owner left to it):**
- **Menu:** one top bar at every width — „Rent Star · Správa“, Prehľad · Rezervácie · Náradie · Štatistiky, Hľadať, „▶ Pult“ and the Operator's menu (Nastavenia, Stav systému, Môj PIN, Odhlásiť sa). The sidebar (`C-31`) is retired. **No bare counts in the menu**: what waits is said in words on `S-32` („Treba vyriešiť · 5 vecí“, a pill naming each row's kind) and on the Rezervácie tabs; a failing job stays flagged, worded, on the Operator's menu. Every admin page shares one width with the bar (`--ht-admin-page-width`).
- **Row actions** (`C-37 RowAction`): sentence case, an icon where it helps (Zavolať with a phone, Tlačiť štítok, Potvrdiť nalepenie), a full hit target but a light hand; the telephone number is shown as text beside the name, never inside a button. Page-level actions stay `AppButton`.
- **Tables** on the admin surface: no stripes, a hairline between rows, the hovered row marked; on a phone each row becomes a compact block (time on the left, the rest beside it). „Všetky“ is one table grouped by ReservationGroup: a heading row (Customer, phone, payment, delivery, Zavolať), then one row per Reservation with both clocks — the stored state as `StateChip`, the physical side in words (D-47 unchanged there). The filter is one compact row with the states as toggle pills.
- **Náradie detail:** a fifth tab, **Súvisiace**, holds the Accessory and CompatibleAssetType pickers, so Základné is name, description, classification and content; section numbers are hidden in tabs; „Skryť z webu“ replaces „Zrušiť publikáciu“; empty photographs show a tool mark.
- **NoShow resolution** (`C-36 NoShowResolveDialog`, `POST /api/admin/reservations/[id]/no-show-resolution`, table `no_show_resolutions`): „Vyriešiť“ on S-32 and on Rezervácie › Neprevzaté opens a dialog with the Customer's phone, two outcomes and a note (≤ 500 characters):
  - **Príde neskôr** — recorded; the Reservation stands and keeps its capacity; it leaves the NoShow lists (the counter's too — one view).
  - **Zrušiť – neprišiel** — recorded and, in the same transaction, the Reservation is cancelled and its holds released (D-33, D-08). Offered and allowed only for an on-site group with no rental fee attested: nothing was paid, so no refund arises. A paid or online-paid NoShow can only be noted.
  - Once per Reservation; the signed-in Operator recorded (FR-34); this Tenant only (FR-33). No PIN: not money, not evidence. The NoShow itself stays derived (FR-28, D-17: nothing is released without the Operator).
- **OQ #1 narrowed, not closed:** the cancellation policy and refunds stay open for everything except this case.

## 16.29 One tool in two parts, each card saving on its own (16 December 2026)

### D-93 — Náradie detail: Základné and Stránka na webe; per-card save; units from the list row; whole-control tabs (amends D-88, D-91, D-92)

**Context:** the owner's review of D-92 on the production data: the tool's page was five tabs, and what makes a tool rentable — its name, prices and units — sat on three of them. One „Uložiť“ covered three tabs while photographs and units saved at once, so it was unclear what had been saved. The pickers for related tools listed the whole catalog as checkboxes. The owner also asked for whole bordered tabs, a close button on dialogs, and to add units without opening each of the 21 tools that had none.

**Recommended (owner decisions 16 Dec 2026):**
- **Two parts.** **Základné** — the card „Názov a cena“ (name, day rate, deposit, hourly rate; empty hourly = by the day only, D-67) beside the card „Kusy“ (C-33 as one card: the count and „Pridať“ in its head, the units, and W9's next step at its foot only while labels wait). **Stránka na webe** — „Opis a zatriedenie“, „Obsah a parametre“, „Fotky“, „Súvisiace náradie“. `?tab=units` from „+ Pridať náradie“ opens Základné.
- **Every card saves on its own** and sends only its own fields (the PATCH is partial); the hourly rate keeps its own endpoint. Saving one card never overwrites another card's unsaved edits; a failed check opens the part with the field. Photographs still save as they upload, and the card says so.
- **Pickers** for Accessory and CompatibleAssetType show what is chosen, and other tools only as the Operator types (at most 12) — never the whole catalog.
- **„Pridať kusy“ in the Náradie list row** of a tool with no unit at all: a count in a small dialog, then the tool opens with the new labels ready to print. W9 unchanged.
- **Tabs** on the admin are whole bordered controls, the chosen one on the pale brand fill. **Dialogs** have a close button top right; „Späť“ is a bordered secondary button.

## 16.30 Trial ReservationGroups kept out of Štatistiky (16 December 2026)

### D-94 — The Operator can keep a ReservationGroup out of Štatistiky, and put it back

**Context:** the pilot was tested on the production database (there is no rehearsal project yet, R-05). Some ReservationGroups are the owner's own trials — handed out, returned, paid on site — and S-25 counts them as revenue and rentals. They cannot be deleted: their RentalAgreements, OnSitePayments and ConditionReports are records (P1, D-16), and deleting a closed group would break that chain. The owner asked for a mark instead (16 Dec 2026).

**Recommended (owner decision 16 Dec 2026):**
- **What it is:** a fact about reporting, not about the group. The ReservationGroup, its Reservations, RentalAgreements, Payments, OnSitePayments and ConditionReports are untouched; no state changes; the counter and the lists behave as before.
- **Where it is set:** Rezervácie › Všetky, on the group's head row — „Nepočítať do štatistík“ opens a dialog (`C-38 StatisticsExclusionDialog`) with an optional note; the group then carries the pill „Mimo štatistík“ and the action „Vrátiť do štatistík“ (one click, reversible). `POST /api/admin/reservation-groups/[id]/statistics-exclusion` `{ excluded, note }`.
- **Stored** append-only in `statistics_exclusions` (like D-80): the latest row per group is in force. The signed-in Operator is recorded (FR-34); this Tenant only (FR-33). No PIN: not money, not evidence, and reversible.
- **What it changes in S-25:** everything that happened in a range — Reservations (rentals, rented days, utilisation), confirmed Payments, attested on-site rental fees, revenue by month and the CSV. The "now" figures (out now, overdue now, deposits held) are physical facts and still count the group; the unmet-demand days stay as Availability counted them. S-25 says how many groups are left out, so no figure is quietly smaller.

## 16.31 The rest of the admin, reviewed on screen (16 December 2026)

### D-95 — Rare row actions behind „⋯“; Štatistiky, Stav systému, Nastavenia and Môj PIN brought in line

**Context:** after D-92 and D-93 the owner asked for the whole administration to be reviewed once more for UX/UI problems. Štatistiky, Stav systému, Nastavenia and Môj PIN had not been seen rendered since D-91: figures in a typewriter face, a lone sixth tile, labels in capitals on some forms and sentence case on others, a summary of failing jobs in a red slab with a sentence that read like a log line, a job that ran fine labelled „Beží“, the PIN page centred while every other page starts at the bar's edge.

**Recommended (the interface's own judgment; presentation only, no FR/NFR changes):**
- **`C-39 RowMenu`:** an action a row needs rarely (D-94's „Nepočítať do štatistík“) sits behind one „⋯“ button — a disclosure with the entries as buttons, Esc and a click outside close it — instead of repeating as text on every row.
- **Štatistiky:** figures in the body face, bold, tabular; six tiles as two rows of three (two columns on a phone); the on-site tile shaped like the others; "z toho po termíne" as a filled pill (D-91); the chart's bars spread over the width with short month names; the range form framed like Rezervácie' filter with the CSV link at its end; „Čo zarába / Čo leží“ as one segmented control; numbers right-aligned, the table scrolls on a phone.
- **Stav systému:** the summary on a wash in words („1 úloha nefunguje – …“), a job that ran fine is „V poriadku“, failing jobs listed first, StatusPill for each.
- **Nastavenia:** opening hours and the web contact first; the online discount, moot while online payment is off (D-73), lower.
- **Môj PIN:** aligned with the bar, the form in a card, the success said as an alert.
- **Form labels** (`AppField`) in sentence case on the admin surface through tokens; the public surface keeps its condensed capitals.

## 16.32 Hosting moves to Cloudflare Workers (19 December 2026)

### D-96 — Hosting moves from Netlify to Cloudflare Workers (supersedes §14.0's hosting choice; amends D-31 and D-39)

**Context:** on 19 December 2026 Netlify paused every project of the owner's shared Free team because an unrelated project exceeded the team's Functions limit. rentstar.sk went down with it, and every GitHub-scheduled job (sweeps, reminders, erasure) failed against the paused site. Netlify restores a paused team only at the next billing period. R-03 had named quota exhaustion as the risk and €9/month as its remedy; what it did not foresee is a quota shared with projects that have nothing to do with this platform. The owner decided not to stay on Netlify (#369).

**Decision (owner, 19 Dec 2026):**
- **Hosting:** Cloudflare Workers, one Worker `hermantool`, built by Nitro's `cloudflare_module` preset with `nodejs_compat` (`wrangler.jsonc`). The domain rentstar.sk is attached to the Worker as a custom domain; DNS stays on Cloudflare.
- **Release on demand stays (D-86):** `release.yml` moves `production` and starts `deploy.yml`, which builds that commit for Workers and runs `wrangler deploy`. The only deploy credential in GitHub is a Cloudflare API token (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`).
- **Secrets (amends D-31):** production configuration and secrets are Worker variables and secrets in Cloudflare, `NUXT_`-prefixed as before; still nothing in the repository. `keep_vars` stops a deploy from removing them.
- **Database client (amends D-39 on Workers only):** a Worker may not reuse a socket opened by another request, so D-39's module-scope client cannot carry over. `server/plugins/database-request-scope.ts` keeps one client per request (D-39's "one request, one connection" still holds) and ends it after the response. The connection goes to the Supabase pooler as before (`prepare: false`, D-24); a Hyperdrive binding (`HYPERDRIVE`) is used when present and is the planned next step for connection latency. Node (local, tests, scripts) keeps D-39 unchanged.
- **Error tracking (D-29):** the Sentry Nuxt SDK's server half is Node-only and is left out of the Workers build; `Sentry.withMonitor` runs its callback unwatched there. No DSN was configured yet, so nothing is lost today; `@sentry/cloudflare` is the follow-up before a DSN is set. The D-41 job-run ledger, the first signal, is unaffected.
- **R2 client (D-27):** the AWS SDK's Node runtime (fs-based loaders, `node:http`) does not run on Workers; the Workers build loads the SDK's own browser runtime (fetch, WebCrypto) and bundles `@aws-sdk/client-s3` from its ES build (#371).
- **Data location (D-71) unchanged:** Supabase eu-central-1 and the R2 buckets in EU jurisdiction hold the data; the Worker processes requests. Cloudflare, already a processor for R2, now also hosts the site; the privacy notice says so and lists Cloudflare among US-based processors.

**Trade-offs:** Workers' free allowance (100 000 requests a day) is per account and not shared with Netlify projects. A new connection per request adds latency to the database until Hyperdrive is in front of it. R-03's mitigation text and OQ #9 describe Netlify and are historical from here on.

## 16.33 The shop map moves to Google Maps, click-to-load (23 December 2026)

### D-97 — The shop map is an embedded Google map, loaded only when the Visitor asks for it (replaces #302's static image; keeps D-42)

**Context:** S-01's map of the shop was a Mapy.com static image proxied through `/shop-map` so that no third party reached the Visitor's browser (#302, D-42). After the move to Workers (D-96) it answered 502 on every request, and the owner asked for Google Maps instead (#383).

**Decision (owner, 23 Dec 2026):** an interactive Google map in an iframe. To keep D-42 true — every cookie this platform sets is strictly necessary, so no banner — the iframe is not in the page until the Visitor presses „Zobraziť mapu“; a line under the button says the map comes from Google, which may set its own cookies. The link „Otvoriť v Google Maps“ is always shown, and the footer link points there too. The embed needs no key. `/shop-map` is removed; the Mapy.com static-map gateway stays unused. Delivery's address suggestions and road-distance pricing stay on Mapy.com (D-74).

**Trade-offs:** an interactive map is a third-party embed; click-to-load means the Visitor makes that choice, not the page. The privacy notice says so (version `2026-12-navrh-3`); it is still a draft awaiting the lawyer (OQ #1/#4 conversation).

## 16.34 A cookie banner, for the map now and analytics next (23 December 2026)

### D-98 — The public surface asks for cookie consent (supersedes D-42's "no banner"; amends D-97)

**Context:** D-42 dropped FR-38's banner because every cookie the platform set was strictly necessary. D-97 brought the first third-party embed (Google Maps), and the owner plans analytics, which needs consent in any case (#385).

**Decision (owner, 23 Dec 2026):**
- A banner at the bottom of every public page until the Visitor chooses: „Prijať všetko“ and „Len nevyhnutné“ side by side, same weight, one click each; „Nastavenia“ opens per-category choices; a link to Ochrana súkromia. Admin and counter surfaces have none.
- **Categories:** strictly necessary (always on, not a choice: `ht_checkout_group`, Operator sign-in, the Reservation draft and the choice itself in localStorage) and optional ones from `app/utils/consent.ts`. The only optional one today is **Mapy** (D-97). Analytics is added as a new category with its own text and a `CONSENT_VERSION` bump, so everyone is asked again; until a Visitor grants it, no analytics script loads.
- **Record:** the choice (categories and time) is kept only in the Visitor's browser (`ht_consent`, localStorage), never sent to the server. A missing, malformed or older-version record means "not asked", never "granted".
- **Withdrawal:** „Nastavenia cookies“ in the footer reopens the settings at any time.
- **The map (amends D-97):** shown at once when Mapy is granted; otherwise „Zobraziť mapu“ stays, and pressing it records consent for Mapy.

**Trade-offs:** a banner costs every first visit a moment; it is the price of the map and of analytics. The privacy notice draft (`2026-12-navrh-3`) describes the choice; it still awaits the lawyer.

## Appendix — Open Questions

The pre-build checklist. Everything still open across Parts 1–4, flattest form, with where the context lives.

### Launch-blocking — the pilot cannot go live with these unanswered

| # | Question | Context |
|---|---|---|
| 1 | Cancellation and refund policy: does the distance-contract withdrawal right apply to short-term equipment hire, and on what terms? A lawyer, not an architect. | P1 launch-blocking · P3 §10 · R-01 |
| 2 | ~~The IdentityEvidence retention window: the number **and** the lawful basis, in writing, recorded in the spec, set with card-scheme dispute timelines in scope.~~ — **resolved 2026-10-20 (D-61):** 365 days, legitimate interest; counsel to confirm the basis. | D-11 · P3 §12(e) · R-02 · R-15 |
| 3 | ~~The backup retention horizon value. Sum with #2 is the actual promise made to customers.~~ — **resolved 2026-11-30 (D-70):** 90 days. | NFR-07 · D-32 |
| 4 | Is there a written controller–processor agreement between the Tenant and the developer, naming sub-processors? | R-06 · R-13 |
| 27 | ~~The Customer-record retention period **and** its basis (accounting/limitation statute), recorded the way D-11 requires.~~ — **resolved 2026-11-30 (D-69):** 3 years after Settlement, legitimate interest; counsel to confirm. Erasure built (IR-07, #75, #262). | P7 · Part 5 Finding 6 · IR-07 |
| 29 | The pilot's day rates and deposits. Every one imported under D-60 is a provisional tier value set at the Tenant's instruction, not the Tenant's price list, and must be confirmed or corrected in `S-19` before the first real Customer sees it. | D-60 · FR-01 · FR-37 |

### Decisions with values still unset

| # | Question | Context |
|---|---|---|
| 5 | LostAsset threshold value. Gates a prompt, never a transition. | D-17 · P3 §12(e) |
| 6 | Pending expiry window value. Platform-scoped; couple it to Stripe's session timeout. | D-18 · P3 §12(e) |
| 7 | Reminder schedule values. **Pickup reminder decided 2026-11-18 (D-68): the day before the start.** The return reminder (last day) stays the pilot constant. | A-08 · P3 §12(e) · D-68 |
| 8 | Verify D-33 implementation under concurrency on the chosen pooler/transaction mode and document retry semantics. | D-33 · D-24 · D-25 |
| 9 | Is the Netlify account pre- or post-4 September 2025? Legacy pricing retires R-03 entirely. | §14.0 · R-03 |
| 10 | Confirmation of A-10 — does the EAA micro-enterprise exemption actually apply? | NFR-11 · A-10 |
| 24 | Does an Asset marked Unavailable leave the pool for all future days, or only until a recorded return-to-service date? Affects Unavailable only, never the handover path. | D-38 · IR-01 |
| 25 | The Operator access-token lifetime — i.e. the revocation lag D-39 accepts in exchange for removing a remote auth call from the scan path. | D-39 · NFR-09 · IR-09 |
| 26 | Maximum accepted photograph size for presigned uploads, for both buckets. | D-40 · R-10 · IR-10 |
| 31 | The percentage discount for paying online. Until the Tenant sets it, no discount applies. | D-65 · client feedback §2 |
| 32 | The Delivery/Collection flat fee, the per-km rate and the DeliveryZone municipalities. Until set, no Delivery is offered. | D-66 · client feedback §3 |
| 33 | Hourly rates per AssetType and confirmation of the opening hours. Provisional values are never the Tenant's price list. | D-67 · OQ #29 |
| 34 | The exchange rate for the AI recommendation's monthly cap. The provider bills in USD and the cap is in €; until a rate (or a USD cap) is decided, one dollar is counted as one euro. | D-64 · #214 |

### Deferred design work — decided in principle, not designed

| # | Item | Trigger / context |
|---|---|---|
| 11 | W11 cancellation and refund workflow. | Unblocked by #1 |
| 12 | Dispute management. | D-05's split: settlement stops being simultaneous with return |
| 13 | ~~Hourly rental granularity.~~ — **decided in principle 2026-11-18 (D-67):** intra-day intervals inside opening hours; build after the pilot launches on days. | D-12 · A-04 · D-67 |
| 14 | Card pre-authorisation deposits, and hold expiry against an Overdue Possession. | D-07 · A-06 — the one genuinely new policy question |
| 15 | Automated identity verification. | D-15 — would move IdentityVerified online |
| 16 | Integration events, schemas, versioning. | D-19 — the API consumer exists |
| 17 | Restricted Operator roles. | D-16 — the third Operator, or the first outward money movement |
| 18 | Quantity-tracked AssetTypes. A model change, not a feature. | A-07 |
| 19 | Claims exceeding the deposit; late fees; VAT. | P1 deferred |

### Future extension points — named with triggers, no design

All from P3 §12(d), reproduced flat so the checklist is complete: per-tenant branding (2nd Tenant) · per-tenant pricing rules (2nd Tenant with a different pricing *model*, not a weekend discount) · weekend and tiered rates (same) · deposit rules beyond a flat amount (a Tenant whose deposit varies) · notification templates per tenant (2nd Tenant) · external API (the API consumer; also D-19's trigger) · custom domains (2nd Tenant selling under their own brand) · translated Catalog content (D-20; first second-locale market) · multi-currency pricing and FX (D-21; a Tenant in a second currency) · hourly rental (D-12) · card holds (A-06).

The pattern P3 named holds: almost every trigger is "the second Tenant", and none is "the pilot owner asks nicely".

### Raised by Part 4 and needing a human answer before build

| # | Question | Context |
|---|---|---|
| 20 | Do you accept F-2 — that at €0 the availability failure mode is "the rest of the month", not "hours"? €9/month retires it. | F-2 · R-03 |
| 21 | Does the Tenant get access to the R2 backup bucket, or does the bus factor stay fully with you? | R-07 · D-32 |
| 22 | Measure cold-start scan-to-resolution against NFR-02 before launch. Not a question — a task with a go/no-go attached. | R-08 · NFR-02 |
| 23 | Run a concurrent-booking test: two simultaneous holds on the last available unit, prove one succeeds and one fails without oversell. | D-33 · D-08 |
| 30 | May the Tenant publish the manufacturers' product photographs it supplied (Parkside/Lidl, Bosch, STIGA, JBL and others) on its commercial site, or must some be replaced with its own photographs? | D-56 |