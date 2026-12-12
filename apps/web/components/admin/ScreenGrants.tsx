'use client';

import { useMemo, useState } from 'react';

import { Button } from '../ui';
import { useLanguage } from '../../lib/i18n/language-context';
import { permissionNameAr } from '../../lib/admin/permission-names';
import {
  grantScreen,
  pairsWithinScreen,
  revokeScreen,
  screenGrantState,
  screensWithCodes,
} from '../../lib/admin/screen-permissions';
import {
  screenGrantRowStyle,
  screenGrantListStyle,
  screenGrantNoteStyle,
  screenGrantCountStyle,
} from './screen-grants.styles';

/**
 * 🔴 OWNER DECISION 171 — «أعطِ الشاشة كاملة», ONE ROW PER SCREEN, WITH ITS REMOVAL BESIDE IT.
 *
 * ## ⛔ NOT ONE NEW ARABIC WORD EXCEPT HER OWN
 *
 *   * the trigger and each row's first button carry HER phrase, `roleScreenGrantAll`;
 *   * the removal is `rcScopeRemove` — «إزالة», a whole shipped word for exactly this act, read
 *     from its own key rather than copied;
 *   * the count is `roleMatrixSelectedCount` — «المحدَّد: {count} من {total}», the format this very
 *     screen already uses for «x of y selected», reused per row;
 *   * each screen's NAME is its own sidebar label, which is ratified;
 *   * the maker/checker line is SLICED at render from `dutySegIntro`, which already says it.
 *
 * ⚠️ So the only word written for this is the English half of her phrase, which is unruled.
 *
 * ## WHY A COUNT RATHER THAN THREE STATE WORDS
 *
 * «all / some / none» would need three Arabic words nobody has ratified, and the middle one is the
 * state that matters — a role holding four of a screen's six codes. `roleMatrixSelectedCount`
 * already says that in digits, on this screen, in her words.
 *
 * ## THE LINE UNDER THE CONTROL
 *
 * Her ruling: a maker/checker pair still needs two people at run time, and the control says so.
 * It renders ONLY on rows whose screen contains BOTH halves of a pair — a screen holding one half
 * cannot create the situation, and a line that appears everywhere is a line nobody reads.
 *
 * ⛔ IT IS NOT A WARNING AND NOT A REFUSAL. Granting both halves to a ROLE is correct: a role is
 * not a person. What the line says is what stays true afterwards — the api enforces it, with a
 * database CHECK constraint behind that.
 */
export function ScreenGrants({
  selected,
  onChange,
  disabled = false,
  instance,
}: {
  selected: ReadonlySet<string>;
  onChange: (next: Set<string>) => void;
  disabled?: boolean;
  /**
   * 🔴 WHICH OF THE TWO THIS IS, AND IT IS REQUIRED — CI ON `main` IS WHY.
   *
   * `RoleAdminScreen` mounts this component TWICE: once in the creation form, where the buttons
   * are correctly ENABLED because a new role is not a system role and no `disabled` is passed,
   * and once in the edit panel, where `disabled={editing.isSystem}`. Both publish the same
   * `screen-grants-list` and `screen-grants-toggle` hooks, so `getByTestId(…).last()` points at
   * whichever is last in the DOM — which depends on what is mounted at that moment.
   *
   * ⚠️ `roles.spec.ts`'s system-role test used `.last()` and read the CREATION form's button:
   * «Expected: disabled / Received: enabled», the locator resolving **14 times** to a stably
   * enabled control. It passed on this host and on the PR's own run, and failed all three attempts
   * on `main` — so it was never a slow render, it was the wrong element.
   *
   * ⛔ AND THIS FILE'S OWN HEADER HAD ALREADY PAID FOR THE SAME CLASS: «two matrices on one page
   * with the same `data-code` hooks — which broke three pre-existing tests with a strict-mode
   * ambiguity». That was fixed by sharing ONE component, which is right and is what left two
   * INSTANCES of it indistinguishable. ⟶ The instance names itself, and the prop is required so a
   * third caller must say which it is rather than inheriting a default.
   */
  instance: 'create' | 'edit';
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const screens = useMemo(() => screensWithCodes(), []);

  /**
   * «من يسجّل الإجراء لا يمكن أن يكون من يعتمده.» — sliced from `dutySegIntro` at RENDER.
   *
   * ⚠️ SLICED, NOT COPIED, so a reworded intro cannot leave two different sentences in the product
   * saying the same thing differently. The fallback is the whole intro rather than an invented
   * sentence: if the colon or the stop ever moves, the reader gets more context than they needed
   * instead of nothing.
   */
  const twoPeopleLine = useMemo(() => {
    const intro = t('dutySegIntro');
    /*
     * ⚠️ ONE COLON, NOT A LANGUAGE-DEPENDENT ONE. A first version wrote
     * `language === 'AR' ? ':' : ':'` — a ternary whose two branches are the SAME character,
     * which compiles, works, and tells a reader that Arabic uses a different colon. It does not:
     * Unicode has no separate Arabic colon, and both halves of `dutySegIntro` use U+003A.
     */
    const colon = intro.indexOf(':');
    if (colon === -1) return intro;
    const rest = intro.slice(colon + 1).trimStart();
    const stop = rest.indexOf('.');
    return stop === -1 ? rest : rest.slice(0, stop + 1);
  }, [t]);

  return (
    <div data-screen-grants={instance}>
      <Button
        type="button"
        variant="secondary"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        data-testid="screen-grants-toggle"
      >
        {t('roleScreenGrantAll')}
      </Button>
      {open ? (
        <ul style={screenGrantListStyle} data-testid="screen-grants-list">
          {screens.map((screen) => {
            const state = screenGrantState(selected, screen.href);
            const held = screen.codes.filter((c) => selected.has(c)).length;
            const name = screen.labelKey ? t(screen.labelKey) : screen.href;
            const pairs = pairsWithinScreen(screen.href);
            return (
              <li
                key={screen.href}
                style={screenGrantRowStyle}
                data-screen-grant={screen.href}
                data-screen-grant-state={state}
              >
                <span>{name}</span>
                <span style={screenGrantCountStyle}>
                  {t('roleMatrixSelectedCount', {
                    count: held,
                    total: screen.codes.length,
                  })}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={disabled || state === 'all'}
                  onClick={() => onChange(grantScreen(selected, screen.href))}
                  aria-label={`${name} — ${t('roleScreenGrantAll')}`}
                  data-testid={`screen-grant-${screen.href}`}
                >
                  {t('roleScreenGrantAll')}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={disabled || state === 'none'}
                  onClick={() => onChange(revokeScreen(selected, screen.href))}
                  aria-label={`${name} — ${t('rcScopeRemove')}`}
                  data-testid={`screen-revoke-${screen.href}`}
                >
                  {t('rcScopeRemove')}
                </Button>
                {pairs.length > 0 ? (
                  <p
                    style={screenGrantNoteStyle}
                    data-screen-grant-duty={screen.href}
                  >
                    {twoPeopleLine}{' '}
                    {pairs
                      .map(([maker, checker]) =>
                        maker === checker
                          ? permissionNameAr(maker)
                          : `${permissionNameAr(maker)} / ${permissionNameAr(checker)}`,
                      )
                      .join('، ')}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
