'use client';

import { claimNumberOrReference } from '../../lib/claim/claim-name';
import { useCallback, useEffect, useState } from 'react';
import {
  listClaimsForPolicy,
  type Claim,
} from '../../lib/claim/claim-api';
import {
  listPoliciesForOpportunity,
  type Policy,
} from '../../lib/policy/policy-api';
import { ApiError } from '../../lib/auth/api-client';
import { permissionRefusalAllOf } from '../../lib/i18n/permission-refusal';
import { errorStyle } from '../auth/auth-form.styles';
import { sectionIntroStyle } from './policy-section.styles';
import { EmptyState, SkeletonList } from '../ui';
import { useLanguage } from '../../lib/i18n/language-context';
// The per-claim card and every Process 24-29 sub-block moved to
// `components/claim/ClaimCard.tsx` so the Claims desk can reach the same card
// from `/claims/[id]`, a route that does not need `opportunity.read`. This
// screen renders the identical component it always did — see that file's
// header for why the extraction was safe.
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { formatDate } from '../../lib/i18n/format';
import { Badge } from '../ui';
import {
  cfListRowStyle,
  cfListStyle,
  cfRowStyle,
} from '../claim/claim-follow.styles';
import { NotifyClaimForm } from '../claim/NotifyClaimForm';

interface Props {
  opportunityId: string;
  canNotify: boolean;
}
export function ClaimSection({ opportunityId, canNotify }: Props) {
  const { language, t } = useLanguage();
  const [policy, setPolicy] = useState<Policy | null | undefined>(undefined);
  const [rows, setRows] = useState<Claim[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const policies = await listPoliciesForOpportunity(opportunityId);
      const p = policies[0] ?? null;
      setPolicy(p);
      setRows(p ? await listClaimsForPolicy(p.id) : []);
      setLoadError(null);
    } catch (err) {
      setPolicy(null);
      setRows([]);
      /*
       * 🔴 THE FINAL WALK §ب-٢ — A 403 IS A REFUSAL, NOT AN ERROR MESSAGE.
       *
       * This rendered `err.message` for every `ApiError`, so a reader without the grant met the
       * SERVER'S own English sentence — «You do not hold a permission required to perform this
       * action» — under «المطالبات», in Arabic surroundings, on the last section of the
       * opportunity page. Measured on the demo path: the placement account meets it every time.
       *
       * `permissionRefusalAllOf`, and the mode is the measured one rather than the convenient
       * one: the two reads above are SEQUENTIAL in one `try`, so the section cannot render
       * without BOTH `policy.read` (`GET /policies`) and `claim.read` (`GET /claims`) — which is
       * the `allOf` shape `permission-refusal.ts` documents, and `anyOf` would tell the reader
       * that either grant alone would do.
       *
       * ⛔ EVERY OTHER `ApiError` KEEPS `claimLoadError`. A 500 or a dropped connection is not a
       * missing grant, and naming one would send a reader to their administrator over a fault
       * nobody there can fix.
       */
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusalAllOf(t, 'claimSectionRefusalAct', [
              'policy.read',
              'claim.read',
            ])
          : t('claimLoadError'),
      );
    }
  }, [opportunityId, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  /* ⚠️ Loading is a SKELETON, not `null` — this block is a pane now (197/1). */
  if (policy === undefined) {
    return <SkeletonList rows={3} label={t('commonLoading')} />;
  }
  // A failed load nulls the policy, which then short-circuits the section
  // below and takes the section's own error message down with it — so the
  // block rendered NOTHING when its read failed, and `loadError` was
  // unreachable. Found by Part G item 7, which needs a real error state to
  // photograph and could not produce one.
  if (loadError && !policy) {
    return (
      <section>
        {/* ⛔ The heading is the TAB's label now (153/1) — see the main return below. */}
        <p role="alert" style={errorStyle}>
          {loadError}
        </p>
      </section>
    );
  }
  /*
   * 🔴 IT RETURNED `null` HERE, so the block vanished until a policy was issued (owner decision
   * 197 ruling 1). It SAYS it is empty now, which is what makes its tab honest -- and lets a
   * reader tell «no claim can be notified yet» from «this failed to load».
   */
  if (!policy || (!policy.issuanceComplete && rows.length === 0)) {
    return <EmptyState title={t('claimNoIssuedPolicyYet')} />;
  }

  return (
    <section>
      {/*
        ⛔ NO `<h2>`: the TAB carries `claimSectionHeading`, and a panel heading repeating its own
        tab label is decision 153 ruling 1's two copies in one viewport.

        🔴 AND THE INTRO WAS FADED WITH `opacity: 0.7` — the line naming the seven claim stages,
        made the least legible thing in the block, which is `check:opacity-muting`'s own subject.
      */}
      <p style={sectionIntroStyle}>{t('m10PolicyClaimsIntro')}</p>

      {/*
        ⛔ NO «run the sweep» BUTTON (module 13 part 0 item 5). The alert it raised left every
        screen with decision 229 answer 12, so the button started work nobody could then see.
        The nightly sweep still runs and still writes its rows.
      */}
      {loadError ? (
        <p role="alert" style={errorStyle}>
          {loadError}
        </p>
      ) : null}

      {rows.length === 0 ? (
        <p style={{ color: 'var(--ink-secondary)', marginTop: '1rem' }}>
          {t('policyNoClaimsYet')}
        </p>
      ) : (
        /*
         * MODULE 10 — the claim is FOLLOWED on its own record, so this tab lists the policy's
         * claims and leads there. It used to draw the whole card with its assessment and
         * settlement acts; the office performs neither now («قرارات ٩ تشرين الأول» رقم ٤٣).
         */
        <ul style={cfListStyle} data-testid="policy-claims">
          {rows.map((c) => (
            <li key={c.id} style={cfListRowStyle} data-policy-claim={c.id}>
              <span style={cfRowStyle}>
                <a
                  href={`/claims/${c.id}`}
                  data-testid={`policy-claim-open-${c.id}`}
                >
                  <bdi>
                    {claimNumberOrReference(c) ??
                      t('claimsDetailHeadingByLoss', {
                        at: formatDate(c.lossDate, language),
                      })}
                  </bdi>
                </a>
                <Badge tone={c.follow?.late ? 'warning' : 'neutral'}>
                  {t(ENUM_LABEL.ClaimStatus[c.status])}
                </Badge>
                {c.follow?.late ? (
                  <Badge tone="warning">{t('m10LateBadge')}</Badge>
                ) : null}
              </span>
              <span>
                {c.follow?.responsible?.name ?? t('m10NoResponsible')}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/*
        The notify form lives in `components/claim/NotifyClaimForm.tsx` — ONE implementation, mounted
        here and on `/policies/[id]`. Extracted rather than duplicated, and this is the second time this
        file has made that move: the claim card went first, for the same reason and against the same
        permission gate (that card is gone since module 10 — the record at `/claims/[id]` replaced it). See that component for why two mount points is the design.
      */}
      <NotifyClaimForm policy={policy} canNotify={canNotify} onDone={load} />
    </section>
  );
}
