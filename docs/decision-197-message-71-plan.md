# IBMS — القرار ١٩٧: رسالة ٧١ خطّةٌ مرقَّمةٌ تُنجَز بندًا بندًا بلا تقريرٍ قبل آخرها (١٢ كانون الأول ٢٠٢٦)

## القرار بجملة

Message 71 is worked as a PLAN: seventeen numbered items in a fixed order, kept in the repository with a gate over it, every one taken to done — and «reported rather than built» is not an allowed end state for any of them.

## كلام الإدارة بحرفه

١٢ ك١، بعد دمج رسالة ٧٠:

> «بدي يعمل كلشي برسالة وحدة … لو ما عملها هالمرة و ترك نص الشغل فاضي لازعل. بدنا نعمله بلان بالرسالة نرتب افكاره عشان يعملهم وحدة وحدة و ما ينسى شي ابدا.»

**المديول:** مديول ١، إقفال شاشات المديول.

⚠️ **وبقيّة الرسالة بالإنجليزيّة كما وصلت**، ولم تُترجَم إلى صوت الإدارة: القرار ١٨٠ الحكم ١ والقرار ١٩١ يخصّان جُمَل الرفض والخطأ في النظام، لا نقلَ كلامِ قرارٍ إلى لسانٍ آخر. فالأحكام أدناه ملخَّصةٌ بالعربيّة ونصُّها التشغيليُّ الإنجليزيُّ محفوظٌ في قسم المهندس.

## الأحكام

| # | الحكم |
|---|---|
| ١ | **الشريط المرقَّم في شاشات السجلّات يعمل.** التبويب الذي يشير `href`ه إلى مسارٍ آخر **ينتقل** إليه — رابطٌ بشكل الشريط، بعدده؛ والذي يشير إلى الصفحة نفسها **يفتح لوحها**. والتبويب الذي لا يملك القارئ فتحه يبقى مخفيًّا كما تحجبه الواجهة البرمجيّة أصلًا. ⛔ **ولا رمز صلاحيةٍ جديد ولا منحة** |
| ٢ | **الخطّة سبعة عشر بندًا بترتيبٍ ثابت**، تُحفَظ في المستودع (`docs/message-71-checklist.md`) وعليها بوّابة ترفض التقرير ما دام بندٌ مفتوحًا |
| ٣ | **ولا «قيس وأبلِغ» بديلًا عن البناء** في أيٍّ من البنود؛ كلُّ بندٍ يُنجَز |
| ٤ | **والقرار ١٧٠ قائم:** صلاحيةُ الشاشة تفتح كلَّ بحثٍ أو قائمةٍ تحتاجها الشاشة لتعمل — **توسيعُ مسارٍ لا منحةُ رمز** — ويُبرهَن بمجموعة الأدوار بالاسم، ولا يُرجِع المسار إلّا ما يَعرضه المنتقي |
| ٥ | **والبيانات تُزرَع إضافةً لا إعادةَ تهيئة**: ما كان موجودًا يُترَك، وما كان ناقصًا يُضاف، ولا حذفَ ولا تصفيرَ لقاعدة الإدارة |
| ٦ | **ولا تقريرَ قبل آخر بند** (امتدادُ ١٨٠/٦-ب و١٩٥/٧) |

## For the engineer — decision 197 (English)

**Ruling 1 is the one that changes code.** Measured 2026-12-12, `CountedTabs` was dead on three
record screens: every caller passed `onSelect={setActiveTab}` and nothing read `activeTab`, so
pressing a tab recoloured a button and did nothing else — walk §3 finding 3, «لما اضغط عليها ما
بصير شي», on the first screen of the demo.

A tab now does what its own `href` says. Another route ⟶ an `<a>` that navigates, keeping its
count. This route ⟶ `onSelect`, and the screen opens that pane. ⛔ No new permission code and no
grant: the api gates each tab already, and a tab the reader may not open never arrives
(decision 182 ruling 6).

⚠️ **And the strip stopped being a `tablist`.** `aria-required-children` wants every child of a
tablist to be a tab, and a link that leaves the page is not one — so it is a `<nav>` of links. The
real tablist on those screens is `RecordPage`'s own pane strip, which really does switch panes.

**Ruling 4 restates decision 170 and corrects a reason, not a rule.** The audit trail's typed
identifier fields had been left with the explanation that «a picker would 403, and granting a code
is forbidden». The second half is true (decision 131) and the first names the wrong question: 170
ruling 1 is that the SCREEN'S OWN permission opens the search the screen needs. So
`POLICY_SEARCH_CODES` and `CLAIM_SEARCH_CODES` gained `workflow-history.read` — a route widening,
proven by the exact role set and bounded by ruling 3 to what the picker displays.

**Ruling 5 is what makes the data work reachable at all.** The owner has already run the top-up
once, so a step that only writes on a fresh database reaches her never. Every step checks what
exists and adds only what is missing. ⛔ No delete, no reset, and nothing that needs her database
emptied.

**Ruling 2 is the mechanism and ruling 6 is why it exists.** A hand-written «nothing is open» is
unfalsifiable, and a session that ends mid-way takes the only record of where it stopped with it.
`npm run check:message-71` fails while any row of the plan is not `done`, and the report in item 17
may not be written while it fails — so the closing claim is measured rather than asserted.
