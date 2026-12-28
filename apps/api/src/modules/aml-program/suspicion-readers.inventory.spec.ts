import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * MODULE 12 LEFTOVERS, ITEM 4 — NO TIPPING OFF (AML Instructions art. 16/ج) IN A FILE THAT LEAVES.
 *
 * `module-15-no-tipping-off.e2e-spec.ts` asks every export, printable file and download BY NAME.
 * A PDF this api generates is drawn by a browser engine: its text is glyph numbers inside
 * compressed streams, so searching its bytes for a planted marker would pass whatever the page
 * said. What CAN be proved about such a file is what it is able to read — and that is this:
 *
 *   • the suspicion register's two tables are read by ONE repository, plus one COUNT for the bell;
 *   • that repository is imported by the AML module alone.
 *
 * So no document generator, export or report service can hold a suspicion report's content,
 * because none can reach it. A new reader fails here by its file name.
 *
 * THE PLANT: add `this.prisma.client.suspicionReport.findMany()` to `policy.repository.ts`, or
 * import `AmlProgramRepository` in `document-generation/` — each fails by name.
 */
const SRC = join(__dirname, '..', '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return name.endsWith('.ts') && !name.endsWith('.spec.ts') ? [path] : [];
  });
}
function codeOf(path: string): string {
  return readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}
const rel = (path: string) => relative(SRC, path).split(sep).join('/');

const FILES = sourceFiles(SRC).map((path) => ({
  file: rel(path),
  code: codeOf(path),
}));

/** A Prisma delegate of the register: `.suspicionReport.` or `.suspicionReportEvent.`. */
const DELEGATE = /\.suspicionReport(?:Event)?\.(\w+)/g;

describe('the suspicion register is read by one repository — so no export or printable file can hold it', () => {
  it('non-vacuity: the walk found the api and the repository that owns the register', () => {
    expect(FILES.length).toBeGreaterThan(500);
    const owner = FILES.find(
      (f) => f.file === 'repositories/aml-program.repository.ts',
    );
    expect(owner?.code).toMatch(DELEGATE);
  });

  it('only `aml-program.repository.ts` reads or writes the two tables; the bell’s repository COUNTS and does nothing else', () => {
    const users = FILES.filter((f) => f.code.match(DELEGATE) !== null).map(
      (f) => f.file,
    );
    expect(users.sort()).toEqual([
      'repositories/aml-program.repository.ts',
      'repositories/notification.repository.ts',
    ]);
    const bell = FILES.find(
      (f) => f.file === 'repositories/notification.repository.ts',
    )!;
    const calls = [...bell.code.matchAll(DELEGATE)].map((m) => m[1]);
    expect(calls).toEqual(['count']);
  });

  it('no raw SQL names the tables anywhere in the api', () => {
    const raw = FILES.filter((f) =>
      /"SuspicionReport(?:Event)?"/.test(f.code),
    ).map((f) => f.file);
    expect(raw).toEqual([]);
  });

  it('the repository is imported by the AML module alone', () => {
    const importers = FILES.filter((f) =>
      /from '[^']*aml-program\.repository'/.test(f.code),
    ).map((f) => f.file);
    expect(importers.sort()).toEqual([
      'modules/aml-program/aml-program-paper.ts',
      'modules/aml-program/aml-program.module.ts',
      'modules/aml-program/aml-program.service.ts',
      'modules/aml-program/suspicion-report.service.ts',
    ]);
  });

  it('and the AML module exports neither the repository nor the suspicion service to another module', () => {
    const module = FILES.find(
      (f) => f.file === 'modules/aml-program/aml-program.module.ts',
    )!;
    const exported = /exports:\s*\[([^\]]*)\]/.exec(module.code)?.[1] ?? '';
    expect(exported).not.toMatch(/AmlProgramRepository/);
    expect(exported).not.toMatch(/SuspicionReportService/);
    const outside = FILES.filter(
      (f) =>
        !f.file.startsWith('modules/aml-program/') &&
        f.file !== 'repositories/aml-program.repository.ts' &&
        /SuspicionReportService|AmlProgramRepository/.test(f.code),
    ).map((f) => f.file);
    expect(outside).toEqual([]);
  });
});
