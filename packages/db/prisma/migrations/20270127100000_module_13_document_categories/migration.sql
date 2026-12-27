-- MODULE 13 — three document categories, added apart from the tables that use them: a new enum
-- value cannot be used in the transaction that adds it.
ALTER TYPE "DocumentCategory" ADD VALUE 'BROKER_RELATIONSHIP_PAPER';
ALTER TYPE "DocumentCategory" ADD VALUE 'CO_BROKERAGE_PAPER';
ALTER TYPE "DocumentCategory" ADD VALUE 'LICENSE_WIND_DOWN_CONSENT';
