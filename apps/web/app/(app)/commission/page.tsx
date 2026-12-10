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
import { ApiError } from '../../../lib/auth/api-client';
import {
  Card,
  DateEcho,
  EmptyState,
  ErrorState,
  Hint,
  PageHeader,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../../../components/ui';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import { lineDisplayName } from '../../../lib/i18n/names';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';


function pct(v: string): string {
  const n = Number(v);
  return Number.isFinite(n) ? `${n.toFixed(2)}%` : v;
}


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
        err instanceof ApiError && err.status === 403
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

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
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
      <PageHeader
        title={t('crateHeading')}
        description={t('crateIntro')}
      />

      {canManage ? (
        <form
          onSubmit={submit}
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 'var(--space-3)',
            alignItems: 'end',
            margin: '1rem 0',
          }}
        >
          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            {t('crateInsurerLabel')}
            <select
              aria-label={t('crateInsurerLabel')}
              value={insurerId}
              onChange={(e) => setInsurerId(e.target.value)}
              required
            >
              <option value="">{t('crateSelectInsurer')}</option>
              {insurers.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            {t('crateLineLabel')}
            {/*
              A PICKER, not free text. This was an `<input>` with a placeholder showing a line
              name — and the Arabic placeholder was worded differently from the seeded Arabic name,
              so following it produced a rate on a line nothing could match. The server now
              resolves the line and refuses an unknown one, which would have turned that trap into
              a 422 for anyone who typed. Choosing a CODE removes the guess entirely and is
              language-independent: the label follows the reader, the value does not.
            */}
            <select
              aria-label={t('crateLineLabel')}
              value={insuranceLine}
              onChange={(e) => setInsuranceLine(e.target.value)}
              required
            >
              <option value="">{t('crateLineChoose')}</option>
              {lines.map((l) => (
                <option key={l.id} value={l.code ?? ''}>
                  {language === 'AR' ? l.nameAr : l.nameEn}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            {t('crateRateAria')}
            <input
              value={ratePercent}
              onChange={(e) => setRatePercent(e.target.value)}
              placeholder="15"
              inputMode="decimal"
              required
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            {t('crateVatAria')}
            <input
              value={vatRatePercent}
              onChange={(e) => setVatRatePercent(e.target.value)}
              placeholder="16"
              inputMode="decimal"
            />
          </label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <label htmlFor="crate-effective-from">
              {t('crateEffectiveFromLabel')}
            </label>
            <input
              id="crate-effective-from"
              aria-describedby="crate-effective-from-hint"
              type="date"
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
            />
            <Hint id="crate-effective-from-hint">
              {t('crateEffectiveFromHint')}
            </Hint>
            <DateEcho value={effectiveFrom} />
          </div>
          <button type="submit" disabled={busy}>
            {busy ? t('crateSavingButton') : t('crateOpenWindowButton')}
          </button>
        </form>
      ) : null}
      {formError ? (
        <ErrorState title={formError} />
      ) : null}

      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}

      {rows ? (
        rows.length === 0 ? (
          <EmptyState title={t('crateNone')} />
        ) : (
          <Card padded={false}>
            <Table>
              <thead>
                <tr>
                  <Th>{t('crateInsurerLabel')}</Th>
                  <Th>{t('crateLineLabel')}</Th>
                  <Th numeric>{t('crateColRate')}</Th>
                  <Th numeric>{t('crateColVat')}</Th>
                  <Th>{t('crateEffectiveFromLabel')}</Th>
                  <Th>{t('crateColEffectiveTo')}</Th>
                  <Th>{t('crateColStatus')}</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <Tr key={r.id}>
                    <Td>
                      <bdi>{r.insurerName}</bdi>
                    </Td>
                    <Td>
                      {/*
                        🔴 §3 FINDING 10 — «كل الجدول بالانجليزي». This rendered
                        `insuranceLine`, the STORED ENGLISH catalogue string, at an Arabic reader.
                        ⛔ And the web may NOT look the Arabic up: `lib/i18n/names.ts` records
                        that the 32-row catalogue is behind `GET /insurance-lines`, gated on five
                        codes a commission reader need not hold — so the SERVER sends it now, the
                        shape `/profitability-analysis` already settled. ⚠️ Measured: all 42
                        agreements on the owner's database are mapped to a catalogue row and
                        `InsuranceLine.nameAr` is NOT NULL, so every row can carry a name; the
                        null branch stays and falls back to the stored English rather than
                        inventing one.

                        ⚠️ The insurer's name BESIDE this stays as entered — decision 192/6.
                      */}
                      <bdi>{lineDisplayName(r, language)}</bdi>
                    </Td>
                    <Td numeric>
                      {pct(r.ratePercent)}
                    </Td>
                    <Td numeric>
                      {pct(r.vatRatePercent)}
                    </Td>
                    <Td>{formatDate(r.effectiveFrom, language)}</Td>
                    <Td>
                      {r.effectiveTo ? formatDate(r.effectiveTo, language) : '—'}
                    </Td>
                    <Td>
                      {/* DECISION 157 table ب row ٢-١٣. */}
                      {r.isOpen ? <strong>{t('crateOpen')}</strong> : t('crateStatusClosed')}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </Card>
        )
      ) : loadError ? null : (
        <SkeletonList rows={4} label={t('crateLoading')} />
      )}
    </main>
  );
}
