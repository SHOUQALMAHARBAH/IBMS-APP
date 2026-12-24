# Module 6 — what existed before the first line (measured 2026-12-24, at `cf9edab9`)

Read from the code, not from memory. No test or query was run for this table.

| # | Item | Exists | Missing |
|---|---|---|---|
| 1 | Consent | `ConsentRecord` with purpose `SHARING_WITH_INSURER`, office text versions, channel (`IN_PERSON` · `PHONE` · `SIGNED_FORM`), capture widget; `/consent-records` under `consent.manage` | An insurer on the consent; channel in the view; anything in the api that READS a consent before a send |
| 2 | Request for quotes | `RFQ` + `RFQInsurer`, create, add insurers, a hand-pressed mark-sent (`READY_TO_SEND → SENT`), nightly follow-up sweep, the art. 15/د exemptions and declaration | A package to download, a per-insurer response time, a consent check, a suspension warning, a request number |
| 3 | Data-transfer log | One-off `DataSharingApproval`; `CrossBorderTransferRecord` | A row per send (recipient, purpose, consent, categories), its route, screen and code |
| 4 | Insurer agreement | `quoteResponseDays`, `suspended`, `suspensionNote`; `GET /insurer-agreements/suspended` (ids only, agreement codes only) | Any use of either in a request for quotes |
| 5 | Insurer forms | Versioned `OfficeInsurerFormTemplate` + fields, the Word reader, the original file stored | Field positions, an answers model, refusal of active field codes and embedded objects, a cap on proposed fields |
| 6 | Quotation | Versioned append-only chain (DELETE refused by trigger); premium, deductible, `limits` JSON, exclusions, conditions | Validity, sums insured, named perils, extensions; `limits` is accepted by the api and not capturable on screen |
| 7 | Comparison | `ComparisonMatrix` + rows, PDF in AR/EN, ordered by insurer id | Validity and coverage columns. ⚠️ It PRINTS a commission column when `showCommissionOnCustomerPaper` |
| 8 | Request number | Nothing — no sequence scheme anywhere in this codebase | All |
| 9 | After the choice | One `ClientDecision` per opportunity (ACCEPT · REJECT · four REQUEST_*) | The formal application, the 14-working-day deemed acceptance, the two letters |
| 10 | Cover note | `CoverNote` — five columns, `policyId` required and unique; referenced by NOTHING outside the schema | Service, route, code, screen, alert, file, hour and minute, a link to the quotation |
| 11 | Office mailbox | `OutboundEmailService`, provider registry, `NOT_CONFIGURED` outcome that never throws | Attachments, a request template |
| 12 | Durations | `rfq_quote_response` (9 working days, office row), working-day helpers per counterparty | An office quotation-validity number. ⚠️ `/rfqs/new` holds `useState('9')` and always sends it, so the office row was never read from the web |
| 13 | Legal values | `MIN_INSURERS_PER_REQUEST` = 3 and the 2000 JOD ceiling, both art. 15/د | A figure for the 14 working days |
| 14 | Insurer file · capital | Licence term stored at registration (`InsuranceCompanyLicenseTerm.expiresAt`); ONE `Organization.paidUpCapital`, written at registration and edited nowhere | Product reference number; capital per type; a way to edit capital |
| 15 | Permissions | 244 codes, demo-only grant pattern | Module 6's codes |
| 16 | Refusals | Six-step pattern, register at §٥٥ | Module 6's sentences |
| 17 | Live e2e | Sign-in helpers, eleven demo actors in two offices | Any live act on a request for quotes |

## Three things that are easy to miss

- **The article shown is 15/د and that is the right one for this window.** `MIN_INSURERS_PER_REQUEST` and the five exemptions are art. 15/د; «أقل من ثلاث شركات خلال العام» is art. 15/م and appears in NO api or web code — only in the module paper and the legal source. The window's `articleText` is the adviser's sentence about 15/د, not the instrument's verbatim text.
- **`createRfq` is not one transaction** — the request row, the 15/د record and each company's row are separate writes.
- **The retention rule reaches a quotation only after a client REJECT**; an unanswered quotation is never touched, and the database refuses DELETE.
