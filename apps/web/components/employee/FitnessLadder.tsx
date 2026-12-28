'use client';

import { useLanguage } from '../../lib/i18n/language-context';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { formatNumber } from '../../lib/i18n/format';
import type { FitnessLadder as Ladder } from '../../lib/staff/employee-fitness-api';
import { Badge } from '../ui';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { reachedClause, yearsAndMonths } from './fitness-words';
import {
  sfClauseStyle,
  sfPlainListStyle,
  sfQuoteStyle,
  sfSectionHeadStyle,
  sfSummaryStyle,
} from './staff-file.styles';

/*
 * MODULE 16 item 2 — the article's own steps with what is recorded under each clause.
 *
 * ⛔ «The record reaches a clause» is a comparison of dates and levels. It is never drawn as
 * «fit»: the Central Bank approves, and the tab says so above this.
 */
export function FitnessLadder({ ladder }: { ladder: Ladder }) {
  const { t, language } = useLanguage();
  const figure = (value: number) => formatNumber(value, language);

  return (
    <div style={cfStackStyle} data-testid="fitness-ladder">
      <p style={sfQuoteStyle}>{ladder.intro}</p>
      {ladder.types.map((type) => {
        const clause = reachedClause(type.steps);
        return (
          <section
            key={type.category}
            style={cfCardStyle}
            data-ladder-type={type.category}
          >
            <div style={sfSectionHeadStyle}>
              <h4 style={cfHeadingStyle}>
                {t(ENUM_LABEL.InsuranceLineCategory[type.category])}
              </h4>
              <Badge tone={clause === null ? 'neutral' : 'info'}>
                {clause === null
                  ? t('m16eLadderNotReached')
                  : t('m16eLadderReached', { البند: clause })}
              </Badge>
            </div>
            <details data-ladder-text={type.category}>
              <summary style={sfSummaryStyle}>{t('m16eLadderOpen')}</summary>
              {type.steps.map((step) => (
                <div key={step.level} style={sfClauseStyle}>
                  <p style={sfQuoteStyle}>
                    <strong>{t('m16eClause', { البند: step.clause })}</strong>
                    <br />
                    {step.text}
                  </p>
                  <p style={cfLineStyle}>
                    {t(
                      step.qualificationRecorded
                        ? 'm16eLadderQualYes'
                        : 'm16eLadderQualNo',
                    )}
                  </p>
                  {step.options.map((option) => {
                    const held = yearsAndMonths(option.monthsRecorded);
                    return (
                      <div
                        key={option.clause}
                        style={sfClauseStyle}
                        data-ladder-clause={option.clause}
                        data-reached={option.reached ? 'true' : 'false'}
                      >
                        <p style={sfQuoteStyle}>
                          <strong>
                            {t('m16eClause', { البند: option.clause })}
                          </strong>
                          <br />
                          {option.text}
                        </p>
                        <p style={cfQuietStyle}>
                          {t('m16eLadderMonths', {
                            السنوات: figure(held.years),
                            الأشهر: figure(held.months),
                          })}
                          {' · '}
                          {option.yearsAsked === null
                            ? t('m16eLadderNoMinimum')
                            : t('m16eLadderAsked', {
                                السنوات: figure(option.yearsAsked),
                              })}
                        </p>
                        {option.reached ? (
                          <div>
                            <Badge tone="info">
                              {t('m16eLadderOptionReached')}
                            </Badge>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ))}
            </details>
          </section>
        );
      })}

      {ladder.specialLines.asked.length > 0 ? (
        <section style={cfCardStyle} data-testid="fitness-special-lines">
          <div style={sfSectionHeadStyle}>
            <h4 style={cfHeadingStyle}>{t('m16eSpecialHeading')}</h4>
            <Badge tone={ladder.specialLines.recorded ? 'info' : 'warning'}>
              {t(
                ladder.specialLines.recorded
                  ? 'm16eSpecialRecorded'
                  : 'm16eSpecialNotRecorded',
              )}
            </Badge>
          </div>
          <ul style={sfPlainListStyle}>
            {ladder.specialLines.asked.map((name) => (
              <li key={name}>
                <bdi>{name}</bdi>
              </li>
            ))}
          </ul>
          <details>
            <summary style={sfSummaryStyle}>{t('m16eLadderOpen')}</summary>
            <p style={sfQuoteStyle}>
              <strong>
                {t('m16eClause', { البند: ladder.specialLines.clause })}
              </strong>
              <br />
              {ladder.specialLines.intro}
            </p>
            <ul style={sfPlainListStyle}>
              {ladder.specialLines.options.map((option) => (
                <li key={option}>{option}</li>
              ))}
            </ul>
          </details>
        </section>
      ) : null}

      {ladder.interruption.applies ? (
        <section style={cfCardStyle} data-testid="fitness-interruption">
          <h4 style={cfHeadingStyle}>{t('m16eInterruptionHeading')}</h4>
          <p style={sfQuoteStyle}>
            <strong>
              {t('m16eClause', { البند: ladder.interruption.clause })}
            </strong>
            <br />
            {ladder.interruption.text}
          </p>
          {ladder.interruption.hoursAsked === null ? null : (
            <p style={cfLineStyle}>
              {t('m16eInterruptionHours', {
                الساعات: figure(ladder.interruption.hoursAsked),
              })}
            </p>
          )}
        </section>
      ) : null}
    </div>
  );
}
