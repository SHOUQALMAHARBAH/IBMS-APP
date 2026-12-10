# IBMS — القرار ١٩٦: صلاحية نشر نصّ الموافقة لأدمن مكتبَي العرض وحدهما (١٠ كانون الأول ٢٠٢٦)

## القرار بجملة

Grant `consent-text.publish` to the office administrator role in the two demo offices' seed only (the `customer.owner.transfer` precedent). No real office, no other role.

## كلام الإدارة بحرفه

١٠ ك١، ردّاً على تقرير المهندس أنّ `consent-text.publish` لا يحمله أيُّ دورٍ من الاثني عشر، وأنّ الحكم ١٩٥/٣ يطلب نصَّ موافقةٍ وإشعارَ خصوصيةٍ تجريبيَّين في مكتبَي العرض:

> «Yes — decision 196: grant `consent-text.publish` to the office administrator role in the two demo offices' seed only (the `customer.owner.transfer` precedent). No real office, no other role. Regenerate the fixture, publish the two «تجريبي» texts, and carry on with §4–§9 without stopping.»

**المديول:** مديول ١، القسم ٤ من رسالة ٧٠.

## الأحكام

| # | الحكم |
|---|---|
| ١ | **`consent-text.publish` يُمنَح لدور أدمن المكتب** في زرع مكتبَي العرض وحدهما |
| ٢ | **⛔ ولا مكتبٍ حقيقيٍّ ولا دورٍ آخر.** القرار ١٣١ باقٍ كما هو: الأدوار المزروعة تُكتَب في `DEFAULT_ORGANIZATION_ID` وحدها، فالمنحة خاصّةٌ بمكتب العرض، والمكتب الجديد الحقيقيُّ يبقى بـ`OFFICE_ADMINISTRATOR` ولا شيءَ غيرها |
| ٣ | **تُعاد توليد مصفوفة الصلاحيات** (`fixture`) بعد المنحة |
| ٤ | **ويُنشَر النصّان الموسومان «تجريبي»** — نصّ الموافقة وإشعار الخصوصية — تنفيذاً للحكم ١٩٥/٣ |
| ٥ | **ويمضي المهندس في الأقسام ٤–٩ بلا توقّف** |

## For the engineer — decision 196 (English)

The grant is a property of the DEMO office because the seeded roles are written into
`DEFAULT_ORGANIZATION_ID` alone — the same mechanism `customer.owner.transfer` relies on, which is
the precedent this ruling names. ⛔ Decision 131 is therefore untouched: no real office gains the
code, and no second role gains it either. Regenerate the permission fixture from a database seeded
from nothing, publish the two sample texts marked «تجريبي» in the two demo offices only (195/3),
and continue through §4–§9. **Do not print, echo or paste any secret value anywhere in the report —
name variables, never values.**
