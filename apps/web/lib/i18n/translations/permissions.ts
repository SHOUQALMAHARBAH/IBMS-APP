// One short line per permission, saying what holding it ALLOWS — the text under each checkbox on
// `/settings/roles`.
//
// ## Why these live in the dictionary
//
// They are user-facing text, and this system has ONE home for user-facing text. They used to live in
// `lib/admin/permission-descriptions.ts`, a second bilingual map outside the dictionary and therefore
// outside its guards — no parity check, no single-ownership check, no test of its own. The argument for
// leaving them there was that the dictionary's parity guard would fail on codes whose Arabic line was
// deliberately empty, so moving would mean weakening a working guard. That argument did not survive
// contact with the work: a permission that does nothing today gets a line SAYING it does nothing, which
// is more use to an office manager than falling through to a technical English string. With no empty
// lines to protect, the only obstacle to moving was gone.
//
// Moving GAINS checks rather than losing them. The two coverage checks — every catalogue code has a line,
// and no line exists for a code the catalogue lacks — are about the relationship between the catalogue and
// the text, so they have to be written wherever the text lives. The dictionary adds AR/EN parity and
// single-ownership on top of them, already written and already maintained.
//
// ## THE KEY SHAPE: `perm:<code>`, the code verbatim
//
// A permission code is not a translation key — it carries dots and hyphens — so it is prefixed and
// quoted rather than transformed. The mapping is therefore mechanical in BOTH directions with no parsing:
//
//     key  = 'perm:' + code          `permissionDescriptionKey` in ./permission-key.ts
//     code = key.slice('perm:'.length)
//
// Nothing is camel-cased, abbreviated or lower-cased, because every one of those is lossy: `customer.360-view.read`
// and `customer.360.view.read` would collide under any separator-stripping scheme, and a guard that walks
// catalogue → key would then match the wrong line. Verbatim cannot collide.
//
// It also fails in the right direction on a RENAME. Rename a code and its key changes with it, so the old
// line shows up as an orphan and the new code shows up as missing — both of which the coverage guard names.
// A pattern-matching key (say, the last segment, or a fuzzy match) would silently keep pairing the renamed
// code with the old sentence, which is the failure this shape exists to make impossible.
//
// ## What is wanted in a line
//
// THE ARABIC IS THE REVIEWED TEXT — FOR 220 OF 224 CODES, NOT ALL OF THEM. 219 lines were
// written by the owner on 2026-09-30 and delivered as a FILE rather than through the chat, on
// her reasoning that 219 hand-copied strings is 219 chances of a silent transcription error and
// a file can be CHECKED rather than trusted. She supplied `provider.insurer.register` verbatim
// afterwards, which makes 220. The remaining FOUR were written by an agent, because the parity
// guard requires both languages and a code therefore cannot ship without Arabic — they are
// PLACEHOLDERS IN HER REGISTER and are named in `AWAITING_OWNER_REVIEW` in
// `lib/admin/permission-descriptions.test.ts`, which refuses to let the next one go undeclared.
// This header previously said all 219 were hers, which was true at delivery and became false
// with the first code added after it — and a header that claims every line is reviewed makes an
// unreviewed one indistinguishable, which is the single property her file delivery provided.
// The lines are written for an office manager
// deciding a grant, saying what the permission OPENS and what it REVEALS rather than restating its
// name — eighteen of her own lines failed that rule on review and were rewritten in her source
// document before extraction. A handful name another permission code in passing (`claim.discard`,
// `customer.360-view.read`) because the Role screen shows the code beside the description, so a
// cross-reference is legible there.
//
// THE ENGLISH IS THE STORED `Permission.description`, CARRIED IN — not reviewed copy. Parity requires
// every key in both languages, and this is the same text `describePermission` already fell back to, so
// an English reader sees exactly what they saw before. `permission-descriptions.test.ts` ratchets how
// many are still the carried hint, so the English gap is measured rather than assumed done.
//
// THE ARABIC IS THE REVIEWED TEXT — FOR 220 OF 224 CODES, NOT ALL OF THEM. 219 lines were
// written by the owner on 2026-09-30 and delivered as a FILE rather than through the chat, on
// her reasoning that 219 hand-copied strings is 219 chances of a silent transcription error and
// a file can be CHECKED rather than trusted. She supplied `provider.insurer.register` verbatim
// afterwards, which makes 220. The remaining FOUR were written by an agent, because the parity
// guard requires both languages and a code therefore cannot ship without Arabic — they are
// PLACEHOLDERS IN HER REGISTER and are named in `AWAITING_OWNER_REVIEW` in
// `lib/admin/permission-descriptions.test.ts`, which refuses to let the next one go undeclared.
// This header previously said all 219 were hers, which was true at delivery and became false
// with the first code added after it — and a header that claims every line is reviewed makes an
// unreviewed one indistinguishable, which is the single property her file delivery provided.
// The lines are written for an office manager
// deciding a grant, saying what the permission OPENS and what it REVEALS rather than restating its
// name — eighteen of her own lines failed that rule on review and were rewritten in her source
// document before extraction. A handful name another permission code in passing (`claim.discard`,
// `customer.360-view.read`) because the Role screen shows the code beside the description, so a
// cross-reference is legible there.
//
// THE ENGLISH IS THE STORED `Permission.description`, CARRIED IN — not reviewed copy. Parity requires
// every key in both languages, and this is the same text `describePermission` already fell back to, so
// an English reader sees exactly what they saw before. `permission-descriptions.test.ts` ratchets how
// many are still the carried hint, so the English gap is measured rather than assumed done.
//
// What the person can then DO, in the language of the work — not the code restated, and not the stored
// English description, which is a developer-facing hint. An office manager reads this to decide whether to
// grant it. Long lines are fine: measured on the real screen, a 720-character Arabic line wraps to five
// lines with no clipping, no row overflow and no horizontal scroll (`e2e/permission-description-length.spec.ts`).
export const PERMISSIONS = {
  AR: {
    'perm:access-recertification.cycle.start':
      'يبدأ دورة مراجعة الصلاحيات — أن يسأل النظام المسؤولين: هل ما زال كل شخص يحتاج ما يملكه؟ فتحُ الدورة فقط؛ القرار في بنودها صلاحية أخرى',
    'perm:access-recertification.review':
      'يقرّر في بند مراجعة: يُبقي صلاحيةً على صاحبها أو يسحبها. ولا يستطيع أحد مراجعة صلاحياته هو',
    'perm:access-recertification.review.routine':
      'يجعل بنود المراجعة تُوزَّع على هذا الشخص أولاً قبل غيره. تفضيل توزيع لا حقّ قرار — القرار في الصلاحية السابقة، ومن يملك هذه بلا تلك لا يبتّ شيئاً',
    'perm:aml.escalate':
      'يرفع تنبيه نشاط مشتبه به إلى الجهة المختصة. فعل تُترتّب عليه مسؤولية قانونية — لأضيق عدد',
    'perm:aml.alert.open':
      'يتابع تنبيهات مراقبة الحركات المالية المشتبه بها داخل النظام',
    'perm:audit-log.read':
      'يقرأ سجل التدقيق غير القابل للتعديل: من فعل ماذا ومتى. يكشف سلوك كل موظف — يُمنح للرقابة والتدقيق، لا كقراءة عامة',
    'perm:bcp-dr.manage': 'يدير خطط استمرارية العمل والتعافي من الكوارث',
    'perm:branch.create':
      'يُنشئ فرعاً جديداً للمكتب، فيصير متاحاً لإسناد الأشخاص والسجلات إليه',
    'perm:branch.deactivate':
      'يوقف عرض فرع المكتب للأشخاص الجدد. والسجلات القائمة تبقى عليه — لا يوجد حذف فرع، لأن أثره في السجلات هو نفسه دليلُها',
    'perm:branch.read':
      'يرى فروع المكتب. يلزم من يُسند شخصاً إلى فرع، أو يقرأ تقريراً موزّعاً على الفروع',
    'perm:branch.update': 'يصحّح اسم فرع للمكتب. لا يحرّك سجلاته ولا يحذفه',
    'perm:cancellation.create':
      'يطلب إلغاء وثيقة وحساب ما يُرَدّ منها بحسب المدة المستهلكة',
    'perm:claim.all-owners.read':
      'يرى كل مطالبات المكتب لا مطالبات عملائه وحدهم. يلزم من يعمل على دفتر المطالبات كاملاً؛ وبدونه يرى الموظف مطالبات عملائه هو فقط',
    'perm:claim.assess':
      'لا يفعل شيئاً اليوم — لم يعد المكتب يتابع معاينة المطالبة ولا التحقيق فيها: تقييم المطالبة عمل شركة التأمين. منحُها أو سحبها لا يغيّر شيئاً',
    'perm:claim.close':
      'يُغلق المطالبة بعد تأكيد استلام العميل للمبلغ. آخر خطوة، ولا تُفتح المطالبة بعدها',
    'perm:claim.delete':
      'لا يفعل شيئاً اليوم — لا يوجد في النظام مسار يحذف مطالبة، ولا طريق تجاوز. لإلغاء مطالبة سُجّلت بالخطأ تُستعمل «يلغي مطالبة سُجّلت بالخطأ» وهي تُبقي السجل',
    'perm:claim.discard':
      'يلغي مطالبة سُجّلت بالخطأ، قبل تسجيلها عند شركة التأمين. نهائي، ويطلب سبباً مكتوباً، والسجل يبقى',
    'perm:claim.document': 'يرفق مستندات المطالبة المطلوبة',
    'perm:claim.followup.manage': 'يضبط تنبيهات متابعة المطالبة ومواعيدها',
    'perm:claim.notify':
      'يسجّل إشعار مطالبة جديدة: تاريخ الحادث ومكانه وسببه والتقدير الأولي. بداية المطالبة',
    'perm:claim.read':
      'يقرأ المطالبات وتاريخ حالاتها، وجدول التغطية الذي كان سارياً يوم الحادث — وهذا ما يُحتكَم إليه لا الوثيقة اليوم',
    'perm:claim.register': 'يسجّل المطالبة عند شركة التأمين ويُسند المُقدِّر',
    'perm:claim.settle.approve':
      'لا يفعل شيئاً اليوم — لم يعد المكتب يسجّل تسوية المطالبة ولا يعتمدها. والتسويات المسجَّلة قبل هذا التغيير تبقى مقروءةً على المطالبة. منحُها أو سحبها لا يغيّر شيئاً',
    'perm:claim.settle.second-approve':
      'لا يفعل شيئاً اليوم — لم يعد المكتب يعتمد تسوية المطالبة اعتماداً ثانياً. والتسويات المسجَّلة قبل هذا التغيير تبقى مقروءةً على المطالبة. منحُها أو سحبها لا يغيّر شيئاً',
    // 🔴 OWNER DECISION 141 ruling 1 — «نسبة الخسارة» BECOMES «معدّل الخسارة» HERE AND IN
    // TWO SIBLINGS (`perm:dashboard.claims.view`, `perm:renewal.read`). NOT DONE IN THIS BATCH.
    //
    // She authorised that one word in exactly these three descriptions and nothing else in
    // them. «معدّل الخسارة» already ships — `dashboards.ts`, `operations.ts`, `policy.ts` —
    // so it is a SLICE, never a composition, and message 34 already settled that one screen
    // must not use two words for one fact.
    //
    // ⛔ Deferred only because message 41 orders §4 after §3, and §3 (decision 128 with the
    // persisted certificate) did not ship. It is three strings and a slice when it does.
    'perm:claims-analytics.view':
      'يرى معدّل الخسارة وتحليلات المطالبات. يكشف أداء كل عميل وكل شركة تأمين — أي من يكلّف المكتب أكثر مما يدفع. لا يكشف عمولة',
    'perm:client-accounting.read':
      'يرى ما لم يُقبَض من العملاء وأعماره (مستحق، 30 يوماً، 60، 90، أكثر). يكشف من يتأخّر في الدفع',
    'perm:client-decision.capture':
      'يسجّل قرار العميل على التوصية المرسلة — قرار واحد يوجّه الفرصة إلى التنفيذ أو الإغلاق أو إعادة التفاوض',
    'perm:client-decision.read': 'يقرأ قرار العميل ووجهة الفرصة بعده',
    'perm:commission-override.approve':
      'يعتمد تعديلاً يدوياً على عمولة. ولا يجوز أن يكون هو من طلبه — والطلب والاعتماد يُسجَّلان منفصلين',
    'perm:commission-override.raise':
      'يطلب تعديلاً يدوياً على عمولة، بسبب مكتوب إلزامي. الطلب فقط؛ الاعتماد صلاحية أخرى',
    'perm:commission-rate.manage':
      'يعدّل اتفاقية نسب العمولة نفسها أو جدولها. هذا تعديل على مصدر الأرقام لا على رقم — ولهذا لا تُمنح للمالية بلا اعتماد',
    // OWNER DECISION 167/7 — written by the engineer, listed in `docs/arabic-written-by-engineer.md`
    // and in `AWAITING_OWNER_REVIEW`. It names what the code withholds, because the office manager
    // granting it is choosing between two rows that differ by one word.
    'perm:commission-rate.read':
      'يرى جدول نسب العمولة المعتمَد: أيّ نسبة لأيّ شركة تأمين وأيّ نوع تأمين، ومن متى. ولا يفتح نافذة ولا يغيّر نسبة — من أراد التعديل فله صلاحية أخرى',
    'perm:commission-reversal.create':
      'لا يفعل شيئاً اليوم — ارتجاع العمولة يُسجَّل مع الاسترداد نفسه في العملية الواحدة، تحت «ينفّذ تعديل الوثيقة المؤكَّد». منحُها أو سحبها لا يغيّر شيئاً',
    'perm:commission.calculate':
      'يطبّق نسبة العمولة من الجدول المعتمَد على معاملة. تطبيق لا تقدير — والنسبة تأتي من الاتفاقية لا من رأي المستخدم',
    'perm:commission.reconcile':
      'يطابق قيد عمولة مع كشف شركة التأمين ويعلّمه مقبوضاً. الخطوة التي تجعل العمولة مالاً وصل فعلاً',
    'perm:communication.send':
      'يرسل رسالة للعميل بعد أن يفحص النظام القناة وموافقة العميل عليها. الإرسال مُسجَّل، والموافقة شرط لا تجاوز له',
    'perm:comparison.build': 'يبني مصفوفة مقارنة العروض من أحدث نسخة لكل عرض',
    'perm:comparison.read':
      'يقرأ مصفوفة مقارنة عروض شركات التأمين — العروض بأحدث نسخة لكل منها، موضوعةً جنباً إلى جنب للاختيار بينها',
    'perm:complaint.close':
      'يُغلق شكوى. يستلزم توقيع مشرف، ولا يجوز أن يكون من عالجها',
    'perm:complaint.escalate':
      'يحوّل الشكوى إلى لجنة تسوية النزاعات التأمينية — خارج المكتب',
    'perm:complaint.log':
      'يسجّل شكوى عميل. تُمنح لمن يلتقي العميل، حتى لا تضيع شكوى لأن مستلمها لا يملك تسجيلها',
    // OWNER DECISION 134 — HERS, AND IT REPLACED AN AGENT-COMPOSED LINE RATHER THAN
    // APPROVING IT. The line that shipped here on 2026-11-14 was composed, declared on
    // `AWAITING_OWNER_REVIEW`, and reported to her as composed; she wrote this instead.
    // Shorter, and it drops the regulatory-responsibility clause the composed line carried.
    //
    // SLICED byte-for-byte from `docs/decision-134-two-words-ratified.md`'s §٢ table and
    // never retyped; `permission-descriptions.test.ts` re-slices it and compares, so one
    // word changed here fails by name.
    'perm:declared-act.article-15-d.declare':
      'يُقرّ بإرسال طلب عرض أسعار لأقل من ثلاث شركات تأمين بلا إعفاء، ويكتب السبب. وهي غير صلاحية إرسال الطلب.',
    'perm:compliance-calendar.manage':
      'يدير تقويم الالتزام التنظيمي ومواعيد ما يجب تقديمه للجهات',
    'perm:conflict-of-interest.disclose':
      'يسجّل إفصاح تضارب المصالح الإلزامي على توصية مُعلَّمة، قبل أن تُرسَل للعميل. ولا يجوز أن يكون المُفصِح هو كاتب التوصية — والنظام يمنعه',
    'perm:conflict-of-interest.register.read':
      'قراءة سجل الإفصاح عن تضارب المصالح: ما أفصح به العاملون في المكتب عن أنفسهم. وهو غير الإفصاح المُعلَّم على توصية — ذاك يرصده النظام ويُقرّه شخص آخر، وهذا يسجّله الشخص عن نفسه بلا رصد ولا تحفيز. والإفصاح نفسه لا يحتاج صلاحية، لأن المُفصِح هو صاحب الشأن، ومنعه يعني أن من عليه تضارب هو الوحيد الذي لا يستطيع قوله.',
    'perm:consent.manage':
      'يسجّل موافقة العميل أو سحبها عند نقطة تواصل محدَّدة. والموافقة أساس قانوني لا خانة — بلا تسجيلها لا يجوز الاستعمال الذي بُنيت عليه',
    'perm:cross-border-transfer.approve':
      'يعتمد نقل بيانات شخصية خارج المملكة. ولا يُعتمد النقل إلا بعد التحقّق من مستوى الحماية عند الجهة المستقبِلة — مسؤولية قانونية مباشرة',
    'perm:cross-sell.convert':
      'يحوّل فرصة بيع متقاطع رشّحها النظام إلى فرصة حقيقية، أو يستبعدها. الاستبعاد قرار مسجَّل لا إخفاء',
    'perm:cross-sell.detect':
      'يشغّل فحصاً فورياً لعميل: أي أنواع تأمين ينقصه ممّا يبيعه المكتب',
    'perm:cross-sell.read': 'يرى فرص البيع المتقاطع المرشَّحة',
    'perm:customer-file.all-owners.read':
      'يفتح الملف التجاري لأي عميل في المكتب — ملف الخطر، تقييم الحاجات، ملف العميل، الفرصة، طلب عرض الأسعار، العرض، المقارنة، وقرار العميل — ولو كان العميل لموظف آخر. بدونها يرى الموظف ملفات عملائه هو',
    'perm:customer.360-view.read':
      'يفتح سجل العميل الكامل: تاريخه ووثائقه وفرصه وملفات خطره وكل ما جُمع عنه في مكان واحد. وهي أيضاً ما يسمح بكشف حقل مُقنَّع وقراءة سجل المالكين المستفيدين وقائمة الوثائق. أوسع نافذة على شخص في النظام — ولا تلزم من يريد فقط أن يجد العميل (انظر «عميل · عرض»)',
    'perm:customer.all-owners.read':
      'يفتح ملف أي عميل في المكتب ولو كان لموظف آخر. يلزم الالتزام لعمل اعرف-عميلك، والمدقّق الخارجي يقرأ عبر المكتب كله بحكم وظيفته. بدونها يرى الموظف عملاءه هو فقط',
    /*
     * 🔴 OWNER DECISION 187 RULING 1 — HER OWN LINE for message 66's one new code, byte for byte.
     *
     * «يغيّر الموظف المسؤول عن العميل أو العميل المحتمل أو المرتقب، بسبب مكتوب يُسجَّل، وكل ما
     * للعميل ينتقل معه» — ⛔ not an engineer's, which is why `OWNER_REVIEWED_COUNT` rises rather
     * than `AWAITING_OWNER_REVIEW` growing. `permission-descriptions.test.ts` asserts the balance,
     * so crediting her with a line she never wrote would fail BY NAME.
     */
    'perm:mandate.read':
      'يفتح حاملُها تفويضات العميل: نصّها وفروعها ومدّتها وتاريخها والورقة الموقّعة، والأعمال التي جرت بلا تفويض. ويرى قائمة التفويضات التي تنتظر العميل أو التي يقترب انتهاؤها',
    'perm:mandate.request':
      'يرسل حاملُها طلب التفويض إلى بريد العميل، ويرسل رابطه من جديد أو يلغيه، ويرفع التفويض الموقّع على ورق، ويكتب سبب العمل بلا تفويض. ولا يوافق نيابةً عن العميل أبداً',
    'perm:mandate.withdraw':
      'يسجّل حاملُها أن العميل سحب تفويضه، بلا شرط وبلا مقابل. والسحب لا يُلغى: يُطلَب تفويض جديد',
    'perm:mandate-text.publish':
      'يكتب حاملُها نصّ التفويض ونصّ تفويض تحصيل المطالبات في مكتبك. كل حفظ نسخة جديدة، ومن وافق على نسخة سابقة يبقى نصّه كما رآه',
    'perm:privacy-notice.notify':
      'يرى حاملُها العملاء الذين لم يُبلَّغوا بعد بتغيير إشعار الخصوصية، ويرسله إليهم من بريد المكتب. ولا يكتب الإشعار ولا ينشره',
    'perm:customer-import.correct':
      'يصحّح حاملُها صفوف الاستيراد المرفوضة على الشاشة أو يستبعدها، فيدخل الصفّ المصحَّح عميلاً في دفتر المكتب. ولا تكفي وحدها: يلزم معها صلاحية إضافة العملاء أو تعديلهم. ويصله تنبيه كلما بقي صفّ مرفوض ينتظر.',
    'perm:customer.disability.manage':
      'يقرأ حاملُها خانة إعاقة العميل ويسجّلها، ويرفع تقريره الطبي ويفتحه، ويُكتب في سجلّ التدقيق كل فتح باسمه. ومن لا يحملها لا يرى الخانة أصلاً. ولا تتيح تغيير أي خانة أخرى في ملف العميل.',
    'perm:customer.owner.transfer':
      'يغيّر الموظف المسؤول عن العميل أو العميل المحتمل أو المرتقب، بسبب مكتوب يُسجَّل، وكل ما للعميل ينتقل معه',
    'perm:customer.bulk-import':
      'يُدخل ملف عملاء المكتب القديم دفعةً واحدة. مسار كتابة جماعي يختلف عن تسجيل عميل واحد — خطأ فيه يمسّ مئات السجلات لا سجلاً. يفتح شاشة «استيراد العملاء»: قالب إكسل، ورفع الملف، وتقريره',
    'perm:customer.create': 'يسجّل عميلاً جديداً، فرداً أو شركة',
    'perm:customer.national-id.reveal':
      'يكشف الرقم الوطني كاملاً للعميل، بتبريرٍ مكتوب. وكل كشف يُسجَّل كقراءة حسّاسة في سجل التدقيق. لأضيق عدد، وللالتزام لا للعمل اليومي',
    'perm:customer.read':
      'يبحث عن عميل ويفتح هويّته الأساسية — الطريق الذي يجد به الموظف عميلاً ليعمل عليه. لا يفتح السجل الكامل ولا سجل المالكين المستفيدين ولا الوثائق ولا كشف حقل مُقنَّع؛ هذه كلها تبقى على الصلاحية السابقة. تُمنح لكل من يشتغل على العملاء ولو لم يكن من حقّه أن يقرأ تاريخهم',
    'perm:customer.update':
      'يصحّح بيانات التواصل: الهاتف والبريد والعنوان المسجَّل. ولا يصحّح الاسم ولا أرقام الهوية — تغيير أيٍّ من هذه واقعة تُوجب إعادة الفحص بحسب قواعد مكافحة غسل الأموال، لا تعديل بيانات',
    'perm:dashboard.claims.view':
      'يرى مطالبات المكتب المفتوحة وقيمتها المستحقة ومعدّل الخسارة، وأعمار المطالبات، موزّعة على كل عميل وكل نوع تأمين وكل شركة. يكشف أي عميل وأي شركة يكلّف المكتب. لا يكشف عمولة',
    'perm:dashboard.compliance.view':
      'يرى إخفاقات المكتب في الالتزام: حالة ملفات اعرف-عميلك، الشكاوى، تنبيهات غسل الأموال المفتوحة، ما تأخّر تقديمه للجهات، طلبات أصحاب البيانات، سجل الاختراقات. لا أرقام مال — ولكنه دليل التزام عن المكتب نفسه',
    'perm:dashboard.executive.view':
      'ملخّص كل شيء: العملاء المحتملون ونسبة التحويل وإيراد العمولة والوثائق السارية والمطالبات المفتوحة وما لم يُقبَض وما يُستحق للشركات. كل رقم فيه منقول حرفياً من لوحته الأصلية فلا يخالفها',
    'perm:dashboard.financial.view':
      'يرى الموقف التجاري للمكتب: القسط والمطالبات والعمولة والصافي لكل مجموعة، وأعمار الديون، وما يُستحق للشركات، وإيراد العمولة مكتسباً ومستحقاً ومقبوضاً، والربحية بكل نوع وكل فئة عملاء',
    'perm:dashboard.policy.view':
      'يرى حجم الدفتر: الوثائق السارية والمنتهية قريباً والصادرة حديثاً. لا أرقام مال ولا عمولة — أقل لوحات النظام كشفاً',
    'perm:dashboard.sales.view':
      'يرى خطّ المبيعات: العملاء المحتملون والمحوَّلون ونسبة التحويل والقسط المكتوب وإيراد العمولة ونسب البيع المتقاطع والإضافي',
    'perm:data-sharing.approve': 'يعتمد مشاركة بيانات مع طرف ثالث',
    'perm:data-sharing.request':
      'يطلب مشاركة بيانات مع طرف ثالث لحالة واحدة. الطلب فقط؛ الاعتماد صلاحية أخرى ولشخص آخر',
    'perm:department.create':
      'يُنشئ قسماً جديداً للمكتب، فيصير متاحاً لإسناد الأشخاص إليه',
    'perm:department.deactivate':
      'يوقف عرض القسم للأشخاص الجدد، والسجلات القائمة تبقى عليه',
    'perm:department.read': 'يرى أقسام المكتب. يلزم من يُسند شخصاً إلى قسم',
    'perm:department.update': 'يصحّح اسم قسم. لا يحرّك سجلاته ولا يحذفه',
    'perm:deprovisioning.execute':
      'ينفّذ قائمة سحب الوصول عند تغيّر حالة موظف — من يتركه ناقصاً يترك حساباً مفتوحاً لمن لم يبقَ في المكتب',
    'perm:diagnostics.view':
      'يرى نصّ الخطأ التقني الذي يرسله الخادم عند تعطّل شيء، بدل الجملة العادية. موجَّه لمن يصلّح النظام لا لمن يعمل عليه. ولا يخفي منحُه شيئاً عن سجل التدقيق — هو يقرّر شكل الرسالة على الشاشة فقط',
    'perm:document-history.read':
      'يقرأ تاريخ نسخ المستند ومسار اعتماده — من عدّله ومن اعتمده وبأي ترتيب',
    'perm:document.create': 'يرفع مستنداً ويضيف نسخة جديدة منه',
    'perm:document.delete-override':
      'تجاوز مُسجَّل لحذف مستند. الحذف معطّل في النظام أصلاً، وهذه هي الطريق الوحيدة — لأضيق عدد، وكل استعمال يُسجَّل',
    'perm:document.read': 'يرى سجل المستندات ومستنداً بعينه وملخّص تصنيفه',
    'perm:dpa.approve':
      'يعتمد اتفاقية معالجة بيانات من الدرجة العالية، كمسؤول حماية بيانات',
    'perm:dpia.review':
      'يراجع نتيجة تقييم أثر على حماية البيانات ويرفعها إلى تقييم كامل عند اللزوم',
    'perm:dpo-workspace.view':
      'يرى مساحة عمل مسؤول حماية البيانات مجتمعة: الموافقات وطلبات أصحاب البيانات والحوادث وتقييمات الأثر والحفظ القانوني والنقل خارج المملكة',
    'perm:dsr.close':
      'يُغلق طلب صاحب بيانات. ولا يُغلق أبداً وعلى السجل علامة حفظ مفتوحة — النظام يمنعه',
    'perm:dsr.handle': 'يعمل على طلب صاحب البيانات كمسؤول مُسنَد إليه',
    'perm:dsr.log':
      'يسجّل طلب صاحب بيانات في نفس يوم العمل الذي وصل فيه. تُمنح لمن يلتقي الناس — لأن المهلة تبدأ من الوصول لا من التسجيل',
    'perm:duty-segregation.mode.declare':
      'يعلن هل المكتب يفصل طرفَي العمليات التي تحتاج شخصين ويكتب سبب إعلانه. إعلان وضع لا استثناء منه؛ ومن يعلنه لا يراجع ما يسمح به — ولهذا لا يُجمَع مع صلاحيات الرقابة على الأثر',
    'perm:email.integration.manage':
      'يربط بريد المكتب الرسمي بالنظام أو يفصله أو يجرّبه. من يملكها يحمل موافقة تجعل النظام يرسل باسم عنوان الشركة الحقيقي — ولهذا هي للإدارة وحدها. (لا توجد لها شاشة في هذه النسخة)',
    'perm:email.integration.read':
      'يرى من أي بريد يرسل المكتب وهل هو يعمل. ولا يكشف كلمة المرور المخزَّنة أبداً. (لا توجد لها شاشة في هذه النسخة)',
    'perm:employee-performance.view':
      'يرى إنتاجية موظف باسمه: عملاؤه الجدد والقسط الذي كتبه والعمولة التي حقّقها ونسبة تجديده، مع تاريخها. قرار خصوصية موظفين لا قرار تجاري — من يفتحها يرى أرقام زملائه',
    'perm:employee.create':
      'يسجّل موظفاً في سجل الموارد البشرية. وحسابُ الدخول شيء آخر — يُنشأ بـ«يُنشئ حسابات الدخول ويلغيها»',
    'perm:employee.national-id.reveal':
      'يكشف الرقم الوطني كاملاً للموظف بتبريرٍ مكتوب، وكل كشف يُسجَّل كقراءة حسّاسة. للالتزام وحده',
    'perm:employee.read': 'يرى سجلات الموظفين وتاريخ تراخيصهم وتدريبهم',
    'perm:employee.update':
      'يصحّح سجل موظف قائم. ولا يمسّ حساب دخوله ولا أدواره — تلك بصلاحية إدارة المستخدمين',
    'perm:encryption-key.read':
      'يرى بيانات مفاتيح التشفير: رقم المفتاح وغرضه وهل هو نشط أم متقاعد. لا يرى المفتاح نفسه أبداً — لا توجد في النظام صلاحية تعرضه',
    'perm:endorsement.all-owners.read':
      'يقرأ أي تعديل وثيقة في المكتب ولو لم يكن لعميله. تلزم المالية لأن التعديل يولّد فرق قسط',
    'perm:endorsement.apply':
      'ينفّذ تعديل الوثيقة المؤكَّد: يحسب فرق القسط ويطبّقه ويُصدر نسخة جديدة من جدول التغطية. والاسترداد الناتج عن تعديل يُرفَع من هنا',
    'perm:endorsement.create': 'يطلب تعديلاً على وثيقة، بالزيادة أو بالنقص',
    'perm:endorsement.discard':
      'يلغي تعديلاً طُلب بالخطأ قبل تنفيذه. نهائي وبسبب مكتوب، والسجل يبقى',
    'perm:endorsement.read':
      'يقرأ تعديلات الوثائق وفرق القسط وارتجاع العمولة المرتبط به وحالة اعتماد الاسترداد وجدول التغطية بنسخه',
    'perm:feedback.log': 'يسجّل ملاحظة أو رأي عميل، دون أن تكون شكوى',
    'perm:financial-report.view':
      'أكشف شاشة في النظام. تُظهر العمولة المحسوبة وضريبتها والمردود منها والعمولة بعد المردود والمقبوضة وغير المقبوضة — ولكل شركة تأمين على حدة — مع أعمار ديون العملاء وما يُستحق لكل شركة ونتيجة الدفتر بكل نوع تأمين. إن كانت شاشة واحدة تستحق أضيق منح فهي هذه',
    'perm:incident.classification.co-sign':
      'يوقّع ثانياً على تصنيف حادثة بأنها جوهرية، بوصفه الإدارة العليا. الطرف المستقل — ولا يجوز أن يكون هو من صنّفها',
    'perm:incident.classify':
      'يصنّف الحادثة جوهرية أو غير جوهرية. نصف الزوج؛ والتوقيع الثاني صلاحية أخرى ولشخص آخر',
    'perm:incident.contain': 'ينفّذ إجراءات احتواء الحادثة فوراً',
    'perm:incident.notify-regulator':
      'يرسل إشعار الحادثة إلى الجهات الرقابية (البنك المركزي · الأمن السيبراني · حماية البيانات). فعل خارجي بمسؤولية قانونية',
    'perm:incident.report':
      'يُبلّغ عن حادثة أمنية أو حادثة خصوصية. تُمنح للجميع عن قصد — كل موظف يجب أن يقدر أن يُبلّغ',
    'perm:incident.senior-management.notify':
      'يسجّل أن الإدارة العليا أُبلغت بحادثة جوهرية. ختمٌ يدوي لتوثيق الإبلاغ، ليس من زوج التصنيف والتوقيع',
    'perm:information-asset.manage':
      'يدير جرد أصول المعلومات بحسب المعيار الدولي — ما يملكه المكتب من بيانات وأنظمة وأين هي',
    'perm:insurance-line.create': 'يضيف نوع تأمين إلى مفردات هذا المكتب',
    'perm:insurance-line.update': 'يصحّح نوع تأمين أضافه هذا المكتب',
    'perm:insurer-accounting.read':
      'يرى ما يستحقّ على المكتب لشركات التأمين: ما قُبض من العملاء ولم يُورَّد بعد، وما وُرِّد',
    'perm:insurer-performance.view':
      'يرى تقييم شركات التأمين على أربعة محاور: سرعة التسعير · خدمة المطالبات · السعر · جودة الخدمة. وهذه الشاشة تكشف أيضاً عمولة كل موظف باسمه — فتُقرأ بنفس حساسية السابقة لا كتقييم شركات فقط',
    'perm:insurer.create':
      'يسجّل شركة تأمين لهذا المكتب، سواء كانت في الكتالوج العام أم لا وجود لها في أي كتالوج',
    'perm:insurer.deactivate':
      'يوقف التعامل مع شركة تأمين ويعيده، ويرى الأثر الحقيقي للإيقاف: كم وثيقة سارية وكم التزام مفتوح. ولا حذف — السجل هو الدليل',
    'perm:insurer.directory.read':
      'يبحث في دليل الشركات عبر المكاتب — أي شركة سجّلها أي مكتب على المنصة، ببياناتها المعلنة وأنواع التأمين التي تكتبها. ولا يُظهر أبداً أي مكتب يتعامل مع أي شركة ولا شروط أي مكتب التجارية — حدّ محفوظ في قاعدة البيانات لا في الشاشة',
    'perm:insurer.form.map':
      'يربط نموذج شركة التأمين الرسمي لنوع تأمين واحد. أثره على المنصة كلها: النموذج يصير النموذج الذي تقدّم عليه كل المكاتب — ولهذا لا تُمنح لمن يستعمل النموذج فقط',
    'perm:insurer.master.read':
      'يقرأ السجل العام لشركات التأمين وربط النماذج المشترك بين كل المؤسسات. ولا يحمل شروط أي مكتب التجارية — تلك على سجل المكتب نفسه',
    'perm:insurer.office-form.map':
      'يربط نسخة هذا المكتب وحده من نموذج شركة يتعامل معها مباشرة. أثره داخل المكتب فقط: لا يقرأه غيره، ويتقدّم على النموذج المشترك في تقديمات هذا المكتب، ولا يعدّل المشترك أبداً. وبخلاف السابقة يجوز أن يشير إلى نوع تأمين أضافه المكتب بنفسه',
    'perm:insurer-agreement.read':
      'يقرأ حاملُها اتفاقيةَ المكتبِ مع شركةِ تأمين: مرجعَها وتاريخَيها ومُددَها وسجلَّ تغييراتها. لا تُظهر نسبةَ العمولة؛ تلك لمن يحمل صلاحيةَ قراءتها. ولا تسمح بتعديل أيّ بند.',
    'perm:insurer-agreement.manage':
      'يسجّل حاملُها اتفاقيةَ المكتبِ مع شركةِ تأمين ويعدّل مُددَها. كلُّ تعديلٍ يُضاف سطراً مؤرَّخاً ولا يمحو ما قبله. لا بندَ فيها إلزاميّ، ولا يُحسَب منها موعدٌ ولا مبلغ. ولا تسمح بتعديل نسبةِ العمولة.',
    'perm:data-transfer.read':
      'يقرأ حاملُها سجلَّ إرسال البيانات: كلَّ مرةٍ أُرسل فيها طلبُ عروض أسعار إلى شركة تأمين، ولأيّ عميل، ولأيّ غرض، وفئاتِ البيانات، ومَن أرسل ومتى، والموافقةَ التي استند إليها الإرسال. السطرُ يكتبه الإرسالُ نفسه؛ ولا تسمح هذه الصلاحية بإرسالٍ ولا تعديلٍ ولا حذف.',
    'perm:insurance-application.read':
      'يقرأ حاملُها طلباتِ التأمين المقدَّمة إلى الشركات بعد قبول العميل عرضاً: تاريخَ استلام الشركة، وآخرَ يومٍ للرفض المكتوب، وردَّ الشركة، وهل صار الطلب مقبولاً حكماً، والكتبَ الصادرة. ولا تسمح بتسجيل طلبٍ ولا ردٍّ ولا كتاب.',
    'perm:insurance-application.manage':
      'يسجّل حاملُها طلبَ التأمين إلى الشركة التي قبل العميل عرضها مع تاريخ استلامها له، ويسجّل ردَّها، ويُصدر كتابَ القبول لها وكتبَ الاعتذار لغيرها. لا تُصدر وثيقةً، والطلبُ المقبول حكماً لا يُصدِر شيئاً من نفسه.',
    'perm:cover-note.read':
      'يقرأ حاملُها مذكراتِ التغطية: التغطيةَ المؤقتة التي تصدرها الشركة قبل الوثيقة، برقمها وساعةِ بدئها وانتهائها والعرضِ الذي تتبعه وملفِّها المختوم. ولا تسمح بتسجيل مذكرة.',
    'perm:cover-note.manage':
      'يسجّل حاملُها مذكرةَ التغطية التي أصدرتها الشركة للعرض الذي قبله العميل: يرفع ملفَّها المختوم ويُدخل ساعةَ بدئها وانتهائها. والمذكرةُ المسجَّلة لا تُعدَّل ولا تُحذف.',
    // MODULE 13 (2026-12-27) — the engineer's words, §٦٣.
    'perm:broker-move.read':
      'يرى حاملُها سجلّات العملاء الذين قدموا من وسيط آخر أو غادروا إليه: تفويضَ العميل الموقَّع، ووثائقَه عند وسيط آخر، وورقةَ المغادرة، وكتبَ تعيين الوسيط الوحيد، ويفتح ملفّاتها. ولا تسمح بتسجيل أيٍّ منها.',
    'perm:broker-move.manage':
      'يسجّل حاملُها قدومَ عميل من وسيط آخر بالتفويض الذي وقّعه العميل، ووثيقةً له عند وسيط آخر، ومغادرةَ عميل، ويرفع كتاب تعيين الوسيط الوحيد. وكتابٌ من المكتب نفسه لا يُقبَل أبداً بديلاً عن تفويض العميل.',
    'perm:co-brokerage.read':
      'يرى حاملُها اتفاقيات الوساطة المشتركة مع وسيط مرخَّص آخر: الشروطَ الأربعة، ودليلَ كل شرط أو السببَ المكتوب لنقصه، وتقسيمَ العمولة المسجَّل. ولا تسمح بتسجيل اتفاقية أو تعديلها.',
    'perm:co-brokerage.manage':
      'يسجّل حاملُها اتفاقية وساطة مشتركة مع وسيط مرخَّص آخر ويكمل شروطها الأربعة: ترخيص الوسيط الآخر، وموافقة العميل الخطية، وموافقة شركة التأمين، والاتفاقية الموقَّعة. والتقسيم يُحفَظ كما كُتب ولا يُحسَب منه شيء.',
    // MODULE 15 (2026-12-28) — eight codes; the Arabic is the engineer's, register §٦٥.
    'perm:aml.alert.close':
      'يُغلق حاملُها تنبيهَ مراقبةِ الحركات المالية بعد كتابة ما انتهى إليه. فُصلت عن فتح التنبيهات وقراءتها ليتمكّن المكتب من إعطاء كلٍّ منهما لشخص. من كان يحمل الصلاحية القديمة يحمل الاثنتين.',
    'perm:watchlist.national.import':
      'يستورد حاملُها القائمة الوطنية الأردنية يدوياً من ملفٍّ مؤرَّخ: يرفعه مع تاريخ صدوره، يراجع المعاينة، ثم ينشره. لا يوجد مصدر رسمي آلي لهذه القائمة.',
    'perm:screening.list-age.manage':
      'يحدّد حاملُها أقصى عمرٍ لقوائم العقوبات يقبله المكتب: بالأيام للقوائم التي تتحدّث آلياً، وبالأشهر للقائمة الوطنية. إذا كانت القائمة أقدم ذُكر ذلك على نتيجة الفحص نفسها.',
    'perm:customer.pep.declare':
      'يسجّل حاملُها جواب العميل حين يُسأل: هل يشغل هو أو قريبٌ له من الدرجة الأولى أو شخصٌ مقرَّب منه منصباً عاماً بارزاً، أو شغله من قبل. النظام لا يُجري أيَّ فحص؛ وجواب «نعم» يضع الملف تحت العناية الواجبة المشدّدة.',
    'perm:risk-rating.review':
      'يراجع حاملُها تصنيف درجة مخاطر العميل: يسجّل الدرجة والسبب وموعد المراجعة التالية، وأقصاه سنتان. كل مراجعة تبقى في السجلّ ولا تُمحى.',
    'perm:aml.program.read':
      'يرى حاملُها مدير الإخطار ونائبه مع تواريخهما وعدم ممانعة البنك المركزي، وتقييمات مخاطر غسل الأموال السنوية.',
    'perm:aml.program.manage':
      'يسجّل حاملُها مدير الإخطار ونائبه — الاسم والتواريخ وعدم ممانعة البنك المركزي والإشعار المرسَل عند تغيير أيٍّ منهما — وتقييم مخاطر غسل الأموال السنوي مع ملفّه واعتماده وتاريخ تقديمه.',
    'perm:suspicion.manage':
      'يقرأ حاملُها بلاغات الاشتباه التي يرسلها الموظفون إلى مدير الإخطار، ويبتّ في كلٍّ منها: إخطار الوحدة أو الحفظ بسببٍ مبرَّر، ويسجّل متى وكيف أُخطرت الوحدة. لا يظهر شيء من هذه البلاغات في أي مكان آخر. موضوعةٌ لمدير الإخطار ونائبه.',
    'perm:invoice.cancel':
      'يلغي حاملُها فاتورةً لم يُحصَّل منها شيء، بسببٍ مكتوب. تبقى الفاتورة ورقمها في السجلّ، ويمكن بعدها إصدار فاتورة جديدة للوثيقة نفسها.',
    'perm:trust-account.read':
      'يرى حاملُها حساب مال العملاء: الحساب البنكي، وحساب كلّ عميل وكلّ شركة تأمين داخله، والسندات المرقّمة، وكشوف البنك. ولا يغيّر شيئاً.',
    'perm:trust-account.manage':
      'يسجّل حاملُها حساب الأمانة ويُغلقه، ويرفع كشف البنك ويطابق أسطره مع السندات، ويسجّل مالاً خرج منه لغرض آخر أو أُعيد لشركة تأمين.',
    'perm:money-settings.manage':
      'يوقف حاملُها وسائل الدفع التي لا يستعملها المكتب ويعيد فتحها، ويحدّد فروع التأمين التابعة لكلّ نوع لا يستلم الوسيط قسطه.',
    'perm:cheque.record':
      'يسجّل حاملُها شيكاً استلمه المكتب أو كتبه، وكلّ خطوة عليه: إيداعه وتحصيله وإعادته، أو تسليمه وصرفه.',
    'perm:claim-money.record':
      'يسجّل حاملُها طريق مال المطالبة: من شركة التأمين إلى العميل مباشرة، أو عبر المكتب مع يوم استلامه ويوم تسليمه للعميل.',
    'perm:office-form.manage':
      'يرفع حاملُها نموذج المكتب ويراجعه ويشغّله أو يوقفه، ويحدّد أين يُستعمل ودرجة سرّية كل خانة فيه. لا تفتح له ما مُلئ في النماذج.',
    'perm:office-application.read':
      'يفتح حاملُها قائمة طلبات التأمين ويقرأ الطلب: نموذجه وحالته ومن ملأ كل خانة ومع من شوركت بياناته. وتبقى الخانات السرّية جداً مغطّاة.',
    'perm:office-application.fill':
      'يبدأ حاملُها طلب تأمين ويملؤه ويطبعه، ويرفق أوراقه ونسخته الموقّعة، ويلغيه بسبب مكتوب.',
    'perm:field-grade.read':
      'يفتح حاملُها جدول خانات النظام ونماذج المكتب ودرجة سرّية كل خانة، وينزّله ملف إكسل. يعرض الخانات لا ما كُتب فيها.',
    'perm:privacy-round.record':
      'يسجّل حاملُها جولات الخصوصية الدورية، كجولة الخزائن الشهرية والمراجعات السنوية، ويفحص العيّنات التي يختارها النظام ويكتب نتيجتها.',
    'perm:access.temporary.grant':
      'يمنح حاملُها موظفاً صلاحية واحدة حتى يوم محدّد، تسعين يوماً على الأكثر، بسبب مكتوب. وتنتهي وحدها في يومها، ويمكن إنهاؤها قبله.',
    'perm:access.request':
      'يطلب حاملُها دوراً أو صلاحية مؤقتة لموظف في قسمه، ويمنحها شخص آخر أو يرفضها بسبب.',
    'perm:privacy-report.issue':
      'يصدر حاملُها تقرير حالة الخصوصية، وموعده مرّتان في السنة، من مؤشرات إجراءات المكتب، ويقرأ التقارير السابقة.',
    'perm:office-standard.manage':
      'ينشر حاملُها معياراً أو إجراءً باسم المكتب وتاريخه ومن اعتمده، ويرى من أقرّ بقراءته.',
    'perm:office-standard.read':
      'يقرأ حاملُها معايير المكتب وإجراءاته ويطبعها، ويقرّ بأنه قرأها.',
    'perm:needs-questionnaire.manage':
      'يضيف حاملُها أسئلة المكتب إلى تقييم الاحتياجات، ويرتّب الأسئلة ويعدّل كلامها ويوقف ما أضافه المكتب. ولا يحذف سؤالاً من أسئلة النظام، ولا يتغيّر تقييم سابق.',
    'perm:carried-premium.pay.request':
      'يطلب أن يدفع المكتب للشركة، من ماله لا من حساب الأمانة، قسطاً تحمّله عن العميل، ويسجّل الدفع بيومه ومرجعه بعد موافقة شخص ثانٍ. ويبقى القسط ديناً على العميل.',
    'perm:carried-premium.pay.approve':
      'يوافق على طلب دفع قسط تحمّله المكتب للشركة من مال المكتب أو يرفضه بسبب مكتوب. لا يُسجَّل الدفع قبل موافقته.',
    'perm:partner-share.read':
      'الاطلاع على ما يستحقه كل وسيط شريك من العمولة المقبوضة، وما دُفع له وما بقي، وتنزيل كشفه.',
    'perm:partner-share.pay':
      'تسجيل دفع حصة وسيط شريك من العمولة بسند صرف مرقّم، وتسجيل الفاتورة التي أصدرها، وما أعاده للمكتب.',
    'perm:voucher.cancel.request':
      'يطلب حاملُها إلغاء سند بسبب مكتوب، ويوافق عليه شخص آخر أو يرفضه. ويبقى السند ورقمه في السجلّ.',
    'perm:voucher.cancel.approve':
      'يوافق حاملُها على إلغاء سند أو يرفضه. وبالموافقة تُكتب حركة معاكسة، ويعود ما سدّده السند ديناً.',
    'perm:ledger.read':
      'الاطلاع على الدفتر المحاسبي: القيود، ودليل الحسابات، وما بقي بلا حساب، وميزان المراجعة وقائمة الدخل والميزانية العمومية، وكشف حساب كل شركة تأمين، وتنزيلها.',
    'perm:ledger.accounts.manage':
      'كتابة دليل حسابات المكتب أو استيراده من إكسل، وتحديد الحسابين لكل نوع حركة، وتسجيل السنة المالية وأساس إيراد العمولة فيها.',
    'perm:ledger.entry.prepare':
      'طلب قيد يدوي، مثل الإيجار والرواتب، أو أرصدة البداية من ملف إكسل، أو عكس قيد مع سببه. لا يُقيَّد شيء حتى يوافق شخص آخر.',
    'perm:ledger.entry.approve':
      'الموافقة على قيد يدوي أو على أرصدة البداية أو على عكس قيد، أو رفضها مع السبب.',
    'perm:ledger.period.close':
      'إقفال الشهر بعد انتهائه، وطلب فتح آخر شهر مقفل مع السبب، وإقفال السنة المالية ونقل نتيجتها إلى حقوق الملكية، وتسجيل رأس المال المطلوب من المكتب.',
    'perm:ledger.period.reopen':
      'الموافقة على فتح آخر شهر مقفل أو رفضها، حين يطلبه شخص آخر بسبب مكتوب. وإن كان آخر شهور سنة مالية، فُتحت السنة معه.',
    'perm:uncollected-debt.close.request':
      'يطلب حاملُها إقفال دين لن يُحصَّل بسبب مكتوب، ويوافق عليه شخص آخر أو يرفضه.',
    'perm:uncollected-debt.close.approve':
      'يوافق حاملُها على إقفال دين لن يُحصَّل أو يرفضه. والدين المُقفَل لا يُحسب مقبوضاً، ويظهر في التقارير باسمه.',
    'perm:declared-act.barred-premium.declare':
      'يستلم حاملُها قسط نوع لا يستلمه الوسيط بعد قراءة نصّ المادة وكتابة السبب والإقرار، ويبقى كلّ إقرار في سجل الإقرارات.',
    'perm:declared-act.unpaid-premium.declare':
      'يسجّل حاملُها أنّ المكتب تحمّل قسطاً لم يدفعه العميل بعد قراءة نصّ المادة وكتابة السبب والإقرار، ويبقى كلّ إقرار في سجل الإقرارات.',
    'perm:customer-fee.record':
      'يسجّل حاملُها أجراً أخذه المكتب من العميل عن تأمين تدفع شركة التأمين عمولته أيضاً، بعد قراءة نصّ المادة وكتابة السبب والإقرار، ويبقى كلّ إقرار في سجل الإقرارات.',
    'perm:opening-balance.record':
      'يُدخل حاملُها ديون العملاء التي كانت على المكتب قبل أن يبدأ العمل على النظام، بتاريخ استحقاقها الماضي وبسببٍ مكتوب. تظهر منفصلةً عن الأعمال الجديدة في كل تقرير.',
    'perm:complaint.mechanism.manage':
      'يكتب حاملُها جهة اتصال الشكاوى الخاصة بالمكتب: الاسم والهاتف والبريد الإلكتروني والعنوان. وهي ما يُعطى للعميل في إشعار استلام الشكوى وفي الصفحة المطبوعة التي تشرح له كيف يشتكي.',
    'perm:training.read':
      'يرى حاملُها سجلّ التدريب: دورات كل موظف وساعاتها، وكم ساعة بقيت عليه في السنة الميلادية. ولا تسمح بتسجيل دورة.',
    'perm:regulator-submission.read':
      'يرى حاملُها ما قدّمه المكتب إلى البنك المركزي عن كل سنة — الحسابات الختامية والكشف السنوي وعقد تأمين المسؤولية المهنية وما يثبت الانتساب للجمعية ودفع الرسوم — مع الملف المرسَل وتاريخه، ويرى فروع التأمين المرخَّصة التي لم يُمارَس فيها عمل.',
    'perm:regulator-submission.manage':
      'يسجّل حاملُها ما أُرسل إلى البنك المركزي عن سنة، مع الملف وتاريخ الإرسال، ويحدّد آخر يوم في السنة المالية للمكتب. النظام لا يرسل شيئاً.',
    'perm:brokerage-statement.read':
      'يرى حاملُها كشف أعمال الوساطة السنوي — العقود والأقساط والعمولة حسب شركة التأمين وفرع التأمين ونوعه — ويفتح السجلّات التي حُسب منها كل رقم، ويُنزّله جدولاً أو ملفاً للطباعة.',
    'perm:brokerage-statement.manage':
      'يكتب حاملُها أسباب المكتب حين يقلّ عدد شركات التأمين التي تعامل معها في السنة عن ثلاث أو يتركّز نشاطه، ويحدّد النسبة التي يعتبر المكتب فوقها حصّة الشركة الواحدة تركّزاً. هذه النسبة من وضع المكتب لا من التعليمات.',
    'perm:insurer-violation.read':
      'يرى حاملُها سجلّ مخالفات شركات التأمين: ما الذي حدث، ومتى علم المكتب، ومتى أُعلم البنك المركزي.',
    'perm:insurer-violation.manage':
      'يسجّل حاملُها مخالفة ارتكبتها شركة تأمين — ومنها إشعار التجديد المتأخر — مع يوم علم المكتب بها، ثم يوم إعلام البنك المركزي والورقة. النظام لا يرسل شيئاً.',
    'perm:regulator-correspondence.record':
      'يسجّل حاملُها كتاباً ورد من البنك المركزي أو أُرسل إليه: تاريخه ومرجعه وموضوعه وورقته. ويُقال له إنه سُجِّل فقط؛ أما قراءة السجلّ فلها صلاحية أخرى.',
    'perm:regulator-correspondence.read':
      'يقرأ حاملُها سجلّ المراسلات مع البنك المركزي ويفتح كل كتاب. كل قراءة تُسجَّل في سجلّ التدقيق.',
    'perm:audit.daily-report.read':
      'يرى حاملُها، عن يومٍ انتهى، ما فعله كل موظف مرتَّباً حسب السجلّ: نوع الفعل والسجلّ والوقت. ولا يُظهر القيم التي تغيّرت.',
    'perm:job-title.manage':
      'يكتب حاملُها قائمة المسمّيات الوظيفية بكلمات المكتب نفسه: يضيف مسمّى ويعدّله ويوقف العمل به ويعيده. ولا تغيّر الصفة المنظَّمة لأي موظف.',
    'perm:employee.fitness.read':
      'يرى حاملُها في ملف الموظف مؤهّلاته وخبرته وامتحانه وإقراره السنوي، ودرجات المادة التي تنطبق عليه وما ينقص ملفه، ويفتح أوراقها. ولا تسمح بتسجيل شيء.',
    'perm:employee.fitness.manage':
      'يسجّل حاملُها في ملف الموظف صفته المنظَّمة وإقامته وتفرّغه، ومؤهّلاته وخبرته وامتحانه وإقراره السنوي مع أوراقها، ويسحب ما سُجِّل خطأً بسبب مكتوب. ولا يحكم النظام بأهليّته؛ الاعتماد من البنك المركزي.',
    'perm:office-vacancy.read':
      'يرى حاملُها المراكز الشاغرة ومُهَلها ومن يغطّيها، وعدد الموظفين المعتمدين مقابل المطلوب. ولا تسمح بتسجيل شغور.',
    'perm:office-vacancy.manage':
      'يسجّل حاملُها شغور مركز في المكتب: أيّ مركز ومنذ متى ولماذا ومن يغطّيه، ثم إعلام البنك المركزي والتمديد وملء المركز، كلٌّ بورقته.',
    'perm:declared-act.staff-vacancy.declare':
      'يتابع حاملُها عملاً من أعمال المكتب أثناء شغور مركز المدير أو القائم بأعمال الوساطة بلا بديل مطابق، بعد أن يقرأ نصّ المادة ويكتب السبب ويُقرّ. ويُحفظ ذلك في سجلّ الإقرارات.',
    'perm:declared-act.two-types.declare':
      'يضيف حاملُها إلى اعتماد موظف فرعاً من نوع التأمين الآخر، فيعمل الشخص نفسه في الحياة والتأمينات العامة، بعد أن يقرأ نصّ المادة ويكتب السبب ويُقرّ. ويُحفظ ذلك في سجلّ الإقرارات.',
    'perm:dpo-officer.read':
      'يرى حاملُها مسؤول حماية البيانات في المكتب، من الداخل أو من الخارج: بيانات الاتصال والعقد وإشعار الوحدة والشروط ودليل كل شرط، وما ينقص من أوراقه.',
    'perm:dpo-officer.manage':
      'يسجّل حاملُها مسؤول حماية البيانات، من الداخل أو من الخارج، مع عقده وإشعار الوحدة وشروطه، وينهي تسجيله. والمسؤول من الخارج اسمٌ وأوراق لا حساب في النظام.',
    'perm:backup-deletion.request':
      'يكتب حاملُها طلباً بحذف نسخة احتياطية: أيّ نسخة وتاريخها والسبب. ولا يُحذف شيء حتى يوافق مدير المكتب.',
    'perm:backup-deletion.approve':
      'يقرأ حاملُها طلبات حذف النسخ الاحتياطية، ويوافق على كل طلب أو يرفضه بسبب مكتوب. والحذف نفسه يُنفَّذ في مكان الاستضافة.',
    'perm:dpia-assessment.read':
      'يفتح حاملُها نماذج تقييم أثر حماية البيانات بنصّها الرسمي، مع مخاطرها وتدابيرها وتواقيعها، ويطبعها. ولا تسمح بتعبئة شيء.',
    'perm:dpia-assessment.manage':
      'ينشئ حاملُها تقييم أثر حماية البيانات ويعبّئ نموذجه الرسمي ومخاطره وتدابيره، ثم يغلقه للتوقيع فلا يتغيّر نصّه.',
    'perm:dpia-assessment.sign':
      'يوقّع حاملُها سطراً من جدول توثيق التقييم باسمه ووظيفته وتاريخه. ولا يوقّع الشخص سطرين إلا في مكتب أقرّ دمج المهام، ويُكتب ذلك على التقييم.',
    'perm:office-data.export':
      'يطلب حاملُها نسخة كاملة من بيانات المكتب بالصيغة التي اختارها المكتب، وينزّلها ضمن مدّتها، ويغيّر الصيغة والمدّة. كل طلب وكل تنزيل يُسجَّل.',
    // MODULE 17 — register §٧٥.
    'perm:customer-statement.prepare':
      'يُعدّ حاملُها كشف حساب العميل لفترة يختارها، وينزّله بخطّ عادي أو كبير، ويرسل رابطه بالبريد الإلكتروني، ويسجّل تسليمه باليد، ويسجّل موافقة العميل على البريد أو سحبها. ولا يظهر في الكشف عمولة ولا أيّ عميل آخر.',
    'perm:customer-message.read':
      'يقرأ حاملُها قائمة ما أُرسل للعملاء: أيّ رسالة، ومتى، وبأيّ وسيلة، ومَن أرسلها، وما لم يصل. ولا تُظهر القائمة نصّ الرسالة.',
    'perm:customer-statement.schedule.manage':
      'يختار حاملُها أن يرسل المكتب كشوف الحساب تلقائياً، كل شهر أو كل ثلاثة أشهر. ولا تصل إلا إلى من وافق من العملاء على البريد الإلكتروني، ومن بريد المكتب نفسه.',
    // MODULE 18 — register §٧١.
    'perm:renewal.window.manage':
      'يحدّد حاملُها قبل كم يوماً من انتهاء الوثيقة يبدأ المكتب العمل على تجديدها، لفرع تأمين بعينه. والمدّة العامة للمكتب سطر في جدول المدد. ومواعيد القانون لا تتغيّر بذلك.',
    'perm:renewal.notice.record':
      'يسجّل حاملُها إشعار التجديد الوارد من شركة التأمين بيوم وصوله والشروط التي تعرضها، ويسجّل أن العميل أُبلِغ بتاريخ انتهاء وثيقته أو برغبة الشركة في التجديد، بأي وسيلة ومتى.',
    'perm:renewal.rate.read':
      'يقرأ حاملُها نسبة التجديد في السنة بحسب فرع التأمين وشركة التأمين والموظف، ويفتح التجديدات التي يعدّها كل رقم.',
    'perm:employee.hand-over':
      'يرى حاملُها كل ما هو مفتوح باسم موظف — عملاءه وطلباته ومطالباته وشكاواه — ويسلّمه كلَّه إلى زميل بسبب مكتوب، ويغلق حسابه في الخطوة نفسها إن شاء.',
    'perm:license.wind-down.read':
      'يرى حاملُها العقود التي يواصل المكتب خدمتها بعد وقف ترخيصه أو إلغائه، والأيامَ الباقية لكل عقد، ومن رُتِّب ليتابعه. ولا تسمح بتسجيل ترتيب.',
    'perm:license.wind-down.manage':
      'يسجّل حاملُها، لعقدٍ يُخدَم بعد وقف الترخيص أو إلغائه، من يتابعه: وسيط مرخَّص آخر أو شركة التأمين، مع موافقة العميل الخطية وتاريخ إبلاغ الشركة. وهي تنبّه وتسجّل ولا تمنع شيئاً.',
    'perm:claim.decision.record':
      'يسجّل حاملُها قرارَ شركة التأمين على المطالبة كما وصل: موافقة أو موافقة جزئية أو رفض، بتاريخه والمبلغِ الموافَق عليه وسببِ الشركة وورقتِها. والقرارُ المصحَّح يُسجَّل قراراً جديداً ويبقى الأول محفوظاً. ولا تسمح بتسجيل تبليغ العميل.',
    'perm:claim.customer.inform':
      'يسجّل حاملُها أنّ العميل بُلِّغ بقرار الشركة على مطالبته: من بلَّغه، ومتى، وبأيّ وسيلة، وما الذي قيل له. ولا تسمح بتسجيل قرار الشركة نفسه.',
    'perm:claim.reassign':
      'ينقل حاملُها المطالبةَ إلى موظف مسؤول آخر بسبب مكتوب، وينقل دفعةً واحدة كلَّ المطالبات المفتوحة لموظف يغادر. ولا تسمح بأيّ تعديل آخر على المطالبة.',
    'perm:claim.medical-document.read':
      'يفتح حاملُها الورقةَ الطبية المرفقة بالمطالبة. ومن لا يحملها يرى سطرَ الورقة ولا يُعرَض عليه ملفُّها. ولا تسمح بإرفاق ورقة.',
    'perm:claim.required-papers.manage':
      'يعدّل حاملُها قائمةَ المكتب للأوراق المطلوبة للمطالبة لكل نوع تأمين: يضيف ورقة، ويصفها بأنها طبية، ويرفعها من القائمة. ولا تسمح بإرفاق أوراق بمطالبة.',
    'perm:claim.adjuster.record':
      'يسجّل حاملُها مسوّيَ الخسائر على المطالبة: اسمَه وجهتَه ورقمَ ترخيصه وتاريخَ انتهائه. والترخيصُ المنتهي يُعلَن على الشاشة ولا يمنع التسجيل. ولا تسمح بأيّ تعديل آخر على المطالبة.',
    'perm:gate.request.read':
      'يقرأ حاملُها طلباتِ عروضِ الأسعار التي أرسلتها مكاتبُ الوساطة إلى شركته عبر البوابة، بحالتها وخاناتها وما جرى عليها، ويُنبَّه عند وصول طلب جديد. لا تسمح بتغيير حالة الطلب ولا بتسعيره.',
    'perm:gate.request.handle':
      'ينقل حاملُها الطلبَ الوارد بين حالاته (قيد المراجعة، قيد الاكتتاب)، ويطلب من المكتب معلوماتٍ ناقصة بتسمية الخانة أو المستند، ويكتب ملاحظاتٍ داخلية لا يراها المكتب، ويعتذر عن الطلب بسبب مكتوب. لا تسمح بإعداد سعر ولا باعتماده.',
    'perm:gate.quotation.prepare':
      'يُعِدّ حاملُها سعرَ العرض لطلب وارد: رقم العرض والقسط والرسوم والضرائب ومبالغ التأمين والأخطار والتوسعات والحدود والتحمّل والاستثناءات والشروط وتاريخ الصلاحية، ويرسله للاعتماد، ويمدّد صلاحية عرض أُرسل. لا يرى المكتب شيئاً منه قبل اعتماده. لا تسمح باعتماد السعر.',
    'perm:gate.quotation.approve':
      'يعتمد حاملُها السعرَ الذي أُعِدّ فيُرسَل العرض إلى المكتب، أو يعيده إلى معدّه بسبب مكتوب. إن اختارت الشركة شخصين فلا يعتمد السعرَ من أعدّه. لا تسمح بإعداد السعر.',
    'perm:gate.application.handle':
      'يفتح حاملُها طلبَ التأمين الذي أرسله المكتب بعد موافقة العميل، وفتحُه يسجّل تاريخ استلام الشركة له، ويسجّل ردَّ الشركة عليه بالقبول أو بالرفض المكتوب. لا تسمح بتسعير ولا بإصدار وثيقة.',
    'perm:gate.figures.read':
      'يقرأ حاملُها مؤشراتِ شركته في البوابة: مدة الرد على الطلبات، ونسبة الرد، ونسبة طلب المعلومات، ونسبة الاعتذار. تُحسَب من طلبات شركته وحدها. لا تسمح بفتح طلب.',
    'perm:gate.pricing-mode.declare':
      'يحدّد حاملُها لشركته هل يكون تسعيرُ العرض واعتمادُه بشخصين مختلفين أم بالشخص نفسه (القرار 221). يُسجَّل من حدّد ومتى. لا تسمح بتسعير ولا باعتماد.',
    'perm:gate.policy.issue':
      'يُصدر حاملُها الوثيقةَ على العرض الذي اختاره العميل: رقمها ومدتها وقسطها وضريبتها ورسومها وملفها، ويعيد إرسالها إن لم تصل، ويردّ على ما يطلبه المكتب بعدها من ملحق أو إلغاء. إن اختارت الشركة شخصين فلا يُصدر الوثيقةَ من حدّد سعرها. لا تسمح بإعداد سعر ولا باعتماده.',
    'perm:gate.medical-document.read':
      'يفتح حاملُها الورقةَ الطبية التي أرسلها مكتب الوساطة إلى شركته عبر البوابة، ويُسجَّل كل فتح. ومن لا يحملها يرى اسم الورقة ولا يُفتَح له ملفها. لا تسمح بقراءة الطلبات نفسها.',
    'perm:gate.renewal-notice.send':
      'يقرأ حاملُها الوثائقَ التي أصدرتها شركته مرتّبة حسب يوم انتهائها، ويُرسل عن كل واحدة هل ترغب الشركة في التجديد، بقسطها وضريبتها ورسومها وشروطها. يصل ذلك إلى المكتب إشعاراً من شركة التأمين ولا يغيّر شيئاً وحده. لا تسمح بإصدار وثيقة.',
    'perm:gate.receivable.record':
      'يسجّل حاملُها المبلغَ الذي وصل شركته من مكتب الوساطة عن وثيقة أصدرتها، بيومه ومرجعه، ويسحب ما سُجِّل خطأً بسبب مكتوب، ويرى ما بقي مفتوحاً على كل وثيقة. ويقرأ التحويلات التي أرسلتها المكاتب إلى شركته، فيؤكّد وصولها أو يكتب ما الفرق، ويصل جوابه إلى المكتب وحده. لا تسمح بإصدار وثيقة.',
    'perm:gate.company-profile.manage':
      'يعدّل حاملُها أيامَ راحة شركته الأسبوعية التي تُحسَب بها مواعيد ردّها، وعنوانَها وهاتفَها وبريدَها وموقعَها كما تقرؤها المكاتب التي تعمل معها. لا تسمح بتعديل اسم الشركة ولا ترخيصها ولا أنواع التأمين المرخَّصة لها.',
    'perm:insurer.company.link':
      'يُسجّل حاملُها أنّ المكتبَ يعمل مع شركةِ تأمينٍ مسجَّلةٍ في النظام. لا يُنشئ الشركةَ ولا يُعدّل بياناتها ولا رخصَها.',
    'perm:insurer.company.unlink':
      'يُنهي حاملُها علاقةَ العملِ المسجَّلةَ بين المكتب وشركةِ تأمين. لا يحذف الشركةَ، ولا يُلغي ما صدر أو سُجِّل قبل الإنهاء.',
    'perm:insurer.read':
      'يقرأ علاقة هذا المكتب بشركات التأمين: جهات الاتصال وشروط الائتمان والقوة المالية وأنواع التأمين التي تكتبها',
    'perm:insurer.update': 'يحدّث سجل المكتب لشركة تأمين وشروط التعامل معها',
    'perm:interaction.log':
      'يسجّل تواصلاً مع عميل: اجتماع، اتصال، بريد. ويلزم معها «عميل · عرض» وإلا فلن يجد الموظف العميل ليسجّل عليه',
    'perm:internal-audit.close': 'يُغلق ملاحظة تدقيق داخلي بعد معالجتها',
    'perm:internal-audit.record':
      'يسجّل ملاحظة تدقيق داخلي على المكتب. التسجيل فقط؛ وإغلاقها بعد معالجتها صلاحية أخرى',
    'perm:internal-controls.view':
      'يرى تقرير الاعتمادات الذاتية: هل اعتمد أحد إجراءً سجّله بنفسه. تقريرٌ يكشف مخالفات الموظفين لقواعد الرقابة — للرقابة والتدقيق',
    'perm:invoice.create':
      'يُصدر فاتورة قسط على عميل — أول قيد مالي في المعاملة',
    'perm:kb.publish': 'ينشر مقالاً في قاعدة المعرفة لموظفي المكتب',
    'perm:kpi-dashboard.view':
      'يرى رقماً واحداً عن كل مجال في المكتب: العملاء والفرص والقسط الصادر وما لم يُقبَض وعمولة هذا الشهر والطلبات والمخاطر والحوادث المفتوحة',
    'perm:kyc.approve':
      'يعتمد ملف اعرف-عميلك ويُنشّط العميل. ولا يجوز أن يكون هو من جمع الملف — النظام يمنع ذلك',
    'perm:kyc.capture':
      'يجمع بيانات اعرف-عميلك ومستنداتها. الجمع فقط؛ الاعتماد صلاحية أخرى ولشخص آخر',
    'perm:kyc.edd.trigger':
      'يفتح مسار التحقّق المعزَّز على نتيجة عالية الخطورة — الفحص الأعمق لعميل بدا مقلقاً',
    'perm:lead.all-owners.read':
      'يرى العملاء المحتملين الذين يملكهم موظفون آخرون — أي خطّ المبيعات للمكتب كله لا لموظف واحد. صلاحية إشرافية',
    'perm:lead.create':
      'يسجّل عميلاً محتملاً جديداً — أول مدخل في مسار المبيعات',
    'perm:lead.list.read': 'يرى قائمة العملاء المحتملين ويصنّفها',
    'perm:lead.transition':
      'ينقل العميل المحتمل من حالة إلى حالة في مسار المبيعات',
    'perm:legal-hold.manage':
      'يضع حفظاً قانونياً على سجلات فلا تُتلَف، ويراجعه. يتقدّم على كل قاعدة إتلاف',
    // OWNER DECISION 133 — hers, ratified 2026-11-13, replacing the agent-composed line.
    'perm:legal-value.declare':
      'يُدخل للمكتب رقماً أحالته التعليمات إلى قرار لم يصدر بعد، ومعه مرجعه وتاريخ العمل به.',
    // OWNER DECISION 133 — hers, ratified 2026-11-13, replacing the agent-composed line.
    'perm:legal-value.read':
      'يقرأ الأرقام القانونية التي يحسب بها النظام، ومع كل رقم مادته وتاريخ العمل به.',
    'perm:license.manage': 'يدير سجل رخصة الوسيط التنظيمية وتواريخها',
    // 🔴 OWNER DECISION 145 — HERS, AND IT NEVER SAT ON `AWAITING_OWNER_REVIEW`.
    //
    // Message 42's measurement found decision 128's new code had NO Arabic description and no
    // name, and the parity guard refuses a permission that exists in one language — so the code
    // could not ship at all. The usual repair is to COMPOSE a line, declare it awaiting her, and
    // report it; three of the ten lines composed that way were later REWRITTEN rather than
    // approved. Here she ruled first, so nothing was composed and nothing is owed.
    //
    // SLICED byte-for-byte from `docs/decision-145-...md` §٣ and never retyped;
    // `permission-descriptions.test.ts` re-slices it and compares, so one word changed here
    // fails by name.
    'perm:license-renewal.declare':
      'يُقرّ بأن ترخيص المكتب قيد التجديد، وأنه لم يصله من البنك المركزي رفض ولا إشعار نقص، فيُفتح إصدار الوثائق. وهي غير صلاحية الإصدار.',
    'perm:needs-assessment.approve':
      'يعتمد تقييم حاجات العميل قبل ربطه بفرصة أو طلب عرض أسعار. رقابة على جودة التقييم، وليست تعبئته',
    'perm:needs-assessment.create':
      'يعبّئ استبيان تقييم حاجات العميل — أساس كل ما يُبنى بعده',
    'perm:needs-assessment.read':
      'يقرأ تقييمات حاجات العملاء — ما سُئل عنه العميل وما أجاب، وهو الأساس الذي تُبنى عليه التوصية',
    'perm:needs-assessment.update':
      'يصحّح تقييم حاجات قبل تسليمه. وبعد التسليم لا يُعدَّل بهذه الصلاحية',
    'perm:opportunity.create':
      'يُنشئ فرصة من ملف عميل مكتمل — نقطة تحوّل العمل من دراسة إلى تنفيذ',
    'perm:opportunity.read':
      'يقرأ الفرص: العميل وملفه الذي بُنيت عليه، وحدّها المالي، وأين وصلت. الفرصة هي وحدة العمل التي يتعلّق بها طلب عرض الأسعار والعروض والتوصية',
    'perm:opportunity.set-target-threshold':
      'يضبط الحدّ المالي للفرصة الذي يُلزم فوقه اعتماد مسؤول أعلى على التوصية. من يملكها يقرّر متى تُراجَع التوصيات ومتى تمرّ — صلاحية إشرافية',
    'perm:payment-channel.create':
      'يضيف وسيلة دفع إلى القائمة المعتمَدة لعميل أو لشركة تأمين. من يملكها يحدّد إلى أين يذهب المال',
    'perm:payment-channel.deactivate':
      'يوقف وسيلة دفع معتمَدة فلا يُرسَل إليها مال بعد ذلك',
    'perm:payment-channel.read':
      'يرى وسائل الدفع المعتمَدة لعميل أو شركة، كما يحتاجها من يسجّل قبضاً أو توريداً',
    'perm:permission.read':
      'يرى قائمة الصلاحيات التي يمكن إسنادها إلى دور. يلزم من يبني الأدوار',
    'perm:pi-policy.manage':
      'يدير سجل وثيقة المسؤولية المهنية للمكتب نفسه — تأمين المكتب لا تأمين العملاء',
    'perm:planning-export.generate':
      'يُصدِّر بيانات المحفظة والسوق إلى ملف للتخطيط. أي أنه يُخرج البيانات من النظام — وما يخرج لا يحكمه النظام بعد ذلك، فتُمنح لأضيق عدد',
    'perm:policy.all-owners.read':
      'يقرأ أي وثيقة في المكتب ولو لم تكن لعميله. تلزم وظيفة فحص الوثائق لأنها رقابة على الدفتر كله',
    'perm:policy.check':
      'يفحص الوثيقة الصادرة بندًا بندًا مقابل التغطية المطلوبة. ولا يجوز أن يكون هو من نفّذ التغطية — وأي فرق يوقف التسليم ويُسجَّل تلقائياً كواقعة مسؤولية مهنية',
    'perm:policy.create':
      'يُنشئ وثيقة من فرصة مقبولة. الإنشاء فقط — وتسجيل ما أصدرته الشركة فعلاً وتسليمُه صلاحيتان أخريان',
    'perm:policy.deliver':
      'يسجّل تسليم الوثيقة: التاريخ والوسيلة والمستلم وإقراره بالاستلام',
    'perm:policy.discard':
      'يلغي وثيقة أُنشئت بالخطأ قبل إصدارها. نهائي وبسبب مكتوب، والسجل يبقى',
    'perm:policy.issue':
      'يسجّل ما أصدرته شركة التأمين فعلاً: الوثيقة والجدول والشهادات والفاتورة',
    'perm:policy.read':
      'يقرأ الوثائق وجداول تغطيتها ووثائق ملفها ونتيجة فحص الجودة',
    'perm:portfolio-analysis.view':
      'يرى أين يقع دفتر المكتب: الوثائق والقسط الصادر موزّعاً على أنواع التأمين والشركات وفئات العملاء وفروع المكتب. قسط لا عمولة',
    'perm:privacy-notice.publish':
      'ينشر إشعار خصوصية بنسخة مُرقَّمة بلغتين. نشرٌ للعموم بأثر قانوني',
    'perm:privacy-notice.read':
      'يقرأ إشعار الخصوصية المنطبق على نقطة تواصل. قراءة فقط؛ النشر صلاحية أخرى',
    'perm:provider.office.administrator.invite':
      'يُنشئ حاملُها أوّلَ حسابٍ داخل مكتبِ وساطةٍ سجّله المزوّد، ويمنحه دورَ إدارةِ ذلك المكتب. وهو الكتابةُ الوحيدةُ في هذا النظام التي تتجاوز حدودَ المستأجر. ويُرفَض بعد أن يصبح للمكتب أيُّ حساب، فمن حينها يُدير المكتبُ نفسَه. ويُنشَأ المديرُ المدعوُّ بلا كلمةِ مرورٍ صالحة، ويدخل بطلبِ إعادةِ تعيينِ كلمةِ المرور لعنوانه — فلا يختار النظامُ كلمةَ مرورٍ لأحدٍ ولا يُرسلها.',
    'perm:provider.insurance-company.administrator.invite':
      'يُنشئ حاملُها أوّلَ حسابٍ داخل شركةِ تأمينٍ سجّلها المزوّد، ويمنحه دورَ إدارةِ تلك الشركة. يتجاوز حدودَ المستأجر كما يفعل نظيرُه الخاصُّ بمكاتب الوساطة، ويُرفَض بعد أن يصبح للشركة أيُّ حساب. ومديرُ الشركة الذي يُنشئه يحمل ستَّ صلاحياتٍ لإدارةِ نفسه فقط ولا شيء غيرها، فالشركةُ تقرأ سجلَّها لدينا ولا تملك في هذا النظام قدرةً أخرى. ويُنشَأ المديرُ المدعوُّ بلا كلمةِ مرورٍ صالحة، ويدخل بطلبِ إعادةِ تعيينِ كلمةِ المرور.',
    'perm:provider.office-state.read':
      'يرى حاملُها حالةَ مكاتب الوساطة المسجَّلة وما سُجِّل عليها من حالات وتواريخها. ويرى معها أرقاماً مجمَّعةً عن كلِّ مكتب: عددَ المستخدمين والنشطِ منهم، وعددَ أنواع التأمين المرخَّصة التي لا يكتب فيها أعمالاً، وتاريخَ آخرِ استخدامٍ للنظام. لا يُغيّر حالةَ أيِّ مكتب، ولا يصل إلى عملاءِ المكتب ولا وثائقِه ولا أقساطِه ولا عمولاتِه ولا أيِّ بياناتٍ شخصية.',
    // OWNER DECISION 168 — written by the engineer; listed in the register and in
    // `AWAITING_OWNER_REVIEW`.
    'perm:provider.organization.deactivate':
      'يعطّل مكتب وساطة أو شركة تأمين على المنصّة، ويعيد تفعيلها. ⛔ لا حذف: السجل وتاريخه يبقيان، والسبب يُكتب ويُحفظ مع من نفّذ ومتى. ومن تُعطَّل جهته لا يستطيع الدخول، ومن كان داخلاً يخرج عند أول طلب',
    // OWNER DECISION 135 — written by the engineer; listed in the register and in
    // `AWAITING_OWNER_REVIEW`.
    /*
     * 🔴 OWNER DECISION 189 RULING 4's CODE — the engineer's line, registered.
     *
     * ⚠️ IT STATES THE CONSEQUENCE OF *NOT* GRANTING IT, which no other description in this
     * catalogue has to do: until an office grants this, no consent can be recorded at any
     * touchpoint. An administrator reading the matrix needs that sentence more than they need the
     * mechanism.
     */
    'perm:consent-text.publish':
      'يكتب نصّ الموافقة الخاص بمكتبه ويعدّله — غرضَ المعالجة، وفئات البيانات المشمولة، والجهات التي قد تُشارَك معها — وهو النصّ الذي يُعرَض على كل عميل قبل أن يوافق. لا نصّ جاهزاً في النظام: كل مكتب يكتب نصّه. والتعديل لا يَمحو: كل حفظ يَنشُر إصداراً جديداً، ولا يُعدَّل الإصدار السابق ولا يُحذَف، وكل موافقة تُسجَّل بعدها تشير إلى الإصدار الذي عُرض على ذلك العميل بالذات. وما دام مكتبك لم يَنشُر إصداراً أوّلَ، لا تُسجَّل أي موافقة في أي موضع. ولا يمنح هذا أخذَ الموافقة ولا سحبَها، فتلك صلاحية أخرى',
    'perm:calendar.working-week.declare':
      'يُعلن حاملُها أيامَ عطلةِ مكتبِه الأسبوعية، من تاريخٍ يختاره فما بعد — وهي الأيامُ التي تتخطّاها كلُّ مهلةٍ محسوبةٍ بأيام العمل. والإعلانُ لا يَمحو ما قبله: كلُّ إعلانٍ حلقةٌ جديدةٌ مؤرَّخةٌ في سلسلةٍ تحمل من أعلنه ومتى، وكلُّ مهلةٍ حُسِبت من قبلُ تبقى على الأسبوع الذي أنتجها، فيبقى تاريخُها قابلاً للتفسير أمام أيّ مفتّش. ولا تُعطي هذه الصلاحيةُ إدخالَ يومِ عطلةٍ رسميةٍ ولا تغييرَ طولِ أيّ مهلة، فتلك صلاحياتٌ أخرى',
    'perm:provider.legal-value.declare':
      'يُدخل حاملُها رقماً تنصّ عليه التعليمات نفسها، مرّةً واحدةً ولكلِّ المكاتب، ومعه مادتُه ورقمُ الصفحة المطبوعة التي قُرِئ منها وتاريخُ العمل به. ⛔ الإضافةُ لا تُعدِّل: الرقمُ النافذُ يُقفَل بتاريخ الجديد ويبقى، فتبقى كلُّ حركةٍ قديمةٍ تُحسَب بالرقم الذي كان نافذاً يومها. ⛔ والتصحيحُ لا يمحو: الرقمُ الخطأ يبقى في التاريخ موسوماً بأنّه صُحِّح، ومعه من صحّحه ومتى. ويصل أدمنَ كلِّ مكتبٍ إشعارٌ واحدٌ بكلِّ تغيير. ولا تُعطي هذه الصلاحيةُ إدخالَ رقمٍ أحالته التعليماتُ إلى قرارٍ لم يصدر — فذاك لكلِّ مكتبٍ بصلاحيتِه هو.',
    'perm:provider.office.register':
      'يُنشئ حاملُها سجلَّ مكتبِ وساطةٍ جديدٍ ببياناته ومستنداته. لا تُعطيه هذه الصلاحيةُ دخولاً إلى المكتب ولا إدارةَ مستخدميه.',
    'perm:provider.insurer.register':
      'تسمح لمزوّد النظام بتسجيل شركةِ تأمينٍ على المنصّة: الاسمُ القانونيُّ والشكلُ القانونيُّ والرقمُ الوطنيُّ للمنشأة ورقمُ الترخيص والجهةُ المرخِّصةُ وشهادةُ الترخيص وفروعُ التأمين المرخَّصُ بها وقنواتُ التعامل المنشورة. ولا تُنشئ هذه الصلاحيةُ علاقةَ مكتبٍ بالشركة ولا تمسّ ما يسجّله أيُّ مكتبٍ عنها — فتصنيفُ الملاءة ووكالتُه ومسؤولُ علاقات الوسطاء بياناتُ مكتبٍ لا بياناتُ شركة. وهي منفصلةٌ عن صلاحية تسجيل مكتبِ الوساطة لأنّ الاثنتين تُنشئان كياناً قانونياً مختلفاً بسندٍ مختلف، ومقصورةٌ على أدوار المزوّد وحده.',
    'perm:profitability-analysis.view':
      'يرى ما يربح المكتب فعلاً: إيراد العمولة مقابل تكلفة الخدمة وصافي الربحية لكل نوع تأمين وكل فئة عملاء. أكشف شاشة بعد تقرير المالية',
    'perm:program.assemble':
      'يبني ملف العميل: عدة أنواع تأمين مجموعة بناءً على نتائج تقييم الخطر. عمل فني لا بيعي',
    'perm:program.read': 'يقرأ البرامج التأمينية للعملاء',
    'perm:prospect.capture': 'يحوّل عميلاً محتملاً إلى عميل مرتقب بعد التأهيل',
    'perm:prospect.read': 'يقرأ ملفات العملاء المرتقبين',
    'perm:quotation.capture': 'يسجّل عرض سعر وصل من شركة تأمين',
    'perm:quotation.negotiate':
      'يسجّل جولة تفاوض كنسخة جديدة من العرض. والنسخة السابقة لا تُحذف ولا تُستبدل أبداً — تاريخ التفاوض كله محفوظ',
    'perm:quotation.read': 'يقرأ عروض شركات التأمين وتاريخ نسخها',
    'perm:receipt.record':
      'يسجّل قبض مبلغ من عميل — الخطوة التي تجعل المكتب ممسكاً بمال ليس له',
    'perm:recommendation.all-owners.read':
      'يقرأ أي توصية وسيط في المكتب ولو لم يكتبها. يلزم الالتزام: إفصاح تضارب المصالح لا يستطيع صاحبه أن يبتّ فيه بنفسه، فلا بدّ من طرف يصل إلى توصية غيره',
    'perm:recommendation.approve':
      'يعتمد توصية فوق الحدّ المالي قبل إرسالها للعميل. ولا يجوز أن يكون هو كاتبها',
    'perm:recommendation.discard':
      'يلغي توصية كُتبت بالخطأ قبل إرسالها للعميل. نهائي وبسبب مكتوب',
    'perm:recommendation.draft':
      'يكتب توصية الوسيط بمبرّراتها الموثَّقة على العوامل الستة: التغطية · السعر · القوة المالية · خدمة المطالبات · التحمّل · شروط الوثيقة. جوهر عمل الوسيط المهني',
    'perm:recommendation.read':
      'يقرأ التوصيات وحالة اعتمادها وحالة إفصاح تضارب المصالح فيها',
    'perm:recommendation.send':
      'يرسل التوصية المعتمَدة للعميل. آخر خطوة، ولا تمرّ قبل الاعتماد والإفصاح',
    'perm:reconciliation-exception.investigate':
      'يحقّق في فرق بين كشف البنك وسجلات النظام',
    'perm:reconciliation-exception.resolve':
      'يُغلق فرق مطابقة بعد معالجته. الإغلاق منفصل عن التحقيق عن قصد',
    'perm:refund.approve':
      'يعتمد استرداد مبلغ عند الحدّ المقرَّر أو فوقه. ولا يجوز أن يكون هو من رفعه',
    'perm:refund.disburse':
      'يصرف الاسترداد المعتمَد ويسجّل خروج المال من أموال العملاء. إخراج مال فعلي',
    'perm:refund.raise':
      'لا يفعل شيئاً اليوم — محجوزة لاسترداد مستقلّ غير ناتج عن تعديل وثيقة. والاسترداد الناتج عن تعديل يُرفع تحت «ينفّذ تعديل الوثيقة المؤكَّد»',
    'perm:remittance.record':
      'يسجّل توريد مبلغ إلى شركة تأمين — إخراج المال من حساب المكتب إلى صاحبه',
    'perm:renewal.manage':
      'يشغّل مسح التجديدات القادمة، ويحرّك حالة التجديد، ويضبط متى يُعاد طرح الوثيقة على السوق',
    'perm:renewal.read': 'يقرأ حالات التجديد ومهلها ومعدّل الخسارة عليها',
    'perm:retention-case.manage':
      'يدير حالة محافظة على عميل فُتحت لأن وثيقته قاربت الانتهاء أو خمد تعامله',
    // OWNER DECISION 167/9 — written by the engineer; see the note on `commission-rate.read`.
    'perm:retention-schedule.read':
      'يرى جدول مدد الاحتفاظ: كلُّ فئةِ سجلاتٍ ومدّتُها وسندُها القانوني، ومن أكّدها. ولا يحدّد مدّةً ولا يؤكّدها — فذانِك نصفا زوجِ فصلِ المهام ولهما صلاحيّتاهما',
    'perm:retention-schedule.update':
      'يحدّد حاملُها مدّةَ الاحتفاظ لفئةِ سجلاتٍ وسندَها القانوني. وهو النصفُ الأوّلُ من زوجِ فصلِ المهام: من يحدّد المدّة لا يستطيع تأكيدَها بوصفه المستشارَ القانوني، إلّا إذا أعلن المكتبُ دمجَ المهام فيُسجَّل الفعل. ومن يملكها يحدّد متى يصير إتلافُ بيانات الناس مشروعاً — لأضيق عدد.',
    'perm:retention.archive.retrieve':
      'قراءةُ سجلٍّ يقعُ في مرحلةِ الحجب — أي انتهت مدّةُ الاحتفاظِ المحدّدةُ لفئتِه، فيُحفَظُ وحدَه لاستيفاءِ حدٍّ قانونيٍّ أدنى، ويخرجُ من كلِّ تقريرٍ ومسحٍ جارٍ. والاستخراجُ مباحٌ على هذه الأسبابِ وحدَها: طلبٌ قضائي، أو تدقيقٌ رسميٌّ من البنكِ المركزيِّ الأردني، أو طلبٌ من وحدةِ مكافحةِ غسلِ الأموالِ وتمويلِ الإرهاب، أو سببٍ مشروعٍ لا يَنطبِقُ عليه أيٌّ من الأسبابِ السابقة — ويُكتَبُ السببُ نفسُه في الخانة. وكلُّ استخراجٍ يُدوَّنُ في سجلٍّ لا يُعدَّلُ ولا يُحذَفُ: السببُ، ومن طلبَ، ولأيِّ غرض. وحملُها لا يُبيحُ الاستخراجَ لأغراضِ المكتبِ نفسِه — فذلكَ هو المعالجةُ التي وُجِدَ الحجبُ لمنعِها.',
    'perm:retention.extend':
      'تمديدُ مدّةِ الاحتفاظِ بسجلّاتٍ بعينِها بعد انتهاءِ المدّةِ المحدّدةِ لفئتِها، على أحدِ ثلاثةِ أسبابٍ حصراً: نصٌّ تشريعيٌّ مُسمّى، أو حجزٌ قانونيٌّ أو نزاعٌ قائم، أو موافقةٌ صريحةٌ من العميل. والنصُّ الحرُّ يُرافقُ السببَ ولا يكونُ هو السبب. وكلُّ تمديدٍ يُدوَّنُ في السجلِّ: أيُّ سجلّات، وبأيِّ سبب، ومن مدَّدَها، ومتى، وإلى متى.',
    'perm:retention-schedule.confirm':
      'يؤكّد حاملُها مدّةَ الاحتفاظ بوصفه المستشارَ القانوني، فيُثبَّت التاريخُ ومعه الفاعل. وهو النصفُ الثاني من الزوج: يُرفَض على من حدّد المدّة نفسَه، إلّا إذا أعلن المكتبُ دمجَ المهام فيُسجَّل الإعلانُ على السجلّ.',
    'perm:retention.dispose.approve':
      'يعتمد دفعة إتلاف نهائياً. الطرف الثاني من رقابة مزدوجة، ولا يجوز أن يكون هو من رشّحها',
    'perm:retention.dispose.nominate':
      'يرشّح دفعة إتلاف. الطرف الأول؛ والاعتماد لشخص آخر',
    'perm:rfq.communication.log':
      'يسجّل سؤالاً وارداً من شركة تأمين أو رداً صادراً على طلب عرض أسعار. القراءة مشمولة بـ«طلبات عروض الأسعار · عرض»',
    'perm:rfq.create': 'يُنشئ طلب عرض أسعار ويختار الشركات المرشَّحة له',
    'perm:rfq.insurer.update': 'يحدّث حالة رد شركة تأمين على طلب عرض الأسعار',
    'perm:rfq.read': 'يقرأ طلبات عروض الأسعار وتقديمات الشركات عليها',
    'perm:risk-profile.create':
      'يعبّئ مسحاً تفصيلياً للخطر: الممتلكات المؤمَّنة وأوصافها وقيمها',
    'perm:risk-profile.read':
      'يقرأ مسوح الخطر: الأصول المؤمَّنة وأوصافها وقيمها — وعليها يُبنى ملف العميل. فمن يقرؤها يرى ما يملكه العميل',
    'perm:risk-profile.update':
      'يضيف الأصول المؤمَّنة على ملف الخطر ويصحّحها ويحذفها',
    'perm:risk-register.manage':
      'يدير سجل مخاطر المكتب: التشغيلية والسيبرانية والمالية والتنظيمية والسُّمعية',
    'perm:role.create': 'يُعرّف دوراً جديداً في كتالوج المكتب',
    'perm:role.deactivate':
      'يوقف دوراً عن الاستعمال، ويعيد الموقوف، ويحذف دوراً لم يُسند لأحد قط. والدور المستعمَل لا يُحذف — لأن «من كان يحمله ومتى» هو سجل التدقيق نفسه',
    'perm:role.read': 'يرى أدوار المكتب وما يمنحه كل دور',
    'perm:role.update':
      'يصحّح اسم الدور، ويغيّر ما يمنحه، ويضبط شروط المصادقة عليه. الحفظ يطلب تأكيد هوية إضافياً لأن تعديل دور يعدّل صلاحيات ناس',
    'perm:ropa.manage':
      'يدير سجل أنشطة المعالجة — ما يجمعه المكتب من بيانات ولماذا وإلى أين يذهب. مستند التزام إلزامي',
    'perm:sales-target.manage':
      'يضع أهداف المبيعات لكل موظف أو فريق ويعدّلها. من يملكها يحدّد ما يُحاسَب عليه الناس',
    'perm:sanctions.screen':
      'كلُّ سطحِ الفرزِ على قوائمِ الجزاءات: تشغيلُ الفرزِ ودفعتِه الدورية، والعملُ على طابورِ المطابقات — إسنادُها إلى موظّف، وبدءُ مراجعتِها، والبتُّ فيها، وإحالتُها إلى زميلٍ آخر، وتدوينُ الملاحظاتِ عليها — وصيانةُ قوائمِ الفرزِ نفسِها: تحديثُها من مصادرها، والاطّلاعُ على حالتِها وعلى إصداراتِها، والرجوعُ عن إصدارٍ منها، وهو قرارٌ يجعل الفرزَ يعمل على قائمةٍ أقدم. ومعها الاطّلاعُ على إعدادِ مزوّدِ الفرزِ وحالتِه. والإحالةُ هنا إلى موظّفٍ داخلَ المكتب، لا إبلاغاً للجهةِ المختصّة — ذاك رمزٌ آخر.',
    'perm:screening.run':
      'يشغّل فحص العقوبات ومكافحة غسل الأموال على عميل. وظيفة التزام خالصة',
    'perm:security-config.manage':
      'يعدّل إعدادات الأمان للمكتب: مدة الخمول قبل الخروج التلقائي، وقاعدة إيقاف الحساب بعد محاولات خاطئة. تعديلها يمسّ كل مستخدم في المكتب',
    'perm:security-config.read':
      'يقرأ إعدادات الأمان: مدة الخمول قبل الخروج التلقائي، وقاعدة إيقاف الحساب بعد محاولات خاطئة، ونحوها',
    'perm:service-request.manage':
      'ينفّذ طلب خدمة: شهادة، نسخة وثيقة، تعديل بيانات',
    'perm:sla-dashboard.view':
      'يرى تأخّر المكتب عن مواعيده — المهل المتجاوَزة ونسبتها وأقدم متأخّر، ويميّز المهلة النظامية من الداخلية. هذا دليل التزام عن المكتب نفسه، لا تقرير أداء موظفين',
    'perm:sla.holiday.create':
      'يضيف عطلة رسمية إلى التقويم الذي تُحسَب عليه كل المهل. إضافة عطلة تحرّك مواعيد قائمة — ليست إعداداً شكلياً',
    'perm:sla.policy.create': 'يُنشئ مهلة خدمة: مدتها وتقويمها ومراحل تصعيدها',
    'perm:sla.policy.deactivate': 'يوقف مهلة عن الانطباق ويعيد الموقوفة',
    'perm:sla.policy.read':
      'يرى المهل المضبوطة ومصدر كل واحدة — هل هي نظامية أم داخلية',
    'perm:sla.policy.regulatory':
      'يغيّر ادّعاء النظام بأن المهلة مطلوبة قانوناً ويكتب سندها التنظيمي. أي أن من يملكها يجعل النظام يقول للموظف «هذا موعد قانوني» — فتُمنح للالتزام وحماية البيانات وحدهما',
    'perm:sla.policy.update': 'يصحّح مدة مهلة أو تقويمها أو مراحل تصعيدها',
    'perm:sla.timer.pause':
      'يوقف عدّاد مهلة مؤقتاً ويعيده، بسبب مُسجَّل. الإيقاف يؤجّل موعداً قد يكون نظامياً، والسبب يُقرأ في التدقيق',
    'perm:training.record':
      'يسجّل دورة تدريبية لموظف: مهنية من ساعات السنة، أو لمكافحة غسل الأموال، أو للتوعية الأمنية، مع جهتها وتاريخها وساعاتها وشهادتها. دليل التزام يُطلب في التدقيق',
    'perm:ubo.record':
      'يسجّل المالكين المستفيدين الحقيقيين لعميل شركة — من يملك الشركة فعلاً خلف الأسماء المسجَّلة',
    'perm:up-sell.convert':
      'يحوّل توصية بيع إضافي رشّحها النظام أو يستبعدها، والاستبعاد قرار مسجَّل',
    'perm:up-sell.detect':
      'يشغّل فحصاً فورياً: هل تغطية العميل أقل من قيمة ما يملك',
    'perm:up-sell.read':
      'يرى التوصيات التي رشّحها النظام لأن تغطية العميل أقل من قيمة ما يملك',
    'perm:user.manage':
      'أوسع صلاحية في النظام. يُنشئ حسابات الدخول ويلغيها، ويسند الأدوار ويسحبها. ومن يملكها يقدر أن يبني دوراً ويعطي نفسه أي صلاحية فيه — تُمنح لأقل عدد ممكن. والنظام يرفض أن يبقى المكتب بلا أحد يملكها',
    /*
     * 🔴 WALK FINDING S7 — AND THIS LINE IS THE ENGINEER'S, DECLARED AS AWAITING HER.
     *
     * Decision 127 is «the permission names are HERS, byte for byte», and decision 180 ruling 1's
     * amendment is bounded to REFUSALS AND ERRORS — a permission description is neither. ⟶ So the
     * line is written, `OWNER_REVIEWED_COUNT` does NOT move, and `user.mfa.reset` is declared in
     * `permission-descriptions.test.ts`'s `AWAITING_OWNER_REVIEW` as a placeholder in her register.
     *
     * ⚠️ ITS WORDS ARE MODELLED ON `user.manage` ABOVE IT — «يُزيل» against its «يُنشئ … ويلغيها» —
     * and ⛔ «يُزيل» rather than «يحذف», because what goes is the PAIRING and not the account.
     *
     * ⛔ AND IT SAYS WHAT IT DOES **NOT** TOUCH, which matters more here than for any code on that
     * list except `consent-text.publish`: an administrator deciding whether to grant this needs to
     * know that it is not a way to take over an account.
     */
    'perm:user.mfa.reset':
      'يُزيل مُصادِق شخص آخر — إصلاحُ من فقد هاتفه أو بدّله. يطلب سبباً مكتوباً ويُسجِّله، ويُنهي كل جلسات ذلك الحساب فوراً، فهاتفٌ مسروق يتوقّف ساعةَ تُسجَّل الإزالة. ⛔ ولا يمسّ كلمة المرور ولا يقرأها، ولا يُعفي أحداً من الاقتران من جديد: أوّل دخول بعده يقف على خطوة الاقتران المعتادة، والدورُ الذي يلزمه التحقّق دائماً يبقى يلزمه',
    'perm:vendor.create': 'يسجّل مورّداً أو جهة خدمة خارجية',
    'perm:vendor.deactivate':
      'ينهي التعامل مع مورّد ويسحب وصوله — والسحب هو المهم لا إنهاء العلاقة',
    'perm:vendor.read':
      'يرى سجل المورّدين ومورّداً بعينه وجهوزيّته لمشاركة البيانات — أي هل يجوز قانوناً أن تُشارَك معه بيانات',
    'perm:vendor.update':
      'يصحّح سجل مورّد، ويضبط درجة خطره، ويسجّل مراجعته السنوية، ويرفع اتفاقية معالجة البيانات ويوقّعها',
    'perm:workflow-history.read':
      'يقرأ تاريخ انتقال حالات سجلّ معيّن — أين وقف ولماذا ومن نقله',
  },
  EN: {
    'perm:access-recertification.cycle.start':
      'Start an access-recertification cycle',
    'perm:access-recertification.review':
      "Review and decide an access-recertification item (never one's own)",
    'perm:access-recertification.review.routine':
      'Be assigned access-recertification items routinely, ahead of fallback reviewers — the assignment preference, not the right to decide (that is access-recertification.review)',
    'perm:aml.escalate':
      'Escalate a suspicious-activity alert to the competent authority',
    'perm:aml.alert.open':
      'Open and read AML/CFT transaction-monitoring alerts: log one, run the detection sweep, list and read alerts. Closing an alert is a separate code (aml.alert.close); escalating and reporting to the authority are aml.escalate',
    'perm:audit-log.read': 'Read the immutable audit log',
    'perm:bcp-dr.manage':
      'Manage Business Continuity / Disaster Recovery plans',
    'perm:branch.create': 'Create a branch in this office',
    'perm:branch.deactivate':
      'Retire a branch so it is no longer offered for new people (existing records keep it)',
    'perm:branch.read': "View the office's branches",
    'perm:branch.update': 'Rename a branch',
    'perm:cancellation.create':
      'Raise a cancellation request (short-period/pro-rata)',
    'perm:claim.all-owners.read':
      'See any Claim regardless of who owns its Customer — the Claims Officer works the whole claims book',
    'perm:claim.assess':
      "NO LONGER USED («قرارات ٩ تشرين الأول» رقم ٤٣) — the office no longer tracks a claim's survey or investigation: assessing a claim is the insurance company's work. The routes it gates answer a named refusal. Granting or withdrawing it changes nothing",
    'perm:claim.close':
      "Close a claim after the client's receipt of payment is confirmed",
    'perm:claim.delete':
      'NOT YET ENFORCED — no route deletes a claim, and there is no privileged-override path. To withdraw a claim raised in error use claim.discard, which keeps the record',
    'perm:claim.discard':
      'Mark a claim notified in error as discarded, before it is registered with the insurer — terminal, with a mandatory reason',
    'perm:claim.document': 'Attach mandatory claim documentation',
    'perm:claim.followup.manage': 'Manage claim follow-up alerts',
    'perm:claim.notify':
      'Record a claim notification (loss date/location/cause/estimate)',
    'perm:claim.read':
      'List/read claims, their status-history trail and the coverage schedule in force at the loss date',
    'perm:claim.register':
      'Register a claim with the insurer and assign the adjuster',
    'perm:claim.settle.approve':
      'NO LONGER USED («قرارات ٩ تشرين الأول» رقم ٤٣) — the office no longer records or approves a claim settlement. Settlements recorded before this change stay readable on the claim. Granting or withdrawing it changes nothing',
    'perm:claim.settle.second-approve':
      'NO LONGER USED («قرارات ٩ تشرين الأول» رقم ٤٣) — the office no longer gives a claim settlement a second approval. Settlements recorded before this change stay readable on the claim. Granting or withdrawing it changes nothing',
    'perm:claims-analytics.view': 'View Loss Ratio and claims analytics',
    'perm:client-accounting.read':
      'View the client accounts-receivable/ageing report',
    'perm:client-decision.capture':
      "Capture the client's single decision on a sent recommendation (Process 17) — routes the Opportunity to placement / close / renewed negotiation",
    'perm:client-decision.read':
      'List/read the client decision and its routing outcome',
    'perm:commission-override.approve':
      'Approve a manual commission override (separately logged from the raiser)',
    'perm:commission-override.raise':
      'Raise a manual commission override with a mandatory reason',
    'perm:commission-rate.manage':
      'Alter a commission rate agreement/table (Finance may never do this without approval)',
    'perm:commission-rate.read':
      'Read the governed commission-rate table: which rate applies to which insurer and insurance line, and from when. Opens no window and changes no rate — altering one is a separate permission',
    'perm:commission-reversal.create':
      'NOT YET ENFORCED — a commission reversal is recorded in the same transaction as its refund, under endorsement.apply. Granting or withdrawing this changes nothing today',
    'perm:commission.calculate':
      'Apply the governed commission rate from the agreement table',
    'perm:commission.reconcile':
      'Reconcile a commission ledger entry against the insurer statement and mark it paid',
    'perm:communication.send':
      'Send a logged customer communication (channel/consent-checked)',
    'perm:comparison.build':
      'Build/rebuild the quote comparison matrix from the current-version quotations',
    'perm:comparison.read': 'List/read the quote comparison matrix',
    'perm:complaint.close': 'Close a complaint (mandatory supervisor sign-off)',
    'perm:complaint.escalate':
      'Escalate a complaint to the Insurance Dispute Resolution Committee',
    'perm:complaint.log': 'Log a complaint',
    'perm:declared-act.article-15-d.declare':
      "Declare that a quote request is going to fewer than three insurance companies with none of art. 15/d's five exemptions applying — writing the reason, ticking the acknowledgement, and recording the act against the request. SEPARATE from the permission to send a quote request: whoever may act is not thereby able to admit a breach on the office's behalf",
    'perm:compliance-calendar.manage':
      'Manage the regulatory compliance calendar',
    'perm:conflict-of-interest.disclose':
      'Record the mandatory conflict-of-interest disclosure for a flagged recommendation before it can be sent (Process 16). The acknowledger must differ from the drafter (assertDifferentActors).',
    'perm:conflict-of-interest.register.read':
      'See what the people in this office have declared about their own conflicts of interest. This is not the flagged disclosure on a recommendation, which the system detects and a second person acknowledges: here the person records it about themselves, with nothing detecting and nothing prompting. Declaring one needs no permission at all, because the person declaring is the person it is about.',
    'perm:consent.manage': 'Capture/withdraw consent at a defined touchpoint',
    'perm:cross-border-transfer.approve':
      'Approve a cross-border personal-data transfer',
    'perm:cross-sell.convert':
      'Convert or dismiss a system-flagged cross-sell opportunity',
    'perm:cross-sell.detect':
      'Run an on-demand cross-sell gap scan for a customer',
    'perm:cross-sell.read': 'List/read cross-sell opportunities',
    'perm:customer-file.all-owners.read':
      "See any customer's COMMERCIAL file — risk profile, needs assessment, insurance program, opportunity, RFQ, quotation, comparison, client decision — regardless of owner",
    'perm:customer.360-view.read': 'Read the aggregated 360° customer view',
    'perm:customer.all-owners.read':
      'See any Customer file regardless of which Sales/Relationship Officer owns it (Compliance needs it for KYC; the External Auditor reads across the org by design)',
    'perm:mandate.read':
      "Its holder opens a customer's mandates: text, lines, dates, history and the signed paper, and the acts done without one. They also see the list of mandates waiting for the customer or ending soon",
    'perm:mandate.request':
      "Its holder sends the mandate request to the customer's e-mail, sends its link again or cancels it, uploads a mandate signed on paper, and writes the reason for work done without one. They never agree for the customer",
    'perm:mandate.withdraw':
      'Its holder records that the customer withdrew a mandate, with no condition and no fee. A withdrawal is not undone: a new mandate is asked for',
    'perm:mandate-text.publish':
      "Its holder writes your office's mandate text and its claims-collection text. Every save is a new version, and whoever agreed to an earlier one keeps the text they saw",
    'perm:privacy-notice.notify':
      "Its holder sees the customers not yet told of a changed privacy notice, and sends it to them from the office's mailbox. They do not write or publish the notice",
    'perm:customer-import.correct':
      'Its holder corrects a refused import row on screen or drops it; a corrected row becomes a customer. It is not enough by itself: the permission to add or to edit customers is needed beside it. They are notified while a refused row is waiting.',
    'perm:customer.disability.manage':
      "Its holder reads and records the customer's disability, and uploads and opens the medical report; every opening is written to the audit trail under their name. Whoever does not hold it never sees the field. It does not permit changing anything else on the customer's file.",
    'perm:customer.owner.transfer':
      'Change the responsible employee for a customer, lead or prospect, with a written reason that is recorded; everything under the customer moves with them',
    'perm:customer.bulk-import':
      'Load an office legacy customer file (Part III §7) — a bulk write path, distinct from creating one customer',
    'perm:customer.create': 'Create a Customer (individual/corporate)',
    'perm:customer.national-id.reveal':
      "Reveal a customer's unmasked national ID with a written justification (Part 10.2 Highly Confidential; the contact fields on the same endpoint stay under customer.360-view.read)",
    'perm:customer.read':
      "List customers and read a customer's basic identity — the path for finding a customer. Does NOT cover the aggregated 360° view, the UBO register, the document list or revealing a masked field, all of which stay under customer.360-view.read",
    'perm:customer.update':
      "Correct a customer's details. Contact details — phone, email and registered address — unconditionally; date of birth and nationality through their own form, which demands a written reason and re-screens the file against the sanctions lists. Does NOT cover name or identity numbers: changing one of those is a screening event under the AMLU rules, not an edit, and no path exists for them",
    'perm:dashboard.claims.view': 'View the Claims dashboard',
    'perm:dashboard.compliance.view': 'View the Compliance dashboard',
    'perm:dashboard.executive.view': 'View the executive management dashboard',
    'perm:dashboard.financial.view': 'View the Financial dashboard',
    'perm:dashboard.policy.view': 'View the Policy dashboard',
    'perm:dashboard.sales.view': 'View the Sales KPI dashboard',
    'perm:data-sharing.approve': 'Approve a third-party data-sharing request',
    'perm:data-sharing.request':
      'Request a one-off data share with a third party',
    'perm:department.create': 'Create a department in this office',
    'perm:department.deactivate':
      'Retire a department so it is no longer offered for new people (existing records keep it)',
    'perm:department.read': "View the office's departments",
    'perm:department.update': 'Rename a department',
    'perm:deprovisioning.execute':
      'Execute the access de-provisioning checklist on an employment-status change',
    'perm:diagnostics.view':
      "See raw technical detail when something fails — the server's own error text, meant for whoever maintains the system rather than for the person doing the work. Nothing is hidden from the audit trail by withholding this; it only decides whether a screen shows the underlying message or a plain sentence",
    'perm:document-history.read': 'Read document version/workflow history',
    'perm:document.create': 'Upload a document and add a new version of one',
    'perm:document.delete-override':
      'Logged privileged override to delete a document (deletion is disabled by default)',
    'perm:document.read':
      'View the document register, a document, and the classification summary',
    'perm:dpa.approve':
      'Give High-tier DPO approval on a Data Processing Agreement',
    'perm:dpia.review':
      'Review a DPIA screening result / escalate to a Full DPIA',
    'perm:dpo-workspace.view':
      'View the DPO Workspace aggregate screen (consent, DSR, incident, DPIA, Legal Hold, cross-border transfer registers)',
    'perm:dsr.close':
      'Close a Data Subject Request (never closeable while a retention flag is open)',
    'perm:dsr.handle': 'Work a DSR as its assigned DPO handler',
    'perm:dsr.log':
      'Log a Data Subject Request the same business day it is received',
    'perm:duty-segregation.mode.declare':
      'Declare whether this office separates the two halves of a maker/checker pair, with a recorded reason',
    'perm:email.integration.manage':
      "Connect, test or disconnect this office's own outbound mailbox (Part I §6). Holds the OAuth consent that lets the platform send as a real company address, so it is administrator-only.",
    'perm:email.integration.read':
      'See which mailbox this office sends from and whether it is working (Part I §6). Never exposes the stored credential.',
    'perm:employee-performance.view': 'View employee performance KPIs',
    'perm:employee.create': 'Create an employee (HR) record',
    'perm:employee.national-id.reveal':
      "Reveal an employee's unmasked national ID with a written justification (Part 10.2 Highly Confidential; every reveal is an audited sensitive read)",
    'perm:employee.read':
      'View employee records and their licensing/training history',
    'perm:employee.update': 'Correct an existing employee record',
    'perm:encryption-key.read':
      'View encryption key metadata (key id, purpose, active/retired status) — never key material (Part 10.2 key-custodian access)',
    'perm:endorsement.all-owners.read':
      'See any Endorsement regardless of owner (Finance handles the premium adjustment an endorsement produces)',
    'perm:endorsement.apply':
      'Advance a confirmed endorsement through the financial-adjustment / apply steps and version the policy schedule',
    'perm:endorsement.create': 'Request a positive/negative endorsement',
    'perm:endorsement.discard':
      'Mark an endorsement raised in error as discarded, before it is applied — terminal, with a mandatory reason',
    'perm:endorsement.read':
      'List/read endorsements, their premium adjustment, the tied commission reversal, the refund approval state and the versioned coverage schedule',
    'perm:feedback.log': 'Log customer feedback',
    'perm:financial-report.view': 'View financial reporting/dashboards',
    'perm:incident.classification.co-sign':
      'Co-sign a Material incident classification as Senior Management — the independent second actor, never the one who classified it',
    'perm:incident.classify':
      'Classify an incident as Material or Non-Material (the DPO half of the pair; the co-sign is a separate permission)',
    'perm:incident.contain': 'Execute incident containment actions',
    'perm:incident.notify-regulator':
      'Send a multi-regulator incident notification (CBJ / NCSC / PDPC)',
    'perm:incident.report': 'Report a security/privacy incident',
    'perm:incident.senior-management.notify':
      'Record that Senior Management was notified of a Material incident (a manual stamp, not part of the classify/co-sign pair)',
    'perm:information-asset.manage':
      'Manage the ISO 27001 information asset inventory',
    'perm:insurance-line.create':
      "Add a line of business to this office's vocabulary",
    'perm:insurance-line.update':
      'Correct a line of business this office added',
    'perm:insurer-accounting.read':
      'View insurer accounts-payable/remittance obligations',
    'perm:insurer-performance.view': 'View insurer performance scores',
    'perm:insurer.create':
      'Register an insurer for this office, whether it is in the global catalogue or in none',
    'perm:insurer.deactivate':
      'Stop and resume dealing with an insurer, and read the live impact of doing so',
    'perm:insurer.directory.read':
      "Search the cross-office insurer directory — companies any office has registered, with their public contact details and the lines they offer. Never shows which offices deal with a company, or any office's commercial terms.",
    'perm:insurer.form.map':
      "Map an insurer's official submission form for one product line (Part I §5). Platform-wide in effect: the mapping becomes the form every other office submits against, which is why it is not granted to the roles that merely consume it.",
    'perm:insurer.master.read':
      'Read the GLOBAL insurer master registry and the form mappings shared across every Organization (Part I §5). Carries no per-office commercial terms — those are on the tenant-scoped Insurer row.',
    'perm:insurer.office-form.map':
      "Map THIS OFFICE's own copy of an insurer's submission form, for a company it deals with directly (Q9). Office-scoped in effect: the mapping is readable only by this office, takes precedence over the shared mapping for this office's own submissions, and never alters the shared one. Unlike insurer.form.map it may point at a line this office added itself.",
    'perm:insurer-agreement.read':
      "The holder reads the office's agreement with an insurance company: its reference and two dates, its durations and its change history. It does not show a commission rate; that is for whoever holds the permission to read rates. It does not allow changing any term.",
    'perm:insurer-agreement.manage':
      "The holder records the office's agreement with an insurance company and changes its durations. Every change is added as a dated row and never erases the one before it. No term is mandatory, and no deadline or amount is computed from them. It does not allow setting commission rates.",
    'perm:data-transfer.read':
      'The holder reads the register of data transfers: every time a request for quotes was sent to an insurance company, for which customer, for what purpose, which categories of data, who sent it and when, and the consent the send relied on. A row is written only by the send itself; this permission allows no sending, changing or deleting.',
    'perm:insurance-application.read':
      "The holder reads the insurance applications made to companies after a customer accepts a quotation: the date the company received each, the last day for a written refusal, the company's answer, whether the application is deemed accepted, and the letters issued. It does not allow recording an application, an answer or a letter.",
    'perm:insurance-application.manage':
      'The holder records the insurance application to the company whose quotation the customer accepted, with the date the company received it, records its answer, and issues the acceptance letter to it and the apology letters to the others. It issues no policy, and an application deemed accepted issues nothing by itself.',
    'perm:cover-note.read':
      'The holder reads cover notes: the temporary cover a company issues before the policy, with its number, the hour it starts and ends, the quotation it belongs to and its stamped file. It does not allow recording a cover note.',
    'perm:cover-note.manage':
      'The holder records a cover note the company issued for the quotation the customer accepted: uploads its stamped file and enters the hour it starts and ends. A recorded cover note is not edited or deleted.',
    'perm:broker-move.read':
      "The holder sees the records of customers who arrived from another broker or left for one: the customer's signed authorization, the policies he holds through another broker, the paper of leaving and the sole-broker appointment letters, and opens their files. It does not permit recording any of them.",
    'perm:broker-move.manage':
      "The holder records that a customer arrived from another broker with the authorization the customer signed, records a policy he holds through another broker, records that a customer left, and uploads a sole-broker appointment letter. A letter from the office itself is never accepted in place of the customer's authorization.",
    'perm:co-brokerage.read':
      'The holder sees the co-brokerage agreements with another licensed broker: the four conditions, the evidence of each or the written reason it is missing, and the recorded split. It does not permit recording or changing an agreement.',
    'perm:co-brokerage.manage':
      "The holder records a co-brokerage agreement with another licensed broker and completes its four conditions: the other broker's licence, the customer's written consent, the insurance company's consent and the signed agreement. The split is stored as written and nothing is computed from it.",
    // MODULE 15 (2026-12-28) — eight codes; the Arabic is the engineer's, register §٦٥.
    'perm:aml.alert.close':
      'Close a transaction-monitoring alert — a disposal decision about a finding, split from opening and reading alerts so an office can give the two to different people.',
    'perm:watchlist.national.import':
      'Import the Jordanian national sanctions list by hand from a dated file: upload it with its issue date, read the preview, and publish it. There is no official automatic feed for this list.',
    'perm:screening.list-age.manage':
      'Set how old a sanctions list may be before a screening result says it was older than the office allows: days for the lists that update themselves, months for the national list.',
    'perm:customer.pep.declare':
      'Record what the customer answered when asked whether he, a first-degree relative or a close associate holds or held a prominent public position. The system performs no check; a yes makes the file enhanced due diligence.',
    'perm:risk-rating.review':
      "Review a customer's money-laundering risk rating: record the level, why, and when the next review is due — two years at most. Every review is kept; none is overwritten.",
    'perm:aml.program.read':
      "See the notification officer and his deputy with their dates and the Central Bank's non-objection, and the yearly money-laundering risk assessments.",
    'perm:aml.program.manage':
      "Record the notification officer and his deputy — names, dates, the Central Bank's non-objection and the notices sent when either changes — and the yearly money-laundering risk assessment with its file, approval and submission date.",
    'perm:suspicion.manage':
      'Read the suspicion reports employees send to the notification officer, decide each — notify the Unit or file it with a justified reason — and record when and how the Unit was notified. Nothing of these reports is shown anywhere else. Meant for the notification officer and his deputy.',
    'perm:invoice.cancel':
      'Cancel an invoice nothing has been collected on, with a written reason. The invoice and its number stay in the register, and a new invoice can then be raised for the same policy.',
    'perm:trust-account.read':
      "See the account of customers' money: the bank account, the account of every customer and insurer inside it, the numbered papers and the bank's statements.",
    'perm:trust-account.manage':
      "Record the office's trust account, close it, upload the bank's statement, match its lines with the papers, and record money that left it for another purpose or back to an insurer.",
    'perm:money-settings.manage':
      'Switch off the means of payment the office does not use, and say which insurance lines belong to each kind of premium a broker does not receive.',
    'perm:cheque.record':
      'Record a cheque received or written, and every step of it: deposited, collected, returned, handed over, cashed.',
    'perm:claim-money.record':
      'Record which way the money of a claim went: from the insurer to the customer directly, or through the office, with the day it was received and the day it was handed over.',
    'perm:office-form.manage':
      'Upload, review, switch on and switch off the office\'s own forms, say where each is used, and set the confidentiality grade of each of their fields. It does not permit reading what was filled in them.',
    'perm:office-application.read':
      'Open the list of insurance applications and read one: its form, its state, who filled what and with whom it was shared. The fields of the top grade stay covered.',
    'perm:office-application.fill':
      'Start an insurance application, fill it, finish it, print it, attach its papers and its signed copy, and cancel it with a reason.',
    'perm:field-grade.read':
      'Open the table of every field of the system and of the office\'s forms with its confidentiality grade, and download it as Excel. It shows the fields and not what is written in them.',
    'perm:privacy-round.record':
      'Record the periodic rounds of the office\'s privacy standards — the monthly cabinet inspection and the yearly reviews — and check the samples the system picks.',
    'perm:access.temporary.grant':
      'Give an employee one permission until a day, ninety days at most, with a reason. It ends by itself on that day, and may be ended before it.',
    'perm:access.request':
      'Ask for roles or a temporary permission for an employee of one\'s own department. Another person grants or refuses it.',
    'perm:privacy-report.issue':
      'Issue the office\'s privacy status report, which is due twice a year, from the indicators of its procedures, and read the earlier ones.',
    'perm:office-standard.manage':
      'Publish a standard or a procedure of the office in its own name, with its own date and the people who approved it, and see who acknowledged reading it.',
    'perm:office-standard.read':
      'Read and print the office\'s standards and procedures, and acknowledge having read one.',
    'perm:needs-questionnaire.manage':
      "Write the office's own questions in the needs assessment: add them, order them, reword any question and stop the office's own. It removes none of the system's questions and changes no earlier assessment.",
    'perm:carried-premium.pay.request':
      'Ask for the office to pay the insurer, from its own money and never the trust account, a premium it carried for a customer, and record the payment with its day and reference after a second person approves. The customer still owes the premium.',
    'perm:carried-premium.pay.approve':
      "Approve or refuse a request to pay the insurer a premium the office carried, from the office's own money. The payment is recorded only after the approval.",
    'perm:partner-share.read':
      'See what the office owes each broker it shares a commission with: his share of every commission received, what was paid to him and what is left, and download his statement.',
    'perm:partner-share.pay':
      'Record a payment to a partner broker of his share of the commission, or what he gave back of it, on a numbered voucher, with the invoice he issued for it.',
    'perm:voucher.cancel.request':
      'Ask for a receipt or payment voucher to be cancelled, with a written reason. Another person answers, and the voucher keeps its number.',
    'perm:voucher.cancel.approve':
      'Approve or refuse cancelling a voucher. An approval writes the opposite movement, and what the voucher had settled is owed again.',
    'perm:ledger.read':
      'See the double-entry ledger: its entries, the chart of accounts, what waits for an account, the trial balance, the income statement, the balance sheet and the statement of each insurer, and download them.',
    'perm:ledger.accounts.manage':
      'Write the office chart of accounts or bring it from Excel, name the two accounts of each kind of movement, and declare a financial year with the basis of its commission income.',
    'perm:ledger.entry.prepare':
      'Ask for a manual entry, such as rent or salaries, for the balances the office begins with from an Excel file, or for an entry to be reversed, with the reason. Nothing is posted until another person approves.',
    'perm:ledger.entry.approve':
      'Approve or refuse a manual entry, the balances the office begins with or the reversal of an entry, with a reason for a refusal.',
    'perm:ledger.period.close':
      'Close a month once it has ended, ask with a reason for the last closed month to be reopened, close a financial year and move its result to equity, and record the capital required of the office.',
    'perm:ledger.period.reopen':
      'Agree or refuse to reopen the last closed month when another person asks for it with a written reason. If it was the last month of a financial year, the year reopens with it.',
    'perm:uncollected-debt.close.request':
      'Ask for a debt nobody will collect to be closed, with a written reason. Another person answers.',
    'perm:uncollected-debt.close.approve':
      'Approve or refuse closing a debt nobody will collect. A closed debt is never counted as collected.',
    'perm:declared-act.barred-premium.declare':
      "Receive the premium of a kind a broker does not receive, after reading the article's text, writing a reason and acknowledging it. Every such act is kept on the register of declared acts.",
    'perm:declared-act.unpaid-premium.declare':
      "Record that the office carried an unpaid premium, after reading the article's text, writing a reason and acknowledging it. Every such act is kept on the register of declared acts.",
    'perm:customer-fee.record':
      "Record a fee taken from the customer for insurance the insurer also pays commission on, after reading the article's text, writing a reason and acknowledging it. Every such act is kept on the register of declared acts.",
    'perm:opening-balance.record':
      'Enter the debts customers already owed the office before it began working on the system, with their past due date and a written reason. They are shown apart from new business in every report.',
    'perm:complaint.mechanism.manage':
      "Write the office's own complaints contact — the name, phone, e-mail and address a customer is given on the complaint acknowledgement and on the printed page that explains how to complain.",
    'perm:training.read':
      "See the training register: every employee's courses with their hours, and how many hours each still owes for the calendar year. It does not permit recording a course.",
    'perm:regulator-submission.read':
      'See what the office gave the Central Bank for each year — final accounts, the yearly statement, the professional indemnity policy, association membership and fees — with what was sent and when, and the licensed lines that have had no business.',
    'perm:regulator-submission.manage':
      "Record what was sent to the Central Bank for a year, with the file and the date, and set the last day of the office's financial year. Nothing is sent from the system.",
    'perm:brokerage-statement.read':
      'See the yearly statement of brokerage business — contracts, premiums and commission by insurer, by line and by type — open the records behind each figure, and download it as Excel or PDF.',
    'perm:brokerage-statement.manage':
      "Write the office's reasons when it dealt with fewer than three insurers in a year or its business was concentrated, and set the office's own percentage above which a single insurer's share counts as concentration.",
    'perm:insurer-violation.read':
      "See the register of insurers' violations: what happened, when the office came to know, and when the Central Bank was told.",
    'perm:insurer-violation.manage':
      "Record an insurer's violation — including a renewal notice that came late — with the day the office came to know, and later the day the Central Bank was told and the paper. Nothing is sent from the system.",
    'perm:regulator-correspondence.record':
      'File a letter received from or sent to the Central Bank: its date, reference, subject and paper. The holder is told only that it was filed; reading the register is a separate code.',
    'perm:regulator-correspondence.read':
      'Read the register of correspondence with the Central Bank and open each letter. Every reading is recorded in the audit trail.',
    'perm:audit.daily-report.read':
      'See, for a day that has ended, what each employee did, grouped by record: the kind of act, the record and the time. It does not show the values that changed.',
    'perm:job-title.manage':
      "Write the office's own list of job titles: add one, reword it, stop using it and bring it back. It does not change anyone's regulated capacity.",
    'perm:employee.fitness.read':
      "See, on an employee's file, the qualifications, experience, exam and yearly declaration recorded, the steps of the article that apply and what the file still lacks, and open the papers. It does not permit recording anything.",
    'perm:employee.fitness.manage':
      "Record an employee's regulated capacity, residence and full-time work, qualifications, experience, exam and yearly declaration with their papers, and withdraw a mistaken entry with a written reason. The system gives no verdict of fitness; the Central Bank approves.",
    'perm:office-vacancy.read':
      "See the office's vacant posts with their time limits and who covers each, and how many approved employees the office has against what is asked. It does not permit recording a vacancy.",
    'perm:office-vacancy.manage':
      'Record a vacant post: which, since when, why and who covers it, and then the notice to the Central Bank, the extension and the filling, each with its paper.',
    'perm:declared-act.staff-vacancy.declare':
      "Go on with an act of the office while the manager's or a practitioner's post is vacant with no matching substitute, after reading the article's text, writing a reason and acknowledging. It is kept in the declared-acts register.",
    'perm:declared-act.two-types.declare':
      "Add to an employee's approval a line of the other insurance type, so that one person works in both life and general insurance, after reading the article's text, writing a reason and acknowledging. It is kept in the declared-acts register.",
    'perm:dpo-officer.read':
      "See the office's data-protection officer, inside or outside: contacts, contract, the notice to the Unit, the conditions with the evidence for each, and which papers are missing.",
    'perm:dpo-officer.manage':
      'Record the data-protection officer, inside or outside, with the contract, the notice to the Unit and the conditions, and end the record. An outside officer is a name and papers, not an account.',
    'perm:backup-deletion.request':
      'Ask for a backup to be deleted: which one, its date and the reason. Nothing is deleted before the office manager approves.',
    'perm:backup-deletion.approve':
      'Read the requests to delete a backup and approve or refuse each with a written reason. The deletion itself is done where the system is hosted.',
    'perm:dpia-assessment.read':
      'Open the data-protection impact assessments on the official form, with their risks, measures and signatures, and print them. It does not allow filling anything in.',
    'perm:dpia-assessment.manage':
      'Create a data-protection impact assessment, fill in the official form with its risks and measures, and close it for signature, after which its text no longer changes.',
    'perm:dpia-assessment.sign':
      "Sign one row of the assessment's sign-off table with one's name, job and date. A person signs two rows only in an office that declared combined duties, and the assessment says so.",
    'perm:office-data.export':
      "Ask for a full copy of the office's own data in the format the office chose, download it while it is available, and change the format and the period. Every request and every download is recorded.",
    'perm:customer-statement.prepare':
      "Prepare a customer's statement of account for a period, download it in normal or large type, send its link by e-mail, record that it was handed over, and record his consent to e-mail or that he took it back. The statement shows no commission and no other customer.",
    'perm:customer-message.read':
      'Read the list of what customers were sent: which message, when, by which channel, by whom, and what failed. The list does not show what a message said.',
    'perm:customer-statement.schedule.manage':
      "Choose whether the office sends statements of account by itself, every month or every quarter. They go only to customers who agreed to receive e-mail, and only from the office's own mailbox.",
    'perm:renewal.window.manage':
      "Set how many days before a policy ends the office starts working on its renewal, for one insurance line. The office-wide figure is a row of the durations table. The law's own dates are not changed by it.",
    'perm:renewal.notice.record':
      "Record the insurer's renewal notice with the day it arrived and the terms it offers, and record that the customer was told the end date of his policy or the insurer's wish to renew, by which channel and when.",
    'perm:renewal.rate.read':
      'Read the renewal rate of a year by insurance line, by insurer and by employee, and open the renewals each figure counts.',
    'perm:employee.hand-over':
      "See everything open in an employee's name — customers, requests, claims and complaints — and hand all of it to a colleague with a written reason, closing the account in the same step if wanted.",
    'perm:license.wind-down.read':
      'The holder sees the contracts the office goes on serving after its licence was suspended or cancelled, the days left for each, and who was arranged to follow it. It does not permit recording an arrangement.',
    'perm:license.wind-down.manage':
      "The holder records, for a contract served after the licence was suspended or cancelled, who follows it: another licensed broker or the insurance company, with the customer's written consent and the date the company was told. It warns and records and blocks nothing.",
    'perm:claim.decision.record':
      "The holder records the insurance company's decision on a claim as it arrived: approved, partly approved or refused, with its date, the amount approved, the company's reason and its paper. A corrected decision is a new one and the first stays. It does not permit recording that the customer was told.",
    'perm:claim.customer.inform':
      "The holder records that the customer was told of the company's decision on a claim: who told the customer, when, by which channel and what was said. It does not permit recording the company's decision itself.",
    'perm:claim.reassign':
      'The holder passes a claim to another responsible employee with a written reason, and passes on, in one act, all the open claims of an employee who is leaving. It does not permit any other change to a claim.',
    'perm:claim.medical-document.read':
      "The holder opens a medical paper attached to a claim. Whoever does not hold it sees the paper's row and is not offered its file. It does not permit attaching a paper.",
    'perm:claim.required-papers.manage':
      "The holder edits the office's list of papers required for a claim, per line of insurance: adds a paper, marks it medical, or takes it off the list. It does not permit attaching papers to a claim.",
    'perm:claim.adjuster.record':
      'The holder records the loss adjuster on a claim: name, firm, licence number and licence expiry. An expired licence is declared on the screen and never blocks the record. It does not permit any other change to a claim.',
    'perm:gate.request.read':
      'The holder reads the requests for quotes brokerage offices sent to their company through the portal, with their state, boxes and history, and is notified when a new one arrives. It does not permit moving a request or pricing it.',
    'perm:gate.request.handle':
      'The holder moves an incoming request between its states (under review, underwriting), asks the office for missing information by naming the box or document, writes internal notes the office never sees, and declines a request with a written reason. It does not permit preparing or approving a price.',
    'perm:gate.quotation.prepare':
      'The holder prepares the price for an incoming request: quotation number, premium, fees, taxes, sums insured, perils, extensions, limits, deductible, exclusions, conditions and validity date, submits it for approval, and extends the validity of a sent quotation. The office sees none of it before approval. It does not permit approving the price.',
    'perm:gate.quotation.approve':
      'The holder approves a prepared price, which sends the quotation to the office, or returns it to its preparer with a written reason. If the company chose two persons, the one who prepared a price cannot approve it. It does not permit preparing a price.',
    'perm:gate.application.handle':
      "The holder opens the insurance application the office sent after the customer agreed, which records the date the company received it, and records the company's answer: acceptance or a written refusal. It does not permit pricing or issuing a policy.",
    'perm:gate.figures.read':
      "The holder reads their company's portal figures: response time, response rate, information-request rate and decline rate, each counted from their own company's requests alone. It does not permit opening a request.",
    'perm:gate.pricing-mode.declare':
      'The holder sets, for their company, whether a quotation is priced and approved by two different persons or by the same person (decision 221). Who set it and when is recorded. It does not permit pricing or approving.',
    'perm:gate.policy.issue':
      'The holder issues the policy on the quotation the customer chose: its number, period, premium, tax, fees and file; sends it again if it did not arrive; and answers what the office asks for after it, an endorsement or a cancellation. If the company chose two persons, whoever set the price does not issue. It does not permit preparing or approving a price.',
    'perm:gate.medical-document.read':
      "The holder opens a medical paper a brokerage office sent to their company through the portal, and each opening is recorded. Without it the paper's name is shown and its file does not open. It does not permit reading the requests themselves.",
    'perm:gate.renewal-notice.send':
      "The holder reads the policies their company issued by the day they end, and sends for each whether the company wishes to renew, with its premium, tax, fees and terms. The office receives it as the insurer's notice; by itself it changes nothing. It does not permit issuing a policy.",
    'perm:gate.receivable.record':
      'The holder records an amount their company received from a brokerage office for a policy it issued, with its day and reference, withdraws one recorded by mistake with a written reason, and sees what is still open on each policy. They read the transfers the offices made to their company and confirm each or write what differs; only that answer reaches the office. It does not permit issuing a policy.',
    'perm:gate.company-profile.manage':
      "The holder edits their company's weekly rest days, by which its answer times are counted, and the address, phone, e-mail and website the offices working with it read. It does not permit changing the company's name, its licence or its licensed lines.",
    'perm:insurer.read':
      "Read this office's own insurer relationships — contacts, credit terms, financial strength and the lines they offer",
    'perm:insurer.update':
      "Maintain this office's own record of an insurer and its relationship terms",
    'perm:interaction.log':
      'Log a customer interaction (meeting/call/email/...)',
    'perm:insurer.company.link':
      "Links this office's insurer record to an insurance company registered on the platform. It changes which source answers for the company's name and published contact details — the company's own record then wins — and makes this office's copies of those fields read-only. The office's values are kept and still shown, labelled as what the office recorded. Nothing is written on the company's record.",
    'perm:insurer.company.unlink':
      "Removes the link between this office's insurer record and a registered insurance company. The office's own stored values answer again and become editable. Nothing on the company's record changes. Audited, because it returns a published fact to being an office note.",
    'perm:internal-audit.close':
      'Close an internal audit finding after remediation',
    'perm:internal-audit.record': 'Record an internal audit finding',
    'perm:internal-controls.view':
      'View the periodic self-approval (maker/checker) audit report',
    'perm:invoice.create': 'Raise a premium invoice',
    'perm:kb.publish': 'Publish a knowledge-base article',
    'perm:kpi-dashboard.view':
      'View the general KPI dashboard across every module',
    'perm:kyc.approve':
      'Approve a KYC file and activate the Customer (maker/checker: capturer != approver)',
    'perm:kyc.capture': 'Capture KYC data and supporting documents',
    'perm:kyc.edd.trigger':
      'Trigger the enhanced due-diligence path on a high-risk result',
    'perm:lead.all-owners.read':
      "See leads and prospects owned by another Sales/Relationship Officer — the org-wide pipeline view, not one's own",
    'perm:lead.create': 'Create a Lead',
    'perm:lead.list.read': 'List/filter leads',
    'perm:lead.transition': 'Transition LeadStatus',
    'perm:legal-hold.manage': 'Place/review a Legal Hold',
    'perm:legal-value.declare':
      'Declare, for this office, a legal value the instrument defers to a Central Bank decision that has not been issued — with its reference and the date it takes effect, both mandatory. It does not permit entering or changing a figure the instrument itself states',
    'perm:legal-value.read':
      'Read the legal values the system computes with — each with its article and the page it was read on — and the whole dated history, not only the figure in force today',
    'perm:license.manage': "Manage the broker's regulatory license record",
    'perm:license-renewal.declare':
      'Declare, once for a licence term, that the office has received no renewal refusal and no ' +
      'deficiency notice from the Central Bank — which, with a timely filing and its attached ' +
      'proof, lets the office keep issuing past the printed expiry while the renewal is under ' +
      'study. Separate from the permission to maintain the licence record: attaching the filing ' +
      'proof records a fact, and this swears to one',
    'perm:needs-assessment.approve':
      'Review and approve a Needs Assessment before linking to an Opportunity/RFQ',
    'perm:needs-assessment.create': 'Capture a Needs Assessment questionnaire',
    'perm:needs-assessment.read': 'List/read Needs Assessments',
    'perm:needs-assessment.update':
      'Correct a needs assessment before it is submitted',
    'perm:opportunity.create':
      'Create an Opportunity from a finalized Insurance Program',
    'perm:opportunity.read': 'List/read Opportunities',
    'perm:opportunity.set-target-threshold':
      "Set/clear the Opportunity's configurable premium threshold that triggers senior-officer approval of the recommendation (Process 16)",
    'perm:payment-channel.create':
      'Add a payment channel to the approved list for a customer or insurer',
    'perm:payment-channel.deactivate':
      'Disable an approved payment channel so no further money is sent to it',
    'perm:payment-channel.read':
      'List the approved payment channels for a customer or insurer, as needed when recording a receipt or a remittance',
    'perm:permission.read':
      'View the global permission catalogue (the codes a role can be granted)',
    'perm:pi-policy.manage':
      "Manage the broker's own Professional Indemnity policy record",
    'perm:planning-export.generate':
      'Export portfolio/market data for strategic planning',
    'perm:policy.all-owners.read':
      "See any Policy regardless of who owns its Customer (the Policy Checking Officer's Process 20 quality control is a cross-book control function)",
    'perm:policy.check':
      'Independently check an issued policy against requested coverage line-by-line (maker/checker: never the officer who placed it) — a discrepancy blocks Delivery and auto-logs a PI risk event',
    'perm:policy.create': 'Create a Policy from an accepted Opportunity',
    'perm:policy.deliver':
      'Record policy delivery date/method/recipient/acknowledgement',
    'perm:policy.discard':
      'Mark a policy raised in error as discarded, before it is issued — terminal, with a mandatory reason',
    'perm:policy.issue':
      'Record the insurer-issued policy/schedule/certificates/invoice',
    'perm:policy.read':
      'List/read policies, their coverage schedules, electronic-file documents and the quality-control check result',
    'perm:portfolio-analysis.view':
      'View portfolio analysis by line/insurer/segment/geography',
    'perm:privacy-notice.publish':
      'Publish a version-controlled bilingual privacy notice',
    'perm:privacy-notice.read':
      'Read the privacy notice applicable to a touchpoint (read-only; publishing is a separate permission)',
    'perm:provider.office.administrator.invite':
      "Create the FIRST user account inside a brokerage office the provider has registered, and grant it that office's administrator role. The only write in this product that crosses a tenancy boundary. Refused once the office has any account: from then on the office administers itself. The invited administrator is created with NO usable password and signs in by requesting a password reset — nothing here chooses or sends a password",
    'perm:provider.insurance-company.administrator.invite':
      "Create the FIRST user account inside an insurance company the provider has registered, and grant it that company's administrator role. Like the brokerage-office invite it crosses a tenancy boundary and is refused once the company has any account. The company administrator it creates holds SIX self-administration codes and nothing more — a company reads its own registry record and has no other capability in this product. The invited administrator is created with NO usable password and signs in by requesting a password reset",
    'perm:provider.office-state.read':
      'Opens the platform-wide view of every brokerage office: its licence number and expiry, whether that licence still lets it place business, how many of its licensed branches carry no business at all, how many people it has, and when it was last used. This crosses office boundaries — the holder sees other offices, not only their own — so grant it only to whoever operates the platform. It shows no customers, no policies, no premiums or commission, and nothing about any individual person',
    'perm:provider.organization.deactivate':
      'Deactivate a brokerage office or an insurance company on the platform, or reactivate one. No deletion: the record and its history stay, the reason is written down and kept with who did it and when. Nobody of a deactivated organization can sign in, and anyone already signed in is refused on their next request',
    'perm:consent-text.publish':
      "Write and edit this office's own consent text — its purpose, the categories of data it covers, and the parties the data may be shared with — which is what every customer is shown before they consent. There is no built-in text: each office writes its own. Editing never overwrites: every save publishes a NEW version, the previous version can no longer be changed or removed, and each consent recorded from then on points at the exact version that was shown to that customer. Until this office publishes a first version, consent cannot be recorded at any touchpoint. It does NOT permit taking or withdrawing a consent, which is a separate code",
    'perm:calendar.working-week.declare':
      'Declare which days of the week this office rests, from a chosen date onwards — which is what every deadline counted in working days then skips. Declaring never overwrites: each declaration is a new dated link in a chain carrying who declared it and when, and a deadline already computed keeps the week that produced it, so an old date can still be explained to an inspector. It does not permit adding a public holiday or changing how long any deadline is, which are separate codes',
    'perm:provider.legal-value.declare':
      "Enter a figure Instructions No. 9 of 2026 itself states, once and for every office, with its article, the printed page it was read on, and the date it takes effect. Adding never edits: the figure in force is closed at the new one's effective date and kept, so an old transaction still computes at the value in force on its own day. A correction never erases either: the wrong figure stays in the history marked as corrected, with who corrected it and when. Every office administrator is notified once of each change. It does not permit entering a value the instrument defers to a Central Bank decision that has not been issued — that belongs to each office under its own code",
    'perm:provider.office.register':
      'Registers a new brokerage office on the platform: its legal identity, its licence term and certificate, the branches it is licensed for, its professional indemnity cover, its banking details and its first administrator role. This CREATES A TENANT — every office registered this way is a separate, isolated set of records that no other office can reach — and it is the only route in this product that can do it. Grant it only to whoever operates the platform',
    'perm:provider.insurer.register':
      "Registers an insurance company on the platform: its legal identity, its licence number and certificate, the lines its licence permits it to underwrite, its published quotation and claims channels, its integration method and its banking details. This CREATES A TENANT. It does not touch any brokerage office's own record of that company — an office links its record itself, through its own permission. Grant it only to whoever operates the platform",
    'perm:profitability-analysis.view':
      'View profitability analysis (commission income vs. cost-to-serve)',
    'perm:program.assemble':
      'Assemble a multi-line Insurance Program from risk-assessment results',
    'perm:program.read': 'List/read Insurance Programs',
    'perm:prospect.capture': 'Convert/qualify a Lead into a Prospect',
    'perm:prospect.read': 'List/read Prospect profiles',
    'perm:quotation.capture': "Capture an insurer's quotation",
    'perm:quotation.negotiate':
      'Record a negotiation round as a new quotation version (the prior version is never deleted or replaced — Process 15)',
    'perm:quotation.read':
      'List/read insurer quotations and their version history',
    'perm:receipt.record': 'Record a collection receipt',
    'perm:recommendation.all-owners.read':
      'See any broker Recommendation regardless of owner — Compliance must reach any of them to clear a conflict-of-interest disclosure the conflicted officer cannot self-clear',
    'perm:recommendation.approve':
      'Approve a recommendation above the configurable premium threshold before it is sent to the client (maker/checker: never the drafter)',
    'perm:recommendation.discard':
      'Mark a recommendation drafted in error as discarded, before it is sent to the client — terminal, with a mandatory reason',
    'perm:recommendation.draft':
      'Draft the broker recommendation with documented rationale (all six factors: coverage/price/financial strength/claims service/deductible/policy conditions)',
    'perm:recommendation.read':
      'List/read broker recommendations and their approval / conflict-of-interest state',
    'perm:recommendation.send':
      'Send an approved / cleared recommendation to the client',
    'perm:reconciliation-exception.investigate':
      'Investigate a bank-reconciliation variance exception',
    'perm:reconciliation-exception.resolve': 'Close a reconciliation exception',
    'perm:refund.approve':
      'Approve a refund at or above the configurable value threshold (maker/checker: never the raiser)',
    'perm:refund.disburse':
      'Disburse an approved refund (stamp paidAt and book the client-funds out movement)',
    'perm:refund.raise':
      'NOT YET ENFORCED — reserved for a standalone refund raise (an overpayment not tied to an endorsement). Granting or withdrawing this changes nothing today: an endorsement-driven refund is raised under endorsement.apply',
    'perm:remittance.record': 'Record a remittance to an insurer',
    'perm:renewal.manage':
      'Run the renewal lead-time sweep, walk a renewal case through RenewalStatus, and set its re-marketing triggers',
    'perm:renewal.read':
      'List/read renewal cases, their lead-time window and loss ratio',
    'perm:retention-case.manage':
      'Manage a retention case opened on renewal inactivity/lapse risk',
    'perm:retention-schedule.read':
      "Read the office's retention schedule: each record category, its period, its legal basis and who confirmed it. Sets no period and confirms none — those are the two halves of a maker/checker pair and each has its own permission",
    'perm:retention-schedule.update':
      "Set a record category's retention period and its legal basis. The MAKER half of a maker/checker pair: whoever sets a period cannot also confirm it as Legal Counsel unless the office has declared merged duties, in which case the act is recorded",
    'perm:retention.archive.retrieve':
      "Read a record in the blocked phase — its category's retention period has ended, so it is kept only to satisfy a statutory minimum and leaves every ongoing report and sweep. Retrieval is allowed on these bases and no others: a judicial request; an official audit by the Central Bank of Jordan; a request from the Anti-Money Laundering and Counter-Terrorist Financing Unit; or another legitimate reason that none of those covers, written out in the box. Each one is written into an append-only register with the basis, who asked and for what. Holding this does not allow retrieval for the office's own purposes — that is the processing the block exists to prevent.",
    'perm:retention.extend':
      'Extend the retention of specific records past the period set for their category, on one of exactly three bases: a named legislative provision, a live legal hold or dispute, or the explicit consent of the customer. Free text accompanies a basis and may not be one. Every extension is recorded in the register — which records, which basis, who extended it, when, and until when.',
    'perm:retention-schedule.confirm':
      'Confirm a retention period as Legal Counsel, stamping the date AND the actor. The CHECKER half: refused for whoever set the period, unless the office has declared merged duties — in which case the declaration is recorded against the row',
    'perm:retention.dispose.approve':
      'Give final DPO approval on a disposal batch (checker side of dual control)',
    'perm:retention.dispose.nominate':
      'Nominate a disposal batch (maker side of dual control)',
    'perm:rfq.communication.log':
      'Record an inbound insurer query or an outbound response / additional-information note on an RFQ (Process 12). Reading the correspondence is covered by rfq.read.',
    'perm:rfq.create': 'Create an RFQ and select an insurer shortlist',
    'perm:rfq.insurer.update': "Update an insurer's RFQ response status",
    'perm:rfq.read': 'List/read RFQs and insurer submissions',
    'perm:risk-profile.create':
      'Capture a detailed risk survey (Risk Profile/Asset)',
    'perm:risk-profile.read': 'List/read Risk Profiles',
    'perm:risk-profile.update':
      'Add, correct and remove the insured assets on a risk profile',
    'perm:risk-register.manage':
      'Manage the operational/cyber/financial/compliance/reputational risk register',
    'perm:role.create': "Define a new role in the office's catalogue.",
    'perm:role.deactivate':
      'Retire a role, bring a retired one back, or delete one that was never used.',
    'perm:role.read':
      "See the office's roles and what each one grants, without changing them.",
    'perm:role.update':
      'Rename a role, change what it grants, and set its MFA requirements.',
    'perm:ropa.manage':
      'Maintain the Records of Processing Activities register',
    'perm:sales-target.manage':
      'Set and revise sales targets per employee/team',
    'perm:sanctions.screen':
      'The whole sanctions screening surface: run screening and the recurring batch, work the match queue (assign, start a review, decide it, escalate it to a COLLEAGUE inside the office — not a report to the authority, which is a separate code — and annotate it), maintain the watchlists themselves (refresh from source, read their status and generations, and roll a generation back, which decides that screening runs against an older list), and read the configuration and health of the screening provider itself',
    'perm:screening.run': 'Run sanctions/AML screening',
    'perm:security-config.manage': 'Update the security configuration',
    'perm:security-config.read':
      'Read the security configuration (idle timeout, lockout policy, ...)',
    'perm:service-request.manage':
      'Handle a customer service request (certificate/copy/change)',
    'perm:sla-dashboard.view': 'Monitor the SLA dashboard across modules',
    'perm:sla.holiday.create':
      'Add a public holiday to the business-day calendar every SLA deadline is counted against',
    'perm:sla.policy.create':
      'Create an SLA policy — its duration, calendar and escalation stages',
    'perm:sla.policy.deactivate':
      'Switch an SLA policy off so it stops applying, and switch a dormant one back on',
    'perm:sla.policy.read':
      'View configured SLA policies and their source/provenance',
    'perm:sla.policy.regulatory':
      "Change an SLA policy's source type and regulatory citation — i.e. whether the system claims the deadline is legally required",
    'perm:sla.policy.update':
      "Correct an SLA policy's duration, calendar or escalation stages",
    'perm:sla.timer.pause':
      'Pause and resume a running SLA clock, with a recorded reason',
    'perm:training.record':
      'Record a training course for an employee — professional (the fifteen hours a year), anti-money-laundering or security awareness — with its dates, hours, provider and certificate',
    'perm:ubo.record':
      'Record Ultimate Beneficial Owners for a corporate customer',
    'perm:up-sell.convert':
      'Convert or dismiss a system-flagged up-sell recommendation',
    'perm:up-sell.detect':
      'Run an on-demand under-insurance scan for a customer',
    'perm:up-sell.read': 'List/read up-sell recommendations',
    'perm:user.manage':
      'Create login accounts, grant or revoke roles, activate or deactivate access.',
    'perm:user.mfa.reset':
      "Clear another person's paired authenticator so they can pair a new one — the repair for a lost or replaced phone. Requires a written reason, which is recorded, and ends every live session that account holds. It does not touch a password and does not exempt anybody from pairing again.",
    'perm:vendor.create': 'Register a vendor',
    'perm:vendor.deactivate': 'Terminate a vendor and revoke its access',
    'perm:vendor.read':
      "View the vendor register, a vendor's record, and its data-share readiness",
    'perm:vendor.update':
      'Correct a vendor record, set its risk tier, record an annual review, raise and sign a data-processing agreement',
    'perm:workflow-history.read':
      'Read workflow-state transition history for a record',
  },
} as const;
