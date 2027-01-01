'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { useMoneyAct } from '../../../components/finance/money-act';
import { ListPage } from '../../../components/templates';
import { Badge, Button, SkeletonList } from '../../../components/ui';
import { CombinedDutyOnRecord } from '../../../components/ui/CombinedDutyOnRecord';
import { DataSharingRequestForm } from '../../../components/pdpl/DataSharingControls';
import { OperationPaperButton } from '../../../components/operation-form/OperationPaperPanel';
import {
  DataSharingFile,
  sharingState,
  type SharingDecided,
} from '../../../components/pdpl/DataSharingFile';
import {
  DataSharingFigures,
  isLate,
} from '../../../components/pdpl/DataSharingFigures';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import {
  loadIndependently,
  namedFailures,
} from '../../../lib/load-independently';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { formatDate } from '../../../lib/i18n/format';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import type { FormTemplate } from '../../../lib/operation-form/operation-form';
import {
  approveDataSharingApproval,
  askAboutDataSharing,
  declineDataSharingApproval,
  getDataSharingApproval,
  getDataSharingChannels,
  getDataSharingForm,
  listDataSharingApprovals,
  sendDataSharingRequest,
  type DataSharingApproval,
  type DataSharingApprovalFile,
  type DataSharingChannels,
  type DataSharingRequest,
} from '../../../lib/pdpl/data-sharing-approval-api';

type Panel =
  | {
      of: 'write';
      before: DataSharingApprovalFile | null;
      form: FormTemplate | null;
    }
  | { of: 'file'; id: string };

/** PRIV-SOP-06 and PRIV-FRM-09: who asked to send what, over which way, and what the officer said. */
export default function DataSharingApprovalsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const mayAsk = hasPermission(user, 'data-sharing.request');
  const mayDecide = hasPermission(user, 'data-sharing.approve');
  const act = useMoneyAct('c1vActFailed');

  const [rows, setRows] = useState<DataSharingApproval[] | null>(null);
  const [channels, setChannels] = useState<DataSharingChannels | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await listDataSharingApprovals());
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusalAnyOf(t, 'dsaRefusalAct', [
              'data-sharing.request',
              'data-sharing.approve',
            ])
          : actionErrorText(err, t, 'dsaLoadError'),
      );
      return;
    }
    // A figure above the list: when it cannot be read, the list still opens.
    await getDataSharingChannels()
      .then(setChannels)
      .catch(() => setChannels(null));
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

  const show = (next: Panel) => {
    act.start();
    setPanel(next);
  };
  async function write(id: string | null) {
    show({ of: 'write', before: null, form: null });
    const { values, failures } = await loadIndependently([
      { key: 'form', label: t('c1vShPartForm'), load: getDataSharingForm },
      ...(id === null
        ? []
        : [
            {
              key: 'before',
              label: t('c1vShPartRequest'),
              load: () => getDataSharingApproval(id),
            },
          ]),
    ]);
    if (failures.length > 0) {
      act.setError(
        t('c1vPartsNotLoaded', { الأجزاء: namedFailures(failures) }),
      );
      return;
    }
    setPanel((now) =>
      now === null
        ? null
        : {
            of: 'write',
            form: values.form as FormTemplate,
            before: (values.before as DataSharingApprovalFile) ?? null,
          },
    );
  }
  const done = (step: () => Promise<unknown>, said: string) =>
    void act.run(async () => {
      await step();
      setPanel(null);
      act.say(said);
      await load();
    });
  const send = (id: string | null, body: DataSharingRequest) =>
    done(() => sendDataSharingRequest(id, body), t('c1vShSent'));
  const decide = (id: string, d: SharingDecided) =>
    done(
      () =>
        d.decision === 'APPROVE'
          ? approveDataSharingApproval(id, {
              ...(d.channel ? { channel: d.channel } : {}),
              ...(d.note ? { note: d.note } : {}),
              ...(d.combinedDutyReason
                ? { combinedDutyReason: d.combinedDutyReason }
                : {}),
            })
          : d.decision === 'REFUSE'
            ? declineDataSharingApproval(id, d.note)
            : askAboutDataSharing(id, d.note),
      t('c1vShSaved'),
    );

  const rowAction = (r: DataSharingApproval) => {
    if (!r.isPending) return undefined;
    if (r.waitsForInformation)
      return mayAsk && r.requestedByMe ? (
        <Button
          size="sm"
          onClick={() => void write(r.id)}
          data-testid="dsa-answer"
        >
          {t('c1vShAnswer')}
        </Button>
      ) : undefined;
    return mayDecide ? (
      <Button
        size="sm"
        onClick={() => show({ of: 'file', id: r.id })}
        data-testid="dsa-decide"
      >
        {t('c1vShDecide')}
      </Button>
    ) : undefined;
  };

  return (
    <main style={pageStackStyle}>
      <ListPage
        title={t('dsaHeading')}
        description={t('dsaIntro')}
        createAction={
          mayAsk ? (
            <Button
              variant="primary"
              onClick={() => void write(null)}
              data-testid="dsa-new"
            >
              {t('dsaRequestButton')}
            </Button>
          ) : null
        }
        above={
          rows && rows.length > 0 ? (
            <DataSharingFigures rows={rows} channels={channels} />
          ) : null
        }
        list={{
          testId: 'data-sharing-approvals',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            t('c1vShColRecipient'),
            t('dsaClassificationLabel'),
            t('dsaChannelLabel'),
            t('dsaColSlaDue'),
            t('dsaColStatus'),
          ],
          rows:
            rows?.map((r) => {
              const state = sharingState(r);
              return {
                id: r.id,
                name: r.description,
                onOpen: () => show({ of: 'file' as const, id: r.id }),
                cells: [
                  r.recipient ?? t('c1vShNoRecipient'),
                  t(ENUM_LABEL.DataClassification[r.classification]),
                  r.isPending && r.noSecureChannelReason !== null
                    ? t('c1vShNoSafeWay')
                    : t(ENUM_LABEL.DataSharingChannel[r.channel]),
                  isLate(r)
                    ? `${formatDate(r.slaDueAt, language)} — ${t('c1vShLate')}`
                    : formatDate(r.slaDueAt, language),
                  <span key="status">
                    <Badge tone={state.tone}>{t(state.key)}</Badge>
                    <CombinedDutyOnRecord
                      act={r.combinedDutyAct}
                      testId={`combined-duty-sharing-${r.id}`}
                    />
                  </span>,
                ],
                action: (
                  <>
                    {rowAction(r)}
                    <OperationPaperButton
                      operation="DATA_SHARING"
                      recordId={r.id}
                      address="/data-sharing-approvals"
                      size="sm"
                    />
                  </>
                ),
              };
            }) ?? null,
          loadError,
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          panel: {
            open: panel !== null,
            heading:
              panel?.of === 'file'
                ? (rows?.find((r) => r.id === panel.id)?.description ?? '')
                : t('c1vShNew'),
            closeLabel: t('commonClose'),
            onClose: () => setPanel(null),
            error: act.error,
            children:
              panel?.of === 'file' ? (
                <DataSharingFile
                  key={panel.id}
                  id={panel.id}
                  mayDecide={mayDecide}
                  combined={user.dutySegregationMode === 'COMBINED'}
                  busy={act.busy}
                  onDecide={(decided) => decide(panel.id, decided)}
                />
              ) : panel?.form ? (
                <DataSharingRequestForm
                  key={panel.before?.id ?? 'new'}
                  template={panel.form}
                  before={panel.before}
                  busy={act.busy}
                  onSend={(body) => send(panel.before?.id ?? null, body)}
                />
              ) : panel && act.error === null ? (
                <SkeletonList rows={5} label={t('commonLoading')} />
              ) : null,
          },
          labels: {
            name: t('dsaDescriptionLabel'),
            action: t('dsaColAction'),
            empty: `${t('dsaNone')} ${mayAsk ? t('c1vShNoneNext') : ''}`.trim(),
            stripLabel: t('dsaHeading'),
            terminalStripLabel: t('dsaHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('dsaLoading'),
          },
        }}
      />
      {act.toast}
    </main>
  );
}
