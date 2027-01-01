// MODULE 17 — what the customer receives.
//
// ⚠️ EVERY ARABIC STRING HERE WAS WRITTEN BY THE ENGINEER and is registered in
// `docs/arabic-written-by-engineer.md` for the owner to read and change.
export const MODULE17_CUSTOMER = {
  AR: {
    drCustomerMessageMayHaveArrived:
      'ربما وصلت هذه الرسالة إلى العميل: بدأ إرسالها ولم تُسجَّل نتيجتها. تأكّد منه قبل أن ترسلها ثانية.',
    m17MsgCutOff:
      'ربما وصلت هذه الرسالة إلى العميل: بدأ {الموظف} إرسالها في {الوقت} وانقطع العمل قبل تسجيل النتيجة. تأكّد من العميل أولاً.',
    m17MsgAgainQuestion: 'هل ترسلها إليه مرة ثانية؟',
    m17MsgSendAgain: 'نعم، أرسلها ثانية',
    m17MsgDoNot: 'لا ترسلها',
    m17MsgLinkMayHaveArrived:
      'ربما وصل الرابط إلى العميل. انقطع العمل قبل تسجيل النتيجة.',
  },
  EN: {
    drCustomerMessageMayHaveArrived:
      'This message may have reached the customer: it began to leave and its result was not recorded. Check with the customer before sending it again.',
    m17MsgCutOff:
      'This message may have reached the customer: {الموظف} began sending it on {الوقت} and the work was cut off before the result was recorded. Check with the customer first.',
    m17MsgAgainQuestion: 'Send it a second time?',
    m17MsgSendAgain: 'Yes, send it again',
    m17MsgDoNot: 'Do not send it',
    m17MsgLinkMayHaveArrived:
      'The link may have reached the customer. The work was cut off before the result was recorded.',
  },
} as const;
