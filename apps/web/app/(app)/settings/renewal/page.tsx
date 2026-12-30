'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  hasAnyPermission,
  hasPermission,
} from '../../../../lib/auth/permissions';
import { isPermissionRefused } from '../../../../lib/auth/api-client';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { permissionRefusalAnyOf } from '../../../../lib/i18n/permission-refusal';
import { permissionNameAr } from '../../../../lib/admin/permission-names';
import {
  formatDateTimeToMinute,
  formatNumber,
} from '../../../../lib/i18n/format';
import { lineDisplayName } from '../../../../lib/i18n/names';
import {
  clearRenewalWindowLine,
  getRenewalSettings,
  setRenewalWindowLine,
  type RenewalSettings,
} from '../../../../lib/renewal/renewal-api';
import {
  Button,
  ConfirmButton,
  EmptyState,
  ErrorState,
  Field,
  Form,
  Note,
  SidePanel,
  SkeletonList,
  Table,
  Td,
  TextInput,
  Th,
  Tr,
} from '../../../../components/ui';
import { Select } from '../../../../components/ui/Select';
import { SettingsPage } from '../../../../components/templates';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfNarrowFieldStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../../../../components/claim/claim-follow.styles';
import { brPanelStackStyle } from '../../../../components/broker-relations/broker-relations.styles';
import { withoutPlusSign } from '../../../../components/broker-relations/shared';
import {
  PanelSubmit,
  useAct,
} from '../../../../components/employee/staff-form';
import {
  rwNameCellStyle,
  rwRowActsStyle,
  rwSectionStyle,
  rwTextLinkStyle,
} from '../../../../components/renewal/renewal-work.styles';

/*
 * MODULE 18 ITEM 2 — `/settings/renewal`: WHEN THE OFFICE STARTS WORKING ON A RENEWAL.
 *
 * Two figures, and only one of them is set here. The office's own period for every line is a row
 * of its durations table: this screen SHOWS it and says where it is changed. What is set here is
 * the exception — a period for one insurance line the office names.
 *
 * ⛔ Neither figure moves the law's own dates: the day for telling the customer and the day for
 * the insurer's notice are counted backwards from the policy's end, and the screen says so.
 *
 * ⚠️ TWO PEOPLE SAVING AT ONCE: the later answer wins, and the table always shows what the api
 * answered — every save and every removal returns the whole of the settings, and that answer
 * replaces what was on the screen.
 */

const MANAGE = 'renewal.window.manage';
/** `GET /renewal-settings` answers either code; only the first may change anything. */
const READ_CODES = [MANAGE, 'renewal.read'] as const;
const MIN_DAYS = 1;
const MAX_DAYS = 365;

type WindowLine = RenewalSettings['lines'][number];
type OtherLine = RenewalSettings['otherLines'][number];

export default function RenewalWindowPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const mayRead = hasAnyPermission(user, READ_CODES);
  const canManage = hasPermission(user, MANAGE);
  const mayOpenDurations = hasPermission(user, 'sla.policy.read');

  const [settings, setSettings] = useState<RenewalSettings | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [panel, setPanel] = useState<'NEW' | WindowLine | null>(null);
  const act = useAct('m18wWinActionError');

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  const load = useCallback(async () => {
    try {
      const answer = await getRenewalSettings();
      // An answer that is not the settings is a read that failed: said as one, never drawn.
      if (!Array.isArray(answer.lines) || !Array.isArray(answer.otherLines)) {
        throw new Error('GET /renewal-settings did not answer the settings');
      }
      setSettings(answer);
      setLoadError(null);
    } catch (err) {
      setSettings(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusalAnyOf(t, 'm18wWinRefusalAct', [
              'renewal.window.manage',
              'renewal.read',
            ])
          : actionErrorText(err, t, 'm18wWinLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!mayRead) return;
    void (async () => {
      await load();
    })();
  }, [mayRead, load]);

  if (isLoading || !user) return null;

  if (!mayRead) {
    return (
      <main style={pageStackStyle}>
        <SettingsPage
          title={t('navRenewalWindow')}
          tabs={[]}
          activeTab=""
          onSelectTab={() => undefined}
          tabStripLabel={t('navRenewalWindow')}
        >
          <ErrorState
            title={permissionRefusalAnyOf(t, 'm18wWinRefusalAct', [
              'renewal.window.manage',
              'renewal.read',
            ])}
            data-testid="renewal-window-refused"
          />
        </SettingsPage>
      </main>
    );
  }

  const lineName = (line: { name: string; nameAr: string }) =>
    lineDisplayName(
      { insuranceLine: line.name, insuranceLineAr: line.nameAr },
      language,
    );
  const count = (n: number) => formatNumber(n, language);

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('navRenewalWindow')}
        tabs={[]}
        activeTab=""
        onSelectTab={() => undefined}
        tabStripLabel={t('navRenewalWindow')}
        description={t('m18wWinIntro')}
        /* Absent for a reader who may not set a period, and where no line is left to add. */
        createAction={
          canManage && settings !== null && settings.otherLines.length > 0 ? (
            <Button
              variant="primary"
              onClick={() => {
                setMessage(null);
                act.setError(null);
                setPanel('NEW');
              }}
              data-testid="renewal-window-new"
            >
              {t('m18wWinNew')}
            </Button>
          ) : null
        }
      >
        <div style={cfStackStyle}>
          {message ? (
            <Note
              tone="info"
              role="status"
              data-testid="renewal-window-message"
            >
              {message}
            </Note>
          ) : null}
          {act.error ? (
            <ErrorState
              title={act.error}
              data-testid="renewal-window-act-error"
            />
          ) : null}
          {loadError ? (
            <ErrorState
              title={loadError}
              action={
                <Button
                  variant="secondary"
                  onClick={() => void load()}
                  data-testid="renewal-window-retry"
                >
                  {t('m18wRetry')}
                </Button>
              }
              data-testid="renewal-window-error"
            />
          ) : settings === null ? (
            <SkeletonList rows={3} label={t('commonLoading')} />
          ) : (
            <>
              <section style={cfCardStyle} data-testid="renewal-window-office">
                <h2 style={cfHeadingStyle}>{t('m18wWinOfficeHeading')}</h2>
                {settings.officeWideDays === null ? (
                  <Note tone="warning" data-testid="renewal-window-office-none">
                    {t('m18wWinOfficeNone')}
                  </Note>
                ) : (
                  <p
                    style={cfLineStyle}
                    data-testid="renewal-window-office-days"
                  >
                    {t('m18wWinOfficeDays', {
                      الأيام: count(settings.officeWideDays),
                    })}
                  </p>
                )}
                <p style={cfQuietStyle}>
                  {t('m18wWinOfficeWhere')}{' '}
                  {mayOpenDurations ? (
                    <Link
                      href="/sla-policies"
                      prefetch={false}
                      style={rwTextLinkStyle}
                      data-testid="renewal-window-durations-link"
                    >
                      {t('m18wWinOpenDurations')}
                    </Link>
                  ) : null}
                </p>
                <p style={cfQuietStyle} data-testid="renewal-window-law-note">
                  {t('m18wWinLawNote')}
                </p>
              </section>

              <section
                style={rwSectionStyle}
                data-testid="renewal-window-lines"
              >
                <h2 style={cfHeadingStyle}>{t('m18wWinLinesHeading')}</h2>
                {settings.lines.length === 0 ? (
                  <EmptyState
                    title={t('m18wWinLinesEmpty')}
                    description={
                      canManage
                        ? t('m18wWinLinesEmptyNext')
                        : t('m18wWinLinesEmptyReader', {
                            الصلاحية: permissionNameAr(MANAGE),
                          })
                    }
                    data-testid="renewal-window-lines-empty"
                  />
                ) : (
                  <Table data-pipeline-table="renewal-window-lines">
                    <thead>
                      <Tr>
                        <Th>{t('m18wColLine')}</Th>
                        <Th numeric>{t('m18wWinColDays')}</Th>
                        <Th>{t('m18wWinColSetBy')}</Th>
                        {canManage ? <Th>{t('m18wColAction')}</Th> : null}
                      </Tr>
                    </thead>
                    <tbody>
                      {settings.lines.map((line) => (
                        <Tr
                          key={line.insuranceLineId}
                          data-window-line={line.insuranceLineId}
                        >
                          <Td
                            style={rwNameCellStyle}
                            data-cell-label={t('m18wColLine')}
                          >
                            <bdi>{lineName(line)}</bdi>
                          </Td>
                          <Td
                            numeric
                            data-cell-label={t('m18wWinColDays')}
                            data-window-days=""
                          >
                            {count(line.daysBeforeEnd)}
                          </Td>
                          <Td data-cell-label={t('m18wWinColSetBy')}>
                            {t('m18wWinSetBy', {
                              الاسم: line.setByName ?? t('m18wWinNotSetBy'),
                              الوقت: formatDateTimeToMinute(
                                line.setAt,
                                language,
                              ),
                            })}
                          </Td>
                          {canManage ? (
                            <Td data-cell-label={t('m18wColAction')}>
                              <div style={rwRowActsStyle}>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  aria-label={t('m18wWinEditAria', {
                                    الفرع: lineName(line),
                                  })}
                                  onClick={() => {
                                    setMessage(null);
                                    act.setError(null);
                                    setPanel(line);
                                  }}
                                  data-testid={`renewal-window-edit-${line.insuranceLineId}`}
                                >
                                  {t('m18wWinEdit')}
                                </Button>
                                <ConfirmButton
                                  variant="ghost"
                                  size="sm"
                                  tone="primary"
                                  triggerLabel={t('m18wWinRemove')}
                                  heading={t('m18wWinRemoveHeading')}
                                  body={t('m18wWinRemoveBody', {
                                    الفرع: lineName(line),
                                  })}
                                  confirmLabel={t('m18wWinRemove')}
                                  cancelLabel={t('commonCancel')}
                                  onConfirm={() =>
                                    act.run(async () => {
                                      setMessage(null);
                                      // The api answers the whole of the settings as they are now.
                                      setSettings(
                                        await clearRenewalWindowLine(
                                          line.insuranceLineId,
                                        ),
                                      );
                                      setMessage(t('m18wWinRemoved'));
                                    })
                                  }
                                  testId={`renewal-window-remove-${line.insuranceLineId}`}
                                />
                              </div>
                            </Td>
                          ) : null}
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                )}
                {canManage &&
                settings.lines.length > 0 &&
                settings.otherLines.length === 0 ? (
                  <p style={cfQuietStyle} data-testid="renewal-window-all-set">
                    {t('m18wWinAllLinesSet')}
                  </p>
                ) : null}
              </section>
            </>
          )}
        </div>
      </SettingsPage>
      {panel === null || settings === null ? null : (
        <WindowLinePanel
          line={panel === 'NEW' ? null : panel}
          otherLines={settings.otherLines}
          lineName={lineName}
          onClose={() => setPanel(null)}
          onSaved={(next) => {
            setPanel(null);
            setSettings(next);
            setMessage(t('m18wWinSaved'));
          }}
        />
      )}
    </main>
  );
}

function WindowLinePanel({
  line,
  otherLines,
  lineName,
  onClose,
  onSaved,
}: {
  /** The line whose figure is being changed; `null` for a line that has none yet. */
  line: WindowLine | null;
  otherLines: readonly OtherLine[];
  lineName: (line: { name: string; nameAr: string }) => string;
  onClose: () => void;
  onSaved: (next: RenewalSettings) => void;
}) {
  const { t } = useLanguage();
  const { busy, error, run } = useAct('m18wWinActionError');
  const [lineId, setLineId] = useState(line?.insuranceLineId ?? '');
  const [days, setDays] = useState(
    line === null ? '' : String(line.daysBeforeEnd),
  );

  return (
    <SidePanel
      open
      onClose={onClose}
      heading={
        line === null
          ? withoutPlusSign(t('m18wWinNew'))
          : t('m18wWinEditHeading')
      }
      closeLabel={t('commonClose')}
      error={error}
      testId="renewal-window-panel"
    >
      <Form
        labels={{ line: t('m18wColLine'), days: t('m18wWinDaysLabel') }}
        style={brPanelStackStyle}
        onValidSubmit={() =>
          void run(async () => {
            onSaved(await setRenewalWindowLine(lineId, Number(days)));
          })
        }
      >
        {line === null ? (
          <Field label={t('m18wColLine')} name="line" required>
            {(props) => (
              <Select
                {...props}
                name="line"
                required
                value={lineId}
                onChange={(e) => setLineId(e.target.value)}
                data-testid="renewal-window-line"
              >
                <option value="">{t('m18wWinChooseLine')}</option>
                {otherLines.map((other) => (
                  <option
                    key={other.insuranceLineId}
                    value={other.insuranceLineId}
                  >
                    {lineName(other)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : (
          /* The line of a figure being changed is not a choice: it is said. */
          <p style={cfLineStyle} data-testid="renewal-window-panel-line">
            {t('m18wColLine')}
            {': '}
            <bdi>{lineName(line)}</bdi>
          </p>
        )}
        <Field
          label={t('m18wWinDaysLabel')}
          name="days"
          hint={t('m18wWinDaysHint')}
          required
          style={cfNarrowFieldStyle}
        >
          {(props) => (
            <TextInput
              {...props}
              name="days"
              type="number"
              required
              min={MIN_DAYS}
              max={MAX_DAYS}
              step={1}
              inputMode="numeric"
              value={days}
              onChange={(e) => setDays(e.target.value)}
              data-testid="renewal-window-days"
            />
          )}
        </Field>
        <PanelSubmit
          label={t('commonSave')}
          busy={busy}
          testId="renewal-window-save"
        />
      </Form>
    </SidePanel>
  );
}
