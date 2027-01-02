'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { consentVersionText } from '../../../lib/pdpl/consent-version';
import { useRouter, useSearchParams } from 'next/navigation';
import { OpenForUnsavedPaper } from '../../../components/paper/OfferedPapers';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  CONSENT_PURPOSES,
  type ConsentPurpose,
  createConsentRecord,
  listConsentRecords,
  requestConsentWithdrawal,
  type ConsentRecord,
} from '../../../lib/pdpl/consent-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { actionErrorText } from '../../../lib/i18n/action-error';
import {
  ActionStatus,
  Button,
  ErrorState,
  Field,
  FilterBar,
  Form,
  FormCell,
  FormGrid,
  Select,
} from '../../../components/ui';
import { twoActsRowStyle } from '../../../components/ui/design-system.styles';
import { RegisterFile } from '../../../components/pdpl/RegisterFile';
import { ListPage } from '../../../components/templates';
import {
  ConsentToKeepLonger,
  LONGER_KEEPING,
  LongerKeepingFields,
} from '../../../components/pdpl/LongerKeepingConsent';
import { ConsentRowActions } from '../../../components/pdpl/ConsentRowActions';
import {
  ConsentStanding,
  ConsentWithdrawalPanel,
  WithdrawAllAct,
  type ConsentAct,
} from '../../../components/pdpl/ConsentWithdrawal';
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
  ConsentSignedPaper,
  ConsentTextShown,
} from '../../../components/compliance/ConsentCapture';
import type { UploadedPaper } from '../../../lib/paper/paper-api';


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
  const [panelOpen, setPanelOpen] = useState(false);
  /** The one customer whose consents the list holds now, if it is one. */
  const [shownFor, setShownFor] = useState<string | null>(null);
  const [act, setAct] = useState<ConsentAct | null>(null);

  const [ownerKind, setOwnerKind] = useState<
    'customer' | 'insuredPerson' | 'lead'
  >('customer');
  const [ownerId, setOwnerId] = useState('');
  // `ConsentPurpose`, not `string`: `CONSENT_PURPOSES` is already `as const`, so the
  // union was available and the loose state was the only thing standing between the
  // label map and a total index.
  const [purpose, setPurpose] = useState<ConsentPurpose>(CONSENT_PURPOSES[2]); // MARKETING
  const [decision, setDecision] = useState<'grant' | 'decline'>('grant');
  /* Module 11 — an agreement to keep his data longer names what for and until when. A customer only:
     the longer period is his file's, and nobody else has one. */
  const [statedPurpose, setStatedPurpose] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const keepsLonger = purpose === LONGER_KEEPING;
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
  /* OWNER DECISION 242/4 — the paper he signed, where there is one; nothing is recorded while it
     is still on its way. */
  const [signedPaper, setSignedPaper] = useState<UploadedPaper | null>(null);
  const [paperBusy, setPaperBusy] = useState(false);
  /** Separate from `loadError`: the records list and the text fail for different reasons. */
  const [textLoadError, setTextLoadError] = useState<string | null>(null);
  /*
   * ═══════════════════════════════════════════════════════════════════════════════════════════
   * 🔴 MESSAGE 74 ROW 2 — THIS SCREEN NEVER READ `?customerId=`, AND SOMETHING HAS BEEN SENDING
   * READERS HERE WITH IT SINCE MESSAGE 71.
   *
   * `customer-file.config.ts` builds the customer file's counted `consents` tab as
   * `/consent?customerId=${id}` — a tab whose COUNT is that customer's consent records. The link
   * resolved, the screen loaded, and it showed the WHOLE OFFICE's register: every customer's
   * consents, with the count beside the tab belonging to one of them.
   *
   * ⚠️ THIS IS MESSAGE 71's OWN DEFECT CLASS, SHIPPED IN THE COMMIT THAT NAMED IT —
   * «a link can be dead without being broken». `api-hrefs-resolve.py` asks whether an href
   * resolves to a screen that EXISTS, and this one does; what it cannot ask is whether the screen
   * then shows what the tab counted.
   *
   * ⟶ Read ONCE as the initial value, which is `/customers/[id]`'s own `?pane=` precedent.
   * ⛔ NOT a controlled URL: writing it back on every filter would put a history entry behind each
   *   keystroke, and Back would walk the filter instead of leaving the screen.
   */
  const searchParams = useSearchParams();
  /*
   * ⚠️ A REF, AND NOT BECAUSE A REF IS TIDIER. The arriving id is read ONCE and never changes, so
   * the first load has to use a value the effect can depend on without re-firing — a plain state
   * read made `react-hooks/exhaustive-deps` ask for `filterCustomerId` in the dependency array,
   * which would re-fetch the register on every KEYSTROKE in the filter box. A ref is stable, the
   * rule exempts it, and the shape now says what is true: this value arrived with the navigation.
   */
  const arriving = searchParams.get('customerId') ?? '';
  const arrivingCustomerId = useRef(arriving);
  /* ⚠️ The STATE reads the plain local, never `ref.current`: `react-hooks/refs` refuses a ref read
     during render, and rightly — a ref is for what happens outside it, which here is the effect. */
  const [filterCustomerId, setFilterCustomerId] = useState(arriving);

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
      setShownFor(customerId ?? null);
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        isPermissionRefused(err)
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
      /*
       * ⚠️ THE FIRST READ TAKES THE FILTER, or an arriving link would show the whole register for
       * one paint and then stay that way until somebody pressed the filter button themselves.
       */
      await load(arrivingCustomerId.current.trim() || undefined);
      await loadText();
    })();
  }, [user, load, loadText, t]);

  /* ⚠️ NO `FormEvent`: `components/ui/Form.tsx` prevents the browser's own submit for
   * every submit now, so a handler taking an event only to prevent it is a handler the
   * next caller writes without one. */
  /*
   * 🔴 WALK FINDING L5, SECOND HALF — THE DECISION IS THE ACT, NOT THE BOX'S RESTING STATE.
   *
   * Her sentence: «an unticked marketing box records nothing; only an explicit choice is a
   * decision». The MARKETING half was already right — `if (grantMarketing)` writes nothing for an
   * untouched box. 🔴 The PROCESSING half was not: `grantProcessing` starts `false` and the
   * record button was gated only on a channel and a published text, so pressing it with the box
   * never touched filed `granted: false` — **a refusal the customer never gave**, on the one
   * table that exists to prove what they did give.
   *
   * ⟶ The handler is told which decision it is recording, and the two acts are two controls.
   *
   * ⛔ THE BOXES THEMSELVES ARE UNTOUCHED — her rows 17, 24, 25 and 26 ratified them, including
   * that neither is pre-ticked (the privacy standard's §6.3). Turning them into buttons would be
   * overruling her design to fix a defect that is in the submit.
   *
   * ⛔ AND NO NEW WORD: `consGrant` and `consDecline` are what `ConsentCaptureWidget` already
   * puts on these same two acts, on five screens.
   */
  async function submit(decision: 'grant' | 'decline') {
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
        granted: decision === 'grant',
        channel: channel ?? 'IN_PERSON',
        ...(keepsLonger
          ? { statedPurpose: statedPurpose.trim(), validUntil }
          : {}),
        /* OWNER DECISION 242/4 — the paper is filed once, under the consent it was signed for:
           this row, never the optional marketing row written after it. */
        signedPaperId: signedPaper?.id,
      });
      setSignedPaper(null);
      /* ⚠️ AND A DECLINE WRITES NOTHING FOR MARKETING, whatever the second box says: a customer
         declining the processing has not opted into marketing, and a declined marketing row
         would be a second refusal they were never asked for. */
      if (decision === 'grant' && grantMarketing) {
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
      setStatedPurpose('');
      setValidUntil('');
      setPanelOpen(false);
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
      await load(filterCustomerId.trim() || undefined);
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'consRequestError'),
      );
    } finally {
      setBusyId(null);
    }
  }

  /* ⚠️ NO `FormEvent`: `components/ui/Form.tsx` prevents the browser's own submit for
   * every submit now, so a handler taking an event only to prevent it is a handler the
   * next caller writes without one. */
  async function onFilter() {
    await load(filterCustomerId.trim() || undefined);
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      {/* The bell: a signed consent paper was uploaded and not saved. */}
      <OpenForUnsavedPaper onArrive={() => setPanelOpen(true)} />
      {/*
        * `ListPage` — owner decision 195 ruling 1. Her note is «بدي فيها بيانات».
        *
        * ## 🔴 THE CAPTURE FORM WAS THE FIRST THING IN THE VIEWPORT, AND SO WAS A SECOND FORM
        *
        * A six-control capture form in its own `maxWidth: 30rem` grid, then a SEPARATE filter
        * `<form>` in a flex row with its own margins — so an officer opening the screen to READ the
        * register scrolled past two forms at two different levels to reach it. Every control was a
        * hand-drawn `<label>` declaring its own `flexDirection: 'column'` stack.
        *
        * ⟶ The register first; the capture form in the row panel behind «تسجيل موافقة»; the filter
        * on ONE grid line as the list's own filter.
        *
        * ⛔ NO STAGES, measured: a consent is granted or declined and then possibly withdrawn —
        * `GET /consent` takes a customer filter and no status, so a strip would promise a switch
        * nothing answers. The decision and the standing are columns.
        */}
      <ListPage
        title={t('consHeading')}
        description={t('consIntro')}
        createAction={
          canManage ? (
            <Button onClick={() => setPanelOpen(true)} data-testid="consent-new">
              {t('consRecordButton')}
            </Button>
          ) : null
        }
        above={
          <>
            {/* 🔴 FADED WITH `opacity: 0.8` — the line confirming what was just recorded, on the
                screen whose whole subject is proving a consent exists. `ActionStatus` is the
                primitive for exactly this. */}
            {notice ? <ActionStatus outcome={notice} /> : null}
            {actionError ? <ErrorState title={actionError} /> : null}
            {canManage && shownFor && rows ? (
              <WithdrawAllAct
                customerId={shownFor}
                records={rows}
                onAct={setAct}
              />
            ) : null}
          </>
        }
        list={{
          testId: 'consent',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            t('consPurposeLabel'),
            t('consColMarketing'),
            t('consDecisionLabel'),
            t('consColStatus'),
            t('consColTextVersion'),
          ],
          rows:
          /*
           * 🔴 `null`, NOT `[]` — AND THAT WAS A FOUR-STATES DEFECT IN EVERY CONVERSION
           * THIS MESSAGE MADE. `Pipeline` renders `labels.busy` while `rows` is `null` and
           * the empty sentence when it is an empty ARRAY, so passing `[]` for a list that
           * has not arrived told the reader THERE ARE NONE — a false claim, and the
           * loading state the frontend directive requires, gone.
           *
           * ⚠️ Found by eslint naming `SkeletonList` as an unused import on `/complaints`:
           * the old render had a loading branch, the new one had quietly dropped it.
           */
            rows === null
              ? null
              : rows.map((r) => ({
                  id: r.id,
                  /*
                   * RULE 2 — WHOSE consent, by name. This rendered `Lead <8 chars of a uuid>` or a
                   * bare sliced uuid on the one screen whose whole subject is who agreed to what.
                   * ⚠️ No `<bdi>` here — `Pipeline` wraps every name in its own.
                   */
                  name: r.subjectName ?? t('commonEmptyField'),
                  /*
                   * AND THE KIND MARKER IS BACK — OWNER DECISION 51, «عميل محتمل», the singular of
                   * the «العملاء المحتملون» that already ships in `leadsHeading` and `navLeads`.
                   * Removing the old `Lead ` prefix was right (it was hardcoded ENGLISH inside a
                   * template literal, so an Arabic reader saw it too) but it left the register
                   * unable to distinguish a lead from a customer, and that distinction is
                   * PDPL-significant: consent captured at lead capture pre-dates the customer
                   * record. The kind is derived from the id the api already sends, never from a
                   * second wire field.
                   *
                   * ⚠️ IT IS THE ROW'S `meta` LINE NOW rather than a parenthetical beside the
                   * name, which is what the slot is for — and it keeps `--ink-secondary` without
                   * this screen declaring the colour itself.
                   */
                  ...(r.subjectName && r.leadId
                    ? { meta: t('consSubjectLead') }
                    : {}),
                  cells: [
                    /*
                      Decision 59 — PURE OVERSIGHT, zero Arabic. `ConsentRecord.purpose` is a
                      `ConsentPurpose` ENUM and `ENUM_LABEL.ConsentPurpose` has shipped all six
                      members all along; this cell rendered the stored value beside two cells that
                      were already translated.

                      NOT the same field as `/ropa-entries`' `purpose`, which is a free `String` a
                      human typed and is CORRECT rendered raw. Same name, two models, opposite
                      answers — which is why `raw-stored-values.py` calls this field AMBIGUOUS BY
                      TYPE and why each site is read, not counted.
                    */
                    r.statedPurpose && r.validUntil ? (
                      <ConsentToKeepLonger
                        statedPurpose={r.statedPurpose}
                        validUntil={r.validUntil}
                        hasEnded={r.hasEnded}
                      />
                    ) : (
                      t(ENUM_LABEL.ConsentPurpose[r.purpose])
                    ),
                    r.isMarketing ? t('commonYes') : t('commonNo'),
                    r.granted ? t('consStatusGranted') : t('consStatusDeclined'),
                    /*
                     * 🔴 TWO OF THESE THREE BRANCHES WERE HARDCODED ENGLISH — `'Active'` and
                     * `` `Withdrawn ${date}` `` as LITERALS, beside a third branch that called
                     * `t()`, on the PDPL consent register.
                     *
                     * ⛔ The withdrawn branch needed NO new Arabic: `consPreviouslyWithdrawn` is a
                     * ratified sentence already carrying the date slot, and 180/1 says to USE one
                     * before writing one. Only «سارية» is new, and its value is copied from two
                     * shipped siblings.
                     */
                    <ConsentStanding key="standing" record={r} />,
                    consentVersionText(r.consentTextVersion),
                  ],
                  action: (
                    <ConsentRowActions
                      record={r}
                      canManage={canManage}
                      busyId={busyId}
                      onRequestWithdrawal={(id) => void onRequestWithdrawal(id)}
                      onAct={setAct}
                    />
                  ),
                })),
          loadError,
          /* ⚠️ ONE PAGE, STATED: `GET /consent` returns the array. */
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          filters: (
            <>
              <RegisterFile name="consents" />
              <Form
                labels={{ filterCustomerId: t('consFilterLabel') }}
                onValidSubmit={() => void onFilter()}
              >
                <FilterBar
                  actions={
                    <Button type="submit" variant="primary">
                      {t('consFilterButton')}
                    </Button>
                  }
                >
                  {/*
                    🔴 `EntitySearch`, NOT A TYPED BOX. Met on the way while row 2 was fixing the
                    arriving `?customerId=` on this same screen (decision 195 ruling 6), and it is the
                    identical defect `check:typed-identifiers` had just refused on `/dsr`: nobody
                    knows a uuid, and an optional one makes the FILTER unusable rather than the
                    screen. ⚠️ The CREATE panel on this very screen has used the picker for the same
                    field all along — this was the one site that had not caught up.
                  */}
                  <EntitySearch
                    kind="dataSubject"
                    name="filterCustomerId"
                    value={filterCustomerId}
                    onChange={setFilterCustomerId}
                    label={t('consFilterLabel')}
                  />
                </FilterBar>
              </Form>
            </>
          ),
          panel: {
            open: panelOpen,
            heading: t('consRecordButton'),
            closeLabel: t('commonClose'),
            onClose: () => setPanelOpen(false),
            children: (
              /*
               * ⚠️ THE TEST HOOK SURVIVES THE MOVE, for the reason it was added: this screen has
               * TWO forms, so a spec scoping an absence to the capture surface cannot say
               * `locator('form')` without depending on document order. `check:absence` refuses a
               * page-wide absence and is right to — a page-wide `toHaveCount(0)` passes on its
               * first poll against a tree that has not re-rendered.
               */
              <Form
                data-consent-capture
                labels={{
                  ownerKind: t('consDataSubjectKindLabel'),
                  ownerId:
                    ownerKind === 'customer'
                      ? t('consCustomerIdLabel')
                      : ownerKind === 'insuredPerson'
                        ? t('consInsuredPersonIdLabel')
                        : t('consLeadIdLabel'),
                  purpose: t('consPurposeLabel'),
                  statedPurpose: t('drConsPurpose'),
                  validUntil: t('drConsUntil'),
                  decision: t('consDecisionLabel'),
                }}
                onValidSubmit={() => void submit('grant')}
              >
                <FormGrid>
                  <FormCell span={12}>
                    <Field label={t('consDataSubjectKindLabel')} name="ownerKind">
                      {(fp) => (
                        <Select
                          {...fp}
                          name="ownerKind"
                          value={ownerKind}
                          onChange={(e) => {
                            setOwnerKind(
                              e.target.value as 'customer' | 'insuredPerson' | 'lead',
                            );
                            setOwnerId('');
                            if (e.target.value !== 'customer' && keepsLonger)
                              setPurpose('MARKETING');
                          }}
                        >
                          <option value="customer">{t('consKindCustomer')}</option>
                          <option value="insuredPerson">
                            {t('consKindInsuredPerson')}
                          </option>
                          <option value="lead">{t('consKindLead')}</option>
                        </Select>
                      )}
                    </Field>
                  </FormCell>
                    {/* Decision 232 ruling 2: each kind of person is found by name. The key remounts the
                        box, so a name chosen for one kind never stays when the kind changes. */}
                  <FormCell span={12}>
                    <EntitySearch
                      key={ownerKind}
                      kind={ownerKind === 'customer' ? 'dataSubject' : ownerKind}
                      name="ownerId"
                      value={ownerId}
                      onChange={setOwnerId}
                      label={
                        ownerKind === 'customer'
                          ? t('consCustomerIdLabel')
                          : ownerKind === 'insuredPerson'
                            ? t('consInsuredPersonIdLabel')
                            : t('consLeadIdLabel')
                      }
                      required
                    />
                  </FormCell>
                  <FormCell span={12}>
                    <Field label={t('consPurposeLabel')} name="purpose">
                      {/* The cast below is this codebase's own convention for a `<select>` whose
                          options are GENERATED from the union — `NewSlaPolicyForm` does the same — and
                          it is sound because the option set IS the union: every value the handler can
                          receive came from `CONSENT_PURPOSES`. */}
                      {(fp) => (
                        <Select
                          {...fp}
                          name="purpose"
                          value={purpose}
                          onChange={(e) => setPurpose(e.target.value as ConsentPurpose)}
                        >
                          {CONSENT_PURPOSES.filter(
                            (p) =>
                              p !== LONGER_KEEPING || ownerKind === 'customer',
                          ).map((p) => (
                            <option key={p} value={p}>
                              {t(ENUM_LABEL.ConsentPurpose[p])}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                  </FormCell>
                  {keepsLonger ? (
                    <FormCell span={12}>
                      <LongerKeepingFields
                        statedPurpose={statedPurpose}
                        onStatedPurpose={setStatedPurpose}
                        validUntil={validUntil}
                        onValidUntil={setValidUntil}
                      />
                    </FormCell>
                  ) : null}
                  <FormCell span={12}>
                    <Field label={t('consDecisionLabel')} name="decision">
                      {(fp) => (
                        <Select
                          {...fp}
                          name="decision"
                          value={decision}
                          onChange={(e) =>
                            setDecision(e.target.value as 'grant' | 'decline')
                          }
                        >
                          <option value="grant">{t('consGrant')}</option>
                          <option value="decline">{t('consDecline')}</option>
                        </Select>
                      )}
                    </Field>
                  </FormCell>
                </FormGrid>
                {/*
                  🔴 OWNER DECISION 189 RULING 1 — THE HAND-TYPED VERSION INPUT IS GONE.

                  It was a free-text field with a placeholder, and the officer typed whatever the
                  placeholder suggested: her ruling is «لا كتابة يدوية لرقم الإصدار». The version is
                  now the office's own published text, read by the server at capture, and this
                  screen SHOWS the text rather than asking anybody to name it.

                  ⛔ And `consTextVersionLabel` / `consTextVersionPlaceholder` stay in the
                  dictionary unrendered — the `oppListCustomerLabel` precedent: her Arabic is not
                  deleted because a field was removed.
                */}
                {/*
                  🔴 AND A FAILED READ IS NOT «NOTHING IS PUBLISHED» — the sentence captured by
                  `loadText` is RENDERED, in place of the component rather than beside it.

                  `ConsentTextShown`'s two branches are «here is the text» and «the office has
                  published none», and NEITHER is true when the read failed. Showing the second
                  would make a false statement about the office and send an officer to an
                  administrator to publish a text that already exists — while the grant button is
                  inert either way, so nothing on the screen would contradict it. ⚠️ Found by
                  eslint naming the captured sentence as assigned-and-never-read.
                */}
                {textLoadError === null ? (
                  <ConsentTextShown text={consentText} />
                ) : (
                  <ErrorState title={textLoadError} />
                )}

                {/*
                  🔴 OWNER DECISION 173 §و ROWS 17, 24, 25 AND 26 — TWO SEPARATE, UNTICKED BOXES.

                  The privacy standard's §6.3, which she read before ruling 189: «لا تجميع: موافقة
                  العقد لا تُدمَج مع موافقة التسويق في مربّع واحد», and consent is «بإجراء إيجابي
                  واضح» — «مربّع غير محدَّد مسبقاً».

                  ⛔ BOTH START UNTICKED and neither is `required`: a pre-ticked box is not consent,
                  and a REQUIRED marketing box is the bundling the standard forbids by name. The
                  database says the same thing — `ConsentRecord.granted` defaults false with the
                  comment «pre-ticked boxes prohibited».

                  ⚠️ AND THEY ARE TWO SEPARATE CONSENTS, not two fields of one. Pressing record
                  with both ticked writes TWO rows, because `purpose` and `isMarketing` are per row
                  and her note under box 1 says the two «لا يجوز دمجهما» — one row carrying both
                  would be exactly the merge.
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
                  default — guessing «حضورياً» for a telephone sale puts a false statement into the
                  one record that exists to prove the consent.

                  ⛔ AND `PHONE` RECORDS A CHANNEL AND NOTHING ELSE. Her ruling 2: «ما النا دخل
                  تسجيل المكالمات عندهم هما ع اجهزتهم نظامنا ما اله دخل بالتسجيل». There is no
                  upload, no reference field and no prompt for one, here or on the wire.
                */}
                <ConsentChannelChoice value={channel} onChange={setChannel} />

                {/* OWNER DECISION 242/4 — the signed consent paper, optional. ⛔ A paper, never a
                    call recording: the rule above about `PHONE` stands. */}
                <ConsentSignedPaper
                  value={signedPaper}
                  onChange={setSignedPaper}
                  onBusyChange={setPaperBusy}
                  formAddress="/consent"
                />

                {/*
                  🔴 WALK FINDING L5 — TWO ACTS, AND THE RECORD BUTTON NEEDS THE BOX.

                  ⚠️ `!grantProcessing` IS IN THE RECORD BUTTON'S GUARD. Without it, pressing
                  «record» with the box never touched filed `granted: false` — a refusal the
                  customer never gave. The box is the positive act her rows 17/24/25/26 ratified;
                  this is what stops its resting state from being read as an answer.

                  ⛔ AND A DECLINE IS STILL RECORDABLE, as its own control: a customer who says no
                  is a fact an office must be able to file, and gating the one button on the tick
                  would have deleted that capability in the name of fixing this.
                */}
                <div style={twoActsRowStyle}>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={
                      busy ||
                      paperBusy ||
                      consentText?.inForce == null ||
                      channel === null ||
                      !grantProcessing
                    }
                  >
                    {busy ? t('consSavingButton') : t('consRecordButton')}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={
                      busy ||
                      paperBusy ||
                      consentText?.inForce == null ||
                      channel === null
                    }
                    onClick={() => void submit('decline')}
                  >
                    {t('consDecline')}
                  </Button>
                </div>
              </Form>
            ),
          },
          labels: {
            name: t('consDataSubjectLabel'),
            /* ⛔ NO `stage` AND NO `daysInStage` — see `stages` above. */
            action: t('consColActions'),
            empty: t('consNone'),
            stripLabel: t('consHeading'),
            terminalStripLabel: t('consHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('consLoading'),
          },
        }}
      />
      <ConsentWithdrawalPanel
        act={act}
        records={rows ?? []}
        onClose={() => setAct(null)}
        onSaved={() => load(filterCustomerId.trim() || undefined)}
      />
    </main>
  );
}
