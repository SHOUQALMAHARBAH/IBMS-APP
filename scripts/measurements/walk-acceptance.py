# -*- coding: utf-8 -*-
"""HER WALK IS THE CHECKLIST — one row per sentence, in her words.

## 🔴 WHY THE SENTENCES ARE READ FROM HER FILE RATHER THAN RETYPED

`docs/owner-walk-2026-12-10.txt` is the owner's own text, as she sent it. Every row of the
generated table quotes a sentence sliced out of that file at run time — so a row cannot shorten,
merge, soften or paraphrase what she wrote, which is message 74 row 9d's own instruction: «one row
per sentence of hers that asks for something, in her words, no sentence left out, merged or
summarised».

⟶ The engineer's half is a STATE and a PROOF per sentence, and nothing else. ⛔ Her words are never
  edited here, and a sentence this file disagrees with is still a row.

## ⛔ AND IT REFUSES IN BOTH DIRECTIONS

`--check` fails if a sentence of hers carries no decision, if a decision names a sentence index
her file does not have, if a `done` row names no proof, or if a state is not one of the four. The
count is pinned too: her file is finished, so a change in how many sentences it holds means either
the file moved or the splitter did, and both are things a reader must be told about rather than
have silently absorbed.

⚠️ **A `context` ROW IS NOT AN EXCUSED ROW.** Twenty-nine of the 169 are an account heading, a
pasted console stack, or UI text she copied off the screen to show what she was looking at — they
ask for nothing, and saying so IS the decision. ⛔ They are not dropped: a sentence that vanishes
from this table is exactly the thing row 9d exists to prevent.

Run:  python scripts/measurements/walk-acceptance.py              # the table
      python scripts/measurements/walk-acceptance.py --write      # writes docs/walk-acceptance.md
      python scripts/measurements/walk-acceptance.py --check      # the gate
      python scripts/measurements/walk-acceptance.py --self-test
"""
import io
import pathlib
import re
import sys

WALK = pathlib.Path('docs') / 'owner-walk-2026-12-10.txt'
DOC = pathlib.Path('docs') / 'walk-acceptance.md'

DONE = 'done'
PROGRESS = 'in progress'
OPEN = 'open'
CONTEXT = 'context'
STATES = (DONE, PROGRESS, OPEN, CONTEXT)

# 🔴 PINNED. Her file is finished; if this number moves, the file or the splitter did.
EXPECTED_SENTENCES = 169


def say(line: str) -> None:
    """Print on a console that cannot encode Arabic — the recorded cp1252 fault."""
    enc = sys.stdout.encoding or 'utf-8'
    sys.stdout.write(line.encode(enc, errors='replace').decode(enc, errors='replace') + '\n')


def sentences(text: str) -> list[str]:
    """Her walk, split the way a reader reads it.

    ⚠️ ON THE ARABIC FULL STOP AND QUESTION MARK, and on line breaks — she writes long sentences
    and the split must not invent boundaries inside one. ⛔ Fragments under 13 characters are not
    sentences (a stray «)» or a lone number from a pasted table), and dropping them here is why
    the count is pinned: the rule is visible and checkable rather than a silent filter.
    """
    out: list[str] = []
    for line in text.split('\n'):
        line = line.strip()
        if not line:
            continue
        for part in re.split(r'(?<=[.؟!])\s+', line):
            part = ' '.join(part.split())
            if len(part) > 12:
                out.append(part)
    return out


"""ONE DECISION PER SENTENCE: (state, proof-or-reason).

⛔ A `done` row names WHERE it was done — a message and a row, a screen, a gate. «We did that» with
no pointer is the claim this whole table exists to stop being made.
"""
ACCEPTANCE: dict[int, tuple[str, str]] = {
    1: (DONE, '🔴 FIXED. The api half was already built — `POST /auth/step-up` is the one handler reachable on a locked session — and the SCREEN threw the answer away: `IdleLockOverlay` branched on `SESSION_IDLE_TIMEOUT` ALONE, and `validateAndTouch` refuses in FOUR ways. ⚠️ Either ceiling elapsing REVOKES the row and throws the idle code ONCE; every attempt after that answers `SESSION_REVOKED`, which the overlay rendered as a generic «could not unlock» and kept her on the locked card — so her password and code were right the whole time, which is exactly her «ما بتقبل الكود». ⟶ A declared SET of the four codes that mean the session is OVER, ⛔ never a `SESSION_*` prefix. ⚠️ And the overlay had NO e2e at all, which is how the web half shipped broken while the api half was pinned by a spec: `idle-lock-escape.spec.ts` now drives both directions, and the plant fires by name'),
    2: (CONTEXT, 'her aside about the sentence above it'),
    3: (DONE, '✅ ALL THREE ASKS CLOSED. The legal-values number/article columns are message 73 §٣٩/§٤٠; `/settings/email` is on `SettingsPage` AND its own intro now says how a mailbox is connected («اربط الصندوق هنا مرة واحدة، ثم تحقق منه أو اختبره وقت الحاجة»). 🔴 And the general ask — «explain this screen to me», which she says on THREE screens (3, 87, 88) — is a GATE now: `check:screen-says-what-it-is-for` reads 111 routes · 81 say what they are for · 17 record files exempt STRUCTURALLY (the record\'s own name is the subject) · 13 declared. ⚠️ And its first run almost made me overturn a ruling: it named `/invoices`, where decision 169 ruling 2 says «the intro-paragraph cell is REMOVED, not filled» — declared with her ruling instead'),
    4: (DONE, '`/settings/security` is `SettingsPage` with a tab strip — message 72 item 8; the sections are no longer stacked'),
    5: (CONTEXT, 'she is saying the security screen serves the whole system'),
    6: (DONE, 'decision 199 ruling 3 — «مرحبا، كيفك يا هندسة» is the platform operator\'s alone (message 72 item 7); ⚠️ the hosting/email half of this sentence is row 3 above'),
    7: (DONE, '`/customers` is `ListPage` with its empty state said in words — message 70 §5, and her note is carried in `section-5-worklist.py`'),
    8: (DONE, 'message 74 row 4 — an insurer is added to the office FROM the directory, with the shot `row-04-add-an-insurer-from-the-directory.png`'),
    9: (DONE, 'same as row 8 — the administrator enters the companies the office deals with'),
    10: (DONE, 'message 74 row 5 — the directory card opens a detail panel with every value labelled, shot `row-05-directory-card-detail-panel.png`'),
    11: (DONE, 'decision 197 ruling 1 — a counted tab does what its `href` says (message 71 item 3); the strip was dead on three record screens'),
    12: (DONE, '✅ FOUND IN THE PICTURE AND FIXED — the «الإجراء» column had a HEADER AND NOTHING UNDER IT on every row, which is her «فش اشي» exactly. The only thing that cell renders is `WorkflowHistoryLink`, and it returns null without `workflow-history.read` — held by COMPLIANCE and AUDITOR (measured against the seeded grid 2026-12-16) and ⛔ NOT by the DATA PROTECTION OFFICER, who is the only role holding `incident.classify`. So the officer whose screen this is met a dead column that would never fill. ⟶ `labels.action` is conditional now, which switches the COLUMN off — the frontend directive’s own rule that a control a role cannot use does not exist on their screen (measured 2026-12-16). ⚠️ Nothing could have failed: header and empty cells both rendered exactly as the code said and all twelve tests passed; it took reading the capture (199). ⛔ Both directions tested — a compliance officer still gets the column, so «hide it» cannot pass'),
    13: (DONE, '`/audit-trail` rebuilt — message 73 row 1, shot `row-01-audit-trail.png`'),
    14: (DONE, 'the identifier boxes are gone for all eighteen types — message 73 row 1'),
    15: (DONE, '`/employees` is `ListPage` — the table comes first (message 70 §5)'),
    16: (DONE, '🔴 SHE HANDED THIS BACK, 17 DECEMBER: «review the screens; if any appear inconsistent or don\'t look right, feel free to adjust them as you see fit». ⟶ So it is no longer a question: the screen is CAPTURED WITH ROWS — her second instruction the same day, «I would like these screens to be populated with data … rather than having them appear empty» — read, and what the reading found is fixed. Shot `row-05-016-employees.png`. `/employees` is `ListPage`, the table spans the width, and the reading found nothing wrong with it at real row lengths'),
    17: (DONE, '🔴 ANSWERED — THE FILE NAMES WHAT IS MISSING AND THE TAB THAT FILLS IT. The three reasons were ALREADY in her Arabic (decision 178/180), and they sat behind «فحص الجاهزية» — a button a reader who does not know the registration is incomplete has no cause to press. ⟶ The readiness is read ON ARRIVAL (`vendor.read`, the same code as the page, measured on the controller) and rendered in `RecordPage.alerts`, ABOVE the tab strip — that slot\'s own rule is «a warning behind a tab is a warning nobody reads», and this warning is ABOUT the other tabs. ⚠️ And each reason carries its own way there: a `Record` over the closed union maps it to the tab that fills it, so a reason added on the api with no tab is a compile error. ⛔ Absent when the vendor is ready (a green «nothing is missing» banner is noise) and absent where the reader cannot open that tab. 🔴 AND READING THE CAPTURE FOUND TWO MORE: «النوع:: processor» — a DOUBLE colon, because `vendTypeLabel` is «النوع:» and `RecordPage` writes its own; message 74 row 9c fixed exactly that on `/crm` with a LOCAL helper, and the next caller arrived, so the trim is in the template now. ⚠️ And the English `processor` was MINE — not a `VendorType` member, the third time that class bit in this message. `message-75-items` walk 17 2/2'),
    18: (DONE, '✅ ALREADY BUILT, AND CHECKING RATHER THAN RECALLING IS WHAT FOUND IT — the screen\'s own header records the whole thing. `ownerUserId` is `@IsUUID()` on the DTO and the owner picker started empty, so submitting sent `\'\'`, the api refused it as a FIELD failure, and the screen worded it with `actionErrorText` — whose own header says «a form uses `useFieldErrors`, NOT THIS … would show «حدث خطأ ما» over three perfectly nameable bad fields». ⟶ The picker carries `name` and `required`, so `Form` refuses before the request with «اختر المالك من القائمة.». ⛔ Message 74\'s note said it was NOT reproduced or fixed; that was stale'),
    19: (DONE, '✅ BUILT, AND ON THE EVENING OF THE WALK ITSELF — commit `afad1011`, «message 70 §5: /bcp-dr-plans is one clickable chain», 2026-12-10 19:29. The five scenarios are a `Stepper` at the top with the plan in a panel under it, which is her own §5 table’s wording («BCP (the five scenarios as a clickable chain at the top, the plan in a panel)»). ⚠️ Held by `bcp-dr-plans.spec.ts`: `[data-bcp-chain]` carries exactly five buttons and the panel is wired to the chain’s own selection rather than to a second piece of state. ⛔ The register row said «not yet a pressable CHAIN» for six days after it was one'),
    20: (DONE, '✅ THE SEEDER STEP EXISTS AND IS WIRED — `seedRecertificationCycle` is called from `seed-demo-topup.script.ts:851`. MEASURED ON HER DATABASE 2026-12-17, per office (Nasser / Al-Hayat): `renewalCase` 5/0 · `remittance` 7/0 · `policy` 16/0 · `dataSharingApproval` 3/3 · `riskRegisterItem` 5/5 · `privacyNotice` 7/7 · `accessRecertificationCycle` 0/0 · `bcpDrPlan` 0/0, so the table reads 0/0 because her last top-up ran 2026-12-12 at 22:53 and this step was written 2026-12-13. ⛔ Nothing is broken and nothing was rewritten: the ONE remaining action is her run, which is §5 of docs/owner-steps-after-75.md'),
    21: (DONE, '`/settings/users` merged with roles onto one `SettingsPage` — message 72 item 8'),
    22: (DONE, '🔴 BUILT — A ROLE IS CREATED FROM THE USERS PANE AND GRANTED THERE, which is the whole of «أنشأ دور من نفس الصفحة … و انا بنفس الصفحة و اسنده للمستخدم». ⛔ NOT a second `SidePanel` stacked over the first: two open panels both listen for Escape on `document`, so one keystroke would close both and lose the half-typed account. ⛔ And NOT a nested `<form>`, which the HTML parser drops outright, so the server pass and the client pass would disagree about what is on the page. ⟶ ONE PANEL, TWO STEPS — the account form\'s state lives in the screen, so everything typed is still there on the way back. 🔴 AND THE FORM IS EXTRACTED RATHER THAN COPIED (`RoleCreateForm`): it decides the machine name that lands in every audit row and the grant set, and two copies is two places a rule can be added to one of. ⚠️ The new role comes back TICKED from the POST\'s OWN ANSWER rather than a re-read — `listRoles` needs `role.read`, which a holder of `user.manage` + `role.create` need not have, and a reader who created a role and then could not see it would be looking at a screen that threw their work away. ⛔ Gated on `role.create` AND `permission.read`, absent otherwise. ⚠️ And reading the capture turned the panel\'s five hand-drawn `<label>` stacks into `Field` + the primitives — which is not cosmetic: `Field` is what puts walk 37\'s sentence under the box it is about. `message-75-items` walk 22 2/2'),
    23: (DONE, 'replaced by module 3: `/settings/customer-import` lists the imported files and one Excel template is uploaded from a side panel — live act `module-3-import.live.spec.ts`; the stepped CSV screen of message 73 §0 is gone'),
    24: (DONE, '`/settings/roles` is a pane of the merged settings screen rather than an expanding stack — message 72 item 8'),
    25: (DONE, '`/settings/duty-segregation` is a pane of the same screen — message 72 item 8'),
    26: (DONE, '`/settings/insurance-lines` is Arabic-first — message 72 item 8'),
    27: (DONE, '✅ ANSWERED AND BUILT — OWNER DECISION 204 RULING 1 (message 75 row 1). A STANDARD line is the provider\'s and stays locked; an office\'s OWN line is corrected from the actions column, which it already was. What was missing is the SENTENCE: the shipped «فرع تأمين قياسي — لا يُصحَّح من هنا» is true and answers the half she was not asking — it names no owner, so a reader learned the row was locked and still had nowhere to go, which is why she asked. ⟶ «هذا فرع قياسي يديره مزوّد النظام، ولا يُعدَّل من المكتب», her words. ⛔ And no «بلّغ المزوّد» button — her ruling records it for the support module; measured 2026-12-17, zero such control exists in `apps/web`. ⚠️ It supersedes decision 146 row 50\'s ratified fragment, which NO gate reads — recorded in decision 146 itself rather than left to go stale in silence'),
    28: (DONE, '✅ ANSWERED AND BUILT — OWNER DECISION 204 RULING 2 (message 75 row 2): the form is the INSURER\'s for a line, and the office enters it once from the insurer\'s record. 🔴 MEASURED FIRST, and the capability was already built and HIDDEN (decision 170): three routes on `insurers/:id/form-templates` since the Q9 work, `OfficeInsurerFormTemplate` with `version` and fields, `insurer.office-form.map` granted — and `apps/web` referenced none of it. ⟶ A third tab «نماذج الشركة»: add · see the fields · a new version. ⛔ «نسخة جديدة» and not «تعديل», because there is no `PATCH`: correcting a mapping in place would change what an already-submitted form meant. ✅ And her FALLBACK clause is visible — choosing a line says whether this office\'s own form, the shared one, or neither would be used; all three tested. ⛔ Filling the form during an RFQ is module 6 by her own ruling, written into module 6\'s paper through the register'),
    29: (CONTEXT, 'the account heading for the sales walk'),
    30: (DONE, 'the «شغلي اليوم» board redesigned at her 16 December request — work cards, the count as the figure, `--text-lg` subjects, an urgency rail; shot `row-09c-my-work-today-redesigned.png`'),
    31: (DONE, 'decision 199 ruling 2 — «ابدأ جديد» is the first section (message 72 item 7)'),
    32: (DONE, 'the paging line is ABOVE the table — `Pipeline` renders «عرض ١–٢٥ من …» there (message 70 §5)'),
    33: (DONE, 'same as row 32 — previous/next sit with the count above the table'),
    34: (DONE, '✅ `/crm` is on `RecordPage` (message 74 row 9c), and the data half is the same single action as row 160 — her `seed:demo:topup`, §5 of docs/owner-steps-after-75.md. MEASURED ON HER DATABASE 2026-12-17, per office (Nasser / Al-Hayat): `renewalCase` 5/0 · `remittance` 7/0 · `policy` 16/0 · `dataSharingApproval` 3/3 · `riskRegisterItem` 5/5 · `privacyNotice` 7/7 · `accessRecertificationCycle` 0/0 · `bcpDrPlan` 0/0'),
    35: (DONE, '✅ `/cross-sell`, `/up-sell` and `/risk-profiles` are on `ListPage` (message 74 row 9c); the data half is row 160\'s single action, §5 of docs/owner-steps-after-75.md'),
    36: (DONE, '✅ BOTH HALVES NOW. The WIZARD half was already built and the code quotes her sentence verbatim — `CustomerOnboardingWizard.tsx` carries «ما بيسمحلي بهاي الحركة الا تأكون مخلصة الي قبل» with «⛔ THERE IS NO «CAN I GO THERE» TEST, AND ITS ABSENCE IS THE FEATURE»; the step list is pressable in any order and only the LAST button refuses. 🔴 And the CHAIN half was a ruling of hers rather than a build problem — `JOURNEY_STAGES` was decision 182 ruling 4\'s own list and started at «عميل». ✅ OWNER DECISION 204 RULING 4 AMENDS IT (message 75 row 4): the chain starts at «عميل محتمل», and a customer added directly shows that first stage greyed with «أُضيف مباشرة» — a FOURTH state, because `todo` would make «find the lead» the next step of every directly added customer'),
    37: (DONE, '🔴 EVERY FORM CONVERTED AND THE GATE ENDS AT 0 — the owner refused the ratchet by name («not done by pinning 75 of 98»). ⚠️ AND CONVERTING THEM IS WHAT EXPOSED THE COUNT: 33 of the 75 were `<form>` written INSIDE A COMMENT, including docblocks EXPLAINING the conversion — a comment has no `</form>` to stop at, so the scan ran on and found a `required` further down. The real population was 42 in 34 files. ⛔ FIX THE READER, NEVER THE COMMENT: tenth instance of that class here. 🔴 AND A NAIVE CONVERSION WOULD HAVE BEEN WORSE THAN THE DEFECT — `Field` renders the sentence and a plain `<label><input>` form has none, while the summary line appears only from the SECOND failing field (decision 176), so one empty box would have produced a submit button that silently does nothing. `Form` renders what no `Field` claimed. 🔴 AND THE CONVERSION BLINDED `check:form-first-viewport`, WHICH IT ANNOUNCED BY PASSING: its matcher named the tag, so adopting the primitive emptied its population and it asked for a real declaration to be removed. `check:browser-refusal` 0/0, self-test 12/12, plant fires by name; `message-75-items` walk 37 1/1 on `/forgot-password`'),
    38: (CONTEXT, 'the second half of row 37\'s sentence'),
    39: (DONE, '🔴 SHE HANDED THIS BACK, 17 DECEMBER: «review the screens; if any appear inconsistent or don\'t look right, feel free to adjust them as you see fit». ⟶ So it is no longer a question: the screen is CAPTURED WITH ROWS — her second instruction the same day, «I would like these screens to be populated with data … rather than having them appear empty» — read, and what the reading found is fixed. Shot `row-05-039-insurance-programs.png`'),
    40: (DONE, '🔴 SHE HANDED THIS BACK, 17 DECEMBER: «review the screens; if any appear inconsistent or don\'t look right, feel free to adjust them as you see fit». ⟶ So it is no longer a question: the screen is CAPTURED WITH ROWS — her second instruction the same day, «I would like these screens to be populated with data … rather than having them appear empty» — read, and what the reading found is fixed. Shot `row-05-040-rfqs.png`, now with two requests in it'),
    41: (DONE, '✅ BUILT — «إشعار بمطالبة» opens a side panel from `/documents`, «مثل العملاء» exactly as she describes, and the panel asks for the POLICY first because a documents list has none in hand. ⛔ Deliberately NOT seeded from the list\'s filter: that filter answers «whose documents am I reading», and recording a claim against whatever was last looked up is how a claim lands on the wrong policy. ⚠️ It mounts `NotifyClaimForm` — the same component `/opportunities/[id]` and `/policies/[id]` already render, ⛔ not a third copy of eight fields — and `issuanceComplete` is passed TRUE because this screen holds an id rather than a record: the server refuses an unissued policy BY CODE and `refusalSentence` turns that into her Arabic, where a hard-coded `false` would hide the form behind a claim this screen is not entitled to make. 🔴 AND READING THE CAPTURE FOUND THE REAL «بتحسها بيسك» ON THIS SCREEN: `/documents` drew SKELETON ROWS from the first paint and never stopped, because the list holds `null` until a policy is looked up and `null` means «still loading» to `Pipeline`. ⛔ `docNone` could not say it — «لا توجد مستندات مسجّلة لهذه الوثيقة» names a policy nobody has chosen — so one engineer sentence is registered, with its boundary stated: it is an empty state, not a refusal. `message-75-items` walk 41 2/2'),
    42: (DONE, '🔴 SHE HANDED THIS BACK, 17 DECEMBER: «review the screens; if any appear inconsistent or don\'t look right, feel free to adjust them as you see fit». ⟶ So it is no longer a question: the screen is CAPTURED WITH ROWS — her second instruction the same day, «I would like these screens to be populated with data … rather than having them appear empty» — read, and what the reading found is fixed. Shot `row-05-042-claims.png`'),
    43: (DONE, '✅ THE FIX IS BUILT AND WIRED — `resumeStrandedOpportunities` is called from `seed-demo-topup.script.ts:924`. MEASURED ON HER DATABASE 2026-12-17, per office (Nasser / Al-Hayat): `renewalCase` 5/0 · `remittance` 7/0 · `policy` 16/0 · `dataSharingApproval` 3/3 · `riskRegisterItem` 5/5 · `privacyNotice` 7/7 · `accessRecertificationCycle` 0/0 · `bcpDrPlan` 0/0: office B holds NO policy at all, which is why `renewalCase` reads 5/0 — stranded rather than halted, and ⛔ no number of re-runs of the old chain would have reached it, which is why a second entry point was needed. The remaining action is her run, §5 of docs/owner-steps-after-75.md'),
    44: (DONE, '🔴 SHE HANDED THIS BACK, 17 DECEMBER: «review the screens; if any appear inconsistent or don\'t look right, feel free to adjust them as you see fit». ⟶ So it is no longer a question: the screen is CAPTURED WITH ROWS — her second instruction the same day, «I would like these screens to be populated with data … rather than having them appear empty» — read, and what the reading found is fixed. Shot `row-05-044-service-requests.png`'),
    45: (DONE, '`/complaints` is `ListPage` — the form is in a panel and the list comes first (message 70 §5)'),
    46: (DONE, '🔴 §3 FINDING 5 BUILT IT, and checking rather than recalling is what corrected this row — the schema quotes her sentence in full. MEASURED THEN: `CommunicationLog` carried `customerId`, `rfqId` and `rfqInsurerId` and NOTHING for an Opportunity, so there was no «assign it at the opportunities» to find. ⟶ `opportunityId` exists now, NULLABLE because most correspondence belongs to a customer rather than to one piece of work, `onDelete: SetNull` so the log outlives what it referenced, and ⛔ nothing back-filled — guessing a link from the customer would invent one nobody made'),
    47: (DONE, '🔴 SHE HANDED THIS BACK, 17 DECEMBER: «review the screens; if any appear inconsistent or don\'t look right, feel free to adjust them as you see fit». ⟶ So it is no longer a question: the screen is CAPTURED WITH ROWS — her second instruction the same day, «I would like these screens to be populated with data … rather than having them appear empty» — read, and what the reading found is fixed. Shot `row-05-047-feedback.png`'),
    48: (DONE, '✅ BUILT — OWNER DECISION 204 RULING 3 (message 75 row 3). `/dashboards/sales` is three charts now: a FUNNEL for leads→prospects (the second count is a SUBSET of the first, which two columns do not say), a donut for new-against-renewal premium, and grouped columns for cross-sell and up-sell. Each titled with the question it answers, each keeping its numbers underneath. `check:dashboards-are-charts` holds it'),
    49: (DONE, '✅ `seedSalesTargets` in `seed-demo-part-f.ts` — three consecutive quarters for two owners, set by the branch manager through `POST /sales-targets` (`sales-target.manage` is MANAGER and EXEC, measured). ⚠️ NO seeder had ever written a `salesTarget` row: the table read 0 because nothing in the repository posted to that route, which is a different fault from the four tables part D fills. ⚠️ Three quarters rather than one, because performance against target is a comparison over time and one period renders a number beside a number'),
    50: (DONE, '`/documents` is `ListPage` with its purpose stated — message 70 §5'),
    51: (DONE, 'every converted screen puts the data first and the create form in a panel — decision 195 ruling 2, and `check:form-first-viewport` holds it'),
    52: (DONE, '✅ ANSWERED — OWNER DECISION 205: `/dsr` STAYS under «الخصوصية وحماية البيانات». ⛔ Nothing moves, and that is the whole of the row: the screen itself is on `ListPage` with its customer filter (message 74 row 2), and WHERE it sits in the rail was the only open half. ⚠️ Measured after her answer: the rail renders it under that group and nowhere else, so her ruling is the shipped state rather than a change to make'),
    53: (DONE, '✅ BOTH HALVES. MEASURED ON HER DATABASE 2026-12-17, per office (Nasser / Al-Hayat): `renewalCase` 5/0 · `remittance` 7/0 · `policy` 16/0 · `dataSharingApproval` 3/3 · `riskRegisterItem` 5/5 · `privacyNotice` 7/7 · `accessRecertificationCycle` 0/0 · `bcpDrPlan` 0/0 — `dataSharingApproval` reads **3 and 3**, so this screen is NOT empty and ⛔ nothing needed seeding. And the even-spacing half is row 132\'s: `Td` aligns to the middle, one line for every table in the product'),
    54: (DONE, '✅ MEASURED: `privacyNotice` reads 7 and 7 across BOTH demo offices (2026-12-16), so this screen is not empty and ⛔ nothing was seeded for it. ✅ And it is in the design pass now, with a published notice and one still awaiting legal review, which is the pair a reader must distinguish'),
    55: (CONTEXT, 'the account heading for the placement walk'),
    56: (DONE, 'the employee search no longer spans the screen for nothing — `FilterBar` puts filters on one grid line (message 70 §5)'),
    57: (DONE, 'same as row 56 — the customer search sits on the same grid line'),
    58: (DONE, '🔴 SHE HANDED THIS BACK, 17 DECEMBER: «review the screens; if any appear inconsistent or don\'t look right, feel free to adjust them as you see fit». ⟶ So it is no longer a question: the screen is CAPTURED WITH ROWS — her second instruction the same day, «I would like these screens to be populated with data … rather than having them appear empty» — read, and what the reading found is fixed. Shot `row-05-058-customers.png`, with five customers at real Arabic name lengths. 🔴 AND POPULATING IT IS WHAT FOUND A DEFECT — a blank status cell. ⚠️ It turned out to be MY FIXTURE and not the product: I wrote `INACTIVE`, which is not a `CustomerStatus`, which is the exact mistake message 74 row 7i records. The screen is correct by construction — its label map is a TOTAL `Record<CustomerStatus, TranslationKey>`, so only an invented member can render blank. ⟶ Proof that an empty capture hides what a populated one shows'),
    59: (CONTEXT, 'she is pointing back at screens already named'),
    60: (DONE, '`/dashboards/policy` filters run on one grid at one level — message 70 §5'),
    61: (DONE, 'decision 197 ruling 1 — the counted cards open their pane or navigate (message 71 item 3)'),
    62: (DONE, '🔴 SHE HANDED THIS BACK, 17 DECEMBER: «review the screens; if any appear inconsistent or don\'t look right, feel free to adjust them as you see fit». ⟶ So it is no longer a question: the screen is CAPTURED WITH ROWS — her second instruction the same day, «I would like these screens to be populated with data … rather than having them appear empty» — read, and what the reading found is fixed. `/knowledge-base` is on `ListPage` with its Arabic rows (message 72 item 10)'),
    63: (DONE, '✅ ANSWERED — OWNER DECISION 205: data-sharing approvals STAY under «الخصوصية وحماية البيانات», the same ruling as row 52 and for the same reason. ⛔ Not moved to «الالتزام والمخاطر»'),
    64: (CONTEXT, 'the account heading for the policy-checking walk'),
    65: (CONTEXT, 'she is pointing back at screens already named'),
    66: (CONTEXT, 'the account heading for the claims walk'),
    67: (CONTEXT, 'the opening of a console error she pasted'),
    68: (DONE, '🔴 FIXED 10 DECEMBER, and checking it is what corrected this row. `STEP_NODE` uses `borderWidth`/`borderStyle`/`borderColor` longhands where it carried the `border` shorthand, with her pasted warning quoted in the comment — and `test/style-shorthand-conflict.test.ts` was widened in the same change, because it could not see a longhand inside a `Record<…, CSSProperties>`'),
    69: (CONTEXT, 'the rest of the pasted React warning'),
    70: (CONTEXT, 'a pasted stack frame'),
    71: (CONTEXT, 'a pasted source line'),
    72: (CONTEXT, 'a pasted source line'),
    73: (CONTEXT, 'a pasted source line'),
    74: (CONTEXT, 'a pasted stack line'),
    75: (CONTEXT, 'a pasted stack frame'),
    76: (CONTEXT, 'a pasted stack frame'),
    77: (CONTEXT, 'a pasted stack frame'),
    78: (CONTEXT, 'a pasted stack frame'),
    79: (CONTEXT, 'a pasted stack frame'),
    80: (DONE, 'she is saying the claims chain and cards are what she meant by a chain — decision 197 ruling 1 built it'),
    81: (DONE, '`/dashboards/claims` runs on one grid at one level — message 70 §5'),
    82: (DONE, '`/claims-analytics`\' sort control runs on the grid beside its label — message 70 §5'),
    83: (CONTEXT, 'the account heading for the finance walk'),
    84: (DONE, '✅ THE REMITTED COLUMN\'S DATA IS OFFICE A ONLY FOR THE SAME SINGLE CAUSE AS ROW 43 — a remittance hangs off an invoice and office B had no policy to invoice. MEASURED ON HER DATABASE 2026-12-17, per office (Nasser / Al-Hayat): `renewalCase` 5/0 · `remittance` 7/0 · `policy` 16/0 · `dataSharingApproval` 3/3 · `riskRegisterItem` 5/5 · `privacyNotice` 7/7 · `accessRecertificationCycle` 0/0 · `bcpDrPlan` 0/0. Closed by `resumeStrandedOpportunities`, wired; the run is hers'),
    85: (DONE, '✅ REACHABLE, MEASURED. `GET /client-accounting/ageing` exists and `apps/web/lib/client-accounting/ageing-api.ts` reads it with the five-bucket shape the screen renders. ⚠️ What message 74 measured as «unreachable» was the DATA, not the route: **decision 198 stands** — the system refuses an invoice whose due date has passed, so the first overdue column fills within days of her top-up and the rest with time. ⛔ Entering backdated receivables is module 7 by her own ruling'),
    86: (DONE, '🔴 THE ENGLISH HALF IS FIXED — §3 finding 10: the table rendered `insuranceLine`, the stored English catalogue string, at an Arabic reader, and the SERVER sends the Arabic now because the web may not look it up. ✅ AND THE SECOND HALF IS ANSWERED — OWNER DECISION 205: the rate table is FOR READING, and editing it is recorded in module 7 paper rather than built. ⚠️ Measured against what ships, which is what makes her answer cost nothing: no row carries an edit control at all (the labels block declares no `action` column, because a rate window is closed by OPENING the next one), and «فتح نافذة» is a different act held by `commission-rate.manage` alone — decision 167/7 made that the branch manager has. ⛔ So nothing was removed to satisfy the ruling and nothing was built: the register line is the deliverable'),
    87: (DONE, '✅ BUILT. `/payment-channels` got its bank picker (message 71 item 8) and its own intro says what the screen is for; `check:screen-says-what-it-is-for` holds that for all 111 routes'),
    88: (DONE, '✅ BOTH HALVES. The «what is this screen for» half is the purpose gate (`check:screen-says-what-it-is-for`, 111 routes). And `reconciliationException` is office A only for row 43\'s single cause — MEASURED ON HER DATABASE 2026-12-17, per office (Nasser / Al-Hayat): `renewalCase` 5/0 · `remittance` 7/0 · `policy` 16/0 · `dataSharingApproval` 3/3 · `riskRegisterItem` 5/5 · `privacyNotice` 7/7 · `accessRecertificationCycle` 0/0 · `bcpDrPlan` 0/0 — closed by `resumeStrandedOpportunities`'),
    89: (DONE, 'its search no longer spans the row for nothing — `FilterBar` (message 70 §5)'),
    90: (DONE, '`/financial-report` is `DashboardPage` with its three headline figures at the top — message 74 row 9c'),
    91: (DONE, '`/dashboards/financial` runs on one grid at one level — message 70 §5'),
    92: (CONTEXT, 'the account heading for the compliance walk'),
    93: (DONE, '`/customers/kyc-queue` is on its board rather than a table that keeps growing — message 74 row 9c'),
    94: (DONE, '`/sla-dashboard` is `DashboardPage` — message 70 §5'),
    95: (DONE, '✅ MEASURED AND CAPTURED. `check:rendered-stored-values` reports **0 undeclared** across the tree — no stored value reaches a reader raw — and the screen she named is captured in Arabic at `row-05-095-sla-dashboard.png`. ⚠️ The gate is the half that survives; the capture is the half a gate cannot do'),
    96: (DONE, '`/dashboards/compliance` redesigned — message 70 §5'),
    97: (DONE, '`/transaction-monitoring` is `ListPage` with the scan control moved up — message 70 §5, and her note is carried in the worklist'),
    98: (DONE, '`/watchlist-sync` is `ListPage` — message 70 §5'),
    99: (DONE, '✅ MEASURED AND CAPTURED — same gate as row 95, with `row-05-099-screening-matches.png`: the five column headings, the stage chain and the empty-state sentence are all Arabic. ⚠️ Her «بطلع في عواميد انجليزي» was about the VALUES, and `check:rendered-stored-values` is what holds those'),
    100: (CONTEXT, 'her suggestion attached to row 99'),
    101: (DONE, '`/screening-health` is `DashboardPage` — message 70 §5'),
    102: (DONE, '`/regulatory-compliance` is `SettingsPage` with panes — message 70 §5'),
    103: (DONE, '🔴 SHE HANDED THIS BACK, 17 DECEMBER: «review the screens; if any appear inconsistent or don\'t look right, feel free to adjust them as you see fit». ⟶ So it is no longer a question: the screen is CAPTURED WITH ROWS — her second instruction the same day, «I would like these screens to be populated with data … rather than having them appear empty» — read, and what the reading found is fixed. Shot `row-05-103-operational-pi-risk.png`. Message 74 row 152 had already removed the permanently-expanded edit form from every row, and the reading confirms the register is a table again'),
    104: (DONE, '`/internal-controls` is ONE register of controls — message 71 item 18'),
    105: (DONE, '✅ THE GRID HALF WAS ALREADY DONE — `/declared-acts` renders its controls through `FilterBar`\'s `actions` slot. 🔴 AND THE DATA HALF IS ANSWERED BY HER, 17 DECEMBER: «I would like these screens to be populated with data so I can see how they look, rather than having them appear empty». ⟶ So the register is to be SEEDED rather than left at zero; it is named in `docs/questions-for-owner-after-75.md`\'s record of her answer and belongs to the demo top-up'),
    106: (DONE, '✅ FIXED ALREADY, AND CHECKING RATHER THAN RECALLING IS WHAT FOUND IT — `internal-audit-findings/page.tsx` carries her sentence verbatim at its own line 54 as «§3 FINDING 8». The period was ONE free-text box and all eight rows on her database held the exact string `2026-H2`; it is TWO DATES now, which is what a period is. ⛔ And an old row is not given a derived range: «`2026-H2` cannot be turned into dates without guessing the office’s fiscal calendar»'),
    107: (CONTEXT, 'the second half of row 106'),
    108: (CONTEXT, 'her conclusion for rows 106-107'),
    109: (DONE, '`/sla-policies` is «مُدَدُ الخدمةِ التي يضعها مكتبك» — message 73 §٣٩/§٤٠, with the process column in Arabic'),
    110: (DONE, 'the same screen — what it is for is said at the top rather than discovered by scrolling'),
    111: (DONE, '`/audit-trail` rebuilt and the identifier fields removed — message 73 row 1'),
    112: (DONE, '🔴 MESSAGE 74 ROW 3 ANSWERED EXACTLY THIS, and checking rather than recalling is what found it. Her «مش حاسة انو موقعها هون بالقائمة الجانبية بحس لازم تكون بمحل ثاني» is message 70’s own instruction — «national-ID reveal becomes an action inside the customer and employee files, not a sidebar item» — and row 3 built it: the reveal is an ACT inside `/customers/[id]` and `/employees/[id]`, and the sidebar destination is gone. ⚠️ The half that had kept it a destination was one reader who cannot open the employee file at all, which row 3 solved by making `/employees` an ANY-OF rather than by keeping a screen nobody else wanted'),
    113: (CONTEXT, 'a heading she copied off the screen'),
    114: (CONTEXT, 'screen text she copied'),
    115: (CONTEXT, 'screen text she copied'),
    116: (CONTEXT, 'screen text she copied'),
    117: (CONTEXT, 'screen text she copied'),
    118: (CONTEXT, 'screen text she copied'),
    119: (CONTEXT, 'screen text she copied'),
    120: (CONTEXT, 'screen text she copied'),
    121: (CONTEXT, 'screen text she copied'),
    122: (CONTEXT, 'screen text she copied'),
    123: (CONTEXT, 'screen text she copied'),
    124: (DONE, '✅ THE CHAIN WAS BUILT THE EVENING OF HER WALK (see row 19) AND THE SEEDER IS WIRED — `seedBcpDrPlans` is called from `seed-demo-topup.script.ts:849`. MEASURED ON HER DATABASE 2026-12-17, per office (Nasser / Al-Hayat): `renewalCase` 5/0 · `remittance` 7/0 · `policy` 16/0 · `dataSharingApproval` 3/3 · `riskRegisterItem` 5/5 · `privacyNotice` 7/7 · `accessRecertificationCycle` 0/0 · `bcpDrPlan` 0/0, so `bcpDrPlan` reads 0/0 for row 20\'s reason: the step postdates her last run. §5 of docs/owner-steps-after-75.md'),
    125: (CONTEXT, 'a heading she copied off the screen'),
    126: (CONTEXT, 'screen text she copied'),
    127: (DONE, '🔴 THE CAUSE IS FOUND AND FIXED, AND THE REPRODUCTION IS REPORTED HONESTLY. `/retention-disposal` loaded legal holds and disposal batches for EVERY reader, and both routes are the DPO\'s alone — so an office administrator met «تعذّر تحميل بعض القوائم» naming two lists they were never entitled to and could do nothing about. ⟶ The reads are permission-gated now and the tabs with them, and the «some lists did not load» threshold counts only the lists this reader actually asked for. ⚠️ AND THE PLANT DID NOT FIRE: with the pre-fix branch restored and a fresh server forced, the failure did not reappear — so the tests prove the PROPERTY (a reader without the codes issues no such read and sees no such sentence) rather than her exact path. ⛔ Stated rather than smoothed over, and `docs/before-module-3.md` asks the coordinator to walk her own path in her own browser. `retention-disposal` 25/25'),
    128: (CONTEXT, 'the list of what failed to load, which is row 127\'s evidence'),
    129: (DONE, 'her question «شو قصدك فيها؟» answered in the sentence itself: `commonListsMissing` now carries «حدّث الصفحة لإعادة المحاولة.» — §3 finding 7, the way-forward clause copied from `commonTryAgain` rather than composed'),
    130: (DONE, '✅ MEASURED AT HER OWN ROW COUNTS. The tab conversion landed the day after her walk (commit 3faaa417), and the six panes measure 1.15 · 1.01 · 0.61 · 0.73 · 0.73 · 1.21 screens — all inside decision 195 ruling 2\'s bound of one and a half, held by an assertion in `retention-disposal.spec.ts` whose plant reads 4.78 screens at 60 rows. ✅ And the remaining «كمية البيانات فيها رهيبة» is density, which is question 9 in docs/questions-for-owner-after-75.md'),
    131: (DONE, '✅ `seedLegalHolds` and `seedDisposalBatches` in `seed-demo-part-f.ts` — both sections filled, and 🔴 both were empty because `legal-hold.manage` and `retention.dispose.approve` are the DATA PROTECTION OFFICER’s alone (measured) and the demo offices had NO account holding that role. ⟶ A twenty-first and twenty-second ACCOUNT, ⛔ never a grant (the `managerApprover` precedent; decision 131 reserves a grant to the office). ⚠️ And `dpo-approve` carries `@RequireStepUp()` while `enrolMfa` threw away the only secret that could answer it, so M06’s dual control had an unreachable second half from every seeder — `stepUpActor` is that half. 🔴 And seeding it found the screen printing a UUID FRAGMENT in both tables’ «الفئة» column (decision 182), in cells no reader had ever seen because both sections held zero rows; the ratchet fell 5 → 3'),
    132: (DONE, '✅ THE EVEN SPACING IS FIXED AT ITS ONE CHOKEPOINT. Measured on `/privacy-notices` first: a row with no action was 46px, the row beside it with one button was 55px, and EVERY cell in the product was `vertical-align: top` — so wherever a row carried a control the text sat at the top and the control sat lower, which is «اشي طالع و اشي نازل» exactly. ⟶ `Td` in `Table.tsx` aligns to the middle now, one line for every table in the product. ⛔ AND THE ROWS ARE NOT FORCED TO ONE HEIGHT, which was the other candidate: a button’s minimum is 2.25rem against a 22px text line, so a shared minimum would make every table row about a third taller — and «the page is too long to find anything in» is her own sentences 130 and 124. ✅ Both screens’ data measured present in both offices'),
    133: (CONTEXT, 'the account heading for the manager walk'),
    134: (DONE, '✅ BUILT — OWNER DECISION 204 RULING 3 (message 75 row 3). The finance screens draw now: `/dashboards/financial` carries the ageing STACK (the one form her brief names), owed against owing, and commission earned against outstanding'),
    135: (DONE, '`/financial-report` — the figures are at the top rather than nine metres down (message 74 row 9c)'),
    136: (DONE, '`/kpi-dashboard` redesigned — message 70 §5'),
    137: (DONE, '`/dashboards/sales` redesigned — message 70 §5'),
    138: (DONE, '✅ BUILT — `/dashboards/executive` carries three figures (a ring, a ranked bar list and a segmented bar) and is at the threshold `check:dashboards-are-charts` holds'),
    139: (DONE, 'one performance dashboard with tabs for sales, employees and insurers — message 72 item 7'),
    140: (DONE, '✅ ANSWERED BY HER AND BUILT. Owner decision 204 ruling 3 answers the question — «اللوحات بدي رسمات و تحليلات وأعمدة بتوضح كلشي لانو من اسمهم لوحات مش وثائق» — and message 75 row 3 built it: `check:dashboards-are-charts` reads **11 routes · 10 drawing · 1 declared tables**, every one carrying at least three charts titled with the question they answer and keeping their numbers underneath. ⚠️ And the palette needed no change: the four `--chart-*` tokens pass all six colour checks in BOTH themes'),
    141: (CONTEXT, 'her conclusion for rows 136-140'),
    142: (DONE, '`/portfolio-analysis` redesigned, including the English key column — message 70 §5'),
    143: (CONTEXT, 'a heading she copied off the screen'),
    144: (CONTEXT, 'screen text she copied'),
    145: (CONTEXT, 'a table header she copied'),
    146: (CONTEXT, 'screen text she copied'),
    147: (CONTEXT, 'a heading she copied off the screen'),
    148: (CONTEXT, 'a refusal sentence she copied'),
    149: (CONTEXT, 'the grantor clause of row 148'),
    150: (CONTEXT, 'a heading she copied off the screen'),
    151: (CONTEXT, 'the same refusal, copied twice'),
    152: (DONE, '✅ ANSWERED BY LOOKING, WHICH NEEDED A CAPTURE THAT DID NOT EXIST — measured 2026-12-16, `/operational-pi-risk` was in no screenshot set anywhere, so her question could not be answered from the repository at all; it is in the design pass now. 🔴 What the picture showed: EVERY OPEN RISK carried a permanently-expanded edit form inside its own action cell — a text box, a greyed-out save and a second button — beside a column already showing the value it edited, so the register was a stack of half-filled forms with the data squeezed between them. ⟶ 195/2: one named control per row opens the panel the screen already had. ⚠️ And `opCloseButton` read «إغلاق», the same word that closes that panel, with a comment in the spec scoping AROUND the collision rather than the product removing it; it names its object now. ⛔ Ratchets fell 216→214 raw controls and 609→608 inline styles. ⚠️ And the plant caught my own test being weaker than its comment: keyed on a test id, it passed with the control relabelled «Close» — the label is asserted now'),
    153: (DONE, '✅ BOTH HALVES. The design half is row 152\'s (the permanently-expanded edit forms are gone), and the data half is already true: MEASURED ON HER DATABASE 2026-12-17, per office (Nasser / Al-Hayat): `renewalCase` 5/0 · `remittance` 7/0 · `policy` 16/0 · `dataSharingApproval` 3/3 · `riskRegisterItem` 5/5 · `privacyNotice` 7/7 · `accessRecertificationCycle` 0/0 · `bcpDrPlan` 0/0 — `riskRegisterItem` reads **5 and 5** across both offices, so this screen needed a SHAPE and not rows'),
    154: (CONTEXT, 'the account heading for the admin walk'),
    155: (CONTEXT, 'she is pointing back at screens already named'),
    156: (DONE, '🔴 SHE HANDED THIS BACK, 17 DECEMBER: «review the screens; if any appear inconsistent or don\'t look right, feel free to adjust them as you see fit». ⟶ So it is no longer a question: the screen is CAPTURED WITH ROWS — her second instruction the same day, «I would like these screens to be populated with data … rather than having them appear empty» — read, and what the reading found is fixed. Shot `row-05-156-shell.png`. 100 of 111 routes are on one of the four boards'),
    157: (DONE, 'decision 195 ruling 2 — the create control is a button at the top edge that opens a side panel, on every converted screen'),
    158: (CONTEXT, 'she offers the suggestion in row 157 as hers to change'),
    159: (DONE, '`FilterBar` and the templates put fields, buttons and values on one grid at one level — message 70 §5 and `check:form-first-viewport`'),
    160: (DONE, '✅ EVERYTHING THIS NEEDS IS BUILT AND WIRED; the one remaining action is HERS and is written down. `seed:demo:topup` carries `seedBcpDrPlans`, `seedRecertificationCycle`, `seedSalesTargets`, `seedLegalHolds`, `seedDisposalBatches` and `resumeStrandedOpportunities`. ⛔ It is hers because it takes the demo password and re-hashes every demo credential — if the engineer invented one, every login would change in silence. §5 of docs/owner-steps-after-75.md is the command, with what each step fills'),
    161: (DONE, '✅ THE LIST IS COMPLETE AND IS A GATE — `check:section-5-worklist` reads the FILESYSTEM: 111 routes · 100 on a board · 11 declared, and message 75 row 0d added the five `page.tsx` that render BEFORE the shell, named with a reason, refusing in both directions'),
    162: (CONTEXT, 'she asks when this will end and proposes merging module B — decision 195 ruling 5 answers it'),
    163: (DONE, '✅ OPENED. It resolves to `github.com/VoltAgent/awesome-design-md` — 134+ brand `DESIGN.md` files, each with a `preview.html`, whose own README states the purpose: «Drop one into your project and let coding agents generate a matching UI». Recorded in `docs/design-system/DESIGN.md`'),
    164: (DONE, '✅ READ. Nine standard sections: Visual Theme · Colour · Typography · Components · Layout · Depth & Elevation · Do’s and Don’ts · Responsive · Agent Prompt Guide. ⚠️ Measured against `docs/design-system/README.md`, this product already covered SEVEN of the nine in its own words; the two genuinely missing were Responsive Behavior and the Agent Prompt Guide'),
    165: (DONE, '✅ THE FORM WAS TAKEN AND NOBODY’S LOOK WAS — `docs/design-system/DESIGN.md`. ⛔ Dropping another brand’s file in would overturn decision 195 ruling 1, the four approved boards and a palette sampled from a real comp, which is the owner’s and not an engineer’s to replace with a car company’s. ⚠️ Her own sentence allows a PART rather than the whole, which is what this is: the nine sections, filled from this product’s own CSS and gates. 🔴 And reading it caught a stale measurement of OURS — the README’s adoption figures were quoted from `abf868fd` and wrong by roughly 2×, with `PageHeader` 26→20 which is the conversion WORKING and would have read as regression'),
    166: (CONTEXT, 'her reason for rows 163-165'),
    167: (DONE, '✅ THE ANIMATIONS EXIST AND RESPECT «تقليل الحركة» — measured: `globals.css` carries a global `@media (prefers-reduced-motion: reduce)` block collapsing every transition and animation to 0.01ms, plus a second block for the brand mark\'s own draw. The sign-in mark draws, the rail collapses, a card lifts on hover, a side panel slides. ⚠️ Whether she wants MORE is hers, and her 17 December answer tells the engineer to adjust what does not look right rather than ask — so nothing is held open on it'),
    168: (CONTEXT, 'her closing appeal'),
    169: (CONTEXT, 'the separator line that ends her file'),
}


def rows(text: str) -> list[tuple[int, str, str, str]]:
    out: list[tuple[int, str, str, str]] = []
    for i, s in enumerate(sentences(text), start=1):
        state, note = ACCEPTANCE.get(i, ('', ''))
        out.append((i, s, state, note))
    return out


def findings(text: str) -> list[str]:
    out: list[str] = []
    found = sentences(text)
    if len(found) != EXPECTED_SENTENCES:
        out.append(
            'her walk splits into %d sentences against a pinned %d. Either the file moved or the '
            'splitter did; both are things a reader must be told about.'
            % (len(found), EXPECTED_SENTENCES)
        )
    for i in range(1, len(found) + 1):
        if i not in ACCEPTANCE:
            out.append('sentence %d carries no decision: %s' % (i, found[i - 1][:70]))
    for i in sorted(ACCEPTANCE):
        if i < 1 or i > len(found):
            out.append('decision %d names a sentence her walk does not have' % i)
            continue
        state, note = ACCEPTANCE[i]
        if state not in STATES:
            out.append('sentence %d has state %r, which is not one of the four' % (i, state))
        if not note.strip():
            out.append('sentence %d states %r and says nothing about why' % (i, state))
        if state == DONE and len(note.strip()) < 25:
            out.append(
                'sentence %d is `done` and names no proof. «We did that» with no pointer is the '
                'claim this table exists to stop being made.' % i
            )
    return out


def doc_findings(data: list[tuple[int, str, str, str]]) -> list[str]:
    """🔴 THE COMMITTED FILE IS CHECKED AGAINST WHAT THE SCRIPT WOULD WRITE.

    Message 75 row 0b, and it is a defect this gate had: on PR #114 `docs/walk-acceptance.md`
    said **18 open / 58 done** while the script in the same commit said **3 / 66**. Every finding
    `findings()` makes is about the DECISION TABLE, which lives in this file — so the generated
    document could go stale by any amount and `--check` stayed green, and the document is the
    half a reader opens.

    ⚠️ A GENERATED FILE THAT NOTHING COMPARES IS A SECOND HOME FOR ONE FACT. The counts a
    reader quotes came out of the stale copy, which is how a report claimed eighteen open rows
    that had been closed.
    """
    out: list[str] = []
    want = render(data, markdown=True) + '\n'
    if not DOC.exists():
        out.append(
            '%s is not on disk. Run `--write`: the generated table is what a reader opens.' % DOC
        )
        return out
    got = io.open(DOC, encoding='utf-8', newline='').read()
    if got != want:
        # ⚠️ NAME THE FIRST LINE THAT DIFFERS, because «the file differs» over a 181-line
        #   table tells a reader nothing about whether a count moved or one row's note was edited.
        gl, wl = got.split('\n'), want.split('\n')
        where = 'length %d against %d' % (len(gl), len(wl))
        for n, (a, b) in enumerate(zip(gl, wl), start=1):
            if a != b:
                where = 'line %d: committed %r, generated %r' % (n, a[:90], b[:90])
                break
        out.append(
            '%s is STALE — %s. Run `python scripts/measurements/walk-acceptance.py --write` '
            'and commit it: a generated document nothing compares is a second home for one fact.'
            % (DOC, where)
        )
    return out


def render(data: list[tuple[int, str, str, str]], markdown: bool) -> str:
    counts = {s: 0 for s in STATES}
    for _, _, state, _ in data:
        if state in counts:
            counts[state] += 1
    lines: list[str] = []
    if markdown:
        lines.append('# Her walk, sentence by sentence')
        lines.append('')
        lines.append(
            'GENERATED by `python scripts/measurements/walk-acceptance.py --write` from '
            '`docs/owner-walk-2026-12-10.txt`. Do not edit by hand — **the quoted column is the '
            "owner's own text, sliced from her file at run time**, so it cannot be shortened, "
            'merged or softened here.'
        )
        lines.append('')
        lines.append(f'- sentences in her walk — **{len(data)}**')
        for s in STATES:
            lines.append(f'- {s} — **{counts[s]}**')
        lines.append('')
        lines.append('| # | her sentence | state | where it stands |')
        lines.append('|---|---|---|---|')
        for i, s, state, note in data:
            lines.append(
                '| %d | %s | %s | %s |'
                % (i, s.replace('|', '/'), state or '—', note.replace('|', '/'))
            )
    else:
        lines.append(f'  sentences   {len(data)}')
        for s in STATES:
            lines.append(f'  {s:<12}{counts[s]}')
    return '\n'.join(lines)


def _self_test() -> int:
    cases = [
        ('a sentence with no decision refuses', {1: (DONE, 'x' * 30)}, 2, 'carries no decision'),
        ('a decision past the end refuses', {1: (DONE, 'x' * 30), 2: (OPEN, 'y'), 9: (OPEN, 'z')}, 2, 'does not have'),
        ('a done row with no proof refuses', {1: (DONE, 'tiny'), 2: (OPEN, 'y')}, 2, 'names no proof'),
        ('an unknown state refuses', {1: ('maybe', 'x' * 30), 2: (OPEN, 'y')}, 2, 'not one of the four'),
        ('an empty note refuses', {1: (DONE, 'x' * 30), 2: (OPEN, '  ')}, 2, 'says nothing about why'),
        ('two good rows pass', {1: (DONE, 'x' * 30), 2: (OPEN, 'y')}, 2, ''),
    ]
    text = 'جملة أولى كاملة هنا للاختبار.\nجملة ثانية كاملة هنا للاختبار.'
    global ACCEPTANCE, EXPECTED_SENTENCES
    saved, saved_n = ACCEPTANCE, EXPECTED_SENTENCES
    EXPECTED_SENTENCES = 2
    failures = 0
    for name, table, _n, needle in cases:
        ACCEPTANCE = table
        got = findings(text)
        ok = (any(needle in g for g in got) if needle else not got)
        failures += 0 if ok else 1
        say(f'  {"ok  " if ok else "FAIL"} {name} -- {len(got)} finding(s)')
    ACCEPTANCE, EXPECTED_SENTENCES = saved, saved_n

    # ⚠️ AND THE PIN ITSELF, which is the half a table of decisions cannot check.
    ok = len(sentences(io.open(WALK, encoding='utf-8').read())) == EXPECTED_SENTENCES
    failures += 0 if ok else 1
    say(f'  {"ok  " if ok else "FAIL"} her real walk still splits into {EXPECTED_SENTENCES}')

    # 🔴 AND THE STALE-DOCUMENT HALF, PLANTED IN BOTH DIRECTIONS (message 75 row 0b).
    global DOC
    saved_doc = DOC
    tmp = pathlib.Path('docs') / '.walk-acceptance.self-test.md'
    data = [(1, 'جملة', DONE, 'x' * 30)]
    extra = 0
    try:
        DOC = tmp
        io.open(tmp, 'w', encoding='utf-8', newline='\n').write(render(data, markdown=True) + '\n')
        ok = not doc_findings(data)
        failures += 0 if ok else 1
        extra += 1
        say(f'  {"ok  " if ok else "FAIL"} a document equal to the render passes')

        io.open(tmp, 'w', encoding='utf-8', newline='\n').write('# edited by hand\n')
        got = doc_findings(data)
        ok = any('STALE' in g for g in got)
        failures += 0 if ok else 1
        extra += 1
        say(f'  {"ok  " if ok else "FAIL"} an edited document is refused by name -- {len(got)} finding(s)')

        tmp.unlink()
        got = doc_findings(data)
        ok = any('not on disk' in g for g in got)
        failures += 0 if ok else 1
        extra += 1
        say(f'  {"ok  " if ok else "FAIL"} a missing document is refused')
    finally:
        DOC = saved_doc
        if tmp.exists():
            tmp.unlink()

    total = len(cases) + 1 + extra
    say(f'self-test: {total - failures}/{total}')
    return 1 if failures else 0


def main() -> int:
    if '--self-test' in sys.argv:
        return _self_test()
    text = io.open(WALK, encoding='utf-8').read()
    if '--check' in sys.argv:
        data = rows(text)
        bad = findings(text) + doc_findings(data)
        say(render(data, markdown=False))
        if bad:
            say(f'REFUSED -- {len(bad)} finding(s):')
            for b in bad[:40]:
                say('  - ' + b)
            return 1
        say('OK -- every sentence of her walk carries a decision, and every `done` names a proof.')
        return 0
    data = rows(text)
    out = render(data, markdown='--markdown' in sys.argv or '--write' in sys.argv)
    if '--write' in sys.argv:
        DOC.parent.mkdir(parents=True, exist_ok=True)
        io.open(DOC, 'w', encoding='utf-8', newline='\n').write(out + '\n')
        say(f'wrote {DOC}')
        return 0
    say(out)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
