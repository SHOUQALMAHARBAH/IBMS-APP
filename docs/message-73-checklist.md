# message 73 — the plan

Owner decisions 137, 138, **200** (each organisation sets its own days) and **201** (nothing comes
back unfinished). Nineteen items, worked in order.

**Decision 201 ruling 1 removes the end state this table used to allow.** Every row ends `done`.
There is no «reported rather than built», no «measured and reported», and no fourth word. Ruling 2
says that when something missing BLOCKS a row, the missing thing is built and gets a row of its
own — so this table is allowed to grow, and `EXPECTED_ITEMS` in the gate moves in the commit that
adds the row.

**Decision 199 still decides what «done» means**, and message 72 showed why it is not enough on its
own: nineteen rows closed against a gate that checks a picture's size, and the coordinator then
opened the pictures and found four screens that were not done — **and two proof shots with
«تعذّر الاتصال بالنظام» behind the thing they prove.**

⟶ So the capture refuses a load error now (`e2e/support/shot.ts`), and `check:message-73` adds the
cheap half: **two rows cannot be proven by one picture**, compared by bytes rather than by path.

## the states are a closed set

`open` / `in progress` / `done`. A fourth word is refused rather than read as something —
«mostly done», «done (pending review)» and «n/a» are each an open row wearing a word that reads as
closed.

A `done` row names a COMMIT, a SCREENSHOT and a PROOF. All three are checked: the commit and proof
non-empty, the screenshot present on disk at 1400x900 or larger, a real PNG by its own magic bytes,
and distinct from every other row's.

## rows 1–6 finish message 72

They are first because they are defects the coordinator measured on 14 December against shots
message 72 called done. Row 7 is the two decision papers. Rows 8–19 are the twelve items of the
module 2 plan, in the order the plan states them.

| # | item | state | commit | screenshot | proof |
|---|------|-------|--------|------------|-------|
| 1 | §0a `/audit-trail` — no identifier box for any type, Arabic type names, one label, and every date on `DateField` with a gate at zero | done | d9159854 + 0af97e2a | docs/message-73-shots/row-01-audit-trail.png | `audit-trail` 12/12 and `message-73-items` 1/1: the type list offers the types the LOG holds (77 measured, not the 18 worded workflow ones), worded — «الوثائق» asserted present and the token `Policy` asserted ABSENT exactly; no «معرّف الكيان» box on either lookup, anchored on the control that is there; «اختر العميل» asserted `toHaveCount(1)`. `check:native-date-inputs` NEW at budget zero, self-test 11/11, in `check:screen-pass`; seven more hand-typed date boxes swept, `MonthInput` added; an empty date now says «شهر/يوم/سنة» in the browser's own order. Ratchets: typed-identifiers 9→7, rendered-identifiers 6→5. |
| 2 | §0a′ the greeting carries the person's own name again; «مرحبا، كيفك يا هندسة» is the platform operator's alone | done | 48ef282e | docs/message-73-shots/row-02-home-greeting.png | `message-73-items` 2/2 — the office reader is greeted BY NAME and the operator's sentence is asserted ABSENT, anchored on the heading; and the operator gets hers with NO name anywhere in it. `exact: true` is load-bearing on the absence («Welcome» is a substring of «Welcome, Sales Officer»). `homeWelcomeGeneric` deleted, not left unrendered. home + home-three-layers + message-72-items 46/46. |
| 3 | §0b home «شغلي اليوم» is a real queue — what it is · how many · how long the oldest has waited · one named act, the whole row a link | done | bac63b51 | docs/message-73-shots/row-03-home-work-queue.png | `message-73-items` 1/1 — every row carries an act word, «أسنِد دوراً» asserted by name and «افتح» refused; the oldest row's age read as words; the no-`elapsed` row asserted to show NO age (both-or-neither); and ZERO interactives inside a row, so it is one click target. 24 act words registered in §٣٤. The four message-72 captures that were photographing «تعذّر الاتصال بالنظام» are routed: 27/27. |
| 4 | §0c `/settings/customer-import` shows one step at a time, and the column mapping picks the file's own headers | done | 4c656106 | docs/message-73-shots/row-04-customer-import.png | `message-73-items` 1/1 — the first card open and the other three asserted ABSENT anchored on it; «السابق» absent on step one; «التالي» walks forward and «السابق» back; «التالي» DISABLED with its reason on an unsatisfied step; and the picker proven to offer the FILE's own heading (`Kind`, a column of no template we ship). customer-import 10/10 re-pointed through `openStep`; message-72 item 10 walks the steps. |
| 5 | §0d the «إلغاء» button clear of the role name, and a distinct icon per destination in a collapsed rail that fits without scrolling | done | 1676dc12 | docs/message-73-shots/row-05-rail-collapsed-broadest.png | `message-73-items` 2/2 + `rail-icons.test.ts` 3/3: 90 destinations on 90 DISTINCT glyphs (was 34, with 70 sharing), proven twice — on the list and on the rendered rail's own SVG geometry; the collapsed rail asserted to hold every link INSIDE its own box for the broadest role (90 codes, 50 destinations), which no overflow setting can fake. A plant putting `/employees` back on a shared glyph fails by name, reverted byte-identical. 57/57 across rail-collapse + navbar + shell-scroll + message-72-items. |
| 6 | §0e `docs/owner-steps-after-72-73.md` — the exact lines the owner runs for both messages | in progress | ad7bbcb2 |  | `docs/owner-steps-after-72-73.md` written: six numbered steps with the exact PowerShell lines, what each prints, a table of what each PART of the top-up adds and which message asked for it, and a table of what NOT to run with the reason. ⚠️ Its PART E row names message 73's calendar data, which lands with row 18 — so this stays `in progress` until that is true rather than shipping a page that promises a step the seeder does not take. |
| 7 | decisions 200 and 201 copied with index rows, and the module paper corrected where ruling 5 strikes its limit | done | PENDING07 |  | `check:decision-index` reads **130 cited / 129 files / 129 rows** with every stated figure measured — the two papers copied byte-identically (sha256) and both index rows SLICED by script from each paper's own `## القرار بجملة`, header ١٢٧ → ١٢٩. `docs/modules/module-02-calendar-and-deadlines.md` records the struck limit IN PLACE rather than deleting it — «كان مكتوباً هنا … ⟶ القرارُ ٢٠٠ حكمُ ٥ يشطبه بنصِّه» — and §٣-ب, §٤.٣, §٦.٣ and §٧.٢ carry «ينبّه ويسجّل ولا يمنع»; its «قراراتٌ مسجَّلة» section lists all five rulings with what each cost this paper. ⚠️ **And the gate refused the branch TWICE, both mine.** A comment of mine cited a decision number that has NO paper — written from memory, where the phrase «ينبّه ويسجّل ولا يمنع» is decision 126's own title; and decision 49's stated citation figure read 49 against a measured 50, the row-1 chooser having added one. ⟶ The digit was corrected and ⛔ the Arabic noun left alone, which is that gate's own printed instruction. 🔴 **And the correction could not NAME the wrong number**: this gate reads comments, so a note about a citation IS a citation — saying it would have left a phantom for somebody to declare. ⛔ Declared NOT A SCREEN: a transcription is checked by sha256 and by the gate, not by a picture. |
| 8 | #1 the old-assumption report, before any wiring — every call site, what it counts today, whether its answer changes | done | af066246 |  | `docs/module-2-old-assumption.md` + `check:business-day-call-sites` (self-test 6/6, in `check:screen-pass`): 11 non-spec importers, 13 call sites, 7 whose answer CHANGES, 1 already caller-decided, 5 that never read a calendar — with what moves measured on the dev database (SlaTimer 408, SlaPolicy-in-business-days 12, SlaHoliday 24, DSR 8, RFQInsurer 61, cycles 0). The gate refuses the branch if a call site is not named in the paper, and the script refuses ITSELF if its «1 caller-decided» ever disagrees with the util's own header. ⛔ Declared NOT A SCREEN in the gate, with the reason. |
| 9 | #2 the office's working week — any set of weekdays, audited, a chain and not an overwrite | open |  |  |  |
| 10 | #3 the insurer's working week, on the office's own insurer record and on the provider's directory entry | open |  |  |  |
| 11 | #4 two holiday calendars — the provider's fixed-date official ones, and each office's own movable and private days | open |  |  |  |
| 12 | #5 one function, and every deadline names whose days it counts on — a deadline without one refuses to save | done | eedc2f69 |  | `WorkingCalendar` + `businessDayOptionsFor` is the ONE function every deadline reads (`modules/calendar/working-calendar.config.ts`, pure, no I/O — `business-days.util.ts`'s contract kept). `SlaCalendarOwner` is `OFFICE`/`COUNTERPARTY`/`CALENDAR_DAYS` with **no column default and no `@IsOptional()`**, so a deadline that names nobody does not save: `sla-policy.dto.spec.ts` 5/5 over class-validator itself, the refusal carrying `CALENDAR_OWNER_REQUIRED` (declared in the census, worded `drCalendarOwnerRequired`, registered §٣٦). **Plant: `@IsOptional()` put back kills it BY NAME**, reverted and proven byte-identical by sha256. 🔴 And the spec caught MY OWN comment being false — `@IsOptional()` skips `null` as well as `undefined`, so an update could blank the owner and meet Postgres's NOT NULL as a 500 with no named code; `@ValidateIf` reads `undefined` as «not changing this» and anything else as an answer. ⛔ Declared NOT A SCREEN in the gate. |
| 13 | #6 every call site wired, proven by the two-office example and by an insurer whose week differs | done | eedc2f69 |  | All 7 call sites whose answer changes are wired through `WorkingCalendarService` (`@Global`, because 13 sites sit in 6 modules and the easy path must be the right one). **Two-office proof** — one receipt, one day, a Fri+Sat office and a Thu+Fri office, two correct dates (2027-01-12 and 2027-01-11): `sla-timer.service.spec.ts`. **Insurer proof** — one RFQ, two companies, the same send and the same 3-day window, one chased and one not, and the week asked PER COMPANY (`rfq.service.spec.ts`, decision 200 ruling 2's «حتى ولو هما مختلقين»). 🔴 And the two-office test caught the fix being silently inert: `businessDayOptionsFor` in `sla-status.config.ts` reads `customWeekendDays` ONLY under `calendarType: 'CUSTOM'`, so the organisation's rest days reached nothing and both offices got one date — every existing test passed, all of them stubbing Fri+Sat. **Plant: the sweep reading `forOffice` instead of `forCounterparty` kills the insurer proof BY NAME** and leaves 45 green, reverted byte-identical. api unit **336 files / 4418 tests**. ⛔ Declared NOT A SCREEN. |
| 14 | #7 extended by an office holiday: the note beside the date, the inspection book, and nothing refused | open |  |  |  |
| 15 | #8 the durations screen — what cites an article is read-only, what cites our own standard is the office's | open |  |  |  |
| 16 | #9 «أرقام يقرّرها مكتبك» gains its durations entry (138), in the list module 1 shipped | open |  |  |  |
| 17 | #10 the three screens on the boards, and the insurer's week in its existing panel | open |  |  |  |
| 18 | #11 demo data for every state, additive and safe to re-run | open |  |  |  |
| 19 | #12 full proof, `main` green by name, 0 flaky, and the two lists the coordinator needs | open |  |  |  |

## what this gate does not check

It cannot tell whether a commit hash is real, whether the picture matches the board, or whether an
item was built well. It reads the table, it stats the files, and it hashes them. The per-item tests
named in the proof cell are what hold each item; the screenshot is what the coordinator reads.

**And it cannot see the one thing message 72 was caught by**: a picture of a screen whose data
never arrived. That is the CAPTURE's job — `e2e/support/shot.ts` refuses to write a file while a
load-error sentence is on the page — and this gate holds only that no row was quietly left behind,
no `done` row was written without a picture, and no two rows share one.
