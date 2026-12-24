'use client';

import { nullableLegalDisplayName } from '../../lib/i18n/names';
import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../lib/auth/api-client';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { saveBlob } from '../../lib/download-blob';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate, formatDateTime } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  downloadCoverNote,
  downloadQuotationLetter,
  getPlacementChoice,
  issueQuotationLetter,
  listCoverNotes,
  listInsuranceApplications,
  listQuotationLetters,
  recordCoverNote,
  recordInsuranceApplication,
  type CoverNote,
  type CoverNoteStanding,
  type InsuranceApplication,
  type PlacementChoice,
  type QuotationLetter,
} from '../../lib/rfq/module-6-api';
import { Badge, Button, Field, SidePanel, TextInput } from '../ui';
import { DateField } from '../ui/DateField';
import { ApplicationStanding } from './ApplicationStanding';
import {
  m6CardStyle,
  m6HeadingStyle,
  m6LetterStyle,
  m6QuietStyle,
  m6RowStyle,
  m6StackStyle,
} from './module6.styles';

export const COVER_NOTE_STANDING_KEY: Record<CoverNoteStanding, TranslationKey> =
  {
    IN_FORCE: 'm6CnStandingInForce',
    ENDING_SOON: 'm6CnStandingEndingSoon',
    ENDED: 'm6CnStandingEnded',
    NOT_STARTED: 'm6CnStandingNotStarted',
  };

/**
 * 🔴 MODULE 6, PART 3 — what follows the customer's choice, on the opportunity's own file.
 *
 * Nothing here is offered before the customer accepts a quotation (owner decision 212: the
 * letters go out «بعد موافقة العميل على العرض، لا عند اختيار الموظف») — and the api refuses each
 * act by the same fact, so the absent buttons are a courtesy and not the control.
 */
export function PlacementFollowUpSection({
  opportunityId,
}: {
  opportunityId: string;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const canReadApp =
    hasPermission(user, 'insurance-application.read') ||
    hasPermission(user, 'insurance-application.manage');
  const canManageApp = hasPermission(user, 'insurance-application.manage');
  const canReadCover =
    hasPermission(user, 'cover-note.read') ||
    hasPermission(user, 'cover-note.manage');
  const canManageCover = hasPermission(user, 'cover-note.manage');

  const [choice, setChoice] = useState<PlacementChoice | null>(null);
  const [applications, setApplications] = useState<InsuranceApplication[]>([]);
  const [letters, setLetters] = useState<QuotationLetter[]>([]);
  const [coverNotes, setCoverNotes] = useState<CoverNote[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [appOpen, setAppOpen] = useState(false);
  const [receivedOn, setReceivedOn] = useState('');
  const [reference, setReference] = useState('');

  const [cnOpen, setCnOpen] = useState(false);
  const [cnNumber, setCnNumber] = useState('');
  const [cnStarts, setCnStarts] = useState('');
  const [cnEnds, setCnEnds] = useState('');
  const [cnFile, setCnFile] = useState<File | null>(null);

  const load = useCallback(async () => {
    try {
      if (canReadApp) {
        const [nextChoice, nextApps, nextLetters] = await Promise.all([
          getPlacementChoice(opportunityId),
          listInsuranceApplications(opportunityId),
          listQuotationLetters(opportunityId),
        ]);
        setChoice(nextChoice);
        setApplications(nextApps);
        setLetters(nextLetters);
      }
      if (canReadCover) setCoverNotes(await listCoverNotes(opportunityId));
      setLoadError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) return;
      setLoadError(actionErrorText(err, t, 'm6FollowUpLoadError'));
    }
  }, [opportunityId, canReadApp, canReadCover, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (!canReadApp && !canReadCover) return null;
  if (loadError) return <p role="alert">{loadError}</p>;

  const quotations = choice?.quotations ?? [];
  const accepted = quotations.find((q) => q.isTheAcceptedOne) ?? null;
  const nameOf = (q: {
    insurerName: string | null;
    insurerNameAr: string | null;
  }): string =>
    nullableLegalDisplayName(
      { legalName: q.insurerName, legalNameAr: q.insurerNameAr },
      language,
    );

  async function run(fallback: TranslationKey, fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await load();
      return true;
    } catch (err) {
      setError(actionErrorText(err, t, fallback));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveApplication() {
    if (accepted === null) return;
    const ok = await run('m6AppSaveError', () =>
      recordInsuranceApplication({
        quotationId: accepted.quotationId,
        receivedByInsurerOn: receivedOn,
        applicationReference: reference.trim() || undefined,
      }),
    );
    if (ok) {
      setAppOpen(false);
      setReceivedOn('');
      setReference('');
    }
  }

  async function saveCoverNote() {
    if (accepted === null || cnFile === null) return;
    const ok = await run('m6CnError', () =>
      recordCoverNote(
        {
          quotationId: accepted.quotationId,
          // The box holds LOCAL wall-clock time; the api stores an instant.
          startsAt: new Date(cnStarts).toISOString(),
          endsAt: new Date(cnEnds).toISOString(),
          coverNoteNumber: cnNumber.trim() || undefined,
        },
        cnFile,
      ),
    );
    if (ok) {
      setCnOpen(false);
      setCnNumber('');
      setCnStarts('');
      setCnEnds('');
      setCnFile(null);
    }
  }

  async function downloadLetter(letter: QuotationLetter, company: string) {
    await run('m6LetError', async () => {
      saveBlob(
        await downloadQuotationLetter(letter.id),
        `${t(letter.kind === 'ACCEPTANCE' ? 'm6LetAcceptance' : 'm6LetApology')} - ${company}.docx`,
      );
    });
  }

  async function downloadNote(note: CoverNote) {
    await run('m6CnError', async () => {
      saveBlob(await downloadCoverNote(note.id), note.fileName ?? 'cover-note');
    });
  }

  return (
    <section style={m6StackStyle} data-testid="placement-follow-up">
      <h3 style={m6HeadingStyle}>{t('m6FollowUpHeading')}</h3>
      {error ? <p role="alert">{error}</p> : null}

      {canReadApp && accepted === null ? (
        <p style={m6QuietStyle} data-testid="follow-up-not-accepted">
          {t('m6FollowUpNotAccepted')}
        </p>
      ) : null}

      {canReadApp && accepted !== null ? (
        <div style={m6CardStyle} data-testid="follow-up-application">
          <strong>{t('m6AppHeading', { الشركة: nameOf(accepted) })}</strong>
          {applications.length === 0 && canManageApp ? (
            <div>
              <Button
                variant="primary"
                onClick={() => setAppOpen(true)}
                data-testid="application-record-open"
              >
                {t('m6AppRecord')}
              </Button>
            </div>
          ) : null}
          {applications.map((application) => (
            <ApplicationStanding
              key={application.id}
              application={application}
              canManage={canManageApp}
              onChanged={() => void load()}
            />
          ))}
        </div>
      ) : null}

      {canReadApp && accepted !== null ? (
        <div style={m6CardStyle} data-testid="follow-up-letters">
          <strong>{t('m6LetHeading')}</strong>
          {quotations.map((q) => {
            const kind = q.isTheAcceptedOne ? 'ACCEPTANCE' : 'APOLOGY';
            const letter =
              letters.find(
                (l) => l.quotationId === q.quotationId && l.kind === kind,
              ) ?? null;
            return (
              <div
                key={q.quotationId}
                style={m6StackStyle}
                data-testid={`letter-${kind}-${q.insurerId}`}
              >
                <div style={m6RowStyle}>
                  <span>
                    {nameOf(q)}
                    {' · '}
                    {t(kind === 'ACCEPTANCE' ? 'm6LetAcceptance' : 'm6LetApology')}
                  </span>
                  {letter === null && canManageApp ? (
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() =>
                        void run('m6LetError', () =>
                          issueQuotationLetter({
                            quotationId: q.quotationId,
                            kind,
                          }),
                        )
                      }
                      data-testid={`letter-issue-${q.insurerId}`}
                    >
                      {t(
                        kind === 'ACCEPTANCE'
                          ? 'm6LetIssueAcceptance'
                          : 'm6LetIssueApology',
                      )}
                    </Button>
                  ) : null}
                  {letter !== null ? (
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void downloadLetter(letter, nameOf(q))}
                      data-testid={`letter-download-${q.insurerId}`}
                    >
                      {t('m6LetDownload')}
                    </Button>
                  ) : null}
                </div>
                {letter !== null ? (
                  <>
                    <p style={m6LetterStyle} data-testid={`letter-body-${q.insurerId}`}>
                      {letter.bodyText}
                    </p>
                    <p style={m6QuietStyle}>
                      {t('m6LetIssuedOn', {
                        التاريخ: formatDate(letter.issuedAt, language),
                      })}
                    </p>
                  </>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {canReadCover ? (
        <div style={m6CardStyle} data-testid="follow-up-cover-notes">
          <strong>{t('m6CnHeading')}</strong>
          {coverNotes.length === 0 ? (
            <p style={m6QuietStyle}>{t('m6CnEmpty')}</p>
          ) : null}
          {coverNotes.map((note) => (
            <div
              key={note.id}
              style={m6RowStyle}
              data-testid={`cover-note-${note.id}`}
              data-cover-note-standing={note.standing}
            >
              <Badge
                tone={
                  note.standing === 'ENDED'
                    ? 'neutral'
                    : note.standing === 'ENDING_SOON'
                      ? 'warning'
                      : 'success'
                }
              >
                {t(COVER_NOTE_STANDING_KEY[note.standing])}
              </Badge>
              <span>
                {note.coverNoteNumber ? <bdi>{note.coverNoteNumber}</bdi> : null}{' '}
                {t('m6CnLine', {
                  من: formatDateTime(note.startsAt, language),
                  إلى: formatDateTime(note.endsAt, language),
                })}
              </span>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => void downloadNote(note)}
                data-testid={`cover-note-download-${note.id}`}
              >
                {t('m6CnDownload')}
              </Button>
            </div>
          ))}
          {canManageCover && accepted !== null ? (
            <div>
              <Button
                variant="secondary"
                onClick={() => setCnOpen(true)}
                data-testid="cover-note-record-open"
              >
                {t('m6CnRecord')}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      <SidePanel
        open={appOpen}
        heading={t('m6AppRecord')}
        closeLabel={t('commonClose')}
        onClose={() => setAppOpen(false)}
        testId="application-record-panel"
        footer={
          <Button
            variant="primary"
            loading={busy}
            disabled={receivedOn === ''}
            onClick={() => void saveApplication()}
            data-testid="application-record-save"
          >
            {t('m6AppRecord')}
          </Button>
        }
      >
        <div style={m6StackStyle}>
          {error ? <p role="alert">{error}</p> : null}
          <DateField
            label={t('m6AppReceivedOn')}
            value={receivedOn}
            onChange={setReceivedOn}
            notFuture
            required
            testId="application-received-on"
          />
          <Field label={t('m6AppReference')}>
            {(props) => (
              <TextInput
                {...props}
                value={reference}
                maxLength={120}
                onChange={(e) => setReference(e.target.value)}
                data-testid="application-reference"
              />
            )}
          </Field>
        </div>
      </SidePanel>

      <SidePanel
        open={cnOpen}
        heading={t('m6CnRecord')}
        closeLabel={t('commonClose')}
        onClose={() => setCnOpen(false)}
        testId="cover-note-panel"
        footer={
          <Button
            variant="primary"
            loading={busy}
            disabled={cnStarts === '' || cnEnds === '' || cnFile === null}
            onClick={() => void saveCoverNote()}
            data-testid="cover-note-save"
          >
            {t('m6CnRecord')}
          </Button>
        }
      >
        <div style={m6StackStyle}>
          {error ? <p role="alert">{error}</p> : null}
          <Field label={t('m6CnNumber')}>
            {(props) => (
              <TextInput
                {...props}
                value={cnNumber}
                maxLength={120}
                onChange={(e) => setCnNumber(e.target.value)}
                data-testid="cover-note-number"
              />
            )}
          </Field>
          <Field label={t('m6CnStarts')}>
            {(props) => (
              <TextInput
                {...props}
                type="datetime-local"
                value={cnStarts}
                onChange={(e) => setCnStarts(e.target.value)}
                data-testid="cover-note-starts"
              />
            )}
          </Field>
          <Field label={t('m6CnEnds')}>
            {(props) => (
              <TextInput
                {...props}
                type="datetime-local"
                value={cnEnds}
                onChange={(e) => setCnEnds(e.target.value)}
                data-testid="cover-note-ends"
              />
            )}
          </Field>
          <Field label={t('m6CnFile')}>
            {(props) => (
              <TextInput
                {...props}
                type="file"
                accept="application/pdf,image/png,image/jpeg"
                onChange={(e) => setCnFile(e.target.files?.[0] ?? null)}
                data-testid="cover-note-file"
              />
            )}
          </Field>
        </div>
      </SidePanel>
    </section>
  );
}
