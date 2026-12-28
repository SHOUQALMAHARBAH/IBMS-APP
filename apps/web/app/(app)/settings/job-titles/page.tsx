'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import { hasPermission } from '../../../../lib/auth/permissions';
import { ApiError } from '../../../../lib/auth/api-client';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { formatNumber } from '../../../../lib/i18n/format';
import type { TranslationKey } from '../../../../lib/i18n/translations';
import {
  createJobTitle,
  listJobTitles,
  retireJobTitle,
  returnJobTitle,
  updateJobTitle,
  type JobTitle,
} from '../../../../lib/staff/job-title-api';
import {
  Badge,
  Button,
  ConfirmButton,
  EmptyState,
  ErrorState,
  Form,
  Note,
  SidePanel,
  SkeletonList,
} from '../../../../components/ui';
import { SettingsPage } from '../../../../components/templates';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import {
  cfHeadingStyle,
  cfListRowStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../../../../components/claim/claim-follow.styles';
import { m12bNameStyle } from '../../../../components/module12/module12b.styles';
import { brPanelStackStyle } from '../../../../components/broker-relations/broker-relations.styles';
import { withoutPlusSign } from '../../../../components/broker-relations/shared';
import {
  PanelSubmit,
  TextField,
  useAct,
} from '../../../../components/employee/staff-form';
import {
  sfTitleRowStyle,
  sfTitleWordsStyle,
} from '../../../../components/employee/staff-file.styles';

/*
 * MODULE 16 item 1 — `/settings/job-titles`: the office's own job titles, in its own words.
 *
 * A title somebody holds is never deleted: it is taken out of use, stays on the records that
 * carry it, and can be brought back.
 */
export default function JobTitlesPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const allowed = hasPermission(user, 'job-title.manage');
  const [rows, setRows] = useState<JobTitle[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [panel, setPanel] = useState<'NEW' | JobTitle | null>(null);
  const act = useAct('m16eActionError');

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  const load = useCallback(async () => {
    try {
      setRows(await listJobTitles());
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'm16eJtRefusalAct', 'job-title.manage')
          : actionErrorText(err, t, 'm16eJtLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!allowed) return;
    void (async () => {
      await load();
    })();
  }, [allowed, load]);

  if (isLoading || !user) return null;

  if (!allowed) {
    return (
      <main style={pageStackStyle}>
        <SettingsPage
          title={t('navJobTitles')}
          tabs={[]}
          activeTab=""
          onSelectTab={() => undefined}
          tabStripLabel={t('navJobTitles')}
        >
          <ErrorState
            title={permissionRefusal(t, 'm16eJtRefusalAct', 'job-title.manage')}
            data-testid="job-titles-refused"
          />
        </SettingsPage>
      </main>
    );
  }

  async function done(key: TranslationKey) {
    setMessage(t(key));
    await load();
  }

  function row(title: JobTitle) {
    return (
      <li
        key={title.id}
        style={cfListRowStyle}
        data-job-title={title.id}
        data-retired={title.retired ? 'true' : 'false'}
      >
        <div style={sfTitleRowStyle}>
          <div style={sfTitleWordsStyle}>
            <h3 style={m12bNameStyle}>
              <bdi>{title.nameAr}</bdi>
            </h3>
            {title.nameEn ? (
              <p style={cfQuietStyle}>
                <bdi>{title.nameEn}</bdi>
              </p>
            ) : null}
            <p style={cfQuietStyle} data-job-title-holders="">
              {title.employees === 0
                ? t('m16eJtNoHolders')
                : t('m16eJtHolders', {
                    العدد: formatNumber(title.employees, language),
                  })}
            </p>
          </div>
          <div style={cfRowStyle}>
            {title.retired ? (
              <>
                <Badge tone="neutral">{t('m16eJtRetired')}</Badge>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={act.busy}
                  onClick={() =>
                    void act.run(async () => {
                      await returnJobTitle(title.id);
                      await done('m16eJtReturned');
                    })
                  }
                  data-testid={`job-title-return-${title.id}`}
                >
                  {t('m16eJtReturn')}
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setMessage(null);
                    setPanel(title);
                  }}
                  data-testid={`job-title-edit-${title.id}`}
                >
                  {t('m16eJtEdit')}
                </Button>
                <ConfirmButton
                  variant="ghost"
                  size="sm"
                  tone="primary"
                  triggerLabel={t('m16eJtRetire')}
                  heading={t('m16eJtRetireHeading')}
                  body={t('m16eJtRetireBody', { المسمّى: title.nameAr })}
                  confirmLabel={t('m16eJtRetire')}
                  cancelLabel={t('commonCancel')}
                  onConfirm={() =>
                    act.run(async () => {
                      await retireJobTitle(title.id);
                      await done('m16eJtRetiredDone');
                    })
                  }
                  testId={`job-title-retire-${title.id}`}
                />
              </>
            )}
          </div>
        </div>
      </li>
    );
  }

  const inUse = (rows ?? []).filter((title) => !title.retired);
  const retired = (rows ?? []).filter((title) => title.retired);

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('navJobTitles')}
        tabs={[]}
        activeTab=""
        onSelectTab={() => undefined}
        tabStripLabel={t('navJobTitles')}
        description={t('m16eJtIntro')}
        createAction={
          <Button
            variant="primary"
            onClick={() => {
              setMessage(null);
              setPanel('NEW');
            }}
            data-testid="job-title-new"
          >
            {t('m16eJtNew')}
          </Button>
        }
      >
        <div style={cfStackStyle}>
          {message ? (
            <Note tone="info" role="status" data-testid="job-titles-message">
              {message}
            </Note>
          ) : null}
          {act.error ? (
            <ErrorState title={act.error} data-testid="job-titles-act-error" />
          ) : null}
          {loadError ? (
            <ErrorState title={loadError} data-testid="job-titles-error" />
          ) : rows === null ? (
            <SkeletonList rows={4} label={t('commonLoading')} />
          ) : rows.length === 0 ? (
            <EmptyState
              title={t('m16eJtEmpty')}
              description={t('m16eJtEmptyNext')}
              data-testid="job-titles-empty"
            />
          ) : (
            <>
              <section style={cfStackStyle} data-testid="job-titles-in-use">
                <h2 style={cfHeadingStyle}>
                  {t('m16eJtInUseHeading', { العدد: inUse.length })}
                </h2>
                {inUse.length === 0 ? (
                  <p style={cfQuietStyle}>{t('m16eJtAllRetired')}</p>
                ) : (
                  <ul style={cfListStyle}>{inUse.map(row)}</ul>
                )}
              </section>
              {retired.length > 0 ? (
                <section style={cfStackStyle} data-testid="job-titles-retired">
                  <h2 style={cfHeadingStyle}>
                    {t('m16eJtRetiredHeading', { العدد: retired.length })}
                  </h2>
                  <ul style={cfListStyle}>{retired.map(row)}</ul>
                </section>
              ) : null}
            </>
          )}
        </div>
      </SettingsPage>
      {panel === null ? null : (
        <JobTitlePanel
          title={panel === 'NEW' ? null : panel}
          onClose={() => setPanel(null)}
          onDone={async () => {
            setPanel(null);
            await done('m16eJtSaved');
          }}
        />
      )}
    </main>
  );
}

function JobTitlePanel({
  title,
  onClose,
  onDone,
}: {
  title: JobTitle | null;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const { busy, error, run } = useAct('m16eActionError');
  const [nameAr, setNameAr] = useState(title?.nameAr ?? '');
  const [nameEn, setNameEn] = useState(title?.nameEn ?? '');
  return (
    <SidePanel
      open
      onClose={onClose}
      heading={
        title === null
          ? withoutPlusSign(t('m16eJtNew'))
          : t('m16eJtEditHeading')
      }
      closeLabel={t('commonClose')}
      error={error}
      testId="job-title-panel"
    >
      <Form
        labels={{ nameAr: t('m16eJtNameAr'), nameEn: t('m16eJtNameEn') }}
        style={brPanelStackStyle}
        onValidSubmit={() =>
          void run(async () => {
            const input = {
              nameAr: nameAr.trim(),
              nameEn: nameEn.trim() || undefined,
            };
            if (title === null) await createJobTitle(input);
            else await updateJobTitle(title.id, input);
            await onDone();
          })
        }
      >
        <TextField
          label={t('m16eJtNameAr')}
          hint={
            title !== null && title.employees > 0
              ? t('m16eJtEditHint')
              : undefined
          }
          name="nameAr"
          required
          maxLength={120}
          value={nameAr}
          onChange={setNameAr}
          testId="job-title-name-ar"
        />
        <TextField
          label={t('m16eJtNameEn')}
          hint={t('m16eJtNameEnHint')}
          name="nameEn"
          dir="ltr"
          maxLength={120}
          value={nameEn}
          onChange={setNameEn}
          testId="job-title-name-en"
        />
        <PanelSubmit
          label={t('m16eSave')}
          busy={busy}
          testId="job-title-save"
        />
      </Form>
    </SidePanel>
  );
}
