'use client';

import Link from 'next/link';
import { useLanguage } from '../../lib/i18n/language-context';
import { formatNumber } from '../../lib/i18n/format';
import { lineDisplayName } from '../../lib/i18n/names';
import type { OfficeStaffView } from '../../lib/staff/office-staff-api';
import {
  Badge,
  EmptyState,
  Note,
  Table,
  Td,
  Th,
  Tile,
  Tiles,
  Tr,
} from '../ui';
import { cfHeadingStyle } from '../claim/claim-follow.styles';
import { brPanelStackStyle } from '../broker-relations/broker-relations.styles';
import {
  rrNameCellStyle,
  rrSectionStyle,
} from '../regulatory-returns/regulatory-returns.styles';
import { ShowAllButton, useShownRows } from '../regulatory-returns/shared';
import { CAPACITY_LABEL } from './office-staff-words';

/*
 * MODULE 16 item 11 — whether the office has the people the instructions ask for (art. 7/أ/3 and
 * 14/و). Figures first, the shortfall in words under them, then who works here.
 *
 * ⛔ A SHORTFALL IS DECLARED. Nothing is held for it and no word here says a law was broken.
 */

const FIRST_ROWS = 15;

export function StaffTab({
  view,
  canOpenEmployees,
}: {
  view: OfficeStaffView;
  canOpenEmployees: boolean;
}) {
  const { t, language } = useLanguage();
  const people = view.people ?? [];
  const rows = useShownRows(people, FIRST_ROWS);
  const staff = view.staff;
  const n = (value: number) => formatNumber(value, language);
  const lineName = new Map(
    (view.lines ?? []).map((line) => [
      line.key,
      lineDisplayName(
        { insuranceLine: line.nameEn, insuranceLineAr: line.nameAr },
        language,
      ),
    ]),
  );
  const short = staff.approvedShort > 0 || staff.branchesShort > 0;

  return (
    <div style={brPanelStackStyle} data-testid="os-staff">
      <Tiles data-testid="os-figures">
        <Tile
          icon="certificate"
          value={n(staff.approvedRecorded)}
          label={t('m16oApprovedLabel')}
          meta={t('m16oApprovedMeta', {
            المطلوب: n(staff.approvedAsked),
            الأنواع: n(staff.insuranceTypes),
          })}
          tone={staff.approvedShort > 0 ? 'alarm' : 'plain'}
          data-testid="os-figure-approved"
        />
        <Tile
          icon="offices"
          value={n(staff.approvedEmployees)}
          label={t('m16oBranchesLabel')}
          meta={t('m16oBranchesMeta', { الفروع: n(staff.branches) })}
          tone={staff.branchesShort > 0 ? 'alarm' : 'plain'}
          data-testid="os-figure-branches"
        />
        <Tile
          icon="person-question"
          value={n(staff.capacityNotRecorded)}
          label={t('m16oCapacityLabel')}
          meta={t('m16oCapacityMeta')}
          data-testid="os-figure-capacity"
        />
      </Tiles>

      {staff.approvedShort > 0 ? (
        <Note tone="warning" data-testid="os-short-approved">
          {t('m16oApprovedShort', { العدد: n(staff.approvedShort) })}
        </Note>
      ) : null}
      {staff.branchesShort > 0 ? (
        <Note tone="warning" data-testid="os-short-branches">
          {t('m16oBranchesShort', { العدد: n(staff.branchesShort) })}
        </Note>
      ) : null}
      {staff.insuranceTypes === 0 ? (
        <Note tone="warning" data-testid="os-no-licence">
          {t('m16oNoLicence')}
        </Note>
      ) : short ? null : (
        <Note tone="info" data-testid="os-complete">
          {t('m16oStaffComplete')}
        </Note>
      )}

      <section style={rrSectionStyle}>
        <h2 style={cfHeadingStyle}>{t('m16oPeopleHeading')}</h2>
        {people.length === 0 ? (
          <EmptyState
            title={t('m16oPeopleEmpty')}
            description={t('m16oPeopleEmptyNext')}
            data-testid="os-people-empty"
          />
        ) : (
          <>
            <Table data-pipeline-table="true" data-testid="os-people">
              <thead>
                <tr>
                  <Th>{t('m16oColName')}</Th>
                  <Th>{t('m16oColPosition')}</Th>
                  <Th>{t('m16oColCapacity')}</Th>
                  <Th>{t('m16oColApproval')}</Th>
                  <Th>{t('m16oColLines')}</Th>
                </tr>
              </thead>
              <tbody>
                {rows.shown.map((person) => (
                  <Tr key={person.id} data-person={person.id}>
                    <Td
                      style={rrNameCellStyle}
                      data-cell-label={t('m16oColName')}
                    >
                      {canOpenEmployees ? (
                        <Link href={`/employees/${person.id}`}>
                          <bdi>{person.fullName}</bdi>
                        </Link>
                      ) : (
                        <bdi>{person.fullName}</bdi>
                      )}
                    </Td>
                    <Td data-cell-label={t('m16oColPosition')}>
                      <bdi>{person.position ?? t('m16oNoPosition')}</bdi>
                    </Td>
                    <Td data-cell-label={t('m16oColCapacity')}>
                      {person.capacity === null ? (
                        <Badge tone="neutral">{t('m16oCapNone')}</Badge>
                      ) : (
                        t(CAPACITY_LABEL[person.capacity])
                      )}
                    </Td>
                    <Td data-cell-label={t('m16oColApproval')}>
                      {person.approvalStatus === 'CURRENT' ? (
                        <Badge tone="success">{t('m16oApprovalCurrent')}</Badge>
                      ) : (
                        <Badge tone="neutral">{t('m16oApprovalOther')}</Badge>
                      )}
                    </Td>
                    <Td
                      style={rrNameCellStyle}
                      data-cell-label={t('m16oColLines')}
                    >
                      {(person.lineKeys ?? [])
                        .map((key) => lineName.get(key))
                        .filter((name) => name !== undefined)
                        .join(language === 'AR' ? '، ' : ', ') || '—'}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <ShowAllButton
              total={people.length}
              all={rows.all}
              hidden={rows.hidden}
              onToggle={() => rows.setAll(!rows.all)}
              testId="os-people-all"
            />
          </>
        )}
      </section>
    </div>
  );
}
