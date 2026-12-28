-- MODULE 12 item 4 — every brokerage office that has no retention row for complaints gets the
-- default one (sixty months). MISSING ROWS ONLY: an office that already wrote its own is not
-- touched. The delete guard on "Complaint" reads this row; an office with none can delete no
-- complaint at all.
DO $$
DECLARE n INT;
BEGIN
  INSERT INTO "RetentionScheduleItem" ("id", "organizationId", "recordCategory", "retentionPeriodMonths", "legalBasis")
    SELECT gen_random_uuid()::text, o."id", 'Complaint', 60,
           'خمسُ سنواتٍ من إغلاق الشكوى، وهي المدّةُ التي قرّرتها صاحبةُ النظام لسجلّ الشكاوى (مديول ١٢) منسوبةً إلى تعليمات التعامل مع عملاء شركات التأمين بعدالةٍ وشفافيةٍ رقم (١) لسنة ٢٠٢٢. نصُّ تلك التعليمات ليس عندنا، فلا مادّةَ ولا صفحةَ تُذكَر هنا. للمكتب أن يطيلها، ولا تُحذَف شكوى قبل انقضائها.'
      FROM "Organization" o
     WHERE o."type" = 'BROKERAGE_OFFICE'
       AND NOT EXISTS (SELECT 1 FROM "RetentionScheduleItem" r
                        WHERE r."organizationId" = o."id" AND r."recordCategory" = 'Complaint');
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE 'module 12: % offices given the complaints retention row', n;
END $$;
