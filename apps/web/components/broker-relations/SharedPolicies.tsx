'use client';

import { useCallback, useState, type ReactNode } from 'react';
import Link from 'next/link';
import type { CoBrokerageAgreement } from '../../lib/broker-relations/broker-relations-api';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { ltrIsolate, textIsolate } from '../../lib/i18n/bidi';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { lineDisplayName } from '../../lib/i18n/names';
import {
  listPoliciesToShare,
  sharePolicy,
  withdrawSplit,
} from '../../lib/partner-share/partner-share-api';
import {
  cfFormStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import { ChoiceField, PanelSubmit } from '../employee/staff-form';
import { useMoneyAct } from '../finance/money-act';
import { MoneyLoadFailed, useMoneyData } from '../finance/money-list';
import { Button, Form, Note, SidePanel, SkeletonList } from '../ui';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Ltr } from '../ui/Ltr';

/** MODULE 13 part 2 items 1 and 4 — the policies whose received commission one signed agreement splits. */
export function SharedPolicies({
  agreement,
  canManage,
  onChanged,
  children,
}: {
  agreement: CoBrokerageAgreement;
  canManage: boolean;
  onChanged: () => Promise<void>;
  /** The agreement's other act, on the same line. */
  children?: ReactNode;
}) {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const act = useMoneyAct('m13sActFailed');
  const [choosing, setChoosing] = useState(false);
  const [leaving, setLeaving] = useState<string | null>(null);
  const missing = [
    agreement.conditions.signedAgreement.paper === null
      ? t('m13sNeedsPaper')
      : null,
    agreement.signedOn === null ? t('m13sNeedsDay') : null,
    agreement.ourSharePercent === null || agreement.otherSharePercent === null
      ? t('m13sNeedsSplit')
      : null,
  ].filter((word) => word !== null);
  const opensPolicies = hasPermission(user, 'policy.read');

  return (
    <div style={cfTightStackStyle} data-shared-policies={agreement.id}>
      <p style={cfLineStyle}>{t('m13sPoliciesShared')}</p>
      {agreement.policies.length === 0 ? (
        <p style={cfQuietStyle}>{t('m13sNoPolicyShared')}</p>
      ) : (
        <ul style={cfListStyle}>
          {agreement.policies.map((p) => {
            const number = p.policyNumber ? (
              <Ltr>{p.policyNumber}</Ltr>
            ) : (
              t('m13sPolicyNoNumber')
            );
            return (
              <li
                key={p.splitId}
                style={cfRowStyle}
                data-shared-policy={p.id}
                data-issued={p.issued ? 'true' : 'false'}
              >
                {opensPolicies ? (
                  <Link href={`/policies/${p.id}`}>{number}</Link>
                ) : (
                  <span>{number}</span>
                )}
                <span style={cfQuietStyle}>
                  {p.issued
                    ? p.governsFrom
                      ? t('m13sGovernsFrom', {
                          التاريخ: formatDate(p.governsFrom, language),
                        })
                      : t('m13sGovernsAll')
                    : t('m13sPolicyNotIssued')}
                </span>
                {canManage && !p.issued ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      act.start();
                      setLeaving(p.splitId);
                    }}
                    data-testid={`shared-policy-withdraw-${p.id}`}
                  >
                    {t('m13sWithdraw')}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {canManage && missing.length > 0 ? (
        <p style={cfQuietStyle} data-share-needs={agreement.id}>
          {t('m13sNeedsSigned', { الناقص: missing.join('، ') })}
        </p>
      ) : null}
      <div style={cfRowStyle}>
        {canManage && missing.length === 0 ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              act.start();
              setChoosing(true);
            }}
            data-testid={`share-policy-${agreement.id}`}
          >
            {t('m13sSharePolicy')}
          </Button>
        ) : null}
        {children}
      </div>
      <SidePanel
        open={choosing}
        heading={t('m13sSharePolicy')}
        closeLabel={t('commonClose')}
        onClose={() => setChoosing(false)}
        error={act.error}
        testId="share-policy-panel"
      >
        {choosing ? (
          <ShareForm
            agreement={agreement}
            busy={act.busy}
            onSend={(policyId) =>
              void act.run(async () => {
                await sharePolicy(agreement.id, policyId);
                setChoosing(false);
                act.say(t('m13sShareDone'));
                await onChanged();
              })
            }
          />
        ) : null}
      </SidePanel>
      <ConfirmDialog
        open={leaving !== null}
        heading={t('m13sWithdraw')}
        body={t('m13sWithdrawQuestion')}
        confirmLabel={t('m13sWithdrawYes')}
        cancelLabel={t('commonCancel')}
        busy={act.busy}
        onCancel={() => setLeaving(null)}
        onConfirm={() =>
          void act.run(async () => {
            if (leaving === null) return;
            await withdrawSplit(agreement.id, leaving);
            setLeaving(null);
            act.say(t('m13sWithdrawDone'));
            await onChanged();
          })
        }
      />
      {act.toast}
    </div>
  );
}

function ShareForm({
  agreement,
  busy,
  onSend,
}: {
  agreement: CoBrokerageAgreement;
  busy: boolean;
  onSend: (policyId: string) => void;
}) {
  const { t, language } = useLanguage();
  const [policyId, setPolicyId] = useState('');
  const fetcher = useCallback(
    () => listPoliciesToShare(agreement.id),
    [agreement.id],
  );
  const { data, failed, reload } = useMoneyData(
    fetcher,
    'm13sPoliciesLoadError',
  );
  if (failed)
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  if (data === null)
    return <SkeletonList rows={2} label={t('commonLoading')} />;
  if (data.length === 0)
    return (
      <Note tone="info" data-testid="share-policy-none">
        {t('m13sNoPolicyToShare')}
      </Note>
    );
  const chosen = data.find((p) => p.id === policyId);
  const numberOf = (p: { policyNumber: string | null }) =>
    p.policyNumber ? ltrIsolate(p.policyNumber) : t('m13sPolicyNoNumber');
  return (
    <Form
      labels={{ policyId: t('m13sPolicy') }}
      style={cfFormStyle}
      onValidSubmit={() => onSend(policyId)}
    >
      <p style={cfQuietStyle}>
        {t('m13sShareIntro', {
          لنا: agreement.ourSharePercent ?? '',
          لهم: agreement.otherSharePercent ?? '',
          الوسيط: textIsolate(agreement.partner.name),
        })}
      </p>
      <ChoiceField
        label={t('m13sPolicy')}
        name="policyId"
        required
        value={policyId}
        onChange={setPolicyId}
        options={data.map((p) => ({
          value: p.id,
          label: t('m13sPolicyOption', {
            الوثيقة: numberOf(p),
            الفرع: lineDisplayName(p, language),
          }),
        }))}
        emptyLabel={t('m10ChooseOne')}
        testId="share-policy-choice"
      />
      {chosen?.sharedAlready ? (
        <Note tone="warning" data-testid="share-policy-already">
          {t('m13sPolicySharedAlready')}
        </Note>
      ) : null}
      <PanelSubmit
        label={t('m13sSharePolicy')}
        busy={busy}
        testId="share-policy-submit"
      />
    </Form>
  );
}
