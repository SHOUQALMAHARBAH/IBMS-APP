# IBMS — القرار ١٧٥: العرض المسجَّل يحمل التغطية كاملة (المبالغ المؤمَّن عليها · الأخطار · التوسعات) — في مديول ٦، لا مديول ١ (٢٩ تشرين الثاني ٢٠٢٦)

## القرار بجملة

شاشة تسجيل عرض شركة التأمين يصير فيها مكان للمبالغ المؤمَّن عليها والأخطار المسمّاة والتوسعات بجانب الحدود، فيعبّي فحص الوثيقة الجانب المتّفق عليه كله من العرض المقبول؛ ويُبنى في مديول ٦ (طلبات العروض)، والزرع يعبّي الحدود في رسالة الزرع.

## كلام الإدارة بحرفه

«مديول العروض احسن بس سجله مع مديوله عشان ما تنسى» (٢٩ ت٢، ١٥:٠٩).

**المصدر:** تقرير رسالة ٦٠ (`IBMS-DOC\msg-60\measure-msg-60.md`): فحص الوثيقة يقارن أربعة أبعاد (الحدود · المبالغ المؤمَّن عليها · الأخطار المسمّاة · التوسعات)، والعرض المسجَّل (`Quotation`) لا يحمل منها إلا الحدود، والثلاثة الباقية أعمدة على جدول الوثيقة الصادرة وحده. **والحدود فارغة في العروض الـ٢٢٥ كلها في قاعدة التطوير.** فالمدقّقة تكتب الجانب المتّفق عليه بيدها.

**المثال الذي فهمته الإدارة به:** خالد يسجّل عرض مستودع (حدّ للحادث · المبنى ٥٠٠ ألف والبضاعة ٢٠٠ ألف · حريق وفيضان وسرقة · توسعات). النظام يحفظ الحدّ وحده، فسارة تعبّي الباقي من الورق.

## الأحكام

| # | الحكم | مديوله |
|---|---|---|
| ١ | **العرض المسجَّل يحمل المبالغ المؤمَّن عليها والأخطار المسمّاة والتوسعات** بجانب الحدود، وتُدخَل من شاشة تسجيل العرض، وفحص الوثيقة يعبّي منها الجانب المتّفق عليه | **مديول ٦** (`docs/modules/module-06-request-for-quotes.md`) — **يغيّر قاعدة البيانات، لا يُبنى في مديول ١** |
| ٢ | الأخطار والتوسعات تُختار من قائمة (لا كتابة مفصولة بفواصل)، وكلماتها ورقة أجوبة قبل بنائها | مع مديول ٦ ومديول ب (القوائم) |
| ٣ | **الزرع يعبّي الحدود في العروض المقبولة** فيظهر في التجربة أن التعبئة تعمل | **رسالة الزرع** |
| ٤ | حتى يُبنى البند ١: الفحص يعمل كما هو، والمدقّقة تُدخل ما ليس في العرض بيدها | — |

## For the engineer — decision 175 (English)

**Copy this file into `docs/` verbatim, with an index row.** **Do not print, echo or paste any secret value anywhere in your report — name variables, never values.**

> **Engineer's record, 2026-11-29 — this section's instruction is DISCHARGED, and the note carries a
> date because `check:undated-absence-claims` demanded one.** ⚠️ And it is an ISO date on purpose:
> that gate's matcher is `\b20\d\d-\d\d(?:-\d\d)?\b`, so "29 November 2026" does not satisfy it and
> neither does this paper's own «٢٩ تشرين الثاني ٢٠٢٦» — a first version of this note wrote the
> month in words and the gate still read 168. The paragraph below says to create a section in
> module 6's paper "if it does not exist"; as measured on that date it did not, and it
> was created in message 61 §1 — `docs/modules/module-06-request-for-quotes.md`
> § «قراراتٌ مسجَّلةٌ لهذا المديول», carrying rulings 1 and 2. **Ruling 3 remains the seed message's.**
> ⛔ Nothing above this line is edited: the Arabic is hers and the budget on that gate may only
> fall, so the claim is dated where it is written rather than removed.

**Not built in module 1.** In the next message, add a section «Decisions recorded for this module» to `docs/modules/module-06-request-for-quotes.md` (create the section if it does not exist) carrying ruling 1 and 2 with a pointer to this file, and add ruling 3 to the seed message's list. When module 6 builds it: `Quotation` gains sums insured, named perils and extensions in the same shape `PolicySchedule` uses, captured on the quotation screen; the policy check prefills all four dimensions from the accepted quotation; perils and extensions are pick-lists whose words the owner ratifies first.
