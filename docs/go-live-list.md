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
