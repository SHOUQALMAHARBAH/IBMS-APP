// /opportunities, /opportunities/[id], /rfqs, /rfqs/[id], /rfqs/new, plus the
// pre-policy child sections rendered on the opportunity detail page
// (Quotation, Comparison, Recommendation, Client Decision) — Processes 11-17,
// Domain B pre-policy pipeline. Post-policy sections (Policy, Endorsement,
// Claim, Finance, Commission) are deliberately out of scope for this round —
// see CLAUDE.md's Part F follow-up entry for the confirmed pre-policy-first
// pacing decision.
export const RFQ = {
  AR: {
    insurerDeactivatedBadge: 'غير متعامل معها',
    insurerDeactivatedExplain:
      'أوقف مكتبك التعامل مع هذه الشركة. عرض السعر المسجَّل صحيح ويظل معروضاً للمقارنة، لكن لا يمكن إصدار وثيقة معها حتى تُعاد إلى التعامل.',
    // opportunities/page.tsx
    oppListHeading: 'طلب عروض الأسعار / السوق',
    oppListIntro:
      'يُطرح برنامج تأمين معتمد نهائياً في السوق كفرصة تجارية. افتح فرصة لإصدار طلب عرض أسعار لكل فرع تأمين وإرساله إلى قائمة مختصرة من شركات التأمين.',
    oppListRefusalAct: 'عرض الفرص',
    /* 🔴 OWNER DECISION 152 §١ — the customer page's opportunities control.
       It shipped as the bare «عرض» (`empViewButton`, borrowed from `/employees`), and that
       screen's own comment reported «عرض الفرص» as an EMPTY CELL because joining two
       shipped words into a third is what decision 125 forbids. She ratified the join.
       ⛔ Sliced from her paper by `decision-152.strings.test.ts`, never retyped here.
       ⚠️ A SEPARATE KEY from `oppListRefusalAct` above, which happens to carry the same
       span: that one is an ACT phrase inside a refusal sentence («…ليس لديك صلاحية X»),
       and one key serving a button and a sentence fragment is one key that cannot move. */
    oppListOpenButton: 'عرض الفرص',
    oppCustomerNotFound:
      'تعذر العثور على هذا العميل — قد لا يكون موجوداً، أو لا تملك صلاحية الوصول إليه.',
    oppListLoadError: 'تعذر تحميل الفرص التجارية — حاول مرة أخرى.',
    oppListNoneYet:
      'لا توجد فرص تجارية لهذا العميل بعد. افتح برنامج تأمين معتمد نهائياً واختر ' +
      '"طرح في السوق" لإنشاء واحدة.',
    oppCardHeading: 'فرصة تجارية — {customer}',
    oppRenewal: 'تجديد',
    oppNewBusiness: 'أعمال جديدة',
    oppCreatedMeta: '{type} · أُنشئت {date}',
    /* 🔴 OWNER DECISION 150 RULING 1 — the three lists open from the sidebar now, and a row
       reached that way has to name its customer.

       ⛔ NO ARABIC IS COMPOSED HERE. Every value below is BYTE-IDENTICAL to a span already
       shipping for the same thing — «العميل» from `policiesCustomerLabel`, «فرع التأمين» from
       `policiesLineLabel`, «شركة التأمين» from `poldInsurer`, «تاريخ الإنشاء» from
       `poldCreated`, «لا توجد سجلات.» from `smNoRecords`. New KEYS rather than shared ones,
       which is this dictionary's own convention (twenty keys carry «العميل»): one key serving
       two screens is one key that cannot move.

       ⚠️ AND THE EMPTY-STATE SENTENCE IS A REPORTED EMPTY CELL. `oppListNoneYet` below says
       «لهذا العميل», which is FALSE on a book-wide list, so it keeps the customer-scoped branch
       and the book-wide branch takes the generic sentence. A sentence naming opportunities
       rather than records would be a new one, and that is hers. */
    oppListCustomerLabel: 'العميل',
    oppListNoRecords: 'لا توجد سجلات.',
    oppNoCustomerSelectedPrefix: 'لم يُحدَّد عميل — افتح عميلاً من',
    oppNoCustomerSelectedSuffix:
      'وصولاً إلى فرصه التجارية من برنامج تأمين معتمد نهائياً.',

    // opportunities/[id]/page.tsx
    oppDetailBackButton: '← كل الفرص التجارية',
    oppDetailNotFound:
      'تعذر العثور على هذه الفرصة التجارية — قد لا تكون موجودة، أو لا تملك صلاحية الوصول إليها.',
    oppDetailLoadError: 'تعذر تحميل هذه الفرصة التجارية — حاول مرة أخرى.',
    oppDetailHeading: 'فرصة تجارية — {customer}',
    oppDetailStatusLine: 'الحالة: {status}',
    oppDetailFromProgramPrefix: 'من برنامج التأمين',
    oppCreateRfqButton: 'إنشاء طلب عرض أسعار لفرع تأمين',
    oppRfqsHeading: 'طلبات عروض الأسعار',
    oppRfqsNone:
      'لا توجد طلبات عروض أسعار بعد. أنشئ طلباً لكل فرع تأمين وأرسله إلى قائمة مختصرة من شركات التأمين.',
    oppRfqIssuedMeta: 'صدر بتاريخ {date} · {breakdown}',
    oppRfqNoInsurersYet: 'لا يوجد مؤمِّنون بعد',
    oppClaimsConsentLabel: 'موافقة المطالبات',

    // rfqs/page.tsx
    /* MESSAGE 75 ROW 5 — her walk sentences 3, 87 and 88 ask every screen to say what it
       is for. ⚠️ Written by the engineer and registered in
       `docs/arabic-written-by-engineer.md` for her walk. */
    rfqListIntro:
      'طلباتُ عروضِ الأسعار التي أرسلها مكتبُك إلى شركاتِ التأمين — طلبٌ واحدٌ لكلِّ فرعِ تأمين، ومعه ردُّ كلِّ شركةٍ ومتى وصل.',
    rfqListHeading: 'طلبات عروض الأسعار',
    rfqListRefusalAct: 'عرض طلبات عروض الأسعار',
    rfqListParentNotFound:
      'تعذر العثور على الجهة الأصل — قد لا تكون موجودة، أو لا تملك صلاحية الوصول إليها.',
    rfqListLoadError: 'تعذر تحميل طلبات عروض الأسعار — حاول مرة أخرى.',
    rfqListNone: 'لا توجد طلبات عروض أسعار.',
    rfqOpportunityStatusRefusal:
      'لا يُنشأ طلب عرض أسعار على هذه الفرصة لأنها في مرحلة «{status}».',
    rfqListCustomerLabel: 'العميل',
    rfqListLineLabel: 'فرع التأمين',
    rfqListInsurerLabel: 'شركة التأمين',
    rfqListIssuedMeta: 'صدر بتاريخ {date}',
    rfqListNoParentPrefix: 'لم تُحدَّد فرصة تجارية أو عميل — افتح واحدة من',
    rfqListNoParentLinkLabel: 'طلب عروض الأسعار / السوق',

    // rfqs/new/page.tsx
    rfqNewHeading: 'طلب عرض أسعار جديد',
    rfqNewIntro:
      'إنشاء طلب عرض أسعار واحد لفرع تأمين واحد وإرساله إلى قائمة مختصرة من شركات التأمين. يبدأ كل مؤمِّن بحالة "أُرسل".',
    /*
     * ⛔ OWNER DECISION 150 — «سعر» STAYS HERE, AND IT IS A STRUCK EXCEPTION, NOT AN OVERSIGHT.
     *
     * Decision 144 ruling 8-أ settles «طلب عرض أسعار» everywhere else, and the heading two lines
     * above this one already says «طلب عرض أسعار جديد» — so this sentence disagrees with the
     * screen it is printed on. The owner was shown exactly that, in those words, and ruled:
     * «بتضل «سعر» كاستثناء لهالجملة لحالها» — it stays, as an exception for this one string.
     *
     * ⛔ So do NOT "align" it, now or when decision 144 is built. Decision 150's own addendum
     * records the conflict and strikes it knowing: «شطبته الإدارة وهي تعرف التعارض». Changing it
     * would be overruling a decision taken with the contradiction on the table.
     */
    rfqNewRefusalAct: 'إنشاء طلب عرض سعر',
    // ART. 15/d's declaration, as an ACT in the language of the work -- which is what the
    // standing refusal vocabulary requires: «the act is described in the language of the work,
    // not of the permission». AGENT-WRITTEN like the other 102 act keys; «أقل من ثلاث شركات
    // تأمين» is the adviser's own shipping phrase and «طلب عرض سعر» is `rfqNewRefusalAct` above.
    a15dDeclareRefusalAct:
      'الإعلان بأن طلب عرض السعر ذاهب إلى أقل من ثلاث شركات تأمين بلا إعفاء',
    rfqNewInsurerListLoadError:
      'تعذر تحميل قائمة شركات التأمين — حاول مرة أخرى.',
    rfqNewLineLabel: 'فرع التأمين',
    rfqNewShortlistLegend: 'القائمة المختصرة لشركات التأمين',
    rfqNewShortlistHint: 'اختر شركة تأمين واحدة على الأقل.',
    rfqNewNoInsurersOnFile: 'لا يوجد شركات تأمين مسجلة.',
    rfqNewThresholdLabel: 'حد المتابعة (أيام عمل)',
    rfqNewThresholdHint:
      'يُصدر الفحص الليلي تنبيه متابعة لأي مؤمِّن لم يستجب خلال هذا العدد من أيام العمل الأردنية.',
    rfqNewCreatingButton: 'جارٍ الإنشاء…',
    rfqNewCreateButton: 'إنشاء طلب عرض الأسعار',
    rfqNewCreateError: 'تعذر إنشاء طلب عرض الأسعار — حاول مرة أخرى.',
    rfqNewNoOpportunitySelectedPrefix:
      'لم تُحدَّد فرصة تجارية — افتح فرصة تجارية من',
    rfqNewNoOpportunitySelectedSuffix: 'وأنشئ طلب عرض الأسعار من هناك.',

    // rfqs/[id]/page.tsx
    rfqDetailBackButton: '← العودة إلى الفرصة التجارية',
    /* The 404-or-403 ambiguity is DELIBERATE and stays: a 403 here would confirm that another
     * office's record exists. What was wrong is that the sentence named neither a cause nor a way
     * forward — the class this module was spent removing, in our own error path. The replacement
     * is true in BOTH cases and confirms nothing.
     *
     * AND IT NAMES NO ROLE. The first version said "check with your branch manager", which the
     * owner withdrew on the measurement: the sentence renders when the record genuinely does not
     * exist, the reader most likely to see it is the sole practitioner who owns every file, and
     * there are ZERO `Branch` rows on dev — so it named somebody who does not exist. "The file's
     * owner" assumes no role at all and is true in every office, which is the same reason the
     * 100-refusal rework names a grantor BY FUNCTION. */
    rfqDetailNotFound:
      'تعذر العثور على طلب عرض الأسعار هذا. إن كنتَ تَتوقَّع هذا السجلَّ ولا تَراه، فقد لا يَكون من ملفاتِك — تحقَّقْ من الرقم، أو اطلُبْه من مالكِ الملفّ.',
    rfqDetailLoadError: 'تعذر تحميل طلب عرض الأسعار هذا — حاول مرة أخرى.',
    rfqDetailCommsLoadError: 'تعذر تحميل سجل المراسلات — حاول مرة أخرى.',
    rfqDetailHeading: 'طلب عرض أسعار — {line}',
    rfqResponsible: 'الموظف المسؤول: {name}',
    rfqFollowUpThresholdOne: 'صدر بتاريخ {date} · حد المتابعة {count} يوم عمل',
    rfqFollowUpThresholdOther:
      'صدر بتاريخ {date} · حد المتابعة {count} أيام عمل',
    rfqConsentLabel: 'موافقة طلب عرض الأسعار / الطرح في السوق',
    rfqSubmissionsHeading: 'مشاركات شركات التأمين',
    rfqSubmissionsHint:
      'قد يُضبط الوضع على "لا استجابة" تلقائياً بواسطة الفحص الليلي بعد انقضاء الحد أعلاه.',
    rfqSubmissionsNone: 'لا يوجد مؤمِّنون على طلب عرض الأسعار هذا.',
    rfqColumnInsurer: 'المؤمِّن',
    rfqColumnSent: 'تاريخ الإرسال',
    rfqColumnResponded: 'تاريخ الاستجابة',
    rfqColumnFollowUpAlert: 'تنبيه المتابعة',
    rfqColumnSetStatus: 'ضبط الحالة',
    rfqSetStatusAria: 'ضبط الحالة لـ {name}',
    rfqUpdateStatusError: 'تعذر تحديث حالة المؤمِّن — حاول مرة أخرى.',
    rfqAddInsurersHeading: 'إضافة مؤمِّنين إلى القائمة المختصرة',
    rfqAddInsurersLoadError: 'تعذر تحميل قائمة شركات التأمين — حاول مرة أخرى.',
    rfqAllInsurersAlreadyOnRfq:
      'كل شركات التأمين المسجلة موجودة بالفعل على طلب عرض الأسعار هذا.',
    rfqAddingButton: 'جارٍ الإضافة…',
    rfqAddSelectedButton: 'إضافة المحدد',
    rfqAddInsurersError: 'تعذرت إضافة المؤمِّنين — حاول مرة أخرى.',
    rfqAddInsurersButton: 'إضافة مؤمِّنين…',
    rfqCorrespondenceHeading: 'المراسلات',
    rfqCorrespondenceIntro:
      'استفسارات شركات التأمين خلال مرحلة السوق، والإجابات / المعلومات الإضافية المقدَّمة.',
    rfqCorrespondenceNone: 'لم يُسجَّل شيء بعد.',
    rfqColumnWhen: 'الوقت',
    rfqColumnDirection: 'الاتجاه',
    rfqColumnChannel: 'القناة',
    rfqColumnExchange: 'المراسلة',
    rfqPanelWide: 'كل القائمة',
    rfqLogExchangeHeading: 'تسجيل مراسلة',
    rfqLogExchangeError: 'تعذر تسجيل المراسلة — حاول مرة أخرى.',
    rfqDirectionLabel: 'الاتجاه',
    rfqChannelLabel: 'القناة',
    rfqNegotiationNotesPlaceholder: 'مثال: طُلب خصم 5٪ وشطب استثناء الفيضان',
    rfqCommInsurerLabel: 'المؤمِّن (اختياري)',
    rfqCommInsurerWholePanel: 'كل القائمة',
    rfqCommSubjectLabel: 'الموضوع (اختياري)',
    rfqCommBodyLabel: 'المراسلة',
    rfqLoggingButton: 'جارٍ التسجيل…',
    rfqLogExchangeButton: 'تسجيل المراسلة',
    rfqDirectionInboundOption: 'وارد — استفسر المؤمِّن',
    rfqDirectionOutboundOption: 'صادر — أجبنا / أرسلنا معلومات',

    // Enum labels — OpportunityStatus
    oppStatusNeedsConfirmed: 'الاحتياجات مؤكَّدة',
    oppStatusRfqIssued: 'طلب عرض الأسعار صادر',
    oppStatusQuotesReceived: 'العروض مستلمة',
    oppStatusComparisonBuilt: 'المقارنة مبنية',
    oppStatusRecommendationDrafted: 'التوصية مسوَّدة',
    oppStatusSentToClient: 'أُرسلت إلى العميل',
    oppStatusClientDecision: 'قرار العميل',
    oppStatusPlacement: 'التنسيب',
    oppStatusRenegotiate: 'إعادة تفاوض',
    oppStatusClosedLost: 'مغلقة (خسارة)',

    // Enum labels — RfqInsurerStatus
    /*
     * OWNER DECISION 167/11 — «جاهز للإرسال» is HER OWN WORD, in her ruling's own text, and
     * «وضع علامة أُرسل» is DECISION 179 ROW ١'s. ⛔ Neither is engineer Arabic and neither is
     * recorded in `docs/arabic-written-by-engineer.md`: decision 180's amendment covers refusal
     * and error sentences, and a state name and a button are neither.
     *
     * Both are SLICED at test time by `rfq-ready-to-send-words.test.ts` from the papers
     * themselves, so a reflow of either row fails by name rather than leaving a retyped copy of
     * her Arabic sitting here.
     */
    rfqInsurerStatusReadyToSend: 'جاهز للإرسال',
    rfqInsurerMarkSent: 'وضع علامة أُرسل',
    /* 🔴 OWNER DECISION 125, ANSWERED PER SITE BY DECISION 144 §٥ — «كلمات بدل الشرطة».
       A bare «—» in a data cell is not an absence, it is a REFUSAL TO SAY which absence:
       a reader cannot tell «nothing happened yet» from «we do not know». §٥ names four
       places on module 1's screens and gives each its own word.
       ⛔ SLICED from `docs/decision-144-ratified-strings.md` at test time by
       `decision-144-dashes.strings.test.ts`, never retyped — a test holding its own copy
       of her Arabic is a second home for it, free to agree with a dictionary that drifted
       the same way.
       ⚠️ AND SITE ٢ IS THREE KEYS, WHICH IS HER OWN INSTRUCTION. One `fmt` helper served
       the three date columns with ONE dash; §٥'s closing line says «القرار: كلمة لكل
       عمود» — a word per column — so the helper now TAKES the word and the three callers
       each pass their own. A shared default would have re-created the defect behind a
       parameter. */
    /*
     * MESSAGE 74 ROW 7h — the decline panel.
     *
     * ⛔ NO NEW WORDS INVENTED: «سبب» and «ملاحظة» are this screen's own vocabulary (the
     * correspondence pane already logs a «ملاحظة»), «اعتذار» is the word the status label
     * «اعتذرت» is built from, and «(اختياري)» is the suffix every optional field here carries.
     */
    rfqDeclineHeading: 'سبب اعتذار الشركة',
    rfqDeclineIntro:
      'يُسجَّل السببُ للتقارير ولمتابعة العلاقة مع الشركة. ولا يترتّب عليه حكمٌ، ولا يُلزم الشركةَ بشيء.',
    rfqDeclineReasonLabel: 'السبب (اختياري)',
    rfqDeclineNoteLabel: 'ملاحظة (اختياري)',
    rfqDeclineConfirm: 'تسجيل الاعتذار',
    rfqInsurerStatusChoose: 'اختر الحالة…',
    rfqInsurerNotSentYet: 'لم يُرسَل بعد',
    rfqInsurerNoResponseYet: 'لم تستجب بعد',
    rfqInsurerNoAlertSent: 'لم يُرسَل تنبيه',
    rfqInsurerStatusSent: 'أُرسل',
    rfqInsurerStatusViewed: 'اطُّلع عليه',
    rfqInsurerStatusQuoted: 'قدَّم عرضاً',
    rfqInsurerStatusDeclined: 'رفض',
    rfqInsurerStatusNoResponse: 'لا استجابة',

    // Enum labels — communication direction/channel
    rfqCommDirectionInboundBadge: 'وارد',
    rfqCommDirectionOutboundBadge: 'صادر',
    rfqCommChannelEmail: 'بريد إلكتروني',
    rfqCommChannelCall: 'مكالمة',
    // ─────────────────────────────────────────────────────────────────────────────────
    // ART. 15/d — «التواصل مع ثلاث شركات تأمين». EVERY STRING BELOW IS HERS, RATIFIED IN
    // OWNER DECISION 133 and SLICED from its own table by script. Never retyped.
    //
    // ⛔ THE ADVISER'S WINDOW IS NOT HERE. Its title, text, reason hint and acknowledgement
    // come from the SERVER (`Article15DOptions.window`), because the record stores what the
    // employee was shown and that is true by construction only while the screen renders the
    // same constant. His text is also the one Arabic in this product that is NOT translated.
    //
    // ⚠️ `a15dExemption4` AND `a15dPremiumAlert` CARRY `{ceiling}`. Her ratified sentences
    // hold the figure; the figure is never typed in, and renders from
    // SINGLE_INSURER_EXEMPTION_PREMIUM_CEILING_JOD read at the request's own date.
    // ─────────────────────────────────────────────────────────────────────────────────
    a15dQuestion: 'أُرسِل الطلب لأقل من ثلاث شركات تأمين. ما سبب الإعفاء؟',
    a15dExemption1: 'عند تجديد عقود التأمين الطبي الفردي.',
    a15dExemption2:
      'عند تجديد عقود التأمين الطبي الجماعي بحد اقصى ثلاث سنوات متتالية.',
    a15dExemption3: 'في عقود التأمين محددة المنافع والتغطيات.',
    a15dExemption4:
      'في عقود تأمين المركبات وعقود التأمين الطبي وعقود التأمين على البضائع أثناء النقل التي لا يزيد القسط السنوي فيها عن {ceiling} دينار شريطة الاعتماد على سياسات اكتتابية لثلاث شركات تأمين على الأقل.',
    a15dExemption5: 'بناءً على طلب العميل وفق وسائل التبليغ المعتمدة.',
    a15dPremiumLabel: 'القسط السنوي المتوقَّع (دينار)',
    a15dEvidenceLabel: 'طلب العميل، واصلاً بوسيلة تبليغ معتمدة',
    // 🔴 OWNER DECISION 139 ruling 6 — THE EMPTY LIST'S OWN SENTENCE, RATIFIED.
    //
    // `Article15DWindow.tsx` mapped `options.evidence` with NO empty branch, so an employee
    // whose customer asked by telephone met a label with blank space under it, unable to
    // tell «there is none» from «it has not loaded».
    //
    // It says three things and the ORDER is hers: there is none yet · YOU MAY CARRY ON ·
    // log the request so it is documented. It replaces a draft opening «أولاً», which read
    // as «do this FIRST» — the opposite of decision 139.
    //
    // SLICED byte-for-byte from `docs/decision-139-...md`, never retyped; the spec
    // re-slices it and compares.
    a15dEvidenceNoneYet:
      'لا توجد مراسلة واردة من هذا العميل بوسيلة تبليغ معتمدة بعد. يمكنك المتابعة، وسجّل طلب العميل في المراسلات ليُوثَّق في النظام.',
    // 🔴 OWNER DECISION 139 ruling 2 — HER NAME FOR THE MARK, sliced from the ruling row.
    //
    // ⚠️ Message 41 §2 item 5 says this word is in neither decision 133 nor 139 and must be
    // reported as an empty cell. MEASURED: it is in decision 139 SIX times — the title, the
    // one-sentence section, this ruling row, the example and criterion 1 — always inside her
    // own guillemets as the name of the mark. So it is ratified and nothing is composed.
    // The disagreement is reported rather than resolved silently.
    a15dExemptionLacksEvidence: 'بلا إثبات',
    // 🔴 OWNER DECISION 143 — THE NAME OF THE CONTROL THAT ATTACHES THE MESSAGE.
    //
    // The route shipped BUILT, ENFORCED and e2e-tested on 2026-11-15 with no way in from
    // any screen, because the word did not exist: «إرفاق» ships only on the DOCUMENTS
    // screens and «المراسلة» only in the plural on this one, and decision 125 forbids
    // composing the two. `unreachable-routes.py` carried the debt with this creditor named.
    //
    // ⟶ She ratified the proposal whole, so it is SLICED from decision 143's own
    //   one-sentence section and never retyped; `article-15-d.strings.test.ts` re-slices
    //   it and compares byte for byte.
    a15dAttachEvidenceButton: 'إرفاق المراسلة',
    // 🔴 OWNER DECISION 145(ب) — THE SENTENCE FOR *THE ATTACH FAILED*, WHICH WAS AN EMPTY CELL.
    //
    // Until 2026-11-16 this branch borrowed «تعذر تسجيل المراسلة» — true of what failed and already
    // shipping on this screen, which is all decision 125 allowed while no sentence existed. It
    // was reported as an empty cell and she ruled one.
    //
    // ⚠️ IT IS NOT THE LOG-AN-EXCHANGE SENTENCE WITH A WORD CHANGED. `rfqLogExchangeError` still
    // serves `rfqs/[id]/page.tsx`'s own log-an-exchange form and keeps its «— حاول مرة
    // أخرى.» tail. Hers ends at the full stop, and nothing is appended to it.
    a15dAttachEvidenceError: 'تعذّر إرفاق المراسلة.',
    a15dPremiumAlert:
      'تنبيه: قسط العرض الوارد أعلى من {ceiling} دينار، وهو حدّ الإعفاء المختار لهذا الطلب. الطلب لم يُرفَض.',
    a15dChosenBy: 'اختاره: ',
    a15dTaggedBySystem: 'حدّده النظام',
    rfqCommChannelPortal: 'بوابة إلكترونية',
    // OWNER DECISION 133 section 3 ruling 2 -- HERS, sliced from her own sentence.
    rfqCommChannelWrittenNotice: 'تبليغ خطي',
    rfqCommChannelMeeting: 'اجتماع',
    rfqCommChannelOther: 'أخرى',

    // Enum labels — ClientDecisionRoute
    cdRoutePlacement: 'تنسيب',
    cdRouteClosedLost: 'إغلاق (خسارة)',
    cdRouteRenegotiate: 'إعادة تفاوض',

    // QuotationsSection.tsx
    quoteSectionHeading: 'العروض المقدَّمة',
    quoteSectionIntro:
      'سلسلة إصدارات واحدة لكل مؤمِّن. تُحفظ إعادة التفاوض كإصدار جديد — تبقى الشروط ' +
      'السابقة محفوظة ولا تُستبدل أبداً.',
    quoteLoadError: 'تعذر تحميل العروض — حاول مرة أخرى.',
    quoteNoneYet: 'لا توجد عروض مسجَّلة بعد.',
    quoteVersionCountOne: 'إصدار {version} · {count} إصدار',
    quoteVersionCountOther: 'إصدار {version} · {count} إصدارات',
    quoteTermPremium: 'القسط',
    quoteTermDeductible: 'التحمُّل',
    quoteTermLiabilityLimit: 'حد المسؤولية',
    quoteTermBiPeriod: 'فترة تعطل الأعمال',
    quoteTermCommissionRate: 'نسبة العمولة',
    quoteBiPeriodMonthsOne: '{months} شهر',
    quoteBiPeriodMonthsOther: '{months} أشهر',
    quoteTermExclusions: 'الاستثناءات',
    quoteTermConditions: 'الشروط',
    quoteHideHistoryButton: 'إخفاء السجل',
    quoteVersionHistoryButton: 'سجل الإصدارات',
    quoteReviseButton: 'مراجعة (إصدار جديد)',
    quoteColumnRound: 'الجولة',
    quoteColumnDeltaPremium: 'Δ القسط',
    quoteColumnTermsChanged: 'الشروط المتغيّرة',
    quoteColumnCaptured: 'تاريخ التسجيل',
    quoteRoundLabel: 'الجولة {round}',
    quoteOpeningQuote: 'العرض الافتتاحي',
    quoteCurrentBadge: 'الحالي',
    quoteNoTermChange: 'لا تغيير في الشروط',
    quoteCaptureHeading: 'تسجيل عرض',
    quoteReviseHeading: 'مراجعة — حفظ إصدار جديد',
    quotePremiumRequiredError: 'القسط مطلوب.',
    quotePickInsurerError: 'اختر المؤمِّن الذي قدَّم هذا العرض.',
    quoteSaveError: 'تعذر حفظ العرض — حاول مرة أخرى.',
    quoteInsurerLabel: 'المؤمِّن',
    quoteSelectInsurerOption: 'اختر مؤمِّناً…',
    quoteAllShortlistedHaveQuote:
      'كل مؤمِّن في القائمة المختصرة لديه عرض بالفعل (راجعه) أو رفض.',
    quoteRevisingHint:
      'مراجعة الإصدار الحالي. معرّف طلب عرض الأسعار / المؤمِّن موروثان.',
    quotePremiumLabel: 'القسط *',
    quoteCurrencyLabel: 'العملة',
    quoteDeductibleLabel: 'التحمُّل',
    quoteLiabilityLimitLabel: 'حد المسؤولية',
    quoteBiPeriodLabel: 'فترة تعطل الأعمال (أشهر)',
    quoteCommissionRateLabel: 'نسبة العمولة %',
    quoteCommissionRateHint:
      'إن تُرِك فارغاً فلن يُحسَب ارتجاعُ العمولة، ولا يُعدَّل العرضُ بعد التنسيب.',
    quoteExclusionsLabel: 'الاستثناءات',
    quoteConditionsLabel: 'الشروط',
    quoteNegotiationNotesLabel:
      'ملاحظات التفاوض (ما طُلب / ما تم التنازل عنه في هذه الجولة)',
    quoteSavingButton: 'جارٍ الحفظ…',
    quoteCaptureQuoteButton: 'تسجيل العرض',
    quoteSaveNewVersionButton: 'حفظ إصدار جديد',

    // ComparisonSection.tsx
    comparisonHeading: 'المقارنة',
    comparisonIntro:
      'تُبنى من كل عرض بإصداره الحالي — السعر إلى جانب التغطية والاستثناءات ' +
      'والتحمُّلات والحدود، وتقييمات جودة/خدمة المؤمِّن (اختياري). لا تُقارَن الأسعار وحدها أبداً.',
    comparisonLoadError: 'تعذر تحميل المقارنة — حاول مرة أخرى.',
    comparisonNoneYet: 'لم تُبنَ مقارنة بعد.',
    comparisonNoneYetPlacementHint:
      ' سجّل عرضاً واحداً على الأقل، ثم ابنِ المصفوفة.',
    comparisonBuiltAt: 'بُنيت بتاريخ {date}',
    comparisonDownloadButton: 'تنزيل المقارنة (PDF)',
    comparisonDownloadError: 'تعذر إنشاء مستند المقارنة — حاول مرة أخرى.',
    comparisonColumnPremium: 'القسط',
    comparisonColumnDeductible: 'التحمُّل',
    comparisonColumnLiabilityLimit: 'حد المسؤولية',
    comparisonColumnBiPeriod: 'فترة تعطل الأعمال',
    comparisonColumnCommissionPercent: 'نسبة العمولة %',
    comparisonColumnQuality: 'الجودة',
    comparisonColumnService: 'الخدمة',
    comparisonColumnExclusionsConditions: 'الاستثناءات / الشروط',
    comparisonSupersededSuffix: 'مستبدَل',
    comparisonSupersededTitle:
      'رُوجع هذا العرض بعد بناء المصفوفة — أعد البناء للتحديث.',
    comparisonBiPeriodAbbrev: '{months} شهر',
    comparisonMissingInsurersLabel: 'لا يوجد عرض للمقارنة:',
    comparisonDeclinedInsurersLabel: 'رافضون:',
    comparisonScoresHeading: 'تقييمات جودة / خدمة المؤمِّن (0–100، اختياري)',
    comparisonScoreColumnInsurer: 'المؤمِّن',
    comparisonScoreColumnQuality: 'الجودة',
    comparisonScoreColumnService: 'الخدمة',
    comparisonQualityScoreAria: 'تقييم الجودة لـ {name}',
    comparisonServiceScoreAria: 'تقييم الخدمة لـ {name}',
    comparisonBuildError: 'تعذر بناء المقارنة — حاول مرة أخرى.',
    comparisonBuildingButton: 'جارٍ البناء…',
    comparisonRebuildButton: 'إعادة بناء المقارنة',
    comparisonBuildButton: 'بناء المقارنة',

    // RecommendationSection.tsx
    recSectionHeading: 'توصية الوسيط',
    /*
     * ✍️ WRITTEN BY THE ENGINEER under decision 180 ruling 1 — the two reasons a recommendation
     * cannot be sent yet. Recorded in `docs/arabic-written-by-engineer.md`.
     *
     * These were the api's own ENGLISH sentences, one per bullet on the screen an underwriter sends
     * from. Each now says WHAT IS MISSING and WHO SUPPLIES IT, because the underwriter reading this
     * is often not the person who can clear it: the approval is a senior officer's and the
     * disclosure is the discloser's own.
     *
     * ⛔ «موافقة» AND «إفصاح تضارب المصالح» are DECIDED TERMS used as they are (ruling 3) — the
     * second is the name of the register at `/settings/security` and of the act on this very
     * screen, and a synonym would make one thing read as two.
     */
    recBlockedApprovalRequired:
      'يحتاج إلى موافقة مسؤول أعلى، لأن قسط العرض الموصى به يتجاوز الحدّ المستهدف للفرصة. اطلب الموافقة من صاحبها.',
    recBlockedCoiDisclosureRequired:
      'يحتاج إلى إفصاح تضارب المصالح قبل إرساله. يسجّله من عليه التضارب بنفسه من هذه الشاشة.',
    recSectionIntro:
      'مبرر موثّق على كل العوامل الستة. فوق حد القسط المستهدف للفرصة التجارية تلزم ' +
      'موافقة موظف أول؛ واختيار عمولة أعلى بشكل جوهري مقارنةً بعرض مماثل يستلزم إفصاح ' +
      'تضارب مصالح — كلاهما قبل إمكانية الإرسال.',
    recLoadError: 'تعذر تحميل التوصية — حاول مرة أخرى.',
    recThresholdLabel: 'حد القسط المستهدف',
    recThresholdCurrent: '(الحالي: {amount})',
    recSetButton: 'ضبط',
    recClearButton: 'مسح',
    recDraftHeading: 'صياغة التوصية',
    recQuoteLabel: 'العرض الموصى به',
    recSelectQuoteOption: 'اختر العرض الموصى به…',
    recCommissionSuffix: ' · {percent}% عمولة',
    recNoCurrentQuotes: 'لا توجد عروض بإصدار حالي على هذه الفرصة التجارية بعد.',
    recRationaleLabel: 'المبرر العام',
    /*
     * MESSAGE 74 ROW 7k — the optional note beside each factor's chosen reason (167/12,
     * «وملاحظة اختيارية»).
     *
     * ⛔ NO NEW WORD: «ملاحظة» is this product's own word for a free line beside a recorded
     * fact — the RFQ correspondence pane and the decline panel both use it — and «(اختيارية)»
     * is the suffix every optional field carries.
     */
    recFactorNoteLabel: 'ملاحظة (اختيارية)',
    recDraftingButton: 'جارٍ الصياغة…',
    recDraftButton: 'صياغة التوصية',
    recNoneYet: 'لم تُصَغ توصية بعد.',
    recSentToClientBadge: 'أُرسلت إلى العميل',
    recReadyToSendBadge: 'جاهزة للإرسال',
    recBlockedBadge: 'محظورة',
    recApprovalLabel: 'الموافقة:',
    recApprovalNotRequired: 'غير مطلوبة (أقل من الحد)',
    recApprovalApproved: 'معتمدة',
    recApprovalRequiredAwaiting: 'مطلوبة — بانتظار موظف أول',
    recCoiLabel: 'تضارب المصالح:',
    recCoiNone: 'لم يُكتشف',
    recCoiDisclosed: 'أُفصح عنه',
    recCoiFlagged:
      'مُعلَّم (يكسب المؤمِّن الموصى به عمولة أعلى بنسبة {percent}% من عرض مماثل) — يلزم الإفصاح',
    recApproveButton: 'اعتماد',
    recSendButton: 'إرسال إلى العميل',
    recDownloadReportButton: 'تنزيل التقرير (PDF)',
    recDownloadError: 'تعذر إنشاء تقرير التوصية — حاول مرة أخرى.',
    recActionError: 'تعذر إتمام هذا الإجراء — حاول مرة أخرى.',
    recCoiDisclosureLabel: 'إفصاح تضارب المصالح',
    recCoiDisclosurePlaceholder: 'ما الذي أُفصح عنه للعميل، ومتى.',
    recRecordDisclosureButton: 'تسجيل الإفصاح',
    recDisclosedLabel: 'تم الإفصاح:',

    // Rationale factor labels
    recFactorCoverage: 'التغطية',
    recFactorPrice: 'السعر',
    recFactorFinancialStrength: 'القوة المالية للمؤمِّن',
    recFactorClaimsService: 'خدمة المطالبات',
    recFactorDeductible: 'التحمُّل',
    recFactorPolicyConditions: 'شروط الوثيقة',

    // ClientDecisionSection.tsx
    cdSectionHeading: 'قرار العميل',
    cdSectionIntro:
      'قرار واحد لكل فرصة تجارية. قبول ← التنسيب، رفض ← إغلاق الطلب، أي "طلب" ← إعادة تفاوض.',
    cdLoadError: 'تعذر تحميل قرار العميل — حاول مرة أخرى.',
    cdEvidenceRefRequiredError: 'مرجع الإثبات مطلوب.',
    cdRecordError: 'تعذر تسجيل القرار — حاول مرة أخرى.',
    cdEvidenceLabel: 'الإثبات:',
    cdRecordedMeta: 'سُجِّل بتاريخ {date} · الفرصة التجارية الآن {status}',
    cdDecisionLabel: 'القرار',
    cdEvidenceTypeLabel: 'نوع الإثبات',
    cdEvidenceRefLabel: 'مرجع الإثبات',
    cdEvidenceRefPlaceholder:
      'معرّف المستند / مغلف التوقيع الإلكتروني / مرجع البريد الإلكتروني',
    cdNotesLabel: 'ملاحظات (اختياري)',
    cdRecordingButton: 'جارٍ التسجيل…',
    cdRecordButton: 'تسجيل قرار العميل',
    cdNoneYet: 'لم يُسجَّل قرار عميل بعد.',
    cdRoutingIncompleteSuffix: '(التوجيه غير مكتمل)',

    // ClientDecisionType option labels
    cdTypeAccept: 'قبول كما هو موصى به',
    cdTypeReject: 'رفض',
    cdTypeFurtherNegotiation: 'طلب مزيد من التفاوض',
    cdTypeAlternativeOptions: 'طلب خيارات بديلة',
    cdTypePriceReduction: 'طلب تخفيض السعر',
    cdTypeCoverageIncrease: 'طلب زيادة التغطية',

    // EvidenceType option labels
    cdEvidenceESignature: 'توقيع إلكتروني',
    cdEvidenceSignature: 'توقيع خطي',
    cdEvidenceEmailConfirmation: 'تأكيد عبر البريد الإلكتروني',
  },
  EN: {
    insurerDeactivatedBadge: 'No longer dealt with',
    insurerDeactivatedExplain:
      'Your office has stopped dealing with this company. The recorded quote is genuine and stays in the comparison, but a policy cannot be placed with them until they are reactivated.',
    // opportunities/page.tsx
    oppListHeading: 'RFQ / market',
    oppListIntro:
      'A finalized insurance program is taken to market as an ' +
      'Opportunity. Open one to raise an RFQ per insurance line and send it to ' +
      'a shortlist of insurers.',
    oppListRefusalAct: 'view opportunities',
    /* Decision 152 ratifies the ARABIC. The English is ours, as every English half here
       is — capitalised for a control, where the refusal's own is mid-sentence. */
    oppListOpenButton: 'View opportunities',
    oppCustomerNotFound:
      'This customer could not be found — it may not exist, or you may not have access to it.',
    oppListLoadError: 'Could not load opportunities — try again.',
    oppListNoneYet:
      'No opportunities for this customer yet. Open a finalized insurance ' +
      'program and choose "Take to market" to create one.',
    oppCardHeading: 'Opportunity — {customer}',
    oppRenewal: 'Renewal',
    oppNewBusiness: 'New business',
    oppCreatedMeta: '{type} · created {date}',
    /* 🔴 OWNER DECISION 150 RULING 1 — see the Arabic note; every value is a span already
       shipping for the same thing. */
    oppListCustomerLabel: 'Client',
    oppListNoRecords: 'No records.',
    oppNoCustomerSelectedPrefix: 'No customer selected — open a customer from',
    oppNoCustomerSelectedSuffix:
      'and reach its opportunities from a finalized insurance program.',

    // opportunities/[id]/page.tsx
    oppDetailBackButton: '← All opportunities',
    oppDetailNotFound:
      'This opportunity could not be found — it may not exist, or you may not have access to it.',
    oppDetailLoadError: 'Could not load this opportunity — try again.',
    oppDetailHeading: 'Opportunity — {customer}',
    oppDetailStatusLine: 'Status: {status}',
    oppDetailFromProgramPrefix: 'From insurance program',
    oppCreateRfqButton: 'Create RFQ for a line',
    oppRfqsHeading: 'RFQs',
    oppRfqsNone:
      'No RFQs yet. Create one per insurance line and send it to a shortlist of insurers.',
    oppRfqIssuedMeta: 'Issued {date} · {breakdown}',
    oppRfqNoInsurersYet: 'no insurers yet',
    oppClaimsConsentLabel: 'Claims consent',

    // rfqs/page.tsx
    /* MESSAGE 75 ROW 5 — her walk sentences 3, 87 and 88. */
    rfqListIntro:
      "The quote requests your office has sent to insurers — one per insurance line, with each company's answer and when it arrived.",
    rfqListHeading: 'RFQs',
    rfqListRefusalAct: 'view requests for quotation',
    rfqListParentNotFound:
      'That parent could not be found — it may not exist, or you may not have access to it.',
    rfqListLoadError: 'Could not load RFQs — try again.',
    rfqListNone: 'No RFQs.',
    rfqOpportunityStatusRefusal:
      'An RFQ cannot be raised on this opportunity because it is at {status}.',
    rfqListCustomerLabel: 'Client',
    rfqListLineLabel: 'Insurance line',
    rfqListInsurerLabel: 'Insurer',
    rfqListIssuedMeta: 'Issued {date}',
    rfqListNoParentPrefix:
      'No opportunity or customer selected — open one from',
    rfqListNoParentLinkLabel: 'RFQ / market',

    // rfqs/new/page.tsx
    rfqNewHeading: 'New RFQ',
    rfqNewIntro:
      'Create one RFQ for one insurance line and send it to a ' +
      'shortlist of insurers. Each insurer starts at SENT.',
    rfqNewRefusalAct: 'raise a request for quotation',
    a15dDeclareRefusalAct:
      'declare that this quote request is going to fewer than three insurance companies with no exemption',
    rfqNewInsurerListLoadError: 'Could not load the insurer list — try again.',
    rfqNewLineLabel: 'Insurance line',
    rfqNewShortlistLegend: 'Insurer shortlist',
    rfqNewShortlistHint: 'Select at least one insurer.',
    rfqNewNoInsurersOnFile: 'No insurers on file.',
    rfqNewThresholdLabel: 'Follow-up threshold (business days)',
    rfqNewThresholdHint:
      'The nightly sweep raises a follow-up alert on any insurer that has not ' +
      'responded within this many Jordan business days.',
    rfqNewCreatingButton: 'Creating…',
    rfqNewCreateButton: 'Create RFQ',
    rfqNewCreateError: 'Could not create the RFQ — try again.',
    rfqNewNoOpportunitySelectedPrefix:
      'No opportunity selected — open an opportunity from',
    rfqNewNoOpportunitySelectedSuffix: 'and create the RFQ from there.',

    // rfqs/[id]/page.tsx
    rfqDetailBackButton: '← Back to the opportunity',
    /* See the Arabic above: the ambiguity is deliberate, the uninformative tail was not. */
    rfqDetailNotFound:
      'This RFQ could not be found. If you expected this record and cannot see it, it may not be one of your files — check the reference, or ask the file’s owner.',
    rfqDetailLoadError: 'Could not load this RFQ — try again.',
    rfqDetailCommsLoadError:
      'Could not load the correspondence log — try again.',
    rfqDetailHeading: 'RFQ — {line}',
    rfqResponsible: 'Responsible employee: {name}',
    rfqFollowUpThresholdOne:
      'Issued {date} · follow-up threshold {count} business day',
    rfqFollowUpThresholdOther:
      'Issued {date} · follow-up threshold {count} business days',
    rfqConsentLabel: 'RFQ / market placement consent',
    rfqSubmissionsHeading: 'Insurer submissions',
    rfqSubmissionsHint:
      'A status of NO_RESPONSE may be set by the nightly follow-up sweep once the threshold above has lapsed.',
    rfqSubmissionsNone: 'No insurers on this RFQ.',
    rfqColumnInsurer: 'Insurer',
    rfqColumnSent: 'Sent',
    rfqColumnResponded: 'Responded',
    rfqColumnFollowUpAlert: 'Follow-up alert',
    rfqColumnSetStatus: 'Set status',
    rfqSetStatusAria: 'Set status for {name}',
    rfqUpdateStatusError: 'Could not update the insurer status — try again.',
    rfqAddInsurersHeading: 'Add insurers to the shortlist',
    rfqAddInsurersLoadError: 'Could not load the insurer list — try again.',
    rfqAllInsurersAlreadyOnRfq: 'Every insurer on file is already on this RFQ.',
    rfqAddingButton: 'Adding…',
    rfqAddSelectedButton: 'Add selected',
    rfqAddInsurersError: 'Could not add insurers — try again.',
    rfqAddInsurersButton: 'Add insurers…',
    rfqCorrespondenceHeading: 'Correspondence',
    rfqCorrespondenceIntro:
      'Insurer queries during the market phase, and the answers / additional information supplied.',
    rfqCorrespondenceNone: 'Nothing logged yet.',
    rfqColumnWhen: 'When',
    rfqColumnDirection: 'Direction',
    rfqColumnChannel: 'Channel',
    rfqColumnExchange: 'Exchange',
    rfqPanelWide: 'Panel',
    rfqLogExchangeHeading: 'Log an exchange',
    rfqLogExchangeError: 'Could not log the exchange — try again.',
    rfqDirectionLabel: 'Direction',
    rfqChannelLabel: 'Channel',
    rfqNegotiationNotesPlaceholder:
      'e.g. asked for 5% off and the flood exclusion struck',
    rfqCommInsurerLabel: 'Insurer (optional)',
    rfqCommInsurerWholePanel: 'Whole panel',
    rfqCommSubjectLabel: 'Subject (optional)',
    rfqCommBodyLabel: 'Exchange',
    rfqLoggingButton: 'Logging…',
    rfqLogExchangeButton: 'Log exchange',
    rfqDirectionInboundOption: 'INBOUND — insurer asked us',
    rfqDirectionOutboundOption: 'OUTBOUND — we answered / sent info',

    // Enum labels — OpportunityStatus
    oppStatusNeedsConfirmed: 'Needs confirmed',
    oppStatusRfqIssued: 'RFQ issued',
    oppStatusQuotesReceived: 'Quotes received',
    oppStatusComparisonBuilt: 'Comparison built',
    oppStatusRecommendationDrafted: 'Recommendation drafted',
    oppStatusSentToClient: 'Sent to client',
    oppStatusClientDecision: 'Client decision',
    oppStatusPlacement: 'Placement',
    oppStatusRenegotiate: 'Renegotiate',
    oppStatusClosedLost: 'Closed lost',

    // Enum labels — RfqInsurerStatus
    rfqInsurerStatusReadyToSend: 'Ready to send',
    rfqInsurerMarkSent: 'Mark as sent',
    rfqDeclineHeading: 'Why the company declined',
    rfqDeclineIntro:
      'Recorded for reporting and for the relationship with the company. Nothing follows from it and it binds the company to nothing.',
    rfqDeclineReasonLabel: 'Reason (optional)',
    rfqDeclineNoteLabel: 'Note (optional)',
    rfqDeclineConfirm: 'Record the decline',
    rfqInsurerStatusChoose: 'Choose a status…',
    rfqInsurerNotSentYet: 'Not sent yet',
    rfqInsurerNoResponseYet: 'No reply yet',
    rfqInsurerNoAlertSent: 'No alert sent',
    rfqInsurerStatusSent: 'Sent',
    rfqInsurerStatusViewed: 'Viewed',
    rfqInsurerStatusQuoted: 'Quoted',
    rfqInsurerStatusDeclined: 'Declined',
    rfqInsurerStatusNoResponse: 'No response',

    // Enum labels — communication direction/channel
    rfqCommDirectionInboundBadge: 'Inbound',
    rfqCommDirectionOutboundBadge: 'Outbound',
    rfqCommChannelEmail: 'Email',
    rfqCommChannelCall: 'Call',
    // ART. 15/d. The Arabic is hers (OWNER DECISION 133); this mirrors it. `{ceiling}`
    // renders from the legal-values row at the request's own date, never typed in.
    a15dQuestion:
      'This request is going to fewer than three insurance companies. What is the ground for exemption?',
    a15dExemption1: 'On the renewal of individual medical insurance contracts.',
    a15dExemption2:
      'On the renewal of group medical insurance contracts, to a maximum of three consecutive years.',
    a15dExemption3: 'In defined-benefit and defined-coverage contracts.',
    a15dExemption4:
      'In motor insurance contracts, medical insurance contracts and goods-in-transit contracts whose annual premium does not exceed {ceiling} dinars, conditional on relying on the underwriting policies of at least three insurance companies.',
    a15dExemption5:
      "At the customer's request, through the approved means of notification.",
    a15dPremiumLabel: 'Expected annual premium (JOD)',
    a15dEvidenceLabel:
      "The customer's request, arriving by an approved means of notification",
    a15dEvidenceNoneYet:
      'No inbound message from this customer by an approved means of notification yet. ' +
      'You may carry on, and log the request in Communications so it is on record.',
    a15dExemptionLacksEvidence: 'without evidence',
    a15dAttachEvidenceButton: 'Attach the message',
    a15dAttachEvidenceError: 'Could not attach the message.',
    a15dPremiumAlert:
      'Notice: the premium on the quotation received is above {ceiling} dinars, which is the ceiling of the exemption chosen for this request. The request has NOT been refused.',
    a15dChosenBy: 'Chosen by: ',
    a15dTaggedBySystem: 'Determined by the system',
    rfqCommChannelPortal: 'Portal',
    rfqCommChannelWrittenNotice: 'Written notice',
    rfqCommChannelMeeting: 'Meeting',
    rfqCommChannelOther: 'Other',

    // Enum labels — ClientDecisionRoute
    cdRoutePlacement: 'Placement',
    cdRouteClosedLost: 'Closed lost',
    cdRouteRenegotiate: 'Renegotiate',

    // QuotationsSection.tsx
    quoteSectionHeading: 'Quotations',
    quoteSectionIntro:
      'One version chain per insurer. A renegotiation is saved as a new ' +
      'version — the previous terms are kept, never overwritten.',
    quoteLoadError: 'Could not load quotations — try again.',
    quoteNoneYet: 'No quotations captured yet.',
    quoteVersionCountOne: 'v{version} · {count} version',
    quoteVersionCountOther: 'v{version} · {count} versions',
    quoteTermPremium: 'Premium',
    quoteTermDeductible: 'Deductible',
    quoteTermLiabilityLimit: 'Liability limit',
    quoteTermBiPeriod: 'BI period',
    quoteTermCommissionRate: 'Commission rate',
    quoteBiPeriodMonthsOne: '{months} month',
    quoteBiPeriodMonthsOther: '{months} months',
    quoteTermExclusions: 'Exclusions',
    quoteTermConditions: 'Conditions',
    quoteHideHistoryButton: 'Hide history',
    quoteVersionHistoryButton: 'Version history',
    quoteReviseButton: 'Revise (new version)',
    quoteColumnRound: 'Round',
    quoteColumnDeltaPremium: 'Δ premium',
    quoteColumnTermsChanged: 'Terms changed',
    quoteColumnCaptured: 'Captured',
    quoteRoundLabel: 'Round {round}',
    quoteOpeningQuote: 'Opening quote',
    quoteCurrentBadge: 'current',
    quoteNoTermChange: 'no term change',
    quoteCaptureHeading: 'Capture a quote',
    quoteReviseHeading: 'Revise — save a new version',
    quotePremiumRequiredError: 'Premium is required.',
    quotePickInsurerError: 'Pick the insurer this quote is from.',
    quoteSaveError: 'Could not save the quotation — try again.',
    quoteInsurerLabel: 'Insurer',
    quoteSelectInsurerOption: 'Select an insurer…',
    quoteAllShortlistedHaveQuote:
      'Every shortlisted insurer already has a quotation (revise it) or has declined.',
    quoteRevisingHint:
      'Revising the current version. rfqId / insurer are inherited.',
    quotePremiumLabel: 'Premium *',
    quoteCurrencyLabel: 'Currency',
    quoteDeductibleLabel: 'Deductible',
    quoteLiabilityLimitLabel: 'Liability limit',
    quoteBiPeriodLabel: 'BI period (months)',
    quoteCommissionRateLabel: 'Commission rate %',
    quoteCommissionRateHint:
      'Leave blank only if the insurer quoted no rate. Without it the conflict-of-interest check cannot run, and a cancellation or negative endorsement on the resulting policy cannot be auto-computed — and a quotation cannot be edited after placement.',
    quoteExclusionsLabel: 'Exclusions',
    quoteConditionsLabel: 'Conditions',
    quoteNegotiationNotesLabel:
      'Negotiation notes (what was requested / conceded this round)',
    quoteSavingButton: 'Saving…',
    quoteCaptureQuoteButton: 'Capture quote',
    quoteSaveNewVersionButton: 'Save new version',

    // ComparisonSection.tsx
    comparisonHeading: 'Comparison',
    comparisonIntro:
      'Built from every current-version quotation — price alongside coverage, ' +
      'exclusions, deductibles, limits, and (optional) insurer quality / ' +
      'service scores. Never price alone.',
    comparisonLoadError: 'Could not load the comparison — try again.',
    comparisonNoneYet: 'No comparison built yet.',
    comparisonNoneYetPlacementHint:
      ' Capture at least one quotation, then build the matrix.',
    comparisonBuiltAt: 'Built {date}',
    comparisonDownloadButton: 'Download comparison (PDF)',
    comparisonDownloadError:
      'Could not generate the comparison document — try again.',
    comparisonColumnPremium: 'Premium',
    comparisonColumnDeductible: 'Deductible',
    comparisonColumnLiabilityLimit: 'Liability limit',
    comparisonColumnBiPeriod: 'BI period',
    comparisonColumnCommissionPercent: 'Commission %',
    comparisonColumnQuality: 'Quality',
    comparisonColumnService: 'Service',
    comparisonColumnExclusionsConditions: 'Exclusions / conditions',
    comparisonSupersededSuffix: 'superseded',
    comparisonSupersededTitle:
      'This quotation was revised after the matrix was built — rebuild to refresh.',
    comparisonBiPeriodAbbrev: '{months} mo',
    comparisonMissingInsurersLabel: 'No quote to compare:',
    comparisonDeclinedInsurersLabel: 'Declined:',
    comparisonScoresHeading:
      'Insurer quality / service scores (0–100, optional)',
    comparisonScoreColumnInsurer: 'Insurer',
    comparisonScoreColumnQuality: 'Quality',
    comparisonScoreColumnService: 'Service',
    comparisonQualityScoreAria: 'Quality score for {name}',
    comparisonServiceScoreAria: 'Service score for {name}',
    comparisonBuildError: 'Could not build the comparison — try again.',
    comparisonBuildingButton: 'Building…',
    comparisonRebuildButton: 'Rebuild comparison',
    comparisonBuildButton: 'Build comparison',

    // RecommendationSection.tsx
    recSectionHeading: 'Broker recommendation',
    recBlockedApprovalRequired:
      "Needs a senior officer's approval, because the recommended premium exceeds the opportunity's target threshold. Ask whoever holds it.",
    recBlockedCoiDisclosureRequired:
      'Needs the conflict-of-interest disclosure before it can be sent. Whoever has the conflict records it themselves, from this screen.',
    recSectionIntro:
      "Documented rationale on all six factors. Above the Opportunity's " +
      'target premium threshold it needs senior-officer approval; a ' +
      'materially higher-commission pick over a comparable quote needs a ' +
      'conflict-of-interest disclosure — both before it can be sent.',
    recLoadError: 'Could not load the recommendation — try again.',
    recThresholdLabel: 'Target premium threshold',
    recThresholdCurrent: '(current: {amount})',
    recSetButton: 'Set',
    recClearButton: 'Clear',
    recDraftHeading: 'Draft the recommendation',
    recQuoteLabel: 'Recommended quotation',
    recSelectQuoteOption: 'Select the recommended quote…',
    recCommissionSuffix: ' · {percent}% commission',
    recNoCurrentQuotes:
      'No current-version quotations on this opportunity yet.',
    recRationaleLabel: 'Overall rationale',
    recFactorNoteLabel: 'Note (optional)',
    recDraftingButton: 'Drafting…',
    recDraftButton: 'Draft recommendation',
    recNoneYet: 'No recommendation drafted yet.',
    recSentToClientBadge: 'sent to client',
    recReadyToSendBadge: 'ready to send',
    recBlockedBadge: 'blocked',
    recApprovalLabel: 'Approval:',
    recApprovalNotRequired: 'not required (below threshold)',
    recApprovalApproved: 'approved',
    recApprovalRequiredAwaiting: 'required — awaiting a senior officer',
    recCoiLabel: 'Conflict of interest:',
    recCoiNone: 'none detected',
    recCoiDisclosed: 'disclosed',
    recCoiFlagged:
      'flagged (recommended insurer earns {percent}% more commission than a comparable quote) — disclosure required',
    recApproveButton: 'Approve',
    recSendButton: 'Send to client',
    recDownloadReportButton: 'Download report (PDF)',
    recDownloadError:
      'Could not generate the recommendation report — try again.',
    recActionError: 'That action could not be completed — try again.',
    recCoiDisclosureLabel: 'Conflict-of-interest disclosure',
    recCoiDisclosurePlaceholder: 'What was disclosed to the client, and when.',
    recRecordDisclosureButton: 'Record disclosure',
    recDisclosedLabel: 'Disclosed:',

    // Rationale factor labels
    recFactorCoverage: 'Coverage',
    recFactorPrice: 'Price',
    recFactorFinancialStrength: 'Insurer financial strength',
    recFactorClaimsService: 'Claims service',
    recFactorDeductible: 'Deductible',
    recFactorPolicyConditions: 'Policy conditions',

    // ClientDecisionSection.tsx
    cdSectionHeading: 'Client decision',
    cdSectionIntro:
      'One decision per opportunity. Accept → placement, Reject → close the ' +
      'request, any "request" → renewed negotiation.',
    cdLoadError: 'Could not load the client decision — try again.',
    cdEvidenceRefRequiredError: 'An evidence reference is required.',
    cdRecordError: 'Could not record the decision — try again.',
    cdEvidenceLabel: 'Evidence:',
    cdRecordedMeta: 'Recorded {date} · opportunity now {status}',
    cdDecisionLabel: 'Decision',
    cdEvidenceTypeLabel: 'Evidence type',
    cdEvidenceRefLabel: 'Evidence reference',
    cdEvidenceRefPlaceholder: 'document id / e-signature envelope / email ref',
    cdNotesLabel: 'Notes (optional)',
    cdRecordingButton: 'Recording…',
    cdRecordButton: 'Record client decision',
    cdNoneYet: 'No client decision recorded yet.',
    cdRoutingIncompleteSuffix: '(routing incomplete)',

    // ClientDecisionType option labels
    cdTypeAccept: 'Accept as recommended',
    cdTypeReject: 'Reject',
    cdTypeFurtherNegotiation: 'Request further negotiation',
    cdTypeAlternativeOptions: 'Request alternative options',
    cdTypePriceReduction: 'Request price reduction',
    cdTypeCoverageIncrease: 'Request coverage increase',

    // EvidenceType option labels
    cdEvidenceESignature: 'E-signature',
    cdEvidenceSignature: 'Wet signature',
    cdEvidenceEmailConfirmation: 'Email confirmation',
  },
} as const;
