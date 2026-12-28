'use client';

import {
  useCallback,
  useEffect,
  useState,
  type InputHTMLAttributes,
} from 'react';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { ApiError } from '../../../lib/auth/api-client';
import { useLanguage } from '../../../lib/i18n/language-context';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { formatDate, formatDateTime } from '../../../lib/i18n/format';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import { permissionNameAr } from '../../../lib/admin/permission-names';
import type { TranslationKey } from '../../../lib/i18n/translations';
import {
  getNationalImport,
  getScreeningListAge,
  importNationalList,
  listNationalImports,
  publishNationalImport,
  rejectNationalImport,
  updateScreeningListAge,
  type ListAgeFinding,
  type ListAgeView,
  type NationalImport,
  type NationalImportList,
  type NationalImportPreview,
  type NationalImportStatus,
} from '../../../lib/module15/module15-api';
import { listName, listVersionText } from '../../../lib/module15/wording';
import {
  Badge,
  Button,
  DateField,
  EmptyState,
  ErrorState,
  Field,
  Form,
  Note,
  SidePanel,
  SkeletonList,
  TextArea,
  TextInput,
  type BadgeTone,
} from '../../../components/ui';
import { FileChoice } from '../../../components/ui/FileChoice';
import { Ltr } from '../../../components/ui/Ltr';
import { SettingsPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfNarrowFieldStyle,
  cfQuietStyle,
  cfRowStyle,
  cfTightStackStyle,
} from '../../../components/claim/claim-follow.styles';
import { brPanelStackStyle } from '../../../components/broker-relations/broker-relations.styles';
import { withoutPlusSign } from '../../../components/broker-relations/shared';

/*
 * MODULE 15 item 4 — the Jordanian national list, imported by hand: the file, the date it was
 * issued, who imported it, the preview, then publish or reject. ⛔ No scraping and no
 * commercial provider.
 *
 * And item 5 (owner decision 224/3) — how old a list may be. Two numbers the OFFICE sets: days
 * for the lists that update themselves, months for the national list. They are not legal
 * values and this screen cites nothing for them.
 *
 * Who sees what: the imports list is read by `watchlist.national.import` or `sanctions.screen`
 * and its controls are drawn only for the first; the ages are read by those two and by
 * `screening.list-age.manage`, which alone is offered the edit.
 */

/** A table saved as text. The store's own reader decides; this only narrows the chooser. */
const LIST_FILE_ACCEPT = '.csv,text/csv,text/plain';

type Tab = 'imports' | 'age';

const STATUS: Record<
  NationalImportStatus,
  { label: TranslationKey; tone: BadgeTone }
> = {
  DOWNLOADED: { label: 'm15NatStatusDownloaded', tone: 'neutral' },
  VALIDATED: { label: 'm15NatStatusValidated', tone: 'warning' },
  PUBLISHED: { label: 'm15NatStatusPublished', tone: 'success' },
  SUPERSEDED: { label: 'm15NatStatusSuperseded', tone: 'neutral' },
  REJECTED: { label: 'm15NatStatusRejected', tone: 'danger' },
};

const AGE_STATE: Record<
  ListAgeFinding['state'],
  { label: TranslationKey; tone: BadgeTone }
> = {
  WITHIN: { label: 'm15AgeWithin', tone: 'success' },
  OLDER: { label: 'm15AgeOlder', tone: 'warning' },
  NOT_LOADED: { label: 'm15AgeNotLoaded', tone: 'danger' },
};

export default function WatchlistNationalPage() {
  const { user } = useAuth();
  const { t, language } = useLanguage();

  const canImport = hasPermission(user, 'watchlist.national.import');
  const canReadImports = canImport || hasPermission(user, 'sanctions.screen');
  const canManageAge = hasPermission(user, 'screening.list-age.manage');
  const canRead = canReadImports || canManageAge;

  const [tab, setTab] = useState<Tab>(canReadImports ? 'imports' : 'age');
  const [imports, setImports] = useState<NationalImportList | null>(null);
  const [age, setAge] = useState<ListAgeView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // the upload panel
  const [uploadOpen, setUploadOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [issuedOn, setIssuedOn] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);

  // the preview panel
  const [preview, setPreview] = useState<NationalImportPreview | null>(null);
  const [previewNote, setPreviewNote] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewBusy, setPreviewBusy] = useState<
    'open' | 'publish' | 'reject' | null
  >(null);
  const [rejectReason, setRejectReason] = useState('');

  // the limits panel
  const [limitsOpen, setLimitsOpen] = useState(false);
  const [days, setDays] = useState('');
  const [months, setMonths] = useState('');
  const [limitsError, setLimitsError] = useState<string | null>(null);
  const [limitsBusy, setLimitsBusy] = useState(false);

  const effectiveTab: Tab = canReadImports ? tab : 'age';

  const load = useCallback(async () => {
    if (!canRead) return;
    try {
      if (effectiveTab === 'imports') {
        setImports(await listNationalImports());
      } else {
        setAge(await getScreeningListAge());
      }
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusalAnyOf(t, 'm15NatRefusalAct', [
              'watchlist.national.import',
              'sanctions.screen',
              'screening.list-age.manage',
            ])
          : actionErrorText(err, t, 'm15LoadError'),
      );
    }
  }, [canRead, effectiveTab, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (!user) return null;

  if (!canRead) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusalAnyOf(t, 'm15NatRefusalAct', [
            'watchlist.national.import',
            'sanctions.screen',
            'screening.list-age.manage',
          ])}
          data-testid="watchlist-national-refused"
        />
      </main>
    );
  }

  const date = (iso: string | null | undefined) =>
    iso ? formatDate(iso, language) : t('m15NotRecorded');

  function openUpload() {
    setMessage(null);
    setUploadError(null);
    setFile(null);
    setIssuedOn('');
    setUploadOpen(true);
  }

  async function upload() {
    if (file === null) return;
    setUploadBusy(true);
    setUploadError(null);
    try {
      const answer = await importNationalList(file, issuedOn);
      await load();
      setUploadOpen(false);
      // The upload's own answer IS the preview: it opens at once, saying the file was read.
      setRejectReason('');
      setPreviewError(null);
      setPreviewNote(t('m15NatUploaded'));
      setPreview(answer);
    } catch (err) {
      setUploadError(actionErrorText(err, t, 'm15ActionError'));
    } finally {
      setUploadBusy(false);
    }
  }

  async function openPreview(row: NationalImport) {
    setMessage(null);
    setPreviewBusy('open');
    try {
      const answer = await getNationalImport(row.id);
      setRejectReason('');
      setPreviewError(null);
      setPreviewNote(null);
      setPreview(answer);
    } catch (err) {
      setMessage(actionErrorText(err, t, 'm15LoadError'));
    } finally {
      setPreviewBusy(null);
    }
  }

  async function decide(act: 'publish' | 'reject') {
    if (preview === null) return;
    setPreviewBusy(act);
    setPreviewError(null);
    try {
      if (act === 'publish') {
        await publishNationalImport(preview.import.id);
      } else {
        await rejectNationalImport(preview.import.id, rejectReason.trim());
      }
      await load();
      setPreview(null);
      setMessage(t(act === 'publish' ? 'm15NatPublished' : 'm15NatRejected'));
    } catch (err) {
      setPreviewError(actionErrorText(err, t, 'm15ActionError'));
    } finally {
      setPreviewBusy(null);
    }
  }

  function openLimits() {
    setMessage(null);
    setLimitsError(null);
    setDays(String(age?.limits?.daysAutomatic ?? ''));
    setMonths(String(age?.limits?.monthsNational ?? ''));
    setLimitsOpen(true);
  }

  async function saveLimits() {
    setLimitsBusy(true);
    setLimitsError(null);
    try {
      setAge(
        await updateScreeningListAge({
          daysAutomatic: Number(days),
          monthsNational: Number(months),
        }),
      );
      setLimitsOpen(false);
      setMessage(t('m15Saved'));
    } catch (err) {
      setLimitsError(actionErrorText(err, t, 'm15ActionError'));
    } finally {
      setLimitsBusy(false);
    }
  }

  const ageCard = (finding: ListAgeFinding) => {
    const state = AGE_STATE[finding.state] ?? AGE_STATE.NOT_LOADED;
    return (
      <li
        key={finding.source}
        style={cfCardStyle}
        data-list-age-row={finding.source}
        data-list-age-state={finding.state}
      >
        <div style={cfRowStyle}>
          <h3 style={cfHeadingStyle}>{listName(t, finding.source)}</h3>
          <Badge tone={state.tone}>{t(state.label)}</Badge>
        </div>
        {finding.state === 'NOT_LOADED' ? (
          <p style={cfLineStyle}>{t('m15AgeNotLoadedLine')}</p>
        ) : (
          <p style={cfLineStyle}>
            {t('m15AgeAsOf', {
              التاريخ: date(finding.asOf),
              العمر: finding.ageDays ?? '—',
            })}
          </p>
        )}
        {finding.version ? (
          <p style={cfQuietStyle}>
            {t('m15AgeVersion')}{' '}
            {listVersionText(t, language, finding.version) ?? (
              <Ltr>{finding.version}</Ltr>
            )}
          </p>
        ) : null}
        <p style={cfQuietStyle}>
          {t(
            finding.limit?.unit === 'MONTHS'
              ? 'm15AgeLimitMonths'
              : 'm15AgeLimitDays',
            { الحد: finding.limit?.value ?? '—' },
          )}
        </p>
      </li>
    );
  };

  const importRows = imports?.items ?? [];
  const importsBody =
    imports === null ? (
      <SkeletonList rows={3} label={t('commonLoading')} />
    ) : importRows.length === 0 ? (
      <EmptyState
        title={t('m15NatEmpty')}
        description={t(canImport ? 'm15NatEmptyNext' : 'm15NatEmptyNextReader')}
        data-testid="national-imports-empty"
      />
    ) : (
      <ul style={cfListStyle} data-testid="national-imports-list">
        {importRows.map((row) => {
          const status = STATUS[row.status] ?? STATUS.DOWNLOADED;
          return (
            <li
              key={row.id}
              style={cfCardStyle}
              data-national-import={row.id}
              data-import-status={row.status}
            >
              <div style={cfRowStyle}>
                <h3 style={cfHeadingStyle}>
                  {row.fileName ? (
                    <bdi>{row.fileName}</bdi>
                  ) : (
                    t('m15NatUnnamedFile')
                  )}
                </h3>
                <Badge tone={status.tone}>{t(status.label)}</Badge>
              </div>
              <p style={cfLineStyle}>
                {row.issuedOn
                  ? t('m15NatIssuedLine', { التاريخ: date(row.issuedOn) })
                  : t('m15NatIssuedMissing')}
                {' · '}
                {t('m15NatRows', { العدد: row.recordCount ?? 0 })}
              </p>
              <p style={cfQuietStyle}>
                {t('m15NatImportedLine', {
                  الاسم: row.importedBy ?? t('m15NotRecorded'),
                  التاريخ: formatDateTime(row.importedAt, language),
                })}
              </p>
              {row.publishedAt ? (
                <p style={cfQuietStyle}>
                  {t('m15NatPublishedLine', {
                    الاسم: row.publishedBy ?? t('m15NotRecorded'),
                    التاريخ: formatDateTime(row.publishedAt, language),
                  })}
                </p>
              ) : null}
              {row.supersededAt ? (
                <p style={cfQuietStyle}>
                  {t('m15NatSupersededLine', {
                    التاريخ: date(row.supersededAt),
                  })}
                </p>
              ) : null}
              {row.rejectedAt ? (
                <p style={cfQuietStyle} data-import-rejected="">
                  {t('m15NatRejectedLine', {
                    التاريخ: date(row.rejectedAt),
                    السبب: row.rejectionReason ?? t('m15NotRecorded'),
                  })}
                </p>
              ) : null}
              <div style={cfRowStyle}>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={previewBusy === 'open'}
                  onClick={() => void openPreview(row)}
                  data-testid={`national-preview-${row.id}`}
                >
                  {t('m15NatOpenPreview')}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    );

  const ageLists = age?.lists ?? [];
  const ageBody =
    age === null ? (
      <SkeletonList rows={3} label={t('commonLoading')} />
    ) : (
      <div style={brPanelStackStyle}>
        <section
          style={cfCardStyle}
          aria-label={t('m15AgeLimitsHeading')}
          data-testid="list-age-limits"
        >
          <div style={cfRowStyle}>
            <h3 style={cfHeadingStyle}>{t('m15AgeLimitsHeading')}</h3>
            {canManageAge ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={openLimits}
                data-testid="list-age-edit"
              >
                {t('m15AgeEdit')}
              </Button>
            ) : null}
          </div>
          <p style={cfQuietStyle}>{t('m15AgeIntro')}</p>
          <p style={cfLineStyle} data-limit-days="">
            {t('m15AgeDaysAutomatic')}
            {': '}
            <Ltr>{String(age.limits?.daysAutomatic ?? '—')}</Ltr>
          </p>
          <p style={cfLineStyle} data-limit-months="">
            {t('m15AgeMonthsNational')}
            {': '}
            <Ltr>{String(age.limits?.monthsNational ?? '—')}</Ltr>
          </p>
        </section>
        <h3 style={cfHeadingStyle}>{t('m15AgeListsHeading')}</h3>
        {ageLists.length === 0 ? (
          <EmptyState
            title={t('m15AgeListsEmpty')}
            data-testid="list-age-empty"
          />
        ) : (
          <ul style={cfListStyle} data-testid="list-age-lists">
            {ageLists.map(ageCard)}
          </ul>
        )}
      </div>
    );

  const previewed = preview?.import ?? null;
  const awaiting = previewed?.status === 'VALIDATED';
  const sample = preview?.sample ?? [];

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('m15NatHeading')}
        description={t('m15NatIntro')}
        createAction={
          canImport && effectiveTab === 'imports' ? (
            <Button
              variant="primary"
              onClick={openUpload}
              data-testid="national-import-new"
            >
              {t('m15NatNew')}
            </Button>
          ) : undefined
        }
        tabs={[
          ...(canReadImports
            ? [{ key: 'imports', label: t('m15NatTabImports'), count: null }]
            : []),
          { key: 'age', label: t('m15NatTabAge'), count: null },
        ]}
        activeTab={effectiveTab}
        onSelectTab={(key) => {
          setMessage(null);
          setLoadError(null);
          setTab(key as Tab);
        }}
        tabStripLabel={t('m15NatHeading')}
        data-testid="watchlist-national"
      >
        <div style={brPanelStackStyle} data-testid="watchlist-national-body">
          {message ? (
            <Note
              tone="info"
              role="status"
              data-testid="watchlist-national-message"
            >
              {message}
            </Note>
          ) : null}
          {effectiveTab === 'imports' && !canImport ? (
            <Note tone="neutral" data-testid="national-read-only">
              {t('m15NatReadOnly', {
                الصلاحية: permissionNameAr('watchlist.national.import'),
              })}
            </Note>
          ) : null}
          {effectiveTab === 'imports' && imports?.inForce && !loadError ? (
            <section aria-label={t('m15NatInForce')}>
              <h3 style={cfHeadingStyle}>{t('m15NatInForce')}</h3>
              <ul style={cfListStyle} data-testid="national-in-force">
                {ageCard(imports.inForce)}
              </ul>
            </section>
          ) : null}
          {loadError ? (
            <ErrorState
              title={loadError}
              data-testid="watchlist-national-error"
            />
          ) : effectiveTab === 'imports' ? (
            importsBody
          ) : (
            ageBody
          )}
        </div>
      </SettingsPage>

      <SidePanel
        open={uploadOpen}
        heading={withoutPlusSign(t('m15NatNew'))}
        closeLabel={t('commonClose')}
        onClose={() => setUploadOpen(false)}
        testId="national-import-panel"
        error={uploadError}
      >
        {uploadOpen ? (
          <Form
            labels={{ file: t('m15NatFile'), issuedOn: t('m15NatIssuedOn') }}
            style={cfFormStyle}
            onValidSubmit={() => void upload()}
          >
            <Field
              label={t('m15NatFile')}
              name="file"
              hint={t('m15NatFileHint')}
              required
            >
              {(props) => (
                <FileChoice
                  control={props as InputHTMLAttributes<HTMLInputElement>}
                  name="file"
                  required
                  accept={LIST_FILE_ACCEPT}
                  file={file}
                  onChoose={setFile}
                  testId="national-import-file"
                />
              )}
            </Field>
            <DateField
              label={t('m15NatIssuedOn')}
              name="issuedOn"
              value={issuedOn}
              onChange={setIssuedOn}
              notFuture
              required
              hint={t('m15NatIssuedOnHint')}
              testId="national-import-issued-on"
            />
            <div>
              <Button
                type="submit"
                variant="primary"
                loading={uploadBusy}
                data-testid="national-import-upload"
              >
                {t('m15NatUpload')}
              </Button>
            </div>
          </Form>
        ) : null}
      </SidePanel>

      <SidePanel
        open={preview !== null}
        heading={t('m15NatPreviewHeading')}
        closeLabel={t('commonClose')}
        onClose={() => setPreview(null)}
        testId="national-preview-panel"
        error={previewError}
      >
        {preview && previewed ? (
          <div style={cfFormStyle}>
            {previewNote ? (
              <Note
                tone="info"
                role="status"
                data-testid="national-preview-note"
              >
                {previewNote}
              </Note>
            ) : null}
            <div style={cfTightStackStyle} data-testid="national-preview-facts">
              <div style={cfRowStyle}>
                <strong>
                  {previewed.fileName ? (
                    <bdi>{previewed.fileName}</bdi>
                  ) : (
                    t('m15NatUnnamedFile')
                  )}
                </strong>
                <Badge
                  tone={(STATUS[previewed.status] ?? STATUS.DOWNLOADED).tone}
                >
                  {t((STATUS[previewed.status] ?? STATUS.DOWNLOADED).label)}
                </Badge>
              </div>
              <p style={cfLineStyle}>
                {previewed.issuedOn
                  ? t('m15NatIssuedLine', { التاريخ: date(previewed.issuedOn) })
                  : t('m15NatIssuedMissing')}
              </p>
              <p style={cfLineStyle} data-preview-count="">
                {t('m15NatRows', { العدد: previewed.recordCount ?? 0 })}
              </p>
              {previewed.addedCount !== null &&
              previewed.addedCount !== undefined &&
              previewed.status !== 'VALIDATED' ? (
                <p style={cfQuietStyle}>
                  {t('m15NatAdded', { العدد: previewed.addedCount })}
                </p>
              ) : null}
              {preview.read ? (
                <ul style={cfListStyle} data-testid="national-preview-read">
                  <li style={cfQuietStyle}>
                    {t(
                      preview.read.hadHeader
                        ? 'm15NatReadHeader'
                        : 'm15NatReadNoHeader',
                    )}
                  </li>
                  <li style={cfQuietStyle}>
                    {t('m15NatReadSkippedEmpty', {
                      العدد: preview.read.skippedEmpty ?? 0,
                    })}
                  </li>
                  <li style={cfQuietStyle}>
                    {t('m15NatReadSkippedDuplicate', {
                      العدد: preview.read.skippedDuplicate ?? 0,
                    })}
                  </li>
                  {preview.read.truncated ? (
                    <li style={cfQuietStyle}>{t('m15NatReadTruncated')}</li>
                  ) : null}
                </ul>
              ) : null}
            </div>

            <h3 style={cfHeadingStyle}>{t('m15NatPreviewSample')}</h3>
            {sample.length === 0 ? (
              <p style={cfQuietStyle}>{t('m15NatPreviewNoSample')}</p>
            ) : (
              <ul style={cfListStyle} data-testid="national-preview-sample">
                {sample.map((entry, index) => (
                  <li
                    key={`${entry.reference ?? 'row'}-${index}`}
                    style={cfTightStackStyle}
                    data-preview-row=""
                  >
                    <span style={cfLineStyle}>
                      <bdi>{entry.name}</bdi>
                    </span>
                    {entry.reference ? (
                      <span style={cfQuietStyle}>
                        {t('m15NatColReference')}
                        {': '}
                        <Ltr>{entry.reference}</Ltr>
                      </span>
                    ) : null}
                    {entry.note ? (
                      <span style={cfQuietStyle}>
                        {t('m15NatColNote')}
                        {': '}
                        <bdi>{entry.note}</bdi>
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}

            {canImport && awaiting ? (
              <>
                <Note tone="info">{t('m15NatPublishNote')}</Note>
                <div>
                  <Button
                    variant="primary"
                    loading={previewBusy === 'publish'}
                    onClick={() => void decide('publish')}
                    data-testid="national-publish"
                  >
                    {t('m15NatPublish')}
                  </Button>
                </div>
                <Form
                  labels={{ reason: t('m15NatRejectReason') }}
                  style={cfFormStyle}
                  onValidSubmit={() => void decide('reject')}
                >
                  <Field
                    label={t('m15NatRejectReason')}
                    name="reason"
                    hint={t('m15NatRejectReasonHint')}
                    required
                  >
                    {(props) => (
                      <TextArea
                        {...props}
                        name="reason"
                        dir="auto"
                        rows={3}
                        required
                        minLength={10}
                        maxLength={2000}
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        data-testid="national-reject-reason"
                      />
                    )}
                  </Field>
                  <div>
                    <Button
                      type="submit"
                      variant="secondary"
                      loading={previewBusy === 'reject'}
                      data-testid="national-reject"
                    >
                      {t('m15NatReject')}
                    </Button>
                  </div>
                </Form>
              </>
            ) : null}
          </div>
        ) : null}
      </SidePanel>

      <SidePanel
        open={limitsOpen}
        heading={t('m15AgeEdit')}
        closeLabel={t('commonClose')}
        onClose={() => setLimitsOpen(false)}
        testId="list-age-panel"
        error={limitsError}
      >
        {limitsOpen ? (
          <Form
            labels={{
              daysAutomatic: t('m15AgeDaysAutomatic'),
              monthsNational: t('m15AgeMonthsNational'),
            }}
            style={cfFormStyle}
            onValidSubmit={() => void saveLimits()}
          >
            <Note tone="info">{t('m15AgeIntro')}</Note>
            <Field
              label={t('m15AgeDaysAutomatic')}
              name="daysAutomatic"
              hint={t('m15AgeDaysHint')}
              required
            >
              {(props) => (
                <TextInput
                  {...props}
                  name="daysAutomatic"
                  type="number"
                  inputMode="numeric"
                  dir="ltr"
                  required
                  min={1}
                  max={365}
                  step={1}
                  value={days}
                  onChange={(e) => setDays(e.target.value)}
                  style={cfNarrowFieldStyle}
                  data-testid="list-age-days"
                />
              )}
            </Field>
            <Field
              label={t('m15AgeMonthsNational')}
              name="monthsNational"
              hint={t('m15AgeMonthsHint')}
              required
            >
              {(props) => (
                <TextInput
                  {...props}
                  name="monthsNational"
                  type="number"
                  inputMode="numeric"
                  dir="ltr"
                  required
                  min={1}
                  max={60}
                  step={1}
                  value={months}
                  onChange={(e) => setMonths(e.target.value)}
                  style={cfNarrowFieldStyle}
                  data-testid="list-age-months"
                />
              )}
            </Field>
            <div>
              <Button
                type="submit"
                variant="primary"
                loading={limitsBusy}
                data-testid="list-age-save"
              >
                {t('commonSave')}
              </Button>
            </div>
          </Form>
        ) : null}
      </SidePanel>
    </main>
  );
}
