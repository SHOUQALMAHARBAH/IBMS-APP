'use client';

import { Suspense, useCallback, useEffect, useState, type FormEvent } from 'react';
import { SentenceWithLink } from '../../../../components/ui/SentenceWithLink';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  createRiskProfile,
  listRiskProfiles,
  type RiskProfile,
} from '../../../../lib/risk-profile/risk-profile-api';
import { type NeedsAssessment } from '../../../../lib/needs-assessment/needs-assessment-api';
import { NeedsAssessmentForm } from '../../../../components/needs-assessment/NeedsAssessmentForm';
import { ApiError, isPermissionRefused } from '../../../../lib/auth/api-client';
import {
  errorStyle,
  inputStyle,
  labelStyle,
} from '../../../../components/auth/auth-form.styles';
import {
  Button,
  EmptyState,
  ErrorState,
  Field,
  Form,
  PageHeader,
} from '../../../../components/ui';
import { pageStackStyle, sectionStyle } from '../../../../components/lead/lead.styles';
import { hasPermission } from '../../../../lib/auth/permissions';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { Select } from '../../../../components/ui/Select';

// Client-side hint only — the backend enforces needs-assessment.create /
// risk-profile.create on POST regardless (same convention as
// leads/page.tsx's CAN_CREATE_LEAD_ROLES).

function NewNeedsAssessmentFlow() {
  const { t } = useLanguage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const customerId = searchParams.get('customerId') ?? '';

  const [profiles, setProfiles] = useState<RiskProfile[] | null>(null);
  const [selectedProfileId, setSelectedProfileId] = useState<string>(
    searchParams.get('riskProfileId') ?? '',
  );
  const [loadError, setLoadError] = useState<string | null>(null);

  const [siteLabel, setSiteLabel] = useState('');
  const [priorClaims, setPriorClaims] = useState('');
  const [creatingProfile, setCreatingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const loadProfiles = useCallback(async () => {
    if (!customerId) return;
    try {
      const result = await listRiskProfiles(customerId);
      setProfiles(result);
      setLoadError(null);
      // Convenience only — preselect when there's exactly one and the
      // officer hasn't chosen yet. Functional form so this callback never
      // has to depend on (and re-run for) selectedProfileId.
      if (result.length === 1) {
        setSelectedProfileId((current) => current || result[0].id);
      }
    } catch (err) {
      setLoadError(
        (isPermissionRefused(err) || (err instanceof ApiError && err.status === 404))
          ? t('nanCustomerNotFound')
          : actionErrorText(err, t, 'nanLoadError'),
      );
    }
  }, [customerId, t]);

  useEffect(() => {
    if (!customerId) return;
    void (async () => {
      await loadProfiles();
    })();
  }, [customerId, loadProfiles, t]);

  async function handleCreateProfile(e: FormEvent) {
    e.preventDefault();
    setProfileError(null);
    setCreatingProfile(true);
    try {
      const created = await createRiskProfile({
        customerId,
        siteLabel: siteLabel || undefined,
        priorClaimsHistorySummary: priorClaims || undefined,
      });
      setProfiles((current) => [created, ...(current ?? [])]);
      setSelectedProfileId(created.id);
      setSiteLabel('');
      setPriorClaims('');
    } catch (err) {
      setProfileError(
        actionErrorText(err, t, 'nanCreateError'),
      );
    } finally {
      setCreatingProfile(false);
    }
  }

  function handleSaved(assessment: NeedsAssessment) {
    router.push(`/needs-assessments/${assessment.id}`);
  }

  if (!customerId) {
    return (
      <p role="alert" style={errorStyle}>
        <SentenceWithLink
          sentence={t('nanNoCustomerSelected')}
          linkLabel={t('navCustomers')}
          onLinkClick={() => router.push('/customers')}
        />
      </p>
    );
  }

  return (
    <>
      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}

      <section style={sectionStyle}>
        <h2 style={{ marginTop: 0 }}>{t('nanRiskProfileLabel')}</h2>
        <p style={{ opacity: 0.8 }}>
          <SentenceWithLink
            sentence={t('nanRiskProfilePickLocation')}
            linkLabel={t('nanRiskSurveysLink')}
            onLinkClick={() =>
              router.push(`/risk-profiles?customerId=${customerId}`)
            }
          />
        </p>

        {profiles && profiles.length > 0 ? (
          <div>
            <label htmlFor="rp-select" style={labelStyle}>
              {t('nanExistingProfile')}
            </label>
            <Select
              id="rp-select"
              value={selectedProfileId}
              onChange={(e) => setSelectedProfileId(e.target.value)}
              style={inputStyle}
            >
              {/* DECISION 157 table ب row ٢-١٠, which points at DECISION 153 §٢ row ٢٠-أ. */}
              <option value="">{t('naNewProfileSelectPlaceholder')}</option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {/* `siteLabel` is required as of migration 20261104100000 — no fallback exists. */}
                  {p.siteLabel}
                </option>
              ))}
            </Select>
          </div>
        ) : profiles ? (
          <EmptyState title={t('nanNoRiskProfile')} />
        ) : (
          <p>{t('nanLoadingRiskProfiles')}</p>
        )}

        <Form
          labels={{ siteLabel: t('nanNewProfileSite'), priorClaims: t('nanPriorClaims') }}
          onValidSubmit={(e) => void handleCreateProfile(e)}
        >
          <Field label={t('nanNewProfileSite')} name="siteLabel" required>
            {(fp) => (
              <input
                {...fp}
                name="siteLabel"
                value={siteLabel}
                onChange={(e) => setSiteLabel(e.target.value)}
                placeholder={t('nanSitePlaceholder')}
                required
              />
            )}
          </Field>
          <Field label={t('nanPriorClaims')} name="priorClaims">
            {(fp) => (
              <input
                {...fp}
                name="priorClaims"
                value={priorClaims}
                onChange={(e) => setPriorClaims(e.target.value)}
              />
            )}
          </Field>
          <Button type="submit" disabled={creatingProfile}>
            {creatingProfile ? t('nanAdding') : t('nanAddButton')}
          </Button>
          {profileError ? <ErrorState title={profileError} /> : null}
        </Form>
      </section>

      {selectedProfileId ? (
        <NeedsAssessmentForm
          /* Another profile may be another customer's, and its questions another set. */
          key={selectedProfileId}
          mode="create"
          riskProfileId={selectedProfileId}
          onSaved={handleSaved}
        />
      ) : (
        <p style={{ color: 'var(--ink-secondary)', marginTop: '1rem' }}>
          {t('nanSelectToStart')}
        </p>
      )}
    </>
  );
}

export default function NewNeedsAssessmentPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  if (isLoading || !user) return null;

  const canStart = hasPermission(user, 'needs-assessment.create');

  return (
    <main style={pageStackStyle}>
      <button
        type="button"
        onClick={() => router.push('/needs-assessments')}
        style={{ cursor: 'pointer' }}
      >
        {t('nadBackToList')}
      </button>
      <PageHeader title={t('nanHeading')} />
      {canStart ? (
        <Suspense fallback={null}>
          <NewNeedsAssessmentFlow />
        </Suspense>
      ) : (
        <p role="alert" style={errorStyle}>
          {permissionRefusal(t, 'nanRefusalAct', 'needs-assessment.create')}
        </p>
      )}
    </main>
  );
}
