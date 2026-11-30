# IBMS — القرار ١٧٦: «تاريخ وقوع الخسارة»، وسطر «بعض الخانات تحتاج تصحيحاً.» فوق النموذج، والفحوص الـ١٧ تُوصَل بـGitHub بيد الإدارة (٢٩ تشرين الثاني ٢٠٢٦)

## القرار بجملة

عنوان خانة تاريخ الخسارة يصير «تاريخ وقوع الخسارة»، والسطر الذي يظهر فوق النموذج حين تخطئ أكثر من خانة هو «بعض الخانات تحتاج تصحيحاً.»، والفحوص السبعة عشر التي لا تشتغل على GitHub يكتب المهندس سطورها في تقريره وتلصقها الإدارة بيدها في ملف الفحص.

## كلام الإدارة بحرفه

«موافقة ع الاقتراحات الثلاث» (٢٩ ت٢، ٢٠:٤٣) — على أسئلة قياس رسالة ٦١ (`IBMS-DOC\msg-61\measure-msg-61.md`).

**المديول:** مديول ١. يُبنى في رسالة ٦٢. يكمّل ١٧٢.

**توضيح الإدارة على الحكم ٢ (٢٠:٤٥):** «بس بكون مُعلَم على الخانات الغلط مش بس يخلي المستخدم يحتار وين الغلط صح؟» — نعم.

## الأحكام

| # | السؤال | الحكم |
|---|---|---|
| ١ | `claimLossDueDateLabel` يقول «تاريخ تقديم الخسارة» والمقصود يوم وقوعها (ولاحظته المشية الكاملة) | **«تاريخ وقوع الخسارة»**. تركيب من «تاريخ» و«الخسارة» الشغّالتين، صادقت عليه الإدارة |
| ٢ | السطر فوق النموذج حين تخطئ أكثر من خانة (١٧٢ س١-أ)، لم يُبنَ لأن نصّه كان في السؤال لا في الجدول | **«بعض الخانات تحتاج تصحيحاً.»** — صادقت عليه الإدارة؛ **والسطر وحده لا يكفي:** كل خانة غلط مُعلَّمة ظاهرياً وتحتها جملتها كما في ١٧٢، والشاشة تنقل الموظف إلى أول خانة غلط (توضيح الإدارة، ٢٠:٤٥) |
| ٣ | ١٧ فحصاً من ٣٦ (منها `check:screen-pass`) لا تشتغل على GitHub، وملاحظات قديمة قالت إنها تشتغل | **المهندس يكتب السطور المطلوبة في `ci.yml` نصّاً في تقريره، والإدارة تلصقها بيدها على GitHub** (كما في سطرَي lint، رسالة ٤٧). لا شيء تحت `.github/` يلتزمه المهندس. ثم تُصحَّح الملاحظات القديمة |

## For the engineer — decision 176 (English)

**Copy this file into `docs/` verbatim, with an index row.** **Do not print, echo or paste any secret value anywhere in your report — name variables, never values.** ⛔ Nothing under `.github/` is committed.

1. `claimLossDueDateLabel`'s Arabic becomes «تاريخ وقوع الخسارة» (English: "Date of loss"). `git grep` both e2e trees for the old phrase first.
2. The above-the-form line, rendered when two or more fields are wrong: «بعض الخانات تحتاج تصحيحاً.» (English: "Some fields need correcting."), byte-exact, its own key, wired through `fieldErrorCount`. Each field keeps its own decision-172 sentence. **The line never stands alone (the owner's clarification):** every wrong field is visibly marked (the field's error state, not colour alone, with `aria-invalid` and the sentence linked by `aria-describedby`), and on submit focus moves to the first wrong field, scrolled into view. Test: two wrong fields on one form ⟶ the line, both fields marked with their own sentences, focus on the first.
3. In your report, write the exact YAML the owner pastes into `ci.yml` so every leaf `check:*` gate runs in CI: the job, the step name, the command, and the line after which it goes. Measure that the added step passes locally first. Then correct the six recorded notes that claim `check:screen-pass` already runs in CI, so they say what is true today and what will be true after her paste.
