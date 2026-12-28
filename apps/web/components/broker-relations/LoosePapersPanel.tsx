'use client';

import { useEffect, useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate, formatNumber } from '../../lib/i18n/format';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  attachCoBrokeragePaper,
  downloadCoBrokeragePaper,
  listCoBrokerage,
  type CoBrokerageAgreement,
  type CoBrokeragePaperKind,
  type LoosePaper,
  type LoosePapers,
} from '../../lib/broker-relations/broker-relations-api';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Form,
  SidePanel,
  SkeletonList,
} from '../ui';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { ChoiceField, PanelSubmit, useAct } from '../employee/staff-form';
import { CustomerLine } from '../record-life/customer-line';
import { PaperButton, insurerName } from './shared';

/*
 * OWNER DECISION 233/2 — a co-brokerage paper that no agreement names. Whoever uploaded it and
 * whoever holds the co-brokerage permission see it here with the days it has left, and attach it to
 * an agreement of the same customer or to a new one. After the last day it is deleted, and never
 * before its uploader was told.
 */

const KIND_WORD: Record<CoBrokeragePaperKind, TranslationKey> = {
  customerConsent: 'm13CondCustomerConsent',
  insurerConsent: 'm13CondInsurerConsent',
  agreement: 'm13CondAgreement',
};
const KINDS = Object.keys(KIND_WORD) as CoBrokeragePaperKind[];
const CONDITION_OF = {
  customerConsent: 'customerConsent',
  insurerConsent: 'insurerConsent',
  agreement: 'signedAgreement',
} as const satisfies Record<
  CoBrokeragePaperKind,
  keyof CoBrokerageAgreement['conditions']
>;
/** A paper this close to its deletion is drawn as urgent. */
const URGENT_DAYS = 2;
const NEW_AGREEMENT = 'NEW';

export function LoosePapersPanel({
  papers,
  failed,
  asked,
  onNewAgreement,
  onAttached,
}: {
  papers: LoosePapers | null;
  failed: string | null;
  /** The paper the bell was about. */
  asked: string | null;
  onNewAgreement: (paper: LoosePaper, kind: CoBrokeragePaperKind) => void;
  onAttached: () => Promise<void>;
}) {
  const { t, language } = useLanguage();
  const [attaching, setAttaching] = useState<LoosePaper | null>(null);
  const { busy, error, setError, run } = useAct('m13ActionError');

  if (failed) return <ErrorState title={failed} />;
  if (papers === null) {
    return <SkeletonList rows={3} label={t('commonLoading')} />;
  }
  // The paper the bell named stands first, so that it is on screen on a phone too.
  const items = [...papers.items].sort(
    (a, b) => Number(b.id === asked) - Number(a.id === asked),
  );

  return (
    <section style={cfStackStyle} data-testid="loose-papers">
      <p style={cfQuietStyle}>
        {t('m11PapersIntro', {
          الأيام: formatNumber(papers.days, language),
        })}
      </p>
      {asked !== null && !items.some((p) => p.id === asked) ? (
        <p style={cfLineStyle} role="status" data-testid="loose-paper-gone">
          {t('m11PaperGone')}
        </p>
      ) : null}
      {items.length === 0 ? (
        <EmptyState
          title={t('m11PapersNone')}
          description={t('m11PapersNoneNext')}
          data-testid="loose-papers-none"
        />
      ) : (
        <ul style={cfListStyle}>
          {items.map((paper) => (
            <li
              key={paper.id}
              style={cfCardStyle}
              data-loose-paper={paper.id}
              aria-current={paper.id === asked ? 'true' : undefined}
            >
              <div style={cfRowStyle}>
                <h3 style={cfHeadingStyle}>
                  <bdi>{paper.fileName}</bdi>
                </h3>
                <Badge
                  tone={paper.daysLeft <= URGENT_DAYS ? 'danger' : 'warning'}
                >
                  {t('m11PaperDaysLeft', {
                    الأيام: formatNumber(paper.daysLeft, language),
                  })}
                </Badge>
              </div>
              <p style={cfLineStyle}>
                <CustomerLine
                  number={paper.customerNumber}
                  name={paper.customerName}
                />
              </p>
              <p style={cfQuietStyle}>
                {t('m11PaperUploaded', {
                  الاسم: paper.uploadedByName ?? '—',
                  التاريخ: formatDate(paper.uploadedAt, language),
                })}{' '}
                {t('m11PaperDeletedOn', {
                  التاريخ: formatDate(paper.deletedOn, language),
                })}
              </p>
              <div style={cfRowStyle}>
                {papers.mayAttach ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setError(null);
                      setAttaching(paper);
                    }}
                    data-testid={`attach-paper-${paper.id}`}
                  >
                    {t('m11AttachPaper')}
                  </Button>
                ) : null}
                <PaperButton
                  paper={{
                    documentId: paper.documentId,
                    fileName: paper.fileName,
                  }}
                  label={t('m13OpenPaper')}
                  fetchPaper={downloadCoBrokeragePaper}
                  testId={`open-loose-${paper.id}`}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      <SidePanel
        open={attaching !== null}
        heading={t('m11AttachPaper')}
        closeLabel={t('commonClose')}
        onClose={() => setAttaching(null)}
        error={error}
        testId="attach-paper-panel"
      >
        {attaching ? (
          <AttachForm
            key={attaching.id}
            paper={attaching}
            busy={busy}
            onNew={(kind) => {
              setAttaching(null);
              onNewAgreement(attaching, kind);
            }}
            onExisting={(agreement, kind) =>
              run(async () => {
                await attachCoBrokeragePaper(
                  agreement,
                  kind,
                  attaching.documentId,
                );
                setAttaching(null);
                await onAttached();
              })
            }
          />
        ) : null}
      </SidePanel>
    </section>
  );
}

function AttachForm({
  paper,
  busy,
  onNew,
  onExisting,
}: {
  paper: LoosePaper;
  busy: boolean;
  onNew: (kind: CoBrokeragePaperKind) => void;
  onExisting: (
    agreement: CoBrokerageAgreement,
    kind: CoBrokeragePaperKind,
  ) => Promise<void>;
}) {
  const { t, language } = useLanguage();
  const [kind, setKind] = useState<CoBrokeragePaperKind | ''>('');
  const [target, setTarget] = useState('');
  const [agreements, setAgreements] = useState<CoBrokerageAgreement[] | null>(
    null,
  );
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    listCoBrokerage({ customerId: paper.customerId, pageSize: 200 })
      .then((page) => setAgreements(page.items))
      .catch((err: unknown) =>
        setFailed(actionErrorText(err, t, 'm13LoadError')),
      );
  }, [paper.customerId, t]);

  if (failed) return <ErrorState title={failed} />;
  if (agreements === null) {
    return <SkeletonList rows={3} label={t('commonLoading')} />;
  }
  // Only the agreements that still lack this paper: one that has it is a record, not a box to fill.
  const lacking =
    kind === ''
      ? []
      : agreements.filter(
          (a) => a.conditions[CONDITION_OF[kind]].paper === null,
        );

  return (
    <Form
      labels={{ kind: t('m11PaperKind'), agreement: t('m11PaperTarget') }}
      onValidSubmit={(e) => {
        e.preventDefault();
        if (kind === '') return;
        if (target === NEW_AGREEMENT) return onNew(kind);
        const chosen = lacking.find((a) => a.id === target);
        if (chosen) void onExisting(chosen, kind);
      }}
      style={cfStackStyle}
    >
      <p style={cfLineStyle}>
        <bdi>{paper.fileName}</bdi>
      </p>
      <p style={cfQuietStyle}>
        <CustomerLine number={paper.customerNumber} name={paper.customerName} />
      </p>
      <ChoiceField
        label={t('m11PaperKind')}
        name="kind"
        required
        value={kind}
        onChange={(v) => {
          setKind(v as CoBrokeragePaperKind);
          setTarget('');
        }}
        options={KINDS.map((k) => ({ value: k, label: t(KIND_WORD[k]) }))}
        emptyLabel={t('m11Choose')}
        testId="attach-paper-kind"
      />
      <ChoiceField
        label={t('m11PaperTarget')}
        name="agreement"
        required
        value={target}
        onChange={setTarget}
        options={[
          ...lacking.map((a) => ({
            value: a.id,
            label: `${a.subject} — ${insurerName(a.insurer, language)}`,
          })),
          { value: NEW_AGREEMENT, label: t('m11PaperNewAgreement') },
        ]}
        emptyLabel={t('m11Choose')}
        testId="attach-paper-target"
      />
      <PanelSubmit
        label={t(
          target === NEW_AGREEMENT ? 'm11PaperContinue' : 'm11AttachPaper',
        )}
        busy={busy}
        testId="attach-paper-submit"
      />
    </Form>
  );
}
