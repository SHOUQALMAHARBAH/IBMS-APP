import { Injectable } from '@nestjs/common';
import { Prisma, type NeedsQuestionnaireVersion } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import {
  systemItems,
  withNewSystemQuestions,
  type StoredQuestion,
} from '../modules/needs-assessment/questionnaire.config';
import type { CustomerKind } from '../modules/needs-assessment/needs-assessment.config';

export type QuestionnaireVersionRow = NeedsQuestionnaireVersion & {
  _count: { assessments: number };
};

export const storedQuestions = (version: {
  questions: Prisma.JsonValue;
}): StoredQuestion[] => version.questions as unknown as StoredQuestion[];

/** Owner decision 252 item 1 — the versions of the office's questionnaire. A version is written once. */
@Injectable()
export class NeedsQuestionnaireRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The questions asked today. An office that never touched them is given the system's as its first version, so
   * that an assessment always names what it was asked; and a question the system gains later is a version too.
   */
  async current(customerKind: CustomerKind): Promise<QuestionnaireVersionRow> {
    const last = await this.last(customerKind);
    const items = last
      ? withNewSystemQuestions(customerKind, storedQuestions(last))
      : systemItems(customerKind);
    if (last && items === null) return last;
    await this.publish({
      customerKind,
      number: last ? last.number + 1 : 0,
      items: items!,
      publishedByUserId: null,
    });
    return (await this.last(customerKind))!;
  }

  private last(
    customerKind: CustomerKind,
  ): Promise<QuestionnaireVersionRow | null> {
    return this.prisma.client.needsQuestionnaireVersion.findFirst({
      where: { customerKind },
      orderBy: { number: 'desc' },
      include: { _count: { select: { assessments: true } } },
    });
  }

  versions(customerKind: CustomerKind): Promise<QuestionnaireVersionRow[]> {
    return this.prisma.client.needsQuestionnaireVersion.findMany({
      where: { customerKind },
      orderBy: { number: 'desc' },
      include: { _count: { select: { assessments: true } } },
    });
  }

  findById(id: string): Promise<NeedsQuestionnaireVersion | null> {
    return this.prisma.client.needsQuestionnaireVersion.findUnique({
      where: { id },
    });
  }

  /** False when somebody wrote that number first. */
  async publish(input: {
    customerKind: CustomerKind;
    number: number;
    items: readonly StoredQuestion[];
    publishedByUserId: string | null;
  }): Promise<NeedsQuestionnaireVersion | null> {
    const { items, ...rest } = input;
    try {
      return await this.prisma.client.needsQuestionnaireVersion.create({
        data: {
          ...rest,
          questions: items as unknown as Prisma.InputJsonValue,
        },
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        return null;
      }
      throw err;
    }
  }
}
