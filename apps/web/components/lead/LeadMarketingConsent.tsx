'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  getConsentText,
  type ConsentTextView,
} from '../../lib/pdpl/consent-text-api';
import {
  ConsentChannelChoice,
  ConsentTextShown,
} from '../compliance/ConsentCapture';
import { checkboxRowStyle } from './lead.styles';

/**
 * Module 11 item 11 — the marketing consent of a new lead, against the office's own published text
 * (owner decision 189/1: no version typed by hand).
 *
 * An office with no published text still takes the lead: the box is not offered and the reason is said.
 * A text that could not be read leaves the box open, and the api decides.
 */
export function LeadMarketingConsent({
  granted,
  channel,
  onGranted,
  onChannel,
}: {
  granted: boolean;
  channel: string | null;
  onGranted: (next: boolean) => void;
  onChannel: (next: string | null) => void;
}) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const canReadText = hasPermission(user, 'consent.manage');
  const [text, setText] = useState<ConsentTextView | null>(null);

  useEffect(() => {
    if (!canReadText) return;
    let current = true;
    getConsentText()
      .then((view) => {
        if (current) setText(view);
      })
      .catch(() => {
        if (current) setText(null);
      });
    return () => {
      current = false;
    };
  }, [canReadText]);

  if (text !== null && text.inForce == null) {
    return (
      <p role="status" data-consent-no-text="">
        {t('drConsentTextNotPublished')}
      </p>
    );
  }

  return (
    <>
      <ConsentTextShown text={text} />
      <div style={checkboxRowStyle}>
        <input
          id="lead-marketing-consent"
          type="checkbox"
          checked={granted}
          onChange={(e) => {
            onGranted(e.target.checked);
            if (!e.target.checked) onChannel(null);
          }}
        />
        <label htmlFor="lead-marketing-consent">
          {t('leadsMarketingConsentLabel')}
        </label>
      </div>
      {granted ? (
        <ConsentChannelChoice value={channel} onChange={onChannel} />
      ) : null}
    </>
  );
}
