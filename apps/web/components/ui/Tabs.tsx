'use client';

import { useEffect, useRef, useState } from 'react';
import {
  tabButton,
  tabCount,
  tabGroup,
  tabGroupButton,
  tabGroupName,
  tabGroups,
  tabGroupTabs,
  tabStrip,
} from './tabs.styles';
import type { DataAttributes } from './data-attributes';

/*
 * THE COUNTED TAB STRIP — owner decision 195 rulings 1 and 2.
 *
 * ## WHY IT IS A PRIMITIVE AND NOT MARKUP IN THE TWO TEMPLATES THAT NEED IT
 *
 * `RecordPage` and `SettingsPage` both carry one, and they are the SAME strip: a reader who has
 * learned what a tab looks like on a customer's file should not have to learn it again in
 * settings. Two copies would have been two things to get wrong — and `check:raw-controls` is what
 * said so out loud, failing at 408 against a budget of 406 the moment the second copy landed. ⟶
 * One site, declared in that gate's `UI_SITES` with its reason, rather than two in the screens.
 *
 * ## 🔴 AN UNDERLINE, NOT A ROW OF PILLS — AND THAT IS THE BOARD'S SHAPE
 *
 * `components/record/RecordFileFrame.tsx`'s `CountedTabs` renders `Button variant="primary"` for
 * the active tab, which paints a filled brand-coloured block. With seven tabs that is seven
 * filled blocks competing with the ONE primary act in the header card above them, and decision
 * 182 ruling 5 says a record has one primary act. An underlined tab reads as navigation, which is
 * what it is. The approved board (`docs/design-system/templates/Record.dc.html`) draws it that
 * way: `border-bottom: 3px solid` on the selected one and nothing else.
 *
 * ## ⛔ WHY IT IS A BARE BUTTON ELEMENT AND NOT THE `Button` PRIMITIVE
 *
 * ⚠️ The element is named in WORDS above, not written out, because `check:raw-controls`
 * matches the opening tag as TEXT and counts a comment quoting it as a site. This file's
 * first version carried it in prose, so this one file contributed TWO sites and took the primitive
 * set's exact total to 13 against 12 — the fourth instance of that class here, and the one the
 * standing note warns about by name.
 *
 * Measured, and it is the same argument `CHROME_SITES` records for the rail: `Button`'s four
 * variants are all fills or a ghost for a CONTENT surface, and it owns its own padding, height,
 * radius and label layout. A tab is a transparent ground with a 3px rule on one edge and no
 * radius at all — so every one of those would have to be overridden, which is fighting the
 * primitive rather than using it. ⚠️ The difference from the rail's case is that the shape is no
 * longer undefined: the boards decision 195 ruling 1 adopts draw it, so this is a declared
 * design rather than an invention.
 *
 * ## WHAT IT WRITES: NOTHING
 *
 * Labels and the strip's accessible name are props. A primitive that reached into the dictionary
 * would decide wording for every tabbed screen at once.
 *
 * ⚠️ `role="tablist"` + `role="tab"` + `aria-selected` and NOTHING ELSE. There is deliberately no
 * `aria-controls`: that attribute must point at an element that EXISTS, and a tab panel rendered
 * only while its tab is active has no id to point at half the time — a dangling `aria-controls`
 * is worse than none, because a screen reader announces a relationship it cannot follow.
 */

/** One tab. */
export interface TabItem {
  key: string;
  label: string;
  /**
   * How many records the tab holds, or `null` for a tab that is not a collection.
   *
   * ⚠️ A ZERO IS RENDERED, and that is the opposite of the home screen's rule. There an empty
   * source is omitted because «0 things to do» is noise; on a file the count IS the information —
   * «this customer has no claim» is a fact the reader opened the file to learn. ⟶ What disappears
   * is the tab for a permission they lack, and those are two different absences.
   *
   * ⛔ `null` rather than `0` for a form tab: «0» beside «الأمان» is a measured claim about
   * nothing.
   */
  count: number | null;
  /**
   * The part of the record this tab belongs to. A strip whose tabs name one is drawn in groups —
   * every tab in sight on a wide screen, and one group at a time on a phone.
   */
  group?: string;
}

export interface TabsProps extends DataAttributes {
  tabs: readonly TabItem[];
  active: string | null;
  onSelect: (key: string) => void;
  /** Names the strip for a screen reader — «ملف العميل», «إعدادات المستخدمين والأدوار». */
  label: string;
  /** Names the row of groups a phone shows. Needed only where the tabs have groups. */
  groupsLabel?: string;
}

export function Tabs({
  tabs,
  active,
  onSelect,
  label,
  groupsLabel,
  ...dataAttributes
}: TabsProps) {
  const [opened, setOpened] = useState<string | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  // A strip wider than a phone slides, and a link may open a tab nobody pressed: the open one is
  // brought into it. ⛔ Not `scrollIntoView`, which slides the page round the strip as well.
  // Again whenever the width changes: a phone that is turned would hide it.
  useEffect(() => {
    const showOpenTab = () => {
      const box = strip.current;
      const tab = box?.querySelector('[aria-selected="true"]');
      if (!box || !tab || box.scrollWidth <= box.clientWidth) return;
      const outer = box.getBoundingClientRect();
      const inner = tab.getBoundingClientRect();
      if (inner.left < outer.left) box.scrollLeft += inner.left - outer.left;
      else if (inner.right > outer.right)
        box.scrollLeft += inner.right - outer.right;
    };
    showOpenTab();
    window.addEventListener('resize', showOpenTab);
    return () => window.removeEventListener('resize', showOpenTab);
  }, [active, tabs.length]);
  if (tabs.length === 0) return null;

  const button = (tab: TabItem) => {
    const selected = tab.key === active;
    return (
      <button
        key={tab.key}
        type="button"
        role="tab"
        aria-selected={selected}
        onClick={() => {
          setOpened(null);
          onSelect(tab.key);
        }}
        style={tabButton(selected)}
        data-tab={tab.key}
        data-tab-count={tab.count === null ? undefined : String(tab.count)}
      >
        {tab.label}
        {tab.count === null ? null : <span style={tabCount}>{tab.count}</span>}
      </button>
    );
  };

  const groups = [...new Set(tabs.flatMap((tab) => tab.group ?? []))];
  if (groups.length === 0) {
    return (
      <div
        ref={strip}
        role="tablist"
        aria-label={label}
        style={tabStrip}
        {...dataAttributes}
      >
        {tabs.map(button)}
      </div>
    );
  }

  // The group on show on a phone: the one just pressed, else the one the open tab is in.
  const shown =
    opened ?? tabs.find((tab) => tab.key === active)?.group ?? groups[0];
  return (
    <div style={tabGroups} data-tab-groups="" {...dataAttributes}>
      <div role="group" aria-label={groupsLabel ?? label} data-tab-group-row="">
        {groups.map((group) => (
          <button
            key={group}
            type="button"
            aria-pressed={group === shown}
            onClick={() => setOpened(group)}
            style={tabGroupButton(group === shown)}
            data-tab-group-open={group}
          >
            {group}
          </button>
        ))}
      </div>
      <div role="tablist" aria-label={label} data-tab-group-list="">
        {groups.map((group) => (
          <div
            key={group}
            style={tabGroup}
            data-tab-group={group}
            data-tab-group-shown={group === shown ? '' : undefined}
          >
            <span style={tabGroupName} data-tab-group-name="">
              {group}
            </span>
            <div style={tabGroupTabs}>
              {tabs.filter((tab) => tab.group === group).map(button)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
