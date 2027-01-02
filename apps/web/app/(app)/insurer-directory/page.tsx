'use client';

import { useKeptOnReturn } from '../../../lib/navigation/kept-on-return';
import {
  useNewestAnswer,
  useSearchAsTyped,
} from '../../../lib/navigation/search-as-typed';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { hasPermission } from '../../../lib/auth/permissions';
import { InsurerDirectoryPanel } from '../../../components/insurer/InsurerDirectoryPanel';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  listInsurerDirectory,
  type DirectoryEntry,
} from '../../../lib/insurer/insurer-directory-api';
import {
  listInsuranceLines,
  type InsuranceLine,
} from '../../../lib/insurer/insurance-line-api';
import { STRUCTURE_LABEL_KEY } from '../../../lib/insurer/insurer-api';
import { filterActionStyle } from '../../../components/ui/design-system.styles';
import {
  ApiError,
  isMfaEnrolmentError,
  isPermissionRefused,
} from '../../../lib/auth/api-client';
import {
  Button,
  ErrorState,
  Field,
  FilterBar,
  Form,
  OpenableCard,
  PageHeader,
  Select,
  SkeletonList,
  TextInput,
} from '../../../components/ui';
import {
  cardMetaStyle,
  cardStyle,
  pageStackStyle,
} from '../../../components/lead/lead.styles';
import {
  lineChipOfficeStyle,
  lineChipStyle,
  listGridStyle,
} from '../../../components/insurer/insurer.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

/**
 * The cross-office insurer directory.
 *
 * ## What this screen must never grow
 *
 * These are competing brokerages. The company is public knowledge; the panel is not. So there is no
 * "which offices deal with them", no count of offices, no credit terms, no rating, no named
 * relationship contact — and none of that is enforced here. The API reads a `SECURITY DEFINER` view
 * that has no such column in it, so there is nothing for this file to filter and nothing it could
 * accidentally reveal. The note under the heading says so to the reader, because a screen that
 * shows company contact details looks like it might show more if asked.
 *
 * ## An unknown line code is an ERROR, not an empty list
 *
 * `?lineCode=` refuses a code the managed catalogue does not have, with a 422 naming it. That
 * refusal must reach the user as a refusal: `[]` is indistinguishable from "nobody writes this" and
 * looks like an answer, which is the failure mode the whole filter was designed around. So the
 * picker only offers real catalogue codes, and a 422 renders as its own message rather than as the
 * empty state.
 *
 * ## No action here, deliberately
 *
 * No "register this company" button, no contact-request, no "we approached them" note. Everything
 * after the search happens outside the system — the office finds a company and picks up the phone.
 * An endpoint that recorded an approach would be the first step towards the platform knowing which
 * offices are talking to which companies, which is the fact this boundary exists to keep private.
 */
export default function InsurerDirectoryPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  /*
   * MESSAGE 74 ROW 4 — `insurer.create`, the same code `POST /insurers` requires.
   *
   * ⛔ NOT a new code: the act already has one, three roles' worth of grants already exist, and
   * minting a second would put a control behind a grant nobody has made — decision 131's mechanism
   * used as an obstacle. ⚠️ And a reader who may not register a company does not get the button at
   * all, rather than one that 403s.
   */
  const canRegister = hasPermission(user, 'insurer.create');

  /** MESSAGE 74 ROW 5 — the card whose panel is open, or `null`. */
  const [openEntry, setOpenEntry] = useState<DirectoryEntry | null>(null);

  const [entries, setEntries] = useState<DirectoryEntry[] | null>(null);
  const [total, setTotal] = useState(0);
  const [lines, setLines] = useState<InsuranceLine[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  /** Set when the API refused the LINE specifically. Kept apart from `loadError` so the message can
   *  say "that is not a line" rather than "could not load", and so it never renders as no-results. */
  const [lineError, setLineError] = useState<string | null>(null);

  const [search, setSearch] = useKeptOnReturn('/insurer-directory', 'search', '');
  const [lineCode, setLineCode] = useKeptOnReturn(
    '/insurer-directory',
    'lineCode',
    '',
  );
  const [applied, setApplied] = useKeptOnReturn<{
    search: string;
    lineCode: string;
  }>('/insurer-directory', 'applied', { search: '', lineCode: '' });
  useSearchAsTyped(search, applied.search, (term) =>
    setApplied({ search: term, lineCode }),
  );
  const ask = useNewestAnswer();

  const load = useCallback(
    async (query: { search: string; lineCode: string }) => {
      const mine = ask();
      try {
        const page = await listInsurerDirectory({
          ...(query.search ? { search: query.search } : {}),
          ...(query.lineCode ? { lineCode: query.lineCode } : {}),
        });
        if (!mine()) return;
        setEntries(page.items);
        setTotal(page.total);
        setLoadError(null);
        setLineError(null);
      } catch (err) {
        if (!mine()) return;
        setEntries(null);
        if (err instanceof ApiError && err.status === 422) {
          /*
           * The one refusal that must not look like "no results".
           *
           * 🔴 AND THE SENTENCE BEFORE THIS ONE WAS FALSE AFTER OWNER DECISION 172, SO IT IS
           * CORRECTED AND KEPT: «The API's own message names the code it rejected; ours adds what
           * to do, because a person seeing this picked from a list and needs to know the list is
           * the answer.» The first half was true and is now forbidden — the api's message is
           * English naming our own column, which is what this decision removes.
           *
           * ⟶ The screen's own half is all that is rendered, and it is the half that says what to
           * do. ⚠️ What is lost is WHICH code was rejected, and that is reported rather than
           * papered over: a reader who picked from a list does not need the token, and a reader
           * who typed one cannot, because the control is a list.
           */
          setLineError(t('insDirUnknownLine'));
          setLoadError(null);
          return;
        }
        setLineError(null);
        setLoadError(
          isMfaEnrolmentError(err)
            ? t('insMfaRequired')
            : isPermissionRefused(err)
              ? permissionRefusal(t, 'insDirRefusalAct', 'insurer.directory.read')
            : actionErrorText(err, t, 'insDirLoadError'),
        );
      }
    },
    [t, ask],
  );

  /* ⚠️ NO `FormEvent`: it existed only to `preventDefault()`, which has been the PRIMITIVE's duty
     since message 70 §5 found every valid `Form` submit navigating the page. */
  function onSubmit() {
    setApplied({ search, lineCode });
  }

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      // Standard lines only: `lineCode` is a PLATFORM code and an office addition has none, so
      // offering one would render a choice the API must refuse with a 422.
      const ls = await listInsuranceLines().catch(() => [] as InsuranceLine[]);
      setLines(ls.filter((l) => l.isStandard && l.code !== null));
    })();
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load(applied);
    })();
  }, [user, applied, load]);

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <PageHeader
        title={t('insDirHeading')}
        description={t('insDirIntro')}
        actions={
          /*
           * 🔴 MESSAGE 74 ROW 4 — «+ إضافة شركة تأمين» ON THE COMPANY DIRECTORY, HER OWN WORDS.
           *
           * Her walk, on this account: «شركات التأمين الي بهذا الحساب كيف بدنا نضيف شركة بالله؟؟؟؟
           * بس في بحث ما في طريقة أضيف اي شركة لهذا الوسيط».
           *
           * ⚠️ AND THE CAPABILITY WAS NEVER MISSING. Measured on the seeded grid: OFFICE_ADMINISTRATOR
           * holds `insurer.create`, `POST /insurers` has shipped since the insurer CRUD batch, and
           * `/insurers` carried a control for it — as a bare link INSIDE THE FILTER BAR, between the
           * search box and the search button. So «بس في بحث» is literally what the screen showed.
           *
           * ⛔ IT GOES ON THIS SCREEN TOO, AND NOT ONLY ON `/insurers`. The directory is where a
           * reader LOOKS a company up, so it is where «I want this one» happens; sending them to
           * find a different screen first is the step her sentence is complaining about.
           */
          canRegister ? (
            <Button
              data-testid="insurer-directory-add"
              onClick={() => router.push('/insurers/new')}
            >
              {t('insAddCompanyButton')}
            </Button>
          ) : null
        }
      />
      <p
        style={{ color: 'var(--ink-secondary)', fontSize: '0.85rem', maxWidth: '46rem' }}
        data-boundary-note=""
      >
        {t('insDirBoundaryNote')}
      </p>

      {/*
        THE LOOKUP ON ONE GRID LINE AT ONE LEVEL — owner decision 195 ruling 2, and the same
        conversion item 14 made on `/insurers` one screen over.

        🔴 FOUND BY THE EYE-GATE SWEEP (item 17): this row was three hand-drawn `<label>`s, each
        declaring its own `flexDirection: 'column'` stack, so every control sized ITSELF — and the
        line filter rendered **117px wide**, under the 120px floor a reader needs to read an
        insurance line's name. That is the `FilterBar` class message 70 closed on six dashboards,
        still standing here: «مش ع قريد واحد … كل وحدة تصميم».

        ⚠️ And it was a BARE `<form>`, so an empty submit was answered «Please fill out this
        field» in English — decision 172 #3's own subject.
      */}
      <Form
        labels={{ search: t('insDirSearchLabel'), lineCode: t('insDirLineLabel') }}
        onValidSubmit={onSubmit}
      >
        <FilterBar data-filter-bar="">
          <Field label={t('insDirSearchLabel')} name="search">
            {(p) => (
              <TextInput
                {...p}
                name="search"
                dir="auto"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            )}
          </Field>
          <Field label={t('insDirLineLabel')} name="lineCode">
            {(p) => (
              <Select
                {...p}
                name="lineCode"
                data-line-filter=""
                value={lineCode}
                onChange={(e) => setLineCode(e.target.value)}
              >
                <option value="">{t('insDirLineAny')}</option>
                {lines.map((l) => (
                  <option key={l.id} value={l.code ?? ''}>
                    {language === 'AR' ? l.nameAr : l.nameEn}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {/* ⛔ `justify-self: start`, so the submit does not stretch to fill its track. */}
          <div style={filterActionStyle}>
            <Button type="submit">{t('insDirSearchButton')}</Button>
          </div>
        </FilterBar>
      </Form>

      {lineError ? (
        <ErrorState title={lineError} data-line-error="" />
      ) : null}
      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}

      {entries ? (
        entries.length === 0 ? (
          <p style={{ color: 'var(--ink-secondary)' }}>
            {/* Two different empty states, because they answer different questions. With a line
                filter applied the honest sentence is "nobody has registered a company that writes
                this" — which is only safe to say BECAUSE an unknown code was refused above rather
                than landing here. */}
            {applied.lineCode ? t('insDirEmptyForLine') : t('insDirEmpty')}
          </p>
        ) : (
          <>
            <p style={cardMetaStyle}>{t('insDirTotal', { count: total })}</p>
            <div style={listGridStyle}>
              {entries.map((entry) => (
                /*
                  🔴 MESSAGE 74 ROW 5 — THE CARD IS ONE PRESSABLE CONTROL NOW.
                  Her walk: «كل كارت لشركة صح بس لما اضغط ع وحدة منهم تظهرلي شاشة أكبر فيها كل
                  المعلومات بخط أوضح و فيو كل المعلومات بشكل مرتب». Decision 195 ruling 2 says every
                  card is pressable; this one was an `<article>` that did nothing.

                  ⛔ AND THE THREE CONTACT VALUES LEFT THE CARD. They were a BARE BULLET LIST — a
                  phone number, an address and a URL under one another with nothing saying which was
                  which, which is literally her «هاي القيمة لشو». They are labelled rows in the panel
                  now, where there is room to label them.

                  ⚠️ A `<button>` WRAPPING THE CONTENT, not an `onClick` on the article: a card that
                  responds to a click and is not a control is unreachable by keyboard and silent to a
                  screen reader. The heading stays an `<h2>` INSIDE it, so the document still has its
                  outline.
                */
                <article key={entry.directoryKey} style={cardStyle} data-directory-entry="">
                  <OpenableCard
                    label={
                      (language === 'AR' ? entry.nameAr : entry.name) ??
                      entry.name ??
                      entry.nameAr ??
                      ''
                    }
                    data-directory-open={entry.directoryKey}
                    onOpen={() => setOpenEntry(entry)}
                  >
                    <h2 style={{ fontSize: '1.05rem', margin: 0 }}>
                      <bdi>
                        {(language === 'AR' ? entry.nameAr : entry.name) ??
                          entry.name ??
                          entry.nameAr}
                      </bdi>
                    </h2>
                    {entry.structure ? (
                      <p style={cardMetaStyle}>{t(STRUCTURE_LABEL_KEY[entry.structure])}</p>
                    ) : null}

                    {entry.lines.length === 0 ? (
                      <p style={cardMetaStyle}>{t('insLinesNone')}</p>
                    ) : (
                      <div>
                        {entry.lines.map((line) => (
                          <span
                            // No id on a directory line — the view returns names and an optional
                            // code, deliberately, since an office line's id is not a fact any other
                            // office may hold. The name is the key.
                            key={`${line.code ?? 'local'}:${line.nameEn}`}
                            style={line.code ? lineChipStyle : lineChipOfficeStyle}
                            title={line.code ? undefined : t('insOfficeLineBadge')}
                          >
                            <bdi>{language === 'AR' ? line.nameAr : line.nameEn}</bdi>
                          </span>
                        ))}
                      </div>
                    )}
                  </OpenableCard>
                </article>
              ))}
            </div>
          </>
        )
      ) : loadError || lineError ? null : (
        <SkeletonList rows={4} label={t('insDirLoading')} />
      )}

      {/*
        ROW 5's PANEL. ⚠️ Rendered OUTSIDE the list rather than per card: one panel exists at a time
        and it is the open entry that varies, so a panel per card would be one mounted dialog per
        company on the page.
      */}
      <InsurerDirectoryPanel
        entry={openEntry}
        structureLabelKey={(e) => (e.structure ? STRUCTURE_LABEL_KEY[e.structure] : null)}
        onClose={() => setOpenEntry(null)}
        onAdd={
          canRegister
            ? (e) => {
                /*
                 * 🔴 WALK FINDINGS A4 · A12 — THE RECORD TRAVELS, NOT JUST THE NAME.
                 *
                 * ⚠️ WHAT THIS COMMENT USED TO SAY, AND WHY IT WAS WRONG. It read: «`directoryKey`
                 * is NOT sent: its own type says it is not an `Insurer.id` and cannot be used to
                 * fetch one». Every clause of that is true — and the conclusion does not follow,
                 * which is walk finding S3's exact shape. The key is not an `Insurer.id`; it is an
                 * `InsurerMaster.id` or a canonical name key, and it is now resolvable through
                 * `GET /insurer-directory/:directoryKey` under the code this screen already needs.
                 *
                 * ⟶ So the KEY goes, and the create form fetches the company's own record:
                 *   nothing is retyped and, when the company is in the shared catalogue, the new
                 *   office record LINKS to it instead of standing beside it as a second copy.
                 *
                 * ⚠️ THE NAMES STILL TRAVEL TOO. A reader whose directory entry disappears between
                 * the press and the fetch (another office merged it) still has a form with the
                 * company named, rather than an empty one and a refusal.
                 */
                const params = new URLSearchParams();
                params.set('directoryKey', e.directoryKey);
                if (e.name) params.set('legalName', e.name);
                if (e.nameAr) params.set('legalNameAr', e.nameAr);
                router.push(`/insurers/new?${params.toString()}`);
              }
            : null
        }
      />
    </main>
  );
}
