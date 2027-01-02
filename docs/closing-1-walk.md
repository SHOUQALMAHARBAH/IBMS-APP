# المرحلة الختامية، الرسالة الأولى: ورقة المشية

ما طلبته المالكة من أول يوم ولم يكن في النظام (القرار ٢٥٢)، وما بقي من المديولين ١٣ و١٤، وقياس كل ما طلبته. القياس نفسه في [`requests-ledger.md`](requests-ledger.md).

## من يدخل

مكتب التجربة أ، على قاعدة يبنيها `scripts/rebuild-walk.sh`.

| الحساب | ما يراه من هذه المرحلة |
|---|---|
| `demo.manager` | أسئلة المكتب، الموافقة على دفع قسط محمول وعلى إعادة فتح شهر وعلى أرصدة البداية، فرق كشف الشركة |
| `demo.finance` | عملات أخرى في الشيك والتوريد والمرتجع، طلب دفع قسط محمول ودفعه، أرصدة البداية، المصروف المشترك |
| `demo.sales` | البحث فوق كل شاشة، أسئلة المكتب داخل تقييم الاحتياج، سؤال الدخل المنتظم للفرد |
| `demo.placement` · `demo.claims` | تصحيح تغطية وثيقة وجد فحصها فرقاً، مبالغ المطالبة، الوثيقة المنتهية |
| `demo.compliance` · `demo.dpo` | الناقص والخطر على قائمة «اعرف عميلك»، إسناد طلب صاحب البيانات بالاسم |
| `demo.manager@office-c…` | مكتب الشخص الواحد |

## جدول الإنجاز

الخانة الفارغة تعني أنه لم يُعمل. «الضغطات» من الصفحة الرئيسية عبر القائمة. ملفات الكبسات الحيّة كلها تبدأ بـ`closing-1-` وتنتهي بـ`.live.spec.ts`.

| البند | ماذا | مسار الخادم | الشاشة | الضغطات | الصلاحية | الكبسة الحيّة | الحال |
|---|---|---|---|---|---|---|---|
| ١ إلى ٦ | قياس كل طلب وكل قرار | لا ينطبق | كل الشاشات | لا ينطبق | لا ينطبق | `proofs` و`repairs`، والاسم على كل صف في السجلّ | ready for the walk |
| ٧ | أسئلة المكتب في تقييم الاحتياج | `GET` و`POST /needs-questionnaires/:kind…` · `GET /needs-assessments/:id/paper` | `/settings/needs-questionnaire` · `/needs-assessments/[id]` | ٢ | `needs-questionnaire.manage` | `questionnaire`: أربع | ready for the walk |
| ٨ | بحث واحد فوق كل شاشة | `POST /office-search` | الشريط العلوي | ٠ | صلاحية كل نوع وحدها | `office-search`: ثلاث | ready for the walk |
| ٩ | عملات أخرى في الشيك والتوريد والمرتجع | `POST /trust-account/currency-exchanges`، وخانات العملة على مسارات الشيك والتوريد والمرتجع | `/cheques` · `/insurer-transfers` · `/refunds` · `/trust-account` | ٢ | `cheque.record` · `remittance.record` · `refund.disburse` · `trust-account.manage` | `currencies`: ثلاث | ready for the walk |
| ١٠ | المكتب يدفع للشركة قسطاً حمله | `POST /unpaid-premiums/:id/insurer-payments` ثم `…/decision` ثم `…/payment` | `/unpaid-premiums`، «حملها المكتب» | ٣ | `carried-premium.pay.request` · `carried-premium.pay.approve` | `carried-premium`: أربع | ready for the walk |
| ١١ | أرصدة البداية من إكسل | `GET /ledger/opening/template` · `POST /ledger/opening` | `/ledger/setup` ثم `/ledger?tab=requests` | ٣ | `ledger.entry.prepare` · `ledger.entry.approve` | `module-14-ledger`: «decision 252/9» | ready for the walk |
| ١٢-أ | سؤال الدخل المنتظم يوصل إلى دفعات الحياة | `POST /needs-assessments` | `/needs-assessments/new` | ٣ | `needs-assessment.create` | `questionnaire`؛ وفي الخادم `closing-1-questionnaire.e2e-spec.ts` | ready for the walk |
| ١٢-ب | مصروف مشترك بنسبة، بقيدين | `POST /ledger/requests` | `/ledger?tab=requests` | ٣ | `ledger.entry.prepare` | `module-14-ledger`: «decision 252/11» | ready for the walk |
| ١٢-ج | وحدة على كل رقم قانوني | لا مسار جديد | `/provider-legal-values` · `/office-legal-values` | ٢ | `legal-value.read` | `figures`: «the register of legal figures» | ready for the walk |
| ١٢-د | «لا تكتب اسم عميل هنا» في خانة السبب | لا مسار جديد | إلغاء سند وفاتورة | ٢ | `invoice.cancel` · `voucher.cancel.request` | `figures`: «a reason box says» | ready for the walk |
| ١٢-هـ | الشهر يبدأ بمنتصف ليل عمّان | كل مسارات اللوحات | كل اللوحات | ٢ | صلاحية كل لوحة | في الخادم: `closing-1-month-edge.e2e-spec.ts` (تحتاج ساعة غير ساعة اليوم) | ready for the walk |
| ١٤-أ | إعادة فتح شهر بشخصين | `POST /ledger/periods/reopen` | `/ledger/setup?tab=periods` | ٣ | `ledger.period.close` أو `ledger.period.reopen` للطلب، `ledger.period.reopen` للموافقة | `module-14-ledger`: إقفال الشهر وفتحه | ready for the walk |
| ١٤-ب | فرق كشف الشركة بين شاشتين بأسبابه | `GET /insurer-accounting/differences` | `/insurer-accounting` · `/ledger/reports?tab=insurer` | ٢ | `insurer-accounting.read` أو `ledger.read` | `figures`: «a part of an instalment» | ready for the walk |
| ١٥ | حصة الشريك وصافي المكتب بجانب العمولة | خانتان على مسارات التقارير القائمة | `/commission` · `/financial-report` · `/dashboards/financial` | ٢ | صلاحية كل تقرير | `module-13-partner-shares.live.spec.ts` والصور `share-*` | ready for the walk |
| ١٣ | الترحيل الذي يقف على قاعدة فيها فاتورة ملحق | لا ينطبق | لا ينطبق | لا ينطبق | لا ينطبق | تجربة على أربع قواعد، أدناه | ready for the walk |
| ١٤ | سرعة تقارير الدفتر على خمس سنوات | المسارات القائمة | `/ledger/reports` | ٢ | `ledger.read` | القياس أدناه | ready for the walk |
| ١٥-ب | كبسة مديول ١٠ تقرأ كل الصفحات | لا ينطبق | `/claims` | ١ | `claim.read` | `module-10`: «البندان ٩ و١٠» | ready for the walk |

## مسارات بلا زر خاص بها

| المسار | السبب |
|---|---|
| `GET /needs-questionnaires/:kind` · `GET /insurer-accounting/differences` | تُقرأ حين تُفتح شاشتها |
| `GET /provider/brokerage-offices/:id/affected` · `GET /provider/insurance-companies/:id/affected` | تُقرأ حين تُفتح نافذة الإيقاف |

## أخطاء حقيقية وُجدت أثناء العمل وأُصلحت هنا

| الخطأ | ما عُمل | الاختبار |
|---|---|---|
| 🔴 ترحيل العملات في هذه المرحلة نفسها كان يقف على قاعدة فيها قبض بالدولار | أُصلح قبل أن يُدمَج، وجُرّب على قاعدة `main` ببياناتها | «الترقية على قاعدة فيها بيانات» أدناه |
| 🔴 كان يمكن إنشاء دور بصلاحية جهة أخرى، ومنها صلاحيات المنصّة | يُرفض عند الإنشاء كما كان يُرفض عند التعديل | `closing-1-repairs.e2e-spec.ts` |
| 🔴 وثيقة وجد فحصها فرقاً لم يكن لها طريق تصحيح | تصحيح من الوثيقة نفسها، ثم يُعاد الفحص | `repairs`: «a cover the check found different» |
| 🔴 وثيقة انتهى يومها الأخير تبقى «سارية» في كل القوائم | تُقرأ «منتهية» من منتصف الليل | `proofs`: «ق٢٠٩» |
| 🔴 إسناد طلب صاحب البيانات يطلب رقم حساب الزميل الداخلي | يُختار بالاسم | `proofs`: «a data subject’s request» |
| 🔴 الشركة التي أوقفها المكتب كانت تُختار لطلب عرض جديد | لا تُعرض، والخادم يرفضها | `closing-1-repairs.e2e-spec.ts` |
| 🔴 تفضية خانة للشركة وحفظها كانت تُبقي القيمة القديمة | الفارغة تُحفظ فارغة | `repairs`: «a box of an insurer that is emptied» |
| المبلغ الذي طلبه العميل لا يظهر في أي شاشة | المطلوب والمقبول والمستلَم والباقي | `repairs`: «a claim says in money» |
| المرتقب لا يصير عميلاً من صفحته | زر ينقل ما كُتب عنه | `repairs`: «a prospective customer» |
| القائمة تنسى بحثها عند الرجوع، وتنتظر زر «بحث» | تتبع الكتابة وتعيد بحثها | `repairs`: «a list follows» |
| جملتا «تقويم العمل» تُقطعان على الهاتف، وزران رماديان بلا سبب | أُصلحت | `working-calendar.spec.ts` · `duty-segregation-mode.spec.ts` · `employees.spec.ts` |

والباقي على صفوفه في السجلّ، وكل واحد مكتوب بجانبه «أُصلح في هذه المرحلة».

## الترقية على قاعدة فيها بيانات

**قاعدة بُنيت من الصفر على `main` = `73ccb967`** ببيانات التجربة كلها، ثم رُقّيت إلى هذه المرحلة. عشرة ترحيلات، كلها نجحت. الأعداد قبلها وبعدها متساوية: ٥٦ وثيقة، ٤٤ فاتورة، ٦٤ قسطاً، ١٨ توريداً، ١١ شيكاً، ٧١ سنداً، ٧١ حركة مال، ٥٦١ عميلاً، ١٣٬٣١٨ سطر تدقيق. ومجموع الفواتير والتوريد والشيكات والحركات لم يتغيّر فلساً.

**الترحيل الأحمر `20270216110000`** على أربع قواعد: (١) كما هو على `main` وفيها فاتورة ملحق بلا رابط: يقف (`P3018`) · (٢) المُصلَح على قاعدة لم تلتقِ به: نجح، وفاتورة واحدة رُبطت بملحقها، والتي لا يُعرف ملحقها بقيت وعليها أنها بلا رابط · (٣) على قاعدة أوقفها قبل الإصلاح: يُقال له مرة واحدة أن ما وقف تراجع، ثم يُكمل · (٤) على قاعدة مرّ عليها من قبل: نجح. لم يضِع صف في أي منها.

إن كانت قاعدة المالكة وقفت عنده، فالأمران، من مجلد `packages/db`:

```bash
npx prisma migrate resolve --rolled-back 20270216110000_module_14_left_from_module_9
```

ثم من جذر المستودع:

```bash
npm run db:migrate:deploy
```

## سرعة شاشات الدفتر على مكتب عمره خمس سنوات

القياس على نسخة من قاعدة المشية كُبِّرت: ١٧٬٧٢٠ فاتورة، ٢٩٬٧٨٧ حركة مال، ٧٣٬٩٦٩ قيداً، ست سنوات مالية. الوقت كما يراه من يفتح الشاشة.

| الشاشة | قبل | بعد |
|---|---|---|
| ميزان المراجعة | ٢٫٦ ثانية | ٠٫٧٥ |
| قائمة الدخل | ٢٫٣ | ٠٫٧ |
| المركز المالي | ٢٫٣ | ٠٫٧ |
| الحسابات الختامية، إكسل | ٤٫٨ | ٠٫٨ |
| الحسابات الختامية، PDF | ٥٫١ | ١٫٠ |
| صافي حقوق الملكية | ٢٫٤ | ٠٫٧ |
| الفترات والأشهر | ٦٫٥ | ٠٫٧ |
| «بلا حساب» | ٢٫٢ | ٠٫٦ |
| القيود | ٢٫٤ | ٠٫٧ |
| قواعد الترحيل | ٢٫٣ | ٠٫٧ |
| حساب واحد على الشاشة | ٢٫٨ | ١٫٠ |
| حساب واحد، إكسل | ٣٫٣ | ١٫٧ |
| كشف شركة التأمين على الشاشة | ٠٫٩ | ٠٫٩ |
| كشف شركة التأمين، PDF لسنة (٧٣ صفحة) | ٢٫١ | ٢٫٠ |
| كشف شركة التأمين، PDF لخمس سنوات (٣٦١ صفحة) | ٨٫١ | ٥٫٥ |

- ⚠️ ملف PDF لخمس سنوات كاملة من شركة واحدة يبقى فوق الثانيتين: الوقت كله طباعة ٣٦١ صفحة. الإكسل للفترة نفسها أقل من ثانية.
- أول ترحيل لكل ما مضى مرة واحدة في عمر المكتب: ٧٣٬٩٦٩ قيداً في دقيقة و٤٥ ثانية. كان يقرأ الحركات كلها من جديد كل مئتي قيد.
