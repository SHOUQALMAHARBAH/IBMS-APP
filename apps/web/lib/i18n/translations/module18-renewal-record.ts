// MODULE 18 — THE RENEWAL OF POLICIES: one renewal’s record and a policy’s end notices.
//
// ⚠️ EVERY ARABIC STRING HERE WAS WRITTEN BY THE ENGINEER (owner decisions 180 and 191) and is to be
// registered for the owner to read and change in `docs/arabic-written-by-engineer.md`.
// ⛔ None of them quotes a legal text: a rule of the law is named by its article.
// ⛔ «تجديد» here is the renewal of a CUSTOMER'S POLICY, never of the office's own licence.
export const MODULE18_RENEWAL_RECORD = {
  AR: {
    // ── the page ──
    m18kHeading: 'تجديد الوثيقة {الوثيقة}',
    m18kHeadingNoNumber: 'تجديد وثيقة لم يُسجَّل رقمها',
    m18kLoadError: 'تعذّر تحميل هذا التجديد — حاول مرة أخرى.',
    m18kNotFound:
      'لم يُعثَر على هذا التجديد. قد يكون الرابط قديماً: افتح قائمة التجديد واختره منها.',
    m18kRefusalAct: 'فتح تجديد وثيقة',
    m18kRetry: 'حاول مرة أخرى',
    m18kActionError: 'تعذّر الحفظ — حاول مرة أخرى.',
    m18kNotRecorded: 'غير مسجَّل',

    // ── the facts ──
    m18kFactEnds: 'تنتهي في',
    m18kEndsIn:
      '{التاريخ} — بقي {المدّة}، منها {العمل} في تقويم عمل المكتب',
    m18kEndsToday: '{التاريخ} — تنتهي اليوم',
    m18kEndsPassed: '{التاريخ} — انتهت منذ {المدّة}',
    m18kPolicyNoNumber: 'وثيقة لم يُسجَّل رقمها',
    m18kFactOpportunity: 'فرصة التجديد',
    m18kOpportunityOpen: 'افتح فرصة التجديد',
    m18kNoOpportunity:
      'لم تُفتَح فرصة لهذا التجديد بعد. تُفتَح في الفحص الليلي القادم.',
    m18kFactStage: 'مرحلة العمل',

    // ── the tabs ──
    m18kTabDates: 'المواعيد والإبلاغ',
    m18kTabRequest: 'طلب التجديد',
    m18kTabTerms: 'ما الذي تغيّر',
    m18kTabOutcome: 'سير التجديد ونتيجته',

    // ── the next step ──
    m18kStepNeedsCode: 'هذه الخطوة يسجّلها من يحمل صلاحية «{الصلاحية}».',

    // ── the law’s two dates ──
    m18kLawHeading: 'موعدا القانون',
    m18kLawIntro:
      'يُحسَب هذان الموعدان رجوعاً من تاريخ انتهاء الوثيقة، من القيم القانونية. الموعد الذي يحدّده المكتب لبدء العمل على التجديد لا يغيّر أيّاً منهما.',
    m18kLawCustomerTerm: 'آخر يوم لإبلاغ العميل برغبة الشركة في التجديد',
    m18kLawInsurerTerm: 'آخر يوم ليصل إشعار التجديد من الشركة',
    m18kLawMonthsBefore: 'عدد الأشهر قبل الانتهاء: {العدد}',
    m18kLawDaysBefore: 'عدد الأيام قبل الانتهاء: {العدد}',
    m18kLawNoFigure:
      'هذه المدّة غير مسجَّلة في القيم القانونية، فلا يُحسَب لها موعد.',
    m18kLawNoEndDate:
      'لا يُحسَب هذا الموعد لأن تاريخ انتهاء الوثيقة غير مسجَّل.',

    // ── the insurer’s renewal notice ──
    m18kInsurerHeading: 'إشعار التجديد من الشركة',
    m18kInsurerLateBy: 'تأخّر {المدّة} عن آخر موعد له.',
    m18kInsurerNeverCameFor: 'مضى على آخر موعد له {المدّة} ولم يُسجَّل.',
    m18kInsurerWishes: 'الشركة راغبة في التجديد',
    m18kInsurerDoesNotWish: 'الشركة غير راغبة في التجديد',
    m18kInsurerNone: 'لم يُسجَّل إشعار من الشركة بعد.',
    m18kInsurerRowArrived: 'وصل في {التاريخ}',
    m18kInsurerRowPremium: 'القسط المعروض: {المبلغ}',
    m18kInsurerRowNoTerms: 'بلا شروط مسجَّلة',
    m18kInsurerRowPaper: 'ورقة الإشعار محفوظة',
    m18kInsurerRowNoPaper: 'بلا ورقة',
    m18kInsurerNeverRewritten:
      'الإشعار المسجَّل لا يُعدَّل: ما يصل بعده يُسجَّل سطراً جديداً.',
    m18kActInsurerNotice: 'سجّل إشعار الشركة',
    m18kFieldReceivedOn: 'يوم وصول الإشعار',
    m18kFieldWishes: 'رغبة الشركة في التجديد',
    m18kWishesYes: 'راغبة في التجديد',
    m18kWishesNo: 'غير راغبة في التجديد',
    m18kFieldPremium: 'القسط المعروض',
    m18kPremiumHint:
      'اكتبه إن ذكر الإشعار شروط التجديد. بلا قسط لا تُحفَظ شروط مع الإشعار.',
    m18kOfferedHeading: 'الشروط المعروضة',
    m18kOfferedIntro:
      'الخانات معبّأة بشروط الوثيقة السارية في آخر يوم لها. غيّر ما غيّرته الشركة، وامسح أو أزل ما لم يعد مشمولاً.',
    m18kFieldDeductible: 'التحمّل المعروض',
    m18kFieldSum: 'مبلغ التأمين: {البند}',
    m18kFieldLimit: 'حدّ التغطية: {البند}',
    m18kPerilsLegend: 'الأخطار المغطّاة في العرض',
    m18kExtensionsLegend: 'التغطيات الإضافية في العرض',
    m18kFieldExclusions: 'الاستثناءات في العرض',
    m18kFieldPaper: 'ورقة الإشعار',

    // ── telling the customer ──
    m18kTellHeading: 'إبلاغ العميل',
    m18kToldOnBy: 'في {التاريخ} · {الوسيلة}',
    m18kEndDateNotTold: 'لم يُسجَّل بعد أن العميل أُبلِغ بتاريخ انتهاء وثيقته.',
    m18kIntentDaysLeft: 'بقي {المدّة} على آخر موعد.',
    m18kIntentLastDayToday: 'اليوم آخر موعد.',
    m18kIntentInsurerCameLate:
      'وصل إشعار الشركة بعد آخر موعد لإبلاغ العميل، فلم يكن إبلاغه في الموعد ممكناً.',
    m18kNoticesHeading: 'ما أُبلِغ به العميل',
    m18kNoticesNone: 'لم يُسجَّل إبلاغ بعد.',
    m18kActTell: 'سجّل إبلاغ العميل',
    m18kActTellEndDate: 'سجّل إبلاغ العميل بتاريخ الانتهاء',
    m18kActTellIntent: 'سجّل إبلاغ العميل برغبة الشركة',
    m18kTellIntentAfterNotice:
      'يُسجَّل إبلاغ العميل برغبة الشركة بعد أن يُسجَّل إشعارها.',
    m18kFieldNoticeKind: 'ما أُبلِغ به العميل',
    m18kFieldToldOn: 'يوم الإبلاغ',
    m18kFieldChannel: 'وسيلة الإبلاغ',
    m18kChoose: 'اختر',

    // ── the renewal request ──
    m18kRequestHeading: 'طلب التجديد',
    m18kRequestIssuesNothing:
      'يعرض النظام هذه الحالة ولا يُصدِر شيئاً من تلقاء نفسه: لا وثيقة ولا تجديد. التجديد يُسجَّل بنتيجته.',
    m18kRequestNothingJudged:
      'تُسجَّل أيام الطلب هنا للعلم، ولا يُستنتَج منها قبول ولا رفض.',
    m18kRequestLawFrom: 'يسري القانون على العقود المبرمة من {التاريخ}.',
    m18kReqLastDayToRequest: 'آخر يوم لتقديم الطلب',
    m18kReqRequestedOn: 'قُدّم الطلب في',
    m18kReqReachedOn: 'وصل إلى الشركة في',
    m18kReqLastDayToRefuse: 'آخر يوم لرفض الشركة',
    m18kReqAnswer: 'ردّ الشركة',
    m18kReqAnswerAccepted: 'قبلت في {التاريخ}',
    m18kReqAnswerRefused: 'رفضت في {التاريخ}',
    m18kReqAnswerNone: 'لا ردّ مسجَّل',
    m18kReqLateRefusal:
      'رفض متأخر: وصل رفض الشركة في {التاريخ}، بعد آخر يوم للرفض.',
    m18kReqAgreedYes: 'نعم',
    m18kReqAgreedNo: 'لا',
    m18kActRequest: 'سجّل أيام طلب التجديد',
    m18kFieldRequestedOn: 'يوم تقديم الطلب',
    m18kFieldReachedOn: 'يوم وصوله إلى الشركة',
    m18kFieldAnswer: 'ردّ الشركة',
    m18kAnswerNone: 'لا ردّ بعد',
    m18kAnswerAccepted: 'قبلت الشركة',
    m18kAnswerRefused: 'رفضت الشركة',
    m18kFieldAnsweredOn: 'يوم ردّ الشركة',
    m18kRequestPanelHint:
      'امسح خانة لتُمحى قيمتها المسجَّلة. ما لا تغيّره يبقى كما هو.',
    m18kRequestNothingChanged:
      'لم تغيّر شيئاً. غيّر خانة ثم احفظ، أو أغلق اللوحة.',

    // ── what changed ──
    m18kTermsHeading: 'شروط الوثيقة والشروط المعروضة',
    m18kTermsColTerm: 'البند',
    m18kTermsColOld: 'السارية في آخر يوم ({التاريخ})',
    m18kTermsColOldNoDate: 'السارية في الوثيقة',
    m18kTermsColOffered: 'المعروضة للتجديد',
    m18kTermsColChange: 'التغيّر',
    m18kTermsNoOffer:
      'لم يُسجَّل بعد إشعار من الشركة فيه شروط التجديد. تظهر هنا شروط الوثيقة السارية وحدها.',
    m18kTermCovered: 'مشمول',
    m18kTermNotCovered: 'غير مشمول',
    m18kTermNothing: 'لا شيء مسجَّل',
    m18kTermsDeductibleAtPlacement:
      'التحمّل والاستثناءات في خانة الوثيقة السارية هي ما اتُّفق عليه عند إصدارها.',
    m18kStatementsHeading: 'ما يستدعي عروضاً جديدة',
    m18kTermsWorsenedSet: 'ساءت شروط الشركة.',
    m18kRiskChangedSet: 'تغيّر الخطر منذ آخر تجديد.',
    m18kNoStatement: 'لم يُسجَّل أن الشروط ساءت ولا أن الخطر تغيّر.',
    m18kFlagTermsWorsened: 'سجّل أن شروط الشركة ساءت',
    m18kFlagRiskChanged: 'سجّل أن الخطر تغيّر',
    m18kFlagsOneWay: 'كلٌّ منهما يُسجَّل مرة واحدة، ولا يُتراجَع عنه من هنا.',
    m18kRemarketingNeeded:
      'ساءت الشروط أو تغيّر الخطر، فتُطلَب عروض جديدة من الشركات.',
    m18kWorseKinds: 'ما ساء من البنود: {البنود}',
    m18kInsurersAsked:
      'وصل طلب العروض إلى {العدد} من الشركات، والمطلوب {الحدّ}.',
    m18kInsurersAskedNoMin:
      'وصل طلب العروض إلى {العدد} من الشركات. الحدّ الأدنى غير مسجَّل في القيم القانونية.',
    m18kRequestQuotationsAt: 'اطلب العروض من فرصة التجديد',
    m18kChainHeading: 'السنوات المتتالية مع الشركة',
    m18kChainYears:
      'عدد السنوات المتتالية مع الشركة نفسها بحسب سجلّات التجديد في المكتب: {العدد}',
    m18kChainStopped: 'توقّف العدّ عند: {السبب}',
    m18kChainExemptLeft:
      'بقي من سنوات إعفاء التأمين الطبي الجماعي {الباقي} من {الحدّ}.',

    // ── moving the case ──
    m18kMoveHeading: 'مرحلة العمل',
    m18kMoveIntro:
      'انقل التجديد إلى مرحلته التالية حين يتقدّم العمل. نهاية التجديد تُسجَّل بنتيجته، لا بنقل المرحلة.',
    m18kMoveTo: 'انقل إلى «{المرحلة}»',
    m18kMoveLast: 'هذه آخر مرحلة قبل النتيجة.',

    // ── the outcome ──
    m18kOutcomeHeading: 'نتيجة التجديد',
    m18kOutcomeNotYet: 'لم تُسجَّل نتيجة بعد.',
    m18kOutcomeFinal: 'النتيجة تُسجَّل مرة واحدة، وبها ينتهي التجديد.',
    m18kFieldOutcome: 'النتيجة',
    m18kOutcomeOptRenewed: 'جُدّدت',
    m18kOutcomeRenewedNames:
      'تُسجَّل مجدَّدةً بالوثيقة الجديدة {الوثيقة}. يقرأ النظام من الوثيقة نفسها أهي مع الشركة نفسها أم مع شركة أخرى.',
    m18kOutcomeRenewedNotOffered:
      '«جُدّدت» تُعرَض بعد أن تصدر الوثيقة الجديدة من فرصة التجديد.',
    m18kFieldLostReason: 'سبب عدم التجديد',
    m18kFieldOutcomeNote: 'ملاحظة',
    m18kOutcomeNoteHintOther: 'اكتب السبب في {الحدّ} أحرف على الأقل.',
    m18kFieldNotRemarketed: 'سبب عدم طلب عروض جديدة',
    m18kNotRemarketedHint:
      'ساءت الشروط أو تغيّر الخطر، ووصل طلب العروض إلى {العدد} من الشركات والمطلوب {الحدّ}. اكتب السبب في {الأحرف} أحرف على الأقل.',
    m18kOutcomeReasonLine: 'السبب: {السبب}',
    m18kOutcomeNoteLine: 'الملاحظة: {الملاحظة}',
    m18kOutcomeNotRemarketedLine: 'سبب عدم طلب عروض جديدة: {السبب}',
    m18kOutcomeByLine: 'سجّلها {الاسم} في {الوقت}',
    m18kOutcomeNewPolicy: 'الوثيقة الجديدة',
    m18kOutcomeOpenRetention: 'افتح حالات الاحتفاظ بالعملاء',
    m18kClosedNoActs: 'انتهى هذا التجديد، فلا يُسجَّل عليه شيء بعد الآن.',

    // ── the policy’s own page ──
    m18kPolicyNoticesHeading: 'إبلاغ العميل بتاريخ انتهاء الوثيقة',
    m18kPolicyNoticesIntro:
      'يُسجَّل هنا أن العميل أُبلِغ بتاريخ انتهاء وثيقته، بأي وسيلة ومتى، سواء طلب خدمة التجديد أم لم يطلبها.',
    m18kPolicyNoticesNone: 'لم يُسجَّل بعد أن العميل أُبلِغ.',
    m18kPolicyNoticesNoEndDate:
      'هذه الوثيقة بلا تاريخ انتهاء مسجَّل، فلا إبلاغ يُسجَّل لها. سجّل تاريخ انتهائها أولاً.',
    m18kPolicyNoticesLoadError:
      'تعذّر تحميل ما أُبلِغ به العميل — حاول مرة أخرى.',
  },
  EN: {
    m18kHeading: 'Renewal of policy {الوثيقة}',
    m18kHeadingNoNumber: 'Renewal of a policy with no recorded number',
    m18kLoadError: 'Could not load this renewal — try again.',
    m18kNotFound:
      'This renewal was not found. The link may be old: open the renewal list and choose it there.',
    m18kRefusalAct: 'open a policy renewal',
    m18kRetry: 'Try again',
    m18kActionError: 'Could not save — try again.',
    m18kNotRecorded: 'Not recorded',

    m18kFactEnds: 'Ends on',
    m18kEndsIn:
      '{التاريخ} — {المدّة} left, {العمل} of them on the office’s working calendar',
    m18kEndsToday: '{التاريخ} — ends today',
    m18kEndsPassed: '{التاريخ} — ended {المدّة} ago',
    m18kPolicyNoNumber: 'A policy with no recorded number',
    m18kFactOpportunity: 'Renewal opportunity',
    m18kOpportunityOpen: 'Open the renewal opportunity',
    m18kNoOpportunity:
      'No opportunity has been opened for this renewal yet. It is opened by the next nightly sweep.',
    m18kFactStage: 'Working stage',

    m18kTabDates: 'Dates and notices',
    m18kTabRequest: 'Renewal request',
    m18kTabTerms: 'What changed',
    m18kTabOutcome: 'Progress and outcome',

    m18kStepNeedsCode:
      'This step is recorded by a holder of the “{الصلاحية}” permission.',

    m18kLawHeading: 'The law’s two dates',
    m18kLawIntro:
      'Both dates are counted backwards from the policy’s end date, from the legal values. The day the office sets for starting work on a renewal moves neither.',
    m18kLawCustomerTerm:
      'Last day to tell the customer that the insurer wishes to renew',
    m18kLawInsurerTerm: 'Last day for the insurer’s renewal notice to arrive',
    m18kLawMonthsBefore: 'Months before the end: {العدد}',
    m18kLawDaysBefore: 'Days before the end: {العدد}',
    m18kLawNoFigure:
      'This period is not in the legal values, so no date is counted for it.',
    m18kLawNoEndDate:
      'This date is not counted because the policy’s end date is not recorded.',

    m18kInsurerHeading: 'The insurer’s renewal notice',
    m18kInsurerLateBy: '{المدّة} after its last day.',
    m18kInsurerNeverCameFor:
      '{المدّة} have passed since its last day and none is recorded.',
    m18kInsurerWishes: 'The insurer wishes to renew',
    m18kInsurerDoesNotWish: 'The insurer does not wish to renew',
    m18kInsurerNone: 'No notice from the insurer is recorded yet.',
    m18kInsurerRowArrived: 'Arrived on {التاريخ}',
    m18kInsurerRowPremium: 'Premium offered: {المبلغ}',
    m18kInsurerRowNoTerms: 'No terms recorded',
    m18kInsurerRowPaper: 'The notice’s paper is held',
    m18kInsurerRowNoPaper: 'No paper',
    m18kInsurerNeverRewritten:
      'A recorded notice is never edited: what arrives after it is a new line.',
    m18kActInsurerNotice: 'Record the insurer’s notice',
    m18kFieldReceivedOn: 'The day the notice arrived',
    m18kFieldWishes: 'The insurer’s wish to renew',
    m18kWishesYes: 'Wishes to renew',
    m18kWishesNo: 'Does not wish to renew',
    m18kFieldPremium: 'Premium offered',
    m18kPremiumHint:
      'Enter it if the notice states renewal terms. With no premium, no terms are kept with the notice.',
    m18kOfferedHeading: 'The offered terms',
    m18kOfferedIntro:
      'The boxes hold the policy’s terms in force on its last day. Change what the insurer changed, and clear or untick what is no longer covered.',
    m18kFieldDeductible: 'Deductible offered',
    m18kFieldSum: 'Sum insured: {البند}',
    m18kFieldLimit: 'Limit of cover: {البند}',
    m18kPerilsLegend: 'Covered perils in the offer',
    m18kExtensionsLegend: 'Extensions of cover in the offer',
    m18kFieldExclusions: 'Exclusions in the offer',
    m18kFieldPaper: 'The notice’s paper',

    m18kTellHeading: 'Telling the customer',
    m18kToldOnBy: 'on {التاريخ} · {الوسيلة}',
    m18kEndDateNotTold:
      'It is not recorded yet that the customer was told when his policy ends.',
    m18kIntentDaysLeft: '{المدّة} left to the last day.',
    m18kIntentLastDayToday: 'Today is the last day.',
    m18kIntentInsurerCameLate:
      'The insurer’s notice arrived after the last day for telling the customer, so telling him in time was not possible.',
    m18kNoticesHeading: 'What the customer was told',
    m18kNoticesNone: 'Nothing is recorded yet.',
    m18kActTell: 'Record telling the customer',
    m18kActTellEndDate: 'Record telling the customer the end date',
    m18kActTellIntent: 'Record telling the customer the insurer’s wish',
    m18kTellIntentAfterNotice:
      'Telling the customer the insurer’s wish is recorded after its notice is recorded.',
    m18kFieldNoticeKind: 'What the customer was told',
    m18kFieldToldOn: 'The day he was told',
    m18kFieldChannel: 'How he was told',
    m18kChoose: 'Choose',

    m18kRequestHeading: 'The renewal request',
    m18kRequestIssuesNothing:
      'The system shows this state and issues nothing by itself: no policy and no renewal. A renewal is recorded by its outcome.',
    m18kRequestNothingJudged:
      'The days of the request are recorded here for the record; no acceptance or refusal is derived from them.',
    m18kRequestLawFrom: 'The law applies to contracts made from {التاريخ}.',
    m18kReqLastDayToRequest: 'Last day to make the request',
    m18kReqRequestedOn: 'Requested on',
    m18kReqReachedOn: 'Reached the insurer on',
    m18kReqLastDayToRefuse: 'Last day for the insurer to refuse',
    m18kReqAnswer: 'The insurer’s answer',
    m18kReqAnswerAccepted: 'Accepted on {التاريخ}',
    m18kReqAnswerRefused: 'Refused on {التاريخ}',
    m18kReqAnswerNone: 'No answer recorded',
    m18kReqLateRefusal:
      'A late refusal: the insurer’s refusal arrived on {التاريخ}, after the last day to refuse.',
    m18kReqAgreedYes: 'Yes',
    m18kReqAgreedNo: 'No',
    m18kActRequest: 'Record the days of the renewal request',
    m18kFieldRequestedOn: 'The day the request was made',
    m18kFieldReachedOn: 'The day it reached the insurer',
    m18kFieldAnswer: 'The insurer’s answer',
    m18kAnswerNone: 'No answer yet',
    m18kAnswerAccepted: 'The insurer accepted',
    m18kAnswerRefused: 'The insurer refused',
    m18kFieldAnsweredOn: 'The day the insurer answered',
    m18kRequestPanelHint:
      'Clear a box to erase its recorded value. What you do not change stays as it is.',
    m18kRequestNothingChanged:
      'You changed nothing. Change a box and save, or close the panel.',

    m18kTermsHeading: 'The policy’s terms and the offered ones',
    m18kTermsColTerm: 'Term',
    m18kTermsColOld: 'In force on the last day ({التاريخ})',
    m18kTermsColOldNoDate: 'In force on the policy',
    m18kTermsColOffered: 'Offered for the renewal',
    m18kTermsColChange: 'Change',
    m18kTermsNoOffer:
      'No notice from the insurer carrying renewal terms is recorded yet. Only the policy’s terms in force are shown.',
    m18kTermCovered: 'Covered',
    m18kTermNotCovered: 'Not covered',
    m18kTermNothing: 'Nothing recorded',
    m18kTermsDeductibleAtPlacement:
      'The deductible and exclusions in the in-force column are those agreed when the policy was issued.',
    m18kStatementsHeading: 'What asks for new quotations',
    m18kTermsWorsenedSet: 'The insurer’s terms got worse.',
    m18kRiskChangedSet: 'The risk changed since the last renewal.',
    m18kNoStatement:
      'It is not recorded that the terms got worse or that the risk changed.',
    m18kFlagTermsWorsened: 'Record that the insurer’s terms got worse',
    m18kFlagRiskChanged: 'Record that the risk changed',
    m18kFlagsOneWay: 'Each is recorded once and is not undone from here.',
    m18kRemarketingNeeded:
      'The terms got worse or the risk changed, so new quotations are asked of insurers.',
    m18kWorseKinds: 'The terms that got worse: {البنود}',
    m18kInsurersAsked:
      'The request for quotations reached {العدد} insurers; {الحدّ} are asked for.',
    m18kInsurersAskedNoMin:
      'The request for quotations reached {العدد} insurers. The minimum is not in the legal values.',
    m18kRequestQuotationsAt: 'Ask for quotations from the renewal opportunity',
    m18kChainHeading: 'Consecutive years with the insurer',
    m18kChainYears:
      'Consecutive years with the same insurer, by this office’s renewal records: {العدد}',
    m18kChainStopped: 'The count stops at: {السبب}',
    m18kChainExemptLeft:
      '{الباقي} of {الحدّ} years of the group medical exemption are left.',

    m18kMoveHeading: 'Working stage',
    m18kMoveIntro:
      'Move the renewal to its next stage as the work goes on. A renewal ends by its outcome, not by moving its stage.',
    m18kMoveTo: 'Move to “{المرحلة}”',
    m18kMoveLast: 'This is the last stage before the outcome.',

    m18kOutcomeHeading: 'Outcome of the renewal',
    m18kOutcomeNotYet: 'No outcome is recorded yet.',
    m18kOutcomeFinal: 'The outcome is recorded once, and it ends the renewal.',
    m18kFieldOutcome: 'Outcome',
    m18kOutcomeOptRenewed: 'Renewed',
    m18kOutcomeRenewedNames:
      'It is recorded as renewed by the new policy {الوثيقة}. The system reads from that policy whether it is with the same insurer or another.',
    m18kOutcomeRenewedNotOffered:
      '“Renewed” is offered once the new policy is issued from the renewal opportunity.',
    m18kFieldLostReason: 'Why it was not renewed',
    m18kFieldOutcomeNote: 'Note',
    m18kOutcomeNoteHintOther: 'Write the reason in at least {الحدّ} characters.',
    m18kFieldNotRemarketed: 'Why new quotations were not asked for',
    m18kNotRemarketedHint:
      'The terms got worse or the risk changed, and the request reached {العدد} insurers where {الحدّ} are asked for. Write the reason in at least {الأحرف} characters.',
    m18kOutcomeReasonLine: 'Reason: {السبب}',
    m18kOutcomeNoteLine: 'Note: {الملاحظة}',
    m18kOutcomeNotRemarketedLine:
      'Why new quotations were not asked for: {السبب}',
    m18kOutcomeByLine: 'Recorded by {الاسم} on {الوقت}',
    m18kOutcomeNewPolicy: 'The new policy',
    m18kOutcomeOpenRetention: 'Open the customer retention cases',
    m18kClosedNoActs:
      'This renewal has ended, so nothing more is recorded on it.',

    m18kPolicyNoticesHeading: 'Telling the customer when the policy ends',
    m18kPolicyNoticesIntro:
      'Recorded here: that the customer was told when his policy ends, by which channel and when, whether or not he asked for the renewal service.',
    m18kPolicyNoticesNone:
      'It is not recorded yet that the customer was told.',
    m18kPolicyNoticesNoEndDate:
      'This policy has no recorded end date, so no notice is recorded for it. Record its end date first.',
    m18kPolicyNoticesLoadError:
      'Could not load what the customer was told — try again.',
  },
} as const;
