'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import {
  getCentralBankContact,
  recordCentralBankContact,
  type CentralBankContactView,
} from '../../lib/customer-service/central-bank-contact-api';
import {
  Button,
  DateField,
  Field,
  Form,
  Note,
  SidePanel,
  Skeleton,
  TextArea,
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
 * OWNER DECISION 236 (M12/4) — ONE BOX, WRITTEN ONCE BY THE PROVIDER FOR EVERY OFFICE.
 *
 * What stands here is printed at the Central Bank's level of the complaints mechanism: on the
 * acknowledgement, on the office's page and on the customer's page. While it is empty nothing is
 * printed, and this card says that to the only reader who can fill it.
 *
 * ⛔ A change adds a row and the earlier ones stay in the list under it.
 */
export function CentralBankContactCard() {
  const { t, language } = useLanguage();
  const [view, setView] = useState<CentralBankContactView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [source, setSource] = useState('');
  const [sourceDate, setSourceDate] = useState('');

  const load = useCallback(async () => {
    try {
      setView(await getCentralBankContact());
      setLoadError(null);
    } catch (err) {
      setView(null);
      setLoadError(actionErrorText(err, t, 'm12lCbContactLoadError'));
    }
  }, [t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  function openPanel() {
    /* The text opens as it stands; where it was read and when are asked for afresh each time. */
    setText(view?.current?.text ?? '');
    setSource('');
    setSourceDate('');
    setPanelError(null);
    setSaved(false);
    setOpen(true);
  }

  async function save() {
    setSaving(true);
    setPanelError(null);
    try {
      setView(await recordCentralBankContact({ text, source, sourceDate }));
      setSaved(true);
      setOpen(false);
    } catch (err) {
      setPanelError(actionErrorText(err, t, 'm12lCbContactSaveError'));
    } finally {
      setSaving(false);
    }
  }

  const current = view?.current ?? null;
  const earlier = (view?.history ?? []).slice(1);

  return (
    <section style={cfCardStyle} data-central-bank-contact>
      <h2 style={cfHeadingStyle}>{t('m12lCbContactHeading')}</h2>
      {loadError ? (
        <p role="status" style={cfLineStyle}>
          {loadError}
        </p>
      ) : view === null ? (
        <Skeleton />
      ) : (
        <>
          {current?.text ? (
            <>
              <p style={cfLineStyle} dir="auto" data-cb-contact="written">
                {current.text}
              </p>
              <p style={cfQuietStyle}>
                {t('m12lCbContactSourceLine', {
                  المصدر: current.source,
                  التاريخ: formatDate(current.sourceDate, language),
                })}
              </p>
            </>
          ) : (
            <Note tone="warning" data-cb-contact="empty">
              {t('m12lCbContactEmpty')}
            </Note>
          )}
          <div style={cfRowStyle}>
            <Button
              variant="secondary"
              size="sm"
              onClick={openPanel}
              data-testid="cb-contact-edit"
            >
              {current?.text ? t('m12lCbContactEdit') : t('m12lCbContactWrite')}
            </Button>
          </div>
          {saved ? <p role="status">{t('m12lCbContactSaved')}</p> : null}
          {earlier.length > 0 ? (
            <details>
              <summary>{t('m12lCbContactHistory')}</summary>
              {earlier.map((row) => (
                <p key={row.id} style={cfQuietStyle} data-cb-contact-earlier>
                  {t('m12lCbContactHistoryLine', {
                    النص: row.text ?? t('m12lCbContactNothingPrinted'),
                    المصدر: row.source,
                    الاسم: row.recordedByNameShown,
                    التاريخ: formatDate(row.recordedAt, language),
                  })}
                </p>
              ))}
            </details>
          ) : null}
        </>
      )}

      {open ? (
        <SidePanel
          open
          onClose={() => setOpen(false)}
          heading={
            current?.text ? t('m12lCbContactEdit') : t('m12lCbContactWrite')
          }
          closeLabel={t('commonClose')}
          error={panelError}
          testId="cb-contact-panel"
        >
          <Form
            labels={{
              text: t('m12lCbContactText'),
              source: t('m12lCbContactSource'),
              sourceDate: t('m12lCbContactSourceDate'),
            }}
            onValidSubmit={() => void save()}
            style={cfFormStyle}
          >
            <p style={cfQuietStyle}>{t('m12lCbContactHint')}</p>
            <Field name="text" label={t('m12lCbContactText')}>
              {(props) => (
                <TextArea
                  {...props}
                  name="text"
                  dir="auto"
                  rows={4}
                  maxLength={1000}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  data-testid="cb-contact-text"
                />
              )}
            </Field>
            <Field name="source" label={t('m12lCbContactSource')} required>
              {(props) => (
                <TextInput
                  {...props}
                  name="source"
                  dir="auto"
                  maxLength={500}
                  required
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  data-testid="cb-contact-source"
                />
              )}
            </Field>
            <DateField
              name="sourceDate"
              label={t('m12lCbContactSourceDate')}
              value={sourceDate}
              onChange={setSourceDate}
              notFuture
              required
              testId="cb-contact-source-date"
            />
            <div data-act-submit>
              <Button
                type="submit"
                variant="primary"
                loading={saving}
                data-testid="cb-contact-save"
              >
                {t('m12lCbContactSave')}
              </Button>
            </div>
          </Form>
        </SidePanel>
      ) : null}
    </section>
  );
}
