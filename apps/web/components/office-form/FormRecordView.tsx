'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ApiError } from '../../lib/auth/api-client';
import { saveBlob } from '../../lib/download-blob';
import { formatDate, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  APPLICATION_KIND_WORD,
  ORIGIN_WORD,
  placeName,
  PURPOSE_WORD,
  STATE_WORD,
} from '../../lib/office-form/form-words';
import {
  downloadBlankForm,
  downloadFormFile,
  getForm,
  renameForm,
  type FormRecord,
  type FormVersionRow,
} from '../../lib/office-form/office-form-api';
import { brPanelStackStyle } from '../broker-relations/broker-relations.styles';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfListRowStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { PanelSubmit, TextField, useAct } from '../employee/staff-form';
import { MoneyLoadFailed, useMoneyData } from '../finance/money-list';
import { rwTextLinkStyle } from '../renewal/renewal-work.styles';
import { RecordPage } from '../templates';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Form,
  Note,
  SidePanel,
  SkeletonList,
  type BadgeTone,
} from '../ui';
import { FormsReader } from './FormsReader';
import { NewVersionPanel } from './NewVersionPanel';
import { tiePath, versionPath } from './paths';

const STATE_TONE: Record<FormVersionRow['state'], BadgeTone> = {
  ACTIVE: 'success',
  REVIEW: 'warning',
  RETIRED: 'neutral',
};
type Tab = 'versions' | 'uses';

/** One form of the office: what is in use, what was before it, and where it is offered. */
export function FormRecordView({ id }: { id: string }) {
  return (
    <FormsReader>
      <OneForm id={id} />
    </FormsReader>
  );
}

function OneForm({ id }: { id: string }) {
  const { t, language } = useLanguage();
  const router = useRouter();
  const fetcher = useCallback(
    () =>
      getForm(id).catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 404)
          return 'MISSING' as const;
        throw err;
      }),
    [id],
  );
  const { data, failed, reload } = useMoneyData<FormRecord | 'MISSING'>(
    fetcher,
    'c1fOneLoadError',
  );
  const [tab, setTab] = useState<Tab>('versions');
  const [panel, setPanel] = useState<'NAME' | 'VERSION' | null>(null);
  const done = useSearchParams().get('done');
  const [renamed, setRenamed] = useState(false);
  const number = (value: number) => formatNumber(value, language);

  const back = (
    <p>
      <Link href="/settings/forms">{t('c1fBackToForms')}</Link>
    </p>
  );
  if (failed)
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  if (data === null)
    return <SkeletonList rows={5} label={t('commonLoading')} />;
  if (data === 'MISSING')
    return (
      <ErrorState
        title={t('c1fOneMissing')}
        description={t('c1fOneMissingNext')}
        action={back}
        data-testid="office-form-missing"
      />
    );

  const inUse = data.versions.find((v) => v.state === 'ACTIVE') ?? null;
  const waiting = data.versions.find((v) => v.state === 'REVIEW') ?? null;
  const said = renamed
    ? t('c1fRenamed')
    : done === 'discarded'
      ? t('c1fDiscardedDone')
      : done === 'on' && inUse
        ? t('c1fSwitchedOnDone', { الرقم: number(inUse.version) })
        : null;

  return (
    <>
      {back}
      <RecordPage
        monogram={data.name.trim().charAt(0)}
        name={data.name}
        status={{
          label: t(inUse ? 'c1fFormActive' : 'c1fFormNotActive'),
          tone: inUse ? 'success' : 'warning',
        }}
        facts={[
          { label: null, value: t(ORIGIN_WORD[data.origin]) },
          { label: null, value: t(PURPOSE_WORD[data.purpose]) },
          ...(inUse
            ? [
                { label: t('c1fVersionInUse'), value: number(inUse.version) },
                { label: t('c1fFilled'), value: number(sum(data.versions)) },
              ]
            : []),
        ]}
        primaryAction={
          waiting ? (
            <Button
              variant="primary"
              onClick={() =>
                router.push(versionPath({ formId: id, versionId: waiting.id }))
              }
              data-testid="office-form-review"
            >
              {t('c1fReview')}
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={() => setPanel('VERSION')}
              data-testid="office-form-new-version"
            >
              {t('c1fNewVersion')}
            </Button>
          )
        }
        moreActions={
          <Button
            onClick={() => setPanel('NAME')}
            data-testid="office-form-rename"
          >
            {t('c1fRename')}
          </Button>
        }
        journey={[]}
        journeyLabels={null}
        alerts={
          <>
            {said ? (
              <Note role="status" data-testid="office-form-done">
                {said}
              </Note>
            ) : null}
            {inUse && data.uses.length === 0 ? (
              <Note tone="warning" data-testid="office-form-unused">
                <strong>{t('c1fUsedNowhereHeading')}.</strong>{' '}
                {t('c1fUsedNowhereNext')}{' '}
                <Link href={tiePath(data)} style={rwTextLinkStyle}>
                  {t('c1fTieIt')}
                </Link>
              </Note>
            ) : null}
          </>
        }
        tabs={[
          {
            key: 'versions',
            label: t('c1fTabVersions'),
            count: data.versions.length,
          },
          { key: 'uses', label: t('c1fTabLines'), count: data.uses.length },
        ]}
        activeTab={tab}
        onSelectTab={(key) => setTab(key as Tab)}
        tabStripLabel={t('c1fOneTabs')}
        data-testid="office-form-record"
      >
        {tab === 'versions' ? (
          <div style={cfStackStyle}>
            {data.versions.map((version) => (
              <VersionCard key={version.id} formId={id} version={version} />
            ))}
          </div>
        ) : (
          <UsesOfForm form={data} />
        )}
      </RecordPage>
      {panel === 'NAME' ? (
        <RenamePanel
          form={data}
          onClose={() => setPanel(null)}
          onDone={async () => {
            setPanel(null);
            setRenamed(true);
            await reload();
          }}
        />
      ) : null}
      {panel === 'VERSION' ? (
        <NewVersionPanel
          formId={id}
          canCopy={inUse !== null}
          onClose={() => setPanel(null)}
        />
      ) : null}
    </>
  );
}

const EXTENSION: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
};
const sum = (versions: readonly FormVersionRow[]): number =>
  versions.reduce((all, v) => all + v.filled, 0);

function VersionCard({
  formId,
  version,
}: {
  formId: string;
  version: FormVersionRow;
}) {
  const { t, language } = useLanguage();
  const act = useAct('c1fFileError');
  const on = (day: string) => formatDate(day, language);
  const download = (read: () => Promise<Blob>) =>
    void act.run(async () => {
      const blob = await read();
      saveBlob(blob, `${version.title}${EXTENSION[blob.type] ?? '.docx'}`);
    });
  const made =
    version.createdByName === null
      ? t('c1fMadeOn', { التاريخ: on(version.createdAt) })
      : t('c1fMadeBy', {
          الاسم: version.createdByName,
          التاريخ: on(version.createdAt),
        });
  const activated =
    version.activatedAt === null
      ? null
      : version.activatedByName === null
        ? t('c1fSwitchedOn', { التاريخ: on(version.activatedAt) })
        : t('c1fSwitchedOnBy', {
            الاسم: version.activatedByName,
            التاريخ: on(version.activatedAt),
          });
  return (
    <section style={cfCardStyle} data-version={String(version.version)}>
      <div style={cfRowStyle}>
        <h2 style={cfHeadingStyle}>
          {t('c1fVersionNo', {
            الرقم: formatNumber(version.version, language),
          })}
        </h2>
        <Badge tone={STATE_TONE[version.state]}>
          {t(STATE_WORD[version.state])}
        </Badge>
      </div>
      <p style={cfQuietStyle}>
        {version.filled === 0
          ? t('c1fFilledNever')
          : t('c1fFilledOn', { العدد: formatNumber(version.filled, language) })}
        {version.paperOnly ? ` · ${t('c1fPaperOnly')}` : ''}
      </p>
      <p style={cfQuietStyle}>{made}</p>
      {activated ? <p style={cfQuietStyle}>{activated}</p> : null}
      <div style={cfRowStyle}>
        <Link
          href={versionPath({ formId, versionId: version.id })}
          style={rwTextLinkStyle}
        >
          {t(version.state === 'REVIEW' ? 'c1fReview' : 'c1fSeeVersion')}
        </Link>
        {version.hasFile ? (
          <Button
            size="sm"
            disabled={act.busy}
            onClick={() => download(() => downloadFormFile(version.id))}
          >
            {t('c1fDownloadFile')}
          </Button>
        ) : null}
        {version.paperOnly ? null : (
          <>
            <Button
              size="sm"
              disabled={act.busy}
              onClick={() =>
                download(() => downloadBlankForm(version.id, 'pdf'))
              }
            >
              {t('c1fPrintBlank')}
            </Button>
            <Button
              size="sm"
              disabled={act.busy}
              onClick={() =>
                download(() => downloadBlankForm(version.id, 'docx'))
              }
            >
              {t('c1fPrintBlankWord')}
            </Button>
          </>
        )}
      </div>
      {act.error ? <ErrorState title={act.error} /> : null}
    </section>
  );
}

function UsesOfForm({ form }: { form: FormRecord }) {
  const { t } = useLanguage();
  if (form.uses.length === 0)
    return (
      <EmptyState
        title={t('c1fServesNowhere')}
        description={t('c1fUsedNowhereNext')}
        action={
          <Link href={tiePath(form)} style={rwTextLinkStyle}>
            {t('c1fTieIt')}
          </Link>
        }
      />
    );
  const places = new Map<string, string[]>();
  for (const use of form.uses) {
    const name = placeName(t, use);
    places.set(name, [
      ...(places.get(name) ?? []),
      ...(use.applicationKind
        ? [t(APPLICATION_KIND_WORD[use.applicationKind])]
        : []),
    ]);
  }
  return (
    <div style={cfStackStyle}>
      <ul style={cfListStyle} data-testid="office-form-places">
        {[...places].map(([name, kinds]) => (
          <li key={name} style={cfListRowStyle}>
            <bdi>{name}</bdi>
            <span style={cfQuietStyle}>{kinds.join('، ')}</span>
          </li>
        ))}
      </ul>
      <p>
        <Link href={tiePath(form)} style={rwTextLinkStyle}>
          {t('c1fChangeTies')}
        </Link>
      </p>
    </div>
  );
}

function RenamePanel({
  form,
  onClose,
  onDone,
}: {
  form: FormRecord;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const act = useAct('c1fActError');
  const [name, setName] = useState(form.name);
  return (
    <SidePanel
      open
      heading={t('c1fRename')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={act.error}
      testId="office-form-rename-panel"
    >
      <Form
        labels={{ name: t('c1fName') }}
        onValidSubmit={() =>
          void act.run(async () => {
            await renameForm(form.id, name);
            await onDone();
          })
        }
        style={brPanelStackStyle}
      >
        <TextField
          label={t('c1fName')}
          hint={t('c1fNameHint')}
          name="name"
          required
          maxLength={150}
          value={name}
          onChange={setName}
          testId="office-form-name"
        />
        <PanelSubmit
          label={t('c1fUseSave')}
          busy={act.busy}
          testId="office-form-rename-submit"
        />
      </Form>
    </SidePanel>
  );
}
