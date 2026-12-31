/**
 * MODULE 9 — commission, its ledger and its statements.
 *
 * Every Arabic sentence here is the engineer's (owner decisions 180 and 191) and is registered in
 * `docs/arabic-written-by-engineer.md` §٧٤.
 */
export const MODULE9 = {
  AR: {
    m9BkGroupMedical:
      'كل وثيقة تأمين طبي عميلها شركة تدخل في هذا النوع وحدها، من دون ربط فرع.',
    m9TransferSetOff:
      'أخذت الشركة هذا القسط من عمولة المكتب قبل أن يدفعه العميل. توريده الآن يدفعه لها مرّتين.',
  },
  EN: {
    m9BkGroupMedical:
      'Every medical policy whose customer is a company falls under this kind by itself, with no line linked.',
    m9TransferSetOff:
      'The insurer took this instalment from the office’s commission before the customer paid it. Sending it now pays it twice.',
  },
} as const;
