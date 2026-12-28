import type {
  MandateEventKind,
  MandateGap,
  MandateKind,
  MandateTextKind,
  MandateWarnedOperation,
} from '@ibms/db';

/**
 * MODULE 4 — the customer's mandate («قرارات ٩ تشرين الأول» ٣٩–٤٢ و٤٤، والقرار ٢١٨).
 *
 * The state of a mandate is COMPUTED from what happened to it and from today's date. Nothing is
 * stored as a status, so nothing can disagree with the events.
 */

export const MANDATE_READ = 'mandate.read';
export const MANDATE_REQUEST = 'mandate.request';
export const MANDATE_WITHDRAW = 'mandate.withdraw';
export const MANDATE_TEXT_PUBLISH = 'mandate-text.publish';
export const PRIVACY_NOTICE_NOTIFY = 'privacy-notice.notify';

/** The office's row in the durations table: how long a link works (item 6). */
export const MANDATE_LINK_EXPIRY_WORKFLOW = 'mandate_link_expiry';

/** Item 7. The database holds the same number in a CHECK. */
export const MAX_WRONG_ATTEMPTS = 5;

/** The characters of the identity number the customer types (item 6). */
export const IDENTITY_TAIL_LENGTH = 4;

/** «mandates ending»: the end date falls within this many days. */
export const MANDATE_ENDING_SOON_WORKFLOW = 'mandate_ending_soon';

/** The shared floor for a written reason, as elsewhere in this system. */
export const MANDATE_REASON_MIN = 10;
export const MANDATE_REASON_MAX = 1000;

export const MANDATE_STATES = [
  'AWAITING_CUSTOMER',
  'IN_FORCE',
  'NOT_STARTED',
  'ENDED',
  'DECLINED',
  'WITHDRAWN',
  'CANCELLED',
  'REPLACED',
] as const;
export type MandateState = (typeof MANDATE_STATES)[number];

export interface MandateFacts {
  startsOn: Date;
  endsOn: Date | null;
  events: readonly { kind: MandateEventKind }[];
}

/** A calendar day as this system compares one: the date in Amman, at midnight UTC. */
export function officeDay(now: Date): Date {
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Amman',
  }).format(now);
  return new Date(`${day}T00:00:00.000Z`);
}

export function mandateState(mandate: MandateFacts, now: Date): MandateState {
  const has = (...kinds: MandateEventKind[]) =>
    mandate.events.some((event) => kinds.includes(event.kind));
  // A withdrawal outranks a replacement: what the customer took back stays taken back.
  if (has('WITHDRAWN_BY_CUSTOMER', 'WITHDRAWAL_RECORDED')) return 'WITHDRAWN';
  if (has('REPLACED')) return 'REPLACED';
  if (has('REQUEST_CANCELLED')) return 'CANCELLED';
  if (has('DECLINED_BY_CUSTOMER')) return 'DECLINED';
  if (!has('CONFIRMED_BY_CUSTOMER', 'CONFIRMED_BY_SIGNED_PAPER')) {
    return 'AWAITING_CUSTOMER';
  }
  const today = officeDay(now).getTime();
  if (mandate.startsOn.getTime() > today) return 'NOT_STARTED';
  if (mandate.endsOn !== null && mandate.endsOn.getTime() < today) {
    return 'ENDED';
  }
  return 'IN_FORCE';
}

/** A withdrawal is open while the mandate can still be used, now or later. */
export function canBeWithdrawn(state: MandateState): boolean {
  return state === 'IN_FORCE' || state === 'NOT_STARTED';
}

export interface LineIdentity {
  insuranceLineId: string | null;
  officeInsuranceLineId: string | null;
}

export interface StandingMandate extends MandateFacts {
  kind: MandateKind;
  opportunityId: string | null;
  createdAt: Date;
  lines: readonly LineIdentity[];
}

const GAP_OF: Partial<Record<MandateState, MandateGap>> = {
  AWAITING_CUSTOMER: 'AWAITING_CUSTOMER',
  DECLINED: 'DECLINED',
  WITHDRAWN: 'WITHDRAWN',
  ENDED: 'ENDED',
  NOT_STARTED: 'NOT_STARTED',
};

function covers(mandate: StandingMandate, line: LineIdentity): boolean {
  // A record from before the lines were managed names none: any mandate of the customer answers.
  if (line.insuranceLineId === null && line.officeInsuranceLineId === null) {
    return true;
  }
  return mandate.lines.some(
    (l) =>
      (l.insuranceLineId !== null &&
        l.insuranceLineId === line.insuranceLineId) ||
      (l.officeInsuranceLineId !== null &&
        l.officeInsuranceLineId === line.officeInsuranceLineId),
  );
}

/**
 * Why there is no valid mandate for this line on this day, or `null` when there is one.
 *
 * `withdrawnOnly` is the question asked of work on a file that already exists («قرارات ٩ تشرين
 * الأول» ٤٢): it warns when the customer took the mandate back and at no other time.
 */
export function mandateGap(input: {
  mandates: readonly StandingMandate[];
  line: LineIdentity;
  opportunityId: string | null;
  collection: boolean;
  withdrawnOnly: boolean;
  now: Date;
}): MandateGap | null {
  const asked = input.mandates.filter((m) =>
    input.collection
      ? m.kind === 'CLAIMS_COLLECTION'
      : m.kind === 'GENERAL' ||
        (m.kind === 'ONE_REQUEST' &&
          m.opportunityId !== null &&
          m.opportunityId === input.opportunityId),
  );
  const states = asked.map((m) => ({
    state: mandateState(m, input.now),
    covers: covers(m, input.line),
    createdAt: m.createdAt.getTime(),
  }));
  if (states.some((s) => s.covers && s.state === 'IN_FORCE')) return null;

  const onLine = states
    .filter((s) => s.covers && GAP_OF[s.state] !== undefined)
    .sort((a, b) => b.createdAt - a.createdAt);
  if (input.withdrawnOnly) {
    return onLine.some((s) => s.state === 'WITHDRAWN') ? 'WITHDRAWN' : null;
  }
  const latest = onLine[0];
  if (latest !== undefined) return GAP_OF[latest.state] ?? 'NEVER_GIVEN';
  return states.some((s) => s.state === 'IN_FORCE')
    ? 'LINE_NOT_COVERED'
    : 'NEVER_GIVEN';
}

/** What each act asks of the mandate. */
export const WARNED_OPERATIONS: Record<
  MandateWarnedOperation,
  { collection: boolean; withdrawnOnly: boolean; entityType: string }
> = {
  REQUEST_QUOTES: {
    collection: false,
    withdrawnOnly: false,
    entityType: 'RFQ',
  },
  RECORD_QUOTATION: {
    collection: false,
    withdrawnOnly: false,
    entityType: 'Quotation',
  },
  ISSUE_POLICY: {
    collection: false,
    withdrawnOnly: false,
    entityType: 'Policy',
  },
  REQUEST_ENDORSEMENT: {
    collection: false,
    withdrawnOnly: true,
    entityType: 'Endorsement',
  },
  SEND_CLAIM: { collection: false, withdrawnOnly: true, entityType: 'Claim' },
  CLAIM_APPROVED: {
    collection: true,
    withdrawnOnly: false,
    entityType: 'Claim',
  },
};

export function textKindOf(kind: MandateKind): MandateTextKind {
  return kind === 'CLAIMS_COLLECTION' ? 'CLAIMS_COLLECTION' : 'MANDATE';
}

/**
 * The text each office starts from (approved, owner decision 236). It is a default: the office changes
 * any word of it, the three days included, or works on it as it is. ⛔ It never says «حصري» or «وحيد»: a mandate is not exclusive,
 * and the customer may take it back at any time without a condition or a fee.
 */
export const DEFAULT_MANDATE_TEXT: Record<MandateTextKind, string> = {
  MANDATE: [
    'أفوّض مكتب الوساطة المذكور في هذه الصفحة بأن يتواصل مع شركات التأمين نيابةً عنّي في فروع التأمين المذكورة: يطلب منها عروض الأسعار، ويعرضها عليّ، ويتابع معها ما أختاره منها.',
    'يبقى القرار لي. لا يقبل المكتب عرضاً ولا يقدّم طلب تأمين باسمي قبل موافقتي.',
    'لا يمنعني هذا التفويض من التعامل مع أي وسيط آخر، ولا من التعامل مع شركات التأمين مباشرة.',
    'يحقّ لي أن أسحب هذا التفويض في أي وقت، بلا شرط وبلا مقابل.',
    'لا يشمل هذا التفويض قبض أي مبلغ يُستحقّ لي عن مطالبة. ذلك يحتاج تفويضاً خاصاً موقّعاً منّي.',
  ].join('\n\n'),
  CLAIMS_COLLECTION: [
    'أفوّض مكتب الوساطة المذكور في هذا المستند بأن يقبض نيابةً عنّي من شركة التأمين المبالغ التي تُستحقّ لي عن مطالباتي في فروع التأمين المذكورة، وأن يسلّمها لي خلال ثلاثة أيام عمل من استلامها.',
    'هذا التفويض خاصّ بقبض مبالغ المطالبات وحده، ولا يُغني عنه أي تفويض آخر أعطيته للمكتب.',
    'لا يمنعني هذا التفويض من أن أقبض هذه المبالغ بنفسي من شركة التأمين.',
    'يحقّ لي أن أسحب هذا التفويض في أي وقت، بلا شرط وبلا مقابل.',
  ].join('\n\n'),
};
