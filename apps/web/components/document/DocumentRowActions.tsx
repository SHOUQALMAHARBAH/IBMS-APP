'use client';

/**
 * A DOCUMENT ROW'S ACTS — lifted out of `app/(app)/documents/page.tsx` when that screen moved onto
 * `ListPage` in message 70 §5.
 *
 * `Pipeline` takes a row's action as a VALUE, and this one is four controls behind three different
 * conditions: a download offered only where this system holds the bytes, a new-version control that
 * hides while its own form is open, and an unlock/delete pair gated on both the CALLER and the ROW.
 * That does not belong inside an object literal.
 *
 * ⛔ EVERY CONDITION IS CARRIED OVER UNCHANGED, with its reason. They were argued once on that
 * page and re-deriving them here would be a second set of rules free to disagree with the api.
 */

import { Button } from '../ui/Button';
import { ConfirmButton } from '../ui/ConfirmDialog';
import { useLanguage } from '../../lib/i18n/language-context';
import { isFileStored } from '../../lib/paper/paper-api';
import type { DocumentRecord } from '../../lib/supporting-operations/document-api';
import { docActionStackStyle } from './document.styles';

/**
 * 🔴 OWNER DECISION 142 — DOES THIS SYSTEM HOLD THE FILE ITSELF?
 *
 * ⛔ `storageRef`, NOT the category. That prefix is what the repository actually writes when it
 * stores bytes (`db:documentContent/<id>`), so the screen and the server cannot disagree; a
 * category test would claim a stored file for a certificate row whose bytes failed to write.
 *
 * ONE home, because two controls below ask it: the download offers the stored file, and the
 * deletion controls are withheld from it — ⛔ no route may delete a stored certificate
 * (criterion 5), so a control that proposes to is a control whose press can only fail.
 */
export const isStoredHere = isFileStored;

export function DocumentRowActions({
  doc,
  versioningId,
  canOverrideDeletion,
  onDownload,
  onStartVersion,
  onUnlock,
  onDelete,
}: {
  doc: DocumentRecord;
  versioningId: string | null;
  canOverrideDeletion: boolean;
  onDownload: (doc: DocumentRecord) => void;
  onStartVersion: (doc: DocumentRecord) => void;
  onUnlock: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const { t } = useLanguage();

  return (
    <span style={docActionStackStyle}>
      {/*
        🔴 OWNER DECISION 142 criterion 1 + OWNER DECISION 148 — «تنزيل الملف».

        The route shipped on 2026-11-16 built, enforced on `document.read` and e2e-proven to return
        the certificate byte-for-byte as issued — and with NO control, because the label did not
        exist: «تنزيل» ships on seven sibling buttons and «الملف» on this very screen, and decision
        125 forbids joining two shipped words into a third. It was declared unreached with the
        creditor named — one ratified word — and she ruled it the same day.
      */}
      {isStoredHere(doc) ? (
        <Button
          variant="secondary"
          size="sm"
          data-stored-download=""
          onClick={() => onDownload(doc)}
        >
          {t('docDownloadStoredButton')}
        </Button>
      ) : (
        <span data-paper-not-stored={doc.id}>{t('m7PaperNotStored')}</span>
      )}
      {/* ⚠️ IT HIDES WHILE ITS OWN FORM IS OPEN, which is the shipped behaviour and still right:
          the form is in the row panel now, so a second press would re-open the panel it is already
          in. */}
      {versioningId === doc.id ? null : (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onStartVersion(doc)}
        >
          {t('docNewVersionButton')}
        </Button>
      )}
      {/*
        🔴 TWO REASONS THIS PAIR MAY NOT RENDER, AND THEY ARE DIFFERENT REASONS.

        (a) THE CALLER. Both `POST /documents/:id/deletion-override` and `DELETE /documents/:id`
        carry `document.delete-override`, held by ADMIN and the DPO and by nobody else — measured in
        `permissions.ts`. The pair was once gated on NOTHING at all, so the owner's second walk saw
        «إلغاء القفل للحذف» offered to a Placement officer, whose press could only 403.
        `frontend-ux-directive.md`: a control a role cannot use does not exist on their screen.

        (b) THE ROW. A document whose file this system stores can never be unlocked (decision 142
        §٥ criterion 5), so the unlock is refused for every caller and the delete below it is
        unreachable — measured, because the service refuses before it writes and before it audits.

        ⛔ Neither test substitutes for the other: (a) hidden alone would still offer an
        administrator a button that cannot work, and (b) alone would go on offering the Placement
        officer a 403 on every other row.
      */}
      {canOverrideDeletion && !isStoredHere(doc) ? (
        doc.deletionLocked ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onUnlock(doc.id)}
          >
            {t('docUnlockButton')}
          </Button>
        ) : (
          /* OWNER MESSAGE 65 §2 — deleting a document was one press with nothing between, on a
             screen whose version chain can hold the only copy of a signed schedule. ⚠️ The UNLOCK
             beside it is deliberately NOT wrapped: unlocking is reversible (the lock goes back on)
             and the delete it enables is the act that asks. */
          <ConfirmButton
            variant="secondary"
            size="sm"
            onConfirm={() => onDelete(doc.id)}
            triggerLabel={t('commonDelete')}
            confirmLabel={t('commonDelete')}
            cancelLabel={t('commonCancel')}
            heading={t('commonConfirmHeading')}
            body={doc.fileName}
            irreversibleNote={t('commonIrreversible')}
            testId="document-delete"
          />
        )
      ) : null}
    </span>
  );
}
