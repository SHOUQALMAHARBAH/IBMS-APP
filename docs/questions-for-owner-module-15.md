# Questions for the owner — module 15 (2026-12-27)

Each question has the default that is BUILT today. Nothing waits on an answer.

| # | question | the default built |
|---|---|---|
| 1 | Is the national list one list for the whole system, or each office's own import? | **Each office's own.** A list brought in by hand belongs to the office that imported it and is used for that office's customers only; no office sees another's file. |
| 2 | What file does the national list arrive in? | **A CSV with a header row** (name, reference, notes), UTF-8, up to the store's own two megabytes. No official file was available to read its real shape. |
| 3 | Should the employee TYPE a reason when an operation goes ahead on a customer with no valid screening? | **No.** The warning records the condition, the operation, who and when, and blocks nothing. |
| 4 | From which date do the instructions' figures apply? | **2016-07-17**, the Gazette issue the instructions were published in (No. 5410). The sentence that states the effect date is cut in our copy. |
| 5 | Art. 8/و (ten per cent) and art. 12/ج/2 — are they figures the system should show? | **Left out.** Neither could be read as a clean threshold from the paper we hold. |
| 6 | Art. 4's four cases — four rows or one? | **One row** (the count, 4) with the four sentences word for word in its text, because a legal-values row holds a number. |
| 7 | The old «شخص معرّض سياسياً» tick on a beneficial owner in the customer wizard — keep it? | **Kept as it is.** The new question is asked about the customer; an owner's tick is a separate, older fact. |
| 8 | Office D: the person's name and whether its three policies should be issued through the screens | **«بيان العمري (وهمي)»**, and the policies are written as rows and then moved to «سارية» through the workflow engine's own five steps — issuing through the screens needs a licence that is not suspended. |
| 9 | Should adding a new beneficial owner re-screen the customer? | **No** — the brief names the name, the birth date and the nationality. |
| 10 | Are there bounds on the list age an office may set? | **1 to 365 days and 1 to 60 months.** |
| 11 | On an edit, an emptied box keeps the old value on three older forms (`withoutEmpty`). Should clearing a box clear the fact? | **Left as it was**; it is older than this module and touches forms outside it. |
| 12 | The description of the renamed permission was a ratified sentence that named the PEP check. | **Reworded** to what the code does, and listed in the Arabic register for your reading. |
| 13 | `kycQueuePageIntro` still says «فحص العقوبات/غسل الأموال» (ratified, decision 150 §٥). | **Left as ratified.** It is the one remaining sentence that names a second check. |
| 14 | May the notification officer and his deputy be the same person? | **Refused** (`OFFICER_AND_DEPUTY_SAME_PERSON`) — a deputy exists to stand in for him. |
| 15 | Can the officer's decision on a report be changed? | **No — it is recorded once.** A correction would be a new ruling. |
| 16 | Opening the register's LIST writes no audit row; opening one REPORT does. Enough? | **Yes, as built** — the list shows who reported and when, never the words. |
| 17 | How long before the yearly assessment is due does the alert begin? | **30 days.** |
| 18 | A customer named in a suspicion report cannot be disposed of while the report stands (the link refuses the delete). Intended? | **Yes, as built**; the report must outlive the file. |
| 19 | The «بلاغات الاشتباه» entry is in every brokerage employee's menu, with no code. | **Yes** — reporting is every employee's duty (art. 16/أ); the register inside it is the code's. |
| 20 | The instructions' figures are shown under the programme's codes, not under `legal-value.read`. | **Yes** — `legal-value.read` is held by no role (decision 131), so the figures would have had no reader. A route widening, no grant. |
| 21 | The report form is a side panel on `/suspicion-reports`, not its own page. | **A panel** (decision 195/2). |
| 22 | Should the yearly-assessment alert also show on the day home, and to whom? | **Not built**; it shows on `/aml-program`. |
| 23 | `POST /kyc-records/:id/schedule-review` is called by nothing. Remove it? | **Left**; the review route writes the next date. |
| 24 | Module 3 and module 15 each worded the KYC hold reasons in Arabic in the same week. Which wording stays on the queue? | **Module 15's is drawn** — it carries the figures the api sends (how many matches, how old the screening is) and has a sentence for a condition the screen does not know. Module 3's ten sentences are kept in the dictionary and in the Arabic register, drawn nowhere; its sentence for a mis-set hold configuration IS drawn. |
| 25 | A new beneficial owner HOLDS the file until a person screens it again; it is not screened again automatically. | **As built before this module** (Part B §12). The brief names the name, the birth date and the nationality only. |
| 26 | The api's smoke check in CI waits 120 seconds instead of 30. | **Yes** — it waits for the compiler, and `main` was at second 27 of 30. |
