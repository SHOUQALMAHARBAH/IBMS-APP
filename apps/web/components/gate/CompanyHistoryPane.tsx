'use client';

import { useState } from 'react';
import { formatDateTime } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  companyAddNote,
  type CompanyGateDetail,
  type GateEvent,
} from '../../lib/gate/gate-api';
import { Button, Field, Form, Note, TextArea, TimelineLog } from '../ui';
import {
  cgCardStyle,
  cgHeadingStyle,
  cgPanelFormStyle,
  cgQuietStyle,
  cgStackStyle,
  cgTightStackStyle,
  cgVerbatimStyle,
} from './company-gate.styles';
import { EVENT_REASON } from './company-words';
import { useGateAct } from './use-gate-act';

/**
 * MODULE 19 ITEM 11 — «Each move records who and when; a decline needs its reason.»
 *
 * Every move of the request, newest first, with the state's word as the api sent it, who made it
 * and when, its reason where it has one — and, on the two moves that carry one, the LETTER the
 * office sent, printed byte for byte (owner decision 212: the acceptance text to the chosen
 * company and the apology text to the others; «not selected» names no winner and no price, and
 * nothing here adds one).
 *
 * ⚠️ WHO, ON THE OFFICE'S MOVES, IS «المكتب»: the company is not told which employee of the
 * office acted, exactly as the office is not told who at the company did.
 *
 * ⛔ THE INTERNAL NOTES ARE THE COMPANY'S ALONE. They live in a table whose policy admits this
 * organization and no other, the office's view of the request does not carry them, and the pane
 * says so in a sentence rather than leaving the writer to wonder.
 */
export function CompanyHistoryPane({
  detail,
  canHandle,
  onChanged,
}: {
  detail: CompanyGateDetail;
  canHandle: boolean;
  onChanged: (next: CompanyGateDetail) => void;
}) {
  const { t, language } = useLanguage();
  const act = useGateAct(onChanged);
  const [body, setBody] = useState('');

  const events = [...(detail?.events ?? [])].sort((a, b) =>
    b.occurredAt.localeCompare(a.occurredAt),
  );
  const notes = detail?.notes ?? [];
  const who = (event: GateEvent): string =>
    event.actorSide === 'SYSTEM'
      ? t('m19CoHiSideSystem')
      : event.actorSide === 'OFFICE'
        ? t('m19CoHiSideOffice')
        : (event?.actorName ?? t('m19CoHiSideCompany'));

  async function add() {
    const ok = await act.run('m19CoHiNoteError', () =>
      companyAddNote(detail.id, body.trim()),
    );
    if (ok) setBody('');
  }

  return (
    <section style={cgStackStyle} data-testid="company-gate-history">
      <h2 style={cgHeadingStyle}>{t('m19CoHiEvents')}</h2>
      <TimelineLog
        data-testid="company-gate-events"
        entries={events.map((event) => ({
          when: formatDateTime(event.occurredAt, language),
          who: <bdi>{who(event)}</bdi>,
          what: (
            <div style={cgTightStackStyle} data-gate-event={event.toState}>
              <strong>{event?.toStateLabelAr ?? event.toState}</strong>
              {(event?.reason ?? null) !== null ? (
                <span>
                  <bdi>
                    {EVENT_REASON[event.reason ?? '']
                      ? t(EVENT_REASON[event.reason ?? ''])
                      : t('m19CoHiReason', { السبب: event.reason ?? '' })}
                  </bdi>
                </span>
              ) : null}
              {(event?.message ?? null) !== null ? (
                <p style={cgVerbatimStyle} data-gate-letter="">
                  <bdi>{event.message}</bdi>
                </p>
              ) : null}
            </div>
          ),
        }))}
      />

      <h2 style={cgHeadingStyle}>{t('m19CoHiNotes')}</h2>
      <p style={cgQuietStyle}>{t('m19CoHiNotesHint')}</p>
      {notes.length === 0 ? (
        <p style={cgQuietStyle} data-testid="company-gate-no-notes">
          {t('m19CoHiNoNotes')}
        </p>
      ) : (
        notes.map((note) => (
          <article key={note.id} style={cgCardStyle} data-gate-note={note.id}>
            <p style={cgVerbatimStyle}>
              <bdi>{note.body}</bdi>
            </p>
            <p style={cgQuietStyle}>
              <bdi>
                {t('m19CoPrApprovedLine', {
                  الاسم: note?.authorName ?? t('commonEmptyField'),
                  الوقت: formatDateTime(note.createdAt, language),
                })}
              </bdi>
            </p>
          </article>
        ))
      )}
      {canHandle ? (
        <Form
          labels={{ noteBody: t('m19CoHiNoteField') }}
          onValidSubmit={() => void add()}
          style={cgPanelFormStyle}
          data-testid="company-gate-note-form"
        >
          <Field label={t('m19CoHiNoteField')} name="noteBody" required>
            {(fp) => (
              <TextArea
                {...fp}
                name="noteBody"
                rows={3}
                required
                maxLength={2000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            )}
          </Field>
          {act.error ? (
            <Note tone="warning" role="alert">
              {act.error}
            </Note>
          ) : null}
          <div>
            <Button type="submit" variant="secondary" disabled={act.busy}>
              {t('m19CoHiNoteAdd')}
            </Button>
          </div>
        </Form>
      ) : null}
    </section>
  );
}
