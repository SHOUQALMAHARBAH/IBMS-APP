# IBMS — القرار ١٩٢: لا تقرير بشغل ناقص، الأسئلة كلها قبل البناء، والمهندس يدمج طلبه الأخضر بنفسه؛ واسم العميل كما سُجِّل، والمالية تصل شاشة العمولة (٥ كانون الأول ٢٠٢٦)

## القرار بجملة

المهندس لا يرسل تقريراً وفيه بند ناقص لا يحتاج الإدارة، ويجمع كل سؤال للإدارة في أول الرسالة قبل أن يبني، ويدمج طلبه بنفسه حين يخضرّ ٦/٦، وتقريره قصير بجدول؛ واسم العميل يُعرَض كما سُجِّل؛ وشاشة «حساب العمولة» تفتح لمن يحمل حساب العمولة أو تسويتها.

## كلام الإدارة بحرفه

٥ ك١، ٢٠:٣٣: «اه موافقة بس كإنه صاير يخبص كثير يعني مش قلت ما يرجعلي بشغل ناقص ابدا هو أنا فاضيتله فش معي وقت لازم اخلص مديول 1 بأتقن شغل بأسرع وقت مالنا تشات بدنا نسرع الشغل بعرفش كيف دبرها» — موافقتها على البندين ١٠ و٣٩، وطلبها تسريع العمل.

**المديول:** مديول ١، وطريقة العمل حتى إقفاله.

## الأحكام

| # | الحكم |
|---|---|
| ١ | **لا تقرير بشغل ناقص.** إن بقي بند لا يحتاج كلمة الإدارة، لا يُرسَل التقرير: يكمل المهندس. «باقٍ» و«جزئي» ليسا نهاية بند إلا بسبب يحتاج الإدارة، مكتوب |
| ٢ | **كل الأسئلة أولاً.** أول خطوة في كل رسالة: يقرأ كل بنودها ويقيسها، وإن احتاج بندٌ كلمةَ الإدارة يسأل **كل الأسئلة مرّة واحدة** في رسالة قصيرة، ويكمل الباقي وهو ينتظر. لا سؤال يظهر في آخر التقرير لأول مرّة |
| ٣ | **المهندس يدمج طلبه بنفسه** حين يقرأ ٦/٦ أخضر بالاسم و`CLEAN` — بلا رسالة دمج منفصلة. ثم يقرأ تشغيل `main` بالاسم. جلسة التنسيق تقيس بعده. القواعد الدائمة كلها باقية (لا `--admin`، لا `.github`، لا تجاوز) |
| ٤ | **الفحص على GitHub هو المرجع.** لا تكرار للحزمة الكاملة محلياً على جهاز يضيق؛ يشغّل محلياً ما يخصّ ما غيّره فقط |
| ٥ | **التقرير قصير:** جدول البنود (تمّ / يحتاج الإدارة + السبب) أولاً، ثم ما يخالف الرسالة، ثم الفحص. بلا سرد |
| ٦ | **البند ١٠ — اسم العميل كما سُجِّل.** العميل له اسم واحد في النظام، اسم علم لا يُترجَم. الاختيار بحسب اللغة للمكاتب وشركات التأمين وحدها (لهما الاسمان) |
| ٧ | **البند ٣٩ — المالية تصل شاشة العمولة** بالقرار ١٧٠: باب شاشة `/commission` يفتح أيضاً لحامل `commission.calculate` أو `commission.reconcile`. **لا صلاحية جديدة ولا منح**؛ مجموعة الأدوار تُثبَت بالاسم في اختبار |

## For the engineer — decision 192 (English)

**Copy this file into `docs/` verbatim, with an index row.** **Do not print, echo or paste any secret value anywhere in your report — name variables, never values.** From now to module 1's close: (1) never send a report while an item that does not need the owner is unfinished — keep going; (2) your first step in every message is to read and measure all its items and, if any needs her word, ask **all** such questions at once in one short message, then carry on with the rest; (3) when your PR reads 6/6 success by name and `CLEAN`, merge it yourself with `--merge`, then read `main`'s run by name — no separate merge message; (4) CI is the authority, run locally only what touches your change; (5) report short: the item table first (done / needs the owner + why), then disagreements, then CI. Item 10: a customer's name is shown as entered; language choice applies to offices and insurers only. Item 39: widen `/commission`'s route to any-of including `commission.calculate` and `commission.reconcile`; no new code, no grant; assert the resulting role set by name.
