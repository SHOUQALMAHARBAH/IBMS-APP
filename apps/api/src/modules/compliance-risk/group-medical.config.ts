import type { CustomerType } from '@ibms/db';
import { ARTICLE_15_D_MEDICAL_LINE_CODE } from './article-15-d.config';

/**
 * WHAT A GROUP MEDICAL POLICY IS, in one place (owner decision 244/5).
 *
 * The catalogue has ONE medical line, for a person and for a company, so the line alone never said it.
 * A medical policy whose customer is a company covers that company's people. Two articles ask: 16/ي/٨
 * (the broker does not receive its premium) and 15/د/٢ (the years its renewal may go without three
 * quotations).
 *
 * ⚠️ What the employee DECLARES on a quotation request stays his (owner decision 129): this reads the
 * policy, and decides nothing about which exemption is offered.
 */
export function isGroupMedical(policy: {
  lineCode: string | null | undefined;
  customerType: CustomerType | null | undefined;
}): boolean {
  return (
    policy.lineCode === ARTICLE_15_D_MEDICAL_LINE_CODE &&
    policy.customerType === 'CORPORATE'
  );
}
