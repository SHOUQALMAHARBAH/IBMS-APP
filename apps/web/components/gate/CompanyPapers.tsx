'use client';

import { useState } from 'react';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  companySaveDocument,
  type GateDocument,
} from '../../lib/gate/gate-policy-company-api';
import { Badge, Button, Note } from '../ui';
import {
  cgQuietStyle,
  cgRowStyle,
  cgTightStackStyle,
} from './company-gate.styles';
import { paperWord } from './company-words';

/**
 * Papers that crossed the portal. A medical one is LISTED for whoever reads the request and has a
 * button only for a holder of its own code; the api refuses the rest whatever the screen shows.
 */
export function CompanyPapers({
  documents,
  canOpen,
  canOpenMedical,
}: {
  documents: readonly GateDocument[];
  canOpen: boolean;
  canOpenMedical: boolean;
}) {
  const { t } = useLanguage();
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (documents.length === 0) return null;

  async function open(doc: GateDocument) {
    setOpening(doc.id);
    setError(null);
    try {
      await companySaveDocument(doc);
    } catch (err) {
      setError(actionErrorText(err, t, 'm19CiPaperError'));
    } finally {
      setOpening(null);
    }
  }

  return (
    <div style={cgTightStackStyle} data-company-papers="">
      {documents.map((doc) => (
        <div
          key={doc.id}
          style={cgRowStyle}
          data-company-paper={doc.id}
          data-paper-medical={doc.isMedical ? 'true' : 'false'}
        >
          <span>
            <bdi>{paperWord(doc, t)}</bdi>
          </span>
          {doc.isMedical ? (
            <Badge tone="warning">{t('m19CiMedical')}</Badge>
          ) : null}
          {doc.isMedical && !canOpenMedical ? (
            <span style={cgQuietStyle}>{t('m19CiMedicalClosed')}</span>
          ) : (
            <>
              <span style={cgQuietStyle}>
                <bdi>{doc.fileName}</bdi>
              </span>
              {canOpen ? (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={opening !== null}
                  onClick={() => void open(doc)}
                  aria-label={t('m19CiPaperOpenNamed', {
                    الورقة: paperWord(doc, t),
                  })}
                  data-testid={`company-paper-open-${doc.id}`}
                >
                  {t(opening === doc.id ? 'commonLoading' : 'm19CiPaperOpen')}
                </Button>
              ) : null}
            </>
          )}
        </div>
      ))}
      {error ? (
        <Note tone="warning" role="alert">
          {error}
        </Note>
      ) : null}
    </div>
  );
}
