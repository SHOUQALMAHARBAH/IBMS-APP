'use client';

import { type CSSProperties, useCallback, useEffect, useState } from 'react';
import {
  listEncryptionKeys,
  type EncryptionKeyMetadata,
} from '../../lib/security/encryption-key-api';
import { useAuth } from '../../lib/auth/auth-context';
import { useLanguage } from '../../lib/i18n/language-context';
import { hasPermission } from '../../lib/auth/permissions';
import { errorStyle } from '../auth/auth-form.styles';
import { actionErrorText } from '../../lib/i18n/action-error';

/*
 * THE PII FIELD-ENCRYPTION KEY INVENTORY.
 *
 * `GET /security/encryption-keys` had no web caller (IMPROVEMENTS § 1.44), so the two
 * roles holding `encryption-key.read` could not answer "which key is encrypting our
 * customers' national IDs right now, and how many retired keys are we still holding to
 * decrypt older rows?" without inspecting the running process.
 *
 * WHY IT IS A SECTION ON `/settings/security` RATHER THAN ITS OWN SCREEN
 * --------------------------------------------------------------------
 * That page is deliberately UNGATED — it is the only route through the MFA enrolment
 * guard, so gating it would lock ten of eleven roles out of pairing an authenticator.
 * A gated SECTION on an ungated page is therefore the cheapest correct placement: it
 * renders for exactly the two roles that hold the code and is invisible to everyone
 * else, with no new nav entry and no § 1.61 question to answer.
 *
 * IT RENDERS NOTHING FOR A READER WITHOUT THE CODE — not a refusal sentence. That is
 * the opposite of the choice made on the correction and pause controls, and
 * deliberately: those sit on screens whose whole purpose is the action, so "you cannot
 * do this" is useful. Here the reader came to pair an authenticator and has no reason
 * to be told that a key inventory they have never heard of exists.
 */

const cell: CSSProperties = {
  padding: '0.35rem 0.75rem',
  borderBottom: '1px solid var(--border-subtle)',
  textAlign: 'start',
};
const head: CSSProperties = {
  ...cell,
  fontWeight: 600,
  borderBottom: '2px solid var(--border-default)',
};

/**
 * May this reader see the field-encryption key inventory?
 *
 * 🔴 EXPORTED SO THE RULE HAS ONE HOME — and it exists because of a MEASUREMENT, not a
 * preference. Owner decision 199 ruling 4 makes this block a tab on `/settings/security`, and
 * decision 170 says a reader is not offered a tab that opens onto nothing — so the page has to
 * know whether this block will render.
 *
 * ⛔ THE PAGE MUST NOT READ THE CODE ITSELF. `scripts/generate-screen-permission-sets.mjs` scans
 * a page for permission-code literals, and `/settings/security` carries `codes: []` today.
 * Writing `hasPermission(user, 'encryption-key.read')` in the page put the code in that map, and
 * `screensWithCodes()` offers every screen with a non-empty set in the role administrator's grant
 * list — so one click on a screen that previously granted NOTHING would have started handing out
 * an office-wide read code. That is an access-scope change, which owner decision 195 ruling 6
 * names as one of the three things to stop for.
 *
 * ⟶ A PREDICATE CARRIES NO LITERAL. The page asks this function; the code stays here, where the
 * component that enforces it lives. Which also answers message 70's objection to tabbing this
 * screen at all — «two homes for one rule is how a gate drifts» — by there being one home.
 */
export function canSeeEncryptionKeyInventory(
  user: Parameters<typeof hasPermission>[0],
): boolean {
  return hasPermission(user, 'encryption-key.read');
}

export function EncryptionKeyInventory() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const canRead = canSeeEncryptionKeyInventory(user);

  const [rows, setRows] = useState<EncryptionKeyMetadata[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await listEncryptionKeys());
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(actionErrorText(err, t, 'secKeysLoadError'));
    }
  }, [t]);

  useEffect(() => {
    if (!user || !canRead) return;
    void (async () => {
      await load();
    })();
  }, [user, canRead, load]);

  if (!canRead) return null;

  return (
    <section style={{ marginTop: '2rem' }} data-testid="encryption-keys">
      {/* ⛔ NO <h2> HERE. This block is a tab on `/settings/security` and its tab carries
        * this exact heading, so drawing it again is decision 153 ruling 1's two copies in
        * one viewport. The dictionary key is still the tab's label -- it did not become
        * unused, it moved one level out. */}
      <p style={{ opacity: 0.75, maxWidth: '46rem' }}>{t('secKeysIntro')}</p>

      {loadError && (
        <p role="alert" style={errorStyle}>
          {loadError}
        </p>
      )}

      {rows == null ? (
        loadError ? null : (
          <p>{t('secKeysLoading')}</p>
        )
      ) : rows.length === 0 ? (
        <p style={{ color: 'var(--ink-secondary)' }}>{t('secKeysNone')}</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', minWidth: '28rem' }}>
            <thead>
              <tr>
                <th style={head}>{t('secKeysColId')}</th>
                <th style={head}>{t('secKeysColStatus')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((k) => (
                <tr key={k.keyId} data-testid={`encryption-key-${k.keyId}`}>
                  <td style={cell}>{k.keyId}</td>
                  <td style={cell}>
                    {/* The distinction is the whole content: exactly one key is
                      * active, and a retired one is still held because rows written
                      * under it must decrypt. */}
                    {k.active ? t('secKeysActive') : t('secKeysRetired')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
