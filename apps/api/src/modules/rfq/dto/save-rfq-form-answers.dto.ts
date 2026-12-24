import { IsObject } from 'class-validator';

/** `{ answers: { [fieldKey]: string } }` — the service checks every key against the pinned form. */
export class SaveRfqFormAnswersDto {
  @IsObject()
  answers!: Record<string, string>;
}
