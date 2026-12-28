# Module 4 — mandates and the customer's own page: what the coordinator walks (2026-12-27)

**Built 2026-12-27** under «قرارات ٩ تشرين الأول» numbers 39 to 42 and 44 and owner decisions 126,
154, 189, 218, 226 and 234. Every row below is `open` or `ready for the walk` (decision 206);
nothing closes in this repository.

## Who signs in — 2026-12-27

Demo office A, on a database built by `scripts/walk-and-live.sh` (from-empty + seed + top-up).

| who | what this module gives him |
|---|---|
| `demo.sales` | asks for a mandate from the customer's file, sends its link again, cancels it, stores a signed paper, records a withdrawal, writes the reason for work without one |
| `demo.claims` | the same, ⚠️ from `/mandates` and not from the customer's file, which this role may not open: «+ طلب تفويض» asks whose mandate and opens it. He is asked for the reason when a claim is sent |
| `demo.placement` | reads mandates, from `/mandates` the same way; is asked for the reason on a request for quotes and a quotation |
| `demo.compliance` | reads mandates, records a withdrawal, writes the two mandate texts, tells customers of a changed privacy notice |
| `demo.dpo` | tells customers of a changed privacy notice |
| `demo.manager` | reads mandates |
| `demo.finance` | holds none of the five codes: no tab, no list, no text; the api refuses each |
| **the customer** | signs in to nothing: opens `/customer-page` from the link shown after a request, and types the last four characters of his national number, passport or registration number |

⚠️ **The office's mailbox is not connected on a walk machine**, so no message leaves. After a
request the screen shows «للتجربة على هذا الجهاز فقط: افتح صفحة العميل»: that link is the
customer's. It appears only under the existing development switch and never in production.

## What existed before this module — measured 2026-12-27 on `main` = `4c98d6da`

| # | item | what was there | what was missing |
|---|---|---|---|
| 1 | a mandate | no table, no route, no screen | everything |
| 2 | an office's own text in versions | the consent text (decision 189) | a mandate text |
| 3–5 | withdrawal and work without a mandate | nothing; modules 6 and 10 each named the missing warning in its paper | everything |
| 6–10 | a page for somebody outside the office | none: every page was behind the sign-in | everything |
| 11 | e-mail | `OutboundEmailService`, from the office's own mailbox, no shared sender | the three messages |
| 12 | showing a link while there is no mailbox | the development switch of the password reset | its use here |
| 13 | storing a file | the certificate store | a mandate's paper in it |
| 14 | SMS | none | a channel, switched off |
| 15 | telling customers of a changed privacy notice | notices in versions, and nobody told | the list, the act, the row per customer |

## The completion table (decision 226) — 2026-12-27

Clicks are counted from the home page. The live acts are in
`apps/web/e2e/live/module-4-mandates.live.spec.ts`; none of them intercepts a request.

| # | what | api route | screen | clicks | permission | live act | state |
|---|---|---|---|---|---|---|---|
| 1 | a mandate: general or for one request, its lines, text version, dates, how it was confirmed; a change is a new row | `POST /mandates` · `GET /mandates/customers/:customerId` · `POST /mandates/:id/cancellation` | the customer's file › «التفويض» | 4 | `mandate.request` · `mandate.read` | «items 1 · 6 · 7 · 8 · 9 · 10 · 12 · 14» | ready for the walk |
| 2 | the text, edited by the office in versions | `GET /mandate-text` · `POST /mandate-text/versions` | `/consent-text` › «نصّ التفويض» | 2 | `mandate-text.publish` | «item 2» | ready for the walk |
| 3 | withdrawal, by the customer or recorded by an employee | `POST /customer-page/withdrawal` · `POST /mandates/:id/withdrawal` | the customer's page · the file › «سجّل سحب التفويض» | 4 | none for the customer · `mandate.withdraw` | «items 3 · 5» | ready for the walk |
| 4 | the claims-collection mandate is a signed document | `POST /mandates/signed-papers` | the file › «ارفع تفويض تحصيل مطالبات» | 4 | `mandate.request` | «items 4 · 13» | ready for the walk |
| 5 | work without a valid mandate: a recorded warning with its reason | `GET /mandates/standing` · `POST /mandates/warnings/:id/reason`, and inside the six acts | the request for quotes, the quotation, the policy, the endorsement, sending a claim and the company's decision; the file › «أعمال بلا تفويض» | 3 | each act's own; `mandate.request` to write a reason later | «items 3 · 5» | ready for the walk |
| 6 | the link: to the registered e-mail, once, seven days by default | `POST /mandates` · `POST /mandates/:id/link`; the days in the durations table | the file; `/sla-policies` | 4 | `mandate.request` · `sla.policy.update` | «items 1 · 6 …» | ready for the walk |
| 7 | the office's name and nothing else before the four characters; five wrong ones close it and the office is told | `POST /customer-page/open` · `POST /customer-page/view` | `/customer-page`; the bell and the day home | — | none: the link is what opens it | «item 7» | ready for the walk |
| 8 | the text as it is stored, the lines, «أوافق» and «لا أوافق»; an employee never confirms | `POST /customer-page/answer` | `/customer-page` | — | none; an `Authorization` header is refused by name | «items 1 · 6 …» | ready for the walk |
| 9 | the office is read from the token alone | the four routes above | — | — | — | `module-4-mandates.e2e-spec.ts` › «answers in its own office and leaves the other untouched» | ready for the walk |
| 10 | Arabic, on a phone, in the office's name | — | `/customer-page` at 390 | — | — | «items 1 · 6 …» (the customer's half is walked at 390) | ready for the walk |
| 11 | e-mail from the office's own mailbox, no shared sender | `OutboundEmailService` | — | — | — | the api file above and `mandate-link.service.spec.ts`. ⚠️ No real message left: no mailbox is connected here | ready for the walk |
| 12 | no mailbox: the request says so, and the link is shown in development only | `POST /mandates` | the file | 4 | `mandate.request` | «items 1 · 6 …»; production: `mandate-link.service.spec.ts` | ready for the walk |
| 13 | the signed paper while there is no mailbox, marked «ورقي» | `POST /mandates/signed-papers` · `GET /mandates/:id/signed-paper` | the file › «ارفع تفويضاً ورقياً» | 4 | `mandate.request` · `mandate.read` | «items 4 · 13» | ready for the walk |
| 14 | SMS is a channel and is off | — (no provider) | the file: «الرسائل النصية غير مفعّلة.» | 3 | — | «items 1 · 6 …» | ready for the walk |
| 15 | the customers not yet told of a changed privacy notice | `GET /privacy-notice-deliveries` · `GET …/:noticeId/customers` · `POST …/:noticeId/send` | `/privacy-notices` › «إبلاغ العملاء» | 3 | `privacy-notice.notify` | «item 15». ⚠️ The act proves the list and the refusal without a mailbox; the sending itself is proved by the api file above | ready for the walk |
| — | the list of mandates waiting or ending | `GET /mandates` | `/mandates` | 2 | `mandate.read` | «the list of mandates» | ready for the walk |
| — | 🔴 a claims employee holds the code to ask and may not open the customer's file, so he had no screen to ask from; the same tab stands on its own now | `GET /mandates/customers/:customerId` | `/mandates` › «+ طلب تفويض» › `/mandates?customer=` | 3 | `mandate.request` · `mandate.read` · `customer.read` | «a claims employee may not open the customer’s file …» | ready for the walk |
| — | without its codes nothing is offered | all of the above | — | — | — | «without its codes …» | ready for the walk |

### Left from module 3 — 2026-12-27

The live acts are in `apps/web/e2e/live/module-4-left-from-module-3.live.spec.ts`.

| # | what | where it is proved | state |
|---|---|---|---|
| 1 | two pages opened at once stay signed in; a replayed old token still ends the session | live «item 1»; `apps/api/test/auth.e2e-spec.ts` for both halves | ready for the walk |
| 2 | dates and phone numbers inside an Arabic sentence read in their own order | live `module-3-import` measures where each character of the date is drawn; live «items 2 · 9» for the phone box; `apps/web/lib/i18n/bidi.test.ts` | ready for the walk |
| 3 | Jordan first, the rest in Arabic order, the list closed until pressed | live «items 3 · 4 · 5 · 7» | ready for the walk |
| 4 | every required box starred on the two registration screens | live «items 3 · 4 · 5 · 7» | ready for the walk |
| 5 | «+ تهيئة عميل جديد» is the main button | live «items 3 · 4 · 5 · 7» | ready for the walk |
| 6 | a second customer with the same national number is refused on the screen, in the import and in a correction | live «item 6»; `apps/api/test/module-4-leftovers.e2e-spec.ts` for the import and the correction | ready for the walk |
| 7 | ten digits, on the screen too | live «items 3 · 4 · 5 · 7» | ready for the walk |
| 8 | more than one kind of disability | live `module-3-disability` | ready for the walk |
| 9 | the data-subject request is chosen from a list | live «items 2 · 9» | ready for the walk |
| 10 | CI on `main` after the merge of #128 (`4c98d6da`) | read: every check succeeded | ready for the walk |
| 11 | «decision 229» always runs | live `module-10-claims-items`; the seed and the top-up leave two late claims, and the skip is an assertion now | ready for the walk |

### Every drop-down is one closed box with its search in it — the owner's own request, 2026-12-27

`docs/owner-request-one-shape-for-every-list.md`. The live act `drop-downs` opens every list on
every screen at 1440 and 390: ready for the walk.

## Routes and buttons (decision 226 item 2) — 2026-12-27

**Every route this module adds has a screen, and every button a route.** The four routes of
`/customer-page` are reached by the customer's page alone, and refuse a signed-in employee.

## What was NOT built, and why — 2026-12-27

| what | why |
|---|---|
| a real SMS message | the brief: no provider, no cost, switched off |
| each office choosing its own channel («قرارات ٩ تشرين الأول» رقم ٤٤) | one channel works today, so there is nothing to choose between; asked |
| marking a customer with no e-mail as told by hand | the brief names one send action; asked |
| a warning on a price that arrives through the insurer's portal | the company enters it, not an employee; asked |

⚠️ **Known and left:** two people pressing the send act in the same second write ONE row for a
customer and may e-mail him twice.

⚠️ **Known and left:** while the api's first start is still filling the national numbers' fingerprints
of an office's old customers (seconds), a new customer may be given a number an old one already holds;
the old record is then marked as sharing it, as for the pairs that existed before.

## What an independent review found before the merge — 2026-12-27

Each is repaired and tested in `apps/api/test/module-4-mandates.e2e-spec.ts` or
`module-4-leftovers.e2e-spec.ts`.

| what | now |
|---|---|
| 🔴 every message to a customer wrote his e-mail address in clear into the audit trail, which nobody can correct or erase | the row names the customer's record and not the address |
| a customer who gave two mandates and took one back read «سُحب تفويضك» while the other stood | the page says which lines the other still covers |
| one national number that could not be read stopped the fingerprints of the rest of the office | it is counted and passed over |
| the reason written while correcting a company's decision was dropped without a word | it is kept when none was written; when one was, it is not asked again |
| a registration number under four characters was sent a link nobody could open | refused before sending, with its reason |
| a fault of the system spent one of the customer's five attempts | given back |
| the database would have accepted «أوافق» after «لا أوافق» | refused by the database too |

## The full live walk — run once, 2026-12-28

On a walk database built from nothing: **269 acts · 260 passed · 2 failed · 7 did not run · 0 flaky.**

Both failures were acts that had not followed this module, and neither was a fault of a screen:

- `module-13-broker-relations` › item 1 pressed an insurance line before opening its drop-down, which
  is closed since the owner's request. The other seven acts of that file run in order after it, and
  they are the seven that did not run.
- `new-office-default-durations` › a new office expected twenty-one durations. This module adds the
  twenty-second: how long a mandate link stays open.

Both files were repaired and run again, with `module-4-mandates` because the review's repairs came
after the walk had started: **19 of 19**.

⚠️ The other acts ran on the code before the review's repairs. Those repairs are proved by the api
tests and by `e2e/module-4-screens.spec.ts`.

## The pictures — 2026-12-28

Forty-eight, each screen at 1440 and at 390, demo data only, in `docs/screens/module-04/`: 01 to 03, 08, 10,
12 and 15 the customer's file · 04 to 07 and 09 the customer's own page · 11 a request for quotes without
a mandate · 13 the text · 14 the collection paper · 16, 17, 19 and 20 the list of mandates · 18 the notice's
customers · 21 to 24 the drop-downs.

**QUESTIONS, EACH WITH THE DEFAULT BUILT:** `docs/questions-for-owner-module-04.md`.
