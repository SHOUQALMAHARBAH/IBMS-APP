'use client';

import { useCallback, useEffect, useState } from 'react';
import type { RiskRegisterType } from '../../../lib/compliance-risk/risk-register-api';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { riskRegisterTypeWord } from '../../../lib/i18n/stored-value-words';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  closeRiskRegisterItem,
  createRiskRegisterItem,
  listRiskRegisterItems,
  recordRiskRegisterMitigation,
  RISK_REGISTER_TYPES,
  type RiskRegisterItem,
} from '../../../lib/compliance-risk/risk-register-api';
import {
  createPiPolicy,
  listPiPolicies,
  recordPiClaimsHistory,
  type PiPolicy,
} from '../../../lib/compliance-risk/pi-policy-api';
import {
  listPiRiskEvents,
  logPiRiskEvent,
  recordPiRiskEventMitigation,
  type PiRiskEvent,
} from '../../../lib/compliance-risk/pi-risk-event-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import {
  ActForm,
  Button,
  Card,
  DateInput,
  ErrorState,
  Field,
  Form,
  Note,
  PickList,
  Select,
  SidePanel,
  SkeletonList,
  Table,
  Td,
  TextInput,
  Th,
  Tr,
} from '../../../components/ui';
import { SettingsPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import {
  cfRowStyle,
  cfStackStyle,
} from '../../../components/claim/claim-follow.styles';
import {
  RiskAcceptanceForm,
  RiskStanding,
} from '../../../components/compliance-risk/RiskAcceptance';
import { hasAnyPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate, formatNumber } from '../../../lib/i18n/format';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

const RISK_REGISTER_ROLE = [
  'risk-register.manage',
];
const PI_POLICY_ROLE = [
  'pi-policy.manage',
];



export default function OperationalPiRiskPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const canManageRiskRegister = hasAnyPermission(user, RISK_REGISTER_ROLE);
  const canManagePiPolicy = hasAnyPermission(user, PI_POLICY_ROLE);

  const [risks, setRisks] = useState<RiskRegisterItem[] | null>(null);
  const [risksError, setRisksError] = useState<string | null>(null);
  const [policies, setPolicies] = useState<PiPolicy[] | null>(null);
  const [policiesError, setPoliciesError] = useState<string | null>(null);
  const [events, setEvents] = useState<PiRiskEvent[] | null>(null);
  const [eventsError, setEventsError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [riskType, setRiskType] = useState<RiskRegisterType>(
    RISK_REGISTER_TYPES[0],
  );
  const [riskDescription, setRiskDescription] = useState('');
  const [mitigationDrafts, setMitigationDrafts] = useState<Record<string, string>>({});

  const [insurerName, setInsurerName] = useState('');
  const [coverageLimit, setCoverageLimit] = useState('');
  const [deductible, setDeductible] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [claimsHistoryDrafts, setClaimsHistoryDrafts] = useState<Record<string, string>>({});

  const [eventDescription, setEventDescription] = useState('');
  const [eventPiPolicyId, setEventPiPolicyId] = useState('');
  const [eventMitigationDrafts, setEventMitigationDrafts] = useState<Record<string, string>>({});
  const [tab, setTab] = useState('risks');
  const [panelOpen, setPanelOpen] = useState(false);
  /*
   * 🔴 HER WALK SENTENCE 152 — «شوف شكل هاي الصفحة بس يعني بحياتك هاي شاشة تنشاف؟»
   *
   * EVERY OPEN RISK CARRIED A PERMANENTLY-EXPANDED EDIT FORM INSIDE ITS OWN ROW: a text box, a
   * greyed-out save and a second button, in the action cell, for every row whose status is
   * `open`. Read in a capture (decision 199), two open rows already doubled their own height and
   * the office her walk is for carries five — so the register was a stack of half-filled forms
   * with the data squeezed between them, which is the «معجق» she reported on `/incidents` as well.
   *
   * ⚠️ AND THE COLUMN BESIDE IT ALREADY SHOWED THE VALUE. «إجراء التخفيف» renders
   * `r.mitigationAction`, and the box in the next cell was an empty editor for that same field —
   * the row stated the answer and asked the question at once.
   *
   * ⟶ Decision 195 ruling 2: the row opens its detail BESIDE it. One control per row opens the
   * panel this screen already has, and both acts live there.
   */
  const [mitigatingId, setMitigatingId] = useState<string | null>(null);

  const loadRisks = useCallback(async () => {
    try {
      setRisks(await listRiskRegisterItems());
      setRisksError(null);
    } catch (err) {
      setRisks(null);
      setRisksError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'opRefusalAct', 'risk-register.manage')
          : actionErrorText(err, t, 'opRegisterLoadError'),
      );
    }
  }, [t]);

  const loadPolicies = useCallback(async () => {
    try {
      setPolicies(await listPiPolicies());
      setPoliciesError(null);
    } catch (err) {
      setPolicies(null);
      setPoliciesError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'opPiRefusalAct', 'pi-policy.manage')
          : actionErrorText(err, t, 'opPiLoadError'),
      );
    }
  }, [t]);

  const loadEvents = useCallback(async () => {
    try {
      setEvents(await listPiRiskEvents());
      setEventsError(null);
    } catch (err) {
      setEvents(null);
      setEventsError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'opPiRefusalAct', 'pi-policy.manage')
          : actionErrorText(err, t, 'opEventsLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await loadRisks();
      await loadPolicies();
      await loadEvents();
    })();
  }, [user, loadRisks, loadPolicies, loadEvents, t]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      await loadRisks();
      await loadPolicies();
      await loadEvents();
    } catch (err) {
      setActionError(actionErrorText(err, t, 'opActionError'));
    } finally {
      setBusy(false);
    }
  }

  async function submitRisk() {
    await run(async () => {
      await createRiskRegisterItem({ riskType, description: riskDescription });
      setRiskDescription('');
      setPanelOpen(false);
    });
  }

  async function submitPolicy() {
    await run(async () => {
      /* MODULE 5 PART 2 — an empty box sends NO deductible, which the api stores as «none
         recorded»; ⛔ it is not sent as a zero, because zero is a deductible somebody agreed. */
      await createPiPolicy({
        insurerName,
        coverageLimit,
        ...(deductible.trim() === '' ? {} : { deductible: deductible.trim() }),
        expiresAt,
      });
      setInsurerName('');
      setCoverageLimit('');
      setDeductible('');
      setExpiresAt('');
      setPanelOpen(false);
    });
  }

  async function submitEvent() {
    await run(async () => {
      await logPiRiskEvent({
        description: eventDescription,
        piPolicyId: eventPiPolicyId.trim() || undefined,
      });
      setEventDescription('');
      setEventPiPolicyId('');
      setPanelOpen(false);
    });
  }

  if (isLoading || !user) return null;

  /*
   * ⚠️ THE THREE TABS ARE THE THREE `<h2>`s THIS SCREEN ALREADY HAD. No new Arabic: the headings
   * became the strip. ⛔ And `count` is each register's own length, because on this screen the
   * count IS the information — her note is «بدها بيانات مش تضل فاضية», so «0» beside a register is
   * the answer rather than noise.
   */
  const tabs = [
    {
      key: 'risks',
      label: t('opRegisterHeading'),
      count: risks?.length ?? null,
    },
    {
      key: 'pi',
      label: t('opPiHeading'),
      count: policies?.length ?? null,
    },
    {
      key: 'events',
      label: t('opEventsHeading'),
      count: events?.length ?? null,
    },
  ];

  /*
   * ⚠️ ONE CREATE CONTROL WHOSE LABEL FOLLOWS THE OPEN TAB, which is how a three-register screen
   * keeps 195 ruling 2 without three buttons in one header. Each of the three already had its own
   * named act in the dictionary — «تسجيل خطر», «تسجيل تأمين مسؤولية مهنية», «تسجيل حدث» — so the
   * button names the thing the open tab lists and ⛔ no Arabic was written.
   *
   * ⛔ AND EACH IS GATED ON THE CODE ITS OWN FORM WAS GATED ON. The risk register takes
   * `canManageRiskRegister` and the other two `canManagePiPolicy`, exactly as the three forms did
   * — so a reader who may log a risk and not a PI policy meets the control on one tab and not on
   * the other, rather than a button that opens an empty panel (decision 170).
   */
  const createLabel =
    tab === 'risks'
      ? t('opLogRiskButton')
      : tab === 'pi'
        ? t('opLogPiButton')
        : t('opLogEventButton');
  /* The risk the panel is about, resolved from the loaded register rather than held as a second
     copy of the row — a copy goes stale the moment the list reloads. */
  const mitigatingRisk =
    mitigatingId === null
      ? null
      : (risks ?? []).find((r) => r.id === mitigatingId) ?? null;
  const endedCount = (risks ?? []).filter(
    (r) => r.acceptance === 'ENDED',
  ).length;
  const mayCreateHere =
    tab === 'risks' ? canManageRiskRegister : canManagePiPolicy;

  return (
    <main style={pageStackStyle}>
      {/*
        * `SettingsPage` — owner decision 195 ruling 1, on THREE registers that were stacked.
        *
        * ## 🔴 HER NOTE IS TWO COMPLAINTS AND BOTH ARE MEASURABLE
        *
        * «طويلة بشكل مش حلو … و بدها بيانات مش تضل فاضية» — unpleasantly long, and it needs data so
        * it does not stay empty. The first half: three `<h2>`s, each with a bare `<form>` ABOVE its
        * own table, so a reader scrolled past two forms to reach the third register. The second
        * half is §4's seed work and is REPORTED rather than faked — ⛔ this screen invents no rows.
        *
        * ⟶ Three tabs with their COUNTS on the strip, which is also the honest answer to her
        * second half: a register that is empty says «0» on the strip rather than making her open
        * it to find out.
        *
        * ## ⚠️ AND THE THREE FORMS ARE ONE SIDE PANEL
        *
        * `SettingsPage` has no panel of its own, so the page renders `SidePanel` and the create
        * control's label follows the open tab. ⛔ Not three buttons in one header: two of them
        * would create something the open tab does not list.
        */}
      <SettingsPage
        title={t('opHeading')}
        description={t('opIntro')}
        createAction={
          mayCreateHere ? (
            <Button onClick={() => setPanelOpen(true)} data-testid="op-new">
              {createLabel}
            </Button>
          ) : null
        }
        tabs={tabs}
        activeTab={tab}
        onSelectTab={(key) => {
          setTab(key);
          /* ⚠️ THE PANEL CLOSES WITH THE TAB. It holds the open tab's form, so leaving it open
             across a tab change would show a reader the form for a register they just left. */
          setPanelOpen(false);
        }}
        tabStripLabel={t('opHeading')}
      >
        {actionError && !panelOpen ? <ErrorState title={actionError} /> : null}

        {tab === 'risks' ? (
          <>
            {risksError ? <ErrorState title={risksError} /> : null}
            <div style={cfStackStyle}>
            {endedCount > 0 ? (
              <Note tone="warning" data-testid="risks-ended">
                {t('c1pRiskEndedCount', {
                  العدد: formatNumber(endedCount, language),
                })}
              </Note>
            ) : null}
      {risks ? (
        <Card padded={false}>
            <Table data-pipeline-table="">
          <thead>
            <tr>
              <Th>{t('opColType')}</Th>
              <Th>{t('opRiskDescriptionLabel')}</Th>
              <Th>{t('opColMitigation')}</Th>
              <Th>{t('opColStatus')}</Th>
              <Th>{t('opColAction')}</Th>
            </tr>
          </thead>
          <tbody>
            {risks.length === 0 ? (
              <Tr>
                <Td colSpan={5}>
                  {t('opNoRisks')}
                </Td>
              </Tr>
            ) : null}
            {risks.map((r) => (
              <Tr key={r.id}>
                {/* 🔴 THE TYPE'S OWN WORD, AND THE DEFECT WAS FOUR LINES FROM ITS CURE:
                    the create form's `<select>` above this table translates the identical
                    values through `ENUM_LABEL.RiskRegisterType`, and this cell printed the
                    stored member. The same shape as `/vendors`, `/settings/insurance-lines`
                    and `/transaction-monitoring` — and the one the gate's closed field-name
                    list could not see, because `riskType` is not the word `type`. */}
                <Td data-cell-label={t('opColType')}>{riskRegisterTypeWord(r.riskType, language)}</Td>
                <Td data-cell-label={t('opRiskDescriptionLabel')}>{r.description}</Td>
                <Td data-cell-label={t('opColMitigation')}>{r.mitigationAction ?? '—'}</Td>
                <Td data-cell-label={t('opColStatus')}>
                  <RiskStanding risk={r} />
                </Td>
                <Td>
                  {canManageRiskRegister && r.status === 'open' ? (
                    /* ⛔ ONE CONTROL, AND IT NAMES ITS ACT (195/2) — not «تعديل» and not a bare
                       «فتح». Both acts for this risk are inside the panel it opens. */
                    <Button
                      variant={r.acceptance === 'ENDED' ? 'primary' : 'secondary'}
                      onClick={() => {
                        setMitigatingId(r.id);
                        setPanelOpen(true);
                      }}
                      data-testid={`op-risk-open-${r.id}`}
                    >
                      {t('c1pRiskAnswer')}
                    </Button>
                  ) : (
                    '—'
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
          </Card>
      ) : null}
            </div>
          </>
        ) : null}

        {tab === 'pi' ? (
          <>
            {policiesError ? <ErrorState title={policiesError} /> : null}
      {policies ? (
        <Card padded={false}>
            <Table>
          <thead>
            <tr>
              <Th>{t('opColInsurer')}</Th>
              <Th>{t('opColCoverageLimit')}</Th>
              <Th>{t('opColDeductible')}</Th>
              <Th>{t('opExpires')}</Th>
              <Th>{t('opColClaimsHistory')}</Th>
              <Th>{t('opColStatus')}</Th>
              {canManagePiPolicy ? <Th>{t('opColAction')}</Th> : null}
            </tr>
          </thead>
          <tbody>
            {policies.length === 0 ? (
              <Tr>
                <Td colSpan={canManagePiPolicy ? 7 : 6}>
                  {t('opNoPiPolicy')}
                </Td>
              </Tr>
            ) : null}
            {policies.map((p) => (
              <Tr key={p.id}>
                <Td>
                  <bdi>{p.insurerName}</bdi>
                </Td>
                <Td>{p.coverageLimit}</Td>
                <Td data-pi-deductible="">
                  {p.deductible ?? t('opPiDeductibleNone')}
                </Td>
                <Td>{formatDate(p.expiresAt, language)}</Td>
                <Td>{p.claimsHistorySummary ?? '—'}</Td>
                <Td>
                  {/* OWNER DECISION 55's WORDING TRAP, and it must not be 'improved' away: a PI record
                      can be the CURRENT one while its cover has LAPSED — which is exactly the state
                      the marker below reports. «الحالية» speaks about the RECORD; «سارية» would
                      speak about the COVER, and «سارية (التغطية منتهية)» is a contradiction on one
                      line. */}
                  {p.isCurrent ? t('statusRecordCurrent') : t('statusRecordPast')}
                  {p.isCurrentlyLapsed ? ` ${t('statusCoverLapsed')}` : ''}
                </Td>
                {canManagePiPolicy ? (
                  <Td>
                    {/*
                      🔴 WALK 2 ROW 14 — a raw `<button disabled={…empty box…}>` in a table
                      cell, which paints no inert shape and said nothing. ⟶ `ActForm`: the button
                      works and the empty box earns «{الخانة} مطلوبة.» with focus on it.

                      ⚠️ A FORM INSIDE A TABLE CELL IS VALID, and it is the right scope here: each
                      row's act is about that row's record, so one form per cell keeps the
                      `required` and the sentence attached to the box a reader is looking at.
                    */}
                    <ActForm
                      labels={{ claimsHistory: t('opClaimsHistoryLabel') }}
                      onValidSubmit={() =>
                        void run(() =>
                          recordPiClaimsHistory(
                            p.id,
                            (claimsHistoryDrafts[p.id] ?? '').trim(),
                          ),
                        )
                      }
                      submitLabel={t('opSaveButton')}
                      busy={busy}
                      style={{ display: 'flex', gap: 'var(--space-2)' }}
                      submitTestId={`pi-claims-history-${p.id}`}
                    >
                      <input
                        aria-label={t('opClaimsHistoryRowAria')}
                        name="claimsHistory"
                        required
                        placeholder={t('opClaimsHistoryLabel')}
                        value={claimsHistoryDrafts[p.id] ?? ''}
                        onChange={(e) =>
                          setClaimsHistoryDrafts((d) => ({ ...d, [p.id]: e.target.value }))
                        }
                      />
                    </ActForm>
                  </Td>
                ) : null}
              </Tr>
            ))}
          </tbody>
        </Table>
          </Card>
      ) : null}
          </>
        ) : null}

        {tab === 'events' ? (
          <>
            {eventsError ? <ErrorState title={eventsError} /> : null}
      {events ? (
        <Card padded={false}>
            <Table>
          <thead>
            <tr>
              <Th>{t('opRiskDescriptionLabel')}</Th>
              <Th>{t('opColSource')}</Th>
              <Th>{t('opColMitigation')}</Th>
              {canManagePiPolicy ? <Th>{t('opColAction')}</Th> : null}
            </tr>
          </thead>
          <tbody>
            {events.length === 0 ? (
              <Tr>
                <Td colSpan={4}>
                  {t('opNoEvents')}
                </Td>
              </Tr>
            ) : null}
            {events.map((ev) => (
              <Tr key={ev.id}>
                <Td>{ev.description}</Td>
                <Td>
                  {ev.isAutoLogged
                    ? t('opSourcePolicyCheckingDiscrepancy')
                    : t('opSourceManual')}
                </Td>
                <Td>{ev.mitigationAction ?? '—'}</Td>
                {canManagePiPolicy ? (
                  <Td>
                    {/* 🔴 WALK 2 ROW 14 — see the claims-history cell above. */}
                    <ActForm
                      labels={{ mitigationAction: t('opMitigationActionLabel') }}
                      onValidSubmit={() =>
                        void run(() =>
                          recordPiRiskEventMitigation(
                            ev.id,
                            (eventMitigationDrafts[ev.id] ?? '').trim(),
                          ),
                        )
                      }
                      submitLabel={t('commonSave')}
                      busy={busy}
                      style={{ display: 'flex', gap: 'var(--space-2)' }}
                      submitTestId={`pi-event-mitigation-${ev.id}`}
                    >
                      <input
                        aria-label={t('opEventMitigationAria')}
                        name="mitigationAction"
                        required
                        placeholder={t('opMitigationActionLabel')}
                        value={eventMitigationDrafts[ev.id] ?? ''}
                        onChange={(e) =>
                          setEventMitigationDrafts((d) => ({ ...d, [ev.id]: e.target.value }))
                        }
                      />
                    </ActForm>
                  </Td>
                ) : null}
              </Tr>
            ))}
          </tbody>
        </Table>
          </Card>
      ) : eventsError ? null : (
        // The loading state directive §2 requires; this page rendered
        // nothing at all while fetching. Guarded on loadError so an error
        // and a "Loading…" line never appear together.
        <SkeletonList rows={4} label={t('opLoading')} />
      )}
          </>
        ) : null}
      </SettingsPage>

      {/*
        * THE OPEN TAB'S CREATE FORM. ⛔ One panel and not three: only one tab is open, so only one
        * form can be asked for, and three panels would be three pieces of state saying one thing.
        */}
      <SidePanel
        open={panelOpen}
        /* ⚠️ The heading says WHICH risk, because a panel headed «تسجيل إجراء التخفيف» over a
           register of five tells a reader nothing about the one they pressed. */
        heading={mitigatingRisk ? mitigatingRisk.description : createLabel}
        closeLabel={t('commonClose')}
        onClose={() => {
          setPanelOpen(false);
          setMitigatingId(null);
          setActionError(null);
        }}
        testId="op-panel"
        error={actionError}
      >
        {mitigatingRisk ? (
          <div style={cfStackStyle}>
          <Form
            labels={{ mitigationAction: t('opMitigationActionLabel') }}
            onValidSubmit={() =>
              void run(async () => {
                await recordRiskRegisterMitigation(
                  mitigatingRisk.id,
                  (mitigationDrafts[mitigatingRisk.id] ?? '').trim(),
                );
                setPanelOpen(false);
                setMitigatingId(null);
              })
            }
            data-testid="op-mitigation-form"
            style={cfStackStyle}
          >
            {/* ⚠️ The CURRENT value is stated above the box rather than prefilled into it: this
                form RECORDS a mitigation, and a prefilled box invites an edit the route does not
                perform. */}
            <p style={{ color: 'var(--ink-secondary)' }}>
              {mitigatingRisk.mitigationAction ?? t('opNoMitigationYet')}
            </p>
            <Field
              label={t('opMitigationActionLabel')}
              name="mitigationAction"
            >
              {(fp) => (
                <TextInput
                  {...fp}
                  name="mitigationAction"
                  /* 🔴 WALK 2 ROW 14 — this one was ALREADY inside a `Form` with a
                     `type="submit"` button, and the emptiness was still in `disabled`: so the
                     mechanism was in place and the button refused before it could use it. ⟶ The
                     constraint moves to the control, where `Form` reads it. */
                  required
                  value={mitigationDrafts[mitigatingRisk.id] ?? ''}
                  onChange={(e) =>
                    setMitigationDrafts((d) => ({
                      ...d,
                      [mitigatingRisk.id]: e.target.value,
                    }))
                  }
                />
              )}
            </Field>
            <div style={cfRowStyle}>
            <Button
              type="submit"
              variant="primary"
              loading={busy}
              disabled={busy}
            >
              {busy ? t('commonSaving') : t('opSaveMitigationButton')}
            </Button>
            {/*
              * 🔴 A SECOND, DIFFERENT ACT — AND IT NO LONGER SHARES A WORD WITH THE PANEL'S OWN
              * CLOSE CONTROL. `opCloseButton` read «إغلاق» / «Close», which is also what closes
              * this panel; `operational-pi-risk.spec.ts` already carried a comment scoping around
              * that collision — «⛔ SCOPED TO THE PANEL. «Close» matches the panel's own control
              * AND anything else named that». ⟶ The label names the OBJECT now (195/2), so the
              * test's workaround describes a problem that is gone.
              */}
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await closeRiskRegisterItem(mitigatingRisk.id);
                  setPanelOpen(false);
                  setMitigatingId(null);
                })
              }
              data-testid="op-risk-close"
            >
              {t('opCloseRiskButton')}
            </Button>
            </div>
          </Form>
          <RiskAcceptanceForm
            key={mitigatingRisk.id}
            risk={mitigatingRisk}
            busy={busy}
            run={(accept) =>
              void run(async () => {
                await accept();
                setPanelOpen(false);
                setMitigatingId(null);
              })
            }
          />
          </div>
        ) : tab === 'risks' && canManageRiskRegister ? (
              <Form
                labels={{
                  riskType: t('opRiskTypeLabel'),
                  description: t('opRiskDescriptionLabel'),
                }}
                onValidSubmit={() => void submitRisk()}
                data-testid="op-risk-form"
              >

                <Field label={t('opRiskTypeLabel')} name="riskType">
                  {(fp) => (
                    <Select
                      {...fp}
                      name="riskType"
                      value={riskType}
                      onChange={(e) =>
                        setRiskType(e.target.value as RiskRegisterType)
                      }
                    >
                      {RISK_REGISTER_TYPES.map((opt) => (
                        <option key={opt} value={opt}>
                          {t(ENUM_LABEL.RiskRegisterType[opt])}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label={t('opRiskDescriptionLabel')} name="description">
                  {(fp) => (
                    <TextInput
                      {...fp}
                      name="description"
                      value={riskDescription}
                      onChange={(e) => setRiskDescription(e.target.value)}
                      required
                    />
                  )}
                </Field>
          <Button type="submit" variant="primary" loading={busy}>
            {busy ? t('opSavingButton') : t('opLogRiskButton')}
          </Button>
                      </Form>
        ) : null}
        {tab === 'pi' && canManagePiPolicy ? (
              <Form
                labels={{
                  insurerName: t('opPiInsurerLabel'),
                  coverageLimit: t('opPiCoverageLimitLabel'),
                  deductible: t('opPiDeductibleLabel'),
                  expiresAt: t('opPiExpiresFieldLabel'),
                }}
                onValidSubmit={() => void submitPolicy()}
                data-testid="op-pi-form"
              >

                <Field label={t('opPiInsurerLabel')} name="insurerName">
                  {(fp) => (
                    <TextInput
                      {...fp}
                      name="insurerName"
                      dir="auto"
                      value={insurerName}
                      onChange={(e) => setInsurerName(e.target.value)}
                      required
                    />
                  )}
                </Field>
                <Field
                  label={t('opPiCoverageLimitLabel')}
                  name="coverageLimit"
                >
                  {(fp) => (
                    <TextInput
                      {...fp}
                      name="coverageLimit"
                      value={coverageLimit}
                      onChange={(e) => setCoverageLimit(e.target.value)}
                      /* ⛔ NO NUMERIC PLACEHOLDER — walk pattern ن٥. Grey text in the box reads as the VALUE, not as a hint: the coordinator read Â«193712.000Â» as a filled figure and compared an issued policy against it. `check:numeric-placeholders` holds this at zero. */
                      required
                    />
                  )}
                </Field>
                {/* MODULE 5 PART 2. ⛔ No `required`, no `min`: the owner's module paper says
                    the office records its deductible and the system imposes no floor on it. */}
                <Field
                  label={t('opPiDeductibleLabel')}
                  name="deductible"
                  hint={t('opPiDeductibleHint')}
                >
                  {(fp) => (
                    <TextInput
                      {...fp}
                      name="deductible"
                      value={deductible}
                      onChange={(e) => setDeductible(e.target.value)}
                    />
                  )}
                </Field>
                <Field label={t('opPiExpiresFieldLabel')} name="expiresAt">
                  {(fp) => (
                    <DateInput
                      {...fp}
                      name="expiresAt"
                      value={expiresAt}
                      onChange={(e) => setExpiresAt(e.target.value)}
                      required
                    />
                  )}
                </Field>
          <Button type="submit" variant="primary" loading={busy}>
            {busy ? t('commonSaving') : t('opLogPiButton')}
          </Button>
                      </Form>
        ) : null}
        {tab === 'events' && canManagePiPolicy ? (
              <Form
                labels={{
                  description: t('opEventDescriptionLabel'),
                  piPolicyId: t('opEventPolicyIdLabel'),
                }}
                onValidSubmit={() => void submitEvent()}
                data-testid="op-event-form"
              >

                <Field label={t('opEventDescriptionLabel')} name="description">
                  {(fp) => (
                    <TextInput
                      {...fp}
                      name="description"
                      value={eventDescription}
                      onChange={(e) => setEventDescription(e.target.value)}
                      required
                    />
                  )}
                </Field>
                {/*
                  🔴 IT WAS AN IDENTIFIER BOX, AND THE REASON RECORDED FOR LEAVING IT WAS
                  WRONG ABOUT WHAT EXISTS — owner decision 197 ruling 4, message 71 item 7.

                  The comment read «there is no search route for `ProfessionalIndemnityPolicy` …
                  inventing a picker here would need a route with its own codes (170/131)».
                  Measured: `GET /pi-policy` EXISTS, is gated on `pi-policy.manage` — the SAME code
                  this tab is gated on, so no widening and no new code — and **this page already
                  calls it**: `listPiPolicies()` runs in the loader above and the rows sit in
                  `policies`, one tab over from the field that was asking for their uuid.

                  So the sentence was true about a `/search` endpoint and the QUESTION was whether a
                  reader can choose a policy, which a plain list answers for an office holding
                  three of them.

                  ⛔ `PickList` AND NOT `EntitySearch` — the `/provider-register-insurer` precedent:
                  the rows arrive in ONE response and are already in memory, so a search route
                  would be a second read of a list this screen is holding.

                  ⚠️ AND THE OPTION IS NAMED BY THE INSURER PLUS THE EXPIRY, which is what tells
                  two of them apart: a PI policy carries no number of its own
                  (`ProfessionalIndemnityPolicy` has `insurerName`, `coverageLimit` and
                  `expiresAt`), and renewal makes a NEW ROW rather than updating one — so an office
                  legitimately holds several from the same insurer.

                  ⛔ AND IT IS STILL OPTIONAL: a PI risk event need not concern a policy at all, so
                  nothing is selected by default and `piPolicyId` stays absent from the request.
                */}
                <Field label={t('opEventPolicyIdLabel')} name="piPolicyId">
                  {() => (
                    <PickList
                      label={t('opEventPolicyIdLabel')}
                      searchLabel={t('commonSearch')}
                      noMatchesLabel={t('commonNoMatches')}
                      options={(policies ?? []).map((pol) => ({
                        value: pol.id,
                        label: pol.insurerName,
                        detail: formatDate(pol.expiresAt, language),
                      }))}
                      selected={eventPiPolicyId ? [eventPiPolicyId] : []}
                      onChange={(next) => setEventPiPolicyId(next[0] ?? '')}
                      testId="pi-event-policy"
                      data-field="piPolicyId"
                    />
                  )}
                </Field>
          <Button type="submit" variant="primary" loading={busy}>
            {busy ? t('commonSaving') : t('opLogEventButton')}
          </Button>
                      </Form>
        ) : null}
      </SidePanel>
    </main>
  );
}
