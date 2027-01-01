'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { useLanguage } from '../../lib/i18n/language-context';
import { BRAND_NAME, BrandLockup, BrandMark, Icon, type IconName } from '../ui';
import { foldedIncludes, foldForSearch } from '../../lib/i18n/fold';
import {
  canReach,
  DEFAULT_NAV_ORDER,
  DESTINATION_GROUPS,
  HOME,
  NAV_ORDER_BY_ROLE,
  SECURITY,
  type Destination,
  type RoleNavOrder,
} from './destinations';
import { TextInput } from '../ui/Field';
import {
  getNavGroupServerSnapshot,
  getNavGroupSnapshot,
  setNavGroupOpen,
  subscribeNavGroups,
} from './nav-open-groups';
import {
  getRailCollapsedServerSnapshot,
  getRailCollapsedSnapshot,
  setRailCollapsed,
  subscribeRailCollapsed,
} from './nav-rail-collapsed';
import {
  navGroupButtonStyle,
  navGroupRegionInnerStyle,
  navGroupRegionOpenStyle,
  navGroupRegionStyle,
  chevronStyle,
  navLabelHiddenStyle,
  navLabelShownStyle,
  navLinkActiveStyle,
  navLinkStyle,
  navSearchInputStyle,
  navSearchStatusStyle,
  navSearchWrapStyle,
  brandStyle,
  navLinkLabelStyle,
  navScrollCollapsedStyle,
  navScrollStyle,
  railFootStyle,
  railStyle,
  railToggleLabelStyle,
  railToggleStyle,
  sidebarFooterStyle,
} from './app.styles';

/*
 * The primary navigation.
 *
 * Every item names the permission its own destination endpoint enforces, and
 * an item the signed-in user does not hold is NOT RENDERED. This is frontend
 * directive section 1 and MULTI-TENANCY-SPEC 10.4: if a role cannot do
 * something, the control does not exist on their screen — never render it and
 * let the page explain a 403 afterwards.
 *
 * That "render it and let the page 403" pattern is what this file used to do,
 * deliberately, with a comment saying a nav-level grid "would only duplicate
 * — and drift from — the seeded grid". The drift concern was real; the
 * conclusion was wrong. The fix is not to skip the check, it is to stop
 * hand-maintaining a second copy of the grid: user.permissions is the
 * server's OWN resolved set, returned by /auth/me from the same grid the API
 * enforces with, so there is nothing here to drift.
 *
 * The permission codes below were derived mechanically, not guessed — each is
 * what RequirePermissions on that route's own GET handler asks for.
 *
 * Two items carry NO permission and are always visible:
 *   - Home, which is a launcher and holds nothing privileged.
 *   - Security (in the footer), which is SELF-SERVICE MFA enrolment. It must
 *     never be gated: MfaRequiredGuard 403s every other screen until a user
 *     enrols, so hiding the one route that lets them enrol would lock out
 *     every role that does not hold the admin security-config.read — which is
 *     ten of the eleven.
 *
 * ---------------------------------------------------------------------------
 * WHY THE GROUPS LOOK LIKE THIS
 * ---------------------------------------------------------------------------
 * A broadly-permissioned role reaches a lot of this: a Branch/Department
 * Manager sees 43 of the 68 gated items, an Executive 36. Before this pass all
 * of them rendered at once, and two groups carried 25 of the Manager's 43 —
 * so the rail always scrolled and the header rows did no real work.
 *
 * Three structural edits, taken from the reviewed plan:
 *   - "Sales & clients" (13, the largest) split into New business / Clients /
 *     Policies. It was mixing three different jobs: winning work, servicing an
 *     existing book, and the policies themselves.
 *   - "Insights & reporting" (14) split into Dashboards / Performance &
 *     analysis — a screen you watch versus a question you go and answer.
 *   - "Claims" held exactly one item, an analytics screen, with no operational
 *     claims screen to sit beside. Dissolved into Performance & analysis.
 *
 * ONE taxonomy, filtered per role — never a per-role tree. A user holding two
 * roles still gets one coherent sidebar, and there is no second structure to
 * drift from the grid. What varies per role is ORDER; see
 * NAV_ORDER_BY_ROLE.
 *
 * Item order inside the six groups this pass did not restructure is left
 * exactly as it was, deliberately: re-sequencing groups nobody asked about
 * would bury the change that was actually reviewed.
 *
 * Deliberately NOT in scope here, and still open: directive section 5 wants a
 * sidebar of "major modules only", and 43 grouped entries are still 43
 * entries. Collapsing makes the rail usable; it does not make it short. The
 * prune that would — folding KYC queue into Customers, consolidating the
 * performance screens — moves PAGES, needs client sign-off on what merges, and
 * is tracked as a separate pass. See README section Known gaps.
 */

function matches(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(href + '/');
}

/** The first role THIS MAP declares that the user actually holds — so the
 *  result does not depend on the order /auth/me happens to return roles in.
 *  Anyone the map does not name gets `DEFAULT_NAV_ORDER`, which is the same
 *  sequence a Manager sees; nobody falls through to the declaration order. */
function navOrderFor(roles: readonly string[] | undefined): RoleNavOrder {
  if (roles?.length) {
    for (const [role, order] of Object.entries(NAV_ORDER_BY_ROLE)) {
      if (roles.includes(role)) return order;
    }
  }
  return DEFAULT_NAV_ORDER;
}

/** Position in `order`, or the end for anything the list does not name.
 *  Paired with a stable sort, so unnamed entries keep their relative order. */
function rankIn(order: readonly string[], value: string): number {
  const i = order.indexOf(value);
  return i === -1 ? Number.MAX_SAFE_INTEGER : i;
}

export function AppNav() {
  const pathname = usePathname();
  const { user } = useAuth();
  const { t, tPlural, language } = useLanguage();

  const canSee = (item: Destination) => canReach(user, item);

  const permitted = DESTINATION_GROUPS.map((group) => ({
    labelKey: group.labelKey,
    // Carried through BOTH projections, here and in `shownGroups`. A group that loses its icon
    // on the way to the render is a group whose links quietly stop having one, which is the
    // half a careless version forgets because the compiler only names one of the two.
    icon: group.icon,
    items: group.items.filter(canSee),
  })).filter((group) => group.items.length > 0);

  const roleOrder = navOrderFor(user?.roles);
  // Array.prototype.sort is stable, so a group the order omits keeps its
  // declaration position relative to the other omitted ones, and an item no
  // `hoist` names keeps its global position relative to the other unhoisted
  // ones.
  const hoist = roleOrder?.hoist;
  const withHoistedItems =
    hoist && hoist.length > 0
      ? permitted.map((group) => ({
          labelKey: group.labelKey,
          icon: group.icon,
          items: [...group.items].sort(
            (a, b) => rankIn(hoist, a.href) - rankIn(hoist, b.href),
          ),
        }))
      : permitted;

  const visibleGroups = roleOrder
    ? [...withHoistedItems].sort(
        (a, b) =>
          rankIn(roleOrder.groups, a.labelKey) -
          rankIn(roleOrder.groups, b.labelKey),
      )
    : withHoistedItems;

  // Longest matching href wins, so /customers/kyc-queue highlights "KYC
  // queue" only — not "Customers" as well. Computed over the VISIBLE set so a
  // hidden item can never claim the active state.
  const activeHref = [HOME, ...visibleGroups.flatMap((g) => g.items), SECURITY]
    .filter((item) => matches(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const activeGroupKey = visibleGroups.find((g) =>
    g.items.some((i) => i.href === activeHref),
  )?.labelKey;

  /*
   * Open/closed state, read from an external store rather than held in state.
   * See ./nav-open-groups.ts for why that is not a stylistic choice: a
   * `useState` initialiser reading localStorage is a hydration bug, and
   * adopting it in a mount effect is a lint error. The store's server snapshot
   * is empty, so SSR and the first client render agree, and the default below
   * applies until the user has actually toggled something.
   */
  const decisions = useSyncExternalStore(
    subscribeNavGroups,
    getNavGroupSnapshot,
    getNavGroupServerSnapshot,
  );
  /*
   * IS THE RAIL COLLAPSED (owner message 65 §3). Same mechanism, separate store — see
   * `./nav-rail-collapsed.ts` for why the boolean does not live inside the group record.
   */
  const collapsed = useSyncExternalStore(
    subscribeRailCollapsed,
    getRailCollapsedSnapshot,
    getRailCollapsedServerSnapshot,
  );

  const [query, setQuery] = useState('');
  // Folded, so whitespace-only is not a search — see lib/i18n/fold.ts for why
  // a raw `includes()` is the wrong test in Arabic.
  const searching = foldForSearch(query).length > 0;

  const shownGroups = searching
    ? visibleGroups
        .map((group) => ({
          labelKey: group.labelKey,
          icon: group.icon,
          items: group.items.filter((item) =>
            foldedIncludes(t(item.labelKey), query),
          ),
        }))
        .filter((group) => group.items.length > 0)
    : visibleGroups;

  const matchCount = shownGroups.reduce((n, g) => n + g.items.length, 0);

  /*
   * EVERY LINK CARRIES AN ICON, and the icon comes from the GROUP unless the destination overrides
   * it — see the note on `DestinationGroup.icon` for why that is 11 decisions rather than 84.
   *
   * It is `aria-hidden` inside the link, so the accessible name is the label alone. An icon beside
   * its own words is the owner's flyer language; an icon that announces itself would have a screen
   * reader read every nav item twice.
   */
  function renderLink(item: Destination, groupIcon?: IconName) {
    const isActive = item.href === activeHref;
    const icon = item.icon ?? groupIcon;
    const label = t(item.labelKey);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={isActive ? 'page' : undefined}
        /*
         * ⚠️ THE LINK CARRIES ITS NAME WHEN THE RAIL IS COLLAPSED, AND THAT IS THE HALF A
         * «hide the labels» CHANGE GETS WRONG.
         *
         * `navLabelHiddenStyle` takes the words out of the accessibility tree as well as off the
         * screen — deliberately, because an icon-only rail must not announce fifty words nobody
         * can see. So without this `aria-label` a collapsed rail would be sixty links whose
         * accessible name is the empty string, and the icon inside is already `aria-hidden`.
         *
         * ⛔ And it is set ONLY while collapsed: an `aria-label` that duplicates visible text is
         * a second name for the same thing, and the two drift.
         */
        aria-label={collapsed ? label : undefined}
        title={collapsed ? label : undefined}
        /* `.ws-nav-item` — `navLinkStyle` has carried `transition: background` since it was
           written, for a background change nothing ever made, and `--nav-item-hover` was a token
           declared for this and referenced by nothing. */
        className="ws-nav-item"
        style={isActive ? navLinkActiveStyle : navLinkStyle}
      >
        {icon ? <Icon name={icon} size={16} /> : null}
        <span
          style={
            collapsed
              ? { ...navLinkLabelStyle, ...navLabelHiddenStyle }
              : { ...navLinkLabelStyle, ...navLabelShownStyle }
          }
        >
          {label}
        </span>
      </Link>
    );
  }

  /*
   * THE CHEVRON'S CLOSED ROTATION, WHICH IS THE OPPOSITE SIGN IN ARABIC.
   *
   * `Icon`'s `chevron` is drawn pointing toward the inline-end in LTR (`m9 18 6-6-6-6`). Open is
   * 90deg — pointing DOWN at the items — in both directions. Closed must point toward the edge the
   * items will unfold FROM, which is the right edge in Arabic and the left in English.
   *
   * ⚠️ IT IS DECIDED HERE RATHER THAN IN CSS, and the old `<summary>` comment is why this is worth
   * a note: it argued that the browser's own disclosure marker *«points the correct way under
   * `dir="rtl"` with no work from us, which a hand-rolled chevron would not»*. That was true and
   * this is the work. ⛔ A `[dir="rtl"]` rule in `globals.css` would also have worked and would
   * have put one component's chevron into the global stylesheet.
   */
  const closedChevronDeg = language === 'AR' ? 180 : 0;

  /*
   * THE TOGGLE'S WORD, RESOLVED ONCE — it is read in three places (the accessible name, the
   * tooltip and the visible label) and they must never disagree about which act is on offer.
   *
   * ⚠️ IT IS HOISTED OUT OF THE JSX RATHER THAN REPEATED, and `check:hardcoded-english` is what
   * asked for that: a ternary of two quoted KEYS inside a JSX child reads to its matcher as two
   * English strings being rendered, and it failed by name on `navExpandRail`/`navCollapseRail`.
   * The matcher is right to be suspicious — a quoted literal in a JSX child usually IS untranslated
   * copy — so the answer is to put the choice where it belongs rather than to declare an exception.
   */
  const railToggleLabel = t(collapsed ? 'navExpandRail' : 'navCollapseRail');

  /*
   * 🔴 ON A PHONE THE MENU IS CLOSED BEHIND ONE BUTTON — decision 229, picture 3.
   *
   * Below the shell's 64rem breakpoint the rail stops being a column beside the page and becomes
   * a block ABOVE it, and it was drawn OPEN: every group and every link, so a reader at 390px
   * scrolled past the whole menu to reach the first line of the screen they had asked for.
   *
   * ⟶ One button in the rail's head, drawn only below the breakpoint (`globals.css`), and the
   *   links, the search box and the foot are not drawn until it is pressed.
   *
   * ⚠️ THE STATE IS «OPEN ON WHICH PAGE», NOT A BOOLEAN. Choosing a destination must close the
   * menu, and an effect that resets a flag on every pathname change is the `set-state-in-effect`
   * shape this repository keeps removing. Remembering the pathname it was opened ON makes the
   * menu closed on every other page with no effect at all.
   *
   * It is a real disclosure — it reveals its own content — so it carries `aria-expanded`, which
   * the collapse control below deliberately does not.
   */
  const [menuOpenOn, setMenuOpenOn] = useState<string | null>(null);
  const menuOpen = menuOpenOn === pathname;
  const menuLabel = t(menuOpen ? 'navCloseMenu' : 'navOpenMenu');

  return (
    <nav
      aria-label={t('navPrimaryAria')}
      style={railStyle(collapsed)}
      data-app-rail
      data-rail-collapsed={collapsed ? 'true' : 'false'}
      data-rail-menu-open={menuOpen ? 'true' : 'false'}
    >
      {/*
        THE BRAND, where the owner named it: *"where the shell names the application (the sidebar
        header, the login screen, the browser tab title)"*. That half is unchanged.

        🔴 THE OFFICE'S NAME HAS MOVED TO THE TOP BAR — owner message 65 §3: *«the top bar carries
        the office name (already on the wire), the user, the bell and the language»*.

        It was this lockup's SUBTITLE, under a note here saying it sat there *«rather than a second
        line in the top bar»*. ⚠️ That sentence was the ENGINEER's choice, not hers — what she had
        named was the sidebar header as where the shell names the APPLICATION — and §3 decides the
        part that was open.

        ⟶ AND THE COLLAPSE IS WHY IT IS THE RIGHT WAY ROUND. §3 also makes this rail collapse to
          icons, and a collapsed rail fades its words out: the office name would have disappeared
          exactly when the rail got narrow, which is the one string here a person reads as
          authoritative about who they are signed in to. In the top bar it is always there.

        ⛔ And it is not in BOTH places. One fact under two labels is what decision 153 ruling 1
        removed from the opportunity card, and a second copy here would drift the same way.
      */}
      {/*
        🔴 COLLAPSED, THE BRAND IS THE MARK ALONE — found by looking at item 18's own screenshot.
        `BrandLockup` renders the mark AND the wordmark, and a 56px rail cannot hold the words:
        they rendered at full width and spilled past the rail's edge onto the page. ⟶ The mark is
        what identifies the application at icon size, which is the whole convention a collapsed
        rail follows.
      */}
      <Link
        href="/"
        style={brandStyle}
        /*
         * ⚠️ SET ONLY WHILE COLLAPSED — the recorded trap, in my own hand. An `aria-label`
         * REPLACES an element's text rather than adding to it, so labelling this link
         * unconditionally renamed the brand link in the EXPANDED rail too: `navbar.spec.ts`
         * failed by name looking for the link called «وسيط 360», on a rail that was drawing it.
         * ⟶ Collapsed there is no text to replace, which is exactly when a label is needed —
         * the same rule `renderLink` twenty lines up already states for every destination.
         */
        aria-label={collapsed ? BRAND_NAME : undefined}
      >
        {collapsed ? <BrandMark size={28} /> : <BrandLockup />}
      </Link>
      <button
        type="button"
        className="ws-rail-menu"
        onClick={() => setMenuOpenOn(menuOpen ? null : pathname)}
        aria-expanded={menuOpen}
        data-rail-menu
      >
        <Icon name="menu" size={18} />
        <span>{menuLabel}</span>
      </button>

      {/*
        ⛔ AND THE SEARCH BOX IS NOT RENDERED WHILE COLLAPSED, which is the same finding one
        element down: it was a full-width `TextInput` squeezed into 56px, so the picture showed an
        empty white square with no placeholder and nothing a reader could use. ⚠️ Nothing is lost
        — the rail's own toggle is two rows below it and expands the rail, which is where the
        search is usable at all.
      */}
      {collapsed ? null : (
        <div style={navSearchWrapStyle} data-rail-search>
          <TextInput
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setQuery('');
            }}
            placeholder={t('navSearchPlaceholder')}
            aria-label={t('navSearchLabel')}
            style={navSearchInputStyle}
          />
          {searching ? (
            <div style={navSearchStatusStyle} aria-live="polite">
              {matchCount > 0
                ? tPlural('navSearchMatches', matchCount)
                : t('navSearchNoResults')}
            </div>
          ) : null}
        </div>
      )}

      {/*
        🔴 THE LINKS SCROLL, THE RAIL DOES NOT — owner decision 195, and the reason is in
        `app.styles.ts` beside `sidebarStyle`: the collapse control had been built in message 65
        §3 and was below the fold for every broadly-permissioned role, which is why her walk
        reports it as missing. This wrapper is the scroller, so the foot below it is always
        on screen.
      */}
      {/*
        🔴 A COLLAPSED RAIL FLOWS INTO AS MANY COLUMNS AS IT NEEDS — message 73 row 5, §0d:
        *«make the rail fit without scrolling for the broadest role»*. MEASURED in a browser for
        the broadest of the twelve seeded roles: 1678px of links in a 663px scroller. Fifty icons
        in one column is thirteen pixels a row.

        ⚠️ TWO STYLES RATHER THAN ONE WITH A FLAG, because the open rail is a flex COLUMN of groups
        and regions and the collapsed one is a GRID of icons — two layouts, not one layout with a
        parameter. `navScrollCollapsedStyle` spreads the shared half, so the scroll contract stays
        one declaration.
      */}
      {/*
        🔴 WALK 2 ROW 1 — «شريط التمرير الأبيض يغطي نصف كل أيقونة (ويندوز)».

        A user agent paints a scrollbar from the SYSTEM palette, so no inline style on this element
        could ever have reached it: the bar needs `::-webkit-scrollbar` on one engine and the
        standard `scrollbar-*` properties on the other, and a pseudo-element cannot be an inline
        style. ⟶ `globals.css`, where the reasoning and the 17px-of-56px measurement live.

        ⚠️ ON BOTH RAILS, not only the collapsed one. The bar was unreadable at 56px and is white
        on navy at every width, which is the same defect with only one of its two halves visible.
      */}
      <div
        className="ws-rail-scroll"
        style={collapsed ? navScrollCollapsedStyle : navScrollStyle}
        data-nav-scroll
      >
        {renderLink(HOME)}

        {/*
        🔴 COLLAPSED, EVERY DESTINATION IS AN ICON IN ONE COLUMN — owner decision 199 ruling 2:
        «the collapsed rail works like VS Code».

        WHAT IT DID INSTEAD was not «render nothing», which is what the picture looks like.
        `docs/message-72-shots/baseline-rail-collapsed.png` shows one icon for sixty destinations
        — and every destination WAS rendered, with its icon and its href. The labels were hidden
        with `opacity: 0; visibility: hidden`, which leaves them IN THE LAYOUT, so inside a 4.5rem
        column each wrapped to five or six lines and made its row about 200px tall. The column was
        roughly 3,600px long inside a 604px scroller. See `navLabelHiddenStyle` for the rest.

        ⟶ A group is a way of ORGANISING LABELS. With the labels gone there is nothing to
        organise, so the grouping is dropped and the icons flatten into one column, which is what
        VS Code's activity bar is. ⛔ Not «collapse opens every group»: that keeps the group
        headers' vertical space for words nobody can read.

        ⚠️ The name arrives on hover as a `title` and as the `aria-label` for a screen reader,
        both set by `renderLink` while collapsed — an expanded rail sets neither, because a label
        duplicating visible text is a second accessible name.
      */}
        {collapsed
          ? shownGroups.flatMap((group) =>
              group.items.map((item) => renderLink(item, group.icon)),
            )
          : null}

        {/*
        🔴 A BUTTON AND A REGION, NOT `<details>` — owner message 65 §3 asks for the groups to
        OPEN rather than appear, and a `<details>` cannot animate: its content is `display: none`
        while closed and no transition runs on `display`. `app.styles.ts` carries the full account
        beside `navGroupRegionStyle`, including what the change cost.

        Everything else about the behaviour is unchanged and deliberately so:
          · a query overrides collapse entirely, so a match is never hidden behind a closed group;
          · it is NOT an accordion — opening one group does not close another, because a manager
            genuinely works across Clients and Finance in one sitting;
          · a group with no recorded decision defaults to open when the current route is inside it.
      */}
        {/*
        ⚠️ THE GROUPED DISCLOSURE IS THE OPEN RAIL'S SHAPE ONLY. While collapsed the flat column
        above is what renders, so this would be a second copy of all sixty links in the DOM —
        duplicate `href`s, duplicate accessible names, and `getByRole('link')` resolving to two
        elements in every spec that addresses one.
      */}
        {collapsed
          ? null
          : shownGroups.map((group) => {
              const open =
                searching ||
                (decisions[group.labelKey] ??
                  group.labelKey === activeGroupKey);
              const regionId = `nav-group-${group.labelKey}`;
              const groupLabel = t(group.labelKey);
              return (
                <div key={group.labelKey} data-nav-group={group.labelKey}>
                  <button
                    type="button"
                    /*
                     * THE DISCLOSURE PATTERN, WRITTEN OUT. `<details>` inferred all three of these;
                     * a button has to say them.
                     */
                    aria-expanded={open}
                    aria-controls={regionId}
                    /*
                     * ⛔ NO `aria-label`, AND THE SUITE IS WHY.
                     *
                     * The first version named this control «{group} — show or hide its items». That is
                     * redundant with `aria-expanded`, which is the attribute whose whole job is to say
                     * open-or-closed — and it BROKE A TEST TWO SCREENS AWAY: `getByLabel` matches by
                     * SUBSTRING, so `getByLabel('To')` on the audit trail's date field resolved to
                     * three elements, because «Cus-TO-mer service» contains it. Eleven group buttons
                     * and eleven regions suddenly answered to any short label query in the product.
                     *
                     * ⟶ The accessible name is the group's own visible text, which is exactly what
                     *   `<summary>` gave it, and `aria-expanded` + `aria-controls` carry the rest.
                     */
                    /*
                     * ⛔ A PRESS WHILE SEARCHING RECORDS NOTHING. `open` is driven by the query then,
                     * and a toggle that came from the query is not user intent — recording it would
                     * overwrite the reader's real preferences with search state. The old `onToggle`
                     * had the same guard and for the same reason.
                     */
                    onClick={() => {
                      if (!searching) setNavGroupOpen(group.labelKey, !open);
                    }}
                    disabled={searching}
                    style={
                      collapsed
                        ? { ...navGroupButtonStyle, ...navLabelHiddenStyle }
                        : navGroupButtonStyle
                    }
                    data-nav-group-toggle={group.labelKey}
                  >
                    <span>{groupLabel}</span>
                    <Icon
                      name="chevron"
                      size={14}
                      style={chevronStyle(open ? 90 : closedChevronDeg)}
                    />
                  </button>
                  <div
                    id={regionId}
                    /*
                     * ⛔ NO `role="group"` AND NO NAME. A named region here is a second place the group's
                     * own word lives, and it answered `getByLabel` queries the same way the button did.
                     * The disclosure pattern is complete without it: the button says `aria-expanded`
                     * and points at this element with `aria-controls`.
                     */
                    style={open ? navGroupRegionOpenStyle : navGroupRegionStyle}
                    data-nav-group-region={group.labelKey}
                    data-open={open ? 'true' : 'false'}
                  >
                    {/*
                ⚠️ THE INNER WRAPPER IS WHAT MAKES `0fr` HIDE ANYTHING. A grid row of `0fr` gives
                its child no height, and without `overflow: hidden` on something the child still
                paints outside it.

                ⛔ AND THE LINKS STAY IN THE DOM WHILE THE GROUP IS CLOSED, which is the price of
                the animation and is stated: Tab would walk them. `inert` on the wrapper is what
                stops that — one attribute, and it takes the subtree out of the tab order and the
                accessibility tree together.
              */}
                    <div
                      style={navGroupRegionInnerStyle}
                      inert={!open ? true : undefined}
                    >
                      {group.items.map((item) => renderLink(item, group.icon))}
                    </div>
                  </div>
                </div>
              );
            })}
      </div>

      {/*
        THE PINNED FOOT. Everything above scrolls; these two never leave the screen.

        Identity and sign-out moved to the navbar's profile menu, which now
        shows the same name plus the department and owns the sign-out. Leaving
        a second copy here would be the duplicate-brand-mark problem again,
        one row down.

        The Security link stays. It is the SELF-SERVICE MFA enrolment route,
        deliberately ungated because MfaRequiredGuard 403s every other screen
        until a user enrols — and it is now reachable two ways, which for the
        one route that can strand a user is a feature rather than a duplicate.
      */}
      <div style={railFootStyle} data-rail-foot>
        <div style={sidebarFooterStyle}>{renderLink(SECURITY, 'lock')}</div>

        {/*
        THE COLLAPSE CONTROL (owner message 65 §3), at the foot of the rail where the design
        system's own `.ws-rail-toggle` sits.

        ⚠️ ITS NAME CHANGES WITH ITS STATE. Two dictionary keys rather than one, because the
        accessible name has to say what pressing it WILL do — a single «collapse» label would
        announce the wrong act half the time.

        ⛔ It carries no `aria-expanded`: that attribute describes a control that reveals its OWN
        related content, and this one changes the width of the thing it is inside. The two names
        are the state.
      */}
        <button
          type="button"
          onClick={() => setRailCollapsed(!collapsed)}
          aria-label={railToggleLabel}
          title={railToggleLabel}
          style={railToggleStyle}
          data-rail-toggle
        >
          <Icon
            name="chevron"
            size={16}
            /* Points at the edge the rail will move toward. Mirrors with the language, the same
             sign the group chevrons use. */
            style={chevronStyle(
              collapsed ? closedChevronDeg : closedChevronDeg + 180,
              true,
            )}
          />
          {/*
          🔴 THE WORDS ARE ON SCREEN NOW. The control had only a chevron, with «طيّ القائمة» in
          `aria-label` and `title` — so a sighted reader scanning the rail for it found nothing,
          which is what the walk reports. It fades with the rail exactly as a nav item's label
          does, leaving the chevron as the affordance in the narrow state.

          ⚠️ `aria-hidden` because the BUTTON already carries this text as its accessible name
          (`aria-label` above). Without it a screen reader would hear the name twice.
        */}
          <span style={railToggleLabelStyle(collapsed)} aria-hidden="true">
            {railToggleLabel}
          </span>
        </button>
      </div>
    </nav>
  );
}
