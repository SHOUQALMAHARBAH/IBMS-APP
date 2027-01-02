-- Owner decision 252/9 and 252/14-أ — two more things a person asks for and a second one approves. A new enum value
-- is not usable in the transaction that adds it, so what reads them is in the next migration.
ALTER TYPE "JournalRequestKind" ADD VALUE IF NOT EXISTS 'OPENING';
ALTER TYPE "JournalRequestKind" ADD VALUE IF NOT EXISTS 'REOPEN';
