/**
 * What the screens call these records, for the papers the api prints. The web is the authority, and
 * `operation-paper-words.spec.ts` compares the two: a word changed there and not here fails by name.
 */
export const RETENTION_CATEGORY_AR: Readonly<Record<string, string>> = {
  KYCRecord: 'سجلّ اعرف عميلك',
  CustomerFile: 'ملفّ العميل',
  Receipt: 'سند قبض',
  Remittance: 'توريد قسط',
  CommissionLedgerEntry: 'قيد عمولة',
  Settlement: 'تسوية مطالبة',
  Invoice: 'فاتورة',
  Quotation: 'عرض أسعار',
  Complaint: 'شكوى',
  InsurerAgreement: 'اتفاقية مع شركة تأمين',
  Mandate: 'تفويض العميل',
  Correspondence: 'مذكرة أو مراسلة',
  InsuranceApplication: 'طلب تأمين ومستنداته',
  InsuranceContract: 'عقد تأمين وملاحقه',
  BankStatement: 'كشف حساب بنكي',
  AmlOperation: 'سجل عمليات (مكافحة غسل الأموال)',
  AmlUnitReport: 'إخطار مرسل إلى الوحدة',
  AmlTraining: 'سجل تدريب (مكافحة غسل الأموال)',
  AuditLogEntry: 'قيد في سجلّ التدقيق',
  ConsentRecord: 'الموافقات',
  EmployeeFile: 'ملف الموارد البشرية للموظف',
  SettledClaimFile: 'ملف مطالبة مسوّاة',
};

/** The identifiers a correction may touch, as the paper names them. */
export const CORRECTED_FIELD_AR: Readonly<Record<string, string>> = {
  legalName: 'الاسم الكامل',
  givenName: 'الاسم الأول',
  fatherName: 'اسم الأب',
  grandfatherName: 'اسم الجد',
  familyName: 'اسم العائلة',
  dateOfBirth: 'تاريخ الميلاد',
  nationality: 'الجنسية',
  nationalId: 'الرقم الوطني',
  registrationNumber: 'رقم التسجيل',
  passportNumber: 'رقم جواز السفر',
  contactPhone: 'رقم الهاتف',
  contactEmail: 'البريد الإلكتروني',
  registeredAddress: 'العنوان',
};
