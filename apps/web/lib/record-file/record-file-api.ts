// A record's file — owner decisions 182 and 183.
// `GET /customers/:id/file` and `GET /opportunities/:id/file`.
//
// The payload carries stable `kind`s, COUNTS, hrefs and ONE name — ⛔ never a sentence and never a
// record. The records themselves come from the sections already on each screen, every one of
// which does its own gated read and writes its own audit row; a second, ungated path to the same
// rows would be the hole owner decision 182 ruling 6 is about.
//
// ⚠️ AND `href: null` ON A JOURNEY STEP IS INFORMATION, not a missing value: it means THIS reader
// cannot open that stage, and 182 ruling 6 renders it as plain text so they never press a control
// and get refused.

import { apiGet } from '../auth/api-client';

export const JOURNEY_STAGES = [
  // 🔴 OWNER DECISION 204 RULING 4, amending 182/4: «السلسلة: عميل محتمل ← عميل ← تقييم ← …
  //    كما هي بعد ذلك». ⛔ The five behind it are untouched.
  'lead',
  'customer',
  'needs_assessment',
  'opportunity',
  'rfq',
  'quotations',
  'comparison',
  'recommendation',
  'decision',
  /* 🔴 WALK FINDING M19 — the chain's new tail; ⛔ the seven before them are untouched. */
  'policy',
  'claim',
  'renewal',
] as const;

export type JourneyStage = (typeof JOURNEY_STAGES)[number];
/**
 * 🔴 A FOURTH STATE — OWNER DECISION 204 RULING 4: «العميل الذي أُضيف مباشرة: خانة «عميل محتمل»
 * رمادية ومكتوب فيها «أُضيف مباشرة»».
 *
 * ⛔ `skipped` IS NOT A SHADE OF `todo`. `todo` promises a future; a customer entered straight
 * into the book was never a lead and never will be. The api decides which, because only it knows
 * whether the lead is absent or merely unreadable by this reader.
 */
export type JourneyState = 'done' | 'current' | 'todo' | 'skipped';

export interface JourneyStep {
  stage: JourneyStage;
  state: JourneyState;
  href: string | null;
}

export const FILE_TAB_KINDS = [
  'opportunities',
  'needs_assessments',
  'needs_assessment',
  'rfqs',
  'quotations',
  'comparison',
  'consents',
  'documents',
  'activity',
  /* 🔴 WALK FINDING M19's four — the half of the customer file that comes after the sale. */
  'policies',
  'claims',
  'invoices',
  'complaints',
  /* ── owner message 66 §6: the needs assessment's and the RFQ's own files ─────────────────── */
  'insurance_programs',
  /*
   * ⚠️ `insurers` IS THE SHORTLIST AND `quotations` ARE THE REPLIES, two tabs rather than one.
   * §6 asks for «the three insurers' replies»; a shortlisted company is not a company that has
   * answered (message 64 §1.2's whole subject), and one number cannot be true of both questions.
   */
  'insurers',
] as const;

export type FileTabKind = (typeof FILE_TAB_KINDS)[number];

export interface FileTab {
  kind: FileTabKind;
  count: number;
  href: string;
}

export interface RecordFile {
  /** The responsible employee, BY NAME (decision 183 ruling 2). ⛔ Never an id. */
  ownerName: string | null;
  tabs: FileTab[];
  journey: JourneyStep[];
  /** The ONE primary act, or null when there is none or the reader lacks its code. */
  nextStep: JourneyStage | null;
}

/**
 * 🔴 A 200 OF THE WRONG SHAPE IS NOT AN ERROR, AND THE SCREEN CRASHED ON ONE.
 *
 * CI step 25 (the a11y gate, which runs `--grep @a11y` and therefore in a different order from
 * the full suite) failed on `/opportunities/opp-1` with the heading simply ABSENT. The cause:
 * `rfq.spec.ts`'s fixture routes `http://localhost:4000/opportunities**`, and
 * `/opportunities/opp-1/file` matches that glob while NOT matching its `\/opp-1(\?|$)` detail
 * branch — so the file read was answered with the paginated LIST page. `journey` and `tabs` were
 * then `undefined`, `JourneyBar` mapped over nothing, and the whole page threw during render:
 * **a blank screen, where the one thing §5 promised was that the profile still renders when the
 * file read fails.**
 *
 * ⚠️ `apiGet<RecordFile>` is a CAST, not a check — the generic is erased, so a body of any shape
 *   arrives typed as this interface and the first property access is where it fails. That is the
 *   same lesson as §5's own Playwright finding, one layer in: the fixture was wrong, and the
 *   screen had no business trusting it.
 *
 * ⟶ So the shape is CHECKED, and a payload that is not a record file is treated exactly like a
 *   failed read: the caller's `catch` runs, `file` stays null, and the profile renders without a
 *   frame. ⛔ It does NOT coerce or fill in defaults — a frame built from half a payload would
 *   state things about the record that nobody sent.
 */
function assertRecordFile(body: RecordFile): RecordFile {
  const ok =
    body !== null &&
    typeof body === 'object' &&
    Array.isArray(body.journey) &&
    Array.isArray(body.tabs) &&
    (body.ownerName === null || typeof body.ownerName === 'string') &&
    (body.nextStep === null ||
      (JOURNEY_STAGES as readonly string[]).includes(body.nextStep));
  if (!ok) {
    throw new Error(
      'the record-file read answered with a body that is not a record file',
    );
  }
  return body;
}

export function getCustomerFile(customerId: string): Promise<RecordFile> {
  return apiGet<RecordFile>(`/customers/${customerId}/file`).then(
    assertRecordFile,
  );
}

export function getOpportunityFile(opportunityId: string): Promise<RecordFile> {
  return apiGet<RecordFile>(`/opportunities/${opportunityId}/file`).then(
    assertRecordFile,
  );
}

/**
 * `GET /needs-assessments/:id/file` — owner message 66 §6.
 *
 * ⚠️ `assertRecordFile` ON THIS ONE TOO, and that is the half that matters: `apiGet<RecordFile>`
 * is a CAST, so a 200 of the wrong shape arrives typed as a record file and throws at the first
 * property access — which is how message 65 §5 produced a BLANK `/opportunities/[id]`.
 */
export function getNeedsAssessmentFile(id: string): Promise<RecordFile> {
  return apiGet<RecordFile>(
    `/needs-assessments/${encodeURIComponent(id)}/file`,
  ).then(assertRecordFile);
}

/** `GET /rfqs/:id/file` — owner message 66 §6. The companies asked, and what came back. */
export function getRfqFile(id: string): Promise<RecordFile> {
  return apiGet<RecordFile>(`/rfqs/${encodeURIComponent(id)}/file`).then(
    assertRecordFile,
  );
}
