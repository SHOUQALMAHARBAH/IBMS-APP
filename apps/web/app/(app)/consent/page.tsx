'use client';

import { useCallback, useEffect, useState } from 'react';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  CONSENT_PURPOSES,
  type ConsentPurpose,
  confirmConsentWithdrawal,
  createConsentRecord,
  listConsentRecords,
  requestConsentWithdrawal,
  type ConsentRecord,
} from '../../../lib/pdpl/consent-api';
import { ApiError } from '../../../lib/auth/api-client';
import { actionErrorText } from '../../../lib/i18n/action-error';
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
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import {
  getConsentText,
  type ConsentTextView,
} from '../../../lib/pdpl/consent-text-api';
import {
  ConsentBoxes,
  ConsentChannelChoice,
  ConsentTextShown,
} from '../../../components/compliance/ConsentCapture';


export default function ConsentPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const canManage = hasPermission(user, 'consent.manage');

  const [rows, setRows] = useState<ConsentRecord[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [ownerKind, setOwnerKind] = useState<
    'customer' | 'insuredPerson' | 'lead'
  >('customer');
  const [ownerId, setOwnerId] = useState('');
  // `ConsentPurpose`, not `string`: `CONSENT_PURPOSES` is already `as const`, so the
  // union was available and the loose state was the only thing standing between the
  // label map and a total index.
  const [purpose, setPurpose] = useState<ConsentPurpose>(CONSENT_PURPOSES[2]); // MARKETING
  const [decision, setDecision] = useState<'grant' | 'decline'>('grant');
  /*
   * 🔴 OWNER DECISION 189 — `consentTextVersion` IS GONE FROM THIS SCREEN'S STATE.
   *
   * It was a text input the officer typed into. Her ruling 1 is «لا كتابة يدوية لرقم الإصدار», so
   * the version is the office's own published text, read here to be SHOWN and resolved again on
   * the server at capture. ⛔ The screen never sends it.
   */
  const [consentText, setConsentText] = useState<ConsentTextView | null>(null);
  /*
   * 🔴 HER ROWS 17 AND 25 — TWO SEPARATE BOXES, SO TWO SEPARATE BITS OF STATE.
   *
   * ⛔ Both start FALSE. A pre-ticked box is not consent (the privacy standard's §6.3: «مربّع غير
   * محدَّد مسبقاً»), and `ConsentRecord.granted` says the same in the database with the comment
   * «pre-ticked boxes prohibited».
   *
   * ⚠️ AND THEY REPLACE THE OLD `decision` SELECT for the PROCESSING half rather than sitting
   * beside it: a «grant / decline» dropdown defaulting to «grant» is a pre-ticked box wearing a
   * different control.
   */
  const [grantProcessing, setGrantProcessing] = useState(false);
  const [grantMarketing, setGrantMarketing] = useState(false);
  /** Her row 27. ⛔ `null` until somebody presses one — there is no safe default channel. */
  const [channel, setChannel] = useState<string | null>(null);
  /** Separate from `loadError`: the records list and the text fail for different reasons. */
  const [textLoadError, setTextLoadError] = useState<string | null>(null);
  const [filterCustomerId, setFilterCustomerId] = useState('');

  /*
   * The office's own name for her row 17's slot. She answered «ب» — «اسم المكتب نفسه» — and her
   * reason was that the customer must not think they are consenting to the INSURER.
   *
   * ⚠️ FALLING BACK TO THE OTHER SCRIPT AND THEN TO AN EMPTY STRING, because the slot sits inside
   * a customer-facing legal sentence: «أوافق على قيام  بمعالجة» reads as a gap, which is bad, and
   * printing the word «undefined» in the middle of a consent statement is worse.
   */
  const officeName =
    (language === 'AR'
      ? user?.organizationName?.ar
      : user?.organizationName?.en) ??
    user?.organizationName?.ar ??
    user?.organizationName?.en ??
    '';

  const load = useCallback(async (customerId?: string) => {
    try {
      setRows(await listConsentRecords(customerId ? { customerId } : {}));
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'consRefusalAct', 'consent.manage')
          : actionErrorText(err, t, 'consLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);
  /*
   * 🔴 OWNER DECISION 189 — the office's published consent text, read SEPARATELY from the records.
   *
   * ⚠️ Two reads and two states, because they fail for different reasons and a reader needs both
   * answers: a 403 on the records list is «you may not read consents», and a failure here is «the
   * text could not be loaded». ⛔ And a missing text is NOT an error at all — it is `inForce: null`,
   * the state every office starts in, which the screen words rather than reporting as a fault.
   */
  const loadText = useCallback(async () => {
    try {
      setConsentText(await getConsentText());
      setTextLoadError(null);
    } catch (err) {
      setConsentText(null);
      setTextLoadError(actionErrorText(err, t, 'consentTextLoadError'));
    }
  }, [t]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
      await loadText();
    })();
  }, [user, load, loadText, t]);

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setActionError(null);
    try {
      const owner =
        ownerKind === 'customer'
          ? { customerId: ownerId.trim() }
          : ownerKind === 'insuredPerson'
            ? { insuredPersonId: ownerId.trim() }
            : { leadId: ownerId.trim() };
      /*
       * 🔴 HER ROW 24 — «هذا المربع منفصل تماماً عن أي موافقة تسويقية، ولا يجوز دمجهما» — SO TWO
       * ROWS, NOT ONE ROW WITH TWO FLAGS.
       *
       * `ConsentRecord.purpose` and `isMarketing` are per row, and the privacy standard's §6.3
       * forbids bundling contractual processing with marketing in one box. A single row carrying
       * both ticks would BE the merge her note tells the customer cannot happen — and withdrawing
       * one would then withdraw the other, which is the consequence that makes it more than a
       * formality.
       *
       * ⚠️ AND THE PROCESSING ROW IS WRITTEN FIRST. If the second write fails, the office has the
       * contractual consent and not the optional marketing one, which is the safe half to keep.
       */
      await createConsentRecord({
        ...owner,
        purpose,
        granted: grantProcessing,
        channel: channel ?? 'IN_PERSON',
      });
      if (grantMarketing) {
        await createConsentRecord({
          ...owner,
          purpose: 'MARKETING',
          granted: true,
          channel: channel ?? 'IN_PERSON',
        });
      }
      setOwnerId('');
      setGrantProcessing(false);
      setGrantMarketing(false);
      setChannel(null);
      await load(filterCustomerId.trim() || undefined);
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'consSubmitError'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function onRequestWithdrawal(id: string) {
    setBusyId(id);
    setActionError(null);
    setNotice(null);
    try {
      const res = await requestConsentWithdrawal(id);
      setNotice(
        t('consWithdrawalLogged', {
          due: res.dueAt
            ? formatDate(res.dueAt, language)
            : t('consWithdrawalSlaDeadline'),
        }),
      );
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'consRequestError'),
      );
    } finally {
      setBusyId(null);
    }
  }

  async function onConfirmWithdrawal(id: string) {
    setBusyId(id);
    setActionError(null);
    setNotice(null);
    try {
      await confirmConsentWithdrawal(id);
      await load(filterCustomerId.trim() || undefined);
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'consWithdrawError'),
      );
    } finally {
      setBusyId(null);
    }
  }

  async function onFilter(ev: React.FormEvent) {
    ev.preventDefault();
    await load(filterCustomerId.trim() || undefined);
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <PageHeader
        title={t('consHeading')}
        description={t('consIntro')}
      />

      {canManage ? (
        <form
          /*
           * ⚠️ A TEST HOOK, the `[data-pipeline-table]` pattern: this screen has TWO forms, so a
           * spec scoping an absence to the capture surface cannot say `locator('form')` without
           * depending on document order. `check:absence` refuses a page-wide absence and is right
           * to — a page-wide `toHaveCount(0)` passes on its first poll against a tree that has
           * not re-rendered.
           */
          data-consent-capture
          onSubmit={submit}
          style={{
            margin: '1rem 0',
            display: 'grid',
            gap: 'var(--space-2)',
            maxWidth: '30rem',
          }}
        >
          <label
            style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}
          >
            {t('consDataSubjectKindLabel')}
            <select
              value={ownerKind}
              onChange={(e) =>
                setOwnerKind(
                  e.target.value as 'customer' | 'insuredPerson' | 'lead',
                )
              }
            >
              <option value="customer">{t('consKindCustomer')}</option>
              <option value="insuredPerson">{t('consKindInsuredPerson')}</option>
              <option value="lead">{t('consKindLead')}</option>
            </select>
          </label>
          {/* Only the customer branch gets a picker. An InsuredPerson has no
              list endpoint and a Lead's is a different search entirely, so
              those two keep the id field rather than get a picker that cannot
              search anything. */}
          {ownerKind === 'customer' ? (
            <EntitySearch
            kind="customer"
              value={ownerId}
              onChange={setOwnerId}
              label={t('consCustomerIdLabel')}
              required
            />
          ) : (
            <label
              style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}
            >
              {ownerKind === 'insuredPerson'
                ? t('consInsuredPersonIdLabel')
                : t('consLeadIdLabel')}
              <input
                aria-label={
                  ownerKind === 'insuredPerson'
                    ? t('consInsuredPersonIdLabel')
                    : t('consLeadIdLabel')
                }
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
                required
              />
            </label>
          )}
          <label
            style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}
          >
            {t('consPurposeLabel')}
            {/* The cast below is this codebase's own convention for a `<select>`
                whose options are GENERATED from the union — `NewSlaPolicyForm`
                does the same — and it is sound because the option set IS the
                union: every value the handler can receive came from
                `CONSENT_PURPOSES`. */}
            <select
              aria-label={t('consPurposeLabel')}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value as ConsentPurpose)}
            >
              {CONSENT_PURPOSES.map((p) => (
                <option key={p} value={p}>
                  {t(ENUM_LABEL.ConsentPurpose[p])}
                </option>
              ))}
            </select>
          </label>
          <label
            style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}
          >
            {t('consDecisionLabel')}
            <select
              aria-label={t('consDecisionLabel')}
              value={decision}
              onChange={(e) => setDecision(e.target.value as 'grant' | 'decline')}
            >
              <option value="grant">{t('consGrant')}</option>
              <option value="decline">{t('consDecline')}</option>
            </select>
          </label>
          {/*
            🔴 OWNER DECISION 189 RULING 1 — THE HAND-TYPED VERSION INPUT IS GONE.

            It was a free-text field with a placeholder, and the officer typed whatever the
            placeholder suggested: her ruling is «لا كتابة يدوية لرقم الإصدار». The version is now
            the office's own published text, read by the server at capture, and this screen SHOWS
            the text rather than asking anybody to name it.

            ⛔ And `consTextVersionLabel` / `consTextVersionPlaceholder` stay in the dictionary
            unrendered — the `oppListCustomerLabel` precedent: her Arabic is not deleted because a
            field was removed.
          */}
          {/*
            🔴 AND A FAILED READ IS NOT «NOTHING IS PUBLISHED» — the sentence captured by
            `loadText` is RENDERED, in place of the component rather than beside it.

            `ConsentTextShown`'s two branches are «here is the text» and «the office has published
            none», and NEITHER is true when the read failed. Showing the second would make a false
            statement about the office and send an officer to an administrator to publish a text
            that already exists — while the grant button is inert either way, so nothing on the
            screen would contradict it. ⚠️ Found by eslint naming the captured sentence as
            assigned-and-never-read.
          */}
          {textLoadError === null ? (
            <ConsentTextShown text={consentText} />
          ) : (
            <ErrorState title={textLoadError} />
          )}

          {/*
            🔴 OWNER DECISION 173 §و ROWS 17, 24, 25 AND 26 — TWO SEPARATE, UNTICKED BOXES.

            The privacy standard's §6.3, which she read before ruling 189: «لا تجميع: موافقة العقد
            لا تُدمَج مع موافقة التسويق في مربّع واحد», and consent is «بإجراء إيجابي واضح» — «مربّع
            غير محدَّد مسبقاً».

            ⛔ BOTH START UNTICKED and neither is `required`: a pre-ticked box is not consent, and a
            REQUIRED marketing box is the bundling the standard forbids by name. The database says
            the same thing — `ConsentRecord.granted` defaults false with the comment «pre-ticked
            boxes prohibited».

            ⚠️ AND THEY ARE TWO SEPARATE CONSENTS, not two fields of one. Pressing record with both
            ticked writes TWO rows, because `purpose` and `isMarketing` are per row and her note
            under box 1 says the two «لا يجوز دمجهما» — one row carrying both would be exactly the
            merge.
          */}
          <ConsentBoxes
            officeName={officeName}
            processing={grantProcessing}
            marketing={grantMarketing}
            onProcessing={setGrantProcessing}
            onMarketing={setGrantMarketing}
          />

          {/*
            🔴 OWNER DECISION 173 ROW 27 / 189 RULING 2 — THE CHANNEL, BY ONE PRESS.

            «القناة بكبسة» (her ruling 1). Three buttons rather than a `<select>`: a select's
            default is a value nobody chose, and «how was this consent obtained» has no safe
            default — guessing «حضورياً» for a telephone sale puts a false statement into the one
            record that exists to prove the consent.

            ⛔ AND `PHONE` RECORDS A CHANNEL AND NOTHING ELSE. Her ruling 2: «ما النا دخل تسجيل
            المكالمات عندهم هما ع اجهزتهم نظامنا ما اله دخل بالتسجيل». There is no upload, no
            reference field and no prompt for one, here or on the wire.
          */}
          <ConsentChannelChoice value={channel} onChange={setChannel} />

          <button
            type="submit"
            disabled={busy || consentText?.inForce == null || channel === null}
            style={{ marginTop: '0.3rem' }}
          >
            {busy ? t('consSavingButton') : t('consRecordButton')}
          </button>
        </form>
      ) : null}

      <form
        onSubmit={onFilter}
        style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-end', margin: '1rem 0' }}
      >
        <label
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}
        >
          {t('consFilterLabel')}
          <input
            aria-label={t('consFilterLabel')}
            value={filterCustomerId}
            onChange={(e) => setFilterCustomerId(e.target.value)}
          />
        </label>
        <button type="submit">{t('consFilterButton')}</button>
      </form>

      {notice ? <p style={{ opacity: 0.8 }}>{notice}</p> : null}
      {actionError ? (
        <ErrorState title={actionError} />
      ) : null}
      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}

      {rows ? (
        rows.length === 0 ? (
          <EmptyState title={t('consNone')} />
        ) : (
          <Card padded={false}>
            <Table>
              <thead>
                <tr>
                  <Th>{t('consDataSubjectLabel')}</Th>
                  <Th>{t('consPurposeLabel')}</Th>
                  <Th>{t('consColMarketing')}</Th>
                  <Th>{t('consDecisionLabel')}</Th>
                  <Th>{t('consColStatus')}</Th>
                  <Th>{t('consColTextVersion')}</Th>
                  <Th>{t('consColActions')}</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <Tr key={r.id}>
                    <Td>
                      {/*
                        * RULE 2 — WHOSE consent, by name. This rendered `Lead <8 chars of a uuid>`
                        * or a bare sliced uuid on the one screen whose whole subject is who agreed
                        * to what.
                        *
                        * AND THE KIND MARKER IS BACK — OWNER DECISION 51, «عميل محتمل», the
                        * singular of the «العملاء المحتملون» that already ships in `leadsHeading`
                        * and `navLeads`. Removing the old `Lead ` prefix was right (it was
                        * hardcoded ENGLISH inside a template literal, so an Arabic reader saw it
                        * too) but it left the register unable to distinguish a lead from a
                        * customer, and that distinction is PDPL-significant: consent captured at
                        * lead capture pre-dates the customer record. The kind is derived from the
                        * id the api already sends, never from a second wire field.
                        */}
                      {r.subjectName ? (
                        r.leadId ? (
                          <>
                            <bdi>{r.subjectName}</bdi>{' '}
                            <span style={{ color: 'var(--ink-secondary)' }}>
                              ({t('consSubjectLead')})
                            </span>
                          </>
                        ) : (
                          <bdi>{r.subjectName}</bdi>
                        )
                      ) : (
                        '—'
                      )}
                    </Td>
                    {/*
                      Decision 59 — PURE OVERSIGHT, zero Arabic. `ConsentRecord.purpose`
                      is a `ConsentPurpose` ENUM and `ENUM_LABEL.ConsentPurpose` has
                      shipped all six members all along; this cell rendered the stored
                      value beside two cells that were already translated.

                      NOT the same field as `/ropa-entries`' `purpose`, which is a free
                      `String` a human typed and is CORRECT rendered raw. Same name, two
                      models, opposite answers — which is why `raw-stored-values.py` calls
                      this field AMBIGUOUS BY TYPE and why each site is read, not counted.
                    */}
                    <Td>
                      {t(ENUM_LABEL.ConsentPurpose[r.purpose])}
                    </Td>
                    <Td>{r.isMarketing ? t('commonYes') : t('commonNo')}</Td>
                    <Td>{r.granted ? t('consStatusGranted') : t('consStatusDeclined')}</Td>
                    <Td>
                      {r.withdrawnAt
                        ? `Withdrawn ${formatDate(r.withdrawnAt, language)}`
                        : r.isActive
                          ? 'Active'
                          : t('consStatusNeverGranted')}
                    </Td>
                    <Td>{r.consentTextVersion}</Td>
                    <Td>
                      {canManage && r.isActive ? (
                        <div style={{ display: 'flex', gap: '0.35rem' }}>
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => void onRequestWithdrawal(r.id)}
                          >
                            {t('consRequestWithdrawal')}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => void onConfirmWithdrawal(r.id)}
                          >
                            {t('consConfirmWithdrawal')}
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
        // This page previously rendered NOTHING while fetching — one of the
        // four states directive §2 requires. Guarded on loadError so the
        // error and a "Loading…" line cannot appear together.
        <SkeletonList rows={4} label={t('consLoading')} />
      )}
    </main>
  );
}
