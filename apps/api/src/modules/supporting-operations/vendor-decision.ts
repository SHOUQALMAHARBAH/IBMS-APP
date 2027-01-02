import type { FilledWithAnswers } from '../../repositories/operation-form.repository';
import type { OperationFormService } from '../operation-form/operation-form.service';
import {
  ASSESSMENT_DECISIONS,
  type AssessmentDecision,
  type RiskTier,
} from './vendor.config';

/** The words of PRIV-FRM-07 for what the system keeps as a code. */
export const TIER_WORD: Record<RiskTier, string> = {
  low: 'منخفضة',
  medium: 'متوسطة',
  high: 'مرتفعة',
};
export const DECISION_WORD: Record<AssessmentDecision, string> = {
  APPROVED: 'مُعتمَد للتعامل',
  REFUSED: 'مرفوض',
  MORE_INFORMATION: 'يتطلب معلومات إضافية',
};
export const CROSS_BORDER_WORD = {
  yes: 'سيُعالِج بيانات خارج الأردن (نقل عابر للحدود)',
  no: 'لن يُعالِج بيانات خارج الأردن',
} as const;

export function decisionIn(
  word: string | null | undefined,
): AssessmentDecision | null {
  return ASSESSMENT_DECISIONS.find((d) => DECISION_WORD[d] === word) ?? null;
}

/** What the officer last decided about a vendor, for whoever is about to share something with it. */
export async function lastVendorDecision(
  forms: OperationFormService,
  vendorId: string,
  userId: string,
): Promise<AssessmentDecision | null> {
  const finished: FilledWithAnswers[] = await forms.ofRecords('THIRD_PARTY', {
    vendorId,
    state: { in: ['COMPLETE', 'SIGNED'] },
  });
  for (const form of finished) {
    const decision = decisionIn(
      await forms.valueOf(form, 'vendor.decision', userId),
    );
    // A paper with no decision on it lifts no refusal that came before it.
    if (decision !== null) return decision;
  }
  return null;
}
