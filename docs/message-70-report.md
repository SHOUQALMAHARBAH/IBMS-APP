# Message 70 — the report (§9)

Owner decision 195. One report at the end, as ruling 7 asks. Every figure here is read off a
command named beside it; nothing is counted by hand.

**✅ §5 IS CLOSED — 76 of 76, measured by `npm run check:section-5-worklist`.** ⚠️ One row is
on its template with its own note only HALF answered, and that is named below rather than
rounded: `/opportunities/[id]`. It is named in this file with what is known about it, because her
instruction was «اهم شي ما يكون منقص شي مش يكون عامل نص الشغل و تارك الباقي» and a report that
implied otherwise would be the thing she objected to.

---

## ✅ EVERYTHING THIS REPORT LEFT OPEN IS CLOSED — MESSAGE 71, DECISION 197

**Read this first.** Every measurement below was true when it was written, and seven of them
described work this report reported rather than built. All seven are done.

⚠️ **AND THE MEASUREMENTS ARE KEPT RATHER THAN DELETED**, deliberately: each one records WHY
something was left, and three of those reasons turned out to be WRONG in a way worth keeping —
see the last column. A report with its findings cut out cannot show that.

| what this report left open | closed by | and the reason it gave |
|---|---|---|
| the counted tab strip is DEAD on three record screens | item 3 | right, and the repair it predicted was only half of it: FIVE api hrefs named the page the reader was already on while counting records that live elsewhere |
| `/opportunities/[id]` keeps `tabs={[]}` and her scrolling note stays open | item 4 | right — four sections returned `null` from a policy they read themselves, so that was fixed FIRST and the panes followed |
| `/customers/[id]`'s «consents and DSRs become tabs» only HALF answered | item 3 | closed the half that could be: the `consents` tab is a LINK to the register filtered to that customer, and ⛔ no second ungated path to those rows was built |
| `/internal-controls` needs a new design; three tabs is not a substitute | item 5 | right — and measured, two of the three tabs were the same subject split in half |
| `/audit-trail`'s id fields: «a picker would 403, and granting a code is forbidden» | item 6 | 🔴 **the WRONG RULE.** Decision 170/1 is that the screen's own permission opens the search it needs — a route widening, not a grant |
| `/operational-pi-risk`: «there is no search route … a picker would need its own codes» | item 7 | 🔴 **WRONG ABOUT WHAT EXISTS.** `GET /pi-policy` is gated on that tab's own code and the page was already calling it |
| `/payment-channels`' bank field is blocked on a permission | item 8 | right about the fact, wrong about the remedy: a NARROW broker-reachable route, not a wider gate on the eight-list one |
| the primary button's hover colour is reported, not built | item 9 | 🔴 **half wrong.** The inline declaration can read a custom property the stylesheet moves, so it needed no `!important` and no caller change |
| `/client-accounting`'s zeros are «§4's seed work» | item 10 | 🔴 **incomplete.** Re-seeding gave the SAME zeros: every invoice is `dueDate: +30` and nothing wrote a `Remittance`. The remittances are seeded; the overdue buckets are measured unreachable through the api and reported |
| `openFill` has one caller, so a changed legal figure cannot be recorded | item 9 | reported as a question for the owner, and it stays one: superseding a declared legal value is a register decision, and `correctInstrumentLegalValue` records her refusing the same hazard |

⟶ And `docs/message-71-checklist.md` is the plan those items were worked from, with
`npm run check:message-71` refusing a report while any row is open.

---

## What each section delivered

| § | Subject | State |
|---|---|---|
| 1 | Decision 195 in the repository, the four templates, the five boards | **closed** (earlier commits) |
| 2 | Motion on every template · the animated sign-in · the rail collapse · the dark theme | **closed** |
| 3 | The fourteen walk defects | **closed** — 13 fixed · 1 measured-and-reported · 0 open |
| 4 | The demo seed across every stage | **the owner runs it** — `seed:demo:topup` is written and verified; it re-hashes every demo password, so it is hers to run |
| 5 | Every screen on its template | ✅ **76 of 76** — one note half answered, named below |
| 6 | Picklists for fields whose values are known | **closed** — a declared census, 7 conversions, 1 blocked with its measurement |
| 7 | The Arabic sweep | **closed** — the dictionary is clean; one raw render found and fixed; the sweep is a gate |
| 8 | Proof over every route in both themes | **closed** — 111 of 111 routes reached, both themes swept |
| 9 | This report | — |

---

## §2 — motion, and three things the code already described as done

Four pieces were specified by the boards and built by nobody, and three of them were **already
described in the source as working**:

- **The 700ms figure count-up** was in `KpiTile`'s own header, whose last sentence
  («the rendered value is the real one from the first frame onwards») is self-contradictory — if the
  value is final at frame one, nothing counts. `{value}` was interpolated plain.
- **The hover layer was one rule in the whole stylesheet**, and that rule was a fallback for
  unstyled buttons. `navLinkStyle` had carried `transition: background` since it was written, for a
  change nothing ever made, and `--nav-item-hover` was a token referenced by nothing.
- **`SidePanel`'s slide** declared `transition: transform` on an element that mounts at its final
  position, so it could never fire.
- **The charts did not draw**, and the one growth that did — the stepper's completed join — grew
  **backwards in Arabic**, under a comment claiming it mirrored itself.

And the sign-in screen, the first screen any reader meets, handed them «Please fill out this field»
in English until this message.

## §5 — what is on its template, and what is not

`npm run check:section-5-worklist` is the authority; it refuses a row naming a route that does not
exist.

**76 of 76 done, measured by `npm run check:section-5-worklist` rather than counted by hand.**
This message moved it from **13 to 76**.

The last five, each with what its conversion found:

| Route | Shape it took | What the conversion found |
|---|---|---|
| `/needs-assessments/[id]` | `RecordPage`, `tabs={[]}` | the body's reviewed-by block rendered every combined-duty mark TWICE once its content became head facts — four tests failed by name, and all four had passed minutes earlier against a stale `.next` |
| `/rfqs/[id]` | `RecordPage`, FOUR panes | all three of its api tabs carry `href: /rfqs/${id}` — the page itself — so the dead counted strip always meant «show that section here»; it is the pane strip now, with the api's own counts on it |
| `/customers/[id]` | `RecordPage`, NINE panes | panes would have hidden the KYC stage and the missing-consent warning behind the first tab ⟶ `RecordPage.alerts`; and the first plant for it PASSED, because every existing assertion lands on the pane that opens first |
| `/opportunities/[id]` | `RecordPage`, `tabs={[]}` | four of its eight sections decide whether to render from a POLICY they read themselves, so the page cannot know which panes would have content — the one note still half answered |
| `/incidents` | `ListPage`, the detail in the row panel | `generate-screen-permission-sets` matches SINGLE-quoted literals, so TEN permission codes across three files were invisible to the map — all three files formatted by me from the repo root, the recorded wrong-config trap |

⚠️ **And the figure was once three LOW rather than high**, which is the direction that hides
finished work: `/operational-pi-risk` and `/dpo-workspace` were declared `ListPage` in the
engineer's transcription and were both built as `SettingsPage` tabs, and
`/customers/kyc-queue` IS on `ListPage` — drawn by `KycQueue`, which `template-adoption.py`
cannot see because it measures the PAGE file. The two template columns are corrected and the
third is a declared, checked delegation.

⚠️ **AND THE ROUTE-BY-ROUTE LIST IS NOT WRITTEN OUT HERE, DELIBERATELY.**
`python scripts/measurements/section-5-worklist.py` prints all 76 rows with each one's template,
whether it is on it, its line count and its raw-control count. A hand-typed list in this file
would be a second home for the one thing the gate exists to measure — and its own first version
had **thirteen** route names transcribed wrongly, which is why it checks rather than merely lists.

### ✅ None outstanding — the last row was `/incidents`

`python scripts/measurements/section-5-worklist.py` reads **76 of 76 on their template, 0
outstanding**. ⚠️ A table of zeroes stood here and is gone: a column of «0» per template says
less than the one line above it, and it was four rows of nothing to maintain.

### ⚠️ THE ONE NOTE STILL HALF ANSWERED — MEASURED, SO THE NEXT PASS STARTS AHEAD

| Route | Lines | What it is now | What it needs |
|---|---|---|---|

⚠️ **AND ALL FIVE RECORD SCREENS ARE NOW ON `RecordPage`** — measured. None of
them calls `RecordFileFrame` itself: each imports its PIECES (`ResponsibleEmployee`,
`JourneyBar`, `NextStepButton`, `CountedTabs`) and renders them under its own `<h1>` and status
paragraph. Four of those five map one-to-one onto `RecordPage`'s slots — the owner line is a
head FACT, the journey is `journey`, the next step is `primaryAction`, the state-history link is
`moreActions` — and `/needs-assessments/[id]` is now built that way, so the remaining three are
a mapping rather than a redesign.

🔴 **AND THE FIFTH PIECE DOES NOT MAP, WHICH THIS PARAGRAPH HAD CLAIMED IT DID.** It read
«the counted tabs are `tabs`». Measured while converting the first screen, that is wrong twice
over:

1. **`RecordPage.tabs` switches PANES of one record; `file.tabs` are links to OTHER routes.**
   The api builds each tab's `href` in `customer-file.config.ts` — `/opportunities?customerId=`,
   `/rfqs?customerId=`, `/consent?customerId=` — and gates each on its own permission. Putting
   them in the strip would make a tablist whose tabs navigate away.
2. 🔴 **AND THE STRIP IS DEAD ON ALL FOUR SCREENS TODAY.** `activeTab` is written by
   `CountedTabs`' `onSelect` and, measured 2026-12-12, **nothing reads it** — by
   `grep -n activeTab` on all four pages: two hits each, the `useState` and the prop. So a reader presses «الفرص (3)», the
   button recolours, and nothing else happens. It is the same class owner walk §3 finding 3
   closed for figure tiles («لما اضغط عليها ما بصير شي»), still live here.

✅ **AND ONE OF THE FOUR IS NOW FIXED, IN THE DIRECTION ITS OWN HREFS POINTED.** On
`/rfqs/[id]` all three api tabs — `insurers`, `quotations`, `activity` — carry
`href: (id) => `/rfqs/${id}``, THE PAGE ITSELF, which can only mean «show that section here». And
the screen drew exactly those three sections, each under its own `<h2>`. ⟶ So the strip is
`RecordPage`'s now and selecting a tab shows the section: 786 lines in one column became four
panes, ⛔ with no Arabic written (the four labels are the `<h2>`s it already drew) and the api's
own counts on the strip, so the shortlist's «3» and the replies' «0» stay two different numbers.

⚠️ **AND `/customers/[id]` KEPT THE STRIP EXACTLY AS IT SHIPPED, WHICH IS THE OTHER HALF OF THE
SAME MEASUREMENT.** That screen's nine cards became `RecordPage`'s panes, and its api tabs could
NOT be those panes: every one addresses another route (`/opportunities?customerId=`,
`/consent?customerId=`), so a tablist built from them would navigate away. 🔴 **And her worklist
note for that row — «consents and DSRs become tabs here» — is therefore only HALF answered, which
is reported rather than rounded**: the screen holds no consents list and no DSR block at all, only
the capture widget and the missing-consent warning, and the api already sends a counted `consents`
tab whose href is the register screen. ⛔ Building a consents pane there would be a second path to
rows another screen gates (182/6). ⟶ What her note needs is the counted strip NAVIGATING, which is
the one repair still open.

🔴 **AND `/opportunities/[id]` IS ON ITS TEMPLATE WITH `tabs={[]}`, WHICH LEAVES HER SCROLLING
NOTE OPEN — STATED RATHER THAN ROUNDED.** Her note there is
«بتفتحلك شاشة فيها كثير اقسام و بتضلك تنزل لتحت», and the eight sections below the head each carry
a shipped `<h2>` — so eight panes would need **no Arabic at all**. ⛔ What stops it, measured by
reading all seven section components: FOUR of them decide whether to render from a POLICY they
read THEMSELVES — `FinanceSection` and `CommissionSection` on `policy.issuedPremium != null`,
`EndorsementSection` on `policy.status`, `ClaimSection` on `policy.issuanceComplete`. The page
holds no policy, so it cannot know which panes would have content, and on an early-stage
opportunity a reader would meet four tabs that open onto nothing — decision 170's defect arriving
through a layout change. ⛔ And grouping them into fewer panes needs names nobody has written,
which is the `/retention-disposal` refusal exactly.

⟶ **The way through is for each of those four to SAY it is empty rather than render `null`** —
four empty-state sentences, which is work with her words in it. Until then the head is adopted
(name, status badge, the owner fact, the journey, the one next step, the acts) and the eight
sections stay stacked.

⛔ **AND IT IS STILL REPORTED RATHER THAN FIXED ON THE OTHER THREE, BECAUSE THE RIGHT REPAIR IS
NOT THE SAME.** The api's own hrefs are a MIX: on the customer file every tab points at another route,
which makes the piece a strip of LINKS; but on the opportunity file `quotations` and
`comparison` both point at `/opportunities/${id}` — the page itself — which is the same
self-reference `/rfqs/[id]` has just resolved. ⚠️ The difference is that `/opportunities/[id]`'s
sections are NOT those two: a quotation and a comparison are read on the RFQ screen, and that
page's own eight sections are the placement chain (recommendation, client decision, policy,
endorsements, finance, commission, claims). So its api tabs name panes it does not have, and
converting it needs the pane list decided from its OWN sections — several of which return `null`
on record STATE, which is the open question recorded against that row below. ⚠️ The frame's stale comment is corrected in the one file that no longer relies on
it; the 19 spec sites that read `data-record-tab` are untouched and still pass.

⚠️ **AND `/needs-assessments/[id]` GOT `tabs={[]}`** for the reason `RecordPage`'s own header
gives: it has exactly ONE shipped `<h2>` («nadAnswers»), so a second pane would need a heading
nobody has written — decision 125's prohibition, and the `/retention-disposal` refusal one
screen down.

⛔ **AND `RecordFileFrame` CANNOT DO IT ALONE**, which is why this is not one commit: the
frame takes no name, monogram, status or facts — each PAGE renders those above it — so the
head props have to come from the four callers either way.

⚠️ **FOUR OF THE SIX `RecordPage` ROWS ALREADY WEAR `RecordFileFrame`** — `/customers/[id]`,
`/needs-assessments/[id]`, `/opportunities/[id]` and `/rfqs/[id]`, the four screens that share
one customer journey. `RecordPage`'s own header says both frames are KEPT and that the frame's
closed `FileTabKind` union is right for exactly those four — and it also says the template
takes its tabs as DATA so a caller keeps its union. ⟶ So they are convertible, and the work is
the head rather than the tabs. Stated here rather than counted as done.

### 🔴 What the conversions bought beyond the layout

Six defects were found by converting rather than by looking for them:

- **Every valid `Form` submit in the product was navigating the page.** `preventDefault()` ran in
  the invalid branch only, so a valid submit fell through and the browser submitted natively — a
  full reload with every field in the query string, **after the request had already gone out**. It
  was live on `/information-assets`, `/knowledge-base` and `/vendors`, whose inline renames pass an
  eventless handler that cannot prevent anything.
- **`check:form-first-viewport` is structurally blind to a form whose submit only calls
  `preventDefault()`** — `/privacy-notices` opened on a three-control publish form from outside the
  measurement written to find exactly that.
- **`check:four-states` could not see `labels.empty`**, so a converted screen read as having no
  empty state; and the others were passing by luck of a key name (`smNoRecords`, `venNone`).
- **`/sla-policies`' deactivate dialog showed `policyName`** — the one English sentence left on the
  screen, inside the box asking an Arabic reader whether they are sure.
- **`/access-recertification` faded every subject's e-mail with `opacity: 0.75`** — the line saying
  WHICH person's access is about to be confirmed or revoked.
- **Two of my own comments stated something about a primitive that was not true of it**, and both
  are recorded where they were wrong rather than quietly corrected.

### 🔴 And TEN primitive gaps were closed, each demanded by a screen rather than foreseen

⚠️ This read «five» and the number was never derived. Measured off the prop declarations
(`grep -nE 'meta\?:|count\?:|action\?:|totals\?:|above\?:|alerts\?:|description\?:|kpiLayout\?:'`
over `components/ui/Pipeline.tsx` and `components/templates/`), it is ten:

| Primitive | What it could not express | The screen that demanded it |
|---|---|---|
| `Pipeline.stages` | a list with no stage at all | `/prospects` — `GET /prospects` has no stage-entry timestamp anywhere |
| its order legend | a stage-less list without a false claim about its order | the same — every shipped legend says «the oldest in its stage first» |
| `PipelineRow.meta` | a muted second line under a row's name | twelve screens already drew one by hand |
| `PipelineStage.count` | a strip whose other stages have no count | `/sla-policies` — the response holds only the asked-for status |
| `PipelineLabels.action` | a list with no action column | `/settings/insurance-lines`, where the column is gated |
| `Pipeline.totals` | a totals row under the last row | `/client-accounting` and `/insurer-accounting`, measured as exactly two callers |
| `ListPage.above` | a banner over the list that is not the list's own error | `/leads`, `/payment-channels`, `/incidents` |
| `ListPage.description` | a screen with NO intro | `/invoices` — decision 169 ruling 2: «لا فقرة. الخانة تُشال، لا تُملأ» |
| `SettingsPage.description` | the same, one template over | `/settings/security` — there is no `secIntro` and never was |
| `RecordPage.alerts` | a banner belonging to the whole record | `/customers/[id]` — a PDPL warning behind a tab is one nobody reads |

Plus `SettingsPage`'s strip going optional (`/settings/email` is ONE subject) and
`DashboardPage.kpiLayout='peers'` (an insurer's four service scores have no hero among them).

⚠️ **AND THE PATTERN IS THE SAME EVERY TIME**: a template narrower than the primitive it wraps.
`ListPage.description` and `SettingsPage.description` were both REQUIRED while `PageHeader`'s has
always been optional, and `PipelineStage.count` was required while `Stepper`'s has always been
optional. A template that cannot express what its own primitive can is a template that gets
worked around.

### 🔴 AND THE FOUR SCREENS THIS SECTION ONCE REPORTED AS UNCONVERTABLE ARE ALL CONVERTED

This heading read «three screens are reported rather than converted, each with a measurement» and
listed `/settings/security`, `/risk-profiles/[id]`, `/prospects/[id]` and `/internal-controls`. It
was true when written and **false by the time §5 closed** — a stale claim inside the very report
whose subject is not leaving stale claims standing. Measured by
`python scripts/measurements/section-5-worklist.py`, all four are on a template:

| Route | Template | Lines | What the earlier reason had said, and why it fell |
|---|---|---|---|
| `/settings/security` | `SettingsPage` | 579 | «tabbing needs three permission reads, which is an access-scope change» — 🔴 **and measured, `grep -c hasPermission` on that page is ZERO**. It reads no permission at all, deliberately: it is the only universally reachable route and the one way through the MFA enrolment guard. The three office-wide blocks gate THEMSELVES and are deliberately NOT tabs (170). |
| `/risk-profiles/[id]` | `RecordPage` | 145 | «`RecordPage` wants a monogram, a status, a facts row and a journey, and these records have none» — the template takes `status={null}`, `facts={[]}` and `journey={[]}` by design, which `/claims/[id]` had already proven. The prior-claims summary became a head FACT and the faded `opacity: 0.8` went with it. |
| `/prospects/[id]` | `RecordPage` | 199 | the same, and its status became the head BADGE — ⛔ withheld where `ENUM_LABEL.ProspectStatus` has no word, rather than inventing one. |
| `/internal-controls` | `SettingsPage` | 570 | «a request for a new design rather than a template move» — her note stands, and three tabs at the screen's own boundaries is not a substitute for it. What changed is that the move was possible without answering her design note. |

⚠️ **AND THE LESSON IS THE ONE THIS WHOLE MESSAGE KEEPS PAYING FOR**: a «cannot be done» written
into a report is a claim with a date on it, and three of these four fell to a MEASUREMENT rather
than to effort — one of them (`/settings/security`) to a `grep -c` that contradicted my own stated
reason outright.

## §6 — the picklists

`npm run check:known-domain-fields` (self-test 6/6). Six fields declared: **2 picked · 1 blocked ·
3 free text**, each with its official source and its reason.

- **`prosnSector` named its own source before anybody asked.** Its placeholder has read «مثال:
  الصناعات التحويلية» since the form was built, and «Manufacturing» is ISIC Rev.4 section C by
  name. The 21 sections are a `PickList`; sections and not divisions, because ISIC goes four levels
  to 419 classes and 419 options in a picker is a worse field than free text.
- **The six already-picked reference fields were not *searchable*** — native `<select>`s. All six
  are `PickList` now, and not `EntitySearch`: the eight lists arrive in one response and are
  already in memory.
- **🔴 The bank field's block is a permission, not a missing register** — which is the opposite of
  what I first wrote. `/provider-register-insurer` already picks a bank from `GET /reference-data`,
  but that route is gated on `provider.office.register`, a provider code a broker does not hold. It
  needs a broker-reachable route, which `insurance-line.controller.ts` predicted in writing.

## §7 — the Arabic sweep

- **The dictionary is clean, measured**: 5,175 Arabic keys; **9** whose Arabic equals its English,
  and every one correct — three em dashes, two pure interpolations, two product names, and the
  language switcher naming each language in its own. One Arabic value is deliberately empty,
  because Arabic's word order puts nothing after the slot where English says «per line».
- **One raw render found and fixed**: `/planning-export` rendered `row.key` raw — the identical four
  breakdowns `/portfolio-analysis` had worded earlier in this same message. Its spec was
  **asserting the defect** (`cell { name: "CORPORATE" }` passes against «Corporate», because the
  name match is case-insensitive and a substring).
- **`npm run check:rendered-stored-values`** (self-test 5/5, budget zero) keeps it closed, and it is
  deliberately narrower than `template-adoption`'s column: 9 of that column's 11 hits were a
  `data-*` test hook, a `<select>`'s value, or a React key.

## §8 — every route, both themes

- Measured first: **109 of 111** routes were reached by some spec, and exactly **one** by a spec
  that also exercised the dark theme.
- `e2e/every-route-both-themes.spec.ts` walks the route list **off the filesystem** and asserts, per
  route per theme, that the shell renders and that no control paints a colour in no token.
- **🔴 Two detectors passed against a plant before the third worked.** A hard-coded UA-colour list
  has to know each element's default and know it per theme — and «white» cannot be added, because
  `--surface-card` is near-white in light. Resolving the tokens at runtime fixed it, and the plant
  then reported **126 offenders in dark and none in light**, which is also why her complaint arrived
  about the dark theme.
- **The two unreached routes were `/cross-sell/[id]` and `/up-sell/[id]`** — 242 and 262 lines,
  behind list specs that stopped at the list. Both have a spec now.
- **`npm run check:route-coverage`** (self-test 5/5) reads **111 of 111**, budget zero.

---

## Verification

| Gate | Result |
|---|---|
| web `tsc` | 0 |
| web unit | **82 files / 891 tests** |
| db unit | **19 files / 197 tests** |
| Playwright, whole suite | **1245/1245** (19.6m, nothing excluded) |
| `test:a11y`, whole suite | **94/94** |
| web `build` | rc=0 |
| `check:screen-pass` | rc=0 |
| `check:section-5-worklist` | **76 of 76 on their template** |
| `e2e/every-route-both-themes.spec.ts` | **2/2** — 111 routes, both themes, after the conversions |
| **the 25 gates `check:screen-pass` does not reach** | **all rc=0** |
| whole-workspace eslint | 0 errors |

⚠️ **AND THE 25 IS MEASURED RATHER THAN REMEMBERED.** This table carried TWO different counts
for it — «six» in one row and «fourteen» in the next — and neither was read off anything. The
figure is now the difference between `package.json`'s 53 `check:*` scripts and the leaves named
inside `check:screen-pass`, which is a command rather than a memory:

```
node -e "const p=require('./package.json');const b=p.scripts['check:screen-pass'];
console.log(Object.keys(p.scripts).filter(s=>s.startsWith('check:')&&s!=='check:screen-pass'
  && !b.includes(s.replace('check:',''))).length)"
```

### Ratchets, every one lowered in the commit that earned it

| Gate | Start of message | Now |
|---|---|---|
| `check:raw-controls` SCREEN | 381 | **277** |
| `check:inline-styles` SCREEN | 960 | **764** |
| `check:opacity-muting` | 87 | **63** |
| `check:form-first-viewport` | 3 | **1** |
| `check:four-states` no-empty-state | 2 | **1** |

⚠️ Two figures **rose**, both permitted by those gates' own instructions and declared with the
reason: `check:inline-styles` UI 125 → 129 (three new primitive sites — `CodeInput`, its merge
literal, and the orbit layer) and `check:literal-colours` AuthFrame 4 → 6 (the two orbit-ring
washes, which no flat border token can be).

### 🔴 One finding worth more than the conversions: a formatter hid ten permission codes

`scripts/generate-screen-permission-sets.mjs` reads a screen's codes with a SINGLE-quoted matcher.
Three files had been formatted by `prettier --write` run from the REPO ROOT — which resolves a
different config and writes double quotes — so ten codes were invisible to the generated map:
five on `/incidents`, two on `/complaints`, three on `/vendors/[id]`. Every one gates a control on
the screen that was hiding it, so the map was simply SHORT.

⚠️ **AND NOTHING FAILED.** `tsc` is happy either way, eslint has no opinion, and
`check:screen-permissions` compares the generated file against the generator's own output — which
agreed, because both were blind in the same direction. It surfaced only when the gate demanded a
regeneration after `/incidents`' conversion.

⛔ **AND THE GENERATOR IS NOT MADE QUOTE-AGNOSTIC**, because `grantScreen` hands out a screen's
codes and widening that matcher widens what one click GRANTS — this repository has already built
and reverted a general widening of that generator for exactly that reason. ⟶ The SOURCE is held
to one quote style instead: `apps/web/test/permission-literal-quotes.test.ts`, budget ZERO, which
names the file and the command to fix it. **Plant: one code back in double quotes fails it by
name**, reverted and proven byte-identical by sha256.

⚠️ **AND THE SAME CAUSE BROKE TWO `packages/db` SPECS THAT READ THE WEB SCREENS AS TEXT** — a
suite CI runs and this session had not. One keyed on double quotes and read **0** codes on a file
carrying all three; the other used a one-line needle that prettier's wrapping defeated, which is
the **fourth** recorded instance of that class (`dbCheckConstraint`, the four-line `.slice(`, the
`fmt(` trailing comma). Both matchers are structural now; ⛔ neither screen was re-formatted back.

### 🔴 AND `main` WENT RED ON THE MERGE COMMIT, ON A BYTE-IDENTICAL TREE

PR #103 passed **6/6 by name** on `f2bc12d1` with zero failed steps, and `main`'s own run on the
merge commit `24614b55` FAILED — `git diff f2bc12d1 24614b55` is **empty**, so the same code did
both. Three tests, two causes, and only one of them was ever about timing:

**(1) 🔴 `roles.spec.ts`' system-role test was reading the WRONG BUTTON, and it was never a flake.**
The locator resolved **14 times** to a stably ENABLED control — a slow render shows an element
MISSING, not steadily wrong. `RoleAdminScreen` mounts `ScreenGrants` TWICE: the creation form,
where the grant buttons are correctly enabled because a new role is not a system role, and the
edit panel, where `disabled={editing.isSystem}`. Both published the same `screen-grants-list` and
`screen-grants-toggle` hooks, so `getByTestId(…).last()` followed whatever was last in the DOM.
⚠️ **AND THAT FILE'S OWN HEADER HAD ALREADY PAID FOR THE CLASS** — «two matrices on one page with
the same `data-code` hooks — which broke three pre-existing tests with a strict-mode ambiguity».
That was fixed by sharing ONE component, which is right, and is what left two INSTANCES of it
indistinguishable. ⟶ `ScreenGrants` takes a REQUIRED `instance: 'create' | 'edit'` and publishes
`data-screen-grants`, so a third caller must say which it is; the three `.last()` sites are scoped
to the edit panel. **Plant: the hook removed kills exactly those 3 of 38 BY NAME**, reverted and
proven byte-identical by sha256.

**(2) ⚠️ AND THE BOTH-THEMES SWEEP WAS RACING ITSELF.** `playwright.config.ts` sets
`fullyParallel: true`, so the light and dark sweeps went to two workers and walked 111 routes EACH
at the same time against one `next start` — 222 route renders on a two-vCPU runner. The heaviest
screen in the sweep, `/dashboards/compliance` (eight tiles, seven breakdown tables), took longer
than the anchor's 20 seconds to put its shell up, so BOTH sweeps failed their own non-vacuity
floor naming that one route, through all three CI attempts. ⟶ `test.describe.configure({ mode:
'serial' })`: the two tests are the same walk in two themes, so running them together buys nothing
and doubles the load the sweep itself creates. Observable — `--workers=4` now reports
«Running 2 tests using 1 worker».

🔴 **AND THAT WAS NOT ENOUGH, WHICH THE FIX'S OWN CI RUN PROVED.** With the sweep serial and the
anchor raised to 45s, PR #104 came back **6/6 green with «1 flaky»** — and the flaky one was the
LIGHT sweep, failing its first attempt on **`/insurer-accounting`**, a different route from the one
that failed before. ⟶ So, measured 2026-12-12 across two CI runs, it is not one slow
screen: it is whichever route is rendering while the suite's other workers hold the runner's two
vCPUs, and **any** timeout can be exceeded under enough contention. A bigger number only moves which run is unlucky.

⟶ **The anchor is tried TWICE**, with a `page.reload()` between, at 30s each. ⛔ The claim is
unweakened and that is proven rather than argued: an anchor no screen can satisfy still names
**98 routes** as unmounted and fails the floor, so a route that genuinely cannot mount fails the
first wait, the reload and the second. What goes away is one unlucky render deciding a 111-route
walk.

⚠️ **AND «1 flaky» IS WHY THIS WAS CAUGHT AT ALL.** The step was GREEN; Playwright reports a
retry-passing test as flaky rather than failed, so reading the step's conclusion would have
declared the fix complete. It was the test NAME in the flaky line that showed the repair was
half a repair.

⚠️ **AND THE LESSON IS ABOUT `retries: 2`.** CI retries twice, and a test that passes on a retry
leaves the step GREEN and is reported flaky rather than failed — so defect (1) could have been
failing intermittently for some time while every PR run went green. A green step is not the same
claim as a green test.

### Standing rules

⛔ No credential changed or printed · nothing under `.github/` · no database dropped, reset or
emptied · neither demo tag moved · no permission granted to any role in any office · no api route
widened · commission and loss-ratio computation untouched · one worker.
