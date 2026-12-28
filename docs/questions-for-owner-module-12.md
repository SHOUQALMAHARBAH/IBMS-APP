# Questions for the owner — module 12 (2026-12-27)

Each question has the default that is BUILT today. Nothing waits on an answer.

## Complaints and customer requests

| # | question | the default built |
|---|---|---|
| 1 | The complaint's serial number: what does it look like, and by which calendar is «the year» counted? | **`2026/14`** — the year, then the complaint's place in that office's year, counted by the day in Amman. Complaints that existed before this module were numbered by migration in the order they were received. |
| 2 | Is the channel a complaint arrived by required? | **Optional.** A complaint logged without one reads «طريقة الوصول غير مسجَّلة»; an old complaint is not given a channel it never had. |
| 3 | Moving a complaint up a level: is a paper required? | **A paper or a reference number, one of the two**, and the day. A level is never moved down, and never skipped backwards; office → Central Bank directly is accepted. |
| 4 | The Central Bank's own complaints contact is not in any paper we hold. Is it printed on the customer's page? | **Not printed.** The page names the three levels and gives the OFFICE's contact; the Central Bank level is named without a phone number or address. |
| 5 | An office may leave its complaints contact unwritten. Does that block anything? | **Nothing.** The page and the acknowledgement say that the office has not written it yet; the complaints screen says the same. |
| 6 | Five years for a complaint: where does the number come from? | **From the retention table**, category «الشكاوى», 60 months, written for every brokerage office by migration and marked as an office default whose legal source we do not hold. The office changes it on the retention screen; while the row is empty nothing is deleted. |
| 7 | Where on module 4's customer page does the complaints mechanism stand? | **After the mandate's text and his two answers, never before them, and it holds nothing back** — module 4 merged first, so it was added here on 28 December; the words are those of the acknowledgement and the printed page. |
| 8 | A customer request's responsible employee: who is it before anyone moves it? | **Whoever logged it.** Moving it needs a written reason (ten characters) and each move is kept. A finished request cannot be moved. |
| 9 | When an employee leaves, are his open customer requests handed over like his claims? | **Not built.** The request can be moved by hand; the leaver hand-over list is the claims list only. |

## Training

| # | question | the default built |
|---|---|---|
| 10 | Who is asked for the fifteen hours? | **Every employee whose record carries a licensed role or a Central Bank approval** — the two boxes the employee record already has for the natural broker, the insurance-business manager and a practitioner. Nobody else is counted, and an employee who left before the year began is not asked. |
| 11 | Which courses count toward the fifteen hours? | **All three kinds** — professional, anti-money-laundering and security awareness — as long as the course was not withdrawn. The article does not divide the hours by kind. |
| 12 | When does the alert begin? | **Ninety days before 31 December**, for anyone still short. It is shown on the day home to holders of `training.record`. |
| 13 | A course that crosses the new year: which year takes its hours? | **The year it ENDED in.** |
| 14 | The old security-awareness table. | **Every row was copied into the one register** (kind «توعية أمنية», hours empty where none were recorded) and the old table is kept and no longer written. |
| 15 | The name of `training.record` still reads «يسجّل إتمام موظف للتوعية الأمنية» and the code now records all three kinds. | **Left as ratified**, and named here. Proposed: «يسجّل دورة تدريبية لموظف». |

## What the Central Bank receives

| # | question | the default built |
|---|---|---|
| 16 | Of the five yearly submissions, which have a date in the text? | **Only the audited final accounts** — four months after the financial year's end, from a legal-values row. The other four show «لا موعد في النصّ» and are never marked late. |
| 17 | The yearly statement: which year does a contract belong to? | **The year its cover BEGINS in.** Cancelled contracts are counted and said separately. |
| 18 | The yearly statement's layout. | **Ours**, and the page says so in its first line; no official form is held. |
| 19 | Concentration: against what is an insurer's share judged? | **Only against the percentage the office itself writes.** Empty until the office writes it; with no percentage, only «fewer than three insurers» asks for reasons. The screen says the percentage is the office's and not the Central Bank's. |
| 20 | A licensed line with no business: counted from when? | **From the last contract on that line; where there was never one, from the day the licence's scope began.** Alerts from month nine, «a year» at twelve — the twelve is a legal-values row. |
| 21 | A renewal notice that arrived ON time (45 days or more before the end): can it be recorded as a violation? | **Refused** (`INSURER_VIOLATION_NOTICE_NOT_LATE`), so the register holds only what is a violation. Other kinds of violation are free text. |
| 22 | Is a violation tied to a specific policy? | **No** — to the insurer, with the event's date and its paper. |
| 23 | Correspondence with the Central Bank: what does the person who records see after saving? | **Only that it was recorded.** Reading the register is the other code; the platform operator's routes reach none of it, and each opening of a letter is audited. |
| 24 | The next-day report: does it show what changed (before and after)? | **No.** It shows who, which record, which acts and how many, and the first and last time. Before-and-after values stay in the audit trail under its own code. Suspicion reports are left out of it entirely (no tipping off). |
| 25 | «Yesterday» by which clock? | **Amman's.** Any earlier day can be chosen; today cannot. |
| 26 | The capital tier (decision 20). | **Not built**, by your word. |

## Left from modules 15 and 3

| # | question | the default built |
|---|---|---|
| 27 | Decision 235 row 1: if the reading of the screening state fails when the employee presses «issue», what happens? | **The operation goes on with no panel** — the warning never blocks, so its failure must not either. The server still records the warning. |
| 28 | A rejected «اعرف عميلك» file: is the correction the same file or a new one? | **A new file**, opened by the customer's responsible employee; the rejected one stays as it is with who, when and why, and both are shown on the customer's file. |
| 29 | A company with no recorded owner: who may write the reason? | **A holder of the owners' own code** (`ubo.record`); the reason is refused once an owner is recorded. |
| 30 | `kyc.review.schedule` gates no route since its route was removed (your answer to question 23 of module 15). The catalogue's own guard refuses a code that opens no route unless its description SAYS so. | **Left in the catalogue, and its description reworded**: «لا يفعل شيئاً اليوم — موعد المراجعة القادمة يُكتَب مع مراجعة درجة المخاطر نفسها، فلم يبقَ لهذه الصلاحية ما تفتحه». Its short name is untouched. |
| 31 | The word for a level no check decided. | **«غير محدَّدة»**, agreeing with «الدرجة». |
