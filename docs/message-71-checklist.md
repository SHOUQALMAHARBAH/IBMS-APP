# Message 71 — the plan, one row per item

Decision 197 orders message 71 as a **plan** rather than a list of requests: seventeen items in a
fixed order, worked top to bottom, with no item left half-built and no report written until every
row below reads `done`.

**This file is the plan, and it lives in the repository rather than in a session's memory.** The
owner's instruction is explicit about why — «لو ما عملها هالمرة و ترك نص الشغل فاضي لازعل» — so a
session that ends mid-way is survivable only if the next one can read where it stopped. A session
starting here reads this table and continues at **the first row that is not `done`**.

`npm run check:message-71` fails while any row is open and prints the open rows by number and
name. **The report in item 17 may not be written while that gate fails** — which is the whole
mechanism: the closing claim «لا شيء مفتوح» is true by measurement rather than by assertion.

## How a row is filled

`state` is `open`, `in progress` or `done` — nothing else, and the gate refuses a fourth word.
A row reaching `done` carries **the commit that did the work** and the proof that it is finished.
A row whose state says `done` with an empty commit or an empty proof is refused: those two cells
are what make the state checkable by somebody who did not do the work, where the state column on
its own is only an assertion.

⚠️ **The row update is the commit AFTER the work it names, not the same one** — a hash cannot
name the commit it is written in. So an item is its work commit (or commits), then a small commit
flipping the row to `done` with that hash. The alternative is a row naming no commit, which is
the one shape this gate exists to refuse.

| # | item | state | commit | proof |
|---|---|---|---|---|
| 1 | merge #105 | done | ee05bbff | 6/6 check-runs SUCCESS by name, `CLEAN`, 0 flaky (94 a11y + 1151 Playwright passed) |
| 2 | checklist file + `check:message-71` | done | a041b44b | self-test 7/7 both directions; `npm run check:message-71` rc=1 listing items 3-17 by number and name |
| 3 | counted tab strip works on 4 record screens | done | 7e10e60e | `record-tabs-live.spec.ts` 12/12 on a fresh build, pressing every tab on all four screens; plant (dead strip restored) kills 7 of 12 by name, reverted byte-identical |
| 4 | `/opportunities/[id]` panes + 4 empty-state sentences | done | cb164a03 | `opportunity-panes.spec.ts` 8/8 (early-stage says why, issued does NOT); all 6 specs reaching the screen 67/67 unchanged; inline-styles 764->752, opacity 63->61 |
| 5 | `/internal-controls` new design | done | 973993af | three tabs -> ONE register of controls with a STATE per row and its violations in the side panel; owner + last-test columns measured ABSENT in the data and reported; orphan-violation guard; 32/32 across five specs |
| 6 | `/audit-trail` no id fields (170) - finding 9 | done | 973993af | `workflow-history.read` added to POLICY_/CLAIM_SEARCH_CODES (route widening, no grant); each gains exactly EXTERNAL_AUDITOR, pinned by name in `route-role-reach` 27/27; new `policy-search-narrowness` 2/2; chooser follows the type; 15 of 18 types keep a typed field (no searchable column) and that is reported |
| 7 | `/operational-pi-risk` no id field (170) | done | c21b3f8e | the uuid box is a `PickList` over the list the page ALREADY loads -- `GET /pi-policy` exists on `pi-policy.manage`, the tab's own code, so no route and no widening was needed; my recorded reason was wrong about what exists |
| 8 | `/payment-channels` bank picker (170) | done | c21b3f8e | new `GET /reference-data/banks` on the screen's own three codes (any-of), admitting EXACTLY `FINANCE_COLLECTIONS_OFFICER`, pinned by name in `route-role-reach` 29/29; a narrow second route, not an any-of on the eight-list one (170/3); `check:known-domain-fields` blocked **0** |
| 9 | primary hover colour + `openFill` | done | c21b3f8e | the fill is `var(--btn-fill)` inline and the stylesheet moves the property -- no `!important`, no caller changed, the three look words still inline so `expectBaseShapedPrimitive` holds (96/96); `panel-motion` 11/11 with a plant that kills it by name. `openFill` is NOT a defect: superseding a declared legal value is a register decision, and `correctInstrumentLegalValue` records the owner refusing the same hazard |
| 10 | accounting zeros - ageing spread, receipts, remittances | open | | |
| 11 | data for every walk note that asked for it | open | | |
| 12 | additive seed safe to re-run, no reset | open | | |
| 13 | `docs/owner-steps-after-71.md` | open | | |
| 14 | closure doc + report true | open | | |
| 15 | Arabic register | open | | |
| 16 | full proof + last merge + `main` green | open | | |
| 17 | the report | open | | |
