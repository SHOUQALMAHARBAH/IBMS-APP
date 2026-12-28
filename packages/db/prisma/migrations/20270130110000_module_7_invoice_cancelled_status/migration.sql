-- Module 7, part 1 item 4 (owner decision 225/2): «a cancelled invoice keeps its number». On its own,
-- because a new enum value cannot be used in the transaction that adds it.
ALTER TYPE "InvoiceStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';
