# مديول ٢ — تقريرُ الافتراضِ القديم

**هذا أوّلُ تسليمٍ في المديول، وهو قبلَ أيِّ كود.** ورقةُ المديول §٦ بند ١:
*«تقريرُ الافتراضِ القديمِ أولاً — على أيِّ أيامٍ تحسب الدالّةُ اليوم، وأيُّ المواضعِ يتغيّر جوابُه
لمّا ينزل التقويم. هذا تسليمُك الأوّل، قبل أيِّ كود.»* و§٧ بند ٣:
*«ما يُنزَّل التقويمُ قبل تقريرِ الافتراضِ القديم — وإلّا غيّرنا أرقاماً قديمةً بصمت.»*

> **🔴 ولماذا هذا تسليمٌ وليس ملاحظة.** كلُّ مهلةٍ في هذا المنتَج تُحسَب من عطلةٍ أسبوعيةٍ **مزروعةٍ
> في الكود** — `JORDAN_WEEKEND_DAYS = [5, 6]` — ومعظمُ المواضعِ لا تمرّر تقويمَ عُطَلٍ أصلاً. وإعطاءُ
> كلِّ منظمةٍ أسبوعَ عملِها (القرار ٢٠٠) **سيُحرّك تواريخَ موجودةً على الشاشةِ وفي قاعدةِ البيانات**.
> ⟶ وأيُّها ومقدارُ الحركةِ **لا يُجاب إلّا قبل التغيير**: بعدَه لا يبقى شيءٌ يُقارَن به.

**يُعاد توليدُ جدولِ هذه الورقةِ بالأمر، ولا يُحرَّر باليد:**

```
python scripts/measurements/business-day-call-sites.py --markdown
```

**و`--check` يرفض البناءَ إن ظهر موضعٌ لا تسمّيه هذه الورقة.** فموضعٌ غيرُ مذكورٍ هنا هو موضعٌ لم
يُسجَّل جوابُه القديمُ قبل أن يتغيّر.

---

## ١ — الجواب بأربعةِ أرقام

| | |
|---|---|
| **ملفّاتٌ غيرُ اختباريةٍ تستورد الدالّة** | **١١** |
| **مواضعُ استدعاءٍ فيها** | **١٣** |
| **🔴 أجوبةٌ تتغيّر** (جمعة+سبت مزروعة، بلا عُطَل) | **٧** |
| ✅ **موضعٌ يقرّر فيه المُستدعي أسبوعَه أصلاً** | **١** — `sla-status.config.ts` وحدَه |
| ⚪ **مواضعُ لا تقرأ تقويماً أبداً** (`calendarDays` · `months`) | **٥** |

⚠️ **والخمسةُ الأخيرةُ نصفُ هذا التقرير.** بدونِها يُقرأُ «١٣ موضعاً» على أنّها ثلاثةَ عشرَ جواباً
خاطئاً، وأكثرُها صحيحٌ تماماً: شهرٌ ميلاديٌّ وثلاثون يوماً تقويمياً لا يتغيّران مهما تغيّر أسبوعُ
عملِ المكتب، فلا شأنَ لهما بالقرار ٢٠٠.

✅ **والرقمُ «١» مقروءٌ مرّتَين بطريقتَين مختلفتَين.** هذا السكربت استخرجَه من الشيفرة، ورأسُ
`business-days.util.ts` نفسُه مكتوبٌ فيه منذ ٨ تشرين الثاني: *«the holidays reach exactly ONE
evaluation path: `sla-status.config.ts`»*. والقراءتان تتّفقان — وهذا ما يجعل أيّاً منهما تستحقُّ
الاقتباس. **والسكربت يرفض نفسَه إن اختلفتا.**

---

## ٢ — الجدول: كلُّ موضعٍ يَعُدُّ يومَ عمل

**يُولَّد بالأمرِ أعلاه. الأعمدةُ الستّة:** الموضِع · الاستدعاء · الوحدة · على أيامِ مَن يَحسب
اليوم · هل يصلُه تقويمُ عُطَل · وهل يتغيّر جوابُه.

<!-- GENERATED: business-day-call-sites.py --markdown -->

| الموضِع | الاستدعاء | الوحدة | على أيامِ مَن اليوم | العُطَل | يتغيّر؟ |
|---|---|---|---|---|---|
| `apps/api/src/common/follow-up.util.ts:63` | `addBusinessDays` | `businessDays` | the caller's | yes | yes — the caller decides whose week |
| `apps/api/src/modules/calendar/working-calendar.config.ts:171` | `applyDuration` | `the policy's` | the caller's | yes | yes — the caller decides whose week |
| `apps/api/src/modules/calendar/working-calendar.config.ts:175` | `applyDuration` | `the policy's` | the caller's | yes | yes — the caller decides whose week |
| `apps/api/src/modules/calendar/working-calendar.config.ts:226` | `addBusinessDays` | `businessDays` | the caller's | yes | yes — the caller decides whose week |
| `apps/api/src/modules/calendar/working-calendar.config.ts:282` | `isBusinessDay` | `businessDays` | JORDAN_WEEKEND_DAYS (Fri+Sat, hard-coded) | no | YES — an office on another week gets a different date |
| `apps/api/src/modules/calendar/working-calendar.config.ts:292` | `addBusinessDays` | `businessDays` | JORDAN_WEEKEND_DAYS (Fri+Sat, hard-coded) | no | YES — an office on another week gets a different date |
| `apps/api/src/modules/compliance-risk/transaction-monitoring.service.ts:198` | `applyDuration` | `calendarDays` | - | - | no — this unit never reads a calendar |
| `apps/api/src/modules/compliance-risk/transaction-monitoring.service.ts:222` | `applyDuration` | `calendarDays` | - | - | no — this unit never reads a calendar |
| `apps/api/src/modules/customer/kyc.service.ts:655` | `applyDuration` | `months` | - | - | no — this unit never reads a calendar |
| `apps/api/src/modules/pdpl/dsr.config.ts:108` | `applyDuration` | `the policy's` | the caller's | yes | yes — the caller decides whose week |
| `apps/api/src/modules/privacy-report/privacy-indicator.service.ts:55` | `addBusinessDays` | `businessDays` | the caller's | yes | yes — the caller decides whose week |
| `apps/api/src/modules/privacy-report/privacy-indicator.service.ts:58` | `addBusinessDays` | `businessDays` | the caller's | yes | yes — the caller decides whose week |
| `apps/api/src/modules/renewal/renewal.config.ts:162` | `isBusinessDay` | `businessDays` | the caller's | yes | yes — the caller decides whose week |
| `apps/api/src/modules/sla/sla-status.config.ts:172` | `applyDuration` | `the policy's` | the caller's | yes | yes — the caller decides whose week |
| `apps/api/src/modules/sla/sla-timer.service.ts:216` | `applyDuration` | `the policy's` | the caller's | yes | yes — the caller decides whose week |
| `apps/api/src/modules/sla/sla-timer.service.ts:308` | `applyDuration` | `the policy's` | the caller's | yes | yes — the caller decides whose week |
| `apps/api/src/modules/sla/sla-timer.service.ts:446` | `applyDuration` | `the policy's` | the caller's | yes | yes — the caller decides whose week |
| `apps/api/src/modules/sla-dashboard/sla-dashboard.config.ts:62` | `applyDuration` | `calendarDays` | - | - | no — this unit never reads a calendar |

<!-- END GENERATED -->

---

## ٣ — 🔴 ما الذي يتحرّك فعلاً، مقيساً على قاعدةِ البيانات

**الأرقامُ أدناه من قاعدةِ التطوير في ١٤ كانون الأول ٢٠٢٦، لا تقديرات.**

| الجدول | الصفوف | ما الذي قد يتحرّك |
|---|---|---|
| `SlaTimer` | **٤٠٨** | `dueAt` لكلِّ مؤقّتٍ مهلتُه بأيامِ العمل |
| `SlaPolicy` بوحدةِ أيامِ العمل | **١٢** | كلُّ مؤقّتٍ يُنشَأُ من إحداها بعد اليوم |
| `SlaHoliday` | **٢٤** | ١٢ لسنةِ ٢٠٢٦ و١٢ لسنةِ ٢٠٢٧ — وهي اليومَ تصل موضعاً واحداً من ثلاثةَ عشر |
| `DataSubjectRequest` | **٨** | مهلتُه القانونيةُ تُعَدُّ بأيامِ العمل |
| `RFQInsurer` | **٦١** | موعدُ متابعةِ الشركةِ التي لم تردّ |
| `AccessRecertificationCycle` | **٠** | لا شيءَ يتحرّك اليوم، والمسارُ يتغيّر للدوراتِ القادمة |

⚠️ **ولا صفٌّ من هذه يُعاد حسابُه بأثرٍ رجعيّ.** ما حُسِبَ حُسِب؛ والقرارُ ٢٠٠ يحكم ما يُحسَب من
الآن. **وهذا اختيارٌ لا سهو:** إعادةُ حسابِ ٤٠٨ مواعيدَ مضَت تُغيّر ما قاله النظامُ لموظّفٍ يومَ
قاله، وهو بالضبط «تغييرُ أرقامٍ قديمةٍ بصمت» الذي تمنعه هذه الورقة.

---

## ٤ — الافتراضُ القديم، بالحرف

**اليوم، وقبل أيِّ سطرٍ من هذه الرسالة:**

**١ ·** العطلةُ الأسبوعيةُ هي **الجمعةُ والسبت** لكلِّ مكتبٍ وكلِّ شركةِ تأمينٍ وكلِّ مهلة، مزروعةً في
`common/business-days.util.ts` باسم `JORDAN_WEEKEND_DAYS`. **ولا شيءَ في المنتَجِ يستطيع تغييرَها**
— لا شاشةٌ ولا عمودٌ ولا إعداد.

**٢ ·** العُطَلُ الرسميةُ **موجودةٌ** (`SlaHoliday`، ٢٤ صفّاً) **وتصل موضعاً واحداً** من ثلاثةَ عشر.
فاثنا عشرَ موضعاً يَعُدُّ يومَ عيدٍ يومَ عمل.

**٣ ·** ولا فرقَ بين مكتبٍ ومكتب، ولا بين مكتبٍ وشركةِ تأمين: **مهلةُ ردِّ الشركةِ تُعَدُّ اليومَ على
أيامِ المكتب**، وهو ما يُبطله القرارُ ٢٠٠ حكمُ ٢ بنصِّه.

🔴 **واتجاهُ الخطأِ آمنٌ قانونياً ومُزعجٌ تشغيلياً، وهذي ليست مواساة.** المهلةُ المحسوبةُ بالجمعةِ
والسبتِ وحدَهما تخرج **أبكرَ** من الحقيقية، فلا تُنتِج مخالفة — لكنّها تلاحِق الموظّفَ قبل وقتِه
وتعرض على الشاشةِ تاريخاً ليس التاريخ. **وهذا ما تقوله ورقةُ المديولِ §٢ بنصِّها.**

---

## ٥ — ⛔ ما لا يُستنتَجُ من هذا التقرير

**١ · ليس كلُّ موضعٍ «يتغيّر» موضعاً معطوباً.** سبعةٌ منها تحسب اليومَ بافتراضٍ كان الافتراضَ
الوحيدَ المتاح؛ وما يتغيّر هو أنَّ الافتراضَ صار سؤالاً للمكتب.

**٢ · والعددُ ١٣ ليس «١٨».** ورقةُ المديولِ تقول «١٨ موضعاً» في موضعَين، وهو رقمٌ من قياسٍ في ٨
تشرين الثاني يَعُدُّ **المستورِدين وملفّاتِ الاختبارِ معهم**. والمقيسُ هنا ١١ مستورِداً غيرَ
اختباريٍّ و١٣ موضعَ استدعاء. ⟶ **الورقةُ ليست خاطئة، والسؤالُ مختلف** — وهذا السكربتُ يَعُدُّ
الاستدعاءاتِ لأنّ الاستدعاءَ هو ما يُنتِج تاريخاً.

**٣ · ولا يقول هذا التقريرُ ما ينبغي أن يكون.** هو يقول ما هو كائن. وما ينبغي قرّره القرارُ ٢٠٠،
وتبنيه الصفوفُ التاليةُ من هذه الرسالة.
