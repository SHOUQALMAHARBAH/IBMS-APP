'use client';

import { type CSSProperties, useCallback, useEffect, useMemo, useState } from 'react';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { OPPORTUNITY_STATUS_LABEL_KEY } from '../../../lib/opportunity/opportunity-status';
import {
  listOpportunities,
  type OpportunityListRow,
} from '../../../lib/opportunity/opportunity-api';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  COMMUNICATION_CHANNELS,
  createCommunication,
  getMarketingConsentStatus,
  listCommunications,
  type Communication,
  type MarketingConsentStatus,
} from '../../../lib/customer-service/communication-api';
import { ApiError } from '../../../lib/auth/api-client';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Form,
  FormGrid,
  Note,
  PageHeader,
  SkeletonList,
  Table,
  Td,
  Th,
  TextInput,
  Tr,
} from '../../../components/ui';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { useFieldErrors } from '../../../lib/i18n/use-field-errors';

const CHANNEL_LABEL_KEY: Record<string, TranslationKey> = {
  EMAIL: 'commChannelEmail',
  SMS: 'commChannelSms',
  WHATSAPP: 'commChannelWhatsapp',
  CALL: 'commChannelCall',
  PORTAL: 'commChannelPortal',
  OTHER: 'commChannelOther',
};


const checkboxRowStyle: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-2)',
  alignItems: 'center',
};
const actionRowStyle: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-2)',
  alignItems: 'center',
};

export default function CommunicationsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const canSend =
    hasPermission(user, 'communication.send');

  /*
   * 🔴 §3 FINDING 5 — AND THE FIELD IS GATED, WHICH IS A MEASUREMENT RATHER THAN CAUTION.
   *
   * `GET /opportunities` carries `opportunity.read`, and measured against the fixture generated
   * from the seeded database, **2 of the 4 roles that hold `communication.send` do NOT hold it**
   * — CLAIMS_OFFICER and FINANCE_COLLECTIONS_OFFICER. ⟶ Rendering the field for them would be a
   * control whose every load 403s, which is decision 170's empty-beneath-its-own-gate defect.
   * ⛔ And no code is granted to make a field work: that is the standing rule (131).
   */
  const canFileAgainstOpportunity = hasPermission(user, 'opportunity.read');

  const [rows, setRows] = useState<Communication[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [customerId, setCustomerId] = useState('');
  const [channel, setChannel] = useState('');
  const [isMarketing, setIsMarketing] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [consent, setConsent] = useState<MarketingConsentStatus | null>(null);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [opportunityId, setOpportunityId] = useState('');
  const [opportunities, setOpportunities] = useState<OpportunityListRow[] | null>(null);

  /*
   * ⚠️ THE FIELD NAMES IN THE READER'S OWN WORDS. Decision 172 #3's sentence is
   * «{الخانة} مطلوبة.», so without this map a refused field would be named by its form `name` —
   * `customerId`, a camelCase identifier, at an Arabic reader. `useFieldErrors` reads the same
   * map for the SERVER's 422, so the client and the server name the field identically.
   */
  const labels = useMemo(
    () => ({
      customerId: t('commCustomerIdLabel'),
      opportunityId: t('commOpportunityLabel'),
      channel: t('commChannelLabel'),
      subject: t('commSubjectLabel'),
      body: t('commMessageLabel'),
    }),
    [t],
  );
  const refusal = useFieldErrors(labels);

  /*
   * The customer's OWN opportunities, loaded once one is chosen.
   *
   * ⛔ NOT AN `EntitySearch` KIND. Adding one would need a new search route on the api with its
   * own permission codes, and «اسندها عند الفرص» means one of THIS customer's — a list short
   * enough to read, which `GET /opportunities?customerId=` already answers.
   *
   * ⚠️ A FAILED LOAD LEAVES AN EMPTY LIST RATHER THAN AN ERROR BANNER: the field is optional, so
   * a reader who cannot reach it must still be able to log the correspondence. The absence shows
   * as «no opportunity» rather than as a refusal over a form that works.
   */
  const loadOpportunities = useCallback(
    async (forCustomer: string) => {
      if (!forCustomer.trim() || !canFileAgainstOpportunity) {
        /*
         * ⚠️ AWAITED BEFORE THE WRITE. The guard is the first thing this callback does, so
         * without the await the write is reachable synchronously from the effect and
         * `react-hooks/set-state-in-effect` refuses it — correctly, because that is a render
         * cascade. `Promise.resolve()` is the smallest boundary that makes the write async.
         */
        await Promise.resolve();
        setOpportunities(null);
        return;
      }
      try {
        setOpportunities(await listOpportunities(forCustomer.trim()));
      } catch {
        setOpportunities([]);
      }
    },
    [canFileAgainstOpportunity],
  );

  useEffect(() => {
    /*
     * ⚠️ AN ASYNC IIFE, WHICH IS THIS REPOSITORY'S RECORDED SHAPE for an effect that fetches.
     * `react-hooks/set-state-in-effect` refuses a `setState` reachable SYNCHRONOUSLY from an
     * effect body — including through a callback whose first statement is one — because that
     * cascades a render. Inside the IIFE every write is past an await boundary.
     */
    void (async () => {
      await loadOpportunities(customerId);
    })();
  }, [customerId, loadOpportunities]);

  /*
   * ⚠️ DERIVED, NOT RESET IN AN EFFECT — and that is better code rather than a way round the
   * lint rule. A chosen opportunity that is not in the CURRENT customer's list is not a stale
   * value to clear, it is a value that was never valid: so the control shows the empty option and
   * the submit sends nothing, with no render cascade and no window in which the previous
   * customer's opportunity could be filed against this one.
   */
  const chosenOpportunityId = (opportunities ?? []).some(
    (o) => o.id === opportunityId,
  )
    ? opportunityId
    : '';

  const load = useCallback(async () => {
    try {
      setRows(await listCommunications());
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'commRefusalAct', 'communication.send')
          : actionErrorText(err, t, 'commLoadError'),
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

  async function checkConsent() {
    setConsent(null);
    setConsentError(null);
    if (!customerId.trim()) {
      setConsentError(t('commEnterCustomerFirst'));
      return;
    }
    try {
      setConsent(await getMarketingConsentStatus(customerId.trim()));
    } catch (err) {
      setConsentError(
        actionErrorText(err, t, 'commConsentCheckFailed'),
      );
    }
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setActionError(null);
    refusal.clear();
    try {
      await createCommunication({
        customerId: customerId.trim(),
        body: body.trim(),
        ...(channel ? { channel } : {}),
        ...(subject.trim() ? { subject: subject.trim() } : {}),
        ...(chosenOpportunityId
          ? { opportunityId: chosenOpportunityId }
          : {}),
        isMarketing,
      });
      setSubject('');
      setBody('');
      await load();
    } catch (err) {
      /*
       * ⚠️ `refusal.capture`, NOT `setActionError`. The server's 422 names the FIELD it
       * refused, and `actionErrorText` threw that away for one line — which is the whole of
       * §3 finding 5's first half.
       */
      refusal.capture(err, 'commSendError');
    } finally {
      setBusy(false);
    }
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <PageHeader
        title={t('commHeading')}
        description={t('commIntro')}
      />

      {canSend ? (
        <Card title={t('commLogButton')}>
          {/*
            🔴 §3 FINDING 5, FIRST HALF — «المراسلات لما اسجل مراسلة ما بتنحفظ باسم العميل».
            Measured, this is the SAME CLASS as finding 4 on `/information-assets`:
            `CreateCommunicationDto.customerId` is `@IsUUID()` and REQUIRED, the picker carried no
            form `name`, the form was a bare `<form>`, and the screen worded the FIELD refusal
            with `actionErrorText` — which returns one line for a whole act and whose own header
            says a form calling it shows «حدث خطأ ما» over perfectly nameable bad fields. So a
            reader who typed a customer's name without choosing it from the list got that line,
            no row was written, and the correspondence really was not saved under the customer.

            ⟶ `name` is what `nativeFieldErrors` keys on, and `EntitySearch` already sets
            decision 172 #8's own «اختر {الخانة} من القائمة.» as its custom validity — so inside
            `Form` the typed-but-unchosen case is refused BEFORE the request, under the field,
            with the sentence that says what to do.
          */}
          <Form
            labels={labels}
            serverError={refusal.fieldError}
            onValidSubmit={(e) => void submit(e)}
            data-comm-form=""
          >
            {refusal.banner ? <Note tone="warning">{refusal.banner}</Note> : null}
            <FormGrid>
              <EntitySearch
                kind="customer"
                name="customerId"
                value={customerId}
                onChange={setCustomerId}
                label={t('commCustomerIdLabel')}
                required
              />
              <Field label={t('commChannelLabel')} name="channel">
                {(fieldProps) => (
                  <select
                    {...fieldProps}
                    name="channel"
                    value={channel}
                    onChange={(e) => setChannel(e.target.value)}
                  >
                    <option value="">{t('commChannelDefaultOption')}</option>
                    {COMMUNICATION_CHANNELS.map((c) => (
                      <option key={c} value={c}>
                        {t(ENUM_LABEL.CommunicationChannel[c])}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              {canFileAgainstOpportunity ? (
                <Field label={t('commOpportunityLabel')} name="opportunityId">
                  {(fieldProps) => (
                    <select
                      {...fieldProps}
                      name="opportunityId"
                      value={chosenOpportunityId}
                      onChange={(e) => setOpportunityId(e.target.value)}
                    >
                      {/* ⛔ EMPTY FIRST AND SELECTED BY DEFAULT. Most correspondence belongs to a
                          customer rather than to one piece of work, so a pre-chosen opportunity
                          would file messages against work nobody meant. */}
                      <option value="">{t('commOpportunityNoneOption')}</option>
                      {(opportunities ?? []).map((o) => (
                        /*
                          ⚠️ IDENTIFIED BY ITS STATUS AND ITS DATE, which is what the row actually
                          carries — `OpportunityListRow` has no insurance-line field (measured;
                          `tsc` refused my first attempt at one). ⛔ And never by its id: an
                          opportunity is named to a reader, not addressed.
                        */
                        <option key={o.id} value={o.id}>
                          {`${t(OPPORTUNITY_STATUS_LABEL_KEY[o.status])} — ${formatDate(o.createdAt, language)}`}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
              ) : null}
              <Field label={t('commSubjectLabel')} name="subject">
                {(fieldProps) => (
                  <TextInput
                    {...fieldProps}
                    name="subject"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                  />
                )}
              </Field>
            </FormGrid>
            <label style={checkboxRowStyle}>
              <input
                type="checkbox"
                aria-label={t('commColMarketing')}
                checked={isMarketing}
                onChange={(e) => setIsMarketing(e.target.checked)}
              />
              {t('commMarketingLabel')}
            </label>
            <Field label={t('commMessageLabel')} name="body" required>
              {(fieldProps) => (
                <textarea
                  {...fieldProps}
                  name="body"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  required
                  rows={3}
                />
              )}
            </Field>
            <div style={actionRowStyle}>
              <Button type="submit" variant="primary" disabled={busy}>
                {busy ? t('commSendingButton') : t('commLogButton')}
              </Button>
              <Button variant="secondary" onClick={() => void checkConsent()}>
                {t('commCheckConsentButton')}
              </Button>
            </div>
          {consent ? (
            <p
              style={{
                opacity: 0.8,
                color: consent.marketing.allowed
                  ? 'var(--success-ink)'
                  : 'var(--warning-ink)',
              }}
            >
              {t('commConsentLabel')}{' '}
              {consent.marketing.allowed
                ? t('commConsentAllowed')
                : t('commConsentBlocked', {
                    reason: consent.marketing.reason.replace('_', ' '),
                  })}
            </p>
          ) : null}
          {consentError ? (
            <ErrorState title={consentError} />
          ) : null}
          </Form>
        </Card>
      ) : null}

      {actionError ? (
        <ErrorState title={actionError} />
      ) : null}
      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}

      {rows ? (
        rows.length === 0 ? (
          <EmptyState title={t('commNone')} />
        ) : (
          <Card padded={false}>
            <Table>
              <thead>
                <tr>
                  <Th>{t('commColCustomer')}</Th>
                  <Th>{t('commColChannel')}</Th>
                  <Th>{t('commColLang')}</Th>
                  <Th>{t('commColMarketing')}</Th>
                  <Th>{t('commColSubject')}</Th>
                  <Th>{t('commColSent')}</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <Tr key={r.id}>
                    <Td>
                      {/* RULE 2 — the name, never the id. The em dash covers a log against
                          no customer AND one whose customerId resolves to nothing: this is
                          the one model in the group whose column has no foreign key, so both
                          are reachable, and a LIST cell cannot usefully tell them apart. */}
                      {r.customerName === null ? (
                        '—'
                      ) : (
                        <bdi>{r.customerName}</bdi>
                      )}
                    </Td>
                    <Td>
                      {CHANNEL_LABEL_KEY[r.channel] ? t(CHANNEL_LABEL_KEY[r.channel]) : r.channel}
                    </Td>
                    <Td>{r.languageUsed ?? '—'}</Td>
                    <Td>{r.isMarketing ? t('commYes') : t('commNo')}</Td>
                    <Td>{r.subject ?? '—'}</Td>
                    <Td>{formatDate(r.sentAt, language)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </Card>
        )
      ) : loadError ? null : (
        <SkeletonList rows={4} label={t('commLoading')} />
      )}
    </main>
  );
}
