import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type {
  DataClassification,
  FormOperation,
  OfficeFormFieldType,
  OfficeFormItemKind,
  OfficeFormPurpose,
} from '@ibms/db';
import {
  readPaper,
  type PaperAnchor,
  type PaperItem,
  type PaperReading,
} from '../insurer/word-form/word-paper-reader';
import { isLooser, proposeGrade } from './field-grade.config';

/**
 * THE OWNER'S FOURTEEN FORMS, which every office has from its first day (owner decision 249).
 *
 * Their words come from the papers themselves, read by the same reader an office's own file goes
 * through. What a person decides on the review screen — whether several choices may be ticked, what is
 * required, what a field is in the system — is decided here, once, and named below by the position of
 * the field on its paper. `plant_office_forms` in the database writes the result for one office; a test
 * holds the two together.
 */
export const PAPERS_FOLDER = join(__dirname, 'papers');

export function builtInPaper(key: string): Buffer {
  const file = readdirSync(PAPERS_FOLDER).find(
    (name) => name === `${key}.docx`,
  );
  if (file === undefined) throw new Error(`no built-in paper ${key}`);
  return readFileSync(join(PAPERS_FOLDER, file));
}

export interface FormItemDefinition {
  key: string;
  kind: OfficeFormItemKind;
  label: string;
  hint: string | null;
  dataType: OfficeFormFieldType | null;
  options: string[];
  required: boolean;
  groupKey: string | null;
  grade: DataClassification | null;
  gradeFloor: DataClassification | null;
  meaning: string | null;
  doubt: string | null;
  anchor: PaperAnchor;
}

export interface FormDefinition {
  defaultKey: string;
  name: string;
  purpose: OfficeFormPurpose;
  operations: FormOperation[];
  title: string;
  subtitle: string | null;
  headerText: string | null;
  footerText: string | null;
  items: FormItemDefinition[];
}

const SIGNATURES = /^التوقيعات$|signatures/iu;

/** Whose name, signature and day a box is: a table of two or three people says it above them. */
function partyHints(items: readonly PaperItem[]): Map<number, string> {
  const hints = new Map<number, string>();
  let parties: string[] = [];
  let party = -1;
  let inSignatures = false;
  items.forEach((item, i) => {
    if (item.kind === 'SECTION') inSignatures = SIGNATURES.test(item.label);
    if (!inSignatures) return;
    if (item.kind === 'TEXT' && item.label.includes(' — ')) {
      parties = item.label.split(' — ');
      party = -1;
    } else if (parties.length > 0 && item.kind !== 'TEXT') {
      if (/^الاسم$|^name$/iu.test(item.label)) party += 1;
      if (parties[party]) hints.set(i, parties[party]);
    }
  });
  return hints;
}

export const itemNameAt = (i: number): string =>
  `f${String(i + 1).padStart(3, '0')}`;

/** What the reader found, as the items of a form: keyed, graded, and with every doubt still on it. */
export function definitionItems(reading: PaperReading): FormItemDefinition[] {
  const hints = partyHints(reading.items);
  let section: string | null = null;
  return reading.items.map((item, i) => {
    if (item.kind === 'SECTION') section = item.label;
    const hint = item.hint ?? hints.get(i) ?? null;
    const graded = ['FIELD', 'ATTACHMENT', 'SIGNATURE'].includes(item.kind)
      ? proposeGrade({
          label: item.label,
          hint,
          section,
          kind: item.kind,
          dataType: item.dataType,
        })
      : null;
    return {
      key: itemNameAt(i),
      kind: item.kind,
      label: item.label,
      hint,
      dataType: item.dataType,
      options: item.options,
      required: false,
      groupKey: item.groupIndex === null ? null : itemNameAt(item.groupIndex),
      grade: graded?.grade ?? null,
      gradeFloor: graded?.floor ?? null,
      meaning: null,
      doubt: item.doubt,
      anchor: item.anchor,
    };
  });
}

interface Curated {
  key: string;
  name: string;
  purpose: OfficeFormPurpose;
  operations?: FormOperation[];
  /** position → `meaning`, with `!` when it is required and `=TYPE` when the type is settled here. */
  fields: Record<number, string>;
  grades?: Record<number, DataClassification>;
}

const HEAD = {
  0: 'application.number',
  1: 'application.date!',
  2: 'office.name',
  3: 'office.licence',
};
const PRIVACY_PERSON = {
  1: 'subject.name!',
  2: 'subject.nationalNumber',
  3: 'subject.policyOrNumber',
  4: 'subject.phone',
  5: 'subject.email',
};
const signers = (
  from: number,
  ...who: readonly string[]
): Record<number, string> =>
  Object.fromEntries(
    who.flatMap((w, i) => [
      [from + i * 3, `${w}.name`],
      [from + i * 3 + 2, `${w}.date`],
    ]),
  );

/* prettier-ignore */
const CURATED: readonly Curated[] = [
  {
    key: 'MOTOR', name: 'نموذج طلب تأمين مركبات', purpose: 'APPLICATION',
    fields: {
      ...HEAD,
      5: 'customer.name!', 6: 'customer.nationalNumber!', 7: 'customer.birthDate!', 8: 'customer.nationality!',
      9: 'customer.genderAndMaritalStatus', 10: 'customer.address!', 11: 'customer.mobile!', 12: 'customer.landline',
      13: 'customer.email', 14: 'customer.occupation', 15: 'licence.number!', 16: 'licence.issuedOn!', 17: 'licence.class!',
      19: 'vehicle.make!', 20: 'vehicle.year!', 21: 'vehicle.plate!', 22: 'vehicle.chassis!', 23: 'vehicle.colour',
      24: 'vehicle.capacity', 25: 'vehicle.engine', 26: 'vehicle.fuel', 27: 'vehicle.use!=CHOICE', 28: 'cover.sumInsured!',
      29: 'vehicle.registeredAt', 31: 'cover.type!', 32: 'cover.extras', 33: 'cover.period!', 34: 'cover.start!',
      36: 'previous.insured!', 37: 'previous.insurer', 38: 'previous.endedOn', 39: 'previous.yearsWithoutClaims',
      40: 'previous.claimsCount', 41: 'previous.refused!', 42: 'previous.refusedDetails',
      45: 'driver.name', 46: 'driver.nationalNumber', 47: 'driver.birthDate', 48: 'driver.licenceNumber', 49: 'driver.relation',
      62: 'signed.date', 63: 'office.approver',
    },
  },
  {
    key: 'GENERAL', name: 'نموذج طلب التأمين العام', purpose: 'APPLICATION',
    fields: {
      ...HEAD,
      5: 'customer.kind!', 6: 'customer.name!', 7: 'customer.nationalNumber', 8: 'customer.registrationNumber',
      9: 'customer.address!', 10: 'customer.mobile!', 11: 'customer.landline', 12: 'customer.email',
      13: 'customer.signatory', 14: 'customer.signatoryPosition', 16: 'cover.type!=CHOICES', 17: 'cover.otherTypes',
      19: 'risk.description!', 20: 'risk.location!', 21: 'cover.sumInsured!', 22: 'risk.construction', 23: 'risk.use',
      24: 'cover.period!', 25: 'cover.start!', 27: 'risk.fireAlarm!', 28: 'risk.guard!', 29: 'risk.pastLosses!',
      30: 'risk.pastLossesDetails', 32: 'previous.insured!', 33: 'previous.insurer', 34: 'previous.endedOn',
      35: 'previous.refused!', 36: 'previous.refusedDetails', 49: 'signed.date', 50: 'office.approver',
    },
  },
  {
    key: 'HEALTH', name: 'نموذج طلب التأمين الصحي', purpose: 'APPLICATION',
    fields: {
      ...HEAD,
      5: 'customer.name!', 6: 'customer.nationalNumber!', 7: 'customer.birthDate!', 8: 'customer.nationality!',
      9: 'customer.genderAndMaritalStatus!', 10: 'customer.address!', 11: 'customer.mobile!', 12: 'customer.email',
      13: 'customer.occupation', 14: 'health.heightAndWeight!',
      17: 'insured.name', 18: 'insured.nationalNumber', 19: 'insured.birthDate', 20: 'insured.relation', 21: 'insured.gender',
      23: 'cover.type!=CHOICE', 24: 'cover.class', 25: 'cover.extras', 26: 'cover.period!', 27: 'cover.start!',
      30: 'health.chronic!', 31: 'health.surgery!', 32: 'health.medication!', 33: 'health.disability!', 34: 'health.smoker!',
      35: 'health.details', 37: 'previous.insured!', 38: 'previous.insurer', 39: 'previous.endedOn',
      40: 'previous.refused!', 41: 'previous.refusedDetails', 55: 'signed.date', 56: 'office.approver',
    },
    // What a company refused to cover says what the person suffers from.
    grades: { 41: 'HIGHLY_CONFIDENTIAL' },
  },
  {
    key: 'LIFE', name: 'نموذج طلب تأمين الحياة', purpose: 'APPLICATION',
    fields: {
      ...HEAD,
      5: 'customer.name!', 6: 'customer.nationalNumber!', 7: 'customer.birthDate!', 8: 'customer.nationality!',
      9: 'customer.genderAndMaritalStatus!', 10: 'customer.address!', 11: 'customer.mobile!', 12: 'customer.email',
      13: 'customer.occupation!', 14: 'customer.natureOfWork', 15: 'customer.income',
      18: 'beneficiary.name', 19: 'beneficiary.nationalNumber', 20: 'beneficiary.relation', 21: 'beneficiary.birthDate',
      22: 'beneficiary.share', 24: 'cover.type!=CHOICE', 25: 'cover.sumInsured!', 26: 'cover.period!',
      27: 'cover.paymentFrequency', 28: 'cover.expectedPremium', 29: 'cover.start!',
      31: 'health.height!', 32: 'health.weight!', 33: 'health.chronic!', 34: 'health.surgery!', 35: 'health.smoker!',
      36: 'health.familyHistory!', 37: 'previous.otherLifePolicies!', 38: 'health.details',
      40: 'customer.sourceOfFunds!=CHOICES', 41: 'customer.pep!', 42: 'customer.pepDetails',
      57: 'signed.date', 58: 'office.approver',
    },
  },
  {
    key: 'PRIV-FRM-01', name: 'نموذج طلب الاطلاع على البيانات', purpose: 'OPERATION', operations: ['ACCESS_REQUEST'],
    fields: {
      ...PRIVACY_PERSON, 6: 'request.capacity=CHOICE', 7: 'request.capacityOther', 9: 'request.text!', 10: 'request.period',
      12: 'request.verificationMeans!', 13: 'request.verifiedOn!', 14: 'request.verifiedBy!', 16: 'request.decision!=CHOICE',
      17: 'request.decisionReason', 18: 'request.answeredOn', 19: 'request.extension', ...signers(22, 'officer', 'subject.signer'),
    },
  },
  {
    key: 'PRIV-FRM-02', name: 'نموذج طلب تصحيح البيانات', purpose: 'OPERATION', operations: ['CORRECTION_REQUEST'],
    fields: {
      ...PRIVACY_PERSON, 7: 'correction.field!', 8: 'correction.before', 9: 'correction.after!', 10: 'correction.reason',
      12: 'request.verificationMeans!', 13: 'request.verifiedOn!', 14: 'request.verifiedBy!', 16: 'correction.systems!',
      17: 'correction.doneOn', 18: 'request.answeredOn', ...signers(21, 'officer', 'executor'),
    },
    // The value put right may be the national number itself.
    grades: { 8: 'CONFIDENTIAL', 9: 'CONFIDENTIAL' },
  },
  {
    key: 'PRIV-FRM-03', name: 'نموذج طلب حذف البيانات', purpose: 'OPERATION', operations: ['ERASURE_REQUEST'],
    fields: {
      ...PRIVACY_PERSON, 7: 'erasure.scope!', 8: 'erasure.scopeDetails', 10: 'request.verificationMeans!', 11: 'request.verifiedOn!',
      12: 'request.verifiedBy!', 14: 'erasure.retentionCheck!', 15: 'erasure.retentionDetails', 17: 'erasure.decision!=CHOICE',
      18: 'erasure.doneOn', 19: 'erasure.deferredUntil', 20: 'request.answeredOn', ...signers(23, 'officer', 'executor'),
    },
  },
  {
    key: 'PRIV-FRM-04', name: 'نموذج الموافقة', purpose: 'OPERATION', operations: ['CONSENT'],
    fields: {
      ...PRIVACY_PERSON, 7: 'consent.purpose!', 8: 'consent.dataCategories!', 9: 'consent.recipients',
      11: 'consent.granted', 13: 'consent.marketing', ...signers(17, 'subject.signer', 'consent.taker'),
    },
  },
  {
    key: 'PRIV-FRM-05', name: 'نموذج سحب الموافقة', purpose: 'OPERATION', operations: ['CONSENT_WITHDRAWAL'],
    fields: {
      ...PRIVACY_PERSON, 7: 'consent.purpose!', 8: 'consent.grantedOn', 9: 'withdrawal.scope!', 10: 'withdrawal.scopePurpose',
      11: 'withdrawal.reason', 13: 'withdrawal.receivedOn!', 14: 'withdrawal.doneOn!', 15: 'withdrawal.doneBy!',
      ...signers(19, 'subject.signer', 'withdrawal.receiver'),
    },
  },
  {
    key: 'PRIV-FRM-06', name: 'نموذج تقرير الحادث', purpose: 'OPERATION', operations: ['INCIDENT'],
    fields: {
      1: 'incident.reporterName!', 2: 'incident.reporterDepartment', 3: 'incident.reporterPhone', 4: 'incident.reportedAt!',
      6: 'incident.discoveredAt!', 7: 'incident.occurredAt', 8: 'incident.description!', 9: 'incident.affected',
      10: 'incident.subjectsCount', 12: 'incident.containment', 14: 'incident.severity!=CHOICE', 15: 'incident.told=CHOICES',
      16: 'incident.officerToldAt', 17: 'incident.itToldAt', ...signers(20, 'incident.reporter', 'officer'),
    },
  },
  {
    key: 'PRIV-FRM-07', name: 'نموذج تقييم الطرف الثالث', purpose: 'OPERATION', operations: ['THIRD_PARTY'],
    fields: {
      1: 'vendor.name!', 2: 'vendor.service!', 3: 'vendor.contact', 5: 'vendor.dataCategories!', 6: 'vendor.volume',
      7: 'vendor.crossBorder!', 9: 'vendor.encrypts!=CHOICE', 10: 'vendor.securityContact!', 11: 'vendor.pastIncident!',
      12: 'vendor.pastIncidentDetails', 13: 'vendor.subProcessors!', 15: 'vendor.riskTier!=CHOICE', 16: 'vendor.agreementNeeded!',
      17: 'vendor.recommendation', 19: 'vendor.decision!=CHOICE', ...signers(22, 'vendor.owner', 'officer'),
    },
  },
  {
    key: 'PRIV-FRM-08', name: 'نموذج تقييم أثر حماية البيانات (المبسّط)', purpose: 'OPERATION', operations: ['IMPACT_ASSESSMENT'],
    fields: {
      1: 'assessment.name!', 2: 'assessment.description!', 3: 'assessment.department!', 6: 'assessment.sensitive!',
      7: 'assessment.largeScale!', 8: 'assessment.crossBorder!', 9: 'assessment.newTechnology!', 10: 'assessment.newChannel!',
      11: 'assessment.details', 13: 'assessment.result!', 14: 'assessment.conditions', ...signers(17, 'assessment.sponsor', 'officer'),
    },
  },
  {
    key: 'PRIV-FRM-09', name: 'نموذج موافقة مشاركة البيانات', purpose: 'OPERATION', operations: ['DATA_SHARING'],
    fields: {
      1: 'sharing.recipient!', 2: 'sharing.purpose!', 3: 'sharing.dataCategories!', 4: 'sharing.place!', 6: 'sharing.legalBasis!=CHOICE',
      7: 'sharing.consentReference', 9: 'sharing.channel!=CHOICE', 10: 'sharing.channelOther', 12: 'sharing.decision!=CHOICE',
      13: 'sharing.notes', ...signers(16, 'sharing.requester', 'officer'),
    },
  },
  {
    key: 'PRIV-FRM-10', name: 'شهادة إتلاف البيانات', purpose: 'OPERATION', operations: ['DESTRUCTION'],
    fields: {
      1: 'destruction.category!', 2: 'destruction.quantity!', 3: 'destruction.classification!', 4: 'destruction.registerReference',
      6: 'destruction.method!=CHOICE', 7: 'destruction.methodDetails', 9: 'destruction.doneOn!', 10: 'destruction.place!',
      11: 'destruction.executor!', ...signers(16, 'destruction.executorSigner', 'destruction.manager', 'officer'),
    },
  },
];

const PLACEHOLDER = /^\[.*\]$/u;

/** The counting of pages is the printer's own; what stands beside it is the paper's. */
export function marginWords(text: string | null): string | null {
  if (text === null || PLACEHOLDER.test(text)) return null;
  const words = text
    .replace(/[\d٠-٩]+\s*من\s*[\d٠-٩]+|صفحة|\bpage\b|\bof\b/giu, ' ')
    .replace(/^[\s|—–-]+|[\s|—–-]+$/gu, '')
    .replace(/^من$/u, '')
    .trim();
  return words === '' ? null : words;
}

let built: readonly FormDefinition[] | null = null;

export function defaultForms(): readonly FormDefinition[] {
  built ??= CURATED.map((c) => {
    const reading = readPaper(builtInPaper(c.key));
    const items = definitionItems(reading);
    for (const [at, said] of Object.entries(c.fields)) {
      const item = items[Number(at)];
      const parts = /^([\w.]+)(!)?(?:=(\w+))?$/.exec(said);
      if (item?.kind !== 'FIELD' || !parts) {
        throw new Error(`${c.key}: there is no field at ${at} for ${said}`);
      }
      item.meaning = parts[1];
      item.required = parts[2] === '!';
      if (parts[3]) item.dataType = parts[3] as OfficeFormFieldType;
    }
    for (const [at, grade] of Object.entries(c.grades ?? {})) {
      const item = items[Number(at)];
      item.grade = grade;
      item.gradeFloor = null;
    }
    for (const item of items) {
      if (item.doubt && item.doubt !== 'ONE_OR_MANY') {
        throw new Error(`${c.key}: ${item.label} carries ${item.doubt}`);
      }
      item.doubt = null;
      if (
        item.grade &&
        item.gradeFloor &&
        isLooser(item.grade, item.gradeFloor)
      ) {
        throw new Error(`${c.key}: ${item.label} is graded below its floor`);
      }
    }
    const nameless = items.find(
      (i) => i.kind === 'FIELD' && i.meaning === null,
    );
    if (nameless)
      throw new Error(`${c.key}: «${nameless.label}» has no meaning`);
    return {
      defaultKey: c.key,
      name: c.name,
      purpose: c.purpose,
      operations: c.operations ?? [],
      title: reading.title,
      subtitle: reading.subtitle,
      headerText: marginWords(reading.headerText),
      footerText: marginWords(reading.footerText),
      items,
    };
  });
  return built;
}
