import {
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import type { DeclaredActRow } from '../../repositories/declared-act.repository';
import { MoneySettingsRepository } from '../../repositories/money-settings.repository';
import { StaffRepository } from '../../repositories/staff.repository';
import type { AuthenticatedUser } from '../auth/auth.types';
import { DEVELOPER_RELEASE_LINE } from '../compliance-risk/declared-act.config';
import {
  ARTICLE_16_Y_7,
  ARTICLE_16_Y_8,
  ARTICLE_19_A_3,
  type MoneyDeclaration,
} from '../compliance-risk/declared-money-acts.config';
import { PermissionsService } from '../rbac/services/permissions.service';
import { assertDeclaration } from '../staff/staff-vacancy-gate.service';

export const MONEY_DECLARATIONS = {
  'barred-premium': ARTICLE_16_Y_8,
  'unpaid-premium': ARTICLE_19_A_3,
  'fee-and-commission': ARTICLE_16_Y_7,
} as const satisfies Record<string, MoneyDeclaration>;
export type MoneyDeclarationName = keyof typeof MONEY_DECLARATIONS;

/** The two halves a window sends, and where the request came from. */
export interface SentDeclaration {
  reason: string | undefined;
  acknowledged: boolean | undefined;
  networkAddress: string | null;
}

/** A declaration that was read, reasoned and acknowledged, ready to be written with its act. */
export interface ReadyDeclaration {
  act: MoneyDeclaration;
  reason: string;
  networkAddress: string | null;
}

/**
 * MODULE 8 item 10 — the two acts of the money an office may still do and answers for (owner decision
 * 126: declared, never blocked). The window shows the lawful way first; what the person saw is stored
 * word for word on the act.
 */
@Injectable()
export class MoneyDeclarationService {
  constructor(
    private readonly settings: MoneySettingsRepository,
    private readonly staff: StaffRepository,
    private readonly permissions: PermissionsService,
  ) {}

  /** What the window shows. */
  window(name: MoneyDeclarationName) {
    const act = MONEY_DECLARATIONS[name];
    return {
      name,
      windowTitle: act.windowTitle,
      articleText: act.articleText,
      reasonHint: act.reasonHint,
      acknowledgementText: act.acknowledgementText,
      releaseLine: DEVELOPER_RELEASE_LINE,
      responsibilitySentence: act.responsibilitySentence,
    };
  }

  /**
   * Art. 16/ي/٨ — whether this policy's premium is one the broker does not receive. Without a
   * declaration the answer is a 409 that opens the window; with one, what is to be written.
   */
  async forCollecting(
    policyId: string | null,
    sent: SentDeclaration,
    actor: AuthenticatedUser,
  ): Promise<ReadyDeclaration | null> {
    const kind = policyId
      ? await this.settings.barredKindOfPolicy(policyId)
      : null;
    if (kind === null) return null;
    if (sent.reason === undefined && sent.acknowledged === undefined) {
      throw new ConflictException(
        refusal(
          'BARRED_PREMIUM_NEEDS_DECLARATION',
          'The broker does not receive this premium (art. 16/ي/٨). It is paid to the insurer directly, or declared.',
          { النوع: kind.nameAr },
        ),
      );
    }
    return this.ready('barred-premium', sent, actor);
  }

  async ready(
    name: MoneyDeclarationName,
    sent: SentDeclaration,
    actor: AuthenticatedUser,
  ): Promise<ReadyDeclaration> {
    const act = MONEY_DECLARATIONS[name];
    // Its own code, apart from the one that records money: whoever collects is not thereby able to
    // declare (owner decision 126, element 3).
    const held = await this.permissions.getCodesForRoles(actor.roleIds);
    if (!held.has(act.permissionCode)) {
      throw new ForbiddenException(
        refusal(
          'MONEY_DECLARATION_NOT_HELD',
          `Declaring this act asks for ${act.permissionCode}.`,
        ),
      );
    }
    return {
      act,
      reason: assertDeclaration(sent.reason, sent.acknowledged),
      networkAddress: sent.networkAddress,
    };
  }

  /** The row to be written in the act's own transaction, with the words that were shown. */
  async row(
    declaration: ReadyDeclaration,
    actor: AuthenticatedUser,
  ): Promise<DeclaredActRow> {
    const { act } = declaration;
    const names = await this.staff.userNames([actor.id]);
    return {
      site: act.site,
      articleRef: act.articleRef,
      articleTextShown: act.articleText,
      acknowledgementTextShown: `${act.acknowledgementText}\n${DEVELOPER_RELEASE_LINE}`,
      responsibilitySentence: act.responsibilitySentence,
      reason: declaration.reason,
      permissionCode: act.permissionCode,
      actorUserId: actor.id,
      actorNameShown: names.get(actor.id) ?? '—',
      networkAddress: declaration.networkAddress,
    };
  }
}
