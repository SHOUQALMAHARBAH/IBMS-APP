-- MODULE 14, LEFT FROM MODULE 9 (owner decision 250). A new value of a type cannot be used in the transaction
-- that adds it, so the kinds come first and what uses them comes in the next migration.
ALTER TYPE "MoneyMovementKind" ADD VALUE 'PREMIUM_TAKEN_TO_OFFICE';
ALTER TYPE "MoneyMovementKind" ADD VALUE 'PREMIUM_TAKEN_TO_OFFICE_CANCELLED';
ALTER TYPE "MoneyMovementKind" ADD VALUE 'RECEIPT_CANCELLED';
ALTER TYPE "MoneyMovementKind" ADD VALUE 'REFUND_FROM_INSURER_CANCELLED';
ALTER TYPE "MoneyMovementKind" ADD VALUE 'CLAIM_MONEY_IN_CANCELLED';
ALTER TYPE "VoucherPurpose" ADD VALUE 'PREMIUM_TAKEN_TO_OFFICE';
