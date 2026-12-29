// MODULE 11 — the official impact-assessment form, the breach clocks, and the edits of ROPA and continuity plans.
//
// ⚠️ EVERY ARABIC STRING HERE WAS WRITTEN BY THE ENGINEER (owner decisions 180 and 191) and is
// registered for the owner to read and change in `docs/arabic-written-by-engineer.md` §٧٠, except
// what a comment names as quoted.
export const MODULE11_DPIA = {
  AR: {
    navDpiaAssessments: 'تقييم أثر حماية البيانات',
    incRegulatorDataProtectionUnit: 'وحدة حماية البيانات',
    m11dDiscoveredAtLabel: 'يوم اكتشاف الحادثة وساعته',
    m11dDiscoveredAtHint: 'من هذه الساعة تُحسب مهلتا الإبلاغ.',
    m11dBreachHeading: 'إبلاغ الأشخاص المعنيين ووحدة حماية البيانات',
    m11dDiscoveredAt: 'اكتُشفت في',
    m11dNoDiscovery: 'لم تُسجَّل ساعة اكتشاف هذه الحادثة، فلا مهلة تُحسب لها.',
    m11dDiscoverySave: 'سجّل ساعة الاكتشاف',
    m11dHarmQuestion: 'هل يُحتمل أن يقع ضرر جسيم على الأشخاص المعنيين؟',
    m11dHarmYes: 'نعم، ضرر جسيم محتمل',
    m11dHarmNo: 'لا، ضرر جسيم غير محتمل',
    m11dHarmUnanswered: 'لم يُجب أحد عن هذا السؤال بعد.',
    m11dHarmWaiting:
      'المهلتان تنتظران هذا الجواب. هذان الموعدان يسريان إذا كان الضرر الجسيم محتملاً.',
    m11dHarmNotLikely:
      'الجواب المسجَّل أن الضرر الجسيم غير محتمل، فلا مهلة تُحسب. إذا تغيّر الأمر فسجّل جواباً جديداً.',
    m11dHarmReason: 'سبب الجواب',
    m11dHarmReasonHint: 'عشرة أحرف على الأقل.',
    m11dHarmSave: 'سجّل الجواب',
    m11dHarmChange: 'سجّل جواباً جديداً',
    m11dHarmChoose: 'اختر الجواب',
    m11dClockSource:
      'المهلتان من جلسة البنك المركزي، اليوم الثاني، صفحة 29. لم تذكر الصفحة رقم مادة.',
    m11dClockPeople: 'إبلاغ الأشخاص المعنيين',
    m11dClockUnit: 'إبلاغ وحدة حماية البيانات',
    m11dClockDue: 'خلال {hours} ساعة من الاكتشاف، حتى {at}',
    m11dClockWithin: 'خلال {hours} ساعة من الاكتشاف',
    m11dClockNoHours: 'لا مدّة مسجَّلة لهذا الإبلاغ في الأرقام القانونية.',
    m11dClockGivenAt: 'سُجّل الإبلاغ في {at}',
    m11dStandingOpen: 'لم يُسجَّل بعد',
    m11dStandingOverdue: 'فاتت المهلة ولم يُسجَّل',
    m11dStandingInTime: 'ضمن المهلة',
    m11dStandingLate: 'بعد المهلة',
    m11dStandingNotCounted: 'لا مهلة',
    m11dNoticesHeading: 'الإبلاغات المسجَّلة',
    m11dNoticesNone: 'لم يُسجَّل أي إبلاغ بعد.',
    m11dNoticesOnlyRecorded:
      'النظام يسجّل الإبلاغ ولا يرسله. أبلِغ أولاً ثم سجّل هنا متى وكيف وماذا كُتب.',
    m11dNoticeRecordedBy: 'سجّله {name} في {at}',
    m11dNoticeRecordedByUnknown: 'سُجّل في {at}',
    m11dNoticeParty: 'الجهة التي أُبلغت',
    m11dNoticePartyChoose: 'اختر الجهة',
    m11dPartyPeople: 'الأشخاص المعنيون',
    m11dNoticeGivenAt: 'يوم الإبلاغ وساعته',
    m11dNoticeChannel: 'طريقة الإبلاغ',
    m11dNoticeChannelHint: 'مثل: بريد إلكتروني، رسالة قصيرة، كتاب رسمي.',
    m11dNoticeText: 'نصّ الإبلاغ',
    m11dNoticeTextHint: 'كما كُتب للجهة نفسها.',
    m11dNoticeSave: 'سجّل الإبلاغ',
    m11dRegulatorsTold: 'الجهات الرقابية التي سُجّل إبلاغها',
    m11dRegulatorsNone: 'لم يُسجَّل إبلاغ أي جهة رقابية بعد.',
    m11dRegulatorsFirst: 'سجّل أولاً إبلاغ جهة رقابية واحدة على الأقل.',
    m11dSubjectsFirst: 'سجّل أولاً إبلاغ الأشخاص المعنيين.',
    m11dDpowPeople: 'مهلة إبلاغ المعنيين',
    m11dDpowUnit: 'مهلة إبلاغ الوحدة',
    drIncidentMomentNeedsTheHour:
      'اكتب اليوم والساعة معاً. المهلة تُحسب بالساعات.',
    drIncidentDiscoveryAfterReport:
      'ساعة الاكتشاف بعد ساعة تسجيل الحادثة. تُكتشف الحادثة قبل أن تُسجَّل.',
    drIncidentDiscoveryAlreadyRecorded:
      'ساعة اكتشاف هذه الحادثة مسجَّلة من قبل ولا تتغيّر.',
    drIncidentDiscoveryAfterNotice:
      'في هذه الحادثة إبلاغ مسجَّل قبل هذه الساعة. راجع ساعة الاكتشاف.',
    drIncidentNoticeBeforeDiscovery:
      'ساعة الإبلاغ قبل ساعة اكتشاف الحادثة. راجع اليوم والساعة.',
    drIncidentRegulatorHasNoNotice:
      'لا إبلاغ مسجَّلاً لإحدى هذه الجهات. سجّل متى أُبلغت وكيف ونصّ الإبلاغ، ثم أكمل.',
    drIncidentSubjectsHaveNoNotice:
      'لا إبلاغ مسجَّلاً للأشخاص المعنيين. سجّل متى أُبلغوا وكيف ونصّ الإبلاغ، ثم أكمل.',
    drDpiaChangedSinceOpened:
      'حفظ شخص آخر هذا التقييم بعد أن فتحته، فلم يُحفظ ما كتبته الآن. ما كتبته باقٍ أمامك: افتح آخر نسخة ثم احفظ من جديد.',
    drDpiaIsClosed: 'أُغلق هذا التقييم للتوقيع، ونصّه لا يتغيّر بعد ذلك.',
    drDpiaBoxesStillEmpty:
      'خانات النموذج التي لم تُعبَّأ بعد: {العدد}. أكملها ثم أغلق التقييم للتوقيع.',
    drDpiaNotClosedYet:
      'هذا التقييم ما زال قيد التعبئة. يُغلق للتوقيع أولاً ثم يُوقَّع.',
    drDpiaRowAlreadySigned: 'وُقّع هذا البند من قبل، والتوقيع لا يُستبدل.',
    drDpiaNoRecommendationYet:
      'لا توصية تُعتمد بعد. يكتب مراقب حماية البيانات توصيته أولاً.',
    drDpiaRecommendationRequired:
      'اكتب ملخص التوصية. بند المراقب لا يُوقَّع بلا توصية.',
    drDpiaRowTakesNoText:
      'لا مكان في النموذج لهذا النصّ بجانب هذا البند. امسح النصّ ثم وقّع.',
    drDpiaSignerAlreadySigned:
      'وقّعتَ بنداً آخر في هذا التقييم. يوقّع كلَّ بند شخص مختلف، إلا إذا أعلن المكتب أن شخصاً واحداً قد يجمع مهمتين.',
    m11dDpiaIntro:
      'نموذج مديرية حماية البيانات الشخصية كاملاً: يُعبّأ قسماً قسماً، ثم يُوقَّع بنداً بنداً، ثم يُطبع.',
    m11dDpiaRefusalAct: 'فتح تقييمات أثر حماية البيانات',
    m11dDpiaLoadError: 'تعذّر فتح تقييمات الأثر. أعد المحاولة.',
    m11dDpiaRecordLoadError: 'تعذّر فتح هذا التقييم. أعد المحاولة.',
    m11dDpiaActError: 'لم يُحفظ. ما كتبته باقٍ أمامك، فأعد المحاولة.',
    m11dDpiaNew: 'تقييم أثر جديد',
    m11dDpiaSubject: 'موضوع التقييم',
    m11dDpiaSubjectHint: 'المعالجة التي يُقيَّم أثرها، بكلماتك.',
    m11dDpiaStart: 'ابدأ التقييم',
    m11dDpiaFromScreening:
      'هذا الموضوع من فحص انتهى إلى أن التقييم الكامل مطلوب.',
    m11dDpiaScreeningGone: 'تعذّر جلب موضوع الفحص. اكتب الموضوع بنفسك.',
    m11dDpiaFullNeeded: 'ابدأ التقييم الكامل',
    m11dDpiaSearch: 'ابحث في موضوع التقييم',
    m11dDpiaStageWriting: 'قيد التعبئة',
    m11dDpiaStageSigning: 'بانتظار التواقيع',
    m11dDpiaStageSigned: 'اكتملت التواقيع',
    m11dDpiaStrip: 'مراحل التقييم',
    m11dDpiaColStage: 'المرحلة',
    m11dDpiaColSigned: 'التواقيع',
    m11dDpiaSignedOf: '{done} من {all}',
    m11dDpiaColBy: 'بدأه',
    m11dDpiaColOn: 'بدأ في',
    m11dDpiaEmptyWrite: 'لا تقييمات بعد. ابدأ أول واحد من «تقييم أثر جديد».',
    m11dDpiaEmptyRead: 'لا تقييمات بعد. يبدأها من يملك صلاحية تعبئة التقييم.',
    m11dDpiaEmptyFilter:
      'لا تقييم يطابق هذا الاختيار. غيّر المرحلة أو كلمات البحث.',
    m11dDpiaSections: 'أقسام النموذج',
    m11dTabIntro: 'مقدمة النموذج',
    m11dTabParties: 'المسؤول والمراقب',
    m11dTabNeed: 'الحاجة',
    m11dTabProcessing: 'المعالجة',
    m11dTabConsultation: 'الاستشارة',
    m11dTabCompliance: 'الالتزام بالقانون',
    m11dTabRisks: 'المخاطر',
    m11dTabMeasures: 'التدابير',
    m11dTabSignatures: 'التواقيع',
    m11dDpiaPrint: 'اطبع النموذج',
    m11dDpiaPrintError: 'تعذّر تجهيز النموذج للطباعة. أعد المحاولة.',
    m11dDpiaSaveSection: 'احفظ هذا القسم',
    m11dDpiaSaved: 'حُفظ القسم.',
    m11dDpiaUnsaved: 'كتبتَ ولم تحفظ في: {sections}',
    m11dDpiaMissing: 'أقسام لم تكتمل بعد. اضغط القسم لتفتحه:',
    m11dDpiaClose: 'أغلقه للتوقيع',
    m11dDpiaCloseExplain:
      'بعد الإغلاق لا يتغيّر نصّ النموذج ولا يُفتح من جديد، ويبدأ التوقيع بنداً بنداً.',
    m11dDpiaCloseUnsaved: 'احفظ ما كتبته أولاً. الإغلاق يأخذ المحفوظ فقط.',
    m11dDpiaCloseMissing: 'لا يُغلق التقييم قبل أن تكتمل هذه الأقسام:',
    m11dDpiaOpenLatest: 'افتح آخر نسخة',
    m11dDpiaLatestOpened:
      'هذه آخر نسخة، وما كتبته باقٍ في خاناته. راجعه ثم احفظ.',
    m11dDpiaTheirs: 'كتب شخص آخر في الخانة نفسها:',
    m11dDpiaTheirsTable:
      'غيّر شخص آخر هذا الجدول أيضاً. الحفظ الآن يضع جدولك مكان جدوله.',
    m11dDpiaClosedMeanwhile:
      'أُغلق التقييم للتوقيع قبل أن تحفظ. هذا ما كتبته ولم يدخل فيه:',
    m11dDpiaTakeTheirs: 'خذ ما كتبه',
    m11dDpiaEmptyBox: 'لم تُعبَّأ',
    m11dDpiaRowN: 'السطر {n}',
    m11dDpiaAddRow: 'أضف سطراً',
    m11dDpiaDropRow: 'احذف السطر',
    m11dDpiaNoRisks: 'لا مخاطر في الجدول بعد. أضف سطراً لكل خطر.',
    m11dDpiaNoMeasures: 'لا تدابير في الجدول بعد. أضف سطراً لكل خطر عالجته.',
    m11dDpiaChoose: 'اختر',
    m11dDpiaSignAfterClose: 'يبدأ التوقيع بعد إغلاق التقييم.',
    m11dDpiaSign: 'وقّع بنداً',
    m11dDpiaSignRow: 'البند الذي توقّعه',
    m11dDpiaSignRowChoose: 'اختر البند',
    m11dDpiaSignName: 'الاسم على النموذج',
    m11dDpiaSignJob: 'وظيفتك كما تُكتب على النموذج',
    m11dDpiaSignExplain:
      'التوقيع لا يُمحى ولا يُعدَّل. يُسجَّل باسمك وبتاريخ اليوم.',
    m11dDpiaSignConfirm: 'وقّع',
    m11dDpiaSignSecond:
      'وقّعتَ بنداً آخر في هذا التقييم. أعلن المكتب أن شخصاً واحداً قد يجمع مهمتين، فاكتب سبب توقيعك بنداً ثانياً. يُطبع السبب تحت النموذج.',
    m11dDpiaSignRefused:
      'وقّعتَ بنداً آخر في هذا التقييم. يوقّع بقيّة البنود أشخاص آخرون.',
    m11dDpiaSignedAll: 'وُقّعت البنود الستة كلها.',
    m11dDpiaSecondRow: 'وقّع {name} أكثر من بند في هذا التقييم:',
    m11dEditRopa: 'عدّل النشاط',
    m11dEditPlan: 'عدّل الخطة',
    m11dEditNotSaved: 'لم يُحفظ التعديل. أعد المحاولة.',
    m11dListHint: 'افصل بين كل واحد والذي بعده بفاصلة.',
  },
  EN: {
    navDpiaAssessments: 'Data protection impact assessment',
    incRegulatorDataProtectionUnit: 'Data Protection Unit',
    m11dDiscoveredAtLabel: 'Day and hour the incident was discovered',
    m11dDiscoveredAtHint: 'The two notice periods are counted from this hour.',
    m11dBreachHeading:
      'Telling the people concerned and the Data Protection Unit',
    m11dDiscoveredAt: 'Discovered at',
    m11dNoDiscovery:
      'The hour of discovery was not recorded, so no period is counted for this incident.',
    m11dDiscoverySave: 'Record the hour of discovery',
    m11dHarmQuestion: 'Is serious harm to the people concerned likely?',
    m11dHarmYes: 'Yes, serious harm is likely',
    m11dHarmNo: 'No, serious harm is not likely',
    m11dHarmUnanswered: 'Nobody has answered this question yet.',
    m11dHarmWaiting:
      'The two periods wait for this answer. These two times apply if serious harm is likely.',
    m11dHarmNotLikely:
      'The recorded answer is that serious harm is not likely, so no period is counted. If that changes, record a new answer.',
    m11dHarmReason: 'Reason for the answer',
    m11dHarmReasonHint: 'Ten characters at least.',
    m11dHarmSave: 'Record the answer',
    m11dHarmChange: 'Record a new answer',
    m11dHarmChoose: 'Choose the answer',
    m11dClockSource:
      'The two periods come from the Central Bank session, day two, page 29. The page names no article.',
    m11dClockPeople: 'Telling the people concerned',
    m11dClockUnit: 'Telling the Data Protection Unit',
    m11dClockDue: 'Within {hours} hours of discovery, by {at}',
    m11dClockWithin: 'Within {hours} hours of discovery',
    m11dClockNoHours: 'The legal values hold no period for this notice.',
    m11dClockGivenAt: 'Notice recorded at {at}',
    m11dStandingOpen: 'Not recorded yet',
    m11dStandingOverdue: 'Period passed, not recorded',
    m11dStandingInTime: 'Within the period',
    m11dStandingLate: 'After the period',
    m11dStandingNotCounted: 'No period',
    m11dNoticesHeading: 'Notices recorded',
    m11dNoticesNone: 'No notice has been recorded yet.',
    m11dNoticesOnlyRecorded:
      'The system records the notice and does not send it. Give the notice first, then record here when, how and what was written.',
    m11dNoticeRecordedBy: 'Recorded by {name} at {at}',
    m11dNoticeRecordedByUnknown: 'Recorded at {at}',
    m11dNoticeParty: 'Who was told',
    m11dNoticePartyChoose: 'Choose who was told',
    m11dPartyPeople: 'The people concerned',
    m11dNoticeGivenAt: 'Day and hour of the notice',
    m11dNoticeChannel: 'How they were told',
    m11dNoticeChannelHint:
      'For example: e-mail, text message, official letter.',
    m11dNoticeText: 'Text of the notice',
    m11dNoticeTextHint: 'As it was written to them.',
    m11dNoticeSave: 'Record the notice',
    m11dRegulatorsTold: 'Regulators with a recorded notice',
    m11dRegulatorsNone: 'No notice to a regulator has been recorded yet.',
    m11dRegulatorsFirst: 'Record a notice to at least one regulator first.',
    m11dSubjectsFirst: 'Record the notice to the people concerned first.',
    m11dDpowPeople: 'People concerned, by',
    m11dDpowUnit: 'Unit, by',
    drIncidentMomentNeedsTheHour:
      'Enter the day and the hour. The period is counted in hours.',
    drIncidentDiscoveryAfterReport:
      'The discovery is after the incident was reported. An incident is discovered before it is reported.',
    drIncidentDiscoveryAlreadyRecorded:
      'The hour of discovery is already recorded and does not change.',
    drIncidentDiscoveryAfterNotice:
      'A notice on this incident was given before this hour. Check the hour of discovery.',
    drIncidentNoticeBeforeDiscovery:
      'The notice is before the incident was discovered. Check the day and the hour.',
    drIncidentRegulatorHasNoNotice:
      'One of these bodies has no recorded notice. Record when, how and what was written, then continue.',
    drIncidentSubjectsHaveNoNotice:
      'No notice to the people concerned is recorded. Record when, how and what was written, then continue.',
    drDpiaChangedSinceOpened:
      'Somebody else saved this assessment after you opened it, so nothing of yours was saved. What you typed is still here: open the latest version, then save again.',
    drDpiaIsClosed:
      'This assessment is closed for signature and its text no longer changes.',
    drDpiaBoxesStillEmpty:
      'Parts of the form not filled yet: {العدد}. Complete them, then close the assessment for signature.',
    drDpiaNotClosedYet:
      'This assessment is still being written. It is closed for signature first, then signed.',
    drDpiaRowAlreadySigned:
      'This row was signed already, and a signature is not replaced.',
    drDpiaNoRecommendationYet:
      'There is no recommendation to adopt yet. The data-protection officer writes it first.',
    drDpiaRecommendationRequired:
      'Write the summary of the recommendation. The officer’s row is not signed without one.',
    drDpiaRowTakesNoText:
      'The form has no place for this text beside this row. Clear the text, then sign.',
    drDpiaSignerAlreadySigned:
      'You already signed another row of this assessment. Each row is signed by a different person, unless the office declared that one person may hold two duties.',
    m11dDpiaIntro:
      'The directorate’s whole form: filled section by section, signed row by row, then printed.',
    m11dDpiaRefusalAct: 'open the impact assessments',
    m11dDpiaLoadError: 'The assessments could not be opened. Try again.',
    m11dDpiaRecordLoadError: 'This assessment could not be opened. Try again.',
    m11dDpiaActError: 'Not saved. What you typed is still here; try again.',
    m11dDpiaNew: 'New impact assessment',
    m11dDpiaSubject: 'What is assessed',
    m11dDpiaSubjectHint:
      'The processing whose impact is assessed, in your words.',
    m11dDpiaStart: 'Start the assessment',
    m11dDpiaFromScreening:
      'This subject comes from a screening that asked for the full assessment.',
    m11dDpiaScreeningGone:
      'The screening’s subject could not be read. Write the subject yourself.',
    m11dDpiaFullNeeded: 'Start the full assessment',
    m11dDpiaSearch: 'Search the subject',
    m11dDpiaStageWriting: 'Being filled',
    m11dDpiaStageSigning: 'Waiting for signatures',
    m11dDpiaStageSigned: 'All rows signed',
    m11dDpiaStrip: 'Stages of the assessment',
    m11dDpiaColStage: 'Stage',
    m11dDpiaColSigned: 'Signatures',
    m11dDpiaSignedOf: '{done} of {all}',
    m11dDpiaColBy: 'Started by',
    m11dDpiaColOn: 'Started on',
    m11dDpiaEmptyWrite:
      'No assessments yet. Start the first from “New impact assessment”.',
    m11dDpiaEmptyRead:
      'No assessments yet. Whoever may fill an assessment starts one.',
    m11dDpiaEmptyFilter:
      'No assessment matches. Change the stage or the search words.',
    m11dDpiaSections: 'Sections of the form',
    m11dTabIntro: 'Introduction',
    m11dTabParties: 'Controller and officer',
    m11dTabNeed: 'The need',
    m11dTabProcessing: 'The processing',
    m11dTabConsultation: 'Consultation',
    m11dTabCompliance: 'Compliance',
    m11dTabRisks: 'Risks',
    m11dTabMeasures: 'Measures',
    m11dTabSignatures: 'Signatures',
    m11dDpiaPrint: 'Print the form',
    m11dDpiaPrintError:
      'The form could not be prepared for printing. Try again.',
    m11dDpiaSaveSection: 'Save this section',
    m11dDpiaSaved: 'The section was saved.',
    m11dDpiaUnsaved: 'Typed and not saved in: {sections}',
    m11dDpiaMissing: 'Sections not complete yet. Press one to open it:',
    m11dDpiaClose: 'Close it for signature',
    m11dDpiaCloseExplain:
      'Once closed, the text no longer changes and is not reopened, and the rows are signed one by one.',
    m11dDpiaCloseUnsaved:
      'Save what you typed first. Closing takes only what is saved.',
    m11dDpiaCloseMissing:
      'The assessment is not closed before these sections are complete:',
    m11dDpiaOpenLatest: 'Open the latest version',
    m11dDpiaLatestOpened:
      'This is the latest version, and what you typed is still in its boxes. Check it, then save.',
    m11dDpiaTheirs: 'Somebody else wrote in the same box:',
    m11dDpiaTheirsTable:
      'Somebody else changed this table too. Saving now puts your table in place of theirs.',
    m11dDpiaClosedMeanwhile:
      'The assessment was closed for signature before you saved. This is what you typed and it does not hold:',
    m11dDpiaTakeTheirs: 'Take what they wrote',
    m11dDpiaEmptyBox: 'Not filled',
    m11dDpiaRowN: 'Row {n}',
    m11dDpiaAddRow: 'Add a row',
    m11dDpiaDropRow: 'Remove the row',
    m11dDpiaNoRisks: 'No risks in the table yet. Add one row for each.',
    m11dDpiaNoMeasures:
      'No measures in the table yet. Add one row for each risk you dealt with.',
    m11dDpiaChoose: 'Choose',
    m11dDpiaSignAfterClose: 'Signing starts once the assessment is closed.',
    m11dDpiaSign: 'Sign a row',
    m11dDpiaSignRow: 'The row you sign',
    m11dDpiaSignRowChoose: 'Choose the row',
    m11dDpiaSignName: 'Name on the form',
    m11dDpiaSignJob: 'Your job as written on the form',
    m11dDpiaSignExplain:
      'A signature is not erased or changed. It is recorded in your name with today’s date.',
    m11dDpiaSignConfirm: 'Sign',
    m11dDpiaSignSecond:
      'You signed another row of this assessment. The office declared that one person may hold two duties, so write why you sign a second row. The reason is printed below the form.',
    m11dDpiaSignRefused:
      'You already signed a row of this assessment. The other rows are signed by other people.',
    m11dDpiaSignedAll: 'All six rows are signed.',
    m11dDpiaSecondRow: '{name} signed more than one row of this assessment:',
    m11dEditRopa: 'Edit the activity',
    m11dEditPlan: 'Edit the plan',
    m11dEditNotSaved: 'The change was not saved. Try again.',
    m11dListHint: 'Put a comma between one and the next.',
  },
} as const;
