# IBMS — القرار ١٦٩: كلمات شاشة «الفواتير» — جملة الرفض «عرض الفواتير»، بلا فقرة تعريف، واسم الصلاحية يبقى (٢٨ تشرين الثاني ٢٠٢٦)

## القرار بجملة

جملة الرفض في شاشة «الفواتير» تقول «عرض الفواتير» بدل اسم الشاشة الأخرى، والشاشة بلا فقرة تعريف، واسم صلاحية `client-accounting.read` يبقى كما هو وإن صار يفتح شاشتين.

## كلام الإدارة بحرفه

«موافقة عليهم» — على الأسئلة الثلاثة بعد قياس رسالة ٥٧، والتوصية «أ» في كلٍّ.

**المصدر:** `IBMS-DOC\msg-57\measure-msg-57.md` وتقرير المهندس عن رسالة ٥٧ (الخانات الفارغة في §٤).
**المديول:** مديول ١ (شاشات). يكمّل ١٦٧/١٣.

## الأحكام

| # | السؤال | الحكم |
|---|---|---|
| ١ | جملة الرفض في شاشة «الفواتير» كانت مستعارة من `caRefusalAct` («عرض تقرير حسابات العملاء»)، وهي اسم الشاشة الأخرى | **«عرض الفواتير»**: «عرض» من النصوص الشغّالة و«الفواتير» كلمة الإدارة في ١٦٧/١٣. تركيب صادقت عليه الإدارة |
| ٢ | فقرة تعريف أعلى الشاشة | **لا فقرة.** الخانة تُشال، لا تُملأ |
| ٣ | اسم `client-accounting.read` «يرى ما لم يُقبَض من العملاء وأعماره» كُتب لتقرير الأعمار وصار يفتح شاشة «الفواتير» أيضاً | **يبقى كما هو.** شاشة «الفواتير» تعرض المقبوض وغير المقبوض أيضاً |

## For the engineer — decision 169 (English)

**Copy this file into `docs/` verbatim, with an index row.** **Do not print, echo or paste any secret value anywhere in your report — name variables, never values.** No role is granted a permission code.

1. The invoices screen's refusal act becomes its own key with the Arabic «عرض الفواتير» (byte-exact; English: "view invoices"). `caRefusalAct` is not changed and keeps serving `/client-accounting`. Byte-exact assertion; `check:four-states` must still pass.
2. The intro-paragraph cell is removed, not filled. Report the empty-cell count after.
3. `client-accounting.read`'s name and description are not changed.
