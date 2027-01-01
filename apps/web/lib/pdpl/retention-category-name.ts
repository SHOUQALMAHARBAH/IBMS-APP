import type { Language } from '../i18n/translations';

/**
 * 🔴 THE NINE SHIPPED RETENTION CATEGORIES, IN ARABIC — WALK FINDING M16.
 *
 * ## WHAT WAS ON SCREEN, AND WHY IT WAS DEFENDED
 *
 * `/retention-disposal` rendered `RetentionScheduleItem.recordCategory` AS STORED, in monospace,
 * under a declared reason: the column is a bare `String` whose values are DATABASE MODEL NAMES,
 * the set is OPEN (any model can gain a row), and «inventing Arabic for every Prisma model would
 * be a vocabulary nobody decided». Every clause of that was true.
 *
 * ⟶ **And the owner looked at it and said «Category names in Arabic» (message 77 row 3).** So the
 *   nine the product SHIPS get their names, and the open-set argument keeps the half it earned:
 *   a category an office named itself still renders as stored, visibly machine text.
 *
 * ## ⛔ WHY A MAP AND NOT A COLUMN
 *
 * A `recordCategoryAr` column would be a second home for a name the product ships, and an office
 * could edit it into something the floor lookup no longer matches — `floorForCategory` is keyed on
 * the stored value. ⟶ The STORED value stays the machine key, exactly as it is, and the map is a
 * rendering decision the api never sees.
 *
 * ## ⚠️ THE WORDS ARE THE ENGINEER'S, UNDER THE OWNER'S OWN INSTRUCTION
 *
 * Registered in `docs/arabic-written-by-engineer.md`. ⛔ Each is the name of the RECORD a broker
 * knows, never a translation of the Prisma model: `CommissionLedgerEntry` is «قيد عمولة», not
 * «مُدخَل دفتر العمولة», because the first is what the office calls the thing and the second is
 * what a developer calls the row.
 */
export const RETENTION_CATEGORY_NAME: Record<
  string,
  { ar: string; en: string }
> = {
  KYCRecord: { ar: 'سجلّ اعرف عميلك', en: 'Know-your-customer record' },
  CustomerFile: { ar: 'ملفّ العميل', en: 'Customer file' },
  Receipt: { ar: 'سند قبض', en: 'Receipt' },
  Remittance: { ar: 'توريد قسط', en: 'Premium remittance' },
  CommissionLedgerEntry: { ar: 'قيد عمولة', en: 'Commission ledger entry' },
  Settlement: { ar: 'تسوية مطالبة', en: 'Claim settlement' },
  Invoice: { ar: 'فاتورة', en: 'Invoice' },
  Quotation: { ar: 'عرض أسعار', en: 'Quotation' },
  Complaint: { ar: 'شكوى', en: 'Complaint' },
  InsurerAgreement: {
    ar: 'اتفاقية مع شركة تأمين',
    en: 'Agreement with an insurer',
  },
  Mandate: { ar: 'تفويض العميل', en: 'Customer mandate' },
  Correspondence: { ar: 'مذكرة أو مراسلة', en: 'Memorandum or correspondence' },
  InsuranceApplication: {
    ar: 'طلب تأمين ومستنداته',
    en: 'Insurance application and its papers',
  },
  InsuranceContract: {
    ar: 'عقد تأمين وملاحقه',
    en: 'Insurance contract and its endorsements',
  },
  BankStatement: { ar: 'كشف حساب بنكي', en: 'Bank statement' },
  AmlOperation: {
    ar: 'سجل عمليات (مكافحة غسل الأموال)',
    en: 'Operations record (anti-money-laundering)',
  },
  AmlUnitReport: {
    ar: 'إخطار مرسل إلى الوحدة',
    en: 'Notification sent to the Unit',
  },
  AmlTraining: {
    ar: 'سجل تدريب (مكافحة غسل الأموال)',
    en: 'Training record (anti-money-laundering)',
  },
  SettledClaimFile: { ar: 'ملف مطالبة مسوّاة', en: 'Settled claim file' },
  ConsentRecord: { ar: 'الموافقات', en: 'Consents' },
  EmployeeFile: {
    ar: 'ملف الموارد البشرية للموظف',
    en: 'Employee human-resources file',
  },
  AuditLogEntry: { ar: 'قيد في سجلّ التدقيق', en: 'Audit log entry' },
};

/**
 * The name to render for a retention category, or `null` when this product does not ship it.
 *
 * ⛔ `null` RATHER THAN THE STORED VALUE, so the caller has to decide how to show an unmapped
 * category. A helper that fell back silently would let a screen render «SomethingTheOfficeNamed»
 * in the same type as «فاتورة», and the difference between «a name we ship» and «a word this
 * office typed» is the whole of what the monospace fallback says.
 */
export function retentionCategoryName(
  recordCategory: string,
  language: Language,
): string | null {
  const row = RETENTION_CATEGORY_NAME[recordCategory];
  if (!row) return null;
  return language === 'AR' ? row.ar : row.en;
}
