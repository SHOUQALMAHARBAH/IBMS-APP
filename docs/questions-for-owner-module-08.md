# Questions for the owner — module 8 (2026-12-30)

Each question has the default that is BUILT today. Nothing waits on an answer.

## Two figures only you can enter

| # | question | the default built |
|---|---|---|
| 1 | The seven working days to the insurer (art. 15/ي/١) and the three to the customer (art. 15/ي/٢) | **They are read from the legal-values register and nobody has entered them.** The provider enters each on his own screen, with its article. Until then every screen that needs one says that the figure is not entered, and no last day is shown. |
| 2 | The sentence about dual control counts the acts of two people as «ثماني عشرة عملية» in your words. Closing an uncollected debt adds one | **The sentence says «تسع عشرة عملية».** The number is the engineer's; the rest of the sentence is yours. |

## What goes to the insurer

| # | question | the default built |
|---|---|---|
| 3 | Are premium, tax and fees typed on the invoice? | **Tax and fees are; the premium is taken from the policy as issued**, so an invoice cannot say another premium than its policy. |
| 4 | Money sent to an insurer before this module: which part of it was premium? | **It is read premium first.** Whatever tax and fees are left are listed as «باقٍ لشركة التأمين», and the employee sends them by the ordinary act. |
| 5 | One transfer for two insurers, or for general and life together | **Refused.** One transfer has one insurer and one type, because each type has its own serial numbers (art. 17/د). |
| 6 | The same reference twice for the same insurer | **It is the same transfer**; the second press writes nothing. |
| 7 | How early does the alert to send come? | **Two days before the last day.** The engineer's figure. |

## The trust account and its papers

| # | question | the default built |
|---|---|---|
| 8 | One bank account for both types of insurance? | **Yes, unless the office opens one for each.** The ledger, the serial numbers and the list of papers stay separate by type. |
| 9 | Money of another purpose that entered the account | **Declared with a reason and shown on a line of its own**, so that the sum still equals the bank's balance. It goes out the same way, never more than what came in. |
| 10 | A printed receipt or payment voucher | **Not printed.** Each has its serial number, its day and its reference, and is listed; the paper itself waits for its form. |
| 11 | The bank's statement as a PDF | **Kept, and its lines are typed by hand.** Excel and CSV are read by the system. |
| 12 | Two screens about the bank | **Both stay, linked.** «التسوية البنكية» compares with the INSURER's statement; «كشوف البنك» on the trust account is the BANK's. |

## Means of payment and cheques

| # | question | the default built |
|---|---|---|
| 13 | May an office switch off every means? | **No, one stays on.** |
| 14 | A cash receipt has no reference. How is a repeat noticed? | **The same amount on the same instalment on the same day is asked about**, and written when the employee says it is another payment. |
| 15 | A cheque payable today, is it money when it is received? | **No. Every cheque is money only when the bank collects it**, not the post-dated one alone. |
| 16 | A cheque in another currency | **Not accepted.** Dinars only. |
| 17 | How early does the cheque's alert come? | **Three days before its date, and on it.** The office changes it in its durations table. |
| 18 | A cheque received as a claim's money or as an insurer's credit | **Recorded on the day the bank collected it**, and a post-dated one is not offered. The screen says so. |

## An unpaid premium

| # | question | the default built |
|---|---|---|
| 19 | The customer paid the insurer part of an instalment directly | **A direct payment covers the whole instalment.** |
| 20 | Which of the office's lines belong to each of the eleven kinds of art. 16/ي/٨? | **The clear ones are matched, and the office edits the table.** The names of the law's kinds cannot be reworded; the office may add a kind of its own. |
| 21 | May a debt be closed while a cheque for it is still waiting? | **No.** The cheque is collected or returned first. |

## Refunds and claim money

| # | question | the default built |
|---|---|---|
| 22 | The office pays the customer before the insurer returned the money | **Allowed and shown**, not refused. |
| 23 | The insurer credits another figure than the one that was approved | **The insurer's figure becomes the refund's**, and an approval given for the old figure is asked again. |
| 24 | Keeping the refund as the customer's balance | **Needs the insurer's credit first and the customer's signed consent.** It may be used in part, and the rest paid out. |
| 32 | A claim whose money comes in two parts | **One claim takes one payment.** A second part is not recorded today; say if insurers pay you in parts and it will be built. |
| 25 | The mandate to collect claim money | **The warning of module 4 is used, once for a claim.** Work without a mandate is recorded and not held. |

## Papers and what is kept

| # | question | the default built |
|---|---|---|
| 26 | After how long does an unsaved paper ring the bell? | **Thirty minutes.** The engineer's figure; the seven days and the two are yours. |
| 27 | An unsaved paper while a court hold may cover its customer | **It is not deleted.** |
| 28 | An old paper in a customer's file whose kind was never recorded | **Treated as an identity paper**: it asks for the code and the reason until somebody says what it is. |
| 29 | A former customer's data is erased. What stays of his cheques and numbered papers? | **The number, the bank and the figures.** The holder's name and whatever was typed are written over. |
| 33 | The bank's own statement carries names of payers. When one of them is erased, what of the statement? | **The bank's file and its lines stay as the bank wrote them** until the period of the accounts ends: they are a record the law asks for (art. 17/أ/٨), one file names many people, and only who holds `trust-account.read` opens them. |
| 30 | A legal figure of the office's own that was filled by mistake | **It is not declared again from its screen**; its earlier values are read there. |

## For another module

| # | question | the default built |
|---|---|---|
| 31 | The insurer's own forms (`insurer.form.map`, three routes) | **Left for module 19**, which gives the insurance company its side. |
