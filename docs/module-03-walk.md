# Module 3 — the customer file and the import: what the coordinator walks (2026-12-27)

**Built 2026-12-27** under owner decisions 208, 211, 213, 214, 215 and 232. Every row below is
`open` or `ready for the walk` (decision 206); nothing closes in this repository.

⛔ **The policies sheet of the import creates nothing.** It is read, counted and checked, and the
report says so. Creating the policies waits for module 7.

## Who signs in — 2026-12-27

The demo office, on a database built by `scripts/walk-and-live.sh` (from-empty + seed + top-up).

| who | what this module gives him |
|---|---|
| `demo.sales` (sales officer) | registers and completes a customer's file, asks the needs questions, corrects an asset, answers the disability question, corrects refused rows, sends «اعرف عميلك» to compliance |
| `demo.officeAdmin` (office administrator) | brings in the Excel file and reads its report; corrects no row |
| `demo.compliance` (compliance officer) | the KYC queue, screening matches, extensions of retention |
| `demo.dpo` (data protection officer) | legal holds, consents |
| `demo.manager` (branch manager) | reads customers of the whole office; the responsible-employee filter is his |
| `demo.claims` (claims officer) | records a consent by name; holds neither import code, so the import is not in his menu and its address refuses him by name |

## What existed before this module — measured 2026-12-27

| what the brief asks for | what the code held |
|---|---|
| the individual's eight needs questions | none: every customer was asked the company's thirteen |
| the new fields of the file | none of them; country existed on no customer |
| a passport number | none; `nationalId` was mandatory for every individual |
| the countries table | one row |
| nationality on an insured person | none, and he was not screened |
| disability and a medical report | no trace in the schema |
| the «23 filters» | they were never on the customer list (decision 232); five typed identifiers were left on two screens, and one half-closed on consent |
| the customer list's filters | the search and the responsible employee |
| an import | a CSV with a column-mapping step, fifteen columns, individuals and companies in one sheet; no correction on screen, no owners, no policies |
| editing an asset | the api route; no caller |

## The completion table (decision 226 item 1) — 2026-12-27

An empty cell means not done. Api tests are in `apps/api/test/`; live tests in
`apps/web/e2e/live/`. «File» is the customer's file, `/customers/[id]`.

| # | what was asked | state | API route | screen | the clicks from home | code | api test | live test |
|---|---|---|---|---|---|---|---|---|
| 0 | the individual's eight questions: choices, text, a date, questions shown only for a vehicle or a home | `ready for the walk` | `POST /needs-assessments` | `/needs-assessments/new` | menu → «تقييمات الاحتياجات» → new → the customer (3) | `needs-assessment.create` | `needs-assessment.e2e-spec.ts` | `individual-questionnaire.live.spec.ts` «the eight are asked, a missing one is named, and the answers come back» |
| 1 | the new fields of the file | `ready for the walk` | `PATCH /customers/:id/file-details` · `PATCH /customers/:id/ubos/:uboId` · `GET /customers/form-lists` | the wizard; File → «أكمل بيانات الملف» · «أكمل بيانات المالك» | menu → «العملاء» → a customer → the button (3) | `customer.update` · `ubo.record` | `module-3-customer-file.e2e-spec.ts` | `module-3-customer-file.live.spec.ts`, its first two acts |
| 2 | a passport for a non-Jordanian: customers and owners, read by duplicates and by screening | `ready for the walk` | `POST /customers` · `POST /customers/:id/ubos` | the wizard | menu → «العملاء» → «+ تهيئة عميل جديد» (2) | `customer.create` | same file, «refuses a second customer with the same passport…», «matches a listed passport under a completely different name» | same live file, first two acts |
| 3 | birth date and nationality at saving; KYC approval names the rest | `ready for the walk` | `POST /kyc-records/:id/approve` answers `KYC_FILE_INCOMPLETE` | File → the note «ملفه ناقص»; `/kyc-queue` | menu → «قائمة فحص اعرف عميلك» → approve (2) | `kyc.approve` | same file, «a company: approval names what is missing…» | same live file, «🔴 a non-Jordanian is registered with a passport, and KYC names what the file lacks until it is filled» |
| 4 | countries by Arabic name; an insured person has a nationality and is screened | `ready for the walk` | `GET`/`POST /customers/:id/insured-persons` | File → «الأشخاص المؤمَّن عليهم» | menu → «العملاء» → a customer → the tab → «+ شخص مؤمَّن عليه جديد» (4) | `customer.update` | same file, «an insured person needs a nationality, and joins the screening of the file» | same live file, «🔴 a company with a foreign owner is registered, and an insured person is added to it» |
| 5 | disability and its encrypted medical report | `ready for the walk` | `GET`/`PUT /customers/:id/disability` · `POST …/report-seen` · `POST`/`GET …/report` | File → «الإعاقة» | menu → «العملاء» → a customer → the tab (3) | `customer.disability.manage` | `module-3-disability.e2e-spec.ts`; `customer-disability.inventory.spec.ts` proves no price or score reads it | `module-3-disability.live.spec.ts` |
| 6a | no typed identifier: consent, holds, extensions, the audit log | `ready for the walk` | `GET /insured-persons/search` · `GET /leads/search` · `GET /legal-holds/choices` | `/consent` · `/retention-disposal` · `/audit-trail` | menu → the screen (1) | `consent.manage` · `legal-hold.manage` · `retention.extend` · `audit-log.read` | `module-3-pickers.e2e-spec.ts` | `module-3-find-by-name.live.spec.ts`, first act |
| 6b | five more filters on the customer list | `ready for the walk` | `GET /customers?…` | `/customers` | menu → «العملاء» (1) | `customer.read` | `module-3-customer-file.e2e-spec.ts` «type, nationality, country, KYC state and incomplete each narrow the rows, on every page» | `module-3-customer-file.live.spec.ts` «the five list filters narrow the list and are cleared together» |
| 6c | the module's paper corrected; «برنامج تأميني» out of every sentence | `ready for the walk` | — | every screen | — | — | — | `permission-names.test.ts` and `screen-copy.test.ts` (unit) refuse the old name |
| + | an asset on a risk survey is corrected | `ready for the walk` | `PATCH /risk-profiles/:id/assets/:assetId` | `/risk-profiles/[id]` | menu → «مسوحات المخاطر» → a survey → «عدّل» (3) | `risk-profile.update` | `risk-profile.e2e-spec.ts` | `module-3-find-by-name.live.spec.ts` «🔴 an asset on a risk survey is added, corrected and removed» |
| 7 | one Excel template from the system's own field list, and a guard | `ready for the walk` | `GET /imports/customers/template` | `/settings/customer-import` | menu → «استيراد العملاء» → «نزّل القالب» (2) | `customer.bulk-import` | `module-3-import.e2e-spec.ts` «is one Excel file…»; `import-template.guard.spec.ts` | `module-3-import.live.spec.ts` «🔴 forty rows with every kind of error…» |
| 8 | an incomplete row lands; no policy until it is complete; consent «لم يُسأل» | `ready for the walk` | `POST /imports/customers`; `POST /policies` answers `POLICY_IMPORTED_FILE_INCOMPLETE` | the report, «ملفها ناقص» | menu → «استيراد العملاء» → a file → the tab (3) | `customer.bulk-import` | «lands an incomplete row and says what it lacks»; `policy.e2e-spec.ts` | the same live act, and «🔴 a refused row is corrected on screen…» |
| 9 | the responsible employee by name or e-mail | `ready for the walk` | the same | the report, «بحاجة إلى موظف مسؤول» | the same (3) | the same | «lands a row whose employee is unknown, and says who it is with» | the same live act |
| 10 | both numbers, a reason per row in Arabic, a file of the refused rows | `ready for the walk` | `GET /imports/customers/batches/:id` · `…/rows` · `…/refused` | `/settings/customer-import/[id]` | menu → «استيراد العملاء» → a file (2) | `customer.bulk-import` or `customer-import.correct` | «always says both numbers…», «gives back the refused rows alone…» | the same live act, and «the refused file sent back closes the rows it holds, and nobody lands twice» |
| 11 | a refused row is corrected on screen under two codes; its holders are told | `ready for the walk` | `GET /imports/customers/rows/:rowId` · `POST …/correct` · `POST …/drop` | the report → «صحّح» | the bell → the file → «صحّح» (3) | `customer-import.correct` **and** `customer.create` or `customer.update` | «needs BOTH codes…», «makes one customer when two people correct one row at once» | «🔴 a refused row is corrected on screen: wrong again, then right, then it is a customer» |
| 12 | the file is read and not stored; no macro, formula or outside link; limits in Arabic | `ready for the walk` | `POST /imports/customers` | the upload panel | menu → «استيراد العملاء» → «استورد ملفاً» (2) | `customer.bulk-import` | «a file that is not the template, or no file, with nothing written»; `import-workbook.reader.spec.ts` | the same live act |
| ✚ | **found by timing it:** a long file outlasts the browser's wait, so the rows go in after the upload is answered and the report counts as they do | `ready for the walk` | `POST /imports/customers` answers at once; `GET …/batches/:id` carries `state` | the report | menu → «استيراد العملاء» → «استورد ملفاً» → the panel (3) | `customer.bulk-import` | «answers the upload before the rows are in…», «a fault in the middle keeps what was read…», «a server that went away is not «running» for ever» | «🔴 six hundred rows: the report counts while they go in, and leaving the screen stops nothing» |
| ✚ | **found while using it:** an imported customer's «اعرف عميلك» file could be sent by nobody | `ready for the walk` | `POST /kyc-records/:id/submit` | File → «أرسل الملف إلى الامتثال» | menu → «العملاء» → a customer → the button (3) | `kyc.capture`, and be the responsible employee | «has its «اعرف عميلك» file sent by the responsible employee, who then is its maker» | «🔴 a refused row is corrected on screen…» |

## Routes and buttons (decision 226 item 2) — 2026-12-27

| route | where it is called from |
|---|---|
| `GET /customers/form-lists` | every screen that asks for a country or a legal form |
| `PATCH /customers/:id/file-details` | File → «احفظ بيانات الملف» |
| `PATCH /customers/:id/ubos/:uboId` | File → «احفظ بيانات المالك» |
| `GET` · `POST /customers/:id/insured-persons` | the tab · «احفظ الشخص المؤمَّن عليه» |
| `GET` · `PUT /customers/:id/disability` | the tab · «سجّل الجواب» / «عدّل الجواب» |
| `POST /customers/:id/disability/report-seen` | «اطّلعت على التقرير» |
| `POST` · `GET /customers/:id/disability/report` | «ارفع التقرير الطبي» · «افتح التقرير» |
| `GET /insured-persons/search` · `GET /leads/search` | the search box on consent and on legal holds |
| `GET /legal-holds/choices` | the hold list on a retention extension |
| `GET /imports/customers/template` | «نزّل القالب», on the page and in the panel |
| `POST /imports/customers` | «استورد» |
| `GET /imports/customers/batches` · `/batches/:id` · `/batches/:id/rows` | the list · the report · its five tabs |
| `GET /imports/customers/batches/:id/refused` | «نزّل الصفوف المرفوضة» |
| `GET /imports/customers/rows/:rowId` · `POST …/correct` · `POST …/drop` | «صحّح» · the panel's save · «اتركه» |
| `PATCH /risk-profiles/:id/assets/:assetId` | «عدّل» beside an asset |
| `POST /kyc-records/:id/submit` | the wizard's last step, and «أرسل الملف إلى الامتثال» on the file |

**A route with no button:** none. **A button with no route:** none. `npm run check:unreachable-routes`
agrees. `GET /reference-data/countries` lost its last caller and was removed.

## The states of the screens (decision 226 item 4) — 2026-12-27

`apps/web/e2e/module-3-screens.spec.ts` and `customer-import.spec.ts` (made-up answers) hold: the
empty list and its next step for each reader, a failed load in words, a refusal inside the open panel
with nothing typed lost, a reader without the code, two hundred rows and a very long name at both
widths, and no serious accessibility fault at both widths. `four-state-screenshots.spec.ts` holds the
customer list's four states.
