'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { OpenForUnsavedPaper } from '../../../../components/paper/OfferedPapers';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  hasAnyPermission,
  hasPermission,
} from '../../../../lib/auth/permissions';
import { ApiError, isPermissionRefused } from '../../../../lib/auth/api-client';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { formatDate, formatNumber } from '../../../../lib/i18n/format';
import { initialsFrom } from '../../../../lib/i18n/initials';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { saveBlob } from '../../../../lib/download-blob';
import {
  closeDpiaForSignature,
  copyDpiaAssessment,
  getDpiaAssessment,
  getDpiaOfficialForm,
  printDpiaForm,
  saveDpiaSection,
  type DpiaAssessment,
  type DpiaOfficer,
  type DpiaOfficialForm,
} from '../../../../lib/pdpl/dpia-assessment-api';
import {
  DPIA_SECTIONS,
  EMPTY_MEASURE,
  EMPTY_RISK,
  NOTHING_OF_THEIRS,
  NO_EDITS,
  isUnsaved,
  keepUnsaved,
  keptUnsaved,
  sectionBody,
  sectionsMissing,
  shownMeasures,
  shownRisks,
  withoutSection,
  writtenByOthers,
  type DpiaEdits,
  type DpiaSectionId,
  type DpiaTheirs,
  type SectionShape,
} from '../../../../lib/pdpl/dpia-draft';
import {
  DPIA_ROW_COUNT,
  DPIA_STAGE_LABEL,
  DPIA_STAGE_TONE,
} from '../../../../components/dpia/dpia-stage';
import {
  OfficialFormSection,
  officialLabels,
  type EditDpia,
} from '../../../../components/dpia/OfficialForm';
import { SignRowPanel } from '../../../../components/dpia/SignRowPanel';
import {
  OfficerPaperPanel,
  OfficerRow,
} from '../../../../components/dpia/OfficerRow';
import { UnsavedLeaveGuard } from '../../../../components/dpia/UnsavedLeaveGuard';
import {
  dfAnswerStyle,
  dfButtonsStyle,
  dfCopiesStyle,
  dfLineStyle,
  dfOutsideStyle,
} from '../../../../components/dpia/dpia.styles';
import {
  Button,
  ErrorState,
  Form,
  Note,
  SidePanel,
  SkeletonList,
} from '../../../../components/ui';
import { CombinedDutyOnRecord } from '../../../../components/ui/CombinedDutyOnRecord';
import { RecordPage } from '../../../../components/templates';
import { usePublishRecordTrail } from '../../../../components/app/record-trail';
import { pageStackStyle } from '../../../../components/lead/lead.styles';

/** Any of the three opens it: who writes or signs an assessment has to be able to read it. */
const READ_CODES = [
  'dpia-assessment.read',
  'dpia-assessment.manage',
  'dpia-assessment.sign',
];

interface Opened {
  form: DpiaOfficialForm;
  record: DpiaAssessment;
  signer: { nameShown: string | null; jobShown: string | null };
  officer: DpiaOfficer | null;
}

/**
 * MODULE 11 item 9 — one impact assessment on the directorate's own form.
 *
 * It is written one section at a time. What is typed and not yet saved is held apart from what is
 * saved (`lib/pdpl/dpia-draft.ts`), so a refusal, a colleague's save or another screen never costs
 * the reader what he typed.
 */
export default function DpiaAssessmentPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const canRead = hasAnyPermission(user, READ_CODES);
  const canWrite = hasPermission(user, 'dpia-assessment.manage');
  const canSign = hasPermission(user, 'dpia-assessment.sign');

  const [opened, setOpened] = useState<Opened | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [section, setSection] = useState<DpiaSectionId>('intro');
  const [edits, setEdits] = useState<DpiaEdits>(NO_EDITS);
  const [theirs, setTheirs] = useState<DpiaTheirs>(NOTHING_OF_THEIRS);
  const [notice, setNotice] = useState<'saved' | 'latest' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [outdated, setOutdated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<
    'close' | 'sign' | 'officer-paper' | null
  >(null);
  const userId = user?.id;

  const load = useCallback(async () => {
    if (!canRead || userId === undefined) return;
    try {
      const form = await getDpiaOfficialForm();
      const { assessment, signer, officer } = await getDpiaAssessment(id);
      const kept = keptUnsaved(userId, id);
      setOpened({ form, record: assessment, signer, officer });
      setEdits(kept?.edits ?? NO_EDITS);
      const moved =
        kept !== null && kept.opened.updatedAt !== assessment.updatedAt;
      setTheirs(
        moved
          ? writtenByOthers(kept.opened, assessment, kept.edits)
          : NOTHING_OF_THEIRS,
      );
      setNotice(moved && assessment.stage === 'WRITING' ? 'latest' : null);
      setError(null);
      setOutdated(false);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'm11dDpiaRefusalAct', 'dpia-assessment.read')
          : actionErrorText(err, t, 'm11dDpiaRecordLoadError'),
      );
    }
  }, [canRead, userId, id, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  const record = opened?.record ?? null;
  const unsaved = useMemo(
    () =>
      record === null
        ? []
        : DPIA_SECTIONS.filter((s) => isUnsaved(record, edits, s)),
    [record, edits],
  );

  useEffect(() => {
    if (record !== null && userId !== undefined)
      keepUnsaved(userId, record, edits);
  }, [userId, record, edits]);

  const hasUnsaved = unsaved.length > 0;

  usePublishRecordTrail(
    record
      ? [
          { label: t('navDpiaAssessments'), href: '/dpia-assessments' },
          { label: record.subject },
        ]
      : [],
  );

  if (!user) return null;
  if (!canRead)
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusal(
            t,
            'm11dDpiaRefusalAct',
            'dpia-assessment.read',
          )}
        />
      </main>
    );
  if (loadError !== null)
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={loadError}
          action={
            <Button variant="secondary" onClick={() => void load()}>
              {t('m12cRetry')}
            </Button>
          }
        />
      </main>
    );
  if (opened === null || record === null)
    return (
      <main style={pageStackStyle}>
        <SkeletonList rows={5} label={t('commonLoading')} />
      </main>
    );

  const { form, signer, officer } = opened;
  const writing = record.stage === 'WRITING';
  const shape = DPIA_SECTIONS.find((s) => s.id === section) ?? DPIA_SECTIONS[0];
  const fillable = shape.boxes.length > 0 || shape.table !== undefined;
  const missing = writing ? sectionsMissing(record.missing) : [];

  const failed = (err: unknown) => {
    setError(actionErrorText(err, t, 'm11dDpiaActError'));
    setOutdated(
      err instanceof ApiError &&
        (err.code === 'DPIA_CHANGED_SINCE_OPENED' ||
          err.code === 'DPIA_IS_CLOSED'),
    );
  };
  const changing = (next: (before: DpiaEdits) => DpiaEdits) => {
    setNotice(null);
    setEdits(next);
  };
  const edit: EditDpia = {
    text: (box, value) =>
      changing((e) => ({ ...e, text: { ...e.text, [box]: value } })),
    risks: (rows) => changing((e) => ({ ...e, risks: rows })),
    measures: (rows) => changing((e) => ({ ...e, measures: rows })),
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await saveDpiaSection(
        record.id,
        record.updatedAt,
        sectionBody(record, edits, shape),
      );
      setOpened({ ...opened, record: saved });
      setEdits((e) => withoutSection(e, shape));
      setTheirs(NOTHING_OF_THEIRS);
      setNotice('saved');
    } catch (err) {
      failed(err);
    } finally {
      setBusy(false);
    }
  };

  const close = async () => {
    setBusy(true);
    setError(null);
    try {
      const closed = await closeDpiaForSignature(record.id, record.updatedAt);
      setOpened({ ...opened, record: closed });
      setPanel(null);
      setSection('signatures');
      setNotice(null);
    } catch (err) {
      failed(err);
    } finally {
      setBusy(false);
    }
  };

  const print = async () => {
    setBusy(true);
    setError(null);
    try {
      saveBlob(await printDpiaForm(record.id), `${record.subject}.pdf`);
    } catch (err) {
      setError(actionErrorText(err, t, 'm11dDpiaPrintError'));
    } finally {
      setBusy(false);
    }
  };

  /* OWNER DECISION 242/6 — «تقييم جديد من هذا». A closed assessment stays as it was signed; what is
     wrong in it is put right in a new one, begun with its content and none of its signatures. */
  const copy = async () => {
    setBusy(true);
    setError(null);
    try {
      const made = await copyDpiaAssessment(record.id);
      router.push(`/dpia-assessments/${made.id}`);
    } catch (err) {
      setError(actionErrorText(err, t, 'm18bDpiaCopyError'));
      setBusy(false);
    }
  };

  const goTo = (next: DpiaSectionId) => {
    setSection(next);
    setPanel(null);
    setNotice(null);
  };
  const sectionButtons = (sections: readonly SectionShape[]) => (
    <div style={dfButtonsStyle}>
      {sections.map((s) => (
        <Button
          key={s.id}
          variant="ghost"
          size="sm"
          onClick={() => goTo(s.id)}
          data-dpia-go-to={s.id}
        >
          {t(s.labelKey)}
        </Button>
      ))}
    </div>
  );

  const latestButton = outdated ? (
    <Button
      variant="secondary"
      onClick={() => {
        setPanel(null);
        void load();
      }}
      data-testid="dpia-open-latest"
    >
      {t('m11dDpiaOpenLatest')}
    </Button>
  ) : null;

  const signedAll = record.stage === 'SIGNED';
  const mainAct =
    writing && canWrite ? (
      <Button
        variant="primary"
        onClick={() => {
          setError(null);
          setPanel('close');
        }}
        data-testid="dpia-close"
      >
        {t('m11dDpiaClose')}
      </Button>
    ) : record.stage === 'SIGNING' && canSign ? (
      <Button
        variant="primary"
        onClick={() => {
          setSection('signatures');
          setPanel('sign');
        }}
        data-testid="dpia-sign"
      >
        {t('m11dDpiaSign')}
      </Button>
    ) : null;

  return (
    <main style={pageStackStyle}>
      <RecordPage
        data-dpia-record={record.id}
        monogram={initialsFrom(record.subject)}
        name={record.subject}
        status={{
          label: t(DPIA_STAGE_LABEL[record.stage]),
          tone: DPIA_STAGE_TONE[record.stage],
        }}
        facts={[
          {
            label: t('m11dDpiaColSigned'),
            value: t('m11dDpiaSignedOf', {
              done: formatNumber(record.signedRows, language),
              all: formatNumber(DPIA_ROW_COUNT, language),
            }),
          },
          {
            label: t('m11dDpiaColBy'),
            value: record.createdByName ?? t('commonNameNotResolved'),
          },
          {
            label: t('m11dDpiaColOn'),
            value: formatDate(record.createdAt, language),
          },
        ]}
        primaryAction={mainAct}
        moreActions={
          <>
            <Button
              variant="secondary"
              loading={busy}
              onClick={() => void print()}
              data-testid="dpia-print"
            >
              {t('m11dDpiaPrint')}
            </Button>
            {!writing && canWrite ? (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => void copy()}
                data-testid="dpia-copy"
              >
                {t('m18bDpiaCopy')}
              </Button>
            ) : null}
          </>
        }
        journey={[]}
        journeyLabels={null}
        alerts={
          <div style={dfOutsideStyle}>
            {error !== null && panel === null ? (
              <ErrorState title={error} action={latestButton} />
            ) : null}
            {notice ? (
              <Note
                role="status"
                tone={notice === 'saved' ? 'info' : 'warning'}
              >
                {t(
                  notice === 'saved' ? 'm11dDpiaSaved' : 'm11dDpiaLatestOpened',
                )}
              </Note>
            ) : null}
            {writing && hasUnsaved ? (
              <Note tone="warning" data-dpia-unsaved="">
                {t('m11dDpiaUnsaved', {
                  sections: unsaved.map((s) => t(s.labelKey)).join('، '),
                })}
              </Note>
            ) : null}
            {!writing && hasUnsaved ? (
              <Note tone="warning" data-dpia-too-late="">
                <p style={dfLineStyle}>{t('m11dDpiaClosedMeanwhile')}</p>
                {Object.entries(edits.text).map(([box, typed]) => (
                  <p key={box} style={dfAnswerStyle} dir="auto">
                    {typed}
                  </p>
                ))}
              </Note>
            ) : null}
            {canWrite && missing.length > 0 ? (
              <div data-dpia-missing="">
                <p style={dfLineStyle}>{t('m11dDpiaMissing')}</p>
                {sectionButtons(missing)}
              </div>
            ) : null}
            <Origins record={record} canCopy={!writing && canWrite} />
          </div>
        }
        tabs={DPIA_SECTIONS.map((s) => ({
          key: s.id,
          label: t(s.labelKey),
          count: null,
        }))}
        activeTab={section}
        onSelectTab={(picked) => {
          const next = DPIA_SECTIONS.find((s) => s.id === picked);
          if (next) goTo(next.id);
        }}
        tabStripLabel={t('m11dDpiaSections')}
      >
        {writing && canWrite && fillable ? (
          <Form
            key={section}
            labels={officialLabels(form, record, edits)}
            onValidSubmit={() => void save()}
            data-testid="dpia-section"
          >
            <div style={dfOutsideStyle}>
              <OfficialFormSection
                section={section}
                form={form}
                record={record}
                edits={edits}
                edit={edit}
              />
              <Theirs
                shape={shape}
                theirs={theirs}
                onTake={(box, text) => {
                  edit.text(box, text);
                  setTheirs((before) => {
                    const left = { ...before.text };
                    delete left[box];
                    return { ...before, text: left };
                  });
                }}
              />
              {shape.table ? (
                <TableButtons
                  table={shape.table}
                  rows={
                    (shape.table === 'risks'
                      ? shownRisks(record, edits)
                      : shownMeasures(record, edits)
                    ).length
                  }
                  onAdd={() =>
                    shape.table === 'risks'
                      ? edit.risks([...shownRisks(record, edits), EMPTY_RISK])
                      : edit.measures([
                          ...shownMeasures(record, edits),
                          EMPTY_MEASURE,
                        ])
                  }
                  onDrop={(at) =>
                    shape.table === 'risks'
                      ? edit.risks(
                          shownRisks(record, edits).filter((_, i) => i !== at),
                        )
                      : edit.measures(
                          shownMeasures(record, edits).filter(
                            (_, i) => i !== at,
                          ),
                        )
                  }
                />
              ) : null}
              <div style={dfButtonsStyle}>
                <Button
                  type="submit"
                  variant="secondary"
                  loading={busy}
                  data-testid="dpia-save"
                >
                  {t('m11dDpiaSaveSection')}
                </Button>
              </div>
            </div>
          </Form>
        ) : (
          <div style={dfOutsideStyle}>
            <OfficialFormSection
              section={section}
              form={form}
              record={record}
              edits={NO_EDITS}
              edit={null}
            />
            {section === 'signatures' ? (
              <>
                <SignatureFacts record={record} />
                <OfficerRow
                  record={record}
                  officer={officer}
                  canSign={canSign}
                  onUpload={() => {
                    setError(null);
                    setPanel('officer-paper');
                  }}
                />
              </>
            ) : null}
          </div>
        )}
      </RecordPage>

      {/* The bell: the paper the officer signed was uploaded and not saved. */}
      <OpenForUnsavedPaper
        onArrive={() => {
          setSection('signatures');
          setPanel('officer-paper');
        }}
      />
      <UnsavedLeaveGuard active={writing && canWrite && hasUnsaved} />

      <SidePanel
        open={panel === 'close'}
        heading={t('m11dDpiaClose')}
        closeLabel={t('commonClose')}
        onClose={() => setPanel(null)}
        error={error}
        testId="dpia-close-panel"
      >
        <div style={dfOutsideStyle}>
          {hasUnsaved ? (
            <>
              <p style={dfLineStyle}>{t('m11dDpiaCloseUnsaved')}</p>
              {sectionButtons(unsaved)}
            </>
          ) : missing.length > 0 ? (
            <>
              <p style={dfLineStyle}>{t('m11dDpiaCloseMissing')}</p>
              {sectionButtons(missing)}
            </>
          ) : (
            <>
              <p style={dfLineStyle}>{t('m11dDpiaCloseExplain')}</p>
              {latestButton ?? (
                <Button
                  variant="primary"
                  loading={busy}
                  onClick={() => void close()}
                  data-testid="dpia-close-confirm"
                >
                  {t('m11dDpiaClose')}
                </Button>
              )}
            </>
          )}
        </div>
      </SidePanel>

      {canSign && !signedAll ? (
        <SignRowPanel
          key={record.signedRows}
          open={panel === 'sign'}
          form={form}
          record={record}
          signer={signer}
          officer={officer}
          user={user}
          onClose={() => setPanel(null)}
          onSigned={(after) => {
            setOpened({ ...opened, record: after });
            setPanel(null);
            setNotice(null);
          }}
        />
      ) : null}
      {canSign &&
      record.stage === 'SIGNING' &&
      officer !== null &&
      officer.placement === 'OUTSIDE' ? (
        <OfficerPaperPanel
          key={`paper-${record.signedRows}`}
          open={panel === 'officer-paper'}
          form={form}
          record={record}
          officer={officer}
          onClose={() => setPanel(null)}
          onSigned={(after) => {
            setOpened({ ...opened, record: after });
            setPanel(null);
            setNotice(null);
          }}
        />
      ) : null}
    </main>
  );
}

/**
 * OWNER DECISION 242/6 — where this assessment came from and what came from it: the closed one it
 * was begun from, the screening it was opened from, and the new ones begun from it. Ours, so it
 * stands above the form and never inside its frame.
 */
function Origins({
  record,
  canCopy,
}: {
  record: DpiaAssessment;
  canCopy: boolean;
}) {
  const { t, language } = useLanguage();
  const { copiedFrom, copies, screening } = record;
  if (copiedFrom === null && screening === null && copies.length === 0)
    return canCopy ? (
      <p style={dfLineStyle} data-dpia-origins="">
        {t('m18bDpiaCopyExplain')}
      </p>
    ) : null;
  return (
    <div style={dfOutsideStyle} data-dpia-origins="">
      {copiedFrom ? (
        <p style={dfLineStyle}>
          <Link
            href={`/dpia-assessments/${copiedFrom.id}`}
            data-testid="dpia-copied-from"
          >
            {t('m18bDpiaCopiedFrom', {
              التاريخ: formatDate(copiedFrom.createdAt, language),
              الموضوع: copiedFrom.subject,
            })}
          </Link>
        </p>
      ) : null}
      {screening ? (
        <p style={dfLineStyle}>
          <Link href="/dpia-screenings" data-testid="dpia-from-screening">
            {t('m18bDpiaFromScreening', {
              التاريخ: formatDate(screening.createdAt, language),
            })}
          </Link>
        </p>
      ) : null}
      {canCopy ? <p style={dfLineStyle}>{t('m18bDpiaCopyExplain')}</p> : null}
      {copies.length > 0 ? (
        <div data-dpia-copies="">
          <p style={dfLineStyle}>{t('m18bDpiaCopiesHeading')}</p>
          <ul style={dfCopiesStyle}>
            {copies.map((made) => (
              <li key={made.id}>
                <Link href={`/dpia-assessments/${made.id}`}>
                  {t('m18bDpiaCopyLine', {
                    الموضوع: made.subject,
                    التاريخ: formatDate(made.createdAt, language),
                  })}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/** What a colleague wrote in a box this reader is also writing in. Outside the form's frame. */
function Theirs({
  shape,
  theirs,
  onTake,
}: {
  shape: SectionShape;
  theirs: DpiaTheirs;
  onTake: (box: SectionShape['boxes'][number], text: string) => void;
}) {
  const { t } = useLanguage();
  if (shape.table)
    return theirs[shape.table] ? (
      <Note tone="warning">{t('m11dDpiaTheirsTable')}</Note>
    ) : null;
  return (
    <>
      {shape.boxes.map((box) => {
        const text = theirs.text[box];
        return text === undefined ? null : (
          <Note key={box} tone="warning" data-dpia-theirs={box}>
            <p style={dfLineStyle}>{t('m11dDpiaTheirs')}</p>
            <p style={dfAnswerStyle} dir="auto">
              {text === '' ? t('m11dDpiaEmptyBox') : text}
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onTake(box, text)}
              data-testid={`dpia-take-${box}`}
            >
              {t('m11dDpiaTakeTheirs')}
            </Button>
          </Note>
        );
      })}
    </>
  );
}

/** Adding and dropping rows is ours, so it stands under the form's table and not in it. */
function TableButtons({
  table,
  rows,
  onAdd,
  onDrop,
}: {
  table: 'risks' | 'measures';
  rows: number;
  onAdd: () => void;
  onDrop: (at: number) => void;
}) {
  const { t, language } = useLanguage();
  return (
    <>
      {rows === 0 ? (
        <Note tone="info">
          {t(table === 'risks' ? 'm11dDpiaNoRisks' : 'm11dDpiaNoMeasures')}
        </Note>
      ) : null}
      <div style={dfButtonsStyle}>
        <Button variant="secondary" onClick={onAdd} data-testid="dpia-add-row">
          {t('m11dDpiaAddRow')}
        </Button>
        {Array.from({ length: rows }, (_, i) => (
          <Button
            key={i}
            variant="ghost"
            size="sm"
            onClick={() => onDrop(i)}
            data-testid={`dpia-drop-row-${i}`}
          >
            {`${t('m11dDpiaDropRow')} · ${t('m11dDpiaRowN', {
              n: formatNumber(i + 1, language),
            })}`}
          </Button>
        ))}
      </div>
    </>
  );
}

/** Who signed more than one row and why: an office fact, printed below the form and never in it. */
function SignatureFacts({ record }: { record: DpiaAssessment }) {
  const { t } = useLanguage();
  const seconds = record.signatures.filter((s) => s.combinedDutyAct !== null);
  return (
    <div style={dfOutsideStyle} data-dpia-signature-facts="">
      {record.stage === 'WRITING' ? (
        <Note tone="info">{t('m11dDpiaSignAfterClose')}</Note>
      ) : null}
      {record.stage === 'SIGNED' ? (
        <Note tone="info">{t('m11dDpiaSignedAll')}</Note>
      ) : null}
      {seconds.map((s) => (
        <div key={s.row}>
          <p style={dfLineStyle}>
            {t('m11dDpiaSecondRow', { name: s.nameShown })}
          </p>
          <CombinedDutyOnRecord
            act={s.combinedDutyAct}
            testId={`dpia-second-row-${s.row}`}
          />
        </div>
      ))}
    </div>
  );
}
