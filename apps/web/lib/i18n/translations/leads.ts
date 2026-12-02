// /leads (leads/page.tsx, LeadIntakeForm.tsx) — Process 1, Lead Management.
//
// ⚠️ `LeadPipelineBoard.tsx` IS GONE (owner message 66 §3). It was the five-column board decision
// 166 replaces by name — «اليوم: خمس أعمدة، وكل عمود بيطوَل مع كل عميل جديد» — and nothing
// imported it once `/leads` wore the `Pipeline` piece. ⛔ Its three keys below (`leadsNoneYet`,
// `leadsColumnEmpty`, `leadsCardAria`) are KEPT: the `oppListCustomerLabel` precedent is that her
// Arabic is not deleted because a layout changed.
export const LEADS = {
  AR: {
    leadsHeading: 'العملاء المحتملون',
    leadsProcessIntro:
      'التقاط عميل محتمل من أي مصدر اكتساب ونقله عبر مسار المبيعات (جديد ← تم التواصل ← مؤهل ← تحويل إلى عميل مرتقب، أو استبعاد في أي مرحلة).',
    leadsPipelineHeading: 'مسار المبيعات',
    leadsRefusalAct: 'عرض العملاء المحتملين',
    leadsNoneYet: 'لا يوجد عملاء محتملون بعد — أضف واحداً أعلاه لبدء مسارك.',
    leadsColumnEmpty: 'فارغة',

    leadsNewLeadHeading: 'عميل محتمل جديد',
    leadsFullNameLabel: 'الاسم الكامل',
    leadsFullNamePlaceholder: 'مثال: أحمد الفلاني',
    leadsSourceLabel: 'المصدر',
    leadsPhoneLabel: 'رقم الهاتف (اختياري)',
    leadsEmailLabel: 'البريد الإلكتروني (اختياري)',
    leadsMarketingConsentLabel: 'وافق هذا العميل المحتمل على تلقي الرسائل التسويقية',
    leadsConsentTextVersionLabel: 'إصدار نص الموافقة',
    leadsAddButton: 'إضافة عميل محتمل',
    leadsAddingButton: 'جارٍ الإضافة…',
    leadsAddedMessage: 'تمت إضافة العميل المحتمل "{name}" إلى مسارك.',
    leadsCreateError: 'تعذر إنشاء العميل المحتمل — حاول مرة أخرى.',
    leadsUpdateError: 'تعذر تحديث هذا العميل المحتمل — حاول مرة أخرى.',
    leadsCardAria: 'عميل محتمل: {name}',

    leadStatusNew: 'جديد',
    leadStatusContacted: 'تم التواصل',
    leadStatusQualified: 'مؤهل',
    leadStatusConvertedToProspect: 'تم التحويل إلى عميل مرتقب',
    leadStatusDisqualified: 'مستبعد',

    leadMoveToNew: 'جديد',
    leadMoveToContacted: 'وضع علامة تم التواصل',
    leadMoveToQualified: 'وضع علامة مؤهل',
    leadMoveToConvertedToProspect: 'تحويل إلى عميل مرتقب',
    leadMoveToDisqualified: 'استبعاد',

    leadSourceReferral: 'إحالة',
    leadSourceWebsite: 'الموقع الإلكتروني',
    leadSourceSocialMedia: 'وسائل التواصل الاجتماعي',
    leadSourceCampaign: 'حملة تسويقية',
    leadSourceTender: 'مناقصة',
    leadSourceBankPartner: 'شريك بنكي',
    leadSourceStrategicPartner: 'شريك استراتيجي',
    leadSourceExCustomer: 'عميل سابق',
    leadSourceRenewal: 'فرصة تجديد',
    /* ── owner decision 166's pipeline («المسار»), built in message 66 by decision 184 ruling 1.
     *
     * EVERY WORD BELOW IS HERS. Decision 167/15 ratifies the approved mockup's words — «والكلمات
     * كما في الرسمة» — and `IBMS-DOC/demo/leads-pipeline-mockup-2026-11-26.html` is that mockup.
     * The rest are SLICES of strings this product already ships, named per screen rather than
     * borrowed, because one key serving two screens is one key that cannot move (decision 169
     * ruling 1).
     *
     * ⚠️ AND THE STAGE WORDS AND ACT WORDS ARE ALREADY HERE, unchanged: `leadStatus*` and
     * `leadMoveTo*` above match the mockup's own `STAGES` array byte for byte, and `leadSource*`
     * matches its `SRC` list. The mockup was drawn FROM this dictionary, which is why decision
     * 166 cost so few new words. ── */

    // «+ عميل محتمل جديد» — the mockup's header button, one of its seven marked words.
    leadsNewLeadButton: '+ عميل محتمل جديد',
    // «كل المفتوحين» — the strip's first stage, marked in the mockup.
    leadsStageAllOpen: 'كل المفتوحين',

    // The table's four fixed headings. «المصدر» is `leadsSourceLabel` above, byte-identical;
    // «الاسم» is `usrName`/`empColName`/`venColName`'s own word; «الإجراء» matches SIXTEEN
    // shipped `*ColAction` siblings; «المرحلة» is the mockup's.
    leadsColName: 'الاسم',
    leadsColSource: 'المصدر',
    leadsColStage: 'المرحلة',
    leadsColAction: 'الإجراء',
    // «في هذه المرحلة منذ» — marked in the mockup.
    leadsColDaysInStage: 'في هذه المرحلة منذ',

    // «راكد» — decision 167/15's own word for the mark. ⚠️ NOT the mockup's «واقف», which is
    // that draft's legend prose; her ruling names «راكد» and a ruling beats a draft.
    leadsStaleMark: 'راكد',

    // The filter strip, all three from the mockup.
    leadsSearchPlaceholder: 'بحث بالاسم أو الهاتف',
    leadsAllSources: 'كل المصادر',
    leadsAllOwners: 'كل الموظفين',

    // «سبب الاستبعاد» and the five reasons — all marked in the mockup, in its own order.
    leadsExclusionReasonLabel: 'سبب الاستبعاد',
    leadReasonNoInsuranceNeedNow: 'لا يحتاج تأميناً حالياً',
    leadReasonChoseAnotherBroker: 'اختار وسيطاً آخر',
    leadReasonCouldNotReach: 'لم نتمكّن من التواصل معه',
    leadReasonOutsideOfficeLicence: 'خارج نطاق ترخيص المكتب',
    leadReasonOther: 'أخرى',

    // «سجلّ التنقّلات» — marked in the mockup. «أضافه» and «نقله» are its own two verbs for the
    // first entry and every later one.
    leadsTransitionsLog: 'سجلّ التنقّلات',
    leadsHistoryAdded: 'أضافه',
    leadsHistoryMoved: 'نقله',

    /* ── ENGINEER-WRITTEN (decision 180 ruling 1), each recorded in
     * `docs/arabic-written-by-engineer.md` §٩ with its reason. The mockup's own versions of
     * these four are colloquial prose addressed to the owner («ما في عملاء بهالمرحلة»,
     * «وبيطلع فوق») rather than product copy, and one of them uses «واقف» where 167/15 ruled
     * «راكد» — so they are written in the product's own register instead of transcribed. ── */
    leadsStaleLegend: 'يُعلَّم السجل «راكد» إذا بقي في مرحلته {days} يوماً أو أكثر.',
    leadsOrderLegend: 'الأقدم في مرحلته أولاً.',
    leadsStageEmpty: 'لا يوجد عميل محتمل في هذه المرحلة.',
    leadsNoMatches: 'لا يوجد عميل محتمل يطابق ما أدخلته.',
    leadsHistoryNote: 'من نقله، وإلى أي مرحلة، ومتى. لا يُعدَّل.',
    leadsStaleSettingLabel: 'عدد الأيام قبل أن يُعلَّم السجل «راكد»',
    leadsStaleSettingHint:
      'يسري على مسار العملاء المحتملين في هذا المكتب وحده. الافتراضي عشرة أيام.',
    leadsStaleSettingSaved: 'حُفظ عدد الأيام.',
    leadsStaleSettingError: 'تعذّر حفظ عدد الأيام — حاول مرة أخرى.',
    leadsExcludeAct: 'استبعاد عميل محتمل',
    // «فتح السجل» — `usrHrRecordOpen`'s own words, byte-identical. ⛔ Not written here: the panel
    // needs a way through to `/leads/[id]`, and this product already has a phrase for exactly
    // that act.
    leadsOpenRecord: 'فتح السجل',
  },
  EN: {
    leadsHeading: 'Leads',
    leadsProcessIntro:
      'Capture a lead from any acquisition source and move it through the pipeline ' +
      '(New → Contacted → Qualified → Converted to prospect, or Disqualified at any stage).',
    leadsPipelineHeading: 'Pipeline',
    leadsRefusalAct: 'view leads',
    leadsNoneYet: 'No leads yet — add one above to start your pipeline.',
    leadsColumnEmpty: 'Empty',

    leadsNewLeadHeading: 'New lead',
    leadsFullNameLabel: 'Full name',
    leadsFullNamePlaceholder: 'e.g. Ahmad Al-Fulani',
    leadsSourceLabel: 'Source',
    leadsPhoneLabel: 'Contact phone (optional)',
    leadsEmailLabel: 'Contact email (optional)',
    leadsMarketingConsentLabel: 'This lead has agreed to receive marketing communications',
    leadsConsentTextVersionLabel: 'Consent text version',
    leadsAddButton: 'Add lead',
    leadsAddingButton: 'Adding…',
    leadsAddedMessage: 'Lead "{name}" added to your pipeline.',
    leadsCreateError: 'Could not create the lead — try again.',
    leadsUpdateError: 'Could not update this lead — try again.',
    leadsCardAria: 'Lead: {name}',

    leadStatusNew: 'New',
    leadStatusContacted: 'Contacted',
    leadStatusQualified: 'Qualified',
    leadStatusConvertedToProspect: 'Converted to prospect',
    leadStatusDisqualified: 'Disqualified',

    leadMoveToNew: 'New',
    leadMoveToContacted: 'Mark contacted',
    leadMoveToQualified: 'Mark qualified',
    leadMoveToConvertedToProspect: 'Convert to prospect',
    leadMoveToDisqualified: 'Disqualify',

    leadSourceReferral: 'Referral',
    leadSourceWebsite: 'Website',
    leadSourceSocialMedia: 'Social media',
    leadSourceCampaign: 'Campaign',
    leadSourceTender: 'Tender',
    leadSourceBankPartner: 'Bank partner',
    leadSourceStrategicPartner: 'Strategic partner',
    leadSourceExCustomer: 'Ex-customer',
    leadSourceRenewal: 'Renewal opportunity',
    /* owner decision 166's pipeline — see the Arabic half for which words are hers. */
    leadsNewLeadButton: '+ New lead',
    leadsStageAllOpen: 'All open',

    leadsColName: 'Name',
    leadsColSource: 'Source',
    leadsColStage: 'Stage',
    leadsColAction: 'Action',
    leadsColDaysInStage: 'In this stage for',

    leadsStaleMark: 'Stalled',

    leadsSearchPlaceholder: 'Search by name or phone',
    leadsAllSources: 'All sources',
    leadsAllOwners: 'All employees',

    leadsExclusionReasonLabel: 'Exclusion reason',
    leadReasonNoInsuranceNeedNow: 'Does not need insurance at the moment',
    leadReasonChoseAnotherBroker: 'Chose another broker',
    leadReasonCouldNotReach: 'We could not reach them',
    leadReasonOutsideOfficeLicence: 'Outside the office’s licence',
    leadReasonOther: 'Other',

    leadsTransitionsLog: 'Stage history',
    leadsHistoryAdded: 'Added by',
    leadsHistoryMoved: 'Moved by',

    leadsStaleLegend: 'A record is marked “Stalled” once it has sat in its stage for {days} days or more.',
    leadsOrderLegend: 'Longest in stage first.',
    leadsStageEmpty: 'No lead is in this stage.',
    leadsNoMatches: 'No lead matches what you entered.',
    leadsHistoryNote: 'Who moved it, to which stage, and when. It cannot be edited.',
    leadsStaleSettingLabel: 'Days before a record is marked “Stalled”',
    leadsStaleSettingHint:
      'Applies to this office’s leads pipeline only. The default is ten days.',
    leadsStaleSettingSaved: 'The number of days was saved.',
    leadsStaleSettingError: 'Could not save the number of days — try again.',
    leadsExcludeAct: 'exclude a lead',
    leadsOpenRecord: 'Open record',
  },
} as const;
