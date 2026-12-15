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
| 1 | A1 «Customer onboarding (individual or company): a wizard with free navigation — «السابق» / «التالي» and a step list she can click in any order, each step saved as she goes; the last button is the only one that creates the customer and starts KYC.» | open |  |  |  |
| 2 | A2 «consents and DSRs live as tabs in the customer file, with the office-wide queue under «حماية البيانات».» | open |  |  |  |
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
