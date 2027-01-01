import { Injectable } from '@nestjs/common';
import {
  Prisma,
  type ApplicationKind,
  type FormOperation,
  type OfficeFormItem,
  type OfficeFormPurpose,
  type OfficeFormVersion,
} from '@ibms/db';
import type { KeptItem } from '../modules/office-form/form-items';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';
import { PrismaService } from '../prisma/prisma.service';
import { storeUploadedFile } from './document.repository';

const IN_ORDER = { items: { orderBy: { position: 'asc' as const } } };

/** The review's own paper: a Word file read into boxes, or a PDF or a picture kept as it is. */
export interface UploadedPaper {
  fileName: string;
  contentType: string;
  bytes: Buffer;
}

export interface NewVersion {
  title: string;
  subtitle: string | null;
  headerText: string | null;
  footerText: string | null;
  builtInPaper: string | null;
  sourceDocumentId: string | null;
  paperOnly: boolean;
  items: readonly KeptItem[];
}

type StillAsOpened = (
  now: OfficeFormVersion & { items: OfficeFormItem[] },
) => boolean;

const itemRow = (item: KeptItem) => ({
  ...item,
  options: [...item.options],
  anchor:
    item.anchor === null
      ? Prisma.DbNull
      : (item.anchor as Prisma.InputJsonValue),
});

/** One line of insurance, the catalogue's or the office's own. */
export interface LineRef {
  insuranceLineId: string | null;
  officeInsuranceLineId: string | null;
}

@Injectable()
export class OfficeFormRepository {
  constructor(private readonly prisma: PrismaService) {}

  list(purpose?: OfficeFormPurpose) {
    return this.prisma.client.officeForm.findMany({
      where: { purpose },
      orderBy: [{ origin: 'asc' }, { createdAt: 'asc' }, { name: 'asc' }],
      include: {
        versions: {
          where: { state: { not: 'RETIRED' } },
          include: {
            items: {
              select: {
                kind: true,
                hidden: true,
                doubt: true,
                doubtAnsweredAt: true,
              },
            },
          },
        },
        uses: {
          where: { active: true },
          include: { insuranceLine: true, officeInsuranceLine: true },
        },
        _count: { select: { filledForms: true, versions: true } },
      },
    });
  }

  find(id: string) {
    return this.prisma.client.officeForm.findFirst({
      where: { id },
      include: {
        versions: {
          orderBy: { version: 'desc' },
          include: { _count: { select: { filledForms: true } } },
        },
        uses: {
          where: { active: true },
          include: { insuranceLine: true, officeInsuranceLine: true },
        },
      },
    });
  }

  version(id: string) {
    return this.prisma.client.officeFormVersion.findFirst({
      where: { id },
      include: { ...IN_ORDER, form: true },
    });
  }

  activeVersion(formId: string) {
    return this.prisma.client.officeFormVersion.findFirst({
      where: { formId, state: 'ACTIVE' },
      include: { ...IN_ORDER, form: true },
    });
  }

  reviewVersion(formId: string) {
    return this.prisma.client.officeFormVersion.findFirst({
      where: { formId, state: 'REVIEW' },
      include: { ...IN_ORDER, form: true },
    });
  }

  defaultForm(defaultKey: string) {
    return this.prisma.client.officeForm.findFirst({ where: { defaultKey } });
  }

  async create(input: {
    name: string;
    purpose: OfficeFormPurpose;
    userId: string;
    paper: UploadedPaper | null;
    version: Omit<NewVersion, 'sourceDocumentId'>;
  }): Promise<{ formId: string; versionId: string }> {
    return this.prisma.client.$transaction(async (tx) => {
      const form = await tx.officeForm.create({
        data: {
          name: input.name,
          origin: input.paper === null ? 'BUILT' : 'UPLOADED',
          purpose: input.purpose,
          createdByUserId: input.userId,
        },
      });
      const versionId = await this.addVersion(tx, form.id, 1, input);
      return { formId: form.id, versionId };
    });
  }

  private async addVersion(
    tx: TenantTransactionClient,
    formId: string,
    version: number,
    input: {
      userId: string;
      paper: UploadedPaper | null;
      version: Omit<NewVersion, 'sourceDocumentId'> & {
        sourceDocumentId?: string | null;
      };
    },
  ): Promise<string> {
    const { items, ...head } = input.version;
    const document =
      input.paper === null
        ? null
        : await storeUploadedFile(tx, {
            category: 'OFFICE_FORM_SOURCE',
            classification: 'INTERNAL',
            ...input.paper,
            uploadedByUserId: input.userId,
          });
    const row = await tx.officeFormVersion.create({
      data: {
        ...head,
        sourceDocumentId: document?.id ?? head.sourceDocumentId ?? null,
        formId,
        version,
        createdByUserId: input.userId,
      },
    });
    await tx.officeFormItem.createMany({
      data: items.map((i) => ({ ...itemRow(i), versionId: row.id })),
    });
    return row.id;
  }

  /** Null when another version of it is already waiting to be checked. */
  async nextVersion(
    formId: string,
    input: {
      userId: string;
      paper: UploadedPaper | null;
      version: NewVersion;
    },
  ): Promise<string | null> {
    return this.prisma.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "OfficeForm" WHERE "id" = ${formId} FOR UPDATE`;
      const [waiting, last] = await Promise.all([
        tx.officeFormVersion.count({ where: { formId, state: 'REVIEW' } }),
        tx.officeFormVersion.aggregate({
          where: { formId },
          _max: { version: true },
        }),
      ]);
      if (waiting > 0) return null;
      return this.addVersion(tx, formId, (last._max.version ?? 0) + 1, input);
    });
  }

  /** The whole form, as the office left it. Answers false when it is no longer the one that was opened. */
  async saveReview(
    versionId: string,
    head: { title: string; subtitle: string | null },
    items: readonly KeptItem[],
    stillAsOpened: StillAsOpened,
  ): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      if (!(await this.isAsOpened(tx, versionId, stillAsOpened))) return false;
      await tx.officeFormVersion.update({
        where: { id: versionId },
        data: head,
      });
      await tx.officeFormItem.deleteMany({ where: { versionId } });
      await tx.officeFormItem.createMany({
        data: items.map((i) => ({ ...itemRow(i), versionId })),
      });
      return true;
    });
  }

  /** The draft, held until the transaction ends, and only while it is the one that was opened. */
  private async isAsOpened(
    tx: TenantTransactionClient,
    versionId: string,
    stillAsOpened: StillAsOpened,
  ): Promise<boolean> {
    await tx.$queryRaw`SELECT "id" FROM "OfficeFormVersion" WHERE "id" = ${versionId} FOR UPDATE`;
    const now = await tx.officeFormVersion.findFirst({
      where: { id: versionId, state: 'REVIEW' },
      include: IN_ORDER,
    });
    return now !== null && stillAsOpened(now);
  }

  /** The one in use gives its place. Answers false when the draft is no longer the one that was opened. */
  async activate(
    formId: string,
    versionId: string,
    userId: string,
    stillAsOpened: StillAsOpened,
  ): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      if (!(await this.isAsOpened(tx, versionId, stillAsOpened))) return false;
      await tx.officeFormVersion.updateMany({
        where: { formId, state: 'ACTIVE' },
        data: { state: 'RETIRED' },
      });
      await tx.officeFormVersion.update({
        where: { id: versionId },
        data: {
          state: 'ACTIVE',
          activatedByUserId: userId,
          activatedAt: new Date(),
        },
      });
      return true;
    });
  }

  /** A review nobody wants. The form goes with it when it never had another version. */
  async discard(
    formId: string,
    versionId: string,
    stillAsOpened: StillAsOpened,
  ): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      if (!(await this.isAsOpened(tx, versionId, stillAsOpened))) return false;
      await tx.officeFormVersion.deleteMany({ where: { id: versionId } });
      const left = await tx.officeFormVersion.count({ where: { formId } });
      if (left > 0) return true;
      await tx.officeFormUse.deleteMany({ where: { formId } });
      await tx.officeForm.deleteMany({ where: { id: formId } });
      return true;
    });
  }

  rename(id: string, name: string) {
    return this.prisma.client.officeForm.updateMany({
      where: { id },
      data: { name },
    });
  }

  // ─── Where a form is used ────────────────────────────────────────────────────────────────

  async lines() {
    const [catalogue, defaults, own] = await Promise.all([
      this.prisma.client.insuranceLine.findMany({
        orderBy: { displayOrder: 'asc' },
        select: { id: true, nameAr: true, category: true },
      }),
      this.prisma.client.$queryRaw<
        { id: string; defaultKey: string }[]
      >`SELECT "id", "office_form_of_line"("code", "category"::text) AS "defaultKey" FROM "InsuranceLine"`,
      this.prisma.client.officeInsuranceLine.findMany({
        orderBy: { nameAr: 'asc' },
        select: { id: true, nameAr: true, category: true },
      }),
    ]);
    const defaultOf = new Map(defaults.map((d) => [d.id, d.defaultKey]));
    return {
      catalogue: catalogue.map((l) => ({
        ...l,
        defaultKey: defaultOf.get(l.id) ?? null,
      })),
      own,
    };
  }

  uses() {
    return this.prisma.client.officeFormUse.findMany({
      orderBy: { changedAt: 'asc' },
      include: {
        form: {
          include: {
            versions: {
              where: { state: 'ACTIVE' },
              select: { id: true, version: true, title: true, paperOnly: true },
            },
          },
        },
      },
    });
  }

  /** The forms of one place, whole: what is not named is switched off and kept. */
  async setUses(
    place:
      | (LineRef & { applicationKind: ApplicationKind })
      | { operation: FormOperation },
    formIds: readonly string[],
    userId: string,
  ): Promise<void> {
    const where =
      'operation' in place
        ? { operation: place.operation }
        : {
            applicationKind: place.applicationKind,
            insuranceLineId: place.insuranceLineId,
            officeInsuranceLineId: place.officeInsuranceLineId,
          };
    const now = Date.now();
    // `uses` reads them by this time, so the order that was chosen is kept in it.
    const change = (nth: number) => ({
      changedByUserId: userId,
      changedAt: new Date(now + nth),
    });
    await this.prisma.client.$transaction(async (tx) => {
      const held = await tx.officeFormUse.findMany({ where });
      await tx.officeFormUse.updateMany({
        where: { ...where, active: true, formId: { notIn: [...formIds] } },
        data: { active: false, ...change(0) },
      });
      const known = new Map(held.map((u) => [u.formId, u.id]));
      for (const [nth, formId] of formIds.entries()) {
        const id = known.get(formId);
        if (id === undefined)
          await tx.officeFormUse.create({
            data: { ...where, formId, ...change(nth) },
          });
        else
          await tx.officeFormUse.updateMany({
            where: { id },
            data: { active: true, ...change(nth) },
          });
      }
    });
  }
}
