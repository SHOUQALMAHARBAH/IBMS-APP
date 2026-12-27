# Phase 2 — walk it yourself

Written 2026-10-02, after `736c91a` merged Phase 2 into `main`.

Nine things to check: the six items, and the three defects the pass found in work that had already
shipped. Each entry has five lines, and the last one — **Before this pass it did** — is the one that
matters most: you are checking whether something *changed*, and you cannot see a change you were never
shown the other half of.

---

## READ THIS FIRST — a defect in my own Phase 2 work, found while preparing this document

**The import screen is broken, and item 1's report cannot be reached from any screen.** Both are mine,
both shipped in this pass, and I reported item 1 to you as done. Recorded and **not fixed**, because you
asked to see the system as it stands.

**1. The import screen will crash after a successful import.** Item 1 changed what the API sends back:
`rejections` and `failures` were replaced by a single `issues` list plus `refusedDuplicates` and
`batchId`. I did not update the web side. `settings/customer-import/page.tsx` line 221 still reads
`result.rejections.length + result.failures.length` — both are now `undefined`, and reading `.length` of
`undefined` throws while the page is drawing itself. The rows **do import**; it is the result panel that
dies.

TypeScript could not catch it: the web declares its own `ImportResult` interface over an HTTP response,
and a value arriving over HTTP is never checked against a declared type. **That is the same drift class
item 6's guard exists to prevent** — I built a guard for one hand-copied list and shipped the identical
defect in another, in the same pass.

**2. The durable report has no screen at all.** The `batchId`, the two endpoints
(`GET /imports/customers/batches` and `/batches/:id`) and the `DUPLICATE`-versus-`BAD_DATA` separation
all exist and all work — the tests read them over HTTP. No screen does. `legacy-import-api.ts` has no
function for either endpoint. So item 1's actual deliverable — *the report that tells a duplicate from a
typo* — is unreachable by clicking, which is this project's own recurring defect: a capability nobody can
exercise.

**What this means for entries 1, 2 and 3 below:** they are rewritten to say what will really happen. You
can still see item 1 work, but through the test rather than the screen.

---

## Before you start

**The system is running.**

| | |
|---|---|
| The app you click | **http://localhost:3000** |
| Sign-in page | **http://localhost:3000/login** |
| The API behind it | http://localhost:4000 (you do not need to open this) |

Both confirmed serving: `/login` answers 200, the API's `/health` answers 200, and `/auth/me` correctly
answers 401 before you sign in.

**Your data is untouched.** 2,928 customers, 135 employees, 55 users, 2 offices. Nothing was reset,
reseeded or migrated-reset. No MFA enrolment was changed and `demo:release` was not run.

**No migration needed applying.** All three of Phase 2's migrations were already on the dev database
before this session: `20261107100000` (the three duplicate-prevention indexes), `20261108100000` (the
import's durable report tables) and `20261109100000` (the duplicate-name warning table). Nothing was
applied today.

### The two accounts CAN sign in now — but every sample account costs two steps first

This is the part to read before anything else, because it changes which entries you can walk.

**CORRECTED 2026-10-16.** This section used to say `sample.compliance` and `sample.manager` could
not sign in at all. That was true when it was written and is now false: `npm run sample:release -w
api` was run on 2026-10-11 and cleared the credentials nobody held. What replaced it is smaller but
it is a real cost, it applies to **all eleven** sample accounts, and nothing has told you about it.

**Measured 2026-10-16, read-only** — a bcrypt comparison against each stored hash, so no sign-in, no
audit row and nothing written. All **eleven** sample accounts (not twelve; there is no
`sample.office-admin`) read identically:

```
sample.compliance@ibms.internal   sharedPasswordMatches=true  mfaEnabled=false  mustChangePassword=true
sample.manager@ibms.internal      sharedPasswordMatches=true  mfaEnabled=false  mustChangePassword=true
   ... and the other nine, the same
```

Each carries **0 `MfaCredential` rows**, so no code can be asked for and none can be wrong. The
password is unchanged — it is the value set in `SAMPLE_USER_PASSWORD` (`packages/db/prisma/seed-data/sample-users.ts`), and it is
deliberately not printed here: a password written in a document stopped being a secret the
moment it was written there.

**THE TWO STEPS, AND PLAN YOUR ACCOUNTS AROUND THEM RATHER THAN MEETING THEM ON THE THIRD ONE.**
Signing into a `sample.*` account costs two things before any screen opens:

1. **A forced password change.** `mustChangePassword` is `true` on all eleven — it is the schema
   default and the seed does not override it for these accounts. `login` answers
   `outcome: MUST_CHANGE_PASSWORD` with an onboarding token and **no session**
   (`auth.service.ts:191`), so you get a change-password screen, not the application.
2. **Pairing an authenticator**, exactly as section 6 of `first-run.md` describes.

`MfaRequiredGuard` **never reads `requiresMfaAlways`** — I went looking for it there and it is not
there — so step 2 applies to all eleven, not only to the four roles carrying that attribute.

The `demo.*` accounts are different and cheaper: `seed:demo` clears both flags and deletes old
credential rows at the END of its own run and verifies it did, so those need pairing only. They also
**do not exist until you run `seed:demo`** — dev currently holds zero of them.

### What you can walk in your main office, and what you cannot

Your 2,928 customers are in the office called **`default`**. In that office:

* **Entries 5, 6, 7 and 8 work now** — the pickers, the parity guard, and the two defects. The accounts
  are named in each entry and all of them sign in.
* **Entries 1, 2, 3, 4 and 9 need an account `default` cannot give you.** Every account in that office
  holding `customer.bulk-import` (entries 1–3), `customer.create` (entry 4) or `employee.create`
  (entry 9) has MFA on: `demo.admin@office-a`, `demo.sales@office-a`, `demo.dalia@office-a`,
  `sample.sales`, `sample.sysadmin`. There is no MFA-free way in. Entry 2 and entry 1a are terminal
  commands and need no sign-in at all, so those you can run regardless.
* **Entry 5's branch picker needs a branch to exist first** — there are none anywhere on dev. See
  that entry; it is one step you can take, not a gap.

Two ways forward, both yours to choose:

1. **Run `npm run demo:release -w api`.** Then `demo.sales@office-a`, `demo.admin@office-a` and
   `demo.manager@office-a` sign in with your `DEMO_PASSWORD`, and entries 1–4 and 9 can be walked
   against your real book. Entry 5's branch filter needs a branch created first, in any office.
2. **Use office B instead.** `demo.sales@office-b`, `demo.admin@office-b` and `demo.manager@office-b`
   have MFA **off** and hold exactly those permissions. Sign in with your `DEMO_PASSWORD` — the one you
   chose; it is not in this repo, so I cannot verify it for you. Office B has 805 individuals and 620
   companies of its own, so entries 1–4 and 9 all work there, and the literal values in those entries
   are written for office B for this reason. **Office B does not exist at this moment** — a reseed
   removed it, and `seed:demo` recreates it — and no office has a branch either way, so entry 5's
   branch filter needs the step in that entry whichever office you use.

Your own account `shouqalmaharbah@gmail.com` signs in (MFA off) and holds **zero roles and zero
permissions**, so every screen will refuse it. That is worth knowing before you mistake it for a defect.

---

# THE SIX ITEMS

## 1 · The import refuses bad rows and reports them, instead of failing the batch

**The screen for this is broken** — see the banner at the top. Walk it through the test instead; the
mechanism is real, only the screen is not. Both halves are written out below so you can see each.

### 1a · What you CAN see today — the mechanism, through its test

- **Route:** none. A terminal, in the repo folder.
- **Sign in as:** nobody.
- **Do this:**
  `cd apps/api && npx dotenv -e ../../.env.test -- npx vitest run --config test/vitest-e2e.config.ts walkthrough-fixtures`
- **You should see:** 2 tests pass. They put **the two real files attached in `docs/walkthrough/`**
  through the real endpoint and assert, row by row, exactly the behaviour tabled below — including the
  three rows that did not do what I expected.
- **Before this pass it did:** not exist, and neither did the durable report it reads.

> ⚠️ **REPLACED BY MODULE 3 (2026-12-27).** The CSV importer, its column mapping, its two CSV files and the
> specs named in entries 1–3 are gone. One Excel template replaces them; the file to walk with is
> `docs/walkthrough/customer-import-40-rows.xlsx` and the acts are in `docs/module-03-walk.md`. The two
> findings below (a company's nationality dropped, an email not checked) are closed: both are read and
> checked now. The text is kept as what was measured then.

### 1b · What the SCREEN does today, so you are not surprised by it

- **Route:** **http://localhost:3000/settings/customer-import** — note the path; I first wrote
  `/customers/import` in this document, which does not exist.
- **Sign in as:** `demo.admin@office-b.ibms.internal` (your `DEMO_PASSWORD`) — the only MFA-free account
  holding `customer.bulk-import`.
- **Do this:** upload **`docs/walkthrough/import-with-known-defects.csv`**. Map `Client Name`→legal
  name, `Kind`→type, `Reg`→registration number, `Nationality`→nationality, `Email`→email,
  `Phone`→phone, `Address`→address. Leave `Legacy Ref` unmapped. Press import.
- **You should see:** the rows **are imported** — and then the result panel crashes instead of drawing,
  because it reads two fields the API no longer sends. You will get a page error, not a report. **Do not
  report this as a new defect: it is the one in the banner, and it is mine.**
- **Before this pass it did:** show a working panel with a count and one flat list of failed lines — no
  separation of a duplicate from a typo, and no record that survived closing the tab.

### What is actually in that file, row by row

Every line below was **measured** by putting the real file through the real endpoint
(`apps/api/test/walkthrough-fixtures.e2e-spec.ts`), not written from reading the validator. Three of
the six did not do what I expected.

| line | the row | what happens | |
|---|---|---|---|
| 2 | company, **no registration number** | **REFUSED** — `BAD_DATA`, names `registrationNumber` | the measured hole Phase 2 closed |
| 3 | person, nationality `Jordan` not `JO` | **REFUSED** — `BAD_DATA`, names `ISO 3166-1` | a rule the import could not reach before |
| 4 | company carrying a **nationality** | **IGNORED** — imports, the value is dropped | ⚠ not refused; see below |
| 5 | company with email `not-an-email` | **IMPORTED** — the email is not checked at all | ⚠ see below |
| 6 | company **duplicating** an existing registration number | **REFUSED** — `DUPLICATE`, names the existing company | office-dependent: this number exists in office B |
| 7 | a complete, valid company | **imported** | the witness that the rest is not just "refuse everything" |
| — | the `Legacy Ref` column | **ignored** | an unmapped column is not read; the mapping decides |

**⚠ Two of those are findings, recorded and deliberately NOT fixed** — you asked to see the system as it
stands, and a system that changes under you cannot be walked.

* **Line 4 — a company's nationality is dropped, not refused.** Sending a nationality on a company to
  the single-customer route *is* refused. The import never reaches that rule: it builds a company from
  the company fields only, so the value disappears before validation. Defensible, but it is an
  asymmetry between the two ways a customer gets in.
* **Line 5 — the import does not validate the email.** `contactEmail` is on the import's
  "unvalidatable" list, so `not-an-email` lands in the customer record. The single-customer route
  *does* validate it. The import is the one way a malformed address gets into the book.

## 2 · Its test, separating DUPLICATE from BAD_DATA

- **Route:** none — this one is code, not a screen.
- **Sign in as:** nobody.
- **Do this:** nothing to click. If you want to see it run:
  `cd apps/api && npx dotenv -e ../../.env.test -- npx vitest run --config test/vitest-e2e.config.ts legacy-import-report`
- **You should see:** 3 tests pass. One puts a duplicate, a bad row and a good row in **one file** and
  asserts the report tells the three apart **by kind** — and reads the report back from its own
  endpoint, not from the import's response, because the claim is about the durable record. That endpoint
  is the one no screen calls, which is the second half of the banner.
- **Before this pass it did:** not exist. There was no test that a duplicate and a typo are reported
  differently, which is the whole point of the feature.

## 3 · The all-valid file — the control

- **Route:** covered by the same test as entry 1a. On the screen it is
  http://localhost:3000/settings/customer-import, with the same crash.
- **Sign in as:** nobody for the test; `demo.admin@office-b.ibms.internal` for the screen.
- **Do this:** the test in 1a covers this file too. To do it by hand, upload
  **`docs/walkthrough/import-all-valid.csv`** with the same mapping.
- **You should see:** in the test — 3 imported, 0 refused, 0 duplicates, and an **empty** issue list.
  On the screen the three rows import and the panel crashes, exactly as in 1b.
- **Before this pass it did:** import them too, and show a working panel. This file is the control: it
  exists so that when the other file reports five findings you can be sure the import is not simply
  refusing everything.

## 4 · The duplicate-name warning on the create screen

- **Route:** http://localhost:3000/customers/new
- **Sign in as:** `demo.sales@office-b.ibms.internal` (your `DEMO_PASSWORD`) — the only MFA-free account
  holding `customer.create`. A Sales officer is also the realistic person: they are who enters a
  customer twice.
- **Do this:** choose **Individual**. In the name fields type a person who already exists in that
  office — **given name `سعد`, father `فهد`, grandfather `فهد`, family `الزيود`** (that is
  `سعد فهد فهد الزيود`, a real individual in office B). Fill the national ID, phone and email with
  anything. Press **Create customer & start KYC**.
- **You should see:** instead of the customer being created, a panel headed **«يوجد عميل بهذا الاسم
  بالفعل»** / *"A customer with this name already exists"*, listing the existing person as a link you
  can open in a new tab, and **two buttons where the Create button was**: «هو نفس الشخص — لا تنشئ سجلاً»
  and «شخص آخر — أنشئ السجل». The Create button is **gone**, not merely greyed. Press *"Same person"*
  and you should see «لم يُنشأ سجل» — no record was created.
- **Before this pass it did:** create a second customer with the same name, silently, with nothing shown
  and nothing recorded.

**Both answers are recorded, which is the point.** Press *"A different person"* on a second attempt and
the customer IS created — the warning asks, it does not prevent, because two real people share a name
(7 of your 1,634 individuals in office `default` collide on the name key). What is recorded is which
answer was given, so the question "is this warning working" can be answered by counting instead of
guessing:

```bash
npx dotenv -e .env -- node scripts/measurements/duplicate-name-warnings.mjs
```

It reports zero right now, and says so plainly rather than pretending zero is a clean result.

## 5 · Four new pickers — no more pasting a uuid

- **Route:** http://localhost:3000/insurer-performance (and `/documents`, `/information-assets`,
  `/employees`)
- **Sign in as:** `sample.exec@ibms.internal` (the shared `sample.` password — see § Accounts) for the insurer one — EXECUTIVE_
  MANAGEMENT holds `insurer-performance.view`, which is what that screen is gated on.
- **Do this:** on `/insurer-performance`, type **`Sample`** into the insurer field and pick
  **"Sample General & Motor Insurance Co."** from the list that appears. Press the view button.
- **You should see:** a field that completes a company **name** as you type, and a result for the
  insurer you picked. One character is enough to search.
- **Before this pass it did:** show one required text box labelled "Insurer ID" and nothing else. The
  only way to use the screen was to paste a uuid from somewhere else — and there was nowhere else.

The other three, same shape:

| screen | sign in as | type | pick |
|---|---|---|---|
| `/documents` (two required policy fields) | `demo.placement@office-a` or `sample.claims@ibms.internal` | `POL-OFFICE-A-1790163758283-530` or the customer's name | the policy |
| `/information-assets` | `demo.compliance@office-a.ibms.internal` | a colleague's name | the owner |
| `/employees` (branch filter) | `demo.manager@office-b.ibms.internal` | a branch name | the branch |

⚠ **CREATE A BRANCH FIRST, AND THEN THE FILTER APPEARS.** Corrected 2026-10-16: this used to say the
filter could not be shown in office B because office B had no branches, and that `default` had two
called **"Insurance"** and **"Manegar"**. Measured now — `SELECT count(*) FROM "Branch"` and the same
for `"Department"` — **both are 0 across the whole database**, so `default`'s two are gone as well,
removed by the same reseed that removed office B. `seed:demo` creates **no** branch rows either, so
running it does not change this.

So it is a step rather than a dead end: **create one at `Departments & branches` →
`/settings/org-units`** (the route is `POST /branches`, `org-structure.controller.ts:101`), then the
filter on `/employees` has something to filter by. One branch is enough to see it work.

**AND THE WORD MEANS TWO DIFFERENT THINGS IN THIS SYSTEM, which you will meet in one sitting.** A
`Branch` is a PHYSICAL office location, and that is what this filter is about and what
`/settings/org-units` creates. The **CBJ-approval branches** on an employee's record
(`/employees/:id/cbj-approval/branches`) are INSURANCE branches — lines of business within a type,
which is what the regulator approves a person for. They share a word and nothing else: creating one
never creates the other, and `seed:demo`'s only mention of `/branches` is the CBJ kind, which is why
a demo office ends up with approved staff and no physical branches. That collision is register entry
1's subject — art. 13's فروع are physical, art. 4/a's are insurance lines — and it is recorded there
because a guard built on the wrong one would tell every office with six lines that it needs 50,000
JOD.

**Measured:** 32 identifiers you had to type by hand became 25, and the 9 that were **required** — the
ones that made a screen unusable without a uuid — became **2**.

## 6 · The notification parity guard

- **Route:** none — a guard, not a screen.
- **Sign in as:** nobody.
- **Do this:** `cd packages/db && npx vitest run prisma/notification-kinds-parity.spec.ts`
- **You should see:** 6 tests pass.
- **Before this pass it did:** nothing existed. The list of notification kinds was written out twice, in
  two separate parts of the system, and nothing checked they matched — so adding a new kind in one and
  forgetting the other would have made the bell show **a count with no words**. On a system whose
  notifications include an AML alert and a sanctions match, a blank one is the worst thing to show.

---

# THE THREE DEFECTS FOUND IN WORK ALREADY SHIPPED

All three were found by Phase 2's own measurements, in work I had already built and reported to you as
done.

## 7 · An Executive could not find an employee

- **Route:** http://localhost:3000/employee-performance
- **Sign in as:** `sample.exec@ibms.internal` (the shared `sample.` password — see § Accounts) — **this role specifically**, because
  the defect was invisible to every other role. EXECUTIVE_MANAGEMENT holds `employee-performance.view`
  and does *not* hold the national-ID reveal permission the search was gated on.
- **Do this:** type **`مراد`** into the employee field (that is `مراد كريم رشيد التميمي`, a real active
  employee in office `default`). Pick them from the list.
- **You should see:** the list of matching employees appears and you can pick one. Two characters is
  enough.
- **Before this pass it did:** return nothing and refuse the request, for this role, on a screen built
  for this role. The employee search existed but was gated on `employee.national-id.reveal` — the
  narrowest permission in the whole employee family, held by the Compliance Officer alone — because
  that was the flow it was first built for. An Executive opening the employee performance screen got
  a dead field.

## 8 · The Data Protection Officer could not find a customer on their own screen

- **Route:** http://localhost:3000/dsr
- **Sign in as:** `sample.dpo@ibms.internal` (the shared `sample.` password — see § Accounts) — **this role specifically.** The DPO
  holds `dsr.log` and does *not* hold `customer.read`, and `/dsr` is the screen their job is done on.
- **Do this:** type **`Bassam`** into the customer field (that is `Bassam Twal`, a real individual in
  office `default`). Pick them.
- **You should see:** matching customers appear and you can pick one. Three characters minimum here —
  a customer book is the whole business, so the floor is higher than the employee one.
- **Before this pass it did:** refuse. The one field that finds a customer — the thing built the day
  before to answer *"this is right but it is not practical"* — was gated on a permission the DPO does
  not hold. **It was unusable by the DPO the day after it shipped**, and the comment in the code
  arguing for that gate was mine.

## 9 · A duplicate no longer says "the system is broken"

- **Route:** http://localhost:3000/employees
- **Sign in as:** `demo.manager@office-b.ibms.internal` (your `DEMO_PASSWORD`) — holds `employee.create`
  with MFA off. In office `default` this needs `demo:release` first.
- **Do this:** register a person whose name already belongs to somebody currently employed in that
  office — e.g. `سارة منصور ناصر النابلسي` in office B. Save.
- **You should see:** a clear refusal naming the person — *"سارة منصور ناصر النابلسي already works here.
  Open that employee record rather than creating a second one — and if this is a different person who
  happens to share the name, record a distinguishing name part."*
- **Before this pass it did:** return **500 Internal Server Error**. The duplicate-prevention index
  worked — it refused the row — but nothing translated that refusal into a sentence, so an office whose
  only mistake was entering a colleague twice was told the system had broken.

The same was true for a duplicate company registration number, and worse: `POST /customers` reported
*"Prospect **undefined** has already been converted to a Customer"* — a message about a prospect nobody
had mentioned. Both now answer with a sentence naming what actually collided.

---

# WHAT YOU WILL NOT SEE — settled deferrals, not new defects

Three things are deliberately not done. If you find them, they are already known.

### Two typed identifiers remain on `/audit-trail`, and no picker can fix either

Both are **required**, so that screen still cannot be used without pasting a uuid.

* **`wfEntityId` is polymorphic.** It names *any* of fifteen different kinds of record, so there is no
  single picker that could serve it. Closing it needs either a "what kind of thing?" selector in front
  of a picker, or a search that spans every workflow-carrying record — a design decision about what an
  audit reader is being offered, not a mechanical fix.
* **`documentId` has no search route at all.** There is no "find a document by name" read anywhere in
  the system; `GET /documents` lists one policy's documents and nothing else. The nearest path is to
  find the policy (which now has a picker) and then its documents — a different flow, not the same one
  with a better field.

Both are in `README.md` § Known gaps with what closing each would need.

### 23 optional filters still take a raw identifier — your decision, not an oversight

Across 14 screens, mostly the dashboards. They are **optional**: the screen works without them, you
simply cannot narrow it without a uuid. Phase 2 fixed the 9 **required** ones — the fields that made a
screen unusable — and left these by your own decision.

The sources they need now all exist, so each is a small mechanical change rather than design work.
Re-measure rather than quoting the number:

```bash
python scripts/measurements/typed-identifier-inputs.py
```

### Sanctions screening is still name-only, against no real list

Unchanged by Phase 2. A customer is screened on their **name alone** — no identity number is passed to
the screening at all, and for a company there is no field for one. The watchlist holds test data, not a
real sanctions list.

**No screen claims otherwise**, and that was checked as its own question: `/screening-matches` carries
an alert saying the opposite, driven by a real measurement of whether a usable list is loaded. Its
intro paragraph is unconditional and contradicts that alert, which wants fixing and is recorded.

Phase 4 is written and **not opened.**

---

# ONE MEASUREMENT, SINCE IT CHANGES WHAT COMES NEXT

**Of the 23 remaining optional identifier filters, how many sit on a sanctions or screening screen?**

## Zero.

```bash
python scripts/measurements/screening-screen-identifiers.py
```

Five screening screens examined one by one — `/screening-matches`, `/screening-health`,
`/watchlist-sync`, `/transaction-monitoring`, `/customers/kyc-queue`. Between them they carry **no typed
identifier fields at all**. The one identifier field on any of them, `customerId` on
`/transaction-monitoring`, is already a picker.

Asked this way round on purpose: the screening screens are named **first**, then each is examined. The
cheaper version — checking whether they appear in the list of screens that *have* a typed identifier —
reads an absence, and "there is none" is only ever as strong as the search that produced it. The first
version of that named list was wrong in both directions: it named a route that does not exist
(`kyc-queue`, which is really `customers/kyc-queue`) and missed `/screening-health` entirely. A missing
file contributes a silent zero and reads exactly like a clean result.

**What this settles:** the stated blocker — *the screening screen carries required identifier fields* —
is gone. There were never optional ones there either.

**What it does not settle:** whether Phase 4 is unblocked. It removes one blocker and says nothing about
the others: no real watchlist data, name-only matching, no PEP provider, and no identifier passed to
screening for a company. Those are separate and still open.
