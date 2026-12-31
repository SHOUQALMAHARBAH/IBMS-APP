-- MODULE 9 item 10 (CBJ Instructions 9/2026, art. 16/ي/٧) — an eighth declared act: a fee from the customer
-- beside the insurer's commission for the same insurance. In a migration of its own: a value added to an
-- enum cannot be used in the transaction that adds it.
ALTER TYPE "DeclaredActSite" ADD VALUE IF NOT EXISTS 'ARTICLE_16_Y_7_FEE_AND_COMMISSION';
