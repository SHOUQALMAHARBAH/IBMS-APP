# Screening providers — setup, configuration and what is still missing

Operational runbook for the sanctions/PEP screening subsystem (backlog Part B).

This document exists to answer one question precisely: **what does a deployment
have to do to make screening real, and what can no amount of configuration
fix?**

---

## The one thing this system will never do

**It will never report a customer CLEAR because it could not screen them.**

Every path that cannot produce an answer says so, and says which kind of
"cannot":

| Attempt outcome | Means | Presented as clear? |
|---|---|---|
| `NO_MATCH` | A populated source was searched; the subject was not on it | **Yes — the only one** |
| `POTENTIAL_MATCH` | The provider returned a candidate above the review threshold | No |
| `NOT_CONFIGURED` | No provider is configured | No |
| `SCREENING_FAILED` | Configured, but the attempt failed | No |
| `UNABLE_TO_SCREEN` | Answered, but the data cannot support a decision (empty/stale) | No |

This is enforced in three places, deliberately:

1. `isClear()` in the provider contract — `NO_MATCH` and nothing else.
2. `ScreeningService` maps anything else to `PENDING_INVESTIGATION`.
3. A database CHECK, `ScreeningResult_clear_requires_no_match`, refuses the
   wrong mapping from **any** write path — including a future migration, a
   seed, or an admin tool nobody has written yet.

---

## Choosing a provider

Set `SCREENING_PROVIDER` to one of:

### `built_in` (the default)

Matches against `WatchlistEntry`, this repository's own synced cache of two
free public sanctions lists: **OFAC SDN** and the **UN Consolidated List**.
No API key, no contract, no third-party data share.

```bash
SCREENING_PROVIDER=built_in
```

**The cache starts EMPTY.** Until a sync completes, every screening returns
`UNABLE_TO_SCREEN` — correctly, because an empty table cannot clear anybody.
Run the sync before onboarding:

```bash
curl -X POST http://localhost:4000/watchlist-sync/run \
  -H "Authorization: Bearer $TOKEN"
```

After that the 12-hourly `WatchlistSyncScheduler` keeps it current.

**This provider has no PEP data**, and reports `PEP: supported=false` in its
capabilities. OFAC and UN are sanctions lists. See "What is still missing".

### `on_premise` — yente / OpenSanctions

Keeps the subjects screened inside the broker's own infrastructure. The
subjects are Highly Confidential, and sending them to a commercial provider is
a third-party data share with its own PDPL basis to establish first.

```bash
SCREENING_PROVIDER=on_premise
SCREENING_BASE_URL=http://localhost:8000
SCREENING_DATASET=sanctions        # or `default`, `peps`, ...
```

Run the engine from this repository's own compose file (opt-in profile — the
dataset is a multi-GB download, so it is not started by `docker compose up`):

```bash
docker compose --profile screening up -d screening-engine

# Watch the first ingest. It takes a long time.
docker compose logs -f screening-engine

# Ready when this returns 200:
curl -fsS http://localhost:8000/readyz
```

Then point the API at it:

```bash
SCREENING_PROVIDER=on_premise SCREENING_BASE_URL=http://localhost:8000 npm run dev
```

The index is empty until the first ingest finishes. Until then the adapter
reports `UNABLE_TO_SCREEN`, the same rule the built-in cache follows.

Whether this deployment gets PEP coverage depends entirely on
`SCREENING_DATASET`: a sanctions-scoped dataset gives sanctions only. The
adapter reports that honestly in its capabilities rather than claiming PEP
because yente *can* serve it.

### `commercial` — a contracted provider

```bash
SCREENING_PROVIDER=commercial
SCREENING_BASE_URL=https://api.<provider>.example
SCREENING_API_KEY=...              # from the deployment's secret store
SCREENING_SEND_IDENTIFIERS=false   # see below
```

**The adapter's request and response shapes are documented but UNVERIFIED
against any real vendor.** No credentials were available to test against a live
service, and writing a client that "should work" and calling it done is how a
screening integration fails silently in production. Read
`commercial.provider.ts` before pointing it at a real endpoint: the mapping is
where a vendor's actual API will differ.

Until a successful health check, the adapter reports every capability as
`operational: false`. Capability breadth is a matter of the **contract**, not
the vendor: two customers of the same provider can have different list access.

---

## Provider status at a glance

Read this before claiming any coverage in a report or to a regulator.

| Provider | Data it really has | Live-tested? |
|---|---|---|
| **`built_in`** | **Real sanctions coverage** — OFAC SDN + UN Consolidated, fetched from the live public feeds and matched against the synced generation. | **Yes.** Proven end to end against the real feeds, including a fuzzy match routed through the review queue. |
| **PEP (any provider)** | **None.** No PEP dataset is configured anywhere in this deployment. OFAC and UN are sanctions lists. | n/a — there is nothing to test. |
| **`commercial`** | Adapter and provider contract are complete: request/response mapping, timeout, retry, circuit breaker, capability reporting, health check. | **No.** No credentials and no live vendor verification. Its shapes come from vendor documentation and have never touched a real service. |
| **`on_premise` (yente)** | Adapter complete; compose profile defined and validated. | **No — not executed.** `docker compose --profile screening config` passes, but the engine was never started here (host disk full). Do not describe it as live-tested. |

**No customer may be described as clear of PEP status by this system today.**
`GET /screening/providers/health` reports `pepOperational: false`, and the
operations screen states it in both languages.

---

## Dataset generations

A screening reads only the **PUBLISHED** generation. A sync writes its rows
against a new generation nobody can see, validates it, then publishes in one
transaction that flips one row — so a reader sees the old complete list or the
new complete list, never a mixture.

  DOWNLOADED → VALIDATED → PUBLISHED → SUPERSEDED
                        ↘ REJECTED

* `GET /watchlist-sync/datasets` — every generation, newest first.
* `POST /watchlist-sync/datasets/:id/rollback` — restore a SUPERSEDED
  generation. Requires a written reason (enforced in the database), and only
  works while that generation's rows are still retained.

Retention keeps the published generation plus two superseded ones. **A
generation past the retention window is still listed but cannot be rolled back
to** — there is nothing left to screen against, and the API says so rather than
succeeding emptily.

---

## The case queue

A match opens a case: `OPEN → ASSIGNED → UNDER_REVIEW → CLOSED`, with
`ESCALATED` available from ASSIGNED or UNDER_REVIEW.

A decision can only be recorded from UNDER_REVIEW or ESCALATED. Deciding a case
nobody picked up is unreachable, not merely discouraged — a cleared sanctions
match with nobody assigned and no working record is the rubber-stamp the queue
exists to prevent.

Case notes are append-only and stop at closure. `reviewReason` justifies the
outcome and is written once; notes are the working record.

---

## Configuration reference

### Provider

| Variable | Default | Meaning |
|---|---|---|
| `SCREENING_PROVIDER` | `built_in` | `built_in` \| `on_premise` \| `commercial` |
| `SCREENING_BASE_URL` | — | Required for `on_premise` and `commercial` |
| `SCREENING_API_KEY` | — | Required for `commercial` |
| `SCREENING_DATASET` | — | Which dataset/index to query |
| `SCREENING_TIMEOUT_MS` | `10000` | Per-attempt timeout |
| `SCREENING_MAX_RETRIES` | `2` | **`0` means one attempt.** Retries only 5xx/429/timeout — never a 4xx, which will fail identically every time |
| `SCREENING_SEND_IDENTIFIERS` | `false` | Whether national ID / passport number leave this system |
| `SCREENING_TENANT_ID` | — | Vendor tenant, where the contract uses one |
| `SCREENING_DATASET_STALE_AFTER_HOURS` | `48` | Dataset age past which health reports DEGRADED |
| `SCREENING_IDEMPOTENCY_WINDOW_MINUTES` | `15` | How long an identical attempt counts as a REPEAT rather than a new screening |

`SCREENING_API_KEY` is read from the environment and **never** returned by any
endpoint, not even masked. A key that is missing is named in `missing` on
`GET /screening/providers/health`, and nothing more. There is deliberately no
endpoint that writes provider settings: a credential that can be written
through HTTP can be read back through HTTP, and every screen that edits a key
eventually grows a "show" button.

### The idempotency window — read this before changing it

An attempt for the same KYC file, the same people and the same provider inside
`SCREENING_IDEMPOTENCY_WINDOW_MINUTES` resumes the previous one instead of
calling the provider again. That is what stops a retry storm or a
double-submitted request from minting a second set of compliance cases.

**Do not raise it past the re-screening cadence.** The first implementation had
no window at all, and the consequence was severe: the second time the 4-hourly
recurring batch reached a customer it resumed the original attempt and never
called the provider again. For `built_in` that was masked — the real list check
runs separately against the local cache — but for `on_premise` and
`commercial`, where the provider is the only source, **ongoing monitoring
stopped after each customer's first screening.**

A changed subject set produces a different key regardless of the window, so a
UBO added seconds after a screening is screened immediately.

### Match thresholds

| Variable | Default | Meaning |
|---|---|---|
| `SCREENING_MATCH_THRESHOLD_HIGH` | `0.9` | Treated as a strong match |
| `SCREENING_MATCH_THRESHOLD_REVIEW` | `0.7` | Queued for human review |
| `SCREENING_MATCH_THRESHOLD_LOW` | `0.5` | Below this, discarded as noise |

Mis-ordered bands fall back to the defaults **and are reported** in
`thresholdProblems` — a silently-ignored threshold is how a deployment believes
it tightened something it did not.

### Workflow holds (Part B §17)

Each condition maps to `NO_HOLD`, `REVIEW_REQUIRED` or `BLOCKED`.

| Variable | Default | Condition |
|---|---|---|
| `SCREENING_HOLD_NEVER_SCREENED` | `BLOCKED` | No screening was ever performed |
| `SCREENING_HOLD_CONFIRMED_SANCTIONS` | `BLOCKED` | A reviewer confirmed a sanctions match |
| `SCREENING_HOLD_CONFIRMED_PEP` | `REVIEW_REQUIRED` | A reviewer confirmed a PEP match |
| `SCREENING_HOLD_CONFIRMED_WATCHLIST` | `REVIEW_REQUIRED` | A reviewer confirmed a watchlist match |
| `SCREENING_HOLD_PENDING_REVIEW` | `REVIEW_REQUIRED` | Matches still awaiting review |
| `SCREENING_HOLD_UNRESOLVED` | `REVIEW_REQUIRED` | The attempt produced no usable answer |
| `SCREENING_HOLD_POTENTIAL_MATCH` | `REVIEW_REQUIRED` | A candidate above the review threshold |
| `SCREENING_HOLD_IDENTITY_CHANGED` | `REVIEW_REQUIRED` | The subjects changed after screening |
| `SCREENING_HOLD_LIST_UPDATED` | `REVIEW_REQUIRED` | Entries were added to a list after screening |
| `SCREENING_HOLD_STALE` | `REVIEW_REQUIRED` | The screening is older than the limit below |
| `SCREENING_STALE_AFTER_DAYS` | `0` (off) | Days before a screening stops counting as current |

**Two of these cannot be relaxed.** `SCREENING_HOLD_NEVER_SCREENED` and
`SCREENING_HOLD_CONFIRMED_SANCTIONS` may be raised but never lowered; a
configuration that tries is ignored **and reported**. Approving a customer
nobody screened is not a judgement a written reason can carry, and letting a
second person wave through a match a reviewer already confirmed in writing
would make the review queue decorative.

`SCREENING_STALE_AFTER_DAYS` defaults to **off**. No sourced re-screening
cadence exists in this repository, and inventing one would present an
unsourced figure as policy. Set it to whatever the deployment's own
documented cadence is.

None of these levels is a regulatory requirement, and none carries a citation,
because none was supplied to this repository. They are the deployment's own
control settings; the defaults fail toward review rather than toward silent
approval.

---

## What a hold means in practice

* **`NO_HOLD`** — approval proceeds. Nothing recorded; there is nothing to
  accept.
* **`REVIEW_REQUIRED`** — approval is refused (`400`) unless the request
  carries `screeningHoldReason`. That text is stored as a
  `ScreeningHoldRelease` row, attributed and timestamped, **before** the
  workflow proceeds.
* **`BLOCKED`** — approval is refused (`422`). No reason text releases it. The
  database refuses to record a `BLOCKED` release at all.

Rejecting a customer is never gated. Refusing a customer does not need a
screening finding waived, and demanding one would be a reason not to refuse.

---

## Operating it

| Endpoint | Permission | Shows |
|---|---|---|
| `GET /screening/providers/health` | `sanctions-pep.screen` | Reachability, state, capabilities, and what an office reads of the configuration: thresholds, what is missing, whether identifiers are sent |
| `GET /screening/overview` | `sanctions-pep.screen` | What actually happened — attempt counts by outcome, unresolved rate, recent failures, hold policy, sync history |
| `GET /screening/matches` | `sanctions-pep.screen` | The review queue |
| `GET /kyc-records/:id/screening-hold` | `kyc.capture` \| `kyc.approve` | What is holding one file |

**Watch the unresolved rate.** A health check answers "can I reach it right
now?"; it cannot answer "how many of our customers were actually screened?" A
deployment can pass every health check while a third of its attempts come back
`SCREENING_FAILED` — each one correctly refusing to say `NO_MATCH`, each one
silently held, and nobody looking at the total. `GET /screening/overview`
states that number rather than leaving it to be computed.

None of these views carries subject PII — counts, outcomes, versions and
timestamps only — so none requires an `isSensitiveDataAccess` read.

---

## Deploying this onto an existing database

Two of the hold conditions read data that older rows do not carry, and both
resolve deliberately toward review rather than toward silent approval.

**Files already screened before this deploy have no `subjectFingerprint`.** A
NULL is read as "we do not know which people were checked", which counts as
CHANGED — so a KYC file sitting in `SCREENING` or `EDD` at deploy time is held
with `IDENTITY_CHANGED_SINCE_SCREENING` until somebody either re-runs screening
(one call, and the hold lifts on its own) or accepts it in writing. Reading
"unknown" as "unchanged" would have asserted an identity check that never
happened, so this is the intended behaviour, not an upgrade defect. Files
already `APPROVED` are unaffected: the gate runs on the decision, and that
decision is already made.

Expect a burst of holds on the first day, proportional to how many files are
mid-flight. Clearing them by re-screening is the cheap path.

**`LIST_UPDATED_SINCE_SCREENING` stays quiet until the first sync that records
additions.** Sync runs written before this deploy have a NULL `addedCount`,
and the lookup requires `addedCount > 0`, so no historical run can trigger it.

---

## What is still missing, and cannot be configured away

### There is no PEP data

OFAC and UN are **sanctions** lists. The backlog asks for "sanctions/PEP/AML"
and no free PEP source exists. Real PEP screening needs a commercial provider
(Dow Jones, Refinitiv, ComplyAdvantage or similar) with a contract and an API
key.

The `commercial` adapter is the seam that connects one. It is deliberately not
"finished": its request/response mapping is documented from vendor
documentation and **has never run against a live service**, because there were
no credentials to run it against. Verifying it is the first task of whoever
brings a contract.

Until then, `GET /screening/providers/health` reports `pepOperational: false`,
and the screening health screen states plainly that **no customer may be
described as clear of PEP status**.

### The transliteration table covers given names only

Roughly 50 common Arab **given** names collapse across romanisations and
scripts (`Mohammed` / `Muhammad` / `محمد` are one key). **Family names across
scripts still will not match.**

### The commercial adapter is unverified

Stated again because it is the single most important caveat in this document.

---

## When the matcher changes

`MATCHING_ALGORITHM_VERSION` is stamped onto every attempt and every match it
raises, alongside the review threshold that judged it. Bump it whenever a
change could make the same subject and the same list entry produce a different
answer — the transliteration table, the canonicalisation, the fuzzy floor, the
containment rule. Not for a comment or a refactor.

Without it, lowering a review threshold silently rewrites the meaning of every
match already in the queue: the score is stored, but the line it crossed is
not. `GET /screening/overview` reports which matcher versions the **open**
queue holds — more than one means two items with the same score were judged by
different rules.

---

## Related

* `ibms-brain/meta/context/sanctions-pep-screening.md` — Process 49 domain
  context, the matching rules, and the review queue's own design decisions.
* `ibms-brain/meta/lex/race-safe-invariants.md` — why the idempotency key is a
  UNIQUE constraint rather than a preceding read.
* `ibms-brain/meta/lex/sensitive-data-handling.md` — why these views carry
  identifiers rather than names.

## Fetching the free lists: timeout and retry

`OfacSdnFetcher` and `UnConsolidatedFetcher` download multi-megabyte public
files on a twice-daily schedule. Until 2026-09-12 they used a bare `fetch(url)`
with **no timeout and no retry**, which is a worse gap in production than in
tests: a stalled connection hung the sync indefinitely rather than failing it,
and a single transient 503 from `treasury.gov` meant the sanctions list quietly
did not refresh that cycle. Measured the same day, `treasury.gov` took **9.4
seconds just to return its redirect**.

They now use `fetchTextWithRetry`: a 120-second whole-request budget (tunable
via `WATCHLIST_FETCH_TIMEOUT_MS`) and 2 retries with jittered backoff
(`WATCHLIST_FETCH_MAX_RETRIES`), retrying a timeout, a transport error, a 5xx or
a 429, and failing fast on a 4xx. **The timeout covers the body read, not just
the headers** — a large CSV can stall halfway through streaming, and releasing
the abort signal once headers arrive would leave that stall unbounded, which is
the exact hang this replaces.

What a retry here cannot do is turn a truncated download into a good one. That
is the plausibility floor's job: it refuses to publish a generation drastically
smaller than the one in force, so a half-read list never silently replaces a
complete one.

**The nightly sync does not run in the test environment.** `SCHEDULED_JOBS=disabled`
in `.env.test` removes every cron job at boot — see the README. Without it the
sync fires mid-suite against the live endpoints and publishes a real generation,
which then breaks fixture-based specs through the plausibility floor.
