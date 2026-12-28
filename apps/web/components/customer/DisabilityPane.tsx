'use client';

/**
 * MODULE 3 item 5 — a customer's disability and its medical report (owner decisions 213 rulings 3-4,
 * 232 ruling 6). Rendered only for a holder of `customer.disability.manage`.
 *
 * ⚠️ Whether a report is asked for comes from the api (`reportRequest`), never from a rule written a
 * second time here.
 */
import { useCallback, useEffect, useState } from 'react';

import {
  getDisability,
  openMedicalReport,
  recordDisability,
  recordReportSeen,
  uploadMedicalReport,
  type CustomerDisability,
  type DisabilityAnswer,
  type DisabilityDuration,
  type DisabilityKind,
} from '../../lib/customer/customer-disability-api';
import { saveBlob } from '../../lib/download-blob';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import { shrinkImage } from '../../lib/shrink-image';
import {
  ActForm,
  Button,
  Card,
  ErrorState,
  Field,
  FormCell,
  FormGrid,
  KeyValue,
  Note,
  PickList,
  Select,
  SidePanel,
  SkeletonList,
  TextArea,
} from '../ui';
import { FileChoice } from '../ui/FileChoice';
import { disabilityStackStyle, fileActionRowStyle } from './customer.styles';

const ANSWER_LABEL: Readonly<Record<DisabilityAnswer, TranslationKey>> = {
  NOT_ASKED: 'm3DisabilityNotAsked',
  NONE: 'm3DisabilityNone',
  RECORDED: 'm4DisabilityRecorded',
};
const ANSWERS = Object.keys(ANSWER_LABEL) as DisabilityAnswer[];
const KIND_LABEL: Readonly<Record<DisabilityKind, TranslationKey>> = {
  MOBILITY: 'm3DisabilityMobility',
  VISUAL: 'm3DisabilityVisual',
  HEARING: 'm3DisabilityHearing',
  INTELLECTUAL: 'm3DisabilityIntellectual',
  PSYCHOLOGICAL: 'm3DisabilityPsychological',
  OTHER: 'm3DisabilityOther',
};
const KINDS = Object.keys(KIND_LABEL) as DisabilityKind[];
const DURATION_LABEL: Readonly<Record<DisabilityDuration, TranslationKey>> = {
  PERMANENT: 'm3DisabilityPermanent',
  TEMPORARY: 'm3DisabilityTemporary',
};
const DURATIONS = Object.keys(DURATION_LABEL) as DisabilityDuration[];

/** The api's own limit (`STORED_FILE_MAX_BYTES`); an image above it is shrunk before it is sent. */
const REPORT_MAX_BYTES = 2 * 1024 * 1024;
const REASON_MIN = 10;

const EXTENSION: Readonly<Record<string, string>> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
};

type Panel = 'record' | 'upload' | null;

export function DisabilityPane({ customerId }: { customerId: string }) {
  const { t, language } = useLanguage();
  const [held, setHeld] = useState<CustomerDisability | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actError, setActError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setHeld(await getDisability(customerId));
      setLoadError(null);
    } catch (err) {
      setLoadError(actionErrorText(err, t, 'm3DisabilityLoadError'));
    }
  }, [customerId, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  async function act(work: () => Promise<void>, fallback: TranslationKey) {
    setBusy(true);
    setActError(null);
    setOutcome(null);
    try {
      await work();
    } catch (err) {
      setActError(actionErrorText(err, t, fallback));
    } finally {
      setBusy(false);
    }
  }

  function saved(next: CustomerDisability, sentence: TranslationKey) {
    setHeld(next);
    setPanel(null);
    setActError(null);
    setOutcome(t(sentence));
  }

  if (loadError)
    return (
      <div data-testid="customer-pane-disability">
        <ErrorState title={loadError} />
      </div>
    );
  if (held === null)
    return <SkeletonList rows={3} label={t('commonLoading')} />;

  const hasDisability = held.kinds.length > 0;
  const allPermanent = held.kinds.every(
    (entry) => entry.duration === 'PERMANENT',
  );
  const reportSentence: Record<
    CustomerDisability['reportRequest'],
    TranslationKey | null
  > = {
    NONE: null,
    ASK: 'm3ReportAsk',
    NOT_AGAIN: 'm3ReportNotAgain',
    MAY_ASK_AGAIN: 'm3ReportMayAskAgain',
  };
  const sentence = reportSentence[held.reportRequest];

  return (
    <div data-testid="customer-pane-disability">
      <Card title={t('m3DisabilityTab')}>
        <div style={disabilityStackStyle}>
          <Note tone="neutral">{t('m3DisabilityNoPrice')}</Note>
          <KeyValue
            data-testid="disability-facts"
            rows={[
              {
                term: t('m3DisabilityField'),
                value:
                  held.kinds.length > 0
                    ? held.kinds
                        .map((entry) =>
                          t('m7DisabilityKindAndDuration', {
                            النوع: t(KIND_LABEL[entry.kind]),
                            المدة: t(DURATION_LABEL[entry.duration]),
                          }),
                        )
                        .join('، ')
                    : t(ANSWER_LABEL[held.answer]),
              },
              ...(hasDisability
                ? [
                    {
                      term: t('m3ReportSeen'),
                      value: held.reportSeenAt
                        ? t('m3ReportSeenBy', {
                            name:
                              held.reportSeenByName ?? t('m3SomebodyWhoLeft'),
                            date: formatDate(held.reportSeenAt, language),
                          })
                        : t('m3ReportNotSeen'),
                    },
                    {
                      term: t('m3ReportFile'),
                      value: held.reportStoredAt
                        ? t('m3ReportStoredOn', {
                            date: formatDate(held.reportStoredAt, language),
                          })
                        : t('m3ReportNoFile'),
                    },
                  ]
                : []),
            ]}
          />
          {sentence ? (
            <p data-testid="disability-report-request">{t(sentence)}</p>
          ) : null}
          {outcome ? (
            <p role="status" data-testid="disability-outcome">
              {outcome}
            </p>
          ) : null}
          {actError ? (
            <Note tone="warning" role="alert">
              {actError}
            </Note>
          ) : null}
          <div style={fileActionRowStyle}>
            <Button
              data-testid="disability-edit"
              variant={hasDisability ? 'secondary' : 'primary'}
              onClick={() => {
                setOutcome(null);
                setPanel('record');
              }}
            >
              {t(
                held.answer === 'NOT_ASKED'
                  ? 'm3DisabilityRecord'
                  : 'm3DisabilityChange',
              )}
            </Button>
            {hasDisability && (held.reportSeenAt === null || !allPermanent) ? (
              <Button
                data-testid="disability-seen"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    saved(
                      await recordReportSeen(customerId),
                      'm3ReportSeenSaved',
                    );
                  }, 'm3DisabilitySaveError')
                }
              >
                {t('m3ReportSeen')}
              </Button>
            ) : null}
            {hasDisability ? (
              <Button
                data-testid="disability-upload"
                variant="secondary"
                onClick={() => {
                  setOutcome(null);
                  setPanel('upload');
                }}
              >
                {t(held.reportStoredAt ? 'm3ReportReplace' : 'm3ReportUpload')}
              </Button>
            ) : null}
            {held.reportStoredAt ? (
              <Button
                data-testid="disability-open"
                variant="secondary"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    const file = await openMedicalReport(customerId);
                    saveBlob(
                      file,
                      `${t('m3ReportFileName')}.${EXTENSION[file.type] ?? 'pdf'}`,
                    );
                  }, 'm3ReportOpenError')
                }
              >
                {t('m3ReportOpen')}
              </Button>
            ) : null}
          </div>
          {held.reportStoredAt ? <p>{t('m3ReportOpenAudited')}</p> : null}
        </div>
      </Card>
      {panel === 'record' ? (
        <RecordPanel
          customerId={customerId}
          held={held}
          onClose={() => setPanel(null)}
          onSaved={(next) => saved(next, 'm3DisabilitySaved')}
        />
      ) : null}
      {panel === 'upload' ? (
        <UploadPanel
          customerId={customerId}
          replacesAfterDays={
            held.reportStoredAt === null ? null : held.replacedReportDays
          }
          needsReason={held.reportStoredAt !== null && allPermanent}
          onClose={() => setPanel(null)}
          onSaved={(next) => saved(next, 'm3ReportSaved')}
        />
      ) : null}
    </div>
  );
}

const durationField = (kind: DisabilityKind) => `duration-${kind}`;

function RecordPanel({
  customerId,
  held,
  onClose,
  onSaved,
}: {
  customerId: string;
  held: CustomerDisability;
  onClose: () => void;
  onSaved: (next: CustomerDisability) => void;
}) {
  const { t } = useLanguage();
  const [answer, setAnswer] = useState<DisabilityAnswer>(held.answer);
  const [kinds, setKinds] = useState<DisabilityKind[]>(
    held.kinds.map((entry) => entry.kind),
  );
  const [durations, setDurations] = useState<
    Partial<Record<DisabilityKind, DisabilityDuration>>
  >(
    Object.fromEntries(held.kinds.map((entry) => [entry.kind, entry.duration])),
  );
  const [busy, setBusy] = useState(false);
  const labels = {
    answer: t('m3DisabilityField'),
    kinds: t('m4DisabilityKinds'),
    ...Object.fromEntries(
      KINDS.map((code) => [
        durationField(code),
        t('m7DisabilityDurationOf', { النوع: t(KIND_LABEL[code]) }),
      ]),
    ),
  };
  const errors = useFieldErrors(labels);
  const isDisability = answer === 'RECORDED';
  const dropsReport =
    !isDisability &&
    (held.reportStoredAt !== null || held.reportSeenAt !== null);

  async function save() {
    setBusy(true);
    errors.clear();
    try {
      onSaved(
        await recordDisability(customerId, {
          answer,
          kinds: isDisability
            ? kinds.flatMap((kind) => {
                const duration = durations[kind];
                return duration ? [{ kind, duration }] : [];
              })
            : undefined,
          openedAt: held.updatedAt ?? undefined,
        }),
      );
    } catch (err) {
      errors.capture(err, 'm3DisabilitySaveError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SidePanel
      open
      heading={t('m3DisabilityPanel')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={errors.banner}
      testId="disability-panel"
    >
      <ActForm
        labels={labels}
        onValidSubmit={save}
        submitLabel={t('m3DisabilitySave')}
        busyLabel={t('commonWorking')}
        busy={busy}
        serverError={errors.fieldError}
        variant="primary"
        submitTestId="disability-save"
      >
        <FormGrid>
          <FormCell span={6}>
            <Field
              label={labels.answer}
              name="answer"
              hint={t('m3DisabilityOptional')}
              error={errors.fieldError('answer')}
            >
              {(fp) => (
                <Select
                  {...fp}
                  name="answer"
                  value={answer}
                  onChange={(e) =>
                    setAnswer(e.target.value as DisabilityAnswer)
                  }
                  data-testid="disability-answer"
                >
                  {ANSWERS.map((code) => (
                    <option key={code} value={code}>
                      {t(ANSWER_LABEL[code])}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </FormCell>
          {isDisability ? (
            <FormCell span={6}>
              <Field
                label={labels.kinds}
                name="kinds"
                required
                error={errors.fieldError('kinds')}
              >
                {(fp) => (
                  <PickList
                    multiple
                    name="kinds"
                    required
                    label={labels.kinds}
                    options={KINDS.map((code) => ({
                      value: code,
                      label: t(KIND_LABEL[code]),
                    }))}
                    selected={kinds}
                    onChange={(next) => setKinds(next as DisabilityKind[])}
                    testId="disability-kinds"
                    invalid={fp['aria-invalid']}
                    describedBy={fp['aria-describedby']}
                  />
                )}
              </Field>
            </FormCell>
          ) : null}
          {isDisability
            ? kinds.map((kind) => (
                <FormCell key={kind} span={6}>
                  <Field
                    label={t('m7DisabilityDurationOf', {
                      النوع: t(KIND_LABEL[kind]),
                    })}
                    name={durationField(kind)}
                    required
                    error={errors.fieldError(durationField(kind))}
                  >
                    {(fp) => (
                      <Select
                        {...fp}
                        name={durationField(kind)}
                        required
                        value={durations[kind] ?? ''}
                        onChange={(e) =>
                          setDurations({
                            ...durations,
                            [kind]:
                              e.target.value === ''
                                ? undefined
                                : (e.target.value as DisabilityDuration),
                          })
                        }
                        data-testid={`disability-duration-${kind}`}
                      >
                        <option value="">{t('m3NoChoice')}</option>
                        {DURATIONS.map((code) => (
                          <option key={code} value={code}>
                            {t(DURATION_LABEL[code])}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                </FormCell>
              ))
            : null}
        </FormGrid>
        {dropsReport ? (
          <Note tone="warning" data-testid="disability-drops-report">
            {t('m3DisabilityDropsReport')}
          </Note>
        ) : null}
      </ActForm>
    </SidePanel>
  );
}

function UploadPanel({
  customerId,
  needsReason,
  replacesAfterDays,
  onClose,
  onSaved,
}: {
  customerId: string;
  needsReason: boolean;
  replacesAfterDays: number | null;
  onClose: () => void;
  onSaved: (next: CustomerDisability) => void;
}) {
  const { t } = useLanguage();
  const [file, setFile] = useState<File | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const labels = {
    file: t('m3ReportFile'),
    correctionReason: t('m3ReportReplaceReason'),
  };
  const errors = useFieldErrors(labels);

  async function save() {
    if (file === null) return;
    setBusy(true);
    errors.clear();
    try {
      onSaved(
        await uploadMedicalReport(
          customerId,
          await shrinkImage(file, REPORT_MAX_BYTES),
          needsReason ? reason.trim() : undefined,
        ),
      );
    } catch (err) {
      errors.capture(err, 'm3ReportUploadError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SidePanel
      open
      heading={t(needsReason ? 'm3ReportReplace' : 'm3ReportUpload')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={errors.banner}
      testId="disability-upload-panel"
    >
      <ActForm
        labels={labels}
        onValidSubmit={save}
        submitLabel={t('m3ReportUpload')}
        busyLabel={t('commonWorking')}
        busy={busy}
        serverError={errors.fieldError}
        variant="primary"
        submitTestId="disability-upload-save"
      >
        {needsReason ? (
          <Note tone="neutral">{t('m3ReportNotAgain')}</Note>
        ) : null}
        {replacesAfterDays !== null ? (
          <Note tone="warning" data-testid="disability-replaced-deleted">
            {t('m11ReportReplacedDeleted', { الأيام: replacesAfterDays })}
          </Note>
        ) : null}
        <Field
          label={labels.file}
          name="file"
          required
          hint={t('m3ReportFileHint')}
          error={errors.fieldError('file')}
        >
          {(fp) => (
            <FileChoice
              control={fp}
              name="file"
              required
              accept="application/pdf,image/png,image/jpeg"
              file={file}
              onChoose={setFile}
              testId="disability-file"
            />
          )}
        </Field>
        {needsReason ? (
          <Field
            label={labels.correctionReason}
            name="correctionReason"
            required
            error={errors.fieldError('correctionReason')}
          >
            {(fp) => (
              <TextArea
                {...fp}
                name="correctionReason"
                dir="auto"
                rows={3}
                required
                minLength={REASON_MIN}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                data-testid="disability-reason"
              />
            )}
          </Field>
        ) : null}
      </ActForm>
    </SidePanel>
  );
}
