import type { Prisma } from '@ibms/db';
import { describe, expect, it } from 'vitest';
import { withoutText } from '../audit/audit-safe-value';
import {
  changedFieldNames,
  changesOf,
  codeForText,
  mayBeAttributed,
} from './audit-disclosure.config';

const codes = (...held: string[]) => new Set(held);

/** The row as it is stored and the texts as the vault keeps them, from what the caller passed. */
function stored(
  entityType: string,
  before: Prisma.InputJsonValue | undefined,
  after: Prisma.InputJsonValue | undefined,
) {
  const b = withoutText(before);
  const a = withoutText(after);
  return {
    row: {
      action: 'UPDATE',
      entityType,
      beforeValue: (b.value ?? null) as Prisma.JsonValue | null,
      afterValue: (a.value ?? null) as Prisma.JsonValue | null,
    },
    vault: { BEFORE: b.withheld, AFTER: a.withheld },
  };
}

const address = stored(
  'Customer',
  { registeredAddress: 'شارع الجامعة', customerType: 'CORPORATE' },
  { registeredAddress: 'شارع المدينة', customerType: 'CORPORATE' },
);

describe('the address before and after, for whoever reads his file', () => {
  it('is shown to a holder of customer.read', () => {
    const { changes, opened } = changesOf(address.row, address.vault, {
      codes: codes('customer.read'),
      erased: false,
    });
    expect(changes).toContainEqual({
      field: 'registeredAddress',
      before: [{ kind: 'TEXT', value: 'شارع الجامعة' }],
      after: [{ kind: 'TEXT', value: 'شارع المدينة' }],
    });
    expect(opened).toEqual(['registeredAddress']);
  });

  it('is marked and not sent to a reader of the log who may not open his file', () => {
    const answer = changesOf(address.row, address.vault, {
      codes: codes('audit-log.read'),
      erased: false,
    });
    expect(JSON.stringify(answer)).not.toContain('شارع');
    expect(answer.changes).toContainEqual({
      field: 'registeredAddress',
      before: [{ kind: 'NOT_PERMITTED' }],
      after: [{ kind: 'NOT_PERMITTED' }],
    });
    expect(answer.opened).toEqual([]);
  });

  it('after his erasure it says so, for a row of any age', () => {
    const gone = changesOf(
      address.row,
      { BEFORE: [], AFTER: [] },
      { codes: codes('customer.read'), erased: true },
    );
    expect(gone.changes[0]).toEqual({
      field: 'registeredAddress',
      before: [{ kind: 'ERASED' }],
      after: [{ kind: 'ERASED' }],
    });
    // Written before module 11, the text still stands in the row. It is not sent.
    const old = changesOf(
      {
        ...address.row,
        beforeValue: { registeredAddress: 'شارع الجامعة' },
        afterValue: null,
      },
      { BEFORE: [], AFTER: [] },
      { codes: codes('customer.read'), erased: true },
    );
    expect(JSON.stringify(old)).not.toContain('شارع');
  });
});

describe('what each reader is told', () => {
  it('an identity number asks for the code that reveals it, and a reason asks for none', () => {
    expect(codeForText('Customer', 'nationalNumber')).toBe(
      'customer.national-id.reveal',
    );
    expect(codeForText('Employee', 'nationalId')).toBe(
      'employee.national-id.reveal',
    );
    expect(codeForText('Customer', 'contactEmail')).toBe('customer.read');
    expect(codeForText('User', 'fullName')).toBe('employee.read');
    expect(codeForText('Claim', 'reason')).toBeNull();
  });

  it('a disability, an alert and a letter to the Central Bank ask for their own code even for a reason', () => {
    const note = stored('CustomerDisability', undefined, { note: 'نصّ حرّ' });
    expect(
      JSON.stringify(
        changesOf(note.row, note.vault, {
          codes: codes('customer.read'),
          erased: false,
        }),
      ),
    ).not.toContain('نصّ');
    expect(mayBeAttributed('TransactionMonitoringAlert', codes())).toBe(false);
    expect(
      mayBeAttributed('TransactionMonitoringAlert', codes('aml.alert.close')),
    ).toBe(true);
    // No code opens this one.
    expect(
      mayBeAttributed(
        'SuspicionReport',
        codes('aml.alert.open', 'aml.escalate'),
      ),
    ).toBe(false);
  });

  it('a link is never shown as an id, and a word typed and not found says it was not kept', () => {
    const row = {
      action: 'READ',
      entityType: 'CustomerSearch',
      beforeValue: null,
      afterValue: {
        branchId: '0b7f6f43-44a1-4b55-9c4e-2c0d0f7f8b11',
        changedFields: ['term'],
      },
    };
    expect(
      changesOf(
        row,
        { BEFORE: [], AFTER: [] },
        { codes: codes('customer.read'), erased: false },
      ).changes,
    ).toEqual([{ field: 'term', before: [], after: [{ kind: 'NOT_KEPT' }] }]);
  });

  it('a value kept with its two sides inside the after-value lands on the right side', () => {
    const { row, vault } = stored('Complaint', undefined, {
      before: { severity: 'LOW', note: 'أ ب' },
      after: { severity: 'HIGH', note: 'ج د' },
    });
    expect(
      changesOf(row, vault, { codes: codes(), erased: false }).changes,
    ).toContainEqual({
      field: 'note',
      before: [{ kind: 'TEXT', value: 'أ ب' }],
      after: [{ kind: 'TEXT', value: 'ج د' }],
    });
  });
});

describe('which fields an act changed', () => {
  it('names the field that moved and not the one that stood still, nor a link', () => {
    expect(
      changedFieldNames(
        'UPDATE',
        address.row.beforeValue,
        address.row.afterValue,
      ),
    ).toEqual(['registeredAddress']);
    expect(
      changedFieldNames('CREATE', null, {
        fieldsCorrected: ['legalName'],
        customerId: 'x',
        page: 2,
      }),
    ).toEqual(['legalName', 'page']);
  });

  it('a reading changed nothing', () => {
    expect(changedFieldNames('READ', null, { view: 'x', count: 2 })).toEqual(
      [],
    );
  });
});
