-- Module 8 — collection, remittance and the trust account.
-- (CBJ Instructions 9/2026 art. 15/ح، ي، ك, 16/ي/٨, 17/أ/٧، ٨, 19/أ/٣، ج; owner decisions 126, 225 and
--  241, and her ruling 242/2; «قرارات ٩ تشرين الأول» رقم ٤، ٦، ٧، ١٢.)
--
-- (A) The tax and the fees are the insurer's: each instalment keeps its three amounts and what has
--     gone of each. An old instalment keeps what was sent and is open for what is left.
-- (B) Every receipt and payment is on a numbered paper, with no gap, per type of insurance.
-- (C) The trust account is an entity, its statements are kept, and every movement that touches it
--     names whose money it is.
-- (D) Cheques, differences, claim money, a debt closed uncollected, the two declared acts.

-- ════════ The tables and columns, as the schema states them ═════════════════════════════════════
DROP INDEX "MoneyMovement_refundId_key";
DROP INDEX "Remittance_instalmentId_key";
DROP INDEX "Remittance_receiptId_key";

-- CreateEnum
CREATE TYPE "VoucherBook" AS ENUM ('RECEIPT', 'PAYMENT');

-- CreateEnum
CREATE TYPE "VoucherPurpose" AS ENUM ('PREMIUM_RECEIPT', 'INSURER_TRANSFER', 'REFUND_PAYOUT', 'REFUND_FROM_INSURER', 'CLAIM_MONEY_RECEIVED', 'CLAIM_MONEY_HANDED_OVER', 'INSURER_SURPLUS', 'OTHER_PURPOSE');

-- CreateEnum
CREATE TYPE "TrustAccountServes" AS ENUM ('GENERAL', 'LIFE', 'BOTH');

-- CreateEnum
CREATE TYPE "MoneyDifferenceKind" AS ENUM ('BANK_LINE_WITHOUT_PAPER', 'BANK_LINE_AMOUNT_DIFFERS', 'INSURER_OVERPAID', 'INSURER_UNDERPAID');

-- CreateEnum
CREATE TYPE "ChequeDirection" AS ENUM ('INCOMING', 'OUTGOING');

-- CreateEnum
CREATE TYPE "ChequeStatus" AS ENUM ('RECEIVED', 'DEPOSITED', 'COLLECTED', 'RETURNED', 'WRITTEN', 'HANDED_OVER', 'CASHED', 'VOIDED');

-- CreateEnum
CREATE TYPE "UnpaidPremiumCarriedWay" AS ENUM ('OFFICE_DEBT', 'SET_AGAINST_COMMISSION');

-- CreateEnum
CREATE TYPE "DebtClosureDecision" AS ENUM ('APPROVED', 'REFUSED');

-- CreateEnum
CREATE TYPE "MoneyHolder" AS ENUM ('CUSTOMER', 'INSURER', 'OFFICE');

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "insurerShareRule" TEXT NOT NULL DEFAULT 'PREMIUM_TAX_FEES';

-- AlterTable
ALTER TABLE "InvoiceInstalment" ADD COLUMN     "closedUncollectedAt" TIMESTAMP(3),
ADD COLUMN     "feesAmount" DECIMAL(18,3) NOT NULL DEFAULT 0,
ADD COLUMN     "remittedFees" DECIMAL(18,3) NOT NULL DEFAULT 0,
ADD COLUMN     "remittedPremium" DECIMAL(18,3) NOT NULL DEFAULT 0,
ADD COLUMN     "remittedTax" DECIMAL(18,3) NOT NULL DEFAULT 0,
ADD COLUMN     "taxAmount" DECIMAL(18,3) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "MoneyMovement" ADD COLUMN     "claimId" TEXT,
ADD COLUMN     "heldFor" "MoneyHolder",
ADD COLUMN     "trustAccountId" TEXT,
ADD COLUMN     "voucherId" TEXT,
ALTER COLUMN "customerId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Receipt" ADD COLUMN     "voucherId" TEXT;

-- AlterTable
ALTER TABLE "Refund" ADD COLUMN     "creditFees" DECIMAL(18,3),
ADD COLUMN     "creditPremium" DECIMAL(18,3),
ADD COLUMN     "creditTax" DECIMAL(18,3),
ADD COLUMN     "keptAsBalanceAt" TIMESTAMP(3),
ADD COLUMN     "keptByUserId" TEXT,
ADD COLUMN     "keptConsentDocumentId" TEXT;

-- AlterTable
ALTER TABLE "Remittance" ADD COLUMN     "feesPart" DECIMAL(18,3) NOT NULL DEFAULT 0,
ADD COLUMN     "premiumPart" DECIMAL(18,3) NOT NULL DEFAULT 0,
ADD COLUMN     "taxPart" DECIMAL(18,3) NOT NULL DEFAULT 0,
ADD COLUMN     "voucherId" TEXT,
ALTER COLUMN "receiptId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "Voucher" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "book" "VoucherBook" NOT NULL,
    "purpose" "VoucherPurpose" NOT NULL,
    "series" "InvoiceSeries" NOT NULL,
    "year" INTEGER NOT NULL,
    "number" INTEGER NOT NULL,
    "occurredOn" DATE NOT NULL,
    "means" TEXT,
    "reference" TEXT,
    "meansParty" TEXT,
    "nonBank" BOOLEAN NOT NULL DEFAULT false,
    "totalAmount" DECIMAL(18,3) NOT NULL,
    "customerId" TEXT,
    "insurerId" TEXT,
    "trustAccountId" TEXT,
    "otherPurposeReason" TEXT,
    "writtenForOldMovement" BOOLEAN NOT NULL DEFAULT false,
    "recordedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Voucher_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VoucherCounter" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "book" "VoucherBook" NOT NULL,
    "series" "InvoiceSeries" NOT NULL,
    "year" INTEGER NOT NULL,
    "lastNumber" INTEGER NOT NULL,

    CONSTRAINT "VoucherCounter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrustAccount" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "bankName" TEXT NOT NULL,
    "ibanEnc" TEXT NOT NULL,
    "ibanLast4" TEXT NOT NULL,
    "openedOn" DATE NOT NULL,
    "serves" "TrustAccountServes" NOT NULL,
    "closedOn" DATE,
    "recordedByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrustAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrustAccountStatement" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "trustAccountId" TEXT NOT NULL,
    "periodFrom" DATE NOT NULL,
    "periodTo" DATE NOT NULL,
    "documentId" TEXT NOT NULL,
    "openingBalance" DECIMAL(18,3) NOT NULL,
    "closingBalance" DECIMAL(18,3) NOT NULL,
    "uploadedByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrustAccountStatement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrustStatementLine" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "statementId" TEXT NOT NULL,
    "lineNumber" INTEGER NOT NULL,
    "bookedOn" DATE NOT NULL,
    "amount" DECIMAL(18,3) NOT NULL,
    "reference" TEXT,
    "description" TEXT,

    CONSTRAINT "TrustStatementLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MoneyDifference" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "kind" "MoneyDifferenceKind" NOT NULL,
    "theirAmount" DECIMAL(18,3) NOT NULL,
    "ourAmount" DECIMAL(18,3) NOT NULL,
    "difference" DECIMAL(18,3) NOT NULL,
    "insurerId" TEXT,
    "statementLineId" TEXT,
    "voucherId" TEXT,
    "raisedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "raisedByUserId" TEXT,
    "closedAt" TIMESTAMP(3),
    "closedByUserId" TEXT,
    "closeReason" TEXT,

    CONSTRAINT "MoneyDifference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cheque" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "direction" "ChequeDirection" NOT NULL,
    "chequeNumber" TEXT NOT NULL,
    "bankName" TEXT NOT NULL,
    "amount" DECIMAL(18,3) NOT NULL,
    "dueDate" DATE NOT NULL,
    "holderName" TEXT NOT NULL,
    "pictureDocumentId" TEXT,
    "status" "ChequeStatus" NOT NULL,
    "customerId" TEXT,
    "insurerId" TEXT,
    "instalmentId" TEXT,
    "voucherId" TEXT,
    "returnReason" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Cheque_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChequeEvent" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "chequeId" TEXT NOT NULL,
    "toStatus" "ChequeStatus" NOT NULL,
    "occurredOn" DATE NOT NULL,
    "byUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChequeEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentMeansSwitchedOff" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "means" TEXT NOT NULL,
    "byUserId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentMeansSwitchedOff_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PaymentMeansSwitchedOff_organizationId_means_key" ON "PaymentMeansSwitchedOff"("organizationId", "means");

-- CreateTable
CREATE TABLE "DirectPremiumPayment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "instalmentId" TEXT NOT NULL,
    "paidOn" DATE NOT NULL,
    "reference" TEXT,
    "proofDocumentId" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DirectPremiumPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UnpaidPremiumCarriedByOffice" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "instalmentId" TEXT NOT NULL,
    "way" "UnpaidPremiumCarriedWay" NOT NULL,
    "amount" DECIMAL(18,3) NOT NULL,
    "occurredOn" DATE NOT NULL,
    "declaredActId" TEXT NOT NULL,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UnpaidPremiumCarriedByOffice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InsurerNonPaymentNotice" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "instalmentId" TEXT NOT NULL,
    "insurerId" TEXT NOT NULL,
    "toldOn" DATE NOT NULL,
    "noticeDocumentId" TEXT NOT NULL,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InsurerNonPaymentNotice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PremiumCollectionBarredKind" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "letter" TEXT,
    "nameAr" TEXT NOT NULL,
    "inForce" BOOLEAN NOT NULL DEFAULT true,
    "changedByUserId" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PremiumCollectionBarredKind_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PremiumCollectionBarredLine" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "kindId" TEXT NOT NULL,
    "insuranceLineId" TEXT,
    "officeInsuranceLineId" TEXT,

    CONSTRAINT "PremiumCollectionBarredLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClaimMoney" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "claimId" TEXT NOT NULL,
    "throughOffice" BOOLEAN NOT NULL,
    "amount" DECIMAL(18,3) NOT NULL,
    "paidDirectOn" DATE,
    "receivedVoucherId" TEXT,
    "receivedOn" DATE,
    "handOverDueOn" DATE,
    "handedOverVoucherId" TEXT,
    "handedOverOn" DATE,
    "proofDocumentId" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClaimMoney_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UncollectedDebtClosure" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "instalmentId" TEXT NOT NULL,
    "amount" DECIMAL(18,3) NOT NULL,
    "reason" TEXT NOT NULL,
    "requestedByUserId" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decision" "DebtClosureDecision",
    "decisionReason" TEXT,
    "decidedByUserId" TEXT,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "UncollectedDebtClosure_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Voucher_organizationId_occurredOn_idx" ON "Voucher"("organizationId", "occurredOn");

-- CreateIndex
CREATE INDEX "Voucher_insurerId_idx" ON "Voucher"("insurerId");

-- CreateIndex
CREATE INDEX "Voucher_customerId_idx" ON "Voucher"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "Voucher_organizationId_book_series_year_number_key" ON "Voucher"("organizationId", "book", "series", "year", "number");

-- CreateIndex
CREATE UNIQUE INDEX "VoucherCounter_organizationId_book_series_year_key" ON "VoucherCounter"("organizationId", "book", "series", "year");

-- CreateIndex
CREATE INDEX "TrustAccount_organizationId_idx" ON "TrustAccount"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "TrustAccountStatement_documentId_key" ON "TrustAccountStatement"("documentId");

-- CreateIndex
CREATE INDEX "TrustAccountStatement_organizationId_idx" ON "TrustAccountStatement"("organizationId");

-- CreateIndex
CREATE INDEX "TrustAccountStatement_trustAccountId_periodFrom_idx" ON "TrustAccountStatement"("trustAccountId", "periodFrom");

-- CreateIndex
CREATE INDEX "TrustStatementLine_organizationId_idx" ON "TrustStatementLine"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "TrustStatementLine_statementId_lineNumber_key" ON "TrustStatementLine"("statementId", "lineNumber");

-- CreateIndex
CREATE INDEX "MoneyDifference_organizationId_closedAt_idx" ON "MoneyDifference"("organizationId", "closedAt");

-- CreateIndex
CREATE INDEX "MoneyDifference_insurerId_idx" ON "MoneyDifference"("insurerId");

-- CreateIndex
CREATE INDEX "Cheque_organizationId_status_dueDate_idx" ON "Cheque"("organizationId", "status", "dueDate");

-- CreateIndex
CREATE INDEX "Cheque_customerId_idx" ON "Cheque"("customerId");

-- CreateIndex
CREATE INDEX "Cheque_instalmentId_idx" ON "Cheque"("instalmentId");

-- CreateIndex
CREATE UNIQUE INDEX "Cheque_organizationId_direction_bankName_chequeNumber_key" ON "Cheque"("organizationId", "direction", "bankName", "chequeNumber");

-- CreateIndex
CREATE INDEX "ChequeEvent_organizationId_idx" ON "ChequeEvent"("organizationId");

-- CreateIndex
CREATE INDEX "ChequeEvent_chequeId_recordedAt_idx" ON "ChequeEvent"("chequeId", "recordedAt");

-- CreateIndex
CREATE UNIQUE INDEX "DirectPremiumPayment_instalmentId_key" ON "DirectPremiumPayment"("instalmentId");

-- CreateIndex
CREATE INDEX "DirectPremiumPayment_organizationId_idx" ON "DirectPremiumPayment"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "UnpaidPremiumCarriedByOffice_instalmentId_key" ON "UnpaidPremiumCarriedByOffice"("instalmentId");

-- CreateIndex
CREATE UNIQUE INDEX "UnpaidPremiumCarriedByOffice_declaredActId_key" ON "UnpaidPremiumCarriedByOffice"("declaredActId");

-- CreateIndex
CREATE INDEX "UnpaidPremiumCarriedByOffice_organizationId_idx" ON "UnpaidPremiumCarriedByOffice"("organizationId");

-- CreateIndex
CREATE INDEX "InsurerNonPaymentNotice_organizationId_idx" ON "InsurerNonPaymentNotice"("organizationId");

-- CreateIndex
CREATE INDEX "InsurerNonPaymentNotice_instalmentId_idx" ON "InsurerNonPaymentNotice"("instalmentId");

-- CreateIndex
CREATE INDEX "PremiumCollectionBarredKind_organizationId_idx" ON "PremiumCollectionBarredKind"("organizationId");

-- CreateIndex
CREATE INDEX "PremiumCollectionBarredLine_organizationId_idx" ON "PremiumCollectionBarredLine"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "PremiumCollectionBarredLine_kindId_insuranceLineId_key" ON "PremiumCollectionBarredLine"("kindId", "insuranceLineId");

-- CreateIndex
CREATE UNIQUE INDEX "PremiumCollectionBarredLine_kindId_officeInsuranceLineId_key" ON "PremiumCollectionBarredLine"("kindId", "officeInsuranceLineId");

-- CreateIndex
CREATE UNIQUE INDEX "ClaimMoney_claimId_key" ON "ClaimMoney"("claimId");

-- CreateIndex
CREATE INDEX "ClaimMoney_organizationId_idx" ON "ClaimMoney"("organizationId");

-- CreateIndex
CREATE INDEX "UncollectedDebtClosure_organizationId_requestedAt_idx" ON "UncollectedDebtClosure"("organizationId", "requestedAt" DESC);

-- CreateIndex
CREATE INDEX "UncollectedDebtClosure_instalmentId_idx" ON "UncollectedDebtClosure"("instalmentId");

-- CreateIndex

-- CreateIndex
CREATE INDEX "MoneyMovement_refundId_idx" ON "MoneyMovement"("refundId");

-- CreateIndex
CREATE INDEX "MoneyMovement_voucherId_idx" ON "MoneyMovement"("voucherId");

-- CreateIndex
CREATE INDEX "MoneyMovement_claimId_idx" ON "MoneyMovement"("claimId");

-- CreateIndex
CREATE INDEX "Receipt_voucherId_idx" ON "Receipt"("voucherId");

-- CreateIndex
CREATE INDEX "Remittance_instalmentId_idx" ON "Remittance"("instalmentId");

-- CreateIndex
CREATE INDEX "Remittance_receiptId_idx" ON "Remittance"("receiptId");

-- CreateIndex
CREATE UNIQUE INDEX "Remittance_voucherId_instalmentId_key" ON "Remittance"("voucherId", "instalmentId");

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_keptConsentDocumentId_fkey" FOREIGN KEY ("keptConsentDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_insurerId_fkey" FOREIGN KEY ("insurerId") REFERENCES "Insurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_trustAccountId_fkey" FOREIGN KEY ("trustAccountId") REFERENCES "TrustAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_recordedByUserId_fkey" FOREIGN KEY ("recordedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoucherCounter" ADD CONSTRAINT "VoucherCounter_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrustAccount" ADD CONSTRAINT "TrustAccount_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrustAccount" ADD CONSTRAINT "TrustAccount_recordedByUserId_fkey" FOREIGN KEY ("recordedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrustAccountStatement" ADD CONSTRAINT "TrustAccountStatement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrustAccountStatement" ADD CONSTRAINT "TrustAccountStatement_trustAccountId_fkey" FOREIGN KEY ("trustAccountId") REFERENCES "TrustAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrustAccountStatement" ADD CONSTRAINT "TrustAccountStatement_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrustAccountStatement" ADD CONSTRAINT "TrustAccountStatement_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrustStatementLine" ADD CONSTRAINT "TrustStatementLine_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrustStatementLine" ADD CONSTRAINT "TrustStatementLine_statementId_fkey" FOREIGN KEY ("statementId") REFERENCES "TrustAccountStatement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MoneyDifference" ADD CONSTRAINT "MoneyDifference_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MoneyDifference" ADD CONSTRAINT "MoneyDifference_insurerId_fkey" FOREIGN KEY ("insurerId") REFERENCES "Insurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MoneyDifference" ADD CONSTRAINT "MoneyDifference_statementLineId_fkey" FOREIGN KEY ("statementLineId") REFERENCES "TrustStatementLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MoneyDifference" ADD CONSTRAINT "MoneyDifference_voucherId_fkey" FOREIGN KEY ("voucherId") REFERENCES "Voucher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MoneyDifference" ADD CONSTRAINT "MoneyDifference_closedByUserId_fkey" FOREIGN KEY ("closedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cheque" ADD CONSTRAINT "Cheque_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cheque" ADD CONSTRAINT "Cheque_pictureDocumentId_fkey" FOREIGN KEY ("pictureDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cheque" ADD CONSTRAINT "Cheque_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cheque" ADD CONSTRAINT "Cheque_insurerId_fkey" FOREIGN KEY ("insurerId") REFERENCES "Insurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cheque" ADD CONSTRAINT "Cheque_instalmentId_fkey" FOREIGN KEY ("instalmentId") REFERENCES "InvoiceInstalment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cheque" ADD CONSTRAINT "Cheque_voucherId_fkey" FOREIGN KEY ("voucherId") REFERENCES "Voucher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cheque" ADD CONSTRAINT "Cheque_recordedByUserId_fkey" FOREIGN KEY ("recordedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChequeEvent" ADD CONSTRAINT "ChequeEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChequeEvent" ADD CONSTRAINT "ChequeEvent_chequeId_fkey" FOREIGN KEY ("chequeId") REFERENCES "Cheque"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentMeansSwitchedOff" ADD CONSTRAINT "PaymentMeansSwitchedOff_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DirectPremiumPayment" ADD CONSTRAINT "DirectPremiumPayment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DirectPremiumPayment" ADD CONSTRAINT "DirectPremiumPayment_instalmentId_fkey" FOREIGN KEY ("instalmentId") REFERENCES "InvoiceInstalment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DirectPremiumPayment" ADD CONSTRAINT "DirectPremiumPayment_proofDocumentId_fkey" FOREIGN KEY ("proofDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnpaidPremiumCarriedByOffice" ADD CONSTRAINT "UnpaidPremiumCarriedByOffice_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnpaidPremiumCarriedByOffice" ADD CONSTRAINT "UnpaidPremiumCarriedByOffice_instalmentId_fkey" FOREIGN KEY ("instalmentId") REFERENCES "InvoiceInstalment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnpaidPremiumCarriedByOffice" ADD CONSTRAINT "UnpaidPremiumCarriedByOffice_declaredActId_fkey" FOREIGN KEY ("declaredActId") REFERENCES "DeclaredAct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InsurerNonPaymentNotice" ADD CONSTRAINT "InsurerNonPaymentNotice_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InsurerNonPaymentNotice" ADD CONSTRAINT "InsurerNonPaymentNotice_instalmentId_fkey" FOREIGN KEY ("instalmentId") REFERENCES "InvoiceInstalment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InsurerNonPaymentNotice" ADD CONSTRAINT "InsurerNonPaymentNotice_insurerId_fkey" FOREIGN KEY ("insurerId") REFERENCES "Insurer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InsurerNonPaymentNotice" ADD CONSTRAINT "InsurerNonPaymentNotice_noticeDocumentId_fkey" FOREIGN KEY ("noticeDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PremiumCollectionBarredKind" ADD CONSTRAINT "PremiumCollectionBarredKind_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PremiumCollectionBarredLine" ADD CONSTRAINT "PremiumCollectionBarredLine_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PremiumCollectionBarredLine" ADD CONSTRAINT "PremiumCollectionBarredLine_kindId_fkey" FOREIGN KEY ("kindId") REFERENCES "PremiumCollectionBarredKind"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PremiumCollectionBarredLine" ADD CONSTRAINT "PremiumCollectionBarredLine_insuranceLineId_fkey" FOREIGN KEY ("insuranceLineId") REFERENCES "InsuranceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PremiumCollectionBarredLine" ADD CONSTRAINT "PremiumCollectionBarredLine_officeInsuranceLineId_fkey" FOREIGN KEY ("officeInsuranceLineId") REFERENCES "OfficeInsuranceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClaimMoney" ADD CONSTRAINT "ClaimMoney_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClaimMoney" ADD CONSTRAINT "ClaimMoney_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "Claim"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClaimMoney" ADD CONSTRAINT "ClaimMoney_receivedVoucherId_fkey" FOREIGN KEY ("receivedVoucherId") REFERENCES "Voucher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClaimMoney" ADD CONSTRAINT "ClaimMoney_handedOverVoucherId_fkey" FOREIGN KEY ("handedOverVoucherId") REFERENCES "Voucher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClaimMoney" ADD CONSTRAINT "ClaimMoney_proofDocumentId_fkey" FOREIGN KEY ("proofDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UncollectedDebtClosure" ADD CONSTRAINT "UncollectedDebtClosure_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UncollectedDebtClosure" ADD CONSTRAINT "UncollectedDebtClosure_instalmentId_fkey" FOREIGN KEY ("instalmentId") REFERENCES "InvoiceInstalment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey

-- AddForeignKey
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_voucherId_fkey" FOREIGN KEY ("voucherId") REFERENCES "Voucher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_trustAccountId_fkey" FOREIGN KEY ("trustAccountId") REFERENCES "TrustAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "Claim"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_voucherId_fkey" FOREIGN KEY ("voucherId") REFERENCES "Voucher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Remittance" ADD CONSTRAINT "Remittance_voucherId_fkey" FOREIGN KEY ("voucherId") REFERENCES "Voucher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A line of the bank's statement and the numbered papers it shows.
CREATE TABLE "TrustStatementMatch" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT (current_setting('app.current_org_id'::text, true)),
    "lineId" TEXT NOT NULL,
    "voucherId" TEXT NOT NULL,
    "matchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TrustStatementMatch_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TrustStatementMatch_voucherId_key" ON "TrustStatementMatch"("voucherId");
CREATE INDEX "TrustStatementMatch_organizationId_idx" ON "TrustStatementMatch"("organizationId");
CREATE INDEX "TrustStatementMatch_lineId_idx" ON "TrustStatementMatch"("lineId");
ALTER TABLE "TrustStatementMatch" ADD CONSTRAINT "TrustStatementMatch_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TrustStatementMatch" ADD CONSTRAINT "TrustStatementMatch_lineId_fkey" FOREIGN KEY ("lineId") REFERENCES "TrustStatementLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TrustStatementMatch" ADD CONSTRAINT "TrustStatementMatch_voucherId_fkey" FOREIGN KEY ("voucherId") REFERENCES "Voucher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ════════ (A) The three amounts of an instalment ═════════════════════════════════════════════════
-- What exists is shared out here once. The premium of each instalment stays as it was written; the
-- tax is shared by the instalment's part of the invoice with the last one taking what is left, and
-- the fees are what remains of the instalment. An invoice with no fees gives all the rest to tax.
DO $$
DECLARE shared INT; wrong INT;
BEGIN
  ALTER TABLE "InvoiceInstalment" DISABLE TRIGGER USER;
  WITH placed AS (
    SELECT n."id", n."amount", n."premiumAmount", i."taxAmount" AS tax, i."feesAmount" AS fees, i."totalAmount" AS total,
           row_number() OVER (PARTITION BY n."invoiceId" ORDER BY n."sequence" DESC) AS from_last,
           n."invoiceId", n."sequence"
      FROM "InvoiceInstalment" n JOIN "Invoice" i ON i."id" = n."invoiceId"
  ), first_cut AS (
    SELECT *, CASE WHEN fees = 0 THEN "amount" - "premiumAmount"
                   WHEN total = 0 THEN 0
                   ELSE round(tax * "amount" / total, 3) END AS tax_part
      FROM placed
  ), settled AS (
    SELECT *, CASE WHEN fees = 0 OR from_last > 1 THEN tax_part
                   ELSE tax - COALESCE(sum(tax_part) FILTER (WHERE from_last > 1) OVER (PARTITION BY "invoiceId"), 0) END AS tax_final
      FROM first_cut
  )
  UPDATE "InvoiceInstalment" n
     SET "taxAmount" = s.tax_final, "feesAmount" = s."amount" - s."premiumAmount" - s.tax_final
    FROM settled s WHERE s."id" = n."id";
  GET DIAGNOSTICS shared = ROW_COUNT;

  SELECT count(*) INTO wrong FROM "InvoiceInstalment" WHERE "taxAmount" < 0 OR "feesAmount" < 0;
  IF wrong > 0 THEN
    RAISE EXCEPTION 'module 8: % instalments would carry a tax or a fee below zero', wrong;
  END IF;
  SELECT count(*) INTO wrong FROM "Invoice" i
   WHERE i."taxAmount" <> (SELECT COALESCE(sum(n."taxAmount"), 0) FROM "InvoiceInstalment" n WHERE n."invoiceId" = i."id")
      OR i."feesAmount" <> (SELECT COALESCE(sum(n."feesAmount"), 0) FROM "InvoiceInstalment" n WHERE n."invoiceId" = i."id");
  IF wrong > 0 THEN
    RAISE EXCEPTION 'module 8: the tax and the fees of % invoices do not come to their instalments', wrong;
  END IF;
  ALTER TABLE "InvoiceInstalment" ENABLE TRIGGER USER;
  RAISE NOTICE 'module 8: the tax and the fees of % instalments shared out', shared;
END $$;

ALTER TABLE "InvoiceInstalment" DROP CONSTRAINT "InvoiceInstalment_figures";
ALTER TABLE "InvoiceInstalment" ADD CONSTRAINT "InvoiceInstalment_figures"
  CHECK ("sequence" >= 1 AND "amount" >= 0 AND "premiumAmount" >= 0 AND "taxAmount" >= 0 AND "feesAmount" >= 0
     AND "amount" = "premiumAmount" + "taxAmount" + "feesAmount");
-- Never more of a part than the part.
ALTER TABLE "InvoiceInstalment" ADD CONSTRAINT "InvoiceInstalment_remitted_within_its_parts"
  CHECK ("remittedPremium" >= 0 AND "remittedPremium" <= "premiumAmount"
     AND "remittedTax" >= 0 AND "remittedTax" <= "taxAmount"
     AND "remittedFees" >= 0 AND "remittedFees" <= "feesAmount");

-- The instalments of an invoice come to it in each of its amounts, to the fils.
CREATE OR REPLACE FUNCTION instalments_add_up() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE "forInvoice" TEXT; r RECORD;
BEGIN
  IF TG_TABLE_NAME = 'Invoice' THEN "forInvoice" := NEW."id";
  ELSIF TG_OP = 'DELETE' THEN "forInvoice" := OLD."invoiceId";
  ELSE "forInvoice" := NEW."invoiceId"; END IF;
  SELECT i."totalAmount", i."premiumAmount", i."taxAmount", i."feesAmount",
         COALESCE(sum(n."amount"), 0) AS amounts, COALESCE(sum(n."premiumAmount"), 0) AS premiums,
         COALESCE(sum(n."taxAmount"), 0) AS taxes, COALESCE(sum(n."feesAmount"), 0) AS fees, count(n."id") AS n
    INTO r
    FROM "Invoice" i LEFT JOIN "InvoiceInstalment" n ON n."invoiceId" = i."id"
   WHERE i."id" = "forInvoice" GROUP BY i."id";
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF r.n = 0 OR r.amounts <> r."totalAmount" OR r.premiums <> r."premiumAmount"
     OR r.taxes <> r."taxAmount" OR r.fees <> r."feesAmount" THEN
    RAISE EXCEPTION 'the instalments of invoice % come to % (premium %, tax %, fees %), and the invoice is % (premium %, tax %, fees %)',
      "forInvoice", r.amounts, r.premiums, r.taxes, r.fees, r."totalAmount", r."premiumAmount", r."taxAmount", r."feesAmount"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER "Invoice_has_instalments_that_add_up" ON "Invoice";
CREATE CONSTRAINT TRIGGER "Invoice_has_instalments_that_add_up"
  AFTER INSERT OR UPDATE OF "totalAmount", "premiumAmount", "taxAmount", "feesAmount" ON "Invoice"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION instalments_add_up();

-- The rule of an invoice is written once.
CREATE FUNCTION invoice_keeps_its_insurer_rule() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'an invoice keeps the rule it was raised under (invoice %)', OLD."id" USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "Invoice_keeps_its_insurer_rule" BEFORE UPDATE ON "Invoice"
  FOR EACH ROW WHEN (OLD."insurerShareRule" IS DISTINCT FROM NEW."insurerShareRule")
  EXECUTE FUNCTION invoice_keeps_its_insurer_rule();

-- ── What was sent already, by part ────────────────────────────────────────────────────────────
-- An old remittance was the premium (or less of it, where it was raised net): premium first, and
-- whatever was above the premium is tax, then fees. Where tax or fees are left, the instalment is
-- open for them again: nothing moves by itself, the employee remits what is left by the ordinary act.
DO $$
DECLARE lines INT; reopened INT; invoices INT;
BEGIN
  UPDATE "Remittance" y
     SET "premiumPart" = LEAST(y."amount", n."premiumAmount"),
         "taxPart" = LEAST(GREATEST(y."amount" - n."premiumAmount", 0), n."taxAmount"),
         "feesPart" = LEAST(GREATEST(y."amount" - n."premiumAmount" - n."taxAmount", 0), n."feesAmount")
    FROM "InvoiceInstalment" n WHERE n."id" = y."instalmentId";
  GET DIAGNOSTICS lines = ROW_COUNT;
  IF EXISTS (SELECT 1 FROM "Remittance" WHERE "amount" <> "premiumPart" + "taxPart" + "feesPart") THEN
    RAISE EXCEPTION 'module 8: a remittance is larger than the whole of its instalment';
  END IF;

  ALTER TABLE "InvoiceInstalment" DISABLE TRIGGER USER;
  UPDATE "InvoiceInstalment" n
     SET "remittedPremium" = y."premiumPart", "remittedTax" = y."taxPart", "remittedFees" = y."feesPart"
    FROM "Remittance" y WHERE y."instalmentId" = n."id";
  UPDATE "InvoiceInstalment" n SET "remittedAt" = NULL
   WHERE n."remittedAt" IS NOT NULL
     AND (n."remittedPremium" < n."premiumAmount" OR n."remittedTax" < n."taxAmount" OR n."remittedFees" < n."feesAmount");
  GET DIAGNOSTICS reopened = ROW_COUNT;
  ALTER TABLE "InvoiceInstalment" ENABLE TRIGGER USER;

  UPDATE "Invoice" i SET "status" = 'RECONCILED'
   WHERE i."status" = 'REMITTED'
     AND EXISTS (SELECT 1 FROM "InvoiceInstalment" n WHERE n."invoiceId" = i."id" AND n."remittedAt" IS NULL);
  GET DIAGNOSTICS invoices = ROW_COUNT;
  RAISE NOTICE 'module 8: % remittances read by part; % instalments on % invoices are open again for what is left to the insurer', lines, reopened, invoices;
END $$;

ALTER TABLE "Remittance" ADD CONSTRAINT "Remittance_is_its_three_parts"
  CHECK ("amount" > 0 AND "premiumPart" >= 0 AND "taxPart" >= 0 AND "feesPart" >= 0
     AND "amount" = "premiumPart" + "taxPart" + "feesPart");

-- A remittance follows a receipt of its own instalment, where it follows one.
CREATE OR REPLACE FUNCTION money_is_on_its_own_instalment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE right_one BOOLEAN;
BEGIN
  IF TG_TABLE_NAME = 'Receipt' THEN
    SELECT EXISTS (SELECT 1 FROM "InvoiceInstalment" n WHERE n."id" = NEW."instalmentId" AND n."invoiceId" = NEW."invoiceId") INTO right_one;
  ELSIF NEW."receiptId" IS NULL THEN
    right_one := true;
  ELSE
    SELECT EXISTS (SELECT 1 FROM "Receipt" x WHERE x."id" = NEW."receiptId" AND x."instalmentId" = NEW."instalmentId") INTO right_one;
  END IF;
  IF NOT right_one THEN
    RAISE EXCEPTION 'a % is on an instalment of its own invoice', lower(TG_TABLE_NAME) USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

-- What an instalment says has gone is what its remittances carry, part by part. Checked when the
-- transaction ends, because the two are written one after the other.
CREATE FUNCTION remitted_parts_add_up() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE "forInstalment" TEXT; r RECORD;
BEGIN
  IF TG_TABLE_NAME = 'InvoiceInstalment' THEN "forInstalment" := NEW."id";
  ELSIF TG_OP = 'DELETE' THEN "forInstalment" := OLD."instalmentId";
  ELSE "forInstalment" := NEW."instalmentId"; END IF;
  SELECT n."remittedPremium", n."remittedTax", n."remittedFees",
         COALESCE(sum(y."premiumPart"), 0) AS p, COALESCE(sum(y."taxPart"), 0) AS t, COALESCE(sum(y."feesPart"), 0) AS f
    INTO r
    FROM "InvoiceInstalment" n LEFT JOIN "Remittance" y ON y."instalmentId" = n."id"
   WHERE n."id" = "forInstalment" GROUP BY n."id";
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF r.p <> r."remittedPremium" OR r.t <> r."remittedTax" OR r.f <> r."remittedFees" THEN
    RAISE EXCEPTION 'instalment % says % / % / % has gone to the insurer and its remittances carry % / % / %',
      "forInstalment", r."remittedPremium", r."remittedTax", r."remittedFees", r.p, r.t, r.f
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER "Remittance_parts_add_up" AFTER INSERT OR UPDATE OR DELETE ON "Remittance"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION remitted_parts_add_up();
CREATE CONSTRAINT TRIGGER "InvoiceInstalment_remitted_parts_add_up"
  AFTER UPDATE OF "remittedPremium", "remittedTax", "remittedFees" ON "InvoiceInstalment"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION remitted_parts_add_up();

-- ════════ (B) Numbered papers ════════════════════════════════════════════════════════════════════
ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_figures"
  CHECK ("totalAmount" > 0 AND "number" >= 1
     AND ("otherPurposeReason" IS NULL OR length(btrim("otherPurposeReason")) >= 10)
     AND ("reference" IS NULL OR length(btrim("reference")) > 0));

-- ISSUED BY THE DATABASE, INSIDE THE TRANSACTION THAT WRITES THE PAPER, like an invoice's number. The
-- counter row is locked by the upsert until the transaction ends: two at once take turns, and one
-- that rolls back gives its number back. Whatever the caller sent for the year and the number is
-- ignored. A day still to come is refused here too, on the office's own day.
CREATE FUNCTION voucher_takes_its_number() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE today DATE := ((NEW."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Amman')::date;
BEGIN
  IF NEW."occurredOn" > today THEN
    RAISE EXCEPTION 'a receipt or payment paper is never dated on a day still to come (%)', NEW."occurredOn"
      USING ERRCODE = 'check_violation';
  END IF;
  NEW."year" := extract(year FROM today)::int;
  INSERT INTO "VoucherCounter" ("id", "organizationId", "book", "series", "year", "lastNumber")
    VALUES (gen_random_uuid()::text, NEW."organizationId", NEW."book", NEW."series", NEW."year", 1)
    ON CONFLICT ("organizationId", "book", "series", "year")
    DO UPDATE SET "lastNumber" = "VoucherCounter"."lastNumber" + 1
    RETURNING "lastNumber" INTO NEW."number";
  RETURN NEW;
END $$;

-- A paper for each movement that exists, numbered by the day it was written down.
DO $$
DECLARE papers INT; loose INT;
BEGIN
  ALTER TABLE "MoneyMovement" DISABLE TRIGGER "MoneyMovement_is_kept";
  UPDATE "MoneyMovement" SET "heldFor" = 'CUSTOMER'
   WHERE "fromSide" = 'TRUST_ACCOUNT' OR "toSide" = 'TRUST_ACCOUNT';

  WITH placed AS (
    SELECT m."id" AS movement, gen_random_uuid()::text AS paper, m."organizationId",
           (CASE WHEN m."toSide" = 'TRUST_ACCOUNT' THEN 'RECEIPT' ELSE 'PAYMENT' END)::"VoucherBook" AS book,
           (CASE m."kind"::text WHEN 'RECEIPT' THEN 'PREMIUM_RECEIPT' WHEN 'REMITTANCE' THEN 'INSURER_TRANSFER' ELSE 'REFUND_PAYOUT' END)::"VoucherPurpose" AS purpose,
           invoice_series_of(m."policyId") AS series,
           extract(year FROM (m."recordedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Amman')::int AS yr,
           ((m."occurredAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Amman')::date AS on_day,
           ((m."recordedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Amman')::date AS written_day,
           COALESCE(m."amountInJod", m."amount") AS total, m."customerId", m."insurerId", m."recordedByUserId", m."recordedAt",
           x."method", x."reference"
      FROM "MoneyMovement" m LEFT JOIN "Receipt" x ON x."id" = m."receiptId"
  ), numbered AS (
    SELECT *, row_number() OVER (PARTITION BY "organizationId", book, series, yr ORDER BY "recordedAt", movement) AS n FROM placed
  ), written AS (
    INSERT INTO "Voucher" ("id", "organizationId", "book", "purpose", "series", "year", "number", "occurredOn", "means", "reference",
        "totalAmount", "customerId", "insurerId", "writtenForOldMovement", "recordedByUserId", "createdAt")
    SELECT paper, "organizationId", book, purpose, series, yr, n, LEAST(on_day, written_day), "method", "reference",
           total, "customerId", "insurerId", true, "recordedByUserId", "recordedAt"
      FROM numbered
    RETURNING "id"
  )
  UPDATE "MoneyMovement" m SET "voucherId" = p.paper FROM numbered p WHERE p.movement = m."id";
  GET DIAGNOSTICS papers = ROW_COUNT;
  ALTER TABLE "MoneyMovement" ENABLE TRIGGER "MoneyMovement_is_kept";

  UPDATE "Receipt" x SET "voucherId" = m."voucherId" FROM "MoneyMovement" m WHERE m."receiptId" = x."id";
  UPDATE "Remittance" y SET "voucherId" = m."voucherId" FROM "MoneyMovement" m WHERE m."remittanceId" = y."id";

  INSERT INTO "VoucherCounter" ("id", "organizationId", "book", "series", "year", "lastNumber")
    SELECT gen_random_uuid()::text, "organizationId", "book", "series", "year", max("number")
      FROM "Voucher" GROUP BY 2, 3, 4, 5;

  SELECT count(*) INTO loose FROM "MoneyMovement" WHERE "voucherId" IS NULL;
  IF loose > 0 THEN
    RAISE EXCEPTION 'module 8: % movements were left without a numbered paper', loose;
  END IF;
  RAISE NOTICE 'module 8: % movements given a numbered paper each', papers;
END $$;

-- One transfer to an insurer has one reference: sent twice, it is the same transfer.
CREATE UNIQUE INDEX "Voucher_one_transfer_per_insurer_reference" ON "Voucher"("organizationId", "insurerId", "reference")
  WHERE "purpose" = 'INSURER_TRANSFER' AND NOT "writtenForOldMovement" AND "reference" IS NOT NULL;

CREATE TRIGGER "Voucher_takes_its_number" BEFORE INSERT ON "Voucher"
  FOR EACH ROW EXECUTE FUNCTION voucher_takes_its_number();

-- A paper is never changed or deleted, and its counter only goes up.
CREATE FUNCTION voucher_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Module 11 (owner decision 240/4): the one erasure, and nothing else, may pass.
  IF TG_OP = 'UPDATE' THEN
    IF "erasure_permits"(TG_TABLE_NAME, to_jsonb(OLD), to_jsonb(NEW)) THEN RETURN NEW; END IF;
  END IF;
  RAISE EXCEPTION 'a numbered receipt or payment paper is never changed or deleted; another one corrects it'
    USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "Voucher_is_kept" BEFORE UPDATE OR DELETE ON "Voucher"
  FOR EACH ROW EXECUTE FUNCTION voucher_is_kept();
CREATE FUNCTION voucher_counter_only_rises() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'the counter of an office''s receipt and payment papers only goes up' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "VoucherCounter_only_rises" BEFORE UPDATE ON "VoucherCounter"
  FOR EACH ROW WHEN (NEW."lastNumber" <> OLD."lastNumber" + 1)
  EXECUTE FUNCTION voucher_counter_only_rises();
CREATE TRIGGER "VoucherCounter_is_kept" BEFORE DELETE ON "VoucherCounter"
  FOR EACH ROW EXECUTE FUNCTION voucher_counter_only_rises();

-- ════════ (C) The trust account and whose money stands in it ═════════════════════════════════════
ALTER TABLE "MoneyMovement" DROP CONSTRAINT "MoneyMovement_sides_of_its_kind";
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_sides_of_its_kind"
  CHECK (("kind" = 'RECEIPT' AND "fromSide" = 'CUSTOMER' AND "toSide" IN ('TRUST_ACCOUNT', 'OFFICE'))
      OR ("kind" = 'REMITTANCE' AND "fromSide" IN ('TRUST_ACCOUNT', 'OFFICE') AND "toSide" = 'INSURER')
      OR ("kind" = 'REFUND' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'CUSTOMER')
      OR ("kind" = 'REFUND_FROM_INSURER' AND "fromSide" = 'INSURER' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'CLAIM_MONEY_IN' AND "fromSide" = 'INSURER' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'CLAIM_MONEY_OUT' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'CUSTOMER')
      OR ("kind" = 'INSURER_SURPLUS_IN' AND "fromSide" = 'INSURER' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'INSURER_SURPLUS_OUT' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'INSURER')
      OR ("kind" = 'OTHER_PURPOSE_IN' AND "fromSide" = 'OFFICE' AND "toSide" = 'TRUST_ACCOUNT')
      OR ("kind" = 'OTHER_PURPOSE_OUT' AND "fromSide" = 'TRUST_ACCOUNT' AND "toSide" = 'OFFICE'));
-- Every movement that touches the trust account says whose money it is, and no other does. That is
-- what makes the accounts inside the ledger come to the balance of the trust account.
ALTER TABLE "MoneyMovement" ADD CONSTRAINT "MoneyMovement_says_whose_money"
  CHECK ((("fromSide" = 'TRUST_ACCOUNT' OR "toSide" = 'TRUST_ACCOUNT') = ("heldFor" IS NOT NULL))
     AND ("heldFor" IS DISTINCT FROM 'INSURER' OR ("insurerId" IS NOT NULL AND "kind" IN ('INSURER_SURPLUS_IN', 'INSURER_SURPLUS_OUT')))
     AND (("heldFor" IS NOT DISTINCT FROM 'OFFICE') = ("kind" IN ('OTHER_PURPOSE_IN', 'OTHER_PURPOSE_OUT')))
     AND ("kind" IN ('INSURER_SURPLUS_IN', 'INSURER_SURPLUS_OUT', 'OTHER_PURPOSE_IN', 'OTHER_PURPOSE_OUT') OR "customerId" IS NOT NULL)
     AND ("kind" NOT IN ('CLAIM_MONEY_IN', 'CLAIM_MONEY_OUT') OR "claimId" IS NOT NULL)
     AND "voucherId" IS NOT NULL);

ALTER TABLE "TrustAccount" ADD CONSTRAINT "TrustAccount_figures"
  CHECK (length(btrim("bankName")) > 0 AND length("ibanLast4") BETWEEN 1 AND 4
     AND ("closedOn" IS NULL OR "closedOn" >= "openedOn"));
-- One open account for general insurance and one for life; one that serves both stands for each.
CREATE UNIQUE INDEX "TrustAccount_one_open_for_general" ON "TrustAccount"("organizationId")
  WHERE "closedOn" IS NULL AND "serves" IN ('GENERAL', 'BOTH');
CREATE UNIQUE INDEX "TrustAccount_one_open_for_life" ON "TrustAccount"("organizationId")
  WHERE "closedOn" IS NULL AND "serves" IN ('LIFE', 'BOTH');

ALTER TABLE "TrustAccountStatement" ADD CONSTRAINT "TrustAccountStatement_period"
  CHECK ("periodTo" >= "periodFrom");
ALTER TABLE "TrustStatementLine" ADD CONSTRAINT "TrustStatementLine_figures"
  CHECK ("amount" <> 0 AND "lineNumber" >= 1);
-- A line of the bank's statement is what the bank wrote, and a match once made stays.
CREATE FUNCTION statement_line_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'a line of a bank statement, and what it was matched with, is never changed or deleted' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "TrustStatementLine_is_kept" BEFORE UPDATE OR DELETE ON "TrustStatementLine"
  FOR EACH ROW EXECUTE FUNCTION statement_line_is_kept();
CREATE TRIGGER "TrustStatementMatch_is_kept" BEFORE UPDATE OR DELETE ON "TrustStatementMatch"
  FOR EACH ROW EXECUTE FUNCTION statement_line_is_kept();
CREATE FUNCTION statement_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'an uploaded bank statement is never changed or deleted' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "TrustAccountStatement_is_kept" BEFORE UPDATE OR DELETE ON "TrustAccountStatement"
  FOR EACH ROW EXECUTE FUNCTION statement_is_kept();

-- ── Differences: nothing is written off in silence ────────────────────────────────────────────
ALTER TABLE "MoneyDifference" ADD CONSTRAINT "MoneyDifference_figures"
  CHECK ("difference" = "theirAmount" - "ourAmount" AND "difference" <> 0);
ALTER TABLE "MoneyDifference" ADD CONSTRAINT "MoneyDifference_closed_by_a_person_with_a_reason"
  CHECK (("closedAt" IS NULL AND "closedByUserId" IS NULL AND "closeReason" IS NULL)
      OR ("closedAt" IS NOT NULL AND "closedByUserId" IS NOT NULL AND "closeReason" IS NOT NULL
          AND length(btrim("closeReason")) >= 10));
CREATE FUNCTION money_difference_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Module 11 (owner decision 240/4): the one erasure, and nothing else, may pass.
  IF TG_OP = 'UPDATE' THEN
    IF "erasure_permits"(TG_TABLE_NAME, to_jsonb(OLD), to_jsonb(NEW)) THEN RETURN NEW; END IF;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD."closedAt" IS NULL AND NEW."closedAt" IS NOT NULL
     AND to_jsonb(NEW) - 'closedAt' - 'closedByUserId' - 'closeReason' = to_jsonb(OLD) - 'closedAt' - 'closedByUserId' - 'closeReason' THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'a difference keeps its figures and is closed once, by a person, with a reason' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "MoneyDifference_is_kept" BEFORE UPDATE OR DELETE ON "MoneyDifference"
  FOR EACH ROW EXECUTE FUNCTION money_difference_is_kept();

-- ════════ (D) Cheques ════════════════════════════════════════════════════════════════════════════
ALTER TABLE "Cheque" ADD CONSTRAINT "Cheque_figures"
  CHECK ("amount" > 0 AND length(btrim("chequeNumber")) > 0 AND length(btrim("bankName")) > 0 AND length(btrim("holderName")) > 0);
ALTER TABLE "Cheque" ADD CONSTRAINT "Cheque_states_of_its_direction"
  CHECK (("direction" = 'INCOMING' AND "status" IN ('RECEIVED', 'DEPOSITED', 'COLLECTED', 'RETURNED') AND "customerId" IS NOT NULL)
      OR ("direction" = 'OUTGOING' AND "status" IN ('WRITTEN', 'HANDED_OVER', 'CASHED', 'VOIDED')));
-- A cheque received is money only once it is collected, and then it has its numbered paper.
ALTER TABLE "Cheque" ADD CONSTRAINT "Cheque_incoming_is_money_when_collected"
  CHECK ("direction" <> 'INCOMING' OR (("status" = 'COLLECTED') = ("voucherId" IS NOT NULL)));
-- And one the office wrote is paid by the bank only for a payment on a numbered paper; a voided one paid nothing.
ALTER TABLE "Cheque" ADD CONSTRAINT "Cheque_outgoing_pays_on_a_paper"
  CHECK (("status" <> 'CASHED' OR "voucherId" IS NOT NULL) AND ("status" <> 'VOIDED' OR "voucherId" IS NULL));
CREATE FUNCTION cheque_event_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'a step of a cheque''s life is never changed or deleted' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "ChequeEvent_is_kept" BEFORE UPDATE OR DELETE ON "ChequeEvent"
  FOR EACH ROW EXECUTE FUNCTION cheque_event_is_kept();

-- ════════ The rest ═══════════════════════════════════════════════════════════════════════════════
ALTER TABLE "UnpaidPremiumCarriedByOffice" ADD CONSTRAINT "UnpaidPremiumCarriedByOffice_figures" CHECK ("amount" > 0);
ALTER TABLE "PremiumCollectionBarredKind" ADD CONSTRAINT "PremiumCollectionBarredKind_named" CHECK (length(btrim("nameAr")) > 0);
ALTER TABLE "PremiumCollectionBarredLine" ADD CONSTRAINT "PremiumCollectionBarredLine_names_one_line"
  CHECK (("insuranceLineId" IS NULL) <> ("officeInsuranceLineId" IS NULL));

ALTER TABLE "ClaimMoney" ADD CONSTRAINT "ClaimMoney_figures" CHECK ("amount" > 0);
ALTER TABLE "ClaimMoney" ADD CONSTRAINT "ClaimMoney_way"
  CHECK (CASE WHEN "throughOffice" THEN "paidDirectOn" IS NULL
              ELSE "receivedVoucherId" IS NULL AND "receivedOn" IS NULL AND "handOverDueOn" IS NULL
               AND "handedOverVoucherId" IS NULL AND "handedOverOn" IS NULL AND "proofDocumentId" IS NULL END);
-- Handed over only after it was received, and only with the customer's signed proof.
ALTER TABLE "ClaimMoney" ADD CONSTRAINT "ClaimMoney_steps"
  CHECK ((("receivedVoucherId" IS NULL) = ("receivedOn" IS NULL))
     AND (("handedOverVoucherId" IS NULL) = ("handedOverOn" IS NULL))
     AND ("handedOverOn" IS NULL OR ("receivedOn" IS NOT NULL AND "handedOverOn" >= "receivedOn" AND "proofDocumentId" IS NOT NULL)));

ALTER TABLE "UncollectedDebtClosure" ADD CONSTRAINT "UncollectedDebtClosure_figures"
  CHECK ("amount" > 0);
ALTER TABLE "UncollectedDebtClosure" ADD CONSTRAINT "UncollectedDebtClosure_reason_said"
  CHECK (length(btrim("reason")) >= 10);
ALTER TABLE "UncollectedDebtClosure" ADD CONSTRAINT "UncollectedDebtClosure_decided_whole"
  CHECK ((("decision" IS NULL) = ("decidedByUserId" IS NULL)) AND (("decision" IS NULL) = ("decidedAt" IS NULL))
     AND ("decision" IS DISTINCT FROM 'REFUSED' OR ("decisionReason" IS NOT NULL AND length(btrim("decisionReason")) >= 10)));
-- The twentieth maker/checker pair (whoever asks for a debt to be closed does not approve it), with the
-- column that says an office of combined duties wrote the act down, is added by the migration that
-- brings the act itself, its two codes and its row in the pairs' registry.
CREATE UNIQUE INDEX "UncollectedDebtClosure_one_waiting_per_instalment" ON "UncollectedDebtClosure"("instalmentId")
  WHERE "decision" IS NULL;
CREATE UNIQUE INDEX "UncollectedDebtClosure_one_approved_per_instalment" ON "UncollectedDebtClosure"("instalmentId")
  WHERE "decision" = 'APPROVED';

ALTER TABLE "Refund" ADD CONSTRAINT "Refund_credit_is_whole"
  CHECK ((("creditPremium" IS NULL) = ("creditTax" IS NULL)) AND (("creditPremium" IS NULL) = ("creditFees" IS NULL))
     AND ("creditPremium" IS NULL OR ("creditPremium" >= 0 AND "creditTax" >= 0 AND "creditFees" >= 0
          AND "creditPremium" + "creditTax" + "creditFees" = "amount")));
-- Kept as his balance only with his consent on a paper.
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_kept_with_consent"
  CHECK ((("keptAsBalanceAt" IS NULL) = ("keptConsentDocumentId" IS NULL)) AND (("keptAsBalanceAt" IS NULL) = ("keptByUserId" IS NULL)));

-- ── The eleven kinds of art. 16/ي/٨, in the instrument's own words, for every brokerage office ──
DO $$
DECLARE kinds INT; lines INT;
BEGIN
  INSERT INTO "PremiumCollectionBarredKind" ("id", "organizationId", "letter", "nameAr")
    SELECT gen_random_uuid()::text, o."id", k.letter, k.name
      FROM "Organization" o
      CROSS JOIN (VALUES
        ('أ', 'تأمين قاطرات وحافلات السكك الحديدية'),
        ('ب', 'تأمين الطائرات'),
        ('ج', 'تأمين السفن'),
        ('د', 'تأمين مسؤولية الطائرات'),
        ('هـ', 'تأمين مسؤولية السفن'),
        ('و', 'تأمين دفعات الحياة'),
        ('ز', 'التأمينات المرتبطة استثمارياً'),
        ('ح', 'التأمين الصحي الدائم'),
        ('ط', 'إدارة صناديق التقاعد الجماعية'),
        ('ي', 'التأمين الطبي الجماعي'),
        ('ك', 'التأمين على اعمال البترول والغاز ومشتقاتها والصناعات المتعلقة بها.')
      ) AS k(letter, name)
     WHERE o."type" = 'BROKERAGE_OFFICE';
  GET DIAGNOSTICS kinds = ROW_COUNT;
  -- The lines of the shared catalogue whose name is one of the kinds. The rest are for the office to tie.
  INSERT INTO "PremiumCollectionBarredLine" ("id", "organizationId", "kindId", "insuranceLineId")
    SELECT gen_random_uuid()::text, k."organizationId", k."id", l."id"
      FROM "PremiumCollectionBarredKind" k
      JOIN (VALUES ('ب', 'AVIATION'), ('د', 'AVIATION'), ('ج', 'MARINE_HULL'), ('هـ', 'MARINE_HULL'),
                   ('و', 'LIFE_PENSION_ANNUITY'), ('ز', 'LIFE_SAVINGS_INVESTMENT')) AS t(letter, code) ON t.letter = k."letter"
      JOIN "InsuranceLine" l ON l."code" = t.code;
  GET DIAGNOSTICS lines = ROW_COUNT;
  RAISE NOTICE 'module 8: % barred kinds written for the brokerage offices, tied to % lines', kinds, lines;
END $$;

-- ════════ Tenant isolation ═══════════════════════════════════════════════════════════════════════
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['Voucher', 'VoucherCounter', 'TrustAccount', 'TrustAccountStatement', 'TrustStatementLine',
      'TrustStatementMatch', 'MoneyDifference', 'Cheque', 'ChequeEvent', 'PaymentMeansSwitchedOff', 'DirectPremiumPayment',
      'UnpaidPremiumCarriedByOffice', 'InsurerNonPaymentNotice', 'PremiumCollectionBarredKind',
      'PremiumCollectionBarredLine', 'ClaimMoney', 'UncollectedDebtClosure']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING ("organizationId" = current_setting(''app.current_org_id'', true)) WITH CHECK ("organizationId" = current_setting(''app.current_org_id'', true))',
                   t || '_tenant_isolation', t);
  END LOOP;
END $$;

-- ════════ (F) What goes with the customer when he is erased (module 11, owner decision 239) ════════
-- The ONE function writes over what a person typed about him and the name on a cheque; the numbers of
-- the papers, the bank's name and every figure stay. A paper these rows name (a cheque's picture, a
-- consent, a signed proof) is uploaded with its customer on it, and goes by the step module 11 has.
INSERT INTO "erasure_private"."reach" ("step", "tbl", "fk", "parent") VALUES
  (160, 'InvoiceInstalment',      'invoiceId',    'Invoice'),
  (161, 'Voucher',                'customerId',   'Customer'),
  (162, 'Cheque',                 'customerId',   'Customer'),
  (163, 'MoneyDifference',        'voucherId',    'Voucher'),
  (164, 'UncollectedDebtClosure', 'instalmentId', 'InvoiceInstalment');
INSERT INTO "erasure_private"."identity_column" ("tbl", "col", "mode") VALUES
  ('Voucher', 'meansParty', 'NULL'), ('Voucher', 'otherPurposeReason', 'TEXT'),
  ('Cheque', 'holderName', 'NAME'), ('Cheque', 'returnReason', 'TEXT'),
  ('MoneyDifference', 'closeReason', 'TEXT'),
  ('UncollectedDebtClosure', 'reason', 'TEXT'), ('UncollectedDebtClosure', 'decisionReason', 'TEXT');
