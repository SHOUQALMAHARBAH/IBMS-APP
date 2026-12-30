import { Injectable } from '@nestjs/common';
import type { CustomerType } from '@ibms/db';
import { CustomerOnboardingDraftRepository } from '../../repositories/customer-onboarding-draft.repository';
import { EncryptionService } from '../security/encryption.service';
import { PaperService } from '../paper/paper.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { SaveOnboardingDraftDto } from './dto/save-onboarding-draft.dto';

/** What the wizard gets back. `null` means «no draft», which is a different answer from an empty
 *  one — an empty draft is a form she opened and cleared, and it must not resume as «nothing». */
export interface OnboardingDraftView {
  customerType: CustomerType | null;
  step: string | null;
  profile: Record<string, unknown>;
  ubos: Record<string, unknown>[];
  documents: Record<string, unknown>[];
  updatedAt: string;
}

/**
 * MESSAGE 74 ROW 1 — read, save and discard one person's half-filled onboarding form.
 *
 * ## ⛔ NO NEW PERMISSION CODE, AND THE REASON IS THIS REPOSITORY'S OWN
 *
 * Every route here is gated on `customer.create`. Drafting a customer IS the act of creating one,
 * interrupted — so a second code would put a control behind a grant nobody has made, which is
 * decision 131's mechanism used as an obstacle rather than as a decision. `permissions.ts` states
 * the same thing in its own words: «a code nothing needs is worse than a shared one».
 *
 * ## ⚠️ AND THE DRAFT IS NOT AUDITED AS A CUSTOMER EVENT
 *
 * `EncryptionService.encrypt`/`decrypt` write their own `ENCRYPTION_KEY_USED` rows, which is the
 * accountability this data class needs. ⛔ A `CREATE`/`UPDATE` audit row per keystroke-batch would
 * put an autosave in the trail a compliance officer reads for «what happened to this customer» —
 * about a customer that does not exist yet, and twenty times per onboarding. The event that
 * belongs in that trail is the one the last button makes.
 */
@Injectable()
export class OnboardingDraftService {
  constructor(
    private readonly drafts: CustomerOnboardingDraftRepository,
    private readonly encryption: EncryptionService,
    private readonly papers: PaperService,
  ) {}

  async read(user: AuthenticatedUser): Promise<OnboardingDraftView | null> {
    const draft = await this.drafts.findForUser(user.id);
    if (!draft) return null;

    const payload = await this.encryption.decrypt('pii', draft.payloadEnc, {
      userId: user.id,
      entityType: 'CustomerOnboardingDraft',
      entityId: draft.id,
      field: 'payloadEnc',
    });

    /*
     * ⚠️ A DRAFT THAT WILL NOT PARSE RESUMES AS «NO DRAFT» RATHER THAN AS A 500.
     *
     * The only ways to get here are a key rotation that lost the old key, or a row written by a
     * build whose payload shape has since changed. Neither is something the person filling the form
     * can act on, and a crash on the wizard's FIRST read would make the screen unreachable — the
     * one outcome worse than losing a draft. ⛔ It is not silently deleted either: the row stays,
     * so an engineer can still find it.
     */
    let parsed: unknown;
    try {
      parsed = JSON.parse(payload);
    } catch {
      return null;
    }
    if (typeof parsed !== 'object' || parsed === null) return null;
    const body = parsed as Record<string, unknown>;

    return {
      customerType: draft.customerType,
      step: typeof body.step === 'string' ? body.step : null,
      profile: isRecord(body.profile) ? body.profile : {},
      ubos: isRecordArray(body.ubos) ? body.ubos : [],
      documents: isRecordArray(body.documents) ? body.documents : [],
      updatedAt: draft.updatedAt.toISOString(),
    };
  }

  async save(
    user: AuthenticatedUser,
    dto: SaveOnboardingDraftDto,
  ): Promise<OnboardingDraftView> {
    const body = {
      step: dto.step ?? null,
      profile: dto.profile ?? {},
      ubos: dto.ubos ?? [],
      documents: dto.documents ?? [],
    };

    /*
     * The entity id is the DRAFT's own, and it is not known before the row exists on the first
     * save. ⚠️ So the encrypt is attributed to the row's natural key — the person and their office
     * — rather than to a uuid invented here and thrown away, which would make every
     * `ENCRYPTION_KEY_USED` row for a draft point at nothing.
     */
    const payloadEnc = await this.encryption.encrypt(
      'pii',
      JSON.stringify(body),
      {
        userId: user.id,
        entityType: 'CustomerOnboardingDraft',
        entityId: user.id,
        field: 'payloadEnc',
      },
    );

    // The papers the draft names are marked with it, in one transaction (owner decision 241/5):
    // a paper a kept draft names is never deleted for being unsaved.
    const saved = await this.drafts.upsertForUser({
      paperIds: body.documents
        .map((row) => (row as { paperId?: unknown }).paperId)
        .filter((id): id is string => typeof id === 'string'),
      createdByUserId: user.id,
      /*
       * ⚠️ THIS IS A WHOLE-DOCUMENT SAVE, SO AN ABSENT TYPE MEANS «NO TYPE», NOT «UNCHANGED».
       *
       * The wizard sends its entire state on every save -- which is what makes «each step saved as
       * she goes» a single statement rather than a merge the two sides can disagree about. ⛔ A
       * PATCH shape would need every field to distinguish «not sent» from «cleared», and the first
       * field that got it wrong would silently keep a value she had deleted.
       */
      customerType: dto.customerType ?? null,
      payloadEnc,
    });

    return {
      customerType: saved.customerType,
      step: body.step,
      profile: body.profile as Record<string, unknown>,
      ubos: body.ubos as Record<string, unknown>[],
      documents: body.documents as Record<string, unknown>[],
      updatedAt: saved.updatedAt.toISOString(),
    };
  }

  /** Discards the draft. Idempotent: pressing «ابدأ من جديد» twice is not an error. */
  async discard(user: AuthenticatedUser): Promise<{ discarded: boolean }> {
    // Papers uploaded for this draft and filed by nobody go with it. One already on a customer's
    // file is no longer unfiled, so finishing the wizard removes nothing.
    const draft = await this.read(user);
    const papers = (draft?.documents ?? [])
      .map((row) => row.paperId)
      .filter((id): id is string => typeof id === 'string');
    if (papers.length > 0) await this.papers.discard(papers, user.id);
    const count = await this.drafts.deleteForUser(user.id);
    return { discarded: count > 0 };
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRecordArray(value: unknown): value is Record<string, unknown>[] {
  return Array.isArray(value) && value.every(isRecord);
}
