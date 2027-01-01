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
  PRIVACY_NOTICE_PARTS,
  type PrivacyNotice,
  type PrivacyNoticePart,
} from '../../../lib/pdpl/privacy-notice-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import {
  Button,
  ConfirmDialog,
  ErrorState,
  Field,
  Form,
  PageHeader,
  Select,
  Tabs,
  TextArea,
} from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import {
  cfListStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../../../components/claim/claim-follow.styles';
import { CheckRow } from '../../../components/employee/staff-form';
import { noticePartsStyle } from '../../../components/pdpl/consent.styles';
import { PrivacyNoticeDeliveryPane } from '../../../components/pdpl/PrivacyNoticeDeliveryPane';
import { hasAnyPermission, hasPermission } from '../../../lib/auth/permissions';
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
  // Module 4 item 15 — telling the customers is its own code and its own tab.
  const canNotify = hasPermission(user, 'privacy-notice.notify');
  const canRead = hasPermission(user, 'privacy-notice.read');
  const [chosenTab, setChosenTab] = useState<'notices' | 'tell'>('notices');
  const tab =
    canNotify && (chosenTab === 'tell' || !canRead) ? 'tell' : 'notices';

  const [rows, setRows] = useState<PrivacyNotice[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [touchpoint, setTouchpoint] = useState<string>(PRIVACY_NOTICE_TOUCHPOINTS[0]);
  const [textEn, setTextEn] = useState('');
  const [textAr, setTextAr] = useState('');
  const [contents, setContents] = useState<PrivacyNoticePart[]>([]);
  const [panelOpen, setPanelOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(await listPrivacyNotices());
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'pnRefusalAct', 'privacy-notice.read')
          : actionErrorText(err, t, 'pnLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);
  useEffect(() => {
    if (!user || tab !== 'notices') return;
    void (async () => {
      await load();
    })();
  }, [user, tab, load, t]);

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
      await createPrivacyNotice({ touchpoint, textEn: textEn.trim(), textAr: textAr.trim(), contents });
      setContents([]);
      setTextEn('');
      setTextAr('');
      /* ⚠️ The panel closes on SUCCESS only. A failure leaves the typed text where it is, because
         re-typing an Arabic privacy notice is not a reasonable price for one refused request. */
      setPanelOpen(false);
    });
  }

  if (isLoading || !user) return null;

  const missing = PRIVACY_NOTICE_PARTS.filter((part) => !contents.includes(part));

  const strip = canNotify ? (
    <Tabs
      tabs={[
        ...(canRead
          ? [{ key: 'notices', label: t('pnHeading'), count: null }]
          : []),
        { key: 'tell', label: t('m4PnTab'), count: null },
      ]}
      active={tab}
      onSelect={(key) => setChosenTab(key === 'tell' ? 'tell' : 'notices')}
      label={t('pnHeading')}
    />
  ) : null;

  if (tab === 'tell')
    return (
      <main style={pageStackStyle}>
        <PageHeader title={t('pnHeading')} description={t('pnIntro')} />
        {strip}
        <PrivacyNoticeDeliveryPane />
      </main>
    );

  return (
    <main style={pageStackStyle}>
      {/*
        * `ListPage` — owner decision 195 ruling 1, on a STAGE-LESS list whose CREATE FORM WAS ABOVE
        * ITS TABLE.
        *
        * 🔴 AND THIS SCREEN IS INVISIBLE TO `check:form-first-viewport`, WHICH IS THE FINDING.
        * That gate looks for a form whose submit handler WRITES, and this one's `onSubmit` only
        * called `preventDefault()` — on purpose, recorded below — so a screen that opened on a
        * three-control publish form sat outside the population written to find exactly that.
        *
        * ⟶ The notices come first and «نشر إصدار جديد» opens the form in the row panel. That key
        * NAMES ITS OBJECT already (195/2: a new version), so no Arabic was written.
        *
        * ## ⚠️ AND THE PUBLISH IS A SUBMIT AGAIN, WHICH REVERSES A COMMENT RATHER THAN IGNORING IT
        *
        * The old form's own note said: «⛔ IT IS NO LONGER type="submit". A submit button is
        * reachable by Enter from inside any field in the form, so a reader tabbing through a
        * notice's Arabic text could publish it to every customer with one keystroke and no dialog
        * at all.» The hazard was real and the reasoning held — but it also meant `ConfirmButton`
        * fired `submit()` with NO validity check, so an empty Arabic text reached the api and came
        * back as «حدث خطأ ما» over a form with one empty box, which is the defect decision 172 #3
        * exists for.
        *
        * ⟶ `Form` + a submit button + a CONTROLLED `ConfirmDialog`. Enter from inside a field now
        * runs the validation and then OPENS THE DIALOG — so the dialog still stands between the
        * keystroke and the act, which is the property that comment was protecting, and an empty or
        * untouched field is refused in Arabic before any request is made.
        *
        * ⚠️ The dialog keeps `testId="privacy-notice-publish"`, because that hook is what names
        * this act in the suite.
        */}
      <ListPage
        title={t('pnHeading')}
        description={t('pnIntro')}
        createAction={
          canManage ? (
            <Button onClick={() => setPanelOpen(true)} data-new-notice="">
              {t('pnPublishButton')}
            </Button>
          ) : null
        }
        above={
          <>
            {strip}
            {actionError ? <ErrorState title={actionError} /> : null}
          </>
        }
        list={{
          testId: 'privacy-notices',
          /* ⛔ NO STAGES: a published notice version is a fact with a date, not a position in a
             pipeline somebody walks it along. */
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            t('pnColVersion'),
            t('pnColPublished'),
            t('pnColLegallyReviewed'),
            t('c1pNoticeMissing'),
          ],
          rows:
            rows === null
              ? null
              : rows.map((n) => ({
                  id: n.id,
                  /* 🔴 THE WORD, NOT THE STORED TOKEN — the select in the panel has always
                     rendered it through this same map. */
                  name: t(ENUM_LABEL.PrivacyNoticeTouchpoint[n.touchpoint]),
                  cells: [
                    n.versionNumber,
                    formatDate(n.publishedAt, language),
                    n.legallyReviewedAt
                      ? formatDate(n.legallyReviewedAt, language)
                      : t('commonEmptyField'),
                    n.missingContents.length === 0 ? (
                      t('c1pNoticeWhole')
                    ) : (
                      <ul key="missing" style={cfListStyle}>
                        {n.missingContents.map((part) => (
                          <li key={part}>{t(ENUM_LABEL.PrivacyNoticePart[part])}</li>
                        ))}
                      </ul>
                    ),
                  ],
                  action:
                    canManage && !n.legallyReviewedAt ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={busy}
                        onClick={() =>
                          void run(() => recordPrivacyNoticeLegalReview(n.id))
                        }
                      >
                        {t('pnRecordLegalReviewButton')}
                      </Button>
                    ) : undefined,
                })),
          loadError,
          /* ⚠️ ONE PAGE, STATED: `GET /privacy-notices` returns the array. */
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          panel: {
            open: panelOpen,
            heading: t('pnPublishButton'),
            closeLabel: t('commonClose'),
            onClose: () => setPanelOpen(false),
            children: (
              <Form
                labels={{
                  touchpoint: t('pnTouchpointLabel'),
                  textAr: t('pnTextArLabel'),
                  textEn: t('pnTextEnLabel'),
                }}
                onValidSubmit={() => setConfirming(true)}
                style={cfStackStyle}
              >
                <Field label={t('pnTouchpointLabel')} name="touchpoint">
                  {(fieldProps) => (
                    <Select
                      {...fieldProps}
                      name="touchpoint"
                      value={touchpoint}
                      onChange={(e) => setTouchpoint(e.target.value)}
                    >
                      {PRIVACY_NOTICE_TOUCHPOINTS.map((opt) => (
                        <option key={opt} value={opt}>
                          {t(ENUM_LABEL.PrivacyNoticeTouchpoint[opt])}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                {/*
                  * ⚠️ THE ARABIC TEXT IS FIRST, which is the order message 67-D's item 21 found
                  * inverted on the branch form: the form rendered English first while the ruling
                  * makes the Arabic the one that must exist.
                  */}
                <Field label={t('pnTextArLabel')} name="textAr">
                  {(fieldProps) => (
                    <TextArea
                      {...fieldProps}
                      name="textAr"
                      dir="rtl"
                      value={textAr}
                      onChange={(e) => setTextAr(e.target.value)}
                      required
                      rows={6}
                    />
                  )}
                </Field>
                <Field label={t('pnTextEnLabel')} name="textEn">
                  {(fieldProps) => (
                    <TextArea
                      {...fieldProps}
                      name="textEn"
                      value={textEn}
                      onChange={(e) => setTextEn(e.target.value)}
                      required
                      rows={6}
                    />
                  )}
                </Field>
                <fieldset style={noticePartsStyle} data-testid="notice-parts">
                  <legend>{t('c1pNoticeParts')}</legend>
                  <p style={cfQuietStyle}>{t('c1pNoticePartsHint')}</p>
                  {PRIVACY_NOTICE_PARTS.map((part) => (
                    <CheckRow
                      key={part}
                      checked={contents.includes(part)}
                      onChange={(ticked) =>
                        setContents((now) =>
                          ticked
                            ? [...now, part]
                            : now.filter((p) => p !== part),
                        )
                      }
                      testId={`notice-part-${part}`}
                    >
                      {t(ENUM_LABEL.PrivacyNoticePart[part])}
                    </CheckRow>
                  ))}
                </fieldset>
                <div>
                  <Button type="submit" variant="primary" loading={busy}>
                    {busy ? t('pnPublishingButton') : t('pnPublishButton')}
                  </Button>
                </div>
              </Form>
            ),
          },
          labels: {
            name: t('pnTouchpointLabel'),
            /* ⛔ NO `stage`, NO `daysInStage` AND NO `orderLegend` — see the note above. */
            action: t('pnColAction'),
            empty: t('pnNone'),
            stripLabel: t('pnHeading'),
            terminalStripLabel: t('pnHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('commonLoading'),
          },
        }}
      />

      {/*
        * The dialog is CONTROLLED and lives outside the panel, so closing the panel cannot leave a
        * confirmation hanging over a form nobody can see.
        */}
      <ConfirmDialog
        open={confirming}
        heading={t('commonConfirmHeading')}
        body={
          missing.length === 0
            ? t('pnPublishButton')
            : t('c1pNoticeWithout', {
                الأجزاء: missing
                  .map((part) => t(ENUM_LABEL.PrivacyNoticePart[part]))
                  .join(language === 'AR' ? '، ' : ', '),
              })
        }
        irreversibleNote={t('commonIrreversible')}
        confirmLabel={t('pnPublishButton')}
        cancelLabel={t('commonCancel')}
        tone="primary"
        busy={busy}
        onConfirm={() => {
          setConfirming(false);
          void submit();
        }}
        onCancel={() => setConfirming(false)}
        testId="privacy-notice-publish"
      />
    </main>
  );
}
