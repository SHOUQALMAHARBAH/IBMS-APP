'use client';

import { useLanguage } from '../../lib/i18n/language-context';
import { Field, TextInput } from '../ui';
import { cfCheckLabelStyle, cfCheckStyle } from '../claim/claim-follow.styles';

export interface ComplainantDraft {
  name: string;
  relation: string;
  contact: string;
}

/*
 * MODULE 12 item 1 — THE COMPLAINANT, WHEN THAT IS NOT THE CUSTOMER.
 *
 * A tick box and, under it, the three boxes it opens. ⛔ The boxes do not exist until the box is
 * ticked: a name typed and then un-ticked is NOT sent (the page builds the body from `other`),
 * so a complaint never carries a complainant nobody meant to record.
 *
 * The name is required once the box is ticked — that is what makes him the complainant on the
 * api's side — and the constraint is on the CONTROL, so the form names the missing box.
 */
export function ComplainantFields({
  other,
  onOther,
  value,
  onChange,
  fieldError,
}: {
  other: boolean;
  onOther: (next: boolean) => void;
  value: ComplainantDraft;
  onChange: (next: ComplainantDraft) => void;
  fieldError: (field: string) => string | undefined;
}) {
  const { t } = useLanguage();
  return (
    <>
      <label style={cfCheckLabelStyle}>
        <input
          type="checkbox"
          style={cfCheckStyle}
          checked={other}
          onChange={(e) => onOther(e.target.checked)}
          data-testid="complaint-complainant-other"
        />
        {t('m12ComplainantOther')}
      </label>
      {other ? (
        <>
          <Field
            name="complainantName"
            label={t('m12ComplainantName')}
            required
            error={fieldError('complainantName')}
          >
            {(props) => (
              <TextInput
                {...props}
                name="complainantName"
                dir="auto"
                required
                maxLength={200}
                value={value.name}
                onChange={(e) => onChange({ ...value, name: e.target.value })}
                data-testid="complaint-complainant-name"
              />
            )}
          </Field>
          <Field
            name="complainantRelation"
            label={t('m12ComplainantRelation')}
            hint={t('m12ComplainantRelationHint')}
            error={fieldError('complainantRelation')}
          >
            {(props) => (
              <TextInput
                {...props}
                name="complainantRelation"
                dir="auto"
                maxLength={200}
                value={value.relation}
                onChange={(e) =>
                  onChange({ ...value, relation: e.target.value })
                }
                data-testid="complaint-complainant-relation"
              />
            )}
          </Field>
          <Field
            name="complainantContact"
            label={t('m12ComplainantContact')}
            error={fieldError('complainantContact')}
          >
            {(props) => (
              <TextInput
                {...props}
                name="complainantContact"
                dir="auto"
                maxLength={200}
                value={value.contact}
                onChange={(e) =>
                  onChange({ ...value, contact: e.target.value })
                }
                data-testid="complaint-complainant-contact"
              />
            )}
          </Field>
        </>
      ) : null}
    </>
  );
}
