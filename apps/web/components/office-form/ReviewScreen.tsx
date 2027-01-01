'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ApiError } from '../../lib/auth/api-client';
import { saveBlob } from '../../lib/download-blob';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  ORIGIN_WORD,
  PURPOSE_WORD,
  STATE_WORD,
} from '../../lib/office-form/form-words';
import {
  activateFormVersion,
  discardFormVersion,
  downloadBlankForm,
  downloadFormFile,
  getForm,
  getFormPage,
  getFormVersion,
  gradeForWords,
  saveFormVersion,
  type FormItem,
  type FormVersion,
  type ItemKind,
} from '../../lib/office-form/office-form-api';
import {
  addAfter,
  isGraded,
  move,
  nextMark,
  openMarks,
  problemsOf,
  removeAdded,
  sameForm,
  sectionOf,
  sectionsOf,
  sentItem,
  withProposedGrade,
  type FormSection,
  type WrittenForm,
} from '../../lib/office-form/review-model';
import { holdUnsavedWork } from '../../lib/paper/unsaved-papers';
import {
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { MoneyLoadFailed, useMoneyData } from '../finance/money-list';
import { RecordPage } from '../templates';
import {
  Button,
  ConfirmButton,
  ConfirmDialog,
  ErrorState,
  Field,
  Note,
  SkeletonList,
  Tabs,
  TextInput,
} from '../ui';
import { bringIntoView } from '../ui/bring-into-view';
import { LineRow, SectionBlock } from './FormLines';
import { LineEditor, type EditorActs } from './LineEditor';
import {
  ofAddRowStyle,
  ofBarCountStyle,
  ofBarStyle,
  ofEditorStyle,
  ofHeadStyle,
  ofSectionNameStyle,
  ofSectionStyle,
} from './office-form.styles';
import { PaperPane } from './PaperPane';
import { FormsReader } from './FormsReader';
import { formPath } from './paths';

/** Under this many lines the whole form is shown open; above it a section at a time. */
const SHOWN_OPEN = 40;
const TOP = 'top';

const writtenOf = (version: FormVersion): WrittenForm => ({
  title: version.title,
  subtitle: version.subtitle ?? '',
  items: version.items,
});
const sectionKeyOf = (items: readonly FormItem[], key: string): string =>
  sectionOf(items, key)?.key ?? TOP;
/** What a refusal names of the form, so that the line itself can be opened. */
function lineOfRefusal(
  err: unknown,
  items: readonly FormItem[],
): FormItem | undefined {
  if (!(err instanceof ApiError)) return undefined;
  const params = err.details?.params as
    Record<string, string | number> | undefined;
  if (params?.['الترتيب']) return items[Number(params['الترتيب']) - 1];
  return items.find((i) => i.label.trim() === params?.['الخانة']);
}

/** OWNER DECISION 252/4 — a form as it was read, checked by a person beside its own paper. */
export function ReviewScreen({ versionId }: { versionId: string }) {
  return (
    <FormsReader>
      <LoadedReview versionId={versionId} />
    </FormsReader>
  );
}

function LoadedReview({ versionId }: { versionId: string }) {
  const { t } = useLanguage();
  const fetcher = useCallback(
    () =>
      getFormVersion(versionId).catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 404)
          return 'MISSING' as const;
        throw err;
      }),
    [versionId],
  );
  const { data, failed, reload } = useMoneyData<FormVersion | 'MISSING'>(
    fetcher,
    'c1fReviewLoadError',
  );
  if (failed)
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  if (data === null)
    return <SkeletonList rows={8} label={t('commonLoading')} />;
  if (data === 'MISSING')
    return (
      <ErrorState
        title={t('c1fOneMissing')}
        description={t('c1fOneMissingNext')}
        action={<Link href="/settings/forms">{t('c1fBackToForms')}</Link>}
        data-testid="office-form-missing"
      />
    );
  // Another stamp is another person's save: what is on the screen begins again from it.
  return <Review key={data.stamp} loaded={data} onRefresh={reload} />;
}

function Review({
  loaded,
  onRefresh,
}: {
  loaded: FormVersion;
  onRefresh: () => Promise<void>;
}) {
  const { t, language } = useLanguage();
  const router = useRouter();
  const [version, setVersion] = useState(loaded);
  const [form, setForm] = useState(() => writtenOf(loaded));
  const { items } = form;
  const editable = version.state === 'REVIEW';
  const hasPaper = version.hasFile && !version.paperOnly;

  const [openLine, setOpenLine] = useState<string | null>(null);
  const [openSections, setOpenSections] = useState<ReadonlySet<string>>(() => {
    const sections = sectionsOf(loaded.items);
    if (loaded.items.length <= SHOWN_OPEN)
      return new Set(sections.map((s) => s.key));
    const first = openMarks(loaded.items)[0];
    return new Set([
      first ? sectionKeyOf(loaded.items, first.key) : sections[0]?.key,
    ]);
  });
  const [titleOpen, setTitleOpen] = useState(false);
  const [side, setSide] = useState<'FORM' | 'PAPER'>('FORM');
  const [goingTo, setGoingTo] = useState<{ line: string } | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [changedMeanwhile, setChangedMeanwhile] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [asked, setAsked] = useState(false);
  const [waits, setWaits] = useState(false);
  const [showProblems, setShowProblems] = useState(false);

  const sections = useMemo(() => sectionsOf(items), [items]);
  const problems = useMemo(() => problemsOf(items), [items]);
  const missing =
    showProblems && problems.size > 0
      ? t('c1fSaveHasProblems', {
          العدد: formatNumber(problems.size, language),
        })
      : null;
  const marks = openMarks(items).length;
  const changed = useMemo(
    () => editable && !sameForm(writtenOf(version), form),
    [editable, version, form],
  );
  useEffect(() => (changed ? holdUnsavedWork() : undefined), [changed]);

  const paper = usePaperPage(version, hasPaper);

  const change = useCallback(
    (next: (now: FormItem[]) => FormItem[]) => {
      setSaid(null);
      setForm((now) => ({ ...now, items: next([...now.items]) }));
    },
    [setForm],
  );

  /** Opens a line wherever it stands, and takes the reader to it. */
  const goTo = useCallback(
    (key: string) => {
      setSide('FORM');
      setOpenLine(key);
      setOpenSections((now) => new Set(now).add(sectionKeyOf(items, key)));
      setGoingTo({ line: key });
    },
    [items],
  );
  useEffect(() => {
    if (goingTo === null) return;
    bringIntoView(
      document.querySelector<HTMLElement>(
        `[data-line="${goingTo.line}"] [data-line-face]`,
      ),
    );
  }, [goingTo]);

  const toggleLine = useCallback(
    (key: string) => setOpenLine((now) => (now === key ? null : key)),
    [],
  );
  const toggleSection = (key: string) =>
    setOpenSections((now) => {
      const next = new Set(now);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const goToNextMark = () => {
    const next = nextMark(items, openLine);
    if (next) goTo(next.key);
  };

  const latest = useRef(items);
  useEffect(() => {
    latest.current = items;
  }, [items]);
  const propose = useCallback(
    async (key: string) => {
      // After the change that asked for it is on the screen.
      await new Promise((drawn) => setTimeout(drawn));
      const item = latest.current.find((i) => i.key === key);
      if (!item || !isGraded(item.kind) || item.label.trim() === '') return;
      try {
        const proposed = await gradeForWords({
          label: item.label,
          kind: item.kind,
          dataType: item.dataType,
          hint: item.hint,
          section: sectionOf(latest.current, key)?.label ?? null,
        });
        change((now) =>
          now.map((i) =>
            // What was typed since asks again by itself.
            i.key === key && i.label === item.label && isGraded(i.kind)
              ? withProposedGrade(i, proposed)
              : i,
          ),
        );
      } catch {
        // Only a proposal: the api grades the words again at the save, and refuses by the line's own name.
      }
    },
    [change],
  );

  const add = (
    after: string | null,
    kind: ItemKind,
    groupKey: string | null = null,
  ) => {
    const made = addAfter(items, after, kind, groupKey);
    setShowProblems(false);
    change(() => made.items);
    setOpenLine(made.added.key);
    setOpenSections((now) =>
      new Set(now).add(sectionKeyOf(made.items, made.added.key)),
    );
    setGoingTo({ line: made.added.key });
  };

  const acts: EditorActs = {
    change,
    propose: (key) => void propose(key),
    move: (key, step) => change((now) => move(now, key, step)),
    remove: (key) => {
      setOpenLine(null);
      change((now) => removeAdded(now, key));
    },
    addColumn: (tableKey) => add(tableKey, 'FIELD', tableKey),
    next: goToNextMark,
    showPlace: () => setSide('PAPER'),
  };

  async function run(act: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setSaid(null);
    setWaits(false);
    setChangedMeanwhile(false);
    try {
      await act();
    } catch (err) {
      setError(actionErrorText(err, t, 'c1fActError'));
      if (
        err instanceof ApiError &&
        err.code === 'OFFICE_FORM_CHANGED_MEANWHILE'
      )
        setChangedMeanwhile(true);
      const line = lineOfRefusal(err, items);
      if (line) {
        goTo(line.key);
        void propose(line.key);
      }
    } finally {
      setBusy(false);
    }
  }
  /** Whether anything stands in the way of a save; the first of them is opened. */
  function isBlocked(): boolean {
    setShowProblems(problems.size > 0);
    const [first] = problems.keys();
    if (first === undefined) return false;
    setError(null);
    goTo(first);
    return true;
  }
  async function write(): Promise<FormVersion> {
    const saved = await saveFormVersion(version.id, {
      title: form.title,
      subtitle: form.subtitle.trim() || undefined,
      stamp: version.stamp,
      items: items.map(sentItem),
    });
    setVersion(saved);
    setForm(writtenOf(saved));
    return saved;
  }
  const save = () => {
    if (isBlocked()) return;
    void run(async () => {
      await write();
      setSaid(t('c1fSaved'));
    });
  };
  const askToSwitchOn = () => {
    setSaid(null);
    setWaits(marks > 0);
    if (marks > 0 || isBlocked()) return;
    setError(null);
    setAsked(true);
  };
  const switchOn = () =>
    void run(async () => {
      const { stamp } = changed ? await write() : version;
      await activateFormVersion(version.id, stamp);
      router.push(`${formPath(version.form.id)}?done=on`);
    }).finally(() => setAsked(false));
  const discard = () =>
    run(async () => {
      await discardFormVersion(version.id, version.stamp);
      setForm(writtenOf(version));
      // A form that was never switched on goes with its only version.
      const left = await getForm(version.form.id).catch(() => null);
      router.push(
        left
          ? `${formPath(version.form.id)}?done=discarded`
          : '/settings/forms',
      );
    });
  const download = (read: () => Promise<Blob>, name: string) =>
    void run(async () => saveBlob(await read(), name));

  const row = (item: FormItem) => {
    const open = item.key === openLine;
    return (
      <LineRow
        key={item.key}
        item={item}
        meanings={version.meanings}
        open={open}
        problem={showProblems ? problems.get(item.key) : undefined}
        onToggle={toggleLine}
      >
        {open ? (
          editable ? (
            <LineEditor
              item={item}
              items={items}
              meanings={version.meanings}
              problem={showProblems ? problems.get(item.key) : undefined}
              marksLeft={marks}
              hasPaper={hasPaper}
              acts={acts}
            />
          ) : (
            <LineWords
              item={item}
              onShowPlace={hasPaper ? () => setSide('PAPER') : undefined}
            />
          )
        ) : null}
      </LineRow>
    );
  };
  const foot = (section: FormSection) => {
    const last = section.lines.at(-1)?.item.key ?? section.head?.key ?? null;
    const name = section.head?.label || t('c1fTopSection');
    return (
      <div
        style={ofAddRowStyle}
        role="group"
        aria-label={t('c1fAddHere')}
        data-section-add=""
      >
        {(
          [
            ['FIELD', 'c1fAddField', 'c1fAddFieldTo'],
            ['TEXT', 'c1fAddText', 'c1fAddTextTo'],
            ['GROUP', 'c1fAddTable', 'c1fAddTableTo'],
          ] as const
        ).map(([kind, word, whole]) => (
          <Button
            key={kind}
            size="sm"
            onClick={() => add(last, kind)}
            aria-label={t(whole, { القسم: name })}
            data-add={kind}
          >
            {t(word)}
          </Button>
        ))}
      </div>
    );
  };

  return (
    <>
      <p>
        <Link href={formPath(version.form.id)}>{t('c1fBackToForm')}</Link>
      </p>
      <RecordPage
        monogram={version.form.name.trim().charAt(0)}
        name={version.form.name}
        status={{
          label: t(STATE_WORD[version.state]),
          tone:
            version.state === 'REVIEW'
              ? 'warning'
              : version.state === 'ACTIVE'
                ? 'success'
                : 'neutral',
        }}
        facts={[
          {
            label: null,
            value: t('c1fVersionNo', {
              الرقم: formatNumber(version.version, language),
            }),
          },
          { label: null, value: t(ORIGIN_WORD[version.form.origin]) },
          { label: null, value: t(PURPOSE_WORD[version.form.purpose]) },
          ...(version.paperOnly
            ? []
            : [
                {
                  label: t('c1fFields'),
                  value: formatNumber(
                    items.filter((i) => i.kind === 'FIELD' && !i.hidden).length,
                    language,
                  ),
                },
              ]),
        ]}
        primaryAction={null}
        moreActions={
          <>
            {version.hasFile ? (
              <Button
                disabled={busy}
                onClick={() =>
                  download(() => downloadFormFile(version.id), version.title)
                }
              >
                {t('c1fDownloadFile')}
              </Button>
            ) : null}
            {version.paperOnly ? null : (
              <Button
                disabled={busy}
                onClick={() =>
                  download(
                    () => downloadBlankForm(version.id, 'pdf'),
                    `${version.title}.pdf`,
                  )
                }
              >
                {t('c1fPrintBlank')}
              </Button>
            )}
            {editable ? (
              <ConfirmButton
                variant="ghost"
                heading={t('c1fDiscardHeading')}
                body={t('c1fDiscardBody')}
                triggerLabel={t('c1fDiscard')}
                confirmLabel={t('c1fDiscard')}
                cancelLabel={t('c1fLeaveStay')}
                onConfirm={discard}
                disabled={busy}
                testId="office-form-discard"
              />
            ) : null}
          </>
        }
        journey={[]}
        journeyLabels={null}
        tabs={[]}
        activeTab={null}
        onSelectTab={() => undefined}
        tabStripLabel={t('c1fOneTabs')}
        data-testid="office-form-version"
      />

      {editable ? (
        <div style={ofBarStyle} data-review-bar="">
          <div style={cfRowStyle}>
            {version.paperOnly ? null : (
              <p style={ofBarCountStyle} data-testid="office-form-marks">
                {marks === 0
                  ? t('c1fMarksNone')
                  : t('c1fMarksLeft', { العدد: formatNumber(marks, language) })}
              </p>
            )}
            {marks > 0 ? (
              <Button
                size="sm"
                onClick={goToNextMark}
                data-testid="office-form-next-mark"
              >
                {t('c1fMarkNext')}
              </Button>
            ) : null}
          </div>
          <div style={cfRowStyle}>
            {version.paperOnly ? null : (
              <>
                <span
                  style={cfQuietStyle}
                  data-testid="office-form-save-state"
                  data-changed={String(changed)}
                >
                  {t(changed ? 'c1fUnsaved' : 'c1fNothingToSave')}
                </span>
                <Button
                  onClick={save}
                  disabled={!changed}
                  loading={busy && !asked}
                  data-testid="office-form-save"
                >
                  {t('c1fSave')}
                </Button>
              </>
            )}
            <Button
              variant="primary"
              onClick={askToSwitchOn}
              disabled={busy}
              data-testid="office-form-switch-on"
            >
              {t('c1fSwitchOn')}
            </Button>
          </div>
        </div>
      ) : (
        <Note>{t('c1fReviewReadOnly')}</Note>
      )}

      {waits && marks > 0 ? (
        <ErrorState
          title={t('c1fSwitchOnWaits', {
            العدد: formatNumber(marks, language),
          })}
          action={
            <Button size="sm" onClick={goToNextMark}>
              {t('c1fMarkNext')}
            </Button>
          }
          data-testid="office-form-waits"
        />
      ) : null}
      {(error ?? missing) ? (
        <ErrorState
          title={error ?? missing}
          action={
            changedMeanwhile ? (
              <ConfirmButton
                size="sm"
                heading={t('c1fRefreshHeading')}
                body={t('c1fRefreshBody')}
                triggerLabel={t('c1fRefresh')}
                confirmLabel={t('c1fRefresh')}
                cancelLabel={t('c1fLeaveStay')}
                variant="secondary"
                onConfirm={onRefresh}
                testId="office-form-refresh"
              />
            ) : undefined
          }
          data-testid="office-form-error"
        />
      ) : null}
      {said ? (
        <Note role="status" data-testid="office-form-saved">
          {said}
        </Note>
      ) : null}

      {version.paperOnly ? (
        <Note data-testid="office-form-paper-only">
          <strong>{t('c1fPaperOnlyHeading')}.</strong> {t('c1fPaperOnlyBody')}
        </Note>
      ) : (
        <>
          {hasPaper ? (
            <div data-review-narrow="">
              <Tabs
                tabs={[
                  { key: 'FORM', label: t('c1fSideForm'), count: null },
                  { key: 'PAPER', label: t('c1fSidePaper'), count: null },
                ]}
                active={side}
                onSelect={(key) => setSide(key as 'FORM' | 'PAPER')}
                label={t('c1fSides')}
              />
            </div>
          ) : null}
          <div data-form-review={hasPaper ? side : 'ALONE'}>
            <div
              style={cfStackStyle}
              data-review-form=""
              // What is typed while the save is on its way would be overwritten by its answer.
              inert={busy}
            >
              <div style={cfRowStyle}>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setOpenSections(new Set(sections.map((s) => s.key)))
                  }
                >
                  {t('c1fOpenAll')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setOpenSections(new Set())}
                >
                  {t('c1fCloseAll')}
                </Button>
              </div>
              {editable ? (
                <section style={ofSectionStyle}>
                  <Button
                    variant="ghost"
                    type="button"
                    style={ofHeadStyle}
                    aria-expanded={titleOpen}
                    onClick={() => setTitleOpen(!titleOpen)}
                    data-testid="office-form-title-face"
                  >
                    <span style={ofSectionNameStyle}>
                      {t('c1fHeadEdit')}: <bdi>{form.title}</bdi>
                    </span>
                  </Button>
                  {titleOpen ? (
                    <div style={ofEditorStyle}>
                      <Field label={t('c1fHeadTitle')} required>
                        {(props) => (
                          <TextInput
                            {...props}
                            dir="auto"
                            maxLength={300}
                            value={form.title}
                            onChange={(e) =>
                              setForm({ ...form, title: e.target.value })
                            }
                            data-testid="office-form-title"
                          />
                        )}
                      </Field>
                      <Field label={t('c1fHeadSubtitle')}>
                        {(props) => (
                          <TextInput
                            {...props}
                            dir="auto"
                            maxLength={1000}
                            value={form.subtitle}
                            onChange={(e) =>
                              setForm({ ...form, subtitle: e.target.value })
                            }
                            data-testid="office-form-subtitle"
                          />
                        )}
                      </Field>
                    </div>
                  ) : null}
                </section>
              ) : null}
              {sections.map((section) => (
                <SectionBlock
                  key={section.key}
                  section={section}
                  open={openSections.has(section.key)}
                  onToggle={() => toggleSection(section.key)}
                  foot={editable ? foot(section) : null}
                >
                  {section.head ? row(section.head) : null}
                  {section.lines.flatMap(({ item, columns }) =>
                    [item, ...columns].map(row),
                  )}
                </SectionBlock>
              ))}
              {editable ? (
                <div>
                  <Button
                    onClick={() => add(null, 'SECTION')}
                    data-testid="office-form-add-section"
                  >
                    {t('c1fAddSection')}
                  </Button>
                </div>
              ) : null}
            </div>
            {hasPaper ? (
              <PaperPane
                html={paper.html}
                failed={paper.failed}
                items={items}
                open={openLine}
                shown={side === 'PAPER'}
                readOnly={!editable}
                onPick={goTo}
                onRetry={paper.retry}
              />
            ) : null}
          </div>
        </>
      )}

      <ConfirmDialog
        open={asked}
        tone="primary"
        heading={t('c1fSwitchOnHeading')}
        body={
          changed
            ? `${t('c1fSwitchOnBody')} ${t('c1fSwitchOnSaves')}`
            : t('c1fSwitchOnBody')
        }
        confirmLabel={t('c1fSwitchOn')}
        cancelLabel={t('c1fLeaveStay')}
        onConfirm={switchOn}
        onCancel={() => setAsked(false)}
        busy={busy}
        testId="office-form-switch-on-dialog"
      />
    </>
  );
}

/** More than this may be cut short on a shut line. */
const WORDS_THAT_FIT = 60;

/** A line of a version that is in use already: its whole words, and where it stands. */
function LineWords({
  item,
  onShowPlace,
}: {
  item: FormItem;
  onShowPlace: (() => void) | undefined;
}) {
  const { t } = useLanguage();
  const isCut = item.label.length > WORDS_THAT_FIT;
  const choices = item.kind === 'FIELD' && item.options.length > 0;
  // Beside the paper a short line has nothing more to say: pressing it shows its place.
  const onlyPlace = !isCut && !choices && !item.hint;
  return (
    <div
      data-line-words={item.key}
      data-review-narrow={onlyPlace ? '' : undefined}
    >
      <div style={ofEditorStyle}>
        {isCut ? (
          <p>
            <bdi>{item.label}</bdi>
          </p>
        ) : null}
        {item.hint ? <p style={cfQuietStyle}>{item.hint}</p> : null}
        {choices ? (
          <p style={cfQuietStyle}>
            {t('c1fOptions')}: {item.options.join('، ')}
          </p>
        ) : null}
        {onShowPlace && item.places.length > 0 ? (
          <span data-review-narrow="">
            <Button size="sm" onClick={onShowPlace}>
              {t('c1fShowPlace')}
            </Button>
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** The paper's page, drawn again after a save: what the office rewords is written on it. */
function usePaperPage(version: FormVersion, hasPaper: boolean) {
  const { id, stamp } = version;
  const [asked, setAsked] = useState(0);
  const [page, setPage] = useState<{ html: string | null; failed: boolean }>({
    html: null,
    failed: false,
  });
  useEffect(() => {
    if (!hasPaper) return;
    let newest = true;
    getFormPage(id).then(
      ({ html }) => newest && setPage({ html, failed: false }),
      () => newest && setPage({ html: null, failed: true }),
    );
    return () => {
      newest = false;
    };
  }, [id, stamp, hasPaper, asked]);
  return { ...page, retry: () => setAsked((n) => n + 1) };
}
