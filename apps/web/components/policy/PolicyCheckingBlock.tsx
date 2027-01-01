'use client';

import { useMemo, useState } from 'react';
import {
  checkPolicy,
  type AcceptedCoverage,
  type Policy,
} from '../../lib/policy/policy-api';
import { errorStyle } from '../auth/auth-form.styles';
import { Button, TextInput } from '../ui';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  buildPolicyCheckForm,
  policyCheckBlockedReason,
  toRequestedCoverage,
  type CoverageFieldRow,
  type CoverageListRow,
  type PolicyCheckForm,
} from '../../lib/policy/policy-check-form';
import {
  checkBlockedReasonStyle,
  checkBlockStyle,
  checkGroupHeadingStyle,
  checkGroupStyle,
  checkRowKeyStyle,
  checkRowStyle,
  checkRowValueStyle,
} from './policy-check.styles';
import { actionErrorText } from '../../lib/i18n/action-error';

/*
 * Process 20 — the independent policy check, extracted so the officer who
 * performs it can reach it.
 *
 * It used to live inside `PolicySection`, which renders only on
 * `/opportunities/[id]`. That route needs `opportunity.read`, and a Policy
 * Checking Officer does not hold it — their three permissions are
 * `policy.read`, `policy.check` and `dashboard.policy.view`. So the one role
 * whose entire purpose is this form had no screen that offered it, while the
 * API endpoint behind it accepted them perfectly well.
 *
 * Nothing here ever needed the Opportunity: the block reads `policy.status`
 * and `policy.checking` and posts to `checkPolicy(policy.id, …)`.
 *
 * It owns its own busy/error state rather than borrowing the parent's `run()`
 * helper, because `/policies/[id]` has no such helper and a shared one would
 * have re-coupled it to `PolicySection`.
 *
 * ## MESSAGE 60 §1 — A TABLE, BECAUSE THE FREE-TEXT BOXES MADE THE CHECK IMPOSSIBLE TO PASS
 *
 * This form took four free-text boxes — two raw JSON, two comma-separated — and the JSON was
 * typed by hand against keys the officer could not see. Measured on the owner's own database: every
 * coverage key an issued schedule carries is ARABIC (`لكل حادث`, `الإجمالي السنوي`, `الإجمالي` —
 * owner decision 158 table ي), and the shipped defaults were `buildings`, `total` and
 * `fire, flood, theft`. `diffCoverage` unions the keys of both sides, so those defaults produced
 * **8 mismatches on 4 of 4 checkable policies**, every one a key-name artefact with the FIGURES
 * never compared — and a discrepancy drives the policy to `DISCREPANCY`, files a
 * `ProfessionalIndemnityRiskEvent`, and blocks Delivery structurally.
 *
 * It had already happened: `POL-OFFICE-A-1795724252765-407` sits at `DISCREPANCY` with a PI event
 * logged, and all six of its stored mismatches are key-name artefacts.
 *
 * ⟶ The rows ARE the keys the check compares, so a key cannot be mistyped. The row derivation and
 * the payload live in `lib/policy/policy-check-form.ts` as pure functions, which is what makes
 * every rule here provable in a unit test rather than only through a browser.
 *
 * ⛔ THE ISSUED FIGURES ARE NOT SHOWN IN THE FORM, only the item names. A form that displays what
 * the policy says while asking what was agreed is a four-eyes control anybody can satisfy by
 * copying the cell beside them, and Process 20 exists because the issuing officer's transcription
 * needs an independent second reading. Both sides appear in the RESULT, after the comparison has
 * been recorded — `PolicyCheckResult`.
 */

/** The statuses a check may be recorded against. A policy that has not been
 *  issued has nothing to verify, and one already DELIVERED is past this gate. */
const CHECKABLE_STATES = new Set([
  'ISSUED',
  'DISCREPANCY',
  'CHECKING_IN_PROGRESS',
]);

/** Which shipped word heads each dimension's rows, and what the officer is being asked for. */
const GROUP_LABEL_KEY = {
  limits: 'policyRequestedLimitsLabel',
  sumsInsured: 'policyRequestedSumsLabel',
  namedPerils: 'policyRequestedPerilsLabel',
  extensions: 'policyRequestedExtensionsLabel',
} as const;

/**
 * The reason the check cannot run, as a shipped sentence.
 *
 * All three reasons take ONE key: «أدخل التغطية المطلوبة» — the first segment of
 * `policyRequestedCoverageNote`, this form's own intro, which is true of every one of them. The
 * alternative was three sentences differing by a clause nobody has ratified; the message's own
 * instruction is "a shipping string or an empty cell", and this is the shipping string.
 */
const BLOCKED_REASON_KEY = 'policyQcBlockedBlankRow';

export function PolicyCheckingBlock({
  policy,
  acceptedCoverage = null,
  canCheck,
  onChecked,
}: {
  policy: Pick<Policy, 'id' | 'status' | 'checking' | 'schedules'>;
  /**
   * The coverage the client AGREED to, for the `limits` rows to prefill from. Sent by
   * `GET /policies/:id` and so present on `/policies/[id]`, the screen a Policy Checking Officer can
   * actually reach; ABSENT on `/opportunities/[id]`, which reads the policy LIST and whose own
   * screen needs `opportunity.read` — a code that role does not hold.
   *
   * ⚠️ Prefills nothing on today's data: `Quotation.limits` is NULL on 225 of 225 quotations on
   * dev. The capture DTO accepts it, so an office that records quoted limits gets the prefill.
   */
  acceptedCoverage?: AcceptedCoverage | null;
  canCheck: boolean;
  /** Reload the caller's own view — the check moves the policy's status. */
  onChecked: () => void | Promise<void>;
}) {
  const { t } = useLanguage();

  /** The open coverage schedule — what the insurer issued, and what supplies the row set. */
  const schedule = useMemo(
    () => policy.schedules.find((s) => s.effectiveTo === null) ?? null,
    [policy.schedules],
  );

  /*
   * Built ONCE, at mount, and then owned by the officer.
   *
   * ⛔ Deliberately NOT re-synced from the props when the policy reloads. `ProspectConversionForm`'s
   * recorded lesson (message 56 item 28): a prop re-synced into state lets a field jump under
   * somebody who is typing. The check reload replaces the whole block's parent anyway, because a
   * recorded check moves `policy.status`.
   */
  const [form, setForm] = useState<PolicyCheckForm>(() =>
    buildPolicyCheckForm(schedule, acceptedCoverage),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!canCheck || !CHECKABLE_STATES.has(policy.status)) return null;

  const blocked = policyCheckBlockedReason(form);

  const setFieldValue = (
    group: 'limits' | 'sumsInsured',
    index: number,
    value: string,
  ): void => {
    setForm((prev) => ({
      ...prev,
      [group]: prev[group].map((row, i) =>
        i === index ? { ...row, value } : row,
      ),
    }));
  };

  const removeField = (
    group: 'limits' | 'sumsInsured',
    index: number,
  ): void => {
    // Removing a row means "this item was not part of the agreed cover" — so the key is omitted
    // from the payload and the server reports the issued figure as cover nobody agreed to. That is
    // a real finding, and it is the reason a blank row is blocked instead of being treated as one.
    setForm((prev) => ({
      ...prev,
      [group]: prev[group].filter((_, i) => i !== index),
    }));
  };

  const setListValue = (
    group: 'namedPerils' | 'extensions',
    index: number,
    value: string,
  ): void => {
    setForm((prev) => ({
      ...prev,
      [group]: prev[group].map((row, i) => (i === index ? { value } : row)),
    }));
  };

  const addListRow = (group: 'namedPerils' | 'extensions'): void => {
    setForm((prev) => ({ ...prev, [group]: [...prev[group], { value: '' }] }));
  };

  const removeListRow = (
    group: 'namedPerils' | 'extensions',
    index: number,
  ): void => {
    setForm((prev) => ({
      ...prev,
      [group]: prev[group].filter((_, i) => i !== index),
    }));
  };

  const fieldGroup = (
    group: 'limits' | 'sumsInsured',
    rows: CoverageFieldRow[],
  ) => (
    <div style={checkGroupStyle} data-check-form-group={group}>
      <p style={checkGroupHeadingStyle}>{t(GROUP_LABEL_KEY[group])}</p>
      {rows.map((row, index) => (
        <div
          key={row.key}
          style={checkRowStyle}
          data-check-form-item={row.key}
          /*
           * 🔴 WALK FINDING C5 — WHETHER THIS FIGURE CAME FROM THE RECORD OR FROM A KEYBOARD.
           *
           * `CoverageFieldRow.prefilled` has been in the form's data since message 60 §1 and
           * reached the DOM nowhere, so «the checker's required coverage comes from the accepted
           * recommendation, not from his keyboard» was unprovable from the screen — a prefilled
           * row and a typed one were the same markup.
           *
           * ⛔ IT IS A DATA ATTRIBUTE AND NOT A VISIBLE BADGE: a word beside every figure would be
           * a label, which decision 180 ruling 1 does not authorise the engineer to write.
           */
          data-check-prefilled={String(row.prefilled)}
        >
          {/*
            A `<label>` bound to the input by `htmlFor`, not a bare span: the item's name IS this
            field's label, and a figure box whose only context is the text beside it is a box a
            screen-reader user is handed unnamed. `<bdi>` because the name is Arabic and the figure
            Latin digits.
          */}
          <label htmlFor={`chk-${group}-${index}`} style={checkRowKeyStyle}>
            <bdi>{row.key}</bdi>
          </label>
          <TextInput
            id={`chk-${group}-${index}`}
            value={row.value}
            style={checkRowValueStyle}
            onChange={(e) => setFieldValue(group, index, e.target.value)}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => removeField(group, index)}
          >
            {t('policyQcRemoveItem')}
          </Button>
        </div>
      ))}
    </div>
  );

  const listGroup = (
    group: 'namedPerils' | 'extensions',
    rows: CoverageListRow[],
  ) => (
    <div style={checkGroupStyle} data-check-form-group={group}>
      <p style={checkGroupHeadingStyle}>{t(GROUP_LABEL_KEY[group])}</p>
      {rows.map((row, index) => (
        <div key={index} style={checkRowStyle}>
          {/*
            ONE INPUT PER ITEM, so no separator is parsed at all. The old single box split on an
            ASCII comma only — so «حريق، سرقة» written with the Arabic comma U+060C arrived as ONE
            peril named "حريق، سرقة", which the check then reported as missing from the policy.
          */}
          <label htmlFor={`chk-${group}-${index}`} style={checkRowKeyStyle}>
            {t(GROUP_LABEL_KEY[group])}
          </label>
          <TextInput
            id={`chk-${group}-${index}`}
            value={row.value}
            style={checkRowValueStyle}
            onChange={(e) => setListValue(group, index, e.target.value)}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => removeListRow(group, index)}
          >
            {t('policyQcRemoveItem')}
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        data-check-add={group}
        onClick={() => addListRow(group)}
      >
        {t('policyQcAddItem')}
      </Button>
    </div>
  );

  return (
    <div style={checkBlockStyle} data-policy-check-form="true">
      <strong>
        {policy.checking ? t('policyQcRerunHeading') : t('policyQcHeading')}
      </strong>
      <p style={checkBlockedReasonStyle}>{t('policyRequestedCoverageNote')}</p>

      {fieldGroup('limits', form.limits)}
      {fieldGroup('sumsInsured', form.sumsInsured)}
      {listGroup('namedPerils', form.namedPerils)}
      {listGroup('extensions', form.extensions)}

      {error ? (
        <p role="alert" style={errorStyle}>
          {error}
        </p>
      ) : null}

      {/*
        WHY THE BUTTON IS DISABLED, SAID OUT LOUD — message 60 §1 item 3. It used to go inert on a
        JSON parse failure with nothing to read: the officer saw a dead control and no reason, and a
        missing closing brace is not visible in a textarea. `aria-describedby` ties the sentence to
        the control, so the reason reaches a screen-reader user rather than only a sighted one.
      */}
      {blocked ? (
        <p
          id="chk-blocked"
          style={checkBlockedReasonStyle}
          data-check-blocked={blocked}
        >
          {t(BLOCKED_REASON_KEY)}
        </p>
      ) : null}

      <Button
        type="button"
        variant="primary"
        loading={busy}
        disabled={blocked !== null}
        aria-describedby={blocked ? 'chk-blocked' : undefined}
        onClick={() => {
          setBusy(true);
          setError(null);
          checkPolicy(policy.id, toRequestedCoverage(form))
            .then(() => Promise.resolve(onChecked()))
            .catch((err: unknown) => {
              setError(actionErrorText(err, t, 'policyCheckError'));
            })
            .finally(() => setBusy(false));
        }}
      >
        {busy ? t('policyCheckingButton') : t('policyCheckButton')}
      </Button>
    </div>
  );
}
