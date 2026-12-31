'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatNumber } from '../../lib/i18n/format';
import { saveBlob } from '../../lib/download-blob';
import { paperFileName } from '../../lib/documents/paper-file-name';
import {
  downloadComplaintMechanismPage,
  getComplaintMechanism,
  saveComplaintsContact,
  type ComplaintMechanismView,
} from '../../lib/customer-service/complaint-api';
import {
  Button,
  Field,
  Form,
  Ltr,
  Note,
  SidePanel,
  Skeleton,
  TextInput,
} from '../ui';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
} from '../claim/claim-follow.styles';

/*
 * MODULE 12 items 3 and 4 — THE MECHANISM THE CUSTOMER IS SHOWN, AND HOW LONG A COMPLAINT IS KEPT.
 *
 * One compact card above the register: the page that tells a customer how to complain, printed
 * in the office's own name; the office's complaints contact, which only the office writes — and
 * which, when empty, is DECLARED here and on the printed page rather than left blank; and the
 * period a complaint is kept, read from the office's retention schedule by the api and never a
 * number written on this screen.
 *
 * ⚠️ `retention` IS OPTIONAL ON THE WIRE and read with a fallback, as every payload added to an
 * existing screen is.
 *
 * ⛔ The contact is edited only by a holder of `complaint.mechanism.manage`; everybody who logs a
 * complaint reads the card and can print the page, because that page is what he hands the customer.
 */
export function ComplaintMechanismCard() {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const canManage = hasPermission(user, 'complaint.mechanism.manage');

  const [view, setView] = useState<ComplaintMechanismView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [printError, setPrintError] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const [open, setOpen] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [draft, setDraft] = useState({
    name: '',
    phone: '',
    email: '',
    address: '',
  });

  const load = useCallback(async () => {
    try {
      setView(await getComplaintMechanism());
      setLoadError(null);
    } catch (err) {
      setView(null);
      setLoadError(actionErrorText(err, t, 'm12MechLoadError'));
    }
  }, [t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  function openPanel() {
    setDraft({
      name: view?.contact.name ?? '',
      phone: view?.contact.phone ?? '',
      email: view?.contact.email ?? '',
      address: view?.contact.address ?? '',
    });
    setPanelError(null);
    setSaved(false);
    setOpen(true);
  }

  async function save() {
    setSaving(true);
    setPanelError(null);
    try {
      /* A cleared box is SENT, empty: the api stores «nothing» for it (decision 235 item 5). */
      await saveComplaintsContact(draft);
      await load();
      setSaved(true);
      setOpen(false);
    } catch (err) {
      setPanelError(actionErrorText(err, t, 'm12MechSaveError'));
    } finally {
      setSaving(false);
    }
  }

  async function print() {
    setPrinting(true);
    setPrintError(null);
    try {
      saveBlob(
        await downloadComplaintMechanismPage(),
        paperFileName(t('m17FileMechanism')),
      );
    } catch (err) {
      setPrintError(actionErrorText(err, t, 'm12MechPrintError'));
    } finally {
      setPrinting(false);
    }
  }

  const months = view?.retention?.months ?? null;

  return (
    <section style={cfCardStyle} data-complaint-mechanism>
      <h2 style={cfHeadingStyle}>{t('m12MechHeading')}</h2>
      {loadError ? (
        /* `status`, not `alert`: the register below is still usable, and an older fixture that
           answers nothing for this card must not add an alert to a screen that asserts its own. */
        <p role="status" style={cfLineStyle} data-complaint-mechanism-error>
          {loadError}
        </p>
      ) : view === null ? (
        <Skeleton />
      ) : (
        <>
          <p style={cfQuietStyle}>{t('m12MechIntro')}</p>
          {view.contactMissing ? (
            <Note tone="warning" data-complaint-contact="missing">
              {t('m12MechContactMissing')}
            </Note>
          ) : (
            <p style={cfLineStyle} data-complaint-contact="recorded">
              {view.contact.name
                ? t('m12MechContactLine', { الاسم: view.contact.name })
                : t('m12MechContactUnnamed')}
              {view.contact.phone ? (
                <>
                  {' · '}
                  <Ltr>{view.contact.phone}</Ltr>
                </>
              ) : null}
              {view.contact.email ? (
                <>
                  {' · '}
                  <Ltr>{view.contact.email}</Ltr>
                </>
              ) : null}
            </p>
          )}
          <p style={cfQuietStyle} data-complaint-retention={months ?? 'unset'}>
            {months === null
              ? t('m12RetentionUnset')
              : t('m12RetentionLine', { عدد: formatNumber(months, language) })}
          </p>
          <div style={cfRowStyle}>
            <Button
              variant="secondary"
              size="sm"
              loading={printing}
              onClick={() => void print()}
              data-testid="complaint-mechanism-print"
            >
              {t('m12MechPrint')}
            </Button>
            {canManage ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={openPanel}
                data-testid="complaint-mechanism-edit"
              >
                {view.contactMissing
                  ? t('m12MechWriteContact')
                  : t('m12MechEditContact')}
              </Button>
            ) : null}
          </div>
          {printError ? <p role="alert">{printError}</p> : null}
          {saved ? <p role="status">{t('m12MechSaved')}</p> : null}
        </>
      )}

      {open ? (
        <SidePanel
          open
          onClose={() => setOpen(false)}
          heading={
            view?.contactMissing
              ? t('m12MechWriteContact')
              : t('m12MechEditContact')
          }
          closeLabel={t('commonClose')}
          error={panelError}
          testId="complaint-mechanism-panel"
        >
          <Form
            labels={{
              contactName: t('m12MechContactName'),
              contactPhone: t('m12MechContactPhone'),
              contactEmail: t('m12MechContactEmail'),
              contactAddress: t('m12MechContactAddress'),
            }}
            onValidSubmit={() => void save()}
            style={cfFormStyle}
          >
            <p style={cfQuietStyle}>{t('m12MechContactHint')}</p>
            <Field name="contactName" label={t('m12MechContactName')}>
              {(props) => (
                <TextInput
                  {...props}
                  name="contactName"
                  dir="auto"
                  maxLength={200}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  data-testid="complaint-contact-name"
                />
              )}
            </Field>
            <Field name="contactPhone" label={t('m12MechContactPhone')}>
              {(props) => (
                <TextInput
                  {...props}
                  name="contactPhone"
                  dir="ltr"
                  inputMode="tel"
                  maxLength={60}
                  value={draft.phone}
                  onChange={(e) =>
                    setDraft({ ...draft, phone: e.target.value })
                  }
                  data-testid="complaint-contact-phone"
                />
              )}
            </Field>
            <Field name="contactEmail" label={t('m12MechContactEmail')}>
              {(props) => (
                <TextInput
                  {...props}
                  name="contactEmail"
                  type="email"
                  dir="ltr"
                  maxLength={200}
                  value={draft.email}
                  onChange={(e) =>
                    setDraft({ ...draft, email: e.target.value })
                  }
                  data-testid="complaint-contact-email"
                />
              )}
            </Field>
            <Field name="contactAddress" label={t('m12MechContactAddress')}>
              {(props) => (
                <TextInput
                  {...props}
                  name="contactAddress"
                  dir="auto"
                  maxLength={500}
                  value={draft.address}
                  onChange={(e) =>
                    setDraft({ ...draft, address: e.target.value })
                  }
                  data-testid="complaint-contact-address"
                />
              )}
            </Field>
            <div data-act-submit>
              <Button
                type="submit"
                variant="primary"
                loading={saving}
                data-testid="complaint-contact-save"
              >
                {t('m12MechSave')}
              </Button>
            </div>
          </Form>
        </SidePanel>
      ) : null}
    </section>
  );
}
