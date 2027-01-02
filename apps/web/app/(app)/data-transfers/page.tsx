'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { consentVersionText } from '../../../lib/pdpl/consent-version';
import { useAuth } from '../../../lib/auth/auth-context';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { ltrIsolate } from '../../../lib/i18n/bidi';
import { formatDate, formatDateTime } from '../../../lib/i18n/format';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../lib/i18n/translations';
import {
  listDataTransfers,
  type DataTransferRow,
} from '../../../lib/rfq/module-6-api';
import { nullableLegalDisplayName } from '../../../lib/i18n/names';
import { ListPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';

const CATEGORY_KEY: Record<string, TranslationKey> = {
  IDENTITY: 'm6DtCatIdentity',
  CONTACT: 'm6DtCatContact',
  INSURANCE_REQUIREMENT: 'm6DtCatRequirement',
  RISK_DESCRIPTION: 'm6DtCatRisk',
  HEALTH: 'm19OiSentHealth',
};

/** What a change of an issued policy carried; a box or a paper the company named is its own words. */
const SENT_KEY: Record<string, TranslationKey> = {
  REQUESTED_COVERAGE: 'm19OiSentRequestedCoverage',
  NEW_BENEFICIARIES: 'm19OiSentNewBeneficiaries',
};

const CHANNEL_KEY: Record<string, TranslationKey> = {
  IN_PERSON: 'consentChannelInPerson',
  PHONE: 'consentChannelPhone',
  SIGNED_FORM: 'consentChannelSignedForm',
};

/**
 * 🔴 MODULE 6 ITEM 3 — THE REGISTER AN INSPECTION READS.
 *
 * One row per send: the recipient company, the purpose, the consent the send relied on, the
 * categories of data, who sent it and when. A row is written ONLY by the send itself, in the
 * same transaction — so this screen has no create button, no edit and no delete, and a request
 * that shows as sent with no row here cannot exist.
 */
export default function DataTransfersPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();
  const [rows, setRows] = useState<DataTransferRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await listDataTransfers());
      setLoadError(null);
    } catch (err) {
      setRows([]);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'm6DtRefusalAct', 'data-transfer.read')
          : actionErrorText(err, t, 'm6DtLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load]);

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <ListPage
        title={t('m6DtTitle')}
        description={t('m6DtDescription')}
        createAction={null}
        list={{
          testId: 'data-transfers',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            t('m6DtCompany'),
            t('m6DtRequest'),
            t('m6DtPurpose'),
            t('m19DtWhatLeft'),
            t('m6DtConsent'),
            t('m6DtWho'),
            t('m6DtWhen'),
          ],
          rows:
            rows === null
              ? null
              : rows.map((row) => ({
                  id: row.id,
                  name: row.customer.legalName,
                  cells: [
                    nullableLegalDisplayName(row.insurer, language) ||
                      t('commonEmptyField'),
                    [
                      row.rfq?.requestNumber,
                      row.application
                        ? t('m6DtApplication', {
                            الرقم: ltrIsolate(
                              `${row.application.serialYear}/${row.application.serialNumber}`,
                            ),
                          })
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · '),
                    row.purpose === 'SHARING_WITH_INSURER'
                      ? t('m6DtPurposeSharing')
                      : row.purpose,
                    /*
                     * Module 19 part 0 item 2 — the LABELS of the boxes that actually left, as
                     * the send recorded them. ⚠️ `?? []`: a row written before this existed, and
                     * a fixture that answers with the old body, carries none — and shows its four
                     * categories exactly as before.
                     */
                    (row?.sentBoxLabels ?? []).length > 0
                      ? t('m19DtBoxes', {
                          العدد: (row.sentBoxLabels ?? []).length,
                          الخانات: (row.sentBoxLabels ?? [])
                            .map((label) =>
                              label in SENT_KEY ? t(SENT_KEY[label]) : label,
                            )
                            .join('، '),
                        })
                      : (row?.dataCategories ?? [])
                          .map((code) =>
                            code in CATEGORY_KEY ? t(CATEGORY_KEY[code]) : code,
                          )
                          .join('، '),
                    t('m6DtConsentCell', {
                      التاريخ: row.consent.grantedAt
                        ? formatDate(row.consent.grantedAt, language)
                        : t('commonEmptyField'),
                      القناة:
                        row.consent.channel &&
                        row.consent.channel in CHANNEL_KEY
                          ? t(CHANNEL_KEY[row.consent.channel])
                          : t('commonEmptyField'),
                      الإصدار: consentVersionText(row.consent.consentTextVersion),
                    }),
                    row.sentByName ?? t('commonEmptyField'),
                    formatDateTime(row.sentAt, language),
                  ],
                })),
          loadError,
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          labels: {
            name: t('m6DtCustomer'),
            action: '',
            empty: t('m6DtEmpty'),
            stripLabel: t('m6DtTitle'),
            terminalStripLabel: t('m6DtTitle'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('m6DtLoading'),
          },
        }}
      />
    </main>
  );
}
