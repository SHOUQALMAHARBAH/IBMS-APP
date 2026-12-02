import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { DeclaredAct } from '@prisma/client';
import { DEFAULT_PAGE_SIZE } from '../../common/pagination';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { DeclaredActService } from './declared-act.service';
import { DeclaredActRegisterQueryDto } from './dto/declared-act-register-query.dto';

/**
 * 🔴 «دفتر الإقرارات» OVER HTTP — OWNER DECISION 126 element 8, words from decision 173 rows 13-16.
 *
 * «كل إجراء نفّذه موظف بعد تنبيه بمادة من التعليمات، ومعه سببه المكتوب وإقراره. يُعرَض كما
 * سُجِّل، ولا يُعدَّل.»
 *
 * ## ⚠️ `internal-controls.view`, AND THE CHOICE WAS MEASURED RATHER THAN PREFERRED
 *
 * ⛔ NO NEW CODE IS MINTED. Measured against the fixture generated from the seeded database,
 * 2 December 2026:
 *
 *   `internal-controls.view`  ->  COMPLIANCE_OFFICER · EXECUTIVE_MANAGEMENT · EXTERNAL_AUDITOR
 *   `audit-log.read`          ->  COMPLIANCE_OFFICER · EXTERNAL_AUDITOR · OFFICE_ADMINISTRATOR ·
 *                                 SYSTEM_SECURITY_ADMINISTRATOR
 *
 * The register's audience is the INSPECTION — «للتفتيش» in the module paper's own words — and the
 * first set is exactly that: the compliance function, the executive it reports to, and the
 * external auditor. It is also the code that already gates `/internal-controls`, which is the
 * office's own control posture, and this register is a record OF that posture.
 *
 * ⛔ `audit-log.read` IS THE WRONG CODE HERE, and not only because it is wider. Every row carries
 * `reason` — free text an employee wrote to excuse an act — and `networkAddress`. A SYSTEMS
 * administrator reading all of that for every employee is a different thing from reading the audit
 * trail's own structured entries, which is what that code is named for.
 *
 * ## ⛔ THERE IS NO WRITE ON THIS CONTROLLER, AND THERE CANNOT BE ONE
 *
 * A declared act is written by the WINDOW that warned the employee, from `declared-act.config.ts`'s
 * own constants — never by a caller supplying its own article text, which is the service's whole
 * design. And element 7 makes the row append-only by two BEFORE triggers, under every permission.
 * ⟶ So this controller is a READ and its file holds no `@Post` at all; a reader checking whether
 *   the register can be edited should be able to answer from the imports.
 */
@ApiTags('declared-acts')
@Controller('declared-acts')
export class DeclaredActController {
  constructor(private readonly acts: DeclaredActService) {}

  /**
   * The register, filtered and paged.
   *
   * ⚠️ `DEFAULT_PAGE_SIZE` AND NOT `PIPELINE_PAGE_SIZE`. This is not a staged screen wearing
   * `Pipeline` — decision 166 ruling 3's twenty-five is for those — and message 66 §79 recorded
   * what happens when a page size is a CLIENT convention: `/claims` served 50 because its client
   * sent nothing. ⟶ The server's own figure governs here too, and it is the one every other paged
   * list in this product uses.
   */
  @RequirePermissions('internal-controls.view')
  @Get()
  register(@Query() query: DeclaredActRegisterQueryDto): Promise<{
    rows: DeclaredAct[];
    total: number;
    articlesDeclared: string[];
  }> {
    return this.acts.registerForOffice({
      from: query.from,
      to: query.to,
      actorUserId: query.actorUserId,
      articleRef: query.articleRef,
      page: query.page ?? 1,
      pageSize: DEFAULT_PAGE_SIZE,
    });
  }
}
