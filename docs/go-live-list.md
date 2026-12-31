# Before the first real office — the go-live list

What has to be true on the day a real office opens. Each line names what it waits for. A line is
`open` until it was done and seen; nothing here is a claim that it was.

| # | What | Why | State |
|---|---|---|---|
| 1 | The database is a new one, with no demo row in it | Old audit rows carry demo names and are never corrected or deleted (owner decision 240/1) | open |
| 2 | `ERASURE_LEDGER_PATH` names a place that is NOT restored with the database: another disk, another machine or a bucket of its own | A restored copy brings an erased customer back; the list of erased ids has to survive that restore (owner decision 240/2). The place waits for the hosting decision | open |
| 3 | The restore instructions run `npm run db:erasures:reapply` before the api is started | The command exists and is tested; nobody runs it by itself | open |
| 4 | The people who hold database passwords are named, and the api connects only as `ibms_app` | The database's owner can turn the triggers off; the api's role cannot | open |
| 5 | After a restore, `REVOKE TEMPORARY ON DATABASE … FROM PUBLIC` is run again | A copy carries no right of the database itself. The erasing function names temporary tables last whatever happens; this is the second lock | open |
| 6 | The provider enters four legal periods on its own screen «القيم القانونية»: `REMITTANCE_TO_INSURER` and `CLAIM_MONEY_TO_CUSTOMER`, seven and three working days (CBJ Instructions 9/2026, art. 15/ي); `COMMISSION_FROM_INSURER`, seven working days (art. 19/أ/٢); and `FREE_LOOK_LIFE_ANNUITY`, ten days (Instructions 4/2011, art. 8/أ/١, issued under the law of 1999: whether it is still in force is not measured) | No figure is written in the code or seeded. Until they are entered no office has a last day for sending a premium on, for handing claim money over, or for its commission, and its screens say the figure is not entered (owner decision 244, question 1) | open |
| 7 | An accountant who knows brokerage reads the commission's figures for the national e-invoicing system, and the whole of the money | Owner decisions 225 and 244/6. The office issues that invoice itself on the national system; the system here only prepares its figures and keeps its number, day and file | open |
