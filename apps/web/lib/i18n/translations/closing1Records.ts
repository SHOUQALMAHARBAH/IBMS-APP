/** CLOSING STAGE 1 — every Arabic sentence here is registered in `docs/arabic-written-by-engineer.md` §٧٨. */
export const CLOSING1_RECORDS = {
  AR: {
    // --- records, requests, consents (c1p) ---
    c1pDrOccurredAfter: 'وقت الوقوع بعد وقت الاكتشاف. صحّح أحدهما.',
    c1pDrToldBefore: 'وقت الإبلاغ قبل وقت اكتشاف الحادث. صحّح وقت الإبلاغ.',
    c1pDrToldAlready: 'وقت إبلاغ هذه الجهة مسجَّل من قبل، ولا يُغيَّر.',
    c1pDrEradicationOrder:
      'معالجة السبب تُسجَّل بعد احتواء الحادث وقبل إغلاقه.',
    c1pDrDoubtIsMaterial: 'ما دام في الأمر شكّ يُعامل الحادث على أنه جوهري.',
    c1pDrLighterReason: 'اكتب لماذا الحادث غير جوهري.',
    c1pDrSettled:
      'حُسم تصنيف هذا الحادث من قبل، أو اعتمدته الإدارة. حدّث الصفحة.',
    c1pDrMaterialNotice:
      'الحادث جوهري. سجّل إبلاغ الجهات المعنية أولاً، ثم استعادة العمل.',
    c1pDrHarmNotice:
      'مسجَّل أنّ الضرر الجسيم محتمل. سجّل إبلاغ الوحدة أولاً، ثم استعادة العمل.',
    c1pNotRecorded: 'لم يُسجَّل',
    c1pChoose: 'اختر',
    c1pIncReportHeading: 'البلاغ',
    c1pIncNumber: 'رقم الحادث',
    c1pIncReporter: 'المُبلِّغ',
    c1pIncDepartment: 'دائرته',
    c1pIncPhone: 'رقم هاتف المُبلِّغ',
    c1pIncReportedAt: 'وقت الإبلاغ',
    c1pIncOccurredAt: 'وقت وقوع الحادث',
    c1pIncNotKnown: 'غير معروف بعد',
    c1pIncTouched: 'الأنظمة أو البيانات المتأثرة',
    c1pIncOfficerTold: 'وقت إبلاغ مسؤول حماية البيانات',
    c1pIncTechnicalTold: 'وقت إبلاغ تقنية المعلومات',
    c1pIncWhom: 'من أُبلغ داخل المكتب؟',
    c1pIncWhomOfficer: 'مسؤول حماية البيانات',
    c1pIncWhomTechnical: 'تقنية المعلومات',
    c1pIncToldAt: 'متى أُبلغ؟',
    c1pIncToldSave: 'سجّل وقت الإبلاغ',
    c1pIncCauseHeading: 'معالجة السبب',
    c1pIncEradication: 'ما عُولج',
    c1pIncEradicationLabel: 'كيف عولجت الثغرة أو نقطة الاختراق؟',
    c1pIncEradicationHint: 'مثلاً: غُيّرت كلمات المرور وأُغلق المنفذ.',
    c1pIncEradicationSave: 'سجّل المعالجة',
    c1pIncEradicationChange: 'عدّل المعالجة',
    c1pIncCorrective: 'الإجراءات التصحيحية والوقائية',
    c1pIncCorrectiveLabel: 'ماذا يفعل المكتب حتى لا يتكرر الحادث؟',
    c1pIncDoubtStands: 'لم يكن التصنيف مؤكداً، فعومل الحادث على أنه جوهري.',
    c1pIncLighterBecause: 'غير جوهري لأنّ:',
    c1pIncLighterReason: 'لماذا هو غير جوهري؟',
    c1pIncIsItMaterial: 'هل الحادث جوهري؟',
    c1pIncNotSure: 'لست متأكداً، فيُعامل على أنه جوهري',
    c1pIncClassifySave: 'سجّل التصنيف',
    c1pIncIfKnown: 'إن كنت تعرفه الآن',
    c1pIncOccurredHint: 'اتركه فارغاً إن لم يُعرف بعد.',
    c1pIncIfKnownHint: 'اترك ما لا تعرفه فارغاً.',
    c1pFieldInDoubt: 'التصنيف غير مؤكد',
    c1pFieldFactsKept: 'بيانات من البلاغ',
    // --- c1p end ---
  },
  EN: {
    // --- records, requests, consents (c1p) ---
    c1pDrOccurredAfter:
      'The incident is dated after it was discovered. Correct one of the two.',
    c1pDrToldBefore:
      'That moment is before the incident was discovered. Correct it.',
    c1pDrToldAlready:
      'The moment this side was told is recorded already and is not changed.',
    c1pDrEradicationOrder:
      'Dealing with the cause is recorded after the incident is contained and before it is closed.',
    c1pDrDoubtIsMaterial:
      'While there is doubt, the incident is treated as material.',
    c1pDrLighterReason: 'Write why this incident is not material.',
    c1pDrSettled:
      'The classification of this incident was settled already, or management has co-signed it. Refresh the page.',
    c1pDrMaterialNotice:
      'This incident is material. Record that the bodies concerned were told first, then the recovery.',
    c1pDrHarmNotice:
      'Serious harm is recorded as likely. Record that the Unit was told first, then the recovery.',
    c1pNotRecorded: 'Not recorded',
    c1pChoose: 'Choose',
    c1pIncReportHeading: 'The report',
    c1pIncNumber: 'Incident number',
    c1pIncReporter: 'Reported by',
    c1pIncDepartment: 'Their department',
    c1pIncPhone: 'Phone of who reported it',
    c1pIncReportedAt: 'Reported at',
    c1pIncOccurredAt: 'When it happened',
    c1pIncNotKnown: 'Not known yet',
    c1pIncTouched: 'Systems or data touched',
    c1pIncOfficerTold: 'Data Protection Officer told at',
    c1pIncTechnicalTold: 'Information technology told at',
    c1pIncWhom: 'Who was told inside the office?',
    c1pIncWhomOfficer: 'The Data Protection Officer',
    c1pIncWhomTechnical: 'Information technology',
    c1pIncToldAt: 'When?',
    c1pIncToldSave: 'Record when they were told',
    c1pIncCauseHeading: 'Dealing with the cause',
    c1pIncEradication: 'What was dealt with',
    c1pIncEradicationLabel: 'How was the weakness or the way in dealt with?',
    c1pIncEradicationHint:
      'For example: the passwords were changed and the port was closed.',
    c1pIncEradicationSave: 'Record it',
    c1pIncEradicationChange: 'Change it',
    c1pIncCorrective: 'Corrective and preventive actions',
    c1pIncCorrectiveLabel:
      'What does the office do so that it does not happen again?',
    c1pIncDoubtStands:
      'Nobody was sure, so the incident is treated as material.',
    c1pIncLighterBecause: 'Not material because:',
    c1pIncLighterReason: 'Why is it not material?',
    c1pIncIsItMaterial: 'Is the incident material?',
    c1pIncNotSure: 'Not sure, so it is treated as material',
    c1pIncClassifySave: 'Record the classification',
    c1pIncIfKnown: 'If you know it now',
    c1pIncOccurredHint: 'Leave it empty if it is not known yet.',
    c1pIncIfKnownHint: 'Leave empty what you do not know.',
    c1pFieldInDoubt: 'Classified in doubt',
    c1pFieldFactsKept: 'Facts of the report',
    // --- c1p end ---
  },
} as const;
