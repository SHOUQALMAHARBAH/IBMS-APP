# Questions for the owner — module 7 (2026-12-28)

Each question has the default that is BUILT today. Nothing waits on an answer.

## The invoice and its money

| # | question | the default built |
|---|---|---|
| 1 | The insurer is owed the whole premium. Who keeps the tax and the fees the customer pays with it? | **They stay in the office's trust account** and are not part of what is sent to the insurer. Nothing on the screen says whose they are. |
| 2 | An invoice raised net before this module and already sent to the insurer net: how is the difference settled? | **It is not settled by the system.** The invoice is recomputed, keeps its old figures, and is counted and listed on `/invoices` for the office to settle itself. |
| 3 | An old bank difference compared with a net figure: is it recomputed? | **No.** It keeps the figure it was opened with. |
| 4 | An invoice on a policy whose commission rate is not recorded | **Refused**, as before this module: the rate is recorded first. |
| 5 | Who may cancel an invoice? | **A holder of the new code `invoice.cancel`**, with a written reason. In the demo offices that is the finance employee and the branch manager. An invoice with money on it is not cancelled. |
| 6 | How many instalments at most? | **24.** |
| 7 | The premium inside each instalment | **In proportion to the instalment**; the last one takes what the division leaves, to the fils. |
| 8 | The word for one part of an invoice | **«دفعة»**, because «القسط» is the premium in this system. |
| 9 | Payment in another currency | **The customer's payment only.** Quotations, policies, invoices, what is sent to the insurer and refunds stay in Jordanian dinars. |
| 10 | The source of an exchange rate | **Written by the employee**; no list of approved sources is held. |
| 11 | The date money was sent to the insurer | **The day the button is pressed.** |
| 12 | A claim's money: through the office or straight to the customer (225/3) | **Asked on the decision form and must be chosen**; the form starts on neither. A decision that arrives without an answer reads «not said» and asks for no mandate. |

## The policy

| # | question | the default built |
|---|---|---|
| 13 | What makes two policies similar? | **The same customer, insurer and line with periods that overlap**, or the same number at the same insurer. |
| 14 | What makes them the same? | **Customer, insurer, line, number, period, premium and currency, all of them.** The free text about the subject is not compared. |
| 15 | A similar policy the employee may not open | **He is told there is one**, without its number or its customer's name. |
| 16 | On which lines is an insured life (المؤمَّن عليه) offered? | **Life, health, personal accident and travel, and any line the office added itself**, because the system does not know what an office's own line covers. |
| 17 | A share for each beneficiary | **Not recorded.** Names and addresses only. |
| 18 | An endorsement dated before the terms that count today | **Refused.** One dated between today's terms and later ones takes its place between them. |
| 19 | Which endorsements ask for the new terms? | **An increase of the sum insured and a change of cover.** On the others the employee adds them if he chooses. |
| 20 | Old policies issued without an end date, or with no employee recorded | **Listed by a filter on `/policies`, not repaired.** |
| 21 | «الرقم المرجعي للمنتج» | **Printed on the policy schedule when it is filled**, not on the certificate, whose content is decision 153's. |

## Opening balances

| # | question | the default built |
|---|---|---|
| 22 | What is an old debt made of? | **One amount, one due date before today, a reason, and the old number if there is one.** It has no invoice number and no invoice paper. |
| 23 | Is it owed on to an insurer? | **Only when the employee names one.** Otherwise it is collected and stays with the office. |
| 24 | The same debt entered twice | **Refused** when the customer, amount, day and old number are the same. |
| 25 | Where does it appear? | **Beside the new business and never inside it**: the accounts of customers and insurers, the financial report, the indicators and the two boards. |

## Names of records

| # | question | the default built |
|---|---|---|
| 26 | A record that has no number of its own | **Named by its day**: «طلب صاحب البيانات بتاريخ …». No numbering was invented. |
| 27 | The customer's name on the deadlines board and the self-approval report | **Not shown**: both are read by people who may not open his file. |

## Papers, the wizard and the customer's file

| # | question | the default built |
|---|---|---|
| 28 | Who may add a paper to a customer's file after he was registered? | **A holder of `kyc.capture`.** |
| 29 | A paper uploaded and never saved with a record | **Removed when its row or draft is removed.** There is no nightly sweep. |
| 30 | A new office's certificate the provider uploads | **The provider keeps its own copy.** |
| 31 | The wizard no longer lets the employee jump ahead over an empty step (walk 3), and messages 70 and 74 had made every step free | **Forward is checked, back is always free.** |
| 32 | An owner typed or a paper uploaded and not added | **Stops the way forward and says so.** |
| 33 | The names of the five groups of tabs in the customer's file | **البيانات · الامتثال والموافقات · الاحتياجات والعروض · الوثائق والمطالبات · المتابعة.** A picture was sent on 28 December. |

## Left from module 4

| # | question | the default built |
|---|---|---|
| 34 | A sending of the privacy notice that was interrupted half way | **Not sent again by itself**; the screen says so and the employee sends it again. |
| 35 | «Who told him» when a customer was told another way | **The employee who records it.** |
| 36 | A customer with one permanent and one temporary kind of disability | **A newer report may be asked for**, because of the temporary one. |

## From the review of the finished code — 2026-12-28

| # | question | the default built |
|---|---|---|
| 37 | A payment in another currency is made in whole cents, so it can miss the instalment by a few fils | **The few fils are collected in dinars as a receipt of their own.** No rounding rule was invented. |
| 38 | Who may open the picture of a customer's identity card? | **Whoever may open the customer's file**, and each opening is written in the audit trail. The number itself still asks for its own code and a reason. |
| 39 | An old invoice was corrected to 1,000 after 880 was received on it | **The 120 left is collected before anything is sent to the insurer.** |

