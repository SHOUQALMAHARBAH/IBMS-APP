'use client';

import {
  Suspense,
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { SentenceWithLink } from '../../../components/ui/SentenceWithLink';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  createRiskProfile,
  getConsolidatedRiskProfiles,
  listRiskProfiles,
  type ConsolidatedSurvey,
  type RiskProfile,
} from '../../../lib/risk-profile/risk-profile-api';
import { ApiError } from '../../../lib/auth/api-client';
import {
  buttonStyle,
  errorStyle,
  inputStyle,
  labelStyle,
} from '../../../components/auth/auth-form.styles';
import {
  ErrorState,
  PageHeader,
  SkeletonList,
} from '../../../components/ui';
import { pageStackStyle, sectionStyle } from '../../../components/lead/lead.styles';
import { hasPermission } from '../../../lib/auth/permissions';
import {
  siteCardStyle,
  summaryFigureLabelStyle,
  summaryFigureValueStyle,
  summaryGridStyle,
  summaryPanelStyle,
} from '../../../components/risk-profile/risk-profile.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import {
  loadIndependently,
  namedFailures,
} from '../../../lib/load-independently';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';


function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={summaryFigureLabelStyle}>{label}</div>
      <div style={summaryFigureValueStyle}>{value}</div>
    </div>
  );
}

function ConsolidatedPanel({ survey }: { survey: ConsolidatedSurvey }) {
  const { t, tPlural } = useLanguage();
  const c = survey.consolidated;
  return (
    <div style={summaryPanelStyle}>
      <strong>
        {t('rpConsolidatedSumInsured')} ({tPlural('rpSiteCount', c.siteCount)})
      </strong>
      <p style={{ opacity: 0.7, margin: '0.25rem 0 0', fontSize: '0.85rem' }}>
        {t('rpIntro')}
      </p>
      <div style={summaryGridStyle}>
        <Figure label={t('rpColProperty')} value={c.propertySumInsured} />
        <Figure
          label={t('rpColBusinessInterruption')}
          value={c.businessInterruptionSumInsured}
        />
        <Figure label={t('rpColTotal')} value={c.totalSumInsured} />
        <Figure
          label={t('rpColIndemnityPeriod')}
          value={
            c.indemnityPeriodMonths == null
              ? '—'
              : `${c.indemnityPeriodMonths} months`
          }
        />
        <Figure label={t('rpColFleetVehicles')} value={String(c.fleetVehicleCount)} />
      </div>
    </div>
  );
}

function RiskProfilesForCustomer({ customerId }: { customerId: string }) {
  const { t } = useLanguage();
  const router = useRouter();
  const { user } = useAuth();

  const [profiles, setProfiles] = useState<RiskProfile[] | null>(null);
  const [consolidated, setConsolidated] = useState<ConsolidatedSurvey | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);

  const [siteLabel, setSiteLabel] = useState('');
  const [priorClaims, setPriorClaims] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const canEdit =
    hasPermission(user, 'risk-profile.create');

  /*
   * ITEM 8 — the records and the consolidated roll-up are two reads, and losing one used to lose
   * both. A 403 keeps its refusal sentence, because a reader who holds neither code needs the code
   * named rather than a list of panels.
   */
  const load = useCallback(async () => {
    const { values, failures } = await loadIndependently([
      {
        key: 'profiles',
        label: t('rpListProfiles'),
        load: () => listRiskProfiles(customerId),
      },
      {
        key: 'consolidated',
        label: t('rpListConsolidated'),
        load: () => getConsolidatedRiskProfiles(customerId),
      },
    ]);
    if (values.profiles) setProfiles(values.profiles as RiskProfile[]);
    if (values.consolidated)
      setConsolidated(values.consolidated as ConsolidatedSurvey);

    const refused = failures.find(
      (f) => f.error instanceof ApiError && f.error.status === 403,
    );
    const missing = failures.find(
      (f) => f.error instanceof ApiError && f.error.status === 404,
    );
    setLoadError(
      failures.length === 0
        ? null
        : failures.length === 2 && refused
          ? permissionRefusal(t, 'rpRefusalAct', 'risk-profile.read')
          : missing && failures.length === 2
            ? t('rpCustomerNotFound')
            : `${t('commonListsMissing')} ${namedFailures(failures)}`,
    );
  }, [customerId, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load, t]);

  async function handleAddSite(e: FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      await createRiskProfile({
        customerId,
        siteLabel: siteLabel || undefined,
        priorClaimsHistorySummary: priorClaims || undefined,
      });
      setSiteLabel('');
      setPriorClaims('');
      await load();
    } catch (err) {
      setCreateError(
        actionErrorText(err, t, 'rpAddSiteError'),
      );
    } finally {
      setCreating(false);
    }
  }

  /*
   * ITEM 8, SECOND HALF — the loader stopped discarding what resolved, and this early return was
   * still throwing it away one layer down.
   *
   * `if (loadError) return <alert/>` replaced the WHOLE page, so a refused roll-up blanked the site
   * list that had arrived — the same defect as the `Promise.all`, surviving in the render, where the
   * loader measurement cannot see it. It is now conditional on there being nothing to show: a reader
   * who holds neither code gets the full-page refusal naming the code, and a reader who lost ONE
   * read keeps the page with the sentence above it. This is what the loader's own header means by
   * not deciding a screen's empty state from one layer away — the decision belongs here, and here it
   * is two different answers.
   */
  if (loadError && !profiles) {
    return (
      <ErrorState title={loadError} />
    );
  }
  if (!profiles) return <SkeletonList rows={4} label={t('rpLoading')} />;

  return (
    <>
      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}

      {consolidated && profiles.length > 0 ? (
        <ConsolidatedPanel survey={consolidated} />
      ) : null}

      <section style={{ marginTop: '1.5rem' }}>
        <h2>{t('rpSitesHeading')}</h2>
        {profiles.length === 0 ? (
          <p style={{ color: 'var(--ink-secondary)' }}>
            {t('rpNoProfileYet')}
          </p>
        ) : (
          profiles.map((profile) => (
            <button
              key={profile.id}
              type="button"
              style={siteCardStyle}
              aria-label={t('rpOpenSurveyAria', { name: profile.siteLabel })}
              onClick={() => router.push(`/risk-profiles/${profile.id}`)}
            >
              <strong>
                {/*
                  No fallback. `siteLabel` is REQUIRED as of migration 20261104100000, so there is no
                  unlabelled state to render — the branch was deleted rather than given better text,
                  because nothing else on this row is a name a person recognises. It printed a truncated
                  uuid, and the aria-label above printed the FULL uuid to a screen reader.
                */}
                {profile.siteLabel}
              </strong>
              {profile.priorClaimsHistorySummary ? (
                <div style={{ opacity: 0.7, fontSize: '0.85rem' }}>
                  {t('rpPriorClaims', {
                    summary: profile.priorClaimsHistorySummary,
                  })}
                </div>
              ) : null}
            </button>
          ))
        )}
      </section>

      {canEdit ? (
        <form onSubmit={(e) => void handleAddSite(e)} style={sectionStyle}>
          <h2 style={{ marginTop: 0 }}>{t('rpAddSiteHeading')}</h2>
          <label htmlFor="rp-site" style={labelStyle}>
            {t('rpSiteLabelField')}
          </label>
          <input
            id="rp-site"
            value={siteLabel}
            onChange={(e) => setSiteLabel(e.target.value)}
            style={inputStyle}
            placeholder={t('rpSitePlaceholder')}
          />
          <label htmlFor="rp-claims" style={labelStyle}>
            {t('rpPriorClaimsField')}
          </label>
          <input
            id="rp-claims"
            value={priorClaims}
            onChange={(e) => setPriorClaims(e.target.value)}
            style={inputStyle}
          />
          <button
            type="submit"
            disabled={creating}
            style={{ ...buttonStyle, width: 'auto' }}
          >
            {creating ? t('rpAddingButton') : t('rpAddSiteButton')}
          </button>
          {createError ? (
            <ErrorState title={createError} />
          ) : null}
        </form>
      ) : null}
    </>
  );
}

function RiskProfilesFlow() {
  const router = useRouter();
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const customerId = searchParams.get('customerId') ?? '';

  if (!customerId) {
    return (
      <p role="alert" style={errorStyle}>
        <SentenceWithLink
          sentence={t('rpNoCustomerSelected')}
          linkLabel={t('navCustomers')}
          onLinkClick={() => router.push('/customers')}
        />
      </p>
    );
  }

  return <RiskProfilesForCustomer customerId={customerId} />;
}

export default function RiskProfilesPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <PageHeader
        title={t('rpSurveysHeading')}
        description={t('rpSurveysIntro')}
      />
      <Suspense fallback={null}>
        <RiskProfilesFlow />
      </Suspense>
    </main>
  );
}
