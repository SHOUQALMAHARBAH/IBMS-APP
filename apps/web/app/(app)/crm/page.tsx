'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { organisationInitials } from '../../../lib/i18n/initials';
import type { TranslationKey } from '../../../lib/i18n/translations';
import type { TimelineEvent } from '../../../lib/crm/crm-api';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { SentenceWithLink } from '../../../components/ui/SentenceWithLink';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  getCustomer360,
  INTERACTION_CHANNELS,
  logInteraction,
  type Customer360View,
  type InteractionChannel,
} from '../../../lib/crm/crm-api';
import { ApiError, isPermissionRefused } from '../../../lib/auth/api-client';
import {
  buttonStyle,
  errorStyle,
} from '../../../components/auth/auth-form.styles';
import {
  ActForm,
  ErrorState,
  PageHeader,
  SkeletonList,
} from '../../../components/ui';
import { cardMetaStyle, pageStackStyle } from '../../../components/lead/lead.styles';
import {
  crmCountRowStyle,
  crmFormRowStyle,
  crmKindBadgeStyle,
  crmPanelStyle,
  crmTimelineItemStyle,
  crmTimelineWhenStyle,
} from '../../../components/crm/crm.styles';
import { RecordPage } from '../../../components/templates';
import { Button, Field, Select, TextInput } from '../../../components/ui';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDateTime } from '../../../lib/i18n/format';
import { customerKindLabel } from '../../../lib/customer/customer-kind';
import { hasPermission } from '../../../lib/auth/permissions';
import { permissionRefusal, reducedCapability } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { ChooseCustomerFirst } from '../../../components/customer/ChooseCustomerFirst';

// Client-side hint only — the API enforces `interaction.log` on write
// regardless. Matches the seeded grant list for that permission (a superset
// of the `customer.360-view.read` roles: Placement/Claims/Finance can log a
// touchpoint but cannot read the 360° timeline back).

/**
 * A timeline row's status comes from whichever module raised it, so one
 * lookup table cannot serve it: a POLICY row carries a PolicyStatus, a CLAIM
 * row a ClaimStatus, a COMPLAINT row a ComplaintStatus, and an INTERACTION
 * row has no status at all. `kind` is what says which — this picks the map
 * from it rather than guessing from the value, which would collide the moment
 * two vocabularies share a word (CLOSED is in two of these three).
 */
function timelineStatusLabel(event: TimelineEvent): TranslationKey | null {
  if (!event.status) return null;
  const map =
    event.kind === 'POLICY'
      ? ENUM_LABEL.PolicyStatus
      : event.kind === 'CLAIM'
        ? ENUM_LABEL.ClaimStatus
        : event.kind === 'COMPLAINT'
          ? ENUM_LABEL.ComplaintStatus
          : null;
  // An unknown value is rendered as-is rather than crashing or blanking: the
  // server owns these vocabularies and may add one before the UI knows it.
  return (map as Record<string, TranslationKey> | null)?.[event.status] ?? null;
}

function TimelineList({ view }: { view: Customer360View }) {
  const { language, t } = useLanguage();
  if (view.timeline.length === 0) {
    return (
      <p style={{ color: 'var(--ink-secondary)', marginTop: '1rem' }}>
        {t('crmTimelineEmpty')}
      </p>
    );
  }
  return (
    <div style={{ marginTop: '1rem' }}>
      {view.timeline.map((event) => (
        <div key={`${event.kind}-${event.refId}`} style={crmTimelineItemStyle}>
          <span style={crmKindBadgeStyle}>
            {t(ENUM_LABEL.TimelineEventKind[event.kind])}
          </span>
          <div>
            <div>
              <strong>{event.title}</strong>
              {timelineStatusLabel(event) ? (
                <span style={{ opacity: 0.7 }}>
                  {' '}
                  — {t(timelineStatusLabel(event)!)}
                </span>
              ) : null}
            </div>
            {event.detail ? <div>{event.detail}</div> : null}
            <div style={crmTimelineWhenStyle}>
              {formatDateTime(event.at, language)}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * The screen's own refusal, already worded.
 *
 * ⚠️ THE FIELD IS `sentence` AND NOT `message`, WHICH IS A RENAME OWNER DECISION 172 EARNED. It held
 * one of HER sentences all along — `permissionRefusal`, `crmCustomerNotFound` or `actionErrorText`
 * — but a field called `message` read off an error-shaped object is indistinguishable at a glance
 * from the api's own prose, and `scripts/measurements/raw-server-text.py` counted it as exactly
 * that. ⟶ Renamed rather than exempted: an exemption would have hidden any FUTURE site in this file,
 * and the old name was the thing that was unclear.
 */
interface ViewError {
  refused: boolean;
  sentence: string;
}

function CrmForCustomer({ customerId }: { customerId: string }) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const canLog = hasPermission(user, 'interaction.log');

  const [view, setView] = useState<Customer360View | null>(null);
  const [viewError, setViewError] = useState<ViewError | null>(null);

  const [channel, setChannel] = useState<InteractionChannel>('CALL');
  const [summary, setSummary] = useState('');
  const [occurredAt, setOccurredAt] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);
  const [logOk, setLogOk] = useState(false);
  const [tab, setTab] = useState<string>('timeline');

  const load = useCallback(async () => {
    try {
      setView(await getCustomer360(customerId));
      setViewError(null);
    } catch (err) {
      setView(null);
      const status = err instanceof ApiError ? err.status : null;
      setViewError({
        refused: isPermissionRefused(err),
        sentence:
          isPermissionRefused(err)
            ? permissionRefusal(t, 'crmRefusalAct', 'customer.360-view.read')
            : status === 404
              ? t('crmCustomerNotFound')
              : actionErrorText(err, t, 'crmLoadError'),
      });
    }
  }, [customerId, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load, t]);

  async function submit() {
    setLogError(null);
    setLogOk(false);

    let occurredAtIso: string | undefined;
    if (occurredAt) {
      const parsed = new Date(occurredAt);
      if (Number.isNaN(parsed.getTime())) {
        setLogError(t('crmInvalidDate'));
        return;
      }
      occurredAtIso = parsed.toISOString();
    }

    setSubmitting(true);
    try {
      await logInteraction(customerId, {
        channel,
        summary: summary.trim(),
        occurredAt: occurredAtIso,
      });
      setSummary('');
      setOccurredAt('');
      setLogOk(true);
      await load();
    } catch (err) {
      setLogError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'crmLogRefusalAct', 'interaction.log')
          : actionErrorText(err, t, 'crmLogError'),
      );
    } finally {
      setSubmitting(false);
    }
  }

  // A 404 (or an unexpected error) leaves nothing to do on this screen.
  // A 403 on the 360° view does not: a role that holds `interaction.log`
  // but not `customer.360-view.read` still logs interactions here.
  if (viewError && !viewError.refused) {
    return (
      <p role="alert" style={errorStyle}>
        {viewError.sentence}
      </p>
    );
  }
  if (!view && !viewError) return <SkeletonList rows={4} label={t('crmLoading')} />;

  /*
   * 🔴 §5 — THIS SCREEN IS A ملف سجل, AND BEFORE MESSAGE 74 ROW 9c IT WORE NO BOARD AT ALL.
   *
   * A 360° view IS a record file: one customer, their identity at the top, their counts beside it
   * and their history below. It was drawn as a bare `<div>` with an `<h2>`, a faded line, a row of
   * four counts, a panel of raw `<label>`/`<select>`/`<input>` triples and an `<h3>` over the
   * timeline — so the thing a reader came for was below a form they may not even be able to use.
   *
   * ⚠️ AND THE TIMELINE AND THE LOG ARE TWO TABS. They are the two things anyone does here, and
   * stacking them put the history below a form every time — her «بتضلك تنزل لتحت» in another
   * costume. ⛔ No new Arabic: both tab words are this screen's own shipped headings.
   */
  const tabs = canLog
    ? ([
        { key: 'timeline', label: t('crmTimeline'), count: view?.counts.interactions ?? null },
        { key: 'log', label: t('crmLogHeading'), count: null },
      ] as const)
    : ([
        { key: 'timeline', label: t('crmTimeline'), count: view?.counts.interactions ?? null },
      ] as const);

  return (
    <RecordPage
      monogram={organisationInitials(view?.customer.legalName ?? '—')}
      name={<bdi>{view?.customer.legalName ?? t('commonNameNotResolved')}</bdi>}
      status={
        view
          ? {
              label: t(ENUM_LABEL.CustomerStatus[view.customer.status]),
              tone: 'neutral',
            }
          : null
      }
      /*
       * ⚠️ THE FOUR COUNTS ARE FACTS ABOUT THE RECORD, which is what this slot is. They were a
       * flex row of four spans under the name, each pairing its own label with its own figure.
       */
      facts={
        view
          ? [
              {
                label: null,
                value: t(customerKindLabel(view.customer)),
              },
              { label: t('crmCountInteractions'), value: view.counts.interactions },
              { label: t('crmCountPolicies'), value: view.counts.policies },
              { label: t('crmCountClaims'), value: view.counts.claims },
              { label: t('crmCountComplaints'), value: view.counts.complaints },
            ]
          : []
      }
      primaryAction={null}
      moreActions={null}
      journey={[]}
      journeyLabels={null}
      /*
       * ⚠️ A 403 ON THE 360° READ IS AN ALERT, NOT AN EMPTY SCREEN. A role holding
       * `interaction.log` but not `customer.360-view.read` still logs interactions here — the
       * comment above this function has said so since it was written — so the refusal belongs
       * beside the work rather than in place of it.
       */
      alerts={
        <>
          {/*
            ⛔ THE 403 IS SAID ONCE, AND THE FULL SUITE IS WHAT CAUGHT THE SECOND COPY. Moving
            this screen onto its board put the refusal in `alerts` while `reducedCapability` was
            still saying the same thing where the timeline would be — «strict mode violation:
            resolved to 2 elements», which is decision 153 ruling 1 arriving as a test failure.
            ⟶ The sentence stays where the missing thing IS, which is the timeline, because that
            is what the reader came for and what they are being refused.
          */}
          {logError ? <ErrorState title={logError} /> : null}
          {logOk ? <p role="status" style={crmLoggedStyle}>{t('crmLogged')}</p> : null}
        </>
      }
      tabs={tabs}
      activeTab={tab}
      onSelectTab={(key) => setTab(key)}
      tabStripLabel={view?.customer.legalName ?? t('crmHeading')}
    >
      {/*
        🔴 WALK 2 ROW 14 — `Field required` DRAWS THE MARK; ONLY A FORM ENFORCES IT.
        The three fields below already carried `required`, and the button carried the emptiness —
        so the mark was drawn and nothing read it. ⟶ `ActForm`: the button works, «الخانة»
        earns «{الخانة} مطلوبة.» under its own box, and focus goes to it.
      */}
      {tab === 'log' && canLog ? (
        <ActForm
          labels={{
            channel: t('crmChannelLabel'),
            summary: t('crmWhatHappened'),
            occurredAt: t('crmWhenOptional'),
          }}
          onValidSubmit={() => void submit()}
          submitLabel={t('crmLogButton')}
          busyLabel={t('crmLogging')}
          busy={submitting}
          style={crmPanelStyle}
          submitTestId="crm-log-interaction"
        >
          <Field label={t('crmChannelLabel')} name="channel">
            {(p) => (
              <Select
                {...p}
                name="channel"
                value={channel}
                onChange={(e) => setChannel(e.target.value as InteractionChannel)}
              >
                {INTERACTION_CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {t(ENUM_LABEL.InteractionChannel[c])}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t('crmWhatHappened')} name="summary" required>
            {(p) => (
              <TextInput
                {...p}
                name="summary"
                required
                dir="auto"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder={t('crmDetailPlaceholder')}
              />
            )}
          </Field>
          <Field label={t('crmWhenOptional')} name="occurredAt">
            {(p) => (
              <TextInput
                {...p}
                name="occurredAt"
                type="datetime-local"
                value={occurredAt}
                onChange={(e) => setOccurredAt(e.target.value)}
              />
            )}
          </Field>
        </ActForm>
      ) : view ? (
        <TimelineList view={view} />
      ) : (
        /*
         * 🔴 `role="alert"`, WHICH MY FIRST CONVERSION DROPPED. The shipped screen announced the
         * refusal; moving it here left it as a plain paragraph, so a sighted reader saw the
         * sentence and a screen-reader user was told nothing — the lying-by-omission class
         * `/leads/[id]`'s own comment records, reintroduced by a layout change.
         * ⚠️ `crm.spec.ts` named it by looking for `main [role="alert"]` and finding none.
         */
        <p role="alert" style={crmTimelineUnreadableStyle}>
          {reducedCapability(
            t,
            'crmTimelineCanAct',
            'crmTimelineCannotAct',
            'customer.360-view.read',
          )}
        </p>
      )}
    </RecordPage>
  );
}

/** The log confirmation and the unreadable-timeline line — declared, never an opacity. */
const crmLoggedStyle = { color: 'var(--ink-secondary)' } as const;
const crmTimelineUnreadableStyle = {
  color: 'var(--ink-secondary)',
  marginTop: 'var(--space-4)',
} as const;

function CrmFlow() {
  const router = useRouter();
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const customerId = searchParams.get('customerId') ?? '';

  if (!customerId) {
    /*
     * 🔴 WALK FINDING M18 — «أبواب لا تؤدّي». This returned a sentence telling the reader
     * to open the screen from `/customers` and come back, which made the nav item a door
     * that leads nowhere — pattern ن١٠, «شاشات في القائمة لا تُستعمَل منها».
     *
     * ⟶ The reader chooses the customer HERE now. ⛔ Not an office-wide list: that is a
     *   list widening and decision 170 ruling 1 reserves it to the owner — and this
     *   message's own walk finding K2 was answered the same way, with a picker rather
     *   than a widened `/policies`.
     *
     * ⚠️ AND THE OLD SENTENCE IS KEPT, demoted under the picker: arriving from a
     *   customer's own file is still a route, and it was never wrong — only lonely.
     */
    return (
      <ChooseCustomerFirst
        headingKey="crmHeading"
        introKey="crmIntro"
        sentenceKey="crmNoCustomerSelected"
        basePath="/crm"
        testId="crm"
      />
    );
  }

  return <CrmForCustomer customerId={customerId} />;
}

/*
 * 🔴 THE COLON TRIM MOVED TO `RecordPage` — WALK 17's CAPTURE IS WHAT ASKED FOR IT.
 *
 * This screen fixed «Interactions:: 1» with a LOCAL helper (message 74 row 9c), and the vendor
 * file then rendered «النوع:: processor» for the identical reason: a dictionary label that ends
 * in a colon, passed to a template that writes its own. ⟶ A per-site fix leaves the next caller,
 * and the next caller arrived. The helper is in the template now, so every `facts` row is safe
 * and this screen passes its four keys straight through.
 */

export default function CrmPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      {/*
        ⚠️ NO `PageHeader` HERE ANY MORE, AND THAT IS THE BOARD'S OWN RULE. A record file is
        headed by the RECORD — the customer's name, their status beside it — not by the screen's
        name, and drawing both put two headings in one viewport (153/1). `CrmFlow` still heads the
        «choose a customer first» state with the screen's name, because before a customer is
        chosen there is no record to head it with.
      */}
      <Suspense fallback={null}>
        <CrmFlow />
      </Suspense>
    </main>
  );
}
