'use client';

import { useLanguage } from '../../lib/i18n/language-context';
import type { CompanyGateDetail } from '../../lib/gate/gate-api';
import { EmptyState, Note, Table, Td, Th, Tr } from '../ui';
import { cgHeadingStyle, cgStackStyle } from './company-gate.styles';

/**
 * MODULE 19 ITEM 10 — what arrived: the company's own form as the office filled it, box by box.
 *
 * ⚠️ `formBoxes ?? []` — a payload written before the field existed is `undefined`, and that must
 * read as «no boxes», not take the page down (third instance of that class, module 6).
 *
 * ⛔ Nothing here is editable. What left the office is what the transfer record says left it; a
 * missing box is asked for from «طلبات المعلومات», and the answer returns to this same request.
 */
export function CompanyRequestPane({ detail }: { detail: CompanyGateDetail }) {
  const { t } = useLanguage();
  const boxes = detail?.formBoxes ?? [];
  const declineReason = detail?.declineReason ?? null;
  const shown = (value: unknown): string => {
    if (value === true) return t('commonYes');
    if (value === false) return t('commonNo');
    if (value === null || value === undefined || value === '') {
      return t('commonEmptyField');
    }
    return String(value);
  };

  return (
    <section style={cgStackStyle} data-testid="company-gate-request">
      {detail.state === 'DECLINED' && declineReason !== null ? (
        <Note tone="neutral" data-gate-declined="">
          {t('m19CoDeclinedBecause', { السبب: declineReason })}
        </Note>
      ) : null}
      <h2 style={cgHeadingStyle}>
        <bdi>{t('m19CoFormTitle', { العنوان: detail?.formTitle ?? '' })}</bdi>
      </h2>
      {boxes.length === 0 ? (
        <EmptyState title={t('m19CoNoBoxes')} />
      ) : (
        <Table data-testid="company-gate-boxes">
          <thead>
            <tr>
              <Th>{t('m19CoBoxLabel')}</Th>
              <Th>{t('m19CoBoxValue')}</Th>
            </tr>
          </thead>
          <tbody>
            {boxes.map((box, index) => (
              <Tr key={`${box.label}-${String(index)}`}>
                <Td>
                  <bdi>{box.label}</bdi>
                </Td>
                <Td>
                  <bdi>{shown(box.value)}</bdi>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </section>
  );
}
