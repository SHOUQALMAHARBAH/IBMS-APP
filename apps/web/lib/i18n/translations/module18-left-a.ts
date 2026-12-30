// MODULE 18, WHAT WAS LEFT OF MODULE 11 (OWNER DECISION 242, items 1 and 3, and the blocked list's
// «update now») — a lead who never became a customer is offered for erasure, the office's own copy
// says that its file was deleted, and the blocked list is written again on demand.
//
// ⚠️ EVERY ARABIC STRING HERE WAS WRITTEN BY THE ENGINEER (owner decisions 180 and 191) and is to be
// registered for the owner to read and change in `docs/arabic-written-by-engineer.md`.
export const MODULE18_LEFT_A = {
  AR: {
    m18aDueLeadsHeading: 'عملاء محتملون لم يصيروا عملاء',
    m18aDueLeadsIntro:
      'مضت المدّة التي حدّدها المكتب على آخر تواصل مع هؤلاء، ولم يصر أحد منهم عميلاً. لا يُمحى أحد من تلقاء نفسه: تختار أنت، ويوافق المدير ثم مسؤول حماية البيانات.',
    m18aDueLeadsNone: 'لا عميل محتمل يُعرَض للمحو اليوم.',
    m18aDueLeadsNoneNext:
      'لا يظهر هنا من بقي عمل مفتوح باسمه، ولا من يشمله أمر محكمة، ولا من لم تمضِ على آخر تواصل معه المدّة التي حدّدها المكتب. تتجدّد القائمة كل يوم.',
    m18aColLead: 'العميل المحتمل',
    m18aColLastContact: 'آخر تواصل في',
    m18aChooseLead: 'اختر العميل المحتمل {الاسم}',
    m18aNominateLeadsChooseFirst: 'اختر عميلاً محتملاً واحداً على الأقل.',
    m18aLeadLine: 'عميل محتمل · {الاسم}',
    m18aLeadErasedName: 'مُحيت بياناته',
    m18aBatchTitleWithLeads:
      'طلب محو في {التاريخ} · العملاء {العملاء} · العملاء المحتملون {المحتملون}',
    m18aLeadErasedOn: 'مُحي اسمه وهاتفه وبريده في {التاريخ}.',
    m18aCancelLeadHeading: 'إخراج عميل محتمل من طلب المحو',
    m18aCancelLeadIntro: 'يبقى سجلّه كما هو، ويبقى السبب مع الطلب.',
    drLeadNotDueForErasure:
      'أحد العملاء المحتملين المختارين لا يُعرَض للمحو اليوم. حدّث القائمة واختر منها.',
    drProspectOfAnErasedLead:
      'مُحيت بيانات العميل المحتمل صاحب هذا الملف، فلا يُسجَّل منه عميل. إن عاد، سجِّله عميلاً جديداً.',
    m18aCopyFileDeletedBadge: 'حُذف ملفها',
    m18aCopyFileDeleted:
      'أُخذت هذه النسخة، وحُذف ملفها في {التاريخ} لانتهاء مدّتها. يبقى هذا السطر ليُعرَف من أخذها ومتى ولماذا.',
    drOfficeExportFileDeletedAtEndOfPeriod:
      'حُذف ملف هذه النسخة في {on} لانتهاء مدّتها. اطلب نسخة جديدة.',
    m18aBlockedRefresh: 'حدِّث القائمة الآن',
    m18aBlockedRefreshHint:
      'تُحدَّث هذه القائمة كل ليلة. إن انتهت علاقة عميل اليوم ولم يظهر بعد، حدِّثها الآن.',
    m18aBlockedRefreshed: 'حُدّثت القائمة. عدد الملفات المحجوبة الآن: {العدد}.',
  },
  EN: {
    m18aDueLeadsHeading: 'Leads who never became customers',
    m18aDueLeadsIntro:
      'The period the office set has passed since the last contact with each of these, and none became a customer. Nobody is erased by itself: you choose, the manager approves, then the data-protection officer.',
    m18aDueLeadsNone: 'No lead is offered for erasure today.',
    m18aDueLeadsNoneNext:
      'A lead with work still open in his name, one covered by a court order, or one whose last contact is inside the period the office set is not shown here. The list is renewed every day.',
    m18aColLead: 'Lead',
    m18aColLastContact: 'Last contact on',
    m18aChooseLead: 'Choose the lead {الاسم}',
    m18aNominateLeadsChooseFirst: 'Choose at least one lead.',
    m18aLeadLine: 'Lead · {الاسم}',
    m18aLeadErasedName: 'his data was erased',
    m18aBatchTitleWithLeads:
      'Erasure request of {التاريخ} · customers {العملاء} · leads {المحتملون}',
    m18aLeadErasedOn: 'His name, phone and e-mail were erased on {التاريخ}.',
    m18aCancelLeadHeading: 'Take a lead out of the erasure request',
    m18aCancelLeadIntro:
      'His record stays as it is, and the reason stays with the request.',
    drLeadNotDueForErasure:
      'One of the chosen leads is not offered for erasure today. Refresh the list and choose from it.',
    drProspectOfAnErasedLead:
      'The data of the lead this file was opened for was erased, so no customer is registered from it. If he returns, register him as a new customer.',
    m18aCopyFileDeletedBadge: 'File deleted',
    m18aCopyFileDeleted:
      'This copy was taken, and its file was deleted on {التاريخ} because its period ended. This line stays to say who took it, when and why.',
    drOfficeExportFileDeletedAtEndOfPeriod:
      'The file of this copy was deleted on {on} because its period ended. Ask for a new one.',
    m18aBlockedRefresh: 'Update the list now',
    m18aBlockedRefreshHint:
      'This list is updated every night. If a customer’s relationship ended today and he is not shown yet, update it now.',
    m18aBlockedRefreshed: 'The list was updated. Files blocked now: {العدد}.',
  },
} as const;
