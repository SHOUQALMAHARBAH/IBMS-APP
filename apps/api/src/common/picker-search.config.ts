/**
 * WHO MAY REACH A PICKER'S SEARCH ROUTE — one list per picker, and nowhere else.
 *
 * The owner's rule: **a picker's search route is gated on ANY OF the permissions of the screens that
 * use it.** It is a rule rather than a preference because the opposite was shipped twice, and both
 * times the symptom was a person stuck on a screen built for them:
 *
 * ✅ AND THAT RULE IS NOW RATIFIED AS A STANDING ONE — **OWNER DECISION 170** (28 November 2026),
 * in her own words: «أي حد معه صلاحية لازم ينفتح اله الاذن يشوف الموظفين … مش انه يكون اله بس صلاحية
 * و بعدها تطلعله فاضية». Its ruling 1 is this file's rule, for every module; ruling 2 says a
 * widening here is a ROUTE widening and ⛔ never a grant — no role receives a code, and the engineer
 * asserts BY NAME which roles the widened route admits; ruling 3 bounds what a widened route may
 * return to what the picker displays.
 *
 * ⟶ So the two paragraphs below stop being a local convention and become the citable rule. ⛔ And
 *   decision 131 is untouched beside it: the OFFICE still decides who holds the screen's own code,
 *   and 170 only says what that code opens once granted.
 *
 *   1. `GET /employees/search` was gated on `employee.national-id.reveal` — the narrowest code in the
 *      whole employee family, because revealing a national ID is the flow it was first built for.
 *      Measured on the seeded grid: that code is held by COMPLIANCE_OFFICER alone, while both screens
 *      that type an `employeeId` are gated on codes held by BRANCH_DEPARTMENT_MANAGER and
 *      EXECUTIVE_MANAGEMENT. **So an Executive could not find an employee**, on the employee
 *      performance screen, which is one of the two screens that exist for them.
 *   2. `GET /customers/search` was gated on `customer.read`. Right for nine of the ten roles that need
 *      it and wrong for the DATA_PROTECTION_OFFICER, who holds `dsr.log` and NOT `customer.read` —
 *      and `/dsr` is the screen whose whole purpose is theirs. Found by
 *      `scripts/measurements/picker-route-reachability.mjs` the day after that field shipped.
 *
 * ## Why a list and not a single code
 *
 * `PermissionsGuard` ORs its codes (`required.some`), so `@RequirePermissions(...CODES)` is exactly
 * "any one of these is enough" — which is what the rule says and what a route guard already means
 * here. That is the one place in this codebase where the guard's OR semantics are the behaviour wanted
 * rather than a trap: a screen loading several endpoints with `Promise.all` needs ALL of them and must
 * use `permissionRefusalAllOf`, but a route admitting a caller needs only one reason to admit them.
 *
 * ## Why the entity's OWN read code is in every list
 *
 * Each list opens with the obvious code (`insurer.read`, `policy.read`, `branch.read`, `user.manage`)
 * even where no screen's gate names it. A role that may read the register may obviously search it, and
 * leaving it out would create the inverse defect: a picker a register's own reader cannot use.
 *
 * ## Keeping this honest
 *
 * These arrays are the ROUTE side of a join, and the SCREEN side lives in
 * `scripts/measurements/picker-route-permissions.py` (read off all 102 screens). The reachability
 * script parses THIS file rather than carrying a copy, so a route widened here is reflected there and a
 * second copy cannot drift. Re-run both after adding a screen that types an entity id:
 *
 *     python scripts/measurements/picker-route-permissions.py
 *     npx dotenv -e .env -- node scripts/measurements/picker-route-reachability.mjs
 *
 * A code added here that no screen needs is not caught by anything, deliberately — widening a picker is
 * a judgement about who may search a register, and a guard that refused it would refuse the entity's
 * own read code above.
 *
 * ✅ AND THE CLAIM PICKER WAS ADDED TO BOTH MAPS IN THE COMMIT THAT BUILT IT (decision 170), which
 * took the report from **33 (picker, screen) pairs to 35, 0 stuck** — the second new pair being
 * `/complaints` under the USER picker, which it had never been listed under even though that screen
 * now names the officer a complaint is assigned to.
 *
 * ⚠️ That is the OPPOSITE of what `DOCUMENT_SEARCH_CODES` below records, and the difference is worth
 *   knowing: the document route is DELIBERATELY narrow, so a screen-side entry for it would print a
 *   permanent stuck row with nowhere to say it is decided — which is how a correct refusal gets
 *   "fixed" by widening. The claim route has no such narrowness: every `complaint.log` holder reaches
 *   it, so the entry reports `ok` and the join is VISIBLE rather than defended by tests alone.
 */

/**
 * `GET /customers/search` — `/dsr` is why `dsr.log` is here. See the header.
 *
 * ## `consent.manage` IS HERE BY THE RULE, AND IT WIDENS THE ROUTE TO NOBODY TODAY
 *
 * `/consent` renders the customer picker (`EntitySearch kind="customer"`, the `ownerId` field when
 * the chosen owner kind is a customer) and the whole screen is gated on `consent.manage`. By the
 * rule at the top of this file the code belongs in this list, so it is in it.
 *
 * **Measured before adding it, and the effect is zero on the seeded grid**: `consent.manage` is held
 * by CLAIMS_OFFICER, DATA_PROTECTION_OFFICER, PLACEMENT_TECHNICAL_OFFICER and
 * SALES_RELATIONSHIP_OFFICER, and every one of those already reaches this route — three through
 * `customer.read` and the DPO through `dsr.log`. So this closes the rule's gap for a CUSTOM office
 * role holding only `consent.manage`, and changes nothing for any seeded role. It is stated rather
 * than left to be rediscovered, because "the screen's reader is refused at the gate" was the premise
 * this was added under and that premise is false here — the DPO's `/consent` picker was emptied by
 * the OWNER FILTER beneath the gate, which is what the grant in `20261213100000` lifts.
 *
 * ## AND THE CODE WAS IN THE WRONG LIST — reported, not silently moved
 *
 * `consent.manage` is also in `USER_SEARCH_CODES` below, whose own comment counts `/consent` among
 * "the five screens that name an OWNER of something ... a consent record". Measured: `/consent`
 * contains exactly ONE `EntitySearch` and its kind is `customer`. There is no user picker on that
 * screen, so the code has been gating the USER route for a control that does not exist there while
 * being absent from the route for the control that does.
 *
 * `scripts/measurements/picker-route-permissions.py` reports the same misclassification from the
 * screen side — it keys on FIELD NAMES (`ownerUserId`, `ownerId`, ...) and so files `/consent`'s
 * `ownerId` under USER — which is why `picker-route-reachability.mjs` prints `ok consent` under the
 * USER picker and lists no `/consent` row under CUSTOMER at all. **It is not removed from
 * `USER_SEARCH_CODES` here**: narrowing a live route is a decision about who may search the office's
 * staff list, and it is not one a correction to a neighbouring list gets to make.
 */
export const CUSTOMER_SEARCH_CODES = [
  'customer.read',
  'dsr.log',
  'consent.manage',
  'opening-balance.record',
  // MODULE 8 — a cheque names the customer it came from.
  'cheque.record',
] as const;

/**
 * `GET /employees/search` — the route that could not be reached by either screen that needs it.
 *
 * Widening this discloses nothing new: the result carries five fields (id, both name forms, job title,
 * still-employed) and no national ID, and `employee-search-narrowness.inventory.spec.ts` fails if a
 * sixth arrives. The reveal itself stays on `employee.national-id.reveal` at its own route.
 */
export const EMPLOYEE_SEARCH_CODES = [
  'employee.national-id.reveal',
  'employee-performance.view',
  'insurer-performance.view',
] as const;

/** `GET /insurers/search` — six dashboard/report screens type an `insurerId`. */
export const INSURER_SEARCH_CODES = [
  'insurer.read',
  'commission-rate.manage',
  'dashboard.claims.view',
  'dashboard.financial.view',
  'dashboard.policy.view',
  'dashboard.sales.view',
  'insurer-performance.view',
  'opening-balance.record',
  // MODULE 8 — a cheque written to an insurer, and another movement of the trust account.
  'cheque.record',
  'trust-account.manage',
  // Closing stage 1 — the insurer a finished application is handed to.
  'office-application.fill',
] as const;

/**
 * `GET /policies/search` — `/documents` types TWO required `policyId` fields, so that screen cannot be
 * used at all without pasting a uuid.
 *
 * ## 🔴 `workflow-history.read` ADDED BY OWNER DECISION 197 (message 71 item 6), AND THE OLD
 * ##    REASON FOR LEAVING IT OUT NAMED THE WRONG CODES
 *
 * `/audit-trail`'s workflow-history section asks WHICH record's history to show, and that field was
 * a typed uuid. The reason recorded against fixing it was that «NEITHER role that can read this
 * screen holds `policy.read`, `claim.read` or `lead.list.read`» — true of those three codes, and
 * the wrong question. Decision 170 ruling 1 is that the SCREEN'S OWN permission opens the search
 * the screen needs, and this section's own permission is `workflow-history.read`.
 *
 * **MEASURED OFF THE FIXTURE GENERATED FROM A DATABASE SEEDED FROM NOTHING.** Admitted set before:
 * BRANCH_DEPARTMENT_MANAGER, CLAIMS_OFFICER, COMPLIANCE_OFFICER, EXECUTIVE_MANAGEMENT,
 * FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER, POLICY_CHECKING_OFFICER,
 * SALES_RELATIONSHIP_OFFICER (eight). After: those eight plus EXTERNAL_AUDITOR (nine).
 * `route-role-reach.spec.ts` computes both sets off the seeded grid and pins them BY NAME.
 *
 * ⚠️ AND THE COMPLIANCE OFFICER ALREADY REACHED THIS ROUTE, through `document.read` — so for one
 * of the two readers of that screen the picker was being withheld from somebody who could already
 * reach the route behind it. That is the sharper half of the finding.
 *
 * ⛔ A ROUTE WIDENING, NEVER A GRANT (ruling 2): no role received a code.
 *
 * ⚠️ RULING 3 BOUNDS IT to what the picker DISPLAYS, and `PolicyPickerResult` is pinned by
 * `policy-search-narrowness.inventory.spec.ts`. ⛔ This is NOT the `DOCUMENT_SEARCH_CODES` case and
 * must not be read as overturning it: that refusal rests on a different and stronger ground — a
 * document chooser is a DIRECTORY of every KYC pack and incident report in the office — where a
 * policy picker shows a policy number and a customer name an auditor already reads in the log.
 */
export const POLICY_SEARCH_CODES = [
  'policy.read',
  'document.read',
  'workflow-history.read',
  /*
   * 🔴 ADDED FOR WALK FINDING K2 — OWNER DECISION 170 RULING 1, AGAIN AND FOR THE SAME REASON.
   *
   * A claim is notified AGAINST A POLICY. The claims officer holds `claim.notify` and does NOT
   * hold `policy.read`, so the one field the notification form needs was a search they could not
   * reach — measured 22 December 2026: every route to raising a claim was dead, and this was the
   * last of the four. The screen's own permission opens the search the screen needs.
   *
   * ⛔ A ROUTE WIDENING, NEVER A GRANT (ruling 2): no role received a code.
   */
  'claim.notify',
] as const;

/**
 * 🔴 WHOSE POLICIES THE PICKER SHOWS — THE HALF THAT REACHING THE ROUTE DOES NOT SETTLE.
 *
 * ## THE DEFECT THIS CONSTANT IS, measured 2026-12-22
 *
 * `PolicyService.searchForPicker` filters to the actor's OWN customers unless they hold
 * `policy.all-owners.read`. ⚠️ **So a role that reaches the route and owns no customers gets an
 * empty answer for every term, for ever** — which reads on screen as «لا توجد وثيقة مطابقة» for a
 * policy number that is sitting in the office's book. The coordinator searched
 * `POL-A-2026-0014` by number AND by its customer's name and got that sentence both times.
 *
 * ⟶ Adding `claim.notify` to the codes above alone would have fixed NOTHING. The picker would
 *   have opened and stayed empty, which is worse than a refusal: a refusal says who to ask.
 *
 * ## ⛔ WHY THIS IS A SET AND NOT «lift the filter for everyone who reaches the route»
 *
 * The owner filter is right for `policy.read`: a sales officer must not browse another officer's
 * book from a picker any more than from the list. What is being said here is narrower — **these
 * acts are office-wide by their nature**, so their picker is too:
 *
 *   `policy.all-owners.read`  the code that already means exactly this.
 *   `claim.notify`            a claims officer handles whichever customer's claim arrives; the
 *                             book they work is the OFFICE's, and they own none of it.
 *
 * ⚠️ AND RULING 3 BOUNDS IT TO WHAT THE PICKER DISPLAYS — policy number, customer legal name,
 * insurance line, status — pinned by `policy-search-narrowness.inventory.spec.ts`. A claims
 * officer reads all four of those on the claims queue they already work.
 *
 * ⛔ AND IT CHANGES NOTHING ABOUT `GET /policies` (the LIST), which returns the whole record and
 * keeps its owner filter. The two are different questions and this is the picker's answer only.
 */
export const POLICY_SEARCH_OFFICE_WIDE_CODES = [
  'policy.all-owners.read',
  'claim.notify',
] as const;

/**
 * `GET /admin/users/search` — the screens that name a PERSON against a record: the five that name an
 * OWNER of something (an information asset, a licence, a payment channel, a consent record, a sales
 * target) plus `/complaints`, which names the officer a complaint is ASSIGNED to.
 *
 * Narrower in CONTENT than `GET /admin/users`, not merely in filtering: a name and an id, no email and
 * no role list. The precedent is `GET /audit-trail/actors`, whose own comment explains why an email
 * beside every actor would put a contact list in front of a read-only auditor for no gain. Here the
 * same reasoning applies to five screens' worth of readers.
 *
 * ## `complaint.log` IS HERE BY DECISION 170, AND IT WIDENS THE ROUTE TO NOBODY TODAY
 *
 * `/complaints` assigns a complaint to the person who will handle it, which is the owner's own
 * example («Laila logs a complaint about a delayed claim and must assign it to Samer»). That field
 * used to be a typed `responsibleEmployeeUserId`; it is `EntitySearch kind="user"` now, so the
 * screen's own code belongs in this list by ruling 1.
 *
 * **MEASURED BEFORE ADDING IT, AND THE EFFECT ON THE SEEDED GRID IS ZERO.** All five
 * `complaint.log` holders already reach this route, and every one of them by a DIFFERENT code:
 *
 *   | role                        | already admitted by                                              |
 *   |-----------------------------|------------------------------------------------------------------|
 *   | BRANCH_DEPARTMENT_MANAGER   | `dashboard.sales.view`                                            |
 *   | CLAIMS_OFFICER              | `consent.manage`                                                  |
 *   | COMPLIANCE_OFFICER          | `information-asset.manage`, `compliance-calendar.manage`, `license.manage` |
 *   | FINANCE_COLLECTIONS_OFFICER | `payment-channel.read`                                            |
 *   | SALES_RELATIONSHIP_OFFICER  | `consent.manage`, `dashboard.sales.view`                          |
 *
 * So this closes the rule's gap for a CUSTOM office role holding `complaint.log` ALONE — which
 * decision 131 makes the ordinary case, since a new office starts with the office-administrator role
 * and defines the rest itself — and changes nothing for any seeded role. It is stated rather than
 * left to be rediscovered, exactly as `consent.manage` is above: "the screen's reader is refused at
 * the gate" is NOT the premise here, and a reader who assumed it was would go looking for a defect
 * that is not there.
 *
 * ⚠️ AND NOTHING ON THE SEEDED GRID NOTICES IF IT IS REMOVED AGAIN, which is why the assertion that
 *   defends it is `route-role-reach.spec.ts`'s CONSTRUCTED one-code role rather than its role-set
 *   row — the row is identical before and after.
 *
 * ⛔ AND IT IS A ROUTE WIDENING, NEVER A GRANT (decision 170 ruling 2). No role receives a code and
 *   decision 131 is untouched: the OFFICE still decides who holds `complaint.log`.
 */
export const USER_SEARCH_CODES = [
  'user.manage',
  'consent.manage',
  'information-asset.manage',
  'payment-channel.read',
  'compliance-calendar.manage',
  'license.manage',
  'dashboard.sales.view',
  'complaint.log',
  // Whoever takes a data subject's request on, chosen by the one handling it.
  'dsr.handle',
  // The responsible employee, in the lists of whoever sees other people's customers.
  'customer-file.all-owners.read',
] as const;

/**
 * `GET /admin/branches/search` — eleven screens filter by branch, which is the widest of the six.
 *
 * `GET /admin/branches` already exists and returns the office's whole branch list, gated on
 * `branch.read`. This route exists anyway rather than widening that one, because the two answer
 * different questions: the list is an administrative register of every branch including deactivated
 * ones, and a filter control wants the active ones by name. Widening the register's gate to ten codes
 * would hand nine roles an administrative screen's data to serve a dropdown.
 */
export const BRANCH_SEARCH_CODES = [
  'branch.read',
  'dashboard.claims.view',
  'dashboard.compliance.view',
  'dashboard.executive.view',
  'dashboard.financial.view',
  'dashboard.policy.view',
  'dashboard.sales.view',
  'employee.read',
  'insurer-performance.view',
  'user.manage',
] as const;

/**
 * `GET /documents/search` — `document.read` ALONE, and that is a DELIBERATE DEPARTURE from the rule at
 * the top of this file. Read this before "fixing" it.
 *
 * ## What the house rule would say, and why it is overruled here
 *
 * The screen that types a `documentId` is `/audit-trail`, whose document-history section is gated on
 * `document-history.read`. So the rule as written would produce
 * `['document.read', 'document-history.read']`, and the EXTERNAL_AUDITOR — who holds the history
 * code and not `document.read` — is therefore refused this route. That is the shape of the exact
 * defect the rule exists to catch, and here it is the decision.
 *
 * **AND `picker-route-reachability.mjs` DOES NOT SEE IT, which I asserted the opposite of before
 * measuring.** Run today it prints SIX picker sections — customer, employee, insurer, policy, user,
 * branch — no DOCUMENT section at all, and `33 (picker, screen) pairs checked, 0 stuck`. The reason
 * is its SCREEN side: `picker-route-permissions.py` lists `documents -> policyId, summaryPolicyId`
 * and has no entry for a `documentId` typed on `/audit-trail`, so the pair that would be reported
 * does not exist. (The `ok documents` line in that output belongs to the POLICY picker.)
 *
 * **SO THIS DEPARTURE IS DEFENDED BY TESTS AND NOT BY THAT MEASUREMENT**, which is weaker than I
 * first wrote and is the honest state: `picker-search-gates.e2e-spec.ts` asserts the 403 and the
 * auditor's surviving id lookup, and `audit-trail.spec.ts` asserts the chooser's absence on screen.
 * **DO NOT ADD THE SCREEN-SIDE ENTRY WITHOUT AN EXEMPTION MECHANISM FIRST** — neither script has
 * one (measured: no `DECLARED`, `exempt` or allow-list in either), so the entry would print a
 * permanent stuck row with nowhere to say it is decided, and a permanent finding is how a correct
 * refusal gets 'fixed' by widening. Register entry 115.
 *
 * **It is not that defect. It is owner decision 41, and the absence is the decision.** Measured off the
 * seeded grid: `document-history.read` is held by COMPLIANCE_OFFICER and EXTERNAL_AUDITOR; `document.read`
 * by SALES, PLACEMENT, CLAIMS, FINANCE and COMPLIANCE_OFFICER. Adding the history code here would hand a
 * read-only auditor a NAME SEARCH over every document in the office — every KYC pack, every incident
 * report, every disposal batch's evidence — when what that role is entitled to is the history of a
 * document it already has the id of. A chooser is a directory; an id lookup is not.
 *
 * So the EXTERNAL_AUDITOR gets no chooser and keeps the TYPED FIELD — and not an inbound link,
 * which is a correction to what this comment first said: `/documents` is gated on `document.read`,
 * so that role cannot open the register a link would come from. What it does have is the audit-log
 * table on the SAME screen, whose Entity column renders `Document <id>` rows an auditor can carry
 * into the field below. And
 * `document-search-role-reach.e2e-spec.ts` asserts BOTH halves by name: refused the chooser, still able
 * to read a document's history by id. **The absence is asserted, not worked around.**
 *
 * ## The one thing not to do
 *
 * Do not widen this list to make a reachability report go quiet. The report is correct about the fact
 * and wrong about the remedy, and that is why this paragraph is longer than the array.
 */
export const DOCUMENT_SEARCH_CODES = ['document.read'] as const;

/**
 * `GET /claims/search` — the DISPUTED CLAIM on `/complaints`, which was the last typed identifier on
 * that screen.
 *
 * The owner's example is the whole of it: «Laila logs a complaint about a delayed claim and must
 * assign it to Samer.» A complaint about a delayed claim has to NAME that claim, and the field asked
 * for a uuid.
 *
 * ## `complaint.log` IS HERE BY DECISION 170, AND HERE IT IS NOT A NO-OP
 *
 * This is the case that distinguishes 170 from a tidy-up. `/complaints` is gated on `complaint.log`,
 * and measured on the seeded grid the claim read codes alone REFUSE TWO of that code's five holders:
 *
 *   | role                        | `claim.read` | `claim.all-owners.read` | reached before? |
 *   |-----------------------------|--------------|-------------------------|-----------------|
 *   | BRANCH_DEPARTMENT_MANAGER   | yes          | yes                     | yes             |
 *   | CLAIMS_OFFICER              | yes          | yes                     | yes             |
 *   | SALES_RELATIONSHIP_OFFICER  | yes          | no                      | yes             |
 *   | COMPLIANCE_OFFICER          | **no**       | **no**                  | **NO**          |
 *   | FINANCE_COLLECTIONS_OFFICER | **no**       | **no**                  | **NO**          |
 *
 * And both of those are roles that log complaints about delayed claims for a living. Admitted set
 * before: BRANCH_DEPARTMENT_MANAGER, CLAIMS_OFFICER, EXECUTIVE_MANAGEMENT, SALES_RELATIONSHIP_OFFICER
 * (four). After: those four plus COMPLIANCE_OFFICER and FINANCE_COLLECTIONS_OFFICER (six).
 * `route-role-reach.spec.ts` computes both sets off the seeded grid and pins them BY NAME.
 *
 * ⛔ A ROUTE WIDENING, NEVER A GRANT (ruling 2). ⚠️ And in a REAL NEW OFFICE this route admits
 *   NOBODY either way — the office-administrator role decision 131 ships holds neither claim read
 *   code nor `complaint.log` — so the complaints screen itself is unreachable there until the office
 *   grants its own role the code, which is precisely the custom-role case 170 exists for.
 *
 * ## RULING 3 IS LOAD-BEARING HERE MORE THAN ANYWHERE ELSE
 *
 * A `Claim` row carries HIGHLY_CONFIDENTIAL narrative — `causeOfLoss`, the adjuster's findings, a
 * third party's encrypted contact details, and on a medical line the loss description IS medical
 * detail. Ruling 3 bounds a widened route to what the picker DISPLAYS, and what this picker displays
 * is the claim number, the customer's name and the loss date: `ClaimPickerResult` has exactly four
 * fields and `claim-search-narrowness.inventory.spec.ts` fails if a fifth arrives.
 *
 * It matches on a SUBSET of what it shows, too. The claims QUEUE additionally matches the insurer
 * reference and the policy number, and that is right there because those columns are on that screen;
 * a picker that matched them would return rows for a reason its reader cannot see.
 */
/*
 * 🔴 `workflow-history.read` ADDED BY OWNER DECISION 197 (message 71 item 6) -- the same
 * correction as `POLICY_SEARCH_CODES` above and for the same reason: `/audit-trail`'s
 * workflow-history field asked for a typed uuid, and the recorded reason for leaving it named
 * `claim.read` rather than the section's OWN code.
 *
 * **MEASURED**: admitted set before was the six named above; after, those six plus
 * EXTERNAL_AUDITOR (seven). COMPLIANCE_OFFICER already reached it through `complaint.log`.
 * `route-role-reach.spec.ts` pins both sets BY NAME. ⛔ A route widening, never a grant.
 *
 * ⚠️ RULING 3 MATTERS MORE HERE THAN ANYWHERE, as the paragraph above says: a `Claim` row carries
 * HIGHLY_CONFIDENTIAL narrative, and what this picker shows is four fields -- the claim number, the
 * customer's name and the loss date -- pinned by `claim-search-narrowness.inventory.spec.ts`.
 */
export const CLAIM_SEARCH_CODES = [
  'claim.read',
  'claim.all-owners.read',
  'complaint.log',
  'workflow-history.read',
] as const;

/**
 * `GET /vendors/search` — the DATA-SHARING vendor on `/data-sharing-approvals`, which was the LAST
 * typed entity identifier left in the product.
 *
 * Measured in message 57 §4 and re-measured here: of the four fields that message named, three were
 * already `EntitySearch` (`/documents` twice, `/insurer-performance` once) and the audit trail's
 * three are each a different kind of gap that must not be closed. This was the one remaining field
 * with no picker — and it had no route, no code list and no `vendor` `EntityKind` to point at.
 *
 * ## `data-sharing.request` IS HERE BY DECISION 170, AND IT IS THE CLEAREST NON-NO-OP YET
 *
 * `/data-sharing-approvals` asks for the vendor a data share is requested WITH, and the request form
 * is gated on `data-sharing.request`. Measured on the seeded grid, `vendor.read` alone refuses FOUR
 * of that code's five holders:
 *
 *   | role                        | `vendor.read` | `data-sharing.request` | reached before? |
 *   |-----------------------------|---------------|------------------------|-----------------|
 *   | COMPLIANCE_OFFICER          | yes           | yes                    | yes             |
 *   | CLAIMS_OFFICER              | **no**        | yes                    | **NO**          |
 *   | FINANCE_COLLECTIONS_OFFICER | **no**        | yes                    | **NO**          |
 *   | PLACEMENT_TECHNICAL_OFFICER | **no**        | yes                    | **NO**          |
 *   | SALES_RELATIONSHIP_OFFICER  | **no**        | yes                    | **NO**          |
 *
 * So four of the five roles whose job includes requesting a data share could not find the vendor they
 * were requesting it with — «مش انه يكون اله بس صلاحية و بعدها تطلعله فاضية» applied to a field that
 * instead asked them for a uuid. Admitted set before: BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER,
 * DATA_PROTECTION_OFFICER, OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR (five). After: those
 * five plus CLAIMS_OFFICER, FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER and
 * SALES_RELATIONSHIP_OFFICER (nine). `route-role-reach.spec.ts` computes both sets off the seeded
 * grid and pins them BY NAME.
 *
 * ⛔ A ROUTE WIDENING, NEVER A GRANT (ruling 2). No role receives a code and decision 131 is
 *   untouched: the OFFICE still decides who holds `data-sharing.request`.
 *
 * ⚠️ AND `data-sharing.approve` IS DELIBERATELY NOT HERE. Its one holder is the
 *   DATA_PROTECTION_OFFICER, who already arrives on `vendor.read` — so adding it would widen the
 *   admitted set by nobody, in either the seeded grid or a real new office, and a code in a gate list
 *   that can never decide anything is a line a later reader has to re-derive. The approver reaches
 *   the picker; they reach it on the register's own read code.
 *
 * ⚠️ IN A REAL NEW OFFICE this route admits exactly ONE role either way — the office-administrator
 *   role decision 131 ships holds `vendor.read` and NOT `data-sharing.request`. So the widening is
 *   invisible there, which is correct: an office that has not yet defined a role for data sharing has
 *   nobody to be stuck.
 *
 * ## RULING 3: WHAT THE ROUTE MAY RETURN
 *
 * A `Vendor` row carries `riskTier` — the office's own risk assessment of a counterparty, assigned
 * before any data is shared — plus `annualReviewDueAt`, `accessRevokedAt` and
 * `terminationDataReturnConfirmedAt`. None of those is what tells two vendors apart, and the risk
 * tier is an internal judgement about a company rather than a label on it. Ruling 3 bounds a widened
 * route to what the picker DISPLAYS, which is the NAME and the TYPE: `VendorPickerResult` has exactly
 * three fields and `vendor-search-narrowness.inventory.spec.ts` fails if a fourth arrives.
 */
export const VENDOR_SEARCH_CODES = [
  'vendor.read',
  'data-sharing.request',
] as const;

/**
 * The floors, per picker, because the floor is a judgement about how much of THAT set one keystroke may
 * return and not a constant to be shared.
 *
 * Customers are three (the book is the whole business). Employees are two (tens of people). The four
 * added here are ONE, and the reason is the same one the audit-actor picker gives: a branch list is a
 * handful of rows, an insurer list is the market the office already works with, and a floor on a set
 * that small refuses a short name for no gain. The POLICY floor is three — a policy book is the one set
 * among these that is as large as the customer book, and for the same reason.
 *
 * DOCUMENT is three, for the same reason as the policy book and more so: the register holds every
 * version of every file this office has ever attached to a customer, a policy or a claim, so it is the
 * largest set of the eight.
 *
 * CLAIM is three, and NOT because the set is large — a claims book is a small fraction of a policy
 * book. It is three because MEMBERSHIP of this set is itself the disclosure: a row says "this
 * customer has made a claim", and two of the roles this route admits (COMPLIANCE_OFFICER,
 * FINANCE_COLLECTIONS_OFFICER) reach it on `complaint.log` rather than on any claim read code. A
 * one-character floor over a set like that is a browse, which is the owner's own condition 1.
 */
/**
 * `GET /insured-persons/search` — decision 232 ruling 2. `/consent` records an insured person's
 * consent and `/retention-disposal` places a legal hold on one; both asked for the internal id.
 * `customer.360-view.read` already lists a customer's insured persons.
 */
export const INSURED_PERSON_SEARCH_CODES = [
  'customer.360-view.read',
  'consent.manage',
  'legal-hold.manage',
] as const;

/** `GET /leads/search` — decision 232 ruling 2: `/consent` records a lead's marketing consent. */
export const LEAD_SEARCH_CODES = ['lead.list.read', 'consent.manage'] as const;

export const PICKER_MIN_CHARS = {
  // Three of a NAME. A customer number is whole at one digit and names one customer, so it is
  // answered below this floor (owner decision 240/8).
  customer: 3,
  employee: 2,
  insurer: 1,
  policy: 3,
  user: 1,
  branch: 1,
  document: 3,
  claim: 3,
  /*
   * VENDOR is TWO. An office's vendor register is tens of counterparties — smaller than its staff
   * list and far smaller than its customer book — so three characters would refuse a short company
   * name for no gain, and one would make the field a browse of the whole register (the owner's own
   * condition 1). Two is the employee floor, for a set of the same order.
   */
  vendor: 2,
  insuredPerson: 3,
  lead: 3,
} as const;

/**
 * How many rows each picker returns. Bounded with no unfiltered mode anywhere — the owner's condition 2.
 *
 * Ten for a customer, because that list is read at a glance and a scrollable one is a page of the book.
 * Twenty-five for the four small sets, where the bound is a backstop rather than the control: an office
 * has tens of branches and tens of insurers, so a search that matched most of them is still a short
 * list and the number exists to stop a pathological term returning everything.
 *
 * TWENTY-FIVE for a document, where the bound is doing real work rather than backstopping: file names
 * repeat heavily by nature ("policy.pdf" against forty policies), so the thing that tells two matches
 * apart is the category and the version beside the name, and a list cut to ten would often cut inside
 * one customer's own file.
 *
 * Twenty-five for a claim, and the bound is a backstop again: a search by claim number matches at most
 * one row, and a search by customer name matches that customer's claims — a handful. The number is
 * there to stop a two-character-past-the-floor term returning the book.
 */
export const PICKER_MAX_RESULTS = {
  customer: 10,
  employee: 25,
  insurer: 25,
  policy: 25,
  user: 25,
  branch: 25,
  document: 25,
  claim: 25,
  /* Twenty-five for a vendor, a backstop rather than the control: a register of tens of rows cannot
   * return more than itself, and the number exists to stop a two-character term returning all of it
   * as a list nobody reads. */
  vendor: 25,
  insuredPerson: 25,
  lead: 25,
} as const;
