'use client';

import Link from 'next/link';
import { permissionRefusalAnyOf } from '../../lib/i18n/permission-refusal';
import { useLanguage } from '../../lib/i18n/language-context';
import { formatDate, formatNumber } from '../../lib/i18n/format';
import { lineDisplayName } from '../../lib/i18n/names';
import {
  getIdleLines,
  type IdleLines,
} from '../../lib/regulatory-returns/regulatory-returns-api';
import {
  Badge,
  EmptyState,
  Note,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../ui';
import { Ltr } from '../ui/Ltr';
import {
  cfHeadingStyle,
  cfLineStyle,
  cfListRowStyle,
  cfListStyle,
  cfQuietStyle,
} from '../claim/claim-follow.styles';
import { brPanelStackStyle } from '../broker-relations/broker-relations.styles';
import {
  rrAsideStyle,
  rrNameCellStyle,
  rrSectionStyle,
} from './regulatory-returns.styles';
import {
  LegalFigureLine,
  LoadFailed,
  ShowAllButton,
  useShownRows,
  useTabData,
  type TabRefusal,
} from './shared';

/*
 * MODULE 12 item 11 — a licensed line of insurance in which the office did no business
 * (art. 21/أ/10).
 *
 * ⚠️ «فرع تأمين» HERE IS A LICENSED LINE, not a geographic branch. The screen says so once, and
 * the office's geographic branches are drawn apart, as information only.
 */

const FIRST_ROWS = 10;

type Line = IdleLines['lines'][number];

const refusal: TabRefusal = (t) =>
  permissionRefusalAnyOf(t, 'm12cRefusalIdle', [
    'regulator-submission.read',
    'regulator-submission.manage',
  ]);

export function IdleLinesTab() {
  const { t, language } = useLanguage();
  const { data, error, reload } = useTabData<IdleLines>(getIdleLines, refusal);
  const rows = useShownRows(data?.lines ?? [], FIRST_ROWS);

  if (error) {
    return (
      <LoadFailed
        message={error}
        onRetry={() => void reload()}
        testId="rr-idle-error"
      />
    );
  }
  if (data === null) {
    return <SkeletonList rows={4} label={t('commonLoading')} />;
  }

  const view = data;
  const date = (iso: string) => formatDate(iso, language);

  const lineName = (line: Line) => {
    const name = lineDisplayName(
      { insuranceLine: line.nameEn ?? '', insuranceLineAr: line.nameAr },
      language,
    );
    return name === '' ? t('m12cIdleLineUnnamed') : name;
  };

  const standing = (line: Line) =>
    line.reachedLegalPeriod ? (
      <Badge tone="danger" data-idle-state="reached">
        {t('m12cIdleReached')}
      </Badge>
    ) : line.alert ? (
      <Badge tone="warning" data-idle-state="alert">
        {t('m12cIdleAlert')}
      </Badge>
    ) : (
      <Badge tone="neutral" data-idle-state="within">
        {t('m12cIdleWithin')}
      </Badge>
    );

  const compliance = (
    <Link href="/regulatory-compliance">{t('m12cOpenLicence')}</Link>
  );

  return (
    <div style={brPanelStackStyle} data-testid="rr-idle">
      <Note tone="info" data-testid="rr-idle-hint">
        {t('m12cIdleHint')}
      </Note>

      {view.licence === null ? (
        <EmptyState
          title={t('m12cIdleNoLicence')}
          description={t('m12cIdleNoLicenceNext')}
          action={compliance}
          data-testid="rr-idle-no-licence"
        />
      ) : (
        <section style={rrSectionStyle}>
          <p style={cfLineStyle} data-testid="rr-idle-licence">
            {t('m12cIdleLicence')} <Ltr>{view.licence.licenseNumber}</Ltr>
            {' — '}
            {t('m12cIdleLicenceUntil', {
              التاريخ: date(view.licence.expiresOn),
            })}
          </p>
          <LegalFigureLine figure={view.figure} testId="rr-idle-figure" />
          <p style={cfQuietStyle}>
            {t('m12cIdleAlertFrom', { الشهر: view.alertFromMonths })}
          </p>
          {view.alerting > 0 ? (
            <Note tone="warning" data-testid="rr-idle-alerting">
              {t('m12cIdleAlerting', { العدد: view.alerting })}
            </Note>
          ) : null}
          {view.lines.length === 0 ? (
            <EmptyState
              title={t('m12cIdleNoLines')}
              description={t('m12cIdleNoLinesNext')}
              action={compliance}
              data-testid="rr-idle-empty"
            />
          ) : (
            <>
              <Table data-pipeline-table="rr-idle-lines">
                <thead>
                  <Tr>
                    <Th>{t('m12cColLicensedLine')}</Th>
                    <Th>{t('m12cColLastContract')}</Th>
                    <Th>{t('m12cColMonthsIdle')}</Th>
                    <Th>{t('m12cColState')}</Th>
                  </Tr>
                </thead>
                <tbody>
                  {rows.shown.map((line) => (
                    <Tr
                      key={line.scopeLineId}
                      data-idle-line={line.scopeLineId}
                    >
                      <Td style={rrNameCellStyle}>
                        <bdi>{lineName(line)}</bdi>
                      </Td>
                      <Td data-cell-label={t('m12cColLastContract')}>
                        {line.lastContractOn === null
                          ? t('m12cIdleNeverSinceLicence')
                          : date(line.lastContractOn)}
                        {line.countedFrom ? (
                          <p style={cfQuietStyle}>
                            {t('m12cIdleCountedFrom', {
                              التاريخ: date(line.countedFrom),
                            })}
                          </p>
                        ) : null}
                      </Td>
                      <Td data-cell-label={t('m12cColMonthsIdle')}>
                        {line.monthsIdle === null ? (
                          t('m12cIdleNotCounted')
                        ) : (
                          <Ltr>{formatNumber(line.monthsIdle, language)}</Ltr>
                        )}
                      </Td>
                      <Td data-cell-label={t('m12cColState')}>
                        {standing(line)}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
              <ShowAllButton
                total={view.lines.length}
                all={rows.all}
                hidden={rows.hidden}
                onToggle={() => rows.setAll(!rows.all)}
                testId="rr-idle-all"
              />
            </>
          )}
        </section>
      )}

      <section style={rrAsideStyle} data-testid="rr-idle-branches">
        <h3 style={cfHeadingStyle}>{t('m12cBranchesHeading')}</h3>
        <p style={cfQuietStyle}>{t('m12cBranchesInfoOnly')}</p>
        {view.branches.length === 0 ? (
          <p style={cfQuietStyle}>{t('m12cBranchesNone')}</p>
        ) : (
          <ul style={cfListStyle}>
            {view.branches.map((branch) => (
              <li
                key={branch.branchId}
                style={cfListRowStyle}
                data-branch={branch.branchId}
              >
                <bdi>{branch.name ?? t('m12cBranchUnnamed')}</bdi>
                <span style={cfQuietStyle}>
                  {branch.lastContractOn === null
                    ? t('m12cBranchNoContract')
                    : t('m12cBranchLastContract', {
                        التاريخ: date(branch.lastContractOn),
                      })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
