'use client';

/**
 * MODULE 4 — the two ways an office comes to hold a mandate: it ASKS the customer (Part 1 items 1–2,
 * Part 2), or, where the owner's rulings say so, it uploads the paper he signed (items 4 and 13).
 *
 * ⛔ No form here has an «approve for the customer» of any kind: a request waits for him.
 */
import { useState } from 'react';

import {
  requestMandate,
  uploadSignedMandate,
  type CustomerMandates,
  type Mandate,
  type MandateKind,
  type MandateSendResult,
} from '../../lib/mandate/mandate-api';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { Language } from '../../lib/i18n/translations';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import { shrinkImage } from '../../lib/shrink-image';
import {
  ActForm,
  DateField,
  Field,
  Note,
  PickList,
  Select,
  SidePanel,
} from '../ui';
import { FileChoice } from '../ui/FileChoice';
import { cfFormStyle, cfTightStackStyle } from '../claim/claim-follow.styles';
import { mandateTextStyle } from './mandate.styles';
import { withHeld } from '../../lib/reference/stopped';

/** The api's own limit (`STORED_FILE_MAX_BYTES`); an image above it is shrunk before it is sent. */
const PAPER_MAX_BYTES = 2 * 1024 * 1024;

export function lineNames(
  lines: readonly { nameAr: string }[],
  language: Language,
): string {
  return new Intl.ListFormat(language === 'AR' ? 'ar' : 'en', {
    type: 'unit',
  }).format(lines.map((line) => line.nameAr));
}

type FormProps = {
  customerId: string;
  held: CustomerMandates;
  onClose: () => void;
};

/** What the two forms share: the kind, the request, the lines and the dates. */
function useTerms(
  held: CustomerMandates,
  start: Mandate | null,
  kind: MandateKind,
) {
  const [chosenKind, setKind] = useState<MandateKind>(start?.kind ?? kind);
  const [opportunityId, setOpportunityId] = useState(
    start?.opportunity?.id ?? '',
  );
  const [lineIds, setLineIds] = useState<string[]>(
    start?.lines.map((line) => line.id) ?? [],
  );
  const [startsOn, setStartsOn] = useState('');
  const [endsOn, setEndsOn] = useState(start?.endsOn ?? '');
  return {
    kind: chosenKind,
    setKind,
    opportunityId,
    /** The lines of the request are what the mandate for it covers, until the reader changes them. */
    setRequest(next: string) {
      setOpportunityId(next);
      const request = held.requests.find((row) => row.id === next);
      if (request) setLineIds(request.lines.map((line) => line.id));
    },
    lineIds,
    setLineIds,
    /** What the mandate being changed, or the request, names already. */
    heldLines: [
      ...(start?.lines ?? []),
      ...(held.requests.find((row) => row.id === opportunityId)?.lines ?? []),
    ],
    startsOn,
    setStartsOn,
    endsOn,
    setEndsOn,
    wire: {
      opportunityId:
        chosenKind === 'ONE_REQUEST' ? opportunityId || undefined : undefined,
      lineIds,
      startsOn: startsOn || undefined,
      endsOn: endsOn || undefined,
    },
  };
}
type Terms = ReturnType<typeof useTerms>;

function useTermLabels() {
  const { t } = useLanguage();
  return {
    kind: t('m4Kind'),
    opportunityId: t('m4Request'),
    lineIds: t('m4Lines'),
    startsOn: t('m4StartsOn'),
    endsOn: t('m4EndsOn'),
    file: t('m4PaperFile'),
  };
}

function TermsFields({
  held,
  terms,
  labels,
  errorOf,
  kinds,
}: {
  held: CustomerMandates;
  terms: Terms;
  labels: ReturnType<typeof useTermLabels>;
  errorOf: (field: string) => string | undefined;
  /** The kinds the reader may choose; one kind is not a choice and draws no list. */
  kinds: readonly { value: MandateKind; label: string }[];
}) {
  const { t, language } = useLanguage();
  return (
    <>
      {kinds.length > 1 ? (
        <Field label={labels.kind} name="kind" required error={errorOf('kind')}>
          {(fp) => (
            <Select
              {...fp}
              name="kind"
              required
              value={terms.kind}
              onChange={(e) => terms.setKind(e.target.value as MandateKind)}
              data-testid="mandate-kind"
            >
              {kinds.map((kind) => (
                <option key={kind.value} value={kind.value}>
                  {kind.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      ) : null}
      {terms.kind === 'ONE_REQUEST' ? (
        held.requests.length === 0 ? (
          <Note tone="warning" data-testid="mandate-no-request">
            {t('m4RequestNone')}
          </Note>
        ) : (
          <Field
            label={labels.opportunityId}
            name="opportunityId"
            required
            error={errorOf('opportunityId')}
          >
            {(fp) => (
              <Select
                {...fp}
                name="opportunityId"
                required
                value={terms.opportunityId}
                onChange={(e) => terms.setRequest(e.target.value)}
                data-testid="mandate-request"
              >
                <option value="">{t('m3NoChoice')}</option>
                {held.requests.map((request) => (
                  <option key={request.id} value={request.id}>
                    {t('m4RequestRow', {
                      التاريخ: formatDate(request.createdAt, language),
                      الفروع: lineNames(request.lines, language),
                    })}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )
      ) : null}
      <Field
        label={labels.lineIds}
        name="lineIds"
        required
        error={errorOf('lineIds')}
      >
        {(fp) => (
          <PickList
            multiple
            name="lineIds"
            required
            label={labels.lineIds}
            options={withHeld(held.lines, terms.heldLines).map((line) => ({
              value: line.id,
              label: line.nameAr,
            }))}
            selected={terms.lineIds}
            onChange={terms.setLineIds}
            testId="mandate-lines"
            invalid={fp['aria-invalid']}
            describedBy={fp['aria-describedby']}
          />
        )}
      </Field>
      <DateField
        label={labels.startsOn}
        name="startsOn"
        value={terms.startsOn}
        onChange={terms.setStartsOn}
        hint={t('m4StartsOnHint')}
        error={errorOf('startsOn')}
        testId="mandate-starts"
      />
      <DateField
        label={labels.endsOn}
        name="endsOn"
        value={terms.endsOn}
        onChange={terms.setEndsOn}
        min={terms.startsOn || undefined}
        hint={t('m4EndsOnHint')}
        error={errorOf('endsOn')}
        testId="mandate-ends"
      />
    </>
  );
}

function TextToShow({ version, body }: { version: number; body: string }) {
  const { t } = useLanguage();
  return (
    <details data-testid="mandate-text-to-show">
      <summary>{t('m4TextToShow', { رقم: version })}</summary>
      <p style={mandateTextStyle} dir="rtl" lang="ar">
        {body}
      </p>
    </details>
  );
}

export function RequestMandatePanel({
  customerId,
  held,
  replaces,
  onClose,
  onSent,
}: FormProps & {
  /** The mandate in force that the new one takes the place of, once the customer agrees. */
  replaces: Mandate | null;
  onSent: (result: MandateSendResult) => void;
}) {
  const { t } = useLanguage();
  const terms = useTerms(held, replaces, 'GENERAL');
  const labels = useTermLabels();
  const errors = useFieldErrors(labels);
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    errors.clear();
    try {
      onSent(
        await requestMandate({
          customerId,
          kind: terms.kind === 'ONE_REQUEST' ? 'ONE_REQUEST' : 'GENERAL',
          ...terms.wire,
          replacesMandateId: replaces?.id,
        }),
      );
    } catch (err) {
      errors.capture(err, 'm4ActError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SidePanel
      open
      heading={t(replaces ? 'm4ChangePanel' : 'm4AskPanel')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={errors.banner}
      testId="mandate-request-panel"
    >
      <div style={cfTightStackStyle}>
        {replaces ? <Note tone="neutral">{t('m4ChangeNote')}</Note> : null}
        <ActForm
          labels={labels}
          style={cfFormStyle}
          onValidSubmit={send}
          submitLabel={t('m4SendRequest')}
          busyLabel={t('commonWorking')}
          busy={busy}
          serverError={errors.fieldError}
          variant="primary"
          submitTestId="mandate-send"
        >
          <TermsFields
            held={held}
            terms={terms}
            labels={labels}
            errorOf={errors.fieldError}
            kinds={[
              { value: 'GENERAL', label: t('m4KindGeneral') },
              { value: 'ONE_REQUEST', label: t('m4KindOneRequest') },
            ]}
          />
          <TextToShow
            version={held.texts.MANDATE.versionNumber}
            body={held.texts.MANDATE.bodyAr}
          />
        </ActForm>
      </div>
    </SidePanel>
  );
}

export function SignedMandatePanel({
  customerId,
  held,
  collection,
  onClose,
  onSaved,
}: FormProps & {
  /** A claims-collection mandate: always a signed paper (9 October, ruling 41). */
  collection: boolean;
  onSaved: () => void;
}) {
  const { t } = useLanguage();
  const terms = useTerms(
    held,
    null,
    collection ? 'CLAIMS_COLLECTION' : 'GENERAL',
  );
  const labels = useTermLabels();
  const errors = useFieldErrors(labels);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (file === null) return;
    setBusy(true);
    errors.clear();
    try {
      await uploadSignedMandate(
        { customerId, kind: terms.kind, ...terms.wire },
        await shrinkImage(file, PAPER_MAX_BYTES),
      );
      onSaved();
    } catch (err) {
      errors.capture(err, 'm4ActError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SidePanel
      open
      heading={t(collection ? 'm4CollectionUpload' : 'm4PaperPanel')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={errors.banner}
      testId="mandate-paper-panel"
    >
      <div style={cfTightStackStyle}>
        <Note tone="neutral">
          {t(collection ? 'm4CollectionNote' : 'm4PaperTemporary')}
        </Note>
        <ActForm
          labels={labels}
          style={cfFormStyle}
          onValidSubmit={save}
          submitLabel={t('m4PaperSave')}
          busyLabel={t('commonWorking')}
          busy={busy}
          serverError={errors.fieldError}
          variant="primary"
          submitTestId="mandate-paper-save"
        >
          <Field
            label={labels.file}
            name="file"
            required
            hint={t('m4PaperFileHint')}
            error={errors.fieldError('file')}
          >
            {(fp) => (
              <FileChoice
                control={fp}
                name="file"
                required
                accept="application/pdf,image/png,image/jpeg"
                file={file}
                onChoose={setFile}
                testId="mandate-paper-file"
              />
            )}
          </Field>
          <TermsFields
            held={held}
            terms={terms}
            labels={labels}
            errorOf={errors.fieldError}
            kinds={
              collection
                ? [{ value: 'CLAIMS_COLLECTION', label: t('m4KindCollection') }]
                : [
                    { value: 'GENERAL', label: t('m4KindGeneral') },
                    { value: 'ONE_REQUEST', label: t('m4KindOneRequest') },
                  ]
            }
          />
          <TextToShow
            version={
              held.texts[collection ? 'CLAIMS_COLLECTION' : 'MANDATE']
                .versionNumber
            }
            body={
              held.texts[collection ? 'CLAIMS_COLLECTION' : 'MANDATE'].bodyAr
            }
          />
        </ActForm>
      </div>
    </SidePanel>
  );
}
