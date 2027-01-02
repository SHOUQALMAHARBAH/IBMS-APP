'use client';

import { useCallback, useEffect, useState } from 'react';
import { isPermissionRefused } from '../../lib/auth/api-client';
import {
  createCommissionAgreement,
  listCommissionAgreements,
  listCommissionInsurers,
  type CommissionAgreement,
  type Insurer,
} from '../../lib/commission/commission-api';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { insurerDisplayName, lineDisplayName } from '../../lib/i18n/names';
import { permissionRefusalAnyOf } from '../../lib/i18n/permission-refusal';
import {
  listInsuranceLines,
  type InsuranceLine,
} from '../../lib/insurer/insurance-line-api';
import { cfLineStyle, cfStackStyle } from '../claim/claim-follow.styles';
import { CommissionRateForm } from '../finance/CommissionRateForm';
import { useMoneyAct } from '../finance/money-act';
import { moneyHeadStyle } from '../finance/money.styles';
import { Badge, Button } from '../ui';
import { Pipeline } from '../ui/Pipeline';
import { offeredRows } from '../../lib/reference/stopped';

/** Any of these opens the table: the api's own list for reading it. */
export const RATE_READS = [
  'commission-rate.read',
  'commission-rate.manage',
  'commission.calculate',
  'commission.reconcile',
] as const;

function pct(v: string): string {
  const n = Number(v);
  return Number.isFinite(n) ? `${n.toFixed(2)}%` : v;
}

/**
 * MODULE 9 item 11 — the rates table. A rate is changed by a new dated window and never in place (owner
 * decision 205): the form shows the one in force and says that it stays as it is for what it governed.
 */
const sameLine = (
  rate: Parameters<typeof lineDisplayName>[0],
  line: InsuranceLine,
): boolean =>
  lineDisplayName(rate, 'EN').trim().toLowerCase() ===
  line.nameEn.trim().toLowerCase();

export function RatesTab({
  canManage,
  opened,
  onOpened,
}: {
  canManage: boolean;
  /** The form is open; «وثائق بلا نسبة» opens it too. */
  opened: boolean;
  onOpened: (open: boolean) => void;
}) {
  const { t, language } = useLanguage();
  const [rows, setRows] = useState<CommissionAgreement[] | null>(null);
  const [insurers, setInsurers] = useState<Insurer[]>([]);
  const [lines, setLines] = useState<InsuranceLine[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [insurerId, setInsurerId] = useState('');
  const [insuranceLine, setInsuranceLine] = useState('');
  const [ratePercent, setRatePercent] = useState('');
  const [vatRatePercent, setVatRatePercent] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const act = useMoneyAct('crateOpenError');

  const load = useCallback(async () => {
    try {
      const [rates, companies, catalogue] = await Promise.all([
        listCommissionAgreements(),
        // Only the form needs these two, and whoever may not read them may not write a rate either.
        listCommissionInsurers().catch(() => [] as Insurer[]),
        listInsuranceLines(true).catch(() => [] as InsuranceLine[]),
      ]);
      setRows(rates);
      setInsurers(companies);
      // Standard lines only: the api finds a rate's line by its code, and an office's own line has none.
      // One the provider stopped stays where a rate stands on it, so that the rate can still change.
      setLines(
        offeredRows(catalogue, (l) =>
          rates.some((r) => r.isOpen && sameLine(r, l)),
        ).filter((l) => l.isStandard && l.code !== null),
      );
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusalAnyOf(t, 'crateRefusalAct', [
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
    void (async () => {
      await load();
    })();
  }, [load]);

  const line = lines.find((l) => l.code === insuranceLine) ?? null;
  const inForce =
    rows?.find(
      (r) =>
        r.isOpen &&
        r.insurerId === insurerId &&
        line !== null &&
        sameLine(r, line),
    ) ?? null;

  const submit = () =>
    void act.run(async () => {
      await createCommissionAgreement({
        insurerId: insurerId.trim(),
        insuranceLine: insuranceLine.trim(),
        ratePercent: ratePercent.trim(),
        ...(vatRatePercent.trim()
          ? { vatRatePercent: vatRatePercent.trim() }
          : {}),
        ...(effectiveFrom ? { effectiveFrom } : {}),
      });
      setInsuranceLine('');
      setRatePercent('');
      setVatRatePercent('');
      setEffectiveFrom('');
      onOpened(false);
      act.say(t('m9cRateDone'));
      await load();
    });

  return (
    <div style={cfStackStyle}>
      <div style={moneyHeadStyle}>
        <p style={cfLineStyle}>{t('crateIntro')}</p>
        {canManage ? (
          <Button
            variant="primary"
            onClick={() => {
              act.start();
              onOpened(true);
            }}
            data-testid="commission-rate-new"
          >
            {t('crateOpenWindowButton')}
          </Button>
        ) : null}
      </div>
      <Pipeline
        testId="commission-rates"
        stages={[]}
        columns={[
          t('crateLineLabel'),
          t('crateColRate'),
          t('crateColVat'),
          t('crateEffectiveFromLabel'),
          t('crateColEffectiveTo'),
          t('crateColStatus'),
        ]}
        rows={
          rows?.map((r) => ({
            id: r.id,
            name: insurerDisplayName(
              { name: r.insurerName, nameAr: r.insurerNameAr },
              language,
            ),
            cells: [
              <bdi key="line">{lineDisplayName(r, language)}</bdi>,
              pct(r.ratePercent),
              pct(r.vatRatePercent),
              formatDate(r.effectiveFrom, language),
              r.effectiveTo
                ? formatDate(r.effectiveTo, language)
                : t('commonEmptyField'),
              r.isOpen ? (
                <Badge key="status" tone="success">
                  {t('crateOpen')}
                </Badge>
              ) : (
                t('crateStatusClosed')
              ),
            ],
          })) ?? null
        }
        loadError={loadError}
        page={0}
        pageSize={rows?.length ?? 0}
        total={rows?.length ?? 0}
        onPageChange={() => undefined}
        panel={{
          open: canManage && opened,
          heading: t('crateOpenWindowButton'),
          closeLabel: t('commonClose'),
          onClose: () => onOpened(false),
          error: act.error,
          children: (
            <CommissionRateForm
              insurers={insurers}
              lines={lines}
              insurerId={insurerId}
              onInsurerId={setInsurerId}
              insuranceLine={insuranceLine}
              onInsuranceLine={setInsuranceLine}
              inForce={
                insurerId && line
                  ? inForce
                    ? t('m9cRateBeforeLine', {
                        النسبة: pct(inForce.ratePercent),
                        التاريخ: formatDate(inForce.effectiveFrom, language),
                        الضريبة: pct(inForce.vatRatePercent),
                      })
                    : t('m9cRateBeforeNone')
                  : null
              }
              ratePercent={ratePercent}
              onRatePercent={setRatePercent}
              vatRatePercent={vatRatePercent}
              onVatRatePercent={setVatRatePercent}
              effectiveFrom={effectiveFrom}
              onEffectiveFrom={setEffectiveFrom}
              busy={act.busy}
              onSubmit={submit}
            />
          ),
        }}
        labels={{
          name: t('crateInsurerLabel'),
          empty: t('crateNone'),
          stripLabel: t('crateHeading'),
          terminalStripLabel: t('crateHeading'),
          stageStates: {
            done: t('commonStageDone'),
            current: t('commonStageCurrent'),
            todo: t('commonStageTodo'),
          },
          busy: t('crateLoading'),
        }}
      />
      {act.toast}
    </div>
  );
}
