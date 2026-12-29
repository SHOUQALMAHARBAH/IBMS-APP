-- MODULE 11 — THE ROWS EVERY EXISTING OFFICE GETS. A new office gets the same at registration.

-- 1. The waits before a deletion, and the alert before a staff approval ends (owner decisions 233/2,
--    234, 239 and 240). The first office is the seed's.
INSERT INTO "SlaPolicy"
  ("id", "organizationId", "policyCode", "policyName", "processType", "description",
   "durationValue", "durationUnit", "calendarOwner", "calendarType", "timezone",
   "sourceType", "status", "createdByUserId", "createdAt", "updatedAt", "effectiveFrom")
SELECT gen_random_uuid()::text, o."id", v.code, v.name, v.process, v.descr, v.days,
       v.unit::"SlaDurationUnit", v.owner::"SlaCalendarOwner", v.cal::"SlaCalendarType", v.tz,
       v.src::"SlaSourceType", 'ACTIVE', 'migration:20270203110000', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM "Organization" o
 CROSS JOIN (VALUES
  ('SLA-ERASURE-CANCELLATION-WINDOW', 'Wait between an approved erasure and its running', 'erasure_cancellation_window', 'How many days pass between the approval of a customer''s erasure and its running, so that whoever approved it or the office manager may cancel. An office default (owner decision 240), never fewer than seven.', 7, 'CALENDAR_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY'),
  ('SLA-UNATTACHED-PAPER', 'A co-brokerage paper attached to no agreement', 'unattached_paper', 'After how many days a co-brokerage paper that was attached to no agreement is deleted. An office default (owner decision 233/2), never fewer than seven.', 7, 'CALENDAR_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY'),
  ('SLA-DELETION-NOTICE-LEAD', 'Notice before a deletion', 'deletion_notice_lead', 'How many days before a deletion its notice is written. An office default (owner decision 233/2), never fewer than two.', 2, 'CALENDAR_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY'),
  ('SLA-REPLACED-MEDICAL-REPORT', 'A medical report that was replaced', 'replaced_medical_report', 'After how many days a medical report that was replaced is deleted. An office default (owner decision 234), never fewer than seven.', 7, 'CALENDAR_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY'),
  ('SLA-REFUSED-IMPORT-ROW', 'A refused import row nobody corrected', 'refused_import_row', 'After how many days a refused import row that nobody corrected is deleted. An office default (owner decision 234), never fewer than thirty.', 30, 'CALENDAR_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY'),
  ('SLA-STAFF-APPROVAL-EXPIRY-ALERT', 'Alert before a staff approval or certificate ends', 'staff_approval_expiry_alert', 'How many days before an approval or a certificate ends the office is told. An office default (owner decision 239): not a legal period, and editable by the office.', 60, 'CALENDAR_DAYS', 'OFFICE', 'JORDAN_STANDARD', 'Asia/Amman', 'INTERNAL_POLICY')
 ) AS v (code, name, process, descr, days, unit, owner, cal, tz, src)
 WHERE o."type" = 'BROKERAGE_OFFICE'
   AND o."id" <> '00000000-0000-0000-0000-000000000001'
   AND NOT EXISTS (
     SELECT 1 FROM "SlaPolicy" p
      WHERE p."organizationId" = o."id" AND (p."processType" = v.process OR p."policyCode" = v.code)
   );

-- 2. The records of article 17/أ and of AML article 17 that had no row. No period is written where a
--    law sets a floor or nobody decided one: an unset period measures nothing.
INSERT INTO "RetentionScheduleItem" ("id", "organizationId", "recordCategory", "retentionPeriodMonths", "legalBasis")
SELECT gen_random_uuid()::text, o."id", v.category, NULL, v.basis
  FROM "Organization" o
 CROSS JOIN (VALUES
  ('InsurerAgreement', 'السجل 1 من المادة 17/أ من تعليمات البنك المركزي رقم 9 لسنة 2026: الاتفاقيات مع شركات التأمين. لم تذكر المادة مدّة بالسنوات بل أحالت إلى التشريعات ذات العلاقة (17/ج)، فيضع المكتب مدّته بمشورة محاميه، وتُحسَب من انتهاء الاتفاقية.'),
  ('Mandate', 'السجل 3 من المادة 17/أ من تعليمات البنك المركزي رقم 9 لسنة 2026: التفويض أو الاتفاق مع العميل. يضع المكتب مدّته بمشورة محاميه، وتُحسَب من انتهاء العلاقة مع العميل أو آخر وثيقة له، أيهما أبعد.'),
  ('Correspondence', 'السجل 4 من المادة 17/أ من تعليمات البنك المركزي رقم 9 لسنة 2026: المذكرات والمراسلات. يضع المكتب مدّته بمشورة محاميه، وتُحسَب من انتهاء العلاقة مع العميل أو آخر وثيقة له، أيهما أبعد.'),
  ('InsuranceApplication', 'السجل 5 من المادة 17/أ من تعليمات البنك المركزي رقم 9 لسنة 2026: طلبات التأمين والوثائق المستلمة. يضع المكتب مدّته بمشورة محاميه، وتُحسَب من انتهاء العلاقة مع العميل أو آخر وثيقة له، أيهما أبعد.'),
  ('InsuranceContract', 'السجل 6 من المادة 17/أ من تعليمات البنك المركزي رقم 9 لسنة 2026: نسخ عقود التأمين وملاحقها، ومعها شهادات التأمين لأن الشهادة تتبع وثيقتها. يضع المكتب مدّته بمشورة محاميه، وتُحسَب من انتهاء العلاقة مع العميل أو آخر وثيقة له، أيهما أبعد.'),
  ('BankStatement', 'السجل 8 من المادة 17/أ من تعليمات البنك المركزي رقم 9 لسنة 2026: كشوف الحسابات البنكية. لا مكان لها في النظام بعد، فيحفظها المكتب عنده، والصف خامل حتى تُدخَل مدّته.'),
  ('AmlOperation', 'يحكم هذه الفئة حدّ أدنى، فلا تُشحَن معها مدّة: تعليمات مكافحة غسل الأموال وتمويل الإرهاب رقم 2 لسنة 2016، المادة 17/أ — سجلات العمليات خمس سنوات على الأقل من انتهاء الوثيقة أو العلاقة، أيهما أبعد. يضع المكتب مدّته عند 60 شهراً أو فوقها.'),
  ('AmlUnitReport', 'يحكم هذه الفئة حدّ أدنى، فلا تُشحَن معها مدّة: تعليمات مكافحة غسل الأموال وتمويل الإرهاب رقم 2 لسنة 2016، المادة 17/أ — الإخطارات المرسلة إلى الوحدة خمس سنوات على الأقل من إرسالها أو حتى الحكم النهائي، أيهما أبعد. يضع المكتب مدّته عند 60 شهراً أو فوقها.'),
  ('AmlTraining', 'يحكم هذه الفئة حدّ أدنى، فلا تُشحَن معها مدّة: تعليمات مكافحة غسل الأموال وتمويل الإرهاب رقم 2 لسنة 2016، المادة 17/أ — سجلات التدريب خمس سنوات على الأقل من انتهاء البرنامج التدريبي. يضع المكتب مدّته عند 60 شهراً أو فوقها.')
 ) AS v (category, basis)
 WHERE o."type" = 'BROKERAGE_OFFICE'
   AND NOT EXISTS (
     SELECT 1 FROM "RetentionScheduleItem" r
      WHERE r."organizationId" = o."id" AND r."recordCategory" = v.category
   );

-- 3. The body a breach is told to is the UNIT and not the Council (module 11 item 10). The word is
--    corrected where it was stored; who was told and when does not move.
UPDATE "IncidentReport"
   SET "notifiedRegulators" = array_replace("notifiedRegulators", 'Personal_Data_Protection_Council', 'Personal_Data_Protection_Unit')
 WHERE 'Personal_Data_Protection_Council' = ANY ("notifiedRegulators");
