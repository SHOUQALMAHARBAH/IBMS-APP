# Module 19, part 1 — what existed before the first line (measured 2026-12-24, at `4243b72e`)

Read from the code, not from memory. No test or query was run for this table.

| # | Item | Exists | Missing |
|---|---|---|---|
| 1 | The company as an organization | `Organization.type = INSURANCE_COMPANY`, registered by the platform operator (`POST /provider/insurance-companies`) with licence, lines and bank details; `/company-record` shows the company its own record | Anything the company DOES in the system |
| 2 | The company's people | The operator invites the first administrator; the administrator role is born with eight administration codes (`INSURANCE_COMPANY_ADMINISTRATOR_GRANTS`); `/settings/roles` and `/settings/users` open for it; `signInInsuranceCompanyAdminLive` walks the forced password change and the authenticator | A working role; any code that is a company's own |
| 3 | The role screen for a company | `GET /rbac/permissions` answered **the whole catalogue (249 codes)** to a company's administrator; only `PLATFORM` codes were refused at save | A catalogue scoped to the organization type. `PermissionScope` had two values, `OFFICE` and `PLATFORM` |
| 4 | The words a company reads | «مستخدمو المكتب وأدوارهم», «كل دور هنا يخصّ مكتبك وحده», «أقسام المكتب وفروعه» — recorded in module 5 as the owner's to decide | «شركتك» |
| 5 | The link from an office's insurer record to the company | `Insurer.insuranceCompanyId` + `InsurerCompanyLinkService`; `insurerIdentity()` reads the registered company's name first | Any use of the link by a request for quotes |
| 6 | Tenancy | Every tenant table carries ONE `organizationId`; `tenantScopeExtension` filters by it and row-level security enforces it; `OrgContextService.runAs` | A row two organizations may read. No table carried two organization columns |
| 7 | The send | `POST /rfq-insurers/:id/mark-sent` — consent per company, one `DataTransferRecord` in the same transaction, a deferred trigger refusing a send with no row; `GET …/package` downloads the Word file | A channel other than the download; the package checked no consent and wrote no audit row (Part 0 item 1); the row always named the same four categories (item 2) |
| 8 | States at the company | `RFQInsurer.status`, set by the OFFICE's employee from a pick-list (`VIEWED` · `QUOTED` · `DECLINED` · `NO_RESPONSE`) | The company's own states, who moved them and when, a decline reason from the company |
| 9 | Questions from the company | Nothing | All |
| 10 | The quotation | `Quotation` typed by the office's employee: premium, deductible, limits, sums insured, named perils, extensions, exclusions, conditions, validity; an append-only version chain | Fees, taxes, a total; a source; a quotation the office cannot edit; pricing and approval at the company |
| 11 | The comparison | `ComparisonMatrix` built from the office's quotations | Nothing — a landed quotation enters it as it is |
| 12 | The customer's choice | `ClientDecision` ACCEPT; the two letters' text in `LETTER_BODY`, produced as Word files the employee downloads | Anything reaching the company |
| 13 | The application | `InsuranceApplication.receivedByInsurerOn`, typed by the employee; `InsuranceApplicationResponse` rows; the 14 working days as a code constant citing «قانون التأمين» | Receipt recorded by the company; the correct law name; the figure in the legal-values register; a correction of a mistyped date or answer (Part 0 items 3–5) |
| 14 | Notifications | The bell, counts per reader, none for a company | «A request arrived» for the company; «something came back» for the sender (decision 212/أ) |
| 15 | Figures | `/insurer-performance`, the OFFICE's view of its insurers | The company's own four figures |
| 16 | Office settings | `showCommissionOnCustomerPaper` defaulting to `true`; the cover-note alert a code constant of 48 hours | Default off; the alert as each office's own number (decision 221) |
| 17 | Demo data | Two demo offices, eleven actors each; no insurance company with a usable account in any seed | Two demo companies with accounts |
| 18 | Catalogue · migrations | 249 codes · 220 migrations | Seven company codes · one migration |

## Four things that are easy to miss

- **Nothing in the code contradicted a decision.** The one collision is a NUMBER: the brief's
  appendix calls the company-roles ruling «٣٣», and this repository already has a file named
  decision 33 about retention periods. Neither was renumbered; see the annex of the decision 221
  paper.
- **A company could be handed every broker code.** The role screen offered all 249 and the save
  refused only platform codes, so a company's administrator could build a role holding
  `customer.read`. Tenancy still kept every office's rows from it — the codes would have opened
  empty lists — but the matrix was the broker's.
- **The office's `RFQInsurer.status` and the company's state are two facts.** The first is what
  the office recorded about a company it wrote to; the second is what the company did. The portal
  moves the first only where module 6 already moved it (sent, quoted, declined), so every screen
  and sweep that reads it keeps working.
- **`Insurer_has_identity` asks an insurer record for a name of its own or a catalogue row even
  when it is linked to a registered company.** The link answers for the name from then on, but
  the row cannot be born without one.
