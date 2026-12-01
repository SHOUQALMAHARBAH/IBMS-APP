# IBMS — القرار ١٧١: كل فعل صلاحية لحاله، وزرّ «أعطِ الشاشة كاملة» في شاشة الأدوار (٢٨ تشرين الثاني ٢٠٢٦)

## القرار بجملة

تبقى أفعال كل شاشة صلاحيات منفصلة يقرّرها المكتب، ويُضاف في شاشة الأدوار زرّ يعطي الدور كل صلاحيات شاشة واحدة بكبسة، فيعطي المكتب الصغير الموظف شغله كاملاً، ويبقى المكتب الذي يريد الفصل قادراً عليه.

## كلام الإدارة بحرفه

«حلو الحل اللي بالنص خلينا نعتمده هيك افضل بتضل منفصلة بس اذا بده المكتب يعطيه للموظف شاشة كاملة بيقدر»

**المصدر:** نقاش ٢٨ ت٢ بعد القرار ١٧٠. المثال الذي عُرض عليها: شاشة «الفواتير» فيها ثلاثة أفعال (يشوف · «تسجيل قبض» · «تسجيل توريد»)؛ مكتب يعطي أحمد القبض وسامي التوريد حتى لا يستلم شخص واحد المال ويدفعه، ومكتب صغير يعطي موظفه الواحد الشاشة كلها.
**المديول:** مديول ١ (الصلاحيات). يُبنى في رسالة «هـ» (الصلاحيات والإعدادات) من خطّة ٢٧ ت٢.

## الأحكام

| # | الحكم |
|---|---|
| ١ | **كل فعل له أثر يبقى صلاحية لحاله**، كما هو اليوم (قاعدة ١٠ و١٢ ت٢: «كل زر صلاحية، والمكتب يقرّر»). |
| ٢ | **في شاشة الأدوار زرّ «أعطِ الشاشة كاملة»** لكل شاشة: كبسة تعطي الدور كل صلاحيات تلك الشاشة (العرض وكل أفعالها). وزرّ مقابل يسحبها كلها. **المكتب هو من يكبس؛ نحن لا نمنح شيئاً لأحد** (١٣١). |
| ٣ | **أدوات الشاشة تأتي مع صلاحيتها دائماً** (القرار ١٧٠): القوائم والبحث التي تحتاجها الشاشة لا تحتاج كبسة. |
| ٤ | **قاعدة الشخصين لا تُلغى.** إن أعطى الزرّ دوراً واحداً فعلين يطلب القانون أو المكتب فيهما شخصين، يبقى النظام يطلب الشخص الثاني وقت العمل كما اليوم، ويُكتَب ذلك تحت الزرّ. |
| ٥ | **الصلاحية الجديدة التي تُضاف لشاشة لاحقاً** تنزل خضراء «جديدة» ولا تدخل دوراً أُعطي الشاشة كاملة من قبل تلقائياً؛ الأدمن يقرّر (١٣١). |

## مقيس قبل البناء (٢٨ ت٢)

مصفوفة الصلاحيات اليوم (`apps/web/components/admin/PermissionMatrix.tsx`) **تجمع الصلاحيات حسب العائلة** (أول الرمز، مثل `claim.*`)، **لا حسب الشاشة**. والشاشة الواحدة قد تستعمل رموزاً من عائلات عدّة. فالزرّ يحتاج **خريطة: الشاشة ⟵ رموزها**، تُستخرَج من الكود (ما تفحصه كل صفحة وما تطلبه مساراتها) لا تُكتَب باليد، وحارس يمنعها أن تنقص.

## For the engineer — decision 171 (English)

**Copy this file into `docs/` verbatim, with an index row.** **Do not print, echo or paste any secret value anywhere in your report — name variables, never values.** ⛔ No role is granted a permission code by you or by any migration or seed change.

Built in message E (permissions and settings), not before. **Measure first:** how a screen→codes map can be derived from the code (each page's `hasPermission` checks and the `@RequirePermissions` of the routes it calls), and how many screens and codes it yields; report codes that belong to no screen and codes shared by several. Then on the roles screen: a «give the whole screen» control per screen that adds every code in that screen's set to the role being edited, and one that removes them; each action audited like any role change. Under the control, when the set contains a maker/checker pair, a line that the two-person rule still applies at run time (from a shipping string or an empty cell). A code added to a screen later lands green and is not added to roles that took the screen earlier. A guard fails if the derived map loses a code a page checks.
