'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { consentVersionText } from '../../lib/pdpl/consent-version';
import { useAuth } from '../../lib/auth/auth-context';
import {
  createConsentRecord,
  downloadConsentSignedPaper,
  listConsentRecords,
  type ConsentRecord,
  type ConsentPurpose,
} from '../../lib/pdpl/consent-api';
import { isPermissionRefused } from '../../lib/auth/api-client';
import { hasPermission } from '../../lib/auth/permissions';
import { permissionRefusal } from '../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import {
  getConsentText,
  type ConsentTextView,
} from '../../lib/pdpl/consent-text-api';
import {
  ConsentChannelChoice,
  ConsentSignedPaper,
  ConsentTextShown,
} from '../compliance/ConsentCapture';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import { OpenPaperButton } from '../regulatory-returns/shared';
import { Button } from '../ui/Button';
import { ConsentWithdrawalPanel, type ConsentAct } from './ConsentWithdrawal';

// Part D §5.1 — the shared, reusable consent-capture control mounted at each
// of the backlog's named touchpoints that already has an existing customer-
// scoped screen (onboarding/KYC, needs & risk assessment, RFQ/market
// placement, cross-sell, up-sell). Lead capture is wired separately, at
// creation time (LeadIntakeForm), since a Lead pre-dates a Customer row.
// Claims and Group Medical/Life & Motor Fleet remain deliberate, documented
// gaps — see README § Known gaps — no Claims web UI and no InsuredPerson
// CRUD exist yet for a widget to attach to.

interface Props {
  /* The union, not `string`: this widget hands its value straight to
   * `createConsentRecord`, so a loose prop here is a loose write. */
  purpose: ConsentPurpose;
  label: string;
  customerId?: string;
  insuredPersonId?: string;
  /** Where this control stands inside the app, for the bell of a paper left behind. */
  formAddress: string;
  /** The list this control stands over reads itself again. */
  onChanged?: () => Promise<void>;
}

export function ConsentCaptureWidget({
  purpose,
  label,
  customerId,
  insuredPersonId,
  formAddress,
  onChanged,
}: Props) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const canManage = hasPermission(user, 'consent.manage');

  // undefined = still loading (avoids a flash of "not captured yet").
  const [record, setRecord] = useState<ConsentRecord | null | undefined>(
    undefined,
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [act, setAct] = useState<ConsentAct | null>(null);
  /*
   * 🔴 OWNER DECISION 189 RULING 1 — THE TYPED VERSION INPUT IS GONE FROM THE TOUCHPOINT WIDGET
   * TOO, AND THIS IS THE SURFACE THAT MATTERS MOST.
   *
   * MEASURED: this widget renders on SIX screens — `/customers/[id]`, `/opportunities/[id]`,
   * `/rfqs/[id]`, `/needs-assessments/[id]`, `/cross-sell/[id]` and `/up-sell/[id]` — which is
   * where consent is actually taken, while `/consent` is the register. So the version a real
   * customer's consent pointed at was a text box pre-filled with a `defaultConsentTextVersion`
   * prop, and an officer pressing «grant» accepted whatever it already said.
   *
   * ⟶ Her ruling: «لا كتابة يدوية لرقم الإصدار». The office's published text is READ and SHOWN,
   *   and the server resolves the version again at capture.
   */
  const [consentText, setConsentText] = useState<ConsentTextView | null>(null);
  /** Her row 27. ⛔ `null` until pressed — there is no safe default channel. */
  const [channel, setChannel] = useState<string | null>(null);
  /* OWNER DECISION 242/4 — the paper he signed, where there is one. While it is on its way neither
     decision is recorded: a consent saved without the paper its employee chose would say nothing
     about it. */
  const [signedPaper, setSignedPaper] = useState<UploadedPaper | null>(null);
  const [paperBusy, setPaperBusy] = useState(false);

  /*
   * The office's own published consent text. ⚠️ A SEPARATE read from the record's, because a
   * missing text is not an error — it is the state every office starts in, and her row 28 words it.
   */
  const loadText = useCallback(async () => {
    try {
      setConsentText(await getConsentText());
    } catch {
      /*
       * ⛔ SWALLOWED DELIBERATELY, and this is the one place in this build where that is right: a
       * failed text read leaves `consentText` null, which renders the «no text» branch and leaves
       * the capture controls inert — the same outcome as an office that has published none, and the
       * safe one. A visible error here would put a second failure message on six existing screens
       * for a widget that is a SECTION of each.
       */
      setConsentText(null);
    }
  }, []);

  const load = useCallback(async () => {
    try {
      const rows = await listConsentRecords({
        customerId,
        insuredPersonId,
        purpose,
      });
      setRecord(rows[0] ?? null); // newest first (API's own ordering)
      setError(null);
    } catch (err) {
      setRecord(null);
      setError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'consWidgetRefusalAct', 'consent.manage')
          : actionErrorText(err, t, 'consStatusLoadError'),
      );
    }
  }, [customerId, insuredPersonId, purpose, t]);

  useEffect(() => {
    if (!canManage) return;
    void (async () => {
      await load();
      /*
       * 🔴 OWNER DECISION 189 — and this call was MISSING for one commit, which `customers.spec.ts`
       * caught by timing out on a channel control that never rendered.
       *
       * `loadText` was defined and never invoked: my edit to this effect targeted a shape the file
       * does not have (`void load();` on its own line rather than inside an async IIFE), so the
       * replacement silently matched nothing. ⚠️ `tsc` was happy — an unused `useCallback` is a
       * valid expression — and the symptom was a capture surface permanently in its «no published
       * text» state, which is indistinguishable from an office that really has none.
       */
      await loadText();
    })();
  }, [canManage, load, loadText]);

  async function capture(decision: 'grant' | 'decline') {
    setBusy(true);
    setError(null);
    try {
      await createConsentRecord({
        customerId,
        insuredPersonId,
        purpose,
        granted: decision === 'grant',
        /*
         * Her row 27. ⛔ Non-null by the time this runs: both controls are disabled until a channel
         * is chosen, which is what makes «القناة بكبسة» a positive act rather than a default.
         */
        channel: channel ?? 'IN_PERSON',
        signedPaperId: signedPaper?.id,
      });
      setSignedPaper(null);
      await load();
      await onChanged?.();
    } catch (err) {
      setError(
        actionErrorText(err, t, 'consCaptureFailed'),
      );
    } finally {
      setBusy(false);
    }
  }

  if (!canManage) {
    return (
      <section
        style={{
          border: '1px solid var(--border-subtle)',
          borderRadius: 8,
          padding: '0.75rem 1rem',
          margin: '0.75rem 0',
        }}
      >
        <h3 style={{ margin: '0 0 0.35rem', fontSize: '0.95rem' }}>{label}</h3>
        <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)' }}>
          {permissionRefusal(t, 'consWidgetRefusalAct', 'consent.manage')}
        </p>
      </section>
    );
  }

  return (
    <section
      style={{
        border: '1px solid var(--border-subtle)',
        borderRadius: 8,
        padding: '0.75rem 1rem',
        margin: '0.75rem 0',
      }}
    >
      <h3 style={{ margin: '0 0 0.35rem', fontSize: '0.95rem' }}>{label}</h3>
      {error ? (
        <p
          role="alert"
          style={{ color: 'var(--danger-ink)', fontSize: '0.85rem' }}
        >
          {error}
        </p>
      ) : null}
      {record === undefined ? (
        <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)' }}>{t('consLoading')}</p>
      ) : record?.isActive ? (
        <div
          style={{
            display: 'flex',
            gap: '0.6rem',
            alignItems: 'center',
            fontSize: '0.85rem',
          }}
        >
          <span>
            {/* 🔴 CLOSURE B ITEMS 31 AND 14 ON ONE LINE, on the widget that captures a real
                customer's consent — rendered on SIX screens. It read «Granted 2026-11-19
                (v3)» at an Arabic reader: an English word, the ISO shape, and the UTC day.
                ⚠️ The version is kept in the line because it is what the consent POINTS AT
                (decision 189), and a consent record whose version is invisible cannot be
                checked against the text that was shown. */}
            {record.grantedAt
              ? t('consGrantedOn', {
                  التاريخ: formatDate(record.grantedAt, language),
                  الإصدار: consentVersionText(record.consentTextVersion),
                })
              : t('consGrantedDateUnknown', {
                  الإصدار: consentVersionText(record.consentTextVersion),
                })}
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setAct({ kind: 'withdraw', record })}
          >
            {t('consWithdrawButton')}
          </Button>
          {record.hasSignedPaper ? (
            <OpenPaperButton
              label={t('m18bConsentSignedPaperOpen')}
              fileName={null}
              fallbackName={t('m18bConsentSignedPaperFile')}
              fetchPaper={() => downloadConsentSignedPaper(record.id)}
              testId={`consent-signed-paper-open-${record.id}`}
            />
          ) : record.signedPaperErased ? (
            <span data-testid={`consent-signed-paper-erased-${record.id}`}>
              {t('m18bConsentSignedPaperErased')}
            </span>
          ) : null}
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '0.4rem', maxWidth: '24rem' }}>
          <p style={{ fontSize: '0.85rem', opacity: 0.7, margin: 0 }}>
            {record?.withdrawnAt
              ? /* CLOSURE B ITEMS 31 AND 14 — and it sits one line from
                   `consPreviouslyDeclined` («سبق الرفض.»), which is where the new
                   sentence's shape comes from: «سبق السحب في …» is that sibling's own
                   opening with the date this one has and that one does not. */
                t('consPreviouslyWithdrawn', {
                  التاريخ: formatDate(record.withdrawnAt, language),
                })
              : record
                ? t('consPreviouslyDeclined')
                : t('consNoDecisionYet')}
          </p>
          {/*
            🔴 OWNER DECISION 189 + 173 §و — THE TEXT IS SHOWN, THE CHANNEL IS PRESSED, AND THERE
            IS NOTHING TO TYPE.

            ⛔ And with no published text this renders her row 28's sentence and both controls stay
            inert — the api refuses too, which is the layer that holds for any other caller.
          */}
          {consentText?.inForce == null ? (
            <p role="status" data-consent-no-text="">
              {t('drConsentTextNotPublished')}
            </p>
          ) : (
            <>
              <ConsentTextShown text={consentText} />
              <ConsentChannelChoice value={channel} onChange={setChannel} />
              <ConsentSignedPaper
                value={signedPaper}
                onChange={setSignedPaper}
                onBusyChange={setPaperBusy}
                formAddress={formAddress}
                name={`signedPaper.${purpose}`}
                testId={`consent-signed-paper-${purpose}`}
              />
            </>
          )}
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              disabled={
                busy ||
                paperBusy ||
                consentText?.inForce == null ||
                channel === null
              }
              onClick={() => void capture('grant')}
            >
              {t('consGrant')}
            </button>
            <button
              type="button"
              disabled={
                busy ||
                paperBusy ||
                consentText?.inForce == null ||
                channel === null
              }
              onClick={() => void capture('decline')}
            >
              {t('consDecline')}
            </button>
          </div>
        </div>
      )}
      <ConsentWithdrawalPanel
        act={act}
        onClose={() => setAct(null)}
        onSaved={async () => {
          await load();
          await onChanged?.();
        }}
      />
    </section>
  );
}
