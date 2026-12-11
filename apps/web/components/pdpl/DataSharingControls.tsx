'use client';

/**
 * `/data-sharing-approvals`' REQUEST FORM AND ITS ROW DECISION — lifted out of the page when it
 * moved onto `ListPage` in message 70 §5.
 *
 * ## ⚠️ THE ROW ACTION IS THE HALF THAT HAD TO MOVE
 *
 * It was an IIFE inside a table cell — `{(() => { const needs = …; return (<>…</>) })()}` — because
 * the combined-duty branch needs a computed value and a JSX child cannot declare one. `Pipeline`
 * takes a row's action as a VALUE, so that shape would have had to live inside an object literal.
 * A component is what an IIFE in markup is always asking to be.
 *
 * ⛔ THE DECLARATION DRAFTS STAY IN THE PAGE, keyed by row id: the page clears them after a
 * decision, and a draft owned here would be lost the moment the list re-rendered.
 */

import { Button } from '../ui/Button';
import { Field, Select, TextInput } from '../ui/Field';
import { Form } from '../ui/Form';
import { EntitySearch } from '../ui/EntitySearch';
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from '../ui/CombinedDutyReasonField';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  DATA_CLASSIFICATIONS,
  DATA_SHARING_CHANNELS,
  approveDataSharingApproval,
  declineDataSharingApproval,
  type DataSharingApproval,
  type DataSharingChannel,
} from '../../lib/pdpl/data-sharing-approval-api';
import { dsaDecisionRowStyle } from './data-sharing.styles';

/**
 * Requesting a share.
 *
 * ⚠️ `Form` AND NOT A BARE `<form>`: the description is `required` with `minLength={20}`, so an
 * empty submit handed the reader «Please fill out this field» in English — and a short one handed
 * them «Please lengthen this text to 20 characters or more», which is the same defect with a
 * number in it. ⚠️ AND `minlength` IS NOT ENFORCED ON A PROGRAMMATIC VALUE, as this repository has
 * recorded: `tooShort` needs the control's dirty-value flag, so only real typing triggers it.
 */
export function NewDataSharingForm({
  description,
  onDescription,
  vendorId,
  onVendorId,
  classification,
  onClassification,
  channel,
  onChannel,
  isRegulatoryChannel,
  onRegulatoryChannel,
  busy,
  onSubmit,
}: {
  description: string;
  onDescription: (value: string) => void;
  vendorId: string;
  onVendorId: (value: string) => void;
  classification: string;
  onClassification: (value: string) => void;
  channel: DataSharingChannel;
  onChannel: (value: DataSharingChannel) => void;
  isRegulatoryChannel: boolean;
  onRegulatoryChannel: (value: boolean) => void;
  busy: boolean;
  onSubmit: () => void;
}) {
  const { t } = useLanguage();
  return (
    <Form
      labels={{
        description: t('dsaDescriptionLabel'),
        vendorId: t('dsaVendorLabel'),
        classification: t('dsaClassificationLabel'),
        channel: t('dsaChannelLabel'),
      }}
      onValidSubmit={onSubmit}
      data-testid="dsa-form"
    >
      <Field label={t('dsaDescriptionLabel')} name="description">
        {(fieldProps) => (
          <TextInput
            {...fieldProps}
            name="description"
            value={description}
            onChange={(e) => onDescription(e.target.value)}
            required
            minLength={20}
          />
        )}
      </Field>
      {/*
        MESSAGE 60 §2 — THE LAST TYPED ENTITY IDENTIFIER IN THE PRODUCT.
        This asked for a vendor's uuid, and the only way to get one was to open `/vendors`, open
        the vendor and copy it out of an address bar — which FOUR of the five roles that may
        request a data share cannot do, because `vendor.read` is not among their codes. Owner
        decision 170 widens the ROUTE (`vendor.read` OR `data-sharing.request`) rather than
        granting anybody a code, and the field displays a NAME and hands back the id.

        The label drops the identifier word from `dsaVendorIdLabel`, which is no longer what is
        being asked for. ⚠️ The ARABIC drops its FIRST word («معرّف المورّد» -> «المورّد») and the
        ENGLISH drops ' ID' from the MIDDLE ('Vendor ID (optional)' -> 'Vendor (optional)'),
        because the English identifier word is not the first and dropping the first would keep the
        ID and lose which thing — message 59's recorded rule, applied rather than re-derived.
      */}
      <EntitySearch
        kind="vendor"
        name="vendorId"
        value={vendorId}
        onChange={onVendorId}
        label={t('dsaVendorLabel')}
      />
      <Field label={t('dsaClassificationLabel')} name="classification">
        {(fieldProps) => (
          <Select
            {...fieldProps}
            name="classification"
            value={classification}
            onChange={(e) => onClassification(e.target.value)}
          >
            {DATA_CLASSIFICATIONS.map((c) => (
              <option key={c} value={c}>
                {t(ENUM_LABEL.DataClassification[c])}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={t('dsaChannelLabel')} name="channel">
        {(fieldProps) => (
          <Select
            {...fieldProps}
            name="channel"
            value={channel}
            onChange={(e) => onChannel(e.target.value as DataSharingChannel)}
          >
            {DATA_SHARING_CHANNELS.map((c) => (
              <option key={c} value={c}>
                {t(ENUM_LABEL.DataSharingChannel[c])}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {/*
       * ⚠️ THE CHECKBOX KEEPS ITS OWN `<label>` SHAPE rather than becoming a `Field`: a `Field`
       * draws its label ABOVE the control, and a tick box reads as its label's subject only when
       * the words sit beside it. That is not a style preference — a checkbox with its label above
       * and another control below it is ambiguous about which label belongs to which.
       */}
      <label style={dsaDecisionRowStyle}>
        <input
          type="checkbox"
          name="isRegulatoryChannel"
          checked={isRegulatoryChannel}
          onChange={(e) => onRegulatoryChannel(e.target.checked)}
        />
        {t('dsaRegulatoryChannelLabel')}
      </label>
      <Button type="submit" variant="primary" loading={busy}>
        {busy ? t('dsaSavingButton') : t('dsaRequestButton')}
      </Button>
    </Form>
  );
}

/**
 * The row's decision — approve or decline, with the combined-duty declaration where the office has
 * declared COMBINED and the approver is the person who requested it.
 *
 * ⛔ THE DECLARATION FIELD APPEARS ONLY WHERE IT IS NEEDED, which is the whole of part 4: the
 * person who performed the first half may complete it themselves in an office that has declared
 * COMBINED, **only by saying why**. Every other case is unchanged, and offering the box to
 * everybody would invite a reason nobody owes.
 */
export function DataSharingDecision({
  row,
  declaration,
  onDeclaration,
  mode,
  currentUserId,
  busy,
  run,
}: {
  row: DataSharingApproval;
  declaration: string;
  onDeclaration: (next: string) => void;
  /*
   * ⚠️ THE OFFICE'S DECLARED MODE, TYPED AS THE HELPER TYPES IT. My first version wrote
   * `string | null | undefined` and `tsc` refused it: `needsCombinedDutyDeclaration` takes the
   * narrow union, so a widened parameter here would have moved the check from the compiler to
   * nowhere — the whole value of a two-member union being that a third mode is a build error.
   */
  mode: 'SEGREGATED' | 'COMBINED' | undefined;
  currentUserId: string;
  busy: boolean;
  run: (fn: () => Promise<unknown>) => void;
}) {
  const { t } = useLanguage();
  const needs = needsCombinedDutyDeclaration({
    mode,
    makerUserId: row.requestedByUserId,
    currentUserId,
    alreadyDecided: row.approvedByUserId != null,
  });

  return (
    <span style={dsaDecisionRowStyle}>
      {needs ? (
        <CombinedDutyReasonField
          id={row.id}
          value={declaration}
          onChange={onDeclaration}
        />
      ) : null}
      <Button
        variant="primary"
        size="sm"
        disabled={busy || (needs && combinedDutyTooShort(declaration))}
        onClick={() =>
          void run(() =>
            approveDataSharingApproval(
              row.id,
              needs ? declaration.trim() : undefined,
            ),
          )
        }
      >
        {t('dsaApproveButton')}
      </Button>
      <Button
        variant="secondary"
        size="sm"
        disabled={busy}
        onClick={() => void run(() => declineDataSharingApproval(row.id))}
      >
        {t('dsaDeclineButton')}
      </Button>
    </span>
  );
}
