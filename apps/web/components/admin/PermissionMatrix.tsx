'use client';

import { useMemo, useState } from 'react';
import {
  buildMatrix,
  codesOfRow,
  grantedInModule,
  type MatrixRow,
} from '../../lib/admin/permission-matrix';
import type { PermissionCatalogueEntry } from '../../lib/admin/role-admin-api';
import { useAuth } from '../../lib/auth/auth-context';
import { useLanguage } from '../../lib/i18n/language-context';
import { describePermission } from '../../lib/admin/permission-descriptions';
import {
  VERB_LABEL,
  familyDisplayName,
  permissionDisplayName,
  permissionSearchHaystack,
} from '../../lib/admin/permission-names';
import {
  matrixCountStyle,
  matrixDescriptionStyle,
  matrixDismissNewStyle,
  matrixModuleStyle,
  matrixNameStyle,
  matrixNewBadgeStyle,
  matrixRowStyle,
  matrixSearchStyle,
  matrixSectionAllStyle,
  matrixSummaryStyle,
  matrixVerbStyle,
} from './admin.styles';

/**
 * The permission matrix, shared by role CREATION and role editing.
 *
 * One component because choosing what a role may do is the same act whether the role exists yet or
 * not — and because the collapsed view, the search, and the five-state rows are the parts most
 * likely to drift if written twice.
 *
 * ## What a person sees first
 *
 * 186 permissions do not fit on a screen and nobody reads 159 lines to answer "what can this role
 * do?". So the matrix opens COLLAPSED to the 12 modules, each showing how many of its permissions
 * this role holds (`الالتزام والمخاطر — 3 / 21`), above a permanent total. A module expands to its
 * rows; search filters across every module at once and expands what matches, so finding one
 * permission never requires knowing which module owns it.
 *
 * ## Five states, and only where they mean something
 *
 * The shape comes from `buildMatrix`, which derives it from the catalogue at render time — the rule
 * is two-or-more CRUD verbs in a family, and `permission-matrix.test.ts` pins the resulting shape
 * against the live 186 codes so adding a permission fails a test instead of silently changing this
 * screen. A family that has read/create/update and no delete shows three states, not five with one
 * that grants a code the catalogue does not contain.
 */
export function PermissionMatrix({
  catalogue,
  selected,
  onChange,
  disabled = false,
  onDismissNew,
  findCode,
}: {
  catalogue: readonly PermissionCatalogueEntry[];
  selected: ReadonlySet<string>;
  onChange: (next: Set<string>) => void;
  disabled?: boolean;
  /**
   * 🔴 A PERMISSION THE READER ARRIVED LOOKING FOR — WALK 2 ROW 47.
   *
   *   > «وزِّع الصلاحية» يفتح شاشة الأدوار ولا يقول أي صلاحية جديدة ولا أين»
   *
   * The notice names the permission and then dropped the reader into two hundred and forty-two
   * codes. ⟶ The code arrives as `?permission=` on the url and lands here as the matrix's opening
   * SEARCH TERM, which is this component's own mechanism for showing one row: a query forces its
   * module open «because a result must reveal what it matched», and the revealed row carries the
   * permission's Arabic NAME rather than its code.
   *
   * ⛔ A SEARCH AND NOT A SELECTION — nothing is ticked and nothing is granted. Decision 131's
   * whole point is that an arrived permission is the office's to decide on.
   *
   * ⚠️ AND IT SEEDS THE BOX THE READER CAN THEN CLEAR. A filter the reader cannot see or undo is
   * the «screens that wait for me to do something» class; this one is visibly in the search field
   * from the first paint.
   */
  findCode?: string;
  /**
   * OWNER DECISION 134 — clears the «جديدة» mark without granting the code.
   *
   * OPTIONAL, and absent means the button does not render at all rather than rendering inert.
   * `frontend-ux-directive.md`: a control a role cannot use does not exist on their screen, and
   * the route is gated on `role.update` — so the caller passes this only when the reader holds
   * it. The create form passes nothing: it is reached on `role.create`, which is a different
   * grant, and a button that 403s is worse than no button.
   */
  onDismissNew?: (code: string) => void | Promise<void>;
}) {
  const { t, language } = useLanguage();
  /*
   * 🔴 WALK 2 ROW 47 — the arriving code IS the opening query. ⚠️ The initialiser runs once,
   * which is what lets the reader clear or change it afterwards; a `useEffect` syncing it back
   * would make the box un-clearable.
   */
  const [query, setQuery] = useState(findCode ?? '');
  /*
   * 🔴 THERE IS NO `open` STATE ANY MORE, AND REMOVING IT IS THE FIX — 22 December.
   *
   * This held `useState<Set<string>>` and rendered `<details open={isOpen}>`, syncing back from
   * `onToggle`. ⛔ That is a race the component cannot win: **`toggle` is an ASYNCHRONOUS event**.
   * The browser opens the element, and the `toggle` event is queued — so ANY re-render that
   * lands in between re-applies `open={false}` and snaps the module shut before React is ever
   * told it was opened.
   *
   * ⚠️ AND A PARENT RE-RENDER ON THE SAME CLICK IS ORDINARY. Walk finding A24 gave the English
   * name field an `onBlur`, and clicking a module header BLURS it — so expanding a module after
   * touching that box stopped working entirely. ⟶ Isolated by bisection: pre-A24
   * `RoleCreateForm` + this component = pass; A24 with only its `onBlur` removed = pass.
   *
   * ⛔ IT WAS NOT A TEST ARTIFACT. A reader who types a name and then opens a module meets
   * exactly this, and nothing in the product told anyone.
   *
   * ⟶ The DOM owns a `<details>` the reader toggles, which is what `<details>` is for. React
   *   forces `open` ONLY while a search is running, because a result must reveal what it
   *   matched; with no query the attribute is `undefined` and React leaves the element alone.
   */

  const { user } = useAuth();
  const ofTheProvider = user?.organizationType === 'PROVIDER';
  const modules = useMemo(
    () => buildMatrix(catalogue, ofTheProvider),
    [catalogue, ofTheProvider],
  );
  const normalisedQuery = query.trim().toLowerCase();

  /** Stored description per code, so the explanation line can be looked up without rescanning. */
  const stored = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of catalogue) map.set(entry.code, entry.description);
    return map;
  }, [catalogue]);

  /*
   * SEARCH MATCHES WHAT THE READER CAN SEE, and the code as well.
   *
   * It matched the CODE alone, which was serviceable while the code was what the row rendered.
   * Once decision 127's names ship, an administrator typing «مطالبات» into a screen full of
   * Arabic would have found nothing, because the only thing being matched was `claim.read` —
   * a search over text that is no longer on the page.
   *
   * The code stays matchable deliberately: it is what a support conversation names, and nothing
   * is lost by keeping a haystack wider than the page. The DESCRIPTION is matched too, because
   * it is rendered beneath the name and a reader who can see a word expects to find it.
   */
  const visible = useMemo(() => {
    if (!normalisedQuery) return modules;
    return modules
      .map((m) => ({
        ...m,
        rows: m.rows.filter((row) => {
          const family =
            row.kind === 'crud'
              ? familyDisplayName(row.family, language).toLowerCase()
              : '';
          return (
            family.includes(normalisedQuery) ||
            codesOfRow(row).some((code) =>
              permissionSearchHaystack(
                code,
                language,
                describePermission(code, language, stored.get(code)),
              ).includes(normalisedQuery),
            )
          );
        }),
      }))
      .filter((m) => m.rows.length > 0);
  }, [modules, normalisedQuery, language, stored]);

  const totalGranted = catalogue.reduce(
    (n, p) => (selected.has(p.code) ? n + 1 : n),
    0,
  );

  /** The line under a checkbox. `null` when there is nothing honest to show yet. */
  const explain = (code: string) =>
    describePermission(code, language, stored.get(code));

  /**
   * OWNER DECISION 131 — the codes this office has not decided on yet, marked «جديدة» in green.
   *
   * PER OFFICE, computed by the api against this office's own `createdAt`, its own grants and
   * its own dismissals. The same catalogue row is marked for one office and not for another,
   * which is the whole point: «احنا ما النا دخل» — the decision is the office's.
   */
  const newCodes = useMemo(
    () => new Set(catalogue.filter((e) => e.isNew).map((e) => e.code)),
    [catalogue],
  );

  /**
   * The code whose mark is being cleared right now, so the button cannot be pressed twice.
   *
   * ONE code rather than a boolean: several rows can carry the mark at once, and a shared flag
   * would disable every other row's button while one request is in flight.
   */
  const [dismissing, setDismissing] = useState<string | null>(null);

  async function dismiss(code: string) {
    if (!onDismissNew || dismissing !== null) return;
    setDismissing(code);
    try {
      await onDismissNew(code);
    } finally {
      /*
       * ALWAYS cleared, including on a refusal. A button left permanently disabled after one
       * failed request is a dead control on a screen whose whole subject is what a person may do.
       * The caller owns the error message; this owns only the double-press.
       */
      setDismissing(null);
    }
  }

  function apply(codes: string[], on: boolean) {
    const next = new Set(selected);
    for (const code of codes) {
      if (on) next.add(code);
      else next.delete(code);
    }
    onChange(next);
  }

  function renderRow(row: MatrixRow) {
    if (row.kind === 'toggle') {
      const line = explain(row.code);
      return (
        <label key={row.code} style={matrixRowStyle}>
          <input
            type="checkbox"
            data-code={row.code}
            checked={selected.has(row.code)}
            disabled={disabled}
            onChange={(e) => apply([row.code], e.target.checked)}
          />
          <span>
            {/* 🔴 OWNER DECISION 127 (2026-11-03) — NO PERMISSION CODE IS EVER SHOWN TO A USER.
                Every permission carries a short plain Arabic NAME, sliced from its own shipped
                Arabic description, and the code stays inside the system as a reference: on
                `data-code` for the tests, matched by search, never rendered. An office manager
                handing out `rfq.read` is being asked to grant something they cannot read.

                BUILT in message 50, from the 196 ratified names in `lib/admin/permission-names.ts`
                — this site, the family header below, the two on `settings/roles/page.tsx`, the six
                refusal templates and the nine Arabic texts that wrote a code inside a sentence.

                ⛔ ENGLISH STILL RENDERS THE CODE, and that is an empty cell rather than a choice:
                every ratified name is Arabic and no decision says what an English reader sees.
                `permissionDisplayName` is where that branch lives. */}
            {/* ⛔ NO `data-code` HERE: the checkbox above already carries it, and a second one
                on this element makes `[data-code="x"]` match twice — a Playwright strict-mode
                violation in the specs that check a box by its code. */}
            {/* 🔴 THE FINAL WALK §ب-١ — ORDINARY TEXT IN ARABIC, `<code>` IN ENGLISH.
                A ratified Arabic NAME is not an identifier, and a monospace family chosen for
                Latin identifiers renders Arabic letter by letter with its joins lost. In English
                this still prints the CODE, so there the element is right as it was. */}
            {language === 'AR' ? (
              <span style={matrixNameStyle} data-permission-name={row.code}>
                {permissionDisplayName(row.code, language)}
              </span>
            ) : (
              <code>{permissionDisplayName(row.code, language)}</code>
            )}
            {/* 🔴 OWNER DECISION 131 — «معلم عليها بالاخضر ع انها جديدة».
                A permission this office has not decided on: it arrived after the office was
                created, no role here holds it, and nobody here has ruled on it. Granting it to
                any role, or dismissing it, clears this — in THIS office only.

                The word is «جديدة», hers (decision 131 §1, listed again in decision 133), and
                green is hers too. `aria-label` carries the same word rather than a different
                one, so a screen-reader user is told what the colour tells everyone else. */}
            {newCodes.has(row.code) ? (
              <span
                style={matrixNewBadgeStyle}
                data-new-permission={row.code}
                aria-label={t('roleMatrixNewBadge')}
              >
                {t('roleMatrixNewBadge')}
              </span>
            ) : null}
            {/* OWNER DECISION 134 — «إزالة علامة جديدة», and it is the OTHER half of decision 131.
                «يعطيها لدور، أو يقرّر فيها»: the administrator either grants the code (the checkbox
                beside this) or rules on it without granting (this). Both clear the mark; only one
                of them hands anybody a capability, which is why the route is NOT a grant.

                Rendered only beside a marked code, and only when the caller supplied the handler.
                `type="button"` because the matrix sits inside the create <form> — a bare <button>
                there submits it, which would create a role as a side effect of clearing a mark. */}
            {newCodes.has(row.code) && onDismissNew ? (
              <button
                type="button"
                style={matrixDismissNewStyle}
                data-dismiss-new={row.code}
                disabled={dismissing === row.code}
                onClick={() => void dismiss(row.code)}
              >
                {t('roleMatrixDismissNew')}
              </button>
            ) : null}
            {/* One short line BENEATH the name, not appended to it: the owner's finding is that a
                code is not an explanation, and a description crammed onto the same line after an
                em-dash reads as part of the identifier. */}
            {line ? (
              <span style={matrixDescriptionStyle} data-describes={row.code}>
                {line}
              </span>
            ) : null}
          </span>
        </label>
      );
    }

    const all = codesOfRow(row);
    const every = all.every((c) => selected.has(c));
    return (
      <div
        key={row.family}
        style={matrixRowStyle}
        data-crud-family={row.family}
      >
        {/* OWNER DECISION 127 — the family's own ratified name (annex 144 §٢), with its verbs
            rendered as the checkbox labels beside it. That is «الاسم · الفعل» as decision 156's
            own example reads it: «أدوار المكتب» وتحتها «عرض · إنشاء · تعديل · تعطيل».
            `data-crud-family` keeps the family string for the tests. */}
        {/* Same as the toggle row above: the family's ratified Arabic name is text, and the
            English half still renders an identifier. */}
        {/*
          🔴 WALK FINDING A24 — THE SUBJECT CARRIES AN ID, SO EVERY CHECKBOX BESIDE IT IS NAMED.
          ════════════════════════════════════════════════════════════════════════════════════

          Each verb box is wrapped in a `<label>` whose text is the verb alone — «عرض», «إنشاء»
          — so a reader using a screen reader hears «عرض» dozens of times down the screen with
          nothing saying of WHAT, and the grant they are about to make is the one fact the
          control does not state.

          ⛔ AND NO PHRASE IS COMPOSED. Joining the family's name to the verb would be
          «عرض الفرص» — the exact join decision 125 forbids and message 74 had to put back to
          the owner before it could ship. ⟶ `aria-labelledby` names the two ELEMENTS and lets
          the browser read them in order, so the accessible name is her two ratified words side
          by side and not a third string an engineer wrote.
        */}
        {language === 'AR' ? (
          <span
            id={`perm-family-${row.family}`}
            style={matrixNameStyle}
            data-permission-family-name={row.family}
          >
            {familyDisplayName(row.family, language)}
          </span>
        ) : (
          <code id={`perm-family-${row.family}`}>
            {familyDisplayName(row.family, language)}
          </code>
        )}
        <span style={matrixVerbStyle}>
          {/* Full is a convenience over the same codes, never a separate grant — so a role can never
              hold "full" while missing one of the codes it is supposed to mean. */}
          <label>
            <input
              type="checkbox"
              data-verb="full"
              /* Walk finding A24 — the family, then the verb, read in that order. */
              aria-labelledby={`perm-family-${row.family} perm-verb-full-${row.family}`}
              checked={every}
              disabled={disabled}
              onChange={(e) => apply(all, e.target.checked)}
            />
            <span id={`perm-verb-full-${row.family}`}>{t('roleVerbFull')}</span>
          </label>
          {Object.entries(row.codes).map(([verb, code]) => (
            <label key={code} title={explain(code) ?? undefined}>
              <input
                type="checkbox"
                data-code={code}
                data-verb={verb}
                /* Walk finding A24 — «{the family} {the verb}», read from the two elements
                   rather than written as one string. */
                aria-labelledby={`perm-family-${row.family} perm-verb-${code}`}
                checked={selected.has(code)}
                disabled={disabled}
                onChange={(e) => apply([code], e.target.checked)}
              />
              <span id={`perm-verb-${code}`}>
                {t(VERB_LABEL[verb] ?? 'roleVerbOther')}
              </span>
            </label>
          ))}
        </span>
        {/* Each state of a CRUD family means something different to a person, so each gets its own
            line rather than one line for the family. Rendered only where a description exists, so a
            missing line is visibly missing instead of silently absent. */}
        {Object.values(row.codes).some((code) => explain(code)) ? (
          <span style={{ flexBasis: '100%' }}>
            {Object.entries(row.codes).map(([verb, code]) => {
              const line = explain(code);
              return line ? (
                <span
                  key={code}
                  style={matrixDescriptionStyle}
                  data-describes={code}
                >
                  {t(VERB_LABEL[verb] ?? 'roleVerbOther')}: {line}
                </span>
              ) : null;
            })}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div data-permission-matrix>
      <p style={matrixSummaryStyle} data-matrix-summary>
        {t('roleMatrixSummary', {
          granted: totalGranted,
          total: catalogue.length,
        })}
      </p>

      <label style={{ display: 'block' }}>
        <span>{t('roleMatrixSearchLabel')}</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={matrixSearchStyle}
          data-matrix-search
        />
      </label>

      {visible.length === 0 ? (
        <p role="status">{t('roleMatrixNoMatch')}</p>
      ) : null}

      {visible.map((moduleEntry) => {
        // A search result opens what it matched: making someone expand a module to see the row they
        // just searched for is the same as not finding it.
        const isOpen =
          normalisedQuery.length > 0 || undefined;
        return (
          <details
            key={moduleEntry.module}
            open={isOpen}
            style={matrixModuleStyle}
            data-module={moduleEntry.module}
          >
            <summary>
              {t(MODULE_LABEL[moduleEntry.module] ?? 'roleModuleOther')}
              <span
                style={matrixCountStyle}
                data-module-count={moduleEntry.module}
              >
                {grantedInModule(moduleEntry, selected)} /{' '}
                {moduleEntry.codes.length}
              </span>
            </summary>
            {/* SECTION-level select-all, which the owner expected the row-level "الكل" to be. It
                covers every permission in the section, five-state families included.
                INSIDE the section rather than in its `summary`: `summary` is itself an interactive
                disclosure control, so a checkbox within it nests interactive controls — axe flagged
                76 nodes for exactly that, and it also made the disclosure's own click target depend
                on where the label happened to end. */}
            <label
              style={matrixSectionAllStyle}
              data-select-all-label={moduleEntry.module}
            >
              <input
                type="checkbox"
                data-select-all={moduleEntry.module}
                checked={
                  grantedInModule(moduleEntry, selected) ===
                  moduleEntry.codes.length
                }
                disabled={disabled}
                ref={(el) => {
                  if (!el) return;
                  // Partly granted reads as neither on nor off, which is the truth and stops the box
                  // from claiming the section is empty when it is half full.
                  const granted = grantedInModule(moduleEntry, selected);
                  el.indeterminate =
                    granted > 0 && granted < moduleEntry.codes.length;
                }}
                onChange={(e) => apply(moduleEntry.codes, e.target.checked)}
              />
              {t('roleSelectAllInSection')}
            </label>
            {moduleEntry.rows.map(renderRow)}
          </details>
        );
      })}
    </div>
  );
}

/** The 12 `Permission.module` values, named in both languages. Keyed by the stored value so a new
 *  module shows a generic heading rather than crashing. */
export const MODULE_LABEL: Record<
  string,
  | 'roleModuleAdmin'
  | 'roleModuleClaims'
  | 'roleModuleCommercial'
  | 'roleModuleCompliance'
  | 'roleModuleCustomer'
  | 'roleModuleCustomerService'
  | 'roleModuleFinance'
  | 'roleModuleInsuranceOps'
  | 'roleModuleReporting'
  | 'roleModulePdpl'
  | 'roleModuleSla'
  | 'roleModuleSupporting'
  | 'roleModuleInsurerPortal'
> = {
  admin: 'roleModuleAdmin',
  claims: 'roleModuleClaims',
  'commercial-front-office': 'roleModuleCommercial',
  'compliance-risk': 'roleModuleCompliance',
  customer: 'roleModuleCustomer',
  'customer-service': 'roleModuleCustomerService',
  finance: 'roleModuleFinance',
  'insurance-operations': 'roleModuleInsuranceOps',
  'management-reporting': 'roleModuleReporting',
  pdpl: 'roleModulePdpl',
  sla: 'roleModuleSla',
  'supporting-operations': 'roleModuleSupporting',
  // MODULE 19 — the seven codes of an insurance company. Without this line a company's own role
  // screen would head its one real family «أخرى».
  'insurer-portal': 'roleModuleInsurerPortal',
};
