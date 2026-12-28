# Questions for the owner — module 16 (2026-12-28)

Each question has the default that is BUILT today. Nothing waits on an answer.

## The employee's file

| # | question | the default built |
|---|---|---|
| 1 | May one person hold two regulated capacities — insurance-business manager and approved employee, for example? | **One capacity per person.** A small office where one person does both chooses the higher one, and his approvals per line stay as they are. |
| 2 | Group pension-fund management is the third line with the extra condition (art. 6/ب and 7/ب). It has no line of its own in our catalogue. | **Not asked for.** The extra condition is asked for the two lines the catalogue has: pension annuities, and savings and investment. Adding a line to the catalogue is a decision of its own. |
| 3 | The yearly declaration of art. 22/و: does the employee write it himself on the system? | **It is recorded for him**, with its date and its signed paper by whoever keeps the files. The exact words he declared are stored with it. A «no» needs a note. |
| 4 | How long before an approval or a certificate ends does the alert begin? The Instructions give no figure. | **Sixty days**, the same for every office. After the end the alert stays until a new date is recorded. Nothing is blocked. |
| 5 | A person approved for one insurance type is given a line of the other type. | **Refused once by name, then recorded** by a holder of `declared-act.two-types.declare` with the article's text, a written reason and an acknowledgement. It is asked when the type is added, not at each act. |
| 6 | A natural-person broker (وسيط طبيعي) who asks for both types on his LICENCE (art. 3/أ/2). | **Still refused, as built before.** The brief speaks of one person inside an office (3/أ/1); this is the licence itself. |

## Vacant posts

| # | question | the default built |
|---|---|---|
| 7 | «After ninety days»: is it sixty plus the extension, whether or not one was granted? | **Yes, ninety from the first day of the vacancy, always** (decision 141/3). The day the post had to be filled is shown separately: sixty, or sixty plus the days actually granted. |
| 8 | Which acts open art. 22/د's window? | **The six acts the licence gate already stands on**: asking for quotes, sending a recommendation, a new policy, a renewal, an endorsement that raises the cover, and an insurance certificate. Following a claim, recording a payment and complaints never open it — the clients already covered are still served. |
| 9 | Is the reason written once for the vacancy, or for each act? | **For each act on each record.** One declaration covers the same person trying the same act on the same record again for five minutes, so a slow save does not ask twice. If the act then fails for another reason, the declaration stays in the register. |
| 10 | Does a person approved for the same lines count as the substitute without being named? | **No.** Only the person named on the vacancy covers it, and only for the same insurance type and every line of the post. |
| 11 | A shortage of people with NO vacancy recorded: does it open the window? | **No.** It is declared on `/office-staff` and on the compliance screen. The window belongs to a vacant post. |
| 12 | How early does a vacancy clock turn yellow? | **Five days before its day.** |
| 13 | People whose capacity is not recorded yet: do they count toward the minimum of two? | **Yes**, if their approval is current; only the insurance-business manager is left out. Otherwise every office would read short on the day this module arrives. |
| 14 | «The office administrator is notified each time» after ninety days. By what? | **The bell**, for holders of `user.manage`: it counts the acts declared after the ninety days while the post is still vacant. No e-mail is sent. |

## The data-protection officer

| # | question | the default built |
|---|---|---|
| 15 | Does recording the officer here change the name written on the duty-segregation screen? | **No.** The yellow warning, its written reason and the name stay exactly as built (decisions 167/2 and 179). The same declaration is now also a row of the declared-acts register (decision 130/4). |
| 16 | Is an outside officer given an account? | **No.** A name and papers only. |

## Leaving

| # | question | the default built |
|---|---|---|
| 17 | Everything to one person, or a person per kind? | **One recipient for everything**, with one reason and one record. Whoever wants to divide moves some records by hand first. |
| 18 | The «close account» button on the users screen: is it stopped while work is open? | **No — an urgent closing must stay possible** (a stolen account, a dismissal). The leaver's checklist step «access removed» IS stopped until his work is handed over. In both places the last administrator who can sign in cannot be closed. |
| 19 | Which records move? | **Customers, leads, prospects, requests for quotes, claims, complaints and customer requests** — open ones only. Finished records keep the name of whoever did them. Four more kinds do NOT move, because each has its own permission and the chosen colleague may not hold it: sanctions screening cases, data-subject requests, compliance-calendar items and access reviews. The leaving tab counts them and names them. ⚠️ The last two have no «pass to a colleague» button on their own screens today. |
| 20 | Someone who holds `claim.reassign` hands a leaver's claims over: do his customer requests go with them? | **Yes, in the same act** (decision 236, module 12 question 9). The screen gives both numbers before the button. |

## Left from module 12

| # | question | the default built |
|---|---|---|
| 21 | The Central Bank's complaints contact: does it have an English version? | **One box, in Arabic**, with its source and date. Saving it empty stops it being printed; every earlier version is kept. |
| 22 | `kyc.review.schedule` is deleted. Six more codes open nothing: `claim.delete`, `refund.raise`, `commission-reversal.create`, `claim.assess`, `claim.settle.approve`, `claim.settle.second-approve`. Delete them too? | **Hidden from the role screen, not deleted** — roles made before still carry them, and three of them are printed on old claims' history. |
| 23 | The duty-segregation screen still lists the pair «assess a claim / approve its settlement», which nobody can do since module 10. | **Left as it is**; removing a pair from that screen is a decision about segregation. |
