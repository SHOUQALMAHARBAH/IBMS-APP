'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { ApiError } from '../../../lib/auth/api-client';
import { useLanguage } from '../../../lib/i18n/language-context';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { formatDate } from '../../../lib/i18n/format';
import {
  permissionRefusal,
  permissionRefusalAnyOf,
} from '../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../lib/i18n/translations';
import {
  downloadRegulatorLetter,
  getRegulatorLetters,
  recordRegulatorLetter,
  type LetterDirection,
  type RegulatorLetter,
} from '../../../lib/regulatory-returns/regulatory-returns-api';
import {
  Badge,
  Button,
  DateField,
  EmptyState,
  ErrorState,
  Field,
  Form,
  Ltr,
  Note,
  Select,
  SidePanel,
  SkeletonList,
  TextArea,
  TextInput,
} from '../../../components/ui';
import { SettingsPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import {
  cfCardStyle,
  cfFormStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
} from '../../../components/claim/claim-follow.styles';
import { brPanelStackStyle } from '../../../components/broker-relations/broker-relations.styles';
import {
  PaperField,
  withoutPlusSign,
} from '../../../components/broker-relations/shared';
import { StoredFileButton } from '../../../components/module12/Module12bShared';
import {
  m12bHeadStyle,
  m12bNameStyle,
} from '../../../components/module12/module12b.styles';

/*
 * MODULE 12 part 3 item 13 — letters with the Central Bank: what arrived from it and what was
 * sent to it.
 *
 * 🔴 TWO CODES, AND THEY ARE NOT ONE POWER. `regulator-correspondence.record` FILES a letter and
 * `regulator-correspondence.read` READS the register. Whoever only files is told that the letter
 * was filed and nothing else — and no request for the register is made on his behalf, because
 * it would be refused and the refusal itself is a row somebody reads.
 */

const RECORD_CODE = 'regulator-correspondence.record';
const READ_CODE = 'regulator-correspondence.read';
const DIRECTIONS: readonly LetterDirection[] = ['RECEIVED', 'SENT'];

const DIRECTION_LABEL: Record<LetterDirection, TranslationKey> = {
  RECEIVED: 'm12bRcDirectionReceived',
  SENT: 'm12bRcDirectionSent',
};
const DIRECTION_BADGE: Record<LetterDirection, TranslationKey> = {
  RECEIVED: 'm12bRcBadgeReceived',
  SENT: 'm12bRcBadgeSent',
};

interface Draft {
  direction: LetterDirection;
  letterDate: string;
  referenceNumber: string;
  subject: string;
  summary: string;
}
const EMPTY_DRAFT: Draft = {
  direction: 'RECEIVED',
  letterDate: '',
  referenceNumber: '',
  subject: '',
  summary: '',
};

export default function RegulatorCorrespondencePage() {
  const { user } = useAuth();
  const { t, language } = useLanguage();

  const canRecord = hasPermission(user, RECORD_CODE);
  const canRead = hasPermission(user, READ_CODE);

  const [letters, setLetters] = useState<RegulatorLetter[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [file, setFile] = useState<File | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    // The register is asked for only by somebody who may read it.
    if (!canRead) return;
    try {
      setLetters(await getRegulatorLetters());
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(
              t,
              'm12bRcReadAct',
              'regulator-correspondence.read',
            )
          : actionErrorText(err, t, 'm12bLoadError'),
      );
    }
  }, [canRead, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (!user) return null;

  if (!canRead && !canRecord) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusalAnyOf(t, 'm12bRcRefusalAct', [
            'regulator-correspondence.record',
            'regulator-correspondence.read',
          ])}
        />
      </main>
    );
  }

  const set = (part: Partial<Draft>) => setDraft((d) => ({ ...d, ...part }));
  const day = (iso: string) => formatDate(iso, language);

  function openPanel() {
    setPanelError(null);
    setMessage(null);
    setDraft(EMPTY_DRAFT);
    setFile(null);
    setPanelOpen(true);
  }

  async function save() {
    setBusy(true);
    setPanelError(null);
    try {
      await recordRegulatorLetter(
        {
          direction: draft.direction,
          letterDate: draft.letterDate,
          referenceNumber: draft.referenceNumber.trim() || undefined,
          subject: draft.subject.trim(),
          summary: draft.summary.trim() || undefined,
        },
        file,
      );
      setPanelOpen(false);
      setMessage(t('m12bRcFiled'));
      await load();
    } catch (err) {
      setPanelError(actionErrorText(err, t, 'm12bActionError'));
    } finally {
      setBusy(false);
    }
  }

  function letterCard(letter: RegulatorLetter) {
    return (
      <li key={letter.id} style={cfCardStyle} data-letter={letter.id}>
        <div style={m12bHeadStyle}>
          <h3 style={m12bNameStyle}>
            <bdi>{letter.subject}</bdi>
          </h3>
          <Badge
            tone={letter.direction === 'RECEIVED' ? 'info' : 'brand'}
            data-letter-direction={letter.direction}
          >
            {t(DIRECTION_BADGE[letter.direction])}
          </Badge>
        </div>
        <p style={cfLineStyle} data-letter-date="">
          {t('m12bRcDateLine', { التاريخ: day(letter.letterDate) })}
        </p>
        <p style={cfLineStyle} data-letter-reference="">
          {letter.referenceNumber === null ? (
            t('m12bRcNoReference')
          ) : (
            <>
              {t('m12bRcReferenceLine')} <Ltr>{letter.referenceNumber}</Ltr>
            </>
          )}
        </p>
        {letter.summary ? (
          <p style={cfQuietStyle} dir="auto" data-letter-summary="">
            {letter.summary}
          </p>
        ) : null}
        <p style={cfQuietStyle}>
          {t('m12bRcRecordedBy', {
            الاسم: letter.recordedByName ?? t('m12bUnknownPerson'),
            التاريخ: day(letter.recordedAt),
          })}
        </p>
        {letter.hasPaper ? (
          <div style={cfRowStyle}>
            <StoredFileButton
              label={t('m12bRcOpenPaper')}
              fileName={t('m12bRcPaperFile')}
              fetchFile={() => downloadRegulatorLetter(letter.id)}
              testId={`letter-paper-${letter.id}`}
            />
          </div>
        ) : null}
      </li>
    );
  }

  const registerBody = !canRead ? (
    <Note tone="neutral" data-testid="letters-register-refused">
      {permissionRefusal(t, 'm12bRcReadAct', 'regulator-correspondence.read')}
    </Note>
  ) : loadError ? (
    <ErrorState title={loadError} data-testid="letters-error" />
  ) : letters === null ? (
    <SkeletonList rows={4} label={t('commonLoading')} />
  ) : (
    <>
      <Note tone="neutral" data-testid="letters-audit-note">
        {t('m12bRcAuditNote')}
      </Note>
      {letters.length === 0 ? (
        <EmptyState
          title={t('m12bRcEmpty')}
          description={t(
            canRecord ? 'm12bRcEmptyNext' : 'm12bRcEmptyNextReader',
          )}
          data-testid="letters-empty"
        />
      ) : (
        <ul style={cfListStyle} data-testid="letters-list">
          {letters.map(letterCard)}
        </ul>
      )}
    </>
  );

  const panelBody = (
    <Form
      labels={{
        direction: t('m12bRcDirection'),
        letterDate: t('m12bRcLetterDate'),
        referenceNumber: t('m12bRcReference'),
        subject: t('m12bRcSubject'),
        summary: t('m12bRcSummary'),
        file: t('m12bRcPaper'),
      }}
      style={cfFormStyle}
      onValidSubmit={() => void save()}
    >
      <Field label={t('m12bRcDirection')} name="direction" required>
        {(props) => (
          <Select
            {...props}
            name="direction"
            required
            value={draft.direction}
            onChange={(e) =>
              set({ direction: e.target.value as LetterDirection })
            }
            data-testid="letter-field-direction"
          >
            {DIRECTIONS.map((direction) => (
              <option key={direction} value={direction}>
                {t(DIRECTION_LABEL[direction])}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <DateField
        label={t('m12bRcLetterDate')}
        name="letterDate"
        value={draft.letterDate}
        onChange={(next) => set({ letterDate: next })}
        notFuture
        required
        testId="letter-field-letterDate"
      />
      <Field label={t('m12bRcReference')} name="referenceNumber">
        {(props) => (
          <TextInput
            {...props}
            name="referenceNumber"
            dir="ltr"
            maxLength={100}
            value={draft.referenceNumber}
            onChange={(e) => set({ referenceNumber: e.target.value })}
            data-testid="letter-field-referenceNumber"
          />
        )}
      </Field>
      <Field label={t('m12bRcSubject')} name="subject" required>
        {(props) => (
          <TextInput
            {...props}
            name="subject"
            dir="auto"
            required
            minLength={3}
            maxLength={300}
            value={draft.subject}
            onChange={(e) => set({ subject: e.target.value })}
            data-testid="letter-field-subject"
          />
        )}
      </Field>
      <Field label={t('m12bRcSummary')} name="summary">
        {(props) => (
          <TextArea
            {...props}
            name="summary"
            dir="auto"
            rows={4}
            maxLength={4000}
            value={draft.summary}
            onChange={(e) => set({ summary: e.target.value })}
            data-testid="letter-field-summary"
          />
        )}
      </Field>
      <PaperField
        label={t('m12bRcPaper')}
        hint={t('m12bFileHint')}
        name="file"
        file={file}
        onChoose={setFile}
        testId="letter-field-file"
      />
      <div data-act-submit="">
        <Button
          type="submit"
          variant="primary"
          loading={busy}
          data-testid="letter-save"
        >
          {t('m12bRcSave')}
        </Button>
      </div>
    </Form>
  );

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('m12bRcHeading')}
        description={t('m12bRcIntro')}
        createAction={
          canRecord ? (
            <Button
              variant="primary"
              onClick={openPanel}
              data-testid="letter-new"
            >
              {t('m12bRcNew')}
            </Button>
          ) : undefined
        }
        tabs={[]}
        activeTab=""
        onSelectTab={() => undefined}
        tabStripLabel={t('m12bRcHeading')}
        data-testid="regulator-correspondence"
      >
        <div style={brPanelStackStyle} data-testid="letters-body">
          {message ? (
            <Note tone="info" role="status" data-testid="letters-message">
              {message}
            </Note>
          ) : null}
          {registerBody}
        </div>
      </SettingsPage>

      <SidePanel
        open={panelOpen}
        heading={withoutPlusSign(t('m12bRcNew'))}
        closeLabel={t('commonClose')}
        onClose={() => setPanelOpen(false)}
        testId="letter-panel"
        error={panelError}
      >
        {panelOpen ? panelBody : null}
      </SidePanel>
    </main>
  );
}
