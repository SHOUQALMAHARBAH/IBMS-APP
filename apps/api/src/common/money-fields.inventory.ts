/**
 * The explicit classification of every `Decimal` field in
 * packages/db/prisma/schema.prisma (Part 3.6 Controls; ibms-brain/meta/lex/
 * money-decimal-jod.md — "Applied to every Decimal field in the schema...
 * no exceptions"). `money-fields.inventory.spec.ts` parses the schema and
 * fails if a `Decimal` field exists there that isn't listed in exactly one
 * of the two arrays below — so a newly added field can't silently skip
 * classification, in either direction:
 *
 * - Add a `Decimal(18, 3)` field (a real JOD amount) to `MONEY_DECIMAL_FIELDS`.
 *   Every add/subtract/percentage-application touching it must go through
 *   `money.util.ts` — never a raw `Prisma.Decimal` op, never a `number`.
 * - Add any other-scale `Decimal` field (a rate, score, or ratio — never
 *   itself a stored JOD amount) to `NON_MONEY_DECIMAL_FIELDS` with a comment
 *   saying what scale and why. These still must never touch a JS float when
 *   used in a calculation (e.g. a commission rate multiplied into a
 *   premium), but they don't get quantized to fils by `money.util.ts`
 *   because they aren't money themselves.
 */

/** `Model.field` — every `@db.Decimal(18, 3)` column: a JOD amount at fils precision. */
export const MONEY_DECIMAL_FIELDS: readonly string[] = [
  // Module 0 item (e) — the office's own paid-up capital, compared against art. 4/a's branch-count
  // bands. The first money column that is about the BROKERAGE itself rather than a customer's
  // business, and a real JOD amount either way, so it is quantized to fils like the rest.
  'Organization.paidUpCapital',
  // Module 0-ب item (d). A real JOD amount, so every arithmetic touching it goes through
  // `money.util.ts`. COLLECTED AND NEVER REQUIRED — the bank guarantee has no basis in
  // Instructions No. 9 of 2026, which is recorded on the column itself.
  'Organization.bankGuaranteeAmount',
  // Module 6 part 0 item (f) — the office's own split of its paid-up capital by type.
  'OrganizationCapitalSplit.generalAmount',
  'OrganizationCapitalSplit.lifeAmount',
  // Module 3 (owner decision 213/1) — a company customer's own capital, a JOD amount.
  'Customer.capitalAmount',
  'Prospect.expectedPremium',
  'UpSellRecommendation.currentSumInsured',
  'UpSellRecommendation.currentAssetValue',
  'Asset.declaredValue',
  'Asset.annualGrossProfit',
  'InsuranceProgramLine.sumInsuredBasis',
  'Opportunity.targetPremiumThreshold',
  'Quotation.premium',
  // Art. 15/d/4, module 1 (2026-11-12). All four are JOD amounts and are MONEY, which is the
  // safe classification: the premium the employee DECLARED under the exemption, the ceiling
  // that was in force on the request's own date, and the same pair again on an alert raised
  // when a quotation came back above it. The ceiling appears twice ON PURPOSE -- copied onto
  // the exemption and onto the alert -- so each row reads correctly after the `LegalValue`
  // row moves, which is decision 129's criterion 4.
  'RfqArticle15DExemption.declaredAnnualPremiumJod',
  'RfqArticle15DExemption.ceilingValueJod',
  'Article15DPremiumAlert.quotedPremiumJod',
  'Article15DPremiumAlert.ceilingValueJod',
  'Quotation.deductible',
  // Module 19 part 1 (2026-12-24). A company's price as it prepares it (`CompanyQuotationDraft`),
  // as it approved it (`GateQuotation`), and as it lands in the office (`Quotation.fees`,
  // `.taxes`, `.totalPremium`). Every one is a JOD amount typed by the company and copied, never
  // computed here except the total, which is premium + fees + taxes in `Decimal`. ⛔ None of them
  // is read by the commission calculation.
  'Quotation.fees',
  'Quotation.taxes',
  'Quotation.totalPremium',
  'GateQuotation.premium',
  'GateQuotation.fees',
  'GateQuotation.taxes',
  'GateQuotation.total',
  'GateQuotation.deductible',
  'CompanyQuotationDraft.premium',
  'CompanyQuotationDraft.fees',
  'CompanyQuotationDraft.taxes',
  'CompanyQuotationDraft.total',
  'CompanyQuotationDraft.deductible',
  // Module 19 part 2 (2026-12-30) — what the company states when it issues, changes or renews, and what it
  // says it received. Copied, never computed here except each total, which is the three figures added in
  // `Decimal`. ⛔ None of them is read by the commission calculation.
  'GatePolicy.premium',
  'GatePolicy.taxes',
  'GatePolicy.fees',
  'GatePolicy.total',
  'GatePolicy.deductible',
  'GateChange.premium',
  'GateChange.taxes',
  'GateChange.fees',
  'GateChange.total',
  'GateCompanyNotice.premium',
  'GateCompanyNotice.taxes',
  'GateCompanyNotice.fees',
  'GateCompanyNotice.total',
  'GateRenewalNotice.premium',
  'GateRenewalNotice.taxes',
  'GateRenewalNotice.fees',
  'GateRenewalNotice.total',
  'GateRenewalNotice.deductible',
  'RenewalInsurerNotice.taxes',
  'RenewalInsurerNotice.fees',
  'CompanyReceipt.amount',
  // Module 17: a transfer as its insurer reads it, copied from the office's paper, and what arrived of it.
  'GateTransfer.premium',
  'GateTransfer.taxes',
  'GateTransfer.fees',
  'GateTransfer.total',
  'GateTransfer.currencyAmount',
  'GateTransferLine.premium',
  'GateTransferLine.taxes',
  'GateTransferLine.fees',
  'GateTransferLine.total',
  'GateTransferAnswer.arrivedAmount',
  'Quotation.liabilityLimit',
  'Policy.requestedPremium',
  'Policy.issuedPremium',
  'Endorsement.premiumAdjustment',
  'Cancellation.returnPremium',
  'Refund.amount',
  'CommissionReversal.amount',
  'Claim.estimatedLoss',
  'Settlement.estimatedLoss',
  'Settlement.approvedAmount',
  'Settlement.deductible',
  'Settlement.netSettlement',
  // MODULE 10 — the amount the insurance company approved, recorded as it arrived.
  'ClaimCompanyDecision.approvedAmount',
  // MODULE 18 item 4 — the premium and the deductible an insurer offers for the renewal, recorded as its notice arrived.
  'RenewalInsurerNotice.premium',
  'RenewalInsurerNotice.deductible',
  'ThirdPartyClaimant.recoveryAmount',
  'PremiumTransaction.amount',
  'Invoice.premiumAmount',
  'Invoice.taxAmount',
  'Invoice.feesAmount',
  'Invoice.commissionAmount',
  'Invoice.commissionBeforeGrossCorrection',
  'Invoice.totalBeforeGrossCorrection',
  'Invoice.totalAmount',
  'Receipt.amount',
  'Remittance.amount',
  // Module 7 — an instalment and the premium inside it; a movement as it moved and in dinars.
  'InvoiceInstalment.amount',
  'InvoiceInstalment.premiumAmount',
  'MoneyMovement.amount',
  'MoneyMovement.amountInJod',
  // Module 8 (owner decision 241/1) — the tax and the fees inside an instalment, what went to the
  // insurer of each of its three parts, and the three parts of one remittance.
  'InvoiceInstalment.taxAmount',
  'InvoiceInstalment.feesAmount',
  'InvoiceInstalment.remittedPremium',
  'InvoiceInstalment.remittedTax',
  'InvoiceInstalment.remittedFees',
  'Remittance.premiumPart',
  'Remittance.taxPart',
  'Remittance.feesPart',
  // Module 8 — a numbered paper's total, the trust account's statements and their lines, a
  // difference, a cheque, claim money, an unpaid premium the office carried, a debt closed
  // uncollected, and what the insurer's own credit says a refund returns of each part.
  'Voucher.totalAmount',
  // Owner decision 252/3: what a paper in another currency carries, in that currency. Money, beside its dinars.
  'Voucher.currencyAmount',
  'TrustAccountStatement.openingBalance',
  'TrustAccountStatement.closingBalance',
  'TrustStatementLine.amount',
  'MoneyDifference.theirAmount',
  'MoneyDifference.ourAmount',
  'MoneyDifference.difference',
  'Cheque.amount',
  'Cheque.currencyAmount',
  // Owner decision 252/8: a premium the office carried, and what it paid the insurer of it.
  'UnpaidPremiumCarriedByOffice.paidToInsurer',
  'CarriedPremiumPayment.amount',
  'UnpaidPremiumCarriedByOffice.amount',
  'ClaimMoney.amount',
  // ط٢٣٥: what came above the insurer's decision, and the two figures it stopped on.
  'BroughtInPolicy.premium',
  'ClaimMoneyAboveDecision.amount',
  'ClaimMoneyAboveDecision.decidedAmount',
  'ClaimMoneyAboveDecision.cameBefore',
  'DirectPremiumPayment.amount',
  'UncollectedDebtClosure.amount',
  'Refund.creditPremium',
  'Refund.creditTax',
  'Refund.creditFees',
  'CommissionLedgerEntry.amount',
  // Module 9 — the governed figure as it was computed, and the premium it was computed on.
  'CommissionLedgerEntry.calculatedAmount',
  'CommissionLedgerEntry.premiumAmount',
  'CommissionMovement.amount',
  'CommissionMovement.taxAmount',
  'CommissionSettlement.netAmount',
  'CommissionSettlement.taxAmount',
  'CommissionSettlement.setOffAmount',
  'CommissionSettlement.differenceClosed',
  'CommissionSettlementLine.setOffAmount',
  'CommissionReceipt.amount',
  'CommissionTaxDocument.netAmount',
  'CommissionTaxDocument.taxAmount',
  'CustomerFee.amount',
  // Module 13 part 2 — a commission received, and each broker's part of it.
  'PartnerShareMovement.commissionAmount',
  'PartnerShareMovement.partnerAmount',
  'PartnerShareMovement.officeAmount',
  'PartnerPayment.invoiceTaxAmount',
  'CommissionLedgerEntry.vatAmount',
  // Module 14 — what endorsements added to the policy's premium, and to its commission.
  'CommissionLedgerEntry.increasesAmount',
  'CommissionLedgerEntry.increasesTax',
  'CommissionLedgerEntry.increasesPremium',
  'CommissionLedgerEntry.increasesWhenApproved',
  // Module 14 — the ledger, and the capital the office says is required of it.
  'JournalRequestLine.debit',
  'JournalRequestLine.credit',
  'JournalLine.debit',
  'JournalLine.credit',
  'JournalLine.foreignAmount',
  'RequiredCapital.amount',
  'CommissionLedgerEntry.overrideAmount',
  'CommissionLedgerEntry.paidAmount',
  'CommissionLedgerEntry.reversedAmount',
  'ReconciliationException.insurerStatementAmount',
  'ReconciliationException.brokerRecordAmount',
  'ReconciliationException.varianceAmount',
  'ClientFundsLedgerEntry.amount',
  'LossRatio.periodClaims',
  'LossRatio.periodPremium',
  'ProfessionalIndemnityPolicy.coverageLimit',
  // Module 5 Part 2 — the same policy's deductible. An amount in JOD, so it is money by this
  // inventory's rule; it is entered and shown and takes part in no calculation.
  'ProfessionalIndemnityPolicy.deductible',
  'EmployeePerformanceRecord.premiumWritten',
  'EmployeePerformanceRecord.commissionEarned',
  /*
   * MODULE 1's LEGAL-VALUES TABLE (OWNER DECISION 123), and it is the one entry in this list that
   * is money SOMETIMES — so the classification deserves its reason rather than a line.
   *
   * `LegalValue.numericValue` is the single value column for every numeric KIND: `MONEY_JOD`
   * (art. 4/a's three capital amounts, art. 13/b/2's 50,000, art. 15/d/4's 2,000 ceiling) and also
   * `COUNT`, `CALENDAR_DAYS`, `YEARS` and `PERCENT`. One column rather than one per kind, because a
   * reader asking *which column holds this figure* must not have to know the kind first, and a
   * CHECK constraint ties the column to the kind.
   *
   * CLASSIFIED AS MONEY, deliberately and in the safe direction:
   *
   *   * `NON_MONEY_DECIMAL_FIELDS` would FAIL this file's own guard — that list may hold no
   *     `Decimal(18, 3)` field, precisely because (18, 3) IS the money shape, and this column is
   *     (18, 3) so that a JOD figure fits to the fils;
   *   * and a reader who treats every row as money handles the counts correctly too (a count read
   *     through `Decimal` is exact), whereas a reader who treats the money rows as plain numbers
   *     would introduce the float arithmetic `money-decimal-jod.md` exists to forbid.
   *
   * `legal-figures.config.ts` is where the non-money kinds come back out, through
   * `requireWholeNumber`, which REFUSES a fractional count rather than truncating it.
   */
  'LegalValue.numericValue',
];

/**
 * `Model.field` — every `Decimal` column that is NOT itself a stored JOD
 * amount: percentage rates and quality/performance scores
 * (`@db.Decimal(5, 2)`), and the one computed ratio field, `LossRatio.ratio`
 * (`@db.Decimal(7, 4)`, Claims ÷ Premium — a ratio, not an amount).
 */
export const NON_MONEY_DECIMAL_FIELDS: readonly string[] = [
  // Module 7 item 8 — dinars for one unit of the currency that was paid. Decimal(18, 6): a rate, not
  // an amount; what it produces is quantized to fils in `finance/instalments.ts`.
  'MoneyMovement.exchangeRate',
  'Voucher.exchangeRate',
  'Cheque.exchangeRate',
  'GateTransfer.exchangeRate',
  'JournalLine.exchangeRate',
  // Module 12 item 7 — a course's HOURS (art. 15/ل counts fifteen a year); two decimals so a
  // half-day course is recorded as it was given. Not an amount of money.
  'TrainingCourse.hours',
  // Module 12 item 10 — the office's own concentration PERCENTAGE, and the two percentages a
  // written reason was written against (the largest insurer's share and that threshold, as
  // they stood). Shares of premium, never an amount.
  'OfficeRegulatorySetting.insurerConcentrationSharePercent',
  // Owner decision 252/11 — the life part of an expense shared by the two types of insurance.
  'JournalRequest.lifePercent',
  'InsurerConcentrationReason.topSharePercentAtWriting',
  'InsurerConcentrationReason.thresholdPercentAtWriting',
  'UltimateBeneficialOwner.ownershipPercent',
  'Quotation.commissionRatePercent',
  'ComparisonMatrixRow.insurerQualityScore',
  'ComparisonMatrixRow.serviceScore',
  'ConflictOfInterestDisclosure.commissionDifferencePercent',
  'Recommendation.coiCommissionDiffPercent',
  // Module 13 item 8 — the split a co-brokerage agreement RECORDS. Two percentages, stored and
  // computed by nothing until commission sharing is built (part 2, after module 9).
  'CoBrokerageAgreement.ourSharePercent',
  'CoBrokerageAgreement.otherSharePercent',
  // Module 8 (decision 241/4) — a beneficiary's share of the benefit, in per cent to two decimals.
  // A share of whatever the insurer pays, and never a JOD amount.
  'PolicyParty.sharePercent',
  'PartnerShareMovement.sharePercent',
  'CommissionAgreement.ratePercent',
  'CommissionAgreement.vatRatePercent',
  'CommissionLedgerEntry.vatRatePercent',
  'CommissionLedgerEntry.ratePercent',
  'InsurerPerformanceScore.quoteResponseScore',
  'InsurerPerformanceScore.claimsServiceScore',
  'InsurerPerformanceScore.priceScore',
  'InsurerPerformanceScore.serviceQualityScore',
  'EmployeePerformanceRecord.renewalRatePercent',
  'EmployeePerformanceRecord.crossSellRatePercent',
  'LossRatio.ratio',
];
