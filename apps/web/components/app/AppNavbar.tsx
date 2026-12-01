'use client';

import Link from 'next/link';
import { NotificationBell } from './NotificationBell';
import { useEffect, useRef, useState } from 'react';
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
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    // Subscribing to something outside React and closing on its events — the
    // shape `react-hooks/set-state-in-effect` explicitly allows, because the
    // setState happens in the callback rather than in the effect body.
    const onPointerDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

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
    <nav aria-label={t('navbarAria')} style={navbarStyle}>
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

      <div style={trailingGroupStyle}>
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

        <details
          ref={menuRef}
          open={menuOpen}
          onToggle={(e) => setMenuOpen(e.currentTarget.open)}
          style={{ position: 'relative' }}
        >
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
              onClick={() => setMenuOpen(false)}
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
