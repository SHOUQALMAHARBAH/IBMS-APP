'use client';

/**
 * A DATA-PROCESSING-AGREEMENT ROW'S ACTS — lifted out of `app/(app)/vendors/[id]/page.tsx` when
 * that screen moved onto `RecordPage` in message 70 §5.
 *
 * ⚠️ IT WAS AN IIFE INSIDE A TABLE CELL. An IIFE in JSX is what a component is always asking to
 * be, and this one computes the combined-duty question over four facts — unreadable where it sat.
 *
 * ⛔ BOTH CONDITIONS ARE CARRIED OVER UNCHANGED: a DPA is signed before it is approved, and the
 * approval is a SECOND person's act unless the office has declared COMBINED duty.
 */

import { Button } from '../ui/Button';
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from '../ui/CombinedDutyReasonField';
import { useLanguage } from '../../lib/i18n/language-context';
import { dpaActionRowStyle } from './vendor.styles';

export interface DpaRow {
  id: string;
  signedAt: string | null;
  dpoApprovedByUserId: string | null;
  assessedByUserId: string | null;
}

export function DpaRowActions({
  dpa,
  canUpdateVendor,
  canDpoApprove,
  viewer,
  declaration,
  onDeclaration,
  onSign,
  onDpoApprove,
}: {
  dpa: DpaRow;
  canUpdateVendor: boolean;
  canDpoApprove: boolean;
  /** ⚠️ `dutySegregationMode` is OPTIONAL on the auth user, measured — see `auth-api.ts`. */
  viewer: { id: string; dutySegregationMode?: 'SEGREGATED' | 'COMBINED' };
  declaration: string;
  onDeclaration: (value: string) => void;
  onSign: (id: string) => void;
  onDpoApprove: (id: string, declaration?: string) => void;
}) {
  const { t } = useLanguage();

  if (!dpa.signedAt) {
    return canUpdateVendor ? (
      <Button variant="secondary" size="sm" onClick={() => onSign(dpa.id)}>
        {t('vendSignButton')}
      </Button>
    ) : (
      <>{t('commonEmptyField')}</>
    );
  }

  if (dpa.dpoApprovedByUserId !== null || !canDpoApprove) {
    return <>{t('commonEmptyField')}</>;
  }

  // Part 4 — the assessor may DPO-approve their own assessment in an office that has declared
  // COMBINED, only by saying why.
  const needs = needsCombinedDutyDeclaration({
    mode: viewer.dutySegregationMode,
    makerUserId: dpa.assessedByUserId,
    currentUserId: viewer.id,
    alreadyDecided: dpa.dpoApprovedByUserId != null,
  });

  return (
    <span style={dpaActionRowStyle}>
      {needs ? (
        <CombinedDutyReasonField
          id={dpa.id}
          value={declaration}
          onChange={onDeclaration}
        />
      ) : null}
      <Button
        variant="secondary"
        size="sm"
        disabled={needs && combinedDutyTooShort(declaration)}
        onClick={() =>
          onDpoApprove(dpa.id, needs ? declaration.trim() : undefined)
        }
      >
        {t('vendDpoApproveButton')}
      </Button>
    </span>
  );
}
