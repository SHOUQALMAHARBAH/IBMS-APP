'use client';

import { useCallback, useEffect, useState } from 'react';
import { CombinedDutyOnRecord } from '../../../components/ui/CombinedDutyOnRecord';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from '../../../components/ui/CombinedDutyReasonField';
import {
  DATA_CLASSIFICATIONS,
  DATA_SHARING_CHANNELS,
  approveDataSharingApproval,
  createDataSharingApproval,
  declineDataSharingApproval,
  listDataSharingApprovals,
  type DataSharingApproval,
  type DataSharingChannel,
} from '../../../lib/pdpl/data-sharing-approval-api';
import { ApiError } from '../../../lib/auth/api-client';
import {
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../../../components/ui';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasAnyPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { formatDate } from '../../../lib/i18n/format';

const REQUEST_ROLES = [
  'data-sharing.request',
];
const APPROVE_ROLES = [
  'data-sharing.approve',
];


export default function DataSharingApprovalsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const canRequest = hasAnyPermission(user, REQUEST_ROLES);
  const canApprove = hasAnyPermission(user, APPROVE_ROLES);

  const [rows, setRows] = useState<DataSharingApproval[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Part 4 — the combined-duty reason, keyed by record so two rows cannot share one box.
  const [declarations, setDeclarations] = useState<Record<string, string>>({});

  const [description, setDescription] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [classification, setClassification] = useState<string>(DATA_CLASSIFICATIONS[0]);
  const [channel, setChannel] = useState<DataSharingChannel>(
    DATA_SHARING_CHANNELS[0],
  );
  const [isRegulatoryChannel, setIsRegulatoryChannel] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(await listDataSharingApprovals());
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusalAnyOf(t, 'dsaRefusalAct', ['data-sharing.request', 'data-sharing.approve'])
          : actionErrorText(err, t, 'dsaLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'dsaActionError'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    await run(async () => {
      await createDataSharingApproval({
        description: description.trim(),
        vendorId: vendorId.trim() || undefined,
        classification,
        channel,
        isRegulatoryChannel,
      });
      setDescription('');
      setVendorId('');
      setIsRegulatoryChannel(false);
    });
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <PageHeader
        title={t('dsaHeading')}
        description={t('dsaIntro')}
      />

      {actionError ? (
        <ErrorState title={actionError} />
      ) : null}
      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}

      {canRequest ? (
        <form
          onSubmit={(ev) => void submit(ev)}
          style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'flex-end', margin: '0.75rem 0' }}
        >
          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            {t('dsaDescriptionLabel')}
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              minLength={20}
            />
          </label>
          {/*
            MESSAGE 60 §2 — THE LAST TYPED ENTITY IDENTIFIER IN THE PRODUCT.
            This asked for a vendor's uuid, and the only way to get one was to open `/vendors`, open
            the vendor and copy it out of an address bar — which FOUR of the five roles that may
            request a data share cannot do, because `vendor.read` is not among their codes. Owner
            decision 170 widens the ROUTE (`vendor.read` OR `data-sharing.request`) rather than
            granting anybody a code, and the field now displays a NAME and hands back the id.

            The label drops the identifier word from `dsaVendorIdLabel`, which is no longer what is
            being asked for. ⚠️ The ARABIC drops its FIRST word («معرّف المورّد» -> «المورّد») and
            the ENGLISH drops ' ID' from the MIDDLE ('Vendor ID (optional)' -> 'Vendor (optional)'),
            because the English identifier word is not the first and dropping the first would keep
            the ID and lose which thing — message 59's recorded rule, applied rather than re-derived.
          */}
          <EntitySearch
            kind="vendor"
            value={vendorId}
            onChange={setVendorId}
            label={t('dsaVendorLabel')}
          />
          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            {t('dsaClassificationLabel')}
            <select
              value={classification}
              onChange={(e) => setClassification(e.target.value)}
            >
              {DATA_CLASSIFICATIONS.map((c) => (
                <option key={c} value={c}>
                  {t(ENUM_LABEL.DataClassification[c])}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            {t('dsaChannelLabel')}
            <select
              value={channel}
              onChange={(e) =>
                setChannel(e.target.value as DataSharingChannel)
              }
            >
              {DATA_SHARING_CHANNELS.map((c) => (
                <option key={c} value={c}>
                  {t(ENUM_LABEL.DataSharingChannel[c])}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <input
              type="checkbox"
              checked={isRegulatoryChannel}
              onChange={(e) => setIsRegulatoryChannel(e.target.checked)}
            />
            {t('dsaRegulatoryChannelLabel')}
          </label>
          <button type="submit" disabled={busy}>
            {busy ? t('dsaSavingButton') : t('dsaRequestButton')}
          </button>
        </form>
      ) : null}

      {rows ? (
        rows.length === 0 ? (
          <EmptyState title={t('dsaNone')} />
        ) : (
          <Card padded={false}>
            <Table>
              <thead>
                <tr>
                  <Th>{t('dsaDescriptionLabel')}</Th>
                  <Th>{t('dsaClassificationLabel')}</Th>
                  <Th>{t('dsaChannelLabel')}</Th>
                  <Th>{t('dsaColSlaDue')}</Th>
                  <Th>{t('dsaColStatus')}</Th>
                  <Th>{t('dsaColAction')}</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <Tr key={r.id}>
                    <Td>{r.description}</Td>
                    <Td>{t(ENUM_LABEL.DataClassification[r.classification])}</Td>
                    <Td>{t(ENUM_LABEL.DataSharingChannel[r.channel])}</Td>
                    {/* CLOSURE B ITEM 14 — decision 156's one date shape; the slice was
                        both a second shape and the UTC day. */}
                    <Td>{formatDate(r.slaDueAt, language)}</Td>
                    <Td>
                      {/* 🔴 CLOSURE B ITEM 31, AND IT IS ITEM 5's CLASS RATHER THAN A MISSING
                          WORD. `dsaStatusApproved` / `dsaStatusDeclined` / `dsaStatusPending`
                          have been in `translations/pdpl.ts` all along and were rendered
                          NOWHERE — measured: zero references in `app/` or `components/`. So
                          the ratified Arabic sat in the dictionary while this screen printed
                          its own English beside it. ⛔ No new word was written here. */}
                      {t(
                        r.isApproved
                          ? 'dsaStatusApproved'
                          : r.isDeclined
                            ? 'dsaStatusDeclined'
                            : 'dsaStatusPending',
                      )}
                      {/* Part 4 step 5 — in the STATUS cell, because "Approved" is the claim being
                          made and it is only true of a TWO-person decision. Shared renderer. */}
                      <CombinedDutyOnRecord
                        act={r.combinedDutyAct}
                        testId={`combined-duty-sharing-${r.id}`}
                      />
                    </Td>
                    <Td>
                      {canApprove && r.isPending ? (
                        <div style={{ display: 'flex', gap: '0.35rem' }}>
                          {(() => {
                            // Part 4 — the person who performed the first half may complete it themselves in an office
                            // that has declared COMBINED, only by saying why. Every other case is unchanged.
                            const needs = needsCombinedDutyDeclaration({
                              mode: user.dutySegregationMode,
                              makerUserId: r.requestedByUserId,
                              currentUserId: user.id,
                              alreadyDecided: r.approvedByUserId != null,
                            });
                            const declaration = declarations[r.id] ?? '';
                            return (
                              <>
                                {needs ? (
                                  <CombinedDutyReasonField
                                    id={r.id}
                                    value={declaration}
                                    onChange={(next) =>
                                      setDeclarations((prev) => ({ ...prev, [r.id]: next }))
                                    }
                                  />
                                ) : null}
                                <button
                                  type="button"
                                  disabled={busy || (needs && combinedDutyTooShort(declaration))}
                                  onClick={() =>
                                    void run(() =>
                                      approveDataSharingApproval(r.id, needs ? declaration.trim() : undefined),
                                    )
                                  }
                                >
                                  {t('dsaApproveButton')}
                                </button>
                              </>
                            );
                          })()}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void run(() => declineDataSharingApproval(r.id))}
                          >
                            {t('dsaDeclineButton')}
                          </button>
                        </div>
                      ) : (
                        '—'
                      )}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </Card>
        )
      ) : loadError ? null : (
        <SkeletonList rows={4} label={t('dsaLoading')} />
      )}
    </main>
  );
}
