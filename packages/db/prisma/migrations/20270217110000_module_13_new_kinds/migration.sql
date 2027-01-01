-- MODULE 13 part 2 — sharing a commission. A new value of a type cannot be used in the transaction that adds it,
-- so the kinds come first and what uses them comes in the next migration.
ALTER TYPE "LedgerEventKind" ADD VALUE 'PARTNER_SHARE_OWED';
ALTER TYPE "LedgerEventKind" ADD VALUE 'PARTNER_SHARE_CORRECTED';
ALTER TYPE "LedgerEventKind" ADD VALUE 'PARTNER_SHARE_PAID';
ALTER TYPE "LedgerEventKind" ADD VALUE 'PARTNER_SHARE_PAID_RETURNED';
ALTER TYPE "LedgerEventKind" ADD VALUE 'PARTNER_SHARE_GIVEN_BACK';
ALTER TYPE "LedgerEventKind" ADD VALUE 'PARTNER_SHARE_GIVEN_BACK_CANCELLED';
ALTER TYPE "MoneyMovementKind" ADD VALUE 'PARTNER_SHARE_PAID';
ALTER TYPE "MoneyMovementKind" ADD VALUE 'PARTNER_SHARE_PAID_RETURNED';
ALTER TYPE "MoneyMovementKind" ADD VALUE 'PARTNER_SHARE_GIVEN_BACK';
ALTER TYPE "MoneyMovementKind" ADD VALUE 'PARTNER_SHARE_GIVEN_BACK_CANCELLED';
ALTER TYPE "MoneySide" ADD VALUE 'PARTNER';
ALTER TYPE "VoucherPurpose" ADD VALUE 'PARTNER_SHARE';
