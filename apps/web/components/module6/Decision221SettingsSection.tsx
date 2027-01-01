'use client';

import { useEffect, useState } from 'react';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  COVER_NOTE_ALERT_HOURS_DEFAULT,
  COVER_NOTE_ALERT_HOURS_MAX,
  COVER_NOTE_ALERT_HOURS_MIN,
  getOfficeSettings,
  setCoverNoteAlertHours,
  setShowCommissionOnCustomerPaper,
} from '../../lib/admin/office-settings-api';
import { Button, Card, Field, TextInput } from '../ui';
import {
  m6CheckLabelStyle,
  m6CheckStyle,
  m6QuietStyle,
} from './module6.styles';

/**
 * OWNER DECISION 221, RULINGS 1 AND 2 — TWO OFFICE SETTINGS, ONE CARD.
 *
 * 1. «المفتاح يبقى، ويبدأ مغلقاً، والمكتب الذي يريدها يفتحها» — the commission on the customer's
 *    paper. Until this control existed nothing could set the switch, so its old default of «on»
 *    was no office's choice. ⛔ It changes what is PRINTED and nothing about the calculation.
 * 2. «كل مكتب يحدّد وقته، والأصل ٤٨ ساعة» — the hours before a cover note's end.
 *
 * ⚠️ ONE card and not two: every card on this pane is measured against a screen and a half
 * (decision 199 item 17, `every-route-both-themes` has a budget of zero), and module 6 already
 * met that limit here once.
 *
 * It takes `canDeclare` like its neighbours, so the controls on this pane cannot disagree about
 * who may write: the routes are held by the same code as the rest of it.
 */
export function Decision221SettingsSection({
  canDeclare,
}: {
  canDeclare: boolean;
}) {
  const { t } = useLanguage();
  const [show, setShow] = useState(false);
  const [hours, setHours] = useState(String(COVER_NOTE_ALERT_HOURS_DEFAULT));
  // What the office holds now, so «حفظ» writes — and audits — only what was changed.
  const [stored, setStored] = useState({
    show: false,
    hours: COVER_NOTE_ALERT_HOURS_DEFAULT,
  });
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!canDeclare) return;
    void (async () => {
      try {
        const view = await getOfficeSettings();
        // Optional on the wire: an older body carries neither, and reads as the two defaults.
        const now = {
          show: view?.showCommissionOnCustomerPaper ?? false,
          hours: view?.coverNoteAlertHours ?? COVER_NOTE_ALERT_HOURS_DEFAULT,
        };
        setStored(now);
        setShow(now.show);
        setHours(String(now.hours));
      } catch (err) {
        setError(actionErrorText(err, t, 'commonTryAgain'));
      } finally {
        setLoaded(true);
      }
    })();
  }, [canDeclare, t]);

  if (!canDeclare || !loaded) return null;

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const wanted = Number(hours.trim());
      if (show !== stored.show) await setShowCommissionOnCustomerPaper(show);
      if (wanted !== stored.hours) await setCoverNoteAlertHours(wanted);
      setStored({ show, hours: wanted });
      setSaved(true);
    } catch (err) {
      setError(actionErrorText(err, t, 'm19SetError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={t('m19SetTitle')} data-testid="decision-221-settings">
      <label style={m6CheckLabelStyle}>
        <TextInput
          type="checkbox"
          style={m6CheckStyle}
          checked={show}
          onChange={(e) => setShow(e.target.checked)}
          data-testid="show-commission-on-customer-paper"
        />
        <span>{t('m19SetCommission')}</span>
      </label>
      <p style={m6QuietStyle}>{t('m19SetCommissionHint')}</p>
      <Field label={t('m19SetHours')}>
        {(props) => (
          <TextInput
            {...props}
            type="number"
            inputMode="numeric"
            min={COVER_NOTE_ALERT_HOURS_MIN}
            max={COVER_NOTE_ALERT_HOURS_MAX}
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            data-testid="cover-note-alert-hours-input"
          />
        )}
      </Field>
      <Button
        variant="primary"
        loading={busy}
        onClick={() => void save()}
        data-testid="decision-221-settings-save"
      >
        {t('commonSave')}
      </Button>
      {saved ? (
        <p role="status" data-testid="decision-221-settings-saved">
          {t('m19SetSaved')}
        </p>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
    </Card>
  );
}
