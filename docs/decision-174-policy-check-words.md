# IBMS — القرار ١٧٤: فحص الوثيقة — «مطابق» للسطر المتطابق، وحذف «(JSON)» و«(مفصولة بفواصل)»، وقسم «Commercial Terms» الميّت يُشال (٢٩ تشرين الثاني ٢٠٢٦)

## القرار بجملة

في نتيجة فحص الوثيقة يُكتَب «مطابق» بجانب كل سطر متطابق، وتُحذف «(JSON)» و«(مفصولة بفواصل)» من العناوين الأربعة، ويُشال قسم «Commercial Terms» الذي لم يظهر يوماً من صفحة الوثيقة، وما تعرضه الصفحة عن العرض المقبول يُقرَّر مع الشكل ٣–٥.

## كلام الإدارة بحرفه

«موافقة ع كل توصياتك للثلاث اسئلة» (٢٩ ت٢، ١٥:٠٧) — على أسئلة قياس رسالة ٦٠ (`IBMS-DOC\msg-60\measure-msg-60.md`).

**المديول:** مديول ١ (شاشات). يُبنى في رسالة ٦١.

## الأحكام

| # | السؤال | الحكم |
|---|---|---|
| ١ | السطر المتطابق في نتيجة الفحص يظهر رقمين متساويين بلا كلمة | **«مطابق»** بجانبه. «مطابق» شغّالة داخل `customerPickerNoMatches`؛ استعمالها وحدها تسمية صادقت عليها الإدارة |
| ٢ | «(JSON)» مرّتين و«(مفصولة بفواصل)» مرّتين شيلت من أربع عناوين لأنها تصف طريقة لم تعد موجودة | **موافقة، تبقى محذوفة** |
| ٣ | قسم «Commercial Terms» في صفحة الوثيقة كود ميّت (`PolicyView` لا يحمل التوصية) | **يُشال الآن.** ما تعرضه صفحة الوثيقة عن العرض المقبول (ومنه شركة التأمين وفرعها، المشية) **يُقرَّر مع «صفحة الوثيقة الكاملة» في الشكل ٣–٥** |

## For the engineer — decision 174 (English)

**Copy this file into `docs/` verbatim, with an index row.** **Do not print, echo or paste any secret value anywhere in your report — name variables, never values.**

1. A matching row in the policy-check result shows «مطابق» (English: "Matches"), byte-exact, its own key; the differing-row marker is unchanged. Assert one marked-different row and the others marked «مطابق».
2. The four parenthetical removals stand; nothing to do.
3. Remove `/policies/[id]`'s dead «Commercial Terms» block and its unreachable code. Do not add anything in its place.
