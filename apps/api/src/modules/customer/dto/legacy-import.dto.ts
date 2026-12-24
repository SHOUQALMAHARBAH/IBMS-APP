import { Transform } from 'class-transformer';
import { IsObject, IsOptional } from 'class-validator';
import { UnprocessableEntityException } from '@nestjs/common';
import { LEGACY_IMPORT_FIELDS } from '../legacy-import.config';

import { refusal } from '../../../common/domain-refusal-codes';
/**
 * Part III §7.1 — the per-office column mapping, sent alongside the file.
 *
 * A multipart field is a string, so this arrives as JSON text and is parsed
 * here rather than in the service: a malformed mapping is a bad request, and
 * it should be refused before a single row is read.
 */
export class LegacyImportDto {
  @Transform(({ value }: { value: unknown }) => {
    // Not a string: leave it for @IsObject to reject rather than guessing.
    if (typeof value !== 'string') return value;
    let parsed: unknown;
    try {
      parsed = JSON.parse(value);
    } catch {
      throw new UnprocessableEntityException(
        refusal(
          'IMPORT_MAPPING_NOT_AN_OBJECT',
          'mapping must be a JSON object of { field: "your column heading" }.',
        ),
      );
    }
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'IMPORT_MAPPING_NOT_AN_OBJECT',
          'mapping must be a JSON OBJECT of { field: "your column heading" }.',
        ),
      );
    }
    const entries = Object.entries(parsed as Record<string, unknown>);
    for (const [field, heading] of entries) {
      // An unknown key is refused rather than ignored. Silently dropping a
      // misspelled field name would import the file with that column missing
      // and report success — the office would find out when someone looked.
      if (!(LEGACY_IMPORT_FIELDS as readonly string[]).includes(field)) {
        throw new UnprocessableEntityException(
          refusal(
            'NOT_ONE_OF_YOURS',
            `mapping names an unknown field "${field}". Supported: ${LEGACY_IMPORT_FIELDS.join(', ')}.`,
            { الخانة: field, النطاق: LEGACY_IMPORT_FIELDS.join('، ') },
          ),
        );
      }
      if (typeof heading !== 'string' || heading.trim() === '') {
        throw new UnprocessableEntityException(
          refusal(
            'IMPORT_MAPPING_VALUE_EMPTY',
            `mapping for "${field}" must be a non-empty column heading.`,
            { الخانة: field },
          ),
        );
      }
    }
    return Object.fromEntries(entries) as Record<string, string>;
  })
  @IsObject()
  mapping!: Record<string, string>;

  /**
   * The two customer-type words in the uploader's own language — walk finding A26.
   *
   * ## ⛔ WHY THEY ARE SENT AND NOT KNOWN
   *
   * The api parses the CSV, so a cell reading «شركة» can only be understood here. ⛔ And the api
   * may not hold that vocabulary: `ENUM_LABEL` and the i18n tree own it, and a second copy is the
   * one-fact-two-homes defect this repository keeps paying for. ⟶ So the words travel with the
   * request, exactly as the column headings in `mapping` already do.
   *
   * ⚠️ OPTIONAL, AND THAT IS LOAD-BEARING: every file an office has already filled carries the
   * api's own tokens, and a required field here would start refusing them.
   *
   * ⛔ It cannot widen what the import accepts — `mapRows` still narrows to `INDIVIDUAL` or
   * `CORPORATE` and rejects the line otherwise. These two strings only decide which SPELLINGS
   * reach those two members.
   */
  @IsOptional()
  @Transform(({ value }) => {
    /*
     * ⛔ A MALFORMED VALUE IS IGNORED, NOT REFUSED — and that is deliberate.
     *
     * Only this product's own import screen sends `typeWords`, built from `ENUM_LABEL`. A
     * malformed one is therefore a programming fault in our own code and never something a broker
     * typed — so there is no reader for a refusal sentence, and minting a refusal CODE for it
     * would put a word in the register that nobody can ever see.
     *
     * ⟶ Falling back to the api's own tokens is the SAFE direction: the import still works, and
     *   it works the way every file filled before walk finding A26 expects.
     */
    if (typeof value !== 'string' || value === '') return undefined;
    try {
      const parsed: unknown = JSON.parse(value);
      if (
        typeof parsed === 'object' &&
        parsed !== null &&
        !Array.isArray(parsed) &&
        typeof (parsed as { individual?: unknown }).individual === 'string' &&
        typeof (parsed as { corporate?: unknown }).corporate === 'string'
      ) {
        return parsed;
      }
    } catch {
      /* see above */
    }
    return undefined;
  })
  typeWords?: { individual: string; corporate: string };

  /**
   * 🔴 OWNER DECISION 214, ANSWER 11 — the channel words, sent the way `typeWords` is.
   *
   * ⛔ A MALFORMED VALUE IS IGNORED, NOT REFUSED, for the reason written above: only this
   * product's own screen sends it, built from `ENUM_LABEL`, so a malformed one is our fault and
   * has no reader. ⟶ Falling back to the api's own tokens keeps every file that was filled
   * before this column existed working.
   */
  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value !== 'string' || value === '') return undefined;
    try {
      const parsed: unknown = JSON.parse(value);
      if (
        typeof parsed === 'object' &&
        parsed !== null &&
        !Array.isArray(parsed) &&
        Object.values(parsed).every((v) => typeof v === 'string')
      ) {
        return parsed as Record<string, string>;
      }
    } catch {
      /* see above */
    }
    return undefined;
  })
  channelWords?: Record<string, string>;
}
