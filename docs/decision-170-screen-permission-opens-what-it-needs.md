# IBMS — القرار ١٧٠: صلاحية الشاشة تفتح كل ما تحتاجه الشاشة لتعمل (٢٨ تشرين الثاني ٢٠٢٦)

## القرار بجملة

من يملك صلاحية شاشة يعمل فيها كاملة: كل قائمة أو بحث تحتاجه الشاشة لشغلها يفتحه المسار لحامل صلاحيتها، فلا تُعطى صلاحية ثم تظهر الشاشة ناقصة أو فارغة.

## كلام الإدارة بحرفه

«أول اشي اي حد معه صلاحية لازم ينفتح اله الاذن يشوف الموظفين ولا ايش فايدته كلشي بالصفحة صلاحية صح فلهيك رح تفتحله الشاشة كاملة اذا معه الصلاحية فاهم مش انه يكون اله بس صلاحية و بعدها تطلعله فاضية لانه الي جوا هاي الشاشة بده صلاحية و اذن»

**المصدر:** سؤال الإدارة عن §٢ من رسالة ٥٨ (موظف بصلاحية الشكاوى وحدها لا يقدر يختار الموظف المسنَد إليه).
**المديول:** قاعدة دائمة لكل المديولات. تطبيقها الأول في رسالة ٥٨.

## الأحكام

| # | الحكم |
|---|---|
| ١ | **صلاحية الشاشة تكفي لتعمل الشاشة كاملة.** البحث أو القائمة التي تحتاجها الشاشة لشغلها (اختيار موظف، اختيار مطالبة، اختيار شركة…) يقبل صلاحية تلك الشاشة. |
| ٢ | **هذا توسيع مسار، لا منح صلاحية.** لا يُعطى دور أي رمز. المسار يقبل رمزاً إضافياً، والمهندس يثبت في اختبار بالاسم أيّ الأدوار صارت تصل. |
| ٣ | **يفتح ما تحتاجه الشاشة فقط.** البحث يرجع ما تعرضه القائمة (الاسم وما يميّز الشخص)، لا ملفّ الموظف كاملاً. |
| ٤ | **أول تطبيق:** بحث الموظفين وبحث المطالبات يقبلان صلاحية الشكاوى `complaint.log`. |

## ما لا يتغيّر

القاعدة الدائمة ١٣١ قائمة: لا يُمنَح دور رمز صلاحية لتعمل شاشة؛ والمكتب يقرّر من يحمل صلاحية الشاشة نفسها. هذا القرار يقول ماذا تفتح الصلاحية بعد أن يمنحها المكتب.

## For the engineer — decision 170 (English)

**Copy this file into `docs/` verbatim, with an index row.** **Do not print, echo or paste any secret value anywhere in your report — name variables, never values.**

**The rule, standing from today:** a holder of a screen's permission can use every picker or list that screen needs to do its job. Where a picker's route refuses that holder, widen the route's any-of set with the screen's code. **No role is granted a code.** Each widening is asserted by the exact role set it admits, by name, in a real new office and in the demo seed, and the widened route returns only what the picker displays. First application: `USER_SEARCH_CODES` and `CLAIM_SEARCH_CODES` admit `complaint.log` (message 58 §2).
