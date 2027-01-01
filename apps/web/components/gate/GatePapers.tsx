'use client';

import { useState } from 'react';
import type { GateDocument } from '../../lib/gate/gate-policy-company-api';
import { officeSaveDocument } from '../../lib/gate/gate-policy-office-api';
import { hasAnyPermission, hasPermission } from '../../lib/auth/permissions';
import { useAuth } from '../../lib/auth/auth-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import { Badge, Button } from '../ui';
import {
  m6LetterStyle,
  m6QuietStyle,
  m6RowStyle,
  m6StackStyle,
} from '../module6/module6.styles';

/**
 * The papers that crossed the portal, as the OFFICE reads them. A medical one is listed for everyone who
 * reads the request and has a button only for whoever holds the office's code for medical papers.
 */
export function GatePapers({
  documents,
  save,
}: {
  documents: readonly GateDocument[];
  /** Another way to the file, for a reader whose screen already says he may open it. */
  save?: (doc: GateDocument) => Promise<void>;
}) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (documents.length === 0) return null;

  const mayOpenOwn = hasAnyPermission(user, [
    'rfq.read',
    'rfq.insurer.update',
    'policy.issue',
  ]);
  const mayOpen = save !== undefined || mayOpenOwn;
  const mayOpenMedical = hasPermission(user, 'claim.medical-document.read');
  const nameOf = (doc: GateDocument) =>
    doc.purpose === 'POLICY_FILE'
      ? t('m19OiPaperPolicy')
      : doc.purpose === 'CHANGE_FILE'
        ? t(
            doc.uploadedBySide === 'OFFICE'
              ? 'm19OiPaperNotice'
              : 'm19OiPaperEndorsement',
          )
        : doc.purpose === 'COMPANY_NOTICE'
          ? t('m17CnPaper')
          : doc.label;

  async function open(doc: GateDocument) {
    setOpening(doc.id);
    setError(null);
    try {
      await (save ?? officeSaveDocument)(doc);
    } catch (err) {
      setError(actionErrorText(err, t, 'm19OiPaperError'));
    } finally {
      setOpening(null);
    }
  }

  return (
    <div style={m6StackStyle} data-gate-papers="">
      {documents.map((doc) => (
        <div key={doc.id} style={m6RowStyle} data-gate-paper={doc.id}>
          <bdi>{nameOf(doc)}</bdi>
          {doc.isMedical ? (
            <Badge tone="warning">{t('m19OiMedical')}</Badge>
          ) : null}
          {doc.isMedical && !mayOpenMedical ? (
            <span style={m6QuietStyle}>{t('m19OiMedicalClosed')}</span>
          ) : mayOpen ? (
            <Button
              size="sm"
              disabled={opening !== null}
              onClick={() => void open(doc)}
              aria-label={t('m19OiPaperOpenNamed', { الورقة: nameOf(doc) })}
              data-testid={`gate-paper-open-${doc.id}`}
            >
              {t(opening === doc.id ? 'commonLoading' : 'm19OiPaperOpen')}
            </Button>
          ) : null}
        </div>
      ))}
      {error ? (
        <p role="alert" style={m6LetterStyle}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
