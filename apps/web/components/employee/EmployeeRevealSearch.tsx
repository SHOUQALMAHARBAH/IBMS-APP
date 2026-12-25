'use client';

/**
 * MESSAGE 74 ROW 3 — THE NARROW EMPLOYEE SEARCH, LIFTED OUT OF ITS OWN SCREEN.
 *
 * Message 70, verbatim: *«national-ID reveal becomes an action inside the customer and employee
 * files, not a sidebar item.»*
 *
 * ## 🔴 WHY IT HAD A SIDEBAR ITEM, AND WHY THAT REASON NO LONGER DECIDES
 *
 * `employee.national-id.reveal` is COMPLIANCE_OFFICER's alone and that role holds NO
 * `employee.read` — the split is deliberate (RBAC Phase 3: the people who administer staff records
 * are not the people who may decrypt a national ID). `destinations.ts` recorded the consequence in
 * so many words: *«A separate entry rather than a section on `/employees`, for the same reason:
 * that screen is gated on a code its only holder does not have.»*
 *
 * ⟶ That was true of the NAV as it stood, and row 3 changes the nav rather than accepting it:
 *   decision 170 ruling 1 — the screen's own permission opens the search the screen needs — so
 *   `/employees` is an ANY-OF now and a reveal-only reader lands on THIS instead of the register.
 *   It is the same widening message 73 made for `/settings/working-calendar`, where a role holding
 *   only the declare code could change the office's week and could not find the page.
 *
 * ## ⛔ THE FOUR CONDITIONS ARE THE OWNER'S AND NONE OF THEM MOVED
 *
 *   1. The search term is MANDATORY — nothing is shown until something is typed, the server refuses
 *      a term under two characters, nothing fires on mount and there is no «show all».
 *   2. Results carry the minimum that distinguishes one person from another. Not the record.
 *   3. The SEARCH itself is audited server-side, not only the reveal.
 *   4. `employee-search-narrowness.inventory.spec.ts` and `employee-narrow-search.e2e-spec.ts`
 *      guard both halves through HTTP. ⚠️ Both are about the API and are untouched by this move.
 *
 * ## ⚠️ AND THE REVEALED VALUE IS STILL HELD IN STATE AND NEVER RE-FETCHED
 *
 * Each reveal is an audited decryption with a mandatory reason. Re-requesting it on a re-render
 * would write a second audit row for one act, making the log say the officer looked twice. It is
 * shown until the search changes, and then dropped — a stale plaintext national ID beside a
 * different person's name is worse than asking again.
 */

import {
  type CSSProperties,
  type FormEvent,
  useCallback,
  useEffect,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../lib/auth/auth-context';
import {
  revealEmployeeField,
  searchEmployees,
  type EmployeeSearchResult,
} from '../../lib/supporting-operations/employee-api';
import {
  Button,
  ErrorState,
  Field,
  Form,
  SkeletonList,
  TextArea,
  TextInput,
} from '../ui';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { ActForm } from '../ui/ActForm';

const REASON_FLOOR = 10;

const row: CSSProperties = {
  padding: '0.5rem 0.75rem',
  borderBottom: '1px solid var(--border-subtle)',
  display: 'grid',
  gap: '0.15rem',
  /*
   * ⚠️ ADDED FROM ROW 3's CAPTURE. A grid child STRETCHES by default, so «كشف الرقم الوطني» drew as
   * a full-width bar across the row — a `size="sm"` secondary button rendered as the widest thing
   * on the screen. ⛔ Declared here rather than inline on the control: `check:inline-styles` may
   * only fall, and this file already owns its row's layout.
   */
  justifyItems: 'start',
};
const formStyle: CSSProperties = {
  margin: '1rem 0',
  display: 'grid',
  gap: 'var(--space-2)',
  maxWidth: '30rem',
};
/* ⛔ `labelStyle` went with the two hand-rolled `<label>` elements it existed for — `Field` draws
   the label now. Dead style kept «in case» is the `--space-6` class this repository has removed
   twice; eslint named it the moment the last caller left. */
const revealedStyle: CSSProperties = {
  fontFamily: 'var(--font-mono, monospace)',
  fontVariantNumeric: 'tabular-nums',
};

export function EmployeeRevealSearch() {
  const { t } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [term, setTerm] = useState('');
  /** `null` means "no search has been run" — which is NOT the same as "a search found nobody". */
  const [results, setResults] = useState<EmployeeSearchResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [reasonFor, setReasonFor] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [revealError, setRevealError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  /*
   * ⛔ NO PERMISSION CHECK HERE, AND ITS ABSENCE IS DELIBERATE.
   *
   * The screen that used to hold this body was a DESTINATION, so it owned the refusal: a reader
   * arriving at `/employees/reveal` came for exactly the capability being refused, and naming the
   * missing grant helped. As a COMPONENT it is the host that decides who sees it — and `/employees`
   * renders it only for `!canReadEmployees && canRevealNationalId`, which made a check in here
   * unreachable by construction.
   *
   * ⚠️ AND THE REFUSAL A READER WITH NEITHER CODE GETS IS THE RIGHT ONE. They asked for the
   * register, so `/employees` answers about `employee.read`. A check in this component would have
   * named `employee.national-id.reveal` at somebody who never asked for it.
   */

  const onSearch = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      setSearchError(null);
      setRevealError(null);
      // Any new search drops the revealed values: a plaintext national ID sitting beside a different
      // person's name is a worse failure than making somebody reveal again.
      setRevealed({});
      setReasonFor(null);
      setSearching(true);
      try {
        setResults(await searchEmployees(term));
      } catch (err) {
        setResults(null);
        setSearchError(
          actionErrorText(err, t, 'empRevealSearchError'),
        );
      } finally {
        setSearching(false);
      }
    },
    [term, t],
  );

  async function onReveal(id: string) {
    setRevealError(null);
    setBusy(true);
    try {
      const { value } = await revealEmployeeField(id, reason.trim());
      setRevealed((prev) => ({ ...prev, [id]: value }));
      setReasonFor(null);
      setReason('');
    } catch (err) {
      setRevealError(
        actionErrorText(err, t, 'empRevealFailed'),
      );
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) return <SkeletonList rows={4} label={t('empRevealLoading')} />;
  if (!user) return null;


  const termTooShort = term.trim().length < 2;

  return (
    <div data-testid="employee-reveal-search">
      <p>{t('empRevealIntro')}</p>

      {/*
        ⚠️ THE PRIMITIVES, AND ROW 3's OWN CAPTURE IS WHY. This body came from a screen that never
        had a design pass — `/employees/reveal` is one of the routes the coordinator measured as
        wearing no template — so it shipped a bare `<input>`, a bare `<button>` and hand-rolled
        labels. Decision 195 ruling 6: what is met on the way is fixed on the way.
      */}
      <Form
        labels={{ term: t('empRevealSearchLabel') }}
        onValidSubmit={onSearch}
        style={formStyle}
      >
        <Field
          label={t('empRevealSearchLabel')}
          name="term"
          hint={t('empRevealSearchHint')}
        >
          {(fp) => (
            <TextInput
              {...fp}
              name="term"
              data-testid="emp-reveal-term"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder={t('empRevealSearchPlaceholder')}
            />
          )}
        </Field>
        {/*
          Disabled below the floor rather than sending a request the server will refuse: a screen
          must not make a 400 the normal way to discover the rule. The server still enforces it —
          this is the UX half, not the control.
        */}
        <Button
          type="submit"
          variant="primary"
          data-testid="emp-reveal-search"
          disabled={searching || termTooShort}
        >
          {t('empRevealSearchButton')}
        </Button>
      </Form>

      {searchError ? (
        <ErrorState title={searchError} />
      ) : null}
      {revealError ? (
        <ErrorState title={revealError} />
      ) : null}

      {/*
        THREE STATES, NOT TWO. "Nothing searched yet" and "searched and found nobody" are different facts
        and must not share a blank space — an empty table under a fresh search box reads as "there are no
        employees", which is a claim this screen is not entitled to make.
      */}
      {searching ? <p>{t('empRevealSearching')}</p> : null}
      {!searching && results === null && !searchError ? (
        <p data-testid="emp-reveal-idle">{t('empRevealNothingSearchedYet')}</p>
      ) : null}
      {!searching && results !== null && results.length === 0 ? (
        <p data-testid="emp-reveal-no-matches">{t('empRevealNoMatches')}</p>
      ) : null}

      {results && results.length > 0 ? (
        <ul
          data-testid="emp-reveal-results"
          style={{
            listStyle: 'none',
            padding: 0,
            margin: 0,
            maxWidth: '40rem',
          }}
        >
          {results.map((r) => (
            <li key={r.id} style={row} data-testid={`emp-reveal-row-${r.id}`}>
              <strong>{r.fullName}</strong>
              {/* The English name only when it is a different string — otherwise it reads as a duplicate. */}
              {r.fullNameEn && r.fullNameEn !== r.fullName ? (
                <span>{r.fullNameEn}</span>
              ) : null}
              <span>
                {r.position ?? t('empRevealNoPosition')}
                {' · '}
                {r.isCurrentEmployee
                  ? t('empRevealCurrent')
                  : t('empRevealFormer')}
              </span>

              {revealed[r.id] ? (
                <span
                  style={revealedStyle}
                  data-testid={`emp-reveal-value-${r.id}`}
                >
                  {t('empRevealNationalIdLabel')} {revealed[r.id]}
                </span>
              ) : reasonFor === r.id ? (
                /*
                 * 🔴 WALK 2 ROW 14 — `Field` WAS HERE AND NO FORM WAS. The reason box carried no
                 * `required` and the button carried the floor, so the reader met a dead control.
                 * ⟶ `ActForm`, with `REASON_FLOOR` as `minLength` where the browser reads it.
                 */
                <ActForm
                  labels={{ [`reason-${r.id}`]: t('empRevealReasonLabel') }}
                  onValidSubmit={() => void onReveal(r.id)}
                  submitLabel={t('empRevealConfirmButton')}
                  busy={busy}
                  variant="primary"
                  style={{ display: 'grid', gap: 'var(--space-2)' }}
                  submitTestId={`emp-reveal-confirm-${r.id}`}
                >
                  <Field
                    label={t('empRevealReasonLabel')}
                    name={`reason-${r.id}`}
                    required
                  >
                    {(fp) => (
                      <TextArea
                        {...fp}
                        name={`reason-${r.id}`}
                        required
                        minLength={REASON_FLOOR}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        rows={2}
                      />
                    )}
                  </Field>
                  {/*
                    The reason IS the confirmation step — the same treatment the discard control and the
                    combined-duty field get, and for the same reason: an "are you sure" dialog is a thing
                    people click through without reading.
                  */}
                </ActForm>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setReasonFor(r.id);
                    setReason('');
                  }}
                  data-testid={`emp-reveal-start-${r.id}`}
                >
                  {t('empRevealStartButton')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
