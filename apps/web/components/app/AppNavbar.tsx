'use client';

import Link from 'next/link';
import { NotificationBell } from './NotificationBell';
import { OfficeSearch } from './OfficeSearch';
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../lib/auth/auth-context';
import { logout } from '../../lib/auth/auth-api';
import { useLanguage } from '../../lib/i18n/language-context';
import { initialsFrom } from '../../lib/i18n/initials';
import { ThemeToggle } from './ThemeToggle';
import { Breadcrumb } from './Breadcrumb';
import {
  avatarStyle,
  navbarStyle,
  profileDeptStyle,
  profileMenuItemStyle,
  profileMenuStyle,
  profileNameStyle,
  navbarOfficeStyle,
  profileDetailsStyle,
  profileSummaryStyle,
  navbarToggleActiveStyle,
  navbarToggleStyle,
  trailingGroupStyle,
} from './app.styles';

/*
 * The top bar: WHERE YOU ARE at the leading edge, controls at the trailing edge.
 *
 * Full width, ABOVE the sidebar rather than only over the content column.
 *
 * THE BRAND WENT BACK TO THE RAIL, and the note that used to stand here was right about the
 * reason it left: two brand marks stacked diagonally is what the alternative looks like. What
 * changed is that there is only ONE now, and the owner named its place — *"where the shell names
 * the application (the sidebar header, the login screen, the browser tab title)"* — which is also
 * the arrangement the approved reference screen uses: brand in the rail, where-you-are in the bar.
 * The organization's own name went with it, as the lockup's subtitle, so the office is named once
 * rather than twice.
 *
 * Leading/trailing rather than left/right throughout: the whole bar mirrors
 * under `dir="rtl"` for free, the same way `shellStyle`'s plain flex row
 * already mirrors the sidebar, with no per-element flipping.
 *
 * This is a SECOND <nav> landmark, so it carries its own accessible name.
 * Without one, `getByRole('navigation')` would be ambiguous between this and
 * the sidebar, for a screen-reader user as much as for a test.
 */
export function AppNavbar() {
  const router = useRouter();
  const { user, clearUser } = useAuth();
  const { language, setLanguage, t } = useLanguage();
  const menuRef = useRef<HTMLDetailsElement>(null);

  /*
   * 🔴 THE MENU DID NOT ALWAYS CLOSE ON ESCAPE, AND CI's FLAKE IS WHAT SAID SO — 25 December.
   *
   * `navbar.spec.ts:137` went FLAKY: «Expected: hidden, Received: visible» on the assertion after
   * `page.keyboard.press('Escape')`, 14 polls over five seconds. It is not a test fault.
   *
   * ## THE RACE, AND IT IS MESSAGE 77 ITEM 17's RECORDED `<details>` FAULT ONE LAYER OVER
   *
   *   1. Clicking `<summary>` opens the element NATIVELY and the browser then fires `toggle`
   *      ASYNCHRONOUSLY, which is where `setMenuOpen(true)` used to happen.
   *   2. The Escape listener was registered by an effect GATED on `menuOpen` (`if (!menuOpen)
   *      return`), so it did not exist until React had committed that state.
   *   3. ⟶ An Escape landing between the native open and React's commit met NO LISTENER, and the
   *      menu stayed open. ⛔ A plain `<details>` does not close on Escape by itself — only a
   *      top-layer popover does — so the listener was the whole mechanism.
   *
   * ⚠️ AND A SLOWER MACHINE IS WHAT MADE IT VISIBLE: the window is one React commit wide, which is
   * why it passed every local run and failed on a loaded CI runner.
   *
   * ## ⟶ THE DOM OWNS THE DISCLOSURE, WHICH IS THIS REPOSITORY'S OWN CONCLUSION
   *
   * `PermissionMatrix` reached it in message 77 item 17 and `SidePanel` states it too: the
   * listener is on `document`, it does not inspect React state, it reads the ELEMENT. ⟶ So the
   * listeners are registered ONCE, they ask `menuRef.current.open`, and they close by writing to
   * the element — which takes effect in the same task as the keystroke, with no commit in between.
   *
   * ⛔ AND `open={…}` IS GONE WITH `menuOpen`. A controlled `<details>` re-applies its prop on any
   * re-render landing between the browser's toggle and React's commit, which is the defect message
   * 77 bisected for three suspects — and nothing here needs the state: `<summary>` publishes
   * `aria-expanded` itself.
   */
  useEffect(() => {
    const close = (): void => {
      const el = menuRef.current;
      if (el) el.open = false;
    };
    const onPointerDown = (event: MouseEvent) => {
      if (!menuRef.current?.open) return;
      if (!menuRef.current.contains(event.target as Node)) close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (!menuRef.current?.open) return;
      close();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  if (!user) return null;

  const department =
    language === 'AR'
      ? (user.department?.nameAr ?? user.department?.name ?? null)
      : (user.department?.name ?? null);
  /* The office, by the same rule as the department one line up — see the note at its render. */
  const organizationName =
    language === 'AR'
      ? (user.organizationName?.ar ?? null)
      : (user.organizationName?.en ?? null);

  async function handleSignOut() {
    await logout();
    clearUser();
    router.push('/login');
  }

  return (
    <nav aria-label={t('navbarAria')} style={navbarStyle} data-app-navbar>
      <Breadcrumb />

      {/*
        THE OFFICE YOU ARE SIGNED IN TO — owner message 65 §3, moved here from the rail's brand
        lockup. `AppNav`'s own note records why.

        Resolved at RENDER by the reader's language, the same way the department below is and for
        the same reason: the server sends both forms and the caller is the one that knows which
        script it is drawing. Picking server-side would pin it to whatever language `me()` was
        fetched under.

        ⛔ NOTHING RENDERS WHEN THE FIELD IS ABSENT. An organization name is the one string in this
        bar a person reads as authoritative, so a placeholder would have the system assert
        something untrue about their employer.

        `<bdi>` because an Arabic office name beside a Latin breadcrumb is a bidi boundary, and
        without it the punctuation between them reorders.
      */}
      {organizationName ? (
        <bdi data-organization-name style={navbarOfficeStyle}>
          {organizationName}
        </bdi>
      ) : null}

      <OfficeSearch />

      <div style={trailingGroupStyle} data-navbar-trailing>
        {/* Item 1b landed: the reserved slot is a real button with a badge,
            exactly as the placeholder comment said it would become. */}
        <NotificationBell />

        <div
          role="group"
          aria-label={t('language')}
          style={{ display: 'flex', gap: 'var(--space-1)' }}
        >
          <button
            type="button"
            aria-pressed={language === 'AR'}
            onClick={() => setLanguage('AR')}
            style={
              language === 'AR' ? navbarToggleActiveStyle : navbarToggleStyle
            }
          >
            {t('switchToArabic')}
          </button>
          <button
            type="button"
            aria-pressed={language === 'EN'}
            onClick={() => setLanguage('EN')}
            style={
              language === 'EN' ? navbarToggleActiveStyle : navbarToggleStyle
            }
          >
            {t('switchToEnglish')}
          </button>
        </div>

        <ThemeToggle />

        <details ref={menuRef} style={profileDetailsStyle}>
          <summary style={profileSummaryStyle}>
            {/* Initials, not a photo: User carries no avatar column. The helper
                is script-aware — a [A-Z] match would render an empty circle for
                every Arabic name in the system. */}
            <span aria-hidden="true" style={avatarStyle}>
              {initialsFrom(user.fullName)}
            </span>
            <span style={{ display: 'grid', minWidth: 0 }}>
              <span style={profileNameStyle}>{user.fullName}</span>
              {department ? (
                <span style={profileDeptStyle}>{department}</span>
              ) : null}
            </span>
          </summary>

          <div style={profileMenuStyle}>
            <Link
              href="/settings/security"
              style={profileMenuItemStyle}
              /* Through the ELEMENT, like the two listeners above: a `setState` here would
                 re-open nothing but would put the close back on React's commit. */
              onClick={() => {
                if (menuRef.current) menuRef.current.open = false;
              }}
            >
              {t('secChangePasswordButton')}
            </Link>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              style={{
                ...profileMenuItemStyle,
                width: '100%',
                textAlign: 'start',
              }}
            >
              {t('signOut')}
            </button>
          </div>
        </details>
      </div>
    </nav>
  );
}
