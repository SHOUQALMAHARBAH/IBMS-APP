'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { saveBlob } from '../../lib/download-blob';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { actionErrorText } from '../../lib/i18n/action-error';
import { ltrIsolate } from '../../lib/i18n/bidi';
import {
  fileSignedOperationPaper,
  getOperationPaper,
  openSignedOperationPaper,
  printOperationPaper,
  saveOperationPaper,
  type OperationPaper,
  type PaperBox,
  type PaperOperation,
} from '../../lib/operation-form/operation-paper-api';
import {
  boxName,
  type FormAnswer,
  type FormValues,
} from '../../lib/operation-form/operation-form';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { NoteField, PanelSubmit } from '../employee/staff-form';
import { useMoneyAct } from '../finance/money-act';
import { StoredFileButton } from '../module12/Module12bShared';
import { OpenForUnsavedPaper } from '../paper/OfferedPapers';
import { PaperUpload } from '../paper/PaperUpload';
import { Button, ErrorState, Form, Note, SidePanel, SkeletonList } from '../ui';
import {
  OperationFormAnswers,
  OperationFormFields,
} from './OperationFormFields';

/**
 * OWNER DECISION 245, PART 2 ITEM 10 — the paper of a record, on the record's own screen: what it says from
 * the record, what a person still writes on it, its print, and its signed copy.
 */
export function OperationPaperButton({
  operation,
  recordId,
  address,
  size = 'md',
}: {
  operation: PaperOperation;
  recordId: string;
  /** Where this record is opened inside the app: fixed words and the record's id. */
  address: string;
  size?: 'sm' | 'md';
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  return (
    <>
      <OpenForUnsavedPaper
        onArrive={(from) => {
          if (from.get('printed') === recordId) setOpen(true);
        }}
      />
      <Button
        variant="secondary"
        size={size}
        onClick={() => setOpen(true)}
        data-testid={`paper-of-${operation.toLowerCase()}`}
        data-record={recordId}
      >
        {t('c1pOpen')}
      </Button>
      {open ? (
        <PaperOfRecord
          operation={operation}
          recordId={recordId}
          address={`${address}${address.includes('?') ? '&' : '?'}printed=${recordId}`}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

const asAnswer = (box: PaperBox): FormAnswer => ({
  key: box.key,
  section: box.section,
  label: box.label,
  meaning: box.meaning,
  value: box.dataType === 'TICK' && box.value === 'true' ? '✓' : box.value,
  covered: box.sealed,
});

/** What is not shown whole is not put in its box either: it is typed again, or stays as it was. */
const startsWith = (box: PaperBox): string =>
  box.sealed || box.masked ? '' : (box.value ?? '');

function PaperOfRecord({
  operation,
  recordId,
  address,
  onClose,
}: {
  operation: PaperOperation;
  recordId: string;
  address: string;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const [paper, setPaper] = useState<OperationPaper | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const act = useMoneyAct('c1vActFailed');
  const [writing, setWriting] = useState(false);
  const [values, setValues] = useState<FormValues>({});
  const [signed, setSigned] = useState<UploadedPaper | null>(null);
  const [filing, setFiling] = useState(false);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    try {
      setFailed(null);
      setPaper(await getOperationPaper(operation, recordId));
    } catch (err) {
      setFailed(actionErrorText(err, t, 'c1pLoadError'));
    }
  }, [operation, recordId, t]);
  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  // Drawn on the page itself and not inside the row that opened it.
  const inPanel = (children: ReactNode) =>
    createPortal(
      <SidePanel
        open
        heading={t('c1pOpen')}
        closeLabel={t('commonClose')}
        onClose={onClose}
        error={act.error}
        testId="operation-paper-panel"
      >
        {children}
      </SidePanel>,
      document.body,
    );

  if (failed)
    return inPanel(
      <ErrorState
        title={failed}
        action={
          <Button variant="secondary" onClick={() => void load()}>
            {t('m12cRetry')}
          </Button>
        }
      />,
    );
  if (paper === null)
    return inPanel(<SkeletonList rows={6} label={t('commonLoading')} />);

  const byHand = paper.boxes.filter((b) => b.from !== 'RECORD');
  const sealed = paper.boxes.filter((b) => b.sealed).length;
  const mayWrite =
    paper.mayFill &&
    !paper.filledOnItsOwnScreen &&
    paper.signed === null &&
    byHand.length > 0;
  const sections = [...new Set(paper.boxes.map((b) => b.section))];
  const print = (format: 'pdf' | 'docx') =>
    void act.run(async () => {
      const said = reason.trim();
      saveBlob(
        await printOperationPaper(operation, recordId, {
          format,
          ...(said === '' ? {} : { reason: said }),
        }),
        `${paper.name}.${format}`,
      );
    });

  return inPanel(
    <div style={cfStackStyle} data-testid="operation-paper">
      <h3 style={cfHeadingStyle}>{paper.name}</h3>

      {writing ? null : (
        <div style={cfRowStyle}>
          {(
            [
              ['pdf', 'c1pPrintPdf'],
              ['docx', 'c1pPrintWord'],
            ] as ['pdf' | 'docx', TranslationKey][]
          ).map(([format, word]) => (
            <Button
              key={format}
              variant={format === 'pdf' ? 'primary' : 'secondary'}
              loading={act.busy}
              onClick={() => print(format)}
              data-testid={`paper-print-${format}`}
            >
              {t(word)}
            </Button>
          ))}
        </div>
      )}
      {writing ? null : sealed > 0 || paper.signed?.needsReason ? (
        paper.mayOpenTop ? (
          <NoteField
            label={t('c1pTopReason')}
            hint={t('c1pTopReasonHint')}
            name="topReason"
            value={reason}
            onChange={setReason}
            testId="paper-top-reason"
          />
        ) : (
          <Note>{t(sealed > 0 ? 'c1pTopClosed' : 'c1pSignedClosed')}</Note>
        )
      ) : null}

      {paper.signed ? (
        <section style={cfCardStyle} data-testid="paper-signed">
          <p style={cfQuietStyle}>{t('c1pSignedFiled')}</p>
          {paper.signed.needsReason && !paper.mayOpenTop ? null : (
            <StoredFileButton
              label={t('c1pSignedOpen')}
              fileName={paper.name}
              fetchFile={() =>
                openSignedOperationPaper(operation, recordId, reason.trim())
              }
              testId="paper-signed-open"
            />
          )}
        </section>
      ) : null}

      {writing ? (
        <Form
          labels={Object.fromEntries(
            byHand.map((b) => [boxName(b.key), b.label]),
          )}
          style={cfFormStyle}
          data-testid="paper-form"
          onValidSubmit={() =>
            void act.run(async () => {
              setPaper(
                await saveOperationPaper(operation, recordId, {
                  openedAt: paper.updatedAt,
                  answers: byHand
                    .map((b) => ({
                      key: b.key,
                      value: (values[b.key] ?? '').trim(),
                      was: startsWith(b),
                    }))
                    .filter((b) => b.value !== b.was)
                    .map(({ key, value }) => ({ key, value })),
                }),
              );
              setWriting(false);
              act.say(t('c1pSaved'));
            })
          }
        >
          <OperationFormFields
            // A paper is kept half written: what is required is asked when it is signed, by who signs it.
            template={{
              name: paper.name,
              boxes: byHand.map((b) => ({
                ...b,
                required: false,
                hint: b.sealed
                  ? t('c1aSealed')
                  : b.masked && b.value !== null
                    ? t('c1aMaskedNow', { الرقم: ltrIsolate(b.value) })
                    : b.hint,
              })),
              byHand: [],
            }}
            values={values}
            onChange={(key, value) =>
              setValues((now) => ({ ...now, [key]: value }))
            }
          />
          <PanelSubmit
            label={t('c1pSave')}
            busy={act.busy}
            testId="paper-save"
          />
          <Button variant="secondary" onClick={() => setWriting(false)}>
            {t('commonCancel')}
          </Button>
        </Form>
      ) : (
        <>
          {sections.map((section) => (
            <section key={section ?? ''} style={cfCardStyle}>
              {section === null ? null : (
                <h4 style={cfHeadingStyle}>{section}</h4>
              )}
              <OperationFormAnswers
                answers={paper.boxes
                  .filter((b) => b.section === section)
                  .map(asAnswer)}
              />
            </section>
          ))}
          {mayWrite ? (
            <div style={cfRowStyle}>
              <Button
                variant="secondary"
                onClick={() => {
                  act.start();
                  setValues(
                    Object.fromEntries(
                      byHand.map((b) => [b.key, startsWith(b)]),
                    ),
                  );
                  setWriting(true);
                }}
                data-testid="paper-write"
              >
                {t('c1pWrite')}
              </Button>
            </div>
          ) : null}
        </>
      )}

      {paper.mayFill &&
      paper.filledOnItsOwnScreen &&
      paper.signed === null &&
      !paper.maySign ? (
        <Note>{t('c1pSignAfterFinish')}</Note>
      ) : null}
      {paper.maySign && !writing ? (
        <Form
          labels={{ signedPaper: t('c1pSigned') }}
          style={cfFormStyle}
          data-testid="paper-signed-form"
          onValidSubmit={() =>
            signed &&
            void act.run(async () => {
              setPaper(
                await fileSignedOperationPaper(operation, recordId, signed.id),
              );
              setSigned(null);
              act.say(t('c1pSignedSaved'));
            })
          }
        >
          <PaperUpload
            label={t('c1pSigned')}
            name="signedPaper"
            required
            value={signed}
            onChange={setSigned}
            onBusyChange={setFiling}
            formAddress={address}
            testId="paper-signed-file"
          />
          <PanelSubmit
            label={t('c1pSignedSave')}
            busy={act.busy || filing}
            testId="paper-signed-save"
          />
        </Form>
      ) : null}
      {act.toast}
    </div>,
  );
}
