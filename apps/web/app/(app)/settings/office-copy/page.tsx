'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError } from '../../../../lib/auth/api-client';
import { useAuth } from '../../../../lib/auth/auth-context';
import { hasPermission } from '../../../../lib/auth/permissions';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { formatNumber } from '../../../../lib/i18n/format';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../../lib/i18n/translations';
import {
  listOfficeCopies,
  type OfficeCopies,
  type OfficeCopyLeftOut,
} from '../../../../lib/record-life/office-copy-api';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Note,
  SkeletonList,
} from '../../../../components/ui';
import { SettingsPage } from '../../../../components/templates';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import {
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../../../../components/claim/claim-follow.styles';
import {
  AREA_WORD,
  CopySettingsPanel,
  FORMAT_WORD,
  NewCopyPanel,
} from '../../../../components/record-life/OfficeCopyPanels';
import { OfficeCopyCard } from '../../../../components/record-life/OfficeCopyCard';

/*
 * MODULE 11 item 13 — `/settings/office-copy`: the office's own data, taken in one act by whoever
 * holds the one code. The page says what is in the copy, what never is, and that taking it is kept.
 */
const LEFT_OUT_WORD = {
  SIGN_IN: 'drOcLeftSignIn',
  SUSPICION: 'drOcLeftSuspicion',
  COMPANY_SIDE: 'drOcLeftCompany',
  COPIES: 'drOcLeftCopies',
} satisfies Record<OfficeCopyLeftOut, TranslationKey>;

const ASK_AGAIN_MS = 4000;

export default function OfficeCopyPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const allowed = hasPermission(user, 'office-data.export');
  const [view, setView] = useState<OfficeCopies | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [panel, setPanel] = useState<'NEW' | 'SETTINGS' | null>(null);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  const load = useCallback(async () => {
    try {
      setView(await listOfficeCopies());
      setLoadError(null);
    } catch (err) {
      setView(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'drOcRefusalAct', 'office-data.export')
          : actionErrorText(err, t, 'drOcLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!allowed) return;
    void (async () => {
      await load();
    })();
  }, [allowed, load]);

  // A copy is made in the background: while one is, the page asks again until it ends.
  useEffect(() => {
    if (!view?.exports.some((e) => e.state === 'RUNNING')) return;
    const timer = setTimeout(() => void load(), ASK_AGAIN_MS);
    return () => clearTimeout(timer);
  }, [view, load]);

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('navOfficeCopy')}
        description={t('drOcIntro')}
        tabs={[]}
        activeTab=""
        onSelectTab={() => undefined}
        tabStripLabel={t('navOfficeCopy')}
        createAction={
          allowed && view ? (
            <Button
              onClick={() => {
                setMessage(null);
                setPanel('NEW');
              }}
              data-testid="office-copy-new"
            >
              {t('drOcNew')}
            </Button>
          ) : null
        }
      >
        {!allowed ? (
          <ErrorState
            title={permissionRefusal(t, 'drOcRefusalAct', 'office-data.export')}
            data-testid="office-copy-refused"
          />
        ) : loadError ? (
          <ErrorState title={loadError} data-testid="office-copy-error" />
        ) : view === null ? (
          <SkeletonList rows={5} label={t('commonLoading')} />
        ) : (
          <div style={cfStackStyle}>
            {message ? (
              <p role="status" data-testid="office-copy-message">
                {message}
              </p>
            ) : null}
            <Card data-testid="office-copy-list">
              <div style={cfStackStyle}>
                <h2 style={cfHeadingStyle}>{t('drOcListHeading')}</h2>
                {view.exports.length === 0 ? (
                  <EmptyState
                    title={t('drOcEmpty')}
                    description={t('drOcEmptyNext')}
                    data-testid="office-copy-none"
                  />
                ) : (
                  view.exports.map((copy) => (
                    <OfficeCopyCard key={copy.id} copy={copy} />
                  ))
                )}
              </div>
            </Card>
            <Card data-testid="office-copy-holds">
              <div style={cfStackStyle}>
                <h2 style={cfHeadingStyle}>{t('drOcHoldsHeading')}</h2>
                <p style={cfLineStyle}>{t('drOcHoldsIntro')}</p>
                <p style={cfQuietStyle}>
                  {view.holds.map((area) => t(AREA_WORD[area])).join(' · ')}
                </p>
                <p style={cfLineStyle}>{t('drOcFilesLine')}</p>
                <p style={cfQuietStyle}>{t('drOcEnglishNames')}</p>
                <h3 style={cfHeadingStyle}>{t('drOcNeverHeading')}</h3>
                <ul style={cfListStyle} data-testid="office-copy-never">
                  {view.leftOut.map((kind) => (
                    <li key={kind} style={cfLineStyle}>
                      {t(LEFT_OUT_WORD[kind])}
                    </li>
                  ))}
                </ul>
                <Note tone="info" data-testid="office-copy-recorded">
                  {t('drOcRecorded')}
                </Note>
              </div>
            </Card>
            <Card data-testid="office-copy-settings">
              <div style={cfStackStyle}>
                <h2 style={cfHeadingStyle}>{t('drOcSettingsHeading')}</h2>
                <p style={cfLineStyle}>
                  {t('drOcSettingsNow', {
                    الشكل: t(FORMAT_WORD[view.settings.format]),
                    الأيام: formatNumber(view.settings.availableDays, language),
                  })}
                </p>
                <div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setMessage(null);
                      setPanel('SETTINGS');
                    }}
                    data-testid="office-copy-settings-open"
                  >
                    {t('drOcSettingsChange')}
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        )}
      </SettingsPage>
      {panel === 'NEW' ? (
        <NewCopyPanel
          onClose={() => setPanel(null)}
          onStarted={async () => {
            setPanel(null);
            setMessage(t('drOcStarted'));
            await load();
          }}
        />
      ) : null}
      {panel === 'SETTINGS' && view ? (
        <CopySettingsPanel
          settings={view.settings}
          onClose={() => setPanel(null)}
          onSaved={(next) => {
            setPanel(null);
            setView(next);
            setMessage(t('drOcSettingsSaved'));
          }}
        />
      ) : null}
    </main>
  );
}
