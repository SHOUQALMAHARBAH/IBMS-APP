'use client';

import type { ReactNode } from 'react';
import type {
  ArrivedPolicy,
  CoverageLists,
} from '../../lib/gate/gate-policy-office-api';
import { formatDate, formatDateTime, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  m6HeadingStyle,
  m6LetterStyle,
  m6ListStyle,
} from '../module6/module6.styles';
import {
  contentWord,
  LOSS_PERIOD,
  PARTY_ROLE_LABEL,
} from '../policy/ContractFields';
import {
  contractBlockStyle,
  contractQuietStyle,
  contractStackStyle,
} from '../policy/contract.styles';
import { Ltr } from '../ui';
import { CompanyFacts } from './CompanyFacts';
import { CoverFacts } from './CoverFacts';
import { GatePapers } from './GatePapers';

/**
 * WHAT THE COMPANY STATED, AS IT STATED IT (module 19 part 2, items 4 and 5). The office reads it and
 * writes nothing on it. The money comes first: the three figures of owner decision 241/1, all of them due
 * to the company, then the cover, the persons, the parts it is paid in, and its file.
 */
export function OfficeStatedPolicy({
  policy,
  coverage,
}: {
  policy: ArrivedPolicy;
  coverage: CoverageLists;
}) {
  const { t, tPlural, language } = useLanguage();
  const money = (value: string) =>
    formatMoney(value, language, policy.currency);
  const day = (value: string) => formatDate(value, language);
  const { content } = policy;

  const block = (title: string, children: ReactNode) => (
    <section style={contractBlockStyle}>
      <h4 style={m6HeadingStyle}>{title}</h4>
      {children}
    </section>
  );
  const facts = (rows: { term: string; value: ReactNode | null }[]) => {
    const filled = rows.flatMap((row) =>
      row.value === null || row.value === ''
        ? []
        : [{ term: row.term, value: row.value }],
    );
    // A heading over nothing reads as a fault of the screen; it is the company that wrote nothing.
    return filled.length === 0 ? (
      <p style={contractQuietStyle}>{t('m19OiNothingStated')}</p>
    ) : (
      <CompanyFacts rows={filled} />
    );
  };
  return (
    <div style={contractStackStyle} data-stated-policy={policy.id}>
      {block(
        t('m19OiDueToCompany'),
        <div data-testid="due-to-company">
          {facts([
            {
              term: t('m19CoPrPremium'),
              value: money(policy.dueToCompany.premium),
            },
            { term: t('m19CoPrTaxes'), value: money(policy.dueToCompany.tax) },
            { term: t('m19CoPrFees'), value: money(policy.dueToCompany.fees) },
            {
              term: t('m19CoPrTotal'),
              value: <strong>{money(policy.dueToCompany.total)}</strong>,
            },
          ])}
        </div>,
      )}
      {block(
        t('m19OiThePolicy'),
        facts([
          {
            term: t('policyPolicyNumberLabel'),
            value: <Ltr>{policy.policyNumber}</Ltr>,
          },
          { term: t('m19OiIssuedOn'), value: day(policy.issuedOn) },
          {
            term: t('m19OiPeriod'),
            value: t('m7PartyUntil', {
              من: day(policy.inceptionDate),
              إلى: day(policy.expiryDate),
            }),
          },
          {
            term: t('m19OiArrivedAt'),
            value: policy.deliveredAt
              ? formatDateTime(policy.deliveredAt, language)
              : null,
          },
        ]),
      )}
      {block(
        t('m19OiCover'),
        <CoverFacts
          cover={policy}
          lists={coverage}
          currency={policy.currency}
        />,
      )}
      {policy.parties.length > 0
        ? block(
            t('m19OiPersons'),
            <ul style={m6ListStyle}>
              {policy.parties.map((person, i) => (
                <li key={`${person.role}-${String(i)}`}>
                  {t(PARTY_ROLE_LABEL[person.role])}
                  {': '}
                  <bdi>{person.fullName}</bdi>
                  {person.sharePercent ? (
                    <>
                      {' '}
                      <Ltr>{`${person.sharePercent}%`}</Ltr>
                    </>
                  ) : null}
                  {person.address ? (
                    <div style={contractQuietStyle}>
                      <bdi>{person.address}</bdi>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>,
          )
        : null}
      {block(
        t('m19OiContent'),
        facts([
          {
            term: contentWord('INSURER_ADDRESS', t),
            value: content.insurerAddress,
          },
          {
            term: contentWord('SUBJECT_MATTER', t),
            value: content.subjectMatter,
          },
          {
            term: contentWord('NATURE_OF_RISKS', t),
            value: content.natureOfRisks,
          },
          {
            term: contentWord('CONCLUDED_ON', t),
            value: content.concludedOn ? day(content.concludedOn) : null,
          },
          {
            term: contentWord('INCEPTION_TIME', t),
            value: content.inceptionTime ? (
              <Ltr>{content.inceptionTime}</Ltr>
            ) : null,
          },
          {
            term: contentWord('LOSS_REPORTING_PERIOD', t),
            value:
              content.lossReportingPeriod !== null &&
              content.lossReportingUnit !== null
                ? tPlural(
                    LOSS_PERIOD[content.lossReportingUnit],
                    content.lossReportingPeriod,
                  )
                : null,
          },
          {
            term: contentWord('INSURER_SIGNATURE', t),
            value: content.insurerSignedOn
              ? day(content.insurerSignedOn)
              : null,
          },
          {
            term: contentWord('INSURED_SIGNATURE', t),
            value: content.insuredSignedOn
              ? day(content.insuredSignedOn)
              : null,
          },
        ]),
      )}
      {content.otherData
        ? block(
            t('m19OiOtherData'),
            <p style={m6LetterStyle} dir="auto">
              {content.otherData}
            </p>,
          )
        : null}
      {block(
        t('m19OiInstalments'),
        <ul style={m6ListStyle} data-testid="stated-instalments">
          {policy.instalments.map((part, i) => (
            <li key={`${part.dueDate}-${String(i)}`}>
              {t('m19OiInstalmentLine', {
                المبلغ: money(part.amount),
                التاريخ: day(part.dueDate),
              })}
            </li>
          ))}
        </ul>,
      )}
      {policy.documents.length > 0
        ? block(t('m19OiFiles'), <GatePapers documents={policy.documents} />)
        : null}
      {policy.correctionNote ? (
        <p style={contractQuietStyle}>
          {t('m19OiCorrectionNote', { السبب: policy.correctionNote })}
        </p>
      ) : null}
    </div>
  );
}
