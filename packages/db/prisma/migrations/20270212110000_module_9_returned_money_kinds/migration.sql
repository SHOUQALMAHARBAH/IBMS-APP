-- MODULE 9, left from module 8 (owner decision 244/3) — money that left the trust account by a cheque the
-- bank then returned comes back under its own name. In a migration of their own: a value added to an
-- enum cannot be used in the transaction that adds it.
ALTER TYPE "MoneyMovementKind" ADD VALUE IF NOT EXISTS 'REMITTANCE_RETURNED';
ALTER TYPE "MoneyMovementKind" ADD VALUE IF NOT EXISTS 'REFUND_RETURNED';
ALTER TYPE "MoneyMovementKind" ADD VALUE IF NOT EXISTS 'CLAIM_MONEY_OUT_RETURNED';
