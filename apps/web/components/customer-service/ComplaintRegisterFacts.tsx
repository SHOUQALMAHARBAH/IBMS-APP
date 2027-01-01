'use client';

import { useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import { saveBlob } from '../../lib/download-blob';
import { ltrIsolate } from '../../lib/i18n/bidi';
import {
  downloadLevelMovePaper,
  moveComplaintLevel,
  type Complaint,
  type ComplaintLevel,
  type ComplaintLevelMove,
} from '../../lib/customer-service/complaint-api';
import {
  Button,
  DateField,
  Field,
  Form,
  Ltr,
  Select,
  TextArea,
  TextInput,
} from '../ui';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
} from '../claim/claim-follow.styles';
import { PaperField } from '../broker-relations/shared';
import {
  COMPLAINT_CHANNEL_KEY,
  COMPLAINT_LEVEL_KEY,
} from './complaint-register';

/*
 * MODULE 12 items 1 and 2 — WHAT THE REGISTER KEEPS ABOUT ONE COMPLAINT, AND THE WAY UP.
 *
 * Its number in the office and year, how it arrived, who complained when that is not the
 * customer, and which of the three levels it has reached (CBJ Instructions 9/2026 art. 15/س:
 * the office, then the insurer, then the Central Bank) with every move up: its day, its paper
 * or the paper's reference, and who recorded it.
 *
 * ⚠️ `register` IS OPTIONAL ON THE WIRE. A fixture that answers with an older body must not
 * take the panel down, so every read here is through `?.` with a stated fallback.
 *
 * ⛔ THE MOVE-UP FORM IS OFFERED ONLY TO A HOLDER OF `complaint.escalate` — a control a reader
 * cannot use does not exist on their screen — and only while a level above is left.
 */

export function ComplaintRegisterFacts({
  complaint,
  canMoveUp,
  onMoved,
  onError,
}: {
  complaint: Complaint;
  canMoveUp: boolean;
  onMoved: () => Promise<void> | void;
  /** The panel's own `error=` slot: a refusal drawn under the scrim is unreadable. */
  onError: (sentence: string | null) => void;
}) {
  const { t, language } = useLanguage();
  const register = complaint.register;
  const moves: ComplaintLevelMove[] = register?.levelMoves ?? [];
  const above: ComplaintLevel[] = register?.levelsAbove ?? [];
  const level: ComplaintLevel = register?.levelReached ?? 'OFFICE';

  const [toLevel, setToLevel] = useState<ComplaintLevel | ''>('');
  const [movedOn, setMovedOn] = useState('');
  const [paperReference, setPaperReference] = useState('');
  const [note, setNote] = useState('');
  const [paper, setPaper] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);

  async function submit() {
    if (toLevel === '') return;
    setBusy(true);
    onError(null);
    try {
      await moveComplaintLevel(
        complaint.id,
        {
          toLevel,
          movedOn,
          paperReference: paperReference.trim(),
          note: note.trim(),
        },
        paper,
      );
      setToLevel('');
      setMovedOn('');
      setPaperReference('');
      setNote('');
      setPaper(null);
      await onMoved();
    } catch (err) {
      /* What was typed stays in the boxes: only a success clears them. */
      onError(actionErrorText(err, t, 'm12LevelMoveError'));
    } finally {
      setBusy(false);
    }
  }

  async function openPaper(move: ComplaintLevelMove) {
    setOpeningId(move.id);
    onError(null);
    try {
      saveBlob(
        await downloadLevelMovePaper(complaint.id, move.id),
        // `movedOn` is a day as the api sends it (year-month-day), not a moment to be cut.
        `ورقة-رفع-الشكوى-${move.movedOn}`,
      );
    } catch (err) {
      onError(actionErrorText(err, t, 'm12PaperOpenError'));
    } finally {
      setOpeningId(null);
    }
  }

  return (
    <section style={registerCardStyle} data-complaint-register={complaint.id}>
      <h3 style={cfHeadingStyle}>
        {t('m12SerialCol')}{' '}
        {register?.serial ? (
          <Ltr data-complaint-serial={complaint.id}>{register.serial}</Ltr>
        ) : null}
      </h3>
      <p style={cfLineStyle} data-complaint-channel={complaint.id}>
        {register?.channel
          ? t('m12ChannelLine', {
              القناة: t(COMPLAINT_CHANNEL_KEY[register.channel]),
            })
          : t('m12ChannelNotRecorded')}
      </p>
      {register && !register.complainantIsCustomer ? (
        <div data-complaint-complainant={complaint.id}>
          <p style={cfLineStyle}>
            {t('m12ComplainantLine', {
              الاسم: register.complainantName ?? '',
            })}
          </p>
          {register.complainantRelation ? (
            <p style={cfQuietStyle}>
              {t('m12ComplainantRelationLine', {
                الصلة: register.complainantRelation,
              })}
            </p>
          ) : null}
          {register.complainantContact ? (
            <p style={cfQuietStyle}>
              <Ltr>{register.complainantContact}</Ltr>
            </p>
          ) : null}
        </div>
      ) : (
        <p style={cfQuietStyle}>{t('m12ComplainantIsCustomer')}</p>
      )}

      <h3 style={cfHeadingStyle}>{t('m12LevelHeading')}</h3>
      <p style={cfQuietStyle}>{t('m12LevelIntro')}</p>
      <p style={cfLineStyle} data-complaint-level={level}>
        {t('m12LevelNow', { المستوى: t(COMPLAINT_LEVEL_KEY[level]) })}
      </p>
      {moves.length === 0 ? (
        <p style={cfQuietStyle}>{t('m12LevelMovesNone')}</p>
      ) : (
        <ul style={cfListStyle} data-complaint-level-moves={complaint.id}>
          {moves.map((move) => (
            <li key={move.id} data-level-move={move.toLevel}>
              <p style={cfLineStyle}>
                {t('m12LevelMoveLine', {
                  من: t(COMPLAINT_LEVEL_KEY[move.fromLevel]),
                  إلى: t(COMPLAINT_LEVEL_KEY[move.toLevel]),
                  التاريخ: formatDate(move.movedOn, language),
                })}
              </p>
              {move.paperReference ? (
                <p style={cfQuietStyle}>
                  {t('m12LevelMoveReference', {
                    المرجع: ltrIsolate(move.paperReference),
                  })}
                </p>
              ) : null}
              {move.note ? (
                <p style={cfQuietStyle}>
                  <bdi>{move.note}</bdi>
                </p>
              ) : null}
              {move.recordedByName ? (
                <p style={cfQuietStyle}>
                  {t('m12LevelMoveBy', { الاسم: move.recordedByName })}
                </p>
              ) : null}
              {move.hasPaper ? (
                <Button
                  variant="secondary"
                  size="sm"
                  loading={openingId === move.id}
                  onClick={() => void openPaper(move)}
                  data-testid={`complaint-level-paper-${move.id}`}
                >
                  {t('m12LevelMoveOpenPaper')}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {above.length === 0 && level === 'CENTRAL_BANK' ? (
        <p style={cfQuietStyle}>{t('m12LevelAtTop')}</p>
      ) : null}

      {canMoveUp && above.length > 0 ? (
        <Form
          labels={{
            toLevel: t('m12LevelMoveTo'),
            movedOn: t('m12LevelMoveOn'),
          }}
          onValidSubmit={() => void submit()}
          style={cfFormStyle}
          data-testid={`complaint-level-form-${complaint.id}`}
        >
          <Field name="toLevel" label={t('m12LevelMoveTo')} required>
            {(props) => (
              <Select
                {...props}
                name="toLevel"
                required
                value={toLevel}
                onChange={(e) =>
                  setToLevel(e.target.value as ComplaintLevel | '')
                }
                data-testid="complaint-level-to"
              >
                <option value="">{t('m12ChannelChoose')}</option>
                {above.map((next) => (
                  <option key={next} value={next}>
                    {t(COMPLAINT_LEVEL_KEY[next])}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <DateField
            label={t('m12LevelMoveOn')}
            name="movedOn"
            value={movedOn}
            onChange={setMovedOn}
            notFuture
            required
            testId="complaint-level-on"
          />
          <PaperField
            label={t('m12LevelMovePaper')}
            hint={t('m12LevelMovePaperHint')}
            name="levelPaper"
            file={paper}
            onChoose={setPaper}
            testId="complaint-level-paper"
          />
          <Field name="paperReference" label={t('m12LevelMoveRefLabel')}>
            {(props) => (
              <TextInput
                {...props}
                name="paperReference"
                dir="auto"
                maxLength={200}
                value={paperReference}
                onChange={(e) => setPaperReference(e.target.value)}
                data-testid="complaint-level-reference"
              />
            )}
          </Field>
          <Field name="levelNote" label={t('m12LevelMoveNote')}>
            {(props) => (
              <TextArea
                {...props}
                name="levelNote"
                dir="auto"
                rows={2}
                maxLength={2000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            )}
          </Field>
          <div data-act-submit>
            <Button
              type="submit"
              variant="primary"
              loading={busy}
              data-testid="complaint-level-submit"
            >
              {t('m12LevelMoveSubmit')}
            </Button>
          </div>
        </Form>
      ) : null}
    </section>
  );
}/** The card stands apart from the acknowledgement button under it. */
const registerCardStyle = {
  ...cfCardStyle,
  marginBlockEnd: 'var(--space-3)',
};


