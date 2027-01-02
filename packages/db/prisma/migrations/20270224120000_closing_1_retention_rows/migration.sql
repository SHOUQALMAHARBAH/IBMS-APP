-- CLOSING STAGE 1 — the three categories PRIV-STD-03, 6.1 names and whose period it leaves open, for an
-- office registered before today. No period is written: a row without one measures nothing until the
-- office writes its own. A new office gets them at registration (`RETENTION_TEMPLATE_SEED`).
INSERT INTO "RetentionScheduleItem" ("id", "organizationId", "recordCategory", "retentionPeriodMonths", "legalBasis")
SELECT gen_random_uuid()::text, o."id", v.category, NULL, v.basis
  FROM "Organization" o
 CROSS JOIN (VALUES
  ('SettledClaimFile', 'معيار الحفظ والإتلاف الآمن للبيانات، البند 6.1: ملف مطالبة (مُسوّاة)، وتُحسَب من إغلاق المطالبة. مدّتها في المعيار: [يُحدَّد مع المستشار القانوني، بما يتوافق مع مدة التقادم]. والصف خامل حتى تُدخَل مدّته.'),
  ('ConsentRecord', 'معيار الحفظ والإتلاف الآمن للبيانات، البند 6.1: سجلات الموافقة، تُحفظ طوال مدة المعالجة ذات العلاقة إضافة إلى [مدة تُحدَّد] لإثبات الامتثال. والصف خامل حتى تُدخَل مدّته.'),
  ('EmployeeFile', 'معيار الحفظ والإتلاف الآمن للبيانات، البند 6.1: ملف الموارد البشرية للموظف، وتُحسَب من انتهاء التوظيف. مدّتها في المعيار: [يُحدَّد مع المستشار القانوني، وفق قانون العمل]. والصف خامل حتى تُدخَل مدّته.')
 ) AS v (category, basis)
 WHERE o."type" = 'BROKERAGE_OFFICE'
   AND NOT EXISTS (
     SELECT 1 FROM "RetentionScheduleItem" r
      WHERE r."organizationId" = o."id" AND r."recordCategory" = v.category
   );
