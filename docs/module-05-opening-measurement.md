# Module 5 — opening measurement (insurers, their agreements, their forms)

**Measured 2026-12-23 on `origin/module-3/message-77` at `ae7ed2ff`. Nothing was built.**
This file and `docs/questions-for-owner-module-05.md` are the only two files on the branch.

Every "missing" below is dated 2026-12-23 and carries the search that produced it, because an
absence claim is the one kind of sentence that goes stale in silence.

---

## 0. The machine

| Step | Result |
|---|---|
| Base | `origin/module-3/message-77` = `ae7ed2ff`. The local branch was one commit ahead (`5721aa60`, `scripts/live-e2e.sh` only, not pushed); it is not in this base, so the PR shows two files. |
| Checkout | A separate git worktree, so the first engineer's checkout and its uncommitted `docs/owner-steps-after-77.md` were never touched. |
| `ibms-brain` submodule | Cloned, at `4cc9f844` (`module-1/decisions-128-129`). |
| Node | **22.24.0** on this machine; `.nvmrc` asks for 22.23.5. Same major, one minor ahead. Nothing failed because of it. |
| PostgreSQL | **18.6** (`postgres:18-alpine`), the `db-test` service from `docker-compose.yml`, already running. |
| `npm ci` | exit 0. |
| `bash scripts/from-empty.sh` | **First run: SKIPPED** ("no reachable database server") — it ran seconds after `npm ci` and the script treats any failed probe as a skip, which is its documented laptop behaviour and is not a pass. **Second run: 212 migrations applied / 212 on disk, the seed, 28 assertions, all green.** The probe answered when run by hand between the two; I did not find why the first probe failed. |
| Typechecks | `npm run typecheck` (turbo, both at once) exited **127** with no `error TS` line in its log — the host-memory signature this repository already records. Run one at a time: **api exit 0, web exit 0.** |
| Secrets | `.env` not read. No database or credential was created by me; `from-empty.sh` uses the address written in the script itself and drops its own throwaway database. |

---

## 1. Section 4 of the module paper, item by item

Paths are from the repository root. `schema` = `packages/db/prisma/schema.prisma`.

| § | Item | State | Evidence |
|---|---|---|---|
| 4.1 | The insurer is an organisation | **Built** | `enum OrganizationType` has `INSURANCE_COMPANY` (`schema:724-739`). Created by `apps/api/src/modules/provider/insurance-company-registration.service.ts:176`. Screen `/provider-register-insurer`. |
| 4.1 | It has a manager | **Built** | `POST provider/insurance-companies/:companyId/administrator` (`provider.controller.ts:158`); role `INSURANCE_COMPANY_ADMINISTRATOR` with eight codes (`insurance-company-administrator-grants.ts:72-90`). |
| 4.1 | It has users and roles | **Half built** | The administrator's eight codes include `user.manage` and the four `role.*`, and sign-in is the ordinary `POST auth/login`. But the only screen written for a company is `GET company/registry-record` (`company-record.controller.ts:36`). Whether the users and roles screens work when the signed-in organisation is a company was **not walked** — it needs a running stack and is the first thing to walk when building starts. |
| 4.1 | An office's record points at the company | **Built** | `Insurer.insuranceCompanyId` (`schema:7861-7862`), written by `insurer-company-link.service.ts:81`; routes at `insurer.controller.ts:66` and `:93`. |
| 4.1 | A data-processing agreement per insurer | **Missing** | `DataProcessingAgreement` hangs off `Vendor` only (`schema:6414-6440`, `vendorId` required). `Vendor.vendorType` is a free string whose comment lists `insurer` (`schema:6396`), and nothing links a `Vendor` row to an `Insurer` row. Search: `insurer` inside `model Vendor` and `model DataProcessingAgreement`. |
| 4.2 | Quote response time per insurer | **Half built, and the half that runs is one number** | A home exists and is dormant: `InsurerSlaAgreement.slaType` includes `quote_response` with `targetDays` (`schema:8038-8051`) — no writer, no route, no screen, no unique key (2026-12-23); its one reader feeds a performance score (`insurer-performance.repository.ts:51`). What actually drives the follow-up alert is `RFQ.followUpThresholdDays Int @default(9)` (`schema:3015`), read at `rfq.service.ts:1637-1645`. |
| 4.2 | Counted on the insurer's own working week | **Built** | `Insurer.restDays` (`schema:7808`), `InsurerMaster.restDays` (`:6833`), resolved by `working-calendar.service.ts:78-126` and used by the RFQ follow-up above. On the web the record shows the days (`insurers/[id]/page.tsx:485-490`) and I found no control that edits them, although the API accepts the field (`insurer.service.ts:663`). |
| 4.2 | Remittance period per insurer | **Missing** | No column. Search: `(Days\|Period\|Limit\|Cycle)` over the schema; `remittance` in `components/insurer` and `app/(app)/insurers` returns nothing. |
| 4.2 | Credit ceiling per insurer | **Half built** | `Insurer.creditTermsDays Int?` (`schema:7952`), editable in `InsurerEditPanel.tsx:365-370`. It is a number of days and is the company's terms to the office. No amount, and not v5's `max_credit_days` (the client's credit maximum). |
| 4.2 | Commission payment period | **Missing** | `CommissionAgreement` holds rate, VAT rate and two dates and nothing else (`schema:4373-4435`). |
| 4.2 | No temporary deadline arithmetic before module 2 | **Holds today** | `SlaPolicy` has no insurer column (`schema:8433-8528`); `sla-timer.service.ts:306` and `:390` pass `null` as the counterparty. Nothing computes a remittance or commission deadline per insurer. |
| 4.3 | One form per insurer per line of insurance | **Built, with a different rule from the paper's** | `OfficeInsurerFormTemplate` and its fields (`schema:6967-7052`), routes `insurers/:insurerId/form-templates` (`office-insurer-form.controller.ts:45-76`), the third tab of `/insurers/[id]` (`components/insurer/InsurerFormTemplatesPane.tsx`). A second form for the same line is **accepted as version 2 and the first is kept** (`@@unique([insurerId, insuranceLineId, version])`, `schema:7010`; `apps/api/test/office-insurer-forms.e2e-spec.ts:307`). |
| 4.3 | The provider's shared form per company | **Half built** | `InsurerFormTemplate` (`schema:6862-6914`), four routes (`insurer-master.controller.ts:72-93`), no web screen (2026-12-23). |
| 4.3 | Filling the form | **Missing, and assigned elsewhere** | Nothing in `apps/api/src/modules/rfq` mentions a form template. Decision 204 ruling 2 gives filling to module 6. |
| 4.3 | The field-by-field report against the 117 rows of v5 | **Exists, and is two months old** | `docs/field-report-v5.md`, last committed 2026-10-19: 76 held, 24 held under another name, 16 absent, 1 correctly absent. Its agreement table (7 of 16 absent) still matches `CommissionAgreement` as measured today. It must be re-run before it is quoted: the rating agency, the rest days and the forms tab all landed after it. |
| 4.4 | Professional indemnity recorded with no minimum | **Built** | `ProfessionalIndemnityPolicy` (`schema:5112-5138`); `create-pi-policy.dto.ts:18-26` checks the amount's format only. Screen: the «pi» tab of `/operational-pi-risk`. |
| 4.4 | Total cover · deductible · local issuing company | **Two of three** | `coverageLimit` and `insurerName` exist. **The deductible has no column.** |
| 4.4 | A test that proves no minimum is imposed | **Missing** | No test in the PI specs asserts the absence. |
| 4.5 | Directory search by line of insurance | **Built and tested** | `GET /insurer-directory?lineCode=` (`insurer-directory.dto.ts:47-55`, `insurer-directory.repository.ts:142-158`); control at `insurer-directory/page.tsx:246-261`; `apps/api/test/insurer-directory.e2e-spec.ts:641-685`; `apps/web/e2e/insurer-directory.spec.ts:141`. The office's own list `/insurers` filters by name and status only (`insurer-crud.dto.ts:401-425`). |
| new 1 | Word form generator (3 Nov) | **Missing** | No docx library in the repository (search: `docx\|mail-?merge\|docxtemplater\|pizzip`). `DocumentTemplate` stores text and renders PDF. A form has `sourceDocumentRef` as text and no file upload. |
| new 2 | Commission settlement cycle on the agreement | **Missing** | Search: `settlementCycle\|paymentPeriod`. |
| new 3 | Linking as a contract request with a status | **Missing** | The link today is immediate (`insurer.controller.ts:66`). The paper builds it with module 19, which is closed by a legal opinion. |
| §3 | Product reference number | **Missing, and stays so** | No column (`InsurerProduct`, `schema:8012-8033`, has a line and a name; no reader or writer anywhere). The instrument is a draft (`docs/legal/draft-products-and-contract-forms-2026.md`), and the paper marks the field reserved by management. |
| rec. | Decision 137 §8: where a company's own agreed number lives | **Measured: nowhere yet** | The office's general numbers are `SlaPolicy` rows. There is no agreement record to hold a company's exception — see section 2, point 1. |
| rec. | Decision 200 ruling 2: the company's rest days | **Built** | See 4.2. |

---

## 2. What the paper says that the code contradicts

1. **«Three agreement entities exist» — none of the three is the broker–insurer agreement.**
   `CommissionAgreement` is a rate table: no reference, no status, no signed file, no terms.
   `DataProcessingAgreement` belongs to a vendor and cannot name an insurer.
   `InsurerSlaAgreement` has never been written by anything. The paper's first task was to
   measure whether a fourth is needed. **It is**, and `docs/field-report-v5.md` §3 reached the
   same conclusion in October: seven of v5's sixteen agreement fields have no column.
2. **«Per-insurer response and remittance periods: from zero» — not quite, and not harmless.**
   A dormant per-insurer table exists, the company's working week is built, and the number
   that actually runs is a default of nine written in the schema and copied onto each request
   for quotes. That is one number for every company, which is the paper's own prohibition 2.
3. **«No `FormTemplate`, nothing stored» (the paper's message-74 section) — wrong when
   written.** The paper's own generated section already says so. Forms are stored, versioned
   and on screen.
4. **Quality criterion 3 asks for a test that a second form for the same line is refused. The
   code accepts it as a new version and a test asserts that.** Both cannot stand. Question 2
   in the owner's file.
5. **«The professional-indemnity field exists» — true of two of the three things the paper
   lists.** The deductible is missing.
6. **Quality criterion 1 treats the v5 report as the first delivery.** It was delivered on
   2026-10-19. What is owed is a re-run, not a first report.
7. **Section 4.2 says build the fields now; `docs/field-report-v5.md` §6 says three of the
   four absences are money and wait behind the freeze until module 7.** I read these together
   as: the agreement's terms are stored and shown now, and nothing computes from them. No
   invoice, receipt, remittance or commission code is touched.

---

## 3. What the module will need

### Migrations

| # | Change | Why |
|---|---|---|
| 1 | A new office-scoped table for **the agreement with one insurer**: reference, start and end dates, signed file, who collects, remittance days and their basis, the client's credit maximum, quote response days, commission payment days, settlement cycle. Changes add a row with a start date and close the old one (decision 137 ruling 5). Same-office foreign key through `Insurer @@unique([id, organizationId])` (`schema:8000`). | The fourth record. Also decision 137 §8's home for a company's own number. |
| 2 | `ProfessionalIndemnityPolicy.deductible`, nullable `Decimal(18,3)`, no check constraint. | Section 4.4. |
| 3 | A nullable link from `DataProcessingAgreement` (or from `Vendor`) to `Insurer`. | Section 4.1. The existing maker-checker and DPO approval are reused, not rebuilt. |
| 4 | `Insurer.updatedAt` and `Insurer.updatedByUserId`. | The office's record has no update trail (`field-report-v5.md` §2). |
| 5 | `InsurerSlaAgreement`: either becomes the reader of migration 1's rows for the performance score, or is dropped. Not a second home. | Prohibition 5 applied to durations. |

No migration for the product reference number, and none for the contract request.

`RFQ.followUpThresholdDays` is module 6's column. Module 5 supplies the per-insurer number;
replacing the default of nine at the point where a request is created is done with module 6
and told to module 2's owner first, because `SlaPolicy` is theirs.

### Permissions

| Code | Status |
|---|---|
| A read code and a manage code for the insurer agreement | **New.** Minted, shown in the role matrix, **granted to no role in any real office** (decision 131). The template default is question 6. |
| `insurer.read`, `insurer.update`, `insurer.office-form.map`, `pi-policy.manage`, `vendor.update`, `dpa.approve` | Existing; reused as they are. |

No existing grant changes. Catalogue: `packages/db/prisma/seed-data/permissions.ts`.

### Screens

| Screen in the paper | Today | Needed |
|---|---|---|
| 1 · Insurer directory | `/insurer-directory`, built with the line filter | Nothing. |
| 2 · The company's file | Office side: `/insurers/[id]`, three tabs. Company side: one read-only record. | Walk the users and roles screens signed in as a company; add the rest-days control and the three broker-relations fields that are in the schema (`schema:7949-7951`) and on no screen (2026-12-23). |
| 3 · Per-office settings for a company | Missing | A fourth tab on `/insurers/[id]`: the agreement's terms and durations, with its history. |
| 4 · Form mapping | The forms tab | Only what question 2 decides. |
| 5 · The company's agreements | Missing | On the same fourth tab: the agreement, the commission rates read from `/commission`, and the data-processing agreement. |
| — | `/operational-pi-risk`, «pi» tab | One field: the deductible. |

---

## 4. Files module 3 is also likely to touch

Module 3 is customers and import; the business files do not overlap. The shared ones do:

| File | Why both touch it |
|---|---|
| `packages/db/prisma/schema.prisma` and `packages/db/prisma/migrations/` | Migration names are a monotonic sequence, not dates. Two branches each adding «the next one» collide on order. Agree the numbers before either writes one. |
| `packages/db/prisma/seed-data/permissions.ts` and the regenerated permission fixture | Any new code moves the same counts. |
| `scripts/from-empty.sh` | Its pins (permission count, grant count, reference lists) move with either module. |
| `apps/web/lib/i18n/translations/*.ts`, chiefly `errors.ts` | Every new refusal sentence. |
| `docs/arabic-written-by-engineer.md` | Every sentence either engineer writes is registered there. |
| `apps/web/components/app/destinations.ts` | Navigation entries. |
| `apps/api/src/common/picker-search.config.ts` | Customer and insurer pickers are declared side by side. |
| `apps/web/components/ui/*` (`Form`, `Field`, `SidePanel`, `RecordPage`, `EntitySearch`) | Shared primitives; a change for one module's screen changes the other's. |
| `apps/api/scripts/` demo seeders | The third population a sweep does not open (message 77). |
| `CLAUDE.md` «What's New», `README.md`, `docs/whats-new-history.md` | One capped table, two writers. |
| Ratchet budgets (`check:inline-styles`, `check:raw-controls`, `check:absence`, the module B census) | Each is one number in one file. |

---

## 5. Build order — three parts

| Part | Contents | Done when |
|---|---|---|
| **1 · The agreement and its durations** | Migrations 1, 4, 5; the two new codes; the fourth tab; the rest-days control and the broker-relations fields; the walk of the company's users and roles screens. | Three insurers registered with three different sets of durations, and a test that reads each one's own (quality criterion 2). Nothing computes a deadline from them. |
| **2 · The three small closures** | Migration 2 and the deductible field with a test that asserts no minimum is imposed (criterion 4); migration 3 and the data-processing agreement on the insurer's file; the form rule from question 2 with its test (criterion 3); the v5 report re-run (criterion 1). | Criteria 1, 3, 4 and 5 each have a named test or a dated report. |
| **3 · Wiring, with module 6** | The per-insurer response time replaces the default of nine where a request for quotes is created. | Told to module 2's owner before it starts. |

Not in any part, each with its reason: the Word form generator (~~needs file upload, which waits
on the hosting decision~~ — **corrected 24 December 2026: decision 215 says it does not wait on
hosting, and the upload-read-review half is built; filling and writing back is module 6**); the contract request with a status (built with module 19, which is
closed); the product reference number (the instrument is a draft and the field is reserved).
