'use client';

import { useCallback, useEffect, useState, useRef } from 'react';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate, formatNumber } from '../../lib/i18n/format';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { useLanguage } from '../../lib/i18n/language-context';
import { insurerDisplayName } from '../../lib/i18n/names';
import type { TranslationKey } from '../../lib/i18n/translations';
import { retentionCategoryName } from '../../lib/pdpl/retention-category-name';
import {
  getNineRecords,
  listNineRecordRows,
  type NineRecord,
  type NineRecordGap,
  type NineRecordPart,
  type NineRecordRow,
  type NineRecordRowPage,
  type RecordType,
} from '../../lib/record-life/office-records-api';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  SidePanel,
  SkeletonList,
} from '../ui';
import { Ltr } from '../ui/Ltr';
import { Pagination } from '../ui/Pagination';
import {
  cfGridStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListRowStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import { sfWarningTextStyle } from '../employee/staff-file.styles';
import { CustomerLine } from './customer-line';

/*
 * MODULE 11 item 1 — the nine records of art. 17/أ in the article's own words, with life and general
 * insurance apart (17/د). Every figure is a button that opens exactly what it counted.
 */

const PAGE_SIZE = 10;

const CLAUSE_TEXT: Record<number, TranslationKey> = {
  1: 'm11rClause1',
  2: 'm11rClause2',
  3: 'm11rClause3',
  4: 'm11rClause4',
  5: 'm11rClause5',
  6: 'm11rClause6',
  7: 'm11rClause7',
  8: 'm11rClause8',
  9: 'm11rClause9',
};
const PART_WORD: Record<NineRecordPart, TranslationKey> = {
  AGREEMENT: 'm11rPartAgreement',
  CUSTOMER: 'm11rPartCustomer',
  MANDATE: 'm11rPartMandate',
  CONTACT_NOTE: 'm11rPartContactNote',
  MESSAGE: 'm11rPartMessage',
  APPLICATION: 'm11rPartApplication',
  RECEIVED_DOCUMENT: 'm11rPartReceivedDocument',
  POLICY: 'm11rPartPolicy',
  ENDORSEMENT: 'm11rPartEndorsement',
  CERTIFICATE: 'm11rPartCertificate',
  INVOICE: 'm11rPartInvoice',
  RECEIPT: 'm11rPartReceipt',
  REMITTANCE: 'm11rPartRemittance',
  COMMISSION: 'm11rPartCommission',
  REFUND: 'm11rPartRefund',
  COMPLAINT: 'm11rPartComplaint',
};
const GAP_TEXT: Record<NineRecordGap, TranslationKey> = {
  AGREEMENT_HAS_NO_LINE: 'm11rGapAgreementLine',
  LETTERS_OUTSIDE_THE_SYSTEM: 'm11rGapLetters',
  NO_SERIAL_NUMBERS: 'm11rGapSerials',
  BANK_STATEMENTS_NOT_KEPT: 'm11rGapBank',
};

interface Opened {
  part: NineRecordPart;
  type: RecordType | null;
}

export function NineRecordsPanel() {
  const { t } = useLanguage();
  const [records, setRecords] = useState<NineRecord[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [opened, setOpened] = useState<Opened | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        setRecords(await getNineRecords());
      } catch (err) {
        setFailed(actionErrorText(err, t, 'm11rNineLoadError'));
      }
    })();
  }, [t]);

  if (failed) return <ErrorState title={failed} />;
  if (records === null) return <SkeletonList rows={6} label={t('rdLoading')} />;

  return (
    <div style={cfStackStyle} data-testid="nine-records">
      <p style={cfQuietStyle}>{t('m11rNineIntro')}</p>
      <div style={cfGridStyle}>
        {records.map((record) => (
          <RecordCard key={record.clause} record={record} onOpen={setOpened} />
        ))}
      </div>
      <SidePanel
        open={opened !== null}
        heading={opened ? t(PART_WORD[opened.part]) : ''}
        closeLabel={t('commonClose')}
        onClose={() => setOpened(null)}
        testId="nine-record-rows"
      >
        {opened === null ? null : (
          <Rows key={`${opened.part}-${opened.type ?? ''}`} opened={opened} />
        )}
      </SidePanel>
    </div>
  );
}

function RecordCard({
  record,
  onOpen,
}: {
  record: NineRecord;
  onOpen: (next: Opened) => void;
}) {
  const { t, language } = useLanguage();
  return (
    <Card data-nine-record={record.clause}>
      <div style={cfTightStackStyle}>
        <h3 style={cfHeadingStyle}>
          {formatNumber(record.clause, language)}.{' '}
          {t(CLAUSE_TEXT[record.clause])}
        </h3>
        {record.parts.map((part) => (
          <div key={part.part} style={cfRowStyle} data-part={part.part}>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onOpen({ part: part.part, type: null })}
              data-testid={`part-${part.part}`}
            >
              {t(PART_WORD[part.part])}: {formatNumber(part.total, language)}
            </Button>
            {(
              [
                ['LIFE', 'm11rLife', part.life],
                ['GENERAL', 'm11rGeneral', part.general],
                ['UNSORTED', 'm11rUnsorted', part.unsorted],
              ] as const
            ).map(([type, word, count]) =>
              count === 0 ? null : (
                <Button
                  key={type}
                  size="sm"
                  variant="ghost"
                  onClick={() => onOpen({ part: part.part, type })}
                  data-testid={`part-${part.part}-${type}`}
                >
                  {t(word, { العدد: formatNumber(count, language) })}
                </Button>
              ),
            )}
          </div>
        ))}
        {record.gaps.map((gap) => (
          <p key={gap} style={sfWarningTextStyle} data-gap={gap}>
            {t(GAP_TEXT[gap])}
          </p>
        ))}
        {record.periods.map((period) => (
          <p key={period.category} style={cfQuietStyle}>
            {t(
              period.months === null
                ? 'm11rPeriodNone'
                : period.confirmed
                  ? 'm11rPeriod'
                  : 'm11rPeriodUnconfirmed',
              {
                السجل:
                  retentionCategoryName(period.category, language) ??
                  t('m11rTypeNone'),
                الأشهر: formatNumber(period.months ?? 0, language),
              },
            )}
          </p>
        ))}
      </div>
    </Card>
  );
}

function Rows({ opened }: { opened: Opened }) {
  const { t } = useLanguage();
  const [page, setPage] = useState(0);
  const [list, setList] = useState<NineRecordRowPage | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  // Only the newest question may answer: an earlier one can arrive after it.
  const asked = useRef(0);
  const load = useCallback(async () => {
    const mine = (asked.current += 1);
    try {
      const answer = await listNineRecordRows({
        ...opened,
        page,
        pageSize: PAGE_SIZE,
      });
      if (mine !== asked.current) return;
      setList(answer);
      setFailed(null);
    } catch (err) {
      if (mine !== asked.current) return;
      setFailed(actionErrorText(err, t, 'm11rRowsLoadError'));
    }
  }, [opened, page, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (failed) return <ErrorState title={failed} />;
  if (list === null) return <SkeletonList rows={5} label={t('rdLoading')} />;
  if (list.total === 0) {
    return (
      <EmptyState
        title={t('m11rRowsNone')}
        description={t('m11rRowsNoneNext')}
        data-testid="nine-rows-none"
      />
    );
  }
  return (
    <div style={cfStackStyle}>
      <ul style={cfListStyle} data-testid="nine-rows">
        {list.items.map((row) => (
          <RowLine key={row.id} row={row} />
        ))}
      </ul>
      <Pagination
        page={page}
        pageSize={PAGE_SIZE}
        total={list.total}
        onPageChange={setPage}
      />
    </div>
  );
}

function RowLine({ row }: { row: NineRecordRow }) {
  const { t, language } = useLanguage();
  const type = [
    row.life ? t('m11rTypeLife') : null,
    row.general ? t('m11rTypeGeneral') : null,
  ].filter((word) => word !== null);
  return (
    <li style={cfListRowStyle} data-row={row.id}>
      <div style={cfTightStackStyle}>
        <p style={cfLineStyle}>
          {row.customerNumber === null ? (
            insurerDisplayName(
              { name: row.insurerNameEn ?? '—', nameAr: row.insurerNameAr },
              language,
            )
          ) : row.customerBlocked && !row.customerErased ? (
            t('m11rCustomerBlocked', {
              الرقم: ltrIsolate(String(row.customerNumber)),
            })
          ) : (
            <CustomerLine number={row.customerNumber} name={row.customerName} />
          )}
        </p>
        <p style={cfQuietStyle}>
          {row.reference === null ? null : (
            <>
              <Ltr>{row.reference}</Ltr>
              {' · '}
            </>
          )}
          {row.recordedOn === null
            ? null
            : `${formatDate(row.recordedOn, language)} · `}
          {type.length === 0 ? t('m11rTypeNone') : type.join('، ')}
        </p>
      </div>
    </li>
  );
}
