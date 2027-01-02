'use client';

import { useCallback, useEffect, useState } from 'react';
import { isPermissionRefused } from '../../lib/auth/api-client';
import { consentVersionText } from '../../lib/pdpl/consent-version';
import { hasPermission } from '../../lib/auth/permissions';
import { useAuth } from '../../lib/auth/auth-context';
import {
  saveHandedPackage,
  type PackagePassword,
} from '../../lib/handed-package';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate, formatDateTime } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { createConsentRecord } from '../../lib/pdpl/consent-api';
import {
  getConsentText,
  type ConsentTextView,
} from '../../lib/pdpl/consent-text-api';
import {
  downloadRfqPackage,
  getSendReadiness,
  type SendReadinessLine,
} from '../../lib/rfq/module-6-api';
import { Button, Note, Select, TextInput } from '../ui';
import { PackagePasswordWindow } from '../paper/PackagePasswordWindow';
import { RfqLineFormPanel } from './RfqLineFormPanel';
import { RfqMailPanel } from './RfqMailPanel';
import {
  m6CardStyle,
  m6CheckLabelStyle,
  m6CheckStyle,
  m6HeadingStyle,
  m6HeldStyle,
  m6QuietStyle,
  m6RowStyle,
  m6StackStyle,
} from './module6.styles';

const CHANNELS = [
  { value: 'IN_PERSON', key: 'consentChannelInPerson' },
  { value: 'PHONE', key: 'consentChannelPhone' },
  { value: 'SIGNED_FORM', key: 'consentChannelSignedForm' },
] as const satisfies readonly { value: string; key: TranslationKey }[];

const FORM_SOURCE_KEY: Record<SendReadinessLine['formSource'], TranslationKey> =
  {
    INSURER_WORD_FILE: 'm6FormSourceWord',
    INSURER_FORM: 'm6FormSourceInsurer',
    OFFICE_FORM: 'm6FormSourceOffice',
  };

const MAIL_STATE_KEY: Record<
  NonNullable<SendReadinessLine['mail']>['state'],
  TranslationKey
> = {
  SENDING: 'c2MailStateUnknown',
  SENT: 'c2MailStateSent',
  FAILED: 'c2MailStateFailed',
};

function channelWord(
  channel: string | null,
  t: (key: TranslationKey) => string,
): string {
  const found = CHANNELS.find((c) => c.value === channel);
  return found ? t(found.key) : t('commonEmptyField');
}

/**
 * 🔴 MODULE 6, PART 1 — WHAT STANDS BETWEEN A CHOSEN COMPANY AND THE SEND, ONE CARD PER COMPANY.
 *
 * Owner decision 218 ruling 3: «a company the customer has not agreed to does not receive his
 * data». So the consent is PER COMPANY and each card carries its own box — UNTICKED, with the
 * channel and the text version beside it. Nothing here is pre-ticked, and ticking one company's
 * box says nothing about another's: each is its own consent record naming its own company.
 *
 * ⛔ THE API ENFORCES IT. This panel is where the employee does the work; `mark-sent` refuses a
 * company with no consent whatever the screen shows, and `heldSubmissionId` is that refusal
 * coming back — the card it names says why and puts the reader on its consent box.
 */
export function SendReadinessPanel({
  rfqId,
  names,
  heldSubmissionId,
  heldSentence,
  reloadSignal,
  onChanged,
  onSent,
}: {
  rfqId: string;
  /** submissionId → the company's display name, from the request the page already holds. */
  names: Record<string, string>;
  heldSubmissionId: string | null;
  heldSentence: string | null;
  /** Bumped by the page when a send succeeded, so the cards re-read. */
  reloadSignal: number;
  onChanged: () => void;
  /** A request left from the office's mailbox: the page reads the line again. */
  onSent: () => void;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const canConsent = hasPermission(user, 'consent.manage');
  const canFill = hasPermission(user, 'rfq.insurer.update');

  const [lines, setLines] = useState<SendReadinessLine[] | null>(null);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [consentText, setConsentText] = useState<ConsentTextView | null>(null);
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const [channel, setChannel] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [rowError, setRowError] = useState<Record<string, string>>({});
  const [formFor, setFormFor] = useState<string | null>(null);
  const [mailFor, setMailFor] = useState<string | null>(null);
  const [mailbox, setMailbox] = useState(false);
  const [password, setPassword] = useState<PackagePassword | null>(null);

  const load = useCallback(async () => {
    try {
      const view = await getSendReadiness(rfqId);
      // `?? []`: a payload with no lines is «nothing to prepare», not a crash. A fixture that
      // answers this route with another route's body took the whole request page down (the
      // class PR 119 met on `updatedAt` and PR 120 on `sourceFile`).
      setLines(view?.lines ?? []);
      setCustomerId(view?.customerId ?? null);
      setMailbox(view?.mailboxConnected === true);
      setLoadError(null);
    } catch (err) {
      // A reader without the code is shown the request as before; this panel is simply absent.
      if (isPermissionRefused(err)) {
        setLines([]);
        return;
      }
      setLoadError(actionErrorText(err, t, 'm6ReadinessLoadError'));
    }
  }, [rfqId, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load, reloadSignal]);

  useEffect(() => {
    if (!canConsent) return;
    void (async () => {
      try {
        setConsentText(await getConsentText());
      } catch {
        // No text read → the boxes stay inert, the same state as an office that published none.
        setConsentText(null);
      }
    })();
  }, [canConsent]);

  useEffect(() => {
    if (heldSubmissionId === null) return;
    document
      .getElementById(`m6-consent-${heldSubmissionId}`)
      ?.scrollIntoView({ block: 'center' });
  }, [heldSubmissionId]);

  async function recordConsent(line: SendReadinessLine) {
    if (customerId === null) return;
    setBusy(line.submissionId);
    setRowError((prev) => ({ ...prev, [line.submissionId]: '' }));
    try {
      await createConsentRecord({
        customerId,
        purpose: 'SHARING_WITH_INSURER',
        granted: true,
        channel: channel[line.submissionId],
        insurerId: line.insurerId,
      });
      await load();
      onChanged();
    } catch (err) {
      setRowError((prev) => ({
        ...prev,
        [line.submissionId]: actionErrorText(err, t, 'm6ConsentRecordError'),
      }));
    } finally {
      setBusy(null);
    }
  }

  async function download(line: SendReadinessLine) {
    setBusy(line.submissionId);
    setRowError((prev) => ({ ...prev, [line.submissionId]: '' }));
    try {
      setPassword(saveHandedPackage(await downloadRfqPackage(line.submissionId)));
    } catch (err) {
      setRowError((prev) => ({
        ...prev,
        [line.submissionId]: actionErrorText(err, t, 'm6PackageError'),
      }));
    } finally {
      setBusy(null);
    }
  }

  if (loadError) return <p role="alert">{loadError}</p>;
  if (lines === null || lines.length === 0) return null;

  const mailing = lines.find((line) => line.submissionId === mailFor) ?? null;
  const inForce = consentText?.inForce ?? null;
  const version = inForce === null ? null : String(inForce.versionNumber);

  return (
    <section style={m6StackStyle} data-testid="rfq-send-readiness">
      <p style={m6QuietStyle}>{t('m6SendIntro')}</p>
      <p style={m6QuietStyle}>{t('m6PackageHint')}</p>
      {lines.map((line) => {
        const name = names[line.submissionId] ?? line.insurerId;
        const held = heldSubmissionId === line.submissionId;
        const id = line.submissionId;
        return (
          <div
            key={id}
            style={held ? m6HeldStyle : m6CardStyle}
            data-testid={`rfq-readiness-${id}`}
            data-consent={line.consent ? 'granted' : 'missing'}
          >
            <h3 style={m6HeadingStyle}>{name}</h3>
            {held && heldSentence ? (
              <p role="alert" data-testid={`rfq-held-${id}`}>
                {heldSentence}
              </p>
            ) : null}
            {line.agreementSuspended ? (
              <Note tone="warning" data-testid={`rfq-suspended-${id}`}>
                {t('m6Suspended')}
                {line.suspensionNote
                  ? ` ${t('m6SuspendedReason', { السبب: line.suspensionNote })}`
                  : ''}
              </Note>
            ) : null}

            <div id={`m6-consent-${id}`} style={m6StackStyle}>
              {line.consent ? (
                <p style={m6QuietStyle} data-testid={`rfq-consent-granted-${id}`}>
                  {t('m6ConsentGranted', {
                    التاريخ: line.consent.grantedAt
                      ? formatDate(line.consent.grantedAt, language)
                      : t('commonEmptyField'),
                    القناة: channelWord(line.consent.channel, t),
                    الإصدار: consentVersionText(line.consent.consentTextVersion),
                  })}
                </p>
              ) : !canConsent ? (
                <p style={m6QuietStyle}>{t('m6ConsentMissing')}</p>
              ) : version === null ? (
                <p role="status" data-consent-no-text="">
                  {t('drConsentTextNotPublished')}
                </p>
              ) : (
                <>
                  <label style={m6CheckLabelStyle}>
                    <TextInput
                      type="checkbox"
                      style={m6CheckStyle}
                      checked={ticked[id] === true}
                      onChange={(e) =>
                        setTicked((prev) => ({ ...prev, [id]: e.target.checked }))
                      }
                      data-testid={`rfq-consent-box-${id}`}
                    />
                    <span>{t('m6ConsentBox', { الشركة: name })}</span>
                  </label>
                  <div style={m6RowStyle}>
                    <Select
                      aria-label={t('m6ConsentChannelFor', { الشركة: name })}
                      value={channel[id] ?? ''}
                      onChange={(e) =>
                        setChannel((prev) => ({ ...prev, [id]: e.target.value }))
                      }
                      data-testid={`rfq-consent-channel-${id}`}
                    >
                      <option value="">{t('consentChannelLabel')}</option>
                      {CHANNELS.map((c) => (
                        <option key={c.value} value={c.value}>
                          {t(c.key)}
                        </option>
                      ))}
                    </Select>
                    <span style={m6QuietStyle} data-testid={`rfq-consent-version-${id}`}>
                      {t('m6ConsentTextVersion', { الإصدار: version })}
                    </span>
                    {/*
                      🔴 WALK 2 ROW 14, MET ON THE WAY (decision 195 ruling 6).
                      `check:silent-disabled-buttons` does NOT see this one — its expression is
                      `ticked[id] !== true || !channel[id]`, a tick box and a bare negation, which
                      the gate's own header records as a shape it deliberately cannot read. It is
                      the same defect all the same: the control was pressed and said nothing.

                      ⛔ AND IT IS A REASON RATHER THAN AN `ActForm`, because `required` would
                      word it WRONGLY. The tick box's label is a whole sentence — «وافق العميل
                      على إرسال بياناته إلى {الشركة}» — and «{الخانة} مطلوبة.» built from it reads
                      as nonsense; the channel's label is a QUESTION, with the same result. ⟶ Two
                      sentences written for these two sites under decision 180 ruling 1, recorded
                      in `docs/arabic-written-by-engineer.md`, each naming the act the reader
                      still owes rather than the state of a box.
                    */}
                    <Button
                      variant="secondary"
                      disabled={
                        busy === id || ticked[id] !== true || !channel[id]
                      }
                      disabledReason={
                        ticked[id] !== true
                          ? t('m6ConsentNeedBox')
                          : !channel[id]
                            ? t('m6ConsentNeedChannel')
                            : undefined
                      }
                      onClick={() => void recordConsent(line)}
                      data-testid={`rfq-consent-record-${id}`}
                    >
                      {t('m6ConsentRecord')}
                    </Button>
                  </div>
                </>
              )}
            </div>

            <p style={m6QuietStyle} data-testid={`rfq-threshold-${id}`}>
              {t('m6ColResponse')}
              {': '}
              {t(
                line.thresholdSource === 'INSURER_AGREEMENT'
                  ? 'm6ThresholdAgreement'
                  : 'm6ThresholdOffice',
                { العدد: line.followUpThresholdDays },
              )}
            </p>

            {line.mail ? (
              <p
                style={m6QuietStyle}
                data-testid={`rfq-mail-state-${id}`}
                data-mail-state={line.mail.state}
              >
                {t(MAIL_STATE_KEY[line.mail.state], {
                  الموظف: line.mail.byName,
                  الوقت: formatDateTime(line.mail.at, language),
                })}{' '}
                <bdi>{line.mail.to}</bdi>
              </p>
            ) : null}

            <div style={m6RowStyle}>
              <span style={m6QuietStyle} data-testid={`rfq-form-source-${id}`}>
                {t(FORM_SOURCE_KEY[line.formSource])}
                {' · '}
                {t(line.formFilled ? 'm6FormFilled' : 'm6FormNotFilled')}
              </span>
              {canFill ? (
                <>
                  <Button
                    variant="secondary"
                    onClick={() => setFormFor(id)}
                    data-testid={`rfq-form-open-${id}`}
                  >
                    {t('m6FormFill')}
                  </Button>
                  {/* ⛔ A company on the portal keeps the portal: the mailbox is not a second way to it. */}
                  {line.status === 'READY_TO_SEND' && !line.onPortal ? (
                    <Button
                      variant="secondary"
                      disabled={!mailbox || line.consent === null}
                      disabledReason={
                        !mailbox
                          ? t('c2MailNoMailbox')
                          : line.consent === null
                            ? t('c2MailNeedsConsent')
                            : undefined
                      }
                      onClick={() => setMailFor(id)}
                      data-testid={`rfq-mail-open-${id}`}
                    >
                      {t('c2MailOpen')}
                    </Button>
                  ) : null}
                  <Button
                    variant="secondary"
                    disabled={busy === id}
                    onClick={() => void download(line)}
                    data-testid={`rfq-package-${id}`}
                  >
                    {t('m6PackageDownload')}
                  </Button>
                </>
              ) : null}
            </div>
            {rowError[id] ? <p role="alert">{rowError[id]}</p> : null}
          </div>
        );
      })}
      <RfqLineFormPanel
        submissionId={formFor}
        companyName={formFor ? (names[formFor] ?? '') : ''}
        onClose={() => setFormFor(null)}
        onSaved={() => void load()}
      />
      {mailing ? (
        <RfqMailPanel
          line={mailing}
          companyName={names[mailing.submissionId] ?? ''}
          onClose={() => {
            setMailFor(null);
            void load();
          }}
          onLeft={(shown) => {
            setMailFor(null);
            setPassword(shown);
            void load();
            onSent();
          }}
        />
      ) : null}
      {password ? (
        <PackagePasswordWindow
          shown={password}
          onClose={() => setPassword(null)}
        />
      ) : null}
    </section>
  );
}
