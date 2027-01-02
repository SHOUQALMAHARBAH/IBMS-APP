-- Decision 213/2 — a policy the office held before the system. In a migration of its own: a new word of an enum is
-- not used in the transaction that adds it.
ALTER TYPE "RecordSource" ADD VALUE IF NOT EXISTS 'BROUGHT_IN';
