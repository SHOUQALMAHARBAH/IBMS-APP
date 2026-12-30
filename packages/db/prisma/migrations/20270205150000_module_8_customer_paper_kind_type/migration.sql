-- MODULE 8 (owner decision 241/6): what a paper of the customer's file is. The type alone; the column
-- that uses it is the next migration's.
CREATE TYPE "CustomerPaperKind" AS ENUM ('IDENTITY_CARD', 'PASSPORT', 'COMMERCIAL_REGISTER', 'OTHER');
