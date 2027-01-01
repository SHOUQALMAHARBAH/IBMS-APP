'use client';

import { useState } from 'react';
import { hasPermission } from '../../lib/auth/permissions';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  recordVendorAnnualReview,
  REVIEW_RESULTS,
  type ReviewResult,
} from '../../lib/supporting-operations/vendor-relationship-api';
import {
  cfCardStyle,
  cfFormStyle,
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
  Badge,
  Button,
  EmptyState,
  Form,
  Note,
  SidePanel,
  type BadgeTone,
} from '../ui';
import { DateField } from '../ui/DateField';
import { useVendorPanel, type VendorPaneProps } from './vendor-pane';

const RESULT: Record<ReviewResult, { key: TranslationKey; tone: BadgeTone }> = {
  CONTINUE: { key: 'c1vReviewResult_CONTINUE', tone: 'success' },
  CONTINUE_WITH_CONDITIONS: {
    key: 'c1vReviewResult_CONTINUE_WITH_CONDITIONS',
    tone: 'warning',
  },
  END: { key: 'c1vReviewResult_END', tone: 'danger' },
};

/** PRIV-SOP-10 step 9: each yearly review stays, with what it found. */
export function ReviewPane({
  vendor,
  relationship,
  user,
  reload,
}: VendorPaneProps) {
  const { t, language } = useLanguage();
  const panel = useVendorPanel<'review'>(reload);
  const [last] = relationship.reviews;
  const due = vendor.annualReviewDueAt;
  const ended = vendor.terminationDataReturnConfirmedAt !== null;
  const [now] = useState(() => Date.now());
  return (
    <div style={cfStackStyle} data-testid="vendor-reviews">
      <section style={cfCardStyle}>
        <MoneyFacts
          facts={[
            {
              term: t('c1vReviewLast'),
              value: last
                ? formatDate(last.reviewedOn, language)
                : t('c1vReviewNone'),
              key: 'last',
            },
            ended
              ? null
              : {
                  term: t('c1vReviewDue'),
                  value: due
                    ? formatDate(due, language)
                    : t('vendNotScheduled'),
                  key: 'due',
                },
          ]}
        />
        {ended ? null : due === null ? (
          <Note>{t('c1vReviewNoTier')}</Note>
        ) : (
          <>
            {Date.parse(due) < now ? (
              <Note tone="warning">{t('c1vReviewLate')}</Note>
            ) : null}
            {hasPermission(user, 'vendor.update') ? (
              <div style={cfRowStyle}>
                <Button
                  variant="primary"
                  onClick={() => panel.open('review')}
                  data-testid="review-record"
                >
                  {t('c1vReviewRecord')}
                </Button>
              </div>
            ) : null}
          </>
        )}
      </section>

      {relationship.reviews.length === 0 ? (
        <EmptyState
          title={t('c1vReviewEmpty')}
          description={ended ? undefined : t('c1vReviewEmptyNext')}
        />
      ) : (
        relationship.reviews.map((r) => (
          <section key={r.id} style={cfCardStyle} data-review={r.id}>
            <div style={cfRowStyle}>
              <strong>{formatDate(r.reviewedOn, language)}</strong>
              <Badge tone={RESULT[r.result].tone}>
                {t(RESULT[r.result].key)}
              </Badge>
              {r.refusedUpdatedAgreement ? (
                <Badge tone="danger">{t('c1vReviewRefusedMark')}</Badge>
              ) : null}
            </div>
            {r.note ? (
              <p style={cfLineStyle} dir="auto">
                {r.note}
              </p>
            ) : null}
            {r.recordedByName ? (
              <p style={cfQuietStyle}>
                {t('c1vReviewBy', { الاسم: r.recordedByName })}
              </p>
            ) : null}
          </section>
        ))
      )}

      <SidePanel
        open={panel.panel !== null}
        heading={t('c1vReviewRecord')}
        closeLabel={t('commonClose')}
        onClose={panel.close}
        error={panel.error}
        testId="vendor-review-panel"
      >
        {panel.panel === null ? null : (
          <ReviewForm
            busy={panel.busy}
            onSave={(input) =>
              panel.send(
                () => recordVendorAnnualReview(vendor.id, input),
                t('c1vReviewSaved'),
              )
            }
          />
        )}
      </SidePanel>
      {panel.toast}
    </div>
  );
}

function ReviewForm({
  busy,
  onSave,
}: {
  busy: boolean;
  onSave: (input: Parameters<typeof recordVendorAnnualReview>[1]) => void;
}) {
  const { t } = useLanguage();
  const [reviewedOn, setReviewedOn] = useState('');
  const [result, setResult] = useState<ReviewResult | ''>('');
  const [refused, setRefused] = useState(false);
  const [note, setNote] = useState('');
  const mustExplain = refused || (result !== '' && result !== 'CONTINUE');
  return (
    <Form
      labels={{
        reviewedOn: t('c1vReviewDay'),
        result: t('c1vReviewResult'),
        note: t('c1vReviewNote'),
      }}
      onValidSubmit={() =>
        result !== '' &&
        onSave({
          reviewedOn,
          result,
          refusedUpdatedAgreement: refused,
          ...(note.trim() ? { note: note.trim() } : {}),
        })
      }
      style={cfFormStyle}
      data-testid="review-form"
    >
      <DateField
        label={t('c1vReviewDay')}
        name="reviewedOn"
        required
        notFuture
        value={reviewedOn}
        onChange={setReviewedOn}
      />
      <ChoiceField<ReviewResult>
        label={t('c1vReviewResult')}
        name="result"
        required
        value={result}
        onChange={setResult}
        options={REVIEW_RESULTS.map((value) => ({
          value,
          label: t(RESULT[value].key),
        }))}
        emptyLabel={t('m10ChooseOne')}
        testId="review-result"
      />
      <CheckRow checked={refused} onChange={setRefused} testId="review-refused">
        {t('c1vReviewRefused')}
      </CheckRow>
      <NoteField
        label={t('c1vReviewNote')}
        name="note"
        required={mustExplain}
        minLength={10}
        value={note}
        onChange={setNote}
        testId="review-note"
      />
      <PanelSubmit
        label={t('c1vReviewSave')}
        busy={busy}
        testId="review-save"
      />
    </Form>
  );
}
