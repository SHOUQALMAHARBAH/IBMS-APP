# القرار ٢٣٧: أربع حالات يثبتها المهندس في كل مديول (٢٨ كانون الأول ٢٠٢٦)

**القرار بجملة:** أربعُ حالاتٍ صارت على المهندسِ في كلِّ مديولٍ حتى مشيةِ المالكةِ في آخرِ النظام: جلسةٌ قديمة، ومكتبٌ سُجِّل اليوم، ومكتبٌ أعلن دمجَ المهام، وسجلُّ الخادمِ بلا بياناتِ عميل.

**المصدر:** رسالةُ المنسّقةِ «Walk 3, part 2 — for the first engineer (28 Dec)»، قسمُها الأخير، منقولاً بحرفِه.

---

## نصُّ القرارِ كما وصل

<!-- decision-237 -->
> **From now on, in every module (decision 237)**
>
> The owner's full walk is one day at the end of the system, so these four are yours until then. Each one hid a fault that more than 300 green acts did not show. Add a row for each to your completion table:
>
> - **an old session:** the act is done more than the step-up limit after signing in;
> - **an office registered today** through the provider's screen, not one that existed when your migration ran;
> - **an office that declared combined duties,** with one person;
> - **the api's log:** no name, number, e-mail or phone of a customer, in addresses included.

---

## أين يُثبَت كلُّ واحدٍ (٢٨ كانون الأول ٢٠٢٦)

| الحالة | أين |
|---|---|
| جلسة قديمة | `apps/web/e2e/step-up.spec.ts`، ومشية المديول الحيّة |
| مكتب سُجِّل اليوم | مشية المديول الحيّة، بمكتب يُسجَّل من شاشة مزوّد النظام داخل الاختبار نفسه |
| مكتب أعلن دمج المهام | مشية المديول الحيّة، بحساب المكتب ج الوحيد |
| سجلّ الخادم | `apps/api/test/no-personal-data-in-the-log.e2e-spec.ts`، وهو يمرّ على كل مسار |
