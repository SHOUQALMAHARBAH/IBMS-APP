# Questions for the owner — module 14 (2026-12-31)

Each question has the default that is BUILT today. Nothing waits on an answer.

## The office's books

| # | question | the default built |
|---|---|---|
| 1 | From which day does an office's ledger begin? | **From the first movement the system holds.** Once a kind of movement has its rule, its older movements are posted too, each on its own day. |
| 2 | An office that keeps its books elsewhere today: how do its balances come in? | **By an entry written by hand on the first day**, approved by a second person. There is no import of balances. |
| 3 | Do we give the demo offices a chart of accounts? | **No, not even them.** An example file stands in `docs/walkthrough/chart-of-accounts-example.xlsx`; the office brings it in itself, and the live acts do. |
| 4 | An expense shared by life and general insurance, rent for one | **The office writes two entries, one for each**, because every entry belongs to one of the two and every report can be read for one of them. |
| 5 | A difference with the bank that has no paper behind it | **It is written under the type its bank account serves.** An account that serves both is written under general insurance, because nothing says which of the two it belongs to. |
| 6 | May a rule be changed after movements were posted by it? | **Yes, for what comes after.** What was posted stays; to move it, its entry is reversed by two people and the movement is posted again by the new rule. |

## Income and the years

| # | question | the default built |
|---|---|---|
| 7 | Income from commission: «المستحقة» or «المقبوضة» | **The office chooses once, when it declares its financial year, and it stays for that year.** The statement says which it reads. |
| 8 | Who opens a closed month again? | **Whoever holds the separate code, alone, with a written reason**, and only the last closed one. It does not take a second person. |
| 9 | Something recorded late, about a month already closed | **It is posted on the first open day**, and the entry shows the day it really happened. |
| 10 | Does the system close a year whose movements still wait for a rule? | **Yes, with a written reason**, and the count stays with the closing. |

## The Central Bank

| # | question | the default built |
|---|---|---|
| 11 | Net equity against the required capital (21/أ/١٢) | **Both figures and the percentage, beside the article, and no verdict.** The required capital is a figure the office writes; the screen says that the system does not compute it. |
| 12 | Which net equity is read? | **The last year the office closed.** Where the day the audited accounts were sent is recorded, it stands beside it. Audited figures that differ from the ledger's are entered by hand entries. |

## Statements

| # | question | the default built |
|---|---|---|
| 13 | The insurer's statement and the list «حسابات شركات التأمين» can say two figures | **Both are right and answer two questions.** The statement counts all that the customers paid; the older list counts instalments paid whole. In the demo data one company differs by one part-paid instalment of 70.900. |
| 14 | The customer's statement of account | **Not built here.** Module 17 built it, and the ledger's reports open it, as your message orders. |

## What no movement is written for

| # | question | the default built |
|---|---|---|
| 15 | Claim money the insurer pays the customer directly · a cheque before it is collected · a tax invoice or credit note | **None is posted.** The first never touches the office; the second is not money yet; the third is a paper about a commission already posted. |
| 16 | The office paid the customer his refund, and the insurer then gave back less | **The rest stays due from the insurer until a person closes the difference with a reason, and only then is it the office's loss.** ⚠️ The trust account is short by it meanwhile: the system does not move the office's own money in to cover it. |
| 19 | A debt closed uncollected after the office had taken it on itself, or after the insurer took it off the commission | **The office's own loss, on two parts of the rule that the office maps by itself.** The insurer's statement does not change. |
| 20 | The office takes a premium on itself (19/أ/٣) and then pays the insurer from its own money | **No act records that payment today**: a transfer goes to an insurer only of what a customer paid. The premium therefore stays owed to the insurer in the statement. ⚠️ Should there be an act «دفع المكتب للشركة ما حمله عن العميل»? |
| 21 | The office cancels the paper of a transfer whose insurer already confirmed that it arrived | **Allowed, by the two people of every cancellation.** The insurer is told that it was cancelled, what it had confirmed is taken back, and the amount is owed to it again. ⚠️ The person who approves reads that the insurer confirmed it, and on which day. ⚠️ Should such a transfer be refused cancellation instead? |
| 22 | A receipt is cancelled, and then its invoice is cancelled too | **The customer's statement shows neither.** Module 17 leaves a cancelled invoice out of the statement, and its receipts go with it. |
| 23 | The reason written for cancelling a transfer that paid for several customers | **It is not reached by the erasing of one of them**, because the paper belongs to no one customer. The same is so of a written difference (module 8). The screen asks for the reason of the act. ⚠️ Should it say that no customer's name is written there? |

## Found on the way, and not part of this module

| # | question | the default built |
|---|---|---|
| 17 | A life annuity cannot be sold through the system: no needs answer leads to a programme with that line | **Left as it is.** The demo's annuity is a row written by the demo data, so that the ten free-look days can be seen. |
| 18 | Legal figures other than percentages are shown without their unit («…: 4» for four months) | **Left as it is**, except percentages, which carry «%» now. |
