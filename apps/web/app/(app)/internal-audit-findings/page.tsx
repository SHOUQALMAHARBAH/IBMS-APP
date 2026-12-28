'use client';

import { useCallback, useEffect, useState } from 'react';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
/*
 * ⚠️ THE TWO WRITE CALLS MOVED WITH THE CONTROLS THAT MAKE THEM —
 * `closeInternalAuditFinding` and `recordInternalAuditFindingRemediation` are
 * `AuditFindingControls`' imports now.
 */
import {
  createInternalAuditFinding,
  listInternalAuditFindings,
  type InternalAuditFinding,
} from '../../../lib/compliance-risk/internal-audit-finding-api';
import { ApiError } from '../../../lib/auth/api-client';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { Button, ErrorState } from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import {
  AuditFindingActions,
  NewAuditFindingForm,
} from '../../../components/compliance/AuditFindingControls';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasAnyPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';

const RECORD_ROLE = [
  'internal-audit.record',
];
const CLOSE_ROLE = [
  'internal-audit.close',
];



export default function InternalAuditFindingsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const canRecord = hasAnyPermission(user, RECORD_ROLE);
  const canClose = hasAnyPermission(user, CLOSE_ROLE);

  const [findings, setFindings] = useState<InternalAuditFinding[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [auditPeriodLabel, setAuditPeriodLabel] = useState('');
  /*
   * 🔴 §3 FINDING 8 — *«فترة التدقيق ما بتطلع تاريخ بكون هيك شكلها 2026-H2 و مش مفهوم بالزبط شو
   * يسجل الموظف»*. The period was ONE free-text box, and measured on her own database all eight
   * rows carried the exact string `2026-H2`. It is two dates now, which is what a period is.
   */
  const [auditPeriodStart, setAuditPeriodStart] = useState('');
  const [auditPeriodEnd, setAuditPeriodEnd] = useState('');
  const [finding, setFinding] = useState('');
  const [remediationDrafts, setRemediationDrafts] = useState<Record<string, string>>({});
  const [panelOpen, setPanelOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setFindings(await listInternalAuditFindings());
      setLoadError(null);
    } catch (err) {
      setFindings(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusalAnyOf(t, 'iafRefusalAct', ['internal-audit.record', 'internal-audit.close'])
          : actionErrorText(err, t, 'iafLoadError'),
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
      setActionError(actionErrorText(err, t, 'iafActionError'));
    } finally {
      setBusy(false);
    }
  }

  /*
   * ⚠️ NO `FormEvent` ANY MORE, and that is the `Form` fix arriving. It existed only to
   * `preventDefault()` — and `components/ui/Form.tsx` now prevents the browser's submit for every
   * submit, which is where the duty belongs: a handler that takes an event it must remember to
   * prevent is a handler the next caller writes without one. (Three shipped screens already had.)
   */
  async function submit() {
    await run(async () => {
      await createInternalAuditFinding({
        auditPeriodLabel,
        /*
         * ⚠️ BOTH OR NEITHER, which the api refuses by name and the database by CHECK. Sent
         * together or not at all — a half-period would make the table's own branch render half
         * a range.
         */
        ...(auditPeriodStart && auditPeriodEnd
          ? { auditPeriodStart, auditPeriodEnd }
          : {}),
        finding,
      });
      setAuditPeriodLabel('');
      setFinding('');
      setPanelOpen(false);
    });
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      {/*
        * `ListPage` — owner decision 195 ruling 1, on a STAGE-LESS register.
        *
        * ## 🔴 THE RECORD FORM WAS THE FIRST THING IN THE VIEWPORT — FOUR CONTROLS OF IT
        *
        * A bare `<form>` with four `<label>`-wrapped inputs above the table it writes to, so an
        * auditor opening this screen to READ the findings met the form for adding one. ⟶ The
        * register comes first and «تسجيل نتيجة تدقيق» opens the form in the row panel.
        *
        * ⚠️ AND IT WAS A BARE `<form>` WITH `required` ON ALL FOUR, so an empty submit handed the
        * reader «Please fill out this field» — in English, on a compliance register. `Form` names
        * each field in the reader's own language now.
        *
        * ## ⚠️ THE REMEDIATION BOX AND THE CLOSE ARE THE ROW'S ACTION COLUMN
        *
        * They already were, in a hand-built column stack with a `minWidth: 16rem` of its own. The
        * stack is `Pipeline`'s now and the spacing is declared once.
        */}
      <ListPage
        title={t('iafHeading')}
        description={t('iafIntro')}
        createAction={
          canRecord ? (
            <Button onClick={() => setPanelOpen(true)} data-testid="iaf-new">
              {t('iafRecordButton')}
            </Button>
          ) : null
        }
        above={actionError ? <ErrorState title={actionError} /> : null}
        list={{
          testId: 'internal-audit-findings',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            t('iafColFinding'),
            t('iafColRemediation'),
            t('iafColStatus'),
          ],
          rows:
            findings === null
              ? null
              : findings.map((f) => ({
                  id: f.id,
                  /*
                   * 🔴 §3 FINDING 8 — THE DATES WHERE THEY EXIST, THE LABEL WHERE THEY DO NOT.
                   * ⛔ Never a derived range for an old row: `2026-H2` cannot be turned into dates
                   * without guessing the office's fiscal calendar, and an invented period on an
                   * audit record is worse than the identifier it replaced. ⚠️ And both dates go
                   * through `formatDate`, so the screen whose complaint was «ما بتطلع تاريخ» does
                   * not answer it with an ISO slice.
                   */
                  name:
                    f.auditPeriodStart && f.auditPeriodEnd
                      ? t('iafAuditPeriodRange', {
                          from: formatDate(f.auditPeriodStart, language),
                          to: formatDate(f.auditPeriodEnd, language),
                        })
                      : f.auditPeriodLabel,
                  cells: [
                    f.finding,
                    f.remediationAction ?? t('commonEmptyField'),
                    t(ENUM_LABEL.TransactionMonitoringStatus[f.status]),
                  ],
                  action: (
                    <AuditFindingActions
                      finding={f}
                      draft={remediationDrafts[f.id]}
                      onDraft={(value) =>
                        setRemediationDrafts((d) => ({ ...d, [f.id]: value }))
                      }
                      busy={busy}
                      canRecord={canRecord}
                      canClose={canClose}
                      run={run}
                    />
                  ),
                })),
          loadError,
          /* ⚠️ ONE PAGE, STATED: `GET /internal-audit-findings` returns the array. */
          page: 0,
          pageSize: findings?.length ?? 0,
          total: findings?.length ?? 0,
          onPageChange: () => undefined,
          panel: {
            open: panelOpen,
            heading: t('iafRecordButton'),
            closeLabel: t('commonClose'),
            onClose: () => setPanelOpen(false),
            children: (
              <NewAuditFindingForm
                auditPeriodLabel={auditPeriodLabel}
                onAuditPeriodLabel={setAuditPeriodLabel}
                auditPeriodStart={auditPeriodStart}
                onAuditPeriodStart={setAuditPeriodStart}
                auditPeriodEnd={auditPeriodEnd}
                onAuditPeriodEnd={setAuditPeriodEnd}
                finding={finding}
                onFinding={setFinding}
                busy={busy}
                onSubmit={() => void submit()}
              />
            ),
          },
          labels: {
            name: t('iafAuditPeriodLabel'),
            /* ⛔ NO `stage` AND NO `daysInStage`: a finding is open or closed, which the status
               column already carries, and nothing records when it entered either state. */
            action: t('iafColAction'),
            empty: t('iafNone'),
            stripLabel: t('iafHeading'),
            terminalStripLabel: t('iafHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('iafLoading'),
          },
        }}
      />
    </main>
  );
}
