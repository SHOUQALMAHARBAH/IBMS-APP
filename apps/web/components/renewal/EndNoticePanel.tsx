'use client';

import { useState } from 'react';

import { useLanguage } from '../../lib/i18n/language-context';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import {
  RENEWAL_NOTICE_CHANNELS,
  writePolicyEndNotice,
  type PolicyEndNoticeKind,
  type PolicyEndNotices,
  type RenewalNoticeChannel,
} from '../../lib/renewal/renewal-api';
import {
  endNoticeKindWord,
  noticeChannelWord,
} from '../../lib/renewal/renewal-record';
import { ActForm, Field, Select, SidePanel } from '../ui';
import { DateField } from '../ui/DateField';
import {
  rrFormStyle,
  rrLineStyle,
  rrQuietStyle,
} from './renewal-record.styles';

/**
 * MODULE 18 ITEMS 3 AND 5 — «the customer was told», by which channel and when.
 *
 * One panel for the renewal's record and for the policy's own page: the notice belongs to the
 * POLICY, with a renewal case or without one.
 *
 * ⛔ WhatsApp is not offered (the api refuses it by name), and the day is the day he was told —
 * never a day after today.
 */
export function EndNoticePanel({
  policyId,
  kinds,
  initialKind,
  note,
  onClose,
  onSaved,
}: {
  policyId: string;
  /** The kinds this reader may record here. One kind is stated; two are chosen between. */
  kinds: readonly PolicyEndNoticeKind[];
  initialKind: PolicyEndNoticeKind;
  /** A line under the kind — why the other kind is not offered yet. */
  note?: string | null;
  onClose: () => void;
  onSaved: (answer: PolicyEndNotices) => Promise<void> | void;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<PolicyEndNoticeKind>(
    kinds.includes(initialKind) ? initialKind : (kinds[0] ?? 'END_DATE'),
  );
  const [toldOn, setToldOn] = useState('');
  const [channel, setChannel] = useState('');
  const labels = {
    kind: t('m18kFieldNoticeKind'),
    toldOn: t('m18kFieldToldOn'),
    channel: t('m18kFieldChannel'),
  };
  const errors = useFieldErrors(labels);

  async function save() {
    setBusy(true);
    errors.clear();
    try {
      const answer = await writePolicyEndNotice(policyId, {
        kind,
        toldOn,
        channel: channel as RenewalNoticeChannel,
      });
      await onSaved(answer);
    } catch (err) {
      errors.capture(err, 'm18kActionError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SidePanel
      open
      heading={t('m18kActTell')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={errors.banner}
      testId="renewal-end-notice-panel"
    >
      <ActForm
        labels={labels}
        serverError={errors.fieldError}
        onValidSubmit={save}
        submitLabel={t('m18kActTell')}
        busyLabel={t('commonWorking')}
        busy={busy}
        variant="primary"
        style={rrFormStyle}
        submitTestId="renewal-end-notice-save"
      >
        {kinds.length > 1 ? (
          <Field
            label={t('m18kFieldNoticeKind')}
            name="kind"
            required
            error={errors.fieldError('kind')}
          >
            {(props) => (
              <Select
                {...props}
                name="kind"
                required
                value={kind}
                onChange={(e) => setKind(e.target.value as PolicyEndNoticeKind)}
                data-testid="renewal-end-notice-kind"
              >
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {t(endNoticeKindWord(k))}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : (
          <p style={rrLineStyle} data-testid="renewal-end-notice-kind-stated">
            {t('m18kFieldNoticeKind')}
            {': '}
            <strong>{t(endNoticeKindWord(kind))}</strong>
          </p>
        )}
        {note ? <p style={rrQuietStyle}>{note}</p> : null}
        <DateField
          label={t('m18kFieldToldOn')}
          name="toldOn"
          required
          notFuture
          value={toldOn}
          onChange={setToldOn}
          error={errors.fieldError('toldOn')}
          testId="renewal-end-notice-told-on"
        />
        <Field
          label={t('m18kFieldChannel')}
          name="channel"
          required
          error={errors.fieldError('channel')}
        >
          {(props) => (
            <Select
              {...props}
              name="channel"
              required
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              data-testid="renewal-end-notice-channel"
            >
              <option value="">{t('m18kChoose')}</option>
              {RENEWAL_NOTICE_CHANNELS.map((c) => {
                const word = noticeChannelWord(c);
                return word ? (
                  <option key={c} value={c}>
                    {t(word)}
                  </option>
                ) : null;
              })}
            </Select>
          )}
        </Field>
      </ActForm>
    </SidePanel>
  );
}
