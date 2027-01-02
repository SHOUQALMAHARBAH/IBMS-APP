# Permission catalogue — دليل الصلاحيات

> **355 permission codes across 14 modules.** Generated from the seeded database by `npx tsx scripts/export-permission-catalogue.ts`, so this is what the Role screen actually renders — not a separate list that can drift from it.
>
> **The English text is the stored description.** It is developer-facing and often terse: a hint at what the code gates, not something to translate word for word.
>
> **"Held by" is the SEEDED roles.** An office defines its own roles under its own names, so these are the eleven the system ships with plus `OFFICE_ADMINISTRATOR` — a starting grid, not a fixed vocabulary. A code held by one role is described differently from one held by ten, which is why this column is here.
>
> **A code held by NO role is not a mistake.** It means the seeded grid grants it to nobody yet; an office can still grant it from the Role screen.

## admin — الإدارة والأمن  (32)

| Code | English description (stored) | Held by |
|---|---|---|
| `access-recertification.cycle.start` | Start an access-recertification cycle | COMPLIANCE_OFFICER, OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `access-recertification.review` | Review and decide an access-recertification item (never one's own) | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, EXECUTIVE_MANAGEMENT |
| `access-recertification.review.routine` | Be assigned access-recertification items routinely, ahead of fallback reviewers — the assignment preference, not the right to decide (that is access-recertification.review) | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER |
| `access.request` | Ask for roles or a temporary permission for an employee of one's own department. Another person grants or refuses it. | BRANCH_DEPARTMENT_MANAGER |
| `access.temporary.grant` | Give an employee one permission until a day, ninety days at most, with a reason. It ends by itself on that day, and may be ended before it. | SYSTEM_SECURITY_ADMINISTRATOR |
| `backup-deletion.approve` | Read the requests to delete a backup and approve or refuse each with a written reason. The deletion itself is done where the system is hosted. | BRANCH_DEPARTMENT_MANAGER |
| `backup-deletion.request` | Ask for a backup to be deleted: which one, its date and the reason. Nothing is deleted before the office manager approves. | DATA_PROTECTION_OFFICER, SYSTEM_SECURITY_ADMINISTRATOR |
| `branch.create` | Create a branch in this office | OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `branch.deactivate` | Retire a branch so it is no longer offered for new people (existing records keep it) | OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `branch.read` | View the office's branches | BRANCH_DEPARTMENT_MANAGER, OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `branch.update` | Rename a branch | OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `department.create` | Create a department in this office | OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `department.deactivate` | Retire a department so it is no longer offered for new people (existing records keep it) | OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `department.read` | View the office's departments | BRANCH_DEPARTMENT_MANAGER, OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `department.update` | Rename a department | OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `diagnostics.view` | See raw technical detail when something fails — the server's own error text, meant for whoever maintains the system rather than for the person doing the work. Nothing is hidden from the audit trail by withholding this; it only decides whether a screen shows the underlying message or a plain sentence | SYSTEM_SECURITY_ADMINISTRATOR |
| `encryption-key.read` | View encryption key metadata (key id, purpose, active/retired status) — never key material (Part 10.2 key-custodian access) | OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `office-data.export` | Ask for a full copy of the office's own data in the format the office chose, download it while it is available, and change the format and the period. Every request and every download is recorded. | BRANCH_DEPARTMENT_MANAGER |
| `permission.read` | View the global permission catalogue (the codes a role can be granted) | OFFICE_ADMINISTRATOR, PLATFORM_OPERATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `provider.insurance-company.administrator.invite` | Create the FIRST user account inside an insurance company the provider has registered, and grant it that company's administrator role. Like the brokerage-office invite it crosses a tenancy boundary and is refused once the company has any account. The company administrator it creates holds SIX self-administration codes and nothing more — a company reads its own registry record and has no other capability in this product. The invited administrator is created with NO usable password and signs in by requesting a password reset | PLATFORM_OPERATOR |
| `provider.insurer.register` | Register an insurance company on the platform: its legal identity, its licence number and certificate, the lines it is licensed to underwrite, its published quotation and claims channels, its integration method and its banking details. CREATES A TENANT. Does not touch any brokerage office's own record of that company — an office links its record itself, through its own permission. Grant it only to whoever operates the platform | PLATFORM_OPERATOR |
| `provider.office-state.read` | Read the platform-wide list of brokerage offices and their state: licence number and expiry, how many licensed branches carry no business, user counts, and when each office was last used. CROSS-OFFICE — it shows other offices, not just your own — and it deliberately contains no customer, policy, premium or commission data and no personal data of any kind. Grant it only to whoever operates the platform | PLATFORM_OPERATOR |
| `provider.office.administrator.invite` | Create the FIRST user account inside a brokerage office the provider has registered, and grant it that office's administrator role. The only write in this product that crosses a tenancy boundary. Refused once the office has any account: from then on the office administers itself. The invited administrator is created with NO usable password and signs in by requesting a password reset — nothing here chooses or sends a password | PLATFORM_OPERATOR |
| `provider.office.register` | Register a new brokerage office on the platform: its legal identity, licence term and certificate, licensed branches, professional indemnity cover, banking details and its first administrator role. CREATES A TENANT — every office registered this way is a separate, isolated set of records — and it is the only route in this product that can. Grant it only to whoever operates the platform | PLATFORM_OPERATOR |
| `role.create` | Define a new role in this office's catalogue | OFFICE_ADMINISTRATOR, PLATFORM_OPERATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `role.deactivate` | Retire a role, reactivate a retired one, and delete one that was never used | OFFICE_ADMINISTRATOR, PLATFORM_OPERATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `role.read` | View the office's role catalogue | OFFICE_ADMINISTRATOR, PLATFORM_OPERATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `role.update` | Rename a role, change what it grants, and set its MFA attributes (behind a step-up challenge) | OFFICE_ADMINISTRATOR, PLATFORM_OPERATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `security-config.manage` | Update the security configuration | OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `security-config.read` | Read the security configuration (idle timeout, lockout policy, ...) | OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `user.manage` | Provision/deprovision user accounts and role assignments | OFFICE_ADMINISTRATOR, PLATFORM_OPERATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `user.mfa.reset` | Clear another person's paired authenticator so they can pair a new one — the repair for a lost or replaced phone. Requires a written reason, which is recorded. It deletes every second-factor credential on that account and ends every live session and refresh token it holds, so a stolen phone stops working the moment the reset is recorded. It does NOT change, read or reset a password, and it does NOT exempt anybody from pairing again: the next sign-in lands on the ordinary forced-enrolment step, and a role that must always step up still must | _(no seeded role)_ |

## claims — المطالبات  (19)

| Code | English description (stored) | Held by |
|---|---|---|
| `claim.adjuster.record` | Record the loss adjuster on a claim: name, firm, licence number and licence expiry. An expired licence is declared on the screen and never blocks. It does not permit any other change to a claim | CLAIMS_OFFICER |
| `claim.all-owners.read` | See any Claim regardless of who owns its Customer — the Claims Officer works the whole claims book | BRANCH_DEPARTMENT_MANAGER, CLAIMS_OFFICER, EXECUTIVE_MANAGEMENT |
| `claim.assess` | NO LONGER USED («قرارات ٩ تشرين الأول» رقم ٤٣) — the office no longer tracks a claim's survey or investigation: assessing a claim is the insurance company's work. The routes it gates answer a named refusal. Granting or withdrawing it changes nothing | CLAIMS_OFFICER |
| `claim.close` | Close a claim after the client's receipt of payment is confirmed | CLAIMS_OFFICER |
| `claim.customer.inform` | Record that the customer was told of the company's decision on a claim: who told the customer, when, by which channel and what was said. It does not permit recording the company's decision itself | CLAIMS_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `claim.decision.record` | Record the insurance company's decision on a claim as it arrived: approved, partly approved or refused, with its date, the amount approved, the company's reason and its paper. A corrected decision is recorded as a new one and the first stays. It does not permit telling the customer | CLAIMS_OFFICER |
| `claim.delete` | NOT YET ENFORCED — no route deletes a claim, and there is no privileged-override path. To withdraw a claim raised in error use claim.discard, which keeps the record | SYSTEM_SECURITY_ADMINISTRATOR |
| `claim.discard` | Mark a claim notified in error as discarded, before it is registered with the insurer — terminal, with a mandatory reason | CLAIMS_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `claim.document` | Attach mandatory claim documentation | CLAIMS_OFFICER |
| `claim.followup.manage` | Manage claim follow-up alerts | CLAIMS_OFFICER |
| `claim.medical-document.read` | Open a medical paper attached to a claim. Without it the paper's row is shown and its file is not offered. It does not permit attaching a paper | CLAIMS_OFFICER |
| `claim.notify` | Record a claim notification (loss date/location/cause/estimate) | CLAIMS_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `claim.read` | List/read claims, their status-history trail and the coverage schedule in force at the loss date | BRANCH_DEPARTMENT_MANAGER, CLAIMS_OFFICER, EXECUTIVE_MANAGEMENT, SALES_RELATIONSHIP_OFFICER |
| `claim.reassign` | Pass a claim to another responsible employee with a written reason, and pass on all the open claims of an employee who is leaving. It does not permit any other change to a claim | BRANCH_DEPARTMENT_MANAGER |
| `claim.register` | Register a claim with the insurer and assign the adjuster | CLAIMS_OFFICER |
| `claim.required-papers.manage` | Edit the office's list of papers required for a claim, per line of insurance: add a paper, mark it medical, or take it off the list. It does not permit attaching papers to a claim | BRANCH_DEPARTMENT_MANAGER |
| `claim.settle.approve` | NO LONGER USED («قرارات ٩ تشرين الأول» رقم ٤٣) — the office no longer records or approves a claim settlement. Settlements recorded before this change stay readable on the claim. Granting or withdrawing it changes nothing | BRANCH_DEPARTMENT_MANAGER, CLAIMS_OFFICER |
| `claim.settle.second-approve` | NO LONGER USED («قرارات ٩ تشرين الأول» رقم ٤٣) — the office no longer gives a claim settlement a second approval. Settlements recorded before this change stay readable on the claim. Granting or withdrawing it changes nothing | BRANCH_DEPARTMENT_MANAGER, FINANCE_COLLECTIONS_OFFICER |
| `claims-analytics.view` | View Loss Ratio and claims analytics | BRANCH_DEPARTMENT_MANAGER, CLAIMS_OFFICER, EXECUTIVE_MANAGEMENT, EXTERNAL_AUDITOR |

## commercial-front-office — المكتب الأمامي التجاري  (40)

| Code | English description (stored) | Held by |
|---|---|---|
| `broker-move.manage` | Record that a customer arrived from another broker with the authorization he signed, record a policy he holds through another broker, record that a customer left, and upload a sole-broker appointment letter. A letter from this office is never accepted as the customer's authorization | BRANCH_DEPARTMENT_MANAGER, SALES_RELATIONSHIP_OFFICER |
| `broker-move.read` | See the records of customers who arrived from another broker or left for one: the customer's signed authorization, the policies he holds through another broker, the paper of leaving and the sole-broker appointment letters, and open their files. It does not permit recording any of them | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `co-brokerage.manage` | Record a co-brokerage agreement with another licensed broker and complete its four conditions: the other broker's licence, the customer's written consent, the insurer's consent and the signed agreement. The split is stored and computes nothing | BRANCH_DEPARTMENT_MANAGER |
| `co-brokerage.read` | See the co-brokerage agreements with another licensed broker: the four conditions, the evidence of each or the written reason it is missing, and the stored split. It does not permit recording or changing an agreement | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, PLACEMENT_TECHNICAL_OFFICER |
| `cross-sell.convert` | Convert or dismiss a system-flagged cross-sell opportunity | SALES_RELATIONSHIP_OFFICER |
| `cross-sell.detect` | Run an on-demand cross-sell gap scan for a customer | BRANCH_DEPARTMENT_MANAGER, SALES_RELATIONSHIP_OFFICER |
| `cross-sell.read` | List/read cross-sell opportunities | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, SALES_RELATIONSHIP_OFFICER |
| `customer-file.all-owners.read` | See any customer's COMMERCIAL file — risk profile, needs assessment, insurance program, opportunity, RFQ, quotation, comparison, client decision — regardless of owner | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, PLACEMENT_TECHNICAL_OFFICER |
| `customer.360-view.read` | Read the aggregated 360° customer view | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, EXECUTIVE_MANAGEMENT, EXTERNAL_AUDITOR, SALES_RELATIONSHIP_OFFICER |
| `customer.create` | Create a Customer (individual/corporate) | SALES_RELATIONSHIP_OFFICER |
| `customer.owner.transfer` | Transfer a Customer, Lead or Prospect to another responsible employee in the same office, with a mandatory written reason (owner decisions 185 and 187) | BRANCH_DEPARTMENT_MANAGER |
| `customer.pep.declare` | Record what the customer answered when asked whether he, a first-degree relative or a close associate holds or held a prominent public position. The system performs no check; a yes makes the file enhanced due diligence. | COMPLIANCE_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `customer.read` | List customers and read a customer's basic identity — the path for finding a customer. Does NOT cover the aggregated 360° view, the UBO register, the document list or revealing a masked field, all of which stay under customer.360-view.read | BRANCH_DEPARTMENT_MANAGER, CLAIMS_OFFICER, COMPLIANCE_OFFICER, EXECUTIVE_MANAGEMENT, EXTERNAL_AUDITOR, FINANCE_COLLECTIONS_OFFICER, OFFICE_ADMINISTRATOR, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER, SYSTEM_SECURITY_ADMINISTRATOR |
| `customer.update` | Correct a customer's contact details — phone, email and registered address. Does NOT cover name, date of birth, nationality or identity numbers: changing one of those is a screening event under the AMLU rules, not an edit | SALES_RELATIONSHIP_OFFICER |
| `interaction.log` | Log a customer interaction (meeting/call/email/...) | BRANCH_DEPARTMENT_MANAGER, CLAIMS_OFFICER, COMPLIANCE_OFFICER, FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `kyc.approve` | Approve a KYC file and activate the Customer (maker/checker: capturer != approver) | COMPLIANCE_OFFICER |
| `kyc.capture` | Capture KYC data and supporting documents | SALES_RELATIONSHIP_OFFICER |
| `kyc.edd.trigger` | Trigger the enhanced due-diligence path on a high-risk result | COMPLIANCE_OFFICER |
| `lead.all-owners.read` | See leads and prospects owned by another Sales/Relationship Officer — the org-wide pipeline view, not one's own | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT |
| `lead.create` | Create a Lead | SALES_RELATIONSHIP_OFFICER |
| `lead.list.read` | List/filter leads | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, SALES_RELATIONSHIP_OFFICER |
| `lead.transition` | Transition LeadStatus | SALES_RELATIONSHIP_OFFICER |
| `needs-assessment.approve` | Review and approve a Needs Assessment before linking to an Opportunity/RFQ | BRANCH_DEPARTMENT_MANAGER |
| `needs-assessment.create` | Capture a Needs Assessment questionnaire | SALES_RELATIONSHIP_OFFICER |
| `needs-assessment.read` | List/read Needs Assessments | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `needs-assessment.update` | Correct a needs assessment before it is submitted | SALES_RELATIONSHIP_OFFICER |
| `needs-questionnaire.manage` | Write the office's own questions in the needs assessment: add them, order them, reword any question and stop the office's own. It removes none of the system's questions and changes no earlier assessment. | BRANCH_DEPARTMENT_MANAGER, SYSTEM_SECURITY_ADMINISTRATOR |
| `program.assemble` | Assemble a multi-line Insurance Program from risk-assessment results | PLACEMENT_TECHNICAL_OFFICER |
| `program.read` | List/read Insurance Programs | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `prospect.capture` | Convert/qualify a Lead into a Prospect | SALES_RELATIONSHIP_OFFICER |
| `prospect.read` | List/read Prospect profiles | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, SALES_RELATIONSHIP_OFFICER |
| `recommendation.all-owners.read` | See any broker Recommendation regardless of owner — Compliance must reach any of them to clear a conflict-of-interest disclosure the conflicted officer cannot self-clear | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, EXECUTIVE_MANAGEMENT, PLACEMENT_TECHNICAL_OFFICER |
| `risk-profile.create` | Capture a detailed risk survey (Risk Profile/Asset) | PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `risk-profile.read` | List/read Risk Profiles | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `risk-profile.update` | Add, correct and remove the insured assets on a risk profile | PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `screening.run` | Run a sanctions screening for a customer | COMPLIANCE_OFFICER |
| `ubo.record` | Record Ultimate Beneficial Owners for a corporate customer | COMPLIANCE_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `up-sell.convert` | Convert or dismiss a system-flagged up-sell recommendation | SALES_RELATIONSHIP_OFFICER |
| `up-sell.detect` | Run an on-demand under-insurance scan for a customer | BRANCH_DEPARTMENT_MANAGER, SALES_RELATIONSHIP_OFFICER |
| `up-sell.read` | List/read up-sell recommendations | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, SALES_RELATIONSHIP_OFFICER |

## compliance-risk — الالتزام والمخاطر  (51)

| Code | English description (stored) | Held by |
|---|---|---|
| `aml.alert.close` | Close a transaction-monitoring alert — a disposal decision about a finding, split from opening and reading alerts so an office can give the two to different people. | COMPLIANCE_OFFICER |
| `aml.alert.open` | Open and read AML/CFT transaction-monitoring alerts: log one, run the detection sweep, list and read alerts. Closing an alert is a separate code (aml.alert.close); escalating and reporting are aml.escalate. | COMPLIANCE_OFFICER |
| `aml.escalate` | Escalate a suspicious-activity alert to the competent authority | COMPLIANCE_OFFICER |
| `aml.program.manage` | Record the notification officer and his deputy — names, dates, the Central Bank's non-objection and the notices sent when either changes — and the yearly money-laundering risk assessment with its file, approval and submission date. | COMPLIANCE_OFFICER |
| `aml.program.read` | See the notification officer and his deputy with their dates and the Central Bank's non-objection, and the yearly money-laundering risk assessments. | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER |
| `audit-log.read` | Read the immutable audit log | COMPLIANCE_OFFICER, EXTERNAL_AUDITOR, OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `audit.daily-report.read` | See, for a day that has ended, what each employee did, grouped by record: the kind of act, the record and the time. It does not show the values that changed. | BRANCH_DEPARTMENT_MANAGER |
| `brokerage-statement.manage` | Write the office's reasons when it dealt with fewer than three insurers in a year or its business was concentrated, and set the office's own percentage above which a single insurer's share counts as concentration. | COMPLIANCE_OFFICER |
| `brokerage-statement.read` | See the yearly statement of brokerage business — contracts, premiums and commission by insurer, by line and by type — open the records behind each figure, and download it as Excel or PDF. | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER |
| `compliance-calendar.manage` | Manage the regulatory compliance calendar | COMPLIANCE_OFFICER |
| `conflict-of-interest.register.read` | Read the conflict-of-interest disclosure register — the conflicts this office's people have declared about themselves | BRANCH_DEPARTMENT_MANAGER |
| `declared-act.article-15-d.declare` | Declare that a quote request is going to fewer than three insurance companies with none of art. 15/d's five exemptions applying — writing the reason, ticking the acknowledgement, and recording the act against the request. SEPARATE from the permission to send a quote request, deliberately: whoever may act is not thereby able to admit a breach on the office's behalf. It does not permit editing or deleting a declaration once made, which no permission does | _(no seeded role)_ |
| `declared-act.barred-premium.declare` | Receive the premium of a kind a broker does not receive, after reading the article's text, writing a reason and acknowledging it. Every such act is kept on the register of declared acts. | BRANCH_DEPARTMENT_MANAGER, FINANCE_COLLECTIONS_OFFICER |
| `declared-act.staff-vacancy.declare` | Go on with an act of the office while the manager's or a practitioner's post is vacant with no matching substitute, after reading the article's text, writing a reason and acknowledging. It is kept in the declared-acts register. | BRANCH_DEPARTMENT_MANAGER, PLACEMENT_TECHNICAL_OFFICER, POLICY_CHECKING_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `declared-act.unpaid-premium.declare` | Record that the office carried an unpaid premium, after reading the article's text, writing a reason and acknowledging it. Every such act is kept on the register of declared acts. | BRANCH_DEPARTMENT_MANAGER, FINANCE_COLLECTIONS_OFFICER |
| `document-history.read` | Read document version/workflow history | COMPLIANCE_OFFICER, EXTERNAL_AUDITOR |
| `dpo-officer.manage` | Record the data-protection officer, inside or outside, with the contract, the notice to the Unit and the conditions, and end the record. An outside officer is a name and papers, not an account. | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER |
| `dpo-officer.read` | See the office's data-protection officer, inside or outside: contacts, contract, the notice to the Unit, the conditions with the evidence for each, and which papers are missing. | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER |
| `duty-segregation.mode.declare` | Declare whether this office separates the two halves of a maker/checker pair, with a recorded reason | OFFICE_ADMINISTRATOR |
| `field-grade.read` | Open the table of every field of the system and of the office's forms with its confidentiality grade, and download it as Excel. It shows the fields and not what is written in them. | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER |
| `incident.classification.co-sign` | Co-sign a Material incident classification as Senior Management — the independent second actor, never the one who classified it | EXECUTIVE_MANAGEMENT |
| `incident.classify` | Classify an incident as Material or Non-Material (the DPO half of the pair; the co-sign is a separate permission) | DATA_PROTECTION_OFFICER |
| `incident.contain` | Execute incident containment actions | COMPLIANCE_OFFICER, OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `incident.notify-regulator` | Send a multi-regulator incident notification (CBJ / NCSC / PDPC) | COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER |
| `incident.report` | Report a security/privacy incident | BRANCH_DEPARTMENT_MANAGER, CLAIMS_OFFICER, COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER, FINANCE_COLLECTIONS_OFFICER, OFFICE_ADMINISTRATOR, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER, SYSTEM_SECURITY_ADMINISTRATOR |
| `incident.senior-management.notify` | Record that Senior Management was notified of a Material incident (a manual stamp, not part of the classify/co-sign pair) | DATA_PROTECTION_OFFICER, EXECUTIVE_MANAGEMENT |
| `insurer-violation.manage` | Record an insurer's violation — including a renewal notice that came late — with the day the office came to know, and later the day the Central Bank was told and the paper. Nothing is sent from the system. | COMPLIANCE_OFFICER |
| `insurer-violation.read` | See the register of insurers' violations: what happened, when the office came to know, and when the Central Bank was told. | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER |
| `internal-audit.close` | Close an internal audit finding after remediation | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER |
| `internal-audit.record` | Record an internal audit finding | COMPLIANCE_OFFICER |
| `internal-controls.view` | View the periodic self-approval (maker/checker) audit report | COMPLIANCE_OFFICER, EXECUTIVE_MANAGEMENT, EXTERNAL_AUDITOR |
| `legal-value.declare` | Declare, for this office, a legal value the instrument defers to a Central Bank decision that has not been issued — entering it with the reference it rests on and the date it takes effect, both mandatory. It does NOT permit entering or changing a figure the instrument itself states: those belong to the provider and the database refuses an office account that tries. A value already declared is never edited in place; a change is a new entry from its own date, so every transaction keeps computing at the value in force on the day it happened | _(no seeded role)_ |
| `legal-value.read` | Read the legal values the system computes with: the figures Instructions No. 9 of 2026 states, each with its article and the printed page it was read on, and any value this office has itself declared for a figure the Central Bank has deferred to a decision it has not issued. Reading shows the whole dated history, not only the figure in force today, because an old transaction was computed at the value in force on its own day and the record has to be able to show which one that was | _(no seeded role)_ |
| `license-renewal.declare` | Declare, once for a licence term, that the office has received no renewal refusal and no deficiency notice from the Central Bank — the standing declaration that, together with a timely filing and its attached proof, lets the office keep issuing past the printed expiry while the renewal is under study. SEPARATE from the permission to maintain the licence record, deliberately: attaching the filing proof records a fact, and this swears to one. It does not permit editing or deleting a declaration once made, which no permission does | _(no seeded role)_ |
| `license.manage` | Manage the broker's regulatory license record | COMPLIANCE_OFFICER |
| `license.wind-down.manage` | Record, for a contract served after the licence was suspended or cancelled, who follows it — another licensed broker or the insurer — with the customer's written consent and the date the insurer was told. It warns and records and blocks nothing | COMPLIANCE_OFFICER |
| `license.wind-down.read` | See the contracts the office goes on serving after its licence was suspended or cancelled, the days left for each, and who was arranged to follow it. It does not permit recording an arrangement | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER |
| `office-vacancy.manage` | Record a vacant post: which, since when, why and who covers it, and then the notice to the Central Bank, the extension and the filling, each with its paper. | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER |
| `office-vacancy.read` | See the office's vacant posts with their time limits and who covers each, and how many approved employees the office has against what is asked. It does not permit recording a vacancy. | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, EXECUTIVE_MANAGEMENT |
| `pi-policy.manage` | Manage the broker's own Professional Indemnity policy record | COMPLIANCE_OFFICER |
| `regulator-correspondence.read` | Read the register of correspondence with the Central Bank and open each letter. Every reading is recorded in the audit trail. | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER |
| `regulator-correspondence.record` | File a letter received from or sent to the Central Bank: its date, reference, subject and paper. The holder is told only that it was filed; reading the register is a separate code. | COMPLIANCE_OFFICER |
| `regulator-submission.manage` | Record what was sent to the Central Bank for a year, with the file and the date, and set the last day of the office's financial year. Nothing is sent from the system. | COMPLIANCE_OFFICER |
| `regulator-submission.read` | See what the office gave the Central Bank for each year — final accounts, the yearly statement, the professional indemnity policy, association membership and fees — with what was sent and when, and the licensed lines that have had no business. | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER |
| `risk-rating.review` | Review a customer's money-laundering risk rating: record the level, why, and when the next review is due — two years at most. Every review is kept; none is overwritten. | COMPLIANCE_OFFICER |
| `risk-register.manage` | Manage the operational/cyber/financial/compliance/reputational risk register | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER |
| `sanctions.screen` | Work sanctions screening: the overview, the recurring batch, the match queue and each match's case (review, assign, escalate, notes, propose and decide a clearance), the list synchronisation and its generations including rolling one back, and the screening provider's configuration and health. No check of politically exposed persons is performed or claimed. | COMPLIANCE_OFFICER |
| `screening.list-age.manage` | Set how old a sanctions list may be before a screening result says it was older than the office allows: days for the lists that update themselves, months for the national list. | COMPLIANCE_OFFICER |
| `suspicion.manage` | Read the suspicion reports employees send to the notification officer, decide each — notify the Unit or file it with a justified reason — and record when and how the Unit was notified. Nothing of these reports is shown anywhere else. Meant for the notification officer and his deputy. | COMPLIANCE_OFFICER |
| `watchlist.national.import` | Import the Jordanian national sanctions list by hand from a dated file: upload it with its issue date, read the preview, and publish it. There is no official automatic feed for this list. | COMPLIANCE_OFFICER |
| `workflow-history.read` | Read workflow-state transition history for a record | COMPLIANCE_OFFICER, EXTERNAL_AUDITOR |

## customer — العملاء  (12)

| Code | English description (stored) | Held by |
|---|---|---|
| `customer-import.correct` | Correct or drop a refused row of a customer import on screen; a corrected row becomes a customer. Needs customer.create or customer.update beside it | SALES_RELATIONSHIP_OFFICER |
| `customer-message.read` | Read the list of what customers were sent: which message, when, by which channel, by whom, and what failed. The list does not show what a message said. | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, FINANCE_COLLECTIONS_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `customer-statement.prepare` | Prepare a customer's statement of account for a period, download it in normal or large type, send its link by e-mail, record that it was handed over, and record his consent to e-mail or that he took it back. The statement shows no commission and no other customer. | FINANCE_COLLECTIONS_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `customer-statement.schedule.manage` | Choose whether the office sends statements of account by itself, every month or every quarter. They go only to customers who agreed to receive e-mail, and only from the office's own mailbox. | BRANCH_DEPARTMENT_MANAGER |
| `customer.all-owners.read` | See any Customer file regardless of which Sales/Relationship Officer owns it (Compliance needs it for KYC; the External Auditor reads across the org by design) | BRANCH_DEPARTMENT_MANAGER, CLAIMS_OFFICER, COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER, EXECUTIVE_MANAGEMENT, EXTERNAL_AUDITOR, FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER |
| `customer.bulk-import` | Load an office legacy customer file (Part III §7) — a bulk write path, distinct from creating one customer | OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `customer.disability.manage` | Read and record a customer's disability, and store and open the medical report behind it; every opening is written to the audit trail. It does not permit any other change to the customer's file | SALES_RELATIONSHIP_OFFICER |
| `customer.national-id.reveal` | Reveal a customer's unmasked national ID with a written justification (Part 10.2 Highly Confidential; the contact fields on the same endpoint stay under customer.360-view.read) | COMPLIANCE_OFFICER |
| `mandate-text.publish` | Write this office's own mandate text and its claims-collection text. Every save is a new version, and mandates already given keep the text the customer saw | COMPLIANCE_OFFICER |
| `mandate.read` | Read a customer's mandates: what was agreed, its text, lines and dates, its history, the signed paper, and the acts done without one | BRANCH_DEPARTMENT_MANAGER, CLAIMS_OFFICER, COMPLIANCE_OFFICER, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `mandate.request` | Ask a customer for a mandate by e-mail, send its link again or cancel the request, store a mandate the customer signed on paper, and write the reason for an act done without one. It never confirms a mandate for the customer | CLAIMS_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `mandate.withdraw` | Record that a customer withdrew a mandate. There is no condition and no fee, and the withdrawal is not undone | CLAIMS_OFFICER, COMPLIANCE_OFFICER, SALES_RELATIONSHIP_OFFICER |

## customer-service — خدمة العملاء  (9)

| Code | English description (stored) | Held by |
|---|---|---|
| `communication.send` | Send a logged customer communication (channel/consent-checked) | CLAIMS_OFFICER, FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `complaint.close` | Close a complaint (mandatory supervisor sign-off) | BRANCH_DEPARTMENT_MANAGER |
| `complaint.escalate` | Escalate a complaint to the Insurance Dispute Resolution Committee | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER |
| `complaint.log` | Log a complaint | BRANCH_DEPARTMENT_MANAGER, CLAIMS_OFFICER, COMPLIANCE_OFFICER, FINANCE_COLLECTIONS_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `complaint.mechanism.manage` | Write the office's own complaints contact — the name, phone, e-mail and address a customer is given on the complaint acknowledgement and on the printed page that explains how to complain. | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER |
| `feedback.log` | Log customer feedback | SALES_RELATIONSHIP_OFFICER |
| `retention-case.manage` | Manage a retention case opened on renewal inactivity/lapse risk | BRANCH_DEPARTMENT_MANAGER, SALES_RELATIONSHIP_OFFICER |
| `service-request.manage` | Handle a customer service request (certificate/copy/change) | BRANCH_DEPARTMENT_MANAGER, SALES_RELATIONSHIP_OFFICER |
| `sla-dashboard.view` | Monitor the SLA dashboard across modules | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, EXECUTIVE_MANAGEMENT, EXTERNAL_AUDITOR |

## finance — المالية  (39)

| Code | English description (stored) | Held by |
|---|---|---|
| `carried-premium.pay.approve` | Approve or refuse a request to pay the insurer a premium the office carried, from the office's own money. The payment is recorded only after the approval. | BRANCH_DEPARTMENT_MANAGER |
| `carried-premium.pay.request` | Ask for the office to pay the insurer, from its own money and never the trust account, a premium it carried for a customer, and record the payment with its day and reference after a second person approves. The customer still owes the premium. | FINANCE_COLLECTIONS_OFFICER |
| `cheque.record` | Record a cheque received or written, and every step of it: deposited, collected, returned, handed over, cashed. | FINANCE_COLLECTIONS_OFFICER |
| `claim-money.record` | Record which way the money of a claim went: from the insurer to the customer directly, or through the office, with the day it was received and the day it was handed over. | FINANCE_COLLECTIONS_OFFICER |
| `client-accounting.read` | View the client accounts-receivable/ageing report | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, EXTERNAL_AUDITOR, FINANCE_COLLECTIONS_OFFICER |
| `commission-override.approve` | Approve a manual commission override (separately logged from the raiser) | BRANCH_DEPARTMENT_MANAGER |
| `commission-override.raise` | Raise a manual commission override with a mandatory reason | FINANCE_COLLECTIONS_OFFICER |
| `commission-rate.manage` | Alter a commission rate agreement/table (Finance may never do this without approval) | BRANCH_DEPARTMENT_MANAGER |
| `commission-rate.read` | Read the governed commission rate agreements/table (read-only; altering one is a separate permission) | COMPLIANCE_OFFICER |
| `commission.calculate` | Apply the governed commission rate from the agreement table | FINANCE_COLLECTIONS_OFFICER |
| `commission.reconcile` | Reconcile a commission ledger entry against the insurer statement and mark it paid | FINANCE_COLLECTIONS_OFFICER |
| `customer-fee.record` | Record a fee taken from the customer for insurance the insurer also pays commission on, after reading the article's text, writing a reason and acknowledging it. Every such act is kept on the register of declared acts. | BRANCH_DEPARTMENT_MANAGER, FINANCE_COLLECTIONS_OFFICER |
| `financial-report.view` | View financial reporting/dashboards | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, EXTERNAL_AUDITOR, FINANCE_COLLECTIONS_OFFICER |
| `insurer-accounting.read` | View insurer accounts-payable/remittance obligations | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, EXTERNAL_AUDITOR, FINANCE_COLLECTIONS_OFFICER |
| `invoice.cancel` | Cancel an invoice nothing has been collected on, with a written reason. The invoice and its number stay in the register, and a new invoice can then be raised for the same policy. | BRANCH_DEPARTMENT_MANAGER, FINANCE_COLLECTIONS_OFFICER |
| `invoice.create` | Raise a premium invoice | FINANCE_COLLECTIONS_OFFICER |
| `ledger.accounts.manage` | Write the office chart of accounts or bring it from Excel, name the two accounts of each kind of movement, and declare a financial year with the basis of its commission income. | FINANCE_COLLECTIONS_OFFICER |
| `ledger.entry.approve` | Approve or refuse a manual entry, the balances the office begins with or the reversal of an entry, with a reason for a refusal. | BRANCH_DEPARTMENT_MANAGER |
| `ledger.entry.prepare` | Ask for a manual entry, such as rent or salaries, for the balances the office begins with from an Excel file, or for an entry to be reversed, with the reason. Nothing is posted until another person approves. | FINANCE_COLLECTIONS_OFFICER |
| `ledger.period.close` | Close a month once it has ended, ask with a reason for the last closed month to be reopened, close a financial year and move its result to equity, and record the capital required of the office. | FINANCE_COLLECTIONS_OFFICER |
| `ledger.period.reopen` | Agree or refuse to reopen the last closed month when another person asks for it with a written reason. If it was the last month of a financial year, the year reopens with it. | BRANCH_DEPARTMENT_MANAGER |
| `ledger.read` | See the double-entry ledger: its entries, the chart of accounts, what waits for an account, the trial balance, the income statement, the balance sheet and the statement of each insurer, and download them. | BRANCH_DEPARTMENT_MANAGER, FINANCE_COLLECTIONS_OFFICER |
| `money-settings.manage` | Switch off the means of payment the office does not use, and say which insurance lines belong to each kind of premium a broker does not receive. | BRANCH_DEPARTMENT_MANAGER, FINANCE_COLLECTIONS_OFFICER |
| `opening-balance.record` | Enter the debts customers already owed the office before it began working on the system, with their past due date and a written reason. They are shown apart from new business in every report. | FINANCE_COLLECTIONS_OFFICER |
| `partner-share.pay` | Record a payment to a partner broker of his share of the commission, or what he gave back of it, on a numbered voucher, with the invoice he issued for it. | FINANCE_COLLECTIONS_OFFICER |
| `partner-share.read` | See what the office owes each broker it shares a commission with: his share of every commission received, what was paid to him and what is left, and download his statement. | BRANCH_DEPARTMENT_MANAGER, FINANCE_COLLECTIONS_OFFICER |
| `payment-channel.create` | Add a payment channel to the approved list for a customer or insurer | FINANCE_COLLECTIONS_OFFICER |
| `payment-channel.deactivate` | Disable an approved payment channel so no further money is sent to it | FINANCE_COLLECTIONS_OFFICER |
| `payment-channel.read` | List the approved payment channels for a customer or insurer, as needed when recording a receipt or a remittance | FINANCE_COLLECTIONS_OFFICER |
| `receipt.record` | Record a collection receipt | FINANCE_COLLECTIONS_OFFICER |
| `reconciliation-exception.investigate` | Investigate a bank-reconciliation variance exception | FINANCE_COLLECTIONS_OFFICER |
| `reconciliation-exception.resolve` | Close a reconciliation exception | BRANCH_DEPARTMENT_MANAGER, FINANCE_COLLECTIONS_OFFICER |
| `remittance.record` | Record a remittance to an insurer | FINANCE_COLLECTIONS_OFFICER |
| `trust-account.manage` | Record the office's trust account, close it, upload the bank's statement, match its lines with the papers, and record money that left it for another purpose or back to an insurer. | FINANCE_COLLECTIONS_OFFICER |
| `trust-account.read` | See the account of customers' money: the bank account, the account of every customer and insurer inside it, the numbered papers and the bank's statements. | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, EXTERNAL_AUDITOR, FINANCE_COLLECTIONS_OFFICER |
| `uncollected-debt.close.approve` | Approve or refuse closing a debt nobody will collect. A closed debt is never counted as collected. | BRANCH_DEPARTMENT_MANAGER |
| `uncollected-debt.close.request` | Ask for a debt nobody will collect to be closed, with a written reason. Another person answers. | FINANCE_COLLECTIONS_OFFICER |
| `voucher.cancel.approve` | Approve or refuse cancelling a voucher. An approval writes the opposite movement, and what the voucher had settled is owed again. | BRANCH_DEPARTMENT_MANAGER |
| `voucher.cancel.request` | Ask for a receipt or payment voucher to be cancelled, with a written reason. Another person answers, and the voucher keeps its number. | FINANCE_COLLECTIONS_OFFICER |

## insurance-operations — العمليات التأمينية  (65)

| Code | English description (stored) | Held by |
|---|---|---|
| `cancellation.create` | Raise a cancellation request (short-period/pro-rata) | PLACEMENT_TECHNICAL_OFFICER |
| `client-decision.capture` | Capture the client's single decision on a sent recommendation (Process 17) — routes the Opportunity to placement / close / renewed negotiation | PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `client-decision.read` | List/read the client decision and its routing outcome | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `commission-reversal.create` | NOT YET ENFORCED — a commission reversal is recorded in the same transaction as its refund, under endorsement.apply. Granting or withdrawing this changes nothing today | FINANCE_COLLECTIONS_OFFICER |
| `comparison.build` | Build/rebuild the quote comparison matrix from the current-version quotations | PLACEMENT_TECHNICAL_OFFICER |
| `comparison.read` | List/read the quote comparison matrix | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `conflict-of-interest.disclose` | Record the mandatory conflict-of-interest disclosure for a flagged recommendation before it can be sent (Process 16). The acknowledger must differ from the drafter (assertDifferentActors). | COMPLIANCE_OFFICER, PLACEMENT_TECHNICAL_OFFICER |
| `cover-note.manage` | Record a cover note issued by an insurance company for the quotation the customer accepted: upload the stamped file and enter the hour and minute it starts and ends. A recorded cover note is not edited or deleted | PLACEMENT_TECHNICAL_OFFICER |
| `cover-note.read` | Read cover notes: the temporary cover an insurance company issues before the policy, with its number, the hour and minute it starts and ends, the quotation it belongs to, and the stamped file the office uploaded. It does not permit recording a cover note | BRANCH_DEPARTMENT_MANAGER, PLACEMENT_TECHNICAL_OFFICER, POLICY_CHECKING_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `email.integration.manage` | Connect, test or disconnect this office's own outbound mailbox (Part I §6). Holds the OAuth consent that lets the platform send as a real company address, so it is administrator-only. | OFFICE_ADMINISTRATOR, PLATFORM_OPERATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `email.integration.read` | See which mailbox this office sends from and whether it is working (Part I §6). Never exposes the stored credential. | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, OFFICE_ADMINISTRATOR, PLATFORM_OPERATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `endorsement.all-owners.read` | See any Endorsement regardless of owner (Finance handles the premium adjustment an endorsement produces) | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER |
| `endorsement.apply` | Advance a confirmed endorsement through the financial-adjustment / apply steps and version the policy schedule | PLACEMENT_TECHNICAL_OFFICER |
| `endorsement.create` | Request a positive/negative endorsement | PLACEMENT_TECHNICAL_OFFICER |
| `endorsement.discard` | Mark an endorsement raised in error as discarded, before it is applied — terminal, with a mandatory reason | PLACEMENT_TECHNICAL_OFFICER |
| `endorsement.read` | List/read endorsements, their premium adjustment, the tied commission reversal, the refund approval state and the versioned coverage schedule | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `insurance-application.manage` | Record the formal insurance application to the company whose quotation the customer accepted, with the date the company received it; record the company's answer; and issue the acceptance letter to that company and the apology letters to the others. Nothing here issues a policy, and an application that becomes deemed accepted issues nothing by itself | PLACEMENT_TECHNICAL_OFFICER |
| `insurance-application.read` | Read the formal insurance applications made to insurance companies after a customer accepts a quotation: the date the company received each one, the last day it may refuse in writing, the company's answer, whether the application is deemed accepted, and the acceptance and apology letters issued. It does not permit recording an application, an answer or a letter | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `insurance-line.create` | Add a line of business to this office's vocabulary | OFFICE_ADMINISTRATOR |
| `insurance-line.update` | Correct a line of business this office added | OFFICE_ADMINISTRATOR |
| `insurer-agreement.manage` | Record this office's agreement with an insurance company and change its terms. A change never overwrites: it adds a new dated version and keeps the previous one, which can no longer be edited or removed. No term is mandatory, and none of them computes a deadline or an amount. It does NOT permit setting commission rates, which is a separate code | BRANCH_DEPARTMENT_MANAGER |
| `insurer-agreement.read` | Read this office's agreement with an insurance company: its reference and dates, who collects the premium, the remittance period and its basis, the credit period the client may be given, the company's quote-response time, the commission payment period and settlement cycle, and every earlier version of those terms. It does NOT show the commission rates — those appear only to someone who also holds the separate permission to read commission rates. It does NOT permit changing any term, which is a separate code | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER |
| `insurer.company.link` | Link this office's insurer record to an insurance company registered on the platform. Changes which source answers for the company's name and published contact details — the company's own record then wins — and makes this office's own copies of those fields read-only. The office's values are kept and still shown, labelled as what the office recorded. Nothing is written on the company's record. | OFFICE_ADMINISTRATOR, PLACEMENT_TECHNICAL_OFFICER, SYSTEM_SECURITY_ADMINISTRATOR |
| `insurer.company.unlink` | Remove the link between this office's insurer record and a registered insurance company. The office's own stored values answer again and become editable. Nothing on the company's record changes. Audited, because it returns a published fact to being an office note. | OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `insurer.create` | Register an insurer for this office, whether it is in the global catalogue or in none | OFFICE_ADMINISTRATOR |
| `insurer.deactivate` | Stop and resume dealing with an insurer, and read the live impact of doing so | OFFICE_ADMINISTRATOR |
| `insurer.directory.read` | Search the cross-office insurer directory — companies any office has registered, with their public contact details and the lines they offer. Never shows which offices deal with a company, or any office's commercial terms. | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, OFFICE_ADMINISTRATOR, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `insurer.form.map` | Map an insurer's official submission form for one product line (Part I §5). Platform-wide in effect: the mapping becomes the form every other office submits against, which is why it is not granted to the roles that merely consume it. | PLACEMENT_TECHNICAL_OFFICER, SYSTEM_SECURITY_ADMINISTRATOR |
| `insurer.master.read` | Read the GLOBAL insurer master registry and the form mappings shared across every Organization (Part I §5). Carries no per-office commercial terms — those are on the tenant-scoped Insurer row. | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, EXTERNAL_AUDITOR, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `insurer.office-form.map` | Map THIS OFFICE's own copy of an insurer's submission form, for a company it deals with directly (Q9). Office-scoped in effect: the mapping is readable only by this office, takes precedence over the shared mapping for this office's own submissions, and never alters the shared one. Unlike insurer.form.map it may point at a line this office added itself. | OFFICE_ADMINISTRATOR, PLACEMENT_TECHNICAL_OFFICER, SYSTEM_SECURITY_ADMINISTRATOR |
| `insurer.read` | Read this office's own insurer relationships — contacts, credit terms, financial strength and the lines they offer | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, EXECUTIVE_MANAGEMENT, EXTERNAL_AUDITOR, OFFICE_ADMINISTRATOR, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `insurer.update` | Maintain this office's own record of an insurer and its relationship terms | OFFICE_ADMINISTRATOR |
| `office-application.fill` | Start an insurance application, fill it, finish it, print it, attach its papers and its signed copy, and cancel it with a reason. | PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `office-application.read` | Open the list of insurance applications and read one: its form, its state, who filled what and with whom it was shared. The fields of the top grade stay covered. | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `office-form.manage` | Upload, review, switch on and switch off the office's own forms, say where each is used, and set the confidentiality grade of each of their fields. It does not permit reading what was filled in them. | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER |
| `opportunity.create` | Create an Opportunity from a finalized Insurance Program | PLACEMENT_TECHNICAL_OFFICER |
| `opportunity.read` | List/read Opportunities | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `opportunity.set-target-threshold` | Set/clear the Opportunity's configurable premium threshold that triggers senior-officer approval of the recommendation (Process 16) | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT |
| `policy.all-owners.read` | See any Policy regardless of who owns its Customer (the Policy Checking Officer's Process 20 quality control is a cross-book control function) | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, PLACEMENT_TECHNICAL_OFFICER, POLICY_CHECKING_OFFICER |
| `policy.check` | Independently check an issued policy against requested coverage line-by-line (maker/checker: never the officer who placed it) — a discrepancy blocks Delivery and auto-logs a PI risk event | POLICY_CHECKING_OFFICER |
| `policy.create` | Create a Policy from an accepted Opportunity | PLACEMENT_TECHNICAL_OFFICER |
| `policy.deliver` | Record policy delivery date/method/recipient/acknowledgement | PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `policy.discard` | Mark a policy raised in error as discarded, before it is issued — terminal, with a mandatory reason | PLACEMENT_TECHNICAL_OFFICER |
| `policy.issue` | Record the insurer-issued policy/schedule/certificates/invoice | PLACEMENT_TECHNICAL_OFFICER |
| `policy.read` | List/read policies, their coverage schedules, electronic-file documents and the quality-control check result | BRANCH_DEPARTMENT_MANAGER, CLAIMS_OFFICER, EXECUTIVE_MANAGEMENT, PLACEMENT_TECHNICAL_OFFICER, POLICY_CHECKING_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `quotation.capture` | Capture an insurer's quotation | PLACEMENT_TECHNICAL_OFFICER |
| `quotation.negotiate` | Record a negotiation round as a new quotation version (the prior version is never deleted or replaced — Process 15) | PLACEMENT_TECHNICAL_OFFICER |
| `quotation.read` | List/read insurer quotations and their version history | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `recommendation.approve` | Approve a recommendation above the configurable premium threshold before it is sent to the client (maker/checker: never the drafter) | BRANCH_DEPARTMENT_MANAGER |
| `recommendation.discard` | Mark a recommendation drafted in error as discarded, before it is sent to the client — terminal, with a mandatory reason | PLACEMENT_TECHNICAL_OFFICER |
| `recommendation.draft` | Draft the broker recommendation with documented rationale (all six factors: coverage/price/financial strength/claims service/deductible/policy conditions) | PLACEMENT_TECHNICAL_OFFICER |
| `recommendation.read` | List/read broker recommendations and their approval / conflict-of-interest state | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `recommendation.send` | Send an approved / cleared recommendation to the client | PLACEMENT_TECHNICAL_OFFICER |
| `refund.approve` | Approve a refund at or above the configurable value threshold (maker/checker: never the raiser) | BRANCH_DEPARTMENT_MANAGER, FINANCE_COLLECTIONS_OFFICER |
| `refund.disburse` | Disburse an approved refund (stamp paidAt and book the client-funds out movement) | FINANCE_COLLECTIONS_OFFICER |
| `refund.raise` | NOT YET ENFORCED — reserved for a standalone refund raise (an overpayment not tied to an endorsement). Granting or withdrawing this changes nothing today: an endorsement-driven refund is raised under endorsement.apply | FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER |
| `renewal.manage` | Run the renewal lead-time sweep, walk a renewal case through RenewalStatus, and set its re-marketing triggers | BRANCH_DEPARTMENT_MANAGER, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `renewal.notice.record` | Record the insurer's renewal notice with the day it arrived and the terms it offers, and record that the customer was told the end date of his policy or the insurer's wish to renew, by which channel and when. | BRANCH_DEPARTMENT_MANAGER, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `renewal.rate.read` | Read the renewal rate of a year by insurance line, by insurer and by employee, and open the renewals each figure counts. | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT |
| `renewal.read` | List/read renewal cases, their lead-time window and loss ratio | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `renewal.window.manage` | Set how many days before a policy ends the office starts working on its renewal, for one insurance line. The office-wide figure is a row of the durations table. The law's own dates are not changed by it. | BRANCH_DEPARTMENT_MANAGER |
| `rfq.communication.log` | Record an inbound insurer query or an outbound response / additional-information note on an RFQ (Process 12). Reading the correspondence is covered by rfq.read. | PLACEMENT_TECHNICAL_OFFICER |
| `rfq.create` | Create an RFQ and select an insurer shortlist | PLACEMENT_TECHNICAL_OFFICER |
| `rfq.insurer.update` | Update an insurer's RFQ response status | PLACEMENT_TECHNICAL_OFFICER |
| `rfq.read` | List/read RFQs and insurer submissions | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |

## insurer-portal — insurer-portal  (12)

| Code | English description (stored) | Held by |
|---|---|---|
| `gate.application.handle` | Open the insurance application sent to this insurance company, which records its date of receipt, and record the company's written answer. Does not permit pricing or issuing a policy. | _(no seeded role)_ |
| `gate.company-profile.manage` | Edit this insurance company's own weekly rest days and the contact details its brokerage offices read. Does not permit changing its name, licence or lines. | _(no seeded role)_ |
| `gate.figures.read` | Read this insurance company's own portal figures: response time, response rate, information-request rate, decline rate. Does not permit opening a request. | _(no seeded role)_ |
| `gate.medical-document.read` | Open a medical paper a brokerage office sent to this insurance company through the portal. Does not permit reading the requests themselves. | _(no seeded role)_ |
| `gate.policy.issue` | Issue the policy of a request whose quotation the customer selected, send it again when it did not arrive, and answer the endorsements and cancellations asked for afterwards. Does not permit preparing or approving a price. | _(no seeded role)_ |
| `gate.pricing-mode.declare` | Declare whether this insurance company prices and approves a quotation with two persons or one. Does not permit pricing or approving. | _(no seeded role)_ |
| `gate.quotation.approve` | Approve a prepared price so the quotation is sent to the brokerage office, or return it to its preparer with a reason. Does not permit preparing a price. | _(no seeded role)_ |
| `gate.quotation.prepare` | Prepare the price of a quotation for a request sent to this insurance company and submit it for approval; extend a sent quotation's validity. Does not permit approving it. | _(no seeded role)_ |
| `gate.receivable.record` | Record what this insurance company received from a brokerage office for a policy it issued, withdraw an entry with a reason, and confirm to an office that its transfer arrived or say what differs. Does not permit issuing a policy. | _(no seeded role)_ |
| `gate.renewal-notice.send` | Send a brokerage office this insurance company's notice of whether it wishes to renew a policy it issued, with its terms. Does not permit issuing a policy. | _(no seeded role)_ |
| `gate.request.handle` | Handle a request sent to this insurance company: move its state, ask the office for information, write internal notes, decline with a reason. Does not permit preparing or approving a price. | _(no seeded role)_ |
| `gate.request.read` | Read the requests for quotes sent to this insurance company through the portal, and be notified of a new one. Does not permit moving or pricing a request. | _(no seeded role)_ |

## management-reporting — التقارير الإدارية  (13)

| Code | English description (stored) | Held by |
|---|---|---|
| `dashboard.claims.view` | View the Claims dashboard | BRANCH_DEPARTMENT_MANAGER, CLAIMS_OFFICER, EXECUTIVE_MANAGEMENT |
| `dashboard.compliance.view` | View the Compliance dashboard | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER, EXECUTIVE_MANAGEMENT |
| `dashboard.executive.view` | View the executive management dashboard | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT |
| `dashboard.financial.view` | View the Financial dashboard | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, FINANCE_COLLECTIONS_OFFICER |
| `dashboard.policy.view` | View the Policy dashboard | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, PLACEMENT_TECHNICAL_OFFICER, POLICY_CHECKING_OFFICER |
| `dashboard.sales.view` | View the Sales KPI dashboard | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT, SALES_RELATIONSHIP_OFFICER |
| `employee-performance.view` | View employee performance KPIs | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT |
| `insurer-performance.view` | View insurer performance scores | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT |
| `kpi-dashboard.view` | View the general KPI dashboard across every module | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT |
| `planning-export.generate` | Export portfolio/market data for strategic planning | EXECUTIVE_MANAGEMENT |
| `portfolio-analysis.view` | View portfolio analysis by line/insurer/segment/geography | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT |
| `profitability-analysis.view` | View profitability analysis (commission income vs. cost-to-serve) | EXECUTIVE_MANAGEMENT, FINANCE_COLLECTIONS_OFFICER |
| `sales-target.manage` | Set and revise sales targets per employee/team | BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT |

## pdpl — حماية البيانات الشخصية  (30)

| Code | English description (stored) | Held by |
|---|---|---|
| `consent-text.publish` | Write and edit this office's own consent text — its purpose, the categories of data it covers, and the parties the data may be shared with — which is what every customer is shown before they consent. There is no built-in text: each office writes its own. Editing never overwrites: every save publishes a NEW version, the previous version can no longer be changed or removed, and each consent recorded from then on points at the exact version that was shown to that customer. Until this office publishes a first version, consent cannot be recorded at any touchpoint and the staff are told to refer to their system administrator. It does NOT permit taking or withdrawing a consent, which is a separate code | OFFICE_ADMINISTRATOR |
| `consent.manage` | Capture/withdraw consent at a defined touchpoint | CLAIMS_OFFICER, DATA_PROTECTION_OFFICER, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `cross-border-transfer.approve` | Approve a cross-border personal-data transfer | DATA_PROTECTION_OFFICER |
| `data-sharing.approve` | Approve a third-party data-sharing request | DATA_PROTECTION_OFFICER |
| `data-sharing.request` | Request a one-off data share with a third party | CLAIMS_OFFICER, COMPLIANCE_OFFICER, FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `data-transfer.read` | Read the register of data transfers to insurance companies: each time a request for quotes was sent, to which company, for which customer, for what purpose, which categories of data it carried, who sent it and when, and the customer's consent the send relied on. A row is written only by the send itself; this permission does not permit sending, changing or deleting anything | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER |
| `dpia-assessment.manage` | Create a data-protection impact assessment, fill in the official form with its risks and measures, and close it for signature, after which its text no longer changes. | COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER |
| `dpia-assessment.read` | Open the data-protection impact assessments on the official form, with their risks, measures and signatures, and print them. It does not allow filling anything in. | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER |
| `dpia-assessment.sign` | Sign one row of the assessment's sign-off table with one's name, job and date. A person signs two rows only in an office that declared combined duties, and the assessment says so. | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER |
| `dpia.review` | Review a DPIA screening result / escalate to a Full DPIA | DATA_PROTECTION_OFFICER |
| `dpo-workspace.view` | View the DPO Workspace aggregate screen (consent, DSR, incident, DPIA, Legal Hold, cross-border transfer registers) | DATA_PROTECTION_OFFICER |
| `dsr.close` | Close a Data Subject Request (never closeable while a retention flag is open) | DATA_PROTECTION_OFFICER |
| `dsr.handle` | Work a DSR as its assigned DPO handler | DATA_PROTECTION_OFFICER |
| `dsr.log` | Log a Data Subject Request the same business day it is received | CLAIMS_OFFICER, COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER, FINANCE_COLLECTIONS_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `legal-hold.manage` | Place/review a Legal Hold | DATA_PROTECTION_OFFICER |
| `office-standard.manage` | Publish a standard or a procedure of the office in its own name, with its own date and the people who approved it, and see who acknowledged reading it. | COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER |
| `office-standard.read` | Read and print the office's standards and procedures, and acknowledge having read one. | BRANCH_DEPARTMENT_MANAGER, CLAIMS_OFFICER, COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER, FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `privacy-notice.notify` | See which customers have not yet been told of a changed privacy notice, and send it to them from the office's own mailbox. It does not permit writing or publishing a notice | COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER |
| `privacy-notice.publish` | Publish a version-controlled bilingual privacy notice | COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER |
| `privacy-notice.read` | Read the privacy notice applicable to a touchpoint (read-only; publishing is a separate permission) | CLAIMS_OFFICER, COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `privacy-report.issue` | Issue the office's privacy status report, which is due twice a year, from the indicators of its procedures, and read the earlier ones. | DATA_PROTECTION_OFFICER |
| `privacy-round.record` | Record the periodic rounds of the office's privacy standards — the monthly cabinet inspection and the yearly reviews — and check the samples the system picks. | COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER |
| `retention-schedule.confirm` | Confirm a retention period as Legal Counsel, stamping the date AND the actor. The CHECKER half: refused for whoever set the period, unless the office has declared merged duties — in which case the declaration is recorded against the row | COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER |
| `retention-schedule.read` | Read the office's retention schedule — each record category, its period and its legal basis (read-only) | BRANCH_DEPARTMENT_MANAGER |
| `retention-schedule.update` | Set a record category's retention period and its legal basis. The MAKER half of a maker/checker pair: whoever sets a period cannot also confirm it as Legal Counsel unless the office has declared merged duties, in which case the act is recorded | COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER |
| `retention.archive.retrieve` | Read a record that is in the BLOCKED retention phase — past the period its category was given, kept only to satisfy a statutory minimum, and otherwise out of every ongoing report and sweep. Retrieval is permitted on these bases and no others: a judicial request; an official audit by the Central Bank of Jordan; a request from the Anti-Money Laundering and Counter-Terrorist Financing Unit; or another legitimate reason that none of those covers, written out in the box. Each retrieval is recorded in an append-only register with the basis, who asked and for what, which cannot afterwards be edited or deleted. Holding this does NOT permit retrieval for the office's own purposes — that is the processing the block exists to prevent | COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER |
| `retention.dispose.approve` | Give final DPO approval on a disposal batch (checker side of dual control) | DATA_PROTECTION_OFFICER |
| `retention.dispose.nominate` | Nominate a disposal batch (maker side of dual control) | BRANCH_DEPARTMENT_MANAGER |
| `retention.extend` | Extend the retention of specific records past the period set for their category, on one of exactly three bases — a named legislative provision, a live legal hold or dispute, or the customer's explicit consent. Free text may accompany a basis; it may not BE one. Every extension is recorded in the register with which records, which basis, who, when and until when, so it can be justified from one place. Extending WITHOUT legislative cover and WITHOUT the customer's consent carries real liability under the PDPL, which is why the basis is a closed list rather than a field | COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER |
| `ropa.manage` | Maintain the Records of Processing Activities register | DATA_PROTECTION_OFFICER |

## provider — provider  (2)

| Code | English description (stored) | Held by |
|---|---|---|
| `provider.legal-value.declare` | Enter, for every office at once, a figure Instructions No. 9 of 2026 itself states — with its article, the printed page it was read on, and the date it takes effect — and correct one entered in error. Adding never edits: the figure in force is closed at the new one's effective date and kept, so an old transaction still computes at the value in force on its own day. A correction does not erase either: the wrong figure stays in the history marked as corrected, with who corrected it and when. Every office administrator is notified once of each change. It does NOT permit declaring a value the instrument defers to a decision the Central Bank has not issued — that is each office's own, under its own code | PLATFORM_OPERATOR |
| `provider.organization.deactivate` | Deactivate a brokerage office or an insurance company on the platform, or reactivate one. No deletion: the record and its history stay, a written reason is required, and both acts are audited | PLATFORM_OPERATOR |

## sla — مستويات الخدمة  (8)

| Code | English description (stored) | Held by |
|---|---|---|
| `calendar.working-week.declare` | Declare which days of the week this office rests, from a chosen date onwards — which is what every deadline counted in working days then skips. Declaring never overwrites: each declaration is a new dated link in a chain carrying who declared it and when, and a deadline already computed keeps the week that produced it, so an old date can still be explained. It does NOT permit adding a public holiday or changing how long any deadline is, which are separate codes | _(no seeded role)_ |
| `sla.holiday.create` | Add a public holiday to the business-day calendar every SLA deadline is counted against | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, EXECUTIVE_MANAGEMENT |
| `sla.policy.create` | Create an SLA policy — its duration, calendar and escalation stages | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, EXECUTIVE_MANAGEMENT |
| `sla.policy.deactivate` | Switch an SLA policy off so it stops applying, and switch a dormant one back on | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, EXECUTIVE_MANAGEMENT |
| `sla.policy.read` | View configured SLA policies and their source/provenance | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER, EXECUTIVE_MANAGEMENT, EXTERNAL_AUDITOR |
| `sla.policy.regulatory` | Change an SLA policy's source type and regulatory citation — i.e. whether the system claims the deadline is legally required | COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER |
| `sla.policy.update` | Correct an SLA policy's duration, calendar or escalation stages | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, EXECUTIVE_MANAGEMENT |
| `sla.timer.pause` | Pause and resume a running SLA clock, with a recorded reason | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER |

## supporting-operations — العمليات المساندة  (23)

| Code | English description (stored) | Held by |
|---|---|---|
| `bcp-dr.manage` | Manage Business Continuity / Disaster Recovery plans | COMPLIANCE_OFFICER, OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `declared-act.two-types.declare` | Add to an employee's approval a line of the other insurance type, so that one person works in both life and general insurance, after reading the article's text, writing a reason and acknowledging. It is kept in the declared-acts register. | BRANCH_DEPARTMENT_MANAGER, SYSTEM_SECURITY_ADMINISTRATOR |
| `deprovisioning.execute` | Execute the access de-provisioning checklist on an employment-status change | OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `document.create` | Upload a document and add a new version of one | CLAIMS_OFFICER, COMPLIANCE_OFFICER, FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `document.delete-override` | Logged privileged override to delete a document (deletion is disabled by default) | DATA_PROTECTION_OFFICER, SYSTEM_SECURITY_ADMINISTRATOR |
| `document.read` | View the document register, a document, and the classification summary | CLAIMS_OFFICER, COMPLIANCE_OFFICER, FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER |
| `dpa.approve` | Give High-tier DPO approval on a Data Processing Agreement | DATA_PROTECTION_OFFICER |
| `employee.create` | Create an employee (HR) record | BRANCH_DEPARTMENT_MANAGER, OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `employee.fitness.manage` | Record an employee's regulated capacity, residence and full-time work, qualifications, experience, exam and yearly declaration with their papers, and withdraw a mistaken entry with a written reason. The system gives no verdict of fitness; the Central Bank approves. | BRANCH_DEPARTMENT_MANAGER, SYSTEM_SECURITY_ADMINISTRATOR |
| `employee.fitness.read` | See, on an employee's file, the qualifications, experience, exam and yearly declaration recorded, the steps of the article that apply and what the file still lacks, and open the papers. It does not permit recording anything. | BRANCH_DEPARTMENT_MANAGER, SYSTEM_SECURITY_ADMINISTRATOR |
| `employee.hand-over` | See everything open in an employee's name — customers, requests, claims and complaints — and hand all of it to a colleague with a written reason, closing the account in the same step if wanted. | BRANCH_DEPARTMENT_MANAGER, SYSTEM_SECURITY_ADMINISTRATOR |
| `employee.national-id.reveal` | Reveal an employee's unmasked national ID with a written justification (Part 10.2 Highly Confidential; every reveal is an audited sensitive read) | COMPLIANCE_OFFICER |
| `employee.read` | View employee records and their licensing/training history | BRANCH_DEPARTMENT_MANAGER, OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `employee.update` | Correct an existing employee record | BRANCH_DEPARTMENT_MANAGER, OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `information-asset.manage` | Manage the ISO 27001 information asset inventory | COMPLIANCE_OFFICER, OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `job-title.manage` | Write the office's own list of job titles: add one, reword it, stop using it and bring it back. It does not change anyone's regulated capacity. | BRANCH_DEPARTMENT_MANAGER, SYSTEM_SECURITY_ADMINISTRATOR |
| `kb.publish` | Publish a knowledge-base article | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, PLACEMENT_TECHNICAL_OFFICER |
| `training.read` | See the training register: every employee's courses with their hours, and how many hours each still owes for the calendar year. It does not permit recording a course. | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER |
| `training.record` | Record a training course for an employee — professional (the fifteen hours a year), anti-money-laundering or security awareness — with its dates, hours, provider and certificate | BRANCH_DEPARTMENT_MANAGER, OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `vendor.create` | Register a vendor | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `vendor.deactivate` | Terminate a vendor and revoke its access | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `vendor.read` | View the vendor register, a vendor's record, and its data-share readiness | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER, OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |
| `vendor.update` | Correct a vendor record, set its risk tier, record an annual review, raise and sign a data-processing agreement | BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR |

---

## Measured, so the numbers are checkable

- **355** codes, **14** modules.
- **18** held by no seeded role; **145** held by exactly one.
- **0** have no stored English description.

Regenerate after any permission change. The sibling file `docs/permission-catalogue-for-descriptions.txt` is the one to TYPE INTO — it carries an `ar:` line per code and is regenerated without destroying what is already written there.
