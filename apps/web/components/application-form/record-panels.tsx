'use client';

import { useState } from 'react';
import Link from 'next/link';
import type {
  FilledForm,
  PaperFormat,
  PaperWanted,
} from '../../lib/application-forms/application-forms-api';
import { formatList } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { nullableLegalDisplayName } from '../../lib/i18n/names';
import { permissionRefusal } from '../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../lib/i18n/translations';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import {
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfQuietStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import {
  CheckRow,
  ChoiceField,
  NoteField,
  PanelSubmit,
} from '../employee/staff-form';
import { PaperUpload } from '../paper/PaperUpload';
import { rwTextLinkStyle } from '../renewal/renewal-work.styles';
import { Button, Form, Note } from '../ui';
import { EntitySearch } from '../ui/EntitySearch';

// The side panels of one application. Each hands up what was written; the page sends it.

const REASON_MIN = 10;

/** «الناقص» by section, each box a way to where it is filled. */
export function MissingPanel({
  form,
  onBox,
}: {
  form: FilledForm;
  onBox: (itemId: string) => void;
}) {
  const { t } = useLanguage();
  return (
    <div style={cfFormStyle} data-testid="application-missing">
      <p style={cfQuietStyle}>{t('c1aMissingIntro')}</p>
      {form.missing.map(({ section, boxes }) => (
        <section key={section ?? ''} style={cfTightStackStyle}>
          <h3 style={cfHeadingStyle}>{section ?? t('c1aSectionTop')}</h3>
          {boxes.map((box) => (
            <span key={box.id}>
              <Button
                size="sm"
                onClick={() => onBox(box.id)}
                data-missing-box={box.label}
              >
                {box.label}
              </Button>
            </span>
          ))}
        </section>
      ))}
    </div>
  );
}

/** A written reason and one act: the opening of what is of the top grade, and the cancelling. */
export function ReasonPanel({
  label,
  hint,
  intro,
  submit,
  busy,
  onSend,
  testId,
}: {
  label: TranslationKey;
  hint?: TranslationKey;
  intro?: TranslationKey;
  submit: TranslationKey;
  busy: boolean;
  onSend: (reason: string) => void;
  testId: string;
}) {
  const { t } = useLanguage();
  const [reason, setReason] = useState('');
  return (
    <Form
      labels={{ reason: t(label) }}
      style={cfFormStyle}
      onValidSubmit={() => onSend(reason.trim())}
    >
      {intro ? <p style={cfQuietStyle}>{t(intro)}</p> : null}
      <NoteField
        label={t(label)}
        hint={hint ? t(hint) : undefined}
        name="reason"
        required
        minLength={REASON_MIN}
        value={reason}
        onChange={setReason}
        testId={`${testId}-reason`}
      />
      <PanelSubmit label={t(submit)} busy={busy} testId={`${testId}-submit`} />
    </Form>
  );
}

/** A paper of the form, or its signed copy. */
export function PaperPanel({
  label,
  note,
  submit,
  formAddress,
  busy,
  onSend,
  testId,
}: {
  label: string;
  note?: TranslationKey;
  submit: TranslationKey;
  formAddress: string;
  busy: boolean;
  onSend: (paperId: string) => void;
  testId: string;
}) {
  const { t } = useLanguage();
  const [paper, setPaper] = useState<UploadedPaper | null>(null);
  return (
    <Form
      labels={{ paperId: label }}
      style={cfFormStyle}
      onValidSubmit={() => paper && onSend(paper.id)}
    >
      <PaperUpload
        label={label}
        name="paperId"
        required
        value={paper}
        onChange={setPaper}
        formAddress={formAddress}
        testId={testId}
      />
      {note ? <p style={cfQuietStyle}>{t(note)}</p> : null}
      <PanelSubmit label={t(submit)} busy={busy} testId={`${testId}-submit`} />
    </Form>
  );
}

const hasSealedAnswers = (form: FilledForm) =>
  form.items.some((i) => i.kind === 'FIELD' && i.answers.some((a) => a.sealed));

/** The kind of file, and whether the answers of the top grade are on it. */
function usePaperWanted(form: FilledForm) {
  const [format, setFormat] = useState<PaperFormat | ''>('pdf');
  const [withTop, setWithTop] = useState<'no' | 'yes' | ''>('no');
  const [reason, setReason] = useState('');
  const wanted = (): PaperWanted => ({
    ...(form.version.paperOnly ? {} : { format: format || 'pdf' }),
    ...(withTop === 'yes' ? { reason: reason.trim() } : {}),
  });
  return { format, setFormat, withTop, setWithTop, reason, setReason, wanted };
}

function PaperWantedFields({
  form,
  state,
}: {
  form: FilledForm;
  state: ReturnType<typeof usePaperWanted>;
}) {
  const { t } = useLanguage();
  if (form.version.paperOnly)
    return <p style={cfQuietStyle}>{t('c1aPaperOnly')}</p>;
  return (
    <>
      <ChoiceField
        label={t('c1aPrintFormat')}
        name="format"
        required
        value={state.format}
        onChange={state.setFormat}
        options={[
          { value: 'pdf', label: t('c1aPrintPdf') },
          { value: 'docx', label: t('c1aPrintWord') },
        ]}
        emptyLabel={t('c1aChoose')}
        testId="application-print-format"
      />
      {!hasSealedAnswers(form) ? null : form.mayOpenTopGrade ? (
        <>
          <ChoiceField
            label={t('c1aPrintTop')}
            name="withTop"
            required
            value={state.withTop}
            onChange={state.setWithTop}
            options={[
              { value: 'no', label: t('c1aPrintTopWithout') },
              { value: 'yes', label: t('c1aPrintTopWith') },
            ]}
            emptyLabel={t('c1aChoose')}
            testId="application-print-top"
          />
          {state.withTop === 'yes' ? (
            <NoteField
              label={t('c1aPrintReason')}
              hint={t('c1aReasonHint')}
              name="reason"
              required
              minLength={REASON_MIN}
              value={state.reason}
              onChange={state.setReason}
              testId="application-print-reason"
            />
          ) : null}
        </>
      ) : (
        <p style={cfQuietStyle} data-testid="application-print-no-code">
          {t('c1aPrintTopNoCode')}
        </p>
      )}
    </>
  );
}
const WANTED_LABELS = {
  format: 'c1aPrintFormat',
  withTop: 'c1aPrintTop',
  reason: 'c1aPrintReason',
} as const;

export function PrintPanel({
  form,
  busy,
  onSend,
}: {
  form: FilledForm;
  busy: boolean;
  onSend: (wanted: PaperWanted) => void;
}) {
  const { t } = useLanguage();
  const state = usePaperWanted(form);
  return (
    <Form
      labels={{
        format: t(WANTED_LABELS.format),
        withTop: t(WANTED_LABELS.withTop),
        reason: t(WANTED_LABELS.reason),
      }}
      style={cfFormStyle}
      onValidSubmit={() => onSend(state.wanted())}
    >
      <PaperWantedFields form={form} state={state} />
      <PanelSubmit
        label={t('c1aDownload')}
        busy={busy}
        testId="application-print-submit"
      />
    </Form>
  );
}

/** Handing it to a company: only one he agreed his data be sent to, and the api says so by its name. */
export function SharePanel({
  form,
  consentAddress,
  busy,
  onSend,
}: {
  form: FilledForm;
  /** Where his consent is taken, for whoever may take it. */
  consentAddress: string | null;
  busy: boolean;
  onSend: (insurerId: string, wanted: PaperWanted) => void;
}) {
  const { t, language } = useLanguage();
  const [insurerId, setInsurerId] = useState('');
  const state = usePaperWanted(form);
  const { paperOnly } = form.version;
  const agreed = form.consents.flatMap((c) =>
    c.purpose === 'SHARING_WITH_INSURER' && c.insurer
      ? [nullableLegalDisplayName(c.insurer, language)]
      : [],
  );
  return (
    <Form
      labels={{
        insurerId: t('c1aShareCompany'),
        format: t(WANTED_LABELS.format),
        withTop: t(WANTED_LABELS.withTop),
        reason: t(paperOnly ? 'c1aShareReason' : WANTED_LABELS.reason),
      }}
      style={cfFormStyle}
      onValidSubmit={() =>
        onSend(
          insurerId,
          paperOnly ? { reason: state.reason.trim() } : state.wanted(),
        )
      }
    >
      <Note
        tone={agreed.length === 0 ? 'warning' : 'info'}
        data-testid="application-share-agreed"
      >
        <span>
          {agreed.length === 0
            ? t('c1aShareNobody')
            : t('c1aShareAgreed', {
                الشركات: formatList(agreed, language),
              })}{' '}
          {consentAddress ? (
            <Link href={consentAddress} style={rwTextLinkStyle}>
              {t('c1aShareTake')}
            </Link>
          ) : null}
        </span>
      </Note>
      <EntitySearch
        kind="insurer"
        name="insurerId"
        label={t('c1aShareCompany')}
        required
        value={insurerId}
        onChange={setInsurerId}
      />
      {!paperOnly ? (
        <PaperWantedFields form={form} state={state} />
      ) : form.mayOpenTopGrade ? (
        <>
          <p style={cfQuietStyle}>{t('c1aSharePaper')}</p>
          <NoteField
            label={t('c1aShareReason')}
            hint={t('c1aShareReasonHint')}
            name="reason"
            required
            minLength={REASON_MIN}
            value={state.reason}
            onChange={state.setReason}
            testId="application-share-reason"
          />
        </>
      ) : (
        <p style={cfQuietStyle} data-testid="application-share-no-code">
          {permissionRefusal(t, 'c1aPaperTopAct', 'customer.disability.manage')}
        </p>
      )}
      {paperOnly && !form.mayOpenTopGrade ? null : (
        <PanelSubmit
          label={t('c1aShareSubmit')}
          busy={busy}
          testId="application-share-submit"
        />
      )}
    </Form>
  );
}

/** What was written here and differs from his file: he ticks what the file takes. */
export function CorrectFilePanel({
  form,
  busy,
  onSend,
}: {
  form: FilledForm;
  busy: boolean;
  onSend: (itemIds: string[], reason?: string) => void;
}) {
  const { t } = useLanguage();
  const [left, setLeft] = useState<readonly string[]>([]);
  const [reason, setReason] = useState('');
  const chosen = form.corrections.filter((c) => !left.includes(c.itemId));
  const asksReason = chosen.some((c) => c.needsReason);
  return (
    <Form
      labels={{ reason: t('c1aCorrectReason') }}
      style={cfFormStyle}
      onValidSubmit={() => {
        if (chosen.length > 0)
          onSend(
            chosen.map((c) => c.itemId),
            asksReason ? reason.trim() : undefined,
          );
      }}
    >
      <p style={cfLineStyle}>{t('c1aCorrectPick')}</p>
      {form.corrections.map((c) => (
        <CheckRow
          key={c.itemId}
          checked={!left.includes(c.itemId)}
          onChange={(on) =>
            setLeft((now) =>
              on ? now.filter((id) => id !== c.itemId) : [...now, c.itemId],
            )
          }
          testId={`correct-${c.itemId}`}
        >
          {c.label}
        </CheckRow>
      ))}
      {asksReason ? (
        <NoteField
          label={t('c1aCorrectReason')}
          hint={t('c1aCorrectReasonHint')}
          name="reason"
          required
          minLength={REASON_MIN}
          value={reason}
          onChange={setReason}
          testId="application-correct-reason"
        />
      ) : null}
      {chosen.length === 0 ? (
        <p role="status" style={cfQuietStyle}>
          {t('c1aCorrectNone')}
        </p>
      ) : (
        <PanelSubmit
          label={t('c1aCorrect')}
          busy={busy}
          testId="application-correct-submit"
        />
      )}
    </Form>
  );
}
