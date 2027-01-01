'use client';

import Link from 'next/link';

import { ltrIsolateOrNull } from '../../lib/i18n/bidi';
import { formatCoverTerm, formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type {
  PolicyContract,
  PolicyParty,
  PolicyPartyRole,
  PolicySchedule,
} from '../../lib/policy/policy-api';
import { sharePercentText } from '../../lib/policy/policy-issuance-form';
import { KeyValue, Ltr, Note } from '../ui';
import { contentWord, LOSS_PERIOD, PARTY_ROLE_LABEL } from './ContractFields';
import {
  contractBlockStyle,
  contractCardStyle,
  contractCardsStyle,
  contractHeadingStyle,
  contractListStyle,
  contractQuietStyle,
  contractStackStyle,
} from './contract.styles';

const ROLES: readonly PolicyPartyRole[] = [
  'INSURED',
  'LIFE_INSURED',
  'BENEFICIARY',
];

/**
 * WHAT COUNTS TODAY, AND WHAT IT WAS BEFORE (module 7 item 11). An endorsement wins over the contract
 * from its own date, so the terms are shown by the day they count from and never by the day they were
 * written: one dated ahead is already here and says «ما ستصير إليه».
 */
export function PolicyTerms({ schedules }: { schedules: PolicySchedule[] }) {
  const { t, language } = useLanguage();
  const ordered = [...schedules].sort((a, b) =>
    b.effectiveFrom.localeCompare(a.effectiveFrom),
  );
  const at = ordered.findIndex((s) => s.inForceToday);
  if (at < 0) return null;

  const figures = (values: Record<string, unknown>) =>
    Object.entries(values)
      .map(([name, value]) => `${name}: ${formatCoverTerm(value, language)}`)
      .join('، ') || '—';

  const card = (schedule: PolicySchedule) => (
    <div
      key={schedule.id}
      style={contractCardStyle}
      data-policy-terms={schedule.inForceToday ? 'today' : 'other'}
    >
      <span style={contractQuietStyle}>
        {t(
          schedule.sourceEndorsementId
            ? 'm7TermsByEndorsement'
            : 'm7TermsOriginal',
        )}
        {' · '}
        {schedule.effectiveTo
          ? t('m7PartyUntil', {
              من: formatDate(schedule.effectiveFrom, language),
              إلى: formatDate(schedule.effectiveTo, language),
            })
          : t('m7PartyFrom', {
              التاريخ: formatDate(schedule.effectiveFrom, language),
            })}
      </span>
      <KeyValue
        rows={[
          { term: t('policyQcGroupLimits'), value: figures(schedule.limits) },
          {
            term: t('policyQcGroupSums'),
            value: figures(schedule.sumsInsured),
          },
          {
            term: t('policyQcGroupPerils'),
            value: schedule.namedPerils.join('، ') || '—',
          },
          {
            term: t('policyQcGroupExtensions'),
            value: schedule.extensions.join('، ') || '—',
          },
        ]}
      />
    </div>
  );

  const later = ordered.slice(0, at);
  const before = ordered.slice(at + 1);
  return (
    <section style={contractBlockStyle} data-testid="policy-terms">
      <h2 style={contractHeadingStyle}>{t('m7TermsToday')}</h2>
      {card(ordered[at])}
      {later.length > 0 ? (
        <>
          <h3 style={contractHeadingStyle}>{t('m7TermsLater')}</h3>
          <div style={contractCardsStyle}>{later.map(card)}</div>
        </>
      ) : null}
      {before.length > 0 ? (
        <>
          <h3 style={contractHeadingStyle}>{t('m7TermsBefore')}</h3>
          <div style={contractCardsStyle}>{before.map(card)}</div>
        </>
      ) : null}
    </section>
  );
}

function Person({ person }: { person: PolicyParty }) {
  const { t, language } = useLanguage();
  return (
    <div data-policy-person={person.role}>
      <bdi>{person.fullName}</bdi>
      <div style={contractQuietStyle}>
        <bdi>{person.address ?? t('m7ContractNotRecorded')}</bdi>
      </div>
      {person.sharePercent !== null ? (
        <div style={contractQuietStyle} data-policy-person-share="">
          {t('m7PartyShareIs')}{' '}
          <Ltr>{sharePercentText(person.sharePercent)}</Ltr>
        </div>
      ) : null}
      {person.sourceEndorsementId || !person.inForceToday ? (
        <div style={contractQuietStyle}>
          {person.effectiveTo
            ? t('m7PartyUntil', {
                من: formatDate(person.effectiveFrom, language),
                إلى: formatDate(person.effectiveTo, language),
              })
            : t('m7PartyFrom', {
                التاريخ: formatDate(person.effectiveFrom, language),
              })}
          {person.sourceEndorsementId
            ? ` · ${t('m7PartyByEndorsement')}`
            : null}
        </div>
      ) : null}
    </div>
  );
}

/** What the contract contains, its persons, and what it was issued without (module 7 items 9, 10, 13, 14). */
export function PolicyContractPane({ contract }: { contract: PolicyContract }) {
  const { t, tPlural, language } = useLanguage();
  const { content, parties, declarations, coverNote } = contract;
  const none = t('m7ContractNotRecorded');
  const day = (value: string | null) =>
    value ? formatDate(value, language) : none;

  return (
    <div style={contractStackStyle} data-testid="policy-contract">
      {parties.length > 0 ? (
        <section style={contractBlockStyle}>
          <h2 style={contractHeadingStyle}>{t('m7PartiesHeading')}</h2>
          <div style={contractCardsStyle}>
            {ROLES.map((role) => {
              const people = parties.filter((p) => p.role === role);
              if (people.length === 0) return null;
              const now = people.filter((p) => p.inForceToday);
              const other = people.filter((p) => !p.inForceToday);
              return (
                <div key={role} style={contractCardStyle}>
                  <h3 style={contractHeadingStyle}>
                    {t(PARTY_ROLE_LABEL[role])}
                  </h3>
                  {now.map((person) => (
                    <Person key={person.id} person={person} />
                  ))}
                  {other.length > 0 ? (
                    <details>
                      <summary>{t('m7PartyBefore')}</summary>
                      {other.map((person) => (
                        <Person key={person.id} person={person} />
                      ))}
                    </details>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <section style={contractBlockStyle}>
        <h2 style={contractHeadingStyle}>{t('m7ContentHeading')}</h2>
        {content === null ? (
          <p style={contractQuietStyle}>{t('m7ContractNone')}</p>
        ) : (
          <KeyValue
            rows={[
              {
                term: t('m7ContentSubject'),
                value: content.subjectMatter ?? none,
              },
              {
                term: t('m7ContentRisks'),
                value: content.natureOfRisks ?? none,
              },
              {
                term: t('m7ContentInsurerAddress'),
                value: content.insurerAddress ?? none,
              },
              {
                term: t('m7ContentConcluded'),
                value: day(content.concludedOn),
              },
              {
                term: t('m7ContentTime'),
                value: content.inceptionTime ? (
                  <Ltr>{content.inceptionTime}</Ltr>
                ) : (
                  none
                ),
              },
              {
                term: t('m7ContentPeriod'),
                value:
                  content.lossReportingPeriod && content.lossReportingUnit
                    ? tPlural(
                        LOSS_PERIOD[content.lossReportingUnit],
                        content.lossReportingPeriod,
                      )
                    : none,
              },
              {
                term: t('m7ContentInsurerSigned'),
                value: day(content.insurerSignedOn),
              },
              {
                term: t('m7ContentInsuredSigned'),
                value: day(content.insuredSignedOn),
              },
              ...(content.otherData
                ? [{ term: t('m7ContentOther'), value: content.otherData }]
                : []),
            ]}
          />
        )}
      </section>

      {coverNote ? (
        <section style={contractBlockStyle} data-testid="policy-cover-note">
          <h2 style={contractHeadingStyle}>{t('m7CoverNote')}</h2>
          <p style={contractQuietStyle}>
            {t('m7CoverNoteLine', {
              الرقم: ltrIsolateOrNull(coverNote.coverNoteNumber) ?? none,
              من: formatDate(coverNote.issuedAt, language),
              إلى: formatDate(coverNote.expiresAt, language),
            })}
          </p>
        </section>
      ) : null}

      {declarations.map((declaration) => (
        <Note
          key={`${declaration.kind}-${declaration.createdAt}`}
          tone="warning"
          data-policy-declaration={declaration.kind}
        >
          <strong>
            {t(
              declaration.kind === 'MISSING_CONTENT'
                ? 'm7DeclaredMissing'
                : 'm7DeclaredSimilar',
            )}
          </strong>
          {declaration.missing.length > 0 ? (
            <ul style={contractListStyle}>
              {declaration.missing.map((key) => (
                <li key={key}>{contentWord(key, t)}</li>
              ))}
            </ul>
          ) : null}
          {declaration.others.length > 0 ? (
            <ul style={contractListStyle}>
              {declaration.others.map((other, i) => (
                <li key={other.id ?? i}>
                  {other.id ? (
                    <Link href={`/policies/${other.id}`}>
                      <Ltr>{other.policyNumber ?? none}</Ltr>
                    </Link>
                  ) : (
                    t('m7IssueCheckHidden')
                  )}
                </li>
              ))}
            </ul>
          ) : null}
          <p>
            <bdi>{declaration.reason}</bdi>
          </p>
          <p style={contractQuietStyle}>
            {t('m7DeclaredBy', {
              الاسم: declaration.declaredByName ?? t('commonNameNotResolved'),
              التاريخ: formatDate(declaration.createdAt, language),
            })}
          </p>
        </Note>
      ))}
    </div>
  );
}
