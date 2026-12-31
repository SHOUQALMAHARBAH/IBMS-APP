import { complaintMechanism } from '../../src/modules/customer-service/complaint-mechanism.config';
import type { StatementContent } from '../../src/modules/customer-statement/statement-sheet';

const line = { ar: 'تأمين المركبات الشامل', en: 'Motor Comprehensive' };
const insurer = { ar: 'شركة التأمين الأردنية', en: 'Jordan Insurance' };
const paper = { series: 'GENERAL', year: 2026, sequence: 14 } as const;
const part = {
  invoiceNumber: paper,
  isOpeningBalance: false,
  of: 3,
  currency: 'JOD',
  amount: '590.000',
  premium: '500.000',
  tax: '80.000',
  fees: '10.000',
  cheques: [],
};
const contact = {
  name: 'لينا حداد',
  phone: '+962 6 555 0100',
  email: null,
  address: 'عمّان',
};

/** A statement with something under every heading it can carry. Made up; no customer is in it. */
export const statementContentFixture = (): StatementContent => ({
  office: {
    name: { ar: 'مكتب النور لوساطة التأمين', en: 'Al Nour Insurance Brokers' },
    registrationNumber: '114/2024',
    phone: '+962 6 555 0100',
    email: null,
    address: 'عمّان، شارع الملكة رانيا',
  },
  customer: { name: 'شركة الأفق للتجارة المحدودة المسؤولية', number: 41 },
  from: '2026-01-01',
  to: '2026-12-31',
  preparedOn: '2026-12-31',
  currencyNames: { JOD: { ar: 'دينار أردني', en: 'Jordanian dinar' } },
  complaints: {
    ar: complaintMechanism('مكتب النور', contact, 'ar', null),
    en: complaintMechanism('Al Nour', contact, 'en', null),
  },
  policies: [
    {
      number: '114/2026',
      line,
      insurer,
      startsOn: '2026-03-01',
      endsOn: '2027-02-28',
      parts: [
        {
          ...part,
          sequence: 1,
          dueOn: '2026-03-15',
          paid: '590.000',
          left: '0.000',
          state: 'PAID',
        },
        {
          ...part,
          sequence: 2,
          dueOn: '2026-09-15',
          paid: '0.000',
          left: '590.000',
          state: 'NOT_PAID',
          cheques: [{ number: '000812', dueOn: '2027-01-15' }],
        },
        {
          ...part,
          sequence: 3,
          dueOn: '2027-01-15',
          paid: '0.000',
          left: '590.000',
          state: 'NOT_DUE_YET',
        },
      ],
    },
    {
      // The widest a row of figures is likely to be.
      number: '115/2026',
      line,
      insurer,
      startsOn: '2026-05-01',
      endsOn: '2027-04-30',
      parts: [
        {
          ...part,
          of: 1,
          sequence: 1,
          dueOn: '2026-05-15',
          amount: '1469135.789',
          premium: '1234567.890',
          tax: '197530.862',
          fees: '37037.037',
          paid: '0.000',
          left: '1469135.789',
          state: 'NOT_PAID',
        },
      ],
    },
    { number: null, line, insurer, startsOn: null, endsOn: null, parts: [] },
  ],
  otherParts: [],
  payments: [
    {
      on: '2026-03-02',
      amount: '590.000',
      currency: 'JOD',
      handedOver: null,
      way: 'OFFICE',
      means: 'bank_transfer',
      reference: null,
      paper,
      policyNumber: '114/2026',
      sequence: 1,
    },
    {
      on: '2026-04-02',
      amount: '10.000',
      currency: 'JOD',
      handedOver: null,
      way: 'INSURER',
      means: null,
      reference: null,
      paper: null,
      policyNumber: '114/2026',
      sequence: 2,
    },
  ],
  refunds: [
    {
      on: null,
      amount: '25.000',
      state: 'KEPT_FOR_HIM',
      means: null,
      reference: null,
      paper: null,
      policyNumber: '114/2026',
    },
  ],
  totals: [
    {
      currency: 'JOD',
      leftAtStart: '0.000',
      invoiced: '1770.000',
      paidToOffice: '590.000',
      paidToInsurer: '0.000',
      paidFromBalance: '0.000',
      leftAtEnd: '1180.000',
      dueNow: '590.000',
      notDueYet: '590.000',
    },
  ],
  keptForHim: '25.000',
  toBePaidToHim: '0.000',
});
