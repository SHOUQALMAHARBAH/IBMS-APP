'use client';

import { useState, type ReactNode } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { formatDate, formatDateTimeToMinute } from '../../lib/i18n/format';
import { lineDisplayName } from '../../lib/i18n/names';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  downloadVacancyPaper,
  type Clock,
  type OfficeStaffView,
  type OfficeVacancy,
} from '../../lib/staff/office-staff-api';
import { Badge, Button, EmptyState, Note } from '../ui';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
} from '../claim/claim-follow.styles';
import { brPanelStackStyle } from '../broker-relations/broker-relations.styles';
import {
  rrSectionStyle,
  rrToolbarStyle,
} from '../regulatory-returns/regulatory-returns.styles';
import {
  OpenPaperButton,
  ShowAllButton,
  useShownRows,
} from '../regulatory-returns/shared';
import { VacancyPanel, type VacancyPanelKind } from './VacancyPanel';
import { usePersonName } from './form-pieces';
import {
  CLOCK_LABEL,
  CLOCK_TONE,
  GAP_LABEL,
  POST_LABEL,
  nextVacancyAct,
} from './office-staff-words';
import {
  osArticleStyle,
  osArticlesStyle,
  osClockStyle,
  osFactStyle,
  osFactTermStyle,
  osFactValueStyle,
  osFactsStyle,
  osSummaryStyle,
} from './office-staff.styles';

/*
 * MODULE 16 items 8 and 9 — a vacant post is a state of the office: which post, since when, why,
 * who covers it and, where he does not count, exactly what he lacks (art. 22/ج and 22/د).
 *
 * The articles are the api's words and are closed until read; the days are the register's.
 */

const FIRST_ROWS = 10;

export function VacanciesTab({
  view,
  canManage,
  onChanged,
}: {
  view: OfficeStaffView;
  canManage: boolean;
  onChanged: (view: OfficeStaffView) => void;
}) {
  const { t, language } = useLanguage();
  const personName = usePersonName();
  const [panel, setPanel] = useState<VacancyPanelKind | null>(null);
  const [saved, setSaved] = useState(false);

  const all = view.vacancies ?? [];
  const open = all.filter((v) => v.filled === null);
  const past = all.filter((v) => v.filled !== null);
  const openRows = useShownRows(open, FIRST_ROWS);
  const pastRows = useShownRows(past, FIRST_ROWS);
  const uncovered = open.some((v) => v.covers === false);
  const date = (iso: string) => formatDate(iso, language);

  function start(next: VacancyPanelKind) {
    setSaved(false);
    setPanel(next);
  }

  const fact = (term: TranslationKey, value: ReactNode, testId?: string) => (
    <div style={osFactStyle} data-testid={testId}>
      <dt style={osFactTermStyle}>{t(term)}</dt>
      <dd style={osFactValueStyle}>{value}</dd>
    </div>
  );

  const clock = (
    term: TranslationKey,
    value: Clock,
    doneLine: string | null,
    testId: string,
  ) => (
    <div style={osClockStyle} data-testid={testId} data-clock={value.state}>
      <div style={cfRowStyle}>
        <strong>{t(term)}</strong>
        <Badge tone={CLOCK_TONE[value.state]}>
          {t(CLOCK_LABEL[value.state])}
        </Badge>
      </div>
      {doneLine === null ? null : <span>{doneLine}</span>}
      <span style={cfQuietStyle}>
        {t('m16oLastDay', { التاريخ: date(value.dueOn) })}
      </span>
    </div>
  );

  const paper = (
    v: OfficeVacancy,
    documentId: string | null | undefined,
    label: TranslationKey,
  ) =>
    documentId ? (
      <OpenPaperButton
        key={label}
        label={t(label)}
        fileName={null}
        fallbackName={t(label)}
        fetchPaper={() => downloadVacancyPaper(v.id, documentId)}
        testId={`os-paper-${documentId}`}
      />
    ) : null;

  function gapSentence(v: OfficeVacancy): string | null {
    if (v.covers !== false || v.gap === null) return null;
    return t(GAP_LABEL[v.gap], {
      الفروع: (v.missingLines ?? [])
        .filter(Boolean)
        .join(language === 'AR' ? '، ' : ', '),
    });
  }

  function acts(v: OfficeVacancy) {
    const next = nextVacancyAct(v);
    const act = (
      kind: 'substitute' | 'notice' | 'extension' | 'fill' | 'withdraw',
      label: TranslationKey,
    ) => (
      <Button
        key={kind}
        variant={
          kind === next
            ? 'primary'
            : kind === 'withdraw'
              ? 'ghost'
              : 'secondary'
        }
        size="sm"
        onClick={() => start({ act: kind, row: v })}
        data-testid={`os-act-${kind}-${v.id}`}
      >
        {t(label)}
      </Button>
    );
    return (
      <div style={cfRowStyle}>
        {v.post === 'STAFF_MEMBER'
          ? null
          : act(
              'substitute',
              v.substitute === null
                ? 'm16oActSubstitute'
                : 'm16oActChangeSubstitute',
            )}
        {v.notice?.on ? null : act('notice', 'm16oActNotice')}
        {v.post === 'STAFF_MEMBER' || v.extension !== null
          ? null
          : act('extension', 'm16oActExtension')}
        {act('fill', 'm16oActFill')}
        {act('withdraw', 'm16oActWithdraw')}
      </div>
    );
  }

  function card(v: OfficeVacancy) {
    const gap = gapSentence(v);
    const isOpen = v.filled === null;
    return (
      <li
        key={v.id}
        style={cfCardStyle}
        data-vacancy={v.id}
        data-covers={v.covers === null ? 'n/a' : String(v.covers)}
      >
        <div style={cfRowStyle}>
          <h3 style={cfHeadingStyle}>{t(POST_LABEL[v.post])}</h3>
          <span style={cfQuietStyle}>
            {t('m16oVacantSince', { التاريخ: date(v.vacantSince) })}
          </span>
          {!isOpen || v.covers === null ? null : v.covers ? (
            <Badge tone="success">{t('m16oCovers')}</Badge>
          ) : (
            <Badge tone="warning">{t('m16oCoversNot')}</Badge>
          )}
          {isOpen && v.afterLastDay ? (
            <Badge tone="danger">{t('m16oAfterTermBadge')}</Badge>
          ) : null}
        </div>

        {isOpen && gap !== null ? (
          <Note tone="warning" data-testid={`os-gap-${v.id}`}>
            {gap}
          </Note>
        ) : null}

        <dl style={osFactsStyle}>
          {v.former === null
            ? null
            : fact(
                'm16oFieldFormer',
                <bdi>{v.former.fullName}</bdi>,
                `os-former-${v.id}`,
              )}
          {v.substitute === null
            ? null
            : fact(
                'm16oSubstitute',
                v.substitute.since === null ? (
                  <bdi>{v.substitute.fullName}</bdi>
                ) : (
                  t('m16oSubstituteSince', {
                    الاسم: v.substitute.fullName,
                    التاريخ: date(v.substitute.since),
                  })
                ),
                `os-substitute-${v.id}`,
              )}
          {(v.lines ?? []).length === 0
            ? null
            : fact(
                'm16oLinesOf',
                (v.lines ?? [])
                  .map((line) =>
                    lineDisplayName(
                      {
                        insuranceLine: line.nameEn,
                        insuranceLineAr: line.nameAr,
                      },
                      language,
                    ),
                  )
                  .join(language === 'AR' ? '، ' : ', '),
              )}
          {fact('m16oWhy', <bdi>{v.reason}</bdi>)}
        </dl>

        <div style={osFactsStyle}>
          {clock(
            'm16oClockNotice',
            v.notice.clock,
            v.notice.on === null
              ? null
              : t('m16oNoticeOn', { التاريخ: date(v.notice.on) }),
            `os-clock-notice-${v.id}`,
          )}
          {v.fill === null
            ? null
            : clock(
                'm16oClockFill',
                v.fill,
                v.filled === null
                  ? null
                  : t('m16oFilledOn', { التاريخ: date(v.filled.on) }),
                `os-clock-fill-${v.id}`,
              )}
        </div>
        {v.fill === null && v.filled !== null ? (
          <p style={cfLineStyle}>
            {t('m16oFilledOn', { التاريخ: date(v.filled.on) })}
          </p>
        ) : null}
        {v.filled?.by ? (
          <p style={cfLineStyle}>
            {t('m16oFilledBy', { الاسم: v.filled.by.fullName })}
          </p>
        ) : null}
        {v.extension === null ? null : (
          <p style={cfLineStyle} data-testid={`os-extension-${v.id}`}>
            {t('m16oExtended', {
              الأيام: v.extension.days ?? 0,
              التاريخ: date(v.extension.on),
            })}
          </p>
        )}

        <div style={cfRowStyle}>
          {paper(v, v.substitute?.documentId, 'm16oPaperSubstitute')}
          {paper(v, v.notice.documentId, 'm16oPaperNotice')}
          {paper(v, v.extension?.documentId, 'm16oPaperExtension')}
          {paper(v, v.filled?.documentId, 'm16oPaperFilling')}
        </div>
        <p style={cfQuietStyle}>
          {t('m16oRecordedBy', {
            الاسم: personName(v.recordedByName),
            الوقت: formatDateTimeToMinute(v.recordedAt, language),
          })}
        </p>
        {isOpen && canManage ? acts(v) : null}
      </li>
    );
  }

  return (
    <div style={brPanelStackStyle} data-testid="os-vacancies">
      <div style={rrToolbarStyle}>
        <div style={osArticlesStyle}>
          <details data-testid="os-article-clocks">
            <summary style={osSummaryStyle}>{t('m16oArticleClocks')}</summary>
            <p style={osArticleStyle}>{view.articles?.clocks}</p>
          </details>
          <details data-testid="os-article-acts">
            <summary style={osSummaryStyle}>{t('m16oArticleActs')}</summary>
            <p style={osArticleStyle}>{view.articles?.acts}</p>
          </details>
        </div>
        {canManage ? (
          <Button
            variant={open.length === 0 ? 'primary' : 'secondary'}
            onClick={() => start({ act: 'open' })}
            data-testid="os-vacancy-new"
          >
            {t('m16oNewVacancy')}
          </Button>
        ) : null}
      </div>

      {saved ? (
        <Note tone="info" role="status" data-testid="os-vacancies-saved">
          {t('m16oSaved')}
        </Note>
      ) : null}
      {uncovered ? (
        <Note tone="warning" data-testid="os-acts-need-declaration">
          {t('m16oActsNeedDeclaration')}
        </Note>
      ) : null}

      {all.length === 0 ? (
        <EmptyState
          title={t('m16oVacanciesEmpty')}
          description={t(
            canManage ? 'm16oVacanciesEmptyNext' : 'm16oVacanciesEmptyReader',
          )}
          data-testid="os-vacancies-empty"
        />
      ) : (
        <section style={rrSectionStyle}>
          <h2 style={cfHeadingStyle}>
            {t('m16oOpenHeading', { العدد: open.length })}
          </h2>
          {open.length === 0 ? (
            <p style={cfQuietStyle}>{t('m16oNoOpen')}</p>
          ) : (
            <ul style={cfListStyle} data-testid="os-vacancies-open">
              {openRows.shown.map(card)}
            </ul>
          )}
          <ShowAllButton
            total={open.length}
            all={openRows.all}
            hidden={openRows.hidden}
            onToggle={() => openRows.setAll(!openRows.all)}
            testId="os-vacancies-open-all"
          />
        </section>
      )}

      {past.length === 0 ? null : (
        <section style={rrSectionStyle}>
          <h2 style={cfHeadingStyle}>
            {t('m16oPastHeading', { العدد: past.length })}
          </h2>
          <ul style={cfListStyle} data-testid="os-vacancies-past">
            {pastRows.shown.map(card)}
          </ul>
          <ShowAllButton
            total={past.length}
            all={pastRows.all}
            hidden={pastRows.hidden}
            onToggle={() => pastRows.setAll(!pastRows.all)}
            testId="os-vacancies-past-all"
          />
        </section>
      )}

      {panel === null ? null : (
        <VacancyPanel
          key={panel.act === 'open' ? 'open' : `${panel.act}-${panel.row.id}`}
          panel={panel}
          view={view}
          onClose={() => setPanel(null)}
          onSaved={(next) => {
            onChanged(next);
            setPanel(null);
            setSaved(true);
          }}
        />
      )}
    </div>
  );
}
