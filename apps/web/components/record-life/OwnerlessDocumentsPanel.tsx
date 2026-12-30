'use client';

import { useEffect, useState } from 'react';
import { actionErrorText } from '../../lib/i18n/action-error';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { formatDate, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  listDocumentsWithoutAnOwner,
  type OwnerlessDocument,
} from '../../lib/record-life/office-records-api';
import {
  Badge,
  EmptyState,
  ErrorState,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../ui';
import { Pagination } from '../ui/Pagination';
import {
  cfLineStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';

/* MODULE 11 item 8 — a document that belongs to nothing: listed for a person, deleted by nobody. */

const PAGE_SIZE = 25;
/** From here on the days are drawn as urgent: the notice before a deletion is two days. */
const URGENT_DAYS = 2;
const KIND = ENUM_LABEL.DocumentCategory as Record<string, TranslationKey>;

export function OwnerlessDocumentsPanel() {
  const { t, language } = useLanguage();
  const [rows, setRows] = useState<OwnerlessDocument[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  useEffect(() => {
    void (async () => {
      try {
        setRows(await listDocumentsWithoutAnOwner());
      } catch (err) {
        setFailed(actionErrorText(err, t, 'm11rOwnerlessLoadError'));
      }
    })();
  }, [t]);

  if (failed) return <ErrorState title={failed} />;
  if (rows === null) return <SkeletonList rows={5} label={t('rdLoading')} />;
  const shown = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  return (
    <div style={cfStackStyle} data-testid="ownerless-documents">
      <p style={cfQuietStyle}>{t('m11rOwnerlessIntro')}</p>
      {rows.length === 0 ? (
        <EmptyState
          title={t('m11rOwnerlessNone')}
          description={t('m11rOwnerlessNoneNext')}
          data-testid="ownerless-none"
        />
      ) : (
        <>
          <p style={cfLineStyle}>{t('m11rOwnerlessNext')}</p>
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={rows.length}
            onPageChange={setPage}
            placement="above"
          />
          <Table data-testid="ownerless-table" data-pipeline-table="">
            <thead>
              <tr>
                <Th>{t('m11rColDocument')}</Th>
                <Th>{t('m11rColKind')}</Th>
                <Th>{t('m11rColUploadedBy')}</Th>
                <Th>{t('m11rColDate')}</Th>
                <Th>{t('unsavedPaperColDeletion')}</Th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <Tr key={row.id}>
                  <Td data-cell-label={t('m11rColDocument')}>
                    <bdi>{row.fileName}</bdi>
                  </Td>
                  <Td data-cell-label={t('m11rColKind')}>
                    {t(KIND[row.category] ?? 'docCategoryOther')}
                  </Td>
                  <Td data-cell-label={t('m11rColUploadedBy')}>
                    <bdi>{row.uploadedByName ?? '—'}</bdi>
                  </Td>
                  <Td data-cell-label={t('m11rColDate')}>
                    {formatDate(row.createdAt, language)}
                  </Td>
                  {/* Decision 241/5: only a paper left unsaved in a form is deleted, and it says when. */}
                  <Td
                    data-cell-label={t('unsavedPaperColDeletion')}
                    data-ownerless-deletion={row.id}
                  >
                    {row.unsavedPaper === null ? (
                      t('unsavedPaperNeverDeleted')
                    ) : row.unsavedPaper.daysLeft === null ? (
                      t('unsavedPaperKeptByDraft')
                    ) : (
                      <Badge
                        tone={
                          row.unsavedPaper.daysLeft <= URGENT_DAYS
                            ? 'danger'
                            : 'warning'
                        }
                      >
                        {t('m11PaperDaysLeft', {
                          الأيام: formatNumber(
                            row.unsavedPaper.daysLeft,
                            language,
                          ),
                        })}
                      </Badge>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </>
      )}
    </div>
  );
}
