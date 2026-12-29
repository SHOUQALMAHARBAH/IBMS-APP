-- Module 8 — the kinds of movement the trust account sees beyond a receipt, a remittance and a refund.
-- Alone in this migration: a new value of a type cannot be used in the transaction that adds it.
ALTER TYPE "MoneyMovementKind" ADD VALUE 'REFUND_FROM_INSURER';
ALTER TYPE "MoneyMovementKind" ADD VALUE 'CLAIM_MONEY_IN';
ALTER TYPE "MoneyMovementKind" ADD VALUE 'CLAIM_MONEY_OUT';
ALTER TYPE "MoneyMovementKind" ADD VALUE 'INSURER_SURPLUS_IN';
ALTER TYPE "MoneyMovementKind" ADD VALUE 'INSURER_SURPLUS_OUT';
ALTER TYPE "MoneyMovementKind" ADD VALUE 'OTHER_PURPOSE_IN';
ALTER TYPE "MoneyMovementKind" ADD VALUE 'OTHER_PURPOSE_OUT';
