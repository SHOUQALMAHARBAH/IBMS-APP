'use client';

import type { ReactNode } from 'react';

import { PageHeader } from '../ui/Card';
import { Tabs, type TabItem } from '../ui/Tabs';
import type { DataAttributes } from '../ui/data-attributes';
import { settingsMasterDetail, tabPanel } from './templates.styles';

/*
 * TEMPLATE 4 OF 4 — «قالب الإعدادات». Owner decision 195 ruling 1; the board is
 * `docs/design-system/templates/Settings.dc.html`.
 *
 * ## THE DEFECT IT EXISTS TO CLOSE
 *
 * Every settings screen in the walk draws the same complaint, and the security screen draws it
 * twice — once as a finding and once as a rule for the whole product:
 *
 *   *«شاشة الأمان الاقسام تحت بعض لازم الشخص ينزل لتحت كل ما بده يعمل شغلة بدنا تصميم سهل ثاني
 *   الها و سهلة الوصول للاقسام الي فيها. لكل النظام هاي الصفحة.»*
 *
 * — the sections are under one another, so a person scrolls for every single thing they want to
 * do; and *«لكل النظام هاي الصفحة»* makes that a standing instruction rather than one screen's
 * bug. The roles screen and the duty-segregation screen each get the same note
 * (*«تصميمها بيخزي بتعمل اكسباند لتحت ولازم انزل بالشاشة عشان اشوف ايش في تحت»*).
 *
 * ⟶ **Related settings are TABS across the top, and a list that drives a form is two PANES.**
 *
 * ## 🔴 AND IT IS WHY `users` AND `roles` BECOME ONE SCREEN
 *
 * The owner asked for that merge in full, with her reason:
 *
 *   *«بدنا نعمل تصميم ثاني الها و ندمج المستخدمين مع شاشة الادوار و الصلاحيات … اقدر لما افتح
 *   المستخدمين اعمل مستخدم و اسندله دور منشأ من قبل زي ماهو حاليا أو أنشأ دور من نفس الصفحة اضغط
 *   انشاء جديد ع الادوار و انشأه و انا بنفس الصفحة و اسنده للمستخدم»*
 *
 * — invite a user and create the role you are about to give them without leaving the page,
 * *«مش كل واحد بشاشة تحكي مش من نفس الخطوة»*. That is one screen with two tabs and a shared side
 * panel, which is what this template is.
 *
 * ## ⚠️ THE TAB STRIP IS THE SAME COMPONENT `RecordPage` USES
 *
 * `components/ui/Tabs.tsx`, not markup of its own. Two tab strips that look nearly alike is the
 * inconsistency the walk is about — and a reader who has learned what a tab looks like on a
 * record file should not have to learn it again in settings. ⟶ `check:raw-controls` is what
 * forced it: the second hand-rolled copy took the screen budget 406 → 408 and failed by name,
 * which is the gate catching duplication rather than a button.
 *
 * ## ⛔ WHAT IT DOES NOT DO
 *
 * It renders no form and knows no permission. A settings tab a reader may not use is NOT passed
 * in — decision 182 ruling 6 — so the absence is the caller's decision, made where the
 * permission is known.
 */

/**
 * One settings tab — the `Tabs` primitive's own type, re-exported rather than re-declared.
 *
 * `count` is `null` where the tab holds a FORM rather than a collection: a zero beside «الأمان»
 * is a measured claim about nothing, and the walk's own complaint is screens stating figures
 * nobody asked for.
 */
export type SettingsTab = TabItem;

export interface SettingsPageProps extends DataAttributes {
  title: ReactNode;
  /**
   * One line saying what this group of settings governs.
   *
   * 🔴 OPTIONAL, AND OMITTING IT IS A DECISION ABOUT A SCREEN — the same widening and the same
   * argument `ListPage.description` won under decision 169 ruling 2. Measured 2026-12-12:
   * `/settings/security` has NO intro in the dictionary and never had one, so a required field
   * left the ruled shape inexpressible and both ways out were wrong — compose a paragraph nobody
   * decided, or pass an empty string, which is the empty cell message 57 reported and the owner
   * closed.
   *
   * ⚠️ AND THE TEMPLATE WAS NARROWER THAN THE `PageHeader` IT WRAPS, whose own `description` has
   * always been optional. A template that cannot express what its own primitive can is a template
   * that gets worked around.
   *
   * ⛔ Every other caller passes one: omitting it stays a decision, not a default.
   */
  description?: ReactNode;
  /**
   * A control that belongs to the whole screen rather than to one tab — «+ دعوة مستخدم جديد».
   *
   * ⛔ Named after its act, never «+ جديد» (decision 195 ruling 2), and `null` where this reader
   * may not create.
   */
  createAction?: ReactNode;
  tabs: readonly SettingsTab[];
  activeTab: string;
  onSelectTab: (key: string) => void;
  /** Names the strip for a screen reader. */
  tabStripLabel: string;
  /** The active tab's content. */
  children?: ReactNode;
}

export function SettingsPage({
  title,
  description,
  createAction,
  tabs,
  activeTab,
  onSelectTab,
  tabStripLabel,
  children,
  ...dataAttributes
}: SettingsPageProps) {
  return (
    <>
      <PageHeader
        title={title}
        description={description}
        actions={createAction}
        {...dataAttributes}
      />

      {/*
       * 🔴 THE STRIP IS OPTIONAL, AND THAT IS THE SAME WIDENING `Pipeline`'s OWN STRIP NEEDED.
       *
       * Measured 2026-12-12 (message 70 §5): `/settings/email` is ONE settings subject — the
       * office's mailbox connection — shown as a status, a gap note and the controls that fix it.
       * A reader connecting a mailbox needs the status AND the controls in view, so tabs would be
       * wrong, and a strip of a SINGLE tab is a band of navigation over nothing to navigate.
       * `Pipeline` had exactly this defect with `stages: []`: «a bordered band containing an empty
       * `Stepper`, which is what every plain list adopting the piece would have worn above it».
       *
       * ⟶ So a settings screen with one subject is EXPRESSIBLE: `tabs: []` gets the shared head
       * and no strip. ⛔ A template that cannot express what a screen honestly is, is a template
       * that gets worked around — which is the argument `ListPage.description` already won.
       *
       * 🔴 AND THE TEST IS `> 0`, NOT `> 1`. My first version hid the strip for a SINGLE tab
       * too, and `access-administration.spec.ts` refused it — by name, on «a reader sees ONLY
       * the tabs their codes open». On a screen whose tabs are GATED, a reader holding one
       * code gets one tab, and that strip is exactly what tells them which panel they are on
       * and that there is no other. The empty case is the only one with nothing to navigate.
       */}
      {tabs.length > 0 ? (
        <Tabs
          tabs={tabs}
          active={activeTab}
          onSelect={onSelectTab}
          label={tabStripLabel}
          data-settings-tabs=""
        />
      ) : null}

      {children ? <div style={tabPanel}>{children}</div> : null}
    </>
  );
}

/**
 * The two-pane body for a settings tab where a LIST DRIVES A FORM — roles and their permissions,
 * the five BCP scenarios and the selected one's plan, retention categories and their schedule.
 *
 * ⚠️ IT IS A SEPARATE EXPORT RATHER THAN A `SettingsPage` MODE, because only some tabs are
 * master/detail: «الأمان» is one form and «المستخدمون» is one list. A mode flag on the page would
 * have to be per TAB, which is the caller's own state — so the caller composes the body it needs.
 *
 * ⛔ And the master pane is NOT a second navigation level. It selects a row; the tabs select a
 * subject. Nesting tabs inside tabs is how the «اكسباند لتحت» shape comes back wearing a grid.
 */
export function SettingsMasterDetail({
  master,
  detail,
  ...dataAttributes
}: {
  /** The list that drives the form. */
  master: ReactNode;
  /** The selected row's form, or the "nothing selected yet" state. */
  detail: ReactNode;
} & DataAttributes) {
  return (
    <div
      style={settingsMasterDetail}
      data-settings-master-detail
      {...dataAttributes}
    >
      <div>{master}</div>
      <div>{detail}</div>
    </div>
  );
}
