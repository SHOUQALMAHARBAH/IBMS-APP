'use client';

import { useCallback, useEffect, useState } from 'react';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  PRIVACY_NOTICE_TOUCHPOINTS,
  createPrivacyNotice,
  listPrivacyNotices,
  recordPrivacyNoticeLegalReview,
  type PrivacyNotice,
} from '../../../lib/pdpl/privacy-notice-api';
import { ApiError } from '../../../lib/auth/api-client';
import {
  Card,
  ConfirmButton,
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
import { hasAnyPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

const ROLES = [
  'privacy-notice.publish',
];


export default function PrivacyNoticesPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const canManage = hasAnyPermission(user, ROLES);

  const [rows, setRows] = useState<PrivacyNotice[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [touchpoint, setTouchpoint] = useState<string>(PRIVACY_NOTICE_TOUCHPOINTS[0]);
  const [textEn, setTextEn] = useState('');
  const [textAr, setTextAr] = useState('');

  const load = useCallback(async () => {
    try {
      setRows(await listPrivacyNotices());
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'pnRefusalAct', 'privacy-notice.read')
          : actionErrorText(err, t, 'pnLoadError'),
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

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'pnActionError'),
      );
    } finally {
      setBusy(false);
    }
  }

  /*
   * ⚠️ NO `FormEvent` ANY MORE. It existed only to `preventDefault()` a native submit, and the
   * control that calls this is a button inside a dialog now — there is no submit to prevent. A
   * parameter kept «just in case» would be a parameter the next caller has to invent a value for.
   */
  async function submit() {
    await run(async () => {
      await createPrivacyNotice({ touchpoint, textEn: textEn.trim(), textAr: textAr.trim() });
      setTextEn('');
      setTextAr('');
    });
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <PageHeader
        title={t('pnHeading')}
        description={t('pnIntro')}
      />

      {actionError ? (
        <ErrorState title={actionError} />
      ) : null}
      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}

      {canManage ? (
        <form
          /* ⛔ NO SUBMIT HANDLER. Enter inside a field must not publish a notice: the dialog
             is the only way through, and `ConfirmButton` is a plain button. */
          onSubmit={(event) => event.preventDefault()}
          style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'flex-end', margin: '0.75rem 0' }}
        >
          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            {t('pnTouchpointLabel')}
            <select
              aria-label={t('pnTouchpointLabel')}
              value={touchpoint}
              onChange={(e) => setTouchpoint(e.target.value)}
            >
              {PRIVACY_NOTICE_TOUCHPOINTS.map((opt) => (
                <option key={opt} value={opt}>
                  {t(ENUM_LABEL.PrivacyNoticeTouchpoint[opt])}
                </option>
              ))}
            </select>
          </label>
          {/*
            * CLOSURE B ITEM 21 — THE ARABIC NOTICE IS WRITTEN FIRST, and these two blocks were
            * the other way round until 2026-12-05.
            *
            * Her item reads «**باقٍ:** العربي أولاً في إشعار الخصوصية» — the confirm-dialog half
            * shipped in message 65, and this is what was left of it. The screen that composes the
            * notice a CUSTOMER reads put the English box first, so the person writing it typed
            * English first and the Arabic second, on an Arabic-first platform.
            *
            * ⚠️ AND THE CENSUS HAD THIS ROW AS **DONE**, on the evidence «renders `textAr` first
            * and the DTO has no English twin». Both halves were false: the form rendered `textEn`
            * first and `submit()` sends both. The row is corrected in
            * `closure-b-41-text-items-measured.md` with the measurement rather than the claim.
            *
            * ⛔ NEITHER FIELD'S `required` IS TOUCHED. Item 15 asks «العربي إجباري والإنجليزي
            * اختياري» for four screens and was re-measured as nothing-to-do for this one; what
            * item 21 asks for is the ORDER, and changing more than the order here would answer a
            * different item with no measurement behind it.
            */}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            {t('pnTextArLabel')}
            <textarea
              aria-label={t('pnTextArLabel')}
              dir="rtl"
              value={textAr}
              onChange={(e) => setTextAr(e.target.value)}
              required
              rows={3}
              style={{ minWidth: '20rem' }}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            {t('pnTextEnLabel')}
            <textarea
              aria-label={t('pnTextEnLabel')}
              value={textEn}
              onChange={(e) => setTextEn(e.target.value)}
              required
              rows={3}
              style={{ minWidth: '20rem' }}
            />
          </label>
          {/*
            * OWNER MESSAGE 65 §2 — PUBLISHING A PRIVACY NOTICE ASKS FIRST, AND IT IS THE ACT THE
            * MESSAGE NAMES BY NAME.
            *
            * ⚠️ MEASURED: there is no «publish» route on this screen at all. `createPrivacyNotice`
            * IS the publish — the row it writes carries a `publishedAt` and the permission behind
            * it is `privacy-notice.publish` — so a matcher looking for a publishing verb finds
            * nothing here, and the act is a plain form submit.
            *
            * ⛔ IT IS NO LONGER `type="submit"`. A submit button is reachable by Enter from inside
            * any field in the form, so a reader tabbing through a notice's Arabic text could
            * publish it to every customer with one keystroke and no dialog at all. The dialog is
            * only a dialog if nothing can get past it.
            */}
          <ConfirmButton
            variant="primary"
            tone="primary"
            disabled={busy}
            onConfirm={() => submit()}
            triggerLabel={busy ? t('pnPublishingButton') : t('pnPublishButton')}
            confirmLabel={t('pnPublishButton')}
            cancelLabel={t('commonCancel')}
            heading={t('commonConfirmHeading')}
            body={t('pnPublishButton')}
            irreversibleNote={t('commonIrreversible')}
            testId="privacy-notice-publish"
          />
        </form>
      ) : null}

      {rows ? (
        rows.length === 0 ? (
          <EmptyState title={t('pnNone')} />
        ) : (
          <Card padded={false}>
            <Table>
              <thead>
                <tr>
                  <Th>{t('pnTouchpointLabel')}</Th>
                  <Th>{t('pnColVersion')}</Th>
                  <Th>{t('pnColPublished')}</Th>
                  <Th>{t('pnColLegallyReviewed')}</Th>
                  <Th>{t('pnColAction')}</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((n) => (
                  <Tr key={n.id}>
                    {/* 🔴 Item 13 — the word, not the stored token. The `<select>` above this
                        table has always rendered it through this same map. */}
                    <Td>{t(ENUM_LABEL.PrivacyNoticeTouchpoint[n.touchpoint])}</Td>
                    <Td>{n.versionNumber}</Td>
                    {/* 🔴 Item 14 — an ISO slice is never a date (decision 156 ruling 1). */}
                    <Td>{formatDate(n.publishedAt, language)}</Td>
                    <Td>
                      {n.legallyReviewedAt
                        ? formatDate(n.legallyReviewedAt, language)
                        : '—'}
                    </Td>
                    <Td>
                      {canManage && !n.legallyReviewedAt ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void run(() => recordPrivacyNoticeLegalReview(n.id))}
                        >
                          {t('pnRecordLegalReviewButton')}
                        </button>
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
        <SkeletonList rows={4} label={t('pnLoading')} />
      )}
    </main>
  );
}
