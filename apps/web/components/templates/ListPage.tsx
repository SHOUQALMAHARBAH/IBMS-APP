'use client';

import type { ReactNode } from 'react';

import { PageHeader } from '../ui/Card';
import { Pipeline, type PipelineProps } from '../ui/Pipeline';
import type { DataAttributes } from '../ui/data-attributes';

/*
 * TEMPLATE 1 OF 4 — «قالب القائمة». Owner decision 195 ruling 1; the board is
 * `docs/design-system/templates/Main.dc.html`, which is a working page and the thing this is
 * measured against.
 *
 * ## IT COMPOSES, IT DOES NOT RE-DERIVE
 *
 * `Pipeline` (owner decision 166 ruling 7) is already the list shape: the stage strip with server
 * counts, one table, the «راكد» mark, the row's side panel, the create button that opens a form in
 * that panel. ⟶ **So this template is `PageHeader` + `Pipeline` and nothing else of its own.** A
 * second list layout is the one thing 166/7 forbids by name — *«لا شاشة مراحل بتصميم ثاني»* — and
 * the walk's whole complaint is that screens disagree about where things go.
 *
 * What the template adds over the bare piece is the PAGE's own half of the board: the title, the
 * one line under it that says what the screen is for, and the named create button beside them.
 *
 * ## 🔴 WHY THE CREATE BUTTON IS A PROP AND NOT A `label` STRING
 *
 * Decision 195 ruling 2: *«اسم الزرّ يقول فعله («+ مطالبة جديدة» لا «+ جديد»)، يكتبه المهندس من
 * الفعل»*. The word is per screen, written from the act — and the control is often not a bare
 * button at all: a reader without the permission must get NO control rather than one that
 * refuses (decision 182 ruling 6), so the caller passes `null`. A `createLabel: string` would
 * make "no control" unexpressible and invite every screen to pass «+ جديد».
 *
 * ## ⚠️ THE STRIP IS OPTIONAL AND THE TABLE IS NOT
 *
 * «leads · claims · policies · renewals» walk a path and show the strip; «employees · vendors ·
 * users · information assets» do not. Both are this template — `stages: []` draws no strip (see
 * `Pipeline`), so the two kinds of list differ in their DATA rather than in their layout.
 *
 * ## ⛔ WHAT IT DOES NOT DO
 *
 * It does not fetch, does not know a permission and writes no Arabic — every word arrives as a
 * prop, exactly as `Pipeline`, `Stepper` and `SidePanel` already take theirs. A template that
 * reached into the dictionary would decide wording for sixty screens at once.
 */

export interface ListPageProps extends DataAttributes {
  /** The screen's own name. */
  title: ReactNode;
  /**
   * ONE line saying what the screen is for.
   *
   * ⚠️ Not decoration. The walk found three screens a reader could not place at all — *«شاشة
   * الاصول المعلوماتية لشو شو فايدتها لاني مش عارفة استعملها»*, and «قنوات الدفع شاشتهم مش
   * مفهومة … فهمني اكثر عنها». A screen whose purpose is not on it is a screen nobody can use.
   *
   * ⚠️ OPTIONAL SINCE MESSAGE 70 §5, AND THE REASON IS A RULING RATHER THAN A CONVENIENCE.
   * **Decision 169 ruling 2 says `/invoices` has no intro paragraph** — «لا فقرة. الخانة
   * تُشال، لا تُملأ» — so a REQUIRED description made that screen's ruled shape
   * inexpressible, and the two ways out were both wrong: compose a paragraph she ruled against,
   * or pass an empty string, which is the empty cell message 57 reported and she closed.
   *
   * ⚠️ It also made this template NARROWER than the `PageHeader` it wraps, whose own
   * `description` has always been optional — a template that cannot express what its own
   * primitive can is a template that will be worked around.
   *
   * ⛔ Omitting it is a DECISION about a screen, not a default: every other caller passes one,
   * and a screen with no sentence saying what it is for is the defect the paragraph above records.
   */
  description?: ReactNode;
  /**
   * The named create control, or `null` where this reader may not create.
   *
   * ⛔ Never «+ جديد» — decision 195 ruling 2 wants the object named.
   */
  createAction: ReactNode;
  /**
   * Anything the screen shows BETWEEN its head and its list.
   *
   * ⚠️ ADDED FOR A MEASURED NEED RATHER THAN FOR GENERALITY, and the three callers are named so a
   * fourth has to justify itself: `/leads` and `/incidents` each render an action-failure banner
   * there (an act was refused — which is not the LOAD failing, so `Pipeline`'s own `loadError` is
   * the wrong slot and would say the wrong thing), and `/incidents` also puts its four figure tiles
   * there, which are four readings of the list below rather than a second screen.
   *
   * ⛔ IT IS NOT A SECOND CREATE FORM AND NOT A SECOND LIST. The whole point of this template is
   * that the data comes first and the create form opens in a panel; a form here would put it back
   * above the table, which is the defect `check:form-first-viewport` exists to refuse.
   */
  above?: ReactNode;
  /** Everything about the list itself. */
  list: Omit<PipelineProps, 'newAction'>;
}

export function ListPage({
  title,
  description,
  createAction,
  above,
  list,
  ...dataAttributes
}: ListPageProps) {
  return (
    <>
      {/*
        The create button lives in the PAGE header, not in the list's own head — which is the
        board's placement and the owner's instruction: *«يكون زي زر بأول الصفحة ع الطرف لما نضغطه
        تظهرلي شاشة الانشاء»*. `PageHeader` already puts its `actions` on the far edge with the
        title block taking the rest, so this needs no geometry of its own.

        ⟶ And `Pipeline` is therefore given NO `newAction`: two create buttons on one screen is
        decision 153 ruling 1's defect, and the type makes it unexpressible rather than merely
        discouraged — `Omit<PipelineProps, 'newAction'>` means a caller cannot pass one by
        mistake, so the header is the only home for it.
      */}
      <PageHeader
        title={title}
        description={description}
        actions={createAction}
        {...dataAttributes}
      />
      {above}
      <Pipeline {...list} />
    </>
  );
}
