'use client';

import { useState } from 'react';
import { EmptyState, Note, PageHeader } from '../ui';
import { SettingsPage } from '../templates';
import { Button } from '../ui';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { pageStackStyle } from '../lead/lead.styles';
import {
  permissionRefusal,
  permissionRefusalAnyOf,
} from '../../lib/i18n/permission-refusal';
import { RoleAdminScreen } from './RoleAdminScreen';
import { UserAdminScreen } from './UserAdminScreen';
import { DutySegregationScreen } from './DutySegregationScreen';

/*
 * «المستخدمون والأدوار» — ONE PAGE FOR THREE SUBJECTS, owner message 70 §5: «merge users + roles +
 * duty segregation on ONE page».
 *
 * ## 🔴 WHAT IT REPLACES: THREE ROUTES AND 2,092 LINES
 *
 * `/settings/users` (605), `/settings/roles` (1,213) and `/settings/duty-segregation` (274) were
 * three separate pages, three nav destinations and three scrolls — for three questions about one
 * subject: who works here, what each of them may do, and which pairs of acts one person may not do
 * alone. Her walk's general complaint about this screen is «بدي اضل انززززززززل لتحت», and the
 * particular one is the merge.
 *
 * ## ⚠️ THREE ROUTES STILL EXIST, AND THAT IS DELIBERATE
 *
 * Each of the three paths renders this component with a different `initialTab`. ⛔ Not a redirect
 * and ⛔ not one route: the three have THREE DIFFERENT AUDIENCES (`user.manage`, `role.read`,
 * `duty-segregation.mode.declare` + `internal-controls.view`), so the nav must be able to offer a
 * reader the one they hold — and a single href would either hide the screen from two of the three
 * groups or highlight the wrong nav item for all of them. Every inbound link, every nav entry and
 * every spec `goto` keeps working unchanged.
 *
 * ## 🔴 AND THE TABS ARE GATED INDIVIDUALLY, WHICH IS THE WHOLE RISK OF A MERGE
 *
 * The three audiences barely overlap. A merged page gated on an ANY-OF would show a reader holding
 * one code three tabs, two of them empty beneath their own gate — which is decision 170's defect
 * arriving as a consequence of a layout change. ⟶ A tab is in the strip only where its reader
 * holds its code, and a reader holding none gets one refusal instead of a strip of three.
 *
 * ⚠️ AND THE PANELS THEMSELVES STILL CHECK. Every permission check inside the three screens is
 * untouched: this decides what is REACHABLE, and they decide what is usable once reached. A gate
 * that existed in one place and now exists in two is a gate that can disagree with itself, so the
 * tab list reads the SAME codes `screen-permission-sets.generated.ts` declares for the three
 * routes rather than a second opinion about them.
 *
 * ## ⛔ AND THE TITLE IS `usrUsersRoles`, NOT A NEW HEADING FOR THE WHOLE
 *
 * Decision 180 ruling 1: where a ratified string fits, use it rather than writing a second one.
 * «المستخدمون والأدوار» was the users screen's own title and it names the subject — separation of
 * duties IS a constraint on who may do what, so it is not a fourth subject sitting under a title
 * that excludes it. ⛔ And a title composed from the three tab labels would be decision 125's own
 * prohibition: her sentence assembled out of fragments of her other strings.
 *
 * ⚠️ The DESCRIPTION is the one sentence this screen needed and is registered under decision 191 —
 * the three panels' own intros each describe one third and none of them describes the page.
 */
type AccessTab = 'users' | 'roles' | 'duty';

export function AccessAdministration({
  initialTab,
}: {
  /** Which panel the route the reader arrived on is about. */
  initialTab: AccessTab;
}) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [tab, setTab] = useState<AccessTab>(initialTab);
  /* Owned HERE rather than in the child, because `SettingsPage.createAction` renders in the
   * shared head and the head belongs to the page that knows which tab is open. */
  const [creating, setCreating] = useState(false);

  /*
   * ⚠️ THE SAME CODES THE THREE ROUTES ARE GENERATED WITH, read from the screens they gate rather
   * than re-decided here. `/settings/duty-segregation` is an ANY-OF of two: the office
   * administrator declares the mode and Compliance, Executive and the external auditor read it,
   * which is the separation the api enforces.
   */
  const may: Record<AccessTab, boolean> = {
    users: hasPermission(user, 'user.manage'),
    roles: hasPermission(user, 'role.read'),
    duty:
      hasPermission(user, 'duty-segregation.mode.declare') ||
      hasPermission(user, 'internal-controls.view'),
  };

  const available = (['users', 'roles', 'duty'] as const).filter(
    (key) => may[key],
  );

  /*
   * 🔴 EACH PANEL'S OWN REFUSAL SENTENCE, AND THIS IS WHAT THE MERGE WOULD HAVE LOST.
   *
   * Before the merge, a reader who opened one of the three paths without its code met that
   * screen's own refusal — «`usrRefusalAct`», «`roleRefusalAct`», «`dutyModeRefusalAct`» — each
   * naming the act and the code. Two specs assert exactly that, and my first version of this
   * component silently moved such a reader to whichever panel they DID hold: the external auditor
   * asking for `/settings/users` landed on separation of duties with no word about the list they
   * had asked for.
   *
   * ⟶ So a fall-back SAYS SO. ⛔ And the refused panel is still not in the strip: rendering a tab
   * a reader may not open is the control-they-cannot-use the frontend directive forbids, so the
   * sentence goes above the panel rather than the tab into the strip.
   */
  const REFUSAL: Record<AccessTab, string> = {
    users: permissionRefusal(t, 'usrRefusalAct', 'user.manage'),
    roles: permissionRefusal(t, 'roleRefusalAct', 'role.read'),
    // ⚠️ `AnyOf`, because this panel has two readers and naming one of the codes would tell a
    // compliance officer to ask for the administrator's.
    duty: permissionRefusalAnyOf(t, 'dutyModeRefusalAct', [
      'duty-segregation.mode.declare',
      'internal-controls.view',
    ]),
  };

  /*
   * ⚠️ AND THE OPEN TAB FALLS BACK TO ONE THE READER HOLDS. A reader arriving at `/settings/users`
   * with `role.read` and no `user.manage` would otherwise land on a tab that is not in the strip —
   * an empty panel under a strip that does not mark anything selected. ⟶ The route still decides
   * where they START, and the permission decides whether that is possible.
   */
  const active = may[tab] ? tab : available[0];

  if (active === undefined) {
    /*
     * ⛔ ONE REFUSAL AND NOT THREE. Before the merge a reader holding none of the codes could not
     * reach any of the three routes at all; now one path can be opened without the others, so the
     * screen says once what it would otherwise say three times.
     *
     * ⚠️ `role.read` is the code NAMED, because it is the one that opens the subject this page is
     * titled after — and `permissionRefusal` is what turns it into her sentence.
     */
    /*
     * ⚠️ AND THE HEADING STAYS ON THE REFUSAL. A screen that refuses must still say WHICH screen
     * refused — `roles.spec.ts` asserts a level-1 heading here by name, and it is right to: a bare
     * sentence on an otherwise empty page does not tell a reader where they are.
     *
     * ⟶ And the sentence is the panel the ROUTE named, not always the roles one: a reader who
     * opened `/settings/users` holding nothing is told about users.
     */
    return (
      <main style={pageStackStyle}>
        <PageHeader
          title={t('usrUsersRoles')}
          description={t('accessAdminIntro')}
        />
        <EmptyState title={REFUSAL[initialTab]} />
      </main>
    );
  }

  /*
   * ⚠️ EACH PANEL'S OWN HEADING BECOMES ITS TAB LABEL — not the nav's word for it, which was my
   * first version and which would have changed shipped text for nothing.
   *
   * MEASURED: `roleHeading` and `navRoleAdmin` hold the IDENTICAL Arabic — «الأدوار والصلاحيات» —
   * and differ only in English, «Roles and permissions» against «Roles & permissions». Same for
   * `dutyModeHeading` and `navDutySegregation`, which are identical in BOTH languages. ⟶ So using
   * the nav's key would have renamed an English heading as a side effect of a layout change, which
   * is the one thing a layout change must not do.
   *
   * ⛔ The users panel is the exception and takes the nav's «المستخدمون»: its own title
   * `usrUsersRoles` is the PAGE's title now, so reusing it as a tab label would put the same words
   * twice in one viewport (decision 153 ruling 1).
   */
  const LABEL: Record<
    AccessTab,
    'navUserAdmin' | 'roleHeading' | 'dutyModeHeading'
  > = {
    users: 'navUserAdmin',
    roles: 'roleHeading',
    duty: 'dutyModeHeading',
  };

  /*
   * ⚠️ HOISTED, NOT A TERNARY IN THE JSX — `check:hardcoded-english` reads two quoted KEYS inside
   * a `t(...)` as two untranslated strings, which is the recorded class message 70 already paid
   * for with the rail's toggle label. ⛔ And declaring a row would be worse than wrong: that gate
   * says on every failure that a declared row is one of the owner's own backlog «each carrying a
   * meaning she has to decide», and a dictionary KEY is not a meaning anybody decides.
   *
   * ⛔ `duty` has no entry: that tab creates nothing, it DECLARES a mode, and the head renders no
   * control for it.
   */
  const CREATE_LABEL: Record<'users' | 'roles', TranslationKey> = {
    users: 'usrProvisionUser',
    roles: 'roleCreateHeading',
  };
  /* ⛔ `null` on the duty tab, which creates nothing — it DECLARES a mode. Derived here so the
   * render has one condition rather than a ternary inside a `t(...)`. */
  const createLabel = active === 'duty' ? null : CREATE_LABEL[active];

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('usrUsersRoles')}
        description={t('accessAdminIntro')}
        /*
         * ⛔ NO COUNTS. `SettingsPage`'s own docblock states the rule — «`count` is `null` where the
         * tab holds a FORM rather than a collection» — and two of these three are forms. A count on
         * the roles tab alone would make the other two look like they had nothing in them.
         */
        tabs={available.map((key) => ({
          key,
          label: t(LABEL[key]),
          count: null,
        }))}
        activeTab={active}
        /*
         * ⛔ CHANGING TAB CLOSES THE PANEL. The create form belongs to ONE tab, and a panel left
         * open across a switch is a form writing to a register the reader is no longer looking at
         * — the `/operational-pi-risk` finding, where the panel's own backdrop also covers the
         * strip it would have to be closed from.
         */
        onSelectTab={(key) => {
          setCreating(false);
          setTab(key as AccessTab);
        }}
        /*
         * 🔴 ONE CREATE CONTROL, AND ITS LABEL FOLLOWS THE OPEN TAB — owner decision 199 ruling 2,
         * item 8: «+ مستخدم جديد» on the users tab, «+ دور جديد» on roles.
         *
         * ⛔ NOT THREE BUTTONS IN ONE HEAD, two of which would create something the open tab does
         * not list. ⛔ And `null` on the duty tab, which creates nothing: it declares a MODE.
         *
         * ⛔ NO NEW ARABIC: `usrProvisionUser` («إنشاء المستخدم») and `roleCreateHeading` («إنشاء
         * دور») both already ship and both already name their object, which is what decision 195
         * ruling 2 asks of a create button.
         */
        createAction={
          createLabel === null ? null : (
            <Button
              onClick={() => setCreating(true)}
              data-access-create={active}
            >
              {t(createLabel)}
            </Button>
          )
        }
        tabStripLabel={t('usrUsersRoles')}
        data-access-tabs
      >
        {/*
         * ⚠️ THE PANEL THE ROUTE ASKED FOR, WHERE IT WAS REFUSED. Two facts and not one: this is
         * not yours, and here is what is. ⛔ A silent switch would make the URL a lie.
         */}
        {active !== initialTab ? (
          <Note tone="warning" role="alert" data-access-refused={initialTab}>
            {REFUSAL[initialTab]}
          </Note>
        ) : null}

        {active === 'users' ? (
          <UserAdminScreen
            creating={creating}
            onCloseCreate={() => setCreating(false)}
          />
        ) : null}
        {active === 'roles' ? (
          <RoleAdminScreen
            creating={creating}
            onCloseCreate={() => setCreating(false)}
          />
        ) : null}
        {active === 'duty' ? <DutySegregationScreen /> : null}
      </SettingsPage>
    </main>
  );
}
