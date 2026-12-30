-- MODULE 8 — two kinds of paper of its own. Each is read only through the routes of its own record.
-- In a migration of their own: a value added to an enum cannot be used in the transaction that adds it.
ALTER TYPE "DocumentCategory" ADD VALUE IF NOT EXISTS 'TRUST_ACCOUNT_STATEMENT';
ALTER TYPE "DocumentCategory" ADD VALUE IF NOT EXISTS 'MONEY_PAPER';
