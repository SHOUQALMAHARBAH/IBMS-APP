'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import {
  closeDifference,
  listDifferences,
  type MoneyDifference,
} from '../../lib/finance/money-api';
import { differenceKindText, voucherText } from '../../lib/finance/money-words';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfCardStyle,
  cfFormStyle,
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { NoteField, PanelSubmit } from '../employee/staff-form';
import { useInsurerWord, useMoneyAct } from '../finance/money-act';
import {
  MoneyFacts,
  MoneyList,
  MONEY_PAGE_SIZE,
  StateButtons,
  useMoneyData,
} from '../finance/money-list';
import {
  moneyFigureStyle,
  moneyHeadStyle,
  moneyNameStyle,
} from '../finance/money.styles';
import { Badge, Button, Form, SidePanel } from '../ui';
import { Ltr } from '../ui/Ltr';

/**
 * MODULE 8 item 13 — every difference in money, marked «يتطلب مراجعة» until a person closes it with a
 * reason. ⛔ Nothing here is ever closed by itself, and a closed one stays listed with who and why.
 */
export function DifferencesTab({
  canClose,
  canReadStatements,
}: {
  canClose: boolean;
  canReadStatements: boolean;
}) {
  const { t, language } = useLanguage();
  const insurerWord = useInsurerWord();
  const [state, setState] = useState<'open' | 'closed'>('open');
  const [page, setPage] = useState(0);
  const [closing, setClosing] = useState<MoneyDifference | null>(null);
  const [reason, setReason] = useState('');
  const act = useMoneyAct('m8DiffFailed');
  const fetcher = useCallback(
    () => listDifferences({ state, page, pageSize: MONEY_PAGE_SIZE }),
    [state, page],
  );
  const { data, failed, busy, reload } = useMoneyData(
    fetcher,
    'm8DiffLoadError',
  );
  const money = (amount: string) => formatMoney(amount, language);

  return (
    <div style={cfStackStyle}>
      <StateButtons
        label={t('m8DiffShow')}
        value={state}
        onChange={(next) => {
          setPage(0);
          setState(next);
        }}
        options={[
          { value: 'open', label: t('m8DiffOpen'), count: data?.openTotal },
          { value: 'closed', label: t('m8DiffClosed') },
        ]}
        testId="differences-state"
      />
      <MoneyList
        page={data}
        failed={failed}
        busy={busy}
        onRetry={() => void reload()}
        onPage={setPage}
        empty={
          state === 'open'
            ? { title: t('m8DiffNone'), next: t('m8DiffNoneNext') }
            : { title: t('m8DiffNoneClosed') }
        }
        testId="money-differences"
      >
        {(items) =>
          items.map((d) => (
            <article key={d.id} style={cfCardStyle} data-difference={d.id}>
              <div style={moneyHeadStyle}>
                <h2 style={moneyNameStyle}>{differenceKindText(t, d.kind)}</h2>
                <Badge tone={d.closedAt === null ? 'warning' : 'neutral'}>
                  {t(
                    d.closedAt === null
                      ? 'm8DiffNeedsReview'
                      : 'm8DiffIsClosed',
                  )}
                </Badge>
              </div>
              <p style={cfLineStyle}>
                {t('m8DiffFigure')}{' '}
                <strong style={moneyFigureStyle}>{money(d.difference)}</strong>
              </p>
              <MoneyFacts
                facts={[
                  { term: t('m8DiffTheirs'), value: money(d.theirAmount) },
                  { term: t('m8DiffOurs'), value: money(d.ourAmount) },
                  d.insurerName === null
                    ? null
                    : {
                        term: t('m8ColInsurer'),
                        value: <bdi>{insurerWord(d)}</bdi>,
                      },
                  d.customerName === null
                    ? null
                    : {
                        term: t('m8TrColCustomer'),
                        value: <bdi>{d.customerName}</bdi>,
                      },
                  d.voucherNumber === null
                    ? null
                    : {
                        term: t('m8ColPaper'),
                        value: voucherText(t, {
                          book: d.voucherBook,
                          series: d.voucherSeries,
                          number: d.voucherNumber,
                        }),
                      },
                  d.bookedOn === null
                    ? null
                    : {
                        term: t('m8DiffBankDay'),
                        value: formatDate(d.bookedOn, language),
                      },
                  d.bankReference === null
                    ? null
                    : {
                        term: t('m8MeansReference'),
                        value: <Ltr>{d.bankReference}</Ltr>,
                      },
                ]}
              />
              {d.bankDescription ? (
                <p style={cfQuietStyle}>
                  <bdi>{d.bankDescription}</bdi>
                </p>
              ) : null}
              {d.theirWords ? (
                <p style={cfLineStyle} data-their-words="">
                  {t('m17DiffTheirWords', { الكلام: d.theirWords })}
                </p>
              ) : null}
              {d.insurerConfirmedLater ? (
                <p style={cfQuietStyle} data-confirmed-later="">
                  {t('m17DiffConfirmedLater')}
                </p>
              ) : null}
              {d.closedAt !== null ? (
                <p style={cfQuietStyle} data-difference-reason="">
                  {t('m8DiffClosedBy', {
                    الموظف: d.closedByName ?? t('m7InvUnknownPerson'),
                    التاريخ: formatDate(d.closedAt, language),
                  })}{' '}
                  <bdi>{d.closeReason}</bdi>
                </p>
              ) : null}
              <div style={cfRowStyle}>
                {canClose && d.closedAt === null ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      act.setError(null);
                      setReason('');
                      setClosing(d);
                    }}
                    data-close-difference={d.id}
                  >
                    {t('m8DiffClose')}
                  </Button>
                ) : null}
                {d.statementId !== null && canReadStatements ? (
                  <Link href={`/trust-account/statements/${d.statementId}`}>
                    {t('m8DiffOpenStatement')}
                  </Link>
                ) : null}
              </div>
            </article>
          ))
        }
      </MoneyList>
      <SidePanel
        open={closing !== null}
        heading={t('m8DiffClose')}
        closeLabel={t('commonClose')}
        onClose={() => setClosing(null)}
        error={act.error}
        testId="difference-close-panel"
      >
        {closing === null ? null : (
          <Form
            labels={{ reason: t('m8Reason') }}
            style={cfFormStyle}
            onValidSubmit={() =>
              void act.run(async () => {
                await closeDifference(closing.id, reason.trim());
                setClosing(null);
                act.say(t('m8DiffDone'));
                await reload();
              })
            }
          >
            <p style={cfQuietStyle}>
              {t('m8DiffCloseIntro', { المبلغ: money(closing.difference) })}
            </p>
            <NoteField
              label={t('m8Reason')}
              hint={t('m8DiffReasonHint')}
              name="reason"
              required
              minLength={10}
              value={reason}
              onChange={setReason}
              testId="difference-reason"
            />
            <PanelSubmit
              label={t('m8DiffClose')}
              busy={act.busy}
              testId="difference-close-submit"
            />
          </Form>
        )}
      </SidePanel>
      {act.toast}
    </div>
  );
}
