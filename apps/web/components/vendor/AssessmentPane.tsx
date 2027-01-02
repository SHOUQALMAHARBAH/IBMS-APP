'use client';

import { useState } from 'react';
import { hasPermission } from '../../lib/auth/permissions';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  answersOf,
  boxName,
  valuesOf,
  type FormTemplate,
} from '../../lib/operation-form/operation-form';
import {
  decideVendorAssessment,
  saveVendorAssessment,
  type AssessmentDecision,
  type VendorAssessment,
} from '../../lib/supporting-operations/vendor-relationship-api';
import {
  RISK_TIERS,
  setVendorRiskTier,
  type RiskTier,
} from '../../lib/supporting-operations/vendor-api';
import { vendorRiskTierWord } from '../../lib/supporting-operations/vendor-words';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import {
  CheckRow,
  ChoiceField,
  NoteField,
  PanelSubmit,
} from '../employee/staff-form';
import { MoneyFacts } from '../finance/money-list';
import {
  OperationFormAnswers,
  OperationFormFields,
} from '../operation-form/OperationFormFields';
import {
  Badge,
  Button,
  EmptyState,
  Form,
  SidePanel,
  type BadgeTone,
} from '../ui';
import { CombinedDutyReasonField } from '../ui/CombinedDutyReasonField';
import { tierKey, useVendorPanel, type VendorPaneProps } from './vendor-pane';

type Panel =
  | { of: 'tier' }
  | { of: 'write'; assessment: VendorAssessment | null }
  | { of: 'decide'; assessment: VendorAssessment };

const HEADING: Record<Panel['of'], TranslationKey> = {
  tier: 'c1vTierChange',
  write: 'c1vAssessNew',
  decide: 'c1vAssessDecide',
};

/** «متوسطة أو مرتفعة»: what the standard proposes for what this vendor does. */
export function suggestedTierText(
  tiers: readonly RiskTier[],
  t: (key: TranslationKey, params?: Record<string, string>) => string,
): string {
  const [first, second] = tiers.map((tier) => t(tierKey(tier)));
  return second === undefined
    ? (first ?? '')
    : t('c1vTierEither', { الأولى: first, الثانية: second });
}

function stateOf(a: VendorAssessment): {
  key: TranslationKey;
  tone: BadgeTone;
} {
  if (a.cancelled) return { key: 'c1vAssessCancelled', tone: 'neutral' };
  if (a.waiting)
    return a.decision === 'MORE_INFORMATION'
      ? { key: 'c1vAssessMore', tone: 'warning' }
      : { key: 'c1vAssessWaiting', tone: 'warning' };
  return a.decision === 'REFUSED'
    ? { key: 'c1vAssessRefused', tone: 'danger' }
    : { key: 'c1vAssessApproved', tone: 'success' };
}

/** PRIV-SOP-10, steps 1–4 and PRIV-FRM-07: the tier, and the assessments behind it. */
export function AssessmentPane({
  vendor,
  relationship,
  user,
  reload,
}: VendorPaneProps) {
  const { t, language } = useLanguage();
  const panel = useVendorPanel<Panel>(reload);
  const ended = vendor.terminationDataReturnConfirmedAt !== null;
  const mayWrite = hasPermission(user, 'vendor.update') && !ended;
  const mayDecide = hasPermission(user, 'dpa.approve');
  const open = relationship.assessments.find((a) => a.waiting);
  const suggested = suggestedTierText(relationship.suggestedTiers, t);

  return (
    <div style={cfStackStyle} data-testid="vendor-assessment">
      <section style={cfCardStyle} data-testid="vendor-tiering">
        <MoneyFacts
          facts={[
            {
              term: t('c1vTierNow'),
              value: vendorRiskTierWord(
                vendor.riskTier,
                language,
                t('vendUnassigned'),
              ),
              key: 'tier',
            },
            suggested === ''
              ? null
              : {
                  term: t('c1vTierSuggested'),
                  value: suggested,
                  key: 'suggested',
                },
          ]}
        />
        {mayWrite ? (
          <div style={cfRowStyle}>
            {open ? null : (
              <Button
                variant="primary"
                onClick={() => panel.open({ of: 'write', assessment: null })}
                data-testid="assessment-new"
              >
                {t('c1vAssessNew')}
              </Button>
            )}
            <Button
              variant="secondary"
              onClick={() => panel.open({ of: 'tier' })}
              data-testid="tier-change"
            >
              {t('c1vTierChange')}
            </Button>
          </div>
        ) : null}
      </section>

      {relationship.assessments.length === 0 ? (
        <EmptyState
          title={t('c1vAssessEmpty')}
          description={t('c1vAssessEmptyNext')}
        />
      ) : (
        relationship.assessments.map((a) => (
          <AssessmentCard
            key={a.id}
            assessment={a}
            onAnswer={
              mayWrite && a.waiting && a.decision === 'MORE_INFORMATION'
                ? () => panel.open({ of: 'write', assessment: a })
                : null
            }
            onDecide={
              mayDecide &&
              a.waiting &&
              a.decision !== 'MORE_INFORMATION' &&
              (!a.writtenByMe || user.dutySegregationMode === 'COMBINED')
                ? () => panel.open({ of: 'decide', assessment: a })
                : null
            }
            waitsForAnother={
              mayDecide &&
              a.writtenByMe &&
              user.dutySegregationMode !== 'COMBINED'
            }
          />
        ))
      )}

      <SidePanel
        open={panel.panel !== null}
        heading={
          panel.panel?.of === 'write' && panel.panel.assessment
            ? t('c1vAssessAnswer')
            : panel.panel
              ? t(HEADING[panel.panel.of])
              : ''
        }
        closeLabel={t('commonClose')}
        onClose={panel.close}
        error={panel.error}
        testId="vendor-assessment-panel"
      >
        {panel.panel?.of === 'tier' ? (
          <TierForm
            tier={vendor.riskTier as RiskTier | null}
            suggested={suggested}
            busy={panel.busy}
            onSave={(tier) =>
              panel.send(
                () => setVendorRiskTier(vendor.id, tier),
                t('c1vTierSaved'),
              )
            }
          />
        ) : panel.panel?.of === 'write' ? (
          <AssessmentForm
            key={panel.panel.assessment?.id ?? 'new'}
            template={relationship.form}
            before={panel.panel.assessment}
            crossBorder={relationship.crossBorderTransfer}
            usesSubProcessors={relationship.usesSubProcessors}
            tier={
              (vendor.riskTier as RiskTier | null) ??
              (relationship.suggestedTiers.length === 1
                ? relationship.suggestedTiers[0]
                : null)
            }
            suggested={suggested}
            busy={panel.busy}
            onSave={(input) =>
              panel.send(
                () => saveVendorAssessment(vendor.id, input),
                t('c1vAssessSent'),
              )
            }
          />
        ) : panel.panel?.of === 'decide' ? (
          <DecisionForm
            assessment={panel.panel.assessment}
            busy={panel.busy}
            onSave={(assessmentId, input) =>
              panel.send(
                () => decideVendorAssessment(vendor.id, assessmentId, input),
                t('c1vDecisionSaved'),
              )
            }
          />
        ) : null}
      </SidePanel>
      {panel.toast}
    </div>
  );
}

function AssessmentCard({
  assessment: a,
  onAnswer,
  onDecide,
  waitsForAnother,
}: {
  assessment: VendorAssessment;
  onAnswer: (() => void) | null;
  onDecide: (() => void) | null;
  waitsForAnother: boolean;
}) {
  const { t, language } = useLanguage();
  const state = stateOf(a);
  const by = (key: TranslationKey, name: string | null, at: string | null) =>
    name === null || at === null
      ? null
      : t(key, { الاسم: name, التاريخ: formatDate(at, language) });
  return (
    <section
      style={cfCardStyle}
      data-assessment={a.id}
      data-state={a.decision ?? 'WAITING'}
    >
      <div style={cfRowStyle}>
        {a.serialNumber === null ? null : (
          <h3 style={cfHeadingStyle}>
            {t('c1vFormSerial', {
              الرقم: ltrIsolate(
                `${a.serialYear}/${formatNumber(a.serialNumber, language)}`,
              ),
            })}
          </h3>
        )}
        <Badge tone={state.tone}>{t(state.key)}</Badge>
      </div>
      {a.note ? (
        <p style={cfLineStyle} dir="auto">
          {a.note}
        </p>
      ) : null}
      <p style={cfQuietStyle}>
        {by('c1vAssessWrittenBy', a.createdByName, a.createdAt)}
      </p>
      {a.waiting ? null : (
        <p style={cfQuietStyle}>
          {by('c1vAssessDecidedBy', a.decidedByName, a.decidedAt)}
        </p>
      )}
      <details>
        <summary>{t('c1vAssessShow')}</summary>
        <OperationFormAnswers
          answers={a.answers}
          leaveOut={['vendor.name', 'vendor.decision', ...PARTIES]}
        />
      </details>
      {onAnswer || onDecide ? (
        <div style={cfRowStyle}>
          {onDecide ? (
            <Button
              variant="primary"
              onClick={onDecide}
              data-testid="assessment-decide"
            >
              {t('c1vAssessDecide')}
            </Button>
          ) : null}
          {onAnswer ? (
            <Button
              variant="primary"
              onClick={onAnswer}
              data-testid="assessment-answer"
            >
              {t('c1vAssessAnswer')}
            </Button>
          ) : null}
        </div>
      ) : a.waiting && waitsForAnother ? (
        <p style={cfQuietStyle}>{t('c1vAssessOther')}</p>
      ) : null}
    </section>
  );
}

/** Who signed it and when is said on the card in a sentence of its own. */
const PARTIES = [
  'vendor.owner.name',
  'vendor.owner.date',
  'officer.name',
  'officer.date',
];

function TierField({
  value,
  onChange,
  suggested,
}: {
  value: RiskTier | '';
  onChange: (next: RiskTier | '') => void;
  suggested: string;
}) {
  const { t } = useLanguage();
  return (
    <ChoiceField
      label={t('c1vAssessTier')}
      hint={
        suggested === ''
          ? undefined
          : t('c1vAssessTierHint', { الفئة: suggested })
      }
      name="riskTier"
      required
      value={value}
      onChange={onChange}
      options={RISK_TIERS.map((tier) => ({
        value: tier,
        label: t(tierKey(tier)),
      }))}
      emptyLabel={t('m10ChooseOne')}
      testId="assessment-tier"
    />
  );
}

function TierForm({
  tier: before,
  suggested,
  busy,
  onSave,
}: {
  tier: RiskTier | null;
  suggested: string;
  busy: boolean;
  onSave: (tier: RiskTier) => void;
}) {
  const { t } = useLanguage();
  const [tier, setTier] = useState<RiskTier | ''>(before ?? '');
  return (
    <Form
      labels={{ riskTier: t('c1vAssessTier') }}
      onValidSubmit={() => tier !== '' && onSave(tier)}
      style={cfFormStyle}
    >
      <TierField value={tier} onChange={setTier} suggested={suggested} />
      <PanelSubmit label={t('c1vTierSave')} busy={busy} testId="tier-save" />
    </Form>
  );
}

function AssessmentForm({
  template,
  before,
  crossBorder,
  usesSubProcessors,
  tier: tierBefore,
  suggested,
  busy,
  onSave,
}: {
  template: FormTemplate;
  before: VendorAssessment | null;
  crossBorder: boolean | null;
  usesSubProcessors: boolean | null;
  tier: RiskTier | null;
  suggested: string;
  busy: boolean;
  onSave: (input: Parameters<typeof saveVendorAssessment>[1]) => void;
}) {
  const { t } = useLanguage();
  const [values, setValues] = useState(() => valuesOf(before?.answers ?? []));
  const [outside, setOutside] = useState(crossBorder ?? false);
  const [subs, setSubs] = useState(usesSubProcessors ?? false);
  const [who, setWho] = useState(
    () =>
      before?.answers
        .find((a) => a.meaning === 'vendor.subProcessors')
        ?.value?.split(' — ')
        .slice(1)
        .join(' — ') ?? '',
  );
  const [tier, setTier] = useState<RiskTier | ''>(tierBefore ?? '');
  const covered =
    before?.answers.filter((a) => a.covered).map((a) => a.key) ?? [];
  return (
    <Form
      labels={{
        ...Object.fromEntries(
          template.boxes.map((b) => [boxName(b.key), b.label]),
        ),
        subProcessorDetails: t('c1vAssessSubsWho'),
        riskTier: t('c1vAssessTier'),
      }}
      onValidSubmit={() =>
        tier !== '' &&
        onSave({
          answers: answersOf(template, values, covered),
          crossBorderTransfer: outside,
          usesSubProcessors: subs,
          ...(subs ? { subProcessorDetails: who.trim() } : {}),
          riskTier: tier,
        })
      }
      style={cfFormStyle}
      data-testid="assessment-form"
    >
      <OperationFormFields
        template={template}
        values={values}
        onChange={(key, value) =>
          setValues((now) => ({ ...now, [key]: value }))
        }
      />
      <CheckRow
        checked={outside}
        onChange={setOutside}
        testId="assessment-outside"
      >
        {t('c1vAssessCross')}
      </CheckRow>
      <CheckRow checked={subs} onChange={setSubs} testId="assessment-subs">
        {t('c1vAssessSubs')}
      </CheckRow>
      {subs ? (
        <NoteField
          label={t('c1vAssessSubsWho')}
          name="subProcessorDetails"
          required
          minLength={2}
          value={who}
          onChange={setWho}
          testId="assessment-subs-who"
        />
      ) : null}
      <TierField value={tier} onChange={setTier} suggested={suggested} />
      <PanelSubmit
        label={t('c1vAssessSend')}
        busy={busy}
        testId="assessment-save"
      />
    </Form>
  );
}

const DECISION_LABEL: Record<AssessmentDecision, TranslationKey> = {
  APPROVED: 'c1vDecisionApproved',
  REFUSED: 'c1vDecisionRefused',
  MORE_INFORMATION: 'c1vDecisionMore',
};

function DecisionForm({
  assessment,
  busy,
  onSave,
}: {
  assessment: VendorAssessment;
  busy: boolean;
  onSave: (
    id: string,
    input: Parameters<typeof decideVendorAssessment>[2],
  ) => void;
}) {
  const { t } = useLanguage();
  const [decision, setDecision] = useState<AssessmentDecision | ''>('');
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const noteLabel = t(
    decision === 'REFUSED' ? 'c1vDecisionWhy' : 'c1vDecisionAsk',
  );
  return (
    <Form
      labels={{ decision: t('c1vDecision'), note: noteLabel }}
      onValidSubmit={() =>
        decision !== '' &&
        onSave(assessment.id, {
          decision,
          ...(decision === 'APPROVED' ? {} : { note: note.trim() }),
          ...(assessment.writtenByMe
            ? { combinedDutyReason: reason.trim() }
            : {}),
        })
      }
      style={cfFormStyle}
      data-testid="decision-form"
    >
      <OperationFormAnswers
        answers={assessment.answers}
        leaveOut={['vendor.decision', ...PARTIES]}
      />
      <ChoiceField
        label={t('c1vDecision')}
        name="decision"
        required
        value={decision}
        onChange={setDecision}
        options={(
          Object.entries(DECISION_LABEL) as [
            AssessmentDecision,
            TranslationKey,
          ][]
        ).map(([value, key]) => ({ value, label: t(key) }))}
        emptyLabel={t('m10ChooseOne')}
        testId="decision-choice"
      />
      {decision === 'REFUSED' || decision === 'MORE_INFORMATION' ? (
        <NoteField
          label={noteLabel}
          name="note"
          required
          minLength={10}
          value={note}
          onChange={setNote}
          testId="decision-note"
        />
      ) : null}
      {assessment.writtenByMe ? (
        <CombinedDutyReasonField
          id={assessment.id}
          value={reason}
          onChange={setReason}
        />
      ) : null}
      <PanelSubmit
        label={t('c1vDecisionSave')}
        busy={busy}
        testId="decision-save"
      />
    </Form>
  );
}
