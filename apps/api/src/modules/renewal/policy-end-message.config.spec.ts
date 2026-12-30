import { describe, expect, it } from 'vitest';
import { Prisma } from '@ibms/db';
import {
  policyEndMessage,
  type PolicyEndMessageFacts,
} from './policy-end-message.config';

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const FACTS: PolicyEndMessageFacts = {
  customerName: 'سامر الخطيب',
  officeName: 'مكتب أمير للوساطة',
  insurerName: 'شركة الشرق للتأمين',
  lineNameAr: 'تأمين المنازل',
  policyNumber: 'HO-2026-14',
  endsOn: day('2027-03-05'),
  offeredPremium: null,
  today: day('2027-01-10'),
};

describe('OWNER DECISION 243/2 — the ready text about the end of a policy', () => {
  it('names the customer, the office, the insurer, the line, the policy and the day', () => {
    const { subject, body } = policyEndMessage('END_DATE', FACTS);
    expect(subject).toBe('تنتهي وثيقة تأمينك يوم 05/03/2027');
    expect(body).toBe(
      [
        'مرحباً سامر الخطيب،',
        '',
        'تنتهي وثيقة تأمينك رقم HO-2026-14 (تأمين المنازل) لدى شركة الشرق للتأمين يوم 05/03/2027.',
        'إذا رغبت في التجديد أو كان لديك سؤال، تواصل معنا قبل هذا اليوم.',
        '',
        'مكتب أمير للوساطة',
      ].join('\n'),
    );
  });

  it('says what the insurer asks for, where its notice said it, and nothing about it where it did not', () => {
    const offered = policyEndMessage('INSURER_WISHES_TO_RENEW', {
      ...FACTS,
      offeredPremium: new Prisma.Decimal('1240.5'),
    }).body;
    expect(offered).toContain(
      'أبلغتنا شركة الشرق للتأمين أنها ترغب في تجديد وثيقة تأمينك رقم HO-2026-14 (تأمين المنازل)، وهي تنتهي يوم 05/03/2027.',
    );
    expect(offered).toContain(
      'القسط الذي تعرضه للتجديد: 1,240.500 دينار أردني.',
    );
    expect(policyEndMessage('INSURER_WISHES_TO_RENEW', FACTS).body).not.toMatch(
      /القسط|null|undefined/u,
    );
  });

  it('leaves out a number or a line name that is not stored, and speaks of a day that has passed as passed', () => {
    const { subject, body } = policyEndMessage('END_DATE', {
      ...FACTS,
      policyNumber: null,
      lineNameAr: null,
      today: day('2027-03-06'),
    });
    expect(subject).toBe('انتهت وثيقة تأمينك يوم 05/03/2027');
    expect(body).toContain(
      'انتهت وثيقة تأمينك لدى شركة الشرق للتأمين يوم 05/03/2027.',
    );
    expect(body).not.toContain('قبل هذا اليوم');
  });
});
