# message 74 — the plan

Owner decisions **199** (done means a picture), **201** (what blocks, you build — nothing comes
back unfinished) and **202**. Twenty-five rows, worked in order.

## why this message exists, in one paragraph

The coordinator audited modules 1 and 2 on 15 December against message 70 **line by line**. Seven
requests in message 70 were never built and appear in no report; message 70 §6's census declared
**six** known-value fields where the walk named about forty-five; and the «specific requests from
the walk» list was carried into no checklist at all.

🔴 **Nobody hid anything, and that is the finding.** The lists that were measured were SHORTER
than the message, and every gate over them was green about the list it held rather than about the
message it came from — `check:known-domain-fields` reports «6 declared, 0 blocked» truthfully, and
`check:section-5-worklist` reported **76 of 76** against a product with **117 `page.tsx` files**.

⟶ So the rows below are **message 70's own sentences, copied verbatim**. A row may be ADDED. No row
may be shortened, merged or reworded. And the two lists that shrank are now **generated from the
population they describe** rather than declared by hand: §5's worklist from the filesystem, and
the known-value census from the screens.

## the states are a closed set

`open` / `in progress` / `done`. A fourth word is refused rather than read as something —
«mostly done», «done (pending review)» and «n/a» are each an open row wearing a word that reads as
closed.

A `done` row names a COMMIT, a SCREENSHOT and a PROOF. All three are checked: the commit and the
proof non-empty, the screenshot present on disk at 1400x900 or larger, a real PNG by its own magic
bytes, and distinct from every other row's.

**Decision 199's capture rule is unchanged**: the shot is taken by Playwright, signed in on the
seeded demo database, light theme, Arabic, 1400x900. `e2e/support/shot.ts` refuses to write a file
while a load-error sentence is on the page, so a picture of a screen whose data never arrived
cannot be filed as evidence.

## rows 1–6 are Part A — message 70's «Specific requests from the walk», verbatim

## rows 7 and 7a–7k are Part B — message 70 §6, and the census is generated

## rows 8 and 9 are Part C — the two measurements module 2's paper asks for

## row 9b is Part C2 — the one half-built item of module 1's own paper

## rows 9c, 9d and 9e are Part C3 — the two lists nobody may shorten again

## row 10 is Part D — proof

| # | item | state | commit | screenshot | proof |
|---|------|-------|--------|------------|-------|
| 1 | A1 «Customer onboarding (individual or company): a wizard with free navigation — «السابق» / «التالي» and a step list she can click in any order, each step saved as she goes; the last button is the only one that creates the customer and starts KYC.» | done | af48e597 | docs/message-74-shots/row-01-onboarding-wizard-free-navigation.png | 🔴 **THE WIZARD CREATED THE CUSTOMER ON STEP 2, AND THAT IS WHY FREE NAVIGATION WAS IMPOSSIBLE.** `handleProfileSubmit` called `createCustomer` + `startKyc`, and steps 3-5 then POSTed each UBO and each document against `customer.id` — so going back was not a missing button, it was a row that had already committed. ⟶ Every step collects into a DRAFT and `finishOnboarding` does all five acts in one press (create → owners → documents → start KYC → submit), same order, same end state. 🔴 **AND THE DRAFT COULD NOT LIVE IN THE BROWSER.** The form holds `nationalId`, the contact pair and every UBO's national ID — Highly Confidential BY NAME in `sensitive-data-handling.md`, whose rationale refuses «an unencrypted, wide-retention, wide-access channel», which browser storage is all three of. ⛔ And `sessionStorage` would have passed a reload test while failing the sentence that asked for it: her walk says «بعدها ع رواق بعبي الملف الشخصي», later at leisure. ⟶ `CustomerOnboardingDraft`, ONE encrypted column for the WHOLE payload (the register encrypts COLUMNS and a nested UBO array is not one), **RLS in the same migration that creates the table** — message 73 row 20's own lesson. ⛔ **No new permission code**: all three routes ride on `customer.create`, because drafting a customer IS creating one, interrupted. 🔴 **AND A FAILURE AFTER THE CREATE WOULD HAVE INVITED A DUPLICATE.** Five routes, no transaction across them — so «تعذر إنشاء العميل — حاول مرة أخرى» after step 3 is false twice and the retry it asks for is the defect layer 1 on this same screen exists to stop. ⟶ The create button is **removed** from the screen once the customer exists, not disabled; a disabled control comes back. ⚠️ **And the «created» test read React state inside its own `catch`** — `setCreatedCustomerId` had not landed, so the branch was unreachable; it reads a local now, the same stale-closure shape the autosave carries a note about. ⚠️ **THE PLANT DID NOT FIRE THE FIRST TIME, AND THAT IS THE SHARPEST FINDING HERE.** Removing the draft save from `goTo` entirely left 35/35 green — because the test attached a document FIRST, and `handleAddDocument` saves the whole draft, silently persisting every field navigation was meant to save. **The test was passing on a product where moving between steps saved nothing.** ⟶ The reload now happens with nothing but navigation behind it, the plant kills it BY NAME, reverted and proven byte-identical by sha256 (`92663c3e…`). ⚠️ **And the capture found what thirty-five tests could not**: three FULL-WIDTH blue bars across the foot of the panel, because `buttonStyle` is the sign-in form's and carries `width: 100%`. ⟶ The `Button` primitive, «ابدأ جديد» a small `danger` at the far end rather than a third peer. **THREE RATCHETS FELL**: `check:raw-controls` SCREEN **267 → 263**, `check:inline-styles` SCREEN **716 → 715**, `check:opacity-muting` **58 → 57**. ⚠️ `e2e-anchored-reads` caught a vacuous `.evaluateAll` in the new capture spec, and `encrypted-fields.spec.ts`'s exact-equality pin refused the branch until the new entity was declared — both gates doing exactly what their comments promise. **VERIFIED:** api **tsc 0** · api **EMITTING build rc=0** · api unit **339 files / 4449 tests** · web **tsc 0** · web unit **84 files / 899 tests** · `customers` + `message-74-items` **36/36** against a fresh production build proven by `.next/BUILD_ID` · `db:divergence` **27/27** · `check:screen-pass` rc=0 · eslint rc=0 on every touched file. |
| 2 | A2 «consents and DSRs live as tabs in the customer file, with the office-wide queue under «حماية البيانات».» | done | 75bea574 | docs/message-74-shots/row-02-customer-file-consents-and-dsr.png | ✅ **TWO PANES IN THE FILE, EACH GATED ON THE CODE ITS OWN ROUTE REQUIRES** — `consent.manage` for `GET /consent-records`, `dsr.log` for `GET /dsr`. ⛔ No new code and no looser one; the office-wide `/consent` and `/dsr` stay as the queue, which is her sentence's second half. ⚠️ **Message 71 had built the counted tab as a LINK and said why it stopped** — «without building a second, ungated path to rows `/consent` gates». That named the hazard and drew the wrong conclusion: the answer is to gate the PANE on the same code, not to leave the file without the rows. 🔴 **AND ROW 2's WORK FOUND A LINK THAT HAD BEEN LANDING IN THE WRONG PLACE SINCE MESSAGE 71.** `customer-file.config.ts` builds the counted `consents` tab as `/consent?customerId=${id}` — and **`/consent` never read `?customerId=`**, so the reader arrived at the WHOLE OFFICE's register with a count beside the tab belonging to one customer. ⚠️ That is message 71's own class — «a link can be dead without being broken» — shipped in the commit that named it, and `api-hrefs-resolve.py` cannot see it because the screen does exist. ⟶ Both screens read it once as the initial value now, on the `?pane=` precedent. **`/dsr` had no customer filter at all**, so one was built. 🔴 **AND THE THREE TEST WITNESSES ARE MEASURED, WHICH REWROTE THE TESTS.** The names suggest the compliance officer holds both codes; the seeded grid says **SALES holds both**, **COMPLIANCE holds `dsr.log` and NOT `consent.manage`**, and the **DPO holds both and cannot open a customer file at all**. ⟶ The compliance officer is the ONE-PANE witness, which is the case a single `canReadPdplPanes` flag would pass the other two tests and fail. ⚠️ **And `?pane=consents` is refused by the pane as well as hidden by the strip** — `pane` is client state, so the tab's absence is the door and `&& canReadConsents` is the lock. ⚠️ **Two defects came out of the capture and one out of a gate**: the DSR pane drew the SAME link in every row under a column headed «الإجراء» (six requests, six identical «acts») — one link under the table now; and `check:typed-identifiers` refused the new `/dsr` filter as a typed uuid box, so it became `EntitySearch` — **and `/consent`'s own filter was the identical defect, met on the way (195/6)**, which took the ratchet **7 → 6**. ⛔ **NOT ONE WORD OF NEW ARABIC** in either pane: every string is a key `/consent` or `/dsr` already ships, and the one new key is `dsrFilterButton` carrying «تصفية», the word `consFilterButton` holds. ⚠️ **Three recorded traps, all three walked into and all three named**: `shotAuth` registers its `/auth/me` route BEFORE the helper's catch-all, and Playwright prefers the LAST registered — so the glob swallowed the reader and all three tests photographed «This page couldn't load»; a star before a slash inside a block comment CLOSED it, and `tsc` reported a missing semicolon eight lines below; and `/dsr`'s own intake spec broke because a page-wide `EntitySearch` locator now matches two controls. **VERIFIED:** web **tsc 0** · web unit **84 files / 899 tests** · `customers` + `consent` + `dsr` + `message-74-items` **54/54** against a fresh production build proven by `.next/BUILD_ID` · **@a11y passes on the profile with eleven tabs** · `check:screen-pass` rc=0 · eslint rc=0 on every touched file. The generated screen map gained **exactly two slots** (255 → 257), reported because `grantScreen` hands out a screen's codes. |
| 3 | A3 «national-ID reveal becomes an action inside the customer and employee files, not a sidebar item.» | open |  |  |  |
| 4 | A4 «measure whether the office–insurer relationship can be created from the UI. If it is built and hidden, surface it as «+ إضافة شركة تأمين» on the company directory. Measure whether per-line insurer forms (`FormTemplate`/`FormField`) exist; if they do, show them on the insurer's record; if not, say so in the report (module 5).» | open |  |  |  |
| 5 | A5 «company (directory card opens a detail panel: e-mails and website as links, every value labelled)» | open |  |  |  |
| 6 | A6 «build the office mailbox connection screen completely; it activates when there is a public address. Say in the report exactly what is waiting on hosting.» | open |  |  |  |
| 7 | B7 the census: every text input and textarea in `apps/web`, listed in `docs/module-b-field-census.md` with route, label, what it holds and the decision, and `check:known-domain-fields` reads the census rather than a hand list of six | open |  |  |  |
| 7a | B7a sectors — already a pick-list; re-measured against the census rather than inherited | open |  |  |  |
| 7b | B7b company sizes | open |  |  |  |
| 7c | B7c cities — two levels: governorate (pick-list, the twelve) and area (free text); the governorate is not left free | open |  |  |  |
| 7d | B7d banks | open |  |  |  |
| 7e | B7e currencies | open |  |  |  |
| 7f | B7f nationalities — the provider's countries table, complete from ISO 3166-1 with Arabic names; Jordan alone is not it | open |  |  |  |
| 7g | B7g loss causes | open |  |  |  |
| 7h | B7h insurer refusal reasons | open |  |  |  |
| 7i | B7i financial ratings | open |  |  |  |
| 7j | B7j legal forms | open |  |  |  |
| 7k | B7k the six recommendation reasons (167/12) with an optional note | open |  |  |  |
| 8 | C8 module 2 §٤.٥ — the PLACE for each of the four statutory deadlines the paper says «تنزل», as `LegalValue` codes of kind duration entered from the provider's screen, each shown read-only on the durations screen once it has its article, and the CLOCK wired to `WorkingCalendar.deadlineOn` at the act that starts it or recorded in its own module's doc | open |  |  |  |
| 9 | C9 module 2 quality criterion 5 «ولا رقمَ مهلةٍ في الكود» — what role `sla-registry.config.ts`'s numbers play now, said exactly; any deadline still evaluated from a number in code is moved; gated at zero | open |  |  |  |
| 9b | C2-9b suspension by geographic branch (art. 21/b/6) — a sibling `RegulatoryActionScopeBranch`, its fold into the licence standing, the gate refusing an act stamped with a suspended branch and permitting every other branch, the Arabic refusal naming the branch, and the suspension-state screen showing it | open |  |  |  |
| 9c | C3-9c «76 of 76» was 76 of 117 — the §5 worklist is GENERATED from the filesystem, every `page.tsx` a row, and `check:section-5-worklist` fails on a route that is neither on a template nor declared; the ~36 routes wearing none are put on theirs with seeded data | open |  |  |  |
| 9d | C3-9d her walk is the checklist — `docs/walk-acceptance.md`, one row per sentence of hers that asks for something, in her words, no sentence left out, merged or summarised; every row not already done is built here, starting with the sixteen the coordinator could find no proof for | open |  |  |  |
| 9e | C3-9e the deferred items with no reason left to wait, and the coordinator's register copied into `docs/` with every line written into its module's own doc under «قرارات مسجَّلة لهذا المديول» | open |  |  |  |
| 10 | D10 full suites, merge on 6/6 + `CLEAN` + 0 flaky, `main` green by name, `docs/owner-steps-after-74.md`, then the report | open |  |  |  |

## what this gate does and does not do

It reads the table, stats the files named in it, and hashes them. It cannot tell whether a commit
hash is real, whether a picture matches the board, or whether an item was built well. The per-item
tests named in the proof cell are what hold each item; the screenshot is what the coordinator reads.

⛔ **And it cannot see the failure this message exists for**: a list that is shorter than the
message it came from. No gate over a hand-written list can. That is why rows 7 and 9c are measured
from their populations — the filesystem and the screens — and why the row text here is the owner's
sentence rather than a summary of it.
