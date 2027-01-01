'use client';

import { useCallback, useEffect, useState } from 'react';
import { ActForm } from '../ui/ActForm';
import {
  captureClientDecision,
  listClientDecisionsForOpportunity,
  DECISION_TYPE_OPTIONS,
  EVIDENCE_TYPE_OPTIONS,
  type ClientDecision,
  type ClientDecisionRoute,
  type ClientDecisionType,
  type EvidenceType,
} from '../../lib/client-decision/client-decision-api';
import {
  type OpportunityStatus,
  type OpportunityWithContext,
} from '../../lib/opportunity/opportunity-api';
import { useLanguage } from '../../lib/i18n/language-context';
import { formatDateTime } from '../../lib/i18n/format';
import type { TranslationKey } from '../../lib/i18n/translations';
import { EmptyState } from '../ui/EmptyState';
import { sectionIntroStyle } from '../policy/policy-section.styles';
import { buttonStyle, errorStyle } from '../auth/auth-form.styles';
import { rfqBadgeStyle } from '../rfq/rfq.styles';
import {
  quoteChainCardStyle,
  quoteFieldStyle,
} from '../quotation/quotation.styles';
import { OPPORTUNITY_STATUS_LABEL_KEY } from '../../lib/opportunity/opportunity-status';
import { actionErrorText } from '../../lib/i18n/action-error';
import { Select } from '../ui/Select';

interface Props {
  opportunity: OpportunityWithContext;
  canCapture: boolean;
  onOpportunityChanged: () => void;
}

const DECISION_TYPE_LABEL_KEY: Record<ClientDecisionType, TranslationKey> = {
  ACCEPT: 'cdTypeAccept',
  REJECT: 'cdTypeReject',
  REQUEST_FURTHER_NEGOTIATION: 'cdTypeFurtherNegotiation',
  REQUEST_ALTERNATIVE_OPTIONS: 'cdTypeAlternativeOptions',
  REQUEST_PRICE_REDUCTION: 'cdTypePriceReduction',
  REQUEST_COVERAGE_INCREASE: 'cdTypeCoverageIncrease',
};

const EVIDENCE_TYPE_LABEL_KEY: Record<EvidenceType, TranslationKey> = {
  'e-signature': 'cdEvidenceESignature',
  signature: 'cdEvidenceSignature',
  email_confirmation: 'cdEvidenceEmailConfirmation',
};

const ROUTE_LABEL_KEY: Record<ClientDecisionRoute, TranslationKey> = {
  PLACEMENT: 'cdRoutePlacement',
  CLOSED_LOST: 'cdRouteClosedLost',
  RENEGOTIATE: 'cdRouteRenegotiate',
};

const DECISION_STATES = new Set([
  'SENT_TO_CLIENT',
  'CLIENT_DECISION',
  'PLACEMENT',
  'CLOSED_LOST',
  'RENEGOTIATE',
]);

export function ClientDecisionSection({
  opportunity,
  canCapture,
  onOpportunityChanged,
}: Props) {
  const { language, t } = useLanguage();
  const [decision, setDecision] = useState<ClientDecision | null | undefined>(
    undefined,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [decisionType, setDecisionType] =
    useState<ClientDecisionType>('ACCEPT');
  const [evidenceType, setEvidenceType] = useState<EvidenceType>('e-signature');
  const [evidenceRef, setEvidenceRef] = useState('');
  const [notes, setNotes] = useState('');

  const load = useCallback(async () => {
    try {
      const rows = await listClientDecisionsForOpportunity(opportunity.id);
      setDecision(rows[0] ?? null);
      setLoadError(null);
    } catch (err) {
      setDecision(null);
      setLoadError(actionErrorText(err, t, 'cdLoadError'));
    }
  }, [opportunity.id, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  async function submit() {
    if (evidenceRef.trim().length < 2) {
      setFormError(t('cdEvidenceRefRequiredError'));
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      await captureClientDecision({
        opportunityId: opportunity.id,
        decision: decisionType,
        evidenceType,
        evidenceRef: evidenceRef.trim(),
        notes: notes.trim() || undefined,
      });
      await load();
      onOpportunityChanged();
    } catch (err) {
      setFormError(actionErrorText(err, t, 'cdRecordError'));
    } finally {
      setBusy(false);
    }
  }

  // Nothing to show until a recommendation could have been sent.
  if (decision === undefined) {
    return (
      <section>
        {/* ⛔ NO `<h2>`: this block is a PANE of `/opportunities/[id]` and the TAB carries this
          heading, so drawing it again is decision 153 ruling 1's two copies in one
          viewport (owner decision 197 ruling 1, message 71 item 4). */}
        <p>{t('commonLoading')}</p>
      </section>
    );
  }
  /*
   * A STAGE SAYS SO -- OWNER DECISION 197 RULING 1 (message 71 item 4), and CI found this rather
   * than me. `DECISION_STATES` is the set of opportunity statuses at which a client decision can
   * exist, and an opportunity before all of them has none yet; a pane returning `null` for a
   * stage leaves the reader a tab that opens an EMPTY BOX. Measured on CI as
   * `<div data-testid="opportunity-pane-decision"></div>` resolved fourteen times over five
   * seconds -- «the decision tab opened nothing».
   *
   * AND IT PASSED LOCALLY FOR THE WRONG REASON, which is the half worth keeping: the decision
   * read had not resolved, so the pane held the loading paragraph above and `toBeVisible()` was
   * satisfied by a spinner. A pane assertion a loading state can satisfy is not an assertion
   * about the pane.
   *
   * A PERMISSION STILL RETURNS `null` (decision 170): «empty» and «not yours» are two different
   * facts, and this is neither reader's entitlement -- it is where the opportunity has got to.
   */
  /*
   * THE LOAD ERROR COMES FIRST, AND IT USED TO BE UNREACHABLE. `load`'s catch sets `decision`
   * to null AND `loadError`, so the stage test below ran first and returned before anything
   * looked at the error -- which is the empty pane CI reported as «the decision tab opened
   * nothing».
   *
   * AND AN EMPTY STATE HERE WOULD BE WORSE THAN THE EMPTY BOX: «no recommendation has been sent
   * yet» is a FALSE claim about an office whose read merely failed, which is decision 170's
   * defect and the reason `check:four-states` demands this branch at all. A refusal and a gap
   * are two different facts; so are a gap and a failure.
   */
  if (decision === null && loadError) {
    return (
      <section>
        <p style={sectionIntroStyle}>{t('cdSectionIntro')}</p>
        <p role="alert" style={errorStyle}>
          {loadError}
        </p>
      </section>
    );
  }

  if (decision === null && !DECISION_STATES.has(opportunity.status)) {
    return <EmptyState title={t('decisionNoRecommendationSentYet')} />;
  }

  const evidenceTypeLabel =
    decision?.evidenceType && decision.evidenceType in EVIDENCE_TYPE_LABEL_KEY
      ? t(EVIDENCE_TYPE_LABEL_KEY[decision.evidenceType as EvidenceType])
      : (decision?.evidenceType ?? '—');

  const opportunityStatusLabel =
    decision && decision.opportunityStatus in OPPORTUNITY_STATUS_LABEL_KEY
      ? t(
          OPPORTUNITY_STATUS_LABEL_KEY[
            decision.opportunityStatus as OpportunityStatus
          ],
        )
      : (decision?.opportunityStatus ?? '');

  return (
    <section>
      {/* ⛔ NO `<h2>`: this block is a PANE of `/opportunities/[id]` and the TAB carries this
          heading, so drawing it again is decision 153 ruling 1's two copies in one
          viewport (owner decision 197 ruling 1, message 71 item 4). */}
      {/* ⚠️ `sectionIntroStyle`, not `opacity: 0.7` — this is the one sentence saying what the
          pane is FOR, so fading it makes the first thing a reader meets the least legible thing
          in it. The shared style is message 71 item 4's, and this is the same principle met on
          the way (owner decision 195 ruling 6). */}
      <p style={sectionIntroStyle}>{t('cdSectionIntro')}</p>

      {loadError ? (
        <p role="alert" style={errorStyle}>
          {loadError}
        </p>
      ) : null}

      {decision ? (
        <div style={{ ...quoteChainCardStyle, marginTop: '1rem' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: '1rem',
              flexWrap: 'wrap',
            }}
          >
            <strong>{t(DECISION_TYPE_LABEL_KEY[decision.decision])}</strong>
            <span style={rfqBadgeStyle}>
              {t(ROUTE_LABEL_KEY[decision.route])}
              {decision.routingComplete
                ? ''
                : ` ${t('cdRoutingIncompleteSuffix')}`}
            </span>
          </div>
          <p style={{ margin: '0.4rem 0' }}>
            {t('cdEvidenceLabel')} {evidenceTypeLabel}
            {decision.evidenceRef ? ` · ${decision.evidenceRef}` : ''}
          </p>
          {decision.notes ? (
            <p style={{ whiteSpace: 'pre-wrap', margin: '0.4rem 0' }}>
              {decision.notes}
            </p>
          ) : null}
          <p
            style={{
              color: 'var(--ink-secondary)',
              fontSize: '0.85rem',
              margin: '0.4rem 0 0',
            }}
          >
            {t('cdRecordedMeta', {
              date: formatDateTime(decision.decidedAt, language),
              status: opportunityStatusLabel,
            })}
          </p>
        </div>
      ) : canCapture ? (
        /* 🔴 WALK 2 ROW 14 — a raw silent submit on the record of the client's own decision. */
        <ActForm
          labels={{ evidenceRef: t('cdEvidenceRefLabel') }}
          onValidSubmit={() => void submit()}
          submitLabel={t('cdRecordButton')}
          busyLabel={t('cdRecordingButton')}
          busy={busy}
          style={{ marginTop: '1rem', maxWidth: '36rem' }}
          submitTestId="client-decision-record"
        >
          {formError ? (
            <p role="alert" style={errorStyle}>
              {formError}
            </p>
          ) : null}
          <div style={quoteFieldStyle}>
            <label htmlFor="cd-decision">{t('cdDecisionLabel')}</label>
            <Select
              id="cd-decision"
              value={decisionType}
              onChange={(e) =>
                setDecisionType(e.target.value as ClientDecisionType)
              }
            >
              {DECISION_TYPE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {t(DECISION_TYPE_LABEL_KEY[o.value])}
                </option>
              ))}
            </Select>
          </div>
          <div style={quoteFieldStyle}>
            <label htmlFor="cd-evidence-type">{t('cdEvidenceTypeLabel')}</label>
            <Select
              id="cd-evidence-type"
              value={evidenceType}
              onChange={(e) => setEvidenceType(e.target.value as EvidenceType)}
            >
              {EVIDENCE_TYPE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {t(EVIDENCE_TYPE_LABEL_KEY[o.value])}
                </option>
              ))}
            </Select>
          </div>
          <div style={quoteFieldStyle}>
            <label htmlFor="cd-evidence-ref">{t('cdEvidenceRefLabel')}</label>
            <input
              id="cd-evidence-ref"
              name="evidenceRef"
              required
              /* ⚠️ THE SAME TWO-CHARACTER FLOOR THE BUTTON USED, stated where the browser reads
                 it — walk 2 row 14. */
              minLength={2}
              value={evidenceRef}
              maxLength={500}
              placeholder={t('cdEvidenceRefPlaceholder')}
              onChange={(e) => setEvidenceRef(e.target.value)}
            />
          </div>
          <div style={quoteFieldStyle}>
            <label htmlFor="cd-notes">{t('cdNotesLabel')}</label>
            <textarea
              id="cd-notes"
              value={notes}
              rows={2}
              maxLength={8000}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </ActForm>
      ) : (
        <p style={{ color: 'var(--ink-secondary)', marginTop: '1rem' }}>
          {t('cdNoneYet')}
        </p>
      )}
    </section>
  );
}
