// Complaint management (Process #42, Domain E). Same shape as the six
// dictionaries that came before: one namespaced object per domain, every key
// prefixed so the merged flat namespace in ../translations.ts cannot collide,
// AR first and EN second, both hand-written rather than one translated from
// the other.
//
// Vocabulary follows what the existing dictionaries already established —
// شكوى (complaint), مطالبة (claim), عميل (customer), الحالة (status) — so a
// user moving between screens meets the same words for the same things.
export const COMPLAINTS = {
  AR: {
    complaintsHeading: 'الشكاوى',
    /*
     * 🔴 WALK FINDING M12 — «لا رسالة نجاح واللوحة تبقى مفتوحة».
     *
     * ⚠️ الجملة تذكر المهلة، لأنَّها الشيء الذي حدث ولا يراه القارئ: الشكوى سُجِّلت ومعها موعدٌ
     * يُحتسَب بأيام العمل، ⛔ ولا رقم مكتوب هنا — «مهلتها» تُقرأ من صفّها في القائمة خلفها.
     */
    cmpLoggedToast: 'سُجِّلت الشكوى، وبدأت مهلتها.',
    // TODO(arabic-terminology): "Insurance Dispute Resolution Committee" is
    // rendered here as لجنة تسوية المنازعات التأمينية — a provisional
    // best-effort, NOT a sourced name. No official CBJ Arabic name for the
    // body was available when this was written. If one turns up, replace it
    // verbatim here; it is the only place the name appears.
    complaintsIntro:
      'شكاوى العملاء، ويمكن ربط الشكوى بمطالبة محل نزاع. تُتابَع كل شكوى مقابل مهلة حل مستهدفة قدرها عشرة أيام عمل، وتُصعَّد الشكوى التي يتعذّر حلّها داخلياً إلى لجنة تسوية المنازعات التأمينية. ويتطلب الإغلاق اعتماد مشرف غير الشخص الذي قام بالحل.',

    // Log form
    complaintsCustomerIdLabel: 'العميل',
    complaintsIssueLabel: 'موضوع الشكوى',
    complaintsCategoryLabel: 'التصنيف (اختياري)',
    complaintsCategoryAria: 'التصنيف',
    complaintsClaimIdLabel: 'معرّف المطالبة محل النزاع (اختياري)',
    /*
     * ONE LABEL PER ACTION (owner decision 170 / message 59 §1) — ⛔ NOT ONE NEW ARABIC WORD.
     *
     * The screen used to carry ONE free-text box per row whose placeholder was the whole of the
     * problem: «معرّف المُسنَد إليه / الإجراء / الحل / السبب» — four different things asked for in one
     * control, so the assignee's uuid, the action note, the resolution and the escalation reason all
     * went into the same field. Each action has its own input now, carrying only what its route takes.
     *
     * Every label below is SLICED from that placeholder's own segments, and
     * `decision-170.strings.test.ts` re-slices and compares at test time. ⛔ `complaintsTextPlaceholder`
     * and `complaintsTextAria` are therefore KEPT although NOTHING RENDERS THEM — the same judgement
     * `oppListCustomerLabel` carries: the Arabic is the owner's, and here it is also the provenance of
     * four shipped labels. Deleting it would force the test to hold a retyped copy, which is a second
     * home for her words.
     *
     * ⚠️ THE ASSIGNEE LABEL DROPS «معرّف», and that is the one judgement here. The segment reads
     *   «معرّف المُسنَد إليه» — *the assignee's identifier* — and the control is a NAME
     *   picker now, so keeping the word would label a name chooser as an id field, which is the whole
     *   defect being fixed. It is the same removal `complaintsClaimPickerLabel` below makes, and the
     *   message instructed it there by name.
     */
    complaintsAssigneeLabel: 'المُسنَد إليه',
    /* The COLUMN that shows who is handling it. Its own key with the same text as the field label
       above (decision 157 ruling 2) — a column header and a form label are two sites, and a reword of
       one must not move the other. */
    complaintsColAssignee: 'المُسنَد إليه',
    complaintsActionLabel: 'الإجراء',
    complaintsResolutionLabel: 'الحل',
    complaintsEscalationReasonLabel: 'السبب',
    /*
     * The disputed-claim PICKER's label — `complaintsClaimIdLabel` with the identifier word removed,
     * which the message instructed in those words for the Arabic.
     *
     * ⚠️ AND THE ENGLISH HALF IS NOT «without its first word». Arabic puts «معرّف» first, so removing
     *   the first word is exactly right there; the English reads 'Disputed claim ID (optional)', whose
     *   first word is the DISAMBIGUATOR and whose identifier word sits in the middle. Dropping ' ID'
     *   is the same removal, which is what both halves actually need. Reported rather than applied
     *   literally.
     *
     * ⛔ `complaintsClaimIdLabel` is KEPT for the same reason as the placeholder above: it is what
     *   this slice is pinned against.
     */
    complaintsClaimPickerLabel: 'المطالبة محل النزاع (اختياري)',
    complaintsLogButton: 'تسجيل الشكوى',
    complaintsSavingButton: 'جارٍ الحفظ…',

    // Table
    complaintsColCustomer: 'العميل',
    complaintsColIssue: 'موضوع الشكوى',
    complaintsColStatus: 'الحالة',
    complaintsColSla: 'المهلة',
    complaintsColEscalations: 'التصعيدات',
    complaintsColAction: 'الإجراء',

    // Row actions
    complaintsDownloadAckButton: 'تنزيل إشعار الاستلام (PDF)',
    complaintsTextPlaceholder: 'معرّف المُسنَد إليه / الإجراء / الحل / السبب',
    complaintsTextAria: 'نص الشكوى',
    complaintsAssignButton: 'إسناد',
    complaintsStartButton: 'بدء المعالجة',
    complaintsAddActionButton: 'إضافة إجراء',
    complaintsResolveButton: 'حل الشكوى',
    complaintsEscalateButton: 'تصعيد',
    complaintsCloseButton: 'إغلاق',

    // The four states
    complaintsLoading: 'جارٍ التحميل…',
    complaintsNone: 'لا توجد شكاوى مسجّلة بعد.',
    complaintsLoadError: 'تعذّر تحميل الشكاوى — حاول مرة أخرى.',
    complaintsRefusalAct: 'عرض الشكاوى',
    complaintsAckError: 'تعذّر إنشاء إشعار الاستلام — حاول مرة أخرى.',
    complaintsActionError: 'تعذّر تنفيذ الإجراء — حاول مرة أخرى.',

    // SLA
    complaintsSlaNone: '—',
    complaintsSlaResolved: 'تم الحل',
    complaintsSlaBreached: 'تجاوزت المهلة (تستحق {date})',
    complaintsSlaDue: 'تستحق {date}',

    // ComplaintStatus — rendered as a label, never as the raw enum token.
    complaintsStatusLogged: 'مُسجَّلة',
    complaintsStatusAssigned: 'مُسنَدة',
    complaintsStatusInProgress: 'قيد المعالجة',
    complaintsStatusEscalated: 'مُصعَّدة',
    complaintsStatusResolved: 'تم حلّها',
    complaintsStatusClosed: 'مغلقة',
  },
  EN: {
    complaintsHeading: 'Complaints',
    cmpLoggedToast: 'The complaint is logged, and its deadline has started.',
    complaintsIntro:
      'Customer complaints, optionally linked to a claim under dispute. Each is tracked against a resolution SLA (a 10-business-day working target). A complaint that cannot be resolved internally is escalated to the Insurance Dispute Resolution Committee. Closure needs a supervisor sign-off by a different person than the one who resolved it.',

    complaintsCustomerIdLabel: 'Customer',
    complaintsIssueLabel: 'Issue',
    complaintsCategoryLabel: 'Category (optional)',
    complaintsCategoryAria: 'Category',
    complaintsClaimIdLabel: 'Disputed claim ID (optional)',
    complaintsAssigneeLabel: 'Assignee',
    complaintsColAssignee: 'Assignee',
    complaintsActionLabel: 'Action',
    complaintsResolutionLabel: 'Resolution',
    complaintsEscalationReasonLabel: 'Reason',
    complaintsClaimPickerLabel: 'Disputed claim (optional)',
    complaintsLogButton: 'Log complaint',
    complaintsSavingButton: 'Saving…',

    complaintsColCustomer: 'Customer',
    complaintsColIssue: 'Issue',
    complaintsColStatus: 'Status',
    complaintsColSla: 'SLA',
    complaintsColEscalations: 'Escalations',
    complaintsColAction: 'Action',

    complaintsDownloadAckButton: 'Download acknowledgement (PDF)',
    complaintsTextPlaceholder: 'assignee id / action / resolution / reason',
    complaintsTextAria: 'Complaint text',
    complaintsAssignButton: 'Assign',
    complaintsStartButton: 'Start',
    complaintsAddActionButton: 'Add action',
    complaintsResolveButton: 'Resolve',
    complaintsEscalateButton: 'Escalate',
    complaintsCloseButton: 'Close',

    complaintsLoading: 'Loading…',
    complaintsNone: 'No complaints.',
    complaintsLoadError: 'Could not load complaints — try again.',
    complaintsRefusalAct: 'view and log complaints',
    complaintsAckError: 'Could not generate the acknowledgement — try again.',
    complaintsActionError: 'That action failed — try again.',

    complaintsSlaNone: '—',
    complaintsSlaResolved: 'Resolved',
    complaintsSlaBreached: 'Breached (due {date})',
    complaintsSlaDue: 'Due {date}',

    complaintsStatusLogged: 'Logged',
    complaintsStatusAssigned: 'Assigned',
    complaintsStatusInProgress: 'In progress',
    complaintsStatusEscalated: 'Escalated',
    complaintsStatusResolved: 'Resolved',
    complaintsStatusClosed: 'Closed',
  },
} as const;
