'use client';

import Link from 'next/link';
import type {
  FilledForm,
  FilledFormShare,
} from '../../lib/application-forms/application-forms-api';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { formatDate, formatList } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { nullableLegalDisplayName } from '../../lib/i18n/names';
import type { ConsentPurpose } from '../../lib/pdpl/consent-api';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListRowStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import { rwTextLinkStyle } from '../renewal/renewal-work.styles';
import { Badge, Note } from '../ui';
import { afSummaryStyle } from './application-form.styles';

/** What an application and what follows it may ask of him. The rest of the purposes are not about it. */
const ASKED: readonly ConsentPurpose[] = [
  'UNDERWRITING',
  'SHARING_WITH_INSURER',
  'CLAIMS',
  'MARKETING',
];

/** What he agreed to in the system and what he did not, under the consent text he signs on paper. */
export function ConsentsBlock({
  form,
  consentAddress,
}: {
  form: FilledForm;
  consentAddress: string | null;
}) {
  const { t, language } = useLanguage();
  const rows = [
    ...form.consents.map((c, i) => ({
      id: `given-${i}`,
      words: c.insurer
        ? t('c1aConsentAbout', {
            الغرض: t(ENUM_LABEL.ConsentPurpose[c.purpose]),
            الشركة: nullableLegalDisplayName(c.insurer, language) ?? '',
          })
        : t(ENUM_LABEL.ConsentPurpose[c.purpose]),
      grantedAt: c.grantedAt as string | null,
    })),
    ...ASKED.filter(
      (purpose) => !form.consents.some((c) => c.purpose === purpose),
    ).map((purpose) => ({
      id: purpose,
      words: t(ENUM_LABEL.ConsentPurpose[purpose]),
      grantedAt: null,
    })),
  ];
  return (
    <section style={cfCardStyle} data-testid="application-consents">
      <h2 style={cfHeadingStyle}>{t('c1aConsents')}</h2>
      <Note tone="warning">{t('c1aConsentRule')}</Note>
      <ul style={cfListStyle}>
        {rows.map((row) => (
          <li
            key={row.id}
            style={cfListRowStyle}
            data-consent={row.grantedAt === null ? 'none' : 'given'}
          >
            <span style={cfLineStyle}>{row.words}</span>
            <span style={cfRowStyle}>
              {row.grantedAt === null ? (
                <Badge tone="warning">{t('c1aConsentNone')}</Badge>
              ) : (
                <Badge tone="success">
                  {t('c1aConsentGiven', {
                    التاريخ: formatDate(row.grantedAt, language),
                  })}
                </Badge>
              )}
              {consentAddress ? (
                <Link href={consentAddress} style={rwTextLinkStyle}>
                  {t(
                    row.grantedAt === null ? 'c1aConsentTake' : 'c1aConsentSee',
                  )}
                </Link>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What of it left the office: to whom, when, by whom, why, by what way, and which boxes. */
export function SharesBlock({
  shares,
}: {
  shares: readonly FilledFormShare[];
}) {
  const { t, language } = useLanguage();
  if (shares.length === 0) return null;
  return (
    <section style={cfCardStyle} data-testid="application-shares">
      <h2 style={cfHeadingStyle}>{t('c1aShares')}</h2>
      {shares.map((share) => (
        <article key={share.id} style={cfTightStackStyle} data-share={share.id}>
          <strong>
            <bdi>{nullableLegalDisplayName(share.insurer, language)}</bdi>
          </strong>
          <p style={cfLineStyle}>
            {t('c1aShareLine', {
              الاسم: share.byName ?? t('c1aNobody'),
              التاريخ: formatDate(share.at, language),
            })}{' '}
            {t('c1aSharePurpose', {
              الغرض: t(ENUM_LABEL.ConsentPurpose[share.purpose]),
            })}
          </p>
          <p style={cfQuietStyle}>
            {t(
              share.channel === 'PORTAL'
                ? 'c1aShareByPortal'
                : 'c1aShareByHand',
            )}{' '}
            {share.requestNumber === null
              ? null
              : t('c1aShareWithRequest', {
                  الرقم: ltrIsolate(share.requestNumber),
                })}
          </p>
          <details>
            <summary style={afSummaryStyle}>
              {t('c1aShareBoxes', { العدد: share.boxes.length })}
            </summary>
            <p style={cfQuietStyle}>{formatList(share.boxes, language)}</p>
          </details>
        </article>
      ))}
    </section>
  );
}
