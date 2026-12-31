'use client';

import type { ReactNode } from 'react';
import { CANCELLATION_BASIS_OPTIONS } from '../../lib/endorsement/endorsement-api';
import {
  formatCoverTerm,
  formatDate,
  formatDateTime,
  formatMoney,
} from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import type {
  CompanyNotice,
  GateChange,
} from '../../lib/gate/gate-policy-company-api';
import { Badge } from '../ui';
import { Ltr } from '../ui/Ltr';
import { CompanyFacts } from './CompanyFacts';
import {
  cgHeadingStyle,
  cgListStyle,
  cgPlainTextStyle,
  cgQuietStyle,
  cgRowStyle,
  ciCardStyle,
  ciStackStyle,
} from './company-gate.styles';
import { changeWord, coverFigures } from './company-words';

/** The cover a change speaks of, in names and figures and never a code. */
export function CoverInWords({
  cover,
  heading,
  children,
}: {
  cover: GateChange['requestedCoverage'];
  heading: string;
  children?: ReactNode;
}) {
  const { t, language } = useLanguage();
  const figures = [
    ...coverFigures(cover?.sumsInsured),
    ...coverFigures(cover?.limits),
  ];
  const lists = [
    { term: t('m19CoPrPerils'), items: cover?.namedPerils ?? [] },
    { term: t('m19CoPrExtensions'), items: cover?.extensions ?? [] },
  ].filter((list) => list.items.length > 0);
  if (figures.length + lists.length === 0 && !children) return null;
  return (
    <div style={ciStackStyle} data-change-asked="">
      <strong>{heading}</strong>
      {figures.length > 0 ? (
        <CompanyFacts
          rows={figures.map((f) => ({
            term: f.code,
            value: <bdi>{formatCoverTerm(f.amount, language)}</bdi>,
          }))}
        />
      ) : null}
      {lists.map((list) => (
        <div key={list.term}>
          <span style={cgQuietStyle}>{list.term}</span>
          <ul style={cgListStyle}>
            {list.items.map((item) => (
              <li key={item}>
                <bdi>{item}</bdi>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {children}
    </div>
  );
}

const TONE = {
  SENT: 'warning',
  RECORDED: 'success',
  DECLINED: 'neutral',
} as const;

/** What a notice moves, in one line: the amount and which way it goes. */
export function NoticeMoney({
  notice,
  words,
}: {
  notice: Pick<CompanyNotice, 'direction' | 'total'>;
  words: { adds: TranslationKey; back: TranslationKey };
}) {
  const { t, language } = useLanguage();
  return (
    <p style={cgPlainTextStyle} data-notice-money="">
      <strong>
        {notice.direction === 'ZERO'
          ? t('m17OnNoMoney')
          : t(notice.direction === 'NEGATIVE' ? words.back : words.adds, {
              المبلغ: formatMoney(notice.total, language),
            })}
      </strong>
    </p>
  );
}

/** MODULE 17 — one notice a company sent, as each side reads it. The words of its money and its state differ. */
export function NoticeCard({
  notice,
  words,
  about,
  papers,
  children,
}: {
  notice: CompanyNotice;
  words: {
    state: Record<CompanyNotice['state'], TranslationKey>;
    adds: TranslationKey;
    back: TranslationKey;
    reason: TranslationKey;
    sentAt: TranslationKey;
  };
  /** Which policy it is about, where the list holds more than one. */
  about?: ReactNode;
  papers: ReactNode;
  children?: ReactNode;
}) {
  const { t, language } = useLanguage();
  const basis = CANCELLATION_BASIS_OPTIONS.find(
    (option) => option.value === notice.basis,
  );
  const who = (name: string | null, at: string) =>
    t('m17CnSentBy', {
      الموظف: name ?? t('commonEmptyField'),
      الوقت: formatDateTime(at, language),
    });
  return (
    <article
      style={ciCardStyle}
      data-company-notice={notice.id}
      data-state={notice.state}
    >
      <div style={cgRowStyle}>
        <h3 style={cgHeadingStyle}>{changeWord(notice, t)}</h3>
        <Badge tone={TONE[notice.state]}>{t(words.state[notice.state])}</Badge>
      </div>
      {about}
      <NoticeMoney notice={notice} words={words} />
      <CompanyFacts
        rows={[
          {
            term: t('m19CiChangeFrom'),
            value: formatDate(notice.effectiveFrom, language),
          },
          {
            term: t(words.sentAt),
            value: who(notice.sentByName, notice.sentAt),
          },
          ...(notice.direction === 'ZERO'
            ? []
            : [
                {
                  term: t('m19CoPrPremium'),
                  value: formatMoney(notice.premium, language),
                },
                {
                  term: t('m19CoPrTaxes'),
                  value: formatMoney(notice.taxes, language),
                },
                {
                  term: t('m19CoPrFees'),
                  value: formatMoney(notice.fees, language),
                },
              ]),
          ...(basis
            ? [
                {
                  term: t('endorsementCancellationBasisLabel'),
                  value: t(basis.labelKey),
                },
              ]
            : []),
          ...(notice.endorsementNumber
            ? [
                {
                  term: t('m19CiEndorsementNumber'),
                  value: <Ltr>{notice.endorsementNumber}</Ltr>,
                },
              ]
            : []),
          ...(notice.answeredAt
            ? [
                {
                  term: t(words.state[notice.state]),
                  value: who(notice.answeredByName, notice.answeredAt),
                },
              ]
            : []),
        ]}
      />
      <p style={cgPlainTextStyle}>
        <bdi>{t(words.reason, { السبب: notice.reason })}</bdi>
      </p>
      <CoverInWords cover={notice.newCoverage} heading={t('m17CnNewCover')} />
      {notice.declineReason ? (
        <p style={cgPlainTextStyle} data-notice-declined="">
          <bdi>{t('m17CnDeclinedWhy', { السبب: notice.declineReason })}</bdi>
        </p>
      ) : null}
      {papers}
      {children}
    </article>
  );
}
