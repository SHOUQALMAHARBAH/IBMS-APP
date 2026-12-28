-- Module 7 (walk 3, part 2, row 1). A customer's identity card was filed under a category the general
-- document register serves to every holder of `document.read`. It has its own now, read only from the
-- customer's file.
ALTER TYPE "DocumentCategory" ADD VALUE IF NOT EXISTS 'CUSTOMER_PAPER';
