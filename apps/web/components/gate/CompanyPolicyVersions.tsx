'use client';

import { useState } from 'react';
import { formatDate, formatDateTime, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import {
  companySendPolicyAgain,
  type GatePolicyVersion,
  type IssuanceView,
} from '../../lib/gate/gate-policy-company-api';
import { OpenForUnsavedPaper } from '../paper/OfferedPapers';
import { PaperUpload } from '../paper/PaperUpload';
import { Badge, Button, Form, Note, SidePanel, type BadgeTone } from '../ui';
import { Ltr } from '../ui/Ltr';
import { CompanyFacts } from './CompanyFacts';
import { CompanyPapers } from './CompanyPapers';
import {
  cgHeadingStyle,
  cgPanelFormStyle,
  cgQuietStyle,
  cgRowStyle,
  ciCardStyle,
  ciHeadStyle,
  ciStackStyle,
} from './company-gate.styles';
import { useCompanyAct } from './use-company-act';

const FAILURE_KEY: Record<string, TranslationKey> = {
  FILE_MISSING: 'm19CiFailMissing',
  FILE_CHANGED: 'm19CiFailChanged',
  FILE_UNREADABLE: 'm19CiFailUnreadable',
};

type Standing = 'RETURNED' | 'RECEIVED' | 'ARRIVED' | 'FAILED' | 'ON_ITS_WAY';
const STANDING: Record<Standing, { key: TranslationKey; tone: BadgeTone }> = {
  RETURNED: { key: 'm19CiReturned', tone: 'warning' },
  RECEIVED: { key: 'm19CiReceived', tone: 'success' },
  ARRIVED: { key: 'm19CiArrived', tone: 'success' },
  FAILED: { key: 'm19CiFailed', tone: 'warning' },
  ON_ITS_WAY: { key: 'm19CiOnItsWay', tone: 'info' },
};

function lastTry(version: GatePolicyVersion) {
  return (
    [...(version.deliveries ?? [])].sort((a, b) =>
      b.attemptedAt.localeCompare(a.attemptedAt),
    )[0] ?? null
  );
}

function standingOf(version: GatePolicyVersion): Standing {
  if (version.returnedAt) return 'RETURNED';
  if (version.acceptedAt) return 'RECEIVED';
  if (version.deliveredAt) return 'ARRIVED';
  return lastTry(version)?.outcome === 'FAILED' ? 'FAILED' : 'ON_ITS_WAY';
}

/**
 * MODULE 19 PART 2 ITEMS 5, 6 AND 8 — what was issued, version by version, and whether it arrived.
 *
 * A version is never written over: one the office returned stays with its reason, and the corrected one
 * stands above it. A file that did not arrive says why and is sent again from here, as it was or with
 * another file.
 */
export function CompanyPolicyVersions({
  requestId,
  versions,
  canIssue,
  canOpenMedical,
  onChanged,
}: {
  requestId: string;
  versions: readonly GatePolicyVersion[];
  canIssue: boolean;
  canOpenMedical: boolean;
  onChanged: (next: IssuanceView) => void;
}) {
  const { t, language } = useLanguage();
  const act = useCompanyAct(onChanged);
  const [againId, setAgain] = useState<string | null>(null);
  const [paper, setPaper] = useState<UploadedPaper | null>(null);

  function openAgain(id: string) {
    act.clearError();
    setPaper(null);
    setAgain(id);
  }
  async function sendAgain() {
    if (againId === null) return;
    const ok = await act.run('m19CiSendAgainError', () =>
      companySendPolicyAgain(againId, paper?.id),
    );
    if (ok) setAgain(null);
  }

  return (
    <div style={ciStackStyle} data-testid="company-policy-versions">
      <OpenForUnsavedPaper
        onArrive={(address) => {
          const failed = versions.find((v) => v.id === address.get('again'));
          if (failed && canIssue && standingOf(failed) === 'FAILED')
            openAgain(failed.id);
        }}
      />
      {versions.map((version) => {
        const standing = standingOf(version);
        const failure = lastTry(version);
        const who = (name: string | null, at: string) =>
          t('m19CoPrApprovedLine', {
            الاسم: name ?? t('commonEmptyField'),
            الوقت: formatDateTime(at, language),
          });
        return (
          <article
            key={version.id}
            style={ciCardStyle}
            data-company-policy-version={String(version.versionNumber)}
            data-company-policy-standing={standing}
          >
            <div style={ciHeadStyle}>
              <div style={cgRowStyle}>
                <h3 style={cgHeadingStyle}>
                  <Ltr>{version.policyNumber}</Ltr>
                </h3>
                <span style={cgQuietStyle}>
                  {t('m19CiVersion', {
                    الرقم: String(version.versionNumber),
                  })}
                </span>
                <Badge tone={STANDING[standing].tone}>
                  {t(STANDING[standing].key)}
                </Badge>
              </div>
              {canIssue && standing === 'FAILED' ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => openAgain(version.id)}
                  data-testid={`company-policy-send-again-${version.id}`}
                >
                  {t('m19CiSendAgain')}
                </Button>
              ) : null}
            </div>
            {standing === 'FAILED' ? (
              <Note tone="warning" data-delivery-failure="">
                {t(
                  FAILURE_KEY[failure?.failureKind ?? ''] ?? 'm19CiFailOther',
                  {
                    الوقت: formatDateTime(failure?.attemptedAt ?? '', language),
                  },
                )}
              </Note>
            ) : null}
            {version.returnReason ? (
              <Note tone="warning" data-policy-returned="">
                <bdi>
                  {t('m19CiReturnedBecause', {
                    الاسم: version.returnedByName ?? t('commonEmptyField'),
                    السبب: version.returnReason,
                  })}
                </bdi>
              </Note>
            ) : null}
            {version.correctionNote ? (
              <p style={cgQuietStyle}>
                <bdi>
                  {t('m19CiCorrected', { النص: version.correctionNote })}
                </bdi>
              </p>
            ) : null}
            <CompanyFacts
              rows={[
                {
                  term: t('m19CiPeriod'),
                  value: (
                    <bdi>
                      {t('m19CiPeriodValue', {
                        من: formatDate(version.inceptionDate, language),
                        إلى: formatDate(version.expiryDate, language),
                      })}
                    </bdi>
                  ),
                },
                {
                  term: t('m19CoPrTotal'),
                  value: formatMoney(version.total, language),
                },
                {
                  term: t('m19CiIssuedOn'),
                  value: formatDate(version.issuedOn, language),
                },
                {
                  term: t('m19CiIssuedBy'),
                  value: (
                    <bdi>{who(version.issuedByName, version.issuedAt)}</bdi>
                  ),
                },
                ...(version.deliveredAt
                  ? [
                      {
                        term: t('m19CiArrivedAt'),
                        value: formatDateTime(version.deliveredAt, language),
                      },
                    ]
                  : []),
                ...(version.acceptedAt
                  ? [
                      {
                        term: t('m19CiReceivedBy'),
                        value: (
                          <bdi>
                            {who(version.acceptedByName, version.acceptedAt)}
                          </bdi>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
            <CompanyPapers
              documents={(version.documents ?? []).slice(-1)}
              canOpen
              canOpenMedical={canOpenMedical}
            />
          </article>
        );
      })}

      <SidePanel
        open={againId !== null}
        heading={t('m19CiSendAgain')}
        closeLabel={t('commonClose')}
        onClose={() => setAgain(null)}
        error={act.error}
        testId="company-send-again-panel"
      >
        {againId === null ? null : (
          <Form
            labels={{ policyFile: t('m19CiAnotherFile') }}
            onValidSubmit={() => void sendAgain()}
            style={cgPanelFormStyle}
            data-testid="company-send-again-form"
          >
            <p style={cgQuietStyle}>{t('m19CiSendAgainHint')}</p>
            <PaperUpload
              label={t('m19CiAnotherFile')}
              name="policyFile"
              value={paper}
              onChange={setPaper}
              formAddress={`/company-gate/${requestId}?tab=issuance&again=${againId}`}
              testId="company-send-again-file"
            />
            <div data-act-submit="">
              <Button
                type="submit"
                name="send"
                variant="primary"
                disabled={act.busy}
              >
                {t('m19CiSendAgain')}
              </Button>
            </div>
          </Form>
        )}
      </SidePanel>
    </div>
  );
}
