import { readFileSync, readdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import * as ts from 'typescript';
import { describe, expect, it } from 'vitest';
import {
  isOwnEntityType,
  isOwnFieldName,
  isOwnRecordId,
  mayStandInTheTrail,
} from './audit-safe-value';
import { WAY_TO_CUSTOMER } from './customer-of-record';

/**
 * TWO THINGS A NEW AUDIT CALL CAN GET WRONG WITHOUT ANYBODY NOTICING.
 *
 * It names a field, a kind or an id the trail does not know as ours, and the auditor reads «field_1». Or
 * it speaks about a customer through a record that does not lead to him, and his text stays when he goes.
 */
const SRC = resolve(__dirname, '../..');

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return sources(path);
    return path.endsWith('.ts') && !path.endsWith('.spec.ts') ? [path] : [];
  });

interface AuditCall {
  at: string;
  kinds: string[];
  ids: string[];
  namesCustomer: boolean;
}

/** Every string a literal expression can be: `a ? 'x' : 'y'` is both. */
const literals = (node: ts.Expression): string[] => {
  if (ts.isStringLiteral(node)) return [node.text];
  if (ts.isConditionalExpression(node))
    return [...literals(node.whenTrue), ...literals(node.whenFalse)];
  if (ts.isBinaryExpression(node)) return literals(node.right);
  if (ts.isAsExpression(node) || ts.isParenthesizedExpression(node))
    return literals(node.expression);
  return [];
};

export function readSource(name: string, text: string) {
  const file = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true);
  const calls: AuditCall[] = [];
  const keys: { key: string; at: string }[] = [];
  const values: { key: string; value: string; at: string }[] = [];
  const at = (node: ts.Node) =>
    `${basename(name)}:${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1}`;
  const keysBelow = (node: ts.Node): void => {
    if (ts.isObjectLiteralExpression(node)) {
      for (const p of node.properties) {
        if (p.name && !ts.isComputedPropertyName(p.name))
          keys.push({ key: p.name.text, at: at(p) });
        if (
          ts.isPropertyAssignment(p) &&
          !ts.isComputedPropertyName(p.name) &&
          !ts.isBinaryExpression(p.initializer)
        ) {
          for (const value of literals(p.initializer))
            values.push({ key: p.name.text, value, at: at(p) });
        }
      }
    }
    ts.forEachChild(node, keysBelow);
  };
  const visit = (node: ts.Node): void => {
    if (ts.isObjectLiteralExpression(node)) {
      const named = new Map(
        node.properties.flatMap((p) =>
          p.name && !ts.isComputedPropertyName(p.name)
            ? [[p.name.text, p] as const]
            : [],
        ),
      );
      if (
        named.has('action') &&
        named.has('entityType') &&
        named.has('entityId') &&
        !name.includes('/repositories/')
      ) {
        const read = (key: string) => {
          const p = named.get(key);
          return p && ts.isPropertyAssignment(p) ? literals(p.initializer) : [];
        };
        calls.push({
          at: at(node),
          kinds: read('entityType'),
          ids: read('entityId'),
          namesCustomer: named.has('customerId'),
        });
      }
      for (const side of ['beforeValue', 'afterValue']) {
        const p = named.get(side);
        if (p && ts.isPropertyAssignment(p)) keysBelow(p.initializer);
      }
    }
    if (
      (ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node)) &&
      node.name &&
      ts.isIdentifier(node.name) &&
      /AuditSnapshot$/i.test(node.name.text)
    )
      keysBelow(node);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return { calls, keys, values };
}

const read = sources(SRC).map((path) =>
  readSource(path, readFileSync(path, 'utf8')),
);
const calls = read.flatMap((r) => r.calls);
const keys = read.flatMap((r) => r.keys);
const values = read.flatMap((r) => r.values);

/**
 * Kinds of record with no foreign key to a customer. Each is the office's own paper, a colleague's, or a
 * record that NAMES the customer's record inside its values — and then the text is erased through that id
 * (`aboutIds`), which `erase_under_rule` reads.
 */
const NOT_ONE_CUSTOMERS: Record<string, readonly string[]> = {
  'the office itself, its people and its papers': [
    'AccessDeprovisioningChecklist',
    'AccessRecertificationCycle',
    'AccessRecertificationItem',
    'AccessRequest',
    'TemporaryPermission',
    'AmlOfficerDesignation',
    'AmlRiskAssessment',
    'BackupDeletionRequest',
    'BcpDrPlan',
    'Branch',
    'BrokerLicense',
    'BrokerLicenseScopeLine',
    'CentralBankComplaintsContact',
    'OfficeStandard',
    'OfficeStandardAcknowledgement',
    'PrivacyStatusReport',
    'PaymentMeansSwitchedOff',
    'PremiumCollectionBarredKind',
    'TrustAccount',
    'TrustAccountStatement',
    'TrustStatementLine',
    'ClaimRequiredPaper',
    'CommissionAgreement',
    'ComplianceCalendarItem',
    'ConflictOfInterestRegisterEntry',
    'ConsentTextVersion',
    'CrossBorderTransferRecord',
    'DataProcessingAgreement',
    'DataProtectionOfficer',
    'DataProtectionOfficerCondition',
    'DataSharingApproval',
    'Department',
    'DisposalBatch',
    'DpiaAssessment',
    'DpiaScreening',
    'Employee',
    'EmployeeCbjApprovalBranch',
    'EmployeeHandOver',
    'EmployeePerformanceRecord',
    'InformationAsset',
    'Insurer',
    'InsurerAgreement',
    'InsurerConcentrationReason',
    'InsurerFormTemplate',
    'InsurerPerformanceScore',
    'InsurerProductReference',
    'InsurerViolationReport',
    'InternalAuditFinding',
    'JobTitle',
    'KnowledgeBaseArticle',
    // MODULE 14 — the ledger's own settings: accounts, rules, years, months, the capital required.
    'LedgerAccount',
    'LedgerYear',
    'PostingRule',
    'RequiredCapital',
    'LicenseRenewalDeclaration',
    'MandateTextVersion',
    'MfaCredential',
    // CLOSING STAGE 1 — an empty form and where it is used; what is filled in it is another record.
    'OfficeForm',
    'OfficeFormUse',
    'OfficeInsuranceLine',
    'OfficeInsurerFormTemplate',
    'OfficeRegulatorySetting',
    'OfficeVacancy',
    'Organization',
    'OrganizationCapitalSplit',
    'OrganizationEmailIntegration',
    'OrganizationWorkingWeek',
    'PrivacyNotice',
    'PrivacyRound',
    'PrivacySample',
    'ProfessionalIndemnityPolicy',
    'RegulatorCorrespondence',
    // MODULE 18 — the office's own window for a line: a setting, about no customer.
    'RenewalWindowLine',
    'RegulatorSubmission',
    'RegulatoryAction',
    'RetentionScheduleItem',
    'Role',
    'RolePermission',
    'RopaEntry',
    'SalesTarget',
    'SecurityAwarenessTraining',
    'SlaHoliday',
    'SlaPolicy',
    'StaffApproval',
    'TrainingCourse',
    // The office's own questions, asked of every customer.
    'NeedsQuestionnaireVersion',
    // A paper sent for a form and never saved with it: nobody knows yet whose it would have been.
    'UnsavedPaper',
    'TrustedDevice',
    'User',
    'UserRoleAssignment',
    'Vendor',
    'VendorReview',
    'VendorSubProcessor',
    'WatchlistDatasetVersion',
  ],
  'a file of many customers, of which it keeps counts and no name': [
    'LegacyCustomerImport',
    'LegacyImportIssue',
  ],
  // MODULE 19 — what one office paid the company: an amount, a day and a reference in the company's own book.
  'the insurance company’s own book, which names no customer': [
    'CompanyReceipt',
    // MODULE 17 — «arrived» or «differs» about a transfer of many customers' money.
    'GateTransfer',
    // A change waiting for the company's second person: what it holds of a person stays in its own row.
    'CompanyChangeDraft',
  ],
  'the log itself': ['AuditLogEntry'],
  'its values name the record it is about': [
    'CombinedDutyAct',
    'IncidentReport',
    'InternalControlsViolation',
    'ProfessionalIndemnityRiskEvent',
    'RetentionArchiveRetrieval',
    'RiskRegisterItem',
  ],
  'erased with the prospect and the lead he came from': ['Lead', 'Prospect'],
};
const declared = new Set(Object.values(NOT_ONE_CUSTOMERS).flat());

const nobodys = (read: AuditCall[]) =>
  read.flatMap((call) =>
    call.namesCustomer
      ? []
      : call.kinds
          .filter(
            (kind) =>
              kind !== 'Customer' &&
              !WAY_TO_CUSTOMER.has(kind) &&
              !declared.has(kind) &&
              // A search, a report, a screen: no record of its own, and `namesARecord` asks its values.
              !/(?:Search|Dashboard|Analysis|Analytics|Report|Register|Workspace|Statement|Export|Total|Performance|State|Signal|Limits|Attributes)$/.test(
                kind,
              ),
          )
          .map((kind) => `${call.at} ${kind}`),
  );

describe('what an audit call may say, read from every call', () => {
  it('reads real calls and real keys', () => {
    expect(calls.length).toBeGreaterThan(150);
    expect(keys.length).toBeGreaterThan(400);
  });

  it('every field name is one the trail keeps', () => {
    expect(
      keys.filter((k) => !isOwnFieldName(k.key)).map((k) => `${k.at} ${k.key}`),
    ).toEqual([]);
  });

  it('every word this code itself writes into a value is one the trail keeps', () => {
    expect(values.length).toBeGreaterThan(40);
    expect(
      values
        .filter((v) => !mayStandInTheTrail(v.key, v.value))
        .map((v) => `${v.at} ${v.key}: ${v.value}`),
    ).toEqual([]);
  });

  it('every kind of record and every fixed id is one the trail keeps', () => {
    expect(
      calls.flatMap((c) => [
        ...c.kinds
          .filter((k) => !isOwnEntityType(k))
          .map((k) => `${c.at} ${k}`),
        ...c.ids.filter((i) => !isOwnRecordId(i)).map((i) => `${c.at} ${i}`),
      ]),
    ).toEqual([]);
  });

  it('every record leads to its customer, or the call names him, or it is nobody’s', () => {
    expect(nobodys(calls)).toEqual([]);
  });

  it('a kind declared as nobody’s has no way to a customer', () => {
    expect([...declared].filter((k) => WAY_TO_CUSTOMER.has(k))).toEqual([]);
  });

  it('fires on a planted call', () => {
    const planted = readSource(
      'planted.ts',
      `audit.record({ action: 'UPDATE', entityType: 'Ahmad', entityId: 'samer',
         afterValue: { smith: 1, customerToldOn: 2, view: 'ahmad' } });`,
    );
    expect(planted.keys.filter((k) => !isOwnFieldName(k.key))).toEqual([
      { key: 'smith', at: 'planted.ts:2' },
    ]);
    expect(planted.values).toEqual([
      { key: 'view', value: 'ahmad', at: 'planted.ts:2' },
    ]);
    expect(mayStandInTheTrail('view', 'ahmad')).toBe(false);
    expect(planted.calls[0]).toMatchObject({
      kinds: ['Ahmad'],
      ids: ['samer'],
    });
    expect(isOwnEntityType('Ahmad')).toBe(false);
    expect(nobodys(planted.calls)).toEqual(['planted.ts:1 Ahmad']);
  });
});
