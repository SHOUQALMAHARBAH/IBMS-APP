'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../../../lib/auth/auth-context';
import { hasPermission } from '../../../../lib/auth/permissions';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { permissionNameAr } from '../../../../lib/admin/permission-names';
import type { TranslationKey } from '../../../../lib/i18n/translations';
import { ApiError } from '../../../../lib/auth/api-client';
import {
  loadIndependently,
  namedFailures,
} from '../../../../lib/load-independently';
import {
  permissionRefusal,
  permissionRefusalAnyOf,
} from '../../../../lib/i18n/permission-refusal';
import {
  addClaimRequiredPaper,
  getClaimStaleLimit,
  handOverClaims,
  listClaimAssignableUsers,
  listClaimRequiredPapers,
  listOpenClaimHolders,
  retireClaimRequiredPaper,
  setClaimStaleLimit,
  CLAIM_LINE_FAMILIES,
  type ClaimAssignableUser,
  type ClaimHolder,
  type ClaimLineFamily,
  type ClaimRequiredPaperGroup,
} from '../../../../lib/claim/claim-api';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  Form,
  Note,
  Select,
  SidePanel,
  SkeletonList,
  TextArea,
  TextInput,
} from '../../../../components/ui';
import { SettingsPage } from '../../../../components/templates';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import {
  cfCardStyle,
  cfCheckLabelStyle,
  cfCheckStyle,
  cfFormStyle,
  cfGridStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListRowStyle,
  cfListStyle,
  cfNarrowFieldStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../../../../components/claim/claim-follow.styles';

/*
 * MODULE 10 — WHAT THE OFFICE ITSELF DECIDES ABOUT CLAIMS.
 *
 * Three things, each under its own code and each on its own tab so a holder of one is never
 * shown a form the api would refuse:
 *
 *   الأوراق المطلوبة   `claim.required-papers.manage` — the list per line of insurance. EMPTY
 *                      until the office writes it: no list is invented for it (item 11).
 *   حدّ الركود         `claim.followup.manage` — after how many days with no change a claim is
 *                      «راكد». The office's own limit (decision 188); empty means never.
 *   نقل المطالبات      `claim.reassign` — an employee who leaves passes his open claims on
 *                      (decision 223/3), with one reason recorded on every claim.
 */

type Tab = 'papers' | 'stale' | 'handover';

const CLAIM_FAMILY_KEY: Record<ClaimLineFamily, TranslationKey> = {
  motor: 'm10FamMotor',
  property: 'm10FamProperty',
  medical: 'm10FamMedical',
  liability: 'm10FamLiability',
  marine: 'm10FamMarine',
  other: 'm10FamOther',
};

export default function ClaimSettingsPage() {
  const { user } = useAuth();
  const { t } = useLanguage();

  const canPapers = hasPermission(user, 'claim.required-papers.manage');
  const canStale = hasPermission(user, 'claim.followup.manage');
  const canReassign = hasPermission(user, 'claim.reassign');
  const canReadClaims = hasPermission(user, 'claim.read');
  const seesPapers = canPapers || canReadClaims;
  const seesStale = canStale || canReadClaims;

  const available: Tab[] = [
    ...(seesPapers ? (['papers'] as const) : []),
    ...(seesStale ? (['stale'] as const) : []),
    ...(canReassign ? (['handover'] as const) : []),
  ];
  const [chosen, setChosen] = useState<Tab | null>(null);
  const tab: Tab | null =
    chosen && available.includes(chosen) ? chosen : (available[0] ?? null);

  /* A tab the screen offered and the SERVER refused: the reader is owed which permission opens
     it, not «something went wrong». Each refusal is written WHOLE at its own site, with its codes
     as literals — `screen-copy.test.ts` reads every refusal call and cannot follow a variable. */
  const refused = (err: unknown): boolean =>
    err instanceof ApiError && err.status === 403;

  // ─── required papers ──────────────────────────────────────────────────────────────────────
  const [groups, setGroups] = useState<ClaimRequiredPaperGroup[] | null>(null);
  const [papersError, setPapersError] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [family, setFamily] = useState<ClaimLineFamily>('motor');
  const [title, setTitle] = useState('');
  const [medical, setMedical] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const loadPapers = useCallback(async () => {
    if (!seesPapers) return;
    try {
      setGroups(await listClaimRequiredPapers());
      setPapersError(null);
    } catch (err) {
      setPapersError(
        refused(err)
          ? permissionRefusalAnyOf(t, 'm10SetPapersRefusalAct', [
              'claim.read',
              'claim.document',
              'claim.required-papers.manage',
            ])
          : actionErrorText(err, t, 'm10SetPapersLoadError'),
      );
    }
  }, [seesPapers, t]);

  // ─── stale limit ──────────────────────────────────────────────────────────────────────────
  const [limit, setLimit] = useState<number | null | undefined>(undefined);
  const [limitDraft, setLimitDraft] = useState('');
  const [staleError, setStaleError] = useState<string | null>(null);

  const loadStale = useCallback(async () => {
    if (!seesStale) return;
    try {
      const answer = await getClaimStaleLimit();
      setLimit(answer?.days ?? null);
      setLimitDraft(answer?.days != null ? String(answer.days) : '');
      setStaleError(null);
    } catch (err) {
      setStaleError(
        refused(err)
          ? permissionRefusalAnyOf(t, 'm10StaleRefusalAct', [
              'claim.read',
              'claim.followup.manage',
            ])
          : actionErrorText(err, t, 'm10StaleLoadError'),
      );
    }
  }, [seesStale, t]);

  // ─── hand-over ────────────────────────────────────────────────────────────────────────────
  const [holders, setHolders] = useState<ClaimHolder[] | null>(null);
  const [targets, setTargets] = useState<ClaimAssignableUser[]>([]);
  const [fromUserId, setFromUserId] = useState('');
  const [toUserId, setToUserId] = useState('');
  const [reason, setReason] = useState('');
  const [handError, setHandError] = useState<string | null>(null);

  const loadHandOver = useCallback(async () => {
    if (!canReassign) return;
    // Each list on its own: what arrived is kept, and what did not is NAMED — one list failing
    // must not empty the other (`check:loaders`).
    const { values, failures } = await loadIndependently([
      {
        key: 'holders',
        label: t('m10HoListHolders'),
        load: listOpenClaimHolders,
      },
      {
        key: 'targets',
        label: t('m10HoListTargets'),
        load: listClaimAssignableUsers,
      },
    ]);
    // A list that did not arrive stays «not loaded»: an empty array would read «no employee
    // holds an open claim», which is a statement about the office and not about the failure.
    setHolders(
      (values.holders as ClaimHolder[] | undefined) ??
        (failures.some((f) => f.label === t('m10HoListHolders')) ? null : []),
    );
    setTargets((values.targets as ClaimAssignableUser[] | undefined) ?? []);
    setHandError(
      failures.length === 0
        ? null
        : failures.some((f) => refused(f.error))
          ? permissionRefusal(t, 'm10HoRefusalAct', 'claim.reassign')
          : `${t('commonListsMissing')} ${namedFailures(failures)}`,
    );
  }, [canReassign, t]);

  useEffect(() => {
    void (async () => {
      await Promise.all([loadPapers(), loadStale(), loadHandOver()]);
    })();
  }, [loadPapers, loadStale, loadHandOver]);

  if (!user) return null;

  if (tab === null) {
    return (
      <main style={pageStackStyle}>
        <ErrorState title={t('m10SetNoTab')} />
      </main>
    );
  }

  async function addPaper() {
    setBusy(true);
    setPanelError(null);
    try {
      await addClaimRequiredPaper({
        lineFamily: family,
        title: title.trim(),
        isMedical: medical,
      });
      await loadPapers();
      setPanelOpen(false);
      setTitle('');
      setMedical(false);
      setMessage(t('m10Saved'));
    } catch (err) {
      setPanelError(actionErrorText(err, t, 'm10ActionError'));
    } finally {
      setBusy(false);
    }
  }

  async function removePaper(id: string) {
    setPapersError(null);
    try {
      await retireClaimRequiredPaper(id);
      await loadPapers();
    } catch (err) {
      setPapersError(actionErrorText(err, t, 'm10ActionError'));
    }
  }

  async function saveLimit() {
    setBusy(true);
    setStaleError(null);
    setMessage(null);
    try {
      const days = limitDraft.trim() === '' ? null : Number(limitDraft);
      await setClaimStaleLimit(days);
      await loadStale();
      setMessage(t('m10Saved'));
    } catch (err) {
      setStaleError(actionErrorText(err, t, 'm10ActionError'));
    } finally {
      setBusy(false);
    }
  }

  async function handOver() {
    setBusy(true);
    setHandError(null);
    setMessage(null);
    try {
      const answer = await handOverClaims({
        fromUserId,
        toUserId,
        reason: reason.trim(),
      });
      const left = {
        المطالبات: answer?.remaining ?? 0,
        الطلبات: answer?.requestsRemaining ?? 0,
      };
      setMessage(
        [
          t('m16oHoDone', {
            المطالبات: answer?.moved ?? 0,
            الطلبات: answer?.requestsMoved ?? 0,
          }),
          // What is still with him is said only when something is.
          ...(left.المطالبات + left.الطلبات > 0
            ? [t('m16oHoRemaining', left)]
            : []),
        ].join(' '),
      );
      setFromUserId('');
      setToUserId('');
      setReason('');
      await loadHandOver();
    } catch (err) {
      setHandError(actionErrorText(err, t, 'm10ActionError'));
    } finally {
      setBusy(false);
    }
  }

  const byFamily = new Map(
    (groups ?? []).map((g) => [g.lineFamily, g.papers ?? []]),
  );

  const papersTab =
    papersError && groups === null ? (
      <ErrorState title={papersError} />
    ) : groups === null ? (
      <SkeletonList rows={4} label={t('commonLoading')} />
    ) : (
      <div style={cfStackStyle} data-testid="claim-settings-papers">
        {papersError ? <p role="alert">{papersError}</p> : null}
        <div style={cfGridStyle}>
          {CLAIM_LINE_FAMILIES.map((f) => {
            const papers = byFamily.get(f) ?? [];
            return (
              <section key={f} style={cfCardStyle} data-claim-family={f}>
                <h3 style={cfHeadingStyle}>{t(CLAIM_FAMILY_KEY[f])}</h3>
                {papers.length === 0 ? (
                  <p style={cfQuietStyle}>{t('m10SetFamEmpty')}</p>
                ) : (
                  <ul style={cfListStyle}>
                    {papers.map((p) => (
                      <li
                        key={p.id}
                        style={cfListRowStyle}
                        data-required-paper={p.id}
                      >
                        <span>
                          <bdi>{p.title}</bdi>{' '}
                          {p.isMedical ? (
                            <Badge tone="info">{t('m10PaperMedical')}</Badge>
                          ) : null}
                        </span>
                        {canPapers ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void removePaper(p.id)}
                            aria-label={t('m10SetRemoveAria', {
                              الورقة: p.title,
                            })}
                            data-testid={`required-paper-remove-${p.id}`}
                          >
                            {t('m10SetRemove')}
                          </Button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      </div>
    );

  const staleTab =
    limit === undefined ? (
      staleError ? (
        <ErrorState title={staleError} />
      ) : (
        <SkeletonList rows={2} label={t('commonLoading')} />
      )
    ) : (
      <section style={cfCardStyle} data-testid="claim-settings-stale">
        <p style={cfLineStyle} data-testid="claim-stale-now">
          {limit === null
            ? t('m10StaleNoLimit')
            : t('m10StaleNow', { الأيام: limit })}
        </p>
        {canStale ? (
          <Form
            labels={{ days: t('m10StaleLabel') }}
            style={cfFormStyle}
            onValidSubmit={() => void saveLimit()}
          >
            {staleError ? <p role="alert">{staleError}</p> : null}
            <Field
              label={t('m10StaleLabel')}
              name="days"
              hint={t('m10StaleHint')}
              style={cfNarrowFieldStyle}
            >
              {(props) => (
                <TextInput
                  {...props}
                  name="days"
                  type="number"
                  min={1}
                  max={3650}
                  step={1}
                  inputMode="numeric"
                  value={limitDraft}
                  onChange={(e) => setLimitDraft(e.target.value)}
                  data-testid="claim-stale-days"
                />
              )}
            </Field>
            <div>
              <Button
                type="submit"
                variant="primary"
                loading={busy}
                data-testid="claim-stale-save"
              >
                {t('m10StaleSave')}
              </Button>
            </div>
          </Form>
        ) : (
          <p style={cfQuietStyle}>
            {t('m10StaleReadOnly', {
              الصلاحية: permissionNameAr('claim.followup.manage'),
            })}
          </p>
        )}
      </section>
    );

  const handOverTab =
    holders === null ? (
      handError ? (
        <ErrorState title={handError} />
      ) : (
        <SkeletonList rows={3} label={t('commonLoading')} />
      )
    ) : holders.length === 0 ? (
      <EmptyState title={t('m10HoNoHolders')} />
    ) : (
      <section style={cfCardStyle} data-testid="claim-settings-handover">
        <p style={cfLineStyle}>{t('m10HoIntro')}</p>
        <Form
          labels={{
            fromUserId: t('m10HoFrom'),
            toUserId: t('m10HoTo'),
            reason: t('m10ReassignReason'),
          }}
          style={cfFormStyle}
          onValidSubmit={() => void handOver()}
        >
          {handError ? <p role="alert">{handError}</p> : null}
          <Field label={t('m10HoFrom')} name="fromUserId" required>
            {(props) => (
              <Select
                {...props}
                name="fromUserId"
                required
                value={fromUserId}
                onChange={(e) => setFromUserId(e.target.value)}
                data-testid="claim-handover-from"
              >
                <option value="">{t('m10ChooseOne')}</option>
                {holders.map((h) => (
                  <option key={h.id} value={h.id}>
                    {t(h.isActive ? 'm16oHoPerson' : 'm16oHoPersonLeft', {
                      الاسم: h.fullName,
                      المطالبات: h.openClaims,
                      الطلبات: h.openRequests ?? 0,
                    })}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t('m10HoTo')} name="toUserId" required>
            {(props) => (
              <Select
                {...props}
                name="toUserId"
                required
                value={toUserId}
                onChange={(e) => setToUserId(e.target.value)}
                data-testid="claim-handover-to"
              >
                <option value="">{t('m10ChooseOne')}</option>
                {targets
                  .filter((u) => u.id !== fromUserId)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {t('m10ReassignOpenCount', {
                        الاسم: u.fullName,
                        العدد: u.openClaims,
                      })}
                    </option>
                  ))}
              </Select>
            )}
          </Field>
          <Field label={t('m10ReassignReason')} name="reason" required>
            {(props) => (
              <TextArea
                {...props}
                name="reason"
                dir="auto"
                rows={3}
                required
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                data-testid="claim-handover-reason"
              />
            )}
          </Field>
          <div>
            <Button
              type="submit"
              variant="primary"
              loading={busy}
              data-testid="claim-handover-run"
            >
              {t('m10HoRun')}
            </Button>
          </div>
        </Form>
      </section>
    );

  const tabLabel: Record<Tab, TranslationKey> = {
    papers: 'm10SetTabPapers',
    stale: 'm10SetTabStale',
    handover: 'm10SetTabHandOver',
  };

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('m10SetHeading')}
        description={t('m10SetIntro')}
        createAction={
          tab === 'papers' && canPapers ? (
            <Button
              variant="primary"
              onClick={() => {
                setPanelError(null);
                setMessage(null);
                setPanelOpen(true);
              }}
              data-testid="required-paper-add"
            >
              {t('m10SetAddPaper')}
            </Button>
          ) : undefined
        }
        tabs={available.map((key) => ({
          key,
          label: t(tabLabel[key]),
          count: null,
        }))}
        activeTab={tab}
        onSelectTab={(key) => {
          setMessage(null);
          setChosen(key as Tab);
        }}
        tabStripLabel={t('m10SetHeading')}
        data-testid="claim-settings"
      >
        {message ? (
          <Note tone="info" role="status" data-testid="claim-settings-message">
            {message}
          </Note>
        ) : null}
        {tab === 'papers'
          ? papersTab
          : tab === 'stale'
            ? staleTab
            : handOverTab}
      </SettingsPage>

      <SidePanel
        open={panelOpen}
        heading={t('m10SetAddPaper')}
        closeLabel={t('commonClose')}
        onClose={() => setPanelOpen(false)}
        testId="required-paper-panel"
      >
        <Form
          labels={{
            lineFamily: t('m10SetPaperLine'),
            title: t('m10PaperTitle'),
          }}
          style={cfFormStyle}
          onValidSubmit={() => void addPaper()}
        >
          {panelError ? (
            <p role="alert" data-testid="required-paper-error">
              {panelError}
            </p>
          ) : null}
          <Field label={t('m10SetPaperLine')} name="lineFamily" required>
            {(props) => (
              <Select
                {...props}
                name="lineFamily"
                required
                value={family}
                onChange={(e) => setFamily(e.target.value as ClaimLineFamily)}
                data-testid="required-paper-family"
              >
                {CLAIM_LINE_FAMILIES.map((f) => (
                  <option key={f} value={f}>
                    {t(CLAIM_FAMILY_KEY[f])}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t('m10PaperTitle')} name="title" required>
            {(props) => (
              <TextInput
                {...props}
                name="title"
                dir="auto"
                required
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                data-testid="required-paper-title"
              />
            )}
          </Field>
          <label style={cfCheckLabelStyle}>
            <input
              type="checkbox"
              style={cfCheckStyle}
              checked={medical}
              onChange={(e) => setMedical(e.target.checked)}
              data-testid="required-paper-medical"
            />
            {t('m10SetPaperMedical')}
          </label>
          <div>
            <Button
              type="submit"
              variant="primary"
              loading={busy}
              data-testid="required-paper-save"
            >
              {t('m10SetAddPaper')}
            </Button>
          </div>
        </Form>
      </SidePanel>
    </main>
  );
}
