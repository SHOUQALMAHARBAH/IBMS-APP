'use client';

import { useCallback, useState } from 'react';
import {
  downloadStatement,
  getStatement,
  matchStatement,
  matchStatementLine,
  type StatementDetail,
  type StatementLine,
  type Voucher,
} from '../../lib/finance/money-api';
import {
  accountText,
  differenceKindText,
  voucherText,
} from '../../lib/finance/money-words';
import { fromFils, toFils } from '../../lib/finance/instalments';
import { formatDate, formatMoney, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListRowStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { CheckRow, NoteField, PanelSubmit } from '../employee/staff-form';
import { useInsurerWord, useMoneyAct } from '../finance/money-act';
import { MoneyLoadFailed, useMoneyData } from '../finance/money-list';
import {
  moneyFigureStyle,
  moneyHeadStyle,
  moneyNameStyle,
} from '../finance/money.styles';
import { StoredFileButton } from '../module12/Module12bShared';
import {
  Badge,
  Button,
  EmptyState,
  Form,
  SidePanel,
  SkeletonList,
} from '../ui';
import { RecordPage } from '../templates/RecordPage';
import { Ltr } from '../ui/Ltr';

type Show = 'waiting' | 'matched' | 'unseen';

/**
 * MODULE 8 item 14 — one bank statement beside the office's papers, gross to gross and to the fils. What
 * the reference explains is matched by itself. What nothing explains waits for a person, and a line the
 * bank shows differently is a difference: it is matched only with a written reason.
 */
export function StatementRecord({
  id,
  canManage,
}: {
  id: string;
  canManage: boolean;
}) {
  const { t, language } = useLanguage();
  const fetcher = useCallback(() => getStatement(id), [id]);
  const { data, failed, reload } = useMoneyData(fetcher, 'm8StOneLoadError');
  const act = useMoneyAct('m8StMatchFailed');
  const [show, setShow] = useState<Show>('waiting');
  const [matching, setMatching] = useState<StatementLine | null>(null);

  if (failed) {
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  }
  if (data === null) {
    return <SkeletonList rows={6} label={t('commonLoading')} />;
  }
  const waiting = data.lines.filter((l) => l.papers.length === 0);
  const matched = data.lines.filter((l) => l.papers.length > 0);
  const count = (n: number) => formatNumber(n, language);
  const money = (amount: string) => formatMoney(amount, language);
  const period = t('m8StFromTo', {
    من: formatDate(data.periodFrom, language),
    إلى: formatDate(data.periodTo, language),
  });

  return (
    <div style={cfStackStyle} data-testid="statement-record">
      <RecordPage
        monogram={t('m8StBack').slice(0, 2)}
        name={t('m8StOneTitle', { المدة: period })}
        status={
          waiting.length > 0
            ? { label: t('m8StTileWaiting'), tone: 'warning' }
            : { label: t('m8StAllMatched'), tone: 'success' }
        }
        facts={[
          { label: null, value: accountText(data) },
          { label: t('m8StOpening'), value: money(data.openingBalance) },
          { label: t('m8StClosing'), value: money(data.closingBalance) },
          {
            label: t('m8StUploaded'),
            value: `${formatDate(data.uploadedAt, language)}${
              data.uploadedByName ? ` · ${data.uploadedByName}` : ''
            }`,
          },
        ]}
        primaryAction={null}
        moreActions={
          <div style={cfRowStyle}>
            <StoredFileButton
              label={t('m8StOpenFile')}
              fileName={data.fileName.replace(/\.[a-z0-9]+$/i, '')}
              fetchFile={() => downloadStatement(id)}
              testId="statement-open-file"
            />
            {canManage && waiting.length > 0 ? (
              <Button
                variant="secondary"
                size="sm"
                loading={act.busy && matching === null}
                onClick={() =>
                  void act.run(async () => {
                    const after = await matchStatement(id);
                    const found =
                      after.lines.filter((l) => l.papers.length > 0).length -
                      matched.length;
                    act.say(
                      found > 0
                        ? t('m8StMatchedNow', { العدد: count(found) })
                        : t('m8StMatchedNone'),
                    );
                    await reload();
                  })
                }
                data-testid="statement-match-again"
              >
                {t('m8StMatchAgain')}
              </Button>
            ) : null}
          </div>
        }
        journey={[]}
        journeyLabels={null}
        alerts={
          act.error && matching === null ? (
            <p role="alert" style={cfLineStyle}>
              {act.error}
            </p>
          ) : null
        }
        tabs={[
          {
            key: 'waiting',
            label: t('m8StTileWaiting'),
            count: waiting.length,
          },
          {
            key: 'matched',
            label: t('m8StTileMatched'),
            count: matched.length,
          },
          {
            key: 'unseen',
            label: t('m8StTileUnseen'),
            count: data.notSeenByTheBank.length,
          },
        ]}
        activeTab={show}
        onSelectTab={(key) => setShow(key as Show)}
        tabStripLabel={t('m8StTabs')}
      >
        {show === 'unseen' ? (
          <PaperList
            papers={data.notSeenByTheBank}
            empty={t('m8StUnseenNone')}
            heading={t('m8StTileUnseen')}
          />
        ) : (
          <Lines
            key={show}
            lines={show === 'waiting' ? waiting : matched}
            canManage={canManage}
            empty={t(
              show === 'waiting' ? 'm8StWaitingNone' : 'm8StMatchedEmpty',
            )}
            onMatch={(line) => {
              act.setError(null);
              setMatching(line);
            }}
          />
        )}
      </RecordPage>

      <SidePanel
        open={matching !== null}
        heading={t('m8StMatchLine')}
        closeLabel={t('commonClose')}
        onClose={() => setMatching(null)}
        error={act.error}
        testId="statement-match-panel"
      >
        {matching === null ? null : (
          <MatchForm
            line={matching}
            busy={act.busy}
            onSend={(input) =>
              void act.run(async () => {
                await matchStatementLine(matching.id, input);
                setMatching(null);
                act.say(t('m8StLineDone'));
                await reload();
              })
            }
          />
        )}
      </SidePanel>
      {act.toast}
    </div>
  );
}

function Lines({
  lines,
  canManage,
  empty,
  onMatch,
}: {
  lines: StatementDetail['lines'];
  canManage: boolean;
  empty: string;
  onMatch: (line: StatementLine) => void;
}) {
  const { t, language } = useLanguage();
  if (lines.length === 0) return <EmptyState title={empty} />;
  return (
    <>
      {lines.map((line) => (
        <article
          key={line.id}
          style={cfCardStyle}
          data-statement-line={line.lineNumber}
        >
          <div style={moneyHeadStyle}>
            <h2 style={moneyNameStyle}>
              {t(line.amount.startsWith('-') ? 'm8StLineOut' : 'm8StLineIn', {
                التاريخ: formatDate(line.bookedOn, language),
              })}
            </h2>
            <strong style={moneyFigureStyle}>
              {formatMoney(line.amount.replace('-', ''), language)}
            </strong>
          </div>
          <p style={cfQuietStyle}>
            {t('m8StLineNumber', { الرقم: String(line.lineNumber) })}
            {line.reference ? (
              <>
                {' · '}
                <Ltr>{line.reference}</Ltr>
              </>
            ) : null}
            {line.description ? (
              <>
                {' · '}
                <bdi>{line.description}</bdi>
              </>
            ) : null}
          </p>
          {line.difference ? (
            <p style={cfLineStyle}>
              <Badge
                tone={line.difference.closedAt === null ? 'warning' : 'neutral'}
              >
                {t(
                  line.difference.closedAt === null
                    ? 'm8DiffNeedsReview'
                    : 'm8DiffIsClosed',
                )}
              </Badge>{' '}
              {differenceKindText(t, line.difference.kind)}
              {line.difference.closeReason ? (
                <>
                  {' — '}
                  <bdi>{line.difference.closeReason}</bdi>
                </>
              ) : null}
            </p>
          ) : null}
          {line.papers.length > 0 ? (
            <ul style={cfListStyle}>
              {line.papers.map((p) => (
                <PaperRow key={p.id} paper={p} />
              ))}
            </ul>
          ) : canManage ? (
            line.candidates.length > 0 ? (
              <div style={cfRowStyle}>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onMatch(line)}
                  data-match-line={line.lineNumber}
                >
                  {t('m8StMatchLine')}
                </Button>
              </div>
            ) : (
              <p style={cfQuietStyle}>{t('m8StNoCandidate')}</p>
            )
          ) : null}
        </article>
      ))}
    </>
  );
}

function PaperRow({ paper }: { paper: Voucher }) {
  const { t, language } = useLanguage();
  const insurerWord = useInsurerWord();
  return (
    <li style={cfListRowStyle} data-paper={paper.number}>
      <span>
        {voucherText(t, paper)}
        {' · '}
        {formatDate(paper.occurredOn, language)}
        {paper.customerName || paper.partnerName || paper.insurerName ? (
          <>
            {' · '}
            <bdi>
              {paper.customerName ?? paper.partnerName ?? insurerWord(paper)}
            </bdi>
          </>
        ) : null}
      </span>
      <strong>{formatMoney(paper.totalAmount, language)}</strong>
    </li>
  );
}

function PaperList({
  papers,
  empty,
  heading,
}: {
  papers: readonly Voucher[];
  empty: string;
  heading: string;
}) {
  const { t } = useLanguage();
  if (papers.length === 0) return <EmptyState title={empty} />;
  return (
    <section style={cfCardStyle} data-testid="papers-not-seen">
      <h2 style={cfHeadingStyle}>{heading}</h2>
      <p style={cfQuietStyle}>{t('m8StUnseenIntro')}</p>
      <ul style={cfListStyle}>
        {papers.map((p) => (
          <PaperRow key={p.id} paper={p} />
        ))}
      </ul>
    </section>
  );
}

const signed = (p: Voucher): number =>
  (toFils(p.totalAmount) ?? 0) * (p.book === 'RECEIPT' ? 1 : -1);

/** The papers that make up one line. They must come to it exactly; another amount stays a difference. */
function MatchForm({
  line,
  busy,
  onSend,
}: {
  line: StatementLine;
  busy: boolean;
  onSend: (input: { voucherIds: string[]; reason?: string }) => void;
}) {
  const { t, language } = useLanguage();
  const insurerWord = useInsurerWord();
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const [reason, setReason] = useState('');
  const picked = line.candidates.filter((c) => chosen.includes(c.id));
  const sum = picked.reduce((total, p) => total + signed(p), 0);
  const needsReason =
    line.difference !== null && line.difference.closedAt === null;
  const abs = (fils: number) => fromFils(Math.abs(fils));
  return (
    <Form
      labels={{ reason: t('m8Reason') }}
      style={cfFormStyle}
      onValidSubmit={() =>
        onSend({
          voucherIds: picked.map((p) => p.id),
          ...(needsReason ? { reason: reason.trim() } : {}),
        })
      }
    >
      <p style={cfLineStyle}>
        {t('m8StMatchIntro', {
          المبلغ: formatMoney(line.amount.replace('-', ''), language),
          التاريخ: formatDate(line.bookedOn, language),
        })}
      </p>
      {line.candidates.map((c) => (
        <CheckRow
          key={c.id}
          name="voucherIds"
          checked={chosen.includes(c.id)}
          onChange={(on) =>
            setChosen((now) =>
              on ? [...now, c.id] : now.filter((x) => x !== c.id),
            )
          }
          testId={`candidate-${c.id}`}
        >
          {voucherText(t, c)}
          {c.isReturn ? ` · ${t('m9mBankBack')}` : ''}
          {' · '}
          {formatMoney(c.totalAmount, language)}
          {' · '}
          {formatDate(c.occurredOn, language)}
          {c.customerName || c.partnerName || c.insurerName ? (
            <>
              {' · '}
              <bdi>{c.customerName ?? c.partnerName ?? insurerWord(c)}</bdi>
            </>
          ) : null}
        </CheckRow>
      ))}
      <p style={cfQuietStyle} role="status" data-match-sum={abs(sum)}>
        {t('m8StMatchSum', { المبلغ: formatMoney(abs(sum), language) })}
      </p>
      {needsReason ? (
        <NoteField
          label={t('m8Reason')}
          hint={t('m8StMatchReasonHint')}
          name="reason"
          required
          minLength={10}
          value={reason}
          onChange={setReason}
          testId="match-reason"
        />
      ) : null}
      {picked.length > 0 && sum === toFils(line.amount) ? (
        <PanelSubmit
          label={t('m8StMatchSubmit')}
          busy={busy}
          testId="match-submit"
        />
      ) : (
        <p style={cfQuietStyle}>{t('m8StMatchNotEqual')}</p>
      )}
    </Form>
  );
}
