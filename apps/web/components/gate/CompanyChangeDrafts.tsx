'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  companyChangeDrafts,
  companyConfirmDraft,
  companyReturnDraft,
  companySawReturn,
  type ChangeDraft,
} from '../../lib/gate/gate-policy-company-api';
import { actionErrorText } from '../../lib/i18n/action-error';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatDateTime, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { NoteField } from '../employee/staff-form';
import { Badge, Button, ErrorState, Form, SidePanel } from '../ui';
import { Ltr } from '../ui/Ltr';
import { CompanyFacts } from './CompanyFacts';
import {
  cgHeadingStyle,
  cgPanelFormStyle,
  cgPlainTextStyle,
  cgQuietStyle,
  cgRowStyle,
  ciCardStyle,
  ciStackStyle,
} from './company-gate.styles';
import { changeWord, fils } from './company-words';
import { GATE_REASON_MIN_LENGTH } from './use-gate-act';
import { useCompanyAct } from './use-company-act';

/**
 * MODULE 17 (owner decision 247/5) — what one person wrote and another confirms, where the company chose
 * two. Where nothing waits, nothing is drawn: a company of one person never meets it.
 *
 * `version` changes when something was written beside this list, so it is read again.
 */
export function CompanyChangeDrafts({
  version,
  onSent,
}: {
  version: number;
  onSent: () => Promise<void>;
}) {
  const { t, language } = useLanguage();
  const act = useCompanyAct<unknown>(() => undefined);
  const [drafts, setDrafts] = useState<ChangeDraft[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [returning, setReturning] = useState<ChangeDraft | null>(null);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    try {
      const rows = await companyChangeDrafts();
      setDrafts(Array.isArray(rows) ? rows : []);
      setFailed(null);
    } catch (err) {
      setFailed(actionErrorText(err, t, 'm17SpLoadError'));
    }
  }, [t]);
  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load, version]);

  async function press(work: () => Promise<unknown>, done: string | null) {
    setSaid(null);
    const ok = await act.run('m17SpError', async () => {
      await work();
      await Promise.all([load(), onSent()]);
    });
    if (!ok) return;
    setReturning(null);
    setSaid(done);
  }

  if (failed) {
    return (
      <ErrorState
        title={failed}
        action={
          <Button size="sm" onClick={() => void load()}>
            {t('m12cRetry')}
          </Button>
        }
      />
    );
  }
  if (drafts.length === 0)
    return said ? (
      <p role="status" style={cgPlainTextStyle}>
        {said}
      </p>
    ) : null;

  const wordOf = (draft: ChangeDraft) =>
    draft.change
      ? changeWord(draft.change, t)
      : changeWord(
          {
            isCancellation: draft.form.changeType === 'cancellation',
            changeType: draft.form.changeType ?? '',
          },
          t,
        );
  const total = ({ form }: ChangeDraft) =>
    formatMoney(
      (
        (fils(form.premium) + fils(form.taxes) + fils(form.fees)) /
        1000
      ).toFixed(3),
      language,
    );
  const back = (draft: ChangeDraft) =>
    (draft.change?.direction ?? draft.form.direction ?? 'NEGATIVE') ===
    'NEGATIVE';
  const from = (draft: ChangeDraft) =>
    draft.change?.effectiveFrom ?? draft.form.effectiveFrom ?? null;

  return (
    <section style={ciStackStyle} data-testid="company-change-drafts">
      <h2 style={cgHeadingStyle}>{t('m17SpHeading')}</h2>
      <p style={cgQuietStyle}>{t('m17SpIntro')}</p>
      {said ? <p role="status">{said}</p> : null}
      {returning === null && act.error ? <p role="alert">{act.error}</p> : null}
      {drafts.map((draft) => (
        <article
          key={draft.id}
          style={ciCardStyle}
          data-change-draft={draft.id}
          data-state={draft.state}
        >
          <div style={cgRowStyle}>
            <h3 style={cgHeadingStyle}>{wordOf(draft)}</h3>
            <Badge>
              {t(draft.gateChangeId === null ? 'm17SpBegins' : 'm17SpAnswers')}
            </Badge>
          </div>
          {draft.policy ? (
            <p style={cgPlainTextStyle}>
              <bdi>
                {t('m19CiChangePolicy', {
                  الرقم: ltrIsolate(draft.policy.policyNumber),
                  العميل: draft.policy.gateRequest.customerName,
                  المكتب:
                    (language === 'AR'
                      ? draft.policy.gateRequest.officeNameAr ||
                        draft.policy.gateRequest.officeNameEn
                      : draft.policy.gateRequest.officeNameEn ||
                        draft.policy.gateRequest.officeNameAr) ??
                    t('commonEmptyField'),
                })}
              </bdi>
            </p>
          ) : null}
          <CompanyFacts
            rows={[
              {
                term: t('m19CiAmount'),
                value: t(back(draft) ? 'm19CiBackLine' : 'm19CiAddedLine', {
                  المبلغ: total(draft),
                }),
              },
              ...(from(draft)
                ? [
                    {
                      term: t('m19CiChangeFrom'),
                      value: formatDate(from(draft)!, language),
                    },
                  ]
                : []),
              ...(draft.form.endorsementNumber
                ? [
                    {
                      term: t('m19CiEndorsementNumber'),
                      value: <Ltr>{draft.form.endorsementNumber}</Ltr>,
                    },
                  ]
                : []),
              ...(draft.form.issuedOn
                ? [
                    {
                      term: t('m19CiIssuedOn'),
                      value: formatDate(draft.form.issuedOn, language),
                    },
                  ]
                : []),
            ]}
          />
          {draft.form.reason ? (
            <p style={cgPlainTextStyle}>
              <bdi>{draft.form.reason}</bdi>
            </p>
          ) : null}
          <p style={cgQuietStyle}>
            {draft.mine && draft.state === 'WAITING'
              ? t('m17SpMine')
              : t('m17SpWroteBy', {
                  الموظف: draft.preparedByName,
                  الوقت: formatDateTime(draft.preparedAt, language),
                })}
            {draft.hasPaper ? ` · ${t('m17SpHasPaper')}` : ''}
          </p>
          {draft.state === 'RETURNED' ? (
            <>
              <p style={cgPlainTextStyle}>
                <bdi>
                  {t('m17SpReturned', {
                    الموظف: draft.decidedByName ?? t('commonEmptyField'),
                    السبب: draft.returnReason ?? '',
                  })}
                </bdi>
              </p>
              <div>
                <Button
                  disabled={act.busy}
                  onClick={() =>
                    void press(() => companySawReturn(draft.id), null)
                  }
                  data-testid={`change-draft-seen-${draft.id}`}
                >
                  {t('m17SpSeen')}
                </Button>
              </div>
            </>
          ) : (
            <div style={cgRowStyle}>
              {draft.mine ? null : (
                <Button
                  variant="primary"
                  disabled={act.busy}
                  onClick={() =>
                    void press(
                      () => companyConfirmDraft(draft.id),
                      t('m17SpConfirmed'),
                    )
                  }
                  data-testid={`change-draft-confirm-${draft.id}`}
                >
                  {t('m17SpConfirm')}
                </Button>
              )}
              <Button
                disabled={act.busy}
                onClick={() => {
                  act.clearError();
                  setReason('');
                  setReturning(draft);
                }}
                data-testid={`change-draft-return-${draft.id}`}
              >
                {t(draft.mine ? 'm17SpTakeBack' : 'm17SpReturn')}
              </Button>
            </div>
          )}
        </article>
      ))}
      <SidePanel
        open={returning !== null}
        heading={t(returning?.mine ? 'm17SpTakeBack' : 'm17SpReturn')}
        closeLabel={t('commonClose')}
        onClose={() => setReturning(null)}
        error={act.error}
        testId="change-draft-panel"
      >
        {returning === null ? null : (
          <Form
            labels={{ returnReason: t('m17SpReturnReason') }}
            onValidSubmit={() =>
              void press(
                () => companyReturnDraft(returning.id, reason.trim()),
                t('m17SpGaveBack'),
              )
            }
            style={cgPanelFormStyle}
            data-testid="change-draft-return-form"
          >
            <NoteField
              label={t('m17SpReturnReason')}
              name="returnReason"
              required
              minLength={GATE_REASON_MIN_LENGTH}
              value={reason}
              onChange={setReason}
              testId="change-draft-return-reason"
            />
            <div data-act-submit="">
              <Button type="submit" variant="primary" disabled={act.busy}>
                {t(returning.mine ? 'm17SpTakeBack' : 'm17SpReturn')}
              </Button>
            </div>
          </Form>
        )}
      </SidePanel>
    </section>
  );
}
