/**
 * MODULE 13 part 2 — sharing a commission with another licensed broker: his account, his statement, his payments,
 * and the policies an agreement shares the commission of.
 *
 * Every Arabic sentence here is the engineer's (owner decisions 180 and 191) and is registered in
 * `docs/arabic-written-by-engineer.md` §٧٧. The commission a partner takes his part of is «العمولة المقبوضة»
 * everywhere (owner decision 250/5).
 */
export const MODULE13_SHARES = {
  AR: {
    m13sNav: 'حصص الوسطاء الشركاء',
    m13sIntro:
      'ما يستحقه كل وسيط يشاركك في وثيقة، من العمولة المقبوضة، وما دفعته له وما بقي.',
    m13sAct: 'عرض حصص الوسطاء الشركاء',
    m13sLoadError: 'تعذّر تحميل حصص الوسطاء الشركاء. أعد المحاولة.',
    m13sActFailed: 'لم يُحفظ شيء. أعد المحاولة.',
    m13sEmpty: 'لا وسيط شريك بعد.',
    m13sEmptyNext:
      'سجّل اتفاقية وساطة مشتركة وعليها نسبة كل وسيط، ثم اختر الوثيقة التي تقسم عمولتها.',
    m13sOpenAgreements: 'افتح اتفاقيات الوساطة المشتركة',
    m13sBack: 'العودة إلى الوسطاء الشركاء',
    m13sOwed: 'حصته من العمولة المقبوضة',
    m13sPaid: 'دُفع له',
    m13sLeft: 'الباقي له',
    m13sLeftToAll: 'الباقي للوسطاء الشركاء',
    m13sOwedToAll: 'حصصهم من العمولة المقبوضة',
    m13sPaidToAll: 'دُفع لهم',
    m13sGiveBackOfAll: 'يعيدونه للمكتب',
    m13sGiveBackOwed: 'يعيده للمكتب',
    m13sReceived: 'العمولة المقبوضة قبل الضريبة',
    m13sOfficeShare: 'حصة المكتب منها',
    m13sWithoutInvoice: 'دفعات بلا فاتورة منه',
    m13sPolicies: 'عدد الوثائق: {العدد}',
    m13sOpenStatement: 'افتح الكشف',
    m13sStatement: 'كشف وسيط شريك',
    m13sStatementOf: 'كشف {الوسيط}',
    m13sLicence: 'رقم الترخيص',
    m13sTaxNumber: 'رقمه الضريبي',
    m13sTaxNumberHint: 'أرقام فقط، كما على فاتورته.',
    m13sTaxNumberEdit: 'سجّل رقمه الضريبي',
    m13sTaxNumberChange: 'غيّر رقمه الضريبي',
    m13sSaved: 'حُفظ.',
    m13sRowsEmpty: 'لا حركة في هذا الكشف بعد.',
    m13sRowsEmptyNext:
      'تظهر حصته هنا يوم تقبض العمولة من شركة التأمين، بحسب ما وصل منها.',
    m13sSearch: 'ابحث برقم الوثيقة أو السند أو المرجع',
    m13sColMovement: 'الحركة',
    m13sColFrom: 'الوثيقة',
    m13sColChange: 'أثرها على ما له',
    m13sColBalance: 'الباقي له بعدها',
    m13sColInvoice: 'فاتورته',
    m13sKind_DUE: 'حصته من عمولة قُبضت',
    m13sKind_REVERSED: 'رجوع حصة بعد رجوع عمولتها',
    m13sKind_PARTNER_SHARE_PAID: 'دفعة له',
    m13sKind_PARTNER_SHARE_PAID_RETURNED: 'رجوع دفعة له',
    m13sKind_PARTNER_SHARE_GIVEN_BACK: 'مبلغ أعاده للمكتب',
    m13sKind_PARTNER_SHARE_GIVEN_BACK_CANCELLED: 'إلغاء مبلغ أعاده للمكتب',
    m13sPercentOf: '{النسبة}٪ من {المبلغ}',
    m13sOfficeKeeps: 'للمكتب {المبلغ}',
    m13sSettlement: 'من التسوية {الرقم}',
    m13sVoucher: 'السند {الرقم}',
    m13sCancelled: 'أُلغي سندها',
    m13sReturned: 'رجع شيكها',
    m13sWaits: 'طُلب إلغاء سندها',
    m13sPay: 'سجّل دفعة له',
    m13sPayIntro:
      'الباقي له الآن {المبلغ}. تُدفع من مال المكتب، لا من حساب الأمانة، ويصدر لها سند صرف مرقّم.',
    m13sAmount: 'المبلغ',
    m13sPayDay: 'يوم الدفع',
    m13sPaidDone: 'سُجّلت الدفعة، ورقم سندها {الرقم}.',
    m13sGaveBack: 'سجّل ما أعاده',
    m13sGaveBackIntro:
      'رجعت عمولة بعد أن دفعت حصته منها، فعليه للمكتب {المبلغ}. سجّل ما وصلك منه.',
    m13sGaveBackDay: 'يوم وصوله',
    m13sGaveBackDone: 'سُجّل المبلغ، ورقم سنده {الرقم}.',
    m13sHasInvoice: 'أصدر لنا فاتورة عن هذه الدفعة في نظام الفوترة الوطني',
    m13sInvoiceRecord: 'سجّل فاتورته',
    m13sInvoiceNumber: 'رقم الفاتورة',
    m13sInvoiceDay: 'تاريخ الفاتورة',
    m13sInvoiceTax: 'الضريبة المكتوبة عليها',
    m13sInvoiceTaxHint:
      'تُحفظ مع الدفعة للرجوع إليها، ولا تزيد حصته. اتركها فارغة إن لم تكن عليها ضريبة.',
    m13sInvoiceFile: 'ملف الفاتورة',
    m13sInvoiceOpen: 'افتح الملف',
    m13sInvoiceLine: 'رقمها {الرقم}، بتاريخ {التاريخ}',
    m13sInvoiceTaxLine: 'الضريبة {المبلغ}',
    m13sInvoiceNone: 'لم تُسجَّل',
    m13sInvoiceDone: 'سُجّلت فاتورته مع الدفعة.',
    m13sNotifOwed: 'وسطاء شركاء لهم حصة لم تُدفع بعد: التأمينات العامة',
    m13sNotifOwedLife: 'وسطاء شركاء لهم حصة لم تُدفع بعد: تأمينات الحياة',
    m13sHomeAct: 'ادفع حصته',
    // the agreement
    m13sPartnerPick: 'الوسيط الشريك',
    m13sPartnerNew: 'وسيط جديد',
    m13sPartnerPickHint: 'إن سجّلتَه من قبل فاختره، ليبقى حسابه في كشف واحد.',
    m13sSignedOn: 'يوم توقيع الاتفاقية',
    m13sSignedOnHint: 'التاريخ المكتوب على الاتفاقية الموقّعة.',
    m13sSplitRule:
      'تُقسم العمولة المقبوضة بهاتين النسبتين، ومجموعهما مئة. اتركهما فارغتين إن لم تتّفقا على قسمة.',
    m13sSplitFixed:
      'صدرت وثيقة على هذه الاتفاقية، فلا تتغيّر نسبتاها ولا يوم توقيعها. لتغيير القسمة سجّل اتفاقية جديدة بتاريخ لاحق.',
    m13sSignedLine: 'وُقّعت في {التاريخ}',
    m13sPoliciesShared: 'الوثائق التي تُقسم عمولتها على هذه الاتفاقية',
    m13sNoPolicyShared: 'لا وثيقة بعد.',
    m13sSharePolicy: 'اقسم عمولة وثيقة',
    m13sNeedsSigned: 'لتقسم عمولة وثيقة أكمل أولاً: {الناقص}.',
    m13sNeedsPaper: 'الاتفاقية الموقّعة',
    m13sNeedsDay: 'يوم توقيعها',
    m13sNeedsSplit: 'النسبتان',
    m13sShareIntro:
      'ما يُقبض من عمولة هذه الوثيقة يُقسم: لمكتبك {لنا}٪ وللوسيط {الوسيط} {لهم}٪. وتبقى العمولة كلها مستحقة لمكتبك على شركة التأمين.',
    m13sPolicy: 'الوثيقة',
    m13sPolicyOption: '{الوثيقة}، {الفرع}',
    m13sPolicyNoNumber: 'وثيقة لم يصل رقمها',
    m13sPolicyNotIssued: 'لم تصدر بعد',
    m13sPolicySharedAlready:
      'عمولة هذه الوثيقة تُقسم على اتفاقية أخرى. إن لم تصدر الوثيقة بعد حلّت هذه مكانها، وإن صدرت فمن يوم توقيع هذه.',
    m13sNoPolicyToShare: 'لا وثيقة أخرى لهذا العميل مع شركة التأمين هذه.',
    m13sPoliciesLoadError: 'تعذّر تحميل وثائق هذا العميل. أعد المحاولة.',
    m13sShareDone: 'تُقسم عمولة الوثيقة من الآن على هذه الاتفاقية.',
    m13sGovernsFrom: 'لما يُقبض من {التاريخ}',
    m13sGovernsAll: 'لكل عمولة الوثيقة',
    m13sWithdraw: 'أزِلها',
    m13sWithdrawQuestion: 'لا تُقسم عمولة هذه الوثيقة بعد ذلك.',
    m13sWithdrawYes: 'نعم، أزِلها',
    m13sWithdrawDone: 'أُزيلت الوثيقة من الاتفاقية.',
    // on the policy
    m13sCardTitle: 'عمولة مشتركة مع وسيط آخر',
    m13sCardLine: 'لمكتبك {لنا}٪، وللوسيط {الوسيط} {لهم}٪',
    m13sCardReceived: 'قُبض من العمولة قبل الضريبة',
    m13sCardHis: 'حصة الوسيط الشريك',
    m13sCardOurs: 'حصة المكتب',
    m13sCardOpenPartner: 'افتح كشف الوسيط',
    // cheques, papers, the trail and the ledger
    m13sPayeePartner: 'وسيط شريك',
    m13sPayeePick: 'اختر الوسيط الشريك',
    m13sPurposePaid: 'دفع حصة وسيط شريك',
    m13sPurposeBack: 'حصة أعادها وسيط شريك',
    m13sMovPaidBack: 'رجوع حصة دُفعت لوسيط شريك',
    m13sMovBackCancelled: 'إلغاء إعادة حصة من وسيط شريك',
    m13sSidePartner: 'وسيط شريك',
    m13sKindPartner: 'وسيط شريك',
    m13sKindSplit: 'قسمة عمولة وثيقة',
    m13sKindShare: 'حصة وسيط شريك',
    m13sKindPayment: 'دفعة لوسيط شريك',
    m14lEvent_PARTNER_SHARE_OWED: 'حصة وسيط شريك من عمولة مقبوضة',
    m14lEvent_PARTNER_SHARE_CORRECTED: 'تصحيح حصة وسيط شريك',
    m14lEvent_PARTNER_SHARE_PAID: 'دفع حصة وسيط شريك',
    m14lEvent_PARTNER_SHARE_PAID_RETURNED: 'رجوع حصة دُفعت لوسيط شريك',
    m14lEvent_PARTNER_SHARE_GIVEN_BACK: 'حصة أعادها وسيط شريك',
    m14lEvent_PARTNER_SHARE_GIVEN_BACK_CANCELLED:
      'إلغاء إعادة حصة من وسيط شريك',
    // refusals
    m13sDrNotWhole:
      'النسبتان معاً مئة بالمئة، وكل واحدة منهما أكبر من صفر. صحّحهما.',
    m13sDrFixed:
      'صدرت وثيقة على هذه الاتفاقية، فلا تتغيّر قسمتها. سجّل اتفاقية جديدة موقّعة بتاريخ لاحق.',
    m13sDrInUse:
      'تُقسم عمولة وثيقة على هذه الاتفاقية، فيبقى لها يوم توقيعها ونسبتان مجموعهما مئة.',
    m13sDrSignedLater:
      'يوم التوقيع لم يأتِ بعد. اكتب التاريخ الذي على الاتفاقية.',
    m13sDrNeedsSigned:
      'لا تُقسم العمولة إلا على اتفاقية موقّعة: أرفق ورقتها، واكتب يوم توقيعها ونسبتيها.',
    m13sDrPolicyOfAnother:
      'هذه الاتفاقية عن عميل واحد مع شركة تأمين واحدة، والوثيقة ليست لهما. اختر وثيقة أخرى.',
    m13sDrAlready: 'عمولة هذه الوثيقة تُقسم على هذه الاتفاقية من قبل.',
    m13sDrLater:
      'صدرت الوثيقة على اتفاقية أخرى. لا تغيّر قسمتها إلا اتفاقية موقّعة بعدها بتاريخ لاحق.',
    m13sDrIssued:
      'صدرت الوثيقة، فتبقى قسمتها حتى توقّعا اتفاقية جديدة بتاريخ لاحق.',
    m13sDrMore: 'الباقي {الباقي}، والمبلغ الذي كتبته أكبر منه.',
    m13sDrThatDay:
      'كان المستحق له في ذلك اليوم {المستحق}. تستحق حصته يوم تُقبض العمولة، لا قبله.',
    m13sDrNothingBack: 'ليس على هذا الوسيط شيء يعيده في هذا النوع من التأمين.',
    m13sDrCheque:
      'لا شيك بهذا الرقم كُتب لهذا الوسيط بمبلغ {المبلغ}. سجّله أولاً في صفحة الشيكات.',
    m13sDrSameReference:
      'لهذا الوسيط حركة مسجّلة بالمرجع نفسه. راجع كشفه قبل أن تسجّل غيرها.',
    m13sDrInvoiceTwice: 'سُجّلت فاتورة هذه الدفعة من قبل.',
    m13sDrPaymentCancelled: 'أُلغي سند هذه الدفعة، فلا فاتورة عنها.',
  },
  EN: {
    m13sNav: 'Partner brokers’ shares',
    m13sIntro:
      'What each broker who shares a policy with you is owed of the commission received, what you paid him and what is left.',
    m13sAct: 'view partner brokers’ shares',
    m13sLoadError:
      'The partner brokers’ shares could not be loaded. Try again.',
    m13sActFailed: 'Nothing was saved. Try again.',
    m13sEmpty: 'No partner broker yet.',
    m13sEmptyNext:
      'Record a co-brokerage agreement with each broker’s percentage, then choose the policy whose commission it shares.',
    m13sOpenAgreements: 'Open the co-brokerage agreements',
    m13sBack: 'Back to the partner brokers',
    m13sOwed: 'His share of the commission received',
    m13sPaid: 'Paid to him',
    m13sLeft: 'Left for him',
    m13sLeftToAll: 'Left for the partner brokers',
    m13sOwedToAll: 'Their shares of the commission received',
    m13sPaidToAll: 'Paid to them',
    m13sGiveBackOfAll: 'They give back to the office',
    m13sGiveBackOwed: 'He gives back to the office',
    m13sReceived: 'Commission received, before tax',
    m13sOfficeShare: 'The office’s share of it',
    m13sWithoutInvoice: 'Payments with no invoice from him',
    m13sPolicies: 'Policies: {العدد}',
    m13sOpenStatement: 'Open the statement',
    m13sStatement: 'Statement of a partner broker',
    m13sStatementOf: 'Statement of {الوسيط}',
    m13sLicence: 'Licence number',
    m13sTaxNumber: 'His tax number',
    m13sTaxNumberHint: 'Digits only, as on his invoice.',
    m13sTaxNumberEdit: 'Record his tax number',
    m13sTaxNumberChange: 'Change his tax number',
    m13sSaved: 'Saved.',
    m13sRowsEmpty: 'No movement on this statement yet.',
    m13sRowsEmptyNext:
      'His share appears here on the day the commission comes from the insurer, in proportion to what came.',
    m13sSearch: 'Search by policy, voucher or reference',
    m13sColMovement: 'Movement',
    m13sColFrom: 'Policy',
    m13sColChange: 'Its effect on what he is owed',
    m13sColBalance: 'Left for him after it',
    m13sColInvoice: 'His invoice',
    m13sKind_DUE: 'His share of a commission received',
    m13sKind_REVERSED: 'A share taken back with its commission',
    m13sKind_PARTNER_SHARE_PAID: 'A payment to him',
    m13sKind_PARTNER_SHARE_PAID_RETURNED: 'A payment to him that came back',
    m13sKind_PARTNER_SHARE_GIVEN_BACK: 'An amount he gave back to the office',
    m13sKind_PARTNER_SHARE_GIVEN_BACK_CANCELLED:
      'An amount he gave back, cancelled',
    m13sPercentOf: '{النسبة}% of {المبلغ}',
    m13sOfficeKeeps: '{المبلغ} to the office',
    m13sSettlement: 'From settlement {الرقم}',
    m13sVoucher: 'Voucher {الرقم}',
    m13sCancelled: 'Its voucher was cancelled',
    m13sReturned: 'Its cheque was returned',
    m13sWaits: 'Cancelling its voucher was asked for',
    m13sPay: 'Record a payment to him',
    m13sPayIntro:
      '{المبلغ} is left for him now. It is paid from the office’s own money, not from the trust account, on a numbered payment voucher.',
    m13sAmount: 'Amount',
    m13sPayDay: 'Day of payment',
    m13sPaidDone: 'The payment is recorded; its voucher is {الرقم}.',
    m13sGaveBack: 'Record what he gave back',
    m13sGaveBackIntro:
      'A commission went back after his share of it was paid, so he owes the office {المبلغ}. Record what came from him.',
    m13sGaveBackDay: 'Day it came',
    m13sGaveBackDone: 'The amount is recorded; its voucher is {الرقم}.',
    m13sHasInvoice:
      'He issued us an invoice for this payment in the national e-invoicing system',
    m13sInvoiceRecord: 'Record his invoice',
    m13sInvoiceNumber: 'Invoice number',
    m13sInvoiceDay: 'Invoice date',
    m13sInvoiceTax: 'The tax written on it',
    m13sInvoiceTaxHint:
      'Kept with the payment for reference; it does not add to his share. Leave it empty when there is no tax on it.',
    m13sInvoiceFile: 'Invoice file',
    m13sInvoiceOpen: 'Open the file',
    m13sInvoiceLine: 'Number {الرقم}, dated {التاريخ}',
    m13sInvoiceTaxLine: 'Tax {المبلغ}',
    m13sInvoiceNone: 'Not recorded',
    m13sInvoiceDone: 'His invoice is recorded with the payment.',
    m13sNotifOwed:
      'Partner brokers whose share is not paid yet: general insurance',
    m13sNotifOwedLife:
      'Partner brokers whose share is not paid yet: life insurance',
    m13sHomeAct: 'Pay his share',
    m13sPartnerPick: 'The partner broker',
    m13sPartnerNew: 'A new broker',
    m13sPartnerPickHint:
      'If you have recorded him before, choose him, so that his account stays in one statement.',
    m13sSignedOn: 'Day the agreement was signed',
    m13sSignedOnHint: 'The date written on the signed agreement.',
    m13sSplitRule:
      'The commission received is split by these two percentages, which come to a hundred. Leave both empty if you agreed on no split.',
    m13sSplitFixed:
      'A policy is issued under this agreement, so its percentages and its signing day do not change. To change the split, record a new agreement with a later date.',
    m13sSignedLine: 'Signed on {التاريخ}',
    m13sPoliciesShared: 'Policies whose commission this agreement splits',
    m13sNoPolicyShared: 'No policy yet.',
    m13sSharePolicy: 'Split the commission of a policy',
    m13sNeedsSigned:
      'To split the commission of a policy, complete first: {الناقص}.',
    m13sNeedsPaper: 'the signed agreement',
    m13sNeedsDay: 'its signing day',
    m13sNeedsSplit: 'the two percentages',
    m13sShareIntro:
      'What is received of this policy’s commission is split: {لنا}% to your office and {لهم}% to {الوسيط}. The insurer still owes the whole commission to your office.',
    m13sPolicy: 'Policy',
    m13sPolicyOption: '{الوثيقة}, {الفرع}',
    m13sPolicyNoNumber: 'A policy whose number has not come',
    m13sPolicyNotIssued: 'not issued yet',
    m13sPolicySharedAlready:
      'Another agreement splits this policy’s commission. If the policy is not issued yet, this one takes its place; if it is, from the day this one was signed.',
    m13sNoPolicyToShare: 'This customer has no other policy with this insurer.',
    m13sPoliciesLoadError:
      'This customer’s policies could not be loaded. Try again.',
    m13sShareDone:
      'The commission of the policy is split under this agreement from now on.',
    m13sGovernsFrom: 'For what is received from {التاريخ}',
    m13sGovernsAll: 'For the whole commission of the policy',
    m13sWithdraw: 'Take it off',
    m13sWithdrawQuestion:
      'The commission of this policy is not split after that.',
    m13sWithdrawYes: 'Yes, take it off',
    m13sWithdrawDone: 'The policy was taken off the agreement.',
    m13sCardTitle: 'A commission shared with another broker',
    m13sCardLine: '{لنا}% to your office and {لهم}% to {الوسيط}',
    m13sCardReceived: 'Commission received, before tax',
    m13sCardHis: 'The partner broker’s share',
    m13sCardOurs: 'The office’s share',
    m13sCardOpenPartner: 'Open the broker’s statement',
    m13sPayeePartner: 'A partner broker',
    m13sPayeePick: 'Choose the partner broker',
    m13sPurposePaid: 'Payment of a partner broker’s share',
    m13sPurposeBack: 'A share a partner broker gave back',
    m13sMovPaidBack: 'A share paid to a partner broker that came back',
    m13sMovBackCancelled: 'A share given back by a partner broker, cancelled',
    m13sSidePartner: 'Partner broker',
    m13sKindPartner: 'Partner broker',
    m13sKindSplit: 'Split of a policy’s commission',
    m13sKindShare: 'A partner broker’s share',
    m13sKindPayment: 'A payment to a partner broker',
    m14lEvent_PARTNER_SHARE_OWED:
      'A partner broker’s share of a commission received',
    m14lEvent_PARTNER_SHARE_CORRECTED: 'A partner broker’s share, corrected',
    m14lEvent_PARTNER_SHARE_PAID: 'A partner broker’s share paid',
    m14lEvent_PARTNER_SHARE_PAID_RETURNED:
      'A share paid to a partner broker that came back',
    m14lEvent_PARTNER_SHARE_GIVEN_BACK: 'A share a partner broker gave back',
    m14lEvent_PARTNER_SHARE_GIVEN_BACK_CANCELLED:
      'A share given back by a partner broker, undone',
    m13sDrNotWhole:
      'The two percentages come to a hundred, and each is above zero. Correct them.',
    m13sDrFixed:
      'A policy is issued under this agreement, so its split does not change. Record a new agreement signed on a later day.',
    m13sDrInUse:
      'This agreement splits the commission of a policy, so it keeps its signing day and two percentages that come to a hundred.',
    m13sDrSignedLater:
      'The signing day has not come yet. Write the date that is on the agreement.',
    m13sDrNeedsSigned:
      'A commission is split only by a signed agreement: attach its paper, and write its signing day and its two percentages.',
    m13sDrPolicyOfAnother:
      'This agreement is about one customer with one insurer, and the policy is not theirs. Choose another policy.',
    m13sDrAlready:
      'This agreement splits the commission of this policy already.',
    m13sDrLater:
      'The policy is issued under another agreement. Only one signed on a later day changes its split.',
    m13sDrIssued:
      'The policy is issued, so its split stays until you both sign a new agreement with a later date.',
    m13sDrMore: '{الباقي} is left, and the amount you wrote is more.',
    m13sDrThatDay:
      '{المستحق} was owed to him on that day. His share is due on the day the commission is received, not before.',
    m13sDrNothingBack:
      'This broker has nothing to give back in this type of insurance.',
    m13sDrCheque:
      'No cheque with this number was written to this broker for {المبلغ}. Record it first on the cheques page.',
    m13sDrSameReference:
      'A movement with this reference is recorded for this broker already. Check his statement before recording another.',
    m13sDrInvoiceTwice: 'The invoice of this payment is recorded already.',
    m13sDrPaymentCancelled:
      'The voucher of this payment was cancelled, so it has no invoice.',
  },
} as const;
