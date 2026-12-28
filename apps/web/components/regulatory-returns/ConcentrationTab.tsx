'use client';

import { useCallback, useState } from 'react';
import { permissionRefusalAnyOf } from '../../lib/i18n/permission-refusal';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import {
  formatDateTimeToMinute,
  formatMoney,
  formatNumber,
} from '../../lib/i18n/format';
import { legalDisplayName } from '../../lib/i18n/names';
import {
  getConcentration,
  saveConcentrationThreshold,
  writeConcentrationReason,
  type Concentration,
} from '../../lib/regulatory-returns/regulatory-returns-api';
import {
  Button,
  EmptyState,
  Field,
  Form,
  Note,
  SidePanel,
  SkeletonList,
  Table,
  Td,
  Th,
  TextArea,
  TextInput,
  Tr,
} from '../ui';
import { Ltr } from '../ui/Ltr';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfNarrowFieldStyle,
  cfQuietStyle,
  cfRowStyle,
} from '../claim/claim-follow.styles';
import { brPanelStackStyle } from '../broker-relations/broker-relations.styles';
import {
  rrNameCellStyle,
  rrPreStyle,
  rrSectionStyle,
  rrToolbarStyle,
} from './regulatory-returns.styles';
import {
  LoadFailed,
  ShowAllButton,
  YearSelect,
  percentText,
  useShownRows,
  useTabData,
  type TabRefusal,
} from './shared';

/*
 * MODULE 12 item 10 — how many insurers the office dealt with in a year, and each one's share
 * (art. 15/م).
 *
 * ⚠️ THE PERCENTAGE IS THE OFFICE'S OWN. The instructions give none, the screen says so, and
 * until the office sets one nothing is judged concentrated.
 */

const FIRST_ROWS = 8;
type Panel = 'reason' | 'threshold' | null;

const refusal: TabRefusal = (t) =>
  permissionRefusalAnyOf(t, 'm12cRefusalConcentration', [
    'brokerage-statement.read',
    'brokerage-statement.manage',
  ]);

export function ConcentrationTab({ canManage }: { canManage: boolean }) {
  const { t, language } = useLanguage();
  const [year, setYear] = useState<number | undefined>(undefined);
  const fetcher = useCallback(() => getConcentration(year), [year]);
  const { data, error, reload } = useTabData<Concentration>(fetcher, refusal);

  const [panel, setPanel] = useState<Panel>(null);
  const [reason, setReason] = useState('');
  const [percent, setPercent] = useState('');
  const [panelError, setPanelError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const rows = useShownRows(data?.insurers ?? [], FIRST_ROWS);

  if (error) {
    return (
      <LoadFailed
        message={error}
        onRetry={() => void reload()}
        testId="rr-concentration-error"
      />
    );
  }
  if (data === null) {
    return <SkeletonList rows={4} label={t('commonLoading')} />;
  }

  const view = data;
  const pct = (value: number) => percentText(value, language);

  function open(next: Exclude<Panel, null>) {
    setPanel(next);
    setPanelError(null);
    setMessage(null);
    setReason('');
    setPercent(
      view.thresholdPercent === null ? '' : String(view.thresholdPercent),
    );
  }

  async function act(run: () => Promise<unknown>) {
    setBusy(true);
    setPanelError(null);
    try {
      await run();
      // What is judged changes with the percentage and with a reason: the tab is read again.
      await reload();
      setPanel(null);
      setMessage(t('m12cSaved'));
    } catch (err) {
      setPanelError(actionErrorText(err, t, 'm12cActionError'));
    } finally {
      setBusy(false);
    }
  }

  const writtenAgainst = (r: Concentration['reasons'][number]) =>
    [
      t('m12cAgainstCount', { العدد: r.insurerCountAtWriting }),
      r.topSharePercentAtWriting === null
        ? null
        : t('m12cAgainstTop', { النسبة: pct(r.topSharePercentAtWriting) }),
      r.thresholdPercentAtWriting === null
        ? t('m12cAgainstNoThreshold')
        : t('m12cAgainstThreshold', {
            النسبة: pct(r.thresholdPercentAtWriting),
          }),
    ]
      .filter((part): part is string => part !== null)
      .map((part) => <li key={part}>{part}</li>);

  return (
    <div style={brPanelStackStyle} data-testid="rr-concentration">
      <div style={rrToolbarStyle}>
        <YearSelect
          years={view.years}
          value={view.year}
          onChange={(next) => {
            setMessage(null);
            setYear(next);
          }}
          testId="rr-concentration-year"
        />
        {canManage ? (
          <div style={cfRowStyle}>
            <Button
              variant="secondary"
              onClick={() => open('threshold')}
              data-testid="rr-threshold-open"
            >
              {t('m12cSetThreshold')}
            </Button>
            <Button
              variant="primary"
              onClick={() => open('reason')}
              data-testid="rr-reason-open"
            >
              {t('m12cWriteReason')}
            </Button>
          </div>
        ) : null}
      </div>
      {message ? (
        <Note tone="info" role="status" data-testid="rr-concentration-message">
          {message}
        </Note>
      ) : null}

      <p style={cfLineStyle} data-testid="rr-insurer-count">
        {t('m12cDealtWith', {
          السنة: view.year,
          العدد: view.insurerCount,
        })}
      </p>
      {view.fewerThanThree ? (
        <Note tone="warning" data-testid="rr-fewer-than-three">
          {t('m12cFewerThanThree')}
        </Note>
      ) : null}
      <p style={cfLineStyle} data-testid="rr-threshold">
        {view.thresholdPercent === null
          ? t('m12cThresholdNone')
          : t('m12cThresholdOwn', { النسبة: pct(view.thresholdPercent) })}
      </p>
      {view.concentrated &&
      view.topSharePercent !== null &&
      view.thresholdPercent !== null ? (
        <Note tone="warning" data-testid="rr-concentrated">
          {t('m12cConcentrated', {
            الحصة: pct(view.topSharePercent),
            النسبة: pct(view.thresholdPercent),
          })}
        </Note>
      ) : null}
      {view.reasonsAsked ? (
        <Note tone="warning" data-testid="rr-reasons-asked">
          {t('m12cReasonsAsked', { السنة: view.year })}{' '}
          {canManage ? null : t('m12cReasonsAskedReader')}
        </Note>
      ) : null}

      <section style={rrSectionStyle} data-testid="rr-shares">
        <h3 style={cfHeadingStyle}>{t('m12cSharesHeading')}</h3>
        {view.insurers.length === 0 ? (
          <EmptyState
            title={t('m12cSharesEmpty')}
            description={t('m12cSharesEmptyNext')}
            data-testid="rr-shares-empty"
          />
        ) : (
          <>
            <Table data-pipeline-table="rr-shares">
              <thead>
                <Tr>
                  <Th>{t('m12cColInsurer')}</Th>
                  <Th>{t('m12cColContracts')}</Th>
                  <Th>{t('m12cColPremium')}</Th>
                  <Th>{t('m12cColShare')}</Th>
                </Tr>
              </thead>
              <tbody>
                {rows.shown.map((row) => (
                  <Tr key={row.insurerId} data-share-row={row.insurerId}>
                    <Td style={rrNameCellStyle}>
                      <bdi>
                        {legalDisplayName(
                          {
                            legalName: row.insurerName,
                            legalNameAr: row.insurerNameAr,
                          },
                          language,
                        )}
                      </bdi>
                    </Td>
                    <Td data-cell-label={t('m12cColContracts')}>
                      <Ltr>{formatNumber(row.contracts, language)}</Ltr>
                    </Td>
                    <Td data-cell-label={t('m12cColPremium')}>
                      <Ltr>{formatMoney(row.premium, language)}</Ltr>
                    </Td>
                    <Td data-cell-label={t('m12cColShare')}>
                      {row.sharePercent === null
                        ? t('m12cNoShare')
                        : pct(row.sharePercent)}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <ShowAllButton
              total={view.insurers.length}
              all={rows.all}
              hidden={rows.hidden}
              onToggle={() => rows.setAll(!rows.all)}
              testId="rr-shares-all"
            />
          </>
        )}
      </section>

      <section style={rrSectionStyle} data-testid="rr-reasons">
        <h3 style={cfHeadingStyle}>{t('m12cReasonsHeading')}</h3>
        {view.reasons.length === 0 ? (
          <p style={cfQuietStyle} data-testid="rr-reasons-none">
            {t('m12cReasonsNone')}
          </p>
        ) : (
          <ul style={cfListStyle}>
            {view.reasons.map((r) => (
              <li key={r.id} style={cfCardStyle} data-reason={r.id}>
                <p style={rrPreStyle}>
                  <bdi>{r.reason}</bdi>
                </p>
                <p style={cfQuietStyle}>
                  {t('m12cWrittenBy', {
                    الاسم: r.writtenByName ?? t('m12cUnknownPerson'),
                    الوقت: formatDateTimeToMinute(r.writtenAt, language),
                  })}
                </p>
                <div style={cfQuietStyle}>
                  {t('m12cAgainstHeading')}
                  <ul>{writtenAgainst(r)}</ul>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <SidePanel
        open={panel !== null}
        heading={t(
          panel === 'threshold' ? 'm12cSetThreshold' : 'm12cWriteReason',
        )}
        closeLabel={t('commonClose')}
        onClose={() => setPanel(null)}
        testId="rr-concentration-panel"
        error={panelError}
      >
        {panel === null ? null : panel === 'reason' ? (
          <Form
            labels={{ reason: t('m12cReasonLabel') }}
            style={cfFormStyle}
            onValidSubmit={() =>
              void act(() =>
                writeConcentrationReason({
                  year: view.year,
                  reason: reason.trim(),
                }),
              )
            }
          >
            <p style={cfQuietStyle}>
              {t('m12cReasonFor', { السنة: view.year })}
            </p>
            <Field
              label={t('m12cReasonLabel')}
              name="reason"
              required
              hint={t('m12cReasonHint')}
            >
              {(props) => (
                <TextArea
                  {...props}
                  name="reason"
                  dir="auto"
                  required
                  minLength={10}
                  maxLength={2000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  data-testid="rr-field-reason"
                />
              )}
            </Field>
            <div data-act-submit="">
              <Button
                type="submit"
                variant="primary"
                loading={busy}
                data-testid="rr-reason-save"
              >
                {t('commonSave')}
              </Button>
            </div>
          </Form>
        ) : (
          <Form
            labels={{ percent: t('m12cThresholdLabel') }}
            style={cfFormStyle}
            onValidSubmit={() =>
              void act(() => saveConcentrationThreshold(percent.trim()))
            }
          >
            <Note tone="info">{t('m12cThresholdOwnHint')}</Note>
            <Field
              label={t('m12cThresholdLabel')}
              name="percent"
              required
              hint={t('m12cThresholdHint')}
              style={cfNarrowFieldStyle}
            >
              {(props) => (
                <TextInput
                  {...props}
                  name="percent"
                  type="number"
                  inputMode="decimal"
                  dir="ltr"
                  required
                  min={1}
                  max={100}
                  step="any"
                  value={percent}
                  onChange={(e) => setPercent(e.target.value)}
                  data-testid="rr-field-percent"
                />
              )}
            </Field>
            <div style={cfRowStyle} data-act-submit="">
              <Button
                type="submit"
                variant="primary"
                loading={busy}
                data-testid="rr-threshold-save"
              >
                {t('commonSave')}
              </Button>
              {view.thresholdPercent === null ? null : (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() =>
                    void act(() => saveConcentrationThreshold(null))
                  }
                  data-testid="rr-threshold-clear"
                >
                  {t('m12cClearThreshold')}
                </Button>
              )}
            </div>
          </Form>
        )}
      </SidePanel>
    </div>
  );
}
