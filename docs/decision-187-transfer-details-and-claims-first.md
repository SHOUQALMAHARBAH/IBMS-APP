# IBMS — القرار ١٨٧: تفاصيل نقل العميل، وشاشة المطالبات أول من يلبس «المسار» بعد المحتملين (١ كانون الأول ٢٠٢٦)

## القرار بجملة

صلاحية النقل اسمها «نقل العميل لموظف آخر» وتسري على العميل والعميل المحتمل والمرتقب، ويُشعَر الموظف الجديد وحده؛ وشاشة المطالبات تلبس «المسار» في رسالة ٦٦ بعد العملاء المحتملين.

## كلام الإدارة بحرفه

١ ك١، ١٩:٤٣ — أجوبتها على أربعة أسئلة باختيار:
- اسم الصلاحية: «نقل العميل لموظف آخر».
- المحتمل والمرتقب: «آه، الثلاثة».
- الإشعار: «الموظف الجديد بس».
- أول شاشة بعد المحتملين: «المطالبات».

**المديول:** مديول ١. **يكمّل ١٨٥.**

## الأحكام

| # | الحكم |
|---|---|
| ١ | **اسم الصلاحية:** «نقل العميل لموظف آخر». **شرحها:** «يغيّر الموظف المسؤول عن العميل أو العميل المحتمل أو المرتقب، بسبب مكتوب يُسجَّل، وكل ما للعميل ينتقل معه» |
| ٢ | **تسري على الثلاثة:** العميل (`Customer.ownerUserId`) · العميل المحتمل (`Lead.ownerUserId`) · المرتقب (`Prospect.salesOwnerUserId`). صلاحية واحدة وزرّ واحد بالشكل نفسه |
| ٣ | **الإشعار للموظف الجديد وحده** في الجرس. القديم لا يُشعَر؛ النقل كله في سجلّ التدقيق |
| ٤ | **المطالبات أول شاشة بعد المحتملين** تلبس «المسار» في ٦٦. باقي الشاشات العشر لرسائل الشكل بعد الإقفال |

## For the engineer — decision 187 (English)

**Copy this file into `docs/` verbatim, with an index row.** **Do not print, echo or paste any secret value anywhere in your report — name variables, never values.** One permission code for transfer, named «نقل العميل لموظف آخر» with the description in ruling 1, covering customer, lead and prospect owners; landing green with no role outside the demo office's seed (131). Bell notification to the new owner only. Claims is the second screen to wear the pipeline piece, in message 66.
