-- Owner decision 252/3 — the words of a payment in another currency. A new enum value is not usable in the
-- transaction that adds it, so what reads them is in the next migration.
ALTER TYPE "VoucherPurpose" ADD VALUE IF NOT EXISTS 'CURRENCY_EXCHANGE';
ALTER TYPE "MoneySide" ADD VALUE IF NOT EXISTS 'EXCHANGE';
ALTER TYPE "MoneyMovementKind" ADD VALUE IF NOT EXISTS 'EXCHANGE_DIFFERENCE';
ALTER TYPE "MoneyMovementKind" ADD VALUE IF NOT EXISTS 'EXCHANGE_DIFFERENCE_CANCELLED';
ALTER TYPE "LedgerEventKind" ADD VALUE IF NOT EXISTS 'EXCHANGE_DIFFERENCE';
ALTER TYPE "LedgerEventKind" ADD VALUE IF NOT EXISTS 'EXCHANGE_DIFFERENCE_CANCELLED';
