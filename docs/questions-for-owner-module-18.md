# Questions for the owner — module 18 (2026-12-29)

Each question has the default that is BUILT today. Nothing waits on an answer.

## Renewal of policies

| # | question | the default built |
|---|---|---|
| 1 | Law 11 of 2026 art. 29/ج: does it cover compulsory motor insurance? Its terms are set by their own regulation. | **Not derived.** A compulsory motor policy shows «لا يُشتَقّ لهذا الفرع» with the article, and nothing is judged. The days can still be recorded. |
| 2 | A contract concluded before 4 August 2026, the day the law came into force. | **Not judged.** The screen says the contract is older than the law and shows that day. The contract's day is the one recorded in its content (art. 7), else its start date. |
| 3 | «يُعدّ الطلب مقبولاً»: is that the law's own word for a request that was not refused in time? | **The screen says «يُعَدّ مقبولاً» and names the article.** It issues nothing: the employee records the outcome himself. If the law's word differs, one sentence changes. |
| 4 | The thirty days and the fifteen days of art. 29/ج: are they counted in calendar days from the day the request REACHED the insurer? | **Yes, calendar days**, the fifteen from the day it reached the insurer, the thirty back from the end date. Both are legal-values rows. |
| 5 | The office's window: one figure for the office, or one per insurance line? | **Both.** The office-wide figure is a row of the durations table (ninety days until the office changes it). A line the office names has its own figure, set under `renewal.window.manage`. An office with no row opens no renewal, and a migration gave the row to every office that lacked it. |
| 6 | The thirty idle days after which a renewal nobody moved is escalated. | **A row of the durations table** («تجديد وثيقة لم يحرّكه أحد»), thirty working days until the office changes it. Not a legal period. |
| 7 | A policy held through another broker (module 13): does it follow the line's own window too? | **Yes.** Its reminder opens by the same window as the office's own policies on that line. |
| 8 | The insurer's renewal notice came late, or never came (art. 19/أ/٦). Is it written into the register of insurers' violations by itself? | **No. It is OFFERED** on that screen under «من التجديدات», and a person records it, once per policy. The system does not accuse a company by itself. |
| 9 | The customer is told his end date (art. 16/م): by which channels? | **Telephone, e-mail, text message, in person, letter.** WhatsApp is refused («قرارات ٩ تشرين الأول» رقم ٤٠: «الواتساب غير معتمد»). |
| 10 | Worse terms or a changed risk ask for new quotations. What if the office renews without them? | **A written reason of ten characters is asked** when fewer insurers were asked than art. 15/د's minimum. It is kept on the renewal. |
| 11 | Who says the terms got worse? | **Both.** The system compares the terms in force on the last day with the insurer's offered ones and marks what is worse; the employee may also state it, or state that the risk changed. A statement is not taken back. |
| 12 | Art. 15/د/2's exemption for group medical: what counts as a «consecutive year»? | **Only a renewal recorded in this office with the same insurer.** The count stops at: no renewal record before, another insurer, a gap in cover of more than one day, a date not recorded. It restarts at a renewal for which quotations were gathered or that rested on another exemption. When the years are used up the exemption is not offered. |
| 13 | Is «renewed» recorded while the office's licence does not cover the line? | **Refused**, as issuing is (art. 21/ب/٥). «Lost» and «not wanted» are always recorded. |
| 14 | A lost renewal: what happens to its opportunity? | **It is closed**, and a retention case opens on the screen that exists. Before this module it stayed open for good, so its customer could never read as a former one. |
| 15 | The renewal rate: what is it a share of? | **Renewed, with the same insurer or another, over every renewal that ended with an outcome.** One that ended with no outcome recorded is shown beside the rate and is not in it. The year is the year the outcome was recorded, in Jordan's time. |
| 16 | Opportunities the old demo data had marked «تجديد» by hand, with no policy behind them. | **Left as they are and counted** (ten on a copy of the demo data). The migration sets the mark only where a stored link proves it; it found none to set. |
| 17 | The month of art. 15/ن has the name «مهلةُ إعلامِ العميلِ برغبةِ الشركةِ في تجديدِ العقد», written by the engineer. | **Kept**, on both screens that show it. The owner may change it in the register, §٧١. |

## Left from module 11

| # | question | the default built |
|---|---|---|
| 18 | A lead who never became a customer: what is «the last contact», and what is «anything open»? | **The last contact** is the latest of: the day he was recorded, the day of the first contact, every move of his stage, every consent taken from him, and the day his prospect file was opened or last written on. No table records a call or a meeting with a lead. **Open** is a deadline still being counted in his name, or a hand-over his new employee has not acknowledged. A court hold that names nobody covers him too. |
| 19 | The office's own copy under a court hold. | **Deleted all the same the night its period ends.** The copy is a second copy of records the hold already keeps in the system. |
| 20 | Which copies does the nightly deletion take? | **Every copy past its last day**, failed and unfinished ones included. |
| 21 | The data-protection officer is from INSIDE the office and has no account. | **He cannot sign in the system.** The paper he signed is uploaded, as for an officer from outside, with who uploaded it and when. |
| 22 | Where are four kinds of paper filed: the signed consent, the officer's signed page, the business-continuity plan, the proof of licence renewal? | **Under the categories that exist**: the consent as a customer's paper, the other three as the office's regulatory papers. None has a retention row of its own yet. |
| 23 | A request for a copy of his data closed with «handed over another way». | **A written line of ten characters** says how; it is kept on the request. |
| 24 | A lead erased from the lists is still in the sales board's COUNT of leads. | **Yes.** A figure counts what it always counted (question 4 of module 11's paper). |
| 25 | A lead-only erasure request has no row of the retention table behind it. | **None is invented.** The period is the durations row «عرض محو بيانات عميل محتمل لم يصبح عميلاً», twelve months until the office changes it. |
| 26 | An article is written «المادة ١٥/ن» in the legal-values register and «المادة 15/د» inside this module's sentences: which digits? | **Both stand.** The register's text is shown as it is stored, on this module's screens as on the others; every sentence written here uses the digits the rest of the screen uses. |
| 27 | Whoever may READ renewals but not change the office's period: does he get a menu entry to it? | **No.** The screen answers him by its address, read only; the entry is for whoever may change it. |
