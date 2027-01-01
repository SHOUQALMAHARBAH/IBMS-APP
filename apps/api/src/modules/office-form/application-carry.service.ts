import { Injectable } from '@nestjs/common';
import type { OfficeFormItem } from '@ibms/db';
import {
  FilledFormRepository,
  type WholeFilledForm,
} from '../../repositories/filled-form.repository';
import { isoDay } from '../finance/money-day';
import { PaperService } from '../paper/paper.service';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import type { PackageFormField } from '../rfq/rfq-package.config';
import { printedAnswer } from './answer-value';
import { needsReasonToOpen } from './field-grade.config';
import { FilledAnswersService } from './filled-answers.service';
import { factInBox, FormFactsService } from './form-facts.service';
import { DOCX_TYPE, FormPaperService } from './form-paper.service';
import { proposeMeaning, sameWords } from './meaning.config';
import { signedCopyToSend } from './signed-copy';

type AskedField = Pick<
  PackageFormField,
  'fieldKey' | 'labelAr' | 'labelEn' | 'dataType' | 'options'
>;
type Box = {
  label: string;
  dataType: PackageFormField['dataType'];
  value: string;
};

/** The office's twelve questions, by what each is on the owner's forms. */
const OF_THE_TWELVE: Readonly<Record<string, readonly string[]>> = {
  cover_start: ['cover.start'],
  cover_period: ['cover.period'],
  sum_insured: ['cover.sumInsured'],
  risk_description: [
    'risk.description',
    'vehicle.make',
    'vehicle.year',
    'vehicle.plate',
  ],
  risk_location: ['risk.location', 'vehicle.registeredAt'],
  claims_history: ['previous.claimsCount', 'risk.pastLossesDetails'],
  current_insurer: ['previous.insurer'],
};
/** These say one thing together; of every other list the first that is answered is taken. */
const SAID_TOGETHER = new Set(['risk_description']);

const SAYS_YES = /^(نعم|yes)(?=\s|$|\()/iu;

/**
 * OWNER DECISION 245, PART 1 ITEM 4 — the answers of an application go on: into the needs assessment, the
 * request for quotes, and the company's own form, wherever the same question is asked.
 */
@Injectable()
export class ApplicationCarryService {
  constructor(
    private readonly rows: FilledFormRepository,
    private readonly answers: FilledAnswersService,
    private readonly facts: FormFactsService,
    private readonly paper: FormPaperService,
    private readonly papers: PaperService,
  ) {}

  byId(id: string): Promise<WholeFilledForm | null> {
    return this.rows.find(id);
  }

  /** Of this opportunity, else his newest on this line that was made for no other. */
  async latest(input: {
    customerId: string;
    opportunityId?: string;
    insuranceLineId?: string | null;
    officeInsuranceLineId?: string | null;
  }): Promise<WholeFilledForm | null> {
    const { opportunityId, ...rest } = input;
    if (!rest.insuranceLineId && !rest.officeInsuranceLineId) return null;
    return (
      (opportunityId
        ? await this.rows.latestFor({ ...rest, opportunityId })
        : null) ?? (await this.rows.latestFor({ ...rest, opportunityId: null }))
    );
  }

  /** What the application says in the boxes a company's form asks too. What is closed is left out. */
  async forFields(
    form: WholeFilledForm,
    fields: readonly AskedField[],
    actorId: string,
    withTop: boolean,
  ): Promise<Map<string, string>> {
    const clear = await this.answers.clear(form, actorId, withTop);
    const values = new Map<string, string>();
    for (const field of fields) {
      const said = this.answered(form, field)
        .filter((i) => withTop || !isClosed(i))
        .map((i) => inField(field, i, clear.get(i.id)?.get(0) ?? ''))
        .filter((value) => value !== '');
      if (said.length > 0)
        values.set(
          field.fieldKey,
          (SAID_TOGETHER.has(field.fieldKey) ? said : said.slice(0, 1)).join(
            '، ',
          ),
        );
    }
    return values;
  }

  /** The boxes it answers and may not show without a reason. Nothing is opened to know it. */
  sealedFields(form: WholeFilledForm, fields: readonly AskedField[]): string[] {
    return fields
      .filter((f) => this.answered(form, f).some(isClosed))
      .map((f) => f.fieldKey);
  }

  private answered(form: WholeFilledForm, field: AskedField): OfficeFormItem[] {
    const held = new Set(form.answers.map((a) => a.itemId));
    return this.sameQuestion(
      field,
      form.version.items.filter(
        (i) => i.kind === 'FIELD' && !i.hidden && i.groupKey === null,
      ),
    ).filter((i) => held.has(i.id));
  }

  /** The same words, or the same meaning; never a likeness. */
  private sameQuestion(
    field: AskedField,
    items: readonly OfficeFormItem[],
  ): OfficeFormItem[] {
    const twelve = OF_THE_TWELVE[field.fieldKey];
    if (twelve !== undefined)
      return twelve.flatMap((m) => items.find((i) => i.meaning === m) ?? []);
    const label = field.labelAr ?? field.labelEn ?? '';
    const words = sameWords(label);
    const same = items.find((i) => sameWords(i.label) === words);
    if (same) return [same];
    const meaning = proposeMeaning('APPLICATION', {
      kind: 'FIELD',
      label,
      dataType: field.dataType,
      inTable: false,
    });
    const known =
      meaning === null ? undefined : items.find((i) => i.meaning === meaning);
    return known ? [known] : [];
  }

  /** The application itself, box by box, for a company that reads it inside the system. */
  async boxes(
    form: WholeFilledForm,
    actorId: string,
    withTop: boolean,
  ): Promise<Box[]> {
    const clear = await this.answers.clear(form, actorId, withTop);
    return form.version.items.flatMap((item): Box[] =>
      [...(clear.get(item.id) ?? [])]
        .sort(([a], [b]) => a - b)
        .map(([row, value]) => ({
          label:
            item.groupKey === null ? item.label : `${item.label} (${row + 1})`,
          dataType:
            item.dataType === 'TICK'
              ? 'BOOLEAN'
              : item.dataType === 'DATE' || item.dataType === 'NUMBER'
                ? item.dataType
                : 'TEXT',
          value: value.split('\n').join('، '),
        })),
    );
  }

  sealedLabels(form: WholeFilledForm): string[] {
    if (form.version.paperOnly) return [form.version.title];
    const closed = new Set(
      form.answers
        .filter((a) => needsReasonToOpen(a.grade) && a.documentId === null)
        .map((a) => a.itemId),
    );
    return form.version.items
      .filter((i) => closed.has(i.id))
      .map((i) => i.label);
  }

  /** Its paper, filled. One filled by hand goes as its signed copy, under its own name. */
  async file(
    form: WholeFilledForm,
    actor: { id: string; organizationId: string },
    withTop: boolean,
  ): Promise<{ bytes: Buffer; contentType: string; fileName?: string }> {
    if (form.version.paperOnly)
      return this.papers.openNamed(signedCopyToSend(form), actor.id);
    const office = await this.facts.office(actor.organizationId);
    return {
      bytes: await this.paper.docx(
        form.version,
        await this.answers.clear(form, actor.id, withTop),
        [office.name],
      ),
      contentType: DOCX_TYPE,
    };
  }

  /** What the questionnaire of an individual asks and his last application already answered. */
  async forNeedsAssessment(
    customerId: string,
    actorId: string,
  ): Promise<{
    applicationId: string;
    number: string;
    answers: Record<string, string | boolean | string[]>;
  } | null> {
    const form = await this.rows.latestFor({ customerId });
    if (form === null) return null;
    const clear = await this.answers.clear(form, actorId, false);
    const said = (meaning: string): string => {
      const item = form.version.items.find((i) => i.meaning === meaning);
      return item ? (clear.get(item.id)?.get(0) ?? '') : '';
    };
    const people = form.version.items
      .filter((i) => i.meaning === 'insured.relation')
      .flatMap((i) => [...(clear.get(i.id)?.values() ?? [])]);
    const answers: Record<string, string | boolean | string[]> = {};
    const wants = this.wantsToInsure(form);
    if (wants) answers.wantsToInsure = [wants];
    const covered = [
      'customer',
      ...(people.some((p) => /زوج|spouse|wife|husband/iu.test(p))
        ? ['spouse']
        : []),
      ...(people.some((p) => /ابن|ابنة|بنت|ولد|son|daughter|child/iu.test(p))
        ? ['children']
        : []),
      ...(people.some((p) => /والد|أم|أب|father|mother|parent/iu.test(p))
        ? ['parents']
        : []),
    ];
    if (wants === 'health') answers.whoIsCovered = covered;
    const vehicle = [said('vehicle.make'), said('vehicle.year')]
      .filter(Boolean)
      .join('، ');
    if (wants === 'vehicle' && vehicle) answers.vehicleTypeAndYear = vehicle;
    const ends = said('previous.endedOn');
    const today = isoDay(todayInJordan());
    // «Insured before» is no «insured now»: only a policy that has not ended yet says that.
    if (/^\d{4}-\d\d-\d\d$/u.test(ends)) {
      answers.hasCurrentInsurance = ends >= today;
      if (ends >= today) {
        answers.currentInsuranceEndsOn = ends;
        const insurer = said('previous.insurer');
        if (insurer) answers.currentInsurerName = insurer;
      }
    }
    const claims = said('previous.claimsCount');
    if (claims) answers.claimedInLastThreeYears = Number(claims) > 0;
    return {
      applicationId: form.id,
      number: `${form.serialYear}/${form.serialNumber}`,
      answers,
    };
  }

  private wantsToInsure(form: WholeFilledForm): string | null {
    const meanings = new Set(form.version.items.map((i) => i.meaning));
    if (meanings.has('vehicle.chassis') || meanings.has('vehicle.plate'))
      return 'vehicle';
    if (form.insuranceLine?.code === 'MEDICAL_HEALTH') return 'health';
    if (form.insuranceLine?.code === 'TRAVEL') return 'travel';
    if (form.insuranceLine?.code === 'PERSONAL_ACCIDENT')
      return 'personal_accident';
    const category =
      form.insuranceLine?.category ?? form.officeInsuranceLine?.category;
    return category === 'LIFE' ? 'life' : null;
  }
}

const isClosed = (item: OfficeFormItem): boolean =>
  item.grade !== null && needsReasonToOpen(item.grade);

/** An answer of one paper as another paper's box takes it, or nothing when it has no place for it. */
function inField(
  field: AskedField,
  item: OfficeFormItem,
  stored: string,
): string {
  if (stored === '') return '';
  if (field.dataType === 'BOOLEAN') {
    if (item.dataType === 'TICK') return stored;
    return item.dataType === 'YES_NO' ? String(SAYS_YES.test(stored)) : '';
  }
  if (field.options.length > 0) {
    const exact = factInBox(
      { dataType: 'CHOICE', options: field.options, meaning: null },
      stored,
    );
    if (exact !== '' || item.dataType !== 'YES_NO') return exact;
    return factInBox(
      { dataType: 'YES_NO', options: field.options, meaning: null },
      SAYS_YES.test(stored) ? 'YES' : 'NO',
    );
  }
  if (field.dataType === 'DATE') return item.dataType === 'DATE' ? stored : '';
  if (field.dataType === 'NUMBER')
    return /^-?\d+(\.\d+)?$/u.test(stored) ? stored : '';
  return [printedAnswer(item.dataType, stored)].flat().join('، ');
}
