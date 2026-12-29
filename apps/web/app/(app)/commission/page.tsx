'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  createCommissionAgreement,
  listCommissionAgreements,
  listCommissionInsurers,
  type CommissionAgreement,
  type Insurer,
} from '../../../lib/commission/commission-api';
import {
  listInsuranceLines,
  type InsuranceLine,
} from '../../../lib/insurer/insurance-line-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { Button, ErrorState } from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import { CommissionRateForm } from '../../../components/finance/CommissionRateForm';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { insurerDisplayName } from '../../../lib/i18n/names';
import { formatDate } from '../../../lib/i18n/format';
import { lineDisplayName } from '../../../lib/i18n/names';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';


function pct(v: string): string {
  const n = Number(v);
  return Number.isFinite(n) ? `${n.toFixed(2)}%` : v;
}


/**
 * ⛔ A rate already recorded is SHOWN and never edited from here (owner decision 205, ruling 3): the edit
 * is recorded in module 7's paper and not built, and commission stays locked until module 9.
 */
export default function CommissionRatesPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const canManage =
    !!user &&
    hasPermission(user, 'commission-rate.manage');

  const [rows, setRows] = useState<CommissionAgreement[] | null>(null);
  const [insurers, setInsurers] = useState<Insurer[]>([]);
  const [lines, setLines] = useState<InsuranceLine[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [insurerId, setInsurerId] = useState('');
  const [insuranceLine, setInsuranceLine] = useState('');
  const [ratePercent, setRatePercent] = useState('');
  const [vatRatePercent, setVatRatePercent] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [panelOpen, setPanelOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [ags, ins, lns] = await Promise.all([
        listCommissionAgreements(),
        listCommissionInsurers().catch(() => [] as Insurer[]),
        // Swallowed like the insurer list above: a reader without `insurer.read` still sees the
        // rate table, just without a picker to add one — which is correct, because they cannot
        // add one anyway.
        listInsuranceLines().catch(() => [] as InsuranceLine[]),
      ]);
      setRows(ags);
      setInsurers(ins);
      // Standard lines only. The API resolves a rate's line from a CODE, and an office addition
      // has none by design — offering one here would render a choice the server must refuse.
      // Recorded as the follow-up that makes office lines reachable on this table.
      setLines(lns.filter((l) => l.isStandard && l.code !== null));
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        isPermissionRefused(err)
          ? // OWNER DECISION 167/7 — ANY of these codes opens this table, so the refusal must say
            // so: naming the manage code alone would tell a reader to ask for the right to CHANGE
            // a rate when the right to READ one is what they need.
            //
            // 🔴 AND THE TWO FINANCE CODES JOINED THE LIST under decision 192/7 (closure B item
            // 39). The refusal lists every code the ROUTE accepts, or it sends a reader to ask
            // for a code they do not need — which is the same defect one direction over.
            permissionRefusalAnyOf(t, 'crateRefusalAct', [
              'commission-rate.read',
              'commission-rate.manage',
              'commission.calculate',
              'commission.reconcile',
            ])
          : actionErrorText(err, t, 'crateLoadError'),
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

  /*
   * ⚠️ NO `FormEvent`: `components/ui/Form.tsx` prevents the browser's submit for every submit
   * now, so a handler taking an event only to prevent it is a handler the next caller writes
   * without one — which three shipped screens already had.
   */
  async function submit() {
    setBusy(true);
    setFormError(null);
    try {
      await createCommissionAgreement({
        insurerId: insurerId.trim(),
        insuranceLine: insuranceLine.trim(),
        ratePercent: ratePercent.trim(),
        ...(vatRatePercent.trim() ? { vatRatePercent: vatRatePercent.trim() } : {}),
        ...(effectiveFrom ? { effectiveFrom } : {}),
      });
      setInsuranceLine('');
      setRatePercent('');
      setVatRatePercent('');
      setEffectiveFrom('');
      setPanelOpen(false);
      await load();
    } catch (err) {
      setFormError(
        actionErrorText(err, t, 'crateOpenError'),
      );
    } finally {
      setBusy(false);
    }
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      {/*
        * `ListPage` — owner decision 195 ruling 1, on a STAGE-LESS rate register.
        *
        * ## 🔴 THE FORM WAS FIVE CONTROLS IN A WRAPPING FLEX ROW, ABOVE THE REGISTER
        *
        * Every one of them declared its own `flexDirection: 'column'` label stack, which is the
        * defect `FilterBar`'s own header says a flex row cannot fix: each child sizes itself, so a
        * two-line label makes its neighbour ride high and the row breaks into ragged lines. And it
        * sat above the table — so a manager opening this screen to READ the rates met the form for
        * opening a new window. ⟶ The register first, «فتح نافذة» in the row panel.
        *
        * ⚠️ AND IT WAS A BARE `<form>` WITH THREE `required` CONTROLS, so an empty submit handed a
        * manager «Please fill out this field» in English on the screen that sets what the office
        * earns.
        *
        * ⛔ AND HER WALK'S SECOND QUESTION IS ANSWERED BY THE GATE, NOT BY COPY. «هو هذا للعرض ولا
        * بيقدر الشخص يعدل عليه؟» — the create control exists only for a holder of
        * `commission-rate.manage`, which decision 167/7 made BRANCH_DEPARTMENT_MANAGER's alone, so
        * a compliance officer sees the register and no control. That IS the answer: the screen
        * shows what this reader can do rather than describing it.
        */}
      <ListPage
        title={t('crateHeading')}
        description={t('crateIntro')}
        createAction={
          canManage ? (
            <Button
              onClick={() => setPanelOpen(true)}
              data-testid="commission-rate-new"
            >
              {t('crateOpenWindowButton')}
            </Button>
          ) : null
        }
        above={formError ? <ErrorState title={formError} /> : null}
        list={{
          testId: 'commission-rates',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            t('crateLineLabel'),
            t('crateColRate'),
            t('crateColVat'),
            t('crateEffectiveFromLabel'),
            t('crateColEffectiveTo'),
            t('crateColStatus'),
          ],
          rows:
            rows === null
              ? null
              : rows.map((r) => ({
                  id: r.id,
                  /* ⛔ THE INSURER'S NAME AS ENTERED — decision 192 ruling 6. `Pipeline` wraps it
                     in its own `<bdi>`, which is the bidi boundary this cell needed. */
                  /*
                   * 🔴 WALK FINDINGS F6 AND M15, PATTERN ن٦ — «أسماء الشركات إنجليزية
                   * («Manara Insurance (demo)» · «Jordan Insurance Company»)».
                   *
                   * ⚠️ THE ARABIC NAME WAS NEVER MISSING FROM THE DATA: every demo insurer
                   * carries `legalNameAr`. This payload simply had no field to carry it, so the
                   * screen printed the Latin name because it was the only one it had. ⟶ The api
                   * sends `insurerNameAr` from `resolveInsurerNamePair` now, and the resolver
                   * nine other screens already use picks the reader's own.
                   */
                  name: insurerDisplayName(
                    { name: r.insurerName, nameAr: r.insurerNameAr },
                    language,
                  ),
                  cells: [
                    /*
                      🔴 §3 FINDING 10 — «كل الجدول بالانجليزي». This rendered `insuranceLine`,
                      the STORED ENGLISH catalogue string, at an Arabic reader. ⛔ And the web may
                      NOT look the Arabic up: `lib/i18n/names.ts` records that the 32-row catalogue
                      is behind `GET /insurance-lines`, gated on five codes a commission reader
                      need not hold — so the SERVER sends it now, the shape
                      `/profitability-analysis` already settled. ⚠️ Measured: all 42 agreements on
                      the owner's database are mapped to a catalogue row and `InsuranceLine.nameAr`
                      is NOT NULL, so every row can carry a name; the null branch stays and falls
                      back to the stored English rather than inventing one.
                    */
                    <bdi key="line">{lineDisplayName(r, language)}</bdi>,
                    pct(r.ratePercent),
                    pct(r.vatRatePercent),
                    formatDate(r.effectiveFrom, language),
                    r.effectiveTo
                      ? formatDate(r.effectiveTo, language)
                      : t('commonEmptyField'),
                    /* DECISION 157 table ب row ٢-١٣. */
                    r.isOpen ? (
                      <strong key="status">{t('crateOpen')}</strong>
                    ) : (
                      t('crateStatusClosed')
                    ),
                  ],
                })),
          loadError,
          /* ⚠️ ONE PAGE, STATED: `GET /commission-rates` returns the array. */
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          panel: {
            open: panelOpen,
            heading: t('crateOpenWindowButton'),
            closeLabel: t('commonClose'),
            onClose: () => setPanelOpen(false),
            children: (
              <CommissionRateForm
                insurers={insurers}
                lines={lines}
                insurerId={insurerId}
                onInsurerId={setInsurerId}
                insuranceLine={insuranceLine}
                onInsuranceLine={setInsuranceLine}
                ratePercent={ratePercent}
                onRatePercent={setRatePercent}
                vatRatePercent={vatRatePercent}
                onVatRatePercent={setVatRatePercent}
                effectiveFrom={effectiveFrom}
                onEffectiveFrom={setEffectiveFrom}
                busy={busy}
                onSubmit={() => void submit()}
              />
            ),
          },
          labels: {
            name: t('crateInsurerLabel'),
            /* ⛔ NO `stage`, NO `daysInStage` AND NO `action`: a rate window is open or closed —
               which the status column carries — and a window is closed by OPENING the next one,
               so there is no act on a row for an action column to hold. */
            empty: t('crateNone'),
            stripLabel: t('crateHeading'),
            terminalStripLabel: t('crateHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('crateLoading'),
          },
        }}
      />
    </main>
  );
}
