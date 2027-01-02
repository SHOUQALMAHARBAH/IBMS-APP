import { describe, expect, it } from 'vitest';
import {
  buildMatrix,
  codesOfRow,
  familyOf,
  grantedInModule,
  verbOf,
} from './permission-matrix';
import { machineNameProblem, toMachineName } from './role-name';
import { PERMISSION_CATALOGUE } from '../../e2e/fixtures/role-permissions';

/**
 * The catalogue fixture is generated from the seeded database (`npm run db:fixture:permissions`),
 * so these assertions run against the REAL catalogue rather than a hand-written sample — the count is
 * pinned in the test below rather than quoted here, because a figure in a comment is the half that
 * rots. That is
 * deliberate: the owner asked for the rule to be checkable rather than the number trusted, and
 * pinning the counts here means ADDING A PERMISSION FAILS THIS TEST instead of quietly changing
 * what the screen shows.
 */
describe('the permission matrix is derived from the catalogue, not hard-coded', () => {
  const matrix = buildMatrix(PERMISSION_CATALOGUE);

  it('covers every OFFICE-SCOPED code exactly once, and no PLATFORM code at all', () => {
    const covered = matrix.flatMap((m) => m.rows.flatMap(codesOfRow)).sort();
    /*
     * MODULE 0 ITEM (j)'s GAP CLOSURE narrowed this from "every code" to "every OFFICE-scoped
     * code". This screen is the OFFICE role builder, and a PLATFORM code reaches across offices, so
     * offering one would invite an administrator to tick a box the server then refuses.
     *
     * Both halves are asserted. The first alone would pass against a matrix that dropped a code for
     * any reason; the second names the property — the platform codes are ABSENT, not merely
     * uncounted.
     */
    const officeScoped = PERMISSION_CATALOGUE.filter(
      (p) => p.scope !== 'PLATFORM',
    ).map((p) => p.code);
    const platform = PERMISSION_CATALOGUE.filter(
      (p) => p.scope === 'PLATFORM',
    ).map((p) => p.code);
    expect(covered).toEqual([...officeScoped].sort());
    expect(
      platform.length,
      'no code in the catalogue is PLATFORM-scoped, so this check is vacuous — item (j) made `provider.office-state.read` the first one.',
    ).toBeGreaterThan(0);
    for (const code of platform) {
      expect(
        covered,
        `${code} is PLATFORM-scoped and appears in the OFFICE role matrix. It reaches across offices and the server refuses granting it to a brokerage office, so the screen must not offer it.`,
      ).not.toContain(code);
    }
    // No code may appear in two rows: a permission granted from two controls is a permission whose
    // state the screen cannot show honestly.
    expect(new Set(covered).size).toBe(covered.length);
  });

  it('groups into the 13 modules the catalogue declares', () => {
    /* ⚠️ 12 → 13 ON 2026-12-24 — `insurer-portal`, module 19's seven company codes. */
    expect(matrix.length).toBe(13);
    expect(matrix.map((m) => m.module)).toEqual(
      [...matrix.map((m) => m.module)].sort(),
    );
  });

  it('applies five states to exactly the CRUD-shaped families, and a toggle to the rest', () => {
    const crud = matrix.flatMap((m) => m.rows.filter((r) => r.kind === 'crud'));
    const toggles = matrix.flatMap((m) =>
      m.rows.filter((r) => r.kind === 'toggle'),
    );

    // THE MEASURED SHAPE. If a permission is added, one of these numbers changes and this test
    // fails — which is the alarm, not an inconvenience. Re-measure and update deliberately.
    // Recomputed after four-action Phase 1: four umbrellas became 14 successors and two ride-along
    // actions got their own codes. 194 -> 206. The previous pins were 194 / 15 / 35 / 159 and this test
    // FAILED on them, which is the alarm working — twice now, for the same reason. Not loosened, not a
    // range, not read from the source it checks.
    //
    // The interesting movement is 35 -> 51 five-state codes against 159 -> 155 toggles: splitting an
    // umbrella does not just add rows, it MOVES codes out of the toggle list into a family. That is the
    // scheme becoming visible on the screen, which is the point of it.
    //
    // 216 -> 217 (IMPROVEMENTS § 3.14: `customer.update`, so a customer's contact details can be
    // corrected at all). This one CREATES a family: `customer` had only `customer.create` as a CRUD verb
    // and was therefore a toggle, and two verbs is the threshold — so families go 20 -> 21, family codes
    // 56 -> 58 (create AND update), and toggles 160 -> 159 because `create` moved out of that list.
    // `customer.bulk-import` stays a toggle; it is not one of the seven CRUD verbs.
    //
    // 213 -> 216 (four-action Phase 4, second umbrella, owner-ruled: `sla.policy.manage` becomes
    // `.create` / `.update` / `.deactivate` PLUS `sla.holiday.create`). Four successors for one umbrella
    // because it gated two ENTITIES — SLA policies and the business-day holiday calendar — which is
    // `insurer.relationship.manage`'s case, not `payment-channel.manage`'s.
    //
    // The families count does NOT move: `sla.policy` was ALREADY a family, because `.read` and `.manage`
    // are both CRUD verbs and two is the threshold. It grows from 2 members to 4. And `sla.holiday.create`
    // is a lone CRUD verb in its own family, so it lands in the TOGGLE list — the mirror of what
    // `payment-channel` did one commit ago, where a toggle became a family. Same rule, opposite direction,
    // which is why the four numbers are pinned separately rather than as one total.
    //
    // 211 -> 213 (four-action Phase 4: `payment-channel.manage` becomes `.read` / `.create` /
    // `.deactivate`). This one MOVES A ROW BETWEEN THE TWO LISTS, which is the movement worth reading:
    // the umbrella was a TOGGLE, because `familyOf` gave it the family `payment-channel` with exactly one
    // member and one CRUD verb is not a family. Three members with three CRUD verbs qualifies, so
    // families go 19 -> 20, family codes 51 -> 54, and toggles go 160 -> 159 — one fewer toggle out of a
    // split that added two codes. That arithmetic is the scheme working, and it is why these four numbers
    // are pinned separately rather than as one total.
    //
    // 210 -> 211 (Part 4 step 4: `duty-segregation.mode.declare` — the office administrator declaring
    // whether this office separates the two halves of a maker/checker pair). A TOGGLE, like the four
    // discard codes below: declaring a governance posture is not a point on the
    // none/read/write/delete/full scale.
    //
    // 206 -> 210 (Class B piece 1: `policy.discard`, `claim.discard`, `endorsement.discard`,
    // `recommendation.discard`). All four land in the TOGGLE list, 155 -> 159, and the five-state rows do
    // not move: `discard` is not one of the seven CRUD verbs a family row is built from, and it should not
    // become one. A five-state control offers none / read / read+write / +delete / full, and a discard is not
    // a point on that scale — it is a separate act with its own terminal semantics. An office granting
    // "full" on policies is not thereby granting the withdrawal of a placement, and the matrix says so by
    // rendering it as its own checkbox.
    // `customer.read` (the narrow list code, split off `customer.360-view.read`) moves TWO of the four and
    // leaves two alone, which is the arithmetic worth reading: the `customer` family already held two CRUD
    // verbs (`create`, `update`), so it was already a five-state row — this adds a THIRD verb to an existing
    // row rather than creating one. Families stay at 21 and the toggle list does not move at all.
    // `diagnostics.view` (the code that replaced a ROLE-NAME read on /settings/email) moves exactly two of
    // the four: it is the only member of a `diagnostics` family, and one CRUD verb is not a family, so it
    // lands in the TOGGLE list. Families and the codes they cover do not move at all.
    // `provider.office-state.read` (Module 0 item (j), the cross-office provider dashboard) moves
    // exactly two of the four: it is the only member of a `provider` family, and one CRUD verb is
    // not a family, so it lands in the TOGGLE list. Families and the codes they cover do not move —
    // the same arithmetic `diagnostics.view` produced, for the same reason.
    // `provider.office.register` (Module 0-ب item (d), the route that creates a tenant) moves exactly
    // ONE of the four. It is PLATFORM-scoped like its sibling, so the matrix never offers it: the
    // catalogue grows and the toggle list does not. `provider` now holds TWO codes — but
    // `office-state.read` and `office.register` are two different FAMILIES by the matrix's own
    // reading (`provider.office-state` and `provider.office`), so no five-state row appears either,
    // which is the right answer for a pair an office may never hold.
    // `insurer.company.link` and `insurer.company.unlink` (module 0-ب item (e), decision 63) move
    // THREE of the four. They are OFFICE-scoped, so the matrix does offer them — and `insurer.company`
    // is a new family with exactly two members, but neither `link` nor `unlink` is one of the seven
    // CRUD verbs a five-state row is built from, so they land in the TOGGLE list and the family count
    // does not move. The same arithmetic `discard` produced, for the same reason: a five-state control
    // offers none / read / read+write / +delete / full, and "link" is not a point on that scale.
    // `provider.insurer.register` (module 0-ب item (e)) moves exactly ONE of the four: it is
    // PLATFORM-scoped like its two siblings, so the matrix never offers it and the toggle list does
    // not grow. The catalogue does.
    // `provider.office.administrator.invite` (module 0-ب item (f)) moves exactly ONE of the four,
    // for the third time and the same reason: PLATFORM-scoped, so the matrix never offers it and the
    // toggle list does not grow. It also does NOT create a family — `provider.office.register` and
    // `provider.office.administrator.invite` read as the families `provider.office` and
    // `provider.office.administrator` by the matrix's own segment rule, and a one-member family is
    // not a five-state row. So the catalogue grows and the other three figures stand.
    /*
     * MODULE 0 CLOSE, DECISION 3 — the retention umbrella SPLIT, so the catalogue moves +1 (one code
     * out, two in) and the TOGGLE list moves +1 for the same reason.
     *
     * NO NEW FAMILY, and the arithmetic is the matrix's own: a five-state row needs TWO OR MORE of
     * the seven CRUD verbs, and `retention-schedule` now holds `.update` (a verb) and `.confirm`
     * (not one — "confirm" is not a point on the none/read/write/delete/full scale, the same reason
     * `link`, `unlink` and `discard` land in the toggle list). One verb is not a family.
     */
    /*
     * BATCH 5 GROUP 7b — 227 -> 228, the first catalogue move in ten commits. `retention.extend` is
     * ONE new code, and it lands in the TOGGLE list because "extend" is not one of the seven CRUD
     * verbs — the same reason `confirm`, `link`, `unlink`, `nominate` and `discard` are toggles. So
     * the FAMILY count and the family-code count do not move, and the toggle count moves by exactly
     * one. It is OFFICE-scoped, so unlike `provider.office-state.read` it does reach this matrix.
     */
    /*
     * BATCH 5 GROUP 7c — 228 -> 229. `retention.archive.retrieve` is ONE new code and it lands in
     * the TOGGLE list for the same reason `extend` did: "retrieve" is not one of the seven CRUD
     * verbs. So families and family codes do not move, and the toggle count moves by exactly one.
     * OFFICE-scoped, so it does reach this matrix — a blocked record belongs to the office whose
     * records they are, and the two bases for retrieving one are both external compulsion on THAT
     * office, not a platform capability.
     */
    /*
     * MODULE 0-ب, DECISION 36 — the catalogue went from 229 to 230. `conflict-of-interest.register.read` is ONE new code,
     * and unlike `extend` and `retrieve` above it DOES carry a CRUD verb (`read`). It still lands in
     * the TOGGLE list, for the reason `payment-channel.manage` once did: `familyOf` gives it the
     * family `conflict-of-interest.register`, which has exactly ONE member, and one CRUD verb is not
     * a family. So families stay 21, family codes stay 59, and the toggle count moves by one.
     *
     * The sibling `conflict-of-interest.disclose` does NOT join it: its family is
     * `conflict-of-interest` and `disclose` is not a CRUD verb, so the two sit in different families
     * and neither pulls the other into a five-state row. That is worth stating because the two codes
     * share a prefix and are about DIFFERENT objects — one is the flagged disclosure on a
     * recommendation, the other is the self-declaration register.
     *
     * OFFICE-scoped, so it reaches this matrix: a register of this office's own people is the
     * office's, not a platform capability.
     */
    /*
     * MODULE 1, OWNER DECISION 123. The catalogue goes from 230 to 232: `legal-value.read` and
     * `legal-value.declare`, the legal-values table's two codes.
     *
     * ⚠️ THE FIGURES ARE DELIBERATELY NOT WRITTEN IN THE `DECISION <n> <em-dash> <count>` SHAPE
     * the row above uses. `check:decision-index` walks a MULTI-NUMBER citation — its own header
     * records which decision hid inside one for the whole life of the register, and that file is
     * the one home for the story — and an em dash is one of its separators, so that shape reads as
     * a citation of the COUNT and the gate refuses it as a decision with no file. It did, on this very comment. The row above survives only because its
     * count is a DECLARED PHANTOM carrying that exact text.
     *
     * AND THE FIRST VERSION OF THIS WARNING QUOTED THE SHAPE LITERALLY, so the comment explaining
     * the trap reproduced it and the gate went from 1 citation to 3. That is the
     * comment-quotes-the-pattern blindness this repository has paid for five times, committed
     * inside the sentence warning about it — which is why the shape is written with placeholders.
     *
     * BOTH LAND IN THE TOGGLE LIST, and the reason is the rule rather than the count: `familyOf`
     * gives them both the family `legal-value`, which therefore has TWO members — but only ONE of
     * them carries a CRUD verb. `read` is in the verb list; `declare` is not, and deliberately so,
     * because declaring a legal value is not a CRUD operation on one. A family with one CRUD verb
     * is not a five-state row, exactly as `conflict-of-interest.register` above is not.
     *
     * So families stay 21, family codes stay 59, and the toggle count moves by TWO.
     *
     * OFFICE-scoped, both: a value this office declared is the office's, and the figures the
     * instrument states are read by every office rather than being a platform capability.
     */
    // 234 → 236 on 2026-11-30: owner decisions 167/7 and 167/9 each split a READ out of a write.
    /*
     * ⚠️ 238 → 239 ON 2026-12-02, IN THE SAME DAY'S SECOND BATCH: owner decision 135's
     * `provider.legal-value.declare`, message 67's ONE new code. PLATFORM-scoped, so it reaches
     * no brokerage role and the matrix never offers it — but it IS in the catalogue, which is
     * what this figure counts.
     */
    // 237 → 238 on 2026-12-02: owner decisions 185/187's `customer.owner.transfer`, the ONE code
    // message 66 mints.
    /*
     * ⚠️ 239 → 240 ON 2026-12-03 — owner decision 189 ruling 4's `consent-text.publish`, the code
     * that lets an office write its own consent text. ⛔ `scope: 'OFFICE'` and NOT platform, which
     * is the difference from the figure's predecessor: the consent text is each office's own, so
     * the grid DOES offer this one, with no role holding it.
     */
    /*
     * ⚠️ 240 → 241 ON 2026-12-14 — owner decision 200 ruling 1's `calendar.working-week.declare`,
     * the ONE code message 73 mints. `scope: 'OFFICE'` like its predecessor, so the grid DOES offer
     * it, with no role holding it (decision 131).
     */
    /*
     * ⚠️ 241 → 242 ON 2026-12-22 — walk finding S7's `user.mfa.reset`, the ONE code message 77
     * mints. `scope: 'OFFICE'` like its two predecessors, so the grid DOES offer it, with no role
     * holding it — which is the owner's own answer: «كل مكتب يقرّر (القاعدة ١٣١). أخضر، بلا دور».
     */
    /* ⚠️ 242 → 244 ON 2026-12-24 — module 5's `insurer-agreement.read` and `.manage` (owner
       decision 211 answer 6): no role in any real office holds either. */
    /* ⚠️ 244 → 249 ON 2026-12-24 — module 6's five codes, demo offices only. */
    /* ⚠️ 249 → 256 ON 2026-12-24 — module 19's seven codes, scoped INSURANCE_COMPANY. */
    /* ⚠️ 256 → 262 ON 2026-12-25 — module 10's six codes for following a claim, demo offices only. */
    /* ⚠️ 262 → 268 ON 2026-12-27 — module 13's six codes, demo offices only. */
    /* ⚠️ 268 → 269 ON 2026-12-27 — module 3's disability code, demo offices only. */
    /* ⚠️ 269 → 270 the same day — correcting a refused import row. */
    /* ⚠️ 270 → 278 ON 2026-12-28 — module 15's eight codes, demo offices only; 278 → 283 with module 4's five;
       283 → 294 with module 12's eleven. */
    // 294 → 293 — module 16 removed `kyc.review.schedule` (owner decision 236).
    // 293 → 303 — module 16’s ten codes.
    // 303 → 305 — module 7’s two.
    // 305 → 311 — module 11’s six.
    // 311 → 314 — module 18’s three codes for renewal.
    // 314 → 323 — module 8’s nine codes for the money that is not the office's.
    // 323 → 328 — module 19 part 2’s five, for the companies on the portal.
    // 328 → 329 — module 9’s `customer-fee.record`.
    // 329 → 332 — module 17’s three, for what the customer receives.
    // 332 → 340 — module 14’s two of a cancelled voucher and six of the ledger.
    // 340 → 342 — module 13 part 2’s two of a partner broker’s share.
    // 342 → 345 → 355 — the closing stage's three, and closing stage 1’s ten.
    expect(PERMISSION_CATALOGUE.length).toBe(355);
    /*
     * 🔴 21 → 23 AND 59 → 63 ON 2026-11-30, AND THE SHAPE MOVED BECAUSE THE CATALOGUE DID.
     *
     * Owner decisions 167/7 and 167/9 each split a READ out of a write. `commission-rate` had one
     * CRUD-verb member (`manage`) and `retention-schedule` had one (`update`); each gained a
     * `read`, crossed `MIN_CRUD_CODES`, and became a five-state ROW instead of a list of toggles.
     *
     * ⚠️ THAT IS THE MATRIX BEING DERIVED RATHER THAN DECLARED — nothing here chose it, and it is
     * worth keeping as a worked example: a ruling about who may SEE something reshapes the roles
     * screen, because the screen's shape is a function of the codes.
     *
     * +4 codes rather than +2: each family brings BOTH its CRUD members into the row
     * (`commission-rate` read+manage, `retention-schedule` read+update). ⛔ `retention-schedule.confirm`
     * is not among them — `confirm` is not a CRUD verb and stays a toggle, which is right: confirming
     * a retention period is the checker half of a maker/checker pair, not a sub-state of reading one.
     *
     * ⚠️ And both new rows needed a FAMILY NAME, which neither family had — see
     * `PERMISSION_FAMILY_NAMES_AWAITING_RATIFICATION`.
     */
    /*
     * ⚠️ 23 → 24 FAMILIES AND 63 → 65 FAMILY CODES ON 2026-12-24: module 5's `insurer-agreement`
     * (owner decision 211). Unlike the seven single codes before it, this one IS a family by the
     * rule — `familyOf` gives both codes `insurer-agreement`, and `read` and `manage` are both in
     * the verb list — so the grid offers it as one row of states rather than two toggles, and
     * the toggle count below does not move.
     */
    /*
     * ⚠️ 24 → 26 FAMILIES AND 65 → 69 FAMILY CODES ON 2026-12-24: module 6's
     * `insurance-application` and `cover-note`, each a `read` + `manage` pair and so a family by
     * the rule, exactly as `insurer-agreement` above. `data-transfer.read` stands alone and is
     * the one toggle the module adds (172 → 173 below).
     */
    /*
     * ⚠️ 26 → 29 FAMILIES AND 69 → 75 FAMILY CODES ON 2026-12-27: module 13's `broker-move`,
     * `co-brokerage` and `license.wind-down`, each a `read` + `manage` pair and so a family by
     * the rule. No toggle is added.
     */
    /* 29 → 30 and 75 → 77 ON 2026-12-28 — module 15's `aml.program` is a `read` + `manage`
       pair and so a family by the rule; its other six codes are toggles. */
    /* 30 → 33 and 77 → 83 ON 2026-12-29 — module 12's `regulator-submission`,
       `brokerage-statement` and `insurer-violation` are each a `read` + `manage` pair; its
       other five codes are toggles (`record` is not a CRUD verb, so the two correspondence
       codes and `training.read` beside `training.record` stand alone). */
    /* 33 → 36 and 83 → 89 ON 2026-12-28 — module 16's `employee.fitness`, `office-vacancy` and
       `dpo-officer`, each a `read` + `manage` pair; its other four codes are toggles. */
    /* 36 → 37 and 89 → 91 ON 2026-12-28 — module 11's `dpia-assessment` is a `read` + `manage` pair;
       its `sign`, the two of `backup-deletion` and `office-data.export` are toggles. */
    /* 37 → 38 and 91 → 93 ON 2026-12-30 — module 8's `trust-account`, a `read` + `manage` pair. */
    /* 38 → 39 and 93 → 95 ON 2027-01-02 — closing stage 1's `office-standard`, a `read` + `manage` pair; its
       other eight codes are toggles. */
    expect(crud.length).toBe(39);
    expect(crud.flatMap(codesOfRow).length).toBe(95);
    // 160, not 161: `provider.office-state.read` is PLATFORM-scoped since item (j)'s gap closure
    // and the matrix no longer offers it — so the toggle list loses exactly the one code it added.
    /*
     * STILL 163 AFTER A 227th CODE, and that is the PLATFORM filter being observable rather than an
     * oversight. 59 CRUD-family codes + 163 toggles = 222, not 227: the office matrix never offers a
     * PLATFORM-scoped code (module 0 item (j)), and all FIVE of them are outside these two buckets.
     * So a new PLATFORM code moves `PERMISSION_CATALOGUE.length` and moves nothing here. Raising this
     * to 164 is what I tried first; the guard refused with `expected 163 to be 164`.
     */
    /*
     * 168 -> 169: MODULE 1's art. 15/d declaration code, `declared-act.article-15-d.declare`.
     *
     * A TOGGLE, by the rule rather than by preference. `familyOf` gives it the family
     * `declared-act.article-15-d`, which has exactly ONE member, and `declare` is not in the
     * verb list — so there is no CRUD shape to make five states out of, exactly as
     * `legal-value.declare` above. Families stay 21 and family codes stay 59; only the toggle
     * count moves, and by one.
     *
     * OFFICE-scoped: admitting a breach is the office's own act, not a platform capability — so
     * unlike a PLATFORM code it DOES reach this matrix, which is the whole point of decision 131
     * marking it «جديدة» there.
     */
    // 169 -> 170 on 2026-11-16: OWNER DECISION 128's `license-renewal.declare` is a single
    // code, not a CRUD family, so it renders as a toggle like the other 169.
    expect(toggles.length).toBe(
      /*
       * 170 → 168: `commission-rate.manage` and `retention-schedule.update` were toggles and are
       * now members of their families' new five-state rows. The two NEW codes are in those rows
       * too, so the toggle list loses two and gains none.
       *
       * ⚠️ AND STILL 168 AFTER A 237th CODE — the PLATFORM filter being observable rather than an
       * oversight, exactly as this file already records for the 227th. Owner decision 168's
       * `provider.organization.deactivate` is PLATFORM-scoped (decision 180 ruling 7 gives it to
       * the platform operator and to no office role), and the office role builder never offers a
       * PLATFORM code — module 0 item (j). So it moves `PERMISSION_CATALOGUE.length` and moves
       * nothing here.
       *
       * ⚠️ I tried 169 first, on the reasoning that `familyOf` gives it `provider.organization`,
       * a one-member family, so it would be a TOGGLE rather than a third CRUD row. That part is
       * true and it is beside the point: it never reaches either bucket.
       */
      /*
       * 168 → 169 ON 2026-12-02: owner decisions 185/187's `customer.owner.transfer`, and it is a
       * TOGGLE by the rule rather than by preference.
       *
       * `familyOf` gives it the family `customer.owner`, which has exactly ONE member, and
       * `transfer` is not in the verb list — so there is no CRUD shape to make five states out
       * of, exactly as `legal-value.declare` and `declared-act.article-15-d.declare` above.
       * Families stay 23 and family codes stay 63; only the toggle count moves, and by one.
       *
       * ⚠️ AND IT DOES REACH THIS MATRIX, unlike decision 168's deactivation code two paragraphs
       * up: that one is PLATFORM-scoped and the office role builder never offers a PLATFORM code,
       * where transferring a record is the OFFICE's own act — which is why decision 185 ruling 2
       * says «المكتب يقرّر من يأخذها».
       *
       * 169 → 170 ON 2026-12-03: owner decision 189 ruling 4's `consent-text.publish`, and it is a
       * TOGGLE by the same rule and for the same reason as the four above it.
       *
       * `familyOf` gives it `consent-text`, a family with exactly ONE member, and `publish` is not
       * in the verb list — so there is no CRUD shape to make five states out of. Families stay 23
       * and family codes stay 63; only the toggle count moves, and by one.
       *
       * ⚠️ AND IT DOES REACH THIS MATRIX, unlike decision 135's figure code one batch earlier:
       * that one is PLATFORM-scoped because an instrument figure is the provider's, where the
       * consent TEXT is each office's own — her ruling 3, «كل مكتب بيكتب الي بده اياه». So this is
       * `scope: 'OFFICE'`, the grid offers it, and no role holds it.
       */
      /*
       * ⚠️ 170 → 171 ON 2026-12-14: owner decision 200 ruling 1's `calendar.working-week.declare`,
       * and it is a TOGGLE rather than one of the five CRUD states — «declare the office's rest
       * days» is one capability, not a read/create/update/deactivate family. ⛔ It is NOT paired
       * with a read: `sla.policy.read` already serves that, by `permissions.ts`'s own argument
       * that a code nothing needs is worse than a shared one.
       */
      /*
       * ⚠️ 171 → 172 ON 2026-12-22: walk finding S7's `user.mfa.reset`, and it too is a TOGGLE
       * rather than one of the five CRUD states — «clear another person's authenticator» is one
       * capability, not a read/create/update/deactivate family. ⛔ And it is NOT paired with a
       * read: whether an account has a paired authenticator is already on the user row that
       * `user.manage` serves, so a `user.mfa.read` would be a code nothing needs.
       *
       * 172 → 173 ON 2026-12-24: module 6's `data-transfer.read`, a single read with no pair.
       *
       * 173 → 180 ON 2026-12-24: module 19's seven company codes. Every one is a toggle — no
       * two of them are a CRUD pair of one family (`gate.request.read` + `.handle`,
       * `gate.quotation.prepare` + `.approve`: «handle», «prepare» and «approve» are acts, not
       * states of one record). ⚠️ This fixture is the WHOLE catalogue; the api hands a brokerage
       * its own codes and a company its own, so no reader sees all 180 in one matrix.
       *
       * 180 → 186 ON 2026-12-25: module 10's six codes for following a claim. Each is one act on
       * a claim (record the decision, tell the customer, reassign, open a medical paper, edit the
       * papers list, record the adjuster) — none a state of a CRUD family.
       *
       * 186 → 187 ON 2026-12-27: module 3's `customer.disability.manage`, one code for the whole field.
       * 187 → 188 the same day: `customer-import.correct`.
       * 188 → 194 ON 2026-12-28: six of module 15's eight codes are single acts; the other two
       * (`aml.program.read` / `.manage`) are a family's row.
       * 194 → 199 with module 4's five, each one act; 199 → 204 with five of module 12's eleven.
       * 204 → 203 ON 2026-12-28: `kyc.review.schedule` removed (owner decision 236).
       * 203 → 207 the same day with four of module 16's ten.
       * 207 → 209 with module 7's two.
       * 209 → 213 with four of module 11's six.
       * 213 → 216 with module 18's three, each one act beside the `renewal` family's own row.
       * 216 → 223 with seven of module 8's nine; the other two are `trust-account`.
       * 223 → 228 with module 19's five of part 2, each one act of an insurance company.
       * 228 → 229 with module 9's `customer-fee.record`.
       * 229 → 232 with module 17's three: prepare a statement, choose its schedule, read what was sent.
       * 232 → 240 with module 14's two of a cancelled voucher and six of the ledger.
       * 240 → 242 with module 13 part 2's two of a partner broker's share.
       * 242 → 243 with the closing stage's `needs-questionnaire.manage`.
       * 243 → 245 with the two of owner decision 252/8.
       * 245 → 253 with closing stage 1's ten, eight of them toggles.
       */
      253,
    );
    // Against the OFFICE-SCOPED count, which is what the matrix covers.
    expect(crud.flatMap(codesOfRow).length + toggles.length).toBe(
      PERMISSION_CATALOGUE.filter((p) => p.scope !== 'PLATFORM').length,
    );
  });

  it('every five-state row really has two or more CRUD verbs — the rule, not the count', () => {
    const VERBS = [
      'read',
      'create',
      'update',
      'delete',
      'deactivate',
      'view',
      'manage',
    ];
    for (const row of matrix.flatMap((m) => m.rows)) {
      if (row.kind !== 'crud') continue;
      const verbs = Object.keys(row.codes);
      expect(
        verbs.length,
        `${row.family} qualified with ${verbs.length} verb(s)`,
      ).toBeGreaterThanOrEqual(2);
      for (const verb of verbs) expect(VERBS).toContain(verb);
    }
  });

  it('never invents a state a family does not have', () => {
    // A family with read/create/update and no delete must show four controls, not five with one
    // that would grant a code the catalogue does not contain.
    for (const row of matrix.flatMap((m) => m.rows)) {
      if (row.kind !== 'crud') continue;
      for (const [verb, code] of Object.entries(row.codes)) {
        expect(code).toBe(`${row.family}.${verb}`);
        expect(PERMISSION_CATALOGUE.map((p) => p.code)).toContain(code);
      }
    }
  });

  it('counts a module the way the collapsed view shows it', () => {
    const picked = matrix.find((m) => m.codes.length > 3)!;
    const granted = new Set(picked.codes.slice(0, 3));
    expect(grantedInModule(picked, granted)).toBe(3);
    expect(grantedInModule(picked, new Set())).toBe(0);
    expect(grantedInModule(picked, new Set(picked.codes))).toBe(
      picked.codes.length,
    );
  });

  it('splits a code into family and verb', () => {
    expect(familyOf('customer.360-view.read')).toBe('customer.360-view');
    expect(verbOf('customer.360-view.read')).toBe('read');
    // A single-segment code is its own family rather than throwing.
    expect(familyOf('audit')).toBe('audit');
  });
});

describe('the machine name is generated, and refused when it would be unreadable', () => {
  it('reads back to the role it names', () => {
    expect(toMachineName('Claims Triage Desk')).toBe('CLAIMS_TRIAGE_DESK');
    expect(toMachineName('  Senior   Underwriter  ')).toBe(
      'SENIOR_UNDERWRITER',
    );
    expect(toMachineName('Finance / Collections')).toBe('FINANCE_COLLECTIONS');
    expect(toMachineName('Café Manager')).toBe('CAFE_MANAGER');
    expect(toMachineName('HR')).toBe('HR');
  });

  it('never leaves a dangling or doubled underscore', () => {
    expect(toMachineName('!!Claims!!')).toBe('CLAIMS');
    expect(toMachineName('a---b')).toBe('A_B');
    expect(toMachineName('_lead_')).toBe('LEAD');
  });

  it('caps at the 100 characters the API accepts', () => {
    const generated = toMachineName('x'.repeat(250));
    expect(generated.length).toBeLessThanOrEqual(100);
    expect(generated.endsWith('_')).toBe(false);
  });

  it('REFUSES the cases that would store an identifier nobody can read', () => {
    // Arabic in the English-name field folds away entirely — the measured real-world failure.
    expect(machineNameProblem('دور جديد')).toBe('unreadable');
    expect(toMachineName('دور جديد')).toBe('');
    // Digits say nothing about which role this is.
    expect(machineNameProblem('2024')).toBe('unreadable');
    // Punctuation collapses to nothing.
    expect(machineNameProblem('!!!')).toBe('unreadable');
    // A single letter is not a name.
    expect(machineNameProblem('A')).toBe('unreadable');
    // Empty is its own case, so the screen can say "required" rather than "unreadable".
    expect(machineNameProblem('   ')).toBe('empty');
  });

  it('accepts the shortest name that is still readable', () => {
    expect(machineNameProblem('HR')).toBeNull();
    expect(machineNameProblem('Claims Triage Desk')).toBeNull();
    // Letters plus digits is fine — the letters carry the meaning.
    expect(machineNameProblem('Tier 2 Support')).toBeNull();
    expect(toMachineName('Tier 2 Support')).toBe('TIER_2_SUPPORT');
  });
});
