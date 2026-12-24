# القرار ٢١٥: نموذجُ الشركةِ بصيغةِ Word يُرفَع ويُقرأ ويُراجَع — ولا ينتظرُ الاستضافة (٢٤ كانون الأول ٢٠٢٦)

**القرار بجملة:** يرفعُ المكتبُ نموذجَ شركةِ التأمينِ بصيغةِ Word لشركةٍ واحدةٍ وفرعِ تأمينٍ واحد، فيقرؤه النظامُ ويقترحُ حقولَه (الاسمُ والنوعُ والترتيب)، ولا يُحفَظ شيءٌ قبل أن يراجعَها المستخدمُ ويصحّحَها، والنتيجةُ نسخةٌ عاديّةٌ من نموذجِ الشركةِ الموجودِ لا نوعٌ ثانٍ؛ ويبقى الملفُّ الأصليُّ مربوطاً بنسختِه يُنزِّله مَن يقرأُ النموذج، ويُخزَّنُ حيثُ تُخزَّنُ شهاداتُ التأمينِ اليومَ بلا مخزنٍ ثانٍ؛ ويُرفَضُ بسببٍ عربيٍّ كلُّ ملفٍّ ليس Word بمحتواه أو فيه ماكرو أو محتوىً يُجلَبُ من خارجِه أو يتجاوزُ حدودَ الحجم؛ ونسخةُ الاتفاقيةِ الموقّعةُ تأخذُ الملفَّ نفسَه من المخزنِ ذاتِه ويبقى سطرُها النصّيُّ اختياريّاً؛ وتعبئةُ النموذجِ وكتابةُ الإجاباتِ في ملفِّ Word لمديول ٦.

**كلام الإدارة** (بالإنجليزيّةِ كما وصل، ولم يُترجَم إلى صوتِها — القرار ١٨٠/١ والقرار ١٩١ لا يأذنانِ بذلك):

«The owner decided that this does not wait for hosting. Correct your line that says it does.»

1. «The office uploads an insurer's Word form (`.docx`) on the forms tab, for one insurer and one line of insurance. Store it the way insurance certificates are stored today; measure that first and reuse it. Do not build a second store. Keep it movable when hosting is decided.»
2. «The system reads the document and proposes the fields it found: label, type and order. The user reviews, corrects, adds or deletes, and saves. Nothing is saved without that review. The result is an ordinary version of the existing insurer form, not a second kind of form.»
3. «State honestly on screen what was not recognised. A document with no recognisable field opens the empty builder with one Arabic sentence, never an error.»
4. «The original file stays linked to its version and can be downloaded by whoever may read the form.»
5. «Safety: `.docx` only, checked by content and not by name; no macros, no external links or images fetched; limits on file size, unpacked size and entry count; a refused file gets an Arabic reason.»
6. «The signed agreement copy on the «الاتفاقية» tab is only a text line today. Let it take the file itself through the same store (PDF or images, checked by content, size limit), downloadable by whoever may read the agreement. The text line stays, optional.»
7. «Filling the form, and writing the answers back into the Word file, is module 6. Record it in module 6's paper.»

---

## ما قيسَ أولاً، وهو ما حدَّد البناء

شهادةُ التأمينِ تُخزَّنُ في صفَّين: `Document` (الاسمُ والفئةُ والتصنيفُ ومرجعُ التخزين) و`DocumentContent` (البايتاتُ نفسُها مع حجمِها وبصمتِها)، يكتبُهما `DocumentRepository.storeIssuedCertificate`. وقاعدةُ البياناتِ ترفضُ محتوىً فوق **٢ ميغابايت** (`DocumentContent_byteSize_within_limit`).

⟶ فالملفّانِ الجديدانِ يُكتَبانِ بالصفَّين نفسَيهما، بدالّةٍ واحدةٍ مشتركة (`storeUploadedFile`) داخلَ معاملةِ الحفظِ ذاتِها، كلٌّ بفئتِه: `INSURER_FORM_SOURCE` و`INSURER_AGREEMENT_SIGNED_COPY`. ⛔ لا جدولَ ثانٍ ولا مجلّدَ على القرص.

⚠️ **والحدُّ ٢ ميغابايت هو حدُّ المخزنِ نفسِه، لا رقمٌ اختيرَ هنا.** لم يُرفَع، لأنَّ رفعَه تغييرٌ في مخزنِ الشهاداتِ لم يُطلَب. نموذجُ Word ذو صورٍ كثيرةٍ أو نسخةٌ ممسوحةٌ بدقّةٍ عاليةٍ قد يتجاوزُه، فيُرفَضُ بجملةٍ تقولُ الحدَّ وما يُفعَل.

**«Keep it movable»:** كلُّ ملفٍّ يُعرَفُ بـ`storageRef` واحدٍ في صفِّ `Document`، والقراءةُ تمرُّ من دالّةٍ واحدة. نقلُ البايتاتِ إلى مخزنٍ خارجيٍّ يومَ تُقرَّرُ الاستضافةُ يغيّرُ ما يشيرُ إليه ذلك المرجعُ، ولا يمسُّ النموذجَ ولا الاتفاقيةَ ولا شاشتَيهما.

---

## الأحكامُ السبعة، وما بُني لكلٍّ منها

| | الحكم | ما بُني |
|---|---|---|
| ١ | الرفعُ على تبويبِ النماذج، لشركةٍ وفرع | زرُّ «اختيار ملف Word» في لوحةِ «+ نموذج جديد». الملفُّ يُخزَّنُ بمخزنِ الشهاداتِ نفسِه. |
| ٢ | يقترحُ، ويراجعُ المستخدمُ، ولا حفظَ بلا مراجعة | `POST …/form-templates/word/propose` يقرأُ **ولا يكتبُ شيئاً**؛ الاقتراحُ يملأُ الباني نفسَه الذي يُكتَبُ فيه النموذجُ يدويّاً، و«حفظ» هو الفعلُ الوحيدُ الذي يكتب. الحفظُ يُرسِلُ الملفَّ ثانيةً والخادمُ يفحصُه ثانيةً. والنتيجةُ صفٌّ في `OfficeInsurerFormTemplate` كأيِّ نسخة. |
| ٣ | ما لم يُتعرَّف عليه يُقال، والملفُّ بلا حقولٍ ليس خطأ | قائمةٌ تحت الاقتراحِ بكلِّ ما لم يُقرأ ونصِّه من المستند. وملفٌّ بلا حقلٍ يفتحُ الباني فارغاً تحت جملةٍ واحدة. |
| ٤ | الأصلُ مربوطٌ بنسختِه | `OfficeInsurerFormTemplate.sourceDocumentId`، وزرُّ التنزيلِ على النسخةِ نفسِها، بالصلاحيةِ التي تقرأُ النموذج (`insurer.read`) لا بصلاحيةٍ جديدة. |
| ٥ | الأمان | الفحصُ بالمحتوى: الملفُّ أرشيفٌ مضغوطٌ فيه `word/document.xml` ونوعُ محتواه مستندُ Word. يُرفَضُ ما فيه `vbaProject` أو نوعُ محتوىً بماكرو، وما فيه علاقةٌ خارجيّةٌ غيرُ رابطٍ تشعّبيٍّ عاديّ (صورةٌ أو قالبٌ أو إطارٌ يُجلَب)، وما فيه `DOCTYPE`. الحدود: ٢ ميغابايت للملف · ٢٠ ميغابايت بعد فكِّ الضغط · ٥٠٠ جزء. ⛔ والقارئُ لا يجلبُ شيئاً من الشبكةِ أصلاً ولا يشغّلُ شيئاً. |
| ٦ | نسخةُ الاتفاقيةِ الموقّعة | `InsurerAgreement.signedCopyDocumentId`. PDF أو PNG أو JPEG بالبايتاتِ الأولى لا بالاسم، حتى ٢ ميغابايت. الرفعُ سطرٌ مؤرَّخٌ جديدٌ كأيِّ تغيير، والتنزيلُ لمن يقرأُ الاتفاقية. السطرُ النصّيُّ باقٍ واختياريّ. |
| ٧ | التعبئةُ والكتابةُ في Word | مسجَّلٌ في ورقةِ مديول ٦ ولم يُبنَ. |

---

## ما كشفَه البناء، وهو للإدارة

⚠️ **القارئُ يتعرّفُ على ثلاثةِ أشكال، ويقولُ ما عداها.** جدولٌ فيه اسمٌ وخانةٌ فارغة · فراغٌ مسطَّرٌ أو منقَّطٌ بعد اسم · مربّعاتُ اختيار. ولا يقرأُ ما داخلَ الصورِ ولا مربّعاتِ النصّ، ويقترحُ أعمدةَ الجدولِ المتكرّرِ الصفوفِ مرّةً واحدةً ويقولُ ذلك. نوعُ الحقلِ تخمينٌ من ألفاظِ اسمِه («تاريخ» · «مبلغ» · «عدد»)، ولهذا كانت المراجعةُ شرطاً لا مجاملة.

⚠️ **وبابُ المستنداتِ العامُّ أُغلِقَ دون الملفَّين.** `GET /documents/:id/content` يفتحُه مَن يحملُ `document.read`، وهو ليس بالضرورةِ مَن يقرأُ النموذجَ أو الاتفاقية. فالفئتانِ الجديدتانِ تُجابانِ منه كأنّهما غيرُ موجودتَين، وتُنزَّلانِ من مسارَيهما فقط.

⚠️ **واسمُ الملفِّ العربيُّ كان يصلُ مشوَّهاً.** قارئُ الرفعِ يسلّمُ الاسمَ بترميزٍ لاتينيّ، فـ«نموذج.docx» كان يُخزَّنُ ويُنزَّلُ حروفاً غيرَ مقروءة. وجدَه اختبارُ التنزيلِ لا القراءة، وصُحِّح عند الحفظ.

⚠️ **وخانةُ «قائمة اختيار» لم يكن لها مكانٌ تُكتَبُ فيه خياراتُها.** فكان حقلٌ من هذا النوعِ يُكتَبُ يدويّاً يُرفَضُ بلا شيءٍ على الشاشةِ يُصلَح. نموذجُ Word يقترحُ حقولاً كهذه، فأُضيفت الخانة.

---

**وهو مذكورٌ في **٣٥** موضعاً** في `apps/` و`packages/`.
