# IBMS — القرار ١٨٦: القطع السبع على شاشاتها في ٦٦، و«شغلي» لكل الأدوار، والصفر يبقى ظاهراً (١ كانون الأول ٢٠٢٦)

## القرار بجملة

القطع السبع غير المستعملة تُركَّب في رسالة ٦٦ مع «المسار» (ومنتقي الفترة على اللوحات في رسالة شكل لاحقة)، وتنبيه انتهاء الجلسة لا يُركَّب، و«شغلي اليوم» يأخذ مصادر المطالبات والشكاوى وطلبات أصحاب البيانات والوثائق المنتظِرة تدقيقاً والتحصيل المتأخّر في ٦٦، والتبويب الذي عدده صفر يبقى ظاهراً.

## كلام الإدارة بحرفه

١ ك١، ١٩:٤٠: «موافقة سجلهم و ابعتلي رسالة للدمج» — على التوصيات الثلاث في شرح تقرير ٦٥ (`IBMS-DOC\msg-65\measure-msg-65.md`).

**المديول:** مديول ١ (الشكل).

## الأحكام

| # | الحكم |
|---|---|
| ١ | **القطع غير المستعملة:** النافذة الجانبية · النموذج بشبكة · قائمة الاختيار بالبحث · مؤشّر التحميل · منتقي التاريخ تُركَّب في **رسالة ٦٦** مع «المسار» وشاشة العملاء المحتملين. **منتقي الفترة** على اللوحات في رسالة شكل لاحقة |
| ٢ | **تنبيه «جلستك ستنتهي» لا يُركَّب.** قفل الخمول الموجود (`IdleLockOverlayHost`) يكفي، ونظامان للجلسة يتعارضان. القطعة تُحذَف أو تبقى غير مستعملة بحسب حارس المهندس، ويقول أيّهما |
| ٣ | **«شغلي اليوم» لكل الأدوار، في ٦٦:** المطالبات المفتوحة · الشكاوى · طلبات أصحاب البيانات · الوثائق المنتظِرة تدقيقاً · التحصيل المتأخّر. كلٌّ بصلاحية شاشته الموجودة، و«شغلي» = تحت عملاء أملكهم (١٨٣) حيث ينطبق. **لا صلاحية جديدة** |
| ٤ | **في ملف السجل:** التبويب الذي عدده صفر **يبقى ظاهراً** بـ(٠)؛ التبويب الذي لا يملك الموظف قراءته **لا يظهر** (١٨٢/٦) |
| ٥ | **طلب #90 يُدمَج الآن** (يعيد `main` أخضر بعد اختبار ٦٤) |

## For the engineer — decision 186 (English)

**Copy this file into `docs/` verbatim, with an index row (in message 66).** **Do not print, echo or paste any secret value anywhere in your report — name variables, never values.** Message 66 wires SidePanel, FormGrid, PickList, Spinner and DateField with the pipeline piece and the leads screen; PeriodPicker waits for a later design message; SessionExpiryWarning is not wired (IdleLockOverlayHost stays the one session model). "My work" gains claims, complaints, DSRs, policies awaiting checking and overdue collections, each behind its existing screen permission, no new code. A zero-count tab stays visible; an unreadable tab is not rendered.
