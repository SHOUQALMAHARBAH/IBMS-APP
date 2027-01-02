import type { DataClassification } from '@ibms/db';

/**
 * EVERY FIELD OF THE SYSTEM THAT HOLDS SOMETHING A PERSON READS, AND ITS GRADE — owner decision 252/6 and 7.
 *
 * The grades follow the office's own standard (PRIV-STD-02, 6.1 and 6.2): the name, the number and the
 * papers of a person are confidential; health, a bank account and what a person answers freely about
 * himself stand above it; what the office works by is internal; what it publishes is public.
 *
 * A field is written here as its grade, or as its grade and its name where the general name would mislead
 * on this record. `system-field-grades.spec.ts` walks the schema and fails by name for a record or a field
 * that is neither here nor in `technical-fields.config.ts`.
 */
const P = 'PUBLIC';
const I = 'INTERNAL';
const C = 'CONFIDENTIAL';
const H = 'HIGHLY_CONFIDENTIAL';

export type FieldDefinition =
  DataClassification | readonly [DataClassification, string];

export interface RecordDefinition {
  /** Its Arabic name, where the audit trail has none or has the heading of a whole screen. */
  word?: string;
  /** Nobody is told that this record exists except who holds this code (art. 16/ج). */
  readBy?: string;
  fields: Readonly<Record<string, FieldDefinition>>;
}

export const SYSTEM_RECORDS: Readonly<Record<string, RecordDefinition>> = {
  Organization: {
    fields: {
      claimStaleDays: I,
      quotationValidityDays: I,
      legalName: [P, 'اسم المكتب القانوني'],
      legalNameAr: [P, 'اسم المكتب بالعربية'],
      type: [P, 'نوع الجهة'],
      paidUpCapital: I,
      brokerKind: P,
      brokerLicenseNumber: P,
      subdomain: I,
      status: [I, 'حالة المكتب'],
      tradeName: P,
      nationalEstablishmentNo: C,
      commercialRegistrationNo: P,
      commercialRegistrationDate: I,
      taxNumber: I,
      brokerageKind: P,
      address: [P, 'عنوان المكتب'],
      phone: C,
      email: C,
      website: P,
      generalManagerName: I,
      complianceOfficerName: I,
      complianceOfficerEmail: C,
      complianceOfficerPhone: C,
      dataProtectionOfficerName: I,
      dpoManagerCombinedNoticeShown: I,
      dpoManagerCombinedAcknowledgedPerson: I,
      dpoManagerCombinedReason: I,
      bankGuaranteeNo: I,
      bankGuaranteeAmount: I,
      bankGuaranteeExpiry: I,
      ibanEnc: H,
      shortName: P,
      insurerLicenseNumber: P,
      integrationMethod: I,
      quotationEmail: I,
      companyRestDays: I,
      claimsEmail: I,
      showCommissionOnCustomerPaper: I,
      coverNoteAlertHours: I,
      pricingApprovalMode: I,
      changeApprovalMode: I,
      leadStaleAfterDays: I,
      dutySegregationMode: I,
      watchlistMaxAgeDaysAutomatic: I,
      watchlistMaxAgeMonthsNational: I,
    },
  },
  EmployeeCbjApprovalBranch: {
    fields: {
      approvedOn: C,
      expiresOn: C,
    },
  },
  Department: {
    fields: {
      name: [I, 'اسم القسم'],
      nameAr: I,
    },
  },
  User: {
    word: 'مستخدم',
    fields: {
      fullName: C,
      registrationType: I,
      email: C,
      mustChangePassword: I,
      isActive: I,
      languagePreference: I,
      mfaEnabled: I,
      mfaMethod: I,
      lockedUntil: C,
      accessValidFrom: C,
      accessValidUntil: C,
    },
  },
  Role: {
    word: 'دور',
    fields: {
      name: [I, 'اسم الدور في النظام'],
      nameAr: I,
      nameEn: I,
      description: I,
      requiresMfaAlways: I,
      requiresHardwareToken: I,
      status: I,
      insuranceLineCategory: I,
    },
  },
  AccessRecertificationCycle: {
    fields: {
      cycleLabel: I,
      summary: I,
    },
  },
  CustomerIdentifierCorrection: {
    fields: {
      field: C,
      beforeValueEnc: C,
      afterValueEnc: C,
      reason: C,
      kycStatusBefore: C,
      clericalRetentionEvidence: C,
    },
  },
  AccessRecertificationItem: {
    fields: {
      decision: C,
    },
  },
  Branch: {
    fields: {
      name: [I, 'اسم الفرع'],
      nameAr: I,
      isInsideTheKingdom: I,
    },
  },
  Employee: {
    word: 'موظف',
    fields: {
      fullName: C,
      givenName: C,
      fatherName: C,
      grandfatherName: C,
      familyName: C,
      givenNameEn: C,
      fatherNameEn: C,
      grandfatherNameEn: C,
      familyNameEn: C,
      fullNameEn: C,
      nationalIdEnc: C,
      position: [C, 'المسمّى في الملف القديم'],
      hireDate: C,
      terminationDate: C,
      licensedRole: C,
      cbjApprovalStatus: I,
      cbjApprovalDate: C,
      regulatedCapacity: I,
      residesInJordan: C,
      worksFullTime: I,
      confidentialityAgreementSignedAt: C,
      backgroundCheckCompletedAt: C,
    },
  },
  Lead: {
    word: 'عميل محتمل',
    fields: {
      fullName: C,
      source: C,
      status: I,
      contactPhone: C,
      contactEmail: C,
      marketingConsentGranted: C,
      disqualificationReason: I,
    },
  },
  OwnerTransfer: {
    fields: {
      recordKind: I,
      reason: C,
      at: [C, 'وقت النقل'],
    },
  },
  LeadStageTransition: {
    word: 'انتقال عميل محتمل بين المراحل',
    fields: {
      fromStatus: I,
      toStatus: I,
      at: [I, 'وقت الانتقال'],
    },
  },
  Prospect: {
    word: 'عميل مرتقب',
    fields: {
      companyName: C,
      sector: C,
      activity: C,
      employeeCount: I,
      businessSize: C,
      location: C,
      locationArea: C,
      contactPerson: C,
      productsOfInterest: C,
      expectedPremium: C,
      status: I,
    },
  },
  Customer: {
    word: 'العميل',
    fields: {
      customerNumber: I,
      customerType: I,
      legalName: [C, 'اسم العميل'],
      givenName: C,
      fatherName: C,
      grandfatherName: C,
      familyName: C,
      registrationNumber: C,
      nationalIdEnc: C,
      nationalNumberSharedBefore: C,
      dateOfBirth: C,
      nationality: C,
      taxRegistrationNumber: C,
      registeredAddress: C,
      natureOfBusiness: C,
      placeOfBirth: C,
      passportNumberEnc: C,
      currentAddress: C,
      permanentAddress: C,
      relationshipPurpose: C,
      country: C,
      capitalAmount: C,
      registrationDate: C,
      establishmentNationalNumber: C,
      seniorManagementNames: C,
      noBeneficialOwnerReason: C,
      contactPhoneEnc: C,
      contactEmailEnc: C,
      languagePreference: I,
      preferredContactChannel: I,
      status: [I, 'حالة العميل'],
      source: [I, 'كيف عرفنا'],
      classification: I,
      blockedOn: C,
    },
  },
  UltimateBeneficialOwner: {
    fields: {
      fullName: C,
      givenName: C,
      fatherName: C,
      grandfatherName: C,
      familyName: C,
      nationalIdEnc: C,
      passportNumberEnc: C,
      address: C,
      dateOfBirth: C,
      nationality: C,
      ownershipPercent: C,
      isAuthorizedSignatory: C,
      isPep: H,
    },
  },
  CustomerOnboardingDraft: {
    fields: {
      customerType: I,
      payloadEnc: [H, 'محتوى المسوّدة'],
    },
  },
  InsuredPerson: {
    fields: {
      role: [C, 'صفته في التأمين'],
      fullName: C,
      nationalIdEnc: C,
      dateOfBirth: C,
      nationality: C,
      passportNumberEnc: C,
      classification: I,
    },
  },
  CustomerDisability: {
    fields: {
      payloadEnc: [H, 'نوع الإعاقة وتفاصيلها'],
    },
  },
  KYCRecord: {
    word: 'فحص اعرف عميلك',
    fields: {
      status: I,
      isEdd: C,
      rejectionReason: C,
      approvedAt: C,
      nextReviewDueAt: C,
    },
  },
  ScreeningResult: {
    fields: {
      screeningType: I,
      result: H,
      listSource: I,
      provider: [I, 'مزوّد الفحص'],
      attemptOutcome: I,
      recordedWithoutACheck: I,
      listAgeFindings: I,
      trigger: I,
    },
  },
  RiskRating: {
    fields: {
      level: C,
      reason: H,
    },
  },
  Interaction: {
    fields: {
      channel: I,
      summary: [C, 'ملخص التواصل'],
      occurredAt: C,
    },
  },
  CrossSellOpportunity: {
    word: 'فرصة بيع متبادل',
    fields: {
      gapLine: C,
      status: I,
      dismissReason: C,
    },
  },
  UpSellRecommendation: {
    word: 'فرصة بيع إضافي',
    fields: {
      currentSumInsured: C,
      currentAssetValue: C,
      status: I,
      dismissReason: C,
    },
  },
  RiskProfile: {
    fields: {
      siteLabel: [C, 'موقع الخطر'],
      priorClaimsHistorySummary: C,
    },
  },
  Asset: {
    fields: {
      assetType: C,
      description: [C, 'وصف الأصل'],
      declaredValue: C,
      annualGrossProfit: H,
      indemnityPeriodMonths: I,
      fleetVehicleCount: I,
    },
  },
  NeedsAssessment: {
    word: 'تقييم احتياج',
    fields: {
      questionnaireAnswers: H,
      recommendedCoverageLines: C,
      status: I,
    },
  },
  NeedsQuestionnaireVersion: {
    word: 'أسئلة تقييم الاحتياجات',
    fields: {
      customerKind: [I, 'لأي عميل'],
      number: I,
      questions: [I, 'الأسئلة'],
    },
  },
  InsuranceProgram: {
    word: 'برنامج تأمين',
    fields: {
      status: I,
    },
  },
  InsuranceProgramLine: {
    word: 'فرع في برنامج تأمين',
    fields: {
      insuranceLine: C,
      sumInsuredBasis: C,
    },
  },
  Opportunity: {
    word: 'فرصة',
    fields: {
      isRenewal: I,
      status: I,
      targetPremiumThreshold: C,
    },
  },
  RFQ: {
    fields: {
      requestNumber: I,
      insuranceLine: I,
      followUpThresholdDays: I,
    },
  },
  RFQInsurer: {
    word: 'شركة في طلب عروض',
    fields: {
      status: I,
      declineReasonCode: C,
      declineNote: C,
      followUpThresholdDays: I,
      sendChannel: I,
      formAnswers: H,
      respondedAt: C,
    },
  },
  Quotation: {
    fields: {
      versionNumber: I,
      isCurrentVersion: I,
      premium: C,
      currency: I,
      deductible: C,
      limits: C,
      biPeriodMonths: I,
      liabilityLimit: C,
      exclusions: C,
      conditions: C,
      commissionRatePercent: C,
      negotiationNotes: C,
      sumsInsured: C,
      namedPerils: C,
      extensions: C,
      validUntil: C,
      source: I,
      quotationNumber: C,
      fees: C,
      taxes: C,
      totalPremium: C,
      receivedAt: C,
    },
  },
  ComparisonMatrix: {
    fields: {
      missingInsurers: I,
    },
  },
  ComparisonMatrixRow: {
    word: 'سطر في جدول المقارنة',
    fields: {
      insurerQualityScore: I,
      serviceScore: I,
    },
  },
  Recommendation: {
    fields: {
      rationale: C,
      rationaleFactors: C,
      approvalRequired: I,
      conflictOfInterestFlagged: I,
      coiCommissionDiffPercent: C,
      discardedReason: C,
    },
  },
  ConflictOfInterestDisclosure: {
    fields: {
      commissionDifferencePercent: C,
      disclosureText: C,
    },
  },
  ConflictOfInterestRegisterEntry: {
    fields: {
      disclosure: C,
    },
  },
  ClientDecision: {
    fields: {
      decision: I,
      evidenceType: C,
      evidenceRef: C,
      notes: C,
    },
  },
  Policy: {
    word: 'الوثيقة',
    fields: {
      policyNumber: C,
      insuranceLine: C,
      status: I,
      inceptionDate: C,
      expiryDate: C,
      requestedPremium: C,
      issuedPremium: C,
      currency: I,
      source: I,
      discardedReason: C,
      issuedOn: C,
    },
  },
  PolicySchedule: {
    fields: {
      effectiveFrom: C,
      effectiveTo: C,
      limits: C,
      sumsInsured: C,
      namedPerils: C,
      extensions: C,
    },
  },
  CoverNote: {
    fields: {
      coverNoteNumber: C,
      expiresAt: C,
    },
  },
  PolicyChecking: {
    fields: {
      checklistResult: C,
      discrepancyFound: I,
      discrepancyDetail: C,
      discrepancyLoggedAsPiRiskEvent: I,
    },
  },
  DeliveryRecord: {
    fields: {
      method: C,
      recipient: C,
      deliveredAt: C,
    },
  },
  Endorsement: {
    word: 'ملحق',
    fields: {
      type: I,
      changeType: C,
      status: I,
      premiumAdjustment: C,
      effectiveFrom: C,
      targetCoverage: C,
      newBeneficiaries: H,
      discardedReason: C,
    },
  },
  Cancellation: {
    fields: {
      reason: C,
      basis: C,
      returnPremium: C,
    },
  },
  Refund: {
    fields: {
      amount: C,
      reason: C,
      approvalThresholdMatrixLevel: C,
      creditPremium: C,
      creditTax: C,
      creditFees: C,
    },
  },
  Voucher: {
    word: 'سند',
    fields: {
      book: I,
      purpose: I,
      series: I,
      year: I,
      number: I,
      occurredOn: I,
      means: I,
      reference: I,
      meansParty: C,
      nonBank: I,
      totalAmount: C,
      currency: [C, 'العملة'],
      currencyAmount: [C, 'المبلغ بعملته'],
      exchangeRate: [I, 'سعر الصرف'],
      rateDate: [I, 'يوم سعر الصرف'],
      rateSource: [I, 'مصدر سعر الصرف'],
      fromDinars: [I, 'خرج من الحساب بالدينار'],
      otherPurposeReason: C,
      writtenForOldMovement: I,
      cancelledOn: I,
    },
  },
  VoucherCancellation: {
    word: 'طلب إلغاء سند',
    fields: {
      reason: C,
      decision: I,
      decisionReason: C,
    },
  },
  TrustAccount: {
    word: 'حساب الأمانة',
    fields: {
      bankName: I,
      ibanEnc: [H, 'رقم حساب الأمانة (آيبان)'],
      ibanLast4: H,
      openedOn: I,
      serves: I,
      closedOn: I,
    },
  },
  TrustAccountStatement: {
    word: 'كشف بنك',
    fields: {
      periodFrom: I,
      periodTo: I,
      openingBalance: C,
      closingBalance: C,
    },
  },
  TrustStatementLine: {
    word: 'سطر في كشف بنك',
    fields: {
      bookedOn: C,
      amount: C,
      reference: C,
      description: [H, 'البيان في كشف البنك'],
    },
  },
  TrustStatementMatch: {
    word: 'مطابقة سطر بنك',
    fields: {
      isReturn: I,
    },
  },
  MoneyDifference: {
    word: 'فرق في المال',
    fields: {
      kind: I,
      theirAmount: I,
      ourAmount: I,
      difference: I,
      closeReason: C,
      theirWords: C,
    },
  },
  Cheque: {
    word: 'الشيك',
    fields: {
      direction: I,
      chequeNumber: C,
      bankName: C,
      amount: C,
      currency: [C, 'العملة'],
      currencyAmount: [C, 'المبلغ بعملته'],
      exchangeRate: [I, 'سعر الصرف'],
      rateDate: [I, 'يوم سعر الصرف'],
      rateSource: [I, 'مصدر سعر الصرف'],
      dueDate: C,
      holderName: C,
      status: I,
      returnReason: C,
    },
  },
  ChequeEvent: {
    word: 'حركة على شيك',
    fields: {
      toStatus: I,
      occurredOn: C,
    },
  },
  PaymentMeansSwitchedOff: {
    word: 'وسيلة دفع أوقفها المكتب',
    fields: {
      means: I,
      at: [I, 'وقت الإيقاف'],
    },
  },
  DirectPremiumPayment: {
    word: 'قسط دُفع للشركة مباشرة',
    fields: {
      amount: C,
      paidOn: C,
      reference: C,
    },
  },
  UnpaidPremiumCarriedByOffice: {
    word: 'قسط حمله المكتب',
    fields: {
      way: I,
      amount: C,
      paidToInsurer: [C, 'المدفوع لشركة التأمين'],
      occurredOn: C,
    },
  },
  CarriedPremiumPayment: {
    word: 'طلب دفع قسط حمله المكتب',
    fields: {
      amount: C,
      reason: C,
      decision: I,
      decisionReason: C,
    },
  },
  InsurerNonPaymentNotice: {
    word: 'إبلاغ الشركة بعدم الدفع',
    fields: {
      toldOn: I,
    },
  },
  PremiumCollectionBarredKind: {
    word: 'نوع لا يُقبض قسطه',
    fields: {
      letter: P,
      nameAr: P,
      inForce: P,
    },
  },
  ClaimMoney: {
    word: 'مال مطالبة',
    fields: {
      throughOffice: I,
      amount: C,
      paidDirectOn: C,
      receivedOn: C,
      handOverDueOn: C,
      handedOverOn: C,
      cancelledOn: C,
    },
  },
  UncollectedDebtClosure: {
    word: 'طلب إقفال دين لن يُحصَّل',
    fields: {
      amount: C,
      reason: C,
      decision: I,
      decisionReason: C,
    },
  },
  CommissionReversal: {
    fields: {
      amount: I,
    },
  },
  Claim: {
    word: 'المطالبة',
    fields: {
      claimNumber: C,
      status: I,
      lossDate: C,
      lossLocation: C,
      causeOfLoss: H,
      causeOfLossCode: C,
      estimatedLoss: C,
      isThirdPartyInvolved: I,
      isLargeClaim: I,
      insurerClaimReference: C,
      followUpAlertThresholdDays: I,
      classification: I,
      discardedReason: C,
      sentToCompanyOn: C,
      papersCompleteOn: C,
      responsePeriodSource: C,
      closedReason: C,
      closedWithoutTellingCustomer: I,
      lateSince: C,
    },
  },
  ClaimCompanyDecision: {
    fields: {
      decision: I,
      decidedOn: C,
      approvedAmount: C,
      moneyThroughOffice: I,
      companyReason: H,
      correctionReason: C,
    },
  },
  ClaimCustomerNotice: {
    fields: {
      channel: I,
      whatWasTold: C,
      toldAt: C,
    },
  },
  ClaimResponsibleChange: {
    word: 'تغيير مسؤول مطالبة',
    fields: {
      reason: C,
    },
  },
  ClaimReopening: {
    fields: {
      reason: C,
      closedReason: C,
      closedWithoutTellingCustomer: I,
      returnedToStatus: I,
    },
  },
  ClaimPapersEvent: {
    word: 'خطوة في أوراق مطالبة',
    fields: {
      kind: I,
      onDate: C,
      note: H,
    },
  },
  ClaimRequiredPaper: {
    fields: {
      lineFamily: I,
      title: I,
      isMedical: I,
    },
  },
  ClaimDocument: {
    fields: {
      docType: C,
    },
  },
  ClaimStatusHistory: {
    word: 'تاريخ حالة مطالبة',
    fields: {
      fromStatus: I,
      toStatus: I,
    },
  },
  Settlement: {
    fields: {
      estimatedLoss: C,
      approvedAmount: C,
      deductible: C,
      netSettlement: C,
      brokerProcessedPayment: I,
      clientPaymentConfirmedAt: C,
    },
  },
  ThirdPartyClaimant: {
    fields: {
      fullName: C,
      contactDetailsEnc: [C, 'معلومات التواصل مع المطالب'],
      subrogationRecoveryFlag: I,
      recoveryAmount: C,
    },
  },
  Adjuster: {
    fields: {
      name: [C, 'اسم المسوّي'],
      firm: C,
      licenceNumber: C,
      licenceExpiresOn: C,
      surveyCompletedAt: C,
      investigationCompletedAt: C,
      assignedAt: C,
    },
  },
  Invoice: {
    word: 'الفاتورة',
    fields: {
      invoiceType: C,
      premiumAmount: C,
      taxAmount: C,
      feesAmount: C,
      commissionAmount: C,
      totalAmount: [C, 'مبلغ الفاتورة'],
      currency: I,
      dueDate: C,
      status: [I, 'حالة الفاتورة'],
      totalBeforeGrossCorrection: C,
      commissionBeforeGrossCorrection: C,
      numberSeries: I,
      numberYear: I,
      numberInSeries: I,
      cancelReason: C,
      splitReason: C,
      insurerShareRule: C,
    },
  },
  InvoiceInstalment: {
    fields: {
      amount: C,
      premiumAmount: C,
      taxAmount: C,
      feesAmount: C,
      remittedPremium: C,
      remittedTax: C,
      remittedFees: C,
      dueDate: C,
      collectedAt: C,
      remittedAt: C,
    },
  },
  MoneyMovement: {
    fields: {
      kind: I,
      fromSide: I,
      toSide: I,
      amount: C,
      currency: I,
      amountInJod: C,
      exchangeRate: C,
      rateDate: C,
      rateSource: C,
      heldFor: I,
    },
  },
  Receipt: {
    fields: {
      amount: C,
      method: C,
      reference: C,
      receivedAt: C,
    },
  },
  Remittance: {
    fields: {
      amount: C,
      premiumPart: C,
      taxPart: C,
      feesPart: C,
      remittedAt: C,
    },
  },
  PaymentChannel: {
    fields: {
      status: I,
      ownerType: C,
      channelType: C,
      label: C,
      bankName: C,
      accountLast4: C,
      currency: I,
    },
  },
  CommissionAgreement: {
    fields: {
      insuranceLine: I,
      variant: I,
      ratePercent: I,
      vatRatePercent: I,
      effectiveFrom: I,
      effectiveTo: I,
    },
  },
  CommissionLedgerEntry: {
    fields: {
      amount: C,
      vatRatePercent: I,
      vatAmount: I,
      overrideAmount: I,
      status: I,
      isManualOverride: I,
      overrideReason: C,
      paidAmount: I,
      paymentReference: I,
      reversedAmount: I,
      reversalReason: C,
      calculatedAmount: C,
      ratePercent: I,
      premiumAmount: I,
      earning: I,
      settledBeforeLedger: I,
      increasesAmount: I,
      increasesTax: I,
      increasesPremium: I,
      increasesWhenApproved: I,
    },
  },
  CommissionMovement: {
    word: 'حركة عمولة',
    fields: {
      kind: I,
      series: I,
      year: I,
      number: I,
      amount: C,
      taxAmount: I,
      occurredOn: I,
    },
  },
  CommissionSettlement: {
    word: 'تسوية عمولة',
    fields: {
      series: I,
      year: I,
      number: I,
      cycle: I,
      periodFrom: I,
      periodTo: I,
      netAmount: C,
      taxAmount: I,
      setOffAmount: I,
      closeReason: I,
      differenceClosed: I,
      withdrawReason: I,
    },
  },
  CommissionSettlementLine: {
    word: 'سطر في تسوية عمولة',
    fields: {
      setOffAmount: I,
    },
  },
  CommissionReceipt: {
    word: 'عمولة قُبضت',
    fields: {
      amount: C,
      receivedOn: I,
      means: I,
      reference: I,
    },
  },
  CommissionTaxDocument: {
    word: 'فاتورة ضريبية للعمولة',
    fields: {
      kind: I,
      number: I,
      issuedOn: I,
      netAmount: I,
      taxAmount: I,
    },
  },
  CustomerFee: {
    word: 'أجر من العميل',
    fields: {
      amount: C,
      forWhat: C,
      agreedOn: C,
    },
  },
  ReconciliationException: {
    fields: {
      insurerStatementAmount: I,
      brokerRecordAmount: I,
      varianceAmount: I,
      status: I,
      resolutionNote: C,
    },
  },
  ServiceRequest: {
    fields: {
      requestType: C,
      detail: C,
      status: I,
      outcomeNote: C,
    },
  },
  Complaint: {
    word: 'شكوى',
    fields: {
      issue: C,
      category: [C, 'نوع الشكوى'],
      status: I,
      resolution: C,
      serialYear: I,
      serialNumber: I,
      channel: I,
      complainantName: C,
      complainantRelation: C,
      complainantContact: C,
      levelReached: I,
    },
  },
  ComplaintAction: {
    fields: {
      actionText: [C, 'الخطوة التي عُملت'],
    },
  },
  EscalationRecord: {
    fields: {
      escalatedTo: C,
      reason: C,
    },
  },
  CommunicationLog: {
    fields: {
      channel: I,
      languageUsed: I,
      direction: I,
      subject: [C, 'عنوان المراسلة'],
      body: [C, 'نص المراسلة'],
      respectedConsent: I,
      isMarketing: I,
    },
  },
  CustomerFeedback: {
    fields: {
      context: [C, 'مناسبة الرأي'],
      score: [I, 'العلامة التي أعطاها'],
      comments: C,
    },
  },
  RetentionCase: {
    fields: {
      reason: [C, 'سبب احتمال ترك العميل'],
      status: I,
    },
  },
  RenewalCase: {
    word: 'حالة تجديد',
    fields: {
      status: I,
      leadTimeDays: I,
      riskChangedSinceLastRenewal: I,
      insurerTermsWorsened: I,
      outcome: I,
      outcomeReason: I,
      outcomeNote: C,
      notRemarketedReason: C,
      renewalRequestedOn: C,
      requestReachedInsurerOn: C,
      insurerAnswer: I,
      insurerAnsweredOn: C,
      agreedOtherwise: I,
    },
  },
  RenewalWindowLine: {
    word: 'موعد بدء التجديد لفرع تأمين',
    fields: {
      daysBeforeEnd: I,
    },
  },
  RenewalInsurerNotice: {
    word: 'إشعار شركة التأمين بالتجديد',
    fields: {
      receivedOn: C,
      wishesToRenew: I,
      premium: C,
      deductible: C,
      sumsInsured: C,
      limits: C,
      namedPerils: C,
      extensions: C,
      exclusions: C,
      source: I,
      taxes: C,
      fees: C,
      conditions: C,
    },
  },
  RenewalStatement: {
    word: 'تصريح في التجديد',
    fields: {
      kind: I,
      act: I,
      reason: C,
      at: [C, 'وقت التصريح'],
    },
  },
  PolicyEndNotice: {
    word: 'إبلاغ العميل بانتهاء وثيقته',
    fields: {
      kind: I,
      toldOn: C,
      channel: I,
      messageText: C,
    },
  },
  LossRatio: {
    fields: {
      periodClaims: I,
      periodPremium: I,
      ratio: [I, 'نسبة الخسارة'],
    },
  },
  BrokerLicense: {
    fields: {
      licenseNumber: P,
      scopeOfAuthorization: P,
      renewalReferenceNumber: I,
      issuedAt: I,
      expiresAt: I,
    },
  },
  LicenseRenewalDeclaration: {
    fields: {
      declarationTextShown: I,
      permissionCode: I,
    },
  },
  ProfessionalIndemnityPolicy: {
    fields: {
      policyNumber: I,
      insurerName: I,
      coverageLimit: I,
      deductible: I,
      claimsHistorySummary: I,
      expiresAt: I,
    },
  },
  ProfessionalIndemnityRiskEvent: {
    fields: {
      description: C,
      mitigationAction: I,
    },
  },
  TransactionMonitoringAlert: {
    fields: {
      patternType: H,
      detailText: H,
      escalatedToSuspiciousActivity: H,
      status: H,
      classification: H,
    },
  },
  WatchlistEntry: {
    word: 'اسم في قائمة فحص',
    fields: {
      source: I,
      fullName: H,
      listProgram: I,
      remarks: H,
      classification: I,
    },
  },
  ScreeningMatch: {
    fields: {
      entrySource: I,
      entryFullName: H,
      entryListProgram: I,
      provider: [H, 'مزوّد الفحص'],
      listType: I,
      matchScore: H,
      reviewThreshold: I,
      matchedAttributes: H,
      pepPosition: H,
      subjectName: H,
      matchType: H,
      status: H,
      caseStatus: H,
      escalationReason: H,
      clearanceProposalReason: H,
      reviewReason: H,
    },
  },
  ScreeningCaseNote: {
    fields: {
      note: H,
    },
  },
  ComplianceCalendarItem: {
    fields: {
      obligationName: I,
      dueDate: I,
      evidenceOfSubmissionRef: I,
      submittedAt: I,
    },
  },
  RiskRegisterItem: {
    fields: {
      riskType: I,
      description: C,
      mitigationAction: I,
      status: I,
      acceptedUntil: I,
      acceptedReason: I,
    },
  },
  InternalAuditFinding: {
    fields: {
      auditPeriodLabel: I,
      auditPeriodStart: I,
      auditPeriodEnd: I,
      finding: C,
      remediationAction: I,
      status: I,
    },
  },
  InformationAsset: {
    fields: {
      name: [I, 'اسم مجموعة البيانات'],
      assetType: [I, 'نوع مجموعة البيانات'],
      classification: I,
      storageLocation: I,
      approximateSize: I,
      holdsPersonalData: I,
      lastReviewedOn: I,
    },
  },
  IncidentReport: {
    word: 'حادث بيانات',
    fields: {
      title: I,
      description: C,
      severity: I,
      status: I,
      touchesPersonalData: I,
      dataCategoriesAffected: C,
      subjectsAffectedEstimate: I,
      classification: I,
      notifiedRegulators: I,
      rootCauseAnalysis: C,
      seriousHarmLikely: I,
      seriousHarmReason: C,
      serialYear: I,
      serialNumber: I,
      classifiedInDoubt: I,
      reporterPhone: C,
      classificationReason: C,
      officerToldAt: I,
      technicalToldAt: I,
      eradicationNote: C,
      correctiveActions: C,
      occurredAt: I,
      discoveredAt: I,
      containedAt: I,
      notifiedAt: I,
    },
  },
  IncidentContainmentAction: {
    word: 'خطوة احتواء حادث',
    fields: {
      description: C,
    },
  },
  ConsentRecord: {
    fields: {
      purpose: C,
      isMarketing: I,
      granted: [C, 'وافق أو لم يوافق'],
      consentTextVersion: C,
      channel: I,
      statedPurpose: C,
      validUntil: C,
      withdrawalReason: C,
      withdrawalToldOn: C,
      withdrawalToldChannel: I,
      grantedAt: C,
    },
  },
  ConsentTextVersion: {
    fields: {
      versionNumber: P,
      purposeAr: P,
      purposeEn: P,
      dataCategoriesAr: P,
      dataCategoriesEn: P,
      sharingPartiesAr: P,
      sharingPartiesEn: P,
    },
  },
  DataSubjectRequest: {
    word: 'طلب صاحب بيانات',
    fields: {
      type: I,
      requestText: C,
      intakeChannel: I,
      status: I,
      extensionReason: C,
      retentionScheduleReference: C,
      partialFulfilmentJustification: C,
      copyHandedOverNote: C,
      rejectionReason: C,
      serialYear: I,
      serialNumber: I,
      requesterCapacity: C,
      requesterName: C,
      otherSubjectKind: C,
      otherSubjectName: C,
      verificationMeans: C,
      legalAdviceNote: C,
      extensionNoticeSentOn: C,
      extensionNoticeChannel: I,
      answeredOn: C,
      answeredChannel: I,
      receivedAt: C,
    },
  },
  RetentionArchiveRetrieval: {
    fields: {
      recordCategory: C,
      basis: I,
      note: C,
    },
  },
  RetentionExtension: {
    fields: {
      recordCategory: I,
      extendedUntil: I,
      basis: I,
      note: C,
      legislativeInstrument: I,
      legislativeArticle: I,
      consentDuration: I,
      consentPurpose: C,
    },
  },
  RetentionScheduleItem: {
    fields: {
      recordCategory: I,
      retentionPeriodMonths: I,
      legalBasis: I,
      noFloorNoticeShown: I,
      noFloorReason: I,
      noFloorAcknowledgedMonths: I,
    },
  },
  LegalHold: {
    fields: {
      scope: C,
      reason: C,
      nextReviewDueAt: C,
    },
  },
  DisposalBatch: {
    word: 'دفعة إتلاف',
    fields: {
      status: I,
      method: I,
    },
  },
  CrossBorderTransferRecord: {
    fields: {
      description: I,
      destinationCountry: I,
      legalBasis: I,
      legalBasisEvidenceRef: I,
      transferredAt: I,
    },
  },
  Vendor: {
    fields: {
      name: [I, 'اسم المورّد'],
      vendorType: I,
      riskTier: I,
      contractStartedOn: I,
      crossBorderTransfer: I,
      usesSubProcessors: I,
      disposalChecks: I,
      annualReviewDueAt: I,
    },
  },
  DataProcessingAgreement: {
    fields: {
      clauses: I,
      missingClausesReason: I,
      signedAt: I,
    },
  },
  DataSharingApproval: {
    fields: {
      description: C,
      classification: [I, 'درجة سرّية ما يُشارَك'],
      channel: [I, 'وسيلة المشاركة'],
      isRegulatoryChannel: I,
      regulatorVerifiedHow: I,
      noSecureChannelReason: I,
    },
  },
  DpiaScreening: {
    fields: {
      subjectDescription: [I, 'وصف نشاط المعالجة'],
      qSensitiveData: I,
      qLargeScaleProcessing: I,
      qCrossBorderTransfer: I,
      qNewTechnologyMonitoring: I,
      qNewDigitalChannel: I,
      outcome: I,
    },
  },
  PrivacyNotice: {
    fields: {
      touchpoint: [P, 'أين يظهر الإشعار'],
      versionNumber: P,
      textAr: P,
      textEn: P,
      contents: P,
    },
  },
  RopaEntry: {
    fields: {
      processingActivity: I,
      categoriesOfData: I,
      purpose: I,
      recipients: I,
      retentionPeriodMonths: I,
      subjectCategories: I,
      legalBasis: I,
      crossBorderTransfer: I,
      securityControls: I,
      lastReviewedOn: I,
    },
  },
  SalesTarget: {
    fields: {
      periodLabel: I,
      periodStart: I,
      periodEnd: I,
      targetNewProspects: I,
    },
  },
  InsurerPerformanceScore: {
    fields: {
      periodLabel: I,
      quoteResponseScore: I,
      claimsServiceScore: I,
      priceScore: I,
      serviceQualityScore: I,
    },
  },
  EmployeePerformanceRecord: {
    fields: {
      periodLabel: C,
      newClients: I,
      premiumWritten: C,
      commissionEarned: C,
      renewalRatePercent: C,
      crossSellRatePercent: C,
    },
  },
  BcpDrPlan: {
    fields: {
      scenario: I,
      rtoHours: I,
      rpoHours: I,
      lastTestedAt: I,
      nextTestDueAt: I,
    },
  },
  KnowledgeBaseArticle: {
    fields: {
      title: I,
      titleAr: I,
      category: [I, 'الباب'],
      bodyEn: I,
      bodyAr: I,
    },
  },
  OrganizationEmailIntegration: {
    fields: {
      provider: [I, 'مزوّد البريد'],
      connectedEmail: I,
      status: I,
    },
  },
  InsurerMaster: {
    word: 'شركة في دليل الشركات',
    fields: {
      restDays: [P, 'أيام عطلة الشركة'],
      legalName: [P, 'اسم الشركة'],
      legalNameAr: [P, 'اسم الشركة بالعربية'],
      linesOffered: P,
    },
  },
  InsurerFormTemplate: {
    fields: {
      version: I,
    },
  },
  InsurerFormField: {
    word: 'خانة في نموذج شركة',
    fields: {
      labelEn: I,
      labelAr: I,
      dataType: I,
      isRequired: I,
      options: I,
    },
  },
  OfficeInsurerFormTemplate: {
    fields: {
      version: I,
      applicationKind: I,
    },
  },
  OfficeInsurerFormField: {
    word: 'خانة في نموذج شركة في المكتب',
    fields: {
      labelEn: I,
      labelAr: I,
      dataType: I,
      isRequired: I,
      options: I,
    },
  },
  InsuranceLine: {
    word: 'فرع التأمين',
    fields: {
      nameEn: P,
      nameAr: P,
      category: P,
    },
  },
  Country: {
    word: 'البلد',
    fields: {
      nameEn: P,
      nameAr: P,
      descriptionAr: P,
      isActive: [P, 'معمول به'],
    },
  },
  City: {
    word: 'المدينة',
    fields: {
      nameEn: P,
      nameAr: P,
      descriptionAr: P,
      isActive: [P, 'معمول به'],
    },
  },
  Bank: {
    word: 'البنك',
    fields: {
      nameEn: P,
      nameAr: P,
      descriptionAr: P,
      isActive: [P, 'معمول به'],
    },
  },
  Currency: {
    word: 'العملة',
    fields: {
      nameEn: P,
      nameAr: P,
      descriptionAr: P,
      isActive: [P, 'معمول به'],
    },
  },
  LicensingAuthority: {
    word: 'جهة الترخيص',
    fields: {
      nameEn: P,
      nameAr: P,
      descriptionAr: P,
      isActive: [P, 'معمول به'],
    },
  },
  BusinessSize: {
    word: 'حجم المنشأة',
    fields: {
      nameEn: P,
      nameAr: P,
      descriptionAr: P,
      isActive: [P, 'معمول به'],
    },
  },
  FinancialRating: {
    word: 'التصنيف المالي',
    fields: {
      symbol: P,
      isActive: [P, 'معمول به'],
    },
  },
  DeclineReason: {
    word: 'سبب اعتذار الشركة',
    fields: {
      nameEn: P,
      nameAr: P,
      descriptionAr: P,
      isActive: [P, 'معمول به'],
    },
  },
  LossCause: {
    word: 'سبب الحادث',
    fields: {
      nameEn: P,
      nameAr: P,
      descriptionAr: P,
      isActive: [P, 'معمول به'],
    },
  },
  RatingAgency: {
    word: 'وكالة التصنيف',
    fields: {
      nameEn: P,
      nameAr: P,
      descriptionAr: P,
      isActive: [P, 'معمول به'],
    },
  },
  LegalForm: {
    word: 'الشكل القانوني',
    fields: {
      nameEn: P,
      nameAr: P,
      descriptionAr: P,
      isActive: [P, 'معمول به'],
    },
  },
  BusinessModel: {
    word: 'نوع النشاط',
    fields: {
      nameEn: P,
      nameAr: P,
      descriptionAr: P,
      isActive: [P, 'معمول به'],
    },
  },
  OfficeInsuranceLine: {
    fields: {
      nameEn: P,
      nameAr: P,
      category: I,
    },
  },
  InsuranceCompanyLicenseTerm: {
    word: 'مدة ترخيص شركة تأمين',
    fields: {
      licenseNumber: P,
      issuedAt: P,
      expiresAt: P,
    },
  },
  Insurer: {
    word: 'شركة تأمين',
    fields: {
      restDays: [I, 'أيام عطلة الشركة'],
      legalName: [P, 'اسم الشركة'],
      legalNameAr: [P, 'اسم الشركة بالعربية'],
      structure: I,
      companyPhone: P,
      companyEmail: P,
      companyWebsite: P,
      companyCorrespondenceAddress: P,
      rfqContactName: C,
      rfqContactEmail: C,
      rfqContactPhone: C,
      claimsContactName: C,
      claimsContactEmail: C,
      underwriterContact: C,
      brokerRelationsName: C,
      brokerRelationsEmail: C,
      brokerRelationsPhone: C,
      creditTermsDays: I,
      financialStrengthRating: P,
      financialStrengthRatingAsOf: P,
      isActive: [I, 'تتعامل معها'],
      taxNumber: I,
    },
  },
  InsurerProduct: {
    word: 'منتج تأمين',
    fields: {
      insuranceLine: I,
      productName: P,
      isActive: [I, 'مستعمل'],
    },
  },
  InsurerAgreement: {
    fields: {
      agreementReference: I,
      startsOn: I,
      endsOn: I,
      signedFileRef: [I, 'مرجع النسخة الموقَّعة'],
      suspended: I,
      suspensionNote: I,
      premiumCollectionBy: I,
      remittanceDays: I,
      remittanceBasis: I,
      maxClientCreditDays: I,
      quoteResponseDays: I,
      claimResponseDays: I,
      commissionPaymentDays: I,
      commissionSettlementCycle: I,
      commissionEarning: I,
      changeNote: I,
      effectiveFrom: I,
      effectiveTo: I,
    },
  },
  Document: {
    word: 'مستند',
    fields: {
      category: [I, 'نوع المستند'],
      customerPaperKind: I,
      classification: I,
      fileName: C,
      versionNumber: I,
      deletionLocked: I,
    },
  },
  SlaPolicy: {
    fields: {
      policyName: I,
      description: I,
      durationValue: I,
      durationUnit: I,
      calendarOwner: I,
      calendarType: I,
      customWeekendDays: I,
      workingHoursStart: I,
      workingHoursEnd: I,
      sourceType: I,
      sourceReference: I,
      sourceDocument: I,
      sourceSection: I,
      effectiveFrom: I,
      effectiveTo: I,
      escalationEnabled: I,
      warningThreshold: I,
      status: I,
    },
  },
  SlaPolicyEscalation: {
    word: 'خطوة تصعيد',
    fields: {
      offsetValue: I,
      offsetUnit: I,
      escalateTo: [I, 'يُبلَّغ من'],
    },
  },
  LegalValue: {
    word: 'رقم قانوني',
    fields: {
      name: [P, 'اسم الرقم القانوني'],
      kind: [P, 'نوع الرقم'],
      numericValue: P,
      dateValue: P,
      sourceType: P,
      sourceInstrument: P,
      sourceArticle: P,
      sourceReference: P,
      effectiveFrom: [P, 'معمول به من'],
      effectiveTo: [P, 'معمول به حتى'],
      note: P,
    },
  },
  OrganizationWorkingWeek: {
    fields: {
      restDays: I,
      effectiveFrom: I,
      reason: I,
    },
  },
  OfficialHoliday: {
    word: 'عطلة رسمية من الدولة',
    fields: {
      observedOn: P,
      nameAr: P,
      nameEn: P,
    },
  },
  SlaHoliday: {
    fields: {
      observedOn: P,
      name: P,
      calendarType: P,
      nameAr: P,
      endsOn: P,
    },
  },
  ScreeningHoldRelease: {
    fields: {
      level: I,
      conditions: H,
      detail: H,
      reason: H,
      workflow: [C, 'العمل الذي كان معلّقاً'],
    },
  },
  WatchlistDatasetVersion: {
    fields: {
      source: I,
      status: I,
      version: I,
      rejectionReason: I,
      rollbackReason: I,
      issuedOn: I,
      importedFileName: I,
    },
  },
  CombinedDutyAct: {
    fields: {
      reason: C,
    },
  },
  RfqArticle15DExemption: {
    fields: {
      exemption: I,
      basis: I,
      insurerCount: I,
      declaredAnnualPremiumJod: I,
      ceilingValueJod: I,
    },
  },
  Article15DPremiumAlert: {
    word: 'تنبيه قسط فوق حد الاستثناء',
    fields: {
      quotedPremiumJod: I,
      ceilingValueJod: I,
    },
  },
  DeclaredAct: {
    word: 'تصريح مسجّل',
    fields: {
      site: I,
      articleRef: I,
      articleTextShown: I,
      acknowledgementTextShown: I,
      reason: C,
      permissionCode: I,
      transactionRef: C,
    },
  },
  LegacyImportBatch: {
    word: 'ملف استيراد',
    fields: {
      fileName: I,
      totalDataRows: I,
      imported: I,
      refused: I,
      screened: I,
      needsReview: I,
      incomplete: I,
      needsEmployee: I,
      policiesRead: I,
    },
  },
  LegacyImportIssue: {
    fields: {
      kind: I,
      detail: [C, 'ما المشكلة'],
      sheet: I,
      rowName: C,
      reasons: C,
      rowDataEnc: H,
      resolution: I,
    },
  },
  DuplicateNameWarning: {
    word: 'تنبيه تشابه أسماء',
    fields: {
      matchCount: I,
      samePerson: C,
    },
  },
  RegulatoryAction: {
    fields: {
      kind: I,
      basis: I,
      effectiveFrom: I,
      decisionRef: I,
      suspendedUntil: I,
    },
  },
  InsurerProductReference: {
    fields: {
      referenceNumber: I,
      effectiveFrom: I,
      effectiveTo: I,
    },
  },
  OrganizationCapitalSplit: {
    fields: {
      generalAmount: I,
      lifeAmount: I,
      effectiveFrom: I,
      effectiveTo: I,
    },
  },
  DataTransferRecord: {
    word: 'إرسال بيانات إلى شركة تأمين',
    fields: {
      kind: I,
      sentBoxLabels: C,
      purpose: I,
      dataCategories: C,
      channel: [I, 'وسيلة الإرسال'],
    },
  },
  QuotationValidityConfirmation: {
    fields: {
      confirmedByName: C,
      method: I,
      note: C,
    },
  },
  InsuranceApplication: {
    fields: {
      applicationReference: C,
      receivedByInsurerOn: C,
    },
  },
  InsuranceApplicationResponse: {
    fields: {
      kind: I,
      respondedOn: C,
      inWriting: I,
      note: C,
      throughPortal: I,
    },
  },
  QuotationLetter: {
    fields: {
      kind: I,
      bodyText: C,
    },
  },
  GateRequest: {
    fields: {
      requestNumber: C,
      officeNameAr: P,
      officeNameEn: P,
      customerName: C,
      insuranceLineNameAr: C,
      insuranceLineNameEn: C,
      formTitle: C,
      formBoxes: H,
      sentByName: C,
      state: I,
      declineReason: C,
    },
  },
  GateRequestEvent: {
    word: 'خطوة في طلب عرض عبر البوابة',
    fields: {
      fromState: I,
      toState: I,
      actorSide: I,
      actorName: C,
      reason: C,
      message: C,
    },
  },
  GateInformationRequest: {
    fields: {
      items: C,
      note: C,
      askedByName: C,
      answeredByName: C,
      answerBoxes: H,
      answerNote: C,
    },
  },
  GateQuotation: {
    fields: {
      versionNumber: I,
      kind: I,
      quotationNumber: C,
      premium: C,
      fees: C,
      taxes: C,
      total: C,
      currency: I,
      sumsInsured: C,
      namedPerils: C,
      extensions: C,
      limits: C,
      deductible: C,
      exclusions: C,
      conditions: C,
      validUntil: C,
      amendmentReason: C,
      periodStart: C,
      periodEnd: C,
      approvedByName: C,
      customerAgreedByName: C,
    },
  },
  GateApplication: {
    fields: {
      applicationReference: C,
      requestedStart: C,
      requestedEnd: C,
      sentByName: C,
      openedByName: C,
    },
  },
  GateApplicationResponse: {
    fields: {
      kind: I,
      note: C,
      respondedByName: C,
    },
  },
  GatePolicy: {
    word: 'وثيقة أصدرتها الشركة عبر البوابة',
    fields: {
      versionNumber: I,
      policyNumber: C,
      issuedOn: C,
      inceptionDate: C,
      expiryDate: C,
      premium: C,
      taxes: C,
      fees: C,
      total: C,
      currency: I,
      sumsInsured: C,
      namedPerils: C,
      extensions: C,
      limits: C,
      deductible: C,
      exclusions: C,
      conditions: C,
      content: C,
      parties: C,
      instalments: C,
      splitReason: C,
      correctionNote: C,
      issuedByName: C,
      acceptedByName: C,
      returnedByName: C,
      returnReason: C,
    },
  },
  GateDocument: {
    word: 'ورقة على بوابة الشركات',
    fields: {
      uploadedBySide: I,
      purpose: I,
      label: C,
      isMedical: H,
      fileName: C,
      uploadedByName: C,
    },
  },
  GateChange: {
    word: 'تعديل على وثيقة عبر البوابة',
    fields: {
      isCancellation: I,
      direction: I,
      changeType: C,
      effectiveFrom: C,
      requestedCoverage: C,
      newBeneficiaries: H,
      reason: C,
      sentByName: C,
      state: I,
      endorsementNumber: C,
      issuedOn: C,
      premium: C,
      taxes: C,
      fees: C,
      total: C,
      refusalReason: C,
      answeredByName: C,
    },
  },
  GateRenewalNotice: {
    word: 'إشعار تجديد من الشركة',
    fields: {
      wishesToRenew: I,
      premium: C,
      taxes: C,
      fees: C,
      total: C,
      sumsInsured: C,
      namedPerils: C,
      extensions: C,
      limits: C,
      deductible: C,
      exclusions: C,
      conditions: C,
      sentByName: C,
    },
  },
  GateCompanyNotice: {
    word: 'إشعار من شركة التأمين',
    fields: {
      isCancellation: I,
      direction: I,
      changeType: C,
      basis: C,
      effectiveFrom: C,
      reason: C,
      endorsementNumber: C,
      premium: C,
      taxes: C,
      fees: C,
      total: C,
      newCoverage: C,
      sentByName: C,
      state: I,
      answeredByName: C,
      declineReason: C,
    },
  },
  CustomerStatement: {
    word: 'كشف حساب عميل',
    fields: {
      periodFrom: C,
      periodTo: C,
      language: I,
      largeType: I,
      contentEnc: [H, 'محتوى كشف الحساب'],
      scheduled: I,
    },
  },
  CustomerStatementHandOver: {
    word: 'تسليم كشف حساب',
    fields: {
      handedOn: C,
      channel: I,
    },
  },
  CustomerChannelConsent: {
    word: 'موافقة عميل على وسيلة إرسال',
    fields: {
      channel: I,
      givenOn: C,
      takenBy: I,
      withdrawnOn: C,
    },
  },
  CustomerMessage: {
    word: 'رسالة إلى عميل',
    fields: {
      kind: [C, 'نوع الرسالة'],
      state: I,
    },
  },
  GateTransfer: {
    word: 'تحويل إلى شركة التأمين',
    fields: {
      officeNameAr: P,
      officeNameEn: P,
      reference: I,
      transferredOn: I,
      premium: I,
      taxes: I,
      fees: I,
      total: I,
      currency: [I, 'العملة'],
      currencyAmount: [I, 'المبلغ بعملته'],
      exchangeRate: [I, 'سعر الصرف'],
      state: I,
    },
  },
  GateTransferReturn: {
    word: 'رجوع شيك تحويل',
    fields: {
      returnedOn: I,
      paperCancelled: I,
    },
  },
  GateTransferLine: {
    word: 'دفعة داخل تحويل',
    fields: {
      policyNumber: C,
      insuranceLineNameAr: C,
      insuranceLineNameEn: C,
      instalmentNumber: I,
      instalmentCount: I,
      ofEndorsement: I,
      endorsementNumber: C,
      premium: C,
      taxes: C,
      fees: C,
      total: C,
    },
  },
  GateTransferAnswer: {
    word: 'جواب الشركة على تحويل',
    fields: {
      kind: I,
      arrivedOn: I,
      arrivedAmount: I,
      note: C,
      answeredByName: I,
    },
  },
  InsuranceApplicationCorrection: {
    fields: {
      previousReceivedOn: C,
      correctedReceivedOn: C,
      reason: C,
    },
  },
  BrokerArrival: {
    fields: {
      authorizationSignedOn: C,
      customerToldCompanyOn: C,
      companyAnswer: I,
      companyAnsweredOn: C,
      companyAnswerNote: C,
    },
  },
  PolicyHeldThroughAnotherBroker: {
    fields: {
      policyNumber: C,
      endsOn: C,
    },
  },
  CustomerDeparture: {
    fields: {
      leftOn: C,
      note: C,
    },
  },
  SoleBrokerAppointment: {
    fields: {
      signedOn: C,
      validFrom: C,
      validTo: C,
    },
  },
  CoBrokerageAgreement: {
    fields: {
      subject: [C, 'موضوع الاتفاقية'],
      otherBrokerName: I,
      otherBrokerLicenseNumber: I,
      otherBrokerLicenseExpiresOn: I,
      licenseMissingReason: C,
      customerConsentMissingReason: C,
      insurerConsentMissingReason: C,
      agreementMissingReason: C,
      signedOn: I,
      duties: C,
      ourSharePercent: I,
      otherSharePercent: I,
    },
  },
  PartnerBroker: {
    word: 'وسيط شريك',
    fields: {
      name: [I, 'اسم الوسيط الشريك'],
      licenseNumber: I,
      taxNumber: I,
    },
  },
  CommissionSplit: {
    word: 'قسمة عمولة وثيقة',
    fields: {
      governsFrom: I,
    },
  },
  PartnerShareMovement: {
    word: 'حصة وسيط شريك',
    fields: {
      kind: I,
      fromSide: I,
      toSide: I,
      series: I,
      commissionAmount: C,
      sharePercent: I,
      partnerAmount: C,
      officeAmount: C,
      occurredOn: I,
    },
  },
  PartnerPayment: {
    word: 'دفعة لوسيط شريك',
    fields: {
      invoiceNumber: I,
      invoiceIssuedOn: I,
      invoiceTaxAmount: I,
    },
  },
  LicenseWindDownArrangement: {
    fields: {
      kind: I,
      otherBrokerName: I,
      otherBrokerLicenseNumber: I,
      insurerToldOn: I,
      note: C,
    },
  },
  CustomerScreeningNotDoneReason: {
    fields: {
      reason: C,
    },
  },
  ScreeningOperationWarning: {
    fields: {
      operation: I,
      entityType: C,
      conditions: C,
      reason: C,
    },
  },
  CustomerPepDeclaration: {
    fields: {
      answer: [H, 'هل له منصب عام'],
      isSelf: H,
      isFirstDegreeRelative: H,
      isCloseAssociate: H,
      inJordan: H,
      abroad: H,
      inInternationalOrganization: H,
      current: H,
      position: [H, 'المنصب العام'],
      answeredOn: I,
    },
  },
  RiskRatingReview: {
    fields: {
      level: C,
      trigger: [I, 'ما أوجب المراجعة'],
      reason: H,
      nextReviewDueOn: C,
    },
  },
  AmlOfficerDesignation: {
    fields: {
      role: [I, 'مدير أو نائب'],
      startedOn: I,
      cbjNonObjectionOn: I,
      unitNotifiedOn: I,
      cbjNotifiedOn: I,
      endedOn: I,
      endNonObjectionOn: I,
      endUnitNotifiedOn: I,
      endCbjNotifiedOn: I,
    },
  },
  SuspicionReport: {
    readBy: 'suspicion.manage',
    word: 'إخطار اشتباه',
    fields: {
      subjectName: H,
      description: H,
      decision: H,
      decisionReason: H,
      unitNotifiedBy: H,
      unitNotifiedAt: H,
    },
  },
  SuspicionReportEvent: {
    readBy: 'suspicion.manage',
    word: 'خطوة في إخطار اشتباه',
    fields: {
      kind: H,
      at: [H, 'وقت الخطوة'],
    },
  },
  AmlRiskAssessment: {
    fields: {
      periodFrom: I,
      periodTo: I,
      approvedByName: C,
      approvedOn: I,
      submittedOn: I,
    },
  },
  MandateTextVersion: {
    fields: {
      kind: I,
      versionNumber: P,
      bodyAr: P,
    },
  },
  Mandate: {
    fields: {
      kind: I,
      method: I,
      textShown: C,
      startsOn: C,
      endsOn: C,
    },
  },
  MandateEvent: {
    word: 'خطوة في تفويض',
    fields: {
      kind: I,
      note: C,
      at: [C, 'وقت الخطوة'],
    },
  },
  MandateWarning: {
    fields: {
      operation: I,
      gap: I,
      entityType: C,
      reason: C,
    },
  },
  PrivacyNoticeDelivery: {
    fields: {
      channel: I,
      state: I,
    },
  },
  ComplaintLevelMove: {
    fields: {
      fromLevel: I,
      toLevel: I,
      movedOn: C,
      paperReference: C,
      note: C,
    },
  },
  ServiceRequestResponsibleChange: {
    word: 'تغيير مسؤول طلب خدمة',
    fields: {
      reason: C,
    },
  },
  OfficeRegulatorySetting: {
    fields: {
      complaintsContactName: P,
      complaintsContactPhone: P,
      complaintsContactEmail: P,
      complaintsContactAddress: P,
      financialYearEndMonth: I,
      financialYearEndDay: I,
      insurerConcentrationSharePercent: I,
      dataExportFormat: I,
      dataExportAvailableDays: I,
      statementSchedule: I,
    },
  },
  CentralBankComplaintsContact: {
    fields: {
      text: P,
      source: P,
      sourceDate: P,
    },
  },
  TrainingCourse: {
    fields: {
      kind: I,
      title: [I, 'اسم الدورة'],
      provider: [I, 'من قدّم الدورة'],
      startsOn: I,
      endsOn: I,
      hours: I,
      content: [I, 'محتوى الدورة'],
      withdrawnReason: I,
    },
  },
  RegulatorSubmission: {
    fields: {
      kind: I,
      year: I,
      sentOn: I,
      note: I,
    },
  },
  InsurerConcentrationReason: {
    fields: {
      year: I,
      reason: I,
      insurerCountAtWriting: I,
      topSharePercentAtWriting: I,
      thresholdPercentAtWriting: I,
    },
  },
  InsurerViolationReport: {
    fields: {
      kind: I,
      event: C,
      contractEndsOn: I,
      noticeReceivedOn: I,
      knownOn: I,
      reportedOn: I,
    },
  },
  RegulatorCorrespondence: {
    fields: {
      direction: I,
      letterDate: I,
      referenceNumber: I,
      subject: I,
      summary: C,
    },
  },
  PolicyContractContent: {
    word: 'محتوى عقد الوثيقة',
    fields: {
      insurerAddress: C,
      subjectMatter: C,
      natureOfRisks: C,
      concludedOn: C,
      inceptionTime: C,
      lossReportingPeriod: I,
      lossReportingUnit: C,
      insurerSignedOn: C,
      insuredSignedOn: C,
      otherData: C,
    },
  },
  PolicyParty: {
    word: 'شخص في وثيقة',
    fields: {
      role: [C, 'صفته في الوثيقة'],
      fullName: C,
      address: [C, 'العنوان'],
      sharePercent: C,
      effectiveFrom: C,
      effectiveTo: C,
    },
  },
  PolicyIssuanceDeclaration: {
    word: 'تصريح عند الإصدار',
    fields: {
      kind: I,
      missing: C,
      reason: C,
    },
  },
  OpeningBalance: {
    word: 'رصيد افتتاحي',
    fields: {
      oldReference: C,
      reason: C,
    },
  },
  JobTitle: {
    fields: {
      nameAr: I,
      nameEn: I,
    },
  },
  EmployeeQualification: {
    word: 'مؤهل موظف',
    fields: {
      level: C,
      subject: [C, 'التخصّص'],
      issuer: C,
      awardedOn: C,
      expiresOn: C,
      servesSpecialLines: I,
      withdrawnReason: C,
    },
  },
  EmployeeExperience: {
    word: 'خبرة موظف',
    fields: {
      kind: I,
      employerName: C,
      category: [I, 'عام أو حياة'],
      linesNote: C,
      startsOn: C,
      endsOn: C,
      withdrawnReason: C,
    },
  },
  EmployeeExamRecord: {
    word: 'امتحان موظف',
    fields: {
      outcome: C,
      applicationOn: C,
      happenedOn: C,
      exemptionGround: I,
      note: C,
      withdrawnReason: C,
    },
  },
  EmployeeYearlyDeclaration: {
    word: 'إقرار الموظف السنوي',
    fields: {
      year: I,
      declaredOn: C,
      noExecutiveWork: C,
      noOtherBrokerInterest: C,
      note: C,
      textShown: C,
    },
  },
  OfficeVacancy: {
    fields: {
      post: I,
      vacantSince: I,
      reason: I,
      substituteSince: I,
      cbjNotifiedOn: I,
      extensionApprovedOn: I,
      extensionDays: I,
      filledOn: I,
      withdrawnReason: I,
    },
  },
  DataProtectionOfficer: {
    fields: {
      placement: I,
      fullName: C,
      phone: C,
      email: C,
      address: [C, 'عنوان مسؤول حماية البيانات'],
      startedOn: I,
      contractSignedOn: I,
      contractEndsOn: I,
      unitNotifiedOn: I,
      endedOn: I,
    },
  },
  DataProtectionOfficerCondition: {
    fields: {
      condition: I,
      met: I,
      evidence: I,
    },
  },
  EmployeeHandOver: {
    fields: {
      reason: C,
      moved: I,
      accountClosed: I,
    },
  },
  CustomerReturn: {
    fields: {
      reason: C,
    },
  },
  DisposalBatchItem: {
    fields: {
      cancelReason: C,
      executedSummary: C,
    },
  },
  RecordDeletionNotice: {
    fields: {
      kind: I,
    },
  },
  BackupDeletionRequest: {
    fields: {
      backupReference: I,
      backupTakenOn: I,
      reason: C,
      decision: I,
      decisionReason: I,
    },
  },
  DpiaAssessment: {
    fields: {
      controllerName: I,
      subject: [I, 'موضوع التقييم'],
      controllerPhones: I,
      controllerEmail: I,
      officerName: C,
      officerPhones: C,
      officerEmail: C,
      need: I,
      processingNature: I,
      processingScope: I,
      processingContext: I,
      processingPurposes: I,
      consultation: I,
      complianceProcedures: I,
    },
  },
  DpiaRisk: {
    word: 'خطر في تقييم الأثر',
    fields: {
      description: [I, 'وصف الخطر'],
      likelihood: I,
      severity: I,
      result: [I, 'مستوى الخطر'],
    },
  },
  DpiaMeasure: {
    word: 'تدبير في تقييم الأثر',
    fields: {
      riskNature: I,
      measures: I,
      effect: I,
      residualRisk: I,
      approved: [I, 'معتمد'],
    },
  },
  DpiaSignature: {
    word: 'توقيع على تقييم الأثر',
    fields: {
      row: I,
      notes: I,
      summary: I,
    },
  },
  IncidentNotice: {
    fields: {
      party: I,
      channel: I,
      text: C,
      givenAt: I,
    },
  },
  OfficeDataExport: {
    fields: {
      format: I,
      reason: C,
      contents: I,
      availableUntil: I,
    },
  },
  DataSubjectRequestOutcome: {
    fields: {
      outcome: C,
      reason: C,
      touched: C,
    },
  },
  LedgerAccount: {
    word: 'حساب في دليل الحسابات',
    fields: {
      nameAr: I,
      nameEn: I,
      kind: I,
    },
  },
  PostingRule: {
    word: 'قاعدة ترحيل',
    fields: {
      eventKind: I,
      part: I,
      noEntryReason: I,
    },
  },
  LedgerYear: {
    word: 'سنة مالية',
    fields: {
      startsOn: I,
      endsOn: I,
      commissionBasis: I,
    },
  },
  LedgerPeriodEvent: {
    word: 'إقفال شهر أو فتحه',
    fields: {
      number: I,
      action: I,
      month: I,
      closedThrough: I,
      reason: I,
    },
  },
  JournalRequest: {
    word: 'قيد ينتظر الموافقة',
    fields: {
      kind: I,
      series: I,
      entryDate: I,
      description: C,
      lifePercent: [I, 'نسبة حصّة التأمين على الحياة'],
      decision: I,
      decisionReason: C,
    },
  },
  JournalRequestLine: {
    word: 'سطر في قيد ينتظر الموافقة',
    fields: {
      debit: I,
      credit: I,
    },
  },
  JournalEntry: {
    word: 'قيد محاسبي',
    fields: {
      series: I,
      year: I,
      number: I,
      kind: I,
      entryDate: I,
      occurredOn: I,
      eventKind: I,
    },
  },
  JournalLine: {
    word: 'سطر في قيد محاسبي',
    fields: {
      part: I,
      debit: I,
      credit: I,
      currency: I,
      foreignAmount: I,
      exchangeRate: I,
    },
  },
  RequiredCapital: {
    word: 'رأس المال المطلوب',
    fields: {
      amount: I,
    },
  },
  OfficeForm: {
    word: 'نموذج من نماذج المكتب',
    fields: {
      name: [I, 'اسم النموذج'],
      origin: I,
      purpose: I,
    },
  },
  OfficeFormVersion: {
    word: 'إصدار نموذج',
    fields: {
      version: I,
      state: I,
      title: I,
      subtitle: I,
      headerText: I,
      footerText: I,
      paperOnly: I,
    },
  },
  OfficeFormItem: {
    word: 'خانة في نموذج',
    fields: {
      kind: I,
      label: I,
      hint: I,
      dataType: I,
      options: I,
      required: I,
      hidden: I,
      grade: I,
      gradeFloor: I,
    },
  },
  OfficeFormUse: {
    word: 'أين يُستعمل نموذج',
    fields: {
      applicationKind: I,
      operation: I,
      active: I,
    },
  },
  FilledForm: {
    word: 'نموذج معبّأ',
    fields: {
      serialYear: I,
      serialNumber: I,
      applicationKind: I,
      operation: I,
      state: I,
      cancelReason: C,
    },
  },
  FilledFormAnswer: {
    word: 'جواب في طلب تأمين',
    fields: {
      grade: I,
      value: C,
      valueEnc: H,
      source: I,
    },
  },
  PrivacyRound: {
    word: 'جولة خصوصية',
    fields: {
      kind: [I, 'أي جولة'],
      doneOn: I,
      place: I,
      result: [I, 'نتيجة الجولة'],
      findings: C,
      actionTaken: C,
    },
  },
  PrivacySample: {
    word: 'عيّنة فحص',
    fields: {
      kind: I,
      periodStart: I,
      periodEnd: I,
      outOf: I,
    },
  },
  PrivacySampleItem: {
    word: 'فحص من عيّنة',
    fields: {
      result: I,
      note: C,
    },
  },
  AccessRequest: {
    word: 'طلب صلاحية',
    fields: {
      permissionCodes: I,
      untilDay: I,
      reason: C,
      state: I,
      decisionReason: C,
    },
  },
  TemporaryPermission: {
    word: 'صلاحية مؤقتة',
    fields: {
      reason: C,
      startsAt: I,
      endsAt: I,
    },
  },
  VendorReview: {
    word: 'مراجعة سنوية لطرف ثالث',
    fields: {
      reviewedOn: I,
      result: [I, 'نتيجة المراجعة'],
      refusedUpdatedAgreement: I,
      note: C,
    },
  },
  VendorSubProcessor: {
    word: 'معالِج فرعي',
    fields: {
      name: [I, 'اسم الطرف'],
      service: I,
      outsideJordan: I,
      approvedOn: I,
      endedOn: I,
    },
  },
  PrivacyStatusReport: {
    fields: {
      periodStart: I,
      periodEnd: I,
      figures: I,
      note: I,
    },
  },
  OfficeStandard: {
    fields: {
      version: I,
      issuedOn: I,
      nextReviewOn: I,
      approvers: C,
    },
  },
};
