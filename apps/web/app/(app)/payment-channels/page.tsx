'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  createPaymentChannel,
  disablePaymentChannel,
  listPaymentChannels,
  type PaymentChannel,
} from '../../../lib/finance/payment-channel-api';
import { ApiError } from '../../../lib/auth/api-client';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { insurerDisplayName } from '../../../lib/i18n/names';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { formatNumber } from '../../../lib/i18n/format';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import {
  Badge,
  Button,
  ErrorState,
  Field,
  Form,
  PickList,
  Select,
  TextInput,
  Tile,
  Tiles,
} from '../../../components/ui';
import {
  getBanks,
  type BankRow,
} from '../../../lib/provider/office-registration-api';
import { ListPage } from '../../../components/templates';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { useFieldErrors } from '../../../lib/i18n/use-field-errors';

/*
 * WHERE CLIENT MONEY IS SENT — the design pass's plain-list screen.
 *
 * FOUR DEFECTS THE PASS FOUND HERE, and the second is the one worth reading.
 *
 * (1) THE TABLE RENDERED TWO VOCABULARIES RAW. `{r.ownerType}` printed `customer` and
 *     `{r.channelType}` printed `bank_transfer` — at an Arabic reader, on the screen that records
 *     where a client's premium goes. The labels have existed all along: `ENUM_LABEL
 *     .PaymentChannelType` carries all four channel types in both languages, and `pcCustomer` /
 *     `pcInsurer` carry the two owner kinds — and THIS SCREEN ALREADY USED THEM, in the create
 *     form's own `<option>` list, four lines above the table that did not. No new word was needed.
 *
 * (2) AND `check:raw-values` IS STRUCTURALLY BLIND TO BOTH. Measured: that gate keys on field
 *     names typed as a PRISMA ENUM, and `PaymentChannel.ownerType` and `.channelType` are free
 *     `String` columns whose vocabulary lives in a schema doc comment — `// customer | insurer`
 *     and `// bank_transfer | cheque | card | cash`. So the gate reported *5 shape-A renders, all
 *     declared, 0 undeclared* while two undeclared ones sat here. It is the `patternType` class it
 *     already reports as unresolvable, one step further out: `patternType` at least shares a name
 *     with something the script can see. Recorded in the design register rather than fixed in the
 *     gate — widening it to every `String` column whose comment looks like a vocabulary is a
 *     matcher change with its own blast radius, and this batch is not where that gets decided.
 *
 * (3) THE INTRO WAS MUTED WITH `opacity: 0.75`, which globals.css forbids in as many words: it
 *     composites toward whatever is behind the element, so the rendered colour is one no token
 *     declared and axe measures the blend rather than the token.
 *
 * (4) THE LOADING STATE WAS A BARE `<p>` with the word "loading" and no shape, so the page jumped
 *     when the rows arrived. `SkeletonList` is the primitive that already existed for it.
 *
 * THE THREE EM DASHES ARE LEFT ALONE, DELIBERATELY. An em dash stands in for three different
 * facts — a value that does not exist yet, one that does not apply, and one withheld from this
 * reader — and which of them each cell means is a wording decision rather than a render. Measured
 * before leaving them: the i18n tree holds no general "not recorded" phrase to slice (the nearest,
 * `rcNoRenewalRequest`, is a whole sentence about a renewal request), and `bankName` on a CASH
 * channel genuinely DOES NOT APPLY while on a bank transfer it is NOT RECORDED — two different
 * sentences the screen cannot currently tell apart. They are in the register with that reading.
 *
 * WHY TWO TILES AND NOT FOUR. A tile shows something this screen's own read already returns, and
 * what it returns is the list — so the only honest figures are counts over it. Active and disabled
 * PARTITION that list and the list itself is immediately below, which is why neither tile needs a
 * denominator clause: the whole is on the screen. A third tile would have to be invented.
 */

const CHANNEL_TYPES = ['bank_transfer', 'cheque', 'card', 'cash'] as const;

export default function PaymentChannelsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  // Four-action Phase 4 — three codes, because adding a destination for client money and disabling one
  // are not one capability. A Finance officer can be given the LIST (which recording a receipt needs)
  // without either.
  const canCreate = hasPermission(user, 'payment-channel.create');
  const canDeactivate = hasPermission(user, 'payment-channel.deactivate');

  const [rows, setRows] = useState<PaymentChannel[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [ownerType, setOwnerType] = useState('customer');
  const [ownerId, setOwnerId] = useState('');
  const [channelType, setChannelType] = useState('bank_transfer');
  const [label, setLabel] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountLast4, setAccountLast4] = useState('');
  const [panelOpen, setPanelOpen] = useState(false);
  /*
   * THE OFFICE'S BANK REGISTER — owner decision 197 ruling 4, message 71 item 8.
   *
   * ⚠️ ITS OWN STATE AND ITS OWN EFFECT, never folded into `load()`: a failure reading a
   * REFERENCE list must not replace the register of channels with an error. ⟶ `null` on a failure
   * means «not known», and the bank field falls back to free text — which is what the api accepts
   * anyway, so a refused reference read costs a reader nothing.
   */
  const [banks, setBanks] = useState<BankRow[] | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(await listPaymentChannels());
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'pcRefusalAct', 'payment-channel.read')
          : actionErrorText(err, t, 'pcLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  /*
   * ⛔ NO `catch` THAT SETS AN ERROR, deliberately: the only consequence of this read failing is
   * that the bank field stays free text, which is the field's own shipped behaviour. Telling a
   * reader a reference list could not be read would be an alarm about something that costs them
   * nothing.
   */
  useEffect(() => {
    if (!user) return;
    void getBanks()
      .then(setBanks)
      .catch(() => setBanks(null));
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  const counts = useMemo(() => {
    const active = (rows ?? []).filter((r) => r.isActive).length;
    return { active, disabled: (rows ?? []).length - active };
  }, [rows]);

  /*
   * OWNER DECISION 172 — her sentences, UNDER the field. And 176 ruling 2 — the line above.
   *
   * ⛔ «{الخانة}» is each control's own printed label. `accountLast4` is the one worth naming: the
   * api validates it as four digits, and before this a reader who typed five saw
   * `accountLast4 must match /^[0-9]{4}$/` — a regular expression over a box on a finance screen.
   *
   * ⚠️ AND `customerId` AND `insurerId` SHARE ONE CONTROL. The form sends whichever the owner type
   * selects, so BOTH map to that picker's own label and only one can ever be refused at a time.
   * Mapping only one would leave the other falling to a sentence that names no field — true, and
   * less useful than the label the reader is looking at.
   *
   * ⛔ AND THE DISABLE ACTION IS NOT WIRED THROUGH THIS. It sends a path parameter and a reason and
   * has no form of its own, so there is no box for «{الخانة}» to name; it keeps `actionErrorText`.
   */
  const addErrors = useFieldErrors({
    customerId: t('pcCustomerIdLabel'),
    insurerId: t('pcInsurerIdLabel'),
    channelType: t('pcChannelTypeLabel'),
    label: t('pcLabelLabel'),
    bankName: t('pcBankNameLabel'),
    accountLast4: t('pcAccountLabel'),
  });

  /*
   * ⚠️ NO `FormEvent`: `components/ui/Form.tsx` prevents the browser's submit for every submit
   * now, so a handler taking an event only to prevent it is a handler the next caller writes
   * without one — which three shipped screens already had.
   */
  async function submit() {
    setBusy(true);
    setFormError(null);
    addErrors.clear();
    try {
      await createPaymentChannel({
        ownerType,
        ...(ownerType === 'customer'
          ? { customerId: ownerId.trim() }
          : { insurerId: ownerId.trim() }),
        channelType,
        label: label.trim(),
        ...(bankName.trim() ? { bankName: bankName.trim() } : {}),
        ...(accountLast4.trim() ? { accountLast4: accountLast4.trim() } : {}),
      });
      setOwnerId('');
      setLabel('');
      setBankName('');
      setAccountLast4('');
      await load();
    } catch (err) {
      addErrors.capture(err, 'pcAddError');
    } finally {
      setBusy(false);
    }
  }

  async function disable(id: string) {
    setBusy(true);
    setFormError(null);
    try {
      await disablePaymentChannel(id);
      await load();
    } catch (err) {
      setFormError(actionErrorText(err, t, 'pcDisableError'));
    } finally {
      setBusy(false);
    }
  }

  if (isLoading || !user) return null;

  /*
   * THE OWNER KIND, IN WORDS. A two-value vocabulary stored as a free string, so this resolves it
   * explicitly rather than through a label map: an unrecognised third value renders AS STORED
   * rather than as `undefined`, which is the notification-bell defect and the reason
   * `ENUM_LABEL` maps are `satisfies Labels<Union>` wherever the union is real.
   */
  const ownerKindLabel = (kind: string) =>
    kind === 'customer' ? t('pcCustomer') : kind === 'insurer' ? t('pcInsurer') : kind;

  const channelTypeLabel = (kind: string) =>
    kind in ENUM_LABEL.PaymentChannelType
      ? t(ENUM_LABEL.PaymentChannelType[kind as (typeof CHANNEL_TYPES)[number]])
      : kind;

  /*
   * ONE EMPTY CELL, TWO DIFFERENT FACTS — owner decision 60, and her own worked example.
   *
   * A blank bank name on a CASH channel means there is no bank to name; a blank one on a transfer
   * means somebody did not write it down. Those are not the same statement, and an em dash says
   * neither — which is exactly the question her walk kept running into: *was this forgotten, or
   * does it not apply?*
   *
   * ONLY `cash` IS TREATED AS NOT-APPLICABLE, and that is deliberately narrow. A cheque has a
   * drawee bank and a card has an issuer, so for those two a blank really is a gap. An unrecognised
   * type falls to the em dash as well: `channelType` is a free `String` whose vocabulary lives in a
   * schema doc comment, so a fifth value is representable, and defaulting an unknown type to *does
   * not apply* would be the system asserting something it cannot know.
   *
   * THE OTHER SIDE OF THE RULING IS WHY THIS IS NOT A GENERAL HELPER: *not recorded* has no word
   * yet, so the transfer case keeps its dash and is recorded in the register rather than being
   * cleared by stretching one of her three words onto it.
   */
  const absentBankDetail = (channelType: string) =>
    channelType === 'cash' ? t('commonNotApplicable') : '—';

  return (
    <main style={pageStackStyle}>
      {/*
        * `ListPage` — owner decision 195 ruling 1, on a STAGE-LESS register.
        *
        * ## 🔴 THE ADD FORM WAS A SEVEN-FIELD `Card` ABOVE THE REGISTER
        *
        * Her walk names this screen twice and the second note is about not understanding it at all
        * — «قنوات الدفع شاشتهم مش مفهومة … فهمني اكثر عنها» — and the first thing on it was a
        * seven-control form for adding a destination for client money, above the list of the
        * destinations that already exist. ⟶ The register first, «إضافة قناة» in the row panel.
        *
        * ⚠️ AND THE TWO FIGURE TILES STAY, in `above`. They are the only two numbers on the screen
        * and they answer the question the register is for — how many destinations are live and how
        * many are retired — so they belong above the list rather than inside it. ⛔ And they are
        * NOT a `DashboardPage` hero row: this screen's subject is the register, and a dashboard
        * template over a seven-column table would put the table second.
        *
        * ⚠️ AND THEY RENDER ONLY WITH ROWS, which is the shipped behaviour and right: «0 active,
        * 0 disabled» over an empty register is two figures restating the empty state.
        */}
      <ListPage
        title={t('pcHeading')}
        description={t('pcIntro')}
        createAction={
          canCreate ? (
            <Button onClick={() => setPanelOpen(true)} data-testid="pc-new">
              {t('pcAddButton')}
            </Button>
          ) : null
        }
        above={
          <>
            {rows && rows.length > 0 ? (
              <Tiles>
                <Tile
                  icon="coins"
                  value={formatNumber(counts.active, language)}
                  label={t('pcActive')}
                />
                <Tile
                  icon="clock"
                  value={formatNumber(counts.disabled, language)}
                  label={t('pcDisabled')}
                />
              </Tiles>
            ) : null}
            {/*
              OWNER DECISION 176 RULING 2 — the line above the form when two or more fields are
              wrong, a business refusal where the server named no field, and nothing where exactly
              one is wrong. `formError` comes FIRST because the DISABLE action sets it and carries
              no fields at all.
            */}
            {formError ?? addErrors.banner ? (
              <ErrorState title={(formError ?? addErrors.banner) as string} />
            ) : null}
          </>
        }
        list={{
          testId: 'payment-channels',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            /* Item 1 — the second column holds the owner's NAME, so the headings swap roles: the
               row's name says WHO, and this one says what KIND of owner. */
            t('pcColOwnerType'),
            t('pcColType'),
            t('pcLabelLabel'),
            t('pcColBank'),
            t('pcColAccount'),
            t('pcColStatus'),
          ],
          rows:
            rows === null
              ? null
              : rows.map((r) => ({
                  id: r.id,
                  /* ITEM 1 — the owner's name, whichever kind of owner it is, resolved by the api
                     through each entity's own resolver. `PaymentChannel` carries no FK to either
                     kind, so the owning row being GONE is a real state — and «we hold no name» is
                     still never «the name is this uuid». Owner decision 60 gives that state its
                     word: the id is HELD and does not resolve, which is the third of her three
                     cases exactly. */
                  /*
                   * 🔴 WALK FINDING F6, PATTERN ن٦ — «أسماء الشركات إنجليزية».
                   *
                   * ⚠️ THE RESOLVER WAS DROPPING A NAME IT HAD: `namesForInsurerIds`
                   * selects `legalNameAr` and returned only the Latin half, so this
                   * screen had one name to print. ⟶ `namePairsForInsurerIds` now, and
                   * the resolver nine other screens use picks the reader's own.
                   */
                  name:
                    r.ownerName === null
                      ? t('commonNameNotResolved')
                      : insurerDisplayName(
                          { name: r.ownerName, nameAr: r.ownerNameAr },
                          language,
                        ),
                  cells: [
                    ownerKindLabel(r.ownerType),
                    channelTypeLabel(r.channelType),
                    r.label,
                    r.bankName ?? absentBankDetail(r.channelType),
                    r.accountLast4
                      ? `••••${r.accountLast4}`
                      : absentBankDetail(r.channelType),
                    /*
                      A STATE READ BY ITS SHAPE BEFORE ITS COLOUR. `<strong>Active</strong>` beside
                      plain `Disabled` distinguished the two by weight alone, which is the one cue
                      a reader scanning a column does not pick up. A pill with a tone does it in
                      both themes, and the tone is chosen by MEANING: a disabled destination for
                      client money is not an error, it is retired.
                    */
                    <Badge key="status" tone={r.isActive ? 'success' : 'neutral'}>
                      {r.isActive ? t('pcActive') : t('pcDisabled')}
                    </Badge>,
                  ],
                  action:
                    canDeactivate && r.isActive ? (
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => void disable(r.id)}
                      >
                        {t('pcDisableButton')}
                      </Button>
                    ) : undefined,
                })),
          loadError,
          /* ⚠️ ONE PAGE, STATED: `GET /payment-channels` returns the array. */
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          panel: {
            open: panelOpen,
            heading: t('pcAddButton'),
            closeLabel: t('commonClose'),
            onClose: () => setPanelOpen(false),
            children: (
              <Form
                labels={{
                  ownerType: t('pcOwnerFieldLabel'),
                  ownerId:
                    ownerType === 'customer'
                      ? t('pcCustomerIdLabel')
                      : t('pcInsurerIdLabel'),
                  channelType: t('pcChannelTypeLabel'),
                  label: t('pcLabelLabel'),
                  bankName: t('pcBankNameLabel'),
                  accountLast4: t('pcAccountLabel'),
                }}
                onValidSubmit={() => void submit()}
                data-testid="pc-form"
              >
                <Field label={t('pcOwnerFieldLabel')}>
                  {(p) => (
                    <Select {...p} name="ownerType" value={ownerType} onChange={(e) => setOwnerType(e.target.value)}>
                      <option value="customer">{t('pcCustomer')}</option>
                      <option value="insurer">{t('pcInsurer')}</option>
                    </Select>
                  )}
                </Field>
                {/* ONE FIELD ON EITHER BRANCH, as of 2026-10-02. This used to say the insurer branch keeps a
                    raw id field because "insurers are a different list with a different search" — true when
                    written and false now that `GET /insurers/search` exists. The two branches point at
                    different SOURCES, which is exactly what a source is for; neither is a uuid box. */}
                {ownerType === 'customer' ? (
                  <EntitySearch
                    kind="customer"
                    name="ownerId"
                    value={ownerId}
                    onChange={setOwnerId}
                    label={t('pcCustomerIdLabel')}
                    required
                  />
                ) : (
                  <EntitySearch
                    kind="insurer"
                    name="ownerId"
                    value={ownerId}
                    onChange={setOwnerId}
                    label={t('pcInsurerIdLabel')}
                    required
                  />
                )}
                <Field label={t('pcChannelTypeLabel')} error={addErrors.fieldError('channelType')}>
                  {(p) => (
                    <Select
                      {...p}
                      name="channelType"
                      value={channelType}
                      onChange={(e) => setChannelType(e.target.value)}
                    >
                      {CHANNEL_TYPES.map((opt) => (
                        <option key={opt} value={opt}>
                          {t(ENUM_LABEL.PaymentChannelType[opt])}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label={t('pcLabelLabel')} required error={addErrors.fieldError('label')}>
                  {(p) => (
                    <TextInput
                      {...p}
                      name="label"
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                      placeholder={t('pcBankPlaceholder')}
                      required
                    />
                  )}
                </Field>
                {/*
                  🔴 THE BANK IS PICKED FROM THE OFFICE'S REGISTER -- owner decision 197
                  ruling 4, message 71 item 8. It was FREE TEXT, and message 70 §6 measured why:
                  the product HAS the register (`/provider-register-insurer` picks from it), and
                  the block was that `GET /reference-data` carries `provider.office.register`, a
                  PROVIDER code a broker does not hold -- so a picker there would 403 on every
                  load, which is decision 170's own defect.

                  ⟶ `GET /reference-data/banks` is gated on THIS screen's three codes (ANY-OF).
                  ⛔ No permission code minted and no role granted anything. ⛔ And it is a narrow
                  second route rather than a wider gate on the eight-list one: ruling 3 bounds a
                  widened route to what the picker DISPLAYS, and a broker choosing a bank has no
                  business being handed the licensing authorities and the rating agencies.

                  ⛔ THE STORED VALUE IS STILL THE NAME, not an id: `PaymentChannel.bankName` is a
                  `String?` and nothing on the wire changes. That is the
                  `/provider-register-insurer` call in reverse -- there the picker's value is an id
                  because the column holds one.

                  ⚠️ AND IT FALLS BACK TO FREE TEXT WHEN THE REGISTER IS EMPTY OR THE READ WAS
                  REFUSED, which is the same call that field already carried: a closed list over an
                  empty register is a field a reader cannot fill at all, and the api accepts any
                  string. ⛔ So the fallback is not defensive clutter -- it is the only honest
                  behaviour for a reference list that may not have been populated yet.
                */}
                <Field label={t('pcBankNameLabel')} error={addErrors.fieldError('bankName')}>
                  {(p) =>
                    banks !== null && banks.length > 0 ? (
                      <PickList
                        label={t('pcBankNameLabel')}
                        searchLabel={t('commonSearch')}
                        noMatchesLabel={t('commonNoMatches')}
                        options={banks.map((b) => ({
                          /*
                            ⚠️ `'AR'`, UPPER CASE — `Language` is `'AR' | 'EN'`, and `tsc` named my
                            lower-case comparison as having «no overlap». A string compared against
                            the wrong case would have silently chosen English for every Arabic
                            reader, which is exactly the class this screen's bank field is being
                            fixed for.
                          */
                          value: language === 'AR' ? b.nameAr : b.nameEn,
                          label: language === 'AR' ? b.nameAr : b.nameEn,
                        }))}
                        selected={bankName ? [bankName] : []}
                        onChange={(next) => setBankName(next[0] ?? '')}
                        visibleRows={6}
                        testId="pc-bank"
                        data-field="bankName"
                      />
                    ) : (
                      <TextInput {...p} name="bankName" value={bankName} onChange={(e) => setBankName(e.target.value)} />
                    )
                  }
                </Field>
                {/*
                  TWO ARIA-LABEL KEYS WERE WITHDRAWN HERE, AND ONE OF THEM WAS LESS ACCURATE THAN THE
                  VISIBLE LABEL IT OVERRODE.

                  This input carried `aria-label={t('pcAccountAria')}` — "Account last 4" — over a
                  visible label reading "Account (last 2–4 digits)". An `aria-label` REPLACES the
                  accessible name, so a screen-reader user was told the field wants four digits while a
                  sighted reader was told two to four, and the sighted one was right. The select above
                  carried `pcOwnerTypeAria`, whose value is character-for-character `pcColOwnerType` —
                  a second home for one string.

                  Both keys are gone in both languages and `Field` supplies the association through
                  `htmlFor`, so the accessible name IS the visible words. That is the general rule: an
                  `aria-label` on a control that already has a visible label is a second answer to what
                  the control is called, and the copy nobody proof-reads is the one that drifts.
                */}
                <Field label={t('pcAccountLabel')} error={addErrors.fieldError('accountLast4')}>
                  {(p) => (
                    <TextInput
                      {...p}
                      name="accountLast4"
                      value={accountLast4}
                      onChange={(e) => setAccountLast4(e.target.value)}
                      inputMode="numeric"
                      maxLength={4}
                    />
                  )}
                </Field>
                <Button type="submit" variant="primary" loading={busy}>
                  {busy ? t('pcSavingButton') : t('pcAddButton')}
                </Button>
              </Form>
            ),
          },
          labels: {
            name: t('pcOwnerLabel'),
            /* ⛔ NO `stage` AND NO `daysInStage`: a channel is active or retired, which the status
               column carries, and nothing records when it became either. */
            /*
             * 🔴 THE ACTION COLUMN WAS HEADED «الحالة» — the STATUS word, which this table
             * already uses for the status column four lines up. So the register drew two columns
             * with one heading, and the one holding the retire control claimed to hold a state.
             *
             * ⚠️ Found by the eye-gate's duplicate-heading check on its FIRST run (message 72
             * item 19) — the fourth instance of this class in one message, after
             * `/information-assets`, `/vendors` and message 70's `/knowledge-base`. ⛔ Nothing
             * else can see it: both headings are real keys in real columns.
             *
             * ⟶ `commonActions` («الإجراءات»), which is what every other list in the product
             * heads this column with.
             */
            action: canDeactivate ? t('commonActions') : undefined,
            empty: t('pcNone'),
            stripLabel: t('pcHeading'),
            terminalStripLabel: t('pcHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('pcLoading'),
          },
        }}
      />
    </main>
  );
}
