'use client';

import { useCallback, useEffect, useState } from 'react';

import { isPermissionRefused } from '../../lib/auth/api-client';
import { useAuth } from '../../lib/auth/auth-context';
import { hasAnyPermission, hasPermission } from '../../lib/auth/permissions';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../lib/i18n/permission-refusal';
import {
  readPolicyEndNotices,
  type PolicyEndNotices as PolicyEndNoticesAnswer,
} from '../../lib/renewal/renewal-api';
import { Button, Note, SkeletonList } from '../ui';
import { EndNoticeList } from './EndNoticeList';
import { EndNoticePanel } from './EndNoticePanel';
import {
  rrHeadRowStyle,
  rrHeadingStyle,
  rrPolicySectionStyle,
  rrQuietStyle,
  rrTightStackStyle,
} from './renewal-record.styles';

const READ_CODES = ['renewal.read', 'renewal.notice.record'] as const;

/**
 * MODULE 18 ITEM 5 (CBJ INSTRUCTIONS 9/2026 ART. 16/م) — the customer knows the day his policy
 * ends, whether or not he asked for the renewal service. On the policy's own page, beside its
 * dates: what he was told, by which channel and when, and the act that records it.
 *
 * A reader with neither code is shown nothing — the section is not his. A policy with no end date
 * says so and offers no act: there is no date he could have been told.
 */
export function PolicyEndNotices({ policyId }: { policyId: string }) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const mayRead = hasAnyPermission(user, [...READ_CODES]);
  const mayRecord = hasPermission(user, 'renewal.notice.record');

  const [answer, setAnswer] = useState<PolicyEndNoticesAnswer | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);

  const load = useCallback(async () => {
    try {
      setAnswer(await readPolicyEndNotices(policyId));
      setLoadError(null);
    } catch (err) {
      setAnswer(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusalAnyOf(t, 'm18kRefusalAct', [
              'renewal.read',
              'renewal.notice.record',
            ])
          : actionErrorText(err, t, 'm18kPolicyNoticesLoadError'),
      );
    }
  }, [policyId, t]);

  useEffect(() => {
    if (!mayRead) return;
    void (async () => {
      await load();
    })();
  }, [mayRead, load]);

  if (!mayRead) return null;

  const hasEndDate = answer !== null && answer.expiryDate !== null;

  return (
    <section
      style={rrPolicySectionStyle}
      aria-labelledby="policy-end-notices-heading"
      data-testid="policy-end-notices"
    >
      <div style={rrHeadRowStyle}>
        <h3 id="policy-end-notices-heading" style={rrHeadingStyle}>
          {t('m18kPolicyNoticesHeading')}
        </h3>
        {mayRecord && hasEndDate ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setRecording(true)}
            data-testid="policy-end-notice-record"
          >
            {t('m18kActTellEndDate')}
          </Button>
        ) : null}
      </div>
      <p style={rrQuietStyle}>{t('m18kPolicyNoticesIntro')}</p>

      {answer === null && loadError === null ? (
        <SkeletonList rows={2} label={t('commonLoading')} />
      ) : null}

      {loadError !== null ? (
        <div style={rrTightStackStyle}>
          <Note
            tone="warning"
            role="alert"
            data-testid="policy-end-notices-error"
          >
            {loadError}
          </Note>
          <div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void load()}
              data-testid="policy-end-notices-retry"
            >
              {t('m18kRetry')}
            </Button>
          </div>
        </div>
      ) : null}

      {answer !== null && !hasEndDate ? (
        <Note tone="neutral" data-testid="policy-end-notices-no-end-date">
          {t('m18kPolicyNoticesNoEndDate')}
        </Note>
      ) : null}

      {answer !== null && (hasEndDate || answer.notices.length > 0) ? (
        <EndNoticeList
          notices={answer.notices}
          emptyLine={t('m18kPolicyNoticesNone')}
          testId="policy-end-notices-list"
        />
      ) : null}

      {recording ? (
        <EndNoticePanel
          policyId={policyId}
          kinds={['END_DATE']}
          initialKind="END_DATE"
          onClose={() => setRecording(false)}
          onSaved={(saved) => {
            setAnswer(saved);
            setLoadError(null);
            setRecording(false);
          }}
        />
      ) : null}
    </section>
  );
}
