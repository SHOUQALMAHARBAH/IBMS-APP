import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/*
 * AN EXPLICIT PER-FILE TIMEOUT, AND IT IS NOT A MITIGATION FOR A FLAKE.
 *
 * This spec READS THE API SOURCE TREE from disk. The measurement is already recorded, in
 * `common/role-scope.inventory.spec.ts`: 6915ms for one such pass under a parallel run, against
 * vitest's 5000ms default — so these guards pass alone every time and fail under load, which looks
 * exactly like flakiness and is I/O cost. Two DIFFERENT source-reading guards failed in two
 * consecutive full `vitest run` passes here, which is the signature of a shared budget problem
 * rather than of either spec.
 *
 * Normally raising a timeout is the wrong move and this repository has a recorded lesson saying so.
 * What makes this the exception is that nothing is hidden: the assertion is correct and the work is
 * genuinely file I/O over hundreds of files.
 *
 * FILE-SCOPED, NEVER GLOBAL. `apps/api` sets no `testTimeout`, and raising it there would also
 * raise the budget for 3,297 ordinary unit tests, where 5s IS a real signal — a hung mock or an
 * unawaited promise. That is precisely the "buys time and hides the next crossing" failure.
 */
vi.setConfig({ testTimeout: 30_000 });

/*
 * A SECURITY ACKNOWLEDGEMENT'S REACHABILITY CLAIM, ASSERTED RATHER THAN RE-READ.
 *
 * `scripts/audit-check.mjs` accepts four high-severity multer DoS advisories on two grounds: that there
 * is no upgrade path, and that the vulnerability is UNREACHABLE because this api exposes no multipart
 * route. The acknowledgement even carries its own re-check instruction — *"Re-check the moment a real
 * document-upload endpoint is built, which is what would make it reachable."*
 *
 * That instruction was not followed. Measured 2026-09-29 (§ 1.82):
 *
 *   2026-09-09  the acknowledgement written — the claim was TRUE
 *   2026-09-13  a bulk-import route added WITH a FileInterceptor — false four days later
 *   2026-09-28  that route given a web caller — reachable from the UI by two administrator roles
 *
 * Sixteen days, and the thing the false claim justified was accepting four security advisories.
 *
 * ## What this spec is, and what it deliberately is not
 *
 * **A re-check condition written into a comment is not a control.** This is the control: it fails when
 * the set of multipart entry points in `apps/api/src` differs from the set recorded below. It does NOT
 * decide whether the acknowledgement is still justified — that is the owner's judgement, and a test
 * that tried to make it would either block legitimate work or quietly bless it. What a test CAN do is
 * refuse to let the set change without somebody noticing, which is the half that failed.
 *
 * So adding a multipart route is not a failure. Adding one WITHOUT updating this list is — and the
 * failure message says to re-read the acknowledgement, because the grounds it rests on have moved.
 *
 * ## Why the whole source tree and not the one file
 *
 * Naming `legacy-import.controller.ts` would pass forever while a second upload endpoint appeared
 * beside it. The claim in the acknowledgement is about `apps/api/src` as a whole, so the assertion is
 * too — the same reason the encryption-field and money-column inventories enumerate rather than spot-
 * check.
 */

const API_SRC = path.join(__dirname, '..');

/**
 * Every multipart entry point that exists today, with the acknowledgement's grounds re-checked against
 * it. Each entry is a file path relative to `apps/api/src`.
 *
 * `legacy-import.controller.ts` — `POST /imports/customers`. Gated on `customer.bulk-import`, held by
 * OFFICE_ADMINISTRATOR and SYSTEM_SECURITY_ADMINISTRATOR; requires an authenticated session; capped at
 * `limits: { fileSize: LEGACY_IMPORT_MAX_BYTES, files: 1 }`. So the multer exposure here is a DoS by an
 * authenticated administrator against a size-bounded single-file endpoint — smaller than the advisories'
 * own claim, and larger than "unreachable". Raised for the owner's decision as § 1.82.
 *
 * ## TWO MORE, 2026-12-24 (owner decision 215) — AND WHAT WAS RE-READ BEFORE THEY WERE LISTED
 *
 * `scripts/audit-check.mjs` was re-read first, which is what this spec's failure message asks for.
 * Its `ACKNOWLEDGED` list is EMPTY: the multer entry was retired on 2026-11-25 when
 * `@nestjs/platform-express ^11.2.9` brought the fixed `multer@2.5.0`. ⟶ So no accepted advisory
 * rests on a reachability claim today, and adding upload routes moves nobody's grounds. The
 * exposure is restated all the same, because the next advisory will be weighed against this list.
 *
 * `office-insurer-form.controller.ts` — `POST /insurers/:id/form-templates/word/propose` and
 * `POST /insurers/:id/form-templates/word`. Both gated on `insurer.office-form.map`; authenticated
 * session; `limits: { fileSize: 8 MiB, files: 1 }`; no `fileFilter` (the content check is the
 * service's, on the bytes, after multer has finished — `multipart-upload-exposure.inventory.spec.ts`
 * holds that). The transport limit sits ABOVE the store's 2 MiB on purpose: a file between the two
 * must reach the service to be refused with its Arabic sentence, where multer's own refusal is a
 * bare 413. Above 8 MiB the bytes are not buffered at all.
 *
 * `insurer-agreement.controller.ts` — `POST /insurers/:id/agreement/signed-copy`. Gated on
 * `insurer-agreement.manage`, which NO ROLE IN ANY REAL OFFICE HOLDS (decision 211 answer 6), so
 * outside the demo offices this route is reachable by nobody until an office grants the code
 * itself. Same limits, same absence of a `fileFilter`.
 *
 * ⟶ Each is a single-file, size-bounded, memory-buffered upload by an authenticated holder of a
 * named code: the same shape as the import route, at 8 MiB a request.
 *
 * ## 3 -> 4 ON 2026-12-24 (MODULE 6 ITEM 14), AND THE ACKNOWLEDGEMENT WAS RE-READ AGAIN
 *
 * `scripts/audit-check.mjs` was read before this line was added: `ACKNOWLEDGED` is still EMPTY, so
 * no accepted advisory rests on reachability and a fourth route moves nobody's grounds.
 *
 * `placement-follow-up/cover-note.controller.ts` — `POST /cover-notes`, the stamped cover note an
 * insurance company issued. Gated on `cover-note.manage`, which NO ROLE IN ANY REAL OFFICE HOLDS
 * (the module's brief: demo offices only), so outside them it is reachable by nobody until an
 * office grants the code itself. Authenticated session; the same
 * `limits: { fileSize: 8 MiB, files: 1 }`; no `fileFilter`; the store's own 2 MiB refuses a larger
 * file with its Arabic sentence. The same shape as the three above.
 *
 * ## 4 -> 5 ON 2026-12-25 (MODULE 10, «قرارات ٩ تشرين الأول» رقم ٤٣), AND THE ACKNOWLEDGEMENT WAS RE-READ AGAIN
 *
 * `scripts/audit-check.mjs` was read before this line was added: `ACKNOWLEDGED` is still EMPTY, so
 * no accepted advisory rests on reachability and a fifth file moves nobody's grounds.
 *
 * `claim/claim-follow.controller.ts` — TWO routes, which is new for one file here:
 * `POST /claims/:id/papers` (gated on `claim.document`) and `POST /claims/:id/company-decisions`
 * (gated on `claim.decision.record`) — a paper the customer brought, and the paper the company's
 * decision arrived on. Module 10 is why: the office no longer assesses or settles a claim, it
 * FOLLOWS one, and what it follows arrives as paper. Authenticated session; each
 * `limits: { fileSize: 8 MiB, files: 1 }`; no `fileFilter` (the content check is the service's,
 * on the bytes: `CLAIM_PAPER_NOT_PDF_OR_IMAGE`, and the store's own size limit refuses with
 * `CLAIM_PAPER_FILE_TOO_LARGE`). The same shape as the four above.
 *
 * ⚠️ NOT RE-STATED HERE BECAUSE IT WAS NOT MEASURED: which roles hold those two codes. The four
 * entries above each name their holders off the seeded grid; whoever next weighs an advisory
 * against this list should read the grid for `claim.document` and `claim.decision.record` first.
 *
 * `customer/customer-disability.controller.ts` — `POST /customers/:id/disability/report`, gated on
 * `customer.disability.manage`, which no role in a real office holds. Module 3 item 5: a medical
 * report, one file, checked by content and stored encrypted. `scripts/audit-check.mjs` was re-read
 * before this line was added: its acknowledged list is empty.
 *
 * `mandate/mandate.controller.ts` — `POST /mandates/signed-papers`, gated on `mandate.request`, which
 * no role in a real office holds. Module 4: the mandate a customer signed on paper, one file, checked
 * by content. `scripts/audit-check.mjs` was re-read first: its acknowledged list is empty.
 */
const KNOWN_MULTIPART_ENTRY_POINTS = [
  // Module 14 (2026-12-31) — `scripts/audit-check.mjs` RE-READ first: `ACKNOWLEDGED` is still empty.
  // The office's chart of accounts from Excel: ONE file per request, behind `ledger.accounts.manage`,
  // capped by the interceptor and read by the same single-pass reader as the customer import.
  'modules/ledger/ledger.controller.ts',
  // Module 16 (2026-12-28) — `scripts/audit-check.mjs` RE-READ first: its acknowledged list is
  // still empty, so no accepted advisory rests on what is reachable. Three controllers, one
  // upload route each, ONE file per request (`files: 1`, 8 MiB at the interceptor, 2 MiB at the
  // store) under an authenticated session and its own code: a paper of an employee's file
  // (`employee.fitness.manage`), of a vacancy (`office-vacancy.manage`), of the data-protection
  // officer (`dpo-officer.manage`). No file is parsed: each is stored as bytes.
  'modules/staff/dpo-officer.controller.ts',
  'modules/staff/employee-fitness.controller.ts',
  'modules/staff/office-staff.controller.ts',
  // Module 13 (2026-12-27) — `scripts/audit-check.mjs` RE-READ first: its acknowledged list holds
  // no multer entry since 2.5.0, so no accepted advisory rests on what is reachable. Each of the
  // three takes ONE file per request; a co-brokerage case's three papers are three requests.
  // Module 15 item 4 (2026-12-28) — `scripts/audit-check.mjs` RE-READ first: `ACKNOWLEDGED` is
  // still empty. ONE file per request, behind `watchlist.national.import`, capped by the
  // interceptor at 8 MiB and by the reader itself at 2 MiB and 50,000 rows; the reader is a
  // single-pass scanner with no regular expression over the file's text.
  'modules/customer/national-list.controller.ts',
  // Module 12 (2026-12-29) — `scripts/audit-check.mjs` RE-READ first: `ACKNOWLEDGED` is still
  // empty, so no accepted advisory rests on what is reachable. Five controllers, each route
  // ONE file per request (`files: 1`, 8 MiB at the interceptor, 2 MiB at the store) under an
  // authenticated session and its own code: a complaint's level paper (`complaint.escalate`),
  // a course certificate (`training.record`), what was sent to the Central Bank
  // (`regulator-submission.manage`), a violation's paper (`insurer-violation.manage`, two
  // routes) and a letter (`regulator-correspondence.record`). No file is parsed: each is
  // stored as bytes in the certificate store.
  'modules/customer-service/complaint.controller.ts',
  'modules/regulatory-returns/insurer-violation.controller.ts',
  'modules/regulatory-returns/regulator-correspondence.controller.ts',
  'modules/regulatory-returns/regulator-submission.controller.ts',
  'modules/regulatory-returns/training.controller.ts',
  // Module 15 part 3 (2026-12-28) — `scripts/audit-check.mjs` RE-READ first: `ACKNOWLEDGED` is
  // still empty, so no accepted advisory rests on what is reachable. Both take ONE file per
  // request under an authenticated session: the first behind `aml.program.manage` (three
  // routes), the second behind `suspicion.manage` (one route). The content check is the
  // service's, on the bytes (`AML_PROGRAM_FILE_NOT_PDF_OR_IMAGE`, `AML_PROGRAM_FILE_TOO_LARGE`).
  'modules/aml-program/aml-program.controller.ts',
  'modules/aml-program/suspicion-report.controller.ts',
  'modules/broker-relations/broker-move.controller.ts',
  'modules/broker-relations/co-brokerage.controller.ts',
  'modules/broker-relations/license-wind-down.controller.ts',
  'modules/claim/claim-follow.controller.ts',
  'modules/customer/customer-disability.controller.ts',
  'modules/customer/legacy-import.controller.ts',
  'modules/insurer/insurer-agreement.controller.ts',
  'modules/insurer/office-insurer-form.controller.ts',
  'modules/mandate/mandate.controller.ts',
  // Walk 3, part 2 (2026-12-28) — `scripts/audit-check.mjs` RE-READ first: `ACKNOWLEDGED` is still
  // empty. `POST /papers`, ONE file per request under an authenticated session and any of the six
  // codes whose act files a paper (`kyc.capture`, `policy.issue`, `document.create`,
  // `license.manage`, `provider.office.register`, `provider.insurer.register`). Several real roles
  // hold those, unlike most of this list. 8 MiB at the interceptor, 2 MiB at the store, the kind
  // read from the bytes; nothing is parsed, and the bytes are encrypted as they are stored.
  // MODULE 8 item 1 (2026-12-30) — `scripts/audit-check.mjs` RE-READ first: `ACKNOWLEDGED` is still
  // empty. A bank statement: ONE file per request (`files: 1`, 2 MiB at the interceptor itself) under
  // `trust-account.manage`. An Excel or CSV one IS parsed, by this repository's own reader that opens
  // no formula, macro or link (module 3); any other file is only stored, encrypted.
  'modules/finance/trust-account.controller.ts',
  // CLOSING STAGE 1 (2027-01-02) — `scripts/audit-check.mjs` RE-READ first: `ACKNOWLEDGED` is still
  // empty. The office's own form: ONE file per request (`files: 1`, 8 MiB at the interceptor) under
  // `office-form.manage`, which no role of a real office holds on its first day. A Word file IS parsed,
  // by module 6's reader, which refuses macros and links; any other file is only stored, encrypted.
  'modules/office-form/office-form.controller.ts',
  'modules/paper/paper.controller.ts',
  'modules/placement-follow-up/cover-note.controller.ts',
];

/** The three spellings that make a route multipart in a Nest application. */
const MULTIPART_MARKERS = [
  'FileInterceptor',
  'FilesInterceptor',
  '@UploadedFile',
];

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...sourceFiles(full));
    } else if (entry.name.endsWith('.ts') && !entry.name.includes('.spec.')) {
      out.push(full);
    }
  }
  return out;
}

describe('the multer acknowledgement’s reachability claim', () => {
  const found = sourceFiles(API_SRC)
    .filter((file) => {
      const src = fs.readFileSync(file, 'utf8');
      return MULTIPART_MARKERS.some((marker) => src.includes(marker));
    })
    .map((file) => path.relative(API_SRC, file).split(path.sep).join('/'))
    .sort();

  it('finds exactly the multipart entry points the acknowledgement has been re-checked against', () => {
    expect(
      found,
      'The set of multipart entry points in apps/api/src has changed. scripts/audit-check.mjs accepts ' +
        'four high-severity multer DoS advisories partly on the ground that this vulnerability is ' +
        'reachable only in a bounded way — so RE-READ that acknowledgement, re-state what the exposure ' +
        'is now, and add or remove the route here. Adding an upload endpoint is not a defect; adding ' +
        'one without re-checking the acknowledgement is what let a false claim stand for sixteen days ' +
        '(IMPROVEMENTS § 1.82).',
    ).toEqual([...KNOWN_MULTIPART_ENTRY_POINTS].sort());
  });

  it('is not vacuous — the markers really do match this codebase', () => {
    // Without this, a typo in every marker would make `found` empty, the list would have to be emptied
    // to match, and the guard would then pass forever while asserting nothing. The same non-vacuity
    // floor the audit-action parity and negative-assertion guards carry.
    expect(found.length).toBeGreaterThan(0);
  });
});
